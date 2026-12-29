-- Engezny database bootstrap for a new, empty Supabase project.
-- Run once in the Supabase SQL Editor. Edge Functions must be deployed separately.

DO $$ BEGIN
  CREATE TYPE public.app_role AS ENUM ('admin', 'customer', 'technician');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.tech_status AS ENUM ('pending', 'active', 'blocked');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text,
  phone text,
  email text,
  specialty text,
  specialties text[] NOT NULL DEFAULT '{}',
  city text,
  status public.tech_status NOT NULL DEFAULT 'pending',
  email_verified boolean NOT NULL DEFAULT false,
  age integer,
  experience_years integer,
  profession text,
  id_photo_path text,
  id_card_front_path text,
  id_card_back_path text,
  avg_rating numeric(3,2) NOT NULL DEFAULT 0,
  ratings_count integer NOT NULL DEFAULT 0,
  avg_customer_rating numeric NOT NULL DEFAULT 0,
  customer_ratings_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);

CREATE TABLE IF NOT EXISTS public.otp_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  code text NOT NULL,
  expires_at timestamptz NOT NULL,
  consumed boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  technician_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  title text NOT NULL,
  description text NOT NULL,
  specialty text NOT NULL,
  city text,
  budget numeric,
  status text NOT NULL DEFAULT 'open',
  price numeric,
  commission_paid boolean NOT NULL DEFAULT false,
  address text,
  schedule_pref text,
  photo_url text,
  dispute_reason text,
  estimated_arrival_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.ratings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id uuid NOT NULL REFERENCES public.jobs(id) ON DELETE CASCADE,
  customer_id uuid NOT NULL,
  technician_id uuid NOT NULL,
  stars integer NOT NULL CHECK (stars BETWEEN 1 AND 5),
  comment text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (job_id, customer_id)
);

