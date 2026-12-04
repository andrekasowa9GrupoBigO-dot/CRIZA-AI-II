-- Supabase Auth integration and request-scoped RLS for CRIZA.
-- APFU tables (perfis, pedidos_senha) and their policies are intentionally untouched.

CREATE TABLE IF NOT EXISTS public.user_accounts (
    id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email varchar(320) NOT NULL UNIQUE,
    name varchar(200) NOT NULL,
    password_hash varchar(512),
    provider varchar(30) NOT NULL DEFAULT 'email',
    avatar_url text NOT NULL DEFAULT '',
    onboarding jsonb NOT NULL DEFAULT '{}'::jsonb,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.users
    ADD COLUMN IF NOT EXISTS auth_user_id uuid UNIQUE
    REFERENCES auth.users(id) ON DELETE SET NULL;

-- Link existing CRIZA users to Supabase identities by exact normalized email.
UPDATE public.users AS u
SET auth_user_id = au.id
FROM auth.users AS au
WHERE lower(trim(u.email)) = lower(trim(au.email))
  AND u.auth_user_id IS NULL;

CREATE OR REPLACE FUNCTION public.sync_criza_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
    resolved_name text;
    resolved_avatar text;
BEGIN
    resolved_name := COALESCE(
        NULLIF(trim(NEW.raw_user_meta_data ->> 'full_name'), ''),
        NULLIF(trim(NEW.raw_user_meta_data ->> 'name'), ''),
        split_part(COALESCE(NEW.email, ''), '@', 1),
        'Estudante'
    );
    resolved_avatar := COALESCE(NEW.raw_user_meta_data ->> 'avatar_url', '');

    UPDATE public.users
       SET auth_user_id = NEW.id,
           display_name = COALESCE(NULLIF(public.users.display_name, ''), resolved_name),
           updated_at = now()
     WHERE auth_user_id = NEW.id
        OR (
            lower(trim(email)) = lower(trim(COALESCE(NEW.email, '')))
            AND (auth_user_id IS NULL OR auth_user_id = NEW.id)
        );

    IF NOT FOUND THEN
        INSERT INTO public.users (id, email, display_name, auth_user_id)
        VALUES (NEW.id, COALESCE(NEW.email, ''), resolved_name, NEW.id)
        ON CONFLICT (id) DO UPDATE
           SET email = EXCLUDED.email,
               display_name = COALESCE(NULLIF(public.users.display_name, ''), EXCLUDED.display_name),
               auth_user_id = EXCLUDED.auth_user_id,
               updated_at = now();
    END IF;

    INSERT INTO public.user_accounts (id, email, name, provider, avatar_url)
    VALUES (
        NEW.id,
        COALESCE(NEW.email, ''),
        resolved_name,
        COALESCE(NEW.raw_app_meta_data ->> 'provider', 'email'),
        resolved_avatar
    )
    ON CONFLICT (id) DO UPDATE
       SET email = EXCLUDED.email,
           name = COALESCE(NULLIF(public.user_accounts.name, ''), EXCLUDED.name),
           provider = EXCLUDED.provider,
           avatar_url = CASE WHEN EXCLUDED.avatar_url <> '' THEN EXCLUDED.avatar_url ELSE public.user_accounts.avatar_url END,
           updated_at = now();

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS criza_sync_auth_user ON auth.users;
CREATE TRIGGER criza_sync_auth_user
AFTER INSERT OR UPDATE OF email, raw_user_meta_data, raw_app_meta_data
ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.sync_criza_auth_user();

-- Create a matching legacy CRIZA user row for identities that predate this trigger.
INSERT INTO public.users (id, email, display_name, auth_user_id)
SELECT
    au.id,
    COALESCE(au.email, ''),
    COALESCE(NULLIF(trim(au.raw_user_meta_data ->> 'full_name'), ''), NULLIF(trim(au.raw_user_meta_data ->> 'name'), ''), split_part(COALESCE(au.email, ''), '@', 1), 'Estudante'),
    au.id
FROM auth.users AS au
WHERE NOT EXISTS (
    SELECT 1 FROM public.users AS u
    WHERE lower(trim(u.email)) = lower(trim(COALESCE(au.email, '')))
)
ON CONFLICT (id) DO NOTHING;

-- Backfill identities already present in Supabase Auth.
INSERT INTO public.user_accounts (id, email, name, provider)
SELECT
    au.id,
    COALESCE(au.email, ''),
    COALESCE(NULLIF(trim(au.raw_user_meta_data ->> 'full_name'), ''), NULLIF(trim(au.raw_user_meta_data ->> 'name'), ''), split_part(COALESCE(au.email, ''), '@', 1), 'Estudante'),
    COALESCE(au.raw_app_meta_data ->> 'provider', 'email')
FROM auth.users AS au
ON CONFLICT (id) DO NOTHING;

-- Keep legacy user rows linked by auth UUID where a matching email exists.
UPDATE public.users AS u
SET auth_user_id = au.id
FROM auth.users AS au
WHERE lower(trim(u.email)) = lower(trim(au.email))
  AND u.auth_user_id IS NULL;

-- Bring the live schema in line with the current FastAPI conversation/media models.
CREATE TABLE IF NOT EXISTS public.conversation_sessions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    external_session_id varchar(255) NOT NULL,
    user_id uuid REFERENCES public.user_accounts(id) ON DELETE CASCADE,
    title text,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT uq_conversation_sessions_user_external UNIQUE (user_id, external_session_id)
);

