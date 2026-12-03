# CRIZA AI — C0.1: Inventário verificável de contratos

**Estado:** auditoria estática inicial concluída; validação dinâmica pendente  
**Branch:** `audit/phase-c01-contract-inventory`  
**Base:** `main` — commit `8c67c44276e5606a1cd9594c582040cc03505aab`  
**Âmbito:** comparação dos consumidores frontend, routers FastAPI e rotas ainda existentes no servidor Express legado.  
**Alterações de runtime:** nenhuma. Este documento não cria endpoints nem altera comportamento.

## 1. Método e limites

Foram inspeccionados os serviços de API e WebSocket do frontend, a configuração de URLs, o registo de routers em `backend/app/main.py`, os módulos `backend/app/api/*` e as rotas correspondentes em `server.js`.

A classificação abaixo distingue:
- **FastAPI implementado:** existe rota registada no backend Python.
- **Express legado:** a rota existe apenas no servidor Node/Express no estado inspeccionado.
- **Divergente:** frontend e FastAPI usam paths, payloads, headers ou respostas incompatíveis.
- **Sem consumidor confirmado:** existe implementação backend, mas não foi encontrada chamada correspondente nos serviços frontend inspeccionados.
- **Não implementado:** não foi localizada implementação em FastAPI nem no Express inspeccionado.

Esta é uma auditoria estática do código na revisão indicada. Não substitui testes de execução, observação de tráfego, nem prova que todos os caminhos condicionais da interface foram exercitados.

## 2. Resumo executivo

| Domínio | Consumidor frontend | FastAPI | Express legado | Resultado |
|---|---|---|---|---|
| Saúde e catálogo de agentes | `agentService.js` | Sim | Sim | Compatível nos paths principais |
| Orquestração multiagente HTTP | `multiagentApi.js` | Sim | Sim | Implementado; autenticação/ownership não aplicados |
| Histórico multiagente | `multiagentApi.js` | Sim | Sim | Implementado; isolamento por utilizador ausente |
| Chat HTTP | `chatService.js` | Sim | Sim | Implementado com compatibilidade parcial |
| Chat/Agentes WebSocket | `chatWebSocket.js`, `multiagentApi.js` | Não localizado | Sim | Express-only |
| Autenticação | `authService.js` | Sim | Sim | Contrato FastAPI é o alvo; comportamento legado diverge |
| Perfil e onboarding | `authService.js` | Sim | Sim | Há chamadas sem bearer token e falhas silenciosas |
| Conhecimento/RAG | `knowledgeService.js` | Parcial | Sim | Upload divergente; header obrigatório ausente no frontend |
| Formação RAG | `trainingApi.js` | Não localizado | Sim | Express-only |
| Casos clínicos | `clinicalCasesApi.js` | Não localizado | Sim | Express-only; identidade baseada em header controlado pelo cliente |
| Visão multimodal | `chatService.js` | Não localizado | Sim | Express-only |
| Voz e perfis vocais | `voiceProfileService.js` | Não localizado | Sim | Express-only |
| Geração de roteiro/vídeo | `mediaService.js` | Não localizado | Sim | Express-only |
| Conversas persistidas | Não identificado nos serviços inspeccionados | Sim | Rotas placeholder | Implementação FastAPI sem consumidor confirmado |

**Conclusão:** FastAPI já serve o núcleo de autenticação, agentes, chat HTTP, conversas e parte do RAG. Uma parcela importante dos módulos de produto continua dependente de rotas Express. A remoção do Express nesta fase seria prematura.

## 3. Matriz detalhada de contratos

### 3.1 Saúde, agentes e orquestração

| Consumidor | Método e path | Request | Resposta/uso | Implementação FastAPI | Estado |
|---|---|---|---|---|---|
| `agentService.getHealth` | GET `/api/health` | Sem body | Estado do serviço | `main.py` regista `/api/health` fora do schema OpenAPI | FastAPI implementado |
| `agentService.getAgents` | GET `/api/agents` | Sem body | Array do catálogo | `api/agents.py:list_agents` | Compatível |
| `multiagentApi.askMultiAgent` | POST `/api/agents/ask` | `query, session_id, target_agent, context` | `AgentAskResponse`: response, mode, session_id, agents_used, validation_notes | `api/agents.py:ask_agents` | Compatível estruturalmente; sem autenticação |
| `multiagentApi.getSessionHistory` | GET `/api/agents/history/{sessionId}` | Path; query opcional `limit` | `session_id, messages[]` | `api/agents.py:get_agent_history` | Compatível; sem autorização/ownership |
| `multiagentApi.clearSessionHistory` | DELETE `/api/agents/history/{sessionId}` | Path | `session_id, status, removed` | `api/agents.py:delete_agent_history` | Compatível; sem autorização/ownership |