CREATE TABLE IF NOT EXISTS public.complaints (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  name text,
  phone text NOT NULL,
  message text NOT NULL,
  user_role text,
  status text NOT NULL DEFAULT 'open',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.missing_searches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  query text NOT NULL,
  normalized text NOT NULL,
  user_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.offers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id uuid NOT NULL REFERENCES public.jobs(id) ON DELETE CASCADE,
  technician_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  customer_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  price numeric NOT NULL CHECK (price > 0),
  message text,
  status text NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id uuid NOT NULL REFERENCES public.jobs(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  receiver_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  body text NOT NULL CHECK (length(trim(body)) > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.customer_ratings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id uuid NOT NULL REFERENCES public.jobs(id) ON DELETE CASCADE,
  technician_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  customer_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  stars integer NOT NULL CHECK (stars BETWEEN 1 AND 5),
  comment text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (job_id, technician_id)
);

CREATE TABLE IF NOT EXISTS public.admin_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id uuid NOT NULL REFERENCES auth.users(id),
  action text NOT NULL,
  target_user_id uuid,
  target_job_id uuid,
  details jsonb DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  type text NOT NULL,
  title text NOT NULL,
  body text,
  link text,
  read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.service_categories (
  id text PRIMARY KEY,
  name text NOT NULL,
  icon text,
  commission_rate numeric NOT NULL DEFAULT 0.10
    CHECK (commission_rate >= 0 AND commission_rate <= 1),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  message text NOT NULL,
  active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.job_status_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id uuid NOT NULL REFERENCES public.jobs(id) ON DELETE CASCADE,
  previous_status text,
  status text NOT NULL,
  changed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  changed_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_jobs_specialty_status ON public.jobs (specialty, status);
CREATE INDEX IF NOT EXISTS idx_profiles_specialties ON public.profiles USING GIN (specialties);
CREATE UNIQUE INDEX IF NOT EXISTS idx_profiles_phone_unique
  ON public.profiles (phone) WHERE phone IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_otp_codes_email_code ON public.otp_codes (email, code);
CREATE INDEX IF NOT EXISTS idx_offers_job ON public.offers (job_id);
CREATE INDEX IF NOT EXISTS idx_offers_tech ON public.offers (technician_id);
CREATE INDEX IF NOT EXISTS idx_messages_job_created ON public.messages (job_id, created_at);
CREATE INDEX IF NOT EXISTS idx_admin_logs_created ON public.admin_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_user_created
  ON public.notifications (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_missing_searches_normalized
  ON public.missing_searches (normalized);
CREATE INDEX IF NOT EXISTS idx_missing_searches_created
  ON public.missing_searches (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_job_status_history_job_changed
  ON public.job_status_history (job_id, changed_at);

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT EXISTS (
  SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role
) $$;

CREATE OR REPLACE FUNCTION public.get_user_role(_user_id uuid)
RETURNS public.app_role LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT role FROM public.user_roles WHERE user_id = _user_id LIMIT 1 $$;

CREATE OR REPLACE FUNCTION public.is_admin(_uid uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT public.has_role(_uid, 'admin'::public.app_role) $$;

CREATE OR REPLACE FUNCTION public.is_technician(_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT public.has_role(_id, 'technician'::public.app_role) $$;

CREATE OR REPLACE FUNCTION public.guard_profile_status_change()
RETURNS trigger LANGUAGE plpgsql SET search_path = public
AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status
     AND NOT public.is_admin(auth.uid()) THEN
    RAISE EXCEPTION 'Only an admin can change technician status'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$ BEGIN NEW.updated_at = now(); RETURN NEW; END $$;

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  _role public.app_role;
  _specs text[];
  _age integer;
  _experience integer;
BEGIN
  _role := CASE WHEN NEW.raw_user_meta_data->>'role' = 'technician'
    THEN 'technician'::public.app_role ELSE 'customer'::public.app_role END;

  IF jsonb_typeof(NEW.raw_user_meta_data->'specialties') = 'array' THEN
    SELECT COALESCE(array_agg(value), '{}'::text[]) INTO _specs
      FROM jsonb_array_elements_text(NEW.raw_user_meta_data->'specialties') AS item(value);
  ELSIF NULLIF(NEW.raw_user_meta_data->>'specialty', '') IS NOT NULL THEN
    _specs := ARRAY[NEW.raw_user_meta_data->>'specialty'];
  ELSE
    _specs := '{}'::text[];
  END IF;

  IF NULLIF(NEW.raw_user_meta_data->>'age', '') ~ '^[0-9]{1,3}$' THEN
    _age := (NEW.raw_user_meta_data->>'age')::integer;
  END IF;
  IF NULLIF(NEW.raw_user_meta_data->>'experience_years', '') ~ '^[0-9]{1,3}$' THEN
    _experience := (NEW.raw_user_meta_data->>'experience_years')::integer;
  END IF;

  INSERT INTO public.profiles (
    id, email, full_name, phone, city, specialty, specialties, status,
    age, experience_years, profession
  ) VALUES (
    NEW.id,
    COALESCE(NULLIF(NEW.raw_user_meta_data->>'contact_email', ''), NEW.email),
    NULLIF(NEW.raw_user_meta_data->>'full_name', ''),
    NULLIF(NEW.raw_user_meta_data->>'phone', ''),
    NULLIF(NEW.raw_user_meta_data->>'city', ''),
    COALESCE(NULLIF(NEW.raw_user_meta_data->>'specialty', ''), _specs[1]),
    COALESCE(_specs, '{}'::text[]),
    CASE WHEN _role = 'technician' THEN 'pending'::public.tech_status
         ELSE 'active'::public.tech_status END,
    _age, _experience, NULLIF(NEW.raw_user_meta_data->>'profession', '')
  ) ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.user_roles (user_id, role)
    VALUES (NEW.id, _role) ON CONFLICT (user_id, role) DO NOTHING;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.phone_exists(_phone text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT EXISTS (SELECT 1 FROM public.profiles WHERE phone = _phone) $$;

CREATE OR REPLACE FUNCTION public.get_my_profile()
RETURNS public.profiles LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT * FROM public.profiles WHERE id = auth.uid() $$;

CREATE OR REPLACE FUNCTION public.get_job_contact_phone(_job_id uuid)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT p.phone
  FROM public.jobs j JOIN public.profiles p ON p.id = j.customer_id
  WHERE j.id = _job_id AND j.technician_id = auth.uid()
    AND j.status IN ('assigned', 'completed')
$$;

CREATE OR REPLACE FUNCTION public.list_public_technicians()
RETURNS TABLE (
  id uuid, full_name text, city text, specialty text, specialties text[],
  avg_rating numeric, ratings_count integer, status public.tech_status,
  created_at timestamptz
) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT p.id, p.full_name, p.city, p.specialty, p.specialties,
         p.avg_rating, p.ratings_count, p.status, p.created_at
  FROM public.profiles p
  WHERE public.has_role(p.id, 'technician'::public.app_role)
$$;

CREATE OR REPLACE FUNCTION public.get_tech_completed_count(_tech uuid)
RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT count(*)::integer FROM public.jobs
      WHERE technician_id = _tech AND status = 'completed' $$;

CREATE OR REPLACE FUNCTION public.can_read_related_profile(_profile_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM public.jobs j
    WHERE (j.customer_id = auth.uid() AND j.technician_id = _profile_id)
       OR (j.technician_id = auth.uid() AND j.customer_id = _profile_id))
    OR EXISTS (SELECT 1 FROM public.offers o
      WHERE (o.customer_id = auth.uid() AND o.technician_id = _profile_id)
         OR (o.technician_id = auth.uid() AND o.customer_id = _profile_id))
$$;

CREATE OR REPLACE FUNCTION public.recalc_tech_rating()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE _tid uuid := COALESCE(NEW.technician_id, OLD.technician_id);
BEGIN
  UPDATE public.profiles SET
    avg_rating = COALESCE((SELECT round(avg(stars)::numeric, 2)
      FROM public.ratings WHERE technician_id = _tid), 0),
    ratings_count = (SELECT count(*)::integer
      FROM public.ratings WHERE technician_id = _tid)
  WHERE id = _tid;
  RETURN NULL;
END $$;

CREATE OR REPLACE FUNCTION public.recalc_customer_rating()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE _cid uuid := COALESCE(NEW.customer_id, OLD.customer_id);
BEGIN
  UPDATE public.profiles SET
    avg_customer_rating = COALESCE((SELECT round(avg(stars)::numeric, 2)
      FROM public.customer_ratings WHERE customer_id = _cid), 0),
    customer_ratings_count = (SELECT count(*)::integer
      FROM public.customer_ratings WHERE customer_id = _cid)
  WHERE id = _cid;
  RETURN NULL;
END $$;

CREATE OR REPLACE FUNCTION public.record_job_status_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.job_status_history (job_id, status, changed_by)
      VALUES (NEW.id, NEW.status, auth.uid());
  ELSIF NEW.status IS DISTINCT FROM OLD.status THEN
    INSERT INTO public.job_status_history (job_id, previous_status, status, changed_by)
      VALUES (NEW.id, OLD.status, NEW.status, auth.uid());
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.set_job_eta(
  _job_id uuid, _estimated_arrival_at timestamptz
)
RETURNS timestamptz LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE _user_id uuid := auth.uid();
BEGIN
  IF _user_id IS NULL OR NOT public.has_role(_user_id, 'technician'::public.app_role) THEN
    RAISE EXCEPTION 'Only the assigned technician can set the arrival estimate'
      USING ERRCODE = '42501';
  END IF;
  IF _estimated_arrival_at IS NULL OR _estimated_arrival_at <= now()
     OR _estimated_arrival_at > now() + interval '12 hours' THEN
    RAISE EXCEPTION 'Arrival estimate must be within the next 12 hours'
      USING ERRCODE = '22023';
  END IF;
  UPDATE public.jobs SET estimated_arrival_at = _estimated_arrival_at
    WHERE id = _job_id AND technician_id = _user_id AND status = 'assigned';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Job is not assigned to this technician or is no longer awaiting arrival'
      USING ERRCODE = '42501';
  END IF;
  RETURN _estimated_arrival_at;
END $$;

CREATE OR REPLACE FUNCTION public.guard_job_update()
RETURNS trigger LANGUAGE plpgsql SET search_path = public
AS $$
BEGIN
  IF current_user IN ('postgres', 'service_role')
     OR COALESCE(auth.role(), '') = 'service_role'
     OR public.is_admin(auth.uid()) THEN
    RETURN NEW;
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.customer_id IS DISTINCT FROM OLD.customer_id
     OR NEW.title IS DISTINCT FROM OLD.title
     OR NEW.description IS DISTINCT FROM OLD.description
     OR NEW.specialty IS DISTINCT FROM OLD.specialty
     OR NEW.city IS DISTINCT FROM OLD.city
     OR NEW.budget IS DISTINCT FROM OLD.budget
     OR NEW.address IS DISTINCT FROM OLD.address
     OR NEW.schedule_pref IS DISTINCT FROM OLD.schedule_pref
     OR NEW.photo_url IS DISTINCT FROM OLD.photo_url
     OR NEW.created_at IS DISTINCT FROM OLD.created_at
     OR NEW.commission_paid IS DISTINCT FROM OLD.commission_paid THEN
    RAISE EXCEPTION 'This job field cannot be changed by this account'
      USING ERRCODE = '42501';
  END IF;

  IF OLD.customer_id = auth.uid()
     AND public.has_role(auth.uid(), 'customer'::public.app_role) THEN
    IF OLD.status = 'open' AND NEW.status = 'assigned'
       AND NEW.technician_id IS NOT NULL
       AND NEW.estimated_arrival_at IS NOT DISTINCT FROM OLD.estimated_arrival_at
       AND NEW.dispute_reason IS NOT DISTINCT FROM OLD.dispute_reason
       AND EXISTS (
         SELECT 1 FROM public.offers o
         WHERE o.job_id = OLD.id AND o.customer_id = auth.uid()
           AND o.technician_id = NEW.technician_id
           AND o.status = 'pending' AND o.price = NEW.price
       ) THEN
      RETURN NEW;
    END IF;
    IF NEW.status IS NOT DISTINCT FROM OLD.status
       AND NEW.technician_id IS NOT DISTINCT FROM OLD.technician_id
       AND NEW.price IS NOT DISTINCT FROM OLD.price
       AND NEW.estimated_arrival_at IS NOT DISTINCT FROM OLD.estimated_arrival_at
       AND NEW.dispute_reason IS DISTINCT FROM OLD.dispute_reason THEN
      RETURN NEW;
    END IF;
    IF OLD.status = 'pending_confirmation' AND NEW.status = 'completed'
       AND NEW.technician_id IS NOT DISTINCT FROM OLD.technician_id
       AND NEW.price IS NOT DISTINCT FROM OLD.price
       AND NEW.estimated_arrival_at IS NOT DISTINCT FROM OLD.estimated_arrival_at
       AND NEW.dispute_reason IS NOT DISTINCT FROM OLD.dispute_reason THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'This customer action is not allowed for the current job status'
      USING ERRCODE = '42501';
  END IF;

  IF OLD.technician_id = auth.uid()
     AND public.has_role(auth.uid(), 'technician'::public.app_role) THEN
    IF NEW.technician_id IS DISTINCT FROM OLD.technician_id
       OR NEW.dispute_reason IS DISTINCT FROM OLD.dispute_reason
       OR NEW.estimated_arrival_at IS DISTINCT FROM OLD.estimated_arrival_at THEN
      RAISE EXCEPTION 'This technician action is not allowed'
        USING ERRCODE = '42501';
    END IF;
    IF OLD.status = 'assigned' AND NEW.status = 'assigned'
       AND NEW.price IS NOT DISTINCT FROM OLD.price
       AND NEW.estimated_arrival_at IS NOT DISTINCT FROM OLD.estimated_arrival_at THEN
      RETURN NEW;
    END IF;
    IF (OLD.status = 'assigned' AND NEW.status IN ('in_progress', 'pending_confirmation'))
       OR (OLD.status = 'in_progress' AND NEW.status = 'completed') THEN
      IF NEW.status = 'in_progress'
         AND NEW.price IS DISTINCT FROM OLD.price THEN
        RAISE EXCEPTION 'Price can only be updated when submitting completion'
          USING ERRCODE = '42501';
      END IF;
      IF NEW.price IS NOT NULL AND NEW.price <= 0 THEN
        RAISE EXCEPTION 'Job price must be greater than zero'
          USING ERRCODE = '22023';
      END IF;
      IF NEW.status IN ('pending_confirmation', 'completed')
         AND NEW.price IS NULL THEN
        RAISE EXCEPTION 'A final job price is required'
          USING ERRCODE = '22023';
      END IF;
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'This technician action is not allowed for the current job status'
      USING ERRCODE = '42501';
  END IF;

  RAISE EXCEPTION 'This job action is not allowed'
    USING ERRCODE = '42501';
END $$;

CREATE OR REPLACE FUNCTION public.notify_on_job_completed()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE _admin_id uuid;
BEGIN
  IF NEW.status = 'completed' AND OLD.status IS DISTINCT FROM 'completed' THEN
    FOR _admin_id IN SELECT user_id FROM public.user_roles
      WHERE role = 'admin'::public.app_role
    LOOP
      INSERT INTO public.notifications (user_id, type, title, body, link)
        VALUES (_admin_id, 'job_completed', 'طلب اكتمل',
          'تم إنهاء الطلب: ' || NEW.title, '/admin');
    END LOOP;
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.notify_on_tech_status()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status
     AND public.has_role(NEW.id, 'technician'::public.app_role) THEN
    IF NEW.status = 'active'::public.tech_status THEN
      INSERT INTO public.notifications (user_id, type, title, body, link)
        VALUES (NEW.id, 'tech_approved', 'تم تفعيل حسابك',
          'تمت الموافقة على حسابك كفني، تقدر تستقبل الطلبات.', '/technician');
    ELSIF NEW.status = 'blocked'::public.tech_status THEN
      INSERT INTO public.notifications (user_id, type, title, body, link)
        VALUES (NEW.id, 'tech_blocked', 'تم إيقاف حسابك',
          'تم إيقاف حسابك. تواصل مع الإدارة للمزيد من التفاصيل.', '/account');
    END IF;
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.notify_on_new_rating()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  INSERT INTO public.notifications (user_id, type, title, body, link)
    VALUES (NEW.technician_id, 'new_rating', 'تقييم جديد',
      'استلمت تقييم ' || NEW.stars || ' نجوم من عميل.', '/technician');
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.notify_on_offer_status()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE _job_title text;
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    SELECT title INTO _job_title FROM public.jobs WHERE id = NEW.job_id;
    IF NEW.status IN ('accepted', 'rejected') THEN
      INSERT INTO public.notifications (user_id, type, title, body, link)
      VALUES (NEW.technician_id,
        CASE WHEN NEW.status = 'accepted' THEN 'offer_accepted' ELSE 'offer_rejected' END,
        CASE WHEN NEW.status = 'accepted' THEN 'تم قبول عرضك' ELSE 'لم يتم اختيار عرضك' END,
        'عرضك على طلب: ' || COALESCE(_job_title, ''),
        CASE WHEN NEW.status = 'accepted' THEN '/chat/' || NEW.job_id || '/' || NEW.customer_id
             ELSE '/technician' END);
    END IF;
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.notify_on_new_message()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE _sender_name text;
BEGIN
  SELECT full_name INTO _sender_name FROM public.profiles WHERE id = NEW.sender_id;
  INSERT INTO public.notifications (user_id, type, title, body, link)
    VALUES (NEW.receiver_id, 'new_message', 'رسالة جديدة',
      COALESCE(_sender_name, 'مستخدم') || ': ' || left(NEW.body, 80),
      '/chat/' || NEW.job_id || '/' || NEW.sender_id);
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.notify_customer_on_job_updates()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    IF NEW.status IN ('assigned', 'in_progress', 'completed') THEN
      INSERT INTO public.notifications (user_id, type, title, body, link)
      VALUES (NEW.customer_id, 'job_' || NEW.status, 'تحديث على طلبك',
        'تم تحديث حالة طلبك: ' || NEW.title, '/customer');
    END IF;
  END IF;
  IF NEW.status = 'assigned'
     AND NEW.estimated_arrival_at IS DISTINCT FROM OLD.estimated_arrival_at
     AND NEW.estimated_arrival_at IS NOT NULL THEN
    INSERT INTO public.notifications (user_id, type, title, body, link)
    VALUES (NEW.customer_id, 'job_eta_updated', 'موعد وصول الفني',
      'موعد الوصول التقديري: ' ||
        to_char(NEW.estimated_arrival_at AT TIME ZONE 'Africa/Cairo', 'DD/MM/YYYY HH24:MI'),
      '/customer');
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER profiles_touch BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER profiles_guard_status BEFORE UPDATE OF status ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.guard_profile_status_change();
CREATE TRIGGER jobs_touch BEFORE UPDATE ON public.jobs
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER jobs_guard_update BEFORE UPDATE ON public.jobs
  FOR EACH ROW EXECUTE FUNCTION public.guard_job_update();
CREATE TRIGGER service_categories_touch BEFORE UPDATE ON public.service_categories
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER offers_touch BEFORE UPDATE ON public.offers
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER ratings_recalc AFTER INSERT OR UPDATE OR DELETE ON public.ratings
  FOR EACH ROW EXECUTE FUNCTION public.recalc_tech_rating();
CREATE TRIGGER customer_ratings_recalc
  AFTER INSERT OR UPDATE OR DELETE ON public.customer_ratings
  FOR EACH ROW EXECUTE FUNCTION public.recalc_customer_rating();
CREATE TRIGGER notify_job_completed AFTER UPDATE OF status ON public.jobs
  FOR EACH ROW EXECUTE FUNCTION public.notify_on_job_completed();
CREATE TRIGGER notify_tech_status AFTER UPDATE OF status ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.notify_on_tech_status();
CREATE TRIGGER notify_new_rating AFTER INSERT ON public.ratings
  FOR EACH ROW EXECUTE FUNCTION public.notify_on_new_rating();
CREATE TRIGGER notify_offer_status AFTER UPDATE OF status ON public.offers
  FOR EACH ROW EXECUTE FUNCTION public.notify_on_offer_status();
CREATE TRIGGER notify_new_message AFTER INSERT ON public.messages
  FOR EACH ROW EXECUTE FUNCTION public.notify_on_new_message();
CREATE TRIGGER record_job_status AFTER INSERT OR UPDATE OF status ON public.jobs
  FOR EACH ROW EXECUTE FUNCTION public.record_job_status_change();
CREATE TRIGGER notify_customer_job_updates AFTER UPDATE ON public.jobs
  FOR EACH ROW EXECUTE FUNCTION public.notify_customer_on_job_updates();

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.otp_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ratings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.complaints ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.missing_searches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.offers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_ratings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.service_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.job_status_history ENABLE ROW LEVEL SECURITY;

CREATE POLICY profiles_self ON public.profiles FOR ALL TO authenticated
  USING (auth.uid() = id) WITH CHECK (auth.uid() = id);
CREATE POLICY profiles_admin_select ON public.profiles FOR SELECT TO authenticated
  USING (public.is_admin(auth.uid()));
CREATE POLICY profiles_admin_update ON public.profiles FOR UPDATE TO authenticated
  USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));
CREATE POLICY profiles_select_job_offer_participants ON public.profiles
  FOR SELECT TO authenticated USING (public.can_read_related_profile(id));

CREATE POLICY user_roles_self_select ON public.user_roles FOR SELECT TO authenticated
  USING (auth.uid() = user_id);
CREATE POLICY user_roles_admin_select ON public.user_roles FOR SELECT TO authenticated
  USING (public.is_admin(auth.uid()));

CREATE POLICY jobs_customer_select ON public.jobs FOR SELECT TO authenticated
  USING (customer_id = auth.uid());
CREATE POLICY jobs_assigned_tech_select ON public.jobs FOR SELECT TO authenticated
  USING (technician_id = auth.uid());
CREATE POLICY jobs_active_tech_open_select ON public.jobs FOR SELECT TO authenticated
  USING (status = 'open' AND public.has_role(auth.uid(), 'technician'::public.app_role)
    AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid()
      AND p.status = 'active' AND (jobs.specialty = ANY(p.specialties)
        OR jobs.specialty = p.specialty)));
CREATE POLICY jobs_admin_select ON public.jobs FOR SELECT TO authenticated
  USING (public.is_admin(auth.uid()));
CREATE POLICY jobs_customer_insert ON public.jobs FOR INSERT TO authenticated
  WITH CHECK (customer_id = auth.uid()
    AND public.has_role(auth.uid(), 'customer'::public.app_role));

CREATE OR REPLACE FUNCTION public.enforce_job_update_policy()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  _user_id uuid := auth.uid();
BEGIN
  IF _user_id IS NULL OR auth.role() = 'service_role' OR public.is_admin(_user_id) THEN
    RETURN NEW;
  END IF;

  IF public.has_role(_user_id, 'technician'::public.app_role) THEN
    IF OLD.technician_id IS DISTINCT FROM _user_id
       OR NEW.technician_id IS DISTINCT FROM _user_id
       OR (to_jsonb(NEW) - ARRAY['status', 'price', 'estimated_arrival_at', 'updated_at'])
          IS DISTINCT FROM
          (to_jsonb(OLD) - ARRAY['status', 'price', 'estimated_arrival_at', 'updated_at']) THEN
      RAISE EXCEPTION 'Technicians may only update their assigned job workflow'
        USING ERRCODE = '42501';
    END IF;

    IF (OLD.status = 'assigned'
        AND NEW.status IN ('assigned', 'in_progress', 'pending_confirmation'))
       OR (OLD.status = 'in_progress'
           AND NEW.status IN ('in_progress', 'pending_confirmation', 'completed'))
       OR (OLD.status = 'pending_confirmation' AND NEW.status = 'pending_confirmation')
       OR (OLD.status = 'completed' AND NEW.status = 'completed') THEN
      IF NEW.estimated_arrival_at IS DISTINCT FROM OLD.estimated_arrival_at
         AND (OLD.status <> 'assigned' OR NEW.status <> 'assigned') THEN
        RAISE EXCEPTION 'Arrival estimates can only be updated for assigned jobs'
          USING ERRCODE = '42501';
      END IF;

      IF NEW.price IS DISTINCT FROM OLD.price
         AND (
           NEW.price IS NULL
           OR NEW.price <= 0
           OR OLD.status NOT IN ('assigned', 'in_progress')
           OR NEW.status NOT IN ('pending_confirmation', 'completed')
         ) THEN
        RAISE EXCEPTION 'Job price may only be set when submitting completion'
          USING ERRCODE = '42501';
      END IF;

      RETURN NEW;
    END IF;

    RAISE EXCEPTION 'Invalid technician job status transition'
      USING ERRCODE = '42501';
  END IF;

  IF public.has_role(_user_id, 'customer'::public.app_role) THEN
    IF OLD.customer_id IS DISTINCT FROM _user_id
       OR NEW.customer_id IS DISTINCT FROM OLD.customer_id
       OR (to_jsonb(NEW) - ARRAY['status', 'technician_id', 'price', 'updated_at'])
          IS DISTINCT FROM
          (to_jsonb(OLD) - ARRAY['status', 'technician_id', 'price', 'updated_at']) THEN
      RAISE EXCEPTION 'Customers may only accept an offer on their own open job'
        USING ERRCODE = '42501';
    END IF;

    IF OLD.status = 'open'
       AND OLD.technician_id IS NULL
       AND NEW.status = 'assigned'
       AND NEW.technician_id IS NOT NULL
       AND NEW.price > 0
       AND EXISTS (
         SELECT 1
         FROM public.offers o
         WHERE o.job_id = OLD.id
           AND o.customer_id = _user_id
           AND o.technician_id = NEW.technician_id
           AND o.price = NEW.price
           AND o.status = 'pending'
       ) THEN
      RETURN NEW;
    END IF;

    RAISE EXCEPTION 'Customer job update does not match an available offer'
      USING ERRCODE = '42501';
  END IF;

  RAISE EXCEPTION 'Not authorized to update this job'
    USING ERRCODE = '42501';
END;
$$;
REVOKE ALL ON FUNCTION public.enforce_job_update_policy() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS enforce_job_update_policy_trigger ON public.jobs;
CREATE TRIGGER enforce_job_update_policy_trigger
  BEFORE UPDATE ON public.jobs
  FOR EACH ROW EXECUTE FUNCTION public.enforce_job_update_policy();

CREATE POLICY jobs_customer_update ON public.jobs FOR UPDATE TO authenticated
  USING (customer_id = auth.uid()) WITH CHECK (customer_id = auth.uid());
CREATE POLICY jobs_tech_update ON public.jobs FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'technician'::public.app_role)
    AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid()
      AND p.status = 'active')
    AND technician_id = auth.uid()
    AND status IN ('assigned', 'in_progress', 'pending_confirmation', 'completed'))
  WITH CHECK (public.has_role(auth.uid(), 'technician'::public.app_role)
    AND technician_id = auth.uid()
    AND status IN ('assigned', 'in_progress', 'pending_confirmation', 'completed'));
CREATE POLICY jobs_admin_update ON public.jobs FOR UPDATE TO authenticated
  USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));

