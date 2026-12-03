# CRIZA AI — Arquitectura de referência v2

**Estado:** migração incremental em curso  
**Branch:** architecture/fastapi-migration-phase-1

## Arquitectura alvo

- Frontend: HTML5, CSS3, JavaScript ES6+ e Vite; visualização 3D com Three.js.
- API: Python, FastAPI e Uvicorn.
- Orquestração multiagente: LangGraph e LangChain Core.
- Gateway de modelos: Google GenAI SDK inicialmente.
- Dados transaccionais: PostgreSQL; pesquisa vetorial: pgvector.
- ORM e versionamento: SQLAlchemy 2.x e Alembic.
- Cache/filas: Redis; ficheiros: object storage compatível com S3.
- Contratos: Pydantic; testes: Pytest.

## Fluxo de solicitação

Frontend → FastAPI → validação/contexto → Master Agent/LangGraph → especialistas → RAG/pgvector → gateway do modelo → síntese → persistência → frontend.

## Fases

1. Fundação: FastAPI paralelo, gateway Gemini, LangGraph inicial, contratos e Docker Compose.
2. Persistência: SQLAlchemy assíncrono, modelos e repositórios, histórico de conversas e Alembic baseline.
3. RAG: ingestão, chunking, embeddings, recuperação pgvector, controlo de acesso e avaliação.
4. Agentes: migrar agentes legados preservando prompts, capacidades e contratos; adicionar timeouts e observabilidade.
5. Transição: migrar REST/WebSocket, validar fluxos e só depois alterar o frontend para retirar o Express.

## Regras

- Express e serviços JavaScript permanecem operacionais durante a migração.
- Não remover ficheiros JSON nem dados legados antes de migração verificada.
- Não expor dados sem autenticação e autorização; isolamento por utilizador continua pendente.
- Não guardar credenciais no Git.
- VECTOR(768) deve corresponder ao modelo de embeddings efectivamente escolhido.
- Aplicar migrations em ordem e manter backups antes de alterações de schema.
- Respostas da plataforma são educativas e devem explicitar limites e incertezas.

## Estado

A Fase 2 já contém persistência inicial de mensagens e recuperação de histórico. Migração de dados legados, RAG funcional, autenticação, Redis e testes de integração ainda não estão concluídos.
