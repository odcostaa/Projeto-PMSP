'use strict';
/* POST /.netlify/functions/gemini-proxy
   { tier: 'lite'|'flash', think?: 'low'|'min', contents?, sistema?, usuario?, schema?, temperatura?, maxTokens? }
   Proxy da IA: a chave vem do banco do site (Netlify Blobs), nunca vai ao navegador. Funciona em qualquer PC para qualquer conta logada; ninguém cadastra chave.
   Devolve { texto, json?, modelo }. Proteções: exige conta logada com e-mail confirmado, mesma origem, tamanho, limite por conta (ajustável pelo admin), teto de tokens. */
const { erro, resp, respErro, proteger, geminiBruto, modelosDisponiveis } = require('./lib/common');
const { exigirLogin } = require('./lib/auth');

exports.handler = async (event) => {
  try {
    const c = proteger(event, 'proxy', 1000, 5000000);
    await exigirLogin(event, 'ia');
    const tier = c.tier === 'lite' ? 'lite' : 'flash';
    let contents = c.contents;
    if (!Array.isArray(contents)) {
      if (typeof c.usuario !== 'string' || !c.usuario) throw erro('corpo', 400, 'Informe "contents" ou "usuario".');
      contents = [{ role: 'user', parts: [{ text: c.usuario.slice(0, 120000) }] }];
    }
    if (contents.length > 40) throw erro('corpo', 400, 'Conversa longa demais.');
    const gc = {
      temperature: Math.max(0, Math.min(1.2, Number(c.temperatura) || 0.3)),
      maxOutputTokens: Math.max(100, Math.min(4096, parseInt(c.maxTokens, 10) || 1024)),
      _think: c.think === 'low' ? 'low' : 'min'
    };
    if (c.schema && typeof c.schema === 'object') { gc.responseMimeType = 'application/json'; gc.responseSchema = c.schema; }
    const corpo = { contents, generationConfig: gc };
    if (typeof c.sistema === 'string' && c.sistema) corpo.systemInstruction = { parts: [{ text: c.sistema.slice(0, 20000) }] };

    const m = await modelosDisponiveis();
    const modelos = (tier === 'lite' ? m.lite.concat(m.flash) : m.flash.concat(m.lite)).slice(0, 3);
    const r = await geminiBruto({ modelos, corpo, timeoutMs: 9000 });
    const saida = { texto: r.texto, modelo: r.modelo };
    if (gc.responseSchema) { try { saida.json = JSON.parse(r.texto); } catch (e) { throw erro('ia_json', 502, 'Resposta da IA inválida.'); } }
    return resp(200, saida);
  } catch (e) { return respErro(e); }
};
