-- Supabase Auth is the credential authority; no CRIZA mirror stores password hashes.
ALTER TABLE public.user_accounts DROP COLUMN IF EXISTS password_hash;

-- The API reads and updates only these profile fields. Do not expose legacy
-- public.users.password_hash through PostgREST or other authenticated clients.
REVOKE ALL PRIVILEGES ON public.user_accounts FROM PUBLIC, anon, authenticated;
GRANT SELECT (id, email, name, provider, avatar_url, onboarding, created_at, updated_at)
    ON public.user_accounts TO authenticated;
GRANT UPDATE (name, avatar_url, onboarding, updated_at)
    ON public.user_accounts TO authenticated;

REVOKE ALL PRIVILEGES ON public.users FROM PUBLIC, anon, authenticated;
GRANT SELECT (id, auth_user_id) ON public.users TO authenticated;
DROP POLICY IF EXISTS criza_users_update ON public.users;
