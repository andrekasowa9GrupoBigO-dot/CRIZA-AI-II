# C0.2 — Identidade e autorização: plano de implementação

**Estado:** plano técnico para revisão  
**Branch:** `architecture/phase-c02-identity-authorization`  
**Base:** `main` — `6f72e35c89fe9efa4695ed470fa937b3ca094414`  
**Escopo:** estabelecer identidade autenticada única no FastAPI e autorização por proprietário nos recursos privados já existentes.

## 1. Objectivo

Todas as operações privadas devem obter a identidade exclusivamente da sessão bearer validada pelo FastAPI. Nenhum `user_id`, `X-Criza-User-Id`, `session_id` ou outro valor enviado pelo browser pode, por si só, conceder acesso a dados de outro utilizador.

A dependência `current_user` já existe em `backend/app/api/auth.py`. C0.2 deve reutilizá-la, não criar um segundo mecanismo de autenticação.

## 2. Estado actual confirmado

- `current_user` valida bearer token através do hash persistido em `auth_sessions` e verifica expiração.
- Registo, login, logout, perfil e onboarding já usam a conta persistente.
- `/api/agents/ask`, chat HTTP, histórico e leitura de conversas não exigem `current_user`.
- `ConversationSession.user_id` existe, mas é nullable e não é preenchido por `save_exchange`.
- `external_session_id` é actualmente único globalmente, não por utilizador.
- O frontend não envia bearer token nos pedidos multiagente nem nas operações de histórico.
- `syncProfileToBackend` não envia Authorization.
- O frontend cria tokens simulados para alternância de contas locais; esses tokens não são sessões válidas no FastAPI.
- As rotas de ingestão RAG usam uma chave técnica separada; o catálogo documental actual é global.

## 3. Princípios obrigatórios

1. **Fonte única de identidade:** `current_user` é a única fonte de identidade autenticada no backend.
2. **Ownership no servidor:** cada consulta e mutação de recurso privado deve filtrar pelo `user.id` autenticado.
3. **Negação por defeito:** ausência de sessão válida resulta em HTTP 401; recurso pertencente a outro utilizador resulta em HTTP 404 para evitar enumeração.
4. **Sem confiança em headers de identidade:** remover o uso de `X-Criza-User-Id` como identidade. O header não pode substituir bearer auth.
5. **Compatibilidade explícita:** mudanças nos contratos frontend/backend devem ser feitas em conjunto e cobertas por testes.
6. **Preservação de dados:** nenhuma migração deve apagar conversas existentes ou atribuí-las automaticamente a um utilizador.
7. **Sem regressão do fluxo público:** apenas endpoints privados exigem autenticação; health e catálogo público de agentes podem permanecer públicos.

## 4. Recursos e políticas

| Recurso | Identidade/ownership | Política |
|---|---|---|
| Conta e perfil | `UserAccount.id == current_user.id` | Apenas o próprio utilizador |
| Onboarding | `UserAccount.id == current_user.id` | Apenas o próprio utilizador |
| Conversas | `ConversationSession.user_id` | Apenas proprietário autenticado |
| Mensagens | Derivada da conversa proprietária | Nunca autorizar por ID da mensagem isolado |
| Histórico de agentes | Sessão pertencente ao utilizador | Listar/limpar apenas sessões próprias |
| Casos clínicos e simulações | Utilizador autenticado | Aplicar ownership quando o domínio for migrado do Express |
| Perfis vocais e ficheiros | Utilizador autenticado + consentimento/política de armazenamento | Aplicar ownership na migração de voz/media |
| Biblioteca de conhecimento | Corpus institucional/global | Leitura conforme política do produto; ingestão/remoção apenas operador autorizado |
| Saúde, catálogo de agentes | Sem dados privados | Público |

Não introduzir roles administrativas improvisadas nesta etapa. A autorização administrativa para gestão do corpus deve continuar isolada por segredo de servidor, até existir um modelo formal de papéis e permissões.

## 5. Plano de implementação por incrementos

### C0.2-A — Conversas e agentes

