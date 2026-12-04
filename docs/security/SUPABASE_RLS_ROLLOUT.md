# Supabase RLS rollout — CRIZA AI

**Status:** emergency containment applied; application-level RLS integration pending.
**Supabase project:** CRIZA (cnesjnpithkndalevtew)
**Working branch:** security/rls-fastapi-context

## 1. Applied containment

Migration criza_rls_emergency_lockdown was applied on 2026-12-04.
It enabled RLS on the 16 audited tables and revoked all table privileges from PUBLIC, anon and authenticated. No permissive policies were created.

Tables: users, user_profiles, conversations, messages, agents, agent_executions, tasks, memories, learning_progress, generated_media, integrations, permissions, audit_logs, sources, knowledge_documents and knowledge_chunks.

Verification confirmed RLS enabled on all 16 tables and no remaining table grants to anon, authenticated or PUBLIC.

This is containment, not the final authorization design. With no policies, non-bypass roles are denied by default. PostgreSQL roles with BYPASSRLS (including service_role and the administrative postgres role) still bypass RLS. Never expose their credentials to the browser.

## 2. Schema compatibility blocker

The live public schema does not contain user_accounts or auth_sessions, required by backend/app/db/models.py and backend/app/api/auth.py. It also does not contain the current ORM's conversation_sessions or conversation_messages tables.

The repository has database/migrations/004_architecture_v2.sql and Alembic revisions 0002_auth_accounts onward, but the live database reports no Alembic migration history.

Do not enable the runtime role or switch FastAPI to it until the real schema migration sequence has been reconciled and applied. Do not drop or rename legacy users, conversations or messages tables to match ORM names.

## 3. Final runtime design

1. Create a dedicated criza_runtime role with NOLOGIN and NOBYPASSRLS.
2. Allow only the trusted backend database login to SET LOCAL ROLE criza_runtime inside each request transaction.
3. Resolve the opaque Bearer session on the server, then set app.user_id with transaction-local set_config(..., true).
4. Never accept a request-supplied user ID, email or role as the authorization identity.
5. Scope user-owned rows to the transaction-local identity. Child rows inherit ownership through their parent relation.
6. Keep shared agent catalogue and approved knowledge content read-only to the runtime role unless a separately authorized ingestion operation is in progress.
7. Keep editorial/admin operations denied until a formal server-side role model exists.
8. Add integration tests for user A versus user B, missing/expired/revoked sessions, CRUD isolation and connection-pool context reset.

Authentication bootstrap (register/login) must be handled explicitly; ordinary user-owned policies must not be weakened to permit unauthenticated access to all account rows.

## 4. Existing SECURITY DEFINER functions — preserve unrelated APFU behavior

get_meu_clube_id() and is_admin() are referenced by existing RLS policies on APFU tables. Do not revoke their execution or alter their logic without reviewing those policies.

handle_new_user() is attached to an Auth trigger. Trigger invocation must continue to work.

gerar_proxima_licenca(date) was not found attached to a trigger or referenced by a policy. Tighten its execution grants only after confirming all APFU call sites.

All SECURITY DEFINER functions must retain a fixed safe search_path and fully qualified object references.

## 5. Supabase Auth password protection

The compromised-password protection setting belongs to Supabase Auth. CRIZA's current FastAPI authentication is custom and does not use Supabase Auth for its Bearer sessions. Treat this as a separate hardening task for applications that actually use Supabase Auth; it does not replace password checks in FastAPI.

## 6. Rollout gate

Do not mark the security work complete until the live schema matches the deployed migration state; FastAPI uses the non-bypass runtime role; all 16 tables have intentional policies or explicit deny-all behavior; anon/authenticated access remains unavailable unless explicitly required; tests prove that two users cannot access each other's data; and authentication, conversations, RAG, agents and existing APFU flows pass regression tests.