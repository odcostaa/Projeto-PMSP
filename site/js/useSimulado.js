/* Hook (vanilla) do Simulado: montagem (reais + inéditas por IA), prova com cronômetro, correção e histórico local. */
(function (w) {
  'use strict';
  var E = (w.Eleva = w.Eleva || {});
  var B = E.bridge;

  /* Distribuição do edital PM-SP (60 questões). Conhecimentos Gerais = História + Geografia + Atualidades (15). */
  var OFICIAL = [
    ['Língua Portuguesa', 20], ['Matemática', 15],
    ['História do Brasil', 3], ['História Geral', 2], ['Geografia do Brasil', 3], ['Geografia Geral', 2], ['Atualidades', 5],
    ['Noções de Informática', 5], ['Noções de Administração Pública', 5]
  ];
  var MATERIAS = OFICIAL.map(function (x) { return x[0]; });
  var PESO = {}; OFICIAL.forEach(function (x) { PESO[x[0]] = x[1]; });
  /* Referência de aprovação usada no diagnóstico. AJUSTE conforme o edital vigente. */
  var NOTA_CORTE_PCT = 50;
  var K_ATUAL = 'pmsp-sim-atual:v1', K_HIST = 'pmsp-sim-hist:v1', LETRAS = ['A', 'B', 'C', 'D', 'E'];

  function ler(k, pad) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : pad; } catch (e) { return pad; } }
  function gravar(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  function remover(k) { try { localStorage.removeItem(k); } catch (e) { /* ignora */ } }
  function embaralhar(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function usavel(q) { return !q.imgq && !q.anulada && q.alternativas && LETRAS.every(function (l) { return q.alternativas[l]; }) && (q.enunciado || q.blocos); }

  /* Distribui "total" entre matérias proporcionalmente ao peso do edital (maiores restos). */
  function distribuir(total, mats) {
    var soma = mats.reduce(function (s, m) { return s + (PESO[m] || 1); }, 0);
    var itens = mats.map(function (m) { var raw = (PESO[m] || 1) * total / soma; return { m: m, n: Math.floor(raw), r: raw % 1 }; });
    var falta = total - itens.reduce(function (s, x) { return s + x.n; }, 0);
    itens.slice().sort(function (a, b) { return b.r - a.r; }).slice(0, falta).forEach(function (x) { x.n++; });
    return itens.filter(function (x) { return x.n > 0; }).map(function (x) { return [x.m, x.n]; });
  }

  E.useSimulado = function (opt) {
    var subs = [], timer = null, ultimo = 0, token = 0;
    var st = { fase: 'config', gerando: { feitas: 0, total: 0, msg: '' }, avisos: [], run: null, res: null, doHistorico: false };

    function notify(tipo) { subs.forEach(function (f) { f(st, tipo || 'mudou'); }); }
    function questoesBase() { return opt.getQuestoes(); }

    function padrao() { return { modo: 'oficial', total: 20, materias: MATERIAS.slice(), tema: '', pctIA: 0, minPorQ: 4, ocultarTempo: false }; }

    /* ---------- montagem ---------- */
    async function iniciar(cfg) {
      var meu = ++token;
      var pool = questoesBase().filter(usavel);
      var plano = cfg.modo === 'oficial' ? OFICIAL.slice() : distribuir(Math.max(1, Math.min(60, cfg.total | 0)), cfg.materias.length ? cfg.materias : MATERIAS);
      st.avisos = []; st.fase = 'gerando'; st.gerando = { feitas: 0, total: 0, msg: 'Preparando…' }; notify();

      var idsTema = null;
      if (cfg.tema) {
        try { idsTema = new Set((await opt.ai.semanticSearch(cfg.tema)).resultados.map(function (r) { return r.id; })); }
        catch (e) { idsTema = new Set(E.buscaLocal(cfg.tema, pool).map(function (r) { return r.id; })); st.avisos.push('IA de busca indisponível: o tema foi filtrado por palavras-chave.'); }
        if (meu !== token) return;
      }
      var usados = new Set(), grupos = [], tarefas = [];
      /* questões por chamada: 1 no servidor (limite de 10 s por chamada) ou em Língua Portuguesa (texto-base); 2 nas demais com chave pessoal */
      var porChamada = function (mat) { return (mat === 'Língua Portuguesa' || (B && B.modoServidor && B.modoServidor())) ? 1 : 2; };
      plano.forEach(function (p) {
        var mat = p[0], n = p[1], pm = pool.filter(function (q) { return q.materia === mat; });
        var pt = idsTema ? pm.filter(function (q) { return idsTema.has(q.id); }) : pm;
        var nIA = Math.round(n * (cfg.pctIA || 0) / 100), nReal = n - nIA;
        var reais = embaralhar(pt).slice(0, nReal);
        nIA += nReal - reais.length; // falta de reais vira inédita
        reais.forEach(function (q) { usados.add(q.id); });
        grupos.push({ mat: mat, n: n, reais: reais, ia: [], nIA: nIA, pm: pm });
        for (var r = nIA; r > 0; r -= porChamada(mat)) tarefas.push({ g: grupos[grupos.length - 1], q: Math.min(r, porChamada(mat)) });
      });

      st.gerando.total = tarefas.reduce(function (s, t) { return s + t.q; }, 0);
      if (st.gerando.total) { st.gerando.msg = 'Gerando questões inéditas no padrão VUNESP…'; notify(); }
      var ultimoErro = '';
      async function rodar(fila) {
        async function worker() {
          while (fila.length && meu === token) {
            var t = fila.shift();
            try {
              var r = await opt.ai.gerarQuestoes(t.g.mat, t.q, cfg.tema);
              (r.questoes || []).forEach(function (q) { if (t.g.ia.length < t.g.nIA) t.g.ia.push(q); });
            } catch (e) {
              ultimoErro = (e && e.message) || 'falha desconhecida';
              // cota/limite de pedidos: espera e recoloca na fila (até 3 vezes) em vez de desistir
              if (e && (e.code === 'ia_cota' || /429|cota|Muitas requisi/i.test(ultimoErro)) && (t.tent = (t.tent || 0) + 1) <= 3) { await new Promise(function (ok) { setTimeout(ok, 6000 * t.tent); }); fila.push(t); continue; }
            }
            st.gerando.feitas = Math.min(st.gerando.total, st.gerando.feitas + t.q); notify('progresso');
          }
        }
        await Promise.all([worker(), worker(), worker(), worker()]);
      }
      await rodar(tarefas.slice());
      // até 2 novas rodadas só com o que faltou (a escolha do usuário por IA é respeitada: nunca vira questão real)
      for (var rod = 0; rod < 2 && meu === token; rod++) {
        var refazer = [];
        grupos.forEach(function (g) { for (var f = g.nIA - g.ia.length; f > 0; f -= porChamada(g.mat)) refazer.push({ g: g, q: Math.min(f, porChamada(g.mat)) }); });
        if (!refazer.length) break;
        st.gerando.msg = 'Completando questões inéditas que faltaram…'; st.gerando.total += refazer.reduce(function (s, t) { return s + t.q; }, 0); notify();
        await rodar(refazer);
      }
      if (meu !== token) return;

      var itens = [], faltaIA = 0;
      grupos.forEach(function (g) {
        faltaIA += Math.max(0, g.nIA - g.ia.length);
        embaralhar(g.reais.concat(g.ia)).forEach(function (q) { itens.push(q); });
      });
      if (!itens.length) { st.fase = 'config'; st.avisos.push('Não foi possível gerar as questões inéditas' + (ultimoErro ? ' (' + ultimoErro + ')' : '') + '. Confira a chave em Configurações → API e tente de novo.'); return notify(); }
      if (faltaIA) st.avisos.push(faltaIA + ' questão(ões) inédita(s) não puderam ser geradas' + (ultimoErro ? ' (' + ultimoErro + ')' : '') + '; o simulado foi montado sem substituí-las por questões reais.');
      comecar(itens, cfg);
    }

    function comecar(itens, cfg) {
      var totalMs = itens.length * (cfg.minPorQ || 4) * 60000;
      st.run = { cfg: cfg, questoes: itens, resp: itens.map(function () { return null; }), marc: itens.map(function () { return false; }), atual: 0, restanteMs: totalMs, totalMs: totalMs, pausado: false, ocultarTempo: !!cfg.ocultarTempo };
      st.fase = 'prova'; st.res = null; st.doHistorico = false; salvar(); ligarRelogio(); notify();
    }

    /* ---------- relógio ---------- */
    function ligarRelogio() {
      desligar(); ultimo = Date.now();
      timer = setInterval(function () {
        var r = st.run; if (st.fase !== 'prova' || !r) return desligar();
        var agora = Date.now(); if (!r.pausado) r.restanteMs -= agora - ultimo; ultimo = agora;
        if (r.restanteMs <= 0) { r.restanteMs = 0; return finalizar(true); }
        if (Math.round(r.restanteMs / 1000) % 5 === 0) salvar();
        notify('tick');
      }, 1000);
    }
    function desligar() { if (timer) { clearInterval(timer); timer = null; } }
    w.addEventListener('beforeunload', function () { if (st.fase === 'prova') salvar(); });

    /* ---------- ações na prova ---------- */
    function responder(i, letra) { var r = st.run; if (!r || r.pausado) return; r.resp[i] = r.resp[i] === letra ? null : letra; salvar(); notify(); }
    function limparResp(i) { st.run.resp[i] = null; salvar(); notify(); }
    function marcar(i) { st.run.marc[i] = !st.run.marc[i]; salvar(); notify(); }
    function ir(i) { var r = st.run; if (!r || r.pausado) return; r.atual = Math.max(0, Math.min(r.questoes.length - 1, i)); salvar(); notify(); }
    function pausar() { var r = st.run; if (r) { r.pausado = true; salvar(); notify(); } }
    function retomar() { var r = st.run; if (r) { r.pausado = false; ultimo = Date.now(); notify(); } }
    function alternarTempo() { st.run.ocultarTempo = !st.run.ocultarTempo; notify(); }

    function corrigir(qs, resp) {
      var por = {}, ac = 0, br = 0, errIdx = [];
      qs.forEach(function (q, i) {
        var m = por[q.materia] || (por[q.materia] = { acertos: 0, total: 0, brancos: 0 });
        m.total++;
        if (!resp[i]) { br++; m.brancos++; } else if (resp[i] === q.gabarito) { ac++; m.acertos++; } else errIdx.push(i);
      });
      return { acertos: ac, erros: errIdx.length, brancos: br, total: qs.length, pct: qs.length ? Math.round(ac / qs.length * 1000) / 10 : 0, porMateria: por, errIdx: errIdx, corte: NOTA_CORTE_PCT };
    }
    function finalizar() {
      var r = st.run; if (!r) return; desligar();
      var res = corrigir(r.questoes, r.resp); res.tempoMs = r.totalMs - r.restanteMs;
      st.res = res; st.fase = 'resultado'; st.doHistorico = false;
      var hist = ler(K_HIST, []);
      hist.unshift({ id: 's' + Date.now().toString(36), data: new Date().toISOString(), modo: r.cfg.modo, total: res.total, acertos: res.acertos, brancos: res.brancos, pct: res.pct, tempoMs: res.tempoMs, porMateria: res.porMateria,
        itens: r.questoes.map(function (q, i) { return { id: q.id, ia: q.gerada_ia ? q : null, resp: r.resp[i] }; }) });
      while (hist.length > 30) hist.pop();
      if (!gravar(K_HIST, hist)) { hist.length = Math.min(hist.length, 5); gravar(K_HIST, hist); }
      remover(K_ATUAL); notify();
    }

    /* ---------- persistência ---------- */
    function salvar() {
      var r = st.run; if (!r || st.fase !== 'prova') return;
      gravar(K_ATUAL, { cfg: r.cfg, itens: r.questoes.map(function (q) { return q.gerada_ia ? { ia: q } : { id: q.id }; }), resp: r.resp, marc: r.marc, atual: r.atual, restanteMs: r.restanteMs, totalMs: r.totalMs, ocultarTempo: r.ocultarTempo });
    }
    function resolver(itens) {
      var mapa = new Map(questoesBase().map(function (q) { return [q.id, q]; })), out = [];
      for (var i = 0; i < itens.length; i++) { var q = itens[i].ia || mapa.get(itens[i].id); if (!q) return null; out.push(q); }
      return out;
    }
    function temSalvo() { return !!ler(K_ATUAL, null); }
    function restaurar() {
      var s = ler(K_ATUAL, null); if (!s) return false;
      var qs = resolver(s.itens); if (!qs) return false;
      st.run = { cfg: s.cfg, questoes: qs, resp: s.resp, marc: s.marc, atual: s.atual || 0, restanteMs: s.restanteMs, totalMs: s.totalMs, pausado: true, ocultarTempo: !!s.ocultarTempo };
      st.fase = 'prova'; ligarRelogio(); notify(); return true;
    }
    function descartarSalvo() { remover(K_ATUAL); notify(); }
    function historico() { return ler(K_HIST, []); }
    function apagarHistorico() { remover(K_HIST); notify(); }
    function abrirHistorico(id) {
      var h = historico().filter(function (x) { return x.id === id; })[0]; if (!h) return false;
      var qs = resolver(h.itens); if (!qs) return false;
      var resp = h.itens.map(function (x) { return x.resp; });
      st.run = { cfg: { modo: h.modo }, questoes: qs, resp: resp, marc: resp.map(function () { return false; }), atual: 0, restanteMs: 0, totalMs: 0, pausado: false };
      st.res = corrigir(qs, resp); st.res.tempoMs = h.tempoMs; st.fase = 'resultado'; st.doHistorico = true; notify(); return true;
    }
    function refazerErradas() {
      var r = st.run, res = st.res; if (!r || !res || !res.errIdx.length) return;
      comecar(res.errIdx.map(function (i) { return r.questoes[i]; }), { modo: 'refazer', minPorQ: (r.cfg && r.cfg.minPorQ) || 4, ocultarTempo: false });
    }
    function voltar() { token++; desligar(); st.fase = 'config'; st.run = null; st.res = null; notify(); }

    return { state: st, subscribe: function (f) { subs.push(f); }, padrao: padrao, iniciar: iniciar, responder: responder, limparResp: limparResp, marcar: marcar, ir: ir, pausar: pausar, retomar: retomar,
      alternarTempo: alternarTempo, finalizar: finalizar, temSalvo: temSalvo, restaurar: restaurar, descartarSalvo: descartarSalvo, historico: historico, apagarHistorico: apagarHistorico,
      abrirHistorico: abrirHistorico, refazerErradas: refazerErradas, voltar: voltar, cancelar: voltar, MATERIAS: MATERIAS, OFICIAL: OFICIAL, NOTA_CORTE_PCT: NOTA_CORTE_PCT };
  };
})(window);
