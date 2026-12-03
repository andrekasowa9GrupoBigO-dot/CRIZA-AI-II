# Migração do Express para FastAPI

**Estado:** auditoria inicial concluída; migração funcional ainda não concluída.  
**Branch de referência:** `main`  
**Princípio de segurança:** não remover o Express nem alterar o comando de arranque principal enquanto existir qualquer funcionalidade utilizada pelo frontend sem equivalente validado no FastAPI.

## 1. Objectivo e critérios de conclusão

O FastAPI será o único backend de aplicação do CRIZA AI. O frontend deverá comunicar exclusivamente com a API FastAPI por HTTP e WebSocket. O Express, os seus serviços, dependências e scripts serão removidos apenas depois de:

1. Todos os endpoints e canais WebSocket utilizados pelo frontend estarem inventariados.
2. Os contratos HTTP (métodos, paths, payloads, respostas, códigos de erro e autenticação) estarem implementados no FastAPI.
3. Os dados actualmente guardados em memória ou ficheiros JSON terem uma estratégia de persistência e migração aprovada.
4. Os serviços de IA, RAG, multimodalidade, voz e simulação clínica estarem ligados às camadas Python apropriadas.
5. Os testes de contrato, integração e regressão passarem.
6. O frontend deixar de depender de URLs, comportamentos ou fallback do Express.
7. O arranque, build, Docker e CI utilizarem FastAPI como único backend.

## 2. Estado da arquitectura observado na auditoria

### Backend Python/FastAPI existente

O ponto de entrada é `backend/app/main.py`. Actualmente regista três routers:

- `/api/agents`
- `/api/conversations`
- `/api/knowledge`

Inclui ainda `GET /health`. A implementação existente tem LangGraph, Gemini Model Gateway, persistência de conversas com SQLAlchemy e recuperação documental com PostgreSQL/pgvector.

### Backend Node.js/Express legado

O ponto de entrada é `server.js`. Importa serviços de `server/`, mantém stores em memória e ficheiros JSON, disponibiliza rotas HTTP, dois canais WebSocket e, actualmente, também hospeda o frontend em desenvolvimento/produção.

**Conclusão:** neste estado, o FastAPI não substitui o Express. Os dois processos não estão funcionalmente equivalentes.

## 3. Inventário de endpoints Express e cobertura FastAPI

Legenda:
- **Existe:** há rota FastAPI com finalidade semelhante; ainda requer teste de contrato.
- **Parcial:** existe funcionalidade relacionada, mas path, método, payload ou comportamento não é equivalente.
- **Em falta:** não foi encontrada rota FastAPI equivalente na auditoria.
- **Rever uso:** rota Express identificada, mas é necessário confirmar se alguma parte do frontend ainda a chama.

