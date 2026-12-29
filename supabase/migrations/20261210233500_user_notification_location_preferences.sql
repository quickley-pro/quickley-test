ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS notifications_enabled boolean,
  ADD COLUMN IF NOT EXISTS location_enabled boolean;

UPDATE public.profiles
SET notifications_enabled = true
WHERE notifications_enabled IS NULL;

UPDATE public.profiles
SET location_enabled = false
WHERE location_enabled IS NULL;

ALTER TABLE public.profiles
  ALTER COLUMN notifications_enabled SET DEFAULT false,
  ALTER COLUMN notifications_enabled SET NOT NULL,
  ALTER COLUMN location_enabled SET DEFAULT false,
  ALTER COLUMN location_enabled SET NOT NULL;

COMMENT ON COLUMN public.profiles.notifications_enabled IS
  'Whether this user permits in-app and push notifications.';
COMMENT ON COLUMN public.profiles.location_enabled IS
  'Whether this user permits location use when a service flow explicitly needs it.';

GRANT UPDATE (notifications_enabled, location_enabled)
  ON public.profiles TO authenticated;

CREATE OR REPLACE FUNCTION public.current_user_notifications_enabled()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (SELECT p.notifications_enabled FROM public.profiles p WHERE p.id = auth.uid()),
    false
  )
$$;

REVOKE ALL ON FUNCTION public.current_user_notifications_enabled() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.current_user_notifications_enabled() TO authenticated;

DROP POLICY IF EXISTS "notifications_select_own" ON public.notifications;
CREATE POLICY "notifications_select_own" ON public.notifications
  FOR SELECT TO authenticated
  USING (
    auth.uid() = user_id
    AND public.current_user_notifications_enabled()
  );

DROP POLICY IF EXISTS "notifications_update_own" ON public.notifications;
CREATE POLICY "notifications_update_own" ON public.notifications
  FOR UPDATE TO authenticated
  USING (
    auth.uid() = user_id
    AND public.current_user_notifications_enabled()
  )
  WITH CHECK (
    auth.uid() = user_id
    AND public.current_user_notifications_enabled()
  );

DROP POLICY IF EXISTS "notifications_admin_select" ON public.notifications;
CREATE POLICY "notifications_admin_select" ON public.notifications
  FOR SELECT TO authenticated
  USING (
    public.is_admin(auth.uid())
    AND public.current_user_notifications_enabled()
  );

CREATE OR REPLACE FUNCTION public.suppress_disabled_notification()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT COALESCE(
    (SELECT p.notifications_enabled FROM public.profiles p WHERE p.id = NEW.user_id),
    false
  ) THEN
    RETURN NULL;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.suppress_disabled_notification() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS notifications_prevent_disabled_insert ON public.notifications;
CREATE TRIGGER notifications_prevent_disabled_insert
  BEFORE INSERT ON public.notifications
  FOR EACH ROW
  EXECUTE FUNCTION public.suppress_disabled_notification();
