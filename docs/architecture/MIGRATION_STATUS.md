# Estado da migração de arquitectura

## Fase 1 — Fundação

- [x] Backend Python/FastAPI paralelo.
- [x] Gateway Gemini e grafo LangGraph inicial.
- [x] Contrato inicial compatível com o frontend.
- [x] Docker Compose para PostgreSQL/pgvector e Redis.
- [x] Documentação da arquitectura e migração.

## Fase 2 — Persistência (implementação inicial)

- [x] SQLAlchemy 2.x assíncrono e sessão de base de dados.
- [x] Modelos ORM para sessões, mensagens, feedback e chunks existentes.
- [x] Repositório para persistência transaccional de cada troca.
- [x] Endpoint para recuperar o histórico de uma sessão.
- [x] Configuração Alembic com baseline stamp-only.
- [x] Corrigir migration 004 para estender a tabela pgvector existente em vez de duplicá-la.
- [ ] Aplicar migrations e baseline numa base local.
- [ ] Executar testes de integração e validar concorrência de sessões.
- [ ] Migrar ficheiros JSON de memória/histórico para PostgreSQL.
- [ ] Implementar ingestão RAG e pesquisa semântica efectiva.

## Fases seguintes

- [ ] Migrar todos os agentes e endpoints REST/WebSocket.
- [ ] Implementar autenticação/autorização e isolamento por utilizador.
- [ ] Integrar Redis, object storage e observabilidade.
- [ ] Executar testes de regressão do frontend antes da troca do backend principal.

## Risco controlado

O Express permanece intacto e continua a ser o servidor legado activo. Não remover dados JSON, rotas ou agentes existentes antes da migração e verificação. Esta fase ainda precisa de validação num ambiente PostgreSQL real.