| Express — método e rota | Consumidor identificado | Cobertura FastAPI actual | Acção necessária |
|---|---|---|---|
| GET `/api/health` | agentService | Parcial: `GET /health` | Uniformizar health e frontend |
| GET `/api/agents` | agentService | Em falta | Expor catálogo de agentes |
| POST `/api/agents/ask` | multiagentApi | Existe | Preservar contrato e validar contexto/resposta |
| GET `/api/agents/history/:sessionId` | multiagentApi | Parcial: conversa por sessão, path diferente | Implementar histórico compatível |
| DELETE `/api/agents/history/:sessionId` | multiagentApi | Em falta | Implementar limpeza e política de retenção |
| POST `/api/chat/message` | chatService | Parcial: agents/ask não é contrato equivalente | Migrar chat simples, histórico e metadados |
| POST `/api/chat/vision` | chatService | Em falta | Implementar upload multimodal e validação |
| POST `/api/chat/multipart-vision` | Rever uso | Em falta | Confirmar consumidor e migrar se necessário |
| GET `/api/training/stats` | trainingApi | Em falta | Implementar estatísticas RAG |
| POST `/api/training/ingest-text` | trainingApi | Parcial: upload de documento aceita ficheiro | Implementar ingestão textual por agente |
| POST `/api/training/ingest-pdf` | trainingApi | Parcial: `POST /api/knowledge/documents` | Alinhar path, campos, progresso e resposta |
| POST `/api/training/feedback` | trainingApi | Em falta | Persistir feedback em AgentFeedback |
| GET `/api/training/documents` | trainingApi | Parcial: sem endpoint de listagem | Implementar listagem e filtro por agente |
| DELETE `/api/training/documents` | trainingApi | Em falta | Implementar eliminação por fonte/agente |
| POST `/api/knowledge/upload` | knowledgeService | Parcial: `POST /api/knowledge/documents` | Alinhar contrato ou actualizar frontend |
| GET `/api/knowledge/documents` | knowledgeService | Em falta | Implementar listagem |
| DELETE `/api/knowledge/documents/:docId` | knowledgeService | Em falta | Implementar eliminação transaccional |
| POST `/api/knowledge/search` | knowledgeService | Existe | Validar shape da resposta e metadados |
| GET `/api/voice/status` | voiceProfileService | Em falta | Definir providers e estado de configuração |
| POST `/api/voice/clone-profile` | voiceProfileService | Em falta | Rever fornecedor, consentimento, retenção e segurança |
| GET `/api/voice/profiles` | voiceProfileService | Em falta | Persistir perfis por utilizador |
| POST `/api/voice/transcribe` | Consumidor a confirmar | Em falta | Confirmar fluxo e provider STT |
| POST `/api/voice/synthesize` | voiceProfileService | Em falta | Implementar provider TTS e resposta binária |
| DELETE `/api/voice/profiles/:profileId` | voiceProfileService | Em falta | Implementar eliminação autorizada |
| POST `/api/media/generate-video` | mediaService | Em falta | Definir se permanece no escopo e provider |
| GET `/api/media/video-status/:jobId` | mediaService | Em falta | Implementar estado persistente de jobs |
| POST `/api/auth/register` | Consumidor a confirmar | Em falta | Implementar identidade, hash de passwords e validação |
| POST `/api/auth/login` | Consumidor a confirmar | Em falta | Implementar autenticação real e tokens |
| POST `/api/auth/logout` | Consumidor a confirmar | Em falta | Implementar revogação/expiração de sessão |
| GET `/api/auth/me` | Consumidor a confirmar | Em falta | Implementar identidade autenticada |
| GET `/api/auth/profiles` | Consumidor a confirmar | Em falta | Definir perfis e autorização |
| GET `/api/onboarding/:userId` | authService | Em falta | Persistir onboarding por utilizador |
| PUT `/api/onboarding/:userId` | authService | Em falta | Criar/actualizar onboarding |
| GET `/api/profile/by-email` | authService | Em falta | Implementar consulta autorizada |
| GET `/api/profile/:userId` | authService | Em falta | Implementar perfil |
| PUT `/api/profile/:userId` | authService | Em falta | Implementar actualização de perfil |
| GET `/api/conversations` | Uso a confirmar | Parcial | Definir listagem real de sessões |
| GET `/api/conversations/:id/messages` | Uso a confirmar | Parcial: `GET /api/conversations/{session_id}` | Compatibilizar path e payload |
| POST `/api/conversations/message` | Uso a confirmar | Em falta | Confirmar se é endpoint legado sem consumidor |
| GET `/api/progress` | Uso a confirmar | Em falta | Definir modelo e origem das métricas |
| GET `/api/clinical/cases` | clinicalCasesApi | Em falta | Migrar catálogo, filtros e estado por utilizador |
| GET `/api/clinical/cases/:caseId` | clinicalCasesApi | Em falta | Migrar detalhe do caso |
| POST `/api/clinical/sessions` | clinicalCasesApi | Em falta | Migrar criação/retoma de simulação |
| GET `/api/clinical/sessions` | clinicalCasesApi | Em falta | Migrar listagem de sessões |
| GET `/api/clinical/sessions/:sessionId` | clinicalCasesApi | Em falta | Migrar estado da sessão |
| POST `/api/clinical/sessions/:sessionId/investigate` | clinicalCasesApi | Em falta | Migrar investigação/anamnese |
| POST `/api/clinical/sessions/:sessionId/exams` | clinicalCasesApi | Em falta | Migrar pedidos de exames |
| POST `/api/clinical/sessions/:sessionId/stage` | clinicalCasesApi | Em falta | Migrar transição de etapas |
| POST `/api/clinical/sessions/:sessionId/tutor` | clinicalCasesApi | Em falta | Integrar tutor com LangGraph/Gemini |
| POST `/api/clinical/sessions/:sessionId/finalize` | clinicalCasesApi | Em falta | Migrar avaliação/finalização |
| GET `/api/clinical/performance` | clinicalCasesApi | Em falta | Migrar métricas de desempenho |
| POST `/api/clinical/bookmarks/:caseId` | clinicalCasesApi | Em falta | Migrar favoritos |
| GET `/api/anatomy/manifest` | Consumidor a confirmar | Em falta | Mover manifesto para FastAPI ou servir como asset estático |

