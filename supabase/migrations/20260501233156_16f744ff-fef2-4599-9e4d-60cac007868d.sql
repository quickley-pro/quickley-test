-- Attach handle_new_user trigger to auth.users
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Backfill: ensure every auth user has a profile + role
INSERT INTO public.profiles (id, email, full_name, phone, specialty, specialties, city, status)
SELECT
  u.id,
  COALESCE(NULLIF(u.raw_user_meta_data->>'contact_email',''), u.email),
  u.raw_user_meta_data->>'full_name',
  u.raw_user_meta_data->>'phone',
  u.raw_user_meta_data->>'specialty',
  COALESCE(
    (SELECT array_agg(value::text) FROM jsonb_array_elements_text(u.raw_user_meta_data->'specialties')),
    CASE WHEN u.raw_user_meta_data->>'specialty' IS NOT NULL
         THEN ARRAY[u.raw_user_meta_data->>'specialty'] ELSE '{}' END
  ),
  u.raw_user_meta_data->>'city',
  CASE WHEN COALESCE(u.raw_user_meta_data->>'role','customer') = 'technician'
       THEN 'pending'::public.tech_status ELSE 'active'::public.tech_status END
FROM auth.users u
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.user_roles (user_id, role)
SELECT
  u.id,
  CASE WHEN COALESCE(u.raw_user_meta_data->>'role','customer') = 'technician'
       THEN 'technician'::public.app_role ELSE 'customer'::public.app_role END
FROM auth.users u
ON CONFLICT DO NOTHING;