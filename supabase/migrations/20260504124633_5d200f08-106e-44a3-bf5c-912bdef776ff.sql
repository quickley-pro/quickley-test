
-- 1. Add new columns to profiles
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS age integer,
  ADD COLUMN IF NOT EXISTS experience_years integer,
  ADD COLUMN IF NOT EXISTS profession text,
  ADD COLUMN IF NOT EXISTS id_photo_path text,
  ADD COLUMN IF NOT EXISTS id_card_front_path text,
  ADD COLUMN IF NOT EXISTS id_card_back_path text;

-- 2. Create private bucket for ID images
INSERT INTO storage.buckets (id, name, public)
VALUES ('tech-ids', 'tech-ids', false)
ON CONFLICT (id) DO NOTHING;

-- 3. Storage RLS policies for tech-ids bucket
-- Owner can upload to their own folder (path starts with their uid)
DROP POLICY IF EXISTS "tech_ids_owner_insert" ON storage.objects;
CREATE POLICY "tech_ids_owner_insert"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'tech-ids'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

-- Owner can read their own files
DROP POLICY IF EXISTS "tech_ids_owner_select" ON storage.objects;
CREATE POLICY "tech_ids_owner_select"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'tech-ids'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

-- Owner can update/replace their own files
DROP POLICY IF EXISTS "tech_ids_owner_update" ON storage.objects;
CREATE POLICY "tech_ids_owner_update"
ON storage.objects FOR UPDATE TO authenticated
USING (
  bucket_id = 'tech-ids'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

-- Admins can read every file in the bucket
DROP POLICY IF EXISTS "tech_ids_admin_select" ON storage.objects;
CREATE POLICY "tech_ids_admin_select"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'tech-ids'
  AND public.is_admin(auth.uid())
);

-- 4. Update handle_new_user to also pick up the new fields from raw_user_meta_data
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  _role public.app_role;
  _claimed text;
  _specs text[];
  _contact_email text;
  _age int;
  _exp int;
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

  BEGIN
    _age := NULLIF(NEW.raw_user_meta_data->>'age','')::int;
  EXCEPTION WHEN OTHERS THEN _age := NULL; END;
  BEGIN
    _exp := NULLIF(NEW.raw_user_meta_data->>'experience_years','')::int;
  EXCEPTION WHEN OTHERS THEN _exp := NULL; END;

  INSERT INTO public.profiles (
    id, email, full_name, phone, city, specialty, specialties, status,
    age, experience_years, profession
  )
  VALUES (
    NEW.id,
    COALESCE(_contact_email, NEW.email),
    NULLIF(NEW.raw_user_meta_data->>'full_name', ''),
    NULLIF(NEW.raw_user_meta_data->>'phone', ''),
    NULLIF(NEW.raw_user_meta_data->>'city', ''),
    COALESCE(NULLIF(NEW.raw_user_meta_data->>'specialty', ''), _specs[1]),
    COALESCE(_specs, '{}'::text[]),
    CASE WHEN _role = 'technician' THEN 'pending'::public.tech_status ELSE 'active'::public.tech_status END,
    _age,
    _exp,
    NULLIF(NEW.raw_user_meta_data->>'profession','')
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
    age = COALESCE(EXCLUDED.age, public.profiles.age),
    experience_years = COALESCE(EXCLUDED.experience_years, public.profiles.experience_years),
    profession = COALESCE(EXCLUDED.profession, public.profiles.profession),
    updated_at = now();

  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, _role)
  ON CONFLICT DO NOTHING;

  RETURN NEW;
END;
$function$;
