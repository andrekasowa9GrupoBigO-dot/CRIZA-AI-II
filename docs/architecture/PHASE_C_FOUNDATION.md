# CRIZA AI — Fundação técnica da Fase C

**Estado:** proposta técnica para revisão  
**Branch:** `architecture/phase-c-foundation`  
**Base:** `main` — commit `5815429c6b5f20be1a1bcaf8f221d62912d9eaa1`  
**Âmbito deste documento:** arquitectura e critérios de implementação; não implementa endpoints nem altera o comportamento da aplicação.

## 1. Objectivo

Preparar a evolução dos módulos especializados do CRIZA AI sem criar um segundo backend, duplicar serviços ou quebrar os fluxos existentes. O backend Python/FastAPI é o destino para novas funcionalidades e a camada central de API. A remoção integral do Express continua condicionada à migração e validação de todos os consumidores, rotas, WebSockets, dados e tarefas que ainda dependam dele.

A Fase C começa por uma etapa C0 de fundação: inventariar contratos reais, uniformizar identidade/autorização, definir padrões de integração e criar critérios de aceitação. Só depois se implementam os domínios clínico, voz, multimodal e anatomia.

## 2. Princípios arquitecturais obrigatórios

1. **Backend único de destino:** toda a nova lógica de domínio e os novos endpoints são implementados em FastAPI. Não introduzir Express como backend paralelo novo.
2. **Separação por domínio:** routers tratam HTTP; schemas validam contratos; services implementam regras; repositories encapsulam persistência; providers/adapters integram serviços externos.
3. **Reutilização da IA existente:** módulos especializados reutilizam o Model Gateway e a orquestração LangGraph/Master Agent. Não criar clientes Gemini independentes nem grafos duplicados sem justificação documentada.
4. **Persistência relacional:** PostgreSQL é a fonte de verdade para utilizadores, sessões, casos, avaliações, preferências e metadados. Alterações de schema exigem migrations Alembic novas; nunca editar migrations já aplicadas.
5. **Ficheiros fora da base relacional:** imagens, áudio, PDFs e outros binários devem ser guardados em object storage ou armazenamento compatível, enquanto a base guarda metadados, proprietário, permissões, estado e referência ao objecto. Não guardar binários grandes em JSONB.
6. **Contratos explícitos:** cada endpoint documenta método, caminho, autenticação, autorização, request, response, erros e comportamento de paginação.
7. **Segurança por defeito:** negar acesso por defeito; verificar propriedade/escopo no servidor; nunca confiar em `user_id`, `owner_id` ou permissões fornecidas pelo cliente.
8. **Falhas externas controladas:** fornecedores de IA, STT/TTS e armazenamento são acedidos por adaptadores. Timeouts, limites, erros tipados e estados de processamento são explícitos.
9. **Compatibilidade incremental:** não remover rotas, dados, scripts ou serviços legados até existir substituto testado e plano de transição.
10. **Uso educativo:** conteúdos e simulações clínicas destinam-se à aprendizagem. Não devem ser apresentados como diagnóstico ou prescrição para pacientes reais.

## 3. Arquitectura lógica

```text
Frontend (Vanilla JS + Vite + Three.js)
        |
        | HTTPS / WebSocket autenticado
        v
FastAPI — API e fronteira de segurança
        |
        +-- Routers e schemas Pydantic
        |
        +-- Serviços de domínio
        |     +-- Agentes / Master Agent (LangGraph)
        |     +-- Casos clínicos
        |     +-- Voz (STT / TTS)
        |     +-- Multimodal (imagem / documentos)
        |     +-- Anatomia (catálogo / metadados)
        |     +-- Conhecimento / RAG
        |
        +-- Adaptadores externos
        |     +-- Model Gateway
        |     +-- Fornecedores STT / TTS
        |     +-- Object Storage
        |
        +-- Repositories / SQLAlchemy
              +-- PostgreSQL
              +-- pgvector
              +-- Redis (apenas para cache/filas/estado efémero quando necessário)
```

O frontend continua responsável pela interface, captura de áudio quando suportada pelo navegador e renderização 3D. O backend controla identidade, autorização, persistência, processamento e acesso aos modelos/serviços externos.

## 4. Organização proposta do backend

A estrutura abaixo é uma organização-alvo incremental. Deve ser adaptada aos módulos já existentes, evitando mover ficheiros ou fazer refactors alargados sem necessidade.

