# CRIZA AI — C1: Plano de migração e domínio de Casos Clínicos

**Estado:** implementação consolidada em PR #19 — CI verde  
**Branch:** `feature/c1-complete-clinical-flow`  
**Base:** `main` — commit `cf20795bde11e85e5e141ffd99fd0d38fda570b4`  
**Âmbito:** definir a implementação do domínio clínico no FastAPI, preservando o comportamento funcional do frontend e os dados legados até existir migração validada.

## 1. Resultado da auditoria da main

A auditoria estática confirmou:

- O FastAPI regista routers para agentes, chat, conversas, conhecimento, autenticação e perfil. Ainda não existe router clínico.
- A dependência `current_user` em `backend/app/api/auth.py` resolve a identidade a partir do Bearer token validado no servidor.
- A persistência PostgreSQL utiliza SQLAlchemy assíncrono; Alembic tem revisões até `0003_conversation_owner_scope`.
- O frontend já possui a página de Casos Clínicos e o serviço `frontend/src/services/clinicalCasesApi.js`, que consome 13 operações sob `/api/clinical/*`.
- O serviço clínico activo no legado está em `server/clinicalService.js`, com o banco de 12 casos em `server/clinicalCasesData.js`.
- O legado persiste sessões e favoritos em `data/clinical_state.json`; não é persistência transaccional PostgreSQL.
- Existe `database/migrations/003_clinical_cases_schema.sql` com tabelas clínicas, mas não existe uma revisão Alembic correspondente no backend. A aplicação desse SQL em cada ambiente não está comprovada.
- O legado resolve o estudante através do header `X-Criza-User-Id`, que é derivado do browser. Esse header não pode continuar a definir identidade ou propriedade no FastAPI.
- A lógica de avaliação já contém cálculo objectivo por seis pilares; o feedback narrativo usa os agentes. Esta separação deve ser preservada.

A auditoria é estática. Não foi possível confirmar o estado de uma base de dados de produção nem o conteúdo de ficheiros locais/ignorados, incluindo eventuais cópias de `clinical_state.json`.

## 2. Objectivos de C1

1. Migrar o domínio clínico para FastAPI, sem criar outro backend.
2. Preservar a experiência e os contratos usados pela página actual.
3. Associar sessões, respostas, avaliações e favoritos à identidade de `current_user`.
4. Introduzir versões imutáveis dos casos para garantir reprodutibilidade das sessões.
5. Persistir sessões e avaliações no PostgreSQL através de SQLAlchemy.
6. Manter a avaliação objectiva independente do resultado livre do LLM.
7. Reutilizar o Master Agent/LangGraph existente para tutoria e feedback narrativo.
8. Manter o Express operacional até a paridade funcional e a migração dos dados estarem demonstradas.

## 3. Modelo de domínio proposto

### 3.1 Catálogo e versões

- **ClinicalCase:** identidade editorial estável do caso (ID, código, título, especialidade, dificuldade, estado de publicação).
- **ClinicalCaseVersion:** versão imutável do conteúdo clínico, incluindo apresentação, anamnese, exame físico, exames, hipóteses, diagnóstico de referência, tratamento, referências e pesos de avaliação.
- Uma versão publicada não é editada in-place. Alterações editoriais criam uma nova versão.
- A sessão referencia uma versão concreta; a alteração posterior do catálogo não altera o contexto histórico da sessão.

O schema SQL legado já contém uma tabela `clinical_cases` com metadados e uma tabela `clinical_case_stages`, mas não contém versionamento imutável. A revisão Alembic deverá inspeccionar a presença e a estrutura dessas tabelas antes de criar/alterar estruturas, sem assumir que o SQL legado foi aplicado.

### 3.2 Dados privados do estudante

- **ClinicalSession:** proprietário UUID ligado a `user_accounts.id`, versão do caso, modo (`study`, `simulation`, `challenge`), estado, etapa actual/libertada, temporizador e timestamps.
- **ClinicalResponse:** respostas e notas por etapa, com payload validado.
- **ClinicalExamOrder:** exames pedidos e snapshot do exame apresentado no momento da solicitação.
- **ClinicalAssessment:** avaliação objectiva única por sessão concluída, com score global, scores por pilar e decisões correctas/incorretas.
- **ClinicalFeedback:** feedback pedagógico narrativo e recomendações.
- **ClinicalBookmark:** favorito associado ao utilizador autenticado e ao caso.

