
-- Restore standard column-level SELECT (RLS policies will gate row access)
GRANT SELECT ON public.profiles TO authenticated, anon;

-- Drop the safe-column policy added earlier; we will use the view for public PII-free browsing.
DROP POLICY IF EXISTS profiles_select_technicians_safe ON public.profiles;

-- Public-safe technician browsing happens through the technicians_public view.
-- The view is security_invoker, so it needs a SELECT policy on the base table.
-- We DON'T want random authenticated users to read PII via direct table SELECT,
-- so we make the view SECURITY DEFINER (owner = postgres bypasses RLS) instead:
DROP VIEW IF EXISTS public.technicians_public;
CREATE VIEW public.technicians_public
WITH (security_invoker = off) AS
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
