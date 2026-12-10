# edital-RAWG

Pipeline **RAG (Retrieval-Augmented Generation)** em TypeScript para consultar editais de concurso público em PDF usando **PostgreSQL + pgvector (768d) + Full-Text Search**, **Drizzle ORM** e **Google Gemini** via LangChain.

> Este README documenta o estado atual comitado no repositório (**v0.2**: limpeza de PDF, detecção de seções, Contextual Retrieval, reindexação com hash SHA-256 e metadados, busca híbrida vetorial + lexical via RRF, filtros/minScore e avaliação automatizada de retrieval com Recall@K e MRR).

---

## Stack

- **Runtime & Linguagem:** Node.js + TypeScript (ESM)
- **Banco de Dados:** PostgreSQL 17 + extensão `pgvector` + Full-Text Search nativo (`tsvector` + índice `GIN`)
- **ORM & Migrations:** Drizzle ORM + Drizzle Kit
- **IA & Embeddings:** Google Gemini via `@langchain/google-genai` (`ChatGoogleGenerativeAI` e `GoogleGenerativeAIEmbeddings` em 768 dimensões)
- **Processamento de PDF:** `pdf-parse` + `@langchain/textsplitters` (`RecursiveCharacterTextSplitter`)
- **Validação de ambiente:** Zod (`src/config/env.ts`)

---

## Como funciona (v0.2)

1. **Ingestão & Contextual Retrieval (`src/ingest/`)**
   - `load-pdf.ts`: extrai o texto página a página (`{ page, text }`), remove bytes nulos (`\u0000`), detecta e remove cabeçalhos/rodapés repetidos nas páginas e elimina números de página soltos.
   - `splitter.ts`: fatia cada página com `RecursiveCharacterTextSplitter` (`chunkSize: 1000`, `chunkOverlap: 200`) e identifica/propaga o título da seção ou anexo (`sectionTitle`) entre chunks e páginas.
   - `embed.ts`: gera vetores de **768 dimensões** em lotes sequenciais (`50` chunks por vez), valida a dimensão de cada vetor e faz retry com backoff exponencial (`10s`, `20s`, `40s`) em caso de rate limit.
   - `ingest.ts`: calcula hash SHA-256 do PDF (`contentHash`) para pular arquivos idênticos ou reindexar quando alterado (ou forçado via `--reindex`), aplica **Contextual Retrieval** no embedding (`[título | seção | p. N]\nconteúdo`), salva metadados (`orgao`, `ano`, `editalNumero`) e persiste tudo em `db.transaction`.

2. **Armazenamento (`src/db/schema.ts`)**
   - `document`: `id`, `title`, `file_name` (único), `orgao`, `ano`, `edital_numero`, `content_hash`, `created_at`.
   - `chunk`: `id`, `document_id` (`ON DELETE CASCADE`, indexado), `chunk_index`, `page`, `section_title`, `content`, `embedding` (`vector(768)`), `search_vector` (`tsvector` gerado em português com peso `A` para `section_title` e `B` para `content`, com índice `GIN`), `created_at`.

3. **Busca Híbrida (`src/ai/retrieval/`)**
   - `vector-search.ts`: busca por similaridade de cosseno (`1 - cosineDistance`) com suporte a filtros de metadados (`documentId`, `orgao`, `ano`) e limiar mínimo (`minScore`).
   - `lexical-search.ts`: busca Full-Text Search em português (`websearch_to_tsquery` + `ts_rank`) sobre `search_vector`, respeitando os mesmos filtros.
   - `hybrid-search.ts`: executa busca vetorial e lexical em paralelo (top-20 candidatos cada) e combina os rankings com **RRF (Reciprocal Rank Fusion)**.

4. **Geração Grounded (`src/ai/rag/answer.ts`)**
   - Recupera os trechos via `hybridSearch`, injeta apenas o contexto recuperado (`<trecho documento="..." pagina="...">`) e consulta o modelo com `temperature: 0`, instruído a responder somente com base no edital, citar páginas no formato `(p. N)` e admitir quando a informação não estiver presente.

5. **Avaliação de Retrieval (`src/ai/evals/` e `src/scripts/eval-retrieval.ts`)**
   - `dataset.json`: 25 perguntas curadas sobre o edital (fatuais, semânticas, lexicais, tabelas e 4 casos sem resposta no documento).
   - `metrics.ts`: cálculo de `Recall@1`, `Recall@3`, `Recall@5` e `MRR` (*Mean Reciprocal Rank*).
   - `eval-retrieval.ts`: executa o benchmark de retrieval comparando busca `vector` e `hybrid`.

---

## Estrutura do projeto

```text
.
├── docker-compose.yaml            # Postgres 17 + pgvector (porta 5433)
├── drizzle.config.ts              # Configuração do Drizzle Kit
├── drizzle/                       # Migrations SQL (pgvector, document, chunk, tsvector/GIN, metadados)
├── .env.example                   # Modelo de variáveis de ambiente
└── src/
    ├── config/
    │   └── env.ts                 # Validação das env vars com Zod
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
    │   │   └── metrics.ts         # Recall@K e MRR
    │   ├── retrieval/
    │   │   ├── vector-search.ts   # Busca vetorial + filtros + minScore
    │   │   ├── lexical-search.ts  # Busca lexical Full-Text Search (tsvector/ts_rank)
    │   │   └── hybrid-search.ts   # Fusão vetorial + lexical via RRF
    │   └── rag/
    │       └── answer.ts          # Montagem do contexto e resposta grounded
    └── scripts/
        ├── checkenv.ts            # Valida o .env
        ├── test-models.ts         # Testa conectividade com chat e embeddings
        ├── run-ingest.ts          # Ingere/reindexa PDFs de docs/ com metadados opcionais
        ├── search.ts              # Testa a busca híbrida via CLI
        ├── ask.ts                 # Faz uma pergunta completa ao RAG via CLI
        └── eval-retrieval.ts      # Roda avaliação de retrieval (vector | hybrid)
```

---

## Como rodar localmente

### Pré-requisitos
- Node.js (v20+)
- Docker e Docker Compose
- Uma chave de API do Google Gemini (`GEMINI_API_KEY`)

### 1. Instalar dependências e configurar o `.env`

```bash
npm install
cp .env.example .env
```

Edite o `.env` informando sua `GEMINI_API_KEY` (e ajuste os modelos se desejar):

```env
AI_DATABASE_URL=postgresql://rag:rag54321@localhost:5433/mini_rawg
GEMINI_API_KEY=sua-chave-gemini-aqui
AI_CHAT_MODEL=gemini-3.5-flash-lite
AI_EMBEDDING_MODEL=gemini-embedding-2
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
# Busca híbrida (mostra os top-5 chunks e score RRF)
npm run search -- "Qual o valor da taxa de inscrição?"

# Pergunta completa ao RAG (resposta + páginas recuperadas)
npm run ask -- "Qual o prazo de validade do concurso?"

# Avaliação de retrieval (vetorial pura vs híbrida)
npm run eval:retrieval
npm run eval:retrieval -- hybrid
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
| `npm run search -- "<pergunta>"` | Executa a busca híbrida e exibe os trechos recuperados |
| `npm run ask -- "<pergunta>"` | Executa o pipeline RAG completo e exibe resposta + páginas |
| `npm run eval:retrieval` | Roda avaliação de retrieval (`vector` por padrão ou `-- hybrid`) |
