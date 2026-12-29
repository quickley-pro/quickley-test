import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Logo } from "@/components/Logo";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import { LogOut, ShieldCheck, Wallet, Clock, CheckCircle2, XCircle, Ban, RotateCcw, MessageSquareWarning, Star, Search, Users, ClipboardList, Phone, Edit3, Save, Megaphone, Trash2, Plus, Activity, AlertTriangle } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { SPECIALTIES } from "@/lib/specialties";
import { useLanguage } from "@/hooks/useLanguage";
import { LoadingIndicator } from "@/components/LoadingIndicator";

export const Route = createFileRoute("/admin")({
  component: AdminDashboard,
});

const COMMISSION_RATE = 0.10;

interface Profile {
  id: string; full_name: string | null; email: string | null; phone: string | null;
  specialty: string | null; specialties: string[] | null;
  city: string | null; status: "pending" | "active" | "blocked";
  avg_rating?: number; ratings_count?: number;
  age?: number | null; experience_years?: number | null; profession?: string | null;
  id_photo_path?: string | null; id_card_front_path?: string | null; id_card_back_path?: string | null;
}
interface Job {
  id: string; title: string; specialty: string; status: string;
  price: number | null; commission_paid: boolean;
  customer_id: string; technician_id: string | null; created_at: string;
  dispute_reason?: string | null;
}
interface Complaint {
  id: string; user_id: string; name: string | null; phone: string;
  message: string; user_role: string | null; status: string; created_at: string;
}
interface UserRow {
  id: string; full_name: string | null; email: string | null; phone: string | null;
  city: string | null; role: string;
}
interface MissingSearch {
  normalized: string;
  count: number;
  last_at: string;
  example: string;
}
interface ServiceCategory {
  id: string; name: string; icon: string | null; commission_rate: number; active: boolean;
}
interface Announcement {
  id: string; message: string; active: boolean; created_at: string;
}

