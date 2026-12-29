"use client";

import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ArrowRight, Phone, Send, User, CheckCircle2, XCircle, Play, Square, AlertTriangle, Clock3 } from "lucide-react";
import { toast } from "sonner";
import confetti from "canvas-confetti";
import { RatingDialog } from "@/components/RatingDialog";
import { CustomerRatingDialog } from "@/components/CustomerRatingDialog";
import { useLanguage } from "@/hooks/useLanguage";

export const Route = createFileRoute("/chat/$jobId/$otherId")({
  component: ChatScreen,
});

interface Msg {
  id: string;
  job_id: string;
  sender_id: string;
  receiver_id: string;
  body: string;
  created_at: string;
}

function ChatScreen() {
  const { jobId, otherId } = Route.useParams();
  const { user, role } = useAuth();
  const { language, t } = useLanguage();
  const navigate = useNavigate();
  const userId = user?.id ?? "";

  const [other, setOther] = useState<any>(null);
  const [job, setJob] = useState<any>(null);
  const [offer, setOffer] = useState<any>(null);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [showRate, setShowRate] = useState(false);
  const [showCustRate, setShowCustRate] = useState(false);
  const [etaInput, setEtaInput] = useState("");
  const [savingEta, setSavingEta] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!userId) return;
    (async () => {
      const [{ data: names }, { data: contacts }, { data: j }] = await Promise.all([
        supabase.rpc("get_related_profile_names", { _profile_ids: [otherId] }),
        supabase.rpc("get_job_contacts", { _job_ids: [jobId] }),
        supabase.from("jobs").select("*").eq("id", jobId).maybeSingle(),
      ]);
      const otherProfile = names?.find((profile) => profile.id === otherId);
      const contact = contacts?.find((profile) => profile.id === otherId);
      setOther(
        otherProfile
          ? { ...otherProfile, phone: contact?.phone ?? null }
          : null,
      );
      setJob(j);
      if (j?.estimated_arrival_at) setEtaInput(toLocalDateTimeInput(j.estimated_arrival_at));

      const techId = role === "technician" ? userId : otherId;
      const custId = role === "technician" ? otherId : userId;
      const { data: o } = await supabase.from("offers")
        .select("*")
        .eq("job_id", jobId)
        .eq("technician_id", techId)
        .eq("customer_id", custId)
        .maybeSingle();
      setOffer(o);
    })();
  }, [jobId, otherId, userId, role]);

  useEffect(() => {
    if (!userId) return;
    const load = async () => {
      const { data } = await supabase.from("messages")
        .select("*")
        .eq("job_id", jobId)
        .or(`and(sender_id.eq.${userId},receiver_id.eq.${otherId}),and(sender_id.eq.${otherId},receiver_id.eq.${userId})`)
        .order("created_at", { ascending: true });
      setMsgs((data as Msg[]) ?? []);
      setTimeout(() => endRef.current?.scrollIntoView({ behavior: "smooth" }), 100);
    };
    load();

    const ch = supabase.channel(`chat-${jobId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter: `job_id=eq.${jobId}` }, (p) => {
        const m = p.new as Msg;
        if ((m.sender_id === userId && m.receiver_id === otherId) || (m.sender_id === otherId && m.receiver_id === userId)) {
          setMsgs(prev => [...prev, m]);
          setTimeout(() => endRef.current?.scrollIntoView({ behavior: "smooth" }), 100);
        }
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "jobs", filter: `id=eq.${jobId}` }, (p) => {
        setJob(p.new);
        if (p.new.status === "completed") {
          if (role === "customer") setShowRate(true);
          if (role === "technician") setShowCustRate(true);
        }
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "offers", filter: `job_id=eq.${jobId}` }, (p) => {
        if (offer && p.new.id === offer.id) setOffer(p.new);
      })
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [jobId, userId, otherId, offer?.id, role]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const body = text.trim();
    if (!body) return;
    setText("");
    const { error } = await supabase.from("messages").insert({
      job_id: jobId, sender_id: userId, receiver_id: otherId, body,
    });
    if (error) { toast.error(error.message); setText(body); }
  }

  async function accept() {
    if (!offer) return;
    const { error } = await supabase.from("jobs")
      .update({ technician_id: offer.technician_id, status: "assigned", price: offer.price })
      .eq("id", jobId);
    if (error) return toast.error(error.message);
    await supabase.from("offers").update({ status: "accepted" }).eq("id", offer.id);
    confetti({ particleCount: 150, spread: 70, origin: { y: 0.6 } });
    toast.success(t("تم قبول العرض!", "Offer accepted!"));
  }

  async function saveEta(e: React.FormEvent) {
    e.preventDefault();
    if (!etaInput) return;
    setSavingEta(true);
    const { error } = await supabase.rpc("set_job_eta", {
      _job_id: jobId,
      _estimated_arrival_at: new Date(etaInput).toISOString(),
    });
    setSavingEta(false);
    if (error) return toast.error(error.message);
    toast.success(t("تم تحديث موعد الوصول التقديري", "Estimated arrival updated"));
  }

  const isAssignedTech = role === "technician" && job?.technician_id === userId;
  const isLosingTech = role === "technician" && job?.status !== "open" && job?.technician_id !== userId;

  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-background" dir={language === "ar" ? "rtl" : "ltr"}>
      <header className="flex items-center gap-3 px-3 pt-[calc(0.625rem+env(safe-area-inset-top))] pb-2.5 text-white shrink-0" style={{ background: "var(--gradient-accent)" }}>
        <button onClick={() => navigate({ to: "/chats" })} className="h-9 w-9 rounded-full hover:bg-white/10 flex items-center justify-center">
          <ArrowRight className="h-5 w-5" />
        </button>
        <div className="h-10 w-10 rounded-full bg-white/20 flex items-center justify-center shrink-0">
          <User className="h-5 w-5" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="font-bold truncate">{other?.full_name || t("مستخدم", "User")}</div>
          <div className="text-[10px] opacity-90">{job?.title}</div>
        </div>
        {offer?.status === "accepted" && other?.phone && (
          <a href={`tel:${other.phone}`} className="h-9 w-9 rounded-full hover:bg-white/10 flex items-center justify-center">
            <Phone className="h-5 w-5" />
          </a>
        )}
      </header>

      {isLosingTech && (
        <div className="bg-destructive/10 text-destructive px-4 py-2 text-xs text-center font-bold border-b border-destructive/20 flex items-center justify-center gap-2">
          <AlertTriangle className="h-4 w-4" />
          {t("عذراً، هذا الطلب لم يعد متاحاً. تم اختيار فني آخر.", "Sorry, this request is no longer available. Another technician was selected.")}
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {offer && (
          <div className="glass rounded-2xl p-4 mb-4 border-primary/20">
            <div className="flex justify-between items-center">
              <span className="text-sm font-bold">{t("عرض السعر:", "Offer price:")}</span>
              <span className="text-xl font-black text-primary">{offer.price} {t("ج.م", "EGP")}</span>
            </div>
            {role === "customer" && job?.status === "open" && (
              <Button onClick={accept} className="w-full mt-3 accent-gradient text-white border-0">{t("قبول العرض وبدء العمل", "Accept offer and start work")}</Button>
            )}
            {isAssignedTech && job?.status === "assigned" && (
              <>
                <form onSubmit={saveEta} className="mt-4 space-y-2 rounded-xl border p-3">
                  <label htmlFor="job-eta" className="flex items-center gap-2 text-sm font-semibold">
                    <Clock3 className="h-4 w-4 text-primary" />
                    {t("موعد الوصول التقديري", "Estimated arrival")}
                  </label>
                  <Input
                    id="job-eta"
                    type="datetime-local"
                    required
                    min={toLocalDateTimeInput(
                      new Date(Math.ceil(Date.now() / 60_000) * 60_000).toISOString(),
                    )}
                    max={toLocalDateTimeInput(new Date(Date.now() + 12 * 60 * 60 * 1000).toISOString())}
                    value={etaInput}
                    onChange={(event) => setEtaInput(event.target.value)}
                  />
                  <p className="text-xs text-muted-foreground">
                    {t("هذا تقدير يدوي وليس تتبعًا مباشرًا.", "This is a manual estimate, not live tracking.")}
                  </p>
                  <Button type="submit" variant="outline" className="w-full" disabled={savingEta}>
                    {savingEta ? t("جاري الحفظ...", "Saving...") : t("حفظ موعد الوصول", "Save arrival estimate")}
                  </Button>
                </form>
                <Button onClick={() => supabase.from("jobs").update({ status: "in_progress" }).eq("id", jobId)} className="w-full mt-3 bg-mint text-white border-0">
                  <Play className="h-4 w-4 ml-1" /> {t("بدء العمل الآن", "Start work now")}
                </Button>
              </>
            )}
            {isAssignedTech && job?.status === "in_progress" && (
              <Button onClick={() => {
                const p = prompt(t("السعر النهائي المتفق عليه:", "Agreed final price:"), job.price);
                if (p) supabase.from("jobs").update({ status: "completed", price: Number(p) }).eq("id", jobId);
              }} className="w-full mt-3 bg-primary text-white border-0">
                <Square className="h-4 w-4 ml-1" /> {t("إنهاء العمل", "Complete work")}
              </Button>
            )}
          </div>
        )}

        {msgs.map((m) => (
          <div key={m.id} className={`flex ${m.sender_id === userId ? "justify-end" : "justify-start"}`}>
            <div className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm shadow-sm ${
              m.sender_id === userId ? "bg-primary text-primary-foreground rounded-tr-none" : "bg-card text-foreground rounded-tl-none border"
            }`}>
              {m.body}
            </div>
          </div>
        ))}
        <div ref={endRef} />
      </div>

      <form onSubmit={send} className="p-3 bg-card border-t flex gap-2" style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 90px)" }}>
        <Input
          value={text}
          onChange={e => setText(e.target.value)}
          placeholder={isLosingTech ? t("المحادثة مغلقة", "Chat is closed") : t("اكتب رسالة...", "Write a message...")}
          disabled={isLosingTech || job?.status === "completed"}
          className="rounded-full bg-muted border-0"
        />
        <Button type="submit" size="icon" disabled={!text.trim() || isLosingTech || job?.status === "completed"} className="rounded-full shrink-0 accent-gradient text-white border-0">
          <Send className="h-4 w-4" />
        </Button>
      </form>

      {job && (
        <>
          <RatingDialog open={showRate} onOpenChange={setShowRate} jobId={jobId} technicianId={job.technician_id!} customerId={userId} />
          <CustomerRatingDialog open={showCustRate} onOpenChange={setShowCustRate} jobId={jobId} technicianId={userId} customerId={job.customer_id} />
        </>
      )}
    </div>
  );
}

function toLocalDateTimeInput(value: string) {
  const date = new Date(value);
  const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return localDate.toISOString().slice(0, 16);
}