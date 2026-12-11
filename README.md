# edital-RAWG

Pipeline **RAG (Retrieval-Augmented Generation)** em TypeScript para consultar editais de concurso público em PDF usando **PostgreSQL + pgvector (768d) + Full-Text Search**, **Drizzle ORM**, **Cohere Rerank** e **Google Gemini** via LangChain.

> Este README documenta o estado atual comitado no repositório (**v0.3 — fechamento do Bloco 1**: reranking com Cross-Encoder via Cohere Rerank, geração com Structured Output em Zod + validação de citações em código + abstenção padronizada e avaliação ponta a ponta de geração com LLM-as-a-Judge + histórico em JSON).

---

## Stack

- **Runtime & Linguagem:** Node.js + TypeScript (ESM)
- **Banco de Dados:** PostgreSQL 17 + extensão `pgvector` + Full-Text Search nativo (`tsvector` + índice `GIN`)
- **ORM & Migrations:** Drizzle ORM + Drizzle Kit
- **IA & Embeddings:** Google Gemini via `@langchain/google-genai` (`ChatGoogleGenerativeAI` com `withStructuredOutput` e `GoogleGenerativeAIEmbeddings` em 768 dimensões)
- **Reranking:** Cohere Rerank API (`/v2/rerank`, Cross-Encoder `rerank-v3.5`)
- **Processamento de PDF:** `pdf-parse` + `@langchain/textsplitters` (`RecursiveCharacterTextSplitter`)
- **Validação de ambiente e schemas:** Zod (`src/schemas/`: `env.schema.ts`, `rag.schema.ts`, `evals.schema.ts`)

---

## Como funciona (v0.3)

1. **Ingestão & Contextual Retrieval (`src/ingest/`)**
   - `load-pdf.ts`: extrai o texto página a página (`{ page, text }`), remove bytes nulos (`\u0000`), detecta e remove cabeçalhos/rodapés repetidos nas páginas e elimina números de página soltos.
   - `splitter.ts`: fatia cada página com `RecursiveCharacterTextSplitter` (`chunkSize: 1000`, `chunkOverlap: 200`) e identifica/propaga o título da seção ou anexo (`sectionTitle`) entre chunks e páginas.
   - `embed.ts`: gera vetores de **768 dimensões** em lotes sequenciais (`50` chunks por vez), valida a dimensão de cada vetor e faz retry com backoff exponencial (`10s`, `20s`, `40s`) em caso de rate limit.
   - `ingest.ts`: calcula hash SHA-256 do PDF (`contentHash`) para pular arquivos idênticos ou reindexar quando alterado (ou forçado via `--reindex`), aplica **Contextual Retrieval** no embedding (`[título | seção | p. N]\nconteúdo`), salva metadados (`orgao`, `ano`, `editalNumero`) e persiste tudo em `db.transaction`.

2. **Armazenamento (`src/db/schema.ts`)**
   - `document`: `id`, `title`, `file_name` (único), `orgao`, `ano`, `edital_numero`, `content_hash`, `created_at`.
   - `chunk`: `id`, `document_id` (`ON DELETE CASCADE`, indexado), `chunk_index`, `page`, `section_title`, `content`, `embedding` (`vector(768)`), `search_vector` (`tsvector` gerado em português com peso `A` para `section_title` e `B` para `content`, com índice `GIN`), `created_at`.

3. **Busca Híbrida + Reranker (`src/ai/retrieval/`)**
   - `vector-search.ts`: busca por similaridade de cosseno (`1 - cosineDistance`) com suporte a filtros de metadados (`documentId`, `orgao`, `ano`) e limiar mínimo (`minScore`).
   - `lexical-search.ts`: busca Full-Text Search em português (`websearch_to_tsquery` + `ts_rank`) sobre `search_vector`, respeitando os mesmos filtros.
   - `hybrid-search.ts`: executa busca vetorial e lexical em paralelo (top-20 candidatos cada) e combina os rankings com **RRF (Reciprocal Rank Fusion)**.
   - `rerank.ts`: envia os top-20 candidatos da busca híbrida (enriquecidos com `[título | seção | p. N]`) para o Cross-Encoder **Cohere Rerank** (`/v2/rerank`) selecionando o **top-5** mais relevante, com retry automático em `429`.