function AdminDashboard() {
  const { user, role, loading: authLoading, signOut } = useAuth();
  const { language, t } = useLanguage();
  const nav = useNavigate();
  const [techs, setTechs] = useState<Profile[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [allUsers, setAllUsers] = useState<UserRow[]>([]);
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [missing, setMissing] = useState<MissingSearch[]>([]);
  const [loading, setLoading] = useState(true);
  const [userQuery, setUserQuery] = useState("");
  const [cityFilter, setCityFilter] = useState("");
  const [editingPrice, setEditingPrice] = useState<{ id: string; value: string } | null>(null);
  const [services, setServices] = useState<ServiceCategory[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [newAnnouncement, setNewAnnouncement] = useState("");
  const [newService, setNewService] = useState({ id: "", name: "", icon: "", commission_rate: "10" });
  const [editingService, setEditingService] = useState<{ id: string; commission_rate: string } | null>(null);

  useEffect(() => {
    if (!authLoading && !user) nav({ to: "/login" });
  }, [user, authLoading, nav]);

  useEffect(() => {
    if (!user) return;
    refresh();
    // Realtime: refresh whenever profiles, user_roles, or jobs change
    const channel = supabase
      .channel("admin-dashboard")
      .on("postgres_changes", { event: "*", schema: "public", table: "profiles" }, () => refresh())
      .on("postgres_changes", { event: "*", schema: "public", table: "user_roles" }, () => refresh())
      .on("postgres_changes", { event: "*", schema: "public", table: "jobs" }, () => refresh())
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [user]);

  async function refresh() {
    setLoading(true);
    const [{ data: roles }, { data: profs }, { data: js }, { data: cs }, { data: ms }, { data: sc }, { data: ann }] = await Promise.all([
      supabase.from("user_roles").select("user_id, role"),
      supabase.rpc("admin_list_profiles"),
      supabase.from("jobs").select("*").order("created_at", { ascending: false }),
      supabase.from("complaints").select("*").order("created_at", { ascending: false }),
      supabase.from("missing_searches").select("query, normalized, created_at").order("created_at", { ascending: false }).limit(500),
      supabase.from("service_categories").select("*").order("name"),
      supabase.from("announcements").select("*").order("created_at", { ascending: false }),
    ]);
    setServices((sc ?? []) as ServiceCategory[]);
    setAnnouncements((ann ?? []) as Announcement[]);
    const roleMap = new Map<string, string>();
    (roles ?? []).forEach((r: any) => roleMap.set(r.user_id, r.role));
    const profList = (profs ?? []) as Profile[];
    setTechs(profList.filter(p => roleMap.get(p.id) === "technician"));
    setAllUsers(profList.map(p => ({
      id: p.id, full_name: p.full_name, email: p.email, phone: p.phone, city: p.city,
      role: roleMap.get(p.id) ?? "customer",
    })));
    setJobs((js ?? []) as Job[]);
    setComplaints((cs ?? []) as Complaint[]);
    // Aggregate missing searches by normalized term
    const grouped = new Map<string, MissingSearch>();
    (ms ?? []).forEach((row: any) => {
      const key = row.normalized;
      const existing = grouped.get(key);
      if (existing) {
        existing.count++;
      } else {
        grouped.set(key, { normalized: key, count: 1, last_at: row.created_at, example: row.query });
      }
    });
    setMissing(Array.from(grouped.values()).sort((a, b) => b.count - a.count));
    setLoading(false);
  }

  async function logAdminAction(action: string, payload: { target_user_id?: string; target_job_id?: string; details?: any }) {
    if (!user) return;
    await supabase.from("admin_logs").insert({
      admin_id: user.id,
      action,
      target_user_id: payload.target_user_id ?? null,
      target_job_id: payload.target_job_id ?? null,
      details: payload.details ?? {},
    });
  }

  async function setStatus(id: string, status: Profile["status"]) {
    const { error } = await supabase.rpc("admin_set_profile_status", {
      _profile_id: id,
      _status: status,
    });
    if (error) return toast.error(error.message);
    await logAdminAction(
      status === "active" ? "tech_approved" : status === "blocked" ? "tech_blocked" : "tech_pending",
      { target_user_id: id, details: { status } }
    );
    toast.success(
      status === "active" ? t("تم تفعيل الفني", "Technician activated") :
      status === "blocked" ? t("تم حظر الفني", "Technician blocked") : t("تم تعليق الفني", "Technician suspended")
    );
    refresh();
  }

  async function toggleCommission(jobId: string, paid: boolean) {
    const { error } = await supabase.from("jobs").update({ commission_paid: paid }).eq("id", jobId);
    if (error) return toast.error(error.message);
    refresh();
  }

  async function saveJobPrice(jobId: string, price: number) {
    const { error } = await supabase.from("jobs").update({ price }).eq("id", jobId);
    if (error) return toast.error(error.message);
    toast.success(t("تم تحديث السعر", "Price updated"));
    setEditingPrice(null);
    refresh();
  }

  async function setComplaintStatus(id: string, status: string) {
    const { error } = await supabase.from("complaints").update({ status }).eq("id", id);
    if (error) return toast.error(error.message);
    toast.success(t("تم تحديث الشكوى", "Complaint updated"));
    refresh();
  }

  async function postAnnouncement() {
    const msg = newAnnouncement.trim();
    if (!msg) return toast.error(t("اكتب نص الإعلان", "Enter announcement text"));
    const { error } = await supabase.from("announcements").insert({ message: msg, created_by: user!.id });
    if (error) return toast.error(error.message);
    toast.success(t("تم نشر الإعلان للمستخدمين", "Announcement published"));
    setNewAnnouncement("");
    refresh();
  }

  async function toggleAnnouncement(id: string, active: boolean) {
    const { error } = await supabase.from("announcements").update({ active }).eq("id", id);
    if (error) return toast.error(error.message);
    refresh();
  }

  async function deleteAnnouncement(id: string) {
    if (!window.confirm(t("حذف الإعلان؟", "Delete announcement?"))) return;
    const { error } = await supabase.from("announcements").delete().eq("id", id);
    if (error) return toast.error(error.message);
    toast.success(t("تم الحذف", "Deleted"));
    refresh();
  }

  async function addService() {
    const id = newService.id.trim().toLowerCase();
    const name = newService.name.trim();
    const rate = Number(newService.commission_rate) / 100;
    if (!id || !name) return toast.error(t("أدخل المعرّف والاسم", "Enter an ID and name"));
    if (isNaN(rate) || rate < 0 || rate > 1) return toast.error(t("نسبة العمولة غير صالحة", "Invalid commission rate"));
    const { error } = await supabase.from("service_categories").insert({
      id, name, icon: newService.icon || null, commission_rate: rate,
    });
    if (error) return toast.error(error.message);
    toast.success(t("تم إضافة الخدمة", "Service added"));
    setNewService({ id: "", name: "", icon: "", commission_rate: "10" });
    refresh();
  }

  async function saveServiceRate(id: string, ratePct: number) {
    const rate = ratePct / 100;
    if (isNaN(rate) || rate < 0 || rate > 1) return toast.error(t("نسبة العمولة غير صالحة", "Invalid commission rate"));
    const { error } = await supabase.from("service_categories").update({ commission_rate: rate }).eq("id", id);
    if (error) return toast.error(error.message);
    toast.success(t("تم التحديث", "Updated"));
    setEditingService(null);
    refresh();
  }

  async function deleteService(id: string) {
    if (!window.confirm(t("حذف الخدمة؟", "Delete service?"))) return;
    const { error } = await supabase.from("service_categories").delete().eq("id", id);
    if (error) return toast.error(error.message);
    toast.success(t("تم الحذف", "Deleted"));
    refresh();
  }

  async function forceJobStatus(jobId: string, status: "completed" | "cancelled") {
    const { error } = await supabase.from("jobs").update({ status, dispute_reason: null }).eq("id", jobId);
    if (error) return toast.error(error.message);
    await logAdminAction(status === "completed" ? "job_force_completed" : "job_force_cancelled", { target_job_id: jobId });
    toast.success(status === "completed" ? t("تم فرض الإنهاء", "Job marked complete") : t("تم فرض الإلغاء", "Job cancelled"));
    refresh();
  }


  if (authLoading || !user) return <LoadingIndicator fullscreen />;
  if (role && role !== "admin") {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <div className="glass-strong rounded-3xl p-8 text-center max-w-md">
          <ShieldCheck className="mx-auto h-10 w-10 text-primary" />
          <h1 className="mt-3 text-xl font-bold text-primary">{t("صفحة المسؤول فقط", "Administrators only")}</h1>
          <p className="mt-2 text-sm text-muted-foreground">{t("حسابك لا يملك صلاحية الوصول إلى لوحة الإدارة.", "Your account does not have permission to access the administration dashboard.")}</p>
          <Button asChild className="mt-4"><Link to="/">{t("العودة للرئيسية", "Back to home")}</Link></Button>
        </div>
      </div>
    );
  }

  const pending = techs.filter(t => t.status === "pending");
  const completedJobs = jobs.filter(j => j.status === "completed" && j.price);
  const collected = completedJobs.filter(j => j.commission_paid)
    .reduce((s, j) => s + (Number(j.price) * COMMISSION_RATE), 0);
  const outstanding = completedJobs.filter(j => !j.commission_paid)
    .reduce((s, j) => s + (Number(j.price) * COMMISSION_RATE), 0);

  // Today's new requests
  const startOfToday = new Date(); startOfToday.setHours(0, 0, 0, 0);
  const todayJobs = jobs.filter(j => new Date(j.created_at) >= startOfToday).length;

  // Pending commissions per technician (debt list)
  const techMap = new Map(techs.map(t => [t.id, t]));
  const debtMap = new Map<string, { tech: Profile; amount: number; jobs: Job[] }>();
  completedJobs.filter(j => !j.commission_paid && j.technician_id).forEach(j => {
    const tech = techMap.get(j.technician_id!);
    if (!tech) return;
    const entry = debtMap.get(tech.id) ?? { tech, amount: 0, jobs: [] };
    entry.amount += Number(j.price) * COMMISSION_RATE;
    entry.jobs.push(j);
    debtMap.set(tech.id, entry);
  });
  const debts = Array.from(debtMap.values()).sort((a, b) => b.amount - a.amount);

  async function markTechCommissionsPaid(techId: string) {
    const ids = debtMap.get(techId)?.jobs.map(j => j.id) ?? [];
    if (!ids.length) return;
    const { error } = await supabase.from("jobs").update({ commission_paid: true }).in("id", ids);
    if (error) return toast.error(error.message);
    toast.success(t("تم تسجيل التحصيل", "Payment recorded"));
    refresh();
  }

  // Search & filter users
  const cities = Array.from(new Set(allUsers.map(u => u.city).filter(Boolean) as string[]));
  const filteredUsers = allUsers.filter(u => {
    const q = userQuery.trim();
    const matchesQ = !q || (u.full_name ?? "").includes(q) || (u.phone ?? "").includes(q);
    const matchesCity = !cityFilter || u.city === cityFilter;
    return matchesQ && matchesCity;
  });

  return (
    <div className="min-h-screen pb-32">
      <header className="glass sticky top-[env(safe-area-inset-top)] z-40 border-b">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
          <Link to="/" className="flex items-center gap-2">
            <Logo className="h-10 w-10" />
            <span className="text-xl font-bold text-primary">{t("Quickley · المسؤول", "Quickley · Admin")}</span>
          </Link>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={refresh} disabled={loading}>
              <RotateCcw className={`h-4 w-4 ml-1 ${loading ? "animate-spin" : ""}`} /> {t("تحديث", "Refresh")}
            </Button>
            <Button variant="ghost" size="sm" onClick={async () => { await signOut(); nav({ to: "/" }); }}>
              <LogOut className="h-4 w-4 ml-1" /> {t("خروج", "Sign out")}
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 space-y-8">
        {/* Quick Stats */}
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <SummaryCard icon={<Clock className="h-6 w-6" />} label={t("عمولات معلّقة", "Pending commissions")} value={outstanding} tone="warning" />
          <SummaryCard icon={<Wallet className="h-6 w-6" />} label={t("عمولات محصّلة", "Collected commissions")} value={collected} tone="success" />
          <SummaryCard icon={<Users className="h-6 w-6" />} label={t("إجمالي الفنيين", "Total technicians")} value={techs.length} tone="success" integer />
          <SummaryCard icon={<ClipboardList className="h-6 w-6" />} label={t("طلبات اليوم", "Today’s requests")} value={todayJobs} tone="warning" integer />
        </section>

        {/* Activity Feed */}
        <Section title={t("آخر النشاطات", "Recent activity")}>
          {(() => {
            const userMap = new Map(allUsers.map(u => [u.id, u]));
            const items: { kind: string; label: string; at: string; meta?: string }[] = [];
            jobs.slice(0, 30).forEach(j => {
              const cust = userMap.get(j.customer_id);
              if (j.status === "completed") items.push({ kind: "done", label: `${t("طلب مكتمل:", "Completed request:")} ${j.title}`, at: j.created_at, meta: cust?.full_name ?? "" });
              else items.push({ kind: "new", label: `${t("طلب جديد:", "New request:")} ${j.title}`, at: j.created_at, meta: cust?.full_name ?? "" });
            });
            const feed = items.slice(0, 10);
            return feed.length === 0 ? <Empty msg={t("لا توجد نشاطات بعد.", "No activity yet.")} /> : (
              <div className="glass rounded-3xl p-2">
                {feed.map((it, i) => (
                  <div key={i} className="flex items-center gap-3 px-3 py-2 border-b last:border-0 text-sm">
                    <Activity className="h-4 w-4 text-cyber" />
                    <span className="flex-1">{it.label}</span>
                    <span className="text-xs text-muted-foreground">{it.meta}</span>
                    {it.at && <span className="text-[11px] text-muted-foreground">{new Date(it.at).toLocaleString(language)}</span>}
                  </div>
                ))}
              </div>
            );
          })()}
        </Section>

        {/* Broadcast announcement */}
        <Section title={t("إعلان للمستخدمين", "Announcement")}>
          <div className="glass rounded-3xl p-4 space-y-3">
            <Textarea
              value={newAnnouncement}
              onChange={(e) => setNewAnnouncement(e.target.value)}
              placeholder={t("اكتب رسالة تظهر لكل المستخدمين...", "Write a message to show to all users...")}
              rows={3}
            />
            <Button onClick={postAnnouncement} className="gap-1">
              <Megaphone className="h-4 w-4" /> {t("نشر الإعلان", "Publish announcement")}
            </Button>
            {announcements.length > 0 && (
              <div className="space-y-2 pt-2 border-t">
                {announcements.map(a => (
                  <div key={a.id} className="flex items-center gap-2 rounded-xl bg-muted/40 p-2 text-sm">
                    <span className={`h-2 w-2 rounded-full ${a.active ? "bg-mint" : "bg-muted-foreground"}`} />
                    <span className="flex-1 whitespace-pre-wrap">{a.message}</span>
                    <span className="text-[11px] text-muted-foreground">{new Date(a.created_at).toLocaleDateString(language)}</span>
                    <Switch checked={a.active} onCheckedChange={(v) => toggleAnnouncement(a.id, v)} />
                    <Button size="sm" variant="ghost" onClick={() => deleteAnnouncement(a.id)}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Section>

        {/* Disputed jobs */}
        <Section title={`${t("طلبات متنازع عليها", "Disputed requests")} (${jobs.filter(j => j.status === "disputed").length})`}>
          {jobs.filter(j => j.status === "disputed").length === 0 ? <Empty msg={t("لا توجد طلبات متنازع عليها.", "No disputed requests.")} /> : (
            <div className="space-y-2">
              {jobs.filter(j => j.status === "disputed").map(j => {
                const cust = allUsers.find(u => u.id === j.customer_id);
                const tech = techs.find(t => t.id === j.technician_id);
                return (
                  <div key={j.id} className="glass rounded-3xl p-4">
                    <div className="flex items-start gap-3">
                      <AlertTriangle className="h-5 w-5 text-red-600 shrink-0 mt-1" />
                      <div className="flex-1">
                        <div className="font-semibold text-primary">{j.title}</div>
                        <div className="text-xs text-muted-foreground">
                          {t("العميل:", "Customer:")} {cust?.full_name ?? "—"} · <a href={`tel:${cust?.phone ?? ""}`} dir="ltr" className="text-cyber hover:underline">{cust?.phone ?? "—"}</a>
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {t("الفني:", "Technician:")} {tech?.full_name ?? "—"} · <a href={`tel:${tech?.phone ?? ""}`} dir="ltr" className="text-cyber hover:underline">{tech?.phone ?? "—"}</a>
                        </div>
                        {j.dispute_reason && (
                          <p className="mt-2 rounded-xl bg-red-50 border border-red-200 p-2 text-sm text-red-800">{j.dispute_reason}</p>
                        )}
                      </div>
                    </div>
                    <div className="mt-3 flex gap-2">
                      <Button size="sm" onClick={() => forceJobStatus(j.id, "completed")}>
                        <CheckCircle2 className="h-4 w-4 ml-1" /> {t("فرض الإنهاء", "Mark complete")}
                      </Button>
                      <Button size="sm" variant="destructive" onClick={() => forceJobStatus(j.id, "cancelled")}>
                        <XCircle className="h-4 w-4 ml-1" /> {t("فرض الإلغاء", "Cancel job")}
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Section>

        {/* Service categories management */}
        <Section title={`${t("إدارة الخدمات والعمولات", "Services and commissions")} (${services.length})`}>
          <div className="glass rounded-3xl p-4 space-y-3">
            <div className="grid gap-2 md:grid-cols-5">
              <Input placeholder={t("المعرّف (إنجليزي)", "ID (English)")} value={newService.id} onChange={(e) => setNewService({...newService, id: e.target.value})} />
              <Input placeholder={t("الاسم بالعربي", "Name in Arabic")} value={newService.name} onChange={(e) => setNewService({...newService, name: e.target.value})} />
              <Input placeholder={t("إيموجي", "Emoji")} value={newService.icon} onChange={(e) => setNewService({...newService, icon: e.target.value})} />
              <Input type="number" placeholder={t("عمولة %", "Commission %")} value={newService.commission_rate} onChange={(e) => setNewService({...newService, commission_rate: e.target.value})} />
              <Button onClick={addService}><Plus className="h-4 w-4 ml-1" /> {t("إضافة", "Add")}</Button>
            </div>
            {services.length > 0 && (
              <div className="space-y-1 pt-2 border-t">
                {services.map(s => (
                  <div key={s.id} className="flex items-center gap-2 rounded-xl bg-muted/40 p-2 text-sm">
                    <span className="text-lg">{s.icon ?? "🛠"}</span>
                    <span className="flex-1 font-medium">{serviceName(s.id, s.name, t)}</span>
                    <span className="text-xs text-muted-foreground" dir="ltr">{s.id}</span>
                    {editingService?.id === s.id ? (
                      <>
                        <Input type="number" className="h-8 w-20" value={editingService.commission_rate} onChange={(e) => setEditingService({ id: s.id, commission_rate: e.target.value })} />
                        <Button size="sm" variant="ghost" onClick={() => saveServiceRate(s.id, Number(editingService.commission_rate))}>
                          <Save className="h-4 w-4" />
                        </Button>
                      </>
                    ) : (
                      <button className="text-xs font-bold text-cyber hover:underline" onClick={() => setEditingService({ id: s.id, commission_rate: String((s.commission_rate * 100).toFixed(1)) })}>
                        {(s.commission_rate * 100).toFixed(1)}%
                      </button>
                    )}
                    <Button size="sm" variant="ghost" onClick={() => deleteService(s.id)}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Section>

        <Section title={`${t("تحصيل العمولات", "Commission collection")} (${debts.length})`}>
          {debts.length === 0 ? <Empty msg={t("لا توجد عمولات معلّقة.", "No pending commissions.")} /> : (
            <div className="space-y-2">
              {debts.map(d => (
                <div key={d.tech.id} className="flex flex-wrap items-center justify-between gap-3 glass rounded-3xl p-4">
                  <div className="flex-1 min-w-[200px]">
                    <div className="font-semibold text-primary">{d.tech.full_name ?? "—"}</div>
                    <a href={`tel:${d.tech.phone ?? ""}`} dir="ltr" className="text-xs text-cyber hover:underline inline-flex items-center gap-1">
                      <Phone className="h-3 w-3" /> {d.tech.phone ?? "—"}
                    </a>
                    <div className="mt-1 text-xs text-muted-foreground">
                      {t("عدد الطلبات:", "Number of requests:")} {d.jobs.length}
                    </div>
                  </div>
                  <div className="text-left">
                    <div className="text-xl font-extrabold text-amber-600">{d.amount.toFixed(2)} <span className="text-xs">{t("ج.م", "EGP")}</span></div>
                  </div>
                  <Button size="sm" onClick={() => markTechCommissionsPaid(d.tech.id)}>
                    <CheckCircle2 className="h-4 w-4 ml-1" /> {t("تم التحصيل", "Mark as paid")}
                  </Button>
                </div>
              ))}
            </div>
          )}
        </Section>

        {/* Pending technicians */}
        <Section title={`${t("فنيون بانتظار الموافقة", "Technicians awaiting approval")} (${pending.length})`}>
          {loading ? <Loading /> :
            pending.length === 0 ? <Empty msg={t("لا يوجد فنيون بانتظار المراجعة.", "No technicians awaiting review.")} /> :
            <div className="space-y-3">
              {pending.map(t => (
                <PendingTechCard
                  key={t.id}
                  tech={t}
                  onApprove={() => setStatus(t.id, "active")}
                  onReject={() => setStatus(t.id, "blocked")}
                />
              ))}
            </div>
          }
        </Section>

        {/* Missing-but-searched services */}
        <Section title={`${t("خدمات يبحثون عنها وغير متاحة", "Searched services not available")} (${missing.length})`}>
          {missing.length === 0 ? <Empty msg={t("لا توجد عمليات بحث بدون نتائج بعد.", "No searches without results yet.")} /> : (
            <div className="overflow-x-auto glass rounded-3xl">
              <table className="w-full text-sm">
                <thead className="bg-muted/40 text-right">
                  <tr>
                    <th className="p-3 font-semibold">{t("كلمة البحث", "Search term")}</th>
                    <th className="p-3 font-semibold">{t("عدد المرات", "Count")}</th>
                    <th className="p-3 font-semibold">{t("آخر بحث", "Last searched")}</th>
                  </tr>
                </thead>
                <tbody>
                  {missing.map(m => (
                    <tr key={m.normalized} className="border-t">
                      <td className="p-3 font-medium flex items-center gap-2">
                        <Search className="h-4 w-4 text-cyber" />
                        {m.example}
                      </td>
                      <td className="p-3"><span className="rounded-full bg-cyber/15 text-cyber px-3 py-1 text-xs font-bold">{m.count}</span></td>
                      <td className="p-3 text-xs text-muted-foreground">{new Date(m.last_at).toLocaleString(language)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Section>

        {/* Complaints */}
        <Section title={`${t("الشكاوى", "Complaints")} (${complaints.length})`}>
          {complaints.length === 0 ? <Empty msg={t("لا توجد شكاوى.", "No complaints.")} /> : (
            <div className="space-y-2">
              {complaints.map(c => (
                <div key={c.id} className="glass rounded-3xl p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-destructive/10 text-destructive">
                        <MessageSquareWarning className="h-5 w-5" />
                      </div>
                      <div>
                        <div className="font-semibold text-primary">{c.name ?? "—"} <span className="text-xs text-muted-foreground">· {c.user_role ? roleName(c.user_role, t) : t("مستخدم", "User")}</span></div>
                        <a href={`tel:${c.phone}`} dir="ltr" className="text-xs text-cyber hover:underline">{c.phone}</a>
                        <p className="mt-2 text-sm text-foreground whitespace-pre-wrap">{c.message}</p>
                        <p className="mt-1 text-[11px] text-muted-foreground">{new Date(c.created_at).toLocaleString(language)}</p>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <span className={`rounded-full px-3 py-1 text-xs font-semibold ${c.status === "resolved" ? "bg-green-100 text-green-700" : "bg-amber-100 text-amber-700"}`}>
                        {c.status === "resolved" ? t("محلولة", "Resolved") : t("مفتوحة", "Open")}
                      </span>
                      {c.status !== "resolved" && (
                        <Button size="sm" variant="outline" onClick={() => setComplaintStatus(c.id, "resolved")}>
                          <CheckCircle2 className="h-4 w-4 ml-1" /> {t("إغلاق", "Close")}
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Section>

        {/* All users with roles + phones */}
        <Section title={`${t("جميع المستخدمين", "All users")} (${filteredUsers.length}/${allUsers.length})`}>
          <div className="mb-3 flex flex-wrap gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                value={userQuery}
                onChange={(e) => setUserQuery(e.target.value)}
                placeholder={t("ابحث بالاسم أو رقم الجوال", "Search by name or phone number")}
                className="pr-9"
              />
            </div>
            <select
              value={cityFilter}
              onChange={(e) => setCityFilter(e.target.value)}
              className="rounded-md border bg-background px-3 py-2 text-sm"
            >
              <option value="">{t("كل المدن", "All cities")}</option>
              {cities.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          {filteredUsers.length === 0 ? <Empty msg={t("لا توجد نتائج.", "No results.")} /> : (
            <div className="overflow-x-auto glass rounded-3xl">
              <table className="w-full text-sm">
                <thead className="bg-muted/40 text-right">
                  <tr>
                    <th className="p-3 font-semibold">{t("الاسم", "Name")}</th>
                    <th className="p-3 font-semibold">{t("الدور", "Role")}</th>
                    <th className="p-3 font-semibold">{t("رقم الجوال", "Phone number")}</th>
                    <th className="p-3 font-semibold">{t("المدينة", "City")}</th>
                    <th className="p-3 font-semibold">{t("البريد", "Email")}</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredUsers.map(u => (
                    <tr key={u.id} className="border-t">
                      <td className="p-3 font-medium">{u.full_name ?? "—"}</td>
                      <td className="p-3"><RoleBadge role={u.role} /></td>
                      <td className="p-3"><a href={`tel:${u.phone ?? ""}`} dir="ltr" className="text-cyber hover:underline">{u.phone ?? "—"}</a></td>
                      <td className="p-3">{u.city ?? "—"}</td>
                      <td className="p-3 text-xs text-muted-foreground" dir="ltr">{u.email}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Section>

        {/* All technicians */}
        <Section title={`${t("إدارة الفنيين", "Manage technicians")} (${techs.length})`}>
          {techs.length === 0 ? <Empty msg={t("لا يوجد فنيون.", "No technicians.")} /> :
            <div className="overflow-x-auto glass rounded-3xl">
              <table className="w-full text-sm">
                <thead className="bg-muted/50 text-right">
                  <tr>
                    <th className="p-3 font-semibold">{t("الاسم", "Name")}</th>
                    <th className="p-3 font-semibold">{t("التخصصات", "Specialties")}</th>
                    <th className="p-3 font-semibold">{t("التقييم", "Rating")}</th>
                    <th className="p-3 font-semibold">{t("الجوال", "Phone")}</th>
                    <th className="p-3 font-semibold">{t("المدينة", "City")}</th>
                    <th className="p-3 font-semibold">{t("الحالة", "Status")}</th>
                    <th className="p-3 font-semibold">{t("إجراء", "Action")}</th>
                  </tr>
                </thead>
                <tbody>
                  {techs.map(technician => (
                    <tr key={technician.id} className="border-t">
                      <td className="p-3">
                        <div className="font-medium">{technician.full_name ?? "—"}</div>
                        <div className="text-xs text-muted-foreground" dir="ltr">{technician.email}</div>
                      </td>
                      <td className="p-3 text-xs">{(technician.specialties ?? []).map(id => { const s = SPECIALTIES.find(item => item.id === id); return s ? serviceName(s.id, s.name, t) : null; }).filter(Boolean).join(", ") || (() => { const s = SPECIALTIES.find(item => item.id === technician.specialty); return s ? serviceName(s.id, s.name, t) : "—"; })()}</td>
                      <td className="p-3">
                        <span className="inline-flex items-center gap-1 text-xs">
                          <Star className="h-3.5 w-3.5 fill-[oklch(var(--gold))] text-[oklch(var(--gold))]" />
                          {(technician.avg_rating ?? 0).toFixed(1)} ({technician.ratings_count ?? 0})
                        </span>
                      </td>
                      <td className="p-3" dir="ltr">{technician.phone ?? "—"}</td>
                      <td className="p-3">{technician.city ?? "—"}</td>
                      <td className="p-3"><StatusBadge status={technician.status} /></td>
                      <td className="p-3">
                        {technician.status === "blocked" ? (
                          <Button size="sm" variant="outline" onClick={() => setStatus(technician.id, "active")}>
                            <RotateCcw className="h-4 w-4 ml-1" /> {t("رفع الحظر", "Unblock")}
                          </Button>
                        ) : (
                          <Button size="sm" variant="destructive" onClick={() => setStatus(technician.id, "blocked")}>
                            <Ban className="h-4 w-4 ml-1" /> {t("حظر", "Block")}
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          }
        </Section>

        {/* Job history with commissions */}
        <Section title={`${t("سجل الطلبات والعمولات", "Request and commission history")} (${jobs.length})`}>
          {jobs.length === 0 ? <Empty msg={t("لا توجد طلبات.", "No requests.")} /> :
            <div className="overflow-x-auto glass rounded-3xl">
              <table className="w-full text-sm">
                <thead className="bg-muted/50 text-right">
                  <tr>
                    <th className="p-3 font-semibold">{t("الطلب", "Request")}</th>
                    <th className="p-3 font-semibold">{t("العميل", "Customer")}</th>
                    <th className="p-3 font-semibold">{t("الحالة", "Status")}</th>
                    <th className="p-3 font-semibold">{t("السعر", "Price")}</th>
                    <th className="p-3 font-semibold">{t("عمولتي (10%)", "My commission (10%)")}</th>
                    <th className="p-3 font-semibold">{t("حالة التحصيل", "Payment status")}</th>
                  </tr>
                </thead>
                <tbody>
                  {jobs.map(j => {
                    const price = Number(j.price ?? 0);
                    const commission = price * COMMISSION_RATE;
                    const canCollect = j.status === "completed" && price > 0;
                    const cust = allUsers.find(u => u.id === j.customer_id);
                    return (
                      <tr key={j.id} className="border-t">
                        <td className="p-3">
                          <div className="font-medium">{j.title}</div>
                          <div className="text-xs text-muted-foreground">
                            {(() => { const s = SPECIALTIES.find(item => item.id === j.specialty); return s ? serviceName(s.id, s.name, t) : j.specialty; })()}
                          </div>
                        </td>
                        <td className="p-3 text-xs">
                          <div>{cust?.full_name ?? "—"}</div>
                          {cust?.phone && <a href={`tel:${cust.phone}`} dir="ltr" className="inline-flex items-center gap-1 text-cyber hover:underline"><Phone className="h-3 w-3" /> {cust.phone}</a>}
                        </td>
                        <td className="p-3"><JobStatus status={j.status} /></td>
                        <td className="p-3">
                          {editingPrice?.id === j.id && !j.commission_paid ? (
                            <div className="flex items-center gap-1">
                              <Input
                                type="number"
                                value={editingPrice.value}
                                onChange={(e) => setEditingPrice({ id: j.id, value: e.target.value })}
                                className="h-8 w-24"
                                dir="ltr"
                              />
                              <Button size="sm" variant="ghost" onClick={() => saveJobPrice(j.id, Number(editingPrice.value))}>
                                <Save className="h-4 w-4" />
                              </Button>
                              <Button size="sm" variant="ghost" onClick={() => setEditingPrice(null)}>
                                <XCircle className="h-4 w-4" />
                              </Button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={j.commission_paid}
                              onClick={() => setEditingPrice({ id: j.id, value: String(price || "") })}
                              className="inline-flex items-center gap-1 hover:text-cyber disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                              {price > 0 ? price.toFixed(2) : "—"}
                              {!j.commission_paid && <Edit3 className="h-3 w-3 opacity-60" />}
                            </button>
                          )}
                        </td>
                        <td className="p-3 font-semibold text-primary">{price > 0 ? commission.toFixed(2) : "—"}</td>
                        <td className="p-3">
                          {canCollect ? (
                            <label className="inline-flex items-center gap-2">
                              <Switch checked={j.commission_paid} onCheckedChange={(v) => toggleCommission(j.id, v)} />
                              <span className={`text-xs font-semibold ${j.commission_paid ? "text-green-600" : "text-amber-600"}`}>
                                {j.commission_paid ? t("مدفوعة", "Paid") : t("معلّقة", "Pending")}
                              </span>
                            </label>
                          ) : <span className="text-xs text-muted-foreground">—</span>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          }
        </Section>
      </main>
    </div>
  );
}

function SummaryCard({ icon, label, value, tone, integer }: { icon: React.ReactNode; label: string; value: number; tone: "success" | "warning"; integer?: boolean }) {
  const cls = tone === "success" ? "from-green-600 to-emerald-500" : "from-amber-500 to-orange-500";
  return (
    <div className={`rounded-2xl bg-gradient-to-l ${cls} p-6 text-white shadow-[var(--shadow-card)]`}>
      <div className="flex items-center justify-between">
        <div>
          <div className="text-sm opacity-90">{label}</div>
          <div className="mt-1 text-3xl font-extrabold">{integer ? value : value.toFixed(2)}</div>
        </div>
        <div className="rounded-xl bg-white/20 p-3">{icon}</div>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="mb-3 text-lg font-bold text-primary">{title}</h2>
      {children}
    </section>
  );
}

function Loading() {
  const { t } = useLanguage();
  return <p className="text-sm text-muted-foreground">{t("جاري التحميل...", "Loading...")}</p>;
}
function Empty({ msg }: { msg: string }) {
  return <div className="rounded-2xl border-2 border-dashed border-border bg-card/50 p-6 text-center text-sm text-muted-foreground">{msg}</div>;
}

function StatusBadge({ status }: { status: Profile["status"] }) {
  const { t } = useLanguage();
  const map = {
    pending: { label: t("بانتظار الموافقة", "Awaiting approval"), cls: "bg-amber-100 text-amber-700" },
    active: { label: t("نشط", "Active"), cls: "bg-green-100 text-green-700" },
    blocked: { label: t("محظور", "Blocked"), cls: "bg-red-100 text-red-700" },
  } as const;
  const m = map[status];
  return <span className={`rounded-full px-3 py-1 text-xs font-semibold ${m.cls}`}>{m.label}</span>;
}

function JobStatus({ status }: { status: string }) {
  const { t } = useLanguage();
  const map: Record<string, { label: string; cls: string }> = {
    open: { label: t("مفتوح", "Open"), cls: "bg-blue-100 text-blue-700" },
    assigned: { label: t("قيد التنفيذ", "In progress"), cls: "bg-amber-100 text-amber-700" },
    in_progress: { label: t("قيد التنفيذ", "In progress"), cls: "bg-amber-100 text-amber-700" },
    pending_confirmation: { label: t("بانتظار العميل", "Awaiting customer"), cls: "bg-amber-100 text-amber-700" },
    completed: { label: t("مكتمل", "Completed"), cls: "bg-green-100 text-green-700" },
    disputed: { label: t("متنازع عليه", "Disputed"), cls: "bg-red-100 text-red-700" },
    cancelled: { label: t("ملغي", "Cancelled"), cls: "bg-red-100 text-red-700" },
  };
  const m = map[status] ?? map.open;
  return <span className={`rounded-full px-2 py-1 text-xs font-semibold ${m.cls}`}>{m.label}</span>;
}

function RoleBadge({ role }: { role: string }) {
  const { t } = useLanguage();
  const labels: Record<string, string> = {
    admin: t("مسؤول", "Admin"),
    technician: t("فني", "Technician"),
    customer: t("عميل", "Customer"),
  };
  const classes: Record<string, string> = {
    admin: "bg-primary text-primary-foreground",
    technician: "bg-cyber/15 text-cyber",
    customer: "bg-mint/15 text-mint",
  };
  return <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${classes[role] ?? classes.customer}`}>{labels[role] ?? labels.customer}</span>;
}

function PendingTechCard({ tech, onApprove, onReject }: { tech: Profile; onApprove: () => void; onReject: () => void }) {
  const { t } = useLanguage();
  const [urls, setUrls] = useState<{ photo?: string; front?: string; back?: string }>({});
  const [showIds, setShowIds] = useState(false);

  useEffect(() => {
    if (!showIds) return;
    let cancelled = false;
    async function load() {
      async function sign(path?: string | null) {
        if (!path) return undefined;
        const { data } = await supabase.storage.from("tech-ids").createSignedUrl(path, 600);
        return data?.signedUrl;
      }
      const [photo, front, back] = await Promise.all([
        sign(tech.id_photo_path),
        sign(tech.id_card_front_path),
        sign(tech.id_card_back_path),
      ]);
      if (!cancelled) setUrls({ photo, front, back });
    }
    void load();
    return () => { cancelled = true; };
  }, [showIds, tech.id_photo_path, tech.id_card_front_path, tech.id_card_back_path]);

  const specs = (tech.specialties ?? []).map(id => { const s = SPECIALTIES.find(item => item.id === id); return s ? serviceName(s.id, s.name, t) : null; }).filter(Boolean).join(", ")
    || (() => { const s = SPECIALTIES.find(item => item.id === tech.specialty); return s ? serviceName(s.id, s.name, t) : null; })()
    || "—";

  const hasIds = !!(tech.id_photo_path || tech.id_card_front_path || tech.id_card_back_path);

  return (
    <div className="glass rounded-3xl p-4 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="font-semibold text-primary">{tech.full_name ?? t("بدون اسم", "No name")}</div>
          <div className="text-xs text-muted-foreground" dir="ltr">{tech.email}</div>
          <div className="mt-1 text-xs text-muted-foreground">
            {specs} · {tech.city ?? "—"} · <span dir="ltr">{tech.phone ?? "—"}</span>
          </div>
          <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
            {tech.profession && <span>{t("المهنة:", "Profession:")} <strong className="text-foreground">{tech.profession}</strong></span>}
            {tech.age != null && <span>{t("السن:", "Age:")} <strong className="text-foreground">{tech.age}</strong></span>}
            {tech.experience_years != null && <span>{t("الخبرة:", "Experience:")} <strong className="text-foreground">{tech.experience_years} {t("سنة", "years")}</strong></span>}
          </div>
        </div>
        <div className="flex gap-2">
          <Button size="sm" onClick={onApprove}>
            <CheckCircle2 className="h-4 w-4 ml-1" /> {t("موافقة", "Approve")}
          </Button>
          <Button size="sm" variant="outline" onClick={onReject}>
            <XCircle className="h-4 w-4 ml-1" /> {t("رفض", "Reject")}
          </Button>
        </div>
      </div>

      {hasIds ? (
        <div>
          <button
            type="button"
            className="text-xs font-semibold text-cyber hover:underline"
            onClick={() => setShowIds(s => !s)}
          >
            {showIds ? t("إخفاء صور البطاقة", "Hide ID photos") : t("عرض صور التوثيق", "View verification photos")}
          </button>
          {showIds && (
            <div className="mt-2 grid grid-cols-3 gap-2">
              <IdImage url={urls.photo} label={t("صورة شخصية", "Profile photo")} />
              <IdImage url={urls.front} label={t("وجه البطاقة", "ID front")} />
              <IdImage url={urls.back} label={t("ظهر البطاقة", "ID back")} />
            </div>
          )}
        </div>
      ) : (
        <div className="text-xs text-amber-600">⚠️ {t("لا توجد صور توثيق مرفوعة لهذا الفني.", "No verification photos have been uploaded for this technician.")}</div>
      )}
    </div>
  );
}

function IdImage({ url, label }: { url?: string; label: string }) {
  return (
    <div className="space-y-1">
      <div className="text-[10px] text-muted-foreground">{label}</div>
      {url ? (
        <a href={url} target="_blank" rel="noreferrer" className="block">
          <img src={url} alt={label} className="h-24 w-full rounded-xl object-cover border" />
        </a>
      ) : (
        <div className="h-24 w-full rounded-xl bg-muted flex items-center justify-center text-[10px] text-muted-foreground">—</div>
      )}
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

function serviceName(id: string, arabicName: string, t: (arabic: string, english: string) => string) {
  return t(arabicName, SPECIALTY_ENGLISH[id] ?? arabicName);
}

function roleName(role: string, t: (arabic: string, english: string) => string) {
  const labels: Record<string, [string, string]> = {
    admin: ["مسؤول", "Admin"],
    technician: ["فني", "Technician"],
    customer: ["عميل", "Customer"],
  };
  const label = labels[role];
  return label ? t(...label) : role;
}
