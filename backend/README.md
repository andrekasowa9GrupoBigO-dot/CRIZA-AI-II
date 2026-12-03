# CRIZA AI — FastAPI backend

The Python API runs alongside the existing Node.js/Express server. Express remains the active legacy entry point until route and data migration is verified.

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
