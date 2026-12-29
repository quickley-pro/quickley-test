DROP POLICY IF EXISTS "missing_searches_insert_authenticated" ON public.missing_searches;
DROP POLICY IF EXISTS "missing_searches_insert_anyone" ON public.missing_searches;

CREATE POLICY "missing_searches_insert_anyone"
  ON public.missing_searches FOR INSERT
  TO anon, authenticated
  WITH CHECK (true);