As relações-filhas devem herdar a autorização da sessão-mãe. Nenhuma consulta pode confiar em IDs enviados pelo cliente sem verificar o proprietário no servidor.

## 4. Fluxo funcional

1. O estudante consulta o catálogo e aplica pesquisa/filtros.
2. O backend apresenta metadados e conteúdo permitido do caso, sem revelar diagnóstico, respostas ou resultados ainda bloqueados.
3. Ao iniciar uma sessão, o backend resolve o utilizador autenticado e fixa uma versão do caso.
4. O estudante progride pelas oito etapas, revela dados por investigação, solicita exames e guarda respostas.
5. O serviço clínico valida transições, estado e limites da simulação.
6. O tutor recebe apenas informação já revelada ao estudante; a regra anti-fuga deve ser preservada.
7. Ao finalizar, o backend calcula a avaliação determinística/híbrida com critérios e pesos explícitos.
8. O Master Agent pode produzir feedback narrativo, mas não altera a pontuação objectiva.
9. Histórico, desempenho e favoritos são consultados exclusivamente dentro do escopo do utilizador autenticado.

## 5. Compatibilidade HTTP

A migração deve preservar os paths consumidos actualmente pelo frontend:

| Método | Path |
|---|---|
| GET | `/api/clinical/cases` |
| GET | `/api/clinical/cases/{caseId}` |
| POST | `/api/clinical/sessions` |
| GET | `/api/clinical/sessions` |
| GET | `/api/clinical/sessions/{sessionId}` |
| POST | `/api/clinical/sessions/{sessionId}/investigate` |
| POST | `/api/clinical/sessions/{sessionId}/exams` |
| POST | `/api/clinical/sessions/{sessionId}/stage` |
| POST | `/api/clinical/sessions/{sessionId}/tutor` |
| POST | `/api/clinical/sessions/{sessionId}/finalize` |
| GET | `/api/clinical/performance` |
| POST | `/api/clinical/bookmarks/{caseId}` |

Todos os endpoints privados exigem `Authorization: Bearer`. O header `X-Criza-User-Id` deixa de ser enviado pelo serviço clínico e não é aceite como fonte de identidade.

O frontend deverá passar a usar o cliente comum `apiRequest` ou um adaptador equivalente que preserve os contratos e os timeouts necessários.

## 6. Avaliação e uso de IA

A avaliação objectiva preserva os seis pilares já implementados:

- Anamnese — 15%
- Exame físico — 15%
- Selecção de exames — 15%
- Raciocínio clínico — 25%
- Diagnóstico — 20%
- Plano terapêutico — 10%

Os pesos devem vir da versão do caso e ser validados para totalizarem 100 (ou normalizados de forma explícita). O motor calcula scores e evidências a partir das respostas, dados revelados e exames pedidos. O LLM não pode substituir ou sobrescrever o score.

A IA é usada para tutoria contextual e narrativa formativa. Em simulação activa, só recebe factos já revelados; o diagnóstico de referência, exames não solicitados e solução não podem ser incluídos no contexto.

## 7. Migração e compatibilidade de dados

- O banco de 12 casos em `server/clinicalCasesData.js` é a fonte legada para preparar o seed inicial versionado.
- O ficheiro `clinical_state.json` não pode ser apagado nem sobrescrito. Antes de qualquer importação, é necessário obter uma cópia e validar o seu formato real.
- Sessões antigas não podem ser atribuídas automaticamente a contas FastAPI apenas com base em `X-Criza-User-Id`, pois esse identificador não é prova de identidade.
- A migração de sessões antigas exige uma estratégia explícita de reconciliação de utilizadores, relatório de linhas importadas/rejeitadas e backup verificável.
- Até essa migração ser validada, as rotas Express permanecem disponíveis como legado; o frontend só muda para FastAPI quando a paridade e os testes de contrato estiverem aprovados.
- O schema SQL legado deve ser tratado como potencialmente aplicado em alguns ambientes. As migrations Alembic devem ser condicionais/idempotentes quando necessário e não podem editar revisões já aplicadas.

## 8. Segurança e testes obrigatórios

