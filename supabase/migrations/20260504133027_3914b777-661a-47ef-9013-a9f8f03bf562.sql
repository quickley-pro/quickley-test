
-- OFFERS TABLE
CREATE TABLE IF NOT EXISTS public.offers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id uuid NOT NULL,
  technician_id uuid NOT NULL,
  customer_id uuid NOT NULL,
  price numeric NOT NULL CHECK (price > 0),
  message text,
  status text NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_offers_job ON public.offers(job_id);
CREATE INDEX IF NOT EXISTS idx_offers_tech ON public.offers(technician_id);

ALTER TABLE public.offers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS offers_admin_all ON public.offers;
CREATE POLICY offers_admin_all ON public.offers FOR ALL TO authenticated
  USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));

DROP POLICY IF EXISTS offers_tech_insert ON public.offers;
CREATE POLICY offers_tech_insert ON public.offers FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = technician_id
    AND public.has_role(auth.uid(), 'technician'::public.app_role)
    AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.status = 'active'::public.tech_status
    )
    AND EXISTS (
      SELECT 1 FROM public.jobs j
      WHERE j.id = job_id AND j.status = 'open' AND j.customer_id = offers.customer_id
    )
  );

DROP POLICY IF EXISTS offers_tech_update_own ON public.offers;
CREATE POLICY offers_tech_update_own ON public.offers FOR UPDATE TO authenticated
  USING (auth.uid() = technician_id AND status = 'pending')
  WITH CHECK (auth.uid() = technician_id);

DROP POLICY IF EXISTS offers_select_participants ON public.offers;
CREATE POLICY offers_select_participants ON public.offers FOR SELECT TO authenticated
  USING (auth.uid() = technician_id OR auth.uid() = customer_id);

DROP POLICY IF EXISTS offers_customer_update ON public.offers;
CREATE POLICY offers_customer_update ON public.offers FOR UPDATE TO authenticated
  USING (auth.uid() = customer_id) WITH CHECK (auth.uid() = customer_id);

DROP TRIGGER IF EXISTS trg_offers_updated ON public.offers;
CREATE TRIGGER trg_offers_updated BEFORE UPDATE ON public.offers
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- MESSAGES TABLE
CREATE TABLE IF NOT EXISTS public.messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id uuid NOT NULL,
  sender_id uuid NOT NULL,
  receiver_id uuid NOT NULL,
  body text NOT NULL CHECK (length(trim(body)) > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_messages_job ON public.messages(job_id, created_at);

ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS messages_admin_select ON public.messages;
CREATE POLICY messages_admin_select ON public.messages FOR SELECT TO authenticated
  USING (public.is_admin(auth.uid()));

DROP POLICY IF EXISTS messages_select_participants ON public.messages;
CREATE POLICY messages_select_participants ON public.messages FOR SELECT TO authenticated
  USING (auth.uid() = sender_id OR auth.uid() = receiver_id);

-- Customer or technician can send only if an offer exists between them on this job.
DROP POLICY IF EXISTS messages_insert_participants ON public.messages;
CREATE POLICY messages_insert_participants ON public.messages FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = sender_id
    AND sender_id <> receiver_id
    AND EXISTS (
      SELECT 1 FROM public.offers o
      WHERE o.job_id = messages.job_id
        AND ((o.technician_id = auth.uid() AND o.customer_id = receiver_id)
          OR (o.customer_id = auth.uid() AND o.technician_id = receiver_id))
    )
  );

-- Realtime
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'offers'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.offers;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'messages'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;
  END IF;
END
$$;
ALTER TABLE public.offers REPLICA IDENTITY FULL;
ALTER TABLE public.messages REPLICA IDENTITY FULL;
