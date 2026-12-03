/* Serviço de IA: único ponto do front que fala com as Netlify Functions (a chave da IA fica no servidor). */
(function (w) {
  'use strict';
  var E = (w.Eleva = w.Eleva || {});
  var BASE = '/.netlify/functions/';

  function erro(code, message, status) { var e = new Error(message); e.code = code; e.status = status || 0; return e; }

  async function post(nome, corpo, timeout, tentativas) {
    var ultimo;
    for (var i = 0; i <= (tentativas || 0); i++) {
      var ctl = new AbortController(), t = setTimeout(function () { ctl.abort(); }, timeout || 20000);
      try {
        var r = await fetch(BASE + nome, { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, (E.auth ? E.auth.headers() : {})), body: JSON.stringify(corpo), signal: ctl.signal });
        var txt = await r.text(), d = null;
        try { d = JSON.parse(txt); } catch (e) { /* resposta não-JSON (ex.: 404 fora da Netlify) */ }
        if (r.ok && d) return d;
        var er = d && d.erro ? d.erro : {};
        ultimo = erro(er.code || (r.status === 404 ? 'offline' : 'http_' + r.status), er.message || 'Falha ao falar com a IA.', r.status);
        if (r.status < 500 || r.status === 503) throw ultimo; // 4xx e "sem chave": não adianta repetir
      } catch (e) {
        ultimo = e.code ? e : erro(e.name === 'AbortError' ? 'timeout' : 'offline', e.name === 'AbortError' ? 'A IA demorou demais.' : 'Sem conexão com a IA.');
        if (ultimo.status && (ultimo.status < 500 || ultimo.status === 503)) throw ultimo;
      } finally { clearTimeout(t); }
    }
    throw ultimo;
  }

  /* Ordem: IA do navegador/proxy do site (analisa o sentido, sem limite de 10 s) -> Functions de busca/geração do servidor. */
  async function duas(cliente, servidor) {
    var c = E.aiClient && E.aiClient.temChave(), ec = null;
    if (c) { try { return await cliente(); } catch (e) { ec = e; } }
    try { return await servidor(); }
    catch (es) { if (ec && (es.code === 'sem_chave' || es.code === 'offline')) throw ec; throw es; }
  }
  E.ai = {
    semanticSearch: function (termo) { return duas(function () { return E.aiClient.semanticSearch(termo); }, function () { return post('semantic-search', { termo: termo }, 15000, 1); }); },
    gerarQuestoes: function (materia, quantidade, tema) { return duas(function () { return E.aiClient.gerarQuestoes(materia, quantidade, tema); }, function () { return post('generate-simulado', { materia: materia, quantidade: quantidade, tema: tema || '' }, 16000, 1); }); }
  };
})(window);