CREATE POLICY ratings_select_all ON public.ratings FOR SELECT USING (true);
CREATE POLICY ratings_insert_customer ON public.ratings FOR INSERT TO authenticated
  WITH CHECK (customer_id = auth.uid() AND EXISTS (
    SELECT 1 FROM public.jobs j WHERE j.id = ratings.job_id
      AND j.customer_id = auth.uid() AND j.technician_id = ratings.technician_id
      AND j.status = 'completed'));
CREATE POLICY ratings_admin_update ON public.ratings FOR UPDATE TO authenticated
  USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));

CREATE POLICY customer_ratings_select_all ON public.customer_ratings FOR SELECT USING (true);
CREATE POLICY customer_ratings_insert_tech ON public.customer_ratings
  FOR INSERT TO authenticated WITH CHECK (technician_id = auth.uid() AND EXISTS (
    SELECT 1 FROM public.jobs j WHERE j.id = customer_ratings.job_id
      AND j.technician_id = auth.uid() AND j.customer_id = customer_ratings.customer_id
      AND j.status = 'completed'));

CREATE POLICY complaints_insert_own ON public.complaints FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());
CREATE POLICY complaints_select_own ON public.complaints FOR SELECT TO authenticated
  USING (user_id = auth.uid());
CREATE POLICY complaints_admin_select ON public.complaints FOR SELECT TO authenticated
  USING (public.is_admin(auth.uid()));