```text
backend/app/
├── api/
│   ├── agents.py
│   ├── auth.py
│   ├── conversations.py
│   ├── knowledge.py
│   ├── clinical.py
│   ├── voice.py
│   ├── media.py
│   └── anatomy.py
├── agents/
│   └── graph.py
├── schemas/
│   ├── clinical.py
│   ├── voice.py
│   ├── media.py
│   └── anatomy.py
├── services/
│   ├── clinical/
│   ├── voice/
│   ├── multimodal/
│   ├── anatomy/
│   └── knowledge/
├── repositories/
├── providers/
├── db/
├── core/
└── main.py
```

Não é obrigatório criar todos estes directórios antecipadamente. Cada módulo deve introduzir apenas os ficheiros necessários à sua implementação e testes.

## 5. C0 — Fundação e contratos

### 5.1 Inventário de dependências

Antes de implementar um endpoint, identificar no frontend e no backend legado:

- todos os consumidores e chamadas HTTP;
- paths, métodos, payloads e formatos de resposta;
- autenticação, cabeçalhos e armazenamento de tokens;
- WebSockets, eventos e reconexão;
- uploads, formatos, limites e estados assíncronos;
- dados persistidos em PostgreSQL, JSON, memória ou ficheiros;
- dependências de fornecedores externos.

Cada rota deve ser classificada como **migrada e validada**, **parcial**, **em falta**, **sem consumidor confirmado** ou **legada a remover após validação**. A existência de um serviço JavaScript não prova que o endpoint seja utilizado nem que o contrato esteja completo.

### 5.2 Identidade e autorização

- Definir uma dependência comum para obter o utilizador autenticado a partir da sessão/token validado no servidor.
- Associar recursos persistentes ao identificador interno do utilizador autenticado.
- Aplicar autorização por recurso em todos os endpoints de leitura, alteração, eliminação e download.
- Não aceitar a identidade do proprietário como autoridade vinda do frontend.
- Rever expiração, revogação, logout, sessões concorrentes e armazenamento de tokens.
- Aplicar limites de tamanho, tipo MIME, extensão e conteúdo real em uploads.
- Não registar tokens, credenciais, conteúdo clínico sensível ou dados vocais em logs.

### 5.3 Contratos HTTP

- Prefixo actual: `/api`; preservar os paths existentes durante a compatibilidade.
- Usar schemas Pydantic separados para entrada e saída.
- Respostas de listagem devem prever paginação e filtros quando o volume o justificar.
- Usar códigos HTTP consistentes: 400 para pedido inválido, 401 para não autenticado, 403 para sem permissão, 404 para recurso inexistente/não acessível, 409 para conflito, 413 para ficheiro demasiado grande, 422 para validação e 503 para dependência indisponível.
- Erros devem ter formato estável e não expor stack traces ou detalhes internos.
- Alterações incompatíveis exigem versão ou período de compatibilidade documentado.

### 5.4 WebSockets e tarefas assíncronas

- Inventariar primeiro os canais e eventos actualmente consumidos.
- Definir autenticação, autorização por sessão/recurso, validação de mensagens, heartbeat, reconexão e encerramento.
- Não enviar tokens em query strings quando houver alternativa segura suportada pelo cliente e infraestrutura.
- Para tarefas demoradas, persistir estado e resultado; usar Redis/worker apenas quando o caso de uso exigir fila, concorrência ou execução fora do ciclo HTTP.
- Não introduzir Redis como dependência obrigatória de um módulo que possa funcionar com a infraestrutura actual.

### 5.5 Observabilidade e testes

- Logs estruturados com request ID e identificadores técnicos não sensíveis.
- Métricas de latência, erros, duração de tarefas e indisponibilidade de fornecedores.
- Testes unitários dos serviços e testes de API com dependências isoladas.
- Testes de integração para PostgreSQL/migrations e autorização entre utilizadores.
- Testes de contrato frontend/backend para requests, responses e eventos.
- CI deve executar testes backend, build frontend e verificações de migração.

## 6. Domínios previstos depois de C0

### C1 — Casos clínicos

Entidades iniciais a avaliar: `ClinicalCase`, `ClinicalCaseVersion`, `ClinicalSession`, `ClinicalAnswer`, `ClinicalAssessment` e `ClinicalFavorite`.

Fluxo proposto:
1. Estudante consulta catálogo e filtros.
2. Backend verifica acesso e cria sessão associada ao utilizador.
3. Caso é apresentado por etapas; respostas e acções são persistidas.
4. Tutor clínico recebe apenas contexto autorizado e relevante, através do serviço de agentes.
5. Avaliação é calculada segundo critérios explícitos e guardada separadamente da resposta gerada pelo modelo.
6. Estudante consulta desempenho e retoma sessões permitidas.

Os casos devem ter versões imutáveis ou versionadas para que uma alteração editorial não modifique retroactivamente sessões em curso. A avaliação não deve depender exclusivamente de uma pontuação livre produzida pelo LLM.

