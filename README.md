# CRIZA AI

<p align="center">
  <strong>Plataforma inteligente de aprendizagem e apoio ao estudo para estudantes de Medicina</strong>
</p>

O **CRIZA AI** é uma plataforma educacional em desenvolvimento que reúne ferramentas de aprendizagem, assistência baseada em inteligência artificial e experiências interactivas orientadas ao estudo da Medicina. O projecto procura organizar diferentes capacidades — assistência conversacional, agentes especializados, casos clínicos, laboratório 3D, academia e biblioteca — numa experiência integrada.

Este repositório é desenvolvido de forma colaborativa. A sua organização técnica deve permitir que diferentes membros da equipa trabalhem em módulos independentes, respeitando contratos, responsabilidades e decisões arquitecturais comuns.

> **Estado do projecto:** a arquitectura principal está consolidada com frontend Vite, backend FastAPI, Supabase Auth e PostgreSQL com RLS. O FastAPI é o único backend de referência para novas funcionalidades e produção; componentes Express antigos podem permanecer no repositório como legado, mas não fazem parte do fluxo principal. A preparação para deploy na Vercel está documentada; a validação de produção depende da configuração das credenciais e dos testes pós-publicação.

---

## Índice

1. [Visão e objectivos](#1-visão-e-objectivos)
2. [Módulos da plataforma](#2-módulos-da-plataforma)
3. [Arquitectura do sistema](#3-arquitectura-do-sistema)
4. [Fluxos de funcionamento](#4-fluxos-de-funcionamento)
5. [Tecnologias e responsabilidades](#5-tecnologias-e-responsabilidades)
6. [Organização do repositório](#6-organização-do-repositório)
7. [Pré-requisitos](#7-pré-requisitos)
8. [Instalação e configuração](#8-instalação-e-configuração)
9. [Execução em desenvolvimento](#9-execução-em-desenvolvimento)
10. [API e contratos iniciais](#10-api-e-contratos-iniciais)
11. [Base de dados e RAG](#11-base-de-dados-e-rag)
12. [Configuração por variáveis de ambiente](#12-configuração-por-variáveis-de-ambiente)
13. [Testes e validação](#13-testes-e-validação)
14. [Segurança e tratamento de segredos](#14-segurança-e-tratamento-de-segredos)
15. [Guia de colaboração](#15-guia-de-colaboração)
16. [Estado da migração e limitações](#16-estado-da-migração-e-limitações)
17. [Documentação relacionada](#17-documentação-relacionada)

---

## 1. Visão e objectivos

O CRIZA AI pretende apoiar o processo de aprendizagem de estudantes de Medicina por meio de uma plataforma digital modular. A solução combina uma interface web com serviços de backend, agentes de IA e mecanismos de consulta de conhecimento.

### Objectivos técnicos

- Manter uma separação clara entre interface, regras de negócio, agentes e persistência.
- Centralizar a comunicação com os modelos de IA num serviço próprio, evitando dependência directa do fornecedor em cada módulo.
- Permitir que agentes especializados sejam coordenados por um fluxo principal.
- Disponibilizar recuperação de informação documental através de uma arquitectura RAG.
- Preservar dados de conversas e conteúdos de conhecimento em estruturas persistentes.
- Facilitar o desenvolvimento paralelo, a revisão de código e a evolução incremental por colaboradores.

### Princípios de desenvolvimento

1. **Separação de responsabilidades:** cada camada deve executar apenas as funções que lhe pertencem.
2. **Modularidade:** funcionalidades devem ser organizadas em módulos com limites claros.
3. **Contratos explícitos:** frontend e backend comunicam através de interfaces e endpoints definidos.
4. **Evolução incremental:** novas capacidades não devem exigir a reescrita desnecessária dos módulos existentes.
5. **Segurança por configuração:** credenciais e segredos são mantidos no ambiente do servidor, nunca no código público.
6. **Compatibilidade durante a migração:** os serviços legados permanecem até que a substituição esteja implementada e verificada.

---

## 2. Módulos da plataforma

A interface do projecto contempla as seguintes áreas funcionais:

| Módulo | Finalidade |
|---|---|
| **Início** | Apresentar o ponto de entrada e a visão geral da actividade do estudante. |
| **Assistente** | Disponibilizar a interface principal de interacção com a IA, por texto e pelos modos de interacção que forem integrados. |
| **Agentes** | Apresentar os agentes especializados e as suas áreas de actuação. |
| **Laboratório 3D** | Reunir explorações e experiências tridimensionais para apoio visual à aprendizagem. |
| **Casos Clínicos** | Apoiar o estudo através de cenários clínicos e raciocínio estruturado. |
| **Academia** | Organizar conteúdos e actividades de aprendizagem. |
| **Biblioteca** | Disponibilizar materiais e documentos de estudo. |
| **Meu Progresso** | Acompanhar indicadores e actividade de aprendizagem, conforme as funcionalidades implementadas. |
| **Configurações** | Gerir preferências e opções da experiência do utilizador. |

Os nomes acima descrevem a organização funcional da plataforma. O nível de implementação, persistência e integração de cada módulo deve ser confirmado directamente no código correspondente.

---

## 3. Arquitectura do sistema

### 3.1 Arquitectura de referência

A arquitectura definida separa o frontend, a API, a orquestração de agentes, os serviços de conhecimento e a persistência.

```text
                         ESTUDANTE
                            |
                            v
              FRONTEND WEB — VITE + VANILLA JS
                   HTML / CSS / JavaScript
                            |
                    HTTP / WebSocket*
                            |
                            v
                  API — PYTHON / FASTAPI
                            |
          +-----------------+------------------+
          |                 |                  |
          v                 v                  v
     LANGGRAPH             RAG             MODEL GATEWAY
   Master Agent       Ingestão e             Gemini
   Agentes             recuperação        Geração / Embeddings
   especialistas      de conhecimento
          |                 |                  |
          +-----------------+------------------+
                            |
                            v
                CAMADA DE PERSISTÊNCIA
                 PostgreSQL + pgvector
                            |
                 +----------+-----------+
                 |                      |
                 v                      v
              Redis              Object Storage
         Cache/estado             Documentos/
          efémero                 ficheiros
```

`*` HTTP é utilizado pelos contratos REST actuais. WebSocket é um canal previsto para funcionalidades que exijam comunicação em tempo real; a sua disponibilidade deve ser confirmada por endpoint e implementação.

### 3.2 Responsabilidade das camadas

| Camada | Tecnologia de referência | Responsabilidade |
|---|---|---|
| Apresentação | HTML, CSS, Vanilla JavaScript e Vite | Interface, navegação, interacções e apresentação dos dados. |
| API | Python e FastAPI | Expor endpoints, validar entradas, aplicar dependências e coordenar serviços. |
| Orquestração | LangGraph | Definir o fluxo do Master Agent, encaminhar tarefas e coordenar agentes especialistas. |
| Agentes | Python e LangGraph | Executar tarefas especializadas através de responsabilidades delimitadas. |
| Gateway de modelos | Google Gemini através de um serviço central | Uniformizar chamadas ao modelo, parâmetros e configuração do fornecedor. |
| RAG | Python, embeddings e pgvector | Processar documentos, gerar embeddings e recuperar segmentos relevantes. |
| Persistência | PostgreSQL e SQLAlchemy Async | Armazenar dados relacionais e gerir operações assíncronas. |
| Cache | Redis | Suportar cache e estado efémero quando os fluxos necessitarem. |
| Ficheiros | Object Storage | Guardar documentos e ficheiros de forma durável quando integrado. |
| Compatibilidade legada | Node.js e Express | Preservar temporariamente funcionalidades anteriores durante a migração. |

### 3.3 Arquitectura-alvo versus implementação actual

É importante distinguir três estados:

- **Implementado:** existe código no repositório para a funcionalidade.
- **Implementação inicial:** existe uma primeira versão técnica, mas a integração ou validação pode estar incompleta.
- **Previsto:** faz parte da arquitectura de referência, mas não deve ser considerado concluído apenas por aparecer no diagrama.

O documento [Arquitectura-alvo](docs/architecture/TARGET_ARCHITECTURE.md) é a referência para decisões estruturais. Redis e Object Storage fazem parte da arquitectura prevista; a existência de variáveis de configuração ou serviços locais não comprova que todos os fluxos da aplicação já os utilizem.

### 3.4 Direcção para novas funcionalidades

- Novas rotas, regras de negócio, agentes, persistência e RAG devem ser desenvolvidos no backend Python em `backend/app/`.
- O frontend deve consumir os contratos da API FastAPI.
- As chamadas aos modelos devem passar pelo Model Gateway.
- A lógica de agentes deve permanecer nos módulos de orquestração/agentes.
- O Express deve ser mantido apenas para compatibilidade temporária, salvo alterações indispensáveis à migração.
- Não remover serviços legados antes de migrar e verificar as rotas, dados e integrações correspondentes.

---

## 4. Fluxos de funcionamento

Os fluxos seguintes descrevem a organização lógica de referência. Os detalhes de cada endpoint e módulo devem seguir a implementação existente.

### 4.1 Interacção com o Assistente

1. O estudante envia uma pergunta através do frontend.
2. O frontend envia o pedido para a API.
3. A API valida os dados recebidos e identifica o contexto da conversa.
4. O fluxo de agentes é iniciado através do LangGraph.
5. O Master Agent coordena o processamento e encaminha a tarefa para o agente especializado adequado, conforme o fluxo configurado.
6. Quando aplicável, o serviço RAG recupera segmentos relevantes da base de conhecimento.
7. O Model Gateway comunica com o modelo Gemini.
8. A resposta é devolvida pela API ao frontend.
9. O histórico da conversa é persistido de acordo com a implementação de conversas.

### 4.2 Consulta de conhecimento com RAG

1. Um documento é submetido ao endpoint de ingestão autorizado.
2. O backend valida o formato, o tamanho e a autorização.
3. O conteúdo textual é extraído do documento.
4. O texto é dividido em segmentos (*chunks*).
5. São gerados embeddings para os segmentos.
6. Os embeddings e os metadados são armazenados na estrutura PostgreSQL/pgvector existente.
7. Numa consulta, a pergunta também é convertida num embedding.
8. O sistema procura segmentos semanticamente próximos.
9. Os segmentos recuperados podem ser utilizados como contexto pelo fluxo de agentes.

O RAG reduz a necessidade de depender exclusivamente do conhecimento paramétrico do modelo. Não garante, por si só, que toda resposta esteja correcta: a qualidade depende dos documentos, da recuperação, do contexto e da validação do resultado.

### 4.3 Persistência de conversas

O backend Python possui uma implementação inicial de persistência de conversas com SQLAlchemy assíncrono. O identificador de sessão devolvido pela API deve ser reutilizado pelo cliente nas interacções seguintes, de acordo com o contrato documentado no backend.

---

## 5. Tecnologias e responsabilidades

### 5.1 Frontend

| Tecnologia | Utilização |
|---|---|
| HTML5 | Estrutura semântica das páginas. |
| CSS3 | Estilos, layouts e adaptação a diferentes ecrãs. |
| Vanilla JavaScript (ES Modules) | Lógica de interface e integração com a API. |
| Vite 6 | Servidor de desenvolvimento e processo de build. |
| Three.js | Componentes e experiências gráficas 3D. |

O frontend está organizado como workspace npm em `frontend/`. O projecto utiliza JavaScript nativo, sem exigir React como framework de interface.

### 5.2 Backend e inteligência artificial

| Tecnologia | Utilização |
|---|---|
| Python | Linguagem principal dos serviços de backend. |
| FastAPI | API HTTP assíncrona e documentação OpenAPI. |
| Uvicorn | Servidor ASGI de desenvolvimento/execução. |
| LangGraph | Orquestração dos fluxos multiagente. |
| LangChain Core | Abstracções e componentes de apoio aos fluxos. |
| Google Gen AI SDK | Integração com modelos Gemini e embeddings. |
| Pydantic / pydantic-settings | Validação de dados e configuração por ambiente. |

### 5.3 Dados e infraestrutura

| Tecnologia | Utilização |
|---|---|
| PostgreSQL | Base de dados relacional. |
| pgvector | Armazenamento e pesquisa de embeddings vectoriais. |
| SQLAlchemy Async | ORM e acesso assíncrono à base de dados. |
| asyncpg | Driver assíncrono PostgreSQL. |
| Alembic | Gestão de revisões futuras do esquema. |
| Redis | Cache e estado efémero, conforme integração. |
| Docker Compose | Inicialização dos serviços locais definidos na configuração. |

### 5.4 Implementação legada

Node.js e Express continuam no repositório para manter compatibilidade com funcionalidades existentes. Esta presença não altera a direcção arquitectural: novas funcionalidades de domínio devem ser implementadas no backend FastAPI.

---

## 6. Organização do repositório

A estrutura principal está organizada da seguinte forma:

```text
CRIZA-AI-II/
├── frontend/
│   ├── package.json
│   └── ...                     # Interface web Vite
│
├── backend/
│   ├── app/
│   │   ├── agents/             # Fluxos e agentes de IA
│   │   ├── api/                # Routers e endpoints FastAPI
│   │   ├── core/               # Configuração e componentes centrais
│   │   ├── db/                 # Base de dados, modelos e sessões
│   │   ├── repositories/       # Acesso e operações de persistência
│   │   └── services/           # Serviços de aplicação e conhecimento
│   ├── tests/                  # Testes do backend
│   ├── Dockerfile
│   ├── requirements.txt
│   ├── .env.example
│   └── README.md
│
├── server.js                   # Entrada do servidor legado
├── server/                     # Serviços Node.js/Express legados
│
├── infrastructure/
│   └── docker/
│       └── docker-compose.yml  # Serviços locais PostgreSQL e Redis
│
├── docs/
│   └── architecture/
│       └── TARGET_ARCHITECTURE.md
│
├── .github/
│   └── workflows/              # Integração contínua
│
├── package.json                # Scripts e workspace npm
└── README.md
```

A árvore é uma representação de alto nível. Antes de criar uma pasta ou módulo, o colaborador deve verificar a estrutura real para evitar duplicação de responsabilidades.

### Responsabilidade dos principais directórios do backend

- `api/`: recebe pedidos HTTP, valida os dados de entrada e devolve respostas.
- `agents/`: contém a lógica de orquestração e execução dos agentes.
- `core/`: concentra configurações e componentes transversais.
- `db/`: concentra modelos, engine e sessões de acesso à base de dados.
- `repositories/`: isola operações de consulta e persistência.
- `services/`: implementa operações de aplicação reutilizáveis pelos endpoints e agentes.
- `tests/`: reúne testes automatizados do backend.

---

## 7. Pré-requisitos

Para executar o projecto localmente, preparar:

- Git;
- Node.js e npm;
- Python 3.12 ou versão compatível com as dependências e workflows do projecto;
- PostgreSQL com pgvector;
- Docker e Docker Compose para iniciar os serviços definidos em `infrastructure/docker/`;
- Chave de API Gemini para funcionalidades que dependem do modelo;
- Editor de código, como Visual Studio Code, IntelliJ IDEA ou equivalente.

Verificar as versões instaladas:

```bash
git --version
node --version
npm --version
python --version
```

---

## 8. Instalação e configuração

### 8.1 Clonar o repositório

```bash
git clone https://github.com/andrekasowa9GrupoBigO-dot/CRIZA-AI-II.git
cd CRIZA-AI-II
```

### 8.2 Instalar dependências JavaScript

Executar na raiz:

```bash
npm install
```

O comando instala as dependências da raiz e do workspace `frontend`.

### 8.3 Criar o ambiente virtual Python

Na raiz do repositório:

**Windows PowerShell**

```powershell
cd backend
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
Copy-Item .env.example .env
```

**Linux / macOS**

```bash
cd backend
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
pip install -r requirements.txt
cp .env.example .env
```

Se a versão Python 3.12 não estiver disponível, instalar uma versão compatível com as dependências e com a configuração de CI antes de prosseguir.

### 8.4 Iniciar os serviços de dados

A partir da raiz do repositório:

```bash
docker compose -f infrastructure/docker/docker-compose.yml up -d
```

A configuração disponibiliza:

- PostgreSQL com imagem pgvector, na porta `5432`;
- Redis na porta `6379`.

Os dados são mantidos em volumes Docker. Os valores de credenciais incluídos no Compose destinam-se exclusivamente ao ambiente local de desenvolvimento e não devem ser reutilizados em produção.

### 8.5 Preparar o esquema da base de dados

O backend contém instruções específicas para a sequência de migrations SQL e para o registo da baseline do Alembic.

Consultar obrigatoriamente [backend/README.md](backend/README.md) antes de aplicar migrations. Em particular:

- numa base de dados nova, aplicar as migrations SQL pela ordem indicada;
- numa base existente, verificar o histórico de migrations e efectuar backup;
- não executar comandos de alteração de esquema numa base partilhada sem coordenação;
- não criar tabelas vectoriais duplicadas;
- novas alterações de esquema devem ser representadas por novas revisões, não pela alteração de migrations já aplicadas.

---

## 9. Execução em desenvolvimento

Os comandos seguintes são executados na raiz do repositório.

| Comando | Descrição |
|---|---|
| `npm run dev:frontend` | Inicia o servidor de desenvolvimento Vite. |
| `npm run dev:backend` | Inicia a API FastAPI em `127.0.0.1:8000`. |
| `npm run dev:legacy` | Inicia o servidor Express legado. |
| `npm run build` | Compila o frontend para distribuição. |
| `npm run backend:test` | Executa os testes Python com pytest. |
| `npm run lint` | Executa verificações sintácticas dos ficheiros JavaScript legados definidos no script. |
| `npm run dev` | Mantém o comando de desenvolvimento legado existente. |

### 9.1 Iniciar frontend e backend

Abrir dois terminais na raiz do repositório.

**Terminal 1 — frontend**

```bash
npm run dev:frontend
```

**Terminal 2 — backend**

```bash
npm run dev:backend
```

O Vite apresenta no terminal o endereço local do frontend. A API FastAPI fica disponível em:

- API: http://127.0.0.1:8000
- Health check: http://127.0.0.1:8000/health
- Swagger UI: http://127.0.0.1:8000/docs
- OpenAPI JSON: http://127.0.0.1:8000/openapi.json

O comando `npm run dev` não deve ser confundido com `npm run dev:backend`: o primeiro preserva o fluxo legado.

---

## 10. API e contratos iniciais

A aplicação FastAPI regista actualmente routers para agentes, conversas e conhecimento, sob o prefixo configurado em `API_V1_PREFIX` (por predefinição, `/api`).

### Endpoints identificados na documentação do backend

| Método | Endpoint | Descrição |
|---|---|---|
| GET | `/health` | Verifica a disponibilidade básica da API. |
| POST | `/api/agents/ask` | Envia uma pergunta ao fluxo de agentes. |
| GET | `/api/conversations/{session_id}` | Consulta o histórico de uma sessão. |
| POST | `/api/knowledge/documents` | Envia um documento para ingestão na base de conhecimento. |
| POST | `/api/knowledge/search` | Pesquisa informação na base documental. |

### Exemplo: health check

```bash
curl http://127.0.0.1:8000/health
```

### Exemplo: pesquisa de conhecimento

O endpoint de pesquisa recebe um corpo JSON com uma consulta e o número de resultados pretendido:

```json
{
  "query": "anatomia do sistema cardiovascular",
  "top_k": 5
}
```

A ingestão documental exige o cabeçalho de autorização `X-Knowledge-Key`. A chave deve ser configurada no servidor através de `KNOWLEDGE_INGEST_API_KEY` e nunca deve ser exposta no JavaScript do navegador.

> Os exemplos acima não substituem os schemas. Para conhecer campos obrigatórios, códigos de resposta, modelos de entrada e saída e alterações recentes, consultar sempre a documentação OpenAPI em `/docs` e o código dos routers.

---

## 11. Base de dados e RAG

### 11.1 PostgreSQL e pgvector

O PostgreSQL é a camada de persistência relacional. A extensão pgvector permite armazenar e pesquisar embeddings para recuperação semântica.

O backend utiliza SQLAlchemy 2.x com sessões assíncronas e o driver asyncpg. As tabelas existentes de conhecimento devem ser reutilizadas conforme o mapeamento e as migrations do projecto.

### 11.2 Embeddings e recuperação

A implementação inicial de conhecimento documentada no backend utiliza:

- Modelo de embeddings: `gemini-embedding-001`;
- Dimensionalidade configurada: 768;
- Armazenamento vectorial: coluna PostgreSQL `VECTOR(768)`;
- Formatos documentais indicados: PDF textual, TXT e Markdown;
- Limite de upload configurado: 15 MB;
- Recuperação de segmentos para fornecer contexto ao fluxo de agentes.

PDFs digitalizados que não contenham texto extraível exigem OCR; esse processamento não deve ser considerado disponível se não estiver implementado no serviço correspondente.

### 11.3 Migrations

As migrations SQL existentes são parte do contrato de persistência. Não alterar migrations antigas que já possam ter sido aplicadas em ambientes de colaboradores. Criar uma nova migration para cada evolução de esquema e documentar os impactos.

---

## 12. Configuração por variáveis de ambiente

O modelo de configuração encontra-se em `backend/.env.example`. Criar `backend/.env` a partir desse ficheiro e preencher os valores locais.

| Variável | Finalidade |
|---|---|
| `APP_NAME` | Nome apresentado pela API. |
| `ENVIRONMENT` | Ambiente de execução. |
| `API_V1_PREFIX` | Prefixo das rotas da API. |
| `CORS_ORIGINS` | Origens autorizadas para pedidos cross-origin. |
| `HOST` / `PORT` | Endereço e porta configurados para o serviço. |
| `GEMINI_API_KEY` | Credencial de acesso à API Gemini. |
| `GEMINI_MODEL` | Modelo generativo configurado. |
| `EMBEDDING_MODEL` | Modelo de embeddings. |
| `AI_PROVIDER` | Provedor de IA configurado. |
| `DATABASE_URL` | URL de ligação ao PostgreSQL. |
| `REDIS_URL` | URL de ligação ao Redis. |
| `KNOWLEDGE_INGEST_API_KEY` | Segredo de autorização da ingestão documental. |
| `KNOWLEDGE_MAX_FILE_BYTES` | Limite máximo de bytes por ficheiro. |
| `OBJECT_STORAGE_ENDPOINT` | Endpoint do serviço de object storage, quando utilizado. |
| `OBJECT_STORAGE_BUCKET` | Bucket de ficheiros, quando integrado. |
| `OBJECT_STORAGE_ACCESS_KEY` | Credencial de acesso ao storage. |
| `OBJECT_STORAGE_SECRET_KEY` | Segredo de acesso ao storage. |
| `LOG_LEVEL` | Nível de registo da aplicação. |

Os valores concretos e os defaults devem ser consultados no ficheiro `.env.example` e nas classes de configuração. Não copiar credenciais reais para este documento.

---

## 13. Testes e validação

### 13.1 Testes do backend

Com o ambiente virtual activo, a partir da raiz:

```bash
npm run backend:test
```

Ou directamente dentro de `backend/`:

```bash
python -m pytest -q
```

### 13.2 Build do frontend

A partir da raiz:

```bash
npm run build
```

### 13.3 Verificações antes de uma Pull Request

Antes de submeter alterações, o colaborador deve:

1. Executar os testes correspondentes aos módulos alterados.
2. Compilar o frontend se tiver alterado a interface ou dependências.
3. Verificar a API através de `/docs` quando alterar endpoints.
4. Validar migrations em ambiente local isolado quando alterar o esquema.
5. Confirmar que não introduziu credenciais, dados pessoais ou ficheiros temporários.
6. Descrever na Pull Request o que foi alterado e quais os testes efectivamente executados.

A aprovação de um build ou de um teste isolado não equivale à validação integral do sistema.

---

## 14. Segurança e tratamento de segredos

- Nunca adicionar ficheiros `.env` reais ao repositório.
- Nunca incluir chaves Gemini, passwords, tokens ou credenciais em código frontend.
- A chave `KNOWLEDGE_INGEST_API_KEY` é segredo de servidor; não pode ser enviada ao navegador.
- Não expor serviços PostgreSQL ou Redis publicamente sem configuração de segurança adequada.
- Não utilizar credenciais locais de desenvolvimento em ambientes partilhados ou de produção.
- Validar ficheiros enviados pelo utilizador, incluindo formato e tamanho.
- Evitar registar tokens, credenciais ou conteúdo sensível nos logs.
- Rever permissões, CORS e autenticação antes de disponibilizar serviços fora do ambiente local.

---

## 15. Guia de colaboração

O desenvolvimento é colaborativo. Cada membro deve trabalhar numa tarefa delimitada e evitar alterações não relacionadas.

### 15.1 Fluxo de trabalho recomendado

1. Actualizar a branch local a partir de `main`.
2. Criar uma branch com nome descritivo.
3. Implementar uma alteração coesa e limitada.
4. Executar as verificações relevantes.
5. Fazer commits com mensagens claras.
6. Abrir uma Pull Request para `main`.
7. Descrever objectivo, ficheiros afectados, decisões técnicas e testes executados.
8. Aguardar revisão antes do merge.

### 15.2 Convenção de branches

Exemplos:

```text
feat/clinical-cases
feat/user-profile-api
fix/conversation-session
docs/update-architecture
refactor/knowledge-service
```

### 15.3 Convenção de commits

Exemplos:

```text
feat(agents): add clinical reasoning specialist
fix(api): validate conversation session identifier
docs(readme): expand setup instructions
refactor(rag): isolate document retrieval service
test(knowledge): cover document validation
```

### 15.4 Regras arquitecturais para colaboradores

- Não criar novas funcionalidades de domínio no Express, salvo necessidade temporária de compatibilidade.
- Não duplicar serviços, tabelas ou modelos já existentes sem justificação técnica.
- Não colocar lógica de negócio directamente nos componentes de interface.
- Não fazer chamadas ao Gemini dispersas pelos módulos; utilizar o Model Gateway.
- Não aceder à base de dados directamente a partir dos routers quando existir uma camada de serviço/repositório adequada.
- Não alterar contratos da API sem actualizar os consumidores e a documentação correspondente.
- Não remover componentes legados sem plano de migração e validação.
- Manter as alterações dentro do âmbito da tarefa atribuída.

---

## 16. Estado da migração e limitações

O repositório encontra-se numa fase de evolução arquitectural e migração progressiva.

| Componente | Situação documentada |
|---|---|
| Frontend Vite | Aplicação implementada; configuração Vercel e fallback SPA adicionados. |
| Backend FastAPI | Backend principal, com endpoints de autenticação, agentes, conversas, RAG, voz, media e casos clínicos. |
| Autenticação | Supabase Auth no frontend e validação de sessão no FastAPI. |
| PostgreSQL / RLS | Políticas RLS e privilégios mínimos aplicados às tabelas CRIZA; APFU preservado. |
| Agentes LangGraph / Gemini | Integração presente; requer `GEMINI_API_KEY` no ambiente de produção. |
| RAG e pgvector | Ingestão e recuperação implementadas; requer chave de ingestão e Gemini. |
| Object Storage | Adaptador S3 compatível com Supabase Storage; requer bucket privado e credenciais S3. |
| Express | Código legado, fora do caminho principal de produção. |
| Deploy Vercel | Guia de dois projectos (frontend e backend) disponível em `docs/deployment/VERCEL_DEPLOYMENT.md`. |
| Validação de produção | Pendente até concluir a configuração dos projectos, segredos e testes reais pós-deploy. |

Este quadro é um resumo de orientação e não substitui testes ou inspecção do código. A equipa deve actualizar esta secção quando houver alterações materiais no estado dos componentes.

---

## 17. Documentação relacionada

- [Arquitectura-alvo do CRIZA AI](docs/architecture/TARGET_ARCHITECTURE.md)
- [C2 — Integração de voz (STT/TTS)](docs/architecture/C2_VOICE_IMPLEMENTATION.md)
- [Documentação específica do backend](backend/README.md)
- [Exemplo de configuração do backend](backend/.env.example)
- [Configuração Docker dos serviços locais](infrastructure/docker/docker-compose.yml)
- [Guia de deploy do frontend e FastAPI na Vercel](docs/deployment/VERCEL_DEPLOYMENT.md)
- [Workflows de integração contínua](.github/workflows/)

---

<p align="center">
  <strong>CRIZA AI</strong><br/>
  Conhecimento, tecnologia e aprendizagem para estudantes de Medicina.
</p>

## 18. Recursos anatómicos 3D — Z-Anatomy

O repositório contém um conjunto de recursos anatómicos para o **Laboratório 3D (CRIZA LAB)**, organizados em `resources/z-anatomy/`. Esta pasta reúne os ficheiros de origem extraídos, documentação técnica, inventários, relatórios de exportação e modelos 3D em formato GLB.

### Estrutura dos recursos

```text
resources/
└── z-anatomy/
    ├── documentation/
    │   ├── INVENTARIO_ESTRUTURAL_Z_ANATOMY.json
    │   ├── SISTEMAS_ANATOMICOS.json
    │   ├── RELATORIO_FASE_1_AUDITORIA_Z_ANATOMY.md
    │   ├── RELATORIO_FASE_2_EXPORTACAO.json
    │   └── LICENSE_CRIZA_LAB.md
    ├── exports/
    │   ├── cardiovascular/
    │   ├── muscular/
    │   ├── nervous/
    │   ├── skeletal/
    │   ├── visceral/
    │   └── metadata/
    │       └── z_anatomy_index.json
    ├── exports_fixed/
    │   └── (exportações corrigidas)
    └── extracted/
        ├── Z-Anatomy/
        ├── Z-Biomechanics/
        ├── TA2.csv
        ├── CheatSheet.png
        └── License.txt
```

### Modelos GLB disponíveis

Os modelos exportados foram separados em módulos anatómicos para permitir carregamento selectivo:

| Sistema | Recursos |
|---|---|
| Cardiovascular | `heart_detailed.glb`, `systemic_vessels.glb` |
| Muscular | `muscles_head_neck.glb`, `muscles_trunk.glb`, `muscles_limbs.glb` |
| Nervoso | `brain_cortex.glb`, `peripheral_nerves.glb` |
| Esquelético | `skeleton_axial.glb`, `skeleton_appendicular.glb` |
| Visceral | `digestive_tract.glb`, `respiratory_system.glb`, `urogenital_system.glb` |

O índice `resources/z-anatomy/exports/metadata/z_anatomy_index.json` descreve módulos e metadados das estruturas anatómicas, incluindo termos em português e latim quando disponíveis.

### Documentação, inventário e exportação

A pasta `resources/z-anatomy/documentation/` contém:
- **Inventário estrutural:** descreve objectos, malhas, vértices, polígonos e materiais analisados.
- **Sistemas anatómicos:** apresenta a distribuição das estruturas por sistema.
- **Relatório de auditoria da Fase 1:** regista a análise do conjunto de origem e os cuidados técnicos de preparação.
- **Relatório de exportação da Fase 2:** regista os 12 módulos exportados e as respectivas métricas.
- **Licenciamento:** documenta fontes, atribuições e condições de uso dos recursos.

O inventário registado descreve 7.184 objectos, 2.910 malhas e aproximadamente 2,06 milhões de polígonos no material analisado. O relatório de exportação regista 12 módulos e 10,41 MB no conjunto exportado. Estes valores representam os relatórios existentes no repositório e não constituem uma medição de desempenho em execução.

### Origem e licenciamento

O ficheiro `resources/z-anatomy/documentation/LICENSE_CRIZA_LAB.md` identifica o Z-Anatomy e BodyParts3D como fontes dos modelos e dados anatómicos. A documentação indica CC BY-SA 4.0 para os modelos derivados do Z-Anatomy e assinala componentes de terceiros com licenças próprias.

Antes de redistribuir, modificar ou publicar qualquer modelo, consultar:
- [Atribuição e licenciamento do CRIZA LAB](resources/z-anatomy/documentation/LICENSE_CRIZA_LAB.md)
- [Documentação extraída do Z-Anatomy](resources/z-anatomy/extracted/Readme.md)
- [Ficheiro de licença do conteúdo extraído](resources/z-anatomy/extracted/License.txt)
- [Z-Anatomy — repositório original](https://github.com/Z-Anatomy/Models-of-human-anatomy)

Não assumir que todos os componentes têm condições idênticas: devem ser respeitadas as licenças específicas de terceiros descritas na documentação.

### Utilização prevista no CRIZA LAB

Os módulos GLB e o índice anatómico são recursos destinados ao visualizador 3D baseado em Three.js. A divisão por sistemas permite que o Laboratório 3D carregue apenas os modelos necessários à experiência seleccionada, em vez de exigir o carregamento de todo o conjunto anatómico.

A presença dos ficheiros no repositório não significa que todos já estejam ligados à interface, que todas as estruturas sejam seleccionáveis ou que o desempenho tenha sido validado em navegadores e dispositivos móveis. A integração do visualizador, interacções, rótulos anatómicos e optimização de runtime deve ser documentada e validada no módulo correspondente.



## C3 — Multimodalidade

A implementação de upload privado, análise educativa de imagens/documentos e gestão de activos multimodais está documentada em [C3 — Multimodalidade e gestão privada de ficheiros](docs/architecture/C3_MULTIMODAL_IMPLEMENTATION.md).

A integração do atlas anatómico 3D, os sistemas anatómicos, a classificação TA2 e as regras de colorização estão documentados em [C4 — Laboratório de Anatomia 3D e integração Z-Anatomy](docs/architecture/C4_ANATOMY_3D_IMPLEMENTATION.md).
