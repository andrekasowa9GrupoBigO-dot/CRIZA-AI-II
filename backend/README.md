# CRIZA AI — Backend Python (arquitectura-alvo)

O backend Python/FastAPI é a arquitectura-alvo para novas funcionalidades e para a migração progressiva da lógica de aplicação. O Node.js/Express permanece temporariamente no repositório como implementação legada, para preservar as funcionalidades existentes durante a transição. Não remover nem declarar a migração concluída antes de migrar e validar as rotas e dados necessários.

## Local setup (Windows PowerShell)

From the repository root:

~~~powershell
cd backend
py -m venv .venv
.\\.venv\\Scripts\\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
Copy-Item .env.example .env
~~~

Start local services from the repository root:

~~~powershell
docker compose -f infrastructure/docker/docker-compose.yml up -d
~~~

Apply SQL migrations in order (001, 002, 003, 004) to a fresh database. For an existing database, inspect its migration history and create a backup first. Migration 004 extends the original pgvector table; it does not create a duplicate knowledge_chunks table.

Then, from backend/, register the existing SQL schema as Alembic's baseline:

~~~powershell
$env:PYTHONPATH = (Get-Location).Path
alembic stamp 0001_baseline
~~~

The baseline is stamp-only. Do not run Alembic upgrade against an empty database before applying SQL migrations 001–004. Future schema changes should use Alembic revisions.

Start the API from backend/:

~~~powershell
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
~~~

- OpenAPI: http://127.0.0.1:8000/docs
- Health: http://127.0.0.1:8000/health
- Ask agents: POST http://127.0.0.1:8000/api/agents/ask
- Read conversation: GET http://127.0.0.1:8000/api/conversations/{session_id}

Set GEMINI_API_KEY in backend/.env. Never commit credentials. The API generates a unique session_id when omitted or when the legacy shared value 'default' is received. The client must retain the returned ID for subsequent turns.

## Persistence contract

- SQLAlchemy 2.x asynchronous engine and sessions use asyncpg.
- Each turn is persisted transactionally as a user message and an assistant message.
- The original knowledge_documents / knowledge_chunks schema from migrations 001/002 is preserved.
- KnowledgeChunk maps the existing table; it is not a new table. Embedding dimension remains 768.
- Express, existing JSON stores, frontend and legacy services remain unchanged.

## Validation

This change has not been executed against a live PostgreSQL instance in this editing environment. Apply migrations and run integration tests locally before using it beyond development.


## Knowledge RAG (Phase 3)

- Upload endpoint: `POST /api/knowledge/documents` (multipart form: `file`, optional `category`).
- Upload requires the `X-Knowledge-Key` header. Configure `KNOWLEDGE_INGEST_API_KEY` with a strong secret before enabling ingestion. Do not expose this key in browser-side JavaScript.
- Supported formats: text-based PDF, TXT and Markdown; maximum upload size is 15 MB. Scanned PDFs require OCR and are rejected when no text can be extracted.
- Search endpoint: `POST /api/knowledge/search` with JSON `{"query":"...","top_k":5}`.
- `POST /api/agents/ask` embeds the question, retrieves up to five nearest knowledge chunks from pgvector and supplies those chunks as context to the selected LangGraph specialist.
- Embeddings use `gemini-embedding-001` with output dimensionality 768 to match the existing `VECTOR(768)` column. Document and query tasks use their respective retrieval task types.
- The existing `sources`, `knowledge_documents` and `knowledge_chunks` tables from SQL migrations 001/002 are reused. No duplicate vector table is introduced.

### RAG operational notes

1. Apply SQL migrations 001–004 to the target PostgreSQL database before using these endpoints.
2. Configure `GEMINI_API_KEY`, `DATABASE_URL` and `KNOWLEDGE_INGEST_API_KEY` in the backend environment.
3. Keep document ingestion behind a trusted server-side/admin workflow. The ingestion key must never be shipped to the public frontend.
4. Validate the integration against a real PostgreSQL/pgvector database and a valid Gemini API key before production use. Runtime tests have not been executed by this change.


## Direcção da arquitectura

A partir desta etapa, novas funcionalidades de API, domínio, agentes, persistência e RAG devem ser desenvolvidas em `backend/app/`. O frontend Vite deve consumir a API FastAPI. O Express deve ser tratado como legado e mantido apenas para compatibilidade durante a migração.

Comandos a partir da raiz do repositório:

- `npm run dev:frontend` — frontend Vite.
- `npm run dev:backend` — API FastAPI.
- `npm run dev:legacy` — Express legado.
- `npm run backend:test` — testes Python.

Consultar `docs/architecture/TARGET_ARCHITECTURE.md` para o diagrama, responsabilidades e regras de contribuição.


## Supabase Auth

A autenticação de utilizadores é fornecida pelo Supabase Auth. O FastAPI continua a gerir os dados de perfil e onboarding na sua base de dados de aplicação e valida os access tokens Supabase através das chaves públicas JWKS do projeto.

### Configuração

- Backend: definir `SUPABASE_URL=https://<project-ref>.supabase.co` no ambiente do serviço.
- Frontend: copiar `frontend/.env.example` para `frontend/.env` e preencher `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` com a URL e a chave publishable/anon do mesmo projeto.
- Nunca colocar chaves secretas ou `service_role` em variáveis `VITE_*`, no frontend ou no repositório.
- Ativar a confirmação de endereço de e-mail nas definições de Authentication do projeto Supabase.
- Aplicar as migrações Alembic do backend à base de dados configurada em `DATABASE_URL` antes de testar os endpoints protegidos. A migração `0002_auth_accounts` cria as tabelas locais `user_accounts` e `auth_sessions` utilizadas pelo perfil CRIZA.

O projeto Supabase pode conter tabelas legadas independentes em `public`; esta integração não as altera nem as utiliza diretamente. Não executar migrações de esquema no projeto Supabase até confirmar que ele é também a base de dados configurada em `DATABASE_URL`.
