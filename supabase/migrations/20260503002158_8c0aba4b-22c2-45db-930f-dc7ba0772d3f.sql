
-- ============ ADMIN LOGS ============
CREATE TABLE IF NOT EXISTS public.admin_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id uuid NOT NULL,
  action text NOT NULL,
  target_user_id uuid,
  target_job_id uuid,
  details jsonb DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.admin_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "admin_logs_admin_select" ON public.admin_logs;
CREATE POLICY "admin_logs_admin_select" ON public.admin_logs
  FOR SELECT TO authenticated USING (public.is_admin(auth.uid()));

DROP POLICY IF EXISTS "admin_logs_admin_insert" ON public.admin_logs;
CREATE POLICY "admin_logs_admin_insert" ON public.admin_logs
  FOR INSERT TO authenticated WITH CHECK (public.is_admin(auth.uid()) AND admin_id = auth.uid());

CREATE INDEX IF NOT EXISTS idx_admin_logs_created ON public.admin_logs(created_at DESC);

-- ============ NOTIFICATIONS ============
CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  type text NOT NULL,
  title text NOT NULL,
  body text,
  link text,
  read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "notifications_select_own" ON public.notifications;
CREATE POLICY "notifications_select_own" ON public.notifications
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "notifications_update_own" ON public.notifications;
CREATE POLICY "notifications_update_own" ON public.notifications
  FOR UPDATE USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "notifications_admin_select" ON public.notifications;
CREATE POLICY "notifications_admin_select" ON public.notifications
  FOR SELECT TO authenticated USING (public.is_admin(auth.uid()));

DROP POLICY IF EXISTS "notifications_admin_insert" ON public.notifications;
CREATE POLICY "notifications_admin_insert" ON public.notifications
  FOR INSERT TO authenticated WITH CHECK (public.is_admin(auth.uid()));

CREATE INDEX IF NOT EXISTS idx_notifications_user_created ON public.notifications(user_id, created_at DESC);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'notifications'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
  END IF;
END
$$;

-- ============ TRIGGER: Job completed -> notify admin(s) ============
CREATE OR REPLACE FUNCTION public.notify_on_job_completed()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE _admin_id uuid;
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.status = 'completed' AND COALESCE(OLD.status, '') <> 'completed' THEN
    FOR _admin_id IN SELECT user_id FROM public.user_roles WHERE role = 'admin'::public.app_role LOOP
      INSERT INTO public.notifications (user_id, type, title, body, link)
      VALUES (_admin_id, 'job_completed', 'طلب اكتمل',
              'تم إنهاء الطلب: ' || NEW.title, '/admin');
    END LOOP;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS notify_on_job_completed_trg ON public.jobs;
CREATE TRIGGER notify_on_job_completed_trg
AFTER UPDATE ON public.jobs
FOR EACH ROW EXECUTE FUNCTION public.notify_on_job_completed();

-- ============ TRIGGER: Technician status -> notify technician ============
CREATE OR REPLACE FUNCTION public.notify_on_tech_status()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.status IS DISTINCT FROM OLD.status
     AND public.has_role(NEW.id, 'technician'::public.app_role) THEN
    IF NEW.status = 'active'::public.tech_status THEN
      INSERT INTO public.notifications (user_id, type, title, body, link)
      VALUES (NEW.id, 'tech_approved', 'تم تفعيل حسابك ✅',
              'تمت الموافقة على حسابك كفني، تقدر تستقبل الطلبات.', '/technician');
    ELSIF NEW.status = 'blocked'::public.tech_status THEN
      INSERT INTO public.notifications (user_id, type, title, body, link)
      VALUES (NEW.id, 'tech_blocked', 'تم إيقاف حسابك ⛔',
              'تم إيقاف حسابك. تواصل مع الإدارة للمزيد من التفاصيل.', '/account');
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS notify_on_tech_status_trg ON public.profiles;
CREATE TRIGGER notify_on_tech_status_trg
AFTER UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.notify_on_tech_status();

-- ============ TRIGGER: New rating -> notify technician ============
CREATE OR REPLACE FUNCTION public.notify_on_new_rating()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.notifications (user_id, type, title, body, link)
  VALUES (NEW.technician_id, 'new_rating', 'تقييم جديد ⭐',
          'استلمت تقييم ' || NEW.stars || ' نجوم من عميل.', '/technician');
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS notify_on_new_rating_trg ON public.ratings;
CREATE TRIGGER notify_on_new_rating_trg
AFTER INSERT ON public.ratings
FOR EACH ROW EXECUTE FUNCTION public.notify_on_new_rating();
