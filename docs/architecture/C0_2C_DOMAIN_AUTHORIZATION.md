# C0.2-C — Política de autorização para domínios clínico, voz e multimédia

**Estado:** proposta técnica para revisão  
**Branch:** `security/phase-c02c-domain-authorization`  
**Base:** `main` após integração de C0.2-A e C0.2-B  
**Âmbito:** definição dos limites de identidade, propriedade e autorização que os módulos C1, C2 e C3 deverão cumprir. Este documento não cria endpoints, tabelas, migrations, providers ou fluxos de processamento.

## 1. Objectivo

Estabelecer uma política de autorização comum antes de implementar os domínios de Casos Clínicos, Voz e Multimédia. A política reutiliza a sessão Bearer validada pelo FastAPI e a identidade devolvida por `current_user`.

A C0.2-C é uma etapa de preparação de segurança. Não equivale à implementação funcional dos módulos C1–C3 e não deve ser interpretada como prova de que uploads, áudio, imagens ou sessões clínicas já estão disponíveis no FastAPI.

## 2. Princípios obrigatórios

1. **Identidade confiável:** a identidade é obtida exclusivamente no servidor através de `current_user`; nunca aceitar `user_id`, `owner_id`, email ou permissões enviados pelo cliente como prova de titularidade.
2. **Negação por defeito:** qualquer operação sem política explícita deve ser negada. A autenticação, por si só, não concede acesso a recursos de terceiros.
3. **Propriedade no servidor:** todo recurso privado persistente deve ter proprietário interno associado à identidade autenticada. A verificação deve ocorrer em cada leitura, alteração, eliminação, exportação e download.
4. **Não revelar existência:** para recursos privados fora do escopo do utilizador, preferir resposta 404 a confirmar que o recurso de outro utilizador existe.
5. **Separação entre conteúdo e sessão:** conteúdo editorial de casos clínicos não é propriedade do estudante; sessões, respostas, avaliações e favoritos são dados privados do estudante.
6. **Dados binários privados:** áudio, imagens e documentos não devem ser servidos por URLs públicas permanentes nem guardados como grandes blobs em JSON/JSONB.
7. **Minimização:** recolher e conservar apenas os dados necessários ao objectivo educativo e operacional.
8. **Auditoria sem exposição:** registar eventos técnicos e identificadores não sensíveis; nunca registar tokens, áudio bruto, imagens clínicas, texto clínico privado ou credenciais.
9. **Compatibilidade:** novos módulos usam FastAPI, SQLAlchemy e os serviços/agentes existentes; não criar um backend Express paralelo nem contornar a fronteira de segurança.
10. **Finalidade educativa:** os módulos clínicos e multimodais não devem ser apresentados como diagnóstico, prescrição ou serviço de assistência a pacientes reais.

## 3. Modelo comum de autorização

Cada recurso privado futuro deverá possuir, conforme aplicável:

- identificador interno não previsível;
- `owner_user_id` ou relação inequívoca com um recurso cujo proprietário seja conhecido;
- estado de ciclo de vida;
- timestamps de criação e actualização;
- política de retenção e eliminação;
- referência a objecto privado quando houver ficheiros;
- metadados mínimos necessários à autorização e auditoria.

A autorização deve seguir esta sequência:

1. Validar a sessão Bearer e resolver o utilizador autenticado.
2. Validar o formato e os limites do pedido.
3. Carregar o recurso pelo identificador e aplicar o escopo de propriedade no repositório.
4. Verificar estado e permissão da operação.
5. Executar a operação e persistir alterações de forma transaccional.
6. Responder com schema público, sem campos internos, segredos ou referências privadas desnecessárias.

Não carregar primeiro um recurso globalmente para só depois verificar a propriedade na camada de apresentação. O filtro de proprietário deve fazer parte da consulta ao repositório sempre que aplicável.

## 4. Matriz de autorização por domínio

### 4.1 Casos Clínicos — futuro C1

