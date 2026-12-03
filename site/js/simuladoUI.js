/* UI da aba Simulados: configurador, geração, ambiente de prova, resultado e histórico. */
(function (w, d) {
  'use strict';
  var E = w.Eleva, B = E.bridge, esc = B.esc;
  var root = d.getElementById('v-s'); if (!root) return;
  var H = E.useSimulado({ getQuestoes: B.getQuestoes, ai: E.ai });
  var st = H.state, cfg = H.padrao(), filtroRev = 'todas';

  function fmt(ms) { var s = Math.max(0, Math.round(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return (h ? h + ':' : '') + String(m).padStart(h ? 2 : 1, '0') + ':' + String(s % 60).padStart(2, '0'); }
  function dur(ms) { var m = Math.round(ms / 60000); return m >= 60 ? Math.floor(m / 60) + 'h' + String(m % 60).padStart(2, '0') : m + ' min'; }
  function selo(q) {
    return q.gerada_ia ? '<span class="sim-selo ia" title="Questão inédita gerada por IA no padrão VUNESP">Inédita · gerada por IA</span>'
      : '<span class="sim-selo real" title="' + esc(q.prova || '') + '">Prova real · ' + esc((q.orgao || '') + ' ' + (q.ano || '')) + ' · ' + esc(q.codigo || q.id) + '</span>';
  }
  function para(t) { return String(t || '').split(/\n+/).filter(Boolean).map(function (p) { return '<p>' + esc(p) + '</p>'; }).join(''); }

  /* ---------- config ---------- */
  function renderConfig() {
    var oficial = cfg.modo === 'oficial', n = oficial ? 60 : cfg.total, salvo = H.temSalvo();
    var hist = H.historico();
    root.innerHTML =
      (salvo ? '<div class="box sim-aviso"><b>Você tem um simulado em andamento.</b> <button class="btn" data-a="continuar">Continuar</button> <button class="btn sec" data-a="descartar">Descartar</button></div>' : '') +
      (st.avisos.length ? '<div class="box sim-aviso">' + st.avisos.map(esc).join('<br>') + '</div>' : '') +
      '<div class="box"><div class="sim-modos">' +
        '<button class="sim-modo" data-modo="oficial" aria-pressed="' + oficial + '"><b>Simulado Oficial PM-SP</b><span>60 questões, padrão VUNESP, 4 h</span></button>' +
        '<button class="sim-modo" data-modo="express" aria-pressed="' + !oficial + '"><b>Personalizado / Express</b><span>Você escolhe quantidade, matérias e tema</span></button></div>' +
      '<div class="sim-var">' + (oficial
        ? '<p class="muted">Distribuição do edital: ' + H.OFICIAL.map(function (x) { return x[1] + ' ' + esc(x[0]); }).join(' · ') + '.</p>'
        : '<div class="sim-f"><label>Quantidade de questões <input class="fld" id="sim-n" type="number" min="1" max="60" value="' + cfg.total + '"></label>' +
          '<div class="chips">' + [10, 20, 30, 40].map(function (v) { return '<button class="chip" data-n="' + v + '" aria-pressed="' + (cfg.total === v) + '">' + v + '</button>'; }).join('') + '</div></div>' +
          '<div class="sim-f"><span class="lbl">Matérias</span><div class="sim-mats">' + H.MATERIAS.map(function (m) { return '<label><input type="checkbox" data-mat="' + esc(m) + '"' + (cfg.materias.indexOf(m) >= 0 ? ' checked' : '') + '> ' + esc(m) + '</label>'; }).join('') + '</div></div>' +
          '<div class="sim-f"><label>Subtema (opcional) <input class="fld" id="sim-tema" maxlength="100" placeholder="ex.: Era Vargas, Crase, Regra de três" value="' + esc(cfg.tema) + '"></label>' +
          '<span class="muted">A IA seleciona só questões do subtema e gera inéditas sobre ele.</span></div>') + '</div>' +
      '<div class="sim-f"><label>Questões inéditas por IA: <b id="sim-pct-v">' + cfg.pctIA + '%</b> (' + (100 - cfg.pctIA) + '% reais do banco)<input id="sim-pct" type="range" min="0" max="100" step="10" value="' + cfg.pctIA + '"></label></div>' +
      '<div class="sim-f"><label class="chk"><input type="checkbox" id="sim-oc"' + (cfg.ocultarTempo ? ' checked' : '') + '> Ocultar o cronômetro (ele continua correndo)</label>' +
        '<span class="muted">Tempo total: <b>' + dur(n * cfg.minPorQ * 60000) + '</b> (' + cfg.minPorQ + ' min por questão)</span></div>' +
      '<div class="acoes"><button class="btn" data-a="iniciar">Iniciar simulado</button></div></div>' +
      (hist.length ? histHtml(hist) : '');
  }
  function histHtml(hist) {
    var pts = hist.slice(0, 12).reverse().map(function (h) { return h.pct; });
    var spark = pts.length > 1 ? '<svg class="sim-spark" viewBox="0 0 120 36" role="img" aria-label="Evolução do percentual de acerto">' +
      '<polyline fill="none" stroke="var(--blue)" stroke-width="2" points="' + pts.map(function (p, i) { return (i * 120 / (pts.length - 1)).toFixed(1) + ',' + (34 - p * 0.32).toFixed(1); }).join(' ') + '"/></svg>' : '';
    return '<div class="box"><div class="sim-hh"><b>Histórico de simulados</b>' + spark + '<button class="linkbtn" data-a="apagarhist">Apagar histórico</button></div>' +
      '<table class="sim-tab"><thead><tr><th>Data</th><th>Tipo</th><th>Acertos</th><th>%</th><th>Tempo</th><th></th></tr></thead><tbody>' +
      hist.map(function (h) { return '<tr><td>' + new Date(h.data).toLocaleDateString('pt-BR') + '</td><td>' + esc({ oficial: 'Oficial', express: 'Express', refazer: 'Refazer' }[h.modo] || h.modo) + '</td><td>' + h.acertos + '/' + h.total + '</td><td>' + h.pct + '%</td><td>' + dur(h.tempoMs) + '</td><td><button class="linkbtn" data-hist="' + esc(h.id) + '">Revisar</button></td></tr>'; }).join('') +
      '</tbody></table></div>';
  }

  /* ---------- geração ---------- */
  function renderGerando() {
    var g = st.gerando, pct = g.total ? Math.round(g.feitas / g.total * 100) : 5;
    root.innerHTML = '<div class="box vazio"><b>Montando o simulado…</b><p>' + esc(g.msg) + (g.total ? ' (' + g.feitas + '/' + g.total + ')' : '') + '</p>' +
      '<div class="barra" role="progressbar" aria-valuenow="' + pct + '"><i style="width:' + pct + '%"></i></div><div class="acoes" style="justify-content:center"><button class="btn sec" data-a="cancelar">Cancelar</button></div></div>';
  }

  /* ---------- questão (prova e revisão) ---------- */
  function corpoQ(q) {
    var figs = (q.figuras || []).map(function (u) { return '<div class="figw"><img class="fig" loading="lazy" src="' + esc(u) + '" alt="Figura da questão"></div>'; }).join('');
    var blocos = q.blocos ? q.blocos.map(function (b) { return b.t != null ? '<p class="sim-enun">' + esc(b.t) + '</p>' : '<div class="figw"><img class="fig" loading="lazy" src="' + esc(b.i) + '" alt="Figura da questão"></div>'; }).join('') : '<p class="sim-enun">' + esc(q.enunciado) + '</p>';
    return figs + (q.texto ? '<div class="sim-base">' + para(q.texto) + '</div>' : '') + (q.credito ? '<p class="cred">' + esc(q.credito) + '</p>' : '') + blocos;
  }
  function altsHtml(q, marcada, revisao) {
    return '<div class="sim-alts">' + ['A', 'B', 'C', 'D', 'E'].map(function (l) {
      var cls = 'sim-alt' + (!revisao && marcada === l ? ' sel' : '');
      if (revisao) { if (l === q.gabarito) cls += ' certa'; else if (l === marcada) cls += ' errada'; }
      return '<button class="' + cls + '" ' + (revisao ? 'disabled' : 'data-l="' + l + '"') + ' aria-pressed="' + (marcada === l) + '"><span class="l">' + l + '</span><span class="t">' + esc(q.alternativas[l]) + '</span></button>';
    }).join('') + '</div>';
  }

  /* ---------- prova ---------- */
  function renderProva() {
    var r = st.run, i = r.atual, q = r.questoes[i], n = r.questoes.length;
    var resp = r.resp.filter(Boolean).length;
    var nav = r.questoes.map(function (_, k) {
      var c = 'sim-nb' + (r.questoes[k].gerada_ia ? ' ia' : '') + (k === i ? ' cur' : '') + (r.resp[k] ? ' ans' : '') + (r.marc[k] ? ' rev' : '');
      return '<button class="' + c + '" data-i="' + k + '" aria-label="Questão ' + (k + 1) + (r.resp[k] ? ', respondida' : ', não respondida') + (r.marc[k] ? ', marcada para revisão' : '') + '">' + (k + 1) + '</button>';
    }).join('');
    root.innerHTML =
      (st.avisos.length && !i ? '<div class="box sim-aviso">' + st.avisos.map(esc).join('<br>') + '</div>' : '') +
      '<div class="sim-top box"><div><b>Questão ' + (i + 1) + ' de ' + n + '</b> <span class="muted">· ' + esc(q.materia) + '</span> ' + selo(q) + '</div>' +
      '<div class="sim-tm"><span id="sim-t" class="sim-clock" aria-live="off"></span>' +
      '<button class="btn sec" data-a="tempo" aria-label="Mostrar ou ocultar cronômetro">' + (r.ocultarTempo ? 'Mostrar' : 'Ocultar') + ' tempo</button>' +
      '<button class="btn sec" data-a="' + (r.pausado ? 'retomar' : 'pausar') + '">' + (r.pausado ? 'Retomar' : 'Pausar') + '</button></div></div>' +
      '<div class="sim-grid"><div class="box sim-q">' +
      (r.pausado ? '<div class="vazio"><b>Simulado pausado</b>O cronômetro está parado e a questão fica oculta.<div class="acoes" style="justify-content:center"><button class="btn" data-a="retomar">Retomar</button></div></div>'
        : corpoQ(q) + altsHtml(q, r.resp[i], false) +
          '<div class="acoes"><button class="btn sec" data-a="ant"' + (i === 0 ? ' disabled' : '') + '>← Anterior</button>' +
          '<button class="btn sec" data-a="prox"' + (i === n - 1 ? ' disabled' : '') + '>Próxima →</button>' +
          '<button class="btn sec" data-a="marcar" aria-pressed="' + r.marc[i] + '">' + (r.marc[i] ? '★ Marcada para revisão' : '☆ Marcar para revisão') + '</button>' +
          '<button class="linkbtn" data-a="limparresp"' + (r.resp[i] ? '' : ' disabled') + '>Limpar resposta</button></div>') +
      '</div><aside class="box sim-nav"><b>Cartão de respostas</b><div class="sim-nbs">' + nav + '</div>' +
      '<p class="sim-leg"><i class="ans"></i> respondida <i class="rev"></i> revisão <i></i> em branco <i class="ia"></i> inédita (IA)</p><p class="muted">' + resp + ' de ' + n + ' respondidas</p>' +
      '<button class="btn" data-a="finalizar">Finalizar simulado</button></aside></div>';
    tick();
  }
  function tick() {
    var el = d.getElementById('sim-t'), r = st.run; if (!el || !r) return;
    el.textContent = r.ocultarTempo ? '⏱ oculto' : '⏱ ' + fmt(r.restanteMs); el.classList.toggle('baixo', r.restanteMs < 300000);
  }

  /* ---------- resultado ---------- */
  function renderResultado() {
    var r = st.run, res = st.res, qs = r.questoes, corte = res.corte;
    var mats = Object.keys(res.porMateria).map(function (m) {
      var x = res.porMateria[m], p = Math.round(x.acertos / x.total * 100);
      return '<tr><td>' + esc(m) + '</td><td>' + x.acertos + '/' + x.total + '</td><td><div class="barra sim-bar"><i style="width:' + p + '%;' + (p < corte ? 'background:var(--bad)' : '') + '"></i><u style="left:' + corte + '%"></u></div></td><td>' + p + '%</td></tr>';
    }).join('');
    var ori = { real: [0, 0], ia: [0, 0] };
    qs.forEach(function (q, i) { var o = ori[q.gerada_ia ? 'ia' : 'real']; o[1]++; if (r.resp[i] === q.gabarito) o[0]++; });
    var porOri = (ori.real[1] ? 'Provas reais: <b>' + ori.real[0] + '/' + ori.real[1] + '</b>' : '') + (ori.real[1] && ori.ia[1] ? ' · ' : '') + (ori.ia[1] ? 'Inéditas (IA): <b>' + ori.ia[0] + '/' + ori.ia[1] + '</b>' : '');
    var itens = qs.map(function (q, i) { return { q: q, i: i, st: !r.resp[i] ? 'branco' : r.resp[i] === q.gabarito ? 'certa' : 'errada' }; })
      .filter(function (x) { return filtroRev === 'todas' || (filtroRev === 'erradas' && x.st === 'errada') || (filtroRev === 'brancas' && x.st === 'branco') || (filtroRev === 'certas' && x.st === 'certa'); });
    root.innerHTML =
      '<div class="box sim-score ' + (res.pct >= corte ? 'ok' : 'bad') + '"><div class="sim-big">' + res.acertos + '<small>/' + res.total + '</small></div>' +
      '<div><b>' + res.pct + '% de acerto</b> · ' + res.erros + ' erradas · ' + res.brancos + ' em branco · tempo ' + dur(res.tempoMs) + '<br>' +
      '<span>' + porOri + '</span><br><span>' + (res.pct >= corte ? 'Acima' : 'Abaixo') + ' da referência de ' + corte + '% (ajustável no código; confira a nota de corte do edital vigente).</span></div></div>' +
      '<div class="box"><b>Desempenho por disciplina</b><table class="sim-tab"><thead><tr><th>Disciplina</th><th>Acertos</th><th>Referência ' + corte + '%</th><th>%</th></tr></thead><tbody>' + mats + '</tbody></table>' +
      '<div class="acoes">' + (res.errIdx.length ? '<button class="btn" data-a="refazer">Refazer as ' + res.errIdx.length + ' que errei</button>' : '') +
      '<button class="btn sec" data-a="voltar">' + (st.doHistorico ? 'Voltar' : 'Novo simulado') + '</button></div></div>' +
      '<div class="box"><div class="chips"><span class="lbl">Revisão:</span>' + [['todas', 'Todas'], ['erradas', 'Erradas'], ['brancas', 'Em branco'], ['certas', 'Certas']].map(function (f) { return '<button class="chip" data-f="' + f[0] + '" aria-pressed="' + (filtroRev === f[0]) + '">' + f[1] + '</button>'; }).join('') + '</div></div>' +
      (itens.length ? itens.map(function (x) {
        var q = x.q;
        return '<article class="box sim-rev ' + x.st + '"><div class="qh"><span class="qn">' + (x.i + 1) + '</span><span>' + esc(q.materia) + '</span>' + selo(q) + '</div>' +
          corpoQ(q) + altsHtml(q, r.resp[x.i], true) +
          '<p class="sim-gab"><b>Sua resposta:</b> ' + (r.resp[x.i] || 'em branco') + ' · <b>Gabarito:</b> ' + esc(q.gabarito) + '</p>' +
          (q.comentario ? '<div class="sim-com"><b>Gabarito comentado</b>' + para(q.comentario) + '</div>' : '<p class="muted">Explicação passo a passo: abra esta questão na aba Questões (código ' + esc(q.codigo || q.id) + ').</p>') + '</article>';
      }).join('') : '<div class="box vazio">Nenhuma questão neste filtro.</div>');
  }

  var ultimaChave = '';
  function render() {
    var chave = st.fase + ':' + (st.run ? st.run.atual : 0) + ':' + (st.run && st.run.pausado);
    var rolar = chave !== ultimaChave; ultimaChave = chave;
    if (st.fase === 'config') renderConfig(); else if (st.fase === 'gerando') renderGerando(); else if (st.fase === 'prova') renderProva(); else renderResultado();
    if (rolar) w.scrollTo({ top: 0 });
  }
  H.subscribe(function (s, tipo) {
    if (tipo === 'tick') return tick();
    if (tipo === 'progresso') return renderGerando();
    render();
  });

  /* ---------- eventos ---------- */
  root.addEventListener('click', function (e) {
    var el;
    if ((el = e.target.closest('[data-modo]'))) { cfg.modo = el.dataset.modo; cfg.pctIA = cfg.modo === 'express' ? 50 : 0; return renderConfig(); }
    if ((el = e.target.closest('[data-n]'))) { cfg.total = +el.dataset.n; return renderConfig(); }
    if ((el = e.target.closest('[data-l]'))) return H.responder(st.run.atual, el.dataset.l);
    if ((el = e.target.closest('[data-i]'))) return H.ir(+el.dataset.i);
    if ((el = e.target.closest('[data-f]'))) { filtroRev = el.dataset.f; return renderResultado(); }
    if ((el = e.target.closest('[data-hist]'))) { if (!H.abrirHistorico(el.dataset.hist)) alert('Não foi possível abrir este simulado (questões do banco mudaram).'); return; }
    if (!(el = e.target.closest('[data-a]'))) return;
    var a = el.dataset.a;
    if (a === 'iniciar') { if (cfg.modo === 'express' && !cfg.materias.length) return alert('Selecione ao menos uma matéria.'); return H.iniciar(Object.assign({}, cfg)); }
    if (a === 'continuar') { if (!H.restaurar()) alert('Aguarde o carregamento das questões e tente de novo.'); return; }
    if (a === 'descartar') { if (confirm('Descartar o simulado em andamento?')) H.descartarSalvo(); return; }
    if (a === 'apagarhist') { if (confirm('Apagar todo o histórico de simulados deste aparelho?')) H.apagarHistorico(); return; }
    if (a === 'cancelar') return H.cancelar();
    if (a === 'ant') return H.ir(st.run.atual - 1);
    if (a === 'prox') return H.ir(st.run.atual + 1);
    if (a === 'marcar') return H.marcar(st.run.atual);
    if (a === 'limparresp') return H.limparResp(st.run.atual);
    if (a === 'pausar') return H.pausar();
    if (a === 'retomar') return H.retomar();
    if (a === 'tempo') return H.alternarTempo();
    if (a === 'finalizar') {
      var r = st.run, br = r.resp.filter(function (x) { return !x; }).length, mk = r.marc.filter(Boolean).length;
      if (confirm('Finalizar o simulado?' + (br ? '\n' + br + ' questão(ões) em branco.' : '') + (mk ? '\n' + mk + ' marcada(s) para revisão.' : ''))) { filtroRev = 'todas'; H.finalizar(); }
      return;
    }
    if (a === 'refazer') { filtroRev = 'todas'; return H.refazerErradas(); }
    if (a === 'voltar') return H.voltar();
  });
  root.addEventListener('input', function (e) {
    var t = e.target;
    if (t.id === 'sim-n') { cfg.total = Math.max(1, Math.min(60, +t.value || 1)); }
    else if (t.id === 'sim-tema') { cfg.tema = t.value.slice(0, 100); }
    else if (t.id === 'sim-pct') { cfg.pctIA = +t.value; d.getElementById('sim-pct-v').textContent = cfg.pctIA + '%'; }
    else if (t.id === 'sim-oc') { cfg.ocultarTempo = t.checked; }
    else if (t.dataset && t.dataset.mat) { var s = new Set(cfg.materias); if (t.checked) s.add(t.dataset.mat); else s.delete(t.dataset.mat); cfg.materias = Array.from(s); }
  });
  root.addEventListener('change', function (e) { if (e.target.id === 'sim-n') renderConfig(); });

  E.simUI = { render: render, preset: function (p) { cfg = Object.assign(H.padrao(), { modo: 'express', total: p.total || 5, tema: p.tema || '', pctIA: 100 }); if (st.fase === 'config') renderConfig(); } };
  B.onAba = function (a) { if (a === 's' && st.fase === 'config') renderConfig(); };
  renderConfig();
})(window, document);
