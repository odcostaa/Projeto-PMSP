/* Camada de contas do Eleva PMSP, independente do banco.
   A interface (authUI.js) só conversa com Eleva.auth. Para ligar o Firebase/Supabase, crie js/auth/adapter-<nome>.js
   chamando Eleva.auth.registrar('<nome>', adaptador) e troque `provedor` em auth.config.js.
   Contrato do adaptador:
     init(onUser)            -> chame onUser(usuario|null) agora e sempre que a sessão mudar
     signInGoogle()          -> abre o fluxo do Google
     signInEmail(email, senha)
     signUp({nome, apelido, email, senha})   (o adaptador envia o e-mail de verificação e reserva o apelido único)
     sendReset(email)
     resendVerification()
     refresh()               -> relê o usuário (para "já confirmei meu e-mail")
     signOut()
   usuario = { id, nome, apelido, email, foto, verificado }
   Erros: lance Error com .code em: credenciais, email_existe, senha_fraca, apelido_em_uso, popup_bloqueado, rede, limite, indisponivel
   Segurança: nunca guarde senha no navegador; a proteção real dos dados é feita pelas regras do banco, não por esta interface. */
(function (w) {
  'use strict';
  var E = (w.Eleva = w.Eleva || {}), CFG = w.ELEVA_AUTH || { provedor: 'nenhum' };
  var DEMO = /[?&]demo=1\b/.test(location.search);

  function err(code, msg) { var e = new Error(msg || code); e.code = code; return e; }
  var MSG = {
    indisponivel: 'O login ainda não está ativo neste site.', credenciais: 'E-mail ou senha incorretos.',
    email_existe: 'Já existe uma conta com este e-mail. Entre ou recupere a senha.', senha_fraca: 'Escolha uma senha mais forte.',
    apelido_em_uso: 'Este apelido já está em uso. Escolha outro.', popup_bloqueado: 'O navegador bloqueou a janela do Google. Libere pop-ups e tente de novo.',
    rede: 'Sem conexão com o servidor. Verifique a internet e tente de novo.', limite: 'Muitas tentativas. Aguarde um pouco e tente novamente.'
  };
  function msgDe(e) { return (e && MSG[e.code]) || (e && e.code && !e.message ? MSG.rede : (e && e.message)) || 'Algo deu errado. Tente novamente.'; }

  /* ---------- validações (só experiência de uso; o banco valida de novo) ---------- */
  var V = {
    nome: function (s) { s = (s || '').trim(); return s.length < 2 ? 'Informe seu nome.' : s.length > 60 ? 'Nome muito longo (máx. 60).' : ''; },
    apelido: function (s) { s = (s || '').trim(); return !/^[A-Za-z0-9_]{3,20}$/.test(s) ? 'Apelido de 3 a 20 caracteres: letras, números e _ (sem espaços ou acentos).' : ''; },
    email: function (s) { s = (s || '').trim(); return !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s) || s.length > 120 ? 'Informe um e-mail válido.' : ''; },
    senha: function (s) { s = s || ''; return s.length < 8 ? 'A senha precisa ter ao menos 8 caracteres.' : s.length > 72 ? 'Senha muito longa (máx. 72).' : !/[A-Za-z]/.test(s) || !/[0-9]/.test(s) ? 'Use letras e números na senha.' : ''; },
    forca: function (s) { s = s || ''; var n = 0; if (s.length >= 8) n++; if (s.length >= 12) n++; if (/[a-z]/.test(s) && /[A-Z]/.test(s)) n++; if (/[0-9]/.test(s) && /[^A-Za-z0-9]/.test(s)) n++; return Math.min(4, n); }
  };

  /* ---------- adaptadores ---------- */
  var AD = {};
  AD.nenhum = { disponivel: false, init: function (cb) { cb(null); }, signInGoogle: no, signInEmail: no, signUp: no, sendReset: no, resendVerification: no, refresh: function () { return Promise.resolve(); }, signOut: function () { return Promise.resolve(); } };
  function no() { return Promise.reject(err('indisponivel')); }

  /* Demonstração (?demo=1): SEM banco, sessão só nesta aba. Serve apenas para ver o fluxo; nunca guarda senha. */
  AD.demo = (function () {
    var cb = null, K = 'eleva-demo-user';
    function ler() { try { return JSON.parse(localStorage.getItem(K) || 'null'); } catch (e) { return null; } }
    function gravar(u) { try { if (u) localStorage.setItem(K, JSON.stringify(u)); else localStorage.removeItem(K); } catch (e) {} cb && cb(u); }
    var espera = function (v) { return new Promise(function (ok) { setTimeout(function () { ok(v); }, 500); }); };
    return {
      disponivel: true, demo: true,
      init: function (f) { cb = f; cb(ler()); },
      signInGoogle: function () { return espera().then(function () { gravar({ id: 'demo-g', nome: 'Aluno Demonstração', apelido: 'aluno_demo', email: 'aluno@exemplo.com', foto: '', verificado: true }); }); },
      signInEmail: function (email) { return espera().then(function () { var u = ler(); if (!u || u.email !== email) u = { id: 'demo-e', nome: email.split('@')[0], apelido: email.split('@')[0].replace(/[^A-Za-z0-9_]/g, '').slice(0, 20) || 'aluno', email: email, foto: '', verificado: true }; gravar(u); }); },
      signUp: function (d) { return espera().then(function () { if (/^(admin|eleva)$/i.test(d.apelido)) throw err('apelido_em_uso'); gravar({ id: 'demo-s', nome: d.nome, apelido: d.apelido, email: d.email, foto: '', verificado: false }); }); },
      sendReset: function () { return espera(); },
      resendVerification: function () { return espera(); },
      updatePassword: function () { return espera(); },
      refresh: function () { var u = ler(); if (u && !u.verificado) { u.verificado = true; gravar(u); } return Promise.resolve(); },
      signOut: function () { gravar(null); return Promise.resolve(); }
    };
  })();

  /* ---------- API pública ---------- */
  var adapter = null, user = null, ouvintes = [], pronto = false;
  function escolher() { var n = (DEMO || CFG.provedor === 'demo') ? 'demo' : (CFG.provedor || 'nenhum'); return AD[n] ? n : 'nenhum'; }
  function emitir() { ouvintes.slice().forEach(function (f) { try { f(user); } catch (e) { console.error('[auth]', e); } }); }
  function envolve(fn) {
    return function () {
      var a = arguments;
      return Promise.resolve().then(function () { return adapter[fn].apply(adapter, a); }).catch(function (e) {
        if (e && e.code) throw e;
        throw err(/fetch|network|Failed/i.test(String(e && e.message)) ? 'rede' : 'desconhecido', msgDe(e));
      });
    };
  }
  var A = {
    validar: V, mensagem: msgDe, demo: DEMO || CFG.provedor === 'demo',
    registrar: function (nome, impl) { AD[nome] = impl; if (escolher() === nome && adapter !== impl) A.iniciar(); },
    iniciar: function () {
      var nome = escolher(); adapter = AD[nome]; pronto = false;
      adapter.init(function (u) { user = u || null; pronto = true; emitir(); });
    },
    disponivel: function () { return !!(adapter && adapter.disponivel); },
    /* o app só bloqueia ações quando há um provedor ativo (evita travar o site antes da integração) */
    exigeLogin: function () { return A.disponivel(); },
    usuario: function () { return user; },
    temGoogle: function () { return A.disponivel() && CFG.google !== false; },
    emRecuperacao: function () { return !!(adapter && adapter.emRecuperacao && adapter.emRecuperacao()); },
    token: function () { return adapter && adapter.token ? adapter.token() : null; },
    headers: function () { var t = A.token(); return t ? { Authorization: 'Bearer ' + t } : {}; },
    ehAdmin: function () { return !!(user && user.verificado && user.admin); },
    rpc: function (n, b) { return adapter && adapter.rpc ? adapter.rpc(n, b) : Promise.reject(err('indisponivel')); },
    rest: function (m, c, b, x) { return adapter && adapter.rest ? adapter.rest(m, c, b, x) : Promise.reject(err('indisponivel')); },
    updatePassword: function (s) { return adapter && adapter.updatePassword ? envolve('updatePassword')(s) : Promise.reject(err('indisponivel')); },
    logado: function () { return !!(user && user.verificado); },
    onChange: function (f) { ouvintes.push(f); if (pronto) f(user); return function () { ouvintes = ouvintes.filter(function (x) { return x !== f; }); }; },
    signInGoogle: envolve('signInGoogle'), signInEmail: envolve('signInEmail'), signUp: envolve('signUp'), sendReset: envolve('sendReset'),
    resendVerification: envolve('resendVerification'), refresh: envolve('refresh'), signOut: envolve('signOut')
  };
  E.auth = A;
  A.iniciar();
})(window);