| Recurso | Leitura | Criação/alteração | Eliminação | Regra |
|---|---|---|---|---|
| Catálogo de casos publicados | Utilizador autenticado; eventual leitura pública só se formalmente aprovada | Apenas papel editorial/admin, ainda não definido | Apenas papel editorial/admin | Conteúdo global versionado; não pertence ao estudante |
| Rascunhos e versões não publicadas | Apenas papel editorial/admin | Apenas papel editorial/admin | Apenas papel editorial/admin | Negado a contas comuns |
| Sessão clínica | Proprietário autenticado | Proprietário autenticado, respeitando transições válidas | Proprietário ou política de retenção | `owner_user_id` obrigatório |
| Respostas, exames e notas da sessão | Proprietário da sessão | Proprietário da sessão | Conforme política de retenção; não permitir apagar respostas isoladas se comprometer a avaliação | A autorização deriva da sessão-mãe |
| Avaliação e desempenho | Proprietário da sessão/avaliação | Serviço de avaliação autorizado; não aceitar pontuação final livre do cliente | Política de retenção | Separar avaliação determinística de feedback gerado por IA |
| Favoritos | Proprietário do favorito | Proprietário autenticado | Proprietário autenticado | Relação única entre utilizador e caso |

**Regras adicionais:**
- Uma sessão deve referenciar uma versão estável do caso. Alterações editoriais posteriores não podem modificar retroactivamente uma sessão em curso.
- O Tutor Clínico recebe apenas o contexto necessário da sessão pertencente ao utilizador autenticado.
- O cliente não pode definir o proprietário da sessão, alterar a versão do caso após início, atribuir a si próprio privilégios editoriais ou enviar a pontuação como resultado oficial.
- Acesso a casos publicados e acesso a sessões privadas são permissões distintas.
- As respostas do modelo são apoio pedagógico; a avaliação oficial deve seguir critérios explícitos, versionados e testáveis.

### 4.2 Voz — futuro C2

| Recurso | Leitura | Criação/alteração | Eliminação | Regra |
|---|---|---|---|---|
| Estado dos providers | Estado operacional não sensível | Apenas configuração do servidor | N/A | Não expor chaves, credenciais ou configuração privada |
| Pedido STT | Apenas resultado associado ao pedido do utilizador | Utilizador autenticado inicia o pedido | Áudio temporário eliminado conforme retenção curta | Limites de duração, formato e tamanho |
| Pedido TTS | Resultado do próprio pedido | Utilizador autenticado inicia o pedido | Artefactos temporários sujeitos a expiração | Não aceitar provider arbitrário fornecido pelo cliente |
| Preferências de voz | Proprietário | Proprietário | Proprietário | Preferências não equivalem a amostras biométricas |
| Perfil vocal personalizado | Proprietário e serviço estritamente autorizado | Fora do escopo desta subfase | Eliminação verificável obrigatória caso venha a ser aprovado | Exige decisão jurídica/ética, consentimento explícito e prova de autorização |

**Regras adicionais:**
- A primeira implementação de voz deve priorizar STT e TTS padrão, sem clonagem de voz.
- A captura do microfone ocorre no browser mediante permissão do utilizador; a permissão do browser não substitui a autenticação e autorização do backend.
- O backend deve validar MIME real, duração, tamanho e formato do áudio; não confiar apenas no nome/extensão do ficheiro.
- O áudio bruto não deve ser persistido por defeito. Se um caso de uso justificar retenção, esta exige finalidade, prazo, consentimento e mecanismo de eliminação definidos.
- Não utilizar amostras vocais para treinar ou criar perfis sem consentimento explícito, verificável e específico.
- Tokens e credenciais de providers permanecem exclusivamente no servidor.

### 4.3 Multimédia — futuro C3

