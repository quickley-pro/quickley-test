
DROP VIEW IF EXISTS public.technicians_public;

CREATE OR REPLACE FUNCTION public.list_public_technicians()
RETURNS TABLE (
  id uuid,
  full_name text,
  city text,
  specialty text,
  specialties text[],
  avg_rating numeric,
  ratings_count int,
  status public.tech_status,
  created_at timestamptz
)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.id, p.full_name, p.city, p.specialty, p.specialties,
         p.avg_rating, p.ratings_count, p.status, p.created_at
  FROM public.profiles p
  WHERE public.has_role(p.id, 'technician')
$$;

REVOKE ALL ON FUNCTION public.list_public_technicians() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.list_public_technicians() TO anon, authenticated;
