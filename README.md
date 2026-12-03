# Projeto PMSP

App de estudos com questões anteriores das provas de Soldado PM (PMESP/PMSP, banca VUNESP): filtros por disciplina, ano e prova, tesoura (eliminar alternativa), correção pelo gabarito, painel de desempenho, anotações e explicação por IA (Gemini).

## Estrutura
- `site/` — o app publicado (HTML único, `questoes.json` e `img/`). É a pasta que o Netlify serve (`netlify.toml`).
- `scripts/` — pipeline que extrai as questões dos PDFs (pdfplumber, tesseract) e gera `site/`.

## Hospedar no Netlify
1. Netlify → *Add new site* → *Import from Git* → escolha este repositório.
2. Build command: vazio. Publish directory: `site` (já definido em `netlify.toml`).
3. Cada `git push` na branch `main` publica a nova versão.

## Como os dados são salvos
Fora do Claude, respostas, tesouras, anotações e histórico do chat ficam no `localStorage` do navegador (por aparelho). A chave do Gemini está em `site/index.html` (constante `G.key`): troque por uma chave sua (`AIza…`, aistudio.google.com/apikey) e mantenha o repositório privado.

## Atualizar o banco de questões
`bash scripts/run_all.sh` (precisa dos PDFs em `provas_zip/`, que não vão para o git).

## IA no servidor (busca semântica e Simulados)
As duas funcionalidades novas chamam o Gemini **por Netlify Functions**; a chave nunca vai para o navegador.
- `netlify/functions/semantic-search.js`: monta um índice compacto (id | matéria | resumo) do `questoes.json` e pede ao Gemini o reranking semântico do termo.
- `netlify/functions/generate-simulado.js`: gera questões inéditas no padrão VUNESP com exemplos reais da mesma matéria (few-shot) e saída JSON estruturada. Gera 1 a 3 questões por chamada; o front faz o lote.
- `site/js/`: `aiService.js` (chamadas), `useSemanticSearch.js` e `useSimulado.js` (estado), `searchUI.js` e `simuladoUI.js` (telas). `site/css/ai.css` usa as variáveis de tema existentes.
- Sem a API (ou fora da Netlify) o app segue funcionando: a busca cai para palavras-chave e o simulado usa só questões reais.

### Variáveis de ambiente (Netlify → Site configuration → Environment variables)
| Variável | Obrigatória | Descrição |
|---|---|---|
| `GEMINI_API_KEY` | não (reserva) | Chave do Google AI Studio (`AIza…`) ou do Vertex AI Express (`AQ.…`); o formato é detectado sozinho |
| `GEMINI_MODEL_SEARCH` | não | Padrão `gemini-3.5-flash-lite` |
| `GEMINI_MODEL_GENERATE` | não | Padrão `gemini-3.5-flash` |
| `RATE_SEARCH_PER_MIN` / `RATE_GENERATE_PER_MIN` | não | Limite por IP/minuto (padrão 15 e 40; vale por instância da function) |
| `ALLOWED_ORIGINS` | não | Origens extras permitidas (lista separada por vírgula) |

Depois de salvar a variável, faça um novo deploy. As functions têm timeout de 10 s no plano padrão da Netlify; por isso a geração é feita em lotes pequenos.

### Notas
- A nota de corte do diagnóstico é uma referência (`NOTA_CORTE_PCT = 50` em `site/js/useSimulado.js`); ajuste conforme o edital vigente.
- A distribuição do simulado oficial está em `OFICIAL` no mesmo arquivo.

### IA pessoal no navegador (busca por sentido e geração)
Se houver uma chave em **Configurações → API**, a busca por tema e a geração de questões inéditas usam essa chave direto no navegador (`site/js/aiClient.js`), sem o limite de 10 s das Functions. A busca faz 3 etapas: (1) a IA interpreta o termo (sinônimos, conceitos da resolução, matérias prováveis); (2) o app separa candidatas pelo texto completo e pelas matérias prováveis; (3) a IA julga o sentido de cada questão em lotes. Sem chave, ou se falhar, cai para as Functions do servidor e depois para palavras-chave. No simulado, questões que a IA não conseguiu gerar **nunca** são trocadas por questões reais.


### Chave da IA no banco (sem depender do usuário)
A chave do Gemini fica no **banco do próprio site (Netlify Blobs)**, não no navegador e não precisa estar nas variáveis do Netlify. Qualquer aparelho que abrir o site já usa a IA, sem cadastrar nada.
- **Admin:** não há mais senha nem `ADMIN_PASSWORD`. O administrador é a conta cadastrada na tabela `public.admins` (cole `supabase/instalar-tudo.sql` no SQL Editor e execute). Logado como admin, aparece a aba **Painel Admin** (contas, estatísticas, chave geral do Gemini, limite de uso). A chave é única para todas as contas e só o servidor a vê; a IA exige conta logada com e-mail confirmado. A checagem de admin é feita no servidor/banco a cada chamada.
- `netlify/functions/config-ia.js`: status público (nunca devolve a chave) e ações de administrador (salvar, remover, testar).
- `netlify/functions/gemini-proxy.js`: proxy usado pela explicação, chat, busca por sentido e geração de simulado. Protegido por mesma origem, limite por IP (`RATE_PROXY_PER_MIN`, padrão 150; um simulado oficial 100% IA faz cerca de 60 chamadas), teto de tokens e tamanho.
- `netlify/functions/lib/chave.js`: leitura do banco (cache de 60 s) com reserva na variável `GEMINI_API_KEY`.
- A chave pessoal em Configurações continua opcional e tem prioridade só naquele navegador.
- Limites: as Functions têm 10 s por chamada; por isso os lotes do proxy são pequenos. Quem usa chave pessoal não tem esse limite.
- Aviso: o endpoint do proxy é público; qualquer visitante consome a sua cota da IA. O limite por IP reduz o abuso, mas não o elimina.