1. Exigir `Depends(current_user)` em `POST /api/agents/ask`, `POST /api/chat/message`, GET/DELETE do histórico e `GET /api/conversations/{session_id}`.
2. Alterar `save_exchange` para receber `user_id` autenticado.
3. Consultar e alterar sessões sempre por `user_id + external_session_id`.
4. Substituir a unicidade global de `external_session_id` por índice/constraint composto adequado ao modelo multiutilizador.
5. Garantir que mensagens são carregadas através de uma sessão já autorizada.
6. Actualizar o frontend multiagente e chat HTTP para enviar bearer token.
7. Actualizar histórico e leitura de conversa para usar a mesma sessão autenticada.
8. Adicionar testes de isolamento entre utilizadores A e B.

### C0.2-B — Perfil, onboarding e sessão frontend

1. Corrigir `syncProfileToBackend` para enviar bearer token e verificar `response.ok`.
2. Enviar apenas os campos definidos no schema de perfil/onboarding.
3. Deixar de tratar tokens `sim-*` como sessões autenticadas.
4. Definir a alternância entre contas locais como funcionalidade indisponível para contas persistentes até cada conta ter sessão própria validada.
5. Manter os dados locais antigos sem os enviar como identidade confiável ao backend.
6. Adicionar testes de contrato para perfil e onboarding.

### C0.2-C — Preparação dos próximos domínios

1. Definir dependências reutilizáveis para autenticação e ownership de recursos.
2. Registar políticas de acesso para casos clínicos, voz, media e uploads.
3. Não criar endpoints desses domínios nesta subetapa.
4. Não implementar WebSockets autenticados até o contrato de handshake, eventos e reconexão ser definido em C0.3.

## 6. Migração de dados: sessões antigas sem proprietário

A tabela actual permite `user_id = NULL`. Essas linhas podem representar sessões criadas antes da autenticação persistente ou pelo servidor legado.

**Política proposta:** preservar todas as linhas sem proprietário como dados legados órfãos, sem as expor a utilizadores autenticados e sem atribuição automática.

Justificação:
- não existe evidência fiável para determinar quem criou cada sessão;
- associar por email, browser ou último utilizador activo seria uma inferência insegura;
- apagar os dados seria uma perda irreversível.

Uma eventual importação/recuperação deve ser uma operação separada, com prova de titularidade e auditoria. A migração deve preservar os registos órfãos e permitir que novas sessões tenham proprietário obrigatório.

## 7. Testes de segurança obrigatórios

- Sem bearer token: 401 em todos os endpoints privados.
- Token inválido ou expirado: 401.
- Utilizador A cria sessão; utilizador B tenta ler: 404.
- Utilizador B tenta adicionar mensagens à sessão de A: 404/negação.
- Utilizador B tenta limpar histórico de A: 404/negação.
- Utilizador A não consegue descobrir sessões de B através de IDs.
- Alterar `X-Criza-User-Id` não altera a identidade efectiva.
- Perfil e onboarding de outro UUID: 404.
- Health e catálogo público continuam acessíveis sem sessão.
- Dados legados com `user_id = NULL` permanecem preservados e inacessíveis através dos endpoints privados.

Os testes devem usar duas contas independentes e a mesma base de dados de teste configurada para migrations. Não aceitar apenas testes unitários da função de ownership.

## 8. Sequência de entrega

| Entrega | Resultado |
|---|---|
| C0.2-A | API de conversas/agentes segura e frontend alinhado |
| C0.2-B | Perfil/onboarding e estado de sessão frontend corrigidos |
| C0.2-C | Políticas e dependências documentadas para domínios seguintes |
| C0.2 final | Testes de isolamento e regressão aprovados |

Cada incremento deve ser entregue numa PR separada ou numa PR pequena com commits claramente delimitados. Nenhuma remoção do Express faz parte de C0.2.

## 9. Critérios de aceitação

- Nenhum endpoint privado de conversa/histórico aceita utilizador não autenticado.
- O proprietário é sempre obtido de `current_user`.
- Consultas e mutações filtram pelo proprietário.
- Dois utilizadores não conseguem ler, alterar ou eliminar dados um do outro.
- Sessões legadas sem proprietário são preservadas, mas não expostas.
- Frontend e backend usam o mesmo contrato bearer.
- Testes de regressão e de isolamento passam.
- Nenhuma rota Express é removida antes da migração funcional correspondente.

## 10. Decisão solicitada

Aprovar a política de preservação das sessões antigas sem proprietário e a execução faseada C0.2-A → C0.2-B → C0.2-C. Esta PR é apenas documentação: não altera runtime, base de dados nem comportamento do produto.
