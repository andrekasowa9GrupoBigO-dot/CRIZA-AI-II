# CRIZA AI — C0.4: Padrões de Upload, Operações Assíncronas e WebSockets

**Estado:** implementação de contratos-base e decisão arquitectural para revisão  
**Branch:** `architecture/phase-c04-async-io-patterns`  
**Base:** `main`  
**Âmbito:** regras reutilizáveis e envelopes Pydantic; não activa novos endpoints, workers, filas, object storage ou ligações WebSocket.

## 1. Objectivo

Definir padrões comuns antes de implementar Casos Clínicos, Voz e Multimédia. A C0.4 reduz decisões divergentes entre módulos e estabelece requisitos de segurança, ciclo de vida, observabilidade e compatibilidade.

A implementação actual acrescenta apenas contratos-base testáveis. Não altera o upload RAG existente nem declara concluída a migração de funcionalidades Express.

## 2. Estado observado no repositório

A auditoria da `main` confirmou:

- `POST /api/knowledge/documents` recebe `UploadFile` e `category` em multipart.
- O endpoint exige `X-Knowledge-Key`, lê até `knowledge_max_file_bytes + 1` bytes e chama a ingestão de forma síncrona.
- O serviço de conhecimento verifica o tamanho e escolhe o parser pelo sufixo do nome do ficheiro; não foi encontrada nesta rota uma inspecção do MIME real/conteúdo binário.
- A lista e a eliminação dos documentos RAG não usam actualmente `current_user`; o endpoint de ingestão usa uma chave de serviço. Este modelo não deve ser copiado para recursos privados dos estudantes.
- A configuração declara `REDIS_URL` e variáveis `OBJECT_STORAGE_*`; a existência das variáveis e do serviço Redis no Compose não demonstra integração de fila ou object storage.
- O modelo de dados actual não contém uma entidade genérica de operações/jobs nem metadados de object storage.
- A identidade comum existente é resolvida no servidor por `current_user`, através do Bearer validado pelo FastAPI.

Estas observações delimitam o trabalho: compatibilidade do RAG é preservada; novos recursos privados devem usar a identidade autenticada e autorização por recurso.

## 3. Padrão de upload

### 3.1 Pipeline obrigatório

1. Autenticar o utilizador/serviço e autorizar a operação antes de aceitar o recurso.
2. Aplicar limites de tamanho durante a leitura em blocos; não confiar em `Content-Length`.
3. Validar extensão permitida, MIME declarado e tipo detectado a partir do conteúdo. A extensão ou o header isoladamente não são prova do formato.
4. Rejeitar ficheiros vazios, formatos não permitidos, conteúdo incompatível e ficheiros que excedam os limites.
5. Calcular SHA-256 durante a leitura; não carregar ficheiros grandes integralmente para memória.
6. Gerar identificador/chave de objecto não previsível. A chave interna não deve ser exposta como URL pública.
7. Guardar o binário em armazenamento privado através de um adaptador; guardar na base relacional apenas proprietário, metadados, hash, estado, política de retenção e referência ao objecto.
8. Confirmar persistência e compensar falhas parciais: se a gravação dos metadados falhar após o upload, remover o objecto órfão ou encaminhá-lo para reconciliação.
9. Servir downloads apenas após autorização no servidor, preferencialmente com URL assinada de curta duração quando suportado pelo provider.

### 3.2 Regras de segurança

- Aplicar allowlist de formatos por caso de uso; não existe uma allowlist universal para todos os módulos.
- Normalizar nomes apenas para apresentação; nunca usar o nome fornecido pelo utilizador como caminho ou chave de armazenamento.
- Definir limites por ficheiro, utilizador, sessão e operação, além de quotas e retenção por domínio.
- Considerar antivírus/sandbox e validação estrutural conforme o risco e o formato.
- Não guardar binários em JSONB nem em colunas relacionais de texto.
- Não registar conteúdo, tokens, URLs assinadas ou dados clínicos sensíveis.
- Recursos privados têm proprietário obtido de `current_user`; não aceitar `owner_id` do cliente.
- A ingestão RAG por `X-Knowledge-Key` permanece um fluxo de serviço/admin legado até uma migração própria ser aprovada.

### 3.3 Contrato-base

`UploadInspection` formaliza os metadados mínimos obtidos após inspecção: nome apresentado, MIME detectado, tamanho positivo e SHA-256. Não contém caminho, bucket, chave interna ou URL pública.

## 4. Padrão de operações assíncronas

### 4.1 Quando usar

Usar operação assíncrona quando o trabalho puder exceder o ciclo HTTP, exigir retries, processamento externo demorado, concorrência controlada ou acompanhamento posterior. Operações curtas e previsíveis continuam síncronas.

### 4.2 Ciclo de vida

Estados canónicos:

| Estado | Significado |
|---|---|
| `queued` | Aceite e à espera de execução |
| `running` | Em processamento |
| `succeeded` | Concluído com sucesso |
| `failed` | Terminou com erro |
| `cancelled` | Cancelado segundo política explícita |

Regras:

- Cada operação tem ID não previsível, proprietário/escopo, tipo, timestamps, estado e versão de contrato.
- Transições são validadas no servidor; estados terminais não regressam a `queued` ou `running`.
- `failed` exige erro tipado com código estável e indicação de retry; não expor stack traces.
- `succeeded` exige progresso 100%; o resultado é uma referência ou payload pequeno e específico do domínio.
- Persistir estado e resultado antes de notificar o cliente.
- Definir idempotência na submissão (chave `Idempotency-Key` associada ao utilizador, operação e hash do pedido), evitando duplicação por retries do cliente.
- Definir timeout, número máximo de tentativas, backoff exponencial com jitter, política de dead-letter/reconciliação e cancelamento cooperativo.
- Retries apenas para falhas transitórias; não repetir automaticamente erros de validação, autorização ou conteúdo inválido.
- Cada worker deve ser idempotente e confirmar que a operação ainda pode executar antes de produzir efeitos.
- Guardar apenas metadados e referências; resultados binários permanecem no object storage privado.

### 4.3 Persistência e infraestrutura

A base relacional é a fonte de verdade para estado, propriedade e resultado. Redis/filas podem ser adicionados como mecanismo de despacho/coordenação quando concorrência, throughput ou isolamento operacional o justificarem. Redis não substitui o registo persistente nem deve ser introduzido como requisito sem caso de uso, métricas e plano operacional.

A C0.4 não cria tabelas nem migrations de jobs. A entidade persistente e o mecanismo de execução serão definidos no primeiro domínio que necessitar de trabalho assíncrono, evitando abstração prematura e migrações sem consumidor.

## 5. Padrão WebSocket

### 5.1 Autenticação e autorização

- A autenticação ocorre no handshake através do mecanismo Bearer suportado pela infraestrutura/cliente; nunca colocar tokens em query strings ou URLs.
- Validar origem, sessão, expiração e revogação no estabelecimento da ligação.
- Cada subscrição a uma operação/recurso volta a verificar a propriedade e o escopo no servidor.
- Não confiar em IDs enviados pelo cliente como autorização.
- Aplicar limites de tamanho, schema, frequência, número de ligações e subscrições.
- Fechar ligações em logout, expiração, revogação ou perda de autorização.
- Não enviar conteúdo clínico ou ficheiros no canal de eventos; enviar apenas estado e referências autorizadas.

### 5.2 Protocolo de mensagens

Todas as mensagens usam envelope versionado. Mensagens do cliente têm `message_id` e acção explícita; subscrever/cancelar subscrição exige `operation_id`. Eventos do servidor incluem `event_id`, sequência monotónica por operação, timestamp, tipo, correlação e dados limitados.

Eventos-base previstos:

- `operation.progress`
- `operation.completed`
- `operation.failed`
- `system.pong`

O canal não é fonte de verdade: o cliente deve poder recuperar o estado por HTTP após reconexão. Eventos duplicados são tratados por `event_id`; lacunas de sequência desencadeiam sincronização HTTP.

### 5.3 Reconexão e disponibilidade

- Heartbeat/timeout para detectar ligações mortas.
- Backoff exponencial com jitter e limite de tentativas no cliente.
- Após reconexão, reautenticar e recuperar estado por HTTP antes de retomar subscrições.
- Não assumir entrega exactamente uma vez; o protocolo deve tolerar duplicação e perda temporária.
- Definir limites de conexões por utilizador e backpressure para consumidores lentos.

A C0.4 não implementa servidor WebSocket, eventos reais nem mecanismo de broadcast.

## 6. Contratos-base adicionados

O módulo `backend/app/operation_schemas.py` fornece:

- `UploadInspection`: metadados de inspecção do ficheiro;
- `AsyncOperationStatus`, `AsyncOperationError` e `AsyncOperationResponse`: estado, progresso, timestamps, erro e resultado;
- `RealtimeClientMessage` e `RealtimeServerEvent`: envelopes versionados para comandos e eventos.

Os schemas validam invariantes locais e não implicam persistência, autenticação, endpoints ou execução. Os contratos HTTP actuais de C0.3 permanecem inalterados.

## 7. Testes e critérios de aceitação

Testes cobrem:
- limites e hash de metadados de upload;
- estados e metadados terminais de operações;
- erro tipado apenas em estado `failed`;
- obrigatoriedade de alvo em subscrições;
- versão, sequência e correlação dos eventos.

Validação local:

```bash
cd backend
PYTHONPATH=. python -m pytest -q
python -m compileall -q app
```

```bash
npm run build
npm test --workspace=criza-frontend
```

CI deve executar os workflows do repositório. Não declarar integração de storage, filas, Redis ou WebSockets concluída com base apenas nos schemas.

## 8. Fora do âmbito

- Migração/alteração do endpoint RAG existente.
- Novas tabelas, migrations, workers ou filas.
- Integração de provider de object storage.
- Novos endpoints de upload/download.
- Servidor WebSocket, handshake executável ou broadcast.
- Endpoints de Casos Clínicos, Voz ou Multimédia.
- Remoção de Express ou alteração dos consumidores legados.

## 9. Gate para C1–C4

Antes de cada domínio criar funcionalidades, deve especificar os formatos permitidos, limites, retenção, autorização, política de retries, necessidade de fila e eventos concretos. A implementação deverá incluir migrations novas quando necessárias, testes de isolamento entre utilizadores e integração real com os providers escolhidos.

A C0.4 é considerada pronta para revisão quando os schemas e testes passam, os contratos HTTP existentes permanecem compatíveis, e a CI backend/frontend está verde. O merge depende de aprovação explícita do responsável pelo projecto.