**Observações:**
- O frontend envia `session_id` e contexto, mas não envia bearer token nestas operações.
- O backend procura sessões pelo `external_session_id`, sem associar a consulta ao utilizador autenticado.
- O identificador da sessão é controlado pelo cliente; deve ser tratado como identificador, nunca como prova de propriedade.
- A rota de saúde FastAPI está marcada `include_in_schema=False` em `/api/health`; a rota `/health` é a variante visível no OpenAPI.

### 3.2 Chat e conversas

| Consumidor | Método e path | Request | Resposta/uso | Implementação FastAPI | Estado |
|---|---|---|---|---|---|
| `chatService.sendChatMessage` | POST `/api/chat/message` | `conversation_id, message, history[], student_profile?, system_instruction?, anatomy_context?, agent_name?` | `response, conversation_id, agents_used, mode` | `api/agents.py:legacy_chat_message` | Compatibilidade parcial; validar schema e comportamento |
| `chatService.sendImageMessage` | POST `/api/chat/vision` | Multipart: `image, message, conversation_id, communication_style` | Resposta multimodal e metadata | Não localizado | Express legado |
| `chatWebSocket.createChatWebSocket` | WS `/ws/chat/{conversationId}` | Mensagens JSON/texto; eventos voice_state, agent, token, complete, error | Eventos incrementais | Não localizado | Express legado |
| `multiagentApi.askMultiAgentRealtime` | WS `/ws/agents/{sessionId}` | JSON: `query, target_agent, context` | Eventos de progresso, `result` ou `error` | Não localizado | Express legado |
| Consumidor não identificado | GET `/api/conversations/{session_id}` | Path | Conversa com mensagens e timestamps | `api/conversations.py:read_conversation` | Sem consumidor confirmado |

O router de conversas está registado em FastAPI, mas os serviços frontend inspeccionados não chamam este endpoint. As rotas Express `/api/conversations`, `/api/conversations/:id/messages` e `/api/conversations/message` são respostas placeholder no servidor legado e não equivalem ao contrato de leitura persistida FastAPI.

### 3.3 Autenticação, perfil e onboarding

| Consumidor | Método e path | Request | Resposta/uso | Implementação FastAPI | Estado |
|---|---|---|---|---|---|
| `authService.registerAccount` | POST `/api/auth/register` | `name, email, password, provider=local` | `access_token, token_type, expires_in, user` | `api/auth.py:register` | FastAPI implementado |
| `authService.loginAccount` | POST `/api/auth/login` | `email, password` | Mesmo contrato de sessão | `api/auth.py:login` | FastAPI implementado |
| `authService.logout` | POST `/api/auth/logout` | Bearer token | `ok: true` | `api/auth.py:logout` | FastAPI implementado |
| `authService.getCurrentUserProfile` | GET `/api/auth/me` | Bearer token | `{ user }` | `api/auth.py:me` | FastAPI implementado |
| `authService.getAuthProfiles` | GET `/api/auth/profiles` | Bearer token | `{ profiles: [user] }` | `api/auth.py:profiles` | FastAPI implementado; shape difere do Express legado |
| `authService.hydrateProfileFromBackend` | GET `/api/profile/{user_id}` | Bearer token | `{ profile }` | `api/auth.py:get_profile` | FastAPI implementado; apenas o próprio utilizador |
| Mesmo consumidor | GET `/api/profile/by-email?email=...` | Bearer token | `{ profile }` | `api/auth.py:get_profile_by_email` | FastAPI implementado; apenas email da sessão |
| `authService.syncProfileToBackend` | PUT `/api/profile/{user_id}` | `name, avatarUrl, onboarding` | `{ profile }` | `api/auth.py:update_profile` | **Divergente:** frontend não envia Authorization |
| `authService.syncOnboarding` | PUT `/api/onboarding/{user_id}` | `onboarding` e campos extra | `{ ok, onboarding }` | `api/auth.py:update_onboarding` | Path compatível; requer bearer token |
| `authService.fetchRemoteOnboarding` | GET `/api/onboarding/{user_id}` | Bearer token | `{ onboarding }` | `api/auth.py:get_onboarding` | FastAPI implementado |

