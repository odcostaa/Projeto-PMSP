/* Interface de contas do Eleva PMSP: landing, entrar, criar conta, recuperar senha, verificação de e-mail,
   card de login ao tentar usar o app sem conta e menu do usuário. Só interface: os dados vêm de Eleva.auth. */
(function (w, d) {
  'use strict';
  var E = w.Eleva, A = E && E.auth; if (!A) return;
  var $ = function (id) { return d.getElementById(id); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var S = { entrou: false, tela: null, modal: null, ocupado: false, stats: null, foco: null, decidiu: false };
  var ICON = {
    google: '<svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.5l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.6 5.9c4.4-4.1 7-10.1 7-17.6z"/><path fill="#FBBC05" d="M10.5 28.7a14.5 14.5 0 0 1 0-9.4l-7.9-6.1a24 24 0 0 0 0 21.6l7.9-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.6-5.9c-2.1 1.4-4.9 2.3-8.3 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z"/></svg>',
    eye: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/></svg>',
    ok: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>'
  };

  /* ---------- números reais para a landing ---------- */
  function carregaStats() {
    if (S.stats) return Promise.resolve(S.stats);
    return fetch('questoes.json').then(function (r) { return r.json(); }).then(function (q) {
      var ex = {}, mt = {}; q.forEach(function (x) { ex[x.exam] = 1; mt[x.materia] = 1; });
      S.stats = { q: q.length, p: Object.keys(ex).length, m: Object.keys(mt).length }; return S.stats;
    }).catch(function () { S.stats = { q: 0, p: 0, m: 0 }; return S.stats; });
  }

  /* ---------- formulário (usado na página e no card) ---------- */
  function campo(ctx, id, rot, tipo, extra) {
    extra = extra || {}; var fid = 'a-' + ctx + '-' + id;
    return '<div class="af-f"><label for="' + fid + '">' + rot + '</label><div class="af-in">' +
      '<input id="' + fid + '" name="' + id + '" type="' + tipo + '" ' + (extra.ac ? 'autocomplete="' + extra.ac + '" ' : '') + (extra.ph ? 'placeholder="' + esc(extra.ph) + '" ' : '') + (extra.max ? 'maxlength="' + extra.max + '" ' : '') + 'aria-describedby="' + fid + '-e" spellcheck="false" autocapitalize="none" required>' +
      (tipo === 'password' ? '<button type="button" class="af-eye" data-auth="eye" aria-label="Mostrar ou ocultar a senha" aria-pressed="false">' + ICON.eye + '</button>' : '') +
      '</div>' + (extra.dica ? '<small class="af-dica">' + extra.dica + '</small>' : '') + '<small class="af-err" id="' + fid + '-e" role="alert"></small></div>';
  }
  function aviso() { return A.disponivel() ? (A.demo ? '<div class="af-note demo" role="note"><b>Modo de teste</b> — o banco de dados ainda não foi conectado; esta conta vale só neste navegador.</div>' : '') : '<div class="af-note" role="note"><b>Login em breve.</b> As contas ainda estão sendo ativadas. Enquanto isso você pode explorar as questões sem conta.</div>'; }
  function form(modo, ctx) {
    var off = !A.disponivel() ? ' disabled' : '';
    if (modo === 'novasenha') {
      return '<h2 class="af-h" id="af-t-' + ctx + '">Criar nova senha</h2><p class="af-p">Escolha uma nova senha para a sua conta.</p>' +
        '<form class="af" data-form="novasenha" data-ctx="' + ctx + '" novalidate>' + campo(ctx, 'senha', 'Nova senha', 'password', { ac: 'new-password', ph: 'Mínimo 8 caracteres, com letras e números' }) +
        '<div class="af-geral" id="a-' + ctx + '-g" role="alert" aria-live="polite"></div><button class="af-btn pri" type="submit">Salvar nova senha</button></form>';
    }
    if (modo === 'recuperar') {
      return '<h2 class="af-h" id="af-t-' + ctx + '">Recuperar senha</h2><p class="af-p">Informe o e-mail da conta. Enviaremos um link para criar uma nova senha.</p>' + aviso() +
        '<form class="af" data-form="recuperar" data-ctx="' + ctx + '" novalidate>' + campo(ctx, 'email', 'E-mail', 'email', { ac: 'email', ph: 'voce@email.com' }) +
        '<div class="af-geral" id="a-' + ctx + '-g" role="alert" aria-live="polite"></div><button class="af-btn pri" type="submit"' + off + '>Enviar link</button></form>' +
        '<p class="af-rodape"><a href="#/entrar" data-auth="tela:entrar">Voltar para entrar</a></p>';
    }
    var cad = modo === 'cadastro';
    return '<div class="af-tabs" role="tablist" aria-label="Acesso"><button role="tab" type="button" data-auth="tela:entrar" aria-selected="' + !cad + '">Entrar</button><button role="tab" type="button" data-auth="tela:cadastro" aria-selected="' + cad + '">Criar conta</button></div>' +
      '<h2 class="af-h" id="af-t-' + ctx + '">' + (cad ? 'Crie sua conta' : 'Bem-vindo de volta') + '</h2>' +
      '<p class="af-p">' + (cad ? 'Salve seu progresso, faça simulados e estude com a IA.' : 'Entre para continuar de onde parou.') + '</p>' + aviso() +
      (A.temGoogle() ? '<button class="af-btn goo" type="button" data-auth="google"' + off + '>' + ICON.google + ' Continuar com o Google</button><div class="af-ou"><span>ou com e-mail</span></div>' : '') +
      '<form class="af" data-form="' + modo + '" data-ctx="' + ctx + '" novalidate>' +
      (cad ? campo(ctx, 'nome', 'Nome', 'text', { ac: 'name', ph: 'Seu nome completo', max: 60 }) + campo(ctx, 'apelido', 'Apelido público', 'text', { ac: 'username', ph: 'ex.: soldado_silva', max: 20, dica: 'É o nome que outros alunos verão. 3 a 20 caracteres: letras, números e _.' }) : '') +
      campo(ctx, 'email', 'E-mail', 'email', { ac: 'email', ph: 'voce@email.com' }) +
      campo(ctx, 'senha', 'Senha', 'password', { ac: cad ? 'new-password' : 'current-password', ph: cad ? 'Mínimo 8 caracteres, com letras e números' : 'Sua senha' }) +
      (cad ? '<div class="af-forca" id="a-' + ctx + '-forca" aria-hidden="true"><i></i><i></i><i></i><i></i></div>' +
        '<label class="af-chk"><input type="checkbox" name="termos" required> <span>Li e aceito os <a href="#" data-auth="doc:termos">Termos de uso</a> e a <a href="#" data-auth="doc:privacidade">Política de privacidade</a>.</span></label><small class="af-err" id="a-' + ctx + '-termos-e" role="alert"></small>' : '<p class="af-esq"><a href="#/recuperar" data-auth="tela:recuperar">Esqueci minha senha</a></p>') +
      '<div class="af-geral" id="a-' + ctx + '-g" role="alert" aria-live="polite"></div>' +
      '<button class="af-btn pri" type="submit"' + off + '>' + (cad ? 'Criar conta' : 'Entrar') + '</button></form>' +
      '<p class="af-rodape">' + (cad ? 'Já tem conta? <a href="#/entrar" data-auth="tela:entrar">Entrar</a>' : 'Novo por aqui? <a href="#/cadastro" data-auth="tela:cadastro">Criar conta grátis</a>') + '</p>';
  }
  function verificar(ctx) {
    var u = A.usuario() || {};
    return '<div class="af-ver"><div class="af-mail" aria-hidden="true">✉</div><h2 class="af-h" id="af-t-' + ctx + '">Confirme seu e-mail</h2>' +
      '<p class="af-p">Enviamos um link de confirmação para <b>' + esc(u.email || 'seu e-mail') + '</b>. Abra o e-mail e clique no link para liberar o app. Confira também a caixa de spam.</p>' +
      '<div class="af-geral" id="a-' + ctx + '-g" role="alert" aria-live="polite"></div>' +
      '<button class="af-btn pri" type="button" data-auth="jaconfirmei">Já confirmei</button>' +
      '<button class="af-btn" type="button" data-auth="reenviar" id="a-' + ctx + '-re">Reenviar e-mail</button>' +
      '<p class="af-rodape"><a href="#" data-auth="sair">Usar outra conta</a></p></div>';
  }

  /* ---------- páginas ---------- */
  var DOCS = {
    termos: ['Termos de uso', '<p><b>Modelo para revisão.</b> O Eleva PMSP é uma plataforma independente de estudos, sem vínculo com a Polícia Militar do Estado de São Paulo nem com a VUNESP.</p><p>As questões vêm de provas anteriores e podem conter erros de extração: confira sempre com o gabarito e o caderno oficiais. Questões marcadas como "inédita (IA)" são geradas por inteligência artificial, imitam o padrão da banca e podem conter imprecisões.</p><p>Você é responsável por manter sua senha em sigilo e por usar a plataforma de forma lícita e respeitosa. Contas que prejudiquem outros alunos podem ser suspensas.</p>'],
    privacidade: ['Política de privacidade', '<p><b>Modelo para revisão (LGPD).</b> Coletamos nome, apelido público, e-mail e seu histórico de estudo (respostas, anotações, simulados) para prover o serviço.</p><p>Seu e-mail e senha não são exibidos a outros alunos; o apelido e a foto podem ser públicos. Você pode pedir a correção ou a exclusão dos seus dados a qualquer momento.</p><p>Usamos provedores terceirizados de autenticação, banco de dados e inteligência artificial para operar o serviço. Não vendemos seus dados.</p>']
  };
  function landing() {
    var st = S.stats || { q: 0, p: 0, m: 0 }, lg = A.logado(), uu = A.usuario() || {};
    var n = function (v, r) { return v ? '<div class="ld-n"><b>' + v + '</b><span>' + r + '</span></div>' : ''; };
    var rec = [['Questões reais da VUNESP', 'Provas anteriores do Soldado PM-SP, com gabarito, texto de apoio e figuras, organizadas por matéria.'], ['Simulados no padrão da banca', 'Oficial com 60 questões e 4 horas, ou personalizado. Misture questões reais e inéditas geradas por IA.'], ['Busca por sentido', 'Procure por assunto, não só por palavra: a IA entende sinônimos e o que a resolução exige.'], ['Explicação passo a passo', 'Entenda por que a alternativa é a certa e por que as outras estão erradas, de forma direta.'], ['Desempenho e revisão', 'Veja seus acertos por matéria e refaça o que errou ou o que já esqueceu.'], ['Anotações e marcadores', 'Marque questões, escreva observações e volte nelas quando precisar.']];
    var faq = [['Preciso de conta para usar?', 'Você pode explorar as questões sem conta. Para responder, fazer simulados, usar a IA e salvar seu progresso, é preciso entrar.'], ['As questões são oficiais?', 'Vêm das provas anteriores aplicadas pela VUNESP. Confira sempre com o gabarito oficial: pode haver falhas de extração. As questões de IA têm selo "inédita".'], ['Meus dados ficam seguros?', 'Cada conta acessa apenas o próprio histórico. O apelido é o único dado exibido a outros alunos.'], ['Funciona no celular?', 'Sim. O site se adapta a telas pequenas e tem modo claro e escuro.']];
    return '<header class="ld-top"><div class="ld-in"><a class="ld-brand" href="#/inicio">Eleva <small>PMSP</small></a><nav class="ld-nav">' + (lg ? '<button class="af-link" data-auth="sair">Sair</button><button class="af-btn pri sm" data-auth="explorar">Ir para o app</button>' : '<button class="af-link" data-auth="tela:entrar">Entrar</button><button class="af-btn pri sm" data-auth="tela:cadastro">Criar conta</button>') + '</nav></div></header>' +
      '<section class="ld-hero"><div class="ld-in ld-grid"><div><p class="ld-eyebrow">' + (lg ? 'Olá, ' + esc(uu.apelido || uu.nome || '') + '!' : 'Preparação para Soldado PM-SP') + '</p><h1>Eleva PMSP, o melhor site de estudos para o Soldado PM.</h1><p class="ld-sub">Questões reais da VUNESP, simulados no padrão da banca e uma IA que explica cada resposta sem enrolação. Evolua prova após prova.</p>' +
      '<div class="ld-cta">' + (lg ? '<button class="af-btn pri lg" data-auth="explorar">Continuar estudando</button>' : '<button class="af-btn pri lg" data-auth="tela:cadastro">Criar conta grátis</button><button class="af-btn ghost lg" data-auth="explorar">Explorar sem conta</button>') + '</div>' +
      '<div class="ld-nums">' + n(st.q, 'questões') + n(st.p, 'provas') + n(st.m, 'matérias') + '</div></div>' +
      '<div class="ld-card" aria-hidden="true"><small>Exemplo ilustrativo</small><b>Qual alternativa está de acordo com a norma-padrão?</b><ul><li><i>A</i> Alternativa de exemplo</li><li class="on"><i>B</i> Alternativa de exemplo ' + ICON.ok + '</li><li><i>C</i> Alternativa de exemplo</li></ul><div class="ld-ia"><span class="spin"></span> A IA explica por que a B está certa</div></div></div></section>' +
      '<section class="ld-sec"><div class="ld-in"><h2>Tudo para estudar com foco</h2><div class="ld-feat">' + rec.map(function (r) { return '<article><h3>' + r[0] + '</h3><p>' + r[1] + '</p></article>'; }).join('') + '</div></div></section>' +
      '<section class="ld-sec alt"><div class="ld-in"><h2>Como funciona</h2><ol class="ld-steps"><li><b>1</b><div><h3>Crie sua conta</h3><p>Com Google ou e-mail, em menos de um minuto.</p></div></li><li><b>2</b><div><h3>Resolva e confira</h3><p>Responda, veja o gabarito e entenda o porquê com a IA.</p></div></li><li><b>3</b><div><h3>Acompanhe e refaça</h3><p>Veja seu desempenho por matéria e refaça o que precisa.</p></div></li></ol></div></section>' +
      '<section class="ld-sec"><div class="ld-in narrow"><h2>Perguntas frequentes</h2>' + faq.map(function (f) { return '<details><summary>' + f[0] + '</summary><p>' + f[1] + '</p></details>'; }).join('') + '</div></section>' +
      '<section class="ld-fim"><div class="ld-in"><h2>Pronto para evoluir?</h2>' + (lg ? '<button class="af-btn pri lg" data-auth="explorar">Continuar estudando</button>' : '<button class="af-btn pri lg" data-auth="tela:cadastro">Criar conta grátis</button> <button class="af-btn ghost lg" data-auth="explorar">Explorar sem conta</button>') + '</div></section>' +
      '<footer class="ld-foot"><div class="ld-in"><span>© Eleva PMSP · Plataforma independente, sem vínculo com a Polícia Militar ou a VUNESP.</span><span><a href="#" data-auth="doc:termos">Termos</a> · <a href="#" data-auth="doc:privacidade">Privacidade</a></span></div></footer>';
  }
  function paginaAuth(modo) {
    var f = modo === 'verificar' ? verificar('p') : form(modo, 'p');
    return '<header class="ld-top"><div class="ld-in"><a class="ld-brand" href="#/inicio" data-auth="tela:land">Eleva <small>PMSP</small></a><nav class="ld-nav"><button class="af-link" data-auth="explorar">Explorar sem conta</button></nav></div></header>' +
      '<main class="au-main"><section class="au-side" aria-hidden="true"><h2>Estude com método.<br>Evolua a cada prova.</h2><ul><li>' + ICON.ok + ' Questões reais da VUNESP</li><li>' + ICON.ok + ' Simulados no padrão da banca</li><li>' + ICON.ok + ' Explicação direta feita por IA</li><li>' + ICON.ok + ' Seu desempenho sempre salvo</li></ul></section>' +
      '<section class="au-card" role="region" aria-labelledby="af-t-p">' + f + '</section></main>';
  }

  /* ---------- montagem ---------- */
  function raiz() { var r = $('eleva-auth'); if (!r) { r = d.createElement('div'); r.id = 'eleva-auth'; r.hidden = true; d.body.insertBefore(r, d.body.firstChild); } return r; }
  function mostrar(tela) {
    var r = raiz(); r.classList.toggle('troca', !r.hidden && !!S.tela && !!tela && tela !== 'land' && S.tela !== 'land'); S.tela = tela;
    if (!tela) { d.body.classList.remove('auth-tela'); if (r.hidden) return; r.classList.add('saindo'); clearTimeout(mostrar.t); mostrar.t = setTimeout(function () { if (!S.tela) { r.hidden = true; r.innerHTML = ''; } r.classList.remove('saindo'); }, 230); return; }
    clearTimeout(mostrar.t); r.classList.remove('saindo');
    if (tela === 'land') { r.innerHTML = landing(); carregaStats().then(function (s) { if (S.tela === 'land' && !S.statsOk) { S.statsOk = 1; r.innerHTML = landing(); } }); }
    else r.innerHTML = paginaAuth(tela);
    r.hidden = false; d.body.classList.add('auth-tela'); w.scrollTo(0, 0);
    var i = r.querySelector('input:not([type=checkbox])'); if (i && tela !== 'land') i.focus({ preventScroll: true });
  }
  function irParaTela(t) {
    if (S.modal) fecharModal(true);
    if (t === 'land') { history.replaceState(null, '', location.pathname + location.search + '#/inicio'); return mostrar('land'); }
    history.replaceState(null, '', location.pathname + location.search + '#/' + t);
    mostrar(t);
  }
  function fecharTudo() {
    if (S.modal) fecharModal(); mostrar(null);
    if (/^#\//.test(location.hash)) history.replaceState(null, '', location.pathname + location.search);
  }

  /* ---------- card de login (modal) ---------- */
  function abrirModal(motivo, modo) {
    var u = A.usuario();
    var jaAberto = !!S.modal; S.foco = jaAberto ? S.foco : d.activeElement; S.modal = modo || (u && !u.verificado ? 'verificar' : 'entrar');
    var m = $('eleva-gate'); if (!m) { m = d.createElement('div'); m.id = 'eleva-gate'; d.body.appendChild(m); }
    m.classList.toggle('troca', jaAberto);
    var corpo = S.modal === 'verificar' ? verificar('m') : form(S.modal, 'm');
    m.innerHTML = '<div class="gt-bg" data-auth="fechar"></div><div class="gt-card" role="dialog" aria-modal="true" aria-labelledby="af-t-m"><button class="gt-x" type="button" data-auth="fechar" aria-label="Fechar">×</button>' +
      (motivo ? '<div class="gt-motivo">' + esc(motivo) + '</div>' : '') + corpo + '<p class="af-rodape"><a href="#" data-auth="explorar-fechar">Continuar explorando sem conta</a></p></div>';
    m.hidden = false; d.body.classList.add('gt-aberto'); S.motivo = motivo;
    var i = m.querySelector('input:not([type=checkbox])'); if (i) i.focus({ preventScroll: true });
  }
  function fecharModal(sem) {
    var m = $('eleva-gate'); if (m) { m.hidden = true; m.innerHTML = ''; } S.modal = null; d.body.classList.remove('gt-aberto');
    if (!sem && S.foco && S.foco.focus) try { S.foco.focus(); } catch (e) {}
  }
  function trocaModal(modo) { abrirModal(S.motivo, modo); }

  /* ---------- envio dos formulários ---------- */
  function ctxEl(el) { return el.closest('#eleva-gate') || $('eleva-auth'); }
  function erroCampo(f, nome, msg) { var e = f.querySelector('#a-' + f.dataset.ctx + '-' + nome + '-e'), i = f.querySelector('[name=' + nome + ']'); if (e) e.textContent = msg || ''; if (i) i.setAttribute('aria-invalid', msg ? 'true' : 'false'); return !msg; }
  function valida(f) {
    var m = f.dataset.form, v = A.validar, ok = true, fd = function (n) { var i = f.querySelector('[name=' + n + ']'); return i ? i.value : ''; };
    if (m === 'cadastro') { ok = erroCampo(f, 'nome', v.nome(fd('nome'))) && ok; ok = erroCampo(f, 'apelido', v.apelido(fd('apelido'))) && ok; }
    if (m !== 'novasenha') ok = erroCampo(f, 'email', v.email(fd('email'))) && ok;
    if (m !== 'recuperar') ok = erroCampo(f, 'senha', (m === 'cadastro' || m === 'novasenha') ? v.senha(fd('senha')) : (fd('senha') ? '' : 'Informe a senha.')) && ok;
    if (m === 'cadastro') { var t = f.querySelector('[name=termos]'), te = f.querySelector('#a-' + f.dataset.ctx + '-termos-e'); te.textContent = t.checked ? '' : 'Aceite os termos para criar a conta.'; ok = t.checked && ok; }
    if (!ok) { var p = f.querySelector('[aria-invalid=true]'); if (p) p.focus(); }
    return ok;
  }
  function ocupar(f, on) { S.ocupado = on; f.querySelectorAll('button,input').forEach(function (b) { if (b.type !== 'checkbox' || true) b.disabled = on || !A.disponivel(); }); var b = f.querySelector('.pri'); if (b) { if (on) { b.dataset.t = b.textContent; b.innerHTML = '<span class="spin"></span> Aguarde…'; } else if (b.dataset.t) b.textContent = b.dataset.t; } }
  function geral(ctx, msg, tipo) { var g = $('a-' + ctx + '-g'); if (g) { g.textContent = msg || ''; g.className = 'af-geral' + (msg ? ' ' + (tipo || 'erro') : ''); } }
  async function enviar(f) {
    if (S.ocupado || !valida(f)) return;
    var m = f.dataset.form, ctx = f.dataset.ctx, v = function (n) { return (f.querySelector('[name=' + n + ']') || {}).value || ''; };
    geral(ctx, ''); ocupar(f, true);
    try {
      if (m === 'novasenha') { await A.updatePassword(v('senha')); toast('Senha alterada com sucesso.'); fecharTudo(); }
      else if (m === 'recuperar') { await A.sendReset(v('email').trim()); geral(ctx, 'Se este e-mail tiver conta, você receberá um link para criar uma nova senha.', 'ok'); }
      else if (m === 'cadastro') await A.signUp({ nome: v('nome').trim(), apelido: v('apelido').trim(), email: v('email').trim(), senha: v('senha') });
      else await A.signInEmail(v('email').trim(), v('senha'));
    } catch (e) {
      if (e.code === 'apelido_em_uso') erroCampo(f, 'apelido', A.mensagem(e)); else geral(ctx, A.mensagem(e));
    } finally { ocupar(f, false); }
  }

  /* ---------- reação à sessão ---------- */
  var ultimo = undefined;
  function aoMudarUsuario(u) {
    if (A.ehAdmin() && !E.adminCarregado && !$('adm-js')) { var sc = d.createElement('script'); sc.id = 'adm-js'; sc.src = 'js/auth/admin.js'; d.body.appendChild(sc); }
    var antes = ultimo; ultimo = u ? u.id + (u.verificado ? 'v' : 'n') : null;
    pintaNav();
    if (u && u.verificado && A.emRecuperacao()) { S.decidiu = true; if (S.tela !== 'novasenha') mostrar('novasenha'); return; }
    if (u && !u.verificado) { if (S.modal) trocaModal('verificar'); else if (S.tela) mostrar('verificar'); else if (!S.decidiu) mostrar('verificar'); }
    else if (u && S.tela === 'land') { if (antes !== ultimo) mostrar('land'); }
    else if (u) { var teveTela = S.tela || S.modal; if (teveTela) S.entrou = true; fecharTudo(); if (antes !== ultimo && teveTela) toast('Bem-vindo, ' + (u.apelido || u.nome) + '!'); }
    else if (antes && antes !== null && A.exigeLogin()) { S.entrou = false; mostrar('land'); }
    if (!S.decidiu) {
      S.decidiu = true;
      var h = location.hash, mapa = { '#/entrar': 'entrar', '#/cadastro': 'cadastro', '#/recuperar': 'recuperar', '#/inicio': 'land' };
      if (A._erroLink) { toast('Link inválido ou expirado. Peça um novo.'); A._erroLink = null; }
      if (!u && mapa[h]) mostrar(mapa[h]);
      else if (A.exigeLogin() && !S.entrou && !(u && !u.verificado)) mostrar('land');
    }
  }
  function toast(t) { var e = $('eleva-toast'); if (!e) { e = d.createElement('div'); e.id = 'eleva-toast'; e.setAttribute('role', 'status'); d.body.appendChild(e); } e.textContent = t; e.className = 'on'; clearTimeout(toast.t); toast.t = setTimeout(function () { e.className = ''; }, 3500); }

  /* ---------- barra do topo ---------- */
  function pintaNav() {
    d.body.classList.toggle('eleva-anon', A.exigeLogin() && !A.logado());
    var nav = d.querySelector('.nav .in'); if (!nav) return; var s = $('nav-user'); if (!s) { s = d.createElement('div'); s.id = 'nav-user'; nav.appendChild(s); }
    var u = A.usuario();
    if (u && u.verificado) {
      var ini = (u.apelido || u.nome || '?').charAt(0).toUpperCase();
      s.innerHTML = '<button class="nu-btn" data-auth="menu" aria-haspopup="true" aria-expanded="false"><span class="nu-av">' + (u.foto ? '<img src="' + esc(u.foto) + '" alt="">' : esc(ini)) + '</span><span class="nu-nome">' + esc(u.apelido || u.nome) + '</span></button>' +
        '<div class="nu-menu" hidden><div class="nu-id"><b>' + esc(u.nome) + '</b><small>' + esc(u.email) + '</small></div><button type="button" data-auth="sair">Sair</button></div>';
    } else {
      s.innerHTML = '<button class="af-link" data-auth="tela:entrar">Entrar</button><button class="af-btn pri sm" data-auth="tela:cadastro">Criar conta</button>';
    }
  }

  /* ---------- porteiro: ações que exigem conta ---------- */
  var PORTAS = [
    ['[data-let],[data-resp]', 'Entre para responder questões e salvar seu desempenho.'],
    ['[data-act="mar"],[data-act="not"],[data-salvar="nota"]', 'Entre para salvar marcadores e anotações na sua conta.'],
    ['[data-act="com"],[data-ia],[data-chat],#sem-go', 'Entre para usar a explicação e a busca com IA.'],
    ['[data-a="iniciar"],[data-a="continuar"],[data-a="refazer"]', 'Entre para fazer simulados e guardar seu histórico.']
  ];
  function porteiro(ev) {
    if (!A.exigeLogin() || A.logado() || ev.target.closest('#eleva-gate,#eleva-auth')) return;
    for (var i = 0; i < PORTAS.length; i++) {
      if (ev.target.closest && ev.target.closest(PORTAS[i][0])) { ev.preventDefault(); ev.stopImmediatePropagation(); abrirModal(PORTAS[i][1]); return; }
    }
  }
  d.addEventListener('click', porteiro, true);
  d.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape' && S.modal) return fecharModal();
    if (ev.key === 'Enter' && !ev.shiftKey && ev.target && (/^chat-/.test(ev.target.id || '') || ev.target.id === 'sem-in') && A.exigeLogin() && !A.logado()) { ev.preventDefault(); ev.stopImmediatePropagation(); abrirModal('Entre para usar a explicação e a busca com IA.'); }
    if (ev.key === 'Tab' && S.modal) {
      var els = Array.prototype.filter.call($('eleva-gate').querySelectorAll('a[href],button:not([disabled]),input:not([disabled])'), function (x) { return x.offsetParent; });
      if (!els.length) return; var a = els[0], z = els[els.length - 1];
      if (ev.shiftKey && d.activeElement === a) { ev.preventDefault(); z.focus(); } else if (!ev.shiftKey && d.activeElement === z) { ev.preventDefault(); a.focus(); }
    }
  }, true);

  /* ---------- eventos da interface ---------- */
  d.addEventListener('click', function (ev) {
    var el = ev.target.closest('[data-auth]'); if (!el) { var mm = $('nav-user') && $('nav-user').querySelector('.nu-menu'); if (mm && !mm.hidden && !ev.target.closest('#nav-user')) { mm.hidden = true; } return; }
    var a = el.dataset.auth; ev.preventDefault();
    var emModal = !!el.closest('#eleva-gate');
    if (a.indexOf('tela:') === 0) { var t = a.slice(5); if (emModal && t !== 'land') return abrirModal(S.motivo, t); return irParaTela(t); }
    if (a === 'fechar') return fecharModal();
    if (a.indexOf('gate:') === 0) return abrirModal(a.slice(5), 'entrar');
    if (a === 'explorar' || a === 'explorar-fechar') { S.entrou = true; if (A.usuario() && !A.usuario().verificado && a === 'explorar') { /* mantém aviso */ } return fecharTudo(); }
    if (a === 'eye') { var i = el.parentNode.querySelector('input'); i.type = i.type === 'password' ? 'text' : 'password'; el.setAttribute('aria-pressed', String(i.type === 'text')); return; }
    if (a === 'google') { var ctx = emModal ? 'm' : 'p', root = ctxEl(el); el.disabled = true; geral(ctx, ''); A.signInGoogle().catch(function (e) { geral(ctx, A.mensagem(e)); }).then(function () { el.disabled = !A.disponivel(); }); return; }
    if (a === 'sair') { var mn = $('nav-user').querySelector('.nu-menu'); if (mn) mn.hidden = true; return A.signOut().then(function () { if (!A.exigeLogin()) fecharTudo(); }); }
    if (a === 'menu') { var m = $('nav-user').querySelector('.nu-menu'); m.hidden = !m.hidden; el.setAttribute('aria-expanded', String(!m.hidden)); return; }
    if (a === 'jaconfirmei') { var c = emModal ? 'm' : 'p'; geral(c, 'Verificando…', 'ok'); return A.refresh().then(function () { if (!A.logado()) geral(c, 'Ainda não encontramos a confirmação. Clique no link do e-mail e tente de novo.'); }).catch(function (e) { geral(c, A.mensagem(e)); }); }
    if (a === 'reenviar') { var c2 = emModal ? 'm' : 'p'; el.disabled = true; return A.resendVerification().then(function () { geral(c2, 'E-mail reenviado. Pode levar alguns minutos.', 'ok'); var s = 30, tx = el.textContent; (function tk() { el.textContent = 'Reenviar em ' + s + 's'; if (s-- > 0) setTimeout(tk, 1000); else { el.textContent = tx; el.disabled = false; } })(); }).catch(function (e) { geral(c2, A.mensagem(e)); el.disabled = false; }); }
    if (a.indexOf('doc:') === 0) { var doc = DOCS[a.slice(4)]; var dlg = $('eleva-doc'); if (!dlg) { dlg = d.createElement('div'); dlg.id = 'eleva-doc'; d.body.appendChild(dlg); } dlg.innerHTML = '<div class="gt-bg" data-auth="fechardoc"></div><div class="gt-card doc" role="dialog" aria-modal="true" aria-label="' + esc(doc[0]) + '"><button class="gt-x" data-auth="fechardoc" aria-label="Fechar">×</button><h2 class="af-h">' + esc(doc[0]) + '</h2>' + doc[1] + '</div>'; dlg.hidden = false; return; }
    if (a === 'fechardoc') { $('eleva-doc').hidden = true; return; }
  });
  d.addEventListener('submit', function (ev) { var f = ev.target.closest('form[data-form]'); if (f) { ev.preventDefault(); enviar(f); } });
  d.addEventListener('input', function (ev) {
    var i = ev.target; if (!i.closest || !i.closest('form[data-form]')) return;
    if (i.name === 'senha' && i.closest('form').dataset.form === 'cadastro') { var f = A.validar.forca(i.value), b = $('a-' + i.closest('form').dataset.ctx + '-forca'); if (b) b.dataset.n = i.value ? f || 1 : 0; }
    var e = i.closest('form').querySelector('#a-' + i.closest('form').dataset.ctx + '-' + i.name + '-e'); if (e && e.textContent) { e.textContent = ''; i.setAttribute('aria-invalid', 'false'); }
  });
  w.addEventListener('hashchange', function () {
    var mapa = { '#/entrar': 'entrar', '#/cadastro': 'cadastro', '#/recuperar': 'recuperar', '#/inicio': 'land' }, t = mapa[location.hash];
    if (t && !A.logado()) mostrar(t); else if (!location.hash && S.tela && S.tela !== 'verificar') mostrar(null);
  });

  var bd = d.querySelector('.brand'); if (bd) { bd.style.cursor = 'pointer'; bd.addEventListener('click', function () { if (A.exigeLogin()) irParaTela('land'); }); }
  var dv = $('v-d'); if (dv && !$('d-lock')) { var lk = d.createElement('div'); lk.id = 'd-lock'; lk.className = 'box'; lk.innerHTML = '<b>Seu desempenho fica salvo na sua conta.</b><p>Entre ou crie uma conta para responder questões e acompanhar seus acertos por matéria.</p><div class="acoes"><button class="af-btn pri sm" data-auth="gate:Entre ou crie uma conta para ver seu desempenho.">Entrar ou criar conta</button></div>'; dv.insertBefore(lk, dv.firstChild); }
  A.onChange(aoMudarUsuario);
  if (!$('nav-user')) pintaNav();
  E.authUI = { abrir: abrirModal, landing: function () { irParaTela('land'); } };
})(window, document);
