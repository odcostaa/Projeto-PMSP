'use strict';
/* /.netlify/functions/config-ia
   GET  -> { ativa, fonte: 'banco'|'variavel'|'nenhuma', final }                 (público; nunca devolve a chave)
   POST { acao, ... } com Authorization: Bearer <token da conta>                   (SÓ administrador, conferido aqui no servidor)
     acao: 'salvar' {chave} | 'remover' | 'testar' | 'limite_get' | 'limite_set' {limite} | 'uso'
   O admin é quem está na tabela public.admins do Supabase. Não há senha de admin nem variável ADMIN_PASSWORD. */
const { chave, erro, resp, respErro, proteger, limpar, geminiBruto, modelosDisponiveis } = require('./lib/common');
const A = require('./lib/auth');

exports.handler = async (event) => {
  try {
    chave.conectar(event);
    if (event.httpMethod === 'GET') {
      const k = await chave.lerChave();
      return resp(200, { ativa: !!k.v, fonte: k.fonte });
    }
    const c = proteger(event, 'cfg', 60, 2000);
    await A.admin(event);
    const acao = String(c.acao || '');
    if (acao === 'salvar') {
      const k = limpar(c.chave, 200).replace(/\s+/g, '');
      if (!/^(AIza[\w-]{30,}|AQ\.[\w.-]{20,})$/.test(k)) throw erro('chave_invalida', 400, 'Formato de chave inválido (esperado AIza… ou AQ.…).');
      await chave.salvarChave(k);
      return resp(200, { ok: true, final: '…' + k.slice(-4) });
    }
    if (acao === 'remover') { await chave.removerChave(); return resp(200, { ok: true }); }
    if (acao === 'testar') {
      const k = await chave.lerChave(); if (!k.v) throw erro('sem_chave', 400, 'Nenhuma chave cadastrada.');
      const t0 = Date.now(), m = await modelosDisponiveis();
      const r = await geminiBruto({ modelos: m.lite.concat(m.flash).slice(0, 3), corpo: { contents: [{ role: 'user', parts: [{ text: 'Responda apenas: ok' }] }], generationConfig: { maxOutputTokens: 20, temperature: 0 } }, timeoutMs: 9000 });
      return resp(200, { ok: true, modelo: r.modelo, ms: Date.now() - t0, resposta: r.texto.slice(0, 40), final: '…' + k.v.slice(-4), fonte: k.fonte });
    }
    if (acao === 'limite_get') return resp(200, { limite: await A.limitePorMinuto() });
    if (acao === 'limite_set') {
      const n = parseInt(c.limite, 10); if (!(n >= 1 && n <= 2000)) throw erro('limite', 400, 'Informe um limite entre 1 e 2000 chamadas por minuto.');
      await chave.gravarConfig('limite_ia', n); A.invalidaLimite(); return resp(200, { ok: true, limite: n });
    }
    if (acao === 'uso') {
      await A.descarregar();
      const dias = [], hoje = new Date(Date.now() - 3 * 3600 * 1000);
      for (let i = 6; i >= 0; i--) { const d = new Date(hoje.getTime() - i * 86400000).toISOString().slice(0, 10); const j = (await chave.lerJSON('uso_' + d)) || { total: 0, por: {} }; dias.push({ d, total: j.total || 0, por: j.por || {} }); }
      const topo = Object.entries(dias[6].por).map(([id, v]) => ({ id, email: v.e, n: v.n })).sort((a, b) => b.n - a.n).slice(0, 10);
      return resp(200, { dias: dias.map(x => ({ d: x.d, total: x.total })), topo_hoje: topo });
    }
    throw erro('acao', 400, 'Ação inválida.');
  } catch (e) { return respErro(e); }
};
