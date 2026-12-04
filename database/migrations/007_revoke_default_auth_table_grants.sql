-- Remove Supabase default privileges from the new CRIZA tables.
REVOKE ALL PRIVILEGES ON
    public.user_accounts, public.conversation_sessions,
    public.conversation_messages, public.media_assets
FROM PUBLIC, anon, authenticated;

GRANT SELECT, UPDATE ON public.user_accounts TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON
    public.conversation_sessions, public.conversation_messages, public.media_assets
TO authenticated;
GRANT ALL PRIVILEGES ON
    public.user_accounts, public.conversation_sessions,
    public.conversation_messages, public.media_assets
TO service_role;