CREATE TABLE IF NOT EXISTS public.conversation_messages (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id uuid NOT NULL REFERENCES public.conversation_sessions(id) ON DELETE CASCADE,
    role varchar(20) NOT NULL CHECK (role IN ('user', 'assistant', 'system', 'agent')),
    agent_name varchar(100),
    content text NOT NULL,
    metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_conversation_messages_session_created
    ON public.conversation_messages(session_id, created_at);

ALTER TABLE public.knowledge_chunks
    ADD COLUMN IF NOT EXISTS agent_name varchar(100) NOT NULL DEFAULT 'global';
ALTER TABLE public.knowledge_chunks
    ADD COLUMN IF NOT EXISTS metadata jsonb NOT NULL DEFAULT '{}'::jsonb;
CREATE INDEX IF NOT EXISTS idx_knowledge_chunks_agent
    ON public.knowledge_chunks(agent_name);

CREATE TABLE IF NOT EXISTS public.media_assets (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_user_id uuid NOT NULL REFERENCES public.user_accounts(id) ON DELETE CASCADE,
    asset_kind varchar(20) NOT NULL CHECK (asset_kind IN ('image', 'document')),
    original_filename text NOT NULL,
    mime_type varchar(100) NOT NULL,
    size_bytes bigint NOT NULL CHECK (size_bytes > 0),
    sha256 varchar(64) NOT NULL,
    storage_key text NOT NULL,
    storage_backend varchar(20) NOT NULL,
    status varchar(20) NOT NULL DEFAULT 'uploaded'
        CHECK (status IN ('uploaded', 'queued', 'processing', 'completed', 'failed')),
    analysis jsonb,
    failure_reason text,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_media_assets_owner_created
    ON public.media_assets(owner_user_id, created_at);
CREATE INDEX IF NOT EXISTS ix_media_assets_owner_status
    ON public.media_assets(owner_user_id, status);

ALTER TABLE public.conversation_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversation_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.media_assets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS criza_conversation_sessions_owner ON public.conversation_sessions;
CREATE POLICY criza_conversation_sessions_owner ON public.conversation_sessions
    FOR ALL TO authenticated
    USING (user_id = (SELECT auth.uid()))
    WITH CHECK (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS criza_conversation_messages_owner ON public.conversation_messages;
CREATE POLICY criza_conversation_messages_owner ON public.conversation_messages
    FOR ALL TO authenticated
    USING (session_id IN (SELECT id FROM public.conversation_sessions WHERE user_id = (SELECT auth.uid())))
    WITH CHECK (session_id IN (SELECT id FROM public.conversation_sessions WHERE user_id = (SELECT auth.uid())));

DROP POLICY IF EXISTS criza_media_assets_owner ON public.media_assets;
CREATE POLICY criza_media_assets_owner ON public.media_assets
    FOR ALL TO authenticated
    USING (owner_user_id = (SELECT auth.uid()))
    WITH CHECK (owner_user_id = (SELECT auth.uid()));

GRANT SELECT, INSERT, UPDATE, DELETE ON
    public.conversation_sessions, public.conversation_messages, public.media_assets
TO authenticated;
GRANT ALL PRIVILEGES ON
    public.user_accounts, public.conversation_sessions,
    public.conversation_messages, public.media_assets
TO service_role;

ALTER TABLE public.user_accounts ENABLE ROW LEVEL SECURITY;

-- Remove the two legacy policies whose id comparison did not match user_profiles.user_id.
DROP POLICY IF EXISTS "Usuario lê seu proprio perfil" ON public.user_profiles;
DROP POLICY IF EXISTS "Usuario atualiza seu proprio perfil" ON public.user_profiles;

DROP POLICY IF EXISTS criza_user_accounts_self ON public.user_accounts;
CREATE POLICY criza_user_accounts_self ON public.user_accounts
    FOR SELECT TO authenticated USING (id = (SELECT auth.uid()));
DROP POLICY IF EXISTS criza_user_accounts_update ON public.user_accounts;
CREATE POLICY criza_user_accounts_update ON public.user_accounts
    FOR UPDATE TO authenticated USING (id = (SELECT auth.uid()))
    WITH CHECK (id = (SELECT auth.uid()));

DROP POLICY IF EXISTS criza_users_self ON public.users;
CREATE POLICY criza_users_self ON public.users
    FOR SELECT TO authenticated USING (auth_user_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS criza_users_update ON public.users;
CREATE POLICY criza_users_update ON public.users
    FOR UPDATE TO authenticated USING (auth_user_id = (SELECT auth.uid()))
    WITH CHECK (auth_user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS criza_user_profiles_self ON public.user_profiles;
CREATE POLICY criza_user_profiles_self ON public.user_profiles
    FOR ALL TO authenticated
    USING (user_id IN (SELECT id FROM public.users WHERE auth_user_id = (SELECT auth.uid())))
    WITH CHECK (user_id IN (SELECT id FROM public.users WHERE auth_user_id = (SELECT auth.uid())));

DROP POLICY IF EXISTS criza_conversations_owner ON public.conversations;
CREATE POLICY criza_conversations_owner ON public.conversations
    FOR ALL TO authenticated
    USING (user_id IN (SELECT id FROM public.users WHERE auth_user_id = (SELECT auth.uid())))
    WITH CHECK (user_id IN (SELECT id FROM public.users WHERE auth_user_id = (SELECT auth.uid())));

DROP POLICY IF EXISTS criza_messages_owner ON public.messages;
CREATE POLICY criza_messages_owner ON public.messages
    FOR ALL TO authenticated
    USING (conversation_id IN (SELECT c.id FROM public.conversations c WHERE c.user_id IN (SELECT id FROM public.users WHERE auth_user_id = (SELECT auth.uid()))))
    WITH CHECK (conversation_id IN (SELECT c.id FROM public.conversations c WHERE c.user_id IN (SELECT id FROM public.users WHERE auth_user_id = (SELECT auth.uid()))));

DROP POLICY IF EXISTS criza_agent_executions_owner ON public.agent_executions;
CREATE POLICY criza_agent_executions_owner ON public.agent_executions
    FOR ALL TO authenticated
    USING (conversation_id IN (SELECT c.id FROM public.conversations c WHERE c.user_id IN (SELECT id FROM public.users WHERE auth_user_id = (SELECT auth.uid()))))
    WITH CHECK (conversation_id IN (SELECT c.id FROM public.conversations c WHERE c.user_id IN (SELECT id FROM public.users WHERE auth_user_id = (SELECT auth.uid()))));

DROP POLICY IF EXISTS criza_tasks_owner ON public.tasks;
CREATE POLICY criza_tasks_owner ON public.tasks
    FOR ALL TO authenticated
    USING (
      user_id IN (SELECT id FROM public.users WHERE auth_user_id = (SELECT auth.uid()))
      OR conversation_id IN (SELECT c.id FROM public.conversations c WHERE c.user_id IN (SELECT id FROM public.users WHERE auth_user_id = (SELECT auth.uid())))
    )
    WITH CHECK (
      user_id IN (SELECT id FROM public.users WHERE auth_user_id = (SELECT auth.uid()))
      OR conversation_id IN (SELECT c.id FROM public.conversations c WHERE c.user_id IN (SELECT id FROM public.users WHERE auth_user_id = (SELECT auth.uid())))
    );

DROP POLICY IF EXISTS criza_memories_owner ON public.memories;
CREATE POLICY criza_memories_owner ON public.memories
    FOR ALL TO authenticated
    USING (user_id IN (SELECT id FROM public.users WHERE auth_user_id = (SELECT auth.uid())))
    WITH CHECK (user_id IN (SELECT id FROM public.users WHERE auth_user_id = (SELECT auth.uid())));

DROP POLICY IF EXISTS criza_learning_progress_owner ON public.learning_progress;
CREATE POLICY criza_learning_progress_owner ON public.learning_progress
    FOR ALL TO authenticated
    USING (user_id IN (SELECT id FROM public.users WHERE auth_user_id = (SELECT auth.uid())))
    WITH CHECK (user_id IN (SELECT id FROM public.users WHERE auth_user_id = (SELECT auth.uid())));

DROP POLICY IF EXISTS criza_integrations_owner ON public.integrations;
CREATE POLICY criza_integrations_owner ON public.integrations
    FOR ALL TO authenticated
    USING (user_id IN (SELECT id FROM public.users WHERE auth_user_id = (SELECT auth.uid())))
    WITH CHECK (user_id IN (SELECT id FROM public.users WHERE auth_user_id = (SELECT auth.uid())));

DROP POLICY IF EXISTS criza_audit_logs_owner ON public.audit_logs;
CREATE POLICY criza_audit_logs_owner ON public.audit_logs
    FOR SELECT TO authenticated
    USING (user_id IN (SELECT id FROM public.users WHERE auth_user_id = (SELECT auth.uid())));
DROP POLICY IF EXISTS criza_audit_logs_insert_owner ON public.audit_logs;
CREATE POLICY criza_audit_logs_insert_owner ON public.audit_logs
    FOR INSERT TO authenticated
    WITH CHECK (user_id IN (SELECT id FROM public.users WHERE auth_user_id = (SELECT auth.uid())));

DROP POLICY IF EXISTS criza_generated_media_owner ON public.generated_media;
CREATE POLICY criza_generated_media_owner ON public.generated_media
    FOR ALL TO authenticated
    USING (user_id IN (SELECT id FROM public.users WHERE auth_user_id = (SELECT auth.uid())))
    WITH CHECK (user_id IN (SELECT id FROM public.users WHERE auth_user_id = (SELECT auth.uid())));

DROP POLICY IF EXISTS criza_agents_read ON public.agents;
CREATE POLICY criza_agents_read ON public.agents
    FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS criza_sources_read ON public.sources;
CREATE POLICY criza_sources_read ON public.sources
    FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS criza_knowledge_documents_read ON public.knowledge_documents;
CREATE POLICY criza_knowledge_documents_read ON public.knowledge_documents
    FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS criza_knowledge_chunks_read ON public.knowledge_chunks;
CREATE POLICY criza_knowledge_chunks_read ON public.knowledge_chunks
    FOR SELECT TO authenticated USING (true);

-- Only authenticated sessions receive access to CRIZA tables. APFU grants/policies are untouched.
-- Supabase default privileges can grant new public tables to anon/authenticated.
-- Remove those defaults explicitly before assigning the intended least-privilege grants.
REVOKE ALL PRIVILEGES ON
    public.user_accounts, public.conversation_sessions,
    public.conversation_messages, public.media_assets
FROM PUBLIC, anon, authenticated;

GRANT USAGE ON SCHEMA public TO authenticated;
GRANT SELECT, UPDATE ON public.user_accounts, public.users TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON
    public.user_profiles, public.conversations, public.messages,
    public.agent_executions, public.tasks, public.memories,
    public.learning_progress, public.integrations, public.generated_media
TO authenticated;
GRANT SELECT, INSERT ON public.audit_logs TO authenticated;
GRANT SELECT ON public.agents, public.sources, public.knowledge_documents, public.knowledge_chunks TO authenticated;

-- Trigger-owned account creation is not exposed to client roles.
REVOKE ALL ON public.user_accounts FROM anon, PUBLIC;
REVOKE ALL ON FUNCTION public.sync_criza_auth_user() FROM PUBLIC, anon, authenticated;
