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


## Fase D2 — Fecho arquitectural (em implementação)

**Branch:** `phase-d2/fastapi-architectural-closure`

### Implementado nesta branch
- API de conhecimento protegida por autenticação Bearer.
- Upload da biblioteca alinhado com `POST /api/knowledge/documents`; título editorial aceite pelo backend.
- Documentos RAG associados ao utilizador proprietário, mantendo documentos globais legados legíveis.
- Pesquisa executada pelos agentes limitada a documentos globais e aos documentos do próprio estudante.
- Migrações Alembic `0007_knowledge_document_owner` e `0008_agent_feedback_owner`.
- API FastAPI `/api/training/*`: estatísticas, ingestão de texto/PDF, listagem, eliminação e feedback.
- Feedback de agentes associado ao utilizador autenticado.
- Frontend da biblioteca e do módulo de formação envia token Bearer.
- Testes de contrato/autenticação para a API de formação e conhecimento.
- Architecture CI configurado para também observar pushes em branches `phase-d2/**`.

### Validação ainda pendente
- Executar testes Python e build frontend em CI; não foi localizado qualquer workflow run para esta branch.
- Aplicar as migrações numa instância PostgreSQL/pgvector real.
- Testar ingestão e pesquisa com credenciais Gemini reais.
- Confirmar isolamento de dados em testes de integração com dois utilizadores.
- Fechar a decisão sobre a rota legada de geração de tours 3D e confirmar se existe consumidor activo.
- Confirmar a necessidade do helper WebSocket legado; o cliente multiagente actual usa HTTP FastAPI como fallback.
- Migrar ou desactivar de forma controlada os restantes pontos de arranque Express. O Express ainda não foi removido.

**Estado:** implementação parcial de D2; não pronta para merge na `main`.


## Actualização D2 — implementação e CI

### Implementado na branch
- Biblioteca RAG e módulo de formação protegidos por Bearer e com ownership por utilizador.
- Endpoints FastAPI de formação e feedback dos agentes.
- WebSocket de chat FastAPI com autenticação no primeiro frame JSON; o token não é enviado na query string.
- Roteiros 3D migrados para `/api/media/tours`, com persistência PostgreSQL e consulta limitada ao proprietário. O serviço gera roteiros interactivos, não vídeos renderizados.
- FastAPI serve a build Vite em produção quando `frontend/dist` existe.
- Scripts principais alterados: `npm run dev` inicia Vite e `npm start` inicia FastAPI. Os comandos Express foram mantidos apenas como fallback explícito durante a validação.
- Migrações 0007–0009 e testes específicos de contratos, segurança, WebSocket e roteiros 3D.

### Evidência de CI
- No commit `90bb060d26276608e7f30808ee948b8bef50d6af`, os jobs Frontend e Backend do Architecture CI concluíram com sucesso.
- A suite backend nessa linha já inclui a migração do WebSocket e dos roteiros 3D; foi registada também uma suite unitária específica para a normalização dos roteiros no commit seguinte, ainda a aguardar CI.
- O CI não executa testes contra uma instância PostgreSQL/pgvector real nem utiliza credenciais Gemini de produção.

### Pendências antes de encerrar D2
- Confirmar o CI do commit mais recente.
- Validar migrações e isolamento multiutilizador numa instância PostgreSQL real.
- Confirmar os últimos consumidores legacy de conversas/progresso e WebSocket multiagente.
- Só depois remover `server.js`, `server/` e dependências Express, preservando todos os contratos ainda consumidos.
- Não fazer merge deste PR draft sem aprovação expressa.


## Validação PostgreSQL D2 — resultado confirmado

No commit `09aa1a28ce5de8cc84488c7638fdd8ac9ecb3b40`, o Architecture CI concluiu com sucesso:
- Frontend tests e Vite production build.
- Inicialização de PostgreSQL 16 com pgvector.
- Aplicação das migrações SQL históricas 001–004.
- `alembic stamp 0001_baseline` e `alembic upgrade head`, incluindo as revisões 0007–0009.
- Compilação Python e suite pytest.
- Teste de integração real que cria dois utilizadores e verifica que cada um só lista documentos globais e os seus próprios documentos, além de impedir a eliminação cruzada.

Este resultado valida a sequência de migrações e o isolamento RAG no PostgreSQL de CI. Não valida ainda chamadas Gemini reais, object storage externo, execução em produção nem todos os fluxos da plataforma.
