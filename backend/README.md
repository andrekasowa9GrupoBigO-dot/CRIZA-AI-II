# CRIZA AI — FastAPI backend (migration phase 1)

This backend is introduced alongside the existing Node.js/Express server. The
legacy server remains the current production entry point until each route has
been migrated and verified.

## Local setup (Windows PowerShell)

```powershell
cd backend
py -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
Copy-Item .env.example .env
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

API documentation: http://127.0.0.1:8000/docs  
Health check: http://127.0.0.1:8000/health  
Agent endpoint: POST http://127.0.0.1:8000/api/agents/ask

Set GEMINI_API_KEY in backend/.env before calling the model endpoint. Never
commit real credentials.

## Infrastructure

From the repository root:

```bash
docker compose -f infrastructure/docker/docker-compose.yml up -d
```

Apply the reviewed SQL migrations in order. Do not run migration 003 against a
database until the existing 001/002 schema has been inspected.

## Migration contract

- Keep the current frontend API contract: query, session_id, target_agent,
  context.
- Keep the Express server operational during the transition.
- Move route groups one at a time and compare responses before switching the
  frontend API base URL.
- Do not remove JSON stores or legacy services until their data has been
  migrated and verified.
