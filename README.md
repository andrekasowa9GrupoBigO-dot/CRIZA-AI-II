# CRIZA AI

**Plataforma inteligente de aprendizagem e apoio ao estudo para estudantes de Medicina.**

O CRIZA AI é um projecto em desenvolvimento que combina uma interface web, agentes de inteligência artificial especializados e ferramentas de aprendizagem. A arquitectura-alvo separa o frontend, a API, a orquestração dos agentes e a camada de dados para permitir evolução modular e colaboração entre programadores.

> **Estado do projecto:** em desenvolvimento. A arquitectura Python/FastAPI é a direcção definida para novas funcionalidades. O servidor Node.js/Express permanece temporariamente no repositório como implementação legada durante a transição. Nem todos os módulos ou serviços previstos estão concluídos ou validados para produção.

## Índice

- [Visão geral](#visão-geral)
- [Funcionalidades e módulos](#funcionalidades-e-módulos)
- [Arquitectura](#arquitectura)
- [Tecnologias](#tecnologias)
- [Estrutura do repositório](#estrutura-do-repositório)
- [Requisitos](#requisitos)
- [Configuração do ambiente](#configuração-do-ambiente)
- [Executar o projecto](#executar-o-projecto)
- [API e documentação](#api-e-documentação)
- [Variáveis de ambiente](#variáveis-de-ambiente)
- [Orientações para colaboradores](#orientações-para-colaboradores)
- [Estado e validação](#estado-e-validação)
- [Contribuição](#contribuição)

## Visão geral

A plataforma está orientada para apoiar o estudo de conteúdos médicos através de uma experiência digital que reúne assistência por IA, agentes especializados, conteúdos de aprendizagem e ferramentas interactivas.

A arquitectura foi pensada para que cada parte possa ser desenvolvida e mantida de forma independente:

1. O frontend apresenta a experiência do estudante.
2. A API FastAPI recebe e valida os pedidos.
3. O LangGraph coordena o Master Agent e os agentes especialistas.
4. O Model Gateway centraliza a comunicação com os modelos Gemini.
5. Os serviços de conhecimento recuperam informação documental através de RAG.
6. O PostgreSQL armazena os dados da aplicação e o pgvector permite pesquisa semântica.

## Funcionalidades e módulos

A interface do projecto inclui áreas destinadas a:

- **Início:** ponto de entrada e visão geral da plataforma.
- **Assistente:** interface de interacção com a inteligência artificial.
- **Agentes:** área relacionada com os agentes especializados.
- **Laboratório 3D:** experiências e explorações tridimensionais.
- **Casos Clínicos:** espaço de estudo e análise de cenários clínicos.
- **Academia:** conteúdos e actividades de aprendizagem.
- **Biblioteca:** organização e consulta de materiais de estudo.
- **Meu Progresso:** acompanhamento da actividade de aprendizagem.
- **Configurações:** preferências da experiência.

A disponibilidade e o grau de integração de cada módulo podem variar enquanto o projecto está em desenvolvimento.

## Arquitectura

```text
                         [ Estudante ]
                              |
                              v
                 [ Frontend Web: Vite + JS ]
                              |
                       HTTP / WebSocket
                              |
                              v
                    [ API: Python / FastAPI ]
                              |
             +----------------+----------------+
             |                |                |
             v                v                v
       [ LangGraph ]     [ Serviços RAG ] [ Model Gateway ]
       Master Agent       Ingestão e        Gemini
       Agentes            recuperação
       especialistas      semântica
             |                |
             +----------------+
                              |
                              v
                 [ PostgreSQL + pgvector ]
                              |
                 [ Redis / Object Storage ]
                  (serviços previstos, conforme
                       necessidade)
```

### Responsabilidades das camadas

| Camada | Tecnologia | Responsabilidade |
|---|---|---|
| Interface | HTML, CSS, JavaScript e Vite | Interface, navegação e experiência do utilizador |
| API | Python e FastAPI | Endpoints, validação e coordenação dos serviços |
| Orquestração IA | LangGraph | Fluxos do Master Agent e agentes especialistas |
| Modelos IA | Gemini via Model Gateway | Geração de respostas e embeddings |
| RAG | Python e pgvector | Ingestão, segmentação e recuperação de documentos |
| Persistência | PostgreSQL e SQLAlchemy Async | Dados transaccionais e relacionais |
| Cache | Redis | Cache e estado efémero, quando implementado |
| Ficheiros | Object Storage | Armazenamento durável de documentos, quando integrado |

**Direcção de desenvolvimento:** novas funcionalidades de API, domínio, agentes, persistência e RAG devem ser implementadas em `backend/app/`. O Express é legado temporário e não deve receber novas funcionalidades de domínio, salvo alterações necessárias à compatibilidade durante a migração.

Para mais detalhes, consultar [docs/architecture/TARGET_ARCHITECTURE.md](docs/architecture/TARGET_ARCHITECTURE.md).

## Tecnologias

### Frontend
- HTML5, CSS3 e JavaScript (ES Modules).
- Vite 6.
- Three.js para experiências 3D.

### Backend-alvo
- Python.
- FastAPI e Uvicorn.
- LangGraph e LangChain Core.
- Google Gemini.
- SQLAlchemy assíncrono e asyncpg.
- PostgreSQL e pgvector.
- Alembic para evolução do esquema.

### Compatibilidade legada
- Node.js.
- Express.
- Serviços e integrações existentes no servidor legado.

## Estrutura do repositório

```text
CRIZA-AI-II/
├── frontend/                 # Aplicação web Vite
├── backend/
│   ├── app/
│   │   ├── agents/           # Orquestração LangGraph
│   │   ├── api/              # Rotas FastAPI
│   │   ├── core/             # Configuração e serviços centrais
│   │   ├── db/               # Modelos e sessões SQLAlchemy
│   │   ├── repositories/     # Acesso a dados
│   │   └── services/         # Serviços de aplicação, incluindo RAG
│   ├── tests/                # Testes Python
│   ├── Dockerfile
│   └── requirements.txt
├── server/                   # Serviços do Express legado
├── infrastructure/           # Configurações de infraestrutura
├── docs/
│   └── architecture/         # Documentação da arquitectura
├── .github/
│   └── workflows/            # GitHub Actions
├── package.json
└── README.md
```

Os ficheiros e módulos podem evoluir; esta árvore apresenta a organização principal e não substitui a leitura do código.

## Requisitos

Para desenvolvimento local:

- Git.
- Node.js e npm.
- Python 3.12 (versão usada no workflow de CI do backend).
- PostgreSQL com extensão pgvector, para os fluxos que dependem da base de dados.
- Chave de API Gemini, para funcionalidades que utilizam os modelos e embeddings.
- Docker e Docker Compose, caso se pretenda iniciar os serviços pela configuração disponibilizada em `infrastructure/docker/`.

## Configuração do ambiente

### 1. Obter o código

```bash
git clone https://github.com/andrekasowa9GrupoBigO-dot/CRIZA-AI-II.git
cd CRIZA-AI-II
```

### 2. Instalar dependências do frontend e servidor legado

Na raiz do repositório:

```bash
npm install
```

O repositório utiliza npm workspaces para o frontend. Depois de instalar as dependências, é possível compilar a interface com `npm run build`.

### 3. Preparar o backend Python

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

Editar `backend/.env` e preencher as variáveis necessárias. Nunca publicar chaves, passwords ou outros segredos no Git.

### 4. Preparar a base de dados

A configuração de serviços de desenvolvimento encontra-se em:

`infrastructure/docker/docker-compose.yml`

Quando aplicável, iniciar os serviços a partir da raiz:

```bash
docker compose -f infrastructure/docker/docker-compose.yml up -d
```

As migrations SQL existentes devem ser analisadas e aplicadas pela ordem documentada em [backend/README.md](backend/README.md). Em bases de dados existentes, verificar o histórico e efectuar backup antes de qualquer alteração. Não executar migrations contra uma base de dados partilhada sem coordenação com a equipa.

## Executar o projecto

Os comandos seguintes são executados na raiz do repositório, salvo indicação contrária.

| Comando | Descrição |
|---|---|
| `npm run dev:frontend` | Inicia o frontend Vite |
| `npm run dev:backend` | Inicia a API FastAPI na porta 8000 |
| `npm run dev:legacy` | Inicia o servidor Express legado |
| `npm run dev` | Mantém o comando de desenvolvimento legado existente |
| `npm run build` | Compila o frontend |
| `npm run backend:test` | Executa os testes Python |

Para trabalhar com frontend e FastAPI em simultâneo, abrir dois terminais na raiz do repositório:

**Terminal 1 — frontend**
```bash
npm run dev:frontend
```

**Terminal 2 — backend**
```bash
npm run dev:backend
```

O servidor Express é mantido temporariamente para compatibilidade. Não se deve assumir que `npm run dev` inicia a API FastAPI.

## API e documentação

Com a API FastAPI em execução:

- **Health check:** http://127.0.0.1:8000/health
- **Documentação OpenAPI (Swagger UI):** http://127.0.0.1:8000/docs
- **Esquema OpenAPI:** http://127.0.0.1:8000/openapi.json

Endpoints iniciais documentados no backend incluem:

| Método | Endpoint | Finalidade |
|---|---|---|
| POST | `/api/agents/ask` | Enviar uma pergunta ao fluxo de agentes |
| GET | `/api/conversations/{session_id}` | Consultar uma conversa |
| POST | `/api/knowledge/documents` | Ingerir documento na base de conhecimento |
| POST | `/api/knowledge/search` | Pesquisar na base documental |

A ingestão de documentos requer a chave configurada no backend e o cabeçalho `X-Knowledge-Key`. Esta chave é exclusivamente de servidor e nunca deve ser incluída no frontend público.

Consultar a documentação OpenAPI e os schemas do backend para os contratos e parâmetros actuais.

## Variáveis de ambiente

O exemplo de configuração do backend está em `backend/.env.example`. Entre as configurações relevantes encontram-se:

- `GEMINI_API_KEY`: chave de acesso ao Gemini.
- `DATABASE_URL`: ligação à base de dados PostgreSQL.
- `KNOWLEDGE_INGEST_API_KEY`: chave privada para proteger a ingestão documental.
- `KNOWLEDGE_MAX_FILE_BYTES`: limite de tamanho dos documentos.
- `EMBEDDING_MODEL`: modelo de embeddings configurado.

Os nomes e valores predefinidos devem ser confirmados no ficheiro de exemplo e na configuração actual do backend. Não colocar valores secretos neste README ou em commits.

## Orientações para colaboradores

1. Criar uma branch para cada tarefa ou conjunto coerente de alterações.
2. Implementar novas rotas e regras de negócio no backend FastAPI.
3. Manter a lógica de orquestração dos agentes nos módulos LangGraph.
4. Centralizar chamadas aos modelos no Model Gateway.
5. Reutilizar os modelos, sessões e repositórios SQLAlchemy existentes.
6. Reutilizar o serviço RAG e o esquema pgvector; não criar tabelas vectoriais duplicadas.
7. Alterações ao esquema da base de dados devem incluir uma migration nova e compatível.
8. Não remover o Express nem os serviços legados sem concluir e validar a migração necessária.
9. Não incluir ficheiros `.env`, credenciais, dados pessoais ou documentos privados nos commits.
10. Abrir Pull Requests para revisão antes de integrar alterações na branch `main`.

## Estado e validação

O repositório contém uma base de frontend, um backend Python em evolução, uma implementação inicial multiagente e serviços iniciais de RAG. A migração do Express para FastAPI ainda é progressiva.

A existência de código, endpoints ou workflows não constitui, por si só, prova de validação funcional. Antes de utilizar novas funcionalidades em produção, a equipa deve executar os testes relevantes, validar a ligação PostgreSQL/pgvector e Gemini, rever a segurança e confirmar os workflows de integração contínua.

## Contribuição

As contribuições são bem-vindas. Antes de iniciar uma tarefa, consultar:

- [Arquitectura-alvo](docs/architecture/TARGET_ARCHITECTURE.md)
- [Documentação do backend](backend/README.md)
- [Workflows de CI](.github/workflows/)

Descrever nas Pull Requests o objectivo, os módulos afectados, as alterações ao esquema e os testes executados.

---

**CRIZA AI — Conhecimento, tecnologia e aprendizagem para estudantes de Medicina.**
