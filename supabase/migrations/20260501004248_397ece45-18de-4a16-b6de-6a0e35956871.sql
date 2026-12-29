
-- =========================================================
-- Security hardening migration
-- =========================================================

-- 1) Clamp role assignment in handle_new_user (no admin self-signup).
--    Also harden: never trust client 'role' beyond customer/technician.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  _role public.app_role;
  _specs text[];
  _claimed text;
BEGIN
  _claimed := COALESCE(NEW.raw_user_meta_data->>'role', 'customer');
  IF _claimed = 'technician' THEN
    _role := 'technician'::public.app_role;
  ELSE
    _role := 'customer'::public.app_role;
  END IF;

  IF (NEW.raw_user_meta_data ? 'specialties') THEN
    SELECT array_agg(value::text)
      INTO _specs
      FROM jsonb_array_elements_text(NEW.raw_user_meta_data->'specialties');
  ELSIF (NEW.raw_user_meta_data->>'specialty') IS NOT NULL THEN
    _specs := ARRAY[NEW.raw_user_meta_data->>'specialty'];
  ELSE
    _specs := '{}';
  END IF;

  INSERT INTO public.profiles (id, email, full_name, phone, specialty, specialties, city, status)
  VALUES (
    NEW.id,
    NEW.email,
    NEW.raw_user_meta_data->>'full_name',
    NEW.raw_user_meta_data->>'phone',
    COALESCE(NEW.raw_user_meta_data->>'specialty', _specs[1]),
    _specs,
    NEW.raw_user_meta_data->>'city',
    CASE WHEN _role = 'technician' THEN 'pending'::public.tech_status ELSE 'active'::public.tech_status END
  ) ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, _role)
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END $function$;

-- Ensure trigger is present (idempotent)
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 2) Restrict technician UPDATEs on jobs:
--    - only their own assigned job, OR an open job they may claim
--    - cannot change price, commission_paid, customer_id, specialty
DROP POLICY IF EXISTS jobs_update_assigned_or_claim ON public.jobs;

CREATE POLICY jobs_update_assigned_or_claim ON public.jobs
FOR UPDATE TO authenticated
USING (
  has_role(auth.uid(), 'technician')
  AND EXISTS (SELECT 1 FROM public.profiles p
              WHERE p.id = auth.uid() AND p.status = 'active')
  AND (technician_id = auth.uid() OR (status = 'open' AND technician_id IS NULL))
)
WITH CHECK (
  has_role(auth.uid(), 'technician')
  AND (technician_id = auth.uid() OR technician_id IS NULL)
);

-- Column-level: prevent technicians from changing protected columns.
-- Revoke broad UPDATE and grant only safe columns to authenticated.
REVOKE UPDATE ON public.jobs FROM authenticated;
GRANT UPDATE (status, technician_id, updated_at) ON public.jobs TO authenticated;
-- Admin still uses service_role / admin policies; admin app updates go via jobs_admin_update
-- but admin needs full column update too:
GRANT UPDATE ON public.jobs TO service_role;

-- 3) Restrict profiles update: users can't set their own status to active if technician,
--    can't change id; admin policy still covers admin updates.
--    Also: prevent users from changing role-related fields by restricting columns.
REVOKE UPDATE ON public.profiles FROM authenticated;
GRANT UPDATE (full_name, phone, city, specialty, specialties, email_verified) ON public.profiles TO authenticated;
GRANT UPDATE ON public.profiles TO service_role;

-- 4) Hide technician PII (email/phone) from public listing via a view.
--    Replace the public technicians SELECT with a restrictive policy:
--    keep self + admin + assigned-customer/tech relationship policies,
--    and create a view exposing only safe columns for browsing technicians.
DROP POLICY IF EXISTS profiles_select_technicians_public ON public.profiles;

CREATE OR REPLACE VIEW public.technicians_public
WITH (security_invoker = on) AS
SELECT
  p.id,
  p.full_name,
  p.city,
  p.specialty,
  p.specialties,
  p.avg_rating,
  p.ratings_count,
  p.status,
  p.created_at
