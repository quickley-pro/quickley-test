ALTER TABLE public.jobs
  ADD COLUMN IF NOT EXISTS estimated_arrival_at timestamptz;

CREATE TABLE IF NOT EXISTS public.job_status_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id uuid NOT NULL REFERENCES public.jobs(id) ON DELETE CASCADE,
  previous_status text,
  status text NOT NULL,
  changed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  changed_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.job_status_history ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.job_status_history FROM anon, authenticated;
GRANT SELECT ON public.job_status_history TO authenticated;

DROP POLICY IF EXISTS job_status_history_select_participants ON public.job_status_history;
CREATE POLICY job_status_history_select_participants
ON public.job_status_history
FOR SELECT TO authenticated
USING (
  public.is_admin(auth.uid())
  OR EXISTS (
    SELECT 1
    FROM public.jobs
    WHERE jobs.id = job_status_history.job_id
      AND (jobs.customer_id = auth.uid() OR jobs.technician_id = auth.uid())
  )
);

CREATE INDEX IF NOT EXISTS idx_job_status_history_job_changed
ON public.job_status_history (job_id, changed_at);

CREATE OR REPLACE FUNCTION public.record_job_status_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.job_status_history (job_id, previous_status, status, changed_by)
    VALUES (NEW.id, NULL, NEW.status, auth.uid());
  ELSIF NEW.status IS DISTINCT FROM OLD.status THEN
    INSERT INTO public.job_status_history (job_id, previous_status, status, changed_by)
    VALUES (NEW.id, OLD.status, NEW.status, auth.uid());
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.record_job_status_change() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS record_job_status_change_trigger ON public.jobs;
CREATE TRIGGER record_job_status_change_trigger
AFTER INSERT OR UPDATE OF status ON public.jobs
FOR EACH ROW
EXECUTE FUNCTION public.record_job_status_change();

CREATE OR REPLACE FUNCTION public.set_job_eta(
  _job_id uuid,
  _estimated_arrival_at timestamptz
)
RETURNS timestamptz
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _user_id uuid := auth.uid();
BEGIN
  IF _user_id IS NULL OR NOT public.has_role(_user_id, 'technician'::public.app_role) THEN
    RAISE EXCEPTION 'Only the assigned technician can set the arrival estimate'
      USING ERRCODE = '42501';
  END IF;

  IF _estimated_arrival_at IS NULL
     OR _estimated_arrival_at <= now()
     OR _estimated_arrival_at > now() + interval '12 hours' THEN
    RAISE EXCEPTION 'Arrival estimate must be within the next 12 hours'
      USING ERRCODE = '22023';
  END IF;

  UPDATE public.jobs
  SET estimated_arrival_at = _estimated_arrival_at
  WHERE id = _job_id
    AND technician_id = _user_id
    AND status = 'assigned';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Job is not assigned to this technician or is no longer awaiting arrival'
      USING ERRCODE = '42501';
  END IF;

  RETURN _estimated_arrival_at;
END;
$$;

REVOKE ALL ON FUNCTION public.set_job_eta(uuid, timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_job_eta(uuid, timestamptz) TO authenticated;

CREATE OR REPLACE FUNCTION public.notify_customer_on_job_updates()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.status IS DISTINCT FROM OLD.status THEN
    IF NEW.status = 'assigned' THEN
      INSERT INTO public.notifications (user_id, type, title, body, link)
      VALUES (
        NEW.customer_id,
        'job_assigned',
        'تم قبول طلبك 🎉',
        'وافق فني على تنفيذ طلبك: ' || NEW.title,
        '/customer'
      );
    ELSIF NEW.status = 'in_progress' THEN
      INSERT INTO public.notifications (user_id, type, title, body, link)
      VALUES (
        NEW.customer_id,
        'job_in_progress',
        'بدأ تنفيذ الخدمة',
        'بدأ الفني العمل على طلبك: ' || NEW.title,
        '/customer'
      );
    ELSIF NEW.status = 'completed' THEN
      INSERT INTO public.notifications (user_id, type, title, body, link)
      VALUES (
        NEW.customer_id,
        'job_completed',
        'اكتملت الخدمة',
        'تم إنهاء طلبك: ' || NEW.title,
        '/customer'
      );
    END IF;
  END IF;

  IF TG_OP = 'UPDATE'
     AND NEW.status = 'assigned'
     AND NEW.estimated_arrival_at IS DISTINCT FROM OLD.estimated_arrival_at
     AND NEW.estimated_arrival_at IS NOT NULL THEN
    INSERT INTO public.notifications (user_id, type, title, body, link)
    VALUES (
      NEW.customer_id,
      'job_eta_updated',
      'موعد وصول الفني',
      'موعد الوصول التقديري: ' ||
        to_char(NEW.estimated_arrival_at AT TIME ZONE 'Africa/Cairo', 'DD/MM/YYYY HH24:MI'),
      '/customer'
    );
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.notify_customer_on_job_updates() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS notify_customer_on_job_updates_trigger ON public.jobs;
CREATE TRIGGER notify_customer_on_job_updates_trigger
AFTER UPDATE ON public.jobs
FOR EACH ROW
EXECUTE FUNCTION public.notify_customer_on_job_updates();

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'job_status_history'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.job_status_history;
  END IF;
END
$$;
