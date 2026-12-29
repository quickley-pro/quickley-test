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

  IF (NEW.raw_user_meta_data ? 'specialties') THEN
    SELECT array_agg(value::text)
      INTO _specs
      FROM jsonb_array_elements_text(NEW.raw_user_meta_data->'specialties');
  ELSIF (NEW.raw_user_meta_data->>'specialty') IS NOT NULL THEN
    _specs := ARRAY[NEW.raw_user_meta_data->>'specialty'];
  ELSE
    _specs := '{}';
  END IF;

  -- Prefer the user-provided contact email over the synthetic auth email.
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