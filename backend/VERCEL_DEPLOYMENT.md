# Deploying the CRIZA AI FastAPI backend to Vercel

This directory is the Vercel project root for the FastAPI service.

## 1. Import the repository into Vercel

1. In Vercel, select **Add New → Project** and import `andrekasowa9GrupoBigO-dot/CRIZA-AI-II`.
2. Set **Root Directory** to `backend`.
3. Leave the framework preset on automatic detection (or **Other** if prompted). Do not add a custom build command or output directory.
4. The `index.py` entrypoint exports the FastAPI application. Dependencies are installed from `requirements.txt`.
5. The project is configured for the Stockholm region (`arn1`), close to the Supabase database region.

## 2. Configure database access

In the Supabase project, open **Connect → Transaction pooler** and copy the pooler URI. Use the transaction pooler for the serverless API. Convert the URI scheme from `postgresql://` to `postgresql+asyncpg://`, retain the supplied pooler host, port and username, and require TLS with `ssl=require`.

Add the resulting URI as the Vercel environment variable `DATABASE_URL`. Do not commit it to Git or paste it into chat. The SQLAlchemy engine uses `NullPool` and disables prepared-statement caches to work safely with transaction pooling.

Use a separate session/direct connection for schema migrations; do not run Alembic automatically during a Vercel build or request.

## 3. Configure persistent private file storage

Vercel Functions have a read-only deployment filesystem and only temporary writable scratch space. The CRIZA media service must therefore use Supabase Storage rather than its local development fallback.

1. In Supabase Storage, create a **private** bucket named `criza-files` (or change `OBJECT_STORAGE_BUCKET` to the bucket you create).
2. In Storage configuration, enable the S3 protocol and generate server-side S3 access keys.
3. Add these Vercel environment variables:
   - `OBJECT_STORAGE_ENDPOINT=https://cnesjnpithkndalevtew.storage.supabase.co/storage/v1/s3`
   - `OBJECT_STORAGE_BUCKET=criza-files`
   - `OBJECT_STORAGE_ACCESS_KEY=<generated access key ID>`
   - `OBJECT_STORAGE_SECRET_KEY=<generated secret access key>`
   - `OBJECT_STORAGE_REGION=eu-north-1`
4. Keep both S3 keys server-side only. They grant broad Storage access and bypass Storage RLS; never expose them to the frontend.

The API now refuses to fall back to local file storage in production, preview or staging when the S3 endpoint is missing.

## 4. Configure application secrets and origins

Add the following variables in Vercel for Preview and Production as appropriate:

- `ENVIRONMENT=production` (use `preview` for Preview deployments if separate settings are desired)
- `GEMINI_API_KEY`
- `KNOWLEDGE_INGEST_API_KEY` (a strong random secret)
- `CORS_ORIGINS` (comma-separated exact frontend origins, e.g. the production Vercel domain and any approved custom domain)
- `DATABASE_URL`
- All five `OBJECT_STORAGE_*` values listed above

Do not set `CORS_ORIGINS=*` while `allow_credentials=True` is enabled.

## 5. Preview validation before Production

After the first Preview deployment, verify:

- `/health` returns HTTP 200.
- `/docs` loads and all expected routers are present.
- Database connectivity, registration/login, profile persistence, conversations and clinical-session persistence work.
- A private media upload is stored in the Supabase bucket and can be retrieved only through the authenticated API.
- Gemini chat, transcription and synthesis work with the configured key.
- CORS allows the actual frontend origin and rejects unapproved origins.
- WebSocket clients (if enabled in the application) reconnect and restore their session when a Function reaches its configured maximum duration.

Do not apply database migrations until the current Supabase schema has been reconciled with the Alembic revision history and the migration plan has been reviewed.
