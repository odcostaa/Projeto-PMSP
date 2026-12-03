#!/bin/bash
# uso: bash scripts/sync_repo.sh "mensagem do commit"
# /home/claude/site e /home/claude/scripts são a área de trabalho. O repo é a fonte da verdade para o que OUTRAS sessões mexem
# (netlify/, README, package.json...). NUNCA copia do repo para a área de trabalho (isso já apagou edições uma vez).
set -e
R=/home/claude/projeto-pmsp
cd $R
git pull -q --ff-only origin main 2>/dev/null || { echo "ERRO: não deu para atualizar do GitHub (conflito?). Nada foi enviado."; exit 1; }
# detecta alterações feitas por outras sessões em arquivos de código que a área de trabalho também tem
for f in index.html js css; do
  if [ -e /home/claude/site/$f ] && ! diff -rq $R/site/$f /home/claude/site/$f >/dev/null 2>&1; then CH=1; fi
done
rm -rf $R/site $R/scripts; cp -a /home/claude/site $R/site
cp -a /home/claude/scripts $R/scripts; rm -rf $R/scripts/__pycache__ $R/scripts/srv.py
# arquivos do servidor ficam no repo; a cópia de trabalho em /home/claude/netlify é espelho
for x in netlify supabase package.json netlify.toml README.md; do [ -e /home/claude/$x ] && rm -rf $R/$x && cp -a /home/claude/$x $R/$x; done
git add -A
if git diff --cached --quiet; then echo "sem mudanças"; exit 0; fi
git -c user.name="Claude" -c user.email="noreply@anthropic.com" commit -q -m "$1

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01H7oynzvDZS63FWqAaV8AGe"
git push -q origin main && echo enviado