4. **Geração Grounded com Structured Output (`src/ai/rag/answer.ts`)**
   - Recupera os top-5 trechos via `retrieveWithRerank`, monta o contexto em blocos XML (`<trecho documento="..." secao="..." pagina="...">`) e consulta o modelo com `temperature: 0` usando **Structured Output (Zod)** (`{ found, answer, citations }`).
   - **Validação determinística de citações:** cruza as páginas declaradas em `citations` e extraídas do texto (`(p. N)`) contra o conjunto de páginas realmente recuperadas. Se o modelo omitir citações válidas ou inventar qualquer página inexistente nos trechos, o código bloqueia a resposta e força a abstenção segura (`"Não encontrei essa informação no edital."`).

5. **Avaliação de Retrieval & Geração (`src/ai/evals/`, `src/scripts/eval-*.ts`)**
   - `dataset.json`: 25 perguntas curadas sobre o edital (21 respondíveis entre fatuais, semânticas, lexicais e tabelas + 4 casos sem resposta no documento).
   - `metrics.ts`: cálculo de `Recall@1`, `Recall@3`, `Recall@5` e `MRR` (*Mean Reciprocal Rank*).
   - `eval-retrieval.ts`: benchmark comparando `vector`, `hybrid` e `rerank`.
   - `judge.ts` + `eval-generation.ts`: avaliador **LLM-as-a-Judge** (Structured Output em Zod) que mede taxa de abstenção, falsa recusa, citações válidas, `faithfulness` (fidelidade ao contexto) e `correctness` (corretude frente ao gabarito), salvando cada execução em `eval-results/generation-<timestamp>.json`.

---

## Resultados de Avaliação (v0.3)

Configuração utilizada: `gemini-3.5-flash-lite` (chat/judge), `gemini-embedding-2` (768d) e `rerank-v3.5` (Cohere).

### Retrieval (21 casos respondíveis, `k=5`)

| Modo | Recall@1 | Recall@3 | Recall@5 | MRR |
|---|---:|---:|---:|---:|
| `vector` | 88.1% | 92.9% | 92.9% | 0.921 |
| `hybrid` (RRF) | 78.6% | 85.7% | 85.7% | 0.841 |
| `rerank` (Hybrid top-20 → Cohere top-5) | 81.0% | **100.0%** | **100.0%** | **0.929** |

### Geração ponta a ponta (25 casos: 21 respondíveis + 4 sem resposta)

| Métrica | Resultado |
|---|---:|
| Abstenção correta (4 unanswerable) | **100.0%** |
| Citações válidas (25 casos, 0 páginas inventadas) | **100.0%** |
| Falsa recusa (21 answerable) | **4.8%** (1/21) |
| Faithfulness médio (fidelidade ao contexto) | **97.6%** |
| Correctness médio (corretude frente ao gabarito) | **86.7%** |

---

## Estrutura do projeto

```text
.
├── docker-compose.yaml            # Postgres 17 + pgvector (porta 5433)
├── drizzle.config.ts              # Configuração do Drizzle Kit
├── drizzle/                       # Migrations SQL (pgvector, document, chunk, tsvector/GIN, metadados)
├── eval-results/                  # Histórico em JSON das execuções do eval de geração
├── .env.example                   # Modelo de variáveis de ambiente
└── src/
    ├── config/
    │   └── env.ts                 # Carregamento e validação das env vars
    ├── schemas/
    │   ├── env.schema.ts          # Schema Zod e DTO das variáveis de ambiente
    │   ├── rag.schema.ts          # Schema Zod e DTOs da resposta estruturada do RAG
    │   ├── evals.schema.ts        # Schemas Zod e DTOs do dataset e LLM-as-a-Judge
    │   └── index.ts               # Re-export central dos schemas e DTOs
    ├── db/
    │   ├── client.ts              # Pool pg + instância Drizzle
    │   └── schema.ts              # Tabelas document e chunk (vector 768d + search_vector GIN)
    ├── ingest/
    │   ├── load-pdf.ts            # Extração por página + remoção de cabeçalhos/rodapés e ruído
    │   ├── splitter.ts            # Chunking (1000/200) + extração/propagação de seções
    │   ├── embed.ts               # Embeddings em lotes + retry com backoff
    │   └── ingest.ts              # Contextual Retrieval, SHA-256, metadados e --reindex
    ├── ai/
    │   ├── models.ts              # Instâncias do chatModel e embeddings (768d)
    │   ├── evals/
    │   │   ├── dataset.json       # Dataset de avaliação (25 casos)
    │   │   ├── judge.ts           # LLM-as-a-Judge (faithfulness + correctness em Zod)
    │   │   └── metrics.ts         # Recall@K e MRR
    │   ├── retrieval/
    │   │   ├── vector-search.ts   # Busca vetorial + filtros + minScore
    │   │   ├── lexical-search.ts  # Busca lexical Full-Text Search (tsvector/ts_rank)
    │   │   ├── hybrid-search.ts   # Fusão vetorial + lexical via RRF
    │   │   └── rerank.ts          # Cross-Encoder Cohere Rerank (top-20 -> top-5)
    │   └── rag/
    │       └── answer.ts          # Structured Output, validação de citações e abstenção
    └── scripts/
        ├── checkenv.ts            # Valida o .env
        ├── test-models.ts         # Testa conectividade com chat e embeddings
        ├── run-ingest.ts          # Ingere/reindexa PDFs de docs/ com metadados opcionais
        ├── search.ts              # Testa busca híbrida + rerank via CLI
        ├── ask.ts                 # Faz uma pergunta completa ao RAG via CLI
        ├── eval-retrieval.ts      # Roda avaliação de retrieval (vector | hybrid | rerank)
        └── eval-generation.ts     # Roda avaliação de geração nos 25 casos e salva JSON
```

