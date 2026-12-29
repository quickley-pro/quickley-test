-- Customer ratings table (technician rates customer)
CREATE TABLE IF NOT EXISTS public.customer_ratings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id uuid NOT NULL,
  technician_id uuid NOT NULL,
  customer_id uuid NOT NULL,
  stars int NOT NULL CHECK (stars BETWEEN 1 AND 5),
  comment text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (job_id, technician_id)
);

ALTER TABLE public.customer_ratings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS customer_ratings_select_all ON public.customer_ratings;
CREATE POLICY customer_ratings_select_all ON public.customer_ratings
  FOR SELECT USING (true);

DROP POLICY IF EXISTS customer_ratings_insert_tech ON public.customer_ratings;
CREATE POLICY customer_ratings_insert_tech ON public.customer_ratings
  FOR INSERT WITH CHECK (
    auth.uid() = technician_id
    AND EXISTS (
      SELECT 1 FROM public.jobs j
      WHERE j.id = customer_ratings.job_id
        AND j.technician_id = auth.uid()
        AND j.customer_id = customer_ratings.customer_id
        AND j.status = 'completed'
    )
  );

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS avg_customer_rating numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS customer_ratings_count int NOT NULL DEFAULT 0;

CREATE OR REPLACE FUNCTION public.recalc_customer_rating()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE _cid uuid;
BEGIN
  _cid := COALESCE(NEW.customer_id, OLD.customer_id);
  UPDATE public.profiles p
    SET avg_customer_rating = COALESCE((SELECT ROUND(AVG(stars)::numeric,2) FROM public.customer_ratings WHERE customer_id = _cid), 0),
        customer_ratings_count = COALESCE((SELECT COUNT(*) FROM public.customer_ratings WHERE customer_id = _cid), 0)
    WHERE p.id = _cid;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_recalc_customer_rating ON public.customer_ratings;
CREATE TRIGGER trg_recalc_customer_rating
AFTER INSERT OR UPDATE OR DELETE ON public.customer_ratings
FOR EACH ROW EXECUTE FUNCTION public.recalc_customer_rating();

-- Successful missions count helper
CREATE OR REPLACE FUNCTION public.get_tech_completed_count(_tech uuid)
RETURNS int
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COUNT(*)::int FROM public.jobs WHERE technician_id = _tech AND status = 'completed'
$$;

-- Allow tech to mark in_progress / completed via existing update policy (technician_id stays = auth.uid())
-- No policy change needed.