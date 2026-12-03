# Estado da migração de arquitectura

## Fase 1 — Fundação

- [x] Criar backend Python/FastAPI paralelo.
- [x] Criar gateway centralizado Gemini.
- [x] Criar grafo LangGraph inicial com planeamento, especialistas paralelos e síntese.
- [x] Definir contrato compatível com `query`, `session_id`, `target_agent` e `context`.
- [x] Adicionar migration SQL para sessões, mensagens, conhecimento e feedback.
- [x] Adicionar Docker Compose para PostgreSQL/pgvector e Redis.
- [ ] Instalar dependências e executar testes no ambiente do projecto.
- [ ] Ligar persistência SQLAlchemy/Alembic.
- [ ] Migrar RAG, memória e histórico do backend legado.
- [ ] Migrar WebSocket e restantes rotas.
- [ ] Executar testes de regressão do frontend antes da troca do backend principal.

## Risco controlado

O Express permanece intacto e continua a ser o servidor principal até que os
endpoints equivalentes em FastAPI tenham sido testados. Não remover dados JSON,
rotas ou agentes legados nesta fase.
