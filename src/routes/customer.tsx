"use client";

import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Logo } from "@/components/Logo";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SPECIALTIES, CITIES } from "@/lib/specialties";
import { toast } from "sonner";
import { LogOut, Plus, Star, AlertCircle, Upload, CheckCircle2, X, Clock3 } from "lucide-react";
import { RatingDialog } from "@/components/RatingDialog";
import { ComplaintDialog } from "@/components/ComplaintDialog";
import { JobOffersChat } from "@/components/JobOffersChat";
import confetti from "canvas-confetti";
import { useLanguage } from "@/hooks/useLanguage";
import { LoadingIndicator } from "@/components/LoadingIndicator";

export const Route = createFileRoute("/customer")({
  component: CustomerDashboard,
  validateSearch: (search: Record<string, unknown>) => {
    const specialty =
      typeof search.specialty === "string" &&
      SPECIALTIES.some((item) => item.id === search.specialty)
        ? search.specialty
        : undefined;
    return specialty ? { specialty } : {};
  },
});

function CustomerDashboard() {
  const { user, loading: authLoading, signOut } = useAuth();
  const { language, t } = useLanguage();
  const { specialty: requestedSpecialty } = Route.useSearch();
  const nav = useNavigate();
  const [jobs, setJobs] = useState<any[]>([]);
  const [jobHistory, setJobHistory] = useState<
    Record<string, Array<{ id: string; status: string; changed_at: string }>>
  >({});
  const [ratedJobIds, setRatedJobIds] = useState<Set<string>>(new Set());
  const [rateJob, setRateJob] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(Boolean(requestedSpecialty));
  const [submitting, setSubmitting] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [form, setForm] = useState({
    title: "",
    description: "",
    specialty: requestedSpecialty ?? "",
    city: "السويس",
    budget: "",
    full_name: "",
    phone: "",
    address: "",
    schedule_pref: "now",
  });

  useEffect(() => {
    if (!requestedSpecialty) return;
    setForm((current) => ({ ...current, specialty: requestedSpecialty }));
    setShowForm(true);
  }, [requestedSpecialty]);

  useEffect(() => {
    if (!authLoading && !user) nav({ to: "/login" });
  }, [user, authLoading, nav]);

  useEffect(() => {
    if (!user) return;
    loadJobs();
    supabase.rpc("get_my_profile").then(({ data, error }) => {
      if (error) {
        console.error("Could not load the customer profile.", error);
        return;
      }
      if (data)
        setForm((f) => ({
          ...f,
          full_name: data.full_name || "",
          phone: data.phone || "",
          city: data.city || "السويس",
        }));
    });
  }, [user]);

  useEffect(() => {
    if (!user) return;
    const channel = supabase
      .channel(`customer-jobs-${user.id}`)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "jobs", filter: `customer_id=eq.${user.id}` },
        (payload) => {
          const updated = payload.new as any;
          setJobs((current) =>
            current.map((job) => (job.id === updated.id ? { ...job, ...updated } : job)),
          );
        },
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "job_status_history" },
        (payload) => {
          const entry = payload.new as {
            id: string;
            job_id: string;
            status: string;
            changed_at: string;
          };
          setJobHistory((current) => {
            const entries = current[entry.job_id] ?? [];
            return {
              ...current,
              [entry.job_id]: [...entries.filter((item) => item.id !== entry.id), entry].sort(
                (a, b) => a.changed_at.localeCompare(b.changed_at),
              ),
            };
          });
        },
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [user]);

  async function loadJobs() {
    setLoading(true);
    const { data } = await supabase
      .from("jobs")
      .select("*")
      .eq("customer_id", user!.id)
      .order("created_at", { ascending: false });
    const list = data || [];
    setJobs(list);
    if (list.length) {
      const { data: history, error: historyError } = await supabase
        .from("job_status_history")
        .select("id, job_id, status, changed_at")
        .in("job_id", list.map((job) => job.id))
        .order("changed_at", { ascending: true });
      if (historyError) toast.error(historyError.message);
      setJobHistory(
        (history ?? []).reduce<
          Record<string, Array<{ id: string; status: string; changed_at: string }>>
        >((grouped, entry) => {
          grouped[entry.job_id] ??= [];
          grouped[entry.job_id].push({
            id: entry.id,
            status: entry.status,
            changed_at: entry.changed_at,
          });
          return grouped;
        }, {}),
      );
    } else {
      setJobHistory({});
    }
    const comp = list.filter((j) => j.status === "completed").map((j) => j.id);
    if (comp.length) {
      const { data: rs } = await supabase.from("ratings").select("job_id").in("job_id", comp);
      setRatedJobIds(new Set((rs || []).map((r: any) => r.job_id)));
    }
    setLoading(false);
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    let photo_url = null;
    if (photoFile) {
      const path = `${user!.id}/${Date.now()}`;
      await supabase.storage.from("job-photos").upload(path, photoFile);
      const { data: pub } = supabase.storage.from("job-photos").getPublicUrl(path);
      photo_url = pub.publicUrl;
    }
    const { error } = await supabase.from("jobs").insert({
      customer_id: user!.id,
      title: form.title,
      description: form.description,
      specialty: form.specialty,
      city: form.city,
      budget: Number(form.budget) || null,
      address: form.address,
      schedule_pref: form.schedule_pref,
      photo_url,
    });
    setSubmitting(false);
    if (error) return toast.error(error.message);
    setShowSuccess(true);
    setShowForm(false);
    nav({ to: "/customer", search: { specialty: undefined }, replace: true });
    confetti({ particleCount: 150, spread: 70, origin: { y: 0.6 } });
    loadJobs();
    setTimeout(() => setShowSuccess(false), 2000);
  }

  if (authLoading || !user) return <LoadingIndicator fullscreen />;

  return (
    <div className="min-h-screen pb-32">
      <header className="glass sticky top-[env(safe-area-inset-top)] z-40 border-b">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4">
          <Link to="/" className="flex items-center gap-2">
            <Logo className="h-10 w-10" />
            <span className="text-xl font-bold text-primary">Quickley</span>
          </Link>
          <div className="flex items-center gap-3">
            <ComplaintDialog>
              <Button variant="ghost" size="sm">
                <AlertCircle className="h-4 w-4 ml-1" /> {t("شكوى", "Complaint")}
              </Button>
            </ComplaintDialog>
            <Button variant="ghost" size="sm" onClick={() => signOut()}>
              <LogOut className="h-4 w-4 ml-1" /> {t("خروج", "Sign out")}
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-8">
        <div className="mb-8 flex items-center justify-between">
          <h1 className="text-3xl font-bold text-primary">{t("طلباتي", "My requests")}</h1>
          <Button onClick={() => setShowForm(true)} className="accent-gradient text-white border-0">
            <Plus className="ml-1 h-5 w-5" /> {t("طلب جديد", "New request")}
          </Button>
        </div>

        {showForm && (
          <form onSubmit={handleCreate} className="glass rounded-3xl p-6 space-y-4 mb-8">
            <div className="grid gap-4 md:grid-cols-2">
              <Input
                required
                placeholder={t("عنوان الطلب", "Request title")}
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
              />
              <Select
                value={form.specialty}
                onValueChange={(v) => setForm({ ...form, specialty: v })}
              >
                <SelectTrigger>
                  <SelectValue placeholder={t("اختر التخصص", "Choose a service")} />
                </SelectTrigger>
                <SelectContent>
                  {SPECIALTIES.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.icon} {t(s.name, SPECIALTY_ENGLISH[s.id] ?? s.name)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Textarea
                required
                className="md:col-span-2"
                placeholder={t("وصف المشكلة...", "Describe the problem...")}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
              />
              <Input
                placeholder={t("العنوان بالتفصيل", "Detailed address")}
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
              />
              <Input
                type="number"
                placeholder={t("الميزانية (اختياري)", "Budget (optional)")}
                value={form.budget}
                onChange={(e) => setForm({ ...form, budget: e.target.value })}
              />
            </div>
            <Button
              type="submit"
              disabled={submitting}
              className="w-full accent-gradient text-white border-0"
            >
              {submitting
                ? t("جاري النشر...", "Publishing...")
                : t("نشر الطلب الآن", "Publish request")}
            </Button>
          </form>
        )}

        {showSuccess && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/20 backdrop-blur-sm">
            <div className="glass-strong rounded-3xl p-8 text-center animate-in zoom-in">
              <CheckCircle2 className="mx-auto h-16 w-16 text-mint" />
              <p className="mt-4 text-xl font-bold">
                {t("تم نشر طلبك بنجاح!", "Your request was published successfully!")}
              </p>
            </div>
          </div>
        )}

        <div className="space-y-4">
          {jobs.map((j) => (
            <div key={j.id} className="glass rounded-3xl p-5 border-l-4 border-l-primary">
              <div className="flex justify-between items-start">
                <div>
                  <h3 className="font-bold text-lg">{j.title}</h3>
                  <p className="text-sm text-muted-foreground">{j.description}</p>
                </div>
                <span className="text-xs font-bold px-3 py-1 rounded-full bg-primary/10 text-primary">
                  {jobStatusLabel(j.status, t)}
                </span>
              </div>
              <JobOffersChat
                jobId={j.id}
                jobStatus={j.status}
                customerId={user.id}
                userId={user.id}
                role="customer"
              />
              {j.status === "assigned" && j.estimated_arrival_at && (
                <div className="mt-4 flex items-start gap-2 rounded-xl bg-primary/5 p-3 text-sm">
                  <Clock3 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                  <div>
                    <p className="font-semibold text-primary">
                      {t("موعد وصول تقديري", "Estimated arrival")}
                    </p>
                    <p className="text-muted-foreground">
                      {new Date(j.estimated_arrival_at).toLocaleString(
                        language === "ar" ? "ar-EG" : "en-US",
                        { dateStyle: "medium", timeStyle: "short" },
                      )}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {t("تقدير يحدده الفني وليس تتبعًا مباشرًا.", "Technician estimate, not live tracking.")}
                    </p>
                  </div>
                </div>
              )}
              <div className="mt-4 border-t pt-3">
                <h4 className="mb-2 text-sm font-bold">
                  {t("سجل حالة الطلب", "Request updates")}
                </h4>
                {jobHistory[j.id]?.length ? (
                  <ol
                    className={`space-y-2 border-primary/20 ${
                      language === "ar" ? "border-r-2 pr-3" : "border-l-2 pl-3"
                    }`}
                  >
                    {jobHistory[j.id].map((entry) => (
                      <li key={entry.id} className="relative text-sm">
                        <span
                          className={`absolute top-1.5 h-2 w-2 rounded-full bg-primary ${
                            language === "ar" ? "-right-[1.05rem]" : "-left-[1.05rem]"
                          }`}
                        />
                        <span className="font-medium">{jobStatusLabel(entry.status, t)}</span>
                        <time className="mr-2 text-xs text-muted-foreground">
                          {new Date(entry.changed_at).toLocaleString(
                            language === "ar" ? "ar-EG" : "en-US",
                            { dateStyle: "short", timeStyle: "short" },
                          )}
                        </time>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    {t(
                      "سيظهر سجل التحديثات الجديدة من الآن فصاعدًا.",
                      "New status updates will appear here from now on.",
                    )}
                  </p>
                )}
              </div>
              {j.status === "completed" && !ratedJobIds.has(j.id) && (
                <Button variant="outline" size="sm" className="mt-3" onClick={() => setRateJob(j)}>
                  <Star className="h-4 w-4 ml-1" /> {t("تقييم الفني", "Rate technician")}
                </Button>
              )}
            </div>
          ))}
        </div>
      </main>

      {rateJob && (
        <RatingDialog
          open={!!rateJob}
          onOpenChange={() => setRateJob(null)}
          jobId={rateJob.id}
          technicianId={rateJob.technician_id}
          customerId={user.id}
          onSubmitted={loadJobs}
        />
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

function jobStatusLabel(status: string, t: (arabic: string, english: string) => string) {
  const labels: Record<string, [string, string]> = {
    open: ["مفتوح", "Open"],
    assigned: ["قيد التنفيذ", "In progress"],
    in_progress: ["قيد التنفيذ", "In progress"],
    pending_confirmation: ["بانتظار التأكيد", "Awaiting confirmation"],
    completed: ["مكتمل", "Completed"],
    disputed: ["متنازع عليه", "Disputed"],
    cancelled: ["ملغي", "Cancelled"],
  };
  const label = labels[status];
  return label ? t(...label) : status;
}