---

## Como rodar localmente

### Pré-requisitos
- Node.js (v20+)
- Docker e Docker Compose
- Uma chave de API do Google Gemini (`GEMINI_API_KEY`)
- Uma chave de API da Cohere (`COHERE_API_KEY`) para o reranker

### 1. Instalar dependências e configurar o `.env`

```bash
npm install
cp .env.example .env
```

Edite o `.env` informando suas chaves (`GEMINI_API_KEY` e `COHERE_API_KEY`) e ajuste os modelos se desejar:

```env
AI_DATABASE_URL=postgresql://rag:rag54321@localhost:5433/mini_rawg
GEMINI_API_KEY=sua-chave-gemini-aqui
AI_CHAT_MODEL=gemini-3.5-flash-lite
AI_EMBEDDING_MODEL=gemini-embedding-2
COHERE_API_KEY=sua-chave-cohere-aqui
COHERE_RERANK_MODEL=rerank-v3.5
```

### 2. Subir o banco e aplicar as migrations

```bash
docker compose up -d
npm run check:env
npm run db:migrate
```

Opcional — valide a conexão com o Gemini (chat + embedding 768d):

```bash
npm run test:models
```

### 3. Ingerir os PDFs

Crie a pasta `docs/` na raiz do projeto (ignorada no `.gitignore`), coloque os editais em `.pdf` dentro dela e rode:

```bash
npm run ingest

# Forçar reindexação e preencher metadados opcionais:
npm run ingest -- --reindex --orgao "Câmara Municipal de Petrolina" --ano 2026 --edital "01/2026"
```

### 4. Buscar trechos, perguntar e rodar evals

```bash
# Busca híbrida + Cohere Rerank (top-5 com relevance_score)
npm run search -- "Qual o valor da taxa de inscrição?"

# Pergunta completa ao RAG (resposta grounded + citações validadas + páginas recuperadas)
npm run ask -- "Qual o prazo de validade do concurso?"

# Avaliação de retrieval (vetorial pura vs híbrida vs rerank)
npm run eval:retrieval
npm run eval:retrieval -- hybrid
npm run eval:retrieval -- rerank

# Avaliação de geração ponta a ponta (25 casos com LLM-as-a-Judge + histórico JSON)
npm run eval:generation
```

---

## Scripts disponíveis

| Comando | Descrição |
|---|---|
| `npm run check:env` | Valida as variáveis obrigatórias do `.env` com Zod |
| `npm run typecheck` | Executa checagem de tipos TypeScript (`tsc --noEmit`) |
| `npm run db:generate` | Gera novas migrations a partir de `src/db/schema.ts` |
| `npm run db:migrate` | Aplica as migrations pendentes no PostgreSQL |
| `npm run db:studio` | Abre o Drizzle Studio para inspecionar o banco |
| `npm run test:models` | Testa resposta do `chatModel` e dimensão (`768`) do `embeddings` |
| `npm run ingest` | Ingere PDFs em `docs/` (aceita `--reindex`, `--orgao`, `--ano`, `--edital`) |
| `npm run search -- "<pergunta>"` | Executa busca híbrida + Cohere Rerank e exibe os top-5 trechos |
| `npm run ask -- "<pergunta>"` | Executa o pipeline RAG completo com validação de citações |
| `npm run eval:retrieval` | Roda avaliação de retrieval (`vector`, `-- hybrid` ou `-- rerank`) |
| `npm run eval:generation` | Roda avaliação de geração nos 25 casos com LLM-as-a-Judge e salva JSON |
