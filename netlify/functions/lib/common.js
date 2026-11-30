'use strict';
/* Utilitários compartilhados das Netlify Functions: banco de questões, resposta HTTP,
   proteção básica (origem, tamanho, rate limit) e chamada segura ao Gemini.
   A chave (GEMINI_API_KEY) existe só no ambiente da Netlify, nunca no navegador. */
const fs = require('fs');
const path = require('path');

const COD = {
  'Língua Portuguesa': 'LP', 'Matemática': 'MAT', 'Noções de Informática': 'INF',
  'Noções de Administração Pública': 'ADM', 'História do Brasil': 'HB', 'História Geral': 'HG',
  'Geografia do Brasil': 'GB', 'Geografia Geral': 'GG', 'Atualidades': 'ATU'
};

let _questoes = null;
async function carregarQuestoes() {
  if (_questoes) return _questoes;
  const raiz = process.env.LAMBDA_TASK_ROOT || process.cwd();
  const candidatos = [
    path.join(raiz, 'site', 'questoes.json'),
    path.join(process.cwd(), 'site', 'questoes.json'),
    path.join(__dirname, '..', '..', '..', 'site', 'questoes.json')
  ];
  for (const f of candidatos) {
    try { _questoes = JSON.parse(fs.readFileSync(f, 'utf8')); return _questoes; } catch (e) { /* tenta o próximo */ }
  }
  const site = process.env.DEPLOY_URL || process.env.URL;
  if (site) {
    const r = await fetch(site.replace(/\/$/, '') + '/questoes.json');
    if (r.ok) { _questoes = await r.json(); return _questoes; }
  }
  throw erro('banco_indisponivel', 500, 'Banco de questões indisponível no servidor.');
}

function erro(code, status, message) { const e = new Error(message || code); e.code = code; e.status = status; return e; }

function resp(status, body) {
  return { statusCode: status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }, body: JSON.stringify(body) };
}
function respErro(e) {
  const status = e && e.status ? e.status : 500;
  if (!e || !e.status) console.error('[erro interno]', e && e.message);
  return resp(status, { erro: { code: (e && e.code) || 'interno', message: status >= 500 && !(e && e.code) ? 'Erro interno.' : (e.message || 'Erro.') } });
}

/* Rate limit em memória: vale por instância "quente" da function (proteção básica, não absoluta). */
const janelas = new Map();
function limitar(chave, max, ms) {
  const agora = Date.now(); let j = janelas.get(chave);
  if (!j || j.fim < agora) { j = { n: 0, fim: agora + ms }; janelas.set(chave, j); }
  if (janelas.size > 5000) for (const [k, v] of janelas) if (v.fim < agora) janelas.delete(k);
  return ++j.n <= max;
}

/* Valida método, origem, tamanho e rate limit. Devolve { corpo } ou lança erro. */
function proteger(event, nome, max) {
  if (event.httpMethod !== 'POST') throw erro('metodo', 405, 'Use POST.');
  const origem = event.headers.origin || event.headers.Origin;
  const host = event.headers.host || event.headers.Host;
  if (origem) {
    let h = ''; try { h = new URL(origem).host; } catch (e) { /* inválida */ }
    const extras = (process.env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
    if (h !== host && !extras.includes(origem)) throw erro('origem', 403, 'Origem não permitida.');
  }
  if ((event.body || '').length > 4000) throw erro('corpo_grande', 413, 'Requisição grande demais.');
  const ip = event.headers['x-nf-client-connection-ip'] || (event.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'anon';
  if (!limitar(nome + ':' + ip, max, 60000)) throw erro('rate_limit', 429, 'Muitas requisições. Aguarde um minuto.');
  try { return JSON.parse(event.body || '{}'); } catch (e) { throw erro('json', 400, 'JSON inválido.'); }
}

function limpar(s, max) { return String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max); }

async function gemini({ model, sistema, usuario, schema, temperatura, maxTokens, timeoutMs }) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw erro('sem_chave', 503, 'IA não configurada no servidor (GEMINI_API_KEY).');
  const gc = { responseMimeType: 'application/json', responseSchema: schema, temperature: temperatura, maxOutputTokens: maxTokens };
  if (/^gemini-2\.5-flash/.test(model)) gc.thinkingConfig = { thinkingBudget: 0 };
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    // Chaves "AQ." são do Vertex AI (modo Express); chaves "AIza" são do Google AI Studio.
    const vertex = key.startsWith('AQ.');
    const url = vertex
      ? 'https://aiplatform.googleapis.com/v1/publishers/google/models/' + model + ':generateContent?key=' + encodeURIComponent(key)
      : 'https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent';
    const r = await fetch(url, {
      method: 'POST', signal: ctl.signal,
      headers: vertex ? { 'Content-Type': 'application/json' } : { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({ systemInstruction: { parts: [{ text: sistema }] }, contents: [{ role: 'user', parts: [{ text: usuario }] }], generationConfig: gc })
    });
    if (!r.ok) {
      console.error('[gemini]', r.status, (await r.text()).slice(0, 300));
      throw erro(r.status === 429 ? 'ia_cota' : 'ia_indisponivel', r.status === 429 ? 429 : 502, r.status === 429 ? 'Cota da IA esgotada. Tente em instantes.' : 'Serviço de IA indisponível (HTTP ' + r.status + ').');
    }
    const d = await r.json(); const c = d.candidates && d.candidates[0];
    if (!c || !c.content || !c.content.parts) throw erro('ia_vazia', 502, 'A IA não retornou conteúdo.');
    if (c.finishReason === 'MAX_TOKENS') throw erro('ia_truncada', 502, 'Resposta da IA truncada.');
    try { return JSON.parse(c.content.parts.map(p => p.text || '').join('')); } catch (e) { throw erro('ia_json', 502, 'Resposta da IA inválida.'); }
  } catch (e) {
    if (e.name === 'AbortError') throw erro('ia_timeout', 504, 'A IA demorou demais para responder.');
    throw e;
  } finally { clearTimeout(t); }
}

module.exports = { COD, carregarQuestoes, erro, resp, respErro, proteger, limpar, gemini };
