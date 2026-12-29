import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Star } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useLanguage } from "@/hooks/useLanguage";
import { toast } from "sonner";

export function CustomerRatingDialog({
  open, onOpenChange, jobId, technicianId, customerId, onSubmitted,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  jobId: string;
  technicianId: string;
  customerId: string;
  onSubmitted?: () => void;
}) {
  const { t } = useLanguage();
  const [stars, setStars] = useState(5);
  const [hover, setHover] = useState(0);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    const { error } = await supabase.from("customer_ratings").insert({
      job_id: jobId, technician_id: technicianId, customer_id: customerId,
      stars, comment: comment.trim() || null,
    });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success(t("شكراً لتقييمك!", "Thanks for your rating!"));
    onOpenChange(false);
    onSubmitted?.();
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="glass-strong border-0">
        <DialogHeader>
          <DialogTitle>{t("قيّم تعاون العميل", "Rate the customer")}</DialogTitle>
          <DialogDescription>{t("تقييمك يساعد الفنيين الآخرين على معرفة العملاء المتعاونين.", "Your rating helps other technicians identify cooperative customers.")}</DialogDescription>
        </DialogHeader>
        <div className="flex justify-center gap-1 py-3" dir="ltr">
          {[1,2,3,4,5].map(i => (
            <button key={i} type="button"
              onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(0)}
              onClick={() => setStars(i)} className="transition hover:scale-110">
              <Star className={`h-9 w-9 ${i <= (hover || stars) ? "fill-[oklch(var(--gold))] text-[oklch(var(--gold))]" : "text-muted-foreground"}`} />
            </button>
          ))}
        </div>
        <Textarea placeholder={t("ملاحظتك (اختياري)", "Your feedback (optional)")} value={comment} onChange={e => setComment(e.target.value)} rows={3} maxLength={500} />
        <Button onClick={submit} disabled={busy} className="w-full accent-gradient text-white border-0">
          {busy ? t("جاري الإرسال...", "Submitting...") : t("إرسال التقييم", "Submit rating")}
        </Button>
      </DialogContent>
    </Dialog>
  );
}
