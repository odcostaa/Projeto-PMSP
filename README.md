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
| `GEMINI_API_KEY` | sim | Chave do Google AI Studio (`AIza…`) ou do Vertex AI Express (`AQ.…`); o formato é detectado sozinho |
| `GEMINI_MODEL_SEARCH` | não | Padrão `gemini-2.5-flash-lite` |
| `GEMINI_MODEL_GENERATE` | não | Padrão `gemini-2.5-flash` |
| `RATE_SEARCH_PER_MIN` / `RATE_GENERATE_PER_MIN` | não | Limite por IP/minuto (padrão 15 e 40; vale por instância da function) |
| `ALLOWED_ORIGINS` | não | Origens extras permitidas (lista separada por vírgula) |

Depois de salvar a variável, faça um novo deploy. As functions têm timeout de 10 s no plano padrão da Netlify; por isso a geração é feita em lotes pequenos.

### Notas
- A nota de corte do diagnóstico é uma referência (`NOTA_CORTE_PCT = 50` em `site/js/useSimulado.js`); ajuste conforme o edital vigente.
- A distribuição do simulado oficial está em `OFICIAL` no mesmo arquivo.