### Canais WebSocket Express

| Canal | Consumidor | FastAPI actual | Acção |
|---|---|---|---|
| `/ws/agents/:sessionId` | multiagentApi | Não existe | Implementar WebSocket FastAPI com eventos de progresso, resultado e erro; manter HTTP fallback |
| `/ws/chat/:conversationId` | chatWebSocket | Não existe | Implementar eventos de voz/chat ou migrar consumidor para HTTP/SSE se aprovado |

## 4. Observações críticas sobre dados e segurança

A migração não pode copiar apenas os endpoints. É necessário substituir também os mecanismos de dados do Express:

- `usersByEmail` e `usersByToken`: mapas em memória; não constituem autenticação persistente.
- `chatMemory` e `memoryService`: histórico em memória; consolidar na persistência de conversas do PostgreSQL.
- `data/student_profiles.json`: migrar perfis/onboarding para tabelas relacionais ou JSONB com ownership.
- `data/voices/profiles.json`: definir persistência privada, consentimento e política de eliminação.
- `data/clinical_state.json`: migrar sessões clínicas, favoritos e avaliações para PostgreSQL antes de desligar o Express.
- `videoJobs`: substituir estado volátil por mecanismo de jobs persistente se a funcionalidade for mantida.

A autenticação actual do Express é um protótipo em memória: o login aceita utilizadores não registados e o registo armazena a password no objecto de memória sem hash. Não migrar esse comportamento literalmente. Implementar autenticação segura e compatível com o fluxo real do frontend.

O identificador `X-Criza-User-Id` usado nas simulações clínicas não é prova de identidade. Na migração, a propriedade dos dados deve ser derivada da identidade autenticada, não de um header livre.

## 5. Sequência de implementação

### Fase A — Contratos e inventário
- [x] Identificar rotas Express.
- [x] Identificar serviços frontend com chamadas directas.
- [x] Comparar rotas com routers FastAPI existentes.
- [ ] Confirmar consumidores de endpoints sem referência directa identificada.
- [ ] Fixar contratos de request/response e códigos de erro em testes.

### Fase B — Núcleo de API e persistência

**Actualização:** foi adicionada autenticação FastAPI com contas PostgreSQL, passwords derivadas por PBKDF2-HMAC-SHA256 com salt aleatório, tokens opacos com hash SHA-256 armazenado e expiração de 14 dias. Os endpoints de perfil e onboarding exigem Bearer token e só permitem acesso ao próprio utilizador. O frontend passou a usar os endpoints FastAPI para registo, login, logout e consulta de perfis. A autenticação Google simulada foi desactivada: OAuth real continua por integrar. A migração de contas antigas de localStorage não é automática.
- [ ] Unificar health, catálogo de agentes, chat, histórico e conversas.
- [ ] Completar RAG: ingestão texto/PDF, listagem, pesquisa, feedback e eliminação.
- [x] Implementar autenticação local persistente, sessões bearer, perfis e onboarding com ownership (primeira versão; falta migração dos utilizadores locais existentes).
- [ ] Definir migração dos ficheiros JSON antes de mudar o tráfego.

