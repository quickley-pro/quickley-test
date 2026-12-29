-- 1) missing_searches table
CREATE TABLE IF NOT EXISTS public.missing_searches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  query text NOT NULL,
  normalized text NOT NULL,
  user_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_missing_searches_normalized ON public.missing_searches(normalized);
CREATE INDEX IF NOT EXISTS idx_missing_searches_created ON public.missing_searches(created_at DESC);

ALTER TABLE public.missing_searches ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "missing_searches_insert_authenticated" ON public.missing_searches;
CREATE POLICY "missing_searches_insert_authenticated"
  ON public.missing_searches FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "missing_searches_admin_select" ON public.missing_searches;
CREATE POLICY "missing_searches_admin_select"
  ON public.missing_searches FOR SELECT
  TO authenticated
  USING (public.is_admin(auth.uid()));

DROP POLICY IF EXISTS "missing_searches_admin_update" ON public.missing_searches;
CREATE POLICY "missing_searches_admin_update"
  ON public.missing_searches FOR UPDATE
  TO authenticated
  USING (public.is_admin(auth.uid()));

DROP POLICY IF EXISTS "missing_searches_admin_delete" ON public.missing_searches;
CREATE POLICY "missing_searches_admin_delete"
  ON public.missing_searches FOR DELETE
  TO authenticated
  USING (public.is_admin(auth.uid()));

-- 2) Phone uniqueness (allow nulls just in case)
CREATE UNIQUE INDEX IF NOT EXISTS idx_profiles_phone_unique
  ON public.profiles (phone) WHERE phone IS NOT NULL;

-- 3) Phone existence check (security definer so anonymous/auth users can call without seeing data)
CREATE OR REPLACE FUNCTION public.phone_exists(_phone text)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM public.profiles WHERE phone = _phone)
$$;

GRANT EXECUTE ON FUNCTION public.phone_exists(text) TO anon, authenticated;