CREATE OR REPLACE FUNCTION public.notify_technicians_on_new_job()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.status <> 'open' OR NULLIF(NEW.specialty, '') IS NULL THEN
    RETURN NEW;
  END IF;

  INSERT INTO public.notifications (user_id, type, title, body, link)
  SELECT
    p.id,
    'new_matching_job',
    'طلب خدمة جديد',
    'طلب جديد في تخصصك: ' || NEW.title,
    '/technician'
  FROM public.profiles p
  WHERE p.status = 'active'::public.tech_status
    AND COALESCE(p.notifications_enabled, false)
    AND (
      p.specialty = NEW.specialty
      OR NEW.specialty = ANY(COALESCE(p.specialties, ARRAY[]::text[]))
    )
    AND public.has_role(p.id, 'technician'::public.app_role);

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.notify_technicians_on_new_job() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.notify_customer_on_new_offer()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _job_title text;
  _technician_name text;
BEGIN
  IF NEW.status <> 'pending' THEN
    RETURN NEW;
  END IF;

  SELECT title INTO _job_title
  FROM public.jobs
  WHERE id = NEW.job_id;

  SELECT full_name INTO _technician_name
  FROM public.profiles
  WHERE id = NEW.technician_id;

  INSERT INTO public.notifications (user_id, type, title, body, link)
  VALUES (
    NEW.customer_id,
    'new_offer',
    'عرض جديد على طلبك',
    COALESCE(_technician_name, 'فني') || ' أرسل عرضاً على: ' || COALESCE(_job_title, ''),
    '/chat/' || NEW.job_id || '/' || NEW.technician_id
  );

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.notify_customer_on_new_offer() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.notify_offer_negotiation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _recipient_id uuid;
  _job_title text;
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status
     OR (NEW.price IS NOT DISTINCT FROM OLD.price
         AND NEW.message IS NOT DISTINCT FROM OLD.message) THEN
    RETURN NEW;
  END IF;

  IF auth.uid() = NEW.technician_id THEN
    _recipient_id := NEW.customer_id;
  ELSIF auth.uid() = NEW.customer_id THEN
    _recipient_id := NEW.technician_id;
  ELSE
    RETURN NEW;
  END IF;

  SELECT title INTO _job_title
  FROM public.jobs
  WHERE id = NEW.job_id;

  INSERT INTO public.notifications (user_id, type, title, body, link)
  VALUES (
    _recipient_id,
    'offer_updated',
    'تم تحديث عرض الخدمة',
    'تم تحديث السعر أو تفاصيل العرض على: ' || COALESCE(_job_title, ''),
    '/chat/' || NEW.job_id || '/' || auth.uid()
  );

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.notify_offer_negotiation() FROM PUBLIC, anon, authenticated;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgrelid = 'public.jobs'::regclass
      AND tgname = 'notify_technicians_on_new_job_trg'
      AND NOT tgisinternal
  ) THEN
    EXECUTE 'CREATE TRIGGER notify_technicians_on_new_job_trg
      AFTER INSERT ON public.jobs
      FOR EACH ROW EXECUTE FUNCTION public.notify_technicians_on_new_job()';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgrelid = 'public.offers'::regclass
      AND tgname = 'notify_customer_on_new_offer_trg'
      AND NOT tgisinternal
  ) THEN
    EXECUTE 'CREATE TRIGGER notify_customer_on_new_offer_trg
      AFTER INSERT ON public.offers
      FOR EACH ROW EXECUTE FUNCTION public.notify_customer_on_new_offer()';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgrelid = 'public.offers'::regclass
      AND tgname = 'notify_offer_negotiation_trg'
      AND NOT tgisinternal
  ) THEN
    EXECUTE 'CREATE TRIGGER notify_offer_negotiation_trg
      AFTER UPDATE OF price, message ON public.offers
      FOR EACH ROW EXECUTE FUNCTION public.notify_offer_negotiation()';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgrelid = 'public.profiles'::regclass
      AND tgname = 'notify_on_tech_status_trg'
      AND NOT tgisinternal
  ) THEN
    EXECUTE 'CREATE TRIGGER notify_on_tech_status_trg
      AFTER UPDATE ON public.profiles
      FOR EACH ROW EXECUTE FUNCTION public.notify_on_tech_status()';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgrelid = 'public.offers'::regclass
      AND tgname = 'trg_notify_on_offer_status'
      AND NOT tgisinternal
  ) THEN
    EXECUTE 'CREATE TRIGGER trg_notify_on_offer_status
      AFTER UPDATE ON public.offers
      FOR EACH ROW EXECUTE FUNCTION public.notify_on_offer_status()';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgrelid = 'public.messages'::regclass
      AND tgname = 'trg_notify_on_new_message'
      AND NOT tgisinternal
  ) THEN
    EXECUTE 'CREATE TRIGGER trg_notify_on_new_message
      AFTER INSERT ON public.messages
      FOR EACH ROW EXECUTE FUNCTION public.notify_on_new_message()';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgrelid = 'public.jobs'::regclass
      AND tgname = 'notify_customer_on_job_updates_trigger'
      AND NOT tgisinternal
  ) THEN
    EXECUTE 'CREATE TRIGGER notify_customer_on_job_updates_trigger
      AFTER UPDATE ON public.jobs
      FOR EACH ROW EXECUTE FUNCTION public.notify_customer_on_job_updates()';
  END IF;
END;
$$;
