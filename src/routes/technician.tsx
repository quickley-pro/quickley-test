import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Logo } from "@/components/Logo";
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { SPECIALTIES } from "@/lib/specialties";
import { toast } from "sonner";
import { LogOut, Bell, Clock, Ban, Phone, Star, AlertCircle, ClipboardList } from "lucide-react";
import { ComplaintDialog } from "@/components/ComplaintDialog";
import { JobOffersChat } from "@/components/JobOffersChat";
import { useLanguage } from "@/hooks/useLanguage";
import { LoadingIndicator } from "@/components/LoadingIndicator";

export const Route = createFileRoute("/technician")({
  component: TechnicianDashboard,
});

interface Job {
  id: string; title: string; description: string;
  specialty: string; city: string | null; budget: number | null;
  status: string; created_at: string; customer_id: string;
  technician_id: string | null; price: number | null;
  address: string | null; schedule_pref: string | null; photo_url: string | null;
}

function TechnicianDashboard() {
  const { user, loading: authLoading, signOut } = useAuth();
  const { language, t } = useLanguage();
  const nav = useNavigate();
  const [jobs, setJobs] = useState<Job[]>([]);
  const [profile, setProfile] = useState<{ specialties: string[]; specialty: string | null; city: string | null; status: string; avg_rating: number; ratings_count: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [unread, setUnread] = useState(0);
  const [showBell, setShowBell] = useState(false);
  const [recent, setRecent] = useState<Job[]>([]);
  const profileRef = useRef(profile);
  const initializedAssignedJobsRef = useRef(false);
  const knownAssignedJobsRef = useRef(new Set<string>());
  profileRef.current = profile;

  useEffect(() => {
    if (!authLoading && !user) nav({ to: "/login" });
  }, [user, authLoading, nav]);

  useEffect(() => {
    if (!user) return;
    (async () => {
      const { data: p } = await supabase.from("profiles").select("specialties, specialty, city, status, avg_rating, ratings_count").eq("id", user.id).maybeSingle();
      const prof = p as any;
      setProfile(prof);
      if (prof?.status === "blocked") {
        toast.error(t("تم حظر حسابك من قبل الإدارة", "Your account has been blocked by the administration"));
        await signOut();
        nav({ to: "/login" });
        return;
      }
      if (prof?.status !== "active") {
        setLoading(false);
        return;
      }
      await loadJobs(prof);
    })();

    const channel = supabase
      .channel("jobs-feed")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "jobs" }, (payload) => {
        const j = payload.new as Job;
        const currentProfile = profileRef.current;
        const specs = currentProfile?.specialties ?? [];
        if (currentProfile?.status === "active" && j.status === "open" && specs.includes(j.specialty)) {
          setUnread(u => u + 1);
          setRecent(r => [j, ...r].slice(0, 8));
          loadJobs(profileRef.current);
        }
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "jobs" }, (payload) => {
        const j = payload.new as Job;
        if (
          j.status === "assigned" &&
          j.technician_id === user.id &&
          !knownAssignedJobsRef.current.has(j.id)
        ) {
          knownAssignedJobsRef.current.add(j.id);
        }
        loadJobs(profileRef.current);
      })
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [user, t]);

  async function loadJobs(prof: any) {
    if (!prof) return;
    setLoading(true);
    const { data, error } = await supabase
      .from("jobs")
      .select("*")
      .order("created_at", { ascending: false });
    if (error) toast.error(error.message);
    const loadedJobs = (data as Job[]) ?? [];
    if (!initializedAssignedJobsRef.current) {
      loadedJobs
        .filter(job => job.status === "assigned" && job.technician_id === user?.id)
        .forEach(job => knownAssignedJobsRef.current.add(job.id));
      initializedAssignedJobsRef.current = true;
    }
    setJobs(loadedJobs);
    setLoading(false);
  }

  async function complete(jobId: string) {
    const raw = window.prompt(t("أدخل السعر النهائي للخدمة:", "Enter the final service price:"));
    if (raw === null) return;
    const price = Number(raw);
    if (!price || price <= 0) { toast.error(t("سعر غير صالح", "Invalid price")); return; }
    const { error } = await supabase.from("jobs").update({ status: "pending_confirmation", price }).eq("id", jobId);
    if (error) { toast.error(error.message); return; }
    toast.success(t("تم إرسال طلب تأكيد الإنهاء للعميل", "A completion confirmation request was sent to the customer"));
    loadJobs(profile);
  }

  if (authLoading || !user) return <LoadingIndicator fullscreen />;

  if (profile && profile.status === "pending") {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <div className="max-w-md glass-strong rounded-3xl p-8 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
            <Clock className="h-7 w-7" />
          </div>
          <h1 className="mt-4 text-xl font-bold text-primary">{t("حسابك قيد المراجعة", "Your account is under review")}</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {t("شكراً لتسجيلك كفني في Quickley. سيتم تفعيل حسابك من قبل الإدارة قريباً، وعندها ستبدأ باستقبال الطلبات في جميع تخصصاتك فوراً.", "Thanks for registering as a Quickley technician. The administration will activate your account soon, and you’ll then start receiving requests in all your specialties.")}
          </p>
          <Button className="mt-6" variant="outline" onClick={async () => { await signOut(); nav({ to: "/" }); }}>
            <LogOut className="h-4 w-4 ml-1" /> {t("خروج", "Sign out")}
          </Button>
        </div>
      </div>
    );
  }

  if (profile && profile.status === "blocked") {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <div className="max-w-md glass-strong rounded-3xl p-8 text-center">
          <Ban className="mx-auto h-10 w-10 text-red-600" />
          <h1 className="mt-3 text-xl font-bold text-primary">{t("تم حظر حسابك", "Your account has been blocked")}</h1>
          <p className="mt-2 text-sm text-muted-foreground">{t("للاستفسار، يرجى التواصل مع إدارة Quickley.", "For assistance, please contact the Quickley administration.")}</p>
        </div>
      </div>
    );
  }

  const techSpecs = profile?.specialties ?? [];
  const open = jobs.filter(j => j.status === "open" && techSpecs.includes(j.specialty));
  const mine = jobs.filter(j => j.technician_id === user.id);

  return (
    <div className="min-h-screen pb-32">
      <header className="glass sticky top-[env(safe-area-inset-top)] z-40 border-b">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
          <Link to="/" className="flex items-center gap-2">
            <Logo className="h-10 w-10" />
            <span className="text-xl font-bold text-primary">Quickley</span>
          </Link>
          <div className="flex items-center gap-2">
            <Link to="/records">
              <Button variant="ghost" size="sm" className="gap-1">
                <ClipboardList className="h-4 w-4" /> {t("سجلاتي", "My records")}
              </Button>
            </Link>
            <ComplaintDialog>
              <Button variant="ghost" size="sm" className="gap-1">
                <AlertCircle className="h-4 w-4" /> {t("شكوى", "Complaint")}
              </Button>
            </ComplaintDialog>
            <div className="relative">
              <Button variant="ghost" size="icon" onClick={() => { setShowBell(s => !s); setUnread(0); }} className="relative">
                <Bell className="h-5 w-5" />
                {unread > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-cyber px-1 text-[10px] font-bold text-white glow-ring">
                    {unread}
                  </span>
                )}
              </Button>
              {showBell && (
                <div className="absolute left-0 mt-2 w-80 max-h-96 overflow-auto glass-strong rounded-2xl p-3">
                  <div className="mb-2 text-xs font-semibold text-muted-foreground">{t("الإشعارات الأخيرة", "Recent notifications")}</div>
                  {recent.length === 0 ? (
                    <p className="py-6 text-center text-xs text-muted-foreground">{t("لا توجد إشعارات جديدة", "No new notifications")}</p>
                  ) : (
                    <ul className="space-y-2">
                      {recent.map(j => {
                        const sp = SPECIALTIES.find(s => s.id === j.specialty);
                        return (
                          <li key={j.id} className="rounded-xl bg-card/70 p-2.5 text-sm">
                            <div className="font-semibold text-primary">{sp?.icon} {j.title}</div>
                            <div className="text-xs text-muted-foreground">{sp ? specialtyLabel(sp.id, sp.name, t) : ""} · {j.city ?? ""}</div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              )}
            </div>
            <Button variant="ghost" size="sm" onClick={async () => { await signOut(); nav({ to: "/" }); }}>
              <LogOut className="h-4 w-4 ml-1" /> {t("خروج", "Sign out")}
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-8">
        <div className="mb-6 relative overflow-hidden rounded-3xl p-6 text-primary-foreground" style={{ background: "var(--gradient-hero)" }}>
          <div className="absolute inset-0 opacity-40" style={{ backgroundImage: "var(--gradient-glow)" }} />
          <div className="relative flex items-start gap-3">
            <Bell className="h-6 w-6 text-[oklch(var(--gold))]" />
            <div className="flex-1">
              <h1 className="text-2xl font-bold">{t("لوحة الفني", "Technician dashboard")}</h1>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {techSpecs.map(id => {
                  const sp = SPECIALTIES.find(s => s.id === id);
                  return sp ? (
                    <span key={id} className="rounded-full bg-white/15 px-3 py-1 text-xs backdrop-blur">
                      {sp.icon} {specialtyLabel(sp.id, sp.name, t)}
                    </span>
                  ) : null;
                })}
                {techSpecs.length === 0 && <span className="text-xs text-white/70">{t("لا توجد تخصصات", "No specialties")}</span>}
              </div>
              <div className="mt-3 flex items-center gap-3 text-sm text-white/85">
                <span>📍 {profile?.city ?? ""}</span>
                <span className="inline-flex items-center gap-1">
                  <Star className="h-4 w-4 fill-current text-[oklch(var(--gold))]" />
                  {profile?.avg_rating?.toFixed(1) ?? "0.0"} ({profile?.ratings_count ?? 0} {t("تقييم", "ratings")})
                </span>
              </div>
            </div>
          </div>
        </div>

        <Section title={`${t("طلبات جديدة في تخصصاتك", "New requests in your specialties")} (${open.length})`}>
          {loading ? <p className="text-muted-foreground">{t("جاري التحميل...", "Loading...")}</p> :
            open.length === 0 ? <Empty msg={t("لا توجد طلبات جديدة الآن. ستصلك إشعارات فورية عند توفر طلب يطابق أحد تخصصاتك.", "No new requests right now. You’ll receive an instant notification when a request matches one of your specialties.")} /> :
            <div className="space-y-3">{open.map(j => (
              <JobCard key={j.id} job={j} userId={user.id}
                action={null}
                offerPanel={
                  <JobOffersChat
                    jobId={j.id} jobStatus={j.status}
                    customerId={j.customer_id} userId={user.id}
                    role="technician" suggestedBudget={j.budget}
                  />
                }
              />
            ))}</div>
          }
        </Section>

        <Section title={`${t("طلباتي", "My requests")} (${mine.length})`}>
          {mine.length === 0 ? <Empty msg={t("لم تقبل أي طلبات بعد.", "You haven’t accepted any requests yet.")} /> :
            <div className="space-y-3">{mine.map(j => (
              <JobCard key={j.id} job={j} userId={user.id} showCustomerPhone
                action={
                  j.status === "assigned" ? <Button size="sm" variant="outline" onClick={() => complete(j.id)}>{t("إنهاء العمل وإدخال السعر", "Complete work and enter price")}</Button> :
                  j.status === "pending_confirmation" ? <span className="rounded-full bg-amber-100 text-amber-700 px-3 py-1 text-xs font-semibold">{t("بانتظار تأكيد العميل", "Awaiting customer confirmation")}</span> :
                  null
                }
                offerPanel={
                  j.status === "assigned" ? (
                    <JobOffersChat
                      jobId={j.id} jobStatus={j.status}
                      customerId={j.customer_id} userId={user.id}
                      role="technician" suggestedBudget={j.budget}
                    />
                  ) : null
                }
              />
            ))}</div>
          }
        </Section>
      </main>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mb-8">
      <h2 className="mb-4 text-xl font-bold text-primary">{title}</h2>
      {children}
    </section>
  );
}

function Empty({ msg }: { msg: string }) {
  return <div className="rounded-3xl border-2 border-dashed border-border bg-card/50 p-8 text-center text-sm text-muted-foreground">{msg}</div>;
}

function JobCard({ job, userId, action, offerPanel = null, showCustomerPhone = false }: { job: any; userId?: string; action: React.ReactNode; offerPanel?: React.ReactNode; showCustomerPhone?: boolean }) {
  const { language, t } = useLanguage();
  const sp = SPECIALTIES.find(s => s.id === job.specialty);
  const [phone, setPhone] = useState<string | null>(null);
  const [name, setName] = useState<string | null>(null);

  useEffect(() => {
    if (!showCustomerPhone) return;
    if (job.status !== "assigned" && job.status !== "completed") return;
    (async () => {
      const { data } = await supabase.rpc("get_job_contacts", {
        _job_ids: [job.id],
      });
      const contact = data?.find((profile) => profile.id === job.customer_id);
      if (contact) {
        setPhone(contact.phone);
        setName(contact.full_name);
      }
    })();
  }, [showCustomerPhone, job.status, job.customer_id]);

  return (
    <div className="glass rounded-3xl p-5 transition hover:shadow-[var(--shadow-elegant)]">
      <div className="flex items-start justify-between gap-3">
        <div className="flex gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-2xl">{sp?.icon}</div>
          <div>
            <h3 className="font-bold text-primary">{job.title}</h3>
            <p className="mt-1 text-sm text-muted-foreground line-clamp-2">{job.description}</p>
            <div className="mt-2 flex flex-wrap gap-2 text-xs">
              <span className="rounded-full bg-cyber/10 text-cyber px-3 py-1 font-medium">{sp && specialtyLabel(sp.id, sp.name, t)}</span>
              {job.city && <span className="rounded-full bg-muted px-3 py-1">{job.city}</span>}
              {job.budget && <span className="rounded-full bg-muted px-3 py-1">💰 {job.budget}</span>}
              {job.schedule_pref && <span className="rounded-full bg-muted px-3 py-1">🕒 {scheduleLabel(job.schedule_pref, t)}</span>}
              <span className="rounded-full bg-muted px-3 py-1">{new Date(job.created_at).toLocaleDateString(language)}</span>
            </div>
            {job.address && (
              <div className="mt-2 rounded-xl bg-muted/60 p-2.5 text-xs">
                <span className="font-semibold text-primary">📍 {t("العنوان:", "Address:")} </span>
                <span className="text-foreground">{job.address}</span>
              </div>
            )}
            {job.photo_url && (
              <a href={job.photo_url} target="_blank" rel="noreferrer" className="mt-2 inline-block">
                <img src={job.photo_url} alt={t("صورة المشكلة", "Problem photo")} className="h-24 w-24 rounded-xl object-cover border hover:opacity-90 transition" />
              </a>
            )}
            {showCustomerPhone && phone && (
              <div className="mt-3 flex items-center gap-2 rounded-xl bg-mint/10 p-2.5 text-sm">
                <Phone className="h-4 w-4 text-mint" />
                <span className="font-semibold text-primary">{name ?? t("العميل", "Customer")}</span>
                <a href={`tel:${phone}`} dir="ltr" className="font-mono text-cyber hover:underline">{phone}</a>
              </div>
            )}
            {offerPanel}
          </div>
        </div>
        {action}
      </div>
    </div>
  );
}

const SPECIALTY_ENGLISH: Record<string, string> = {
  plumbing: "Plumbing",
  electrical: "Electrical",
  ac: "Air conditioning and refrigeration",
  carpentry: "Carpentry",
  painting_walls: "Wall painting",
  painting_gypsum: "Gypsum board",
  painting_demolition: "Demolition and removal",
  painting_arch: "Architectural modifications",
  alumetal: "Aluminum maintenance",
  appliance_screens: "Screens",
  appliance_fridge_washer: "Refrigerators and washing machines",
  appliance_computer: "Computers",
  appliance_ac: "Air conditioners",
  appliance_heater: "Water heaters",
  moving: "Furniture moving",
};

function specialtyLabel(id: string, arabicName: string, t: (arabic: string, english: string) => string) {
  return t(arabicName, SPECIALTY_ENGLISH[id] ?? arabicName);
}

function scheduleLabel(value: string, t: (arabic: string, english: string) => string) {
  const labels: Record<string, [string, string]> = {
    now: ["الآن", "Now"],
    tomorrow: ["غداً", "Tomorrow"],
    other: ["موعد آخر", "Other time"],
  };
  const label = labels[value];
  return label ? t(...label) : value;
}