FROM public.profiles p
WHERE public.has_role(p.id, 'technician');

GRANT SELECT ON public.technicians_public TO anon, authenticated;

-- Re-add a safe policy so the view (security_invoker) works for any authenticated user
-- by allowing SELECT only of non-PII via the view. We still need a base SELECT policy
-- for the view to read rows. Add a row-level allow for technician rows but rely on the
-- view to project safe columns. To avoid leaking PII when querying the base table directly,
-- we DO NOT recreate the public SELECT policy on profiles. The base table now only allows:
--   self, admin, assigned-customer, assigned-tech relationships.
-- For the view, grant a security-definer function-based access:
CREATE OR REPLACE FUNCTION public.is_technician(_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$ SELECT public.has_role(_id, 'technician') $$;

REVOKE ALL ON FUNCTION public.is_technician(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_technician(uuid) TO authenticated, anon;

-- The view uses security_invoker so it relies on caller's RLS. Add a narrow SELECT
-- policy that allows reading technician rows but the VIEW projection hides PII.
-- Direct table SELECT will still return PII rows for technicians — to truly hide PII,
-- we instead add a column-restricted approach via revoking column SELECT on email/phone.
REVOKE SELECT ON public.profiles FROM authenticated, anon;
GRANT SELECT (id, full_name, city, specialty, specialties, avg_rating, ratings_count,
              status, created_at, updated_at, email_verified)
  ON public.profiles TO authenticated, anon;
-- Sensitive columns (email, phone) only to service_role; access for self/admin/assigned
-- happens through SECURITY DEFINER helpers below.
GRANT SELECT ON public.profiles TO service_role;

-- Re-add a permissive base SELECT policy for technician rows so the view + safe columns work
DROP POLICY IF EXISTS profiles_select_technicians_safe ON public.profiles;
CREATE POLICY profiles_select_technicians_safe ON public.profiles
FOR SELECT TO authenticated, anon
USING (public.is_technician(id));

-- 5) SECURITY DEFINER helper to fetch own profile incl. email/phone
CREATE OR REPLACE FUNCTION public.get_my_profile()
RETURNS public.profiles
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$ SELECT * FROM public.profiles WHERE id = auth.uid() $$;

REVOKE ALL ON FUNCTION public.get_my_profile() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_profile() TO authenticated;

-- SECURITY DEFINER helper for technician to see customer phone ONLY when assigned
CREATE OR REPLACE FUNCTION public.get_job_contact_phone(_job_id uuid)
RETURNS text
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
DECLARE _phone text;
BEGIN
  SELECT p.phone INTO _phone
  FROM public.jobs j
  JOIN public.profiles p ON p.id = j.customer_id
  WHERE j.id = _job_id
    AND j.technician_id = auth.uid()
    AND j.status IN ('assigned','completed');
  RETURN _phone;
END $$;

REVOKE ALL ON FUNCTION public.get_job_contact_phone(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_job_contact_phone(uuid) TO authenticated;

-- Limit phone_exists to anon/authenticated (already SECURITY DEFINER)
REVOKE ALL ON FUNCTION public.phone_exists(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.phone_exists(text) TO anon, authenticated;

-- 6) OTP table: explicit deny policies for INSERT/UPDATE/DELETE for non-service_role
--    (RLS already denies by default, but make it explicit for clarity)
DROP POLICY IF EXISTS otp_no_insert ON public.otp_codes;
DROP POLICY IF EXISTS otp_no_update ON public.otp_codes;
DROP POLICY IF EXISTS otp_no_delete ON public.otp_codes;

CREATE POLICY otp_no_insert ON public.otp_codes FOR INSERT TO anon, authenticated WITH CHECK (false);
CREATE POLICY otp_no_update ON public.otp_codes FOR UPDATE TO anon, authenticated USING (false);
CREATE POLICY otp_no_delete ON public.otp_codes FOR DELETE TO anon, authenticated USING (false);

-- 7) Realtime: ensure 'jobs' is in publication only with RLS — safe because RLS is on,
--    and Realtime respects RLS for postgres_changes.
--    No realtime.messages broadcast policies needed since we use postgres_changes.
