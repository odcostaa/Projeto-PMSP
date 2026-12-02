/* Micro-animações: barra de progresso nas trocas de página e entrada escalonada dos cartões de questão. */
(function (w, d) {
  'use strict';
  var bar = d.createElement('div'); bar.id = 'eleva-bar'; bar.setAttribute('aria-hidden', 'true'); d.body.appendChild(bar);
  function progresso() { bar.classList.remove('on'); void bar.offsetWidth; bar.classList.add('on'); }
  (w.Eleva = w.Eleva || {}).progresso = progresso;
  d.addEventListener('click', function (e) {
    if (e.target.closest && e.target.closest('.nav .lk, [data-auth^="tela:"], [data-auth="explorar"], [data-auth="explorar-fechar"], [data-a="iniciar"]')) progresso();
  }, true);
  w.addEventListener('hashchange', progresso);
  var lista = d.getElementById('lista'), ultima = '';
  if (lista && w.MutationObserver) new MutationObserver(function () {
    var qs = lista.querySelectorAll('article.q'), ids = Array.prototype.map.call(qs, function (x) { return x.dataset.q; }).join('|');
    if (ids === ultima) return; ultima = ids;
    Array.prototype.forEach.call(qs, function (x, i) { if (i < 12) { x.style.setProperty('--i', i); x.classList.add('e-novo'); } });
  }).observe(lista, { childList: true });
})(window, document);
