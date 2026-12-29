CREATE OR REPLACE FUNCTION public.normalize_phone(_phone text)
RETURNS text
LANGUAGE sql
IMMUTABLE
STRICT
SET search_path = public
AS $$
  WITH digits AS (
    SELECT regexp_replace(_phone, '[^0-9]', '', 'g') AS value
  )
  SELECT CASE
    WHEN value ~ '^01[0-9]{9}$' THEN '+20' || substr(value, 2)
    WHEN value ~ '^201[0-9]{9}$' THEN '+' || value
    WHEN _phone ~ '^\+[1-9][0-9]{9,14}$' THEN '+' || value
    ELSE NULL
  END
  FROM digits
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
WHERE phone IS NOT NULL
  AND phone IS DISTINCT FROM public.normalize_phone(phone);

DROP INDEX IF EXISTS public.idx_profiles_phone_unique;
CREATE UNIQUE INDEX IF NOT EXISTS idx_profiles_phone_canonical_unique
  ON public.profiles (public.normalize_phone(phone))
  WHERE phone IS NOT NULL;

CREATE OR REPLACE FUNCTION public.phone_exists(_phone text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE public.normalize_phone(phone) = public.normalize_phone(_phone)
  )
$$;

REVOKE ALL ON FUNCTION public.normalize_phone(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.phone_exists(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.phone_exists(text) TO service_role;

DROP TRIGGER IF EXISTS auto_promote_owner_admin_trg ON public.profiles;
DROP FUNCTION IF EXISTS public.auto_promote_owner_admin();

REVOKE UPDATE (phone) ON public.profiles FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.user_roles FROM anon, authenticated;

CREATE TABLE IF NOT EXISTS public.signup_otp_challenges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  phone text NOT NULL,
  email text NOT NULL,
  otp_hash text NOT NULL,
  expires_at timestamptz NOT NULL,
  attempts smallint NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 5),
  verified_at timestamptz,
  completed_at timestamptz,
  invalidated_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (phone = public.normalize_phone(phone)),
  CHECK (email = lower(trim(email)))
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

ALTER TABLE public.otp_rate_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.otp_rate_limits FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.otp_rate_limits TO service_role;
CREATE INDEX IF NOT EXISTS otp_rate_limits_updated_at_idx
  ON public.otp_rate_limits (updated_at);

ALTER TABLE public.otp_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.otp_codes ALTER COLUMN code DROP NOT NULL;
UPDATE public.otp_codes
SET consumed = true, code = NULL
WHERE code IS NOT NULL;
ALTER TABLE public.otp_codes ADD COLUMN IF NOT EXISTS otp_hash text;
DROP INDEX IF EXISTS public.idx_otp_codes_email_code;
DROP INDEX IF EXISTS public.otp_codes_email_code_idx;
CREATE INDEX IF NOT EXISTS otp_codes_email_hash_idx
  ON public.otp_codes (email, otp_hash);
REVOKE ALL ON public.otp_codes FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.otp_codes TO service_role;

CREATE OR REPLACE FUNCTION public.consume_otp_rate_limit(
  _bucket_key text,
  _max_requests integer,
  _window_seconds integer
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _count integer;
BEGIN
  IF _bucket_key IS NULL OR length(_bucket_key) > 160
     OR _max_requests < 1 OR _window_seconds < 1 THEN
    RETURN false;
  END IF;

  IF random() < 0.02 THEN
    DELETE FROM public.otp_rate_limits
    WHERE ctid IN (
      SELECT ctid
      FROM public.otp_rate_limits
      WHERE updated_at < now() - interval '2 days'
      ORDER BY updated_at
      LIMIT 500
    );
  END IF;

  INSERT INTO public.otp_rate_limits AS limits (
    bucket_key, window_started_at, request_count, updated_at
  )
  VALUES (_bucket_key, now(), 1, now())
  ON CONFLICT (bucket_key) DO UPDATE
  SET window_started_at = CASE
        WHEN limits.window_started_at <= now() - make_interval(secs => _window_seconds)
          THEN now()
        ELSE limits.window_started_at
      END,
      request_count = CASE
        WHEN limits.window_started_at <= now() - make_interval(secs => _window_seconds)
          THEN 1
        ELSE limits.request_count + 1
      END,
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
  _challenge_id uuid,
  _phone text,
  _email text,
  _otp_hash text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _is_valid boolean;
BEGIN
  UPDATE public.signup_otp_challenges
  SET attempts = attempts + 1,
      verified_at = CASE
        WHEN otp_hash = _otp_hash THEN COALESCE(verified_at, now())
        ELSE verified_at
      END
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
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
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
     OR _phone IS NULL
     OR _email IS NULL
     OR _email = ''
     OR NEW.email IS DISTINCT FROM (replace(_phone, '+', '') || '@engezny.local') THEN
    RAISE EXCEPTION 'A verified signup challenge is required';
  END IF;

  _challenge_id := _challenge_text::uuid;

  UPDATE public.signup_otp_challenges
  SET completed_at = now()
  WHERE id = _challenge_id
    AND phone = _phone
    AND email = _email
    AND verified_at IS NOT NULL
    AND expires_at > now()
    AND completed_at IS NULL
    AND invalidated_at IS NULL;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'A verified signup challenge is required';
  END IF;

  RETURN NEW;
END
$$;

REVOKE ALL ON FUNCTION public.require_verified_signup() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS require_verified_signup_before_insert ON auth.users;
CREATE TRIGGER require_verified_signup_before_insert
BEFORE INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.require_verified_signup();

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
DROP POLICY IF EXISTS profiles_select_active_technicians ON public.profiles;

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
CREATE POLICY profiles_select_own
  ON public.profiles FOR SELECT TO authenticated
  USING (auth.uid() = id);
CREATE POLICY profiles_update_own
  ON public.profiles FOR UPDATE TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);
CREATE POLICY profiles_select_active_technicians
  ON public.profiles FOR SELECT TO anon, authenticated
  USING (status = 'active' AND public.is_technician(id));
CREATE POLICY profiles_admin_select
  ON public.profiles FOR SELECT TO authenticated
  USING (public.is_admin(auth.uid()));

REVOKE ALL ON public.profiles FROM PUBLIC, anon, authenticated;
GRANT SELECT (
  id, full_name, city, specialty, specialties, avg_rating, ratings_count,
  avg_customer_rating, customer_ratings_count, status, profession,
  created_at, updated_at
) ON public.profiles TO anon, authenticated;
GRANT UPDATE (full_name, city, id_photo_path, id_card_front_path, id_card_back_path)
  ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
REVOKE ALL ON public.user_roles FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
REVOKE ALL ON FUNCTION public.get_user_role(uuid) FROM PUBLIC, anon, authenticated;
DROP POLICY IF EXISTS user_roles_self_select ON public.user_roles;
DROP POLICY IF EXISTS user_roles_admin_select ON public.user_roles;
CREATE POLICY user_roles_self_select
  ON public.user_roles FOR SELECT TO authenticated
  USING (auth.uid() = user_id);
CREATE POLICY user_roles_admin_select
  ON public.user_roles FOR SELECT TO authenticated
  USING (public.is_admin(auth.uid()));

DROP VIEW IF EXISTS public.technicians_public;
CREATE VIEW public.technicians_public
WITH (security_invoker = off) AS
SELECT
  p.id, p.full_name, p.city, p.specialty, p.specialties,
  p.avg_rating, p.ratings_count, p.status, p.profession, p.created_at
FROM public.profiles p
WHERE p.status = 'active'
  AND public.has_role(p.id, 'technician');

GRANT SELECT ON public.technicians_public TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.list_public_technicians()
RETURNS TABLE (
  id uuid,
  full_name text,
  city text,
  specialty text,
  specialties text[],
  avg_rating numeric,
  ratings_count integer,
  status public.tech_status,
  created_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.id, p.full_name, p.city, p.specialty, p.specialties,
         p.avg_rating, p.ratings_count, p.status, p.created_at
  FROM public.profiles p
  WHERE p.status = 'active'
    AND public.has_role(p.id, 'technician')
$$;

REVOKE ALL ON FUNCTION public.list_public_technicians() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.list_public_technicians() TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_job_contacts(_job_ids uuid[])
RETURNS TABLE(job_id uuid, id uuid, full_name text, phone text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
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
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.id, p.full_name
  FROM public.profiles p
  WHERE p.id = ANY(_profile_ids)
    AND EXISTS (
      SELECT 1
      FROM public.jobs j
      WHERE
        (
          j.customer_id = auth.uid()
          AND (
            j.technician_id = p.id
            OR EXISTS (
              SELECT 1 FROM public.offers o
              WHERE o.job_id = j.id
                AND o.customer_id = auth.uid()
                AND o.technician_id = p.id
            )
          )
        )
        OR (j.technician_id = auth.uid() AND j.customer_id = p.id)
    )
$$;

CREATE OR REPLACE FUNCTION public.admin_list_profiles()
RETURNS SETOF public.profiles
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin(auth.uid()) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  RETURN QUERY SELECT p.* FROM public.profiles p;
END
$$;

CREATE OR REPLACE FUNCTION public.admin_set_profile_status(
  _profile_id uuid,
  _status public.tech_status
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin(auth.uid()) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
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

CREATE OR REPLACE FUNCTION public.get_my_profile()
RETURNS public.profiles
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p FROM public.profiles p WHERE p.id = auth.uid()
$$;

REVOKE ALL ON FUNCTION public.get_my_profile() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_profile() TO authenticated;
