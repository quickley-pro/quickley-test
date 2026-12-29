-- Trigger: notify technician when their offer is accepted or rejected
CREATE OR REPLACE FUNCTION public.notify_on_offer_status()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE _job_title text;
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.status IS DISTINCT FROM OLD.status THEN
    SELECT title INTO _job_title FROM public.jobs WHERE id = NEW.job_id;
    IF NEW.status = 'accepted' THEN
      INSERT INTO public.notifications (user_id, type, title, body, link)
      VALUES (NEW.technician_id, 'offer_accepted', 'تم قبول عرضك! ✅',
              'تم قبول عرضك على طلب: ' || COALESCE(_job_title, ''),
              '/chat/' || NEW.job_id || '/' || NEW.customer_id);
    ELSIF NEW.status = 'rejected' THEN
      INSERT INTO public.notifications (user_id, type, title, body, link)
      VALUES (NEW.technician_id, 'offer_rejected', 'لم يتم اختيار عرضك',
              'عرضك على طلب "' || COALESCE(_job_title, '') || '" لم يتم قبوله.',
              '/technician');
    END IF;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_notify_on_offer_status ON public.offers;
CREATE TRIGGER trg_notify_on_offer_status
AFTER UPDATE ON public.offers
FOR EACH ROW EXECUTE FUNCTION public.notify_on_offer_status();

-- Trigger: notify receiver of a new message
CREATE OR REPLACE FUNCTION public.notify_on_new_message()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE _sender_name text;
BEGIN
  SELECT full_name INTO _sender_name FROM public.profiles WHERE id = NEW.sender_id;
  INSERT INTO public.notifications (user_id, type, title, body, link)
  VALUES (NEW.receiver_id, 'new_message', 'رسالة جديدة',
          COALESCE(_sender_name, 'مستخدم') || ': ' || LEFT(NEW.body, 80),
          '/chat/' || NEW.job_id || '/' || NEW.sender_id);
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_notify_on_new_message ON public.messages;
CREATE TRIGGER trg_notify_on_new_message
AFTER INSERT ON public.messages
FOR EACH ROW EXECUTE FUNCTION public.notify_on_new_message();