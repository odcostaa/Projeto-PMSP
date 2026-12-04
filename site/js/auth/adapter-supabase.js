/* Adaptador Supabase (GoTrue + PostgREST via fetch, sem biblioteca). Só usa a chave PÚBLICA (publishable);
   a proteção dos dados vem das regras RLS do banco (supabase/schema.sql). Nunca coloque a chave secret/service_role aqui. */
(function (w) {
  'use strict';
  var A = w.Eleva && w.Eleva.auth, CFG = (w.ELEVA_AUTH || {}).supabase || {};
  if (!A || !CFG.url || !CFG.chave) return;
  var URL = CFG.url.replace(/\/+$/, ''), KEY = CFG.chave, SK = 'eleva-sb-sessao';
  var cb = null, sess = null, user = null, pend = null, rec = false, timer = null;

  function err(code, msg) { var e = new Error(msg || code); e.code = code; return e; }
  function lerSess() { try { return JSON.parse(localStorage.getItem(SK) || 'null'); } catch (e) { return null; } }
  function gravaSess(s) { sess = s; try { if (s) localStorage.setItem(SK, JSON.stringify(s)); else localStorage.removeItem(SK); } catch (e) {} }

  function api(path, o) {
    o = o || {}; var h = { apikey: KEY, 'Content-Type': 'application/json' };
    if (o.token) h.Authorization = 'Bearer ' + o.token;
    return fetch(URL + path, { method: o.method || 'POST', headers: h, body: o.body ? JSON.stringify(o.body) : undefined }).then(function (r) {
      return r.text().then(function (t) {
        var j = null; try { j = t ? JSON.parse(t) : null; } catch (e) {}
        if (!r.ok) throw mapa(r.status, j || {});
        return j;
      });
    }, function () { throw err('rede'); });
  }
  function mapa(status, j) {
    var c = j.error_code || j.code || '', m = String(j.msg || j.message || j.error_description || '');
    if (status === 429 || /rate_limit/.test(c)) return err('limite');
    if (c === 'invalid_credentials' || /invalid login/i.test(m)) return err('credenciais');
    if (c === 'email_not_confirmed' || /not confirmed/i.test(m)) return err('email_nao_confirmado', 'Confirme seu e-mail para entrar. Enviamos um link para a sua caixa de entrada.');
    if (c === 'user_already_exists' || c === 'email_exists') return err('email_existe');
    if (c === 'weak_password') return err('senha_fraca');
    if (/same_password/.test(c)) return err('senha_igual', 'A nova senha precisa ser diferente da atual.');
    if (status >= 500) return err('desconhecido', 'Erro no servidor do banco. (detalhe: ' + [status, c, m].filter(Boolean).join(' · ').slice(0, 200) + ')');
    var det = [status, c, m].filter(Boolean).join(' · ').slice(0, 200);
    try { console.warn('[auth] erro do Supabase:', status, j); } catch (e) {}
    return err('desconhecido', 'Não foi possível concluir. Tente novamente. (detalhe: ' + det + ')');
  }

  /* ---------- usuário e perfil ---------- */
  function base(u) {
    var m = u.user_metadata || {};
    return { id: u.id, nome: m.nome || m.full_name || m.name || (u.email || '').split('@')[0], apelido: m.apelido || '', email: u.email || '', foto: m.avatar_url || '', verificado: !!(u.email_confirmed_at || u.confirmed_at) };
  }
  function carregaPerfil(u) {
    var b = base(u); if (!b.verificado) return Promise.resolve(b);
    var h = { headers: { apikey: KEY, Authorization: 'Bearer ' + sess.access_token } };
    return Promise.all([
      fetch(URL + '/rest/v1/profiles?select=nome,apelido,foto,suspenso&id=eq.' + encodeURIComponent(u.id), h).then(function (r) { return r.ok ? r.json() : []; }).catch(function () { return []; }),
      fetch(URL + '/rest/v1/admins?select=user_id,dono&user_id=eq.' + encodeURIComponent(u.id), h).then(function (r) { if (r.ok) return r.json(); return r.text().then(function (t) { b.admErro = r.status + ' ' + t.slice(0, 140); return []; }); }).catch(function () { b.admErro = 'sem conexão'; return []; })
    ]).then(function (x) { var p = x[0] && x[0][0]; if (p) { b.nome = p.nome || b.nome; b.apelido = p.apelido || b.apelido; b.foto = p.foto || b.foto; b.suspenso = !!p.suspenso; } b.admin = !!(x[1] && x[1].length); b.dono = !!(x[1] && x[1][0] && x[1][0].dono); return b; });
  }
  function aplica(s) {
    gravaSess(s); clearTimeout(timer);
    if (!s) { user = null; cb && cb(null); return Promise.resolve(); }
    var ms = Math.max(5000, s.expires_at * 1000 - Date.now() - 60000); timer = setTimeout(renova, ms);
    return carregaPerfil(s.user).then(function (u) { user = u; pend = null; cb && cb(u); });
  }
  function nova(j) { return { access_token: j.access_token, refresh_token: j.refresh_token, expires_at: j.expires_at || Math.floor(Date.now() / 1000) + (j.expires_in || 3600), user: j.user }; }
  function renova() {
    var s = sess || lerSess(); if (!s || !s.refresh_token) return Promise.resolve(false);
    return api('/auth/v1/token?grant_type=refresh_token', { body: { refresh_token: s.refresh_token } }).then(function (j) { return aplica(nova(j)).then(function () { return true; }); })
      .catch(function (e) { if (e.code === 'rede') return false; return aplica(null).then(function () { return false; }); });
  }

  /* ---------- retorno de links (confirmação, recuperação, Google) ---------- */
  function leHash() {
    var h = location.hash.replace(/^#/, ''); if (!/(^|&)(access_token|error)=/.test(h)) return null;
    var p = {}; h.split('&').forEach(function (kv) { var i = kv.indexOf('='); if (i > 0) p[kv.slice(0, i)] = decodeURIComponent(kv.slice(i + 1).replace(/\+/g, ' ')); });
    history.replaceState(null, '', location.pathname + location.search); return p;
  }

  A.registrar('supabase', {
    disponivel: true,
    init: function (f) {
      cb = f; var h = leHash(), s = lerSess();
      w.addEventListener('storage', function (e) { if (e.key === SK) { var n = lerSess(); if (!n) { user = null; sess = null; cb(null); } else { sess = n; aplica(n); } } });
      if (h && h.access_token) {
        rec = h.type === 'recovery';
        return api('/auth/v1/user', { method: 'GET', token: h.access_token }).then(function (u) {
          return aplica({ access_token: h.access_token, refresh_token: h.refresh_token, expires_at: Math.floor(Date.now() / 1000) + (+h.expires_in || 3600), user: u });
        }).catch(function () { cb(null); });
      }
      if (h && h.error) A._erroLink = h.error_description || h.error;
      if (!s) return cb(null);
      sess = s;
      if (s.expires_at * 1000 - Date.now() < 60000) return renova().then(function (ok) { if (!ok && !user) cb(null); });
      aplica(s);
    },
    emRecuperacao: function () { return rec; },
    token: function () { return sess && sess.access_token; },
    /* chamadas autenticadas ao banco (as regras RLS e as funções admin_* decidem o que cada conta pode) */
    rpc: function (nome, corpo) { return api('/rest/v1/rpc/' + nome, { token: sess && sess.access_token, body: corpo || {} }); },
    rest: function (metodo, caminho, corpo, extra) {
      var h = { apikey: KEY, 'Content-Type': 'application/json', Authorization: 'Bearer ' + (sess && sess.access_token) }; if (extra) Object.keys(extra).forEach(function (k) { h[k] = extra[k]; });
      return fetch(URL + '/rest/v1/' + caminho, { method: metodo, headers: h, body: corpo ? JSON.stringify(corpo) : undefined }).then(function (r) { return r.text().then(function (t) { var j = null; try { j = t ? JSON.parse(t) : null; } catch (e) {} if (!r.ok) throw mapa(r.status, j || {}); return j; }); }, function () { throw err('rede'); });
    },
    signInGoogle: function () { location.href = URL + '/auth/v1/authorize?provider=google&redirect_to=' + encodeURIComponent(location.origin + location.pathname); return new Promise(function () {}); },
    signInEmail: function (email, senha) {
      return api('/auth/v1/token?grant_type=password', { body: { email: email, password: senha } }).then(function (j) { return aplica(nova(j)); }).catch(function (e) {
        if (e.code === 'email_nao_confirmado') { pend = { id: 'pend', nome: email.split('@')[0], apelido: '', email: email, foto: '', verificado: false }; user = pend; cb(pend); return; }
        throw e;
      });
    },
    signUp: function (d) {
      return api('/rest/v1/rpc/apelido_disponivel', { body: { p_apelido: d.apelido } }).catch(function (e) { if (e.code === 'rede') throw e; return true; }).then(function (ok) {
        if (ok === false) throw err('apelido_em_uso');
        return api('/auth/v1/signup', { body: { email: d.email, password: d.senha, data: { nome: d.nome, apelido: d.apelido }, gotrue_meta_security: {} } });
      }).then(function (j) {
        if (j.access_token) return aplica(nova(j));
        var u = j.user || j; if (u.identities && !u.identities.length) throw err('email_existe');
        pend = { id: u.id || 'pend', nome: d.nome, apelido: d.apelido, email: d.email, foto: '', verificado: false }; user = pend; cb(pend);
      });
    },
    sendReset: function (email) { return api('/auth/v1/recover', { body: { email: email }, }).then(function () {}); },
    resendVerification: function () { var e = (user || pend || {}).email; if (!e) return Promise.reject(err('desconhecido', 'Informe o e-mail novamente.')); return api('/auth/v1/resend', { body: { type: 'signup', email: e } }).then(function () {}); },
    refresh: function () { var s = lerSess(); if (!s) return Promise.resolve(); return renova().then(function () {}); },
    updatePassword: function (senha) { return api('/auth/v1/user', { method: 'PUT', token: sess && sess.access_token, body: { password: senha } }).then(function () { rec = false; }); },
    signOut: function () { var t = sess && sess.access_token; gravaSess(null); user = null; pend = null; clearTimeout(timer); if (t) api('/auth/v1/logout', { token: t }).catch(function () {}); cb && cb(null); return Promise.resolve(); }
  });
})(window);
