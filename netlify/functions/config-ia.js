'use strict';
/* /.netlify/functions/config-ia
   GET  -> { ativa, fonte: 'banco'|'variavel'|'nenhuma', final }    (público; nunca devolve a chave)
   POST { senha, acao: 'salvar'|'remover'|'testar', chave? }         (só administrador)
   A senha do administrador é a variável ADMIN_PASSWORD da Netlify (única configuração manual que sobra). */
const crypto = require('crypto');
const { chave, erro, resp, respErro, proteger, limpar, geminiBruto, modelosDisponiveis } = require('./lib/common');

const igual = (a, b) => { const x = crypto.createHash('sha256').update(String(a)).digest(), y = crypto.createHash('sha256').update(String(b)).digest(); return crypto.timingSafeEqual(x, y); };

exports.handler = async (event) => {
  try {
    chave.conectar(event);
    if (event.httpMethod === 'GET') {
      const k = await chave.lerChave();
      return resp(200, { ativa: !!k.v, fonte: k.fonte, final: k.v ? '…' + k.v.slice(-4) : '', admin: !!process.env.ADMIN_PASSWORD });
    }
    const c = proteger(event, 'cfg', 8, 2000);
    const senha = process.env.ADMIN_PASSWORD;
    if (!senha) throw erro('sem_admin', 503, 'Defina a variável ADMIN_PASSWORD na Netlify para liberar o painel de administrador.');
    if (!igual(c.senha || '', senha)) throw erro('senha', 401, 'Senha de administrador incorreta.');
    const acao = String(c.acao || '');
    if (acao === 'salvar') {
      const k = limpar(c.chave, 200).replace(/\s+/g, '');
      if (!/^(AIza[\w-]{30,}|AQ\.[\w.-]{20,})$/.test(k)) throw erro('chave_invalida', 400, 'Formato de chave inválido (esperado AIza… ou AQ.…).');
      await chave.salvarChave(k);
      return resp(200, { ok: true, final: '…' + k.slice(-4) });
    }
    if (acao === 'remover') { await chave.removerChave(); return resp(200, { ok: true }); }
    if (acao === 'testar') {
      const t0 = Date.now(), m = await modelosDisponiveis();
      const r = await geminiBruto({ modelos: m.lite.concat(m.flash).slice(0, 3), corpo: { contents: [{ role: 'user', parts: [{ text: 'Responda apenas: ok' }] }], generationConfig: { maxOutputTokens: 20, temperature: 0 } }, timeoutMs: 9000 });
      return resp(200, { ok: true, modelo: r.modelo, ms: Date.now() - t0, resposta: r.texto.slice(0, 40) });
    }
    throw erro('acao', 400, 'Ação inválida.');
  } catch (e) { return respErro(e); }
};
