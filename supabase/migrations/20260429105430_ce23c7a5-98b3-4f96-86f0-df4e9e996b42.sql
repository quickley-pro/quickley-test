
-- 1) Multi-specialty support on profiles
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS specialties text[] NOT NULL DEFAULT '{}';

-- Backfill from existing single specialty
UPDATE public.profiles
  SET specialties = ARRAY[specialty]
  WHERE specialty IS NOT NULL
    AND (specialties IS NULL OR array_length(specialties, 1) IS NULL);

CREATE INDEX IF NOT EXISTS idx_profiles_specialties ON public.profiles USING GIN (specialties);

-- 2) Ratings
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS avg_rating numeric(3,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS ratings_count integer NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS public.ratings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id uuid NOT NULL REFERENCES public.jobs(id) ON DELETE CASCADE,
  customer_id uuid NOT NULL,
  technician_id uuid NOT NULL,
  stars integer NOT NULL CHECK (stars BETWEEN 1 AND 5),
  comment text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (job_id, customer_id)
);

ALTER TABLE public.ratings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS ratings_insert_customer ON public.ratings;
CREATE POLICY ratings_insert_customer ON public.ratings
  FOR INSERT WITH CHECK (
    auth.uid() = customer_id
    AND EXISTS (
      SELECT 1 FROM public.jobs j
      WHERE j.id = job_id
        AND j.customer_id = auth.uid()
        AND j.technician_id = ratings.technician_id
        AND j.status = 'completed'
    )
  );

DROP POLICY IF EXISTS ratings_select_all ON public.ratings;
CREATE POLICY ratings_select_all ON public.ratings
  FOR SELECT USING (true);

DROP POLICY IF EXISTS ratings_admin_update ON public.ratings;
CREATE POLICY ratings_admin_update ON public.ratings
  FOR UPDATE TO authenticated USING (public.is_admin(auth.uid()));

-- Trigger to keep profiles.avg_rating / ratings_count in sync
CREATE OR REPLACE FUNCTION public.recalc_tech_rating()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _tid uuid;
BEGIN
  _tid := COALESCE(NEW.technician_id, OLD.technician_id);
  UPDATE public.profiles p
    SET avg_rating = COALESCE((SELECT ROUND(AVG(stars)::numeric, 2) FROM public.ratings WHERE technician_id = _tid), 0),
        ratings_count = COALESCE((SELECT COUNT(*) FROM public.ratings WHERE technician_id = _tid), 0)
    WHERE p.id = _tid;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_ratings_recalc ON public.ratings;
CREATE TRIGGER trg_ratings_recalc
  AFTER INSERT OR UPDATE OR DELETE ON public.ratings
  FOR EACH ROW EXECUTE FUNCTION public.recalc_tech_rating();

-- 3) Complaints
CREATE TABLE IF NOT EXISTS public.complaints (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  name text,
  phone text NOT NULL,
  message text NOT NULL,
  user_role text,
  status text NOT NULL DEFAULT 'open',
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.complaints ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS complaints_insert_own ON public.complaints;
CREATE POLICY complaints_insert_own ON public.complaints
  FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS complaints_select_own ON public.complaints;
CREATE POLICY complaints_select_own ON public.complaints
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS complaints_admin_select ON public.complaints;
CREATE POLICY complaints_admin_select ON public.complaints
  FOR SELECT TO authenticated USING (public.is_admin(auth.uid()));

DROP POLICY IF EXISTS complaints_admin_update ON public.complaints;
CREATE POLICY complaints_admin_update ON public.complaints
  FOR UPDATE TO authenticated USING (public.is_admin(auth.uid()));

-- 4) Update handle_new_user to also accept specialties array from metadata
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _role public.app_role;
  _specs text[];
BEGIN
  _role := COALESCE((NEW.raw_user_meta_data->>'role')::public.app_role, 'customer');

  -- Parse specialties: prefer array, fall back to single 'specialty'
  IF (NEW.raw_user_meta_data ? 'specialties') THEN
    SELECT array_agg(value::text)
      INTO _specs
      FROM jsonb_array_elements_text(NEW.raw_user_meta_data->'specialties');
  ELSIF (NEW.raw_user_meta_data->>'specialty') IS NOT NULL THEN
    _specs := ARRAY[NEW.raw_user_meta_data->>'specialty'];
  ELSE
    _specs := '{}';
  END IF;

  INSERT INTO public.profiles (id, email, full_name, phone, specialty, specialties, city, status)
  VALUES (
    NEW.id,
    NEW.email,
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
END $$;

-- Make sure trigger exists on auth.users
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 5) Allow technicians to see open jobs matching ANY of their specialties
DROP POLICY IF EXISTS jobs_select_open_for_matching_techs ON public.jobs;
CREATE POLICY jobs_select_open_for_matching_techs ON public.jobs
  FOR SELECT USING (
    status = 'open'
    AND public.has_role(auth.uid(), 'technician')
    AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.status = 'active'
        AND (
          jobs.specialty = ANY(p.specialties)
          OR jobs.specialty = p.specialty
        )
    )
  );

-- 6) Phone reveal: assigned technician can read customer profile (only customer's contact info)
-- Add a SELECT policy: technicians see customer profile of jobs they were assigned to
DROP POLICY IF EXISTS profiles_select_assigned_customer ON public.profiles;
CREATE POLICY profiles_select_assigned_customer ON public.profiles
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.jobs j
      WHERE j.customer_id = profiles.id
        AND j.technician_id = auth.uid()
        AND j.status IN ('assigned','completed')
    )
  );

-- 7) Allow customer to read assigned technician's profile (for ratings + tech info)
DROP POLICY IF EXISTS profiles_select_for_my_jobs_tech ON public.profiles;
CREATE POLICY profiles_select_for_my_jobs_tech ON public.profiles
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.jobs j
      WHERE j.technician_id = profiles.id
        AND j.customer_id = auth.uid()
    )
  );
