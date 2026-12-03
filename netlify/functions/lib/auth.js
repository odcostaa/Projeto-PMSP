'use strict';
/* Autenticação das Functions: valida o token do Supabase enviado pelo navegador (Authorization: Bearer ...).
   Só usa a chave PUBLISHABLE (pública). O papel de admin vem da tabela public.admins, lida com o token do próprio usuário
   (RLS: cada um só enxerga a própria linha) — não existe senha de admin nem chave secreta aqui. */
const { erro, chave } = require('./common');

const SB_URL = (process.env.SUPABASE_URL || 'https://jksswjyewhqfqpxjlsgs.supabase.co').replace(/\/+$/, '');
const SB_KEY = process.env.SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_Q4n6yTcYzVPUd55V2yU8dA_eahd2LAW';
const cache = new Map();   // token -> { u, t }
const janelas = new Map(); // limite por conta: chave -> { n, t }
let limiteCache = { v: 0, t: 0 };

function tokenDe(event) { const h = event.headers.authorization || event.headers.Authorization || ''; const m = /^Bearer\s+(\S{20,4000})$/.exec(h); return m ? m[1] : ''; }
async function sb(path, token) {
  const r = await fetch(SB_URL + path, { headers: { apikey: SB_KEY, Authorization: 'Bearer ' + token, Accept: 'application/json' } });
  return { ok: r.ok, status: r.status, json: await r.json().catch(() => null) };
}

/* Devolve { id, email, admin } ou lança 401/403. Resultado em cache por 60 s. */
async function usuario(event) {
  const token = tokenDe(event);
  if (!token) throw erro('login', 401, 'Entre na sua conta para usar este recurso.');
  const c = cache.get(token); if (c && Date.now() - c.t < 60000) return c.u;
  const r = await sb('/auth/v1/user', token);
  if (!r.ok || !r.json || !r.json.id) throw erro('login', 401, 'Sessão inválida ou expirada. Entre novamente.');
  if (!(r.json.email_confirmed_at || r.json.confirmed_at)) throw erro('email', 403, 'Confirme seu e-mail para usar este recurso.');
  const id = r.json.id;
  const [a, p] = await Promise.all([sb('/rest/v1/admins?select=user_id&user_id=eq.' + encodeURIComponent(id), token), sb('/rest/v1/profiles?select=suspenso&id=eq.' + encodeURIComponent(id), token)]);
  if (p.ok && p.json && p.json[0] && p.json[0].suspenso) throw erro('suspensa', 403, 'Esta conta está suspensa.');
  const u = { id, email: r.json.email || '', admin: !!(a.ok && Array.isArray(a.json) && a.json.length) };
  cache.set(token, { u, t: Date.now() });
  if (cache.size > 500) cache.delete(cache.keys().next().value);
  return u;
}
async function admin(event) { const u = await usuario(event); if (!u.admin) throw erro('admin', 403, 'Acesso restrito ao administrador.'); return u; }

/* ---------- limite por conta (por minuto) e uso da IA ---------- */
async function limitePorMinuto() {
  if (limiteCache.t && Date.now() - limiteCache.t < 60000) return limiteCache.v;
  let v = 0; try { v = parseInt(await chave.lerConfig('limite_ia'), 10) || 0; } catch (e) { /* padrão */ }
  limiteCache = { v: v || Number(process.env.RATE_PROXY_PER_MIN) || 150, t: Date.now() };
  return limiteCache.v;
}
function invalidaLimite() { limiteCache = { v: 0, t: 0 }; }
async function limitarConta(u, nome) {
  const max = await limitePorMinuto(), k = nome + ':' + u.id, agora = Date.now(); let j = janelas.get(k);
  if (!j || agora - j.t > 60000) { j = { n: 0, t: agora }; janelas.set(k, j); }
  if (++j.n > max) throw erro('rate_limit', 429, 'Você atingiu o limite de uso da IA por minuto. Aguarde um instante.');
  if (janelas.size > 2000) janelas.clear();
}

/* contagem diária aproximada (agrupada em memória, gravada a cada ~15 s) */
const pend = { dia: '', total: 0, por: {}, t: 0 };
function hoje() { return new Date(Date.now() - 3 * 3600 * 1000).toISOString().slice(0, 10); }
async function registrarUso(u) {
  const d = hoje(); if (pend.dia && pend.dia !== d) await descarregar(true);
  pend.dia = d; pend.total++; pend.por[u.id] = pend.por[u.id] || { n: 0, e: u.email }; pend.por[u.id].n++;
  if (Date.now() - pend.t > 15000) await descarregar();
}
async function descarregar() {
  if (!pend.total) { pend.t = Date.now(); return; }
  const dia = pend.dia, add = { total: pend.total, por: pend.por }; pend.total = 0; pend.por = {}; pend.t = Date.now();
  try {
    const atual = (await chave.lerJSON('uso_' + dia)) || { total: 0, por: {} };
    atual.total += add.total;
    Object.keys(add.por).forEach(k => { const a = atual.por[k] || { n: 0, e: add.por[k].e }; a.n += add.por[k].n; atual.por[k] = a; });
    await chave.gravarJSON('uso_' + dia, atual);
  } catch (e) { console.error('[uso] gravação:', e && e.message); }
}
async function exigirLogin(event, nome) {
  const u = await usuario(event); await limitarConta(u, nome); await registrarUso(u); return u;
}

module.exports = { usuario, admin, exigirLogin, limitePorMinuto, invalidaLimite, descarregar, hoje };
