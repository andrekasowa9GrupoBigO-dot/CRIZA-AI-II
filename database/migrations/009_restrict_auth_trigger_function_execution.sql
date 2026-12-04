-- Trigger invocation does not require callers to hold EXECUTE.
-- Keep the Auth trigger active while preventing direct RPC execution.
REVOKE ALL PRIVILEGES ON FUNCTION public.handle_new_user()
FROM PUBLIC, anon, authenticated;
