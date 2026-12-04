# Deploy do CRIZA AI na Vercel

## Arquitectura de publicação

O repositório é um monorepositório com duas aplicações independentes. Criar **dois projectos Vercel ligados ao mesmo repositório GitHub**:

| Projecto Vercel | Root Directory | Runtime | Build |
|---|---|---|---|
| `criza-frontend` | `frontend` | Vite / Static | `npm run build` |
| `criza-api` | `backend` | Python / FastAPI | Detecção automática |

Não criar um terceiro backend nem publicar o FastAPI como ficheiro estático. O projecto backend tem `app/main.py` (relativo à raiz `backend`), que exporta a instância FastAPI `app`, e `requirements.txt`. A versão Python está fixada em 3.12.

## 1. Publicar o backend

1. Abrir Vercel → **Add New → Project**.
2. Importar `andrekasowa9GrupoBigO-dot/CRIZA-AI-II`.
3. Definir o nome `criza-api`.
4. Em **Root Directory**, seleccionar `backend`.
5. Manter a detecção automática do framework Python/FastAPI. Não definir Output Directory.
6. Adicionar as variáveis de ambiente abaixo para **Production** e **Preview** (pelo menos Production para a apresentação).
7. Fazer Deploy.

### Variáveis do backend

| Variável | Valor / origem |
|---|---|
| `APP_NAME` | `CRIZA AI API` |
| `ENVIRONMENT` | `production` |
| `CORS_ORIGINS` | URL exacta do frontend, por exemplo `https://criza-frontend.vercel.app` |
| `DATABASE_URL` | URL PostgreSQL do **Supabase Transaction Pooler**, com driver `postgresql+asyncpg`, porta e credenciais exactas fornecidas em Supabase → Connect → Transaction Pooler |
| `SUPABASE_URL` | `https://cnesjnpithkndalevtew.supabase.co` |
| `SUPABASE_ANON_KEY` | Chave publicável/anon do projecto Supabase |
| `GEMINI_API_KEY` | Chave privada da API Google Gemini |
| `GEMINI_MODEL` | `gemini-2.5-flash` |
| `GEMINI_TTS_MODEL` | `gemini-2.5-flash-tts` |
| `EMBEDDING_MODEL` | `gemini-embedding-001` |
| `AI_PROVIDER` | `gemini` |
| `KNOWLEDGE_INGEST_API_KEY` | Segredo aleatório forte, gerado exclusivamente para a ingestão RAG |
| `KNOWLEDGE_MAX_FILE_BYTES` | `15728640` |
| `OBJECT_STORAGE_ENDPOINT` | `https://cnesjnpithkndalevtew.storage.supabase.co/storage/v1/s3` |
| `OBJECT_STORAGE_BUCKET` | `criza-files` |
| `OBJECT_STORAGE_ACCESS_KEY` | Access Key S3 criada no Supabase Storage |
| `OBJECT_STORAGE_SECRET_KEY` | Secret Key S3 correspondente |
| `OBJECT_STORAGE_REGION` | Região apresentada na configuração S3 do Supabase |
| `MEDIA_MAX_FILE_BYTES` | `15728640` |
| `MEDIA_MAX_IMAGE_PIXELS` | `25000000` |
| `MEDIA_MAX_PDF_PAGES` | `50` |
| `LOG_LEVEL` | `INFO` |

**DATABASE_URL:** usar o host, utilizador e password exactos mostrados no painel Supabase. Não usar a ligação directa se o ambiente Vercel não tiver IPv6/acesso compatível. O exemplo de formato está em `backend/.env.example`. Não partilhar nem colocar a password no GitHub.

**Armazenamento:** criar previamente o bucket `criza-files` como privado e gerar credenciais S3 no Supabase Storage. Sem endpoint e credenciais S3, o upload de ficheiros multimodais não estará operacional em produção.

Não adicionar `service_role`, password da base de dados ou chaves privadas ao frontend. A chave `SUPABASE_ANON_KEY` do backend é a chave publicável usada para validar tokens no endpoint Auth do Supabase.

