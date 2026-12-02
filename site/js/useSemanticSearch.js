/* Hook (vanilla) da busca semântica: estado, cache local e fallback por palavras quando a IA está fora. */
(function (w) {
  'use strict';
  var E = (w.Eleva = w.Eleva || {});
  var KEY = 'pmsp-sem:v2', TTL = 30 * 864e5, MAX = 60;

  var norm = function (s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim(); };
  function lerCache() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }
  function gravarCache(c) {
    try {
      var ks = Object.keys(c).sort(function (a, b) { return c[a].t - c[b].t; });
      while (ks.length > MAX) delete c[ks.shift()];
      localStorage.setItem(KEY, JSON.stringify(c));
    } catch (e) { /* storage cheio ou bloqueado */ }
  }
  /* Busca local por palavras (fallback). Pontua por quantidade de termos presentes. */
  function buscaLocal(termo, qs) {
    var toks = norm(termo).split(' ').filter(function (t) { return t.length >= 3; }).map(function (t) { return t.replace(/s$/, ''); });
    if (!toks.length) return [];
    var out = [];
    qs.forEach(function (q) {
      var h = norm([q.enunciado, q.texto, q.alternativas && Object.keys(q.alternativas).map(function (k) { return q.alternativas[k]; }).join(' ')].join(' '));
      var n = toks.filter(function (t) { return h.indexOf(t) >= 0; }).length;
      if (n) out.push({ id: q.id, score: Math.round(n / toks.length * 100) });
    });
    var todos = out.filter(function (x) { return x.score === 100; });
    return (todos.length ? todos : out.filter(function (x) { return x.score >= 50; })).sort(function (a, b) { return b.score - a.score; }).slice(0, 150);
  }

  E.useSemanticSearch = function (opt) {
    var subs = [], seq = 0;
    var st = { status: 'idle', termo: '', resultados: [], total: 0, sugestoes: [], origem: '', interpretacao: '', erro: '' };
    function set(p) { Object.assign(st, p); subs.forEach(function (f) { f(st); }); }
    function sig() { return String(opt.getQuestoes().length); }

    async function buscar(termo) {
      termo = String(termo || '').trim();
      if (termo.length < 2) return limpar();
      var id = ++seq, chave = norm(termo), c = lerCache(), hit = c[chave];
      set({ status: 'loading', termo: termo, erro: '' });
      if (hit && hit.sig === sig() && Date.now() - hit.t < TTL) {
        return set({ status: hit.resultados.length ? 'ok' : 'vazio', resultados: hit.resultados, total: hit.resultados.length, sugestoes: hit.sugestoes || [], interpretacao: hit.interpretacao || '', origem: 'cache' });
      }
      try {
        var r = await opt.ai.semanticSearch(termo);
        if (id !== seq) return; // resposta antiga
        c[chave] = { t: Date.now(), sig: sig(), resultados: r.resultados, sugestoes: r.sugestoes, interpretacao: r.interpretacao };
        gravarCache(c);
        set({ status: r.resultados.length ? 'ok' : 'vazio', resultados: r.resultados, total: r.resultados.length, sugestoes: r.sugestoes || [], interpretacao: r.interpretacao || '', origem: 'ia' });
      } catch (e) {
        if (id !== seq) return;
        var loc = buscaLocal(termo, opt.getQuestoes());
        set({ status: loc.length ? 'ok' : 'vazio', resultados: loc, total: loc.length, sugestoes: [], interpretacao: '', origem: 'local', erro: e.message || 'IA indisponível' });
      }
    }
    function limpar() { seq++; set({ status: 'idle', termo: '', resultados: [], total: 0, sugestoes: [], origem: '', interpretacao: '', erro: '' }); }
    return { state: st, buscar: buscar, limpar: limpar, subscribe: function (f) { subs.push(f); } };
  };

  E.norm = norm; E.buscaLocal = buscaLocal;
})(window);
