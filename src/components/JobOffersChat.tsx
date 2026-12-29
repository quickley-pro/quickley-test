import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { useLanguage } from "@/hooks/useLanguage";
import { MessageCircle, Phone } from "lucide-react";

interface Offer {
  id: string;
  job_id: string;
  technician_id: string;
  customer_id: string;
  price: number;
  message: string | null;
  status: string;
  created_at: string;
}

interface TechInfo {
  id: string;
  full_name: string | null;
  phone: string | null;
  avg_rating: number;
  ratings_count: number;
  profession?: string | null;
  completed_count?: number;
}

/**
 * Offers list panel. Chat is now a separate full-screen route at /chat/:jobId/:otherId.
 */
export function JobOffersChat({
  jobId,
  jobStatus,
  customerId,
  userId,
  role,
  suggestedBudget,
}: {
  jobId: string;
  jobStatus: string;
  jobTitle?: string;
  customerId: string;
  userId: string;
  role: "customer" | "technician";
  suggestedBudget?: number | null;
  acceptedPrice?: number | null;
  customerInfo?: { full_name?: string | null; phone?: string | null } | null;
}) {
  const { t } = useLanguage();
  const [offers, setOffers] = useState<Offer[]>([]);
  const [techs, setTechs] = useState<Record<string, TechInfo>>({});
  const [price, setPrice] = useState("");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const load = async () => {
    const { data } = await supabase
      .from("offers")
      .select("*")
      .eq("job_id", jobId)
      .order("created_at", { ascending: false });
    const list = (data as Offer[]) ?? [];
    setOffers(list);
    const techIds = Array.from(new Set(list.map(o => o.technician_id)));
    if (techIds.length) {
      const { data: ps } = await supabase
        .from("technicians_public")
        .select("id, full_name, avg_rating, ratings_count, profession")
        .in("id", techIds);
      const { data: contacts } = await supabase.rpc("get_job_contacts", {
        _job_ids: [jobId],
      });
      const contactById = new Map((contacts ?? []).map((contact) => [contact.id, contact]));
      const map: Record<string, TechInfo> = {};
      (ps ?? []).forEach((p) => {
        map[p.id] = {
          ...p,
          phone: contactById.get(p.id)?.phone ?? null,
        };
      });
      // Fetch completed-job counts in parallel via RPC
      await Promise.all(techIds.map(async (tid) => {
        const { data: cnt } = await supabase.rpc("get_tech_completed_count", { _tech: tid });
        if (map[tid]) map[tid].completed_count = (cnt as number) ?? 0;
      }));
      setTechs(map);
    }
  };

  useEffect(() => {
    load();
    const ch = supabase
      .channel(`offers-${jobId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "offers", filter: `job_id=eq.${jobId}` }, () => load())
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [jobId]);

  async function submitOffer(e: React.FormEvent) {
    e.preventDefault();
    const p = Number(price);
    if (!p || p <= 0) { toast.error(t("أدخل سعر صحيح", "Enter a valid price")); return; }
    setSubmitting(true);
    const { error } = await supabase.from("offers").insert({
      job_id: jobId,
      technician_id: userId,
      customer_id: customerId,
      price: p,
      message: note.trim() || null,
    });
    setSubmitting(false);
    if (error) { toast.error(error.message); return; }
    toast.success(t("تم إرسال عرضك للعميل", "Your offer was sent to the customer"));
    setPrice(""); setNote("");
  }

  const myOffer = role === "technician" ? offers.find(o => o.technician_id === userId) : null;
  const canTechOffer = role === "technician" && jobStatus === "open" && !myOffer;

  return (
    <div className="mt-3 rounded-2xl bg-muted/40 p-3 space-y-3">
      {role === "technician" && canTechOffer && (
        <form onSubmit={submitOffer} className="space-y-2">
          <p className="text-xs font-semibold text-primary">{t("قدّم عرضك للعميل", "Make an offer to the customer")}</p>
          {suggestedBudget && (
            <p className="text-[11px] text-muted-foreground">{t("الميزانية المقترحة:", "Suggested budget:")} {suggestedBudget} {t("ج.م", "EGP")}</p>
          )}
          <div className="flex gap-2">
            <Input
              type="number"
              placeholder={t("السعر بالجنيه", "Price in EGP")}
              value={price}
              onChange={e => setPrice(e.target.value)}
              required
              className="bg-background"
            />
            <Button type="submit" size="sm" disabled={submitting}>
              {submitting ? "..." : t("إرسال", "Send")}
            </Button>
          </div>
          <Input
            placeholder={t("رسالة قصيرة (اختياري)", "Short message (optional)")}
            value={note}
            onChange={e => setNote(e.target.value)}
            className="bg-background"
          />
        </form>
      )}

      {role === "technician" && myOffer && (
        <div className="rounded-xl bg-background p-2.5 text-xs flex items-center justify-between gap-2 flex-wrap">
          <div>
            <span className="font-semibold text-primary">{t("عرضك:", "Your offer:")} </span>
            {myOffer.price} {t("ج.م", "EGP")} ·{" "}
            <span className={
              myOffer.status === "accepted" ? "text-mint font-semibold" :
              myOffer.status === "rejected" ? "text-destructive" : "text-amber-600"
            }>
              {myOffer.status === "accepted" ? t("مقبول ✅", "Accepted ✅") : myOffer.status === "rejected" ? t("مرفوض", "Rejected") : t("بانتظار رد العميل", "Awaiting customer response")}
            </span>
          </div>
          <Link to="/chat/$jobId/$otherId" params={{ jobId, otherId: customerId }}>
            <Button size="sm" variant="outline" type="button">
              <MessageCircle className="h-3.5 w-3.5 ml-1" /> {t("فتح المحادثة", "Open chat")}
            </Button>
          </Link>
        </div>
      )}

      {role === "customer" && (
        offers.length === 0 ? (
          <p className="text-xs text-muted-foreground text-center py-2">{t("لا توجد عروض بعد. الفنيون في طريقهم...", "No offers yet. Technicians are on their way...")}</p>
        ) : (
          <div className="space-y-2">
            <p className="text-xs font-semibold text-primary">{t("العروض المُقدّمة", "Offers received")} ({offers.length})</p>
            {offers.map(o => {
              const technician = techs[o.technician_id];
              const accepted = o.status === "accepted";
              return (
                <div key={o.id} className="rounded-xl bg-background p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div>
                      <div className="font-semibold text-primary text-sm">{technician?.full_name ?? t("فني", "Technician")}</div>
                      <div className="text-[11px] text-muted-foreground flex items-center gap-2">
                        <span>⭐ {technician?.avg_rating?.toFixed(1) ?? "0.0"} ({technician?.ratings_count ?? 0})</span>
                        <span>·</span>
                        <span className="text-mint font-semibold">✓ {technician?.completed_count ?? 0} {t("مهمة ناجحة", "successful jobs")}</span>
                      </div>
                    </div>
                    <div className="text-lg font-bold text-cyber">{o.price} {t("ج.م", "EGP")}</div>
                  </div>
                  {o.message && <p className="text-xs text-foreground bg-muted/50 rounded p-2">{o.message}</p>}
                  <div className="flex flex-wrap gap-2">
                    <Link to="/chat/$jobId/$otherId" params={{ jobId, otherId: o.technician_id }}>
                      <Button size="sm" type="button" className="text-white border-0" style={{ background: "#3EA1DB" }}>
                        <MessageCircle className="h-3.5 w-3.5 ml-1" /> {t("فتح المحادثة", "Open chat")}
                      </Button>
                    </Link>
                    {accepted && technician?.phone && (
                      <a href={`tel:${technician.phone}`}>
                        <Button size="sm" variant="outline" type="button">
                          <Phone className="h-3.5 w-3.5 ml-1" /> {t("اتصال", "Call")}
                        </Button>
                      </a>
                    )}
                    {o.status === "accepted" && <span className="text-xs text-mint font-semibold self-center">✅ {t("مقبول", "Accepted")}</span>}
                    {o.status === "rejected" && <span className="text-xs text-destructive self-center">{t("مرفوض", "Rejected")}</span>}
                    {o.status === "pending" && jobStatus === "open" && (
                      <span className="text-[11px] text-muted-foreground self-center">{t("افتح المحادثة لقبول العرض", "Open chat to accept the offer")}</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )
      )}
    </div>
  );
}
