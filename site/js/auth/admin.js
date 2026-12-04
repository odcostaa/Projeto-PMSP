/* PAINEL ADMIN — carregado SOMENTE quando a conta logada está na tabela public.admins (aba e seção nem existem no HTML).
   Esconder a aba é só conveniência: a proteção real está no servidor (funções admin_* do banco e a Function config-ia
   conferem o papel de admin a cada chamada, com o token da conta). */
(function (w, d) {
  'use strict';
  var E = w.Eleva, A = E && E.auth; if (!A || E.adminCarregado) return; E.adminCarregado = true;
  var $ = function (id) { return d.getElementById(id); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var st = { filtro: 'todas', log: null, sub: 'geral', stats: null, uso: null, ia: null, lim: null, usuarios: null, total: 0, pag: 0, busca: '', msg: '', busy: false, erro: '' };
  var PAG = 25;

  function ln() { if (!$('adm-css')) { var l = d.createElement('link'); l.id = 'adm-css'; l.rel = 'stylesheet'; l.href = 'css/admin.css'; d.head.appendChild(l); } }
  function montar() {
    if ($('tab-a')) return; ln();
    var tc = $('tab-c'), b = d.createElement('button'); b.className = 'lk'; b.id = 'tab-a'; b.setAttribute('aria-selected', 'false'); b.textContent = 'Painel Admin';
    tc.parentNode.insertBefore(b, tc.nextSibling);
    var sec = d.createElement('section'); sec.id = 'v-a'; sec.hidden = true; sec.innerHTML = '<div class="box" id="adm"></div>';
    $('v-c').parentNode.insertBefore(sec, $('v-c').nextSibling);
    b.onclick = function () { E.bridge.aba('a'); abriu(); };
    $('adm').addEventListener('change', function (e) { if (e.target.id === 'adm-fil') { st.filtro = e.target.value; st.pag = 0; st.usuarios = null; render(); carregaUsuarios(); } });
    $('adm').addEventListener('click', clique); $('adm').addEventListener('submit', function (e) { e.preventDefault(); var f = e.target.closest('form[data-f]'); if (f) enviar(f); });
  }
  function desmontar() { ['tab-a', 'v-a'].forEach(function (i) { var e = $(i); if (e) e.remove(); }); if (E.bridge && E.bridge.abaAtual && E.bridge.abaAtual() === 'a') E.bridge.aba('q'); }

  /* ---------- chamadas ---------- */
  function fn(payload) {
    return fetch('/.netlify/functions/config-ia', { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, A.headers()), body: JSON.stringify(payload) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw new Error((j.erro && j.erro.message) || ('HTTP ' + r.status)); return j; }); });
  }
  function msgErro(e) { return /forbidden|42501/.test(String(e && e.message)) ? 'Acesso negado: esta conta não é administradora.' : (e && e.message) || 'Erro inesperado.'; }
  function carregaGeral() {
    st.erro = ''; render();
    return Promise.all([A.rpc('admin_stats'), fn({ acao: 'uso' }).catch(function () { return null; }), fetch('/.netlify/functions/config-ia').then(function (r) { return r.json(); }).catch(function () { return null; })])
      .then(function (r) { st.stats = r[0]; st.uso = r[1]; st.ia = r[2]; render(); }).catch(function (e) { st.erro = msgErro(e); render(); });
  }
  function carregaUsuarios() {
    A.rpc('admin_listar_usuarios', { p_busca: st.busca, p_filtro: st.filtro, p_limite: PAG, p_offset: st.pag * PAG }).then(function (l) { st.usuarios = l || []; st.total = l && l[0] ? Number(l[0].total) : 0; st.erro = ''; render(); })
      .catch(function (e) { st.erro = msgErro(e); render(); });
  }
  function carregaIA() {
    st.erro = ''; render();
    Promise.all([fetch('/.netlify/functions/config-ia').then(function (r) { return r.json(); }), fn({ acao: 'limite_get' }), fn({ acao: 'uso' })])
      .then(function (r) { st.ia = r[0]; st.lim = r[1].limite; st.uso = r[2]; render(); }).catch(function (e) { st.erro = msgErro(e); render(); });
  }
  function carregaLog() { A.rest('GET', 'admin_log?select=em,admin_email,acao,alvo_email,detalhe&order=em.desc&limit=50').then(function (l) { st.log = l || []; st.erro = ''; render(); }).catch(function (e) { st.erro = msgErro(e); render(); }); }
  function abriu() { if (st.sub === 'geral') carregaGeral(); else if (st.sub === 'contas') carregaUsuarios(); else if (st.sub === 'log') carregaLog(); else carregaIA(); }

  /* ---------- gráficos simples (SVG) ---------- */
  function ultimosDias(n, lista, chave) {
    var m = {}; (lista || []).forEach(function (x) { m[x.d] = Number(x.n != null ? x.n : x.total) || 0; });
    var out = [], hoje = new Date(Date.now() - 3 * 3600 * 1000);
    for (var i = n - 1; i >= 0; i--) { var k = new Date(hoje.getTime() - i * 86400000).toISOString().slice(0, 10); out.push({ d: k, n: m[k] || 0 }); }
    return out;
  }
  function barras(serie, titulo) {
    var max = Math.max.apply(null, serie.map(function (x) { return x.n; }).concat([1])), W = 300, H = 90, bw = W / serie.length, total = serie.reduce(function (a, x) { return a + x.n; }, 0);
    var r = serie.map(function (x, i) { var h = Math.round((x.n / max) * (H - 18)); return '<rect x="' + (i * bw + 2) + '" y="' + (H - 14 - h) + '" width="' + (bw - 4) + '" height="' + Math.max(h, x.n ? 2 : 0) + '" rx="2" fill="var(--blue)"><title>' + x.d.split('-').reverse().slice(0, 2).join('/') + ': ' + x.n + '</title></rect>'; }).join('');
    return '<figure class="ad-fig"><figcaption><b>' + esc(titulo) + '</b><span>' + total + ' no período</span></figcaption><svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(titulo) + '">' + r +
      '<text x="0" y="' + (H - 2) + '" class="ad-ax">' + serie[0].d.split('-').reverse().slice(0, 2).join('/') + '</text><text x="' + W + '" y="' + (H - 2) + '" text-anchor="end" class="ad-ax">' + serie[serie.length - 1].d.split('-').reverse().slice(0, 2).join('/') + '</text></svg></figure>';
  }
  var card = function (v, r, dica) { return '<div class="ad-card"><b>' + esc(v) + '</b><span>' + esc(r) + '</span>' + (dica ? '<small>' + esc(dica) + '</small>' : '') + '</div>'; };
  var dt = function (s) { if (!s) return '—'; var x = new Date(s); return isNaN(x) ? '—' : x.toLocaleDateString('pt-BR') + ' ' + x.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); };

  /* ---------- telas ---------- */
  function vGeral() {
    var s = st.stats; if (!s) return '<p class="muted"><span class="spin"></span>Carregando…</p>';
    var usoHoje = st.uso && st.uso.dias ? st.uso.dias[st.uso.dias.length - 1].total : 0;
    return '<div class="ad-grid">' + card(s.contas, 'Contas') + card(s.novas_24h, 'Novas em 24 h') + card(s.novas_7d, 'Novas em 7 dias') + card(s.confirmadas, 'E-mails confirmados') + card(s.suspensas, 'Suspensas') +
      card(s.ativos_7d, 'Ativas em 7 dias') + card(s.respostas, 'Respostas registradas') + card((s.acerto_pct || 0) + '%', 'Taxa de acerto') + card(s.simulados, 'Simulados') + card(usoHoje, 'Chamadas de IA hoje') + '</div>' +
      '<div class="ad-charts">' + barras(ultimosDias(14, s.cadastros_14d), 'Novas contas (14 dias)') + barras(ultimosDias(14, s.respostas_14d), 'Respostas (14 dias)') + (st.uso && st.uso.dias ? barras(ultimosDias(7, st.uso.dias), 'Chamadas de IA (7 dias)') : '') + '</div>' +
      (!s.respostas ? '<p class="muted">Respostas, acertos e simulados aparecem aqui quando o histórico do aluno for sincronizado com a conta (próxima etapa). Contas e uso da IA já são reais.</p>' : '') +
      '<p class="muted">O contador de IA é aproximado (agrupado a cada ~15 s).</p>';
  }
  function acoesConta(u) {
    var eu = (A.usuario() || {}).id === u.id, h = '';
    if (eu || u.dono) return '<span class="muted">—</span>';
    if (st.souDono && u.verificado && !u.suspenso) h += '<button class="btn sec sm" data-adm="' + esc(u.id) + '" data-val="' + (!u.admin) + '">' + (u.admin ? 'Remover admin' : 'Tornar admin') + '</button> ';
    if (!u.admin) h += '<button class="btn sec sm" data-susp="' + esc(u.id) + '" data-val="' + (!u.suspenso) + '">' + (u.suspenso ? 'Reativar' : 'Suspender') + '</button> ';
    if (!u.admin && u.suspenso) h += '<button class="btn sec sm ad-perigo" data-del="' + esc(u.id) + '" data-ap="' + esc(u.apelido) + '">Excluir</button>';
    return h;
  }
  var FILTROS = [['todas', 'Todas as contas'], ['verificadas', 'E-mail verificado'], ['nao_verificadas', 'E-mail não verificado'], ['suspensas', 'Suspensas'], ['admins', 'Administradores']];
  function vLog() {
    var l = st.log; if (!l) return '<p class="muted"><span class="spin"></span>Carregando…</p>';
    var nome = { conceder_admin: 'Concedeu admin', remover_admin: 'Removeu admin', suspender: 'Suspendeu', reativar: 'Reativou', excluir_conta: 'Excluiu conta' };
    return '<p class="muted">Últimas 50 ações de administradores. Esse registro não pode ser alterado pelo site.</p><div class="ad-tabela"><table><thead><tr><th>Quando</th><th>Quem</th><th>Ação</th><th>Conta</th></tr></thead><tbody>' + (l.length ? l.map(function (x) { return '<tr><td>' + dt(x.em) + '</td><td>' + esc(x.admin_email) + '</td><td>' + esc(nome[x.acao] || x.acao) + '</td><td>' + esc(x.alvo_email) + '</td></tr>'; }).join('') : '<tr><td colspan="4" class="muted">Nenhuma ação registrada ainda.</td></tr>') + '</tbody></table></div>';
  }
  function vContas() {
    var l = st.usuarios, pgs = Math.max(1, Math.ceil(st.total / PAG));
    var tb = !l ? '<tr><td colspan="7" class="muted"><span class="spin"></span>Carregando…</td></tr>' : !l.length ? '<tr><td colspan="7" class="muted">Nenhuma conta encontrada.</td></tr>' : l.map(function (u) {
      return '<tr><td><b>' + esc(u.apelido) + '</b>' + (u.dono ? ' <span class="ad-tag">dono</span>' : u.admin ? ' <span class="ad-tag">admin</span>' : '') + (u.verificado ? '' : ' <span class="ad-tag ad-warn">e-mail não confirmado</span>') + (u.suspenso ? ' <span class="ad-tag ad-bad">suspensa</span>' : '') + '<br><small class="muted">' + esc(u.nome) + '</small></td><td>' + esc(u.email) + '</td><td>' + dt(u.criado_em) + '</td><td>' + dt(u.ultimo_acesso) + '</td><td>' + u.respostas + '</td>' +
        '<td class="ad-acoes">' + acoesConta(u) + '</td></tr>';
    }).join('');
    return '<form class="acoes ad-busca" data-f="busca"><select id="adm-fil" class="sel" style="width:auto;min-width:200px" aria-label="Filtrar contas">' + FILTROS.map(function (f) { return '<option value="' + f[0] + '"' + (st.filtro === f[0] ? ' selected' : '') + '>' + f[1] + '</option>'; }).join('') + '</select><input id="adm-q" type="search" placeholder="Buscar por apelido, nome ou e-mail" value="' + esc(st.busca) + '"><button class="btn" type="submit">Buscar</button></form>' +
      '<div class="ad-tabela"><table><thead><tr><th>Conta</th><th>E-mail</th><th>Cadastro</th><th>Último acesso</th><th>Respostas</th><th></th></tr></thead><tbody>' + tb + '</tbody></table></div>' +
      '<div class="ad-pag"><button class="btn sec sm" data-pag="-1"' + (st.pag <= 0 ? ' disabled' : '') + '>← Anterior</button><span class="muted">Página ' + (st.pag + 1) + ' de ' + pgs + ' · ' + st.total + ' contas</span><button class="btn sec sm" data-pag="1"' + (st.pag + 1 >= pgs ? ' disabled' : '') + '>Próxima →</button></div>';
  }
  function vIA() {
    var ia = st.ia || {}, top = st.uso && st.uso.topo_hoje || [];
    return '<h3>Chave geral do Gemini</h3><p>Status: ' + (ia.ativa ? '<b class="ad-ok">ativa</b> (fonte: ' + (ia.fonte === 'banco' ? 'banco do site' : 'variável do servidor') + ')' : '<b>sem chave cadastrada</b>') + '. Uma única chave atende todas as contas; cada conta tem o seu próprio limite de uso.</p>' +
      '<form class="acoes" data-f="chave"><span class="ad-chave"><input id="adm-key" type="password" autocomplete="off" spellcheck="false" placeholder="Nova chave (AIza… ou AQ.…)"><button type="button" class="ad-eye" data-eye="1" aria-label="Mostrar ou ocultar a chave" aria-pressed="false">👁</button></span>' +
      '<button class="btn" type="submit"' + (st.busy ? ' disabled' : '') + '>Salvar chave</button><button class="btn sec" type="button" data-ia="testar"' + (st.busy ? ' disabled' : '') + '>Testar conexão</button><button class="btn sec" type="button" data-ia="remover"' + (st.busy ? ' disabled' : '') + '>Remover</button></form>' +
      '<p class="muted">A chave é guardada no banco do site e nunca é enviada ao navegador de ninguém. Trocar aqui vale na hora, sem novo deploy.</p>' +
      '<h3>Limite de uso por conta</h3><form class="acoes" data-f="limite"><label for="adm-lim">Chamadas de IA por minuto, por conta</label><input id="adm-lim" type="number" min="1" max="2000" value="' + esc(st.lim || '') + '" style="max-width:120px"><button class="btn" type="submit">Salvar limite</button></form>' +
      '<h3>Uso da IA hoje (maiores consumidores)</h3>' + (top.length ? '<div class="ad-tabela"><table><tbody>' + top.map(function (t) { return '<tr><td>' + esc(t.email || t.id) + '</td><td style="text-align:right">' + t.n + '</td></tr>'; }).join('') + '</tbody></table></div>' : '<p class="muted">Sem chamadas registradas hoje.</p>') +
      (st.uso && st.uso.dias ? barras(ultimosDias(7, st.uso.dias), 'Chamadas de IA (7 dias)') : '');
  }
  function render() {
    var el = $('adm'); if (!el) return;
    var sub = [['geral', 'Visão geral'], ['contas', 'Contas'], ['ia', 'IA e chave'], ['log', 'Registro']];
    el.innerHTML = '<div class="ad-top"><b>Painel Admin</b><span class="ad-tag">visível só para administradores</span></div>' +
      '<div class="ad-sub" role="tablist">' + sub.map(function (t) { return '<button role="tab" data-sub="' + t[0] + '" aria-selected="' + (st.sub === t[0]) + '">' + t[1] + '</button>'; }).join('') + '<button class="ad-ref" data-ref="1" title="Atualizar">↻ Atualizar</button></div>' +
      (st.erro ? '<p class="ad-erro" role="alert">' + esc(st.erro) + '</p>' : '') + (st.msg ? '<p class="ad-msg" role="status">' + esc(st.msg) + '</p>' : '') +
      '<div class="ad-corpo">' + (st.sub === 'geral' ? vGeral() : st.sub === 'contas' ? vContas() : st.sub === 'log' ? vLog() : vIA()) + '</div>';
  }

  /* ---------- ações ---------- */
  function clique(e) {
    var el;
    if ((el = e.target.closest('[data-sub]'))) { st.sub = el.dataset.sub; st.msg = ''; st.erro = ''; render(); return abriu(); }
    if (e.target.closest('[data-ref]')) { st.msg = ''; return abriu(); }
    if ((el = e.target.closest('[data-pag]'))) { st.pag = Math.max(0, st.pag + Number(el.dataset.pag)); st.usuarios = null; render(); return carregaUsuarios(); }
    if ((el = e.target.closest('[data-eye]'))) { var i = $('adm-key'); i.type = i.type === 'password' ? 'text' : 'password'; el.setAttribute('aria-pressed', String(i.type === 'text')); return; }
    if ((el = e.target.closest('[data-adm]'))) {
      var dar = el.dataset.val === 'true'; if (!w.confirm(dar ? 'Dar acesso de ADMINISTRADOR a esta conta? Ela poderá ver contas, suspender alunos e excluir contas suspensas.' : 'Remover o acesso de administrador desta conta?')) return;
      el.disabled = true; return A.rpc('admin_definir_admin', { p_user: el.dataset.adm, p_admin: dar }).then(function () { st.msg = dar ? 'Administrador adicionado.' : 'Administrador removido.'; carregaUsuarios(); }).catch(function (x) { st.erro = msgErro(x); render(); });
    }
    if ((el = e.target.closest('[data-del]'))) {
      var ap = el.dataset.ap, dig = w.prompt('Excluir a conta "' + ap + '" apaga login, respostas, anotações e simulados e NÃO pode ser desfeito.\nPara confirmar, digite o apelido da conta:'); if (dig === null) return;
      if (dig.trim() !== ap) { st.erro = 'Apelido não confere. Nada foi excluído.'; return render(); }
      el.disabled = true; return A.rpc('admin_excluir_conta', { p_user: el.dataset.del }).then(function () { st.msg = 'Conta excluída.'; st.erro = ''; carregaUsuarios(); }).catch(function (x) { st.erro = msgErro(x); render(); });
    }
    if ((el = e.target.closest('[data-susp]'))) {
      var sus = el.dataset.val === 'true'; if (sus && !w.confirm('Suspender esta conta? Ela perderá o acesso até ser reativada.')) return;
      el.disabled = true; return A.rpc('admin_suspender', { p_user: el.dataset.susp, p_suspenso: sus }).then(function () { st.msg = sus ? 'Conta suspensa.' : 'Conta reativada.'; carregaUsuarios(); }).catch(function (x) { st.erro = msgErro(x); render(); });
    }
    if ((el = e.target.closest('[data-ia]'))) {
      var ac = el.dataset.ia; if (ac === 'remover' && !w.confirm('Remover a chave? A IA para todas as contas para de funcionar até cadastrar outra.')) return;
      st.busy = true; st.msg = ac === 'testar' ? 'Testando…' : 'Removendo…'; st.erro = ''; render();
      return fn({ acao: ac }).then(function (r) { st.msg = ac === 'testar' ? 'IA funcionando: modelo ' + r.modelo + ', ' + r.ms + ' ms.' : 'Chave removida.'; }).catch(function (x) { st.msg = ''; st.erro = x.message; }).then(function () { st.busy = false; return carregaIA(); });
    }
  }
  function enviar(f) {
    var k = f.dataset.f;
    if (k === 'busca') { st.filtro = $('adm-fil').value; st.busca = ($('adm-q').value || '').trim(); st.pag = 0; st.usuarios = null; render(); return carregaUsuarios(); }
    if (k === 'chave') {
      var v = ($('adm-key').value || '').trim(); if (!v) { st.erro = 'Cole a chave do Gemini.'; return render(); }
      st.busy = true; st.msg = 'Salvando…'; st.erro = ''; render();
      return fn({ acao: 'salvar', chave: v }).then(function (r) { st.msg = 'Chave salva (' + r.final + '). Já vale para todas as contas.'; }).catch(function (x) { st.msg = ''; st.erro = x.message; }).then(function () { st.busy = false; return carregaIA(); });
    }
    if (k === 'limite') {
      return fn({ acao: 'limite_set', limite: $('adm-lim').value }).then(function (r) { st.lim = r.limite; st.msg = 'Limite salvo: ' + r.limite + ' chamadas por minuto por conta.'; st.erro = ''; render(); }).catch(function (x) { st.erro = x.message; render(); });
    }
  }

  A.onChange(function (u) { st.souDono = !!(u && u.dono); if (A.ehAdmin()) montar(); else desmontar(); });
})(window, document);