CREATE POLICY complaints_admin_update ON public.complaints FOR UPDATE TO authenticated
  USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));

CREATE POLICY missing_searches_insert_anyone ON public.missing_searches
  FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY missing_searches_admin_select ON public.missing_searches FOR SELECT TO authenticated
  USING (public.is_admin(auth.uid()));
CREATE POLICY missing_searches_admin_update ON public.missing_searches FOR UPDATE TO authenticated
  USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));
CREATE POLICY missing_searches_admin_delete ON public.missing_searches FOR DELETE TO authenticated
  USING (public.is_admin(auth.uid()));

CREATE POLICY offers_admin_all ON public.offers FOR ALL TO authenticated
  USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));
CREATE POLICY offers_select_participants ON public.offers FOR SELECT TO authenticated
  USING (auth.uid() = technician_id OR auth.uid() = customer_id);
CREATE POLICY offers_tech_insert ON public.offers FOR INSERT TO authenticated
  WITH CHECK (technician_id = auth.uid()
    AND public.has_role(auth.uid(), 'technician'::public.app_role)
    AND EXISTS (SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.status = 'active')
    AND EXISTS (SELECT 1 FROM public.jobs j
      WHERE j.id = offers.job_id AND j.status = 'open'
        AND j.customer_id = offers.customer_id));
