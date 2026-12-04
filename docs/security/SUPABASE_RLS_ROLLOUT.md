# Supabase Auth and RLS rollout — CRIZA AI

**Status:** Supabase schema migrations 006–009 applied and verified; frontend/backend deployment configuration and end-to-end tests remain pending.
**Supabase project:** CRIZA (cnesjnpithkndalevtew)
**Working branch:** security/rls-fastapi-context

## 1. Emergency containment already applied

Migration `criza_rls_emergency_lockdown` was applied on 2026-12-04. RLS was enabled on the 16 audited CRIZA tables and table privileges were revoked from `PUBLIC`, `anon` and `authenticated`. No permissive policies were created.

Tables: users, user_profiles, conversations, messages, agents, agent_executions, tasks, memories, learning_progress, generated_media, integrations, permissions, audit_logs, sources, knowledge_documents and knowledge_chunks.

Verification confirmed RLS enabled on all 16 tables and no remaining table grants to anon, authenticated or PUBLIC. This remains containment, not final authorization: administrative roles and `service_role` bypass RLS.

## 2. Authentication architecture now implemented in the branch

- Supabase Auth is the sole credential and session authority.
- Frontend uses `@supabase/supabase-js` for email/password registration, login, token refresh, logout and Google OAuth initiation.
- FastAPI validates each Bearer token against the Supabase Auth `/auth/v1/user` endpoint. Invalid, expired or revoked sessions fail closed.
- `public.user_accounts.id` mirrors `auth.users.id`; an Auth trigger provisions the CRIZA profile.
- Existing `public.users` rows are linked through `auth_user_id`, preserving their primary keys and foreign-key relationships.
- FastAPI sets the verified subject as transaction-local PostgreSQL JWT context and switches to the `authenticated` role for request sessions. The context is reapplied after every transaction boundary, avoiding connection-pool identity leakage.
- A separate `service_role` session is reserved for the API-key-protected knowledge ingestion/deletion endpoints.
- The old custom password/session Alembic revisions are now no-ops; no local password hashes or `auth_sessions` are used for authentication.

## 3. Database migration

`database/migrations/006_supabase_auth_rls.sql` provisions the Auth-linked profile mirror, backfills matching existing Auth identities, creates the conversation and private-media tables expected by the current ORM, and installs ownership policies. Migrations 007 and 008 remove default grants, remove the obsolete password-hash field from the new account mirror, and restrict access to profile columns. Migration 009 revokes direct RPC execution of the legacy Auth trigger function while leaving its Auth trigger active.

The migration intentionally does not drop or rename legacy tables and does not modify APFU tables `perfis` or `pedidos_senha`, nor their policies/functions.

Migrations 006, 007, 008 and 009 are recorded in the live Supabase migration history. Verification confirmed RLS enabled on all 20 CRIZA tables, no `anon`/`PUBLIC` table grants on the new auth-owned tables, column-only access to `user_accounts` and `users`, and the Supabase Auth trigger provisioning the existing Auth identity. The previous live schema had no Alembic migration history. Do not run the old SQL migrations or Alembic chain blindly; reconcile the baseline first.

## 4. Required environment configuration

Frontend:
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY` (publishable/anon key only)
- `VITE_API_URL`

Backend:
- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `DATABASE_URL` using the trusted backend database login, never a browser-visible credential.

Never place the Supabase `service_role` key or database password in frontend variables. The database login must be able to `SET LOCAL ROLE authenticated` and, for the protected ingestion worker, `SET LOCAL ROLE service_role`.

Google OAuth also requires enabling the Google provider in Supabase Auth and configuring the Google OAuth client and redirect URLs.

## 5. Security and regression gates

Before production use:
1. Apply migration 006 only after schema preflight and verify every created policy/grant.
2. Confirm the deployed backend uses the trusted database login and the request transaction hook successfully assumes `authenticated`.
3. Configure Supabase email confirmation and password policy deliberately; enable compromised-password protection in Supabase Auth.
4. Run frontend build and backend tests.
5. Test registration, email confirmation, login, refresh, logout, invalid/expired tokens and Google OAuth.
6. Prove user A cannot read or modify user B's profile, conversations, messages, media, memories, progress or integrations.
7. Verify RLS context resets across pooled connections and after commit/rollback.
8. Verify API-key-protected knowledge ingestion still works and ordinary users cannot write shared knowledge.
9. Run regression tests for agents, RAG, clinical workflows and existing APFU functions/policies.

## 6. APFU preservation

Existing APFU tables `perfis` and `pedidos_senha` and their policies are outside this rollout. In particular, `get_meu_clube_id()` and `is_admin()` are used by APFU policies; do not revoke their execution or change their logic without a separate dependency review. Keep all SECURITY DEFINER functions on a fixed safe `search_path` with qualified object references.

The Auth trigger function `handle_new_user()` has had direct EXECUTE revoked from `PUBLIC`, `anon` and `authenticated`; its trigger on `auth.users` remains installed and active.

Remaining Supabase linter warnings are intentionally unresolved pending APFU dependency review: `get_meu_clube_id()`, `is_admin()` and `gerar_proxima_licenca(date)` remain callable by client roles. Leaked-password protection is still disabled, and the `vector` extension remains in `public`. These are tracked hardening items, not evidence that CRIZA's RLS policies failed.

## 7. Completion criteria

Security is complete only after the live migration, frontend/backend configuration and regression gates above pass. A successful GitHub commit is not evidence that the live database or deployed application is already migrated.
