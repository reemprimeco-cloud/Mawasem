-- Supabase's auto-RLS event trigger function is exposed as an RPC by default.
-- Event triggers do not need EXECUTE, so revoking it keeps the trigger working.
revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
