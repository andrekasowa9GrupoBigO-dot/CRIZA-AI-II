# CRIZA AI — C0.3: Contratos HTTP e schemas base

**Estado:** implementação inicial para revisão  
**Branch:** `architecture/phase-c03-api-contracts`  
**Base:** `main` — commit `46a9f0d0729d193710c08695261737f41111ac09`  
**Âmbito:** formalização dos contratos actualmente implementados e consumidos; sem alteração intencional dos paths ou dos formatos JSON existentes.

## 1. Objectivo e regra de compatibilidade

Os schemas Pydantic são a fonte de verdade dos contratos HTTP do FastAPI. Os modelos de request definem validação de entrada; os modelos de response definem explicitamente os campos públicos devolvidos. O OpenAPI gerado pela aplicação é a especificação legível por ferramentas e colaboradores.

Esta etapa formaliza a superfície existente. Não cria endpoints de domínio novos nem migra automaticamente os consumidores Express-only identificados no inventário C0.1.

## 2. Contratos formalizados

| Domínio | Operações cobertas | Request | Response |
|---|---|---|---|
| Agentes | catálogo, execução, histórico e eliminação do histórico | `AgentAskRequest` | `AgentCatalogItem`, `AgentAskResponse`, `AgentHistoryResponse`, `AgentHistoryDeleteResponse` |
| Chat HTTP | envio de mensagem | `ChatMessageRequest` | `ChatMessageResponse` |
| Conversas | leitura de conversa | path `session_id` | `ConversationResponse` |
| Autenticação | registo, login, logout, utilizador actual e perfis | `RegisterRequest`, `LoginRequest` | `AuthSessionResponse`, `OkResponse`, `UserEnvelope`, `ProfilesEnvelope` |
| Perfil/onboarding | leitura e actualização | `ProfileUpdate`, `OnboardingUpdate` | `ProfileEnvelope`, `OnboardingEnvelope`, `OnboardingUpdateResponse` |
| Conhecimento/RAG | pesquisa, listagem, ingestão e eliminação documental | `KnowledgeSearchRequest` e multipart documentado pelo FastAPI | `KnowledgeSearchResponse`, `KnowledgeDocumentsResponse`, `KnowledgeUploadResponse`, `KnowledgeDeleteResponse` |
| Saúde | verificação de disponibilidade | sem body | `HealthResponse` |

## 3. Convenções HTTP

- Prefixo actual: `/api`; os paths existentes são preservados.
- JSON usa nomes de campos já consumidos pelo frontend, incluindo `session_id`, `conversation_id`, `agents_used` e `avatarUrl`.
- Upload documental continua multipart em `POST /api/knowledge/documents`, com campos `file` e `category`, e header `X-Knowledge-Key`.
- Autenticação de endpoints privados continua no header `Authorization: Bearer <token>`.
- Sucesso usa o status HTTP definido na rota (por exemplo, 201 no registo e 200 nas restantes operações).
- Erros de `HTTPException` mantêm o envelope FastAPI `{"detail": ...}`. Erros de validação mantêm `detail` como lista de ocorrências Pydantic. Não se introduz um novo envelope de erro nesta fase para evitar quebra de compatibilidade.
- A ausência de resposta de sucesso tipada numa rota é considerada lacuna de contrato e deve ser corrigida antes de acrescentar consumidores.

## 4. Compatibilidade e limites

- Os modelos de resposta filtram campos internos e tornam explícito o formato público.
- Os contratos não afirmam que endpoints Express-only estejam disponíveis no FastAPI.
- Os consumidores frontend ainda têm divergências documentadas no inventário C0.1, incluindo upload de conhecimento e endpoints de formação, casos clínicos, voz e multimédia. Essas migrações não fazem parte deste PR.
- O fallback multiagente permanece HTTP autenticado. Não são criados nem activados WebSockets nesta fase.
- Eventos WebSocket legados permanecem inventariados para desenho posterior em C0.4.
- Não são introduzidas alterações de base de dados, migrations, novos providers, filas ou Redis.

## 5. Testes e critérios de aceitação

A suite de contratos verifica:
1. Presença das operações HTTP esperadas no OpenAPI.
2. Associação de schemas de request e response às rotas.
3. Limites de validação relevantes e defaults compatíveis.
4. Formato efectivo das respostas públicas de saúde e catálogo.
5. Continuidade dos testes de autorização e compatibilidade já existentes.

Comandos de validação local:

```bash
cd backend
PYTHONPATH=. python -m pytest -q
python -m compileall -q app
```

```bash
cd frontend
npm test
npm run build
```

## 6. Fora do âmbito

- Implementação de WebSockets, autenticação de handshake ou novos eventos.
- Uploads e processamento multimédia.
- Jobs assíncronos e filas.
- Novos endpoints de Casos Clínicos, Voz, Formação ou Anatomia.
- Normalização global do envelope de erro, que exige uma migração coordenada dos consumidores.

## 7. Gate seguinte

C0.3 só deve ser integrada depois de os testes backend, testes frontend e build passarem e de o diff ser revisto. A aprovação do responsável pelo projecto é necessária antes de qualquer merge para `main`.
