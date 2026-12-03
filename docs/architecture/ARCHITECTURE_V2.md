# CRIZA AI — Arquitectura de referência v2

**Estado:** aprovada para migração incremental  
**Branch de implementação:** architecture/fastapi-migration-phase-1

## 1. Objectivo

Separar a interface, a API, a orquestração de agentes, a persistência e os
serviços de infraestrutura. A migração não deve interromper o frontend nem
eliminar funcionalidades já existentes.

## 2. Arquitectura alvo

- **Frontend:** HTML5, CSS3, JavaScript ES6+ e Vite.
- **Visualização 3D:** Three.js.
- **API principal:** Python, FastAPI e Uvicorn.
- **Orquestração:** LangGraph e LangChain Core.
- **Gateway de modelos:** Google GenAI SDK inicialmente; provedores adicionais
  devem ser integrados exclusivamente através deste gateway.
- **Persistência transaccional:** PostgreSQL.
- **Pesquisa semântica:** pgvector.
- **ORM/migrações:** SQLAlchemy e Alembic.
- **Cache e filas:** Redis.
- **Ficheiros:** object storage compatível com S3.
- **Contratos e validação:** Pydantic.
- **Testes:** Pytest.

## 3. Fluxo de uma solicitação

1. O frontend envia a pergunta à API FastAPI.
2. A API valida identidade, sessão, payload e permissões.
3. O Master Agent identifica a intenção e selecciona até três especialistas.
4. Os especialistas consultam o contexto e, após a integração RAG, recuperam
   conhecimento autorizado no PostgreSQL/pgvector.
5. O gateway encaminha a geração para o fornecedor de IA configurado.
6. O sintetizador consolida as respostas e assinala limitações.
7. A API persiste a conversa e devolve resposta e metadados ao frontend.

## 4. Limites de responsabilidade

- O frontend não comunica directamente com fornecedores de modelos.
- Chaves e credenciais existem apenas no backend.
- Os agentes não acedem directamente à base de dados; usam serviços/repositórios.
- O gateway é o único ponto de integração com SDKs de modelos.
- Dados de utilizador e conversas devem ser isolados por identidade e sessão.

## 5. Estratégia de migração

### Fase 1 — Fundação (branch actual)
Criar backend FastAPI paralelo, contratos compatíveis, LangGraph inicial,
gateway Gemini, schema PostgreSQL/pgvector e infraestrutura local PostgreSQL
+ Redis. O Express permanece intacto.

### Fase 2 — Persistência
Implementar SQLAlchemy, Alembic, repositórios, migração de sessões, mensagens,
feedback e conhecimento dos ficheiros JSON existentes.

### Fase 3 — RAG
Migrar embeddings e recuperação para pgvector; implementar ingestão, chunking,
metadados, controlo de acesso e avaliação da qualidade da recuperação.

### Fase 4 — Agentes
Migrar progressivamente os agentes existentes, preservando nomes, prompts,
capacidades e contratos do frontend. Implementar execução paralela,
sintetizador, timeouts e observabilidade.

### Fase 5 — Integração e transição
Migrar endpoints REST e WebSocket, validar os fluxos de voz, texto, visão,
treino, casos clínicos e Laboratório 3D. Só depois alterar o proxy/frontend e
retirar o Express.

## 6. Regras de segurança e qualidade

- Não guardar segredos no Git.
- Validar todos os inputs com Pydantic.
- Aplicar autenticação e autorização antes de expor dados pessoais.
- Usar migrations versionadas; nunca alterar o schema de produção manualmente.
- Registar métricas, erros e latência sem expor conteúdo sensível.
- Respostas médicas são educativas e devem explicitar limites e incertezas.
- Testes de contrato devem garantir compatibilidade com o frontend legado.

## 7. Estado actual

A Fase 1 foi iniciada nesta branch. O backend Express e os serviços JavaScript
continuam a ser a implementação legada activa. A nova API Python é paralela e
ainda não substitui o servidor existente.