| Recurso | Leitura | Criação/alteração | Eliminação | Regra |
|---|---|---|---|---|
| Upload em preparação | Apenas o proprietário | Proprietário autenticado | Proprietário ou expiração | Limites e validação antes do processamento |
| Objecto armazenado | Apenas proprietário ou serviço autorizado | Serviço de storage após autorização | Proprietário conforme política; remoção física controlada | Bucket privado e chave não previsível |
| Metadados do ficheiro | Proprietário | Serviço autorizado; alterações do utilizador limitadas a campos permitidos | Proprietário conforme retenção | Guardar owner, hash, MIME validado, tamanho, estado e referência |
| Job de processamento | Proprietário do job | Serviço/worker autorizado | Expiração ou política definida | Estados persistidos e transições válidas |
| Resultado derivado | Proprietário do recurso de origem | Serviço autorizado | Proprietário conforme retenção | Herda o escopo de acesso do recurso de origem |
| Partilha externa | Negada por defeito | Não disponível nesta fase | N/A | Exige desenho próprio de autorização e expiração |

**Regras adicionais:**
- Object storage deve ser privado. Downloads, quando necessários, devem usar endpoint autenticado ou URL assinada de curta duração, emitida apenas após autorização.
- A chave do objecto deve ser gerada pelo servidor e não conter email, nome ou identificador pessoal previsível.
- Validar MIME real, extensão, tamanho, dimensões e limites de páginas; aplicar análise de conteúdo apropriada antes de disponibilizar o ficheiro a outros serviços.
- Hash do conteúdo pode apoiar deduplicação e integridade, mas não substitui a verificação de proprietário.
- Jobs devem usar estados controlados: `queued`, `processing`, `completed` e `failed`. O cliente não pode definir o estado nem consultar jobs de terceiros.
- Resultados derivados herdam a autorização do recurso original. A eliminação do original deve desencadear a política definida para derivados, miniaturas e cópias temporárias.
- Imagens médicas são tratadas como material educativo e dados potencialmente sensíveis; não devem ser expostas em logs, URLs públicas ou contextos de agentes sem autorização.

## 5. Matriz transversal de operações

| Operação | Sem sessão | Sessão válida, sem propriedade | Proprietário autenticado |
|---|---|---|---|
| Listar recursos privados | 401 | Não listar recursos alheios | Apenas os próprios recursos |
| Consultar recurso privado | 401 | 404 | Permitido se o estado permitir |
| Criar recurso privado | 401 | N/A | Permitido com proprietário atribuído no servidor |
| Alterar recurso privado | 401 | 404 | Permitido segundo transições e campos permitidos |
| Eliminar recurso privado | 401 | 404 | Permitido segundo retenção e dependências |
| Obter ficheiro/resultado | 401 | 404 | Permitido após nova verificação de propriedade |
| Aceder a conteúdo editorial restrito | 401 | 403 ou 404 | Apenas papel editorial/admin validado no servidor |

O papel editorial/admin não está actualmente estabelecido como sistema de roles completo. Não implementar permissões administrativas baseadas em flags do frontend, emails, nomes de perfil ou valores enviados no request. Até existir um mecanismo formal, as operações editoriais devem permanecer indisponíveis a contas comuns.

## 6. Códigos de resposta e erros

- `401 Unauthorized`: sessão ausente, inválida, expirada ou revogada.
- `403 Forbidden`: utilizador autenticado sem capacidade funcional, quando revelar a existência do recurso não representar fuga de informação.
- `404 Not Found`: recurso inexistente ou fora do escopo do utilizador, especialmente em recursos privados.
- `409 Conflict`: transição de estado incompatível, versão concorrente ou operação duplicada.
- `413 Payload Too Large`: ficheiro ou payload acima do limite.
- `415 Unsupported Media Type`: formato não permitido.
- `422 Unprocessable Entity`: schema, metadados ou parâmetros inválidos.
- `429 Too Many Requests`: limites de utilização excedidos.
- `503 Service Unavailable`: provider ou storage indisponível.

