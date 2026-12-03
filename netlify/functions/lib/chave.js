'use strict';
/* Chave do Gemini guardada no BANCO do site (Netlify Blobs), com fallback para a variável GEMINI_API_KEY.
   Assim a chave é trocada pelo painel (Configurações → Administrador), sem novo deploy e sem ir ao navegador. */
let blobs = null;
try { blobs = require('@netlify/blobs'); } catch (e) { /* módulo ausente: só variável de ambiente */ }

let cache = { v: '', fonte: 'nenhuma', t: 0 };

function conectar(event) { try { if (blobs && blobs.connectLambda) blobs.connectLambda(event); } catch (e) { /* fora da Netlify */ } }
function loja() { return blobs.getStore('pmsp-config'); }

async function lerChave() {
  if (cache.t && Date.now() - cache.t < 60000) return cache;
  let v = '', fonte = 'nenhuma';
  if (blobs) { try { v = String((await loja().get('gemini_key')) || '').trim(); if (v) fonte = 'banco'; } catch (e) { console.error('[blobs] leitura:', e && e.message); } }
  if (!v && process.env.GEMINI_API_KEY) { v = process.env.GEMINI_API_KEY.trim(); fonte = 'variavel'; }
  cache = { v, fonte, t: Date.now() };
  return cache;
}
async function salvarChave(k) { if (!blobs) throw new Error('Banco indisponível (@netlify/blobs).'); await loja().set('gemini_key', k); cache = { v: '', fonte: 'nenhuma', t: 0 }; }
async function removerChave() { if (!blobs) throw new Error('Banco indisponível (@netlify/blobs).'); await loja().delete('gemini_key'); cache = { v: '', fonte: 'nenhuma', t: 0 }; }

/* Configurações simples e contadores (JSON) no mesmo banco do site. */
async function lerConfig(k) { if (!blobs) return null; return await loja().get(k); }
async function gravarConfig(k, v) { if (!blobs) throw new Error('Banco indisponível (@netlify/blobs).'); await loja().set(k, String(v)); }
async function lerJSON(k) { if (!blobs) return null; try { return await loja().get(k, { type: 'json' }); } catch (e) { return null; } }
async function gravarJSON(k, v) { if (!blobs) return; await loja().setJSON(k, v); }

module.exports = { conectar, lerChave, salvarChave, removerChave, lerConfig, gravarConfig, lerJSON, gravarJSON };
