# C3 — Multimodalidade e gestão privada de ficheiros

**Estado:** integrada na `main` pelo PR #21 (commit `064cb8470a8f1ea0e178c8ece9639d361b315a1f`). CI do PR aprovado; integração real com Gemini/S3 depende da configuração do ambiente.  
**Backend:** FastAPI, com reutilização do ModelGateway Gemini existente.  
**Tipos suportados:** JPEG, PNG, WebP, PDF, TXT e Markdown.

## Objectivos entregues

- Upload privado autenticado de imagens e documentos.
- Validação do conteúdo real do ficheiro, independente do MIME enviado pelo browser.
- Armazenamento binário fora do PostgreSQL, com metadados e propriedade persistidos na base.
- Adaptador de armazenamento local privado e compatibilidade com armazenamento S3.
- Análise educativa de imagens e documentos através do ModelGateway partilhado.
- Estado de processamento consultável: `uploaded`, `queued`, `processing`, `completed`, `failed`.
- Listagem, consulta, download e eliminação com isolamento por utilizador.
- Migração Alembic aditiva; tabelas RAG e migrations anteriores não são alteradas.
- Fluxo de imagem do Assistente actualizado para autenticação FastAPI, upload privado e consulta do resultado.

## Arquitectura

```text
Frontend (Vanilla JS)
  ├─ POST /api/media/assets
  ├─ POST /api/media/assets/{id}/analyze
  └─ GET  /api/media/assets/{id}  (polling)
          |
          v
FastAPI — autenticação current_user
  ├─ valida assinatura real, extensão, tamanho e dimensões
  ├─ MediaAsset metadata → PostgreSQL
  ├─ ObjectStorage adapter
  │    ├─ local privado (desenvolvimento)
  │    └─ S3-compatible (ambiente configurado)
  └─ MultimodalAnalysis
       ├─ imagem → ModelGateway.generate_with_image
       └─ PDF/TXT/MD → extracção + ModelGateway.generate
```

O PostgreSQL não armazena os binários. A tabela `media_assets` guarda proprietário, tipo, nome original, MIME validado, tamanho, SHA-256, chave/backend de armazenamento, estado, resultado e datas.

## Endpoints

| Método | Endpoint | Autenticação | Finalidade |
|---|---|---|---|
| POST | `/api/media/assets` | Bearer | Upload privado |
| GET | `/api/media/assets` | Bearer | Listagem paginada do próprio utilizador |
| GET | `/api/media/assets/{id}` | Bearer | Metadados, estado e análise |
| GET | `/api/media/assets/{id}/content` | Bearer | Conteúdo privado, sem URL pública |
| POST | `/api/media/assets/{id}/analyze` | Bearer | Enfileirar análise |
| DELETE | `/api/media/assets/{id}` | Bearer | Eliminar objecto e metadados |

Todos os endpoints resolvem a identidade pelo token validado no servidor. Não aceitam `owner_user_id` do cliente. Recursos pertencentes a outros utilizadores respondem como inexistentes (404).

## Validação e limites

- Tamanho máximo por ficheiro: 15 MiB (configurável).
- Imagens: JPEG, PNG e WebP; validação de assinatura, descodificação e dimensões máximas de 25 megapíxeis.
- Documentos: PDF, TXT e MD.
- PDF: máximo de 50 páginas; ficheiros encriptados ou corrompidos são rejeitados.
- TXT/MD: UTF-8 obrigatório.
- A extensão deve corresponder ao formato detectado no conteúdo.
- Nomes são reduzidos a basename e nunca usados como chave de armazenamento.
- Chaves de armazenamento são UUIDs não previsíveis.
- Download usa autenticação, `Cache-Control: private, no-store` e `X-Content-Type-Options: nosniff`.

## Armazenamento

Por omissão, o backend usa o directório privado configurado em `MEDIA_STORAGE_PATH`. Esse directório não é servido pelo frontend nem por uma rota estática.

Para S3/MinIO ou outro endpoint compatível, configurar no ambiente do backend:

```env
OBJECT_STORAGE_ENDPOINT=https://storage.example.internal
OBJECT_STORAGE_BUCKET=criza-files
OBJECT_STORAGE_ACCESS_KEY=...
OBJECT_STORAGE_SECRET_KEY=...
OBJECT_STORAGE_REGION=us-east-1
```

Sem endpoint S3, usa-se armazenamento local. Com endpoint definido, credenciais em falta ou falhas do fornecedor resultam em erro explícito; o sistema não faz fallback silencioso para armazenamento local.

## Processamento e limitações

- A análise é executada em BackgroundTasks do FastAPI e o estado é persistido para polling.
- BackgroundTasks não é uma fila durável: se o processo terminar abruptamente, um item pode permanecer em `queued` ou `processing`. Uma fila Redis/worker deverá ser adicionada quando a carga e os requisitos operacionais justificarem esse componente.
- PDFs com texto extraível são analisados; PDFs digitalizados sem camada textual são rejeitados com indicação de OCR não disponível nesta entrega.
- DOCX, vídeos, DICOM e OCR não fazem parte do escopo desta entrega.
- O fornecedor multimodal usa o ModelGateway existente; não foi criado um cliente Gemini paralelo.
- A análise médica é exclusivamente educativa: não constitui diagnóstico, laudo ou prescrição.
- A chave Gemini e credenciais de storage permanecem exclusivamente no backend.

## Migração e operação

Nova migration: `0006_private_media_assets`, dependente de `0005_clinical_session_timer`. A migration cria apenas a tabela `media_assets` e índices próprios; não altera tabelas legadas ou migrations anteriores.

Aplicar no ambiente backend:

```bash
cd backend
alembic upgrade head
```

Para desenvolvimento local, garantir que o utilizador do processo FastAPI tem permissão de escrita no directório privado. Para produção, configurar volume persistente ou endpoint S3 privado, backups e política de retenção.

## Testes

Os testes adicionados verificam:
- registo dos contratos no OpenAPI;
- autenticação obrigatória nos endpoints;
- detecção de imagem pelos bytes reais;
- rejeição de extensão incompatível e conteúdo inválido;
- validação de UTF-8 para documentos;
- sanitização de nomes de ficheiros.

A validação de integração com Gemini e S3 real depende das credenciais e serviços configurados no ambiente de execução. CI valida os contratos e testes sem exigir credenciais externas.
