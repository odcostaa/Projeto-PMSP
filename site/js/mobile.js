/* Celular: barra de navegação inferior (espelha as abas do topo) e filtros recolhíveis. No desktop nada disso aparece (CSS). */
(function (w, d) {
  'use strict';
  var $ = function (id) { return d.getElementById(id); };
  var IC = {
    q: '<path d="M9 11l3 3 8-8"/><path d="M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h9"/>',
    s: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M9 2h6"/>',
    d: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    c: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    a: '<path d="M12 3l8 3v6c0 4.5-3.2 8-8 9-4.8-1-8-4.5-8-9V6l8-3z"/><path d="M9 12l2 2 4-4"/>'
  };
  var NOME = { q: 'Questões', s: 'Simulados', d: 'Desempenho', c: 'Conta', a: 'Admin' };

  function bnav() {
    var nav = d.querySelector('.nav .in'); if (!nav) return;
    var b = $('bnav'); if (!b) { b = d.createElement('nav'); b.id = 'bnav'; b.setAttribute('aria-label', 'Navegação principal'); d.body.appendChild(b); }
    var tabs = nav.querySelectorAll('.lk'), h = '';
    Array.prototype.forEach.call(tabs, function (t) {
      if (t.hidden) return;
      var k = t.id.slice(4); h += '<button type="button" id="bn-' + k + '" data-bn="' + k + '" aria-selected="' + (t.getAttribute('aria-selected') === 'true') + '"><svg viewBox="0 0 24 24" aria-hidden="true">' + (IC[k] || IC.q) + '</svg><span>' + (NOME[k] || t.textContent) + '</span></button>';
    });
    b.innerHTML = h;
  }
  function sync() { Array.prototype.forEach.call(d.querySelectorAll('.nav .lk'), function (t) { var x = $('bn-' + t.id.slice(4)); if (x) x.setAttribute('aria-selected', t.getAttribute('aria-selected')); }); }
  d.addEventListener('click', function (e) {
    var x = e.target.closest && e.target.closest('[data-bn]'); if (!x) return;
    var t = $('tab-' + x.dataset.bn); if (t) { t.click(); w.scrollTo(0, 0); }
  });

  function filtros() {
    var g = d.querySelector('#v-q .fgrid'), bar = d.querySelector('#v-q .bar'); if (!g || !bar || $('filt-wrap')) return;
    var wrap = d.createElement('div'); wrap.id = 'filt-wrap'; g.parentNode.insertBefore(wrap, g);
    var el = g; while (el && el !== bar) { var nx = el.nextElementSibling; wrap.appendChild(el); el = nx; }
    var btn = d.createElement('button'); btn.type = 'button'; btn.className = 'm-fbtn'; btn.setAttribute('aria-expanded', 'false'); btn.setAttribute('aria-controls', 'filt-wrap');
    btn.innerHTML = '<span>Filtros</span>'; wrap.parentNode.insertBefore(btn, wrap);
    btn.addEventListener('click', function () { var a = wrap.classList.toggle('aberto'); btn.setAttribute('aria-expanded', String(a)); });
    function conta() { var n = 0; wrap.querySelectorAll('select,input[type=search]').forEach(function (i) { if (i.value) n++; }); wrap.querySelectorAll('.chip[aria-pressed="true"]').forEach(function () { n++; });
      var s = btn.querySelector('.n'); if (n) { if (!s) { s = d.createElement('span'); s.className = 'n'; btn.firstChild.appendChild(s); } s.textContent = n; } else if (s) s.remove(); }
    wrap.addEventListener('change', conta); wrap.addEventListener('input', conta); wrap.addEventListener('click', function () { setTimeout(conta, 0); }); conta();
  }

  function init() {
    bnav(); filtros();
    var nav = d.querySelector('.nav .in');
    if (nav && w.MutationObserver) new MutationObserver(function (m) {
      var novo = m.some(function (r) { return r.type === 'childList'; });
      if (novo || m.some(function (r) { return r.attributeName === 'hidden'; })) { bnav(); } else sync();
    }).observe(nav, { childList: true, attributes: true, attributeFilter: ['aria-selected', 'hidden'], subtree: true });
  }
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', init); else init();
})(window, document);