### Fase C — Funcionalidades especializadas
- [ ] Voz: perfis, consentimento, transcrição, síntese e estado do provider.
- [ ] Casos clínicos: banco de casos, sessões, exames, etapas, tutor, avaliação, métricas e favoritos.
- [ ] Multimodalidade: imagem e uploads múltiplos.
- [ ] Media jobs e manifesto anatómico, após confirmar necessidade e consumidor.

### Fase D — Comunicação frontend e tempo real
- [ ] Alterar `VITE_API_URL` para apontar explicitamente ao FastAPI.
- [ ] Substituir todos os paths incompatíveis e normalizar tratamento de erros.
- [ ] Migrar WebSockets para FastAPI ou adoptar SSE/HTTP com alteração explícita dos consumidores.
- [ ] Remover fallbacks que silenciosamente enviem operações para o Express.
- [ ] Verificar que nenhum módulo do frontend chama a origem legada.

### Fase E — Validação e remoção do Express
- [ ] Testes unitários e de contrato de cada router.
- [ ] Testes de integração com PostgreSQL/pgvector e provider Gemini.
- [ ] Testes de autenticação, autorização e isolamento entre utilizadores.
- [ ] Testes end-to-end de chat, agentes, RAG, voz e casos clínicos.
- [ ] Build do frontend e CI verde.
- [ ] Alterar scripts e Docker para iniciar apenas FastAPI + frontend.
- [ ] Remover `server.js`, pasta `server/`, dependências Express/Multer/ws e dados legados apenas após migração/backup e aprovação de cobertura.

## 6. Comandos e critérios finais esperados

O estado final deverá ter comandos inequívocos, por exemplo:

- `npm run dev:frontend` — Vite.
- `npm run dev:backend` — FastAPI.
- `npm run dev` — iniciar frontend e FastAPI em conjunto, se a estratégia de desenvolvimento adoptar um runner de processos.
- `npm run build` — build do frontend.
- `npm run backend:test` — testes Python.

Não definir estes scripts como estado concluído antes de implementar e testar o runner/ambiente correspondente. Em produção, o frontend estático poderá ser servido por CDN/reverse proxy e a API pelo Uvicorn/Gunicorn; o Express não deve permanecer como servidor de aplicação.

## 7. Registo da auditoria

A auditoria inicial foi feita sobre os ficheiros da branch `main`, incluindo:

- `server.js` e os módulos `server/*.js`;
- `frontend/src/config/env.js`;
- serviços de API, autenticação, voz, formação, casos clínicos e WebSocket do frontend;
- `backend/app/main.py`, routers, schemas, modelos, repositórios e serviços;
- `package.json` e `backend/requirements.txt`.

Esta matriz é um inventário de código, não prova de que todos os endpoints sejam chamados em runtime. A confirmação final de uso deve ser feita por pesquisa de referências e testes end-to-end.


## 8. Autenticação FastAPI — primeira implementação

Rotas adicionadas:
- `POST /api/auth/register`
- `POST /api/auth/login`
- `POST /api/auth/logout`
- `GET /api/auth/me`
- `GET /api/auth/profiles`
- `GET /api/profile/{user_id}`
- `GET /api/profile/by-email`
- `PUT /api/profile/{user_id}`
- `GET /api/onboarding/{user_id}`
- `PUT /api/onboarding/{user_id}`

A migração Alembic `0002_auth_accounts` cria `user_accounts` e `auth_sessions`. Aplicar no ambiente de backend com `alembic upgrade head` antes de utilizar as novas rotas.

**Limitações deliberadas:** o endpoint de perfis devolve apenas a conta autenticada; não existe ainda suporte a múltiplos perfis/troca de conta no servidor. Login social Google não está implementado. Não existe migração automática dos utilizadores antigos guardados no navegador. O token é opaco, guardado no cliente como Bearer token, e deve ser transmitido apenas por HTTPS em produção.