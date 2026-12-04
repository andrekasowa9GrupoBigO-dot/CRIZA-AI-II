-- Emergency containment for the 16 CRIZA legacy tables identified by the RLS audit.
-- This migration intentionally installs NO permissive policies.
-- Until the FastAPI runtime role and per-user context are deployed, access is denied
-- to anon/authenticated (and PUBLIC) while trusted server roles retain their existing
-- behavior. Do not add broad USING (true) policies to user-owned tables.

DO $$
DECLARE
    table_name text;
    tables text[] := ARRAY[
        'users','user_profiles','conversations','messages','agents',
        'agent_executions','tasks','memories','learning_progress',
        'generated_media','integrations','permissions','audit_logs',
        'sources','knowledge_documents','knowledge_chunks'
    ];
BEGIN
    FOREACH table_name IN ARRAY tables LOOP
        EXECUTE format(
            'REVOKE ALL PRIVILEGES ON TABLE public.%I FROM PUBLIC, anon, authenticated',
            table_name
        );
        EXECUTE format(
            'ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',
            table_name
        );
    END LOOP;
END
$$;
