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
  _contact_email text;
BEGIN
  _claimed := COALESCE(NEW.raw_user_meta_data->>'role', 'customer');
  IF _claimed = 'technician' THEN
    _role := 'technician'::public.app_role;
  ELSE
    _role := 'customer'::public.app_role;
  END IF;

  IF (NEW.raw_user_meta_data ? 'specialties')
     AND jsonb_typeof(NEW.raw_user_meta_data->'specialties') = 'array'
     AND jsonb_array_length(NEW.raw_user_meta_data->'specialties') > 0 THEN
    SELECT COALESCE(array_agg(value::text), '{}')
      INTO _specs
      FROM jsonb_array_elements_text(NEW.raw_user_meta_data->'specialties');
  ELSIF (NEW.raw_user_meta_data->>'specialty') IS NOT NULL THEN
    _specs := ARRAY[NEW.raw_user_meta_data->>'specialty'];
  ELSE
    _specs := '{}'::text[];
  END IF;

  IF _specs IS NULL THEN
    _specs := '{}'::text[];
  END IF;

  _contact_email := NULLIF(NEW.raw_user_meta_data->>'contact_email', '');

  INSERT INTO public.profiles (id, email, full_name, phone, specialty, specialties, city, status)
  VALUES (
    NEW.id,
    COALESCE(_contact_email, NEW.email),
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

-- Ensure trigger exists
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();