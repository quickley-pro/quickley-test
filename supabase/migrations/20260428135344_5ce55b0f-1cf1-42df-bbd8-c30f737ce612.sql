
-- 1. Technician status enum + column
DO $$ BEGIN
  CREATE TYPE public.tech_status AS ENUM ('pending', 'active', 'blocked');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS status public.tech_status NOT NULL DEFAULT 'pending';

-- Existing customers don't need approval; mark them active
UPDATE public.profiles p
SET status = 'active'
WHERE EXISTS (
  SELECT 1 FROM public.user_roles ur
  WHERE ur.user_id = p.id AND ur.role = 'customer'
);

-- 2. Jobs: price + commission paid flag
ALTER TABLE public.jobs
  ADD COLUMN IF NOT EXISTS price numeric,
  ADD COLUMN IF NOT EXISTS commission_paid boolean NOT NULL DEFAULT false;

-- 3. Admin helper
DO $$
BEGIN
  EXECUTE $function$
    CREATE OR REPLACE FUNCTION public.is_admin(_uid uuid)
    RETURNS boolean
    LANGUAGE sql
    STABLE
    SECURITY DEFINER
    SET search_path = public
    AS $body$
      SELECT EXISTS (
        SELECT 1
        FROM public.user_roles
        WHERE user_id = _uid AND role = 'admin'
      )
    $body$;
  $function$;
END
$$;

-- 4. Update handle_new_user so technicians start as pending, customers as active
DO $$
BEGIN
  EXECUTE $function$
    CREATE OR REPLACE FUNCTION public.handle_new_user()
    RETURNS trigger
    LANGUAGE plpgsql
    SECURITY DEFINER
    SET search_path = public
    AS $body$
    DECLARE
      _role public.app_role;
    BEGIN
      _role := COALESCE((NEW.raw_user_meta_data->>'role')::public.app_role, 'customer');

      INSERT INTO public.profiles (id, email, full_name, phone, specialty, city, status)
      VALUES (
        NEW.id,
        NEW.email,
        NEW.raw_user_meta_data->>'full_name',
        NEW.raw_user_meta_data->>'phone',
        NEW.raw_user_meta_data->>'specialty',
        NEW.raw_user_meta_data->>'city',
        CASE
          WHEN _role = 'technician' THEN 'pending'::public.tech_status
          ELSE 'active'::public.tech_status
        END
      )
      ON CONFLICT (id) DO NOTHING;

      INSERT INTO public.user_roles (user_id, role)
      VALUES (NEW.id, _role)
      ON CONFLICT DO NOTHING;
      RETURN NEW;
    END;
    $body$;
  $function$;
END
$$;

-- Ensure trigger exists
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 5. Update jobs RLS: only ACTIVE technicians can see open jobs
DROP POLICY IF EXISTS jobs_select_open_for_matching_techs ON public.jobs;
CREATE POLICY jobs_select_open_for_matching_techs
ON public.jobs FOR SELECT TO public
USING (
  status = 'open'
  AND has_role(auth.uid(), 'technician'::app_role)
  AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.status = 'active')
);

-- Block non-active technicians from claiming
DROP POLICY IF EXISTS jobs_update_assigned_or_claim ON public.jobs;
CREATE POLICY jobs_update_assigned_or_claim
ON public.jobs FOR UPDATE TO public
USING (
  has_role(auth.uid(), 'technician'::app_role)
  AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.status = 'active')
);

-- 6. Admin RLS policies
DROP POLICY IF EXISTS profiles_admin_all ON public.profiles;
CREATE POLICY profiles_admin_all ON public.profiles
  FOR SELECT TO authenticated USING (public.is_admin(auth.uid()));
DROP POLICY IF EXISTS profiles_admin_update ON public.profiles;
CREATE POLICY profiles_admin_update ON public.profiles
  FOR UPDATE TO authenticated USING (public.is_admin(auth.uid()));

DROP POLICY IF EXISTS user_roles_admin_select ON public.user_roles;
CREATE POLICY user_roles_admin_select ON public.user_roles
  FOR SELECT TO authenticated USING (public.is_admin(auth.uid()));

DROP POLICY IF EXISTS jobs_admin_select ON public.jobs;
CREATE POLICY jobs_admin_select ON public.jobs
  FOR SELECT TO authenticated USING (public.is_admin(auth.uid()));
DROP POLICY IF EXISTS jobs_admin_update ON public.jobs;
CREATE POLICY jobs_admin_update ON public.jobs
  FOR UPDATE TO authenticated USING (public.is_admin(auth.uid()));
