DO $$
DECLARE
  policy_record record;
BEGIN
  FOR policy_record IN
    SELECT policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'profiles'
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.profiles', policy_record.policyname);
  END LOOP;
END $$;

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY profiles_owner_only
ON public.profiles
FOR ALL
TO authenticated
USING (auth.uid() = id)
WITH CHECK (auth.uid() = id);

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  _role public.app_role;
  _claimed text;
  _specs text[];
  _contact_email text;
BEGIN
  _claimed := COALESCE(NULLIF(NEW.raw_user_meta_data->>'role', ''), 'customer');

  IF _claimed = 'technician' THEN
    _role := 'technician'::public.app_role;
  ELSE
    _role := 'customer'::public.app_role;
  END IF;

  IF (NEW.raw_user_meta_data ? 'specialties')
     AND jsonb_typeof(NEW.raw_user_meta_data->'specialties') = 'array'
     AND jsonb_array_length(NEW.raw_user_meta_data->'specialties') > 0 THEN
    SELECT COALESCE(array_agg(value), '{}'::text[])
      INTO _specs
      FROM jsonb_array_elements_text(NEW.raw_user_meta_data->'specialties') AS value;
  ELSIF NULLIF(NEW.raw_user_meta_data->>'specialty', '') IS NOT NULL THEN
    _specs := ARRAY[NEW.raw_user_meta_data->>'specialty'];
  ELSE
    _specs := '{}'::text[];
  END IF;

  _contact_email := NULLIF(NEW.raw_user_meta_data->>'contact_email', '');

  INSERT INTO public.profiles (
    id,
    email,
    full_name,
    phone,
    city,
    specialty,
    specialties,
    status
  )
  VALUES (
    NEW.id,
    COALESCE(_contact_email, NEW.email),
    NULLIF(NEW.raw_user_meta_data->>'full_name', ''),
    NULLIF(NEW.raw_user_meta_data->>'phone', ''),
    NULLIF(NEW.raw_user_meta_data->>'city', ''),
    COALESCE(NULLIF(NEW.raw_user_meta_data->>'specialty', ''), _specs[1]),
    COALESCE(_specs, '{}'::text[]),
    CASE WHEN _role = 'technician' THEN 'pending'::public.tech_status ELSE 'active'::public.tech_status END
  )
  ON CONFLICT (id) DO UPDATE SET
    email = COALESCE(EXCLUDED.email, public.profiles.email),
    full_name = COALESCE(EXCLUDED.full_name, public.profiles.full_name),
    phone = COALESCE(EXCLUDED.phone, public.profiles.phone),
    city = COALESCE(EXCLUDED.city, public.profiles.city),
    specialty = COALESCE(EXCLUDED.specialty, public.profiles.specialty),
    specialties = CASE
      WHEN cardinality(EXCLUDED.specialties) > 0 THEN EXCLUDED.specialties
      ELSE public.profiles.specialties
    END,
    status = EXCLUDED.status,
    updated_at = now();

  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, _role)
  ON CONFLICT DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;

CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW
EXECUTE FUNCTION public.handle_new_user();