CREATE POLICY offers_customer_update ON public.offers FOR UPDATE TO authenticated
  USING (customer_id = auth.uid()) WITH CHECK (customer_id = auth.uid());

CREATE POLICY messages_admin_select ON public.messages FOR SELECT TO authenticated
  USING (public.is_admin(auth.uid()));
CREATE POLICY messages_select_participants ON public.messages FOR SELECT TO authenticated
  USING (auth.uid() = sender_id OR auth.uid() = receiver_id);
CREATE POLICY messages_insert_participants ON public.messages FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = sender_id AND sender_id <> receiver_id AND EXISTS (
    SELECT 1 FROM public.offers o WHERE o.job_id = messages.job_id
      AND ((o.technician_id = auth.uid() AND o.customer_id = receiver_id)
        OR (o.customer_id = auth.uid() AND o.technician_id = receiver_id))));

CREATE POLICY admin_logs_admin_select ON public.admin_logs FOR SELECT TO authenticated
  USING (public.is_admin(auth.uid()));
CREATE POLICY admin_logs_admin_insert ON public.admin_logs FOR INSERT TO authenticated
  WITH CHECK (public.is_admin(auth.uid()) AND admin_id = auth.uid());

CREATE POLICY notifications_select_own ON public.notifications FOR SELECT TO authenticated
  USING (auth.uid() = user_id);
