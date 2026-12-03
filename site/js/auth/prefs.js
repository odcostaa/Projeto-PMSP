/* Preferências da CONTA (tema, tamanho da fonte e o que vier depois). Ficam no banco (tabela public.preferencias, com RLS por dono),
   com cópia no navegador só para abrir rápido. Visitante usa o tema do sistema e nada é salvo para ele. */
(function (w) {
  'use strict';
  var E = w.Eleva, A = E && E.auth; if (!A) return;
  var P = {}, uid = null, timer = null, K = function (id) { return 'eleva-prefs:' + id; };
  function aplicar() { var b = E.bridge || {}; if (b.aplicaTema) b.aplicaTema(P.tema || 'auto'); if (b.setFs && P.fs) b.setFs(P.fs); }
  function salvar() {
    clearTimeout(timer);
    timer = setTimeout(function () {
      if (!uid) return;
      try { w.localStorage.setItem(K(uid), JSON.stringify(P)); } catch (e) {}
      A.rest('POST', 'preferencias?on_conflict=user_id', { user_id: uid, dados: P, atualizado_em: new Date().toISOString() }, { Prefer: 'resolution=merge-duplicates,return=minimal' }).catch(function () {});
    }, 600);
  }
  E.prefs = {
    get: function (k) { return P[k]; },
    set: function (k, v) { P[k] = v; if (uid) salvar(); }   // visitante: só vale na tela, nada é gravado
  };
  A.onChange(function (u) {
    if (u && u.verificado) {
      if (uid === u.id) return;
      uid = u.id; try { P = JSON.parse(w.localStorage.getItem(K(uid)) || '{}'); } catch (e) { P = {}; } aplicar();
      A.rest('GET', 'preferencias?select=dados&user_id=eq.' + encodeURIComponent(uid)).then(function (l) {
        if (uid !== u.id || !l || !l[0] || !l[0].dados) return;
        P = Object.assign({}, l[0].dados); try { w.localStorage.setItem(K(uid), JSON.stringify(P)); } catch (e) {} aplicar();
      }).catch(function () {});
    } else if (uid || !u) { uid = null; P = {}; aplicar(); }
  });
})(window);