**Riscos identificados:**
1. `syncProfileToBackend` omite o bearer token, apesar de o endpoint FastAPI exigir autenticação. A função captura a falha e devolve `ok: false`, o que pode ocultar a não sincronização.
2. `syncOnboarding` inclui `email`, `name` e `avatarUrl` no body, embora o schema FastAPI aceite apenas `onboarding`. O comportamento actual do Pydantic pode ignorar campos extra; o contrato deve ser limpo.
3. O frontend mantém utilizadores, perfis e onboarding em localStorage. `switchToSavedAccount` cria token `sim-...` local, que não é uma sessão válida FastAPI. O fluxo multi-conta precisa de decisão de produto e migração explícita.
4. As rotas Express de autenticação têm contratos diferentes e mecanismos em memória; não devem ser consideradas equivalentes à implementação FastAPI.

### 3.4 Conhecimento e formação RAG

| Consumidor | Método e path | Request | Implementação FastAPI | Estado |
|---|---|---|---|---|
| `knowledgeService.uploadKnowledge` | POST `/api/knowledge/upload` | Multipart: `file, title?, category` | FastAPI expõe POST `/api/knowledge/documents`, multipart `file, category`, dependência `X-Knowledge-Key` | **Divergente**: path, campo title e autenticação |
| `knowledgeService.listKnowledgeDocuments` | GET `/api/knowledge/documents` | Sem body | Mesmo path; resposta `{documents}` | Compatível estruturalmente |
| `knowledgeService.deleteKnowledgeDocument` | DELETE `/api/knowledge/documents/{docId}` | Path | Mesmo path, UUID | Compatível estruturalmente |
| `knowledgeService.searchKnowledge` | POST `/api/knowledge/search` | JSON `query, top_k` | Mesmo path; resposta inclui `matches, results, count` | Compatível |
| `trainingApi.getTrainingStats` | GET `/api/training/stats` | Sem body | Não localizado | Express legado |
| `trainingApi.ingestText` | POST `/api/training/ingest-text` | JSON `agent_name, source_title, content` | Não localizado | Express legado |
| `trainingApi.ingestPdf` | POST `/api/training/ingest-pdf` | Multipart `file, agent_name, source_title?` | Não localizado | Express legado |
| `trainingApi.getTrainingDocuments` | GET `/api/training/documents?agent_name=...` | Query opcional | Não localizado | Express legado |
| `trainingApi.deleteTrainingDocument` | DELETE `/api/training/documents?source_title=...&agent_name=...` | Query | Não localizado | Express legado |
| `trainingApi.sendAgentFeedback` | POST `/api/training/feedback` | JSON com sessão, agente, pergunta, resposta e rating | Não localizado | Express legado |

**Riscos identificados:**
- A interface de upload de conhecimento aponta para um path legado. A rota FastAPI exige `X-Knowledge-Key`, mas o frontend não envia esse header nem tem um fluxo visível de configuração dessa chave.
- O FastAPI não recebe o campo `title` no endpoint actual de ingestão; usa o nome do ficheiro como título.
- A gestão de documentos RAG está dividida entre `/api/knowledge/*` e `/api/training/*`. Antes de migrar, é necessário decidir se são domínios distintos (biblioteca documental vs. treino/feedback de agentes) ou se devem partilhar um serviço de conhecimento.
- Os endpoints de formação e feedback continuam apenas no Express inspeccionado.

### 3.5 Casos clínicos

O consumidor `clinicalCasesApi.js` chama os seguintes contratos:

| Método e path | Request | Implementação FastAPI | Estado |
|---|---|---|---|
| GET `/api/clinical/cases` | Query: search, specialty, difficulty, status, duration, bookmarked | Não localizado | Express legado |
| GET `/api/clinical/cases/{caseId}` | Path | Não localizado | Express legado |
| POST `/api/clinical/sessions` | JSON: case_id, mode, challenge_minutes, force_new | Não localizado | Express legado |
| GET `/api/clinical/sessions` | Sem body | Não localizado | Express legado |
| GET `/api/clinical/sessions/{sessionId}` | Path | Não localizado | Express legado |
| POST `/api/clinical/sessions/{sessionId}/investigate` | JSON variável | Não localizado | Express legado |
| POST `/api/clinical/sessions/{sessionId}/exams` | JSON: exam_id | Não localizado | Express legado |
| POST `/api/clinical/sessions/{sessionId}/stage` | JSON variável | Não localizado | Express legado |
| POST `/api/clinical/sessions/{sessionId}/tutor` | JSON: message, target_agent? | Não localizado | Express legado |
| POST `/api/clinical/sessions/{sessionId}/finalize` | JSON variável | Não localizado | Express legado |
| GET `/api/clinical/performance` | Sem body | Não localizado | Express legado |
| POST `/api/clinical/bookmarks/{caseId}` | Path | Não localizado | Express legado |