CREATE POLICY notifications_update_own ON public.notifications FOR UPDATE TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY notifications_admin_select ON public.notifications FOR SELECT TO authenticated
  USING (public.is_admin(auth.uid()));
CREATE POLICY notifications_admin_insert ON public.notifications FOR INSERT TO authenticated
  WITH CHECK (public.is_admin(auth.uid()));

CREATE POLICY service_categories_read_all ON public.service_categories
  FOR SELECT USING (true);
CREATE POLICY service_categories_admin_insert ON public.service_categories
  FOR INSERT TO authenticated WITH CHECK (public.is_admin(auth.uid()));
CREATE POLICY service_categories_admin_update ON public.service_categories
  FOR UPDATE TO authenticated USING (public.is_admin(auth.uid()))
  WITH CHECK (public.is_admin(auth.uid()));
CREATE POLICY service_categories_admin_delete ON public.service_categories
  FOR DELETE TO authenticated USING (public.is_admin(auth.uid()));

CREATE POLICY announcements_read_all ON public.announcements FOR SELECT USING (true);
CREATE POLICY announcements_admin_insert ON public.announcements FOR INSERT TO authenticated
  WITH CHECK (public.is_admin(auth.uid()));
CREATE POLICY announcements_admin_update ON public.announcements FOR UPDATE TO authenticated
  USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));
CREATE POLICY announcements_admin_delete ON public.announcements FOR DELETE TO authenticated
  USING (public.is_admin(auth.uid()));

CREATE POLICY job_status_history_select_participants ON public.job_status_history
  FOR SELECT TO authenticated USING (public.is_admin(auth.uid()) OR EXISTS (
    SELECT 1 FROM public.jobs j WHERE j.id = job_status_history.job_id
      AND (j.customer_id = auth.uid() OR j.technician_id = auth.uid())));

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT SELECT ON public.ratings, public.customer_ratings, public.service_categories,
  public.announcements TO anon;
GRANT INSERT ON public.jobs, public.ratings, public.complaints, public.missing_searches,
  public.offers, public.messages, public.customer_ratings, public.admin_logs,
  public.notifications, public.service_categories, public.announcements
  TO authenticated;
GRANT INSERT ON public.missing_searches TO anon;
GRANT UPDATE (full_name, phone, city, specialty, specialties, age, experience_years,
  profession, id_photo_path, id_card_front_path, id_card_back_path, status)
  ON public.profiles TO authenticated;
REVOKE UPDATE ON public.jobs FROM authenticated;
GRANT UPDATE (status, technician_id, updated_at, price, commission_paid, dispute_reason)
  ON public.jobs TO authenticated;
GRANT UPDATE (status) ON public.offers TO authenticated;
GRANT UPDATE (read) ON public.notifications TO authenticated;
GRANT UPDATE (status) ON public.complaints TO authenticated;
GRANT UPDATE ON public.ratings, public.service_categories, public.announcements
  TO authenticated;
GRANT UPDATE ON public.missing_searches TO authenticated;
GRANT DELETE ON public.missing_searches TO authenticated;
GRANT DELETE ON public.offers, public.service_categories, public.announcements
  TO authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO service_role;

