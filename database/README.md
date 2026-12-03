# CRIZA Database

## PostgreSQL local

1. Crie uma base de dados CRIZA.
2. Instale a extensão pgvector disponível no servidor.
3. Execute:

```bash
psql "postgresql://USER:PASSWORD@localhost:5432/criza" -f migrations/001_initial_schema.sql
psql "postgresql://USER:PASSWORD@localhost:5432/criza" -f migrations/002_knowledge_pgvector.sql
```

## Supabase

1. Abra SQL Editor.
2. Execute `001_initial_schema.sql`.
3. Active/valide a extensão `vector` em Database > Extensions.
4. Execute `002_knowledge_pgvector.sql`.

Não exponha a chave de serviço no frontend. A aplicação RAG local persiste documentos em `backend/storage/knowledge/` até ser ligada à PostgreSQL com pgvector.