### C2 — Voz

Separar:
- **STT:** áudio para texto;
- **TTS:** texto para áudio;
- **captura no browser:** permissões e APIs locais;
- **perfis vocais:** preferências e, se aplicável, amostras/identificadores do fornecedor.

Clonagem de voz não deve ser implementada como simples upload. Exige consentimento explícito e verificável, prova de autorização, política de retenção e eliminação, controlo de acesso e revisão jurídica/ética do fornecedor e do caso de uso. Não armazenar amostras por defeito. Começar por STT/TTS padrão antes de considerar clonagem.

### C3 — Multimodalidade

- Validar MIME real, extensão, tamanho e limites de páginas/dimensões.
- Fazer upload para armazenamento de objectos com chave não previsível e acesso privado.
- Guardar metadados, proprietário, hash, estado e referência do objecto na base de dados.
- Processar em tarefas assíncronas quando necessário, com estados `queued`, `processing`, `completed` e `failed`.
- Encaminhar para modelos multimodais por adaptador; não acoplar o domínio a um fornecedor.
- Tratar imagens médicas como material educativo, com avisos de limitações e protecção de dados.

### C4 — Anatomia 3D

Three.js permanece no frontend para renderização. O backend fornece catálogo, identificadores estáveis, sistema anatómico, relações, nomenclatura, metadados e referências de assets. O contexto enviado ao agente deve usar identificadores e metadados seleccionados, nunca depender apenas de texto livre do cliente. A integração Z-Anatomy deve respeitar a licença e atribuição dos assets utilizados.

## 7. Sequência de implementação e gates

| Etapa | Entregável | Gate para avançar |
|---|---|---|
| C0.1 | Inventário actualizado de rotas, consumidores e eventos | Cobertura e lacunas identificadas |
| C0.2 | Modelo comum de identidade/autorização e matriz de acesso | Testes de isolamento aprovados |
| C0.3 | Contratos documentados e schemas base | Testes de contrato aprovados |
| C0.4 | Padrões de upload, tarefas e WebSockets | Decisões validadas e dependências justificadas |
| C1 | Casos clínicos ponta a ponta | Persistência, autorização e avaliação testadas |
| C2 | Voz STT/TTS | Permissões, consentimento e falhas testados |
| C3 | Multimodalidade | Upload privado, processamento e eliminação testados |
| C4 | Anatomia 3D | Catálogo, assets e contexto do agente integrados |

Cada gate deve ser concluído numa branch/PR própria, com CI verde e revisão do diff antes de merge. Não fazer merge automático para `main`.

## 8. Critérios de aceitação de cada módulo

Um módulo só é considerado concluído quando:

- os contratos estão documentados e compatíveis com o consumidor;
- a autenticação e autorização são aplicadas no servidor;
- os dados estão associados ao utilizador correcto;
- migrations são reversíveis quando tecnicamente seguro e foram testadas;
- erros e indisponibilidade externa têm tratamento previsível;
- existem testes unitários, integração e regressão relevantes;
- não foram introduzidas credenciais, dados reais sensíveis ou logs inseguros;
- CI backend e build frontend passam;
- documentação de operação e configuração está actualizada.

## 9. Riscos e decisões ainda abertas

| Tema | Risco | Decisão antes da implementação |
|---|---|---|
| Express legado | Remoção prematura quebra consumidores e dados | Inventário completo e validação de equivalência |
| Autenticação actual | Sessões podem não proteger todos os recursos | Auditoria de dependências e matriz de autorização |
| Voz / clonagem | Uso não autorizado de identidade vocal | Adiar clonagem; avaliar consentimento e fornecedor |
| Imagens médicas | Dados pessoais e ficheiros maliciosos | Upload privado, limites, retenção e política de dados |
| Filas/Redis | Complexidade operacional sem necessidade comprovada | Introduzir apenas para tarefas que o exijam |
| Assets 3D | Licenciamento e inconsistência de identificadores | Inventário de origem, licença e nomenclatura |
| Avaliação clínica por IA | Resultados inconsistentes ou não explicáveis | Critérios explícitos e validação determinística quando possível |

## 10. Próxima actividade técnica

Depois da revisão deste documento, executar **C0.1 — Inventário verificável de contratos**. O resultado deve ser uma matriz derivada do código actual, contendo para cada chamada o consumidor, método, path, payload, resposta esperada, autenticação, implementação FastAPI correspondente, testes existentes e estado de migração.

Não iniciar ainda a criação de tabelas clínicas, endpoints de voz ou processamento multimodal antes de concluir a auditoria de identidade, propriedade dos recursos e contratos que esses módulos irão reutilizar.