REVOKE ALL ON public.otp_codes FROM anon, authenticated;
REVOKE ALL ON public.job_status_history FROM anon, authenticated;
GRANT SELECT ON public.job_status_history TO authenticated;
REVOKE ALL ON FUNCTION public.get_user_role(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_user_role(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.has_role(uuid, public.app_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated;
REVOKE ALL ON FUNCTION public.is_admin(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.is_technician(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_technician(uuid) TO anon, authenticated;
REVOKE ALL ON FUNCTION public.can_read_related_profile(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_read_related_profile(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.phone_exists(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.list_public_technicians() TO anon, authenticated;
REVOKE ALL ON FUNCTION public.get_my_profile() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_profile() TO authenticated;
REVOKE ALL ON FUNCTION public.get_job_contact_phone(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_job_contact_phone(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.get_tech_completed_count(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_tech_completed_count(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_job_eta(uuid, timestamptz) TO authenticated;
REVOKE ALL ON FUNCTION public.set_job_eta(uuid, timestamptz) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.guard_profile_status_change() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.guard_job_update() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.touch_updated_at() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.recalc_tech_rating() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.recalc_customer_rating() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.record_job_status_change() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.notify_on_job_completed() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.notify_on_tech_status() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.notify_on_new_rating() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.notify_on_offer_status() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.notify_on_new_message() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.notify_customer_on_job_updates() FROM PUBLIC, anon, authenticated;

INSERT INTO storage.buckets (id, name, public)
VALUES ('job-photos', 'job-photos', true), ('tech-ids', 'tech-ids', false)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY job_photos_public_read ON storage.objects FOR SELECT
  USING (bucket_id = 'job-photos');
CREATE POLICY job_photos_owner_insert ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'job-photos'
    AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY job_photos_owner_update ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'job-photos'
    AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY job_photos_owner_delete ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'job-photos'
    AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY tech_ids_owner_insert ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'tech-ids'
    AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY tech_ids_owner_select ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'tech-ids'
    AND ((storage.foldername(name))[1] = auth.uid()::text
      OR public.is_admin(auth.uid())));
CREATE POLICY tech_ids_owner_update ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'tech-ids'
    AND (storage.foldername(name))[1] = auth.uid()::text);

ALTER TABLE public.profiles REPLICA IDENTITY FULL;
ALTER TABLE public.user_roles REPLICA IDENTITY FULL;
ALTER TABLE public.offers REPLICA IDENTITY FULL;
ALTER TABLE public.messages REPLICA IDENTITY FULL;

ALTER PUBLICATION supabase_realtime ADD TABLE public.jobs;
ALTER PUBLICATION supabase_realtime ADD TABLE public.profiles;
ALTER PUBLICATION supabase_realtime ADD TABLE public.user_roles;
ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
ALTER PUBLICATION supabase_realtime ADD TABLE public.offers;
ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;
ALTER PUBLICATION supabase_realtime ADD TABLE public.job_status_history;

-- After creating the first admin user in Supabase Auth, run:
-- DELETE FROM public.user_roles
-- WHERE user_id = (SELECT id FROM auth.users WHERE email = '<admin-auth-email>');
-- INSERT INTO public.user_roles (user_id, role)
-- SELECT id, 'admin'::public.app_role FROM auth.users WHERE email = '<admin-auth-email>';

-- Security hardening: keep this block aligned with
-- 20261210000000_auth_security_hardening.sql.
CREATE OR REPLACE FUNCTION public.normalize_phone(_phone text)
RETURNS text LANGUAGE sql IMMUTABLE STRICT SET search_path = public
AS $$
  WITH digits AS (SELECT regexp_replace(_phone, '[^0-9]', '', 'g') AS value)
  SELECT CASE
    WHEN value ~ '^01[0-9]{9}$' THEN '+20' || substr(value, 2)
    WHEN value ~ '^201[0-9]{9}$' THEN '+' || value
    WHEN _phone ~ '^\+[1-9][0-9]{9,14}$' THEN '+' || value
    ELSE NULL
  END FROM digits
$$;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.profiles
    WHERE phone IS NOT NULL AND public.normalize_phone(phone) IS NULL
  ) THEN
    RAISE EXCEPTION 'Invalid profile phone values must be corrected before applying auth hardening';
  END IF;
  IF EXISTS (
    SELECT public.normalize_phone(phone)
    FROM public.profiles
    WHERE phone IS NOT NULL
    GROUP BY public.normalize_phone(phone)
    HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'Duplicate profile phone values after normalization must be resolved before applying auth hardening';
  END IF;
END
$$;

UPDATE public.profiles
SET phone = public.normalize_phone(phone)
WHERE phone IS NOT NULL AND phone IS DISTINCT FROM public.normalize_phone(phone);
DROP INDEX IF EXISTS public.idx_profiles_phone_unique;
CREATE UNIQUE INDEX IF NOT EXISTS idx_profiles_phone_canonical_unique
  ON public.profiles (public.normalize_phone(phone)) WHERE phone IS NOT NULL;

CREATE OR REPLACE FUNCTION public.phone_exists(_phone text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE public.normalize_phone(phone) = public.normalize_phone(_phone)
  )
$$;
REVOKE ALL ON FUNCTION public.normalize_phone(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.phone_exists(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.phone_exists(text) TO service_role;

DROP TRIGGER IF EXISTS auto_promote_owner_admin_trg ON public.profiles;
DROP FUNCTION IF EXISTS public.auto_promote_owner_admin();
REVOKE UPDATE (phone) ON public.profiles FROM anon, authenticated;
REVOKE ALL ON public.user_roles FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;

CREATE TABLE IF NOT EXISTS public.signup_otp_challenges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  phone text NOT NULL CHECK (phone = public.normalize_phone(phone)),
  email text NOT NULL CHECK (email = lower(trim(email))),
  otp_hash text NOT NULL,
  expires_at timestamptz NOT NULL,
  attempts smallint NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 5),
  verified_at timestamptz,
  completed_at timestamptz,
  invalidated_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS signup_otp_challenges_phone_created_idx
  ON public.signup_otp_challenges (phone, created_at DESC);
CREATE INDEX IF NOT EXISTS signup_otp_challenges_email_created_idx
  ON public.signup_otp_challenges (email, created_at DESC);
ALTER TABLE public.signup_otp_challenges ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.signup_otp_challenges FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.signup_otp_challenges TO service_role;

CREATE TABLE IF NOT EXISTS public.otp_rate_limits (
  bucket_key text PRIMARY KEY,
  window_started_at timestamptz NOT NULL,
  request_count integer NOT NULL CHECK (request_count > 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS otp_rate_limits_updated_at_idx
  ON public.otp_rate_limits (updated_at);
ALTER TABLE public.otp_rate_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.otp_rate_limits FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.otp_rate_limits TO service_role;

ALTER TABLE public.otp_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.otp_codes ALTER COLUMN code DROP NOT NULL;
UPDATE public.otp_codes SET consumed = true, code = NULL WHERE code IS NOT NULL;
ALTER TABLE public.otp_codes ADD COLUMN IF NOT EXISTS otp_hash text;
DROP INDEX IF EXISTS public.idx_otp_codes_email_code;
DROP INDEX IF EXISTS public.otp_codes_email_code_idx;
CREATE INDEX IF NOT EXISTS otp_codes_email_hash_idx ON public.otp_codes (email, otp_hash);
REVOKE ALL ON public.otp_codes FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.otp_codes TO service_role;

CREATE OR REPLACE FUNCTION public.consume_otp_rate_limit(
  _bucket_key text, _max_requests integer, _window_seconds integer
)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE _count integer;
BEGIN
  IF _bucket_key IS NULL OR length(_bucket_key) > 160
     OR _max_requests < 1 OR _window_seconds < 1 THEN
    RETURN false;
  END IF;
  IF random() < 0.02 THEN
    DELETE FROM public.otp_rate_limits
    WHERE ctid IN (
      SELECT ctid FROM public.otp_rate_limits
      WHERE updated_at < now() - interval '2 days'
      ORDER BY updated_at LIMIT 500
    );
  END IF;
  INSERT INTO public.otp_rate_limits AS limits
    (bucket_key, window_started_at, request_count, updated_at)
  VALUES (_bucket_key, now(), 1, now())
  ON CONFLICT (bucket_key) DO UPDATE
  SET window_started_at = CASE
        WHEN limits.window_started_at <= now() - make_interval(secs => _window_seconds)
          THEN now() ELSE limits.window_started_at END,
      request_count = CASE
        WHEN limits.window_started_at <= now() - make_interval(secs => _window_seconds)
          THEN 1 ELSE limits.request_count + 1 END,
      updated_at = now()
  RETURNING request_count INTO _count;
  RETURN _count <= _max_requests;
END
$$;
REVOKE ALL ON FUNCTION public.consume_otp_rate_limit(text, integer, integer)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_otp_rate_limit(text, integer, integer)
  TO service_role;

CREATE OR REPLACE FUNCTION public.verify_signup_otp_challenge(
  _challenge_id uuid, _phone text, _email text, _otp_hash text
)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE _is_valid boolean;
BEGIN
  UPDATE public.signup_otp_challenges
  SET attempts = attempts + 1,
      verified_at = CASE WHEN otp_hash = _otp_hash THEN COALESCE(verified_at, now()) ELSE verified_at END
  WHERE id = _challenge_id
    AND phone = public.normalize_phone(_phone)
    AND email = lower(trim(_email))
    AND expires_at > now()
    AND completed_at IS NULL
    AND invalidated_at IS NULL
    AND attempts < 5
  RETURNING otp_hash = _otp_hash INTO _is_valid;
  RETURN COALESCE(_is_valid, false);
END
$$;
REVOKE ALL ON FUNCTION public.verify_signup_otp_challenge(uuid, text, text, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.verify_signup_otp_challenge(uuid, text, text, text)
  TO service_role;

CREATE OR REPLACE FUNCTION public.require_verified_signup()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  _challenge_text text;
  _challenge_id uuid;
  _phone text;
  _email text;
BEGIN
  _challenge_text := NEW.raw_user_meta_data->>'signup_challenge_id';
  _phone := public.normalize_phone(NEW.raw_user_meta_data->>'phone');
  _email := lower(trim(NEW.raw_user_meta_data->>'contact_email'));
  IF _challenge_text IS NULL
     OR _challenge_text !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
     OR _phone IS NULL OR _email IS NULL OR _email = ''
     OR NEW.email IS DISTINCT FROM (replace(_phone, '+', '') || '@engezny.local') THEN
    RAISE EXCEPTION 'A verified signup challenge is required';
  END IF;
  _challenge_id := _challenge_text::uuid;
  UPDATE public.signup_otp_challenges SET completed_at = now()
  WHERE id = _challenge_id AND phone = _phone AND email = _email
    AND verified_at IS NOT NULL AND expires_at > now()
    AND completed_at IS NULL AND invalidated_at IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'A verified signup challenge is required'; END IF;
  RETURN NEW;
END
$$;
REVOKE ALL ON FUNCTION public.require_verified_signup() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS require_verified_signup_before_insert ON auth.users;
CREATE TRIGGER require_verified_signup_before_insert
BEFORE INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.require_verified_signup();

DROP POLICY IF EXISTS profiles_owner_only ON public.profiles;
DROP POLICY IF EXISTS profiles_self ON public.profiles;
DROP POLICY IF EXISTS profiles_select_own ON public.profiles;
DROP POLICY IF EXISTS profiles_insert_own ON public.profiles;
DROP POLICY IF EXISTS profiles_update_own ON public.profiles;
DROP POLICY IF EXISTS profiles_admin_all ON public.profiles;
DROP POLICY IF EXISTS profiles_admin_select ON public.profiles;
DROP POLICY IF EXISTS profiles_admin_update ON public.profiles;
DROP POLICY IF EXISTS profiles_select_assigned_customer ON public.profiles;
DROP POLICY IF EXISTS profiles_select_for_my_jobs_tech ON public.profiles;
DROP POLICY IF EXISTS profiles_select_job_offer_participants ON public.profiles;
DROP POLICY IF EXISTS profiles_select_technicians_public ON public.profiles;
DROP POLICY IF EXISTS profiles_select_technicians_safe ON public.profiles;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY profiles_select_own ON public.profiles FOR SELECT TO authenticated
  USING (auth.uid() = id);
CREATE POLICY profiles_update_own ON public.profiles FOR UPDATE TO authenticated
  USING (auth.uid() = id) WITH CHECK (auth.uid() = id);
CREATE POLICY profiles_select_active_technicians ON public.profiles FOR SELECT TO anon, authenticated
  USING (status = 'active' AND public.is_technician(id));
CREATE POLICY profiles_admin_select ON public.profiles FOR SELECT TO authenticated
  USING (public.is_admin(auth.uid()));

REVOKE ALL ON public.profiles FROM PUBLIC, anon, authenticated;
GRANT SELECT (
  id, full_name, city, specialty, specialties, avg_rating, ratings_count,
  avg_customer_rating, customer_ratings_count, status, profession, created_at, updated_at
) ON public.profiles TO anon, authenticated;
GRANT UPDATE (full_name, city, id_photo_path, id_card_front_path, id_card_back_path)
  ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
DROP VIEW IF EXISTS public.technicians_public;
CREATE VIEW public.technicians_public WITH (security_invoker = off) AS
SELECT p.id, p.full_name, p.city, p.specialty, p.specialties,
  p.avg_rating, p.ratings_count, p.status, p.profession, p.created_at
FROM public.profiles p
WHERE p.status = 'active' AND public.has_role(p.id, 'technician');
GRANT SELECT ON public.technicians_public TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.list_public_technicians()
RETURNS TABLE (
  id uuid, full_name text, city text, specialty text, specialties text[],
  avg_rating numeric, ratings_count integer, status public.tech_status, created_at timestamptz
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT p.id, p.full_name, p.city, p.specialty, p.specialties,
    p.avg_rating, p.ratings_count, p.status, p.created_at
  FROM public.profiles p
  WHERE p.status = 'active' AND public.has_role(p.id, 'technician')
$$;
REVOKE ALL ON FUNCTION public.list_public_technicians() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.list_public_technicians() TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_job_contacts(_job_ids uuid[])
RETURNS TABLE(job_id uuid, id uuid, full_name text, phone text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT j.id, p.id, p.full_name, p.phone
  FROM public.jobs j
  JOIN public.profiles p
    ON p.id = CASE WHEN j.customer_id = auth.uid() THEN j.technician_id ELSE j.customer_id END
  WHERE j.id = ANY(_job_ids)
    AND j.status IN ('assigned', 'in_progress', 'pending_confirmation', 'completed')
    AND auth.uid() IN (j.customer_id, j.technician_id)
$$;

CREATE OR REPLACE FUNCTION public.get_related_profile_names(_profile_ids uuid[])
RETURNS TABLE(id uuid, full_name text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT p.id, p.full_name FROM public.profiles p
  WHERE p.id = ANY(_profile_ids) AND EXISTS (
    SELECT 1 FROM public.jobs j
    WHERE (j.customer_id = auth.uid() AND (
      j.technician_id = p.id OR EXISTS (
        SELECT 1 FROM public.offers o
        WHERE o.job_id = j.id AND o.customer_id = auth.uid() AND o.technician_id = p.id
      )
    )) OR (j.technician_id = auth.uid() AND j.customer_id = p.id)
  )
$$;

CREATE OR REPLACE FUNCTION public.admin_list_profiles()
RETURNS SETOF public.profiles LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin(auth.uid()) THEN RAISE EXCEPTION 'Not authorized'; END IF;
  RETURN QUERY SELECT p.* FROM public.profiles p;
END
$$;

CREATE OR REPLACE FUNCTION public.admin_set_profile_status(
  _profile_id uuid, _status public.tech_status
)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin(auth.uid()) THEN RAISE EXCEPTION 'Not authorized'; END IF;
  UPDATE public.profiles SET status = _status WHERE id = _profile_id;
END
$$;

REVOKE ALL ON FUNCTION public.get_job_contacts(uuid[]) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_related_profile_names(uuid[]) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_list_profiles() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_set_profile_status(uuid, public.tech_status) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_job_contacts(uuid[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_related_profile_names(uuid[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_list_profiles() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_profile_status(uuid, public.tech_status) TO authenticated;
REVOKE ALL ON FUNCTION public.can_read_related_profile(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_user_role(uuid) FROM PUBLIC, anon, authenticated;
CREATE OR REPLACE FUNCTION public.get_my_profile()
RETURNS public.profiles
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT p FROM public.profiles p WHERE p.id = auth.uid() $$;
REVOKE ALL ON FUNCTION public.get_my_profile() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_profile() TO authenticated;
REVOKE ALL ON FUNCTION public.phone_exists(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.phone_exists(text) TO service_role;

-- New account creation must use signup-otp-start and signup-otp-complete.
