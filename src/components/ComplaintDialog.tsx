import { useEffect, useState, type ReactNode } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useLanguage } from "@/hooks/useLanguage";
import { toast } from "sonner";

export function ComplaintDialog({ children }: { children: ReactNode }) {
  const { user, role } = useAuth();
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [phone, setPhone] = useState("");
  const [message, setMessage] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);

  // Auto-fill from the profile when the dialog opens.
  useEffect(() => {
    if (!open || !user) return;
    supabase.rpc("get_my_profile").then(({ data, error }) => {
      if (error) {
        console.error("Could not load the complaint contact profile.", error);
        toast.error(t("تعذّر تحميل بيانات الحساب", "Could not load account details"));
        return;
      }
      setName(data?.full_name ?? "");
      setPhone(data?.phone ?? "");
    });
  }, [open, user, t]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!user) { toast.error(t("سجّل الدخول لإرسال الشكوى", "Log in to submit a complaint")); return; }
    if (phone.trim().length < 6 || message.trim().length < 5) {
      toast.error(t("رقم الجوال أو نص الشكوى غير مكتمل", "The phone number or complaint is incomplete"));
      return;
    }
    setBusy(true);
    const { error } = await supabase.from("complaints").insert({
      user_id: user.id,
      name: name.trim() || null,
      phone: phone.trim(),
      message: message.trim(),
      user_role: role ?? null,
    });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success(t("تم إرسال شكواك بنجاح وسيتواصل معك الدعم قريباً", "Your complaint was submitted. Support will contact you soon."));
    setOpen(false);
    setMessage("");
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="glass-strong border-0">
        <DialogHeader>
          <DialogTitle>{t("إرسال شكوى", "Submit a complaint")}</DialogTitle>
          <DialogDescription>{t("سيصل بلاغك مباشرة إلى إدارة Quickley وسنتواصل معك في أقرب وقت.", "Your report will go directly to the Quickley team, and we’ll contact you as soon as possible.")}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-3">
          <div>
            <Label>{t("الاسم", "Name")}</Label>
            <Input readOnly value={name} maxLength={120} placeholder="—" className="bg-muted/50 cursor-not-allowed" />
            <p className="mt-1 text-[11px] text-muted-foreground">{t("تم جلبه من حسابك", "Loaded from your account")}</p>
          </div>
          <div>
            <Label>{t("رقم الجوال للتواصل", "Contact phone number")}</Label>
            <Input readOnly dir="ltr" value={phone} required maxLength={30} placeholder="—" className="bg-muted/50 cursor-not-allowed" />
            <p className="mt-1 text-[11px] text-muted-foreground">{t("تم جلبه من حسابك", "Loaded from your account")}</p>
          </div>
          <div>
            <Label>{t("تفاصيل الشكوى", "Complaint details")}</Label>
            <Textarea value={message} onChange={e => setMessage(e.target.value)} required rows={4} maxLength={1000} />
          </div>
          <Button type="submit" className="w-full accent-gradient text-white border-0" disabled={busy}>
            {busy ? t("جاري الإرسال...", "Submitting...") : t("إرسال الشكوى", "Submit complaint")}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
