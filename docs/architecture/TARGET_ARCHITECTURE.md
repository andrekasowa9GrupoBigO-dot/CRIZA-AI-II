# CRIZA AI — Arquitectura-alvo

## Objectivo

Definir a arquitectura de referência para a evolução do CRIZA AI, separando interface, API, orquestração de agentes e serviços de dados para permitir desenvolvimento colaborativo por módulos.

## Arquitectura-alvo

```text
[Browser]
   |
   v
[Frontend: Vanilla JavaScript + Vite]
   | HTTP / WebSocket
   v
[Backend API: Python + FastAPI]
   |
   +--> [LangGraph: Master Agent + agentes especialistas]
   +--> [RAG: ingestão, chunking, embeddings, retrieval]
   +--> [Model Gateway: Gemini]
   +--> [Serviços de conversas, utilizadores e aprendizagem]
   |
   +--> [PostgreSQL + pgvector]
   +--> [Redis: cache/estado efémero, quando necessário]
   +--> [Object Storage: documentos e ficheiros]
```

## Responsabilidade de cada camada

| Camada | Tecnologia | Responsabilidade |
|---|---|---|
| Frontend | HTML, CSS, Vanilla JS, Vite | Interface e experiência do estudante |
| API | FastAPI | Contratos HTTP, validação e dependências |
| Agentes | LangGraph | Orquestração e execução dos agentes |
| Modelos | Gemini via Model Gateway | Geração e embeddings sem acoplamento do domínio ao fornecedor |
| RAG | Python + pgvector | Ingestão, segmentação, embeddings e recuperação semântica |
| Dados | PostgreSQL + SQLAlchemy Async | Persistência transaccional |
| Cache | Redis | Cache e coordenação quando necessário |
| Ficheiros | Object Storage | Armazenamento durável de documentos e uploads |

## Estado do repositório

- O frontend Vite permanece em `frontend/`.
- O backend Python/FastAPI em `backend/` é a API-alvo para novas funcionalidades.
- O backend contém módulos iniciais de agentes LangGraph, gateway Gemini, persistência SQLAlchemy e endpoints de conversas e conhecimento.
- O RAG inicial utiliza embeddings Gemini e o esquema PostgreSQL/pgvector existente.
- O servidor Node.js/Express permanece como implementação legada durante a transição. Novas funcionalidades de domínio devem ser implementadas no backend Python, excepto quando seja necessária compatibilidade temporária.
- Redis e object storage fazem parte da arquitectura de referência, mas a presença na arquitectura não significa que todos os fluxos estejam implementados.

## Comandos de desenvolvimento

A partir da raiz:

- `npm run dev:frontend`: inicia o frontend Vite.
- `npm run dev:backend`: inicia a API FastAPI na porta 8000.
- `npm run dev:legacy`: inicia o servidor Express legado.
- `npm run build`: compila o frontend.
- `npm run backend:test`: executa os testes Python.

Executar frontend e backend em terminais separados. O comando `npm run dev` existente é preservado para não quebrar os fluxos actuais dos colaboradores.

## Regras para contribuições

1. Novos endpoints e regras de negócio devem ser implementados em `backend/app/`.
2. O frontend deve consumir a API FastAPI através de contratos HTTP documentados.
3. A lógica dos agentes permanece nos módulos LangGraph.
4. O acesso à base de dados usa SQLAlchemy e as sessões do backend.
5. Operações RAG reutilizam o serviço de conhecimento e o esquema pgvector existente.
6. Não criar tabelas vectoriais duplicadas nem alterar migrations já aplicadas; novas alterações de esquema exigem migration nova e revisão.
7. Não remover Express até que as rotas, dados e integrações necessárias tenham sido migrados e verificados.

## Limites

Esta definição e os comandos de desenvolvimento alinham a organização e a direcção do repositório. Não significam que a migração funcional do Express terminou, nem que todos os serviços estejam completos ou validados em produção.
