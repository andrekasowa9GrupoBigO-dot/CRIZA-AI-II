# CRIZA AI — Backend principal FastAPI

O **FastAPI é o único backend principal** do CRIZA AI. O frontend Vite consome a API FastAPI; o Express foi isolado como legado temporário e já não deve ser utilizado pelos comandos principais.

## Arquitectura e serviços

- **Frontend:** Vanilla JavaScript, Vite e Three.js.
- **Backend:** Python, FastAPI e SQLAlchemy assíncrono.
- **Agentes:** LangGraph e gateway de modelos.
- **Modelo generativo e embeddings:** Gemini.
- **Persistência:** PostgreSQL, pgvector e Alembic.
- **Multimodalidade:** assets privados e análise educativa.
- **Tempo real:** WebSocket FastAPI em `/ws/chat/{conversation_id}`, autenticado pelo primeiro frame JSON; o token não é enviado na URL.
- **Laboratório 3D:** roteiros educativos interactivos. Os roteiros não são ficheiros de vídeo renderizados.

## Arranque

Na raiz do repositório, em dois terminais:

```powershell
npm run dev:frontend
npm run dev:backend
```

Frontend na porta 3000 e FastAPI na porta 8000.

Para produção:

```powershell
npm run build
npm start
```

O comando principal `npm start` inicia FastAPI. Quando existir `frontend/dist/index.html`, o FastAPI serve também a aplicação Vite e os assets estáticos.

Comandos de apoio:
- `npm run backend:check` — compilação sintáctica Python.
- `npm run backend:test` — testes Python.
- `npm run lint` — verificação Python e build frontend.
- `npm run dev:legacy` e `npm run start:legacy` — Express legado, apenas para diagnóstico/rollback durante a migração.

## Configuração

Criar `backend/.env` a partir de `backend/.env.example` e configurar, no mínimo, `DATABASE_URL`, `GEMINI_API_KEY` e `CORS_ORIGINS`. Configurar as variáveis de armazenamento privado quando for utilizado object storage externo.

Nunca colocar chaves ou credenciais no frontend, em commits ou em ficheiros públicos.

## Base de dados e migrações

O domínio RAG reutiliza as tabelas existentes `knowledge_documents` e `knowledge_chunks`; os embeddings permanecem com dimensão 768. Não criar tabelas vectoriais paralelas.

A instalação de uma base nova continua a exigir a aplicação das migrações SQL históricas 001–004. Para bases existentes, fazer backup e verificar o histórico antes de alterar o esquema. Depois de preparar o esquema histórico e registar o baseline Alembic:

```powershell
cd backend
$env:PYTHONPATH = (Get-Location).Path
alembic upgrade head
```

Revisões Alembic relevantes:
- `0005_clinical_session_timer`
- `0006_private_media_assets`
- `0007_knowledge_document_owner`
- `0008_agent_feedback_owner`
- `0009_interactive_tours`

As revisões 0007–0009 introduzem ownership de documentos RAG, ownership de feedback e persistência de roteiros 3D por estudante. Não executar migrações em produção sem backup, validação do estado actual e plano de rollback.

## Contratos principais

| Domínio | Contrato FastAPI |
|---|---|
| Saúde | `GET /health`, `GET /api/health` |
| Agentes e chat | `/api/agents/*`, `POST /api/chat/message` |
| Histórico | `/api/conversations/*`, `/api/agents/history/*` |
| Autenticação e perfil | `/api/auth/*`, `/api/profile/*`, `/api/onboarding/*` |
| Biblioteca RAG | `/api/knowledge/documents`, `/api/knowledge/search` |
| Formação e feedback | `/api/training/*` |
| Casos clínicos | `/api/clinical/*` |
| Voz | `/api/voice/*` |
| Assets multimodais | `/api/media/assets/*` |
| Roteiros 3D | `/api/media/tours/*` |
| Chat em tempo real | `/ws/chat/{conversation_id}` |

Operações privadas exigem sessão Bearer. A biblioteca e a formação associam dados ao utilizador autenticado; a recuperação RAG disponibiliza apenas documentos globais legados e documentos pertencentes ao estudante.

## WebSocket autenticado

O cliente liga-se a `/ws/chat/{conversation_id}` e envia como primeiro frame:

```json
{"type":"auth","access_token":"<token de sessão>"}
```

Após validação, o servidor envia `authenticated` e aceita mensagens de chat. O token não deve ser colocado na query string nem em logs.

## Laboratório 3D — roteiros interactivos

- `POST /api/media/tours` cria um roteiro educativo estruturado e associa-o ao utilizador.
- `GET /api/media/tours/{job_id}` recupera apenas roteiros pertencentes ao utilizador autenticado.
- O resultado inclui cenas, ângulos de câmara, prompts visuais, narração e movimentos sugeridos.
- O serviço utiliza Gemini quando disponível e mantém um roteiro determinístico de fallback.
- Este contrato não representa geração/renderização de vídeo. A execução visual das cenas pertence ao frontend Three.js e ao Laboratório 3D.

## Validação e limitações conhecidas

A CI executa instalação de dependências, compilação Python, pytest, testes frontend e build Vite. O job backend inicia PostgreSQL com pgvector, aplica as migrações SQL históricas e as revisões Alembic até head, e executa um teste de integração de isolamento de documentos entre dois utilizadores. A aprovação da CI não substitui a validação com credenciais Gemini reais, armazenamento privado externo e ambiente de produção.

A migração do Express só pode ser encerrada depois de:
1. Confirmar que todos os consumidores frontend usam contratos FastAPI.
2. Validar autenticação e isolamento de dados entre utilizadores.
3. Aplicar e testar migrações num PostgreSQL real.
4. Testar RAG, agentes, voz, multimodalidade, casos clínicos, roteiros 3D e WebSocket.
5. Confirmar que nenhum fluxo necessário depende de `server.js` ou de `server/`.

Até essa validação, o Express permanece como fallback explícito. Não é o backend principal e não deve receber novas funcionalidades.
