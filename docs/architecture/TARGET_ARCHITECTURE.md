# CRIZA AI — Arquitectura-alvo

## Objectivo

Este documento define a arquitectura de referência para a evolução do CRIZA AI. O objectivo é separar claramente a interface, a API de aplicação, a orquestração de agentes e os serviços de dados, permitindo que diferentes colaboradores trabalhem por módulos.

## Arquitectura-alvo

```text
[Browser]
   |
   v
[Frontend: Vanilla JavaScript + Vite]
   |
   | HTTP / WebSocket (quando necessário)
   v
[Backend API: Python + FastAPI]
   |
   +--> [Application Services]
   |       +--> [LangGraph: Master Agent + agentes especialistas]
   |       +--> [RAG: ingestão, chunking, embeddings, retrieval]
   |       +--> [Model Gateway: Gemini]
   |       +--> [Conversation / User / Learning services]
   |
   +--> [PostgreSQL + pgvector]
   |
   +--> [Redis: cache, filas e estado efémero, conforme implementação]
   |
   +--> [Object Storage: documentos e ficheiros, conforme implementação]
```

## Responsabilidade de cada camada

| Camada | Tecnologia de referência | Responsabilidade |
|---|---|---|
| Frontend | HTML, CSS, Vanilla JS, Vite | Interface, navegação e experiência do estudante |
| API | FastAPI | Contratos HTTP, validação, autenticação e dependências |
| Agentes | LangGraph | Orquestração, encaminhamento e execução dos agentes |
| Modelos | Gemini via Model Gateway | Geração e embeddings sem acoplamento do domínio ao fornecedor |
| RAG | Serviço Python + pgvector | Ingestão, segmentação, embeddings e recuperação semântica |
| Dados transaccionais | PostgreSQL + SQLAlchemy Async | Utilizadores, sessões, mensagens e dados da plataforma |
| Cache/estado efémero | Redis | Cache e coordenação quando necessário |
| Ficheiros | Object Storage | Armazenamento durável de documentos e uploads |

## Estado do repositório

- O frontend Vite permanece no workspace `frontend/`.
- O backend Python/FastAPI está em `backend/` e é a API-alvo para novas funcionalidades.
- O backend já contém módulos iniciais de agentes LangGraph, gateway Gemini, persistência SQLAlchemy e endpoints de conversas e conhecimento.
- O RAG inicial utiliza embeddings Gemini e a tabela vetorial PostgreSQL/pgvector existente.
- O servidor Node.js/Express e os seus serviços continuam no repositório como implementação legada durante a transição. Não devem receber novas funcionalidades de domínio que pertençam à arquitectura-alvo, salvo correcções necessárias para manter compatibilidade durante a migração.
- A presença de Redis e object storage na arquitectura não significa que todos os fluxos já estejam implementados.

## Comandos de desenvolvimento

A partir da raiz do repositório:

- `npm run dev:frontend`: inicia o frontend Vite.
- `npm run dev:backend`: inicia a API FastAPI na porta 8000.
- `npm run dev:legacy`: inicia o servidor Express legado.
- `npm run build`: compila o frontend.
- `npm run backend:test`: executa os testes Python.

Para executar frontend e backend em simultâneo, abrir dois terminais separados. O comando `npm run dev` existente é preservado para não alterar o comportamento legado dos colaboradores.

## Regras para contribuições

1. Novos endpoints e regras de negócio devem ser implementados em `backend/app/`.
2. O frontend deve consumir a API FastAPI através de contratos HTTP documentados.
3. A lógica dos agentes deve permanecer nos módulos LangGraph, sem chamadas Gemini dispersas pela API.
4. Acesso à base de dados deve usar os modelos e sessões SQLAlchemy do backend.
5. Operações RAG devem reutilizar o serviço de conhecimento e o esquema pgvector existente.
6. Não criar tabelas vectoriais duplicadas nem alterar migrations aplicadas sem uma migration nova e revisão.
7. O Express é legado durante a migração; não o remover até que as rotas, dados e integrações necessárias estejam migrados e verificados.

## Limites desta entrega

Este documento e os comandos de desenvolvimento alinham a organização e a orientação do repositório. Não significam que a migração funcional do Express terminou, nem que todos os serviços indicados estão completos ou validados em produção.
