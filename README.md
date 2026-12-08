# edital-RAWG

Pipeline **RAG (Retrieval-Augmented Generation)** em TypeScript para consultar editais de concurso público em PDF usando **PostgreSQL + pgvector (768d)**, **Drizzle ORM** e **Google Gemini** via LangChain.

> Este README documenta o estado atual comitado no repositório (**v0.1**: ingestão idempotente, armazenamento vetorial, busca semântica por cosseno e geração grounded com citação de páginas).

---

## Stack

- **Runtime & Linguagem:** Node.js + TypeScript (ESM)
- **Banco de Dados:** PostgreSQL 17 + extensão `pgvector` (`docker-compose.yaml`)
- **ORM & Migrations:** Drizzle ORM + Drizzle Kit
- **IA & Embeddings:** Google Gemini via `@langchain/google-genai` (`ChatGoogleGenerativeAI` e `GoogleGenerativeAIEmbeddings` em 768 dimensões)
- **Processamento de PDF:** `pdf-parse` + `@langchain/textsplitters` (`RecursiveCharacterTextSplitter`)
- **Validação de ambiente:** Zod (`src/config/env.ts`)

---

## Como funciona (v0.1)

1. **Ingestão (`src/ingest/`)**
   - `load-pdf.ts`: extrai o texto página a página (`{ page, text }`), sanitiza bytes nulos (`\u0000`) e ignora páginas vazias.
   - `splitter.ts`: fatia o texto de cada página com `RecursiveCharacterTextSplitter` (`chunkSize: 1000`, `chunkOverlap: 200`).
   - `embed.ts`: gera vetores de **768 dimensões** em lotes sequenciais (`50` chunks por vez), valida o tamanho de cada vetor e faz retry com backoff exponencial (`10s`, `20s`, `40s`) em caso de rate limit.
   - `ingest.ts`: verifica idempotência pelo `filename` único (pula PDFs já ingeridos) e grava o `document` e todos os seus `chunk`s na mesma transação (`db.transaction`).

2. **Armazenamento (`src/db/schema.ts`)**
   - `document`: `id`, `title`, `file_name` (único), `created_at`.
   - `chunk`: `id`, `document_id` (`ON DELETE CASCADE`, indexado), `chunk_index`, `page`, `content`, `embedding` (`vector(768)`), `created_at`.

3. **Busca Vetorial (`src/ai/retrieval/vector-search.ts`)**
   - Gera o embedding da pergunta com `embedQuery` e recupera os `k` trechos mais próximos (`k = 5` por padrão) ordenados por similaridade de cosseno (`1 - cosineDistance`).

4. **Geração Grounded (`src/ai/rag/answer.ts`)**
   - Injeta apenas os trechos recuperados no contexto (`<trecho documento="..." pagina="...">`) e consulta o modelo com `temperature: 0`, instruído a responder somente com base no edital, citar páginas no formato `(p. N)` e admitir quando a informação não existir nos trechos.

---

## Estrutura do projeto

```text
.
├── docker-compose.yaml            # Postgres 17 + pgvector (porta 5433)
├── drizzle.config.ts              # Configuração do Drizzle Kit
├── drizzle/                       # Migrations SQL (extensão vector, document, chunk, page)
├── .env.example                   # Modelo de variáveis de ambiente
└── src/
    ├── config/
    │   └── env.ts                 # Validação das env vars com Zod
    ├── db/
    │   ├── client.ts              # Pool pg + instância Drizzle
    │   └── schema.ts              # Tabelas document e chunk (vector 768d)
    ├── ingest/
    │   ├── load-pdf.ts            # Extração de texto por página
    │   ├── splitter.ts            # Chunking (1000 chars / overlap 200)
    │   ├── embed.ts               # Embeddings em lotes + retry com backoff
    │   └── ingest.ts              # Orquestração idempotente e transacional
    ├── ai/
    │   ├── models.ts              # Instâncias do chatModel e embeddings (768d)
    │   ├── retrieval/
    │   │   └── vector-search.ts   # Busca por similaridade de cosseno no pgvector
    │   └── rag/
    │       └── answer.ts          # Montagem do contexto e resposta grounded
    └── scripts/
        ├── checkenv.ts            # Valida o .env
        ├── test-models.ts         # Testa conectividade com chat e embeddings
        ├── run-ingest.ts          # Ingere todos os PDFs de docs/
        ├── search.ts              # Testa a busca vetorial via CLI
        └── ask.ts                 # Faz uma pergunta completa ao RAG via CLI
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
```

### 4. Buscar trechos e fazer perguntas

```bash
# Busca vetorial pura (mostra os top-5 chunks e similaridade)
npm run search -- "Qual o valor da taxa de inscrição?"

# Pergunta completa ao RAG (resposta + páginas recuperadas)
npm run ask -- "Qual o prazo de validade do concurso?"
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
| `npm run ingest` | Ingere os PDFs presentes em `docs/` |
| `npm run search -- "<pergunta>"` | Executa a busca vetorial e exibe os trechos recuperados |
| `npm run ask -- "<pergunta>"` | Executa o pipeline RAG completo e exibe resposta + páginas |
