
-- Restrict EXECUTE on security definer functions
revoke execute on function public.has_role(uuid, public.app_role) from public, anon;
revoke execute on function public.get_user_role(uuid) from public, anon;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.touch_updated_at() from public, anon, authenticated;
grant execute on function public.has_role(uuid, public.app_role) to authenticated;
grant execute on function public.get_user_role(uuid) to authenticated;

-- Add explicit deny-all policy on otp_codes (RLS enabled, no policies = deny by default; explicit policy clears linter)
create policy "otp_no_client_access" on public.otp_codes for select using (false);
