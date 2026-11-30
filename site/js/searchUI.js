/* UI da busca semântica na aba Questões. Integra com o app via Eleva.bridge (definido no index.html). */
(function (w, d) {
  'use strict';
  var E = w.Eleva, B = E.bridge, esc = B.esc;
  var host = d.getElementById('v-q'); if (!host) return;
  var box = d.createElement('div'); box.className = 'sem box'; box.id = 'sem-box';
  box.innerHTML =
    '<div class="sem-row">' +
      '<input class="fld" id="sem-in" type="search" maxlength="100" autocomplete="off" placeholder="Busque por assunto específico: ex. Era Vargas, Crase, Porcentagem..." aria-label="Busca inteligente por assunto">' +
      '<button class="btn" id="sem-go">Buscar com IA</button>' +
      '<button class="btn sec" id="sem-x" hidden>Limpar busca</button>' +
    '</div><div id="sem-out" role="status" aria-live="polite"></div>';
  host.insertBefore(box, host.firstChild);
  var inp = d.getElementById('sem-in'), out = d.getElementById('sem-out'), go = d.getElementById('sem-go'), x = d.getElementById('sem-x');

  var hook = E.useSemanticSearch({ getQuestoes: B.getQuestoes, ai: E.ai });

  function render(s) {
    go.disabled = s.status === 'loading'; x.hidden = s.status === 'idle';
    if (s.status === 'idle') { out.innerHTML = ''; B.setSemantic(null); return; }
    if (s.status === 'loading') {
      out.innerHTML = '<div class="sk" aria-label="Buscando com IA"><i></i><i></i><i></i></div><p class="muted">Analisando as questões sobre “' + esc(s.termo) + '”…</p>';
      return;
    }
    B.setSemantic(s.resultados);
    var aviso = s.origem === 'local' ? '<p class="sem-aviso">IA indisponível agora (' + esc(s.erro) + '). Mostrando resultado por palavras-chave.</p>' : '';
    if (s.status === 'ok') {
      out.innerHTML = '<p class="sem-n"><b>' + s.total + '</b> ' + (s.total === 1 ? 'questão encontrada' : 'questões encontradas') + ' sobre “' + esc(s.termo) + '”' +
        (s.interpretacao ? ' <span class="muted">· ' + esc(s.interpretacao) + '</span>' : '') + (s.origem === 'cache' ? ' <span class="muted">· resultado salvo</span>' : '') + '</p>' + aviso;
      return;
    }
    out.innerHTML = '<div class="sem-vazio"><b>Nenhuma questão encontrada sobre “' + esc(s.termo) + '”.</b>' + aviso +
      (s.sugestoes.length ? '<p>Subtemas próximos na base:</p><div class="sem-chips">' + s.sugestoes.map(function (t) { return '<button class="chip" data-sug="' + esc(t) + '">' + esc(t) + '</button>'; }).join('') + '</div>' : '') +
      '<button class="btn" id="sem-gerar">Gerar questões inéditas sobre este tema</button></div>';
  }
  hook.subscribe(render);

  function buscar() { hook.buscar(inp.value); }
  go.onclick = buscar;
  inp.onkeydown = function (e) { if (e.key === 'Enter') buscar(); };
  x.onclick = function () { inp.value = ''; hook.limpar(); };
  out.addEventListener('click', function (e) {
    var s = e.target.closest('[data-sug]');
    if (s) { inp.value = s.dataset.sug; return buscar(); }
    if (e.target.closest('#sem-gerar')) { B.irParaSimulado({ tema: hook.state.termo, total: 5 }); }
  });
})(window, document);