As respostas devem usar os schemas públicos do FastAPI e não revelar stack traces, paths internos, tokens, nomes de buckets ou detalhes de configuração.

## 7. Retenção, eliminação e auditoria

Antes de cada domínio entrar em produção, a respectiva PR deve definir:
- finalidade e prazo de retenção por tipo de dado;
- eliminação lógica versus eliminação física e respectivos prazos;
- tratamento de derivados, thumbnails, transcrições, embeddings e cópias temporárias;
- comportamento quando um utilizador solicita eliminação da conta;
- eventos de auditoria mínimos, sem conteúdo sensível;
- limites de tamanho, frequência e duração;
- política de falha e limpeza de tarefas interrompidas.

Não assumir que apagar metadados elimina automaticamente o objecto no storage. A operação deve ser idempotente, auditável e testada.

## 8. Testes de segurança obrigatórios para C1–C3

Cada domínio deverá incluir testes que comprovem, pelo menos:

1. Pedido sem Bearer token recebe 401.
2. Token inválido, expirado ou revogado não acede ao recurso.
3. Utilizador A não lista, lê, altera, elimina nem descarrega recursos de B.
4. Alterar `owner_user_id` no payload não transfere a propriedade.
5. IDs aleatórios ou de recursos inexistentes não revelam recursos privados de terceiros.
6. Relações-filhas (respostas, anexos, resultados e jobs) verificam a propriedade do recurso-pai.
7. Estados inválidos e operações repetidas são rejeitados ou tratados de forma idempotente.
8. Upload rejeita MIME falso, extensão enganadora, ficheiro excessivo e formato não suportado.
9. URLs assinadas expiram e não são emitidas antes da verificação de propriedade.
10. Logs e erros não contêm tokens, conteúdo de áudio/imagem ou dados privados.
11. Migrations e testes de integração correm contra PostgreSQL de teste.
12. A CI executa testes backend, testes frontend relevantes e build do frontend.

Os testes devem usar utilizadores e ficheiros sintéticos. Não introduzir dados reais de pacientes, credenciais ou amostras vocais.

## 9. Limites desta subfase

**Incluído:**
- Política comum de identidade e propriedade.
- Matriz de autorização para Casos Clínicos, Voz e Multimédia.
- Regras para recursos derivados, uploads, jobs, consentimento, retenção e testes futuros.
- Critérios de segurança que as PRs C1, C2 e C3 deverão cumprir.

**Excluído:**
- Endpoints clínicos, STT/TTS ou multimédia.
- Tabelas, modelos ORM ou migrations para esses domínios.
- Integração com providers externos ou object storage.
- Clonagem de voz ou armazenamento de amostras vocais.
- Implementação de roles administrativos.
- Implementação/autenticação de WebSockets, reservada para C0.3.
- Remoção do Express ou migração de funcionalidades legadas.

## 10. Critérios de aceitação da C0.2-C

- [ ] A política reutiliza a identidade autenticada do FastAPI e não cria um mecanismo paralelo.
- [ ] A matriz distingue conteúdo global/editorial de dados privados por utilizador.
- [ ] Casos clínicos, voz e multimédia têm regras explícitas de propriedade e acesso.
- [ ] Uploads, jobs, ficheiros derivados e eliminação têm critérios de segurança definidos.
- [ ] Clonagem de voz permanece fora do escopo sem consentimento e revisão próprios.
- [ ] Não são criados endpoints, migrations ou dependências nesta subfase documental.
- [ ] A documentação é revista e a CI relevante permanece verde.
- [ ] O merge para `main` depende de revisão e aprovação explícitas.

## 11. Próxima etapa

Após revisão e integração da C0.2-C, avançar para C0.3 para formalizar contratos HTTP, schemas e políticas de comunicação em tempo real. Só depois iniciar C1 (Casos Clínicos), C2 (Voz) e C3 (Multimédia) em PRs independentes, cada uma com implementação, testes de autorização e validação de integração.