## 2. Publicar o frontend

1. Na Vercel, criar outro projecto e importar o mesmo repositório.
2. Definir o nome `criza-frontend`.
3. Em **Root Directory**, seleccionar `frontend`.
4. Framework Preset: **Vite**.
5. Build Command: `npm run build`.
6. Output Directory: `dist`.
7. Adicionar as variáveis abaixo para Production e Preview.
8. Fazer Deploy.

### Variáveis do frontend

| Variável | Valor |
|---|---|
| `VITE_API_URL` | URL HTTPS do backend publicado, sem barra final, por exemplo `https://criza-api.vercel.app` |
| `VITE_SUPABASE_URL` | `https://cnesjnpithkndalevtew.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | Chave publicável/anon do projecto Supabase |

As variáveis com prefixo `VITE_` são incorporadas no bundle do browser. **Só a chave publicável/anon pode estar no frontend.**

O ficheiro `frontend/vercel.json` já configura fallback para `index.html`, necessário para o router da SPA e para recarregar directamente páginas como `/assistant`, `/agents` e `/clinical-cases`.

## 3. Configurar o Supabase Auth

No Supabase → Authentication → URL Configuration:

- **Site URL:** URL de produção do frontend.
- **Redirect URLs:** adicionar a URL exacta de produção terminada em `/auth` (ex.: `https://criza-frontend.vercel.app/auth`).
- Adicionar também URLs Preview apenas se forem usadas para testar autenticação.

Se Google OAuth for utilizado na apresentação:
1. Activar Google em Authentication → Sign In / Providers.
2. Configurar Client ID e Client Secret no Supabase.
3. Registar o callback URL indicado pelo Supabase na Google Cloud Console.
4. Confirmar a URL de redireccionamento da aplicação.

A autenticação por e-mail depende das políticas de confirmação e dos templates SMTP configurados no Supabase. Testar o fluxo completo com uma conta real.

## 4. Verificação pós-deploy

Depois dos dois deployments:

1. Abrir `https://<backend-domain>/health` — deve devolver JSON com `status: ok`.
2. Abrir `https://<backend-domain>/docs` — deve carregar a documentação OpenAPI.
3. Abrir a URL do frontend — confirmar que a página inicial carrega.
4. Recarregar directamente `/auth`, `/assistant` e `/clinical-cases` — não deve ocorrer 404.
5. Criar uma conta de teste, confirmar o e-mail se exigido e iniciar sessão.
6. Enviar uma pergunta a um agente e confirmar resposta Gemini e gravação do histórico.
7. Testar onboarding e actualização de perfil.
8. Testar uma sessão de caso clínico.
9. Testar upload multimodal apenas depois de validar o bucket privado S3.
10. Consultar Vercel → Functions → Logs e confirmar ausência de erros 500/503.

## 5. Limites e itens fora do deploy

- O deploy não cria nem substitui as credenciais Supabase, Google Gemini ou S3; estas têm de ser configuradas no painel.
- A ingestão de documentos RAG exige `KNOWLEDGE_INGEST_API_KEY` e `GEMINI_API_KEY`.
- A Vercel executa o FastAPI como Function. Tarefas longas de ingestão e processamento multimédia devem ser testadas com os limites de duração do plano activo; não presumir que um pedido longo terminará sem timeout.
- A aplicação deve usar o Transaction Pooler Supabase e não guardar estado de sessão apenas em memória do processo.
- A branch `main` é a fonte de produção. Commits posteriores podem disparar automaticamente novos deployments nos dois projectos.

## Links oficiais

- FastAPI na Vercel: https://vercel.com/docs/frameworks/backend/fastapi
- Monorepositórios Vercel: https://vercel.com/docs/monorepos
- Vite na Vercel: https://vercel.com/docs/frameworks/frontend/vite
- Runtime Python: https://vercel.com/docs/functions/runtimes/python
- Supabase Auth URL Configuration: https://supabase.com/docs/guides/auth/redirect-urls