**Risco crítico de identidade:** `clinicalRequest` envia `X-Criza-User-Id`, derivado do estado local do browser. O Express usa esse valor como identificador de utilizador, sem validação de sessão no servidor. Um cliente pode alterar o header e tentar aceder a dados de outro utilizador. Na migração, a identidade deve vir exclusivamente da dependência de autenticação FastAPI; o header não pode definir o proprietário do recurso.

Existe ainda o ficheiro SQL `database/migrations/003_clinical_cases_schema.sql`, mas a existência de schema SQL não equivale a endpoints FastAPI nem comprova que a persistência clínica esteja ligada ao backend Python.

### 3.6 Voz, multimodalidade e media

| Consumidor | Método e path | Request | Implementação FastAPI | Estado |
|---|---|---|---|---|
| `voiceProfileService.getVoiceStatus` | GET `/api/voice/status` | Sem body | Não localizado | Express legado |
| `voiceProfileService.getVoiceProfiles` | GET `/api/voice/profiles` | Sem body | Não localizado | Express legado |
| `voiceProfileService.cloneVoiceProfile` | POST `/api/voice/clone-profile` | Multipart: audio_file?, name, consent_confirmed, manual_voice_id? | Não localizado | Express legado |
| `voiceProfileService.deleteVoiceProfile` | DELETE `/api/voice/profiles/{profileId}` | Path | Não localizado | Express legado |
| `voiceProfileService.synthesizeVoice` | POST `/api/voice/synthesize` | JSON: text, profile_id | Não localizado | Express legado |
| `mediaService.generateVideo` | POST `/api/media/generate-video` | JSON: topic, context, language, organ_id, focus_organ | Não localizado | Express legado |
| `mediaService.getVideoStatus` | GET `/api/media/video-status/{jobId}` | Path | Não localizado | Express legado |
| `chatService.sendImageMessage` | POST `/api/chat/vision` | Multipart: image, message, conversation_id, communication_style | Não localizado | Express legado |

A rota Express de transcrição `POST /api/voice/transcribe` foi localizada, mas não existe chamada correspondente no serviço `voiceProfileService.js` inspeccionado. O próprio handler declara `implemented: false`; não deve ser tratado como STT funcional.

Os serviços de voz não enviam bearer token. A migração deverá definir propriedade dos perfis vocais, consentimento verificável, retenção e eliminação antes de implementar endpoints equivalentes.

### 3.7 Anatomia 3D e assets

- O frontend contém modelos GLB, Draco e índice de metadados anatómicos sob `frontend/public/models/anatomy/`.
- A renderização 3D permanece responsabilidade do frontend.
- Não foi localizado, nos routers FastAPI registados, um endpoint de catálogo/manifesto anatómico.
- O Express declara `/api/anatomy/manifest` apenas no bloco de arranque de desenvolvimento.
- Não foi encontrado consumidor de API correspondente entre os serviços de API inspeccionados; confirmar se o frontend carrega os modelos directamente por paths estáticos antes de definir endpoint de catálogo.

## 4. WebSocket: contratos legados identificados

| Canal | Mensagem de entrada | Eventos de saída observados | FastAPI |
|---|---|---|---|
| `/ws/agents/{sessionId}` | JSON `query, target_agent, context` | Eventos de progresso do grafo; `{type:"result", data}`; `{type:"error", message}` | Não localizado |
| `/ws/chat/{conversationId}` | Mensagem de texto | `voice_state` (LISTENING/THINKING/SPEAKING/IDLE), `agent`, `token`, `complete`, `error` | Não localizado |

O fallback HTTP de `askMultiAgentRealtime` chama `POST /api/agents/ask` quando a ligação WebSocket falha. Não foi identificado fallback equivalente no serviço `chatWebSocket.js`.

