import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { ArrowRight, MessageCircle, Phone, MapPin, Clock, CheckCircle2 } from "lucide-react";
import { SPECIALTIES } from "@/lib/specialties";
import { useLanguage } from "@/hooks/useLanguage";
import { LoadingIndicator } from "@/components/LoadingIndicator";

export const Route = createFileRoute("/records")({
  component: RecordsPage,
});

const SCHEDULE_LABELS: Record<string, { ar: string; en: string }> = {
  now: { ar: "الآن", en: "Now" },
  tomorrow: { ar: "غداً", en: "Tomorrow" },
  other: { ar: "موعد آخر", en: "Another time" },
};
const STATUS_LABEL: Record<string, { ar: string; en: string; className: string }> = {
  assigned: {
    ar: "مُسندة",
    en: "Assigned",
    className: "bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-200",
  },
  in_progress: {
    ar: "جارٍ التنفيذ",
    en: "In progress",
    className: "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-200",
  },
  pending_confirmation: {
    ar: "بانتظار تأكيد العميل",
    en: "Awaiting customer confirmation",
    className: "bg-pink-100 text-pink-800 dark:bg-pink-950/60 dark:text-pink-200",
  },
  completed: {
    ar: "مكتملة ✅",
    en: "Completed ✅",
    className: "bg-green-100 text-green-800 dark:bg-green-950/60 dark:text-green-200",
  },
};

function RecordsPage() {
  const { user, role, loading } = useAuth();
  const { language, t } = useLanguage();
  const nav = useNavigate();
  const [jobs, setJobs] = useState<any[]>([]);
  const [profiles, setProfiles] = useState<Record<string, any>>({});
  const [tab, setTab] = useState<"active" | "done">("active");

  useEffect(() => {
    if (!loading && (!user || role !== "technician")) nav({ to: "/" });
  }, [user, role, loading, nav]);

  useEffect(() => {
    if (!user) return;
    (async () => {
      const { data } = await supabase
        .from("jobs")
        .select("*")
        .eq("technician_id", user.id)
        .in("status", ["assigned", "in_progress", "pending_confirmation", "completed"])
        .order("created_at", { ascending: false });
      const list = data ?? [];
      setJobs(list);
      const { data: contacts } = await supabase.rpc("get_job_contacts", {
        _job_ids: list.map((job: any) => job.id),
      });
      const map: Record<string, any> = {};
      (contacts ?? []).forEach((contact) => {
        map[contact.id] = contact;
      });
      setProfiles(map);
    })();
  }, [user]);

  if (loading || !user) return <LoadingIndicator fullscreen />;

  const active = jobs.filter((j) => j.status !== "completed");
  const done = jobs.filter((j) => j.status === "completed");
  const list = tab === "active" ? active : done;

  return (
    <div className="min-h-screen pb-32" dir={language === "ar" ? "rtl" : "ltr"}>
      <header
        className="sticky top-[env(safe-area-inset-top)] z-30 flex items-center gap-3 px-3 py-3 text-white"
        style={{ background: "var(--gradient-accent)" }}
      >
        <button
          onClick={() => nav({ to: "/technician" })}
          aria-label={t("رجوع", "Back")}
          className="h-9 w-9 rounded-full hover:bg-white/15 flex items-center justify-center"
        >
          <ArrowRight className="h-5 w-5" />
        </button>
        <h1 className="text-lg font-bold">{t("سجلاتي", "My records")}</h1>
      </header>

      <div className="max-w-2xl mx-auto px-3 mt-3">
        <div className="flex gap-1 p-1 rounded-2xl bg-muted/60 mb-4">
          <button
            onClick={() => setTab("active")}
            className={`flex-1 py-2 text-sm rounded-xl font-semibold transition ${tab === "active" ? "bg-card shadow-sm text-primary" : "text-muted-foreground"}`}
          >
            {t("نشطة", "Active")} ({active.length})
          </button>
          <button
            onClick={() => setTab("done")}
            className={`flex-1 py-2 text-sm rounded-xl font-semibold transition ${tab === "done" ? "bg-card shadow-sm text-primary" : "text-muted-foreground"}`}
          >
            {t("مكتملة", "Completed")} ({done.length})
          </button>
        </div>

        {list.length === 0 ? (
          <div className="rounded-2xl border-2 border-dashed border-border bg-card/50 p-10 text-center text-sm text-muted-foreground">
            {t("لا توجد طلبات هنا بعد.", "No requests here yet.")}
          </div>
        ) : (
          <div className="space-y-3">
            {list.map((j) => {
              const cust = profiles[j.customer_id];
              const sp = SPECIALTIES.find((s) => s.id === j.specialty);
              const st = STATUS_LABEL[j.status] ?? {
                ar: j.status,
                en: j.status,
                className: "bg-muted text-muted-foreground",
              };
              return (
                <div key={j.id} className="rounded-2xl bg-card border border-border p-4 shadow-sm">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xl">{sp?.icon}</span>
                        <h3 className="font-bold text-primary truncate">{j.title}</h3>
                      </div>
                      <div className="text-xs text-muted-foreground mt-1">
                        {cust?.full_name ?? t("العميل", "Customer")}
                      </div>
                    </div>
                    <span
                      className={`text-[11px] font-bold px-2.5 py-1 rounded-full whitespace-nowrap ${st.className}`}
                    >
                      {language === "ar" ? st.ar : st.en}
                    </span>
                  </div>
                  <div className="mt-3 space-y-1.5 text-xs text-foreground">
                    {j.address && (
                      <div className="flex items-start gap-1.5">
                        <MapPin className="h-3.5 w-3.5 mt-0.5 text-muted-foreground" />
                        <span>{j.address}</span>
                      </div>
                    )}
                    {j.schedule_pref && (
                      <div className="flex items-center gap-1.5">
                        <Clock className="h-3.5 w-3.5 text-muted-foreground" />
                        <span>
                          {SCHEDULE_LABELS[j.schedule_pref]?.[language] ?? j.schedule_pref}
                        </span>
                      </div>
                    )}
                    {j.price && (
                      <div className="flex items-center gap-1.5">
                        <CheckCircle2 className="h-3.5 w-3.5 text-mint" />
                        <span className="font-bold">
                          {j.price} {t("ج.م", "EGP")}
                        </span>
                      </div>
                    )}
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Link
                      to="/chat/$jobId/$otherId"
                      params={{ jobId: j.id, otherId: j.customer_id }}
                    >
                      <Button
                        size="sm"
                        className="text-white border-0"
                        style={{ background: "#3EA1DB" }}
                      >
                        <MessageCircle className="h-3.5 w-3.5 ml-1" /> {t("المحادثة", "Chat")}
                      </Button>
                    </Link>
                    {cust?.phone && j.status !== "completed" && (
                      <a href={`tel:${cust.phone}`}>
                        <Button size="sm" variant="outline">
                          <Phone className="h-3.5 w-3.5 ml-1" /> {t("اتصال", "Call")}
                        </Button>
                      </a>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