- 401 sem Bearer, token inválido, expirado ou revogado.
- Utilizador A não consegue listar, ler, alterar, finalizar, apagar ou descarregar sessão de B.
- IDs de sessão e IDs de resposta não substituem autorização.
- Payloads não podem definir `owner_user_id`.
- Respostas de endpoints não revelam solução ou informação ainda bloqueada.
- Transições de etapa e de estado são validadas no servidor.
- Avaliação é determinística para a mesma versão do caso e as mesmas respostas.
- Finalização repetida é idempotente ou devolve conflito estável sem duplicar avaliações.
- Casos publicados são versionados; sessões antigas continuam ligadas à versão original.
- Testes de integração cobrem migrations e PostgreSQL.
- CI executa testes backend, testes frontend e build.

## 9. Sequência de implementação

| Subfase | Entregável | Critério de saída |
|---|---|---|
| C1.1 | Modelos, migrations, seed versionado e schemas Pydantic | Migration segura, seed idempotente e testes de modelos |
| C1.2 | Catálogo, detalhes, sessões, respostas, exames e favoritos FastAPI | Contratos compatíveis e testes de autorização |
| C1.3 | Avaliação objectiva, desempenho, tutor e feedback | Testes de scoring, anti-fuga e integração com Master Agent |
| C1.4 | Migração do consumidor frontend e validação de paridade | Sem header de identidade do cliente; testes de contrato e regressão |
| C1.5 | Plano e ferramenta de reconciliação dos dados legados | Backup, relatório de migração e validação antes de qualquer cutover |

Cada subfase deve permanecer numa PR rastreável. O Express não será removido nesta C1 sem auditoria e aprovação próprias.

## 10. Fora do âmbito

- Voz/STT/TTS (C2).
- Upload multimédia e processamento de imagens (C3).
- Catálogo anatómico e integração de assets 3D (C4).
- Remoção global do Express.
- Introdução de Redis, workers ou WebSockets sem necessidade concreta.
- Funcionalidades administrativas/editoriais completas para gerir casos, salvo o mínimo necessário para seed e versionamento.

## 11. Critério de conclusão de C1

C1 só estará concluída quando o fluxo clínico ponta a ponta estiver disponível no FastAPI, os contratos do frontend forem compatíveis, a propriedade e o isolamento forem comprovados, as versões dos casos forem reprodutíveis, a avaliação objectiva tiver testes determinísticos, os dados legados tiverem plano seguro e a CI estiver verde. O merge para `main` depende sempre de aprovação explícita.


## Execução consolidada — C1.3 a C1.5

### C1.3 — Avaliação, tutor e desempenho
- Pontuação determinística no FastAPI, com seis pilares e pesos versionados; o LLM não calcula nem altera a nota.
- Finalização persistida em `clinical_student_assessments` e `clinical_student_feedback`, com resposta idempotente para sessões já concluídas.
- Operações de investigação persistem dados revelados e perguntas ao paciente; a API não deve expor achados não investigados durante simulação.
- Tutor Clínico utiliza o grafo multiagente existente e recebe apenas contexto já revelado ao estudante.
- Endpoint de desempenho agrega avaliações exclusivamente do utilizador autenticado.

### C1.4 — Migração do consumidor
- O cliente de Casos Clínicos passa a enviar `Authorization: Bearer` a partir do `authStore`.
- Removidos o identificador local de dispositivo e o header `X-Criza-User-Id`; a identidade é exclusivamente resolvida por `current_user`.
- A UI mantém os contratos e paths existentes.

### C1.5 — Reconciliação legada
- Adicionado auditor de leitura para `clinical_state.json`: valida estrutura, calcula checksum, resume sessões/favoritos e mascara identificadores.
- O auditor não altera ficheiros, não importa sessões e não associa utilizadores automaticamente.
- O cutover/importação permanece bloqueado até existir backup verificável e mapeamento explícito entre utilizadores legados e contas autenticadas. Esta é uma salvaguarda deliberada, não uma migração presumida.

### Validação executada
- CI GitHub Actions: **Frontend tests + build aprovados**.
- CI GitHub Actions: **Python compileall + pytest aprovados**.
- Testes novos cobrem registo das rotas C1.3, contratos com rejeição de campos de proprietário e determinismo da avaliação objectiva.
- A migração física dos dados runtime não foi executada: o ficheiro `clinical_state.json` é ignorado/não versionado e não está disponível no repositório. O auditor read-only está pronto para gerar o inventário e checksum no ambiente que contém o ficheiro.
- A reconciliação de identidade continua obrigatoriamente manual e explícita; nenhum utilizador legado é associado a uma conta por inferência.