Antes de implementar WebSockets FastAPI, documentar:
- autenticação no handshake sem expor token em query string;
- autorização para a sessão/conversa;
- schema e versão de cada evento;
- comportamento para mensagens inválidas, timeout e desconexão;
- heartbeat, reconexão, cancelamento e limites de concorrência;
- compatibilidade com os consumidores actuais.

## 5. Identidade, autorização e transporte — achados transversais

| Área | Evidência no código | Impacto |
|---|---|---|
| Chamadas sem bearer token | `multiagentApi`, `clinicalCasesApi`, `voiceProfileService`, `mediaService`, `knowledgeService` não adicionam token de sessão | Endpoints actuais não podem aplicar ownership consistente |
| Identidade clínica vinda do cliente | `X-Criza-User-Id` é criado a partir de localStorage/estado local | Risco de impersonação e acesso cruzado |
| Perfil sem bearer | `syncProfileToBackend` envia PUT sem Authorization | FastAPI rejeita; erro é convertido em `ok:false` |
| Sessões e histórico | IDs externos consultados sem filtrar por utilizador | Risco de leitura/eliminação de dados de outra sessão |
| RAG de ingestão | Chave de ingestão é exigida pelo FastAPI, mas não fornecida pelo serviço frontend | Upload falha quando encaminhado ao FastAPI |
| WebSockets | URLs não incluem mecanismo de autenticação e handlers Express não verificam utilizador | Migração precisa de desenho de segurança explícito |
| CORS | FastAPI usa `settings.cors_origin_list` | Confirmar origens reais de desenvolvimento e produção na configuração de ambiente |

Estes achados devem ser tratados como requisitos de C0.2. Não corrigir pontualmente os consumidores antes de decidir o contrato de identidade comum, para evitar soluções inconsistentes.

## 6. Inventário de routers FastAPI registados

Em `backend/app/main.py` são registados:
- `agents_router` com prefixo `/api`;
- `chat_router` com prefixo `/api`;
- `conversations_router` com prefixo `/api`;
- `knowledge_router` com prefixo `/api`;
- `auth_router` com prefixo `/api`;
- `profile_router` com prefixo `/api`.

Não foram registados routers FastAPI para `clinical`, `voice`, `media`, `training`, `anatomy` ou WebSockets.

## 7. Prioridades para C0.2 e C0.3

### C0.2 — Identidade e autorização
1. Definir `current_user` como fonte única de identidade autenticada.
2. Criar matriz de ownership para conversas, histórico, casos clínicos, documentos, perfis vocais, ficheiros e tarefas.
3. Remover a confiança em `X-Criza-User-Id` como identidade; manter headers técnicos apenas quando não definem proprietário.
4. Exigir autenticação nos endpoints privados e testar utilizador A contra recursos do utilizador B.
5. Corrigir sincronização de perfil/onboarding e decidir a política de migração de localStorage e multi-conta.
6. Definir autenticação WebSocket e estratégia de reconexão.

### C0.3 — Contratos e compatibilidade
1. Formalizar schemas request/response para cada domínio.
2. Resolver o contrato de upload RAG (path, título, categoria e chave/permissão).
3. Decidir a relação entre biblioteca `knowledge` e gestão `training`.
4. Definir envelope de eventos WebSocket com versão.
5. Criar testes de contrato e regressão antes de migrar consumidores.
6. Manter rotas Express até equivalência funcional comprovada e migração de dados concluída.

## 8. Critérios de aceitação de C0.1

- [x] Consumidores HTTP e WebSocket principais identificados nos serviços frontend.
- [x] Routers FastAPI registados e rotas correspondentes inspeccionados.
- [x] Rotas Express relevantes inspeccionadas para diferenciar legado de ausência total.
- [x] Divergências de paths, payloads, headers e formatos documentadas.
- [x] Riscos de identidade/ownership registados.
- [ ] Testes dinâmicos de cada contrato executados contra ambiente integrado.
- [ ] Cobertura confirmada por telemetria/tráfego real de todas as páginas e fluxos.
- [ ] Revisão humana dos contratos e decisões de C0.2/C0.3.

**C0.1 está concluída como inventário estático verificável.** A etapa não declara a migração concluída nem valida runtime. Os itens pendentes são gates explícitos antes de se considerar o inventário totalmente validado.

## 9. Próximo passo

Abrir revisão desta matriz. Após aprovação, iniciar C0.2 numa PR independente, começando pela identidade e autorização comuns. Não criar ainda endpoints clínicos, de voz ou multimodais e não remover Express nesta etapa.
