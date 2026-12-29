-- Service categories with custom commission rates
CREATE TABLE IF NOT EXISTS public.service_categories (
  id text PRIMARY KEY,
  name text NOT NULL,
  icon text,
  commission_rate numeric NOT NULL DEFAULT 0.10 CHECK (commission_rate >= 0 AND commission_rate <= 1),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.service_categories ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS service_categories_read_all ON public.service_categories;
CREATE POLICY service_categories_read_all ON public.service_categories
  FOR SELECT USING (true);

DROP POLICY IF EXISTS service_categories_admin_insert ON public.service_categories;
CREATE POLICY service_categories_admin_insert ON public.service_categories
  FOR INSERT TO authenticated WITH CHECK (public.is_admin(auth.uid()));

DROP POLICY IF EXISTS service_categories_admin_update ON public.service_categories;
CREATE POLICY service_categories_admin_update ON public.service_categories
  FOR UPDATE TO authenticated USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));

DROP POLICY IF EXISTS service_categories_admin_delete ON public.service_categories;
CREATE POLICY service_categories_admin_delete ON public.service_categories
  FOR DELETE TO authenticated USING (public.is_admin(auth.uid()));

DROP TRIGGER IF EXISTS service_categories_touch ON public.service_categories;
CREATE TRIGGER service_categories_touch
  BEFORE UPDATE ON public.service_categories
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- System announcements / broadcast banner
CREATE TABLE IF NOT EXISTS public.announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  message text NOT NULL,
  active boolean NOT NULL DEFAULT true,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS announcements_read_all ON public.announcements;
CREATE POLICY announcements_read_all ON public.announcements
  FOR SELECT USING (true);

DROP POLICY IF EXISTS announcements_admin_insert ON public.announcements;
CREATE POLICY announcements_admin_insert ON public.announcements
  FOR INSERT TO authenticated WITH CHECK (public.is_admin(auth.uid()));

DROP POLICY IF EXISTS announcements_admin_update ON public.announcements;
CREATE POLICY announcements_admin_update ON public.announcements
  FOR UPDATE TO authenticated USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));

DROP POLICY IF EXISTS announcements_admin_delete ON public.announcements;
CREATE POLICY announcements_admin_delete ON public.announcements
  FOR DELETE TO authenticated USING (public.is_admin(auth.uid()));

-- Dispute reason on jobs (used when customer reports an issue after tech marks "done")
ALTER TABLE public.jobs ADD COLUMN IF NOT EXISTS dispute_reason text;