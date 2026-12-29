import { createFileRoute, Link } from "@tanstack/react-router";
import { Logo } from "@/components/Logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SPECIALTIES } from "@/lib/specialties";
import { useAuth } from "@/hooks/useAuth";
import {
  ArrowLeft,
  CheckCircle2,
  Search,
  ShieldCheck,
  Star,
  Users,
  MapPin,
  Headphones,
  Sparkles,
  Bell,
} from "lucide-react";
import { useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { useLanguage } from "@/hooks/useLanguage";
import { SPECIALTY_NAMES_EN } from "@/lib/localization";

export const Route = createFileRoute("/")({
  component: Landing,
  head: () => ({
    meta: [
      { title: "Quickley - خدمات صيانة بالسويس" },
      {
        name: "description",
        content:
          "اطلب أي خدمة منزلية أو فنية في السويس واحصل على عروض من فنيين معتمدين خلال دقائق.",
      },
    ],
  }),
});

function Landing() {
  const { user, role } = useAuth();
  const { language, t } = useLanguage();
  const [query, setQuery] = useState("");
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return SPECIALTIES;
    return SPECIALTIES.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        (language === "en" && (SPECIALTY_NAMES_EN[s.id] ?? "").toLowerCase().includes(q)) ||
        s.id.toLowerCase().includes(q),
    );
  }, [language, query]);

  async function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    const q = query.trim();
    if (!q) return;
    if (filtered.length === 0) {
      const { error } = await supabase.from("missing_searches").insert({
        query: q,
        normalized: q.toLowerCase(),
        user_id: user?.id ?? null,
      });
      if (error) {
        toast.error(
          t(
            "تعذّر تسجيل الخدمة المطلوبة. حاول مرة أخرى.",
            "Could not record this service request. Please try again.",
          ),
        );
        return;
      }
      toast.info(
        t(
          "الخدمة دي مش متاحة حالياً. سجّلنا طلبك وهنحاول نوفّرها قريب.",
          "This service is not available yet. We recorded your request and will try to add it soon.",
        ),
      );
      return;
    }
    document.getElementById("services")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <div className="min-h-screen bg-background pb-32">
      {/* Top bar */}
      <header className="sticky top-[env(safe-area-inset-top)] z-50 bg-background/80 backdrop-blur-xl border-b border-border/60">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-3.5">
          <Link to="/" className="flex items-center gap-2.5">
            <div
              className="flex h-11 w-11 items-center justify-center rounded-2xl shadow-[var(--shadow-glow)]"
              style={{ background: "var(--gradient-accent)" }}
            >
              <Logo className="h-7 w-7 text-white" />
            </div>
            <div className="flex flex-col leading-tight">
              <span className="text-base font-black tracking-tight text-primary">
                Quickley
              </span>
              <span className="text-[11px] text-muted-foreground flex items-center gap-1">
                <MapPin className="h-3 w-3" /> {t("السويس، مصر", "Suez, Egypt")}
              </span>
            </div>
          </Link>
          <div className="flex items-center gap-2">
            <LanguageSwitcher compact />
            {user ? (
              <Button
                asChild
                variant="ghost"
                size="icon"
                className="rounded-2xl h-11 w-11 bg-secondary"
              >
                <Link to="/notifications">
                  <Bell className="h-5 w-5 text-primary" />
                </Link>
              </Button>
            ) : (
              <>
                <Button asChild variant="ghost" className="rounded-2xl h-11">
                  <Link to="/login">{t("دخول", "Sign in")}</Link>
                </Button>
                <Button
                  asChild
                  className="rounded-2xl h-11 text-white border-0 shadow-[var(--shadow-glow)]"
                  style={{ background: "var(--gradient-accent)" }}
                >
                  <Link to="/signup" search={{ role: "customer", specialty: undefined }}>
                    {t("سجّل", "Sign up")}
                  </Link>
                </Button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero banner */}
      <section className="px-5 pt-5">
        <div
          className="relative overflow-hidden rounded-[28px] p-6 md:p-10 text-white shadow-[var(--shadow-elegant)]"
          style={{ background: "var(--gradient-hero)" }}
        >
          <div className="absolute -top-10 -left-10 h-48 w-48 rounded-full bg-white/10 blur-3xl" />
          <div className="absolute -bottom-10 -right-10 h-56 w-56 rounded-full bg-white/10 blur-3xl" />

          <div className="relative grid gap-6 md:grid-cols-2 md:items-center">
            <div>
              <div className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-white/15 backdrop-blur px-3 py-1 text-xs font-medium">
                <Sparkles className="h-3.5 w-3.5 text-[oklch(var(--gold))]" />
                {t("Quickley · خدمات احترافية في دقائق", "Quickley · Professional services in minutes")}
              </div>
              <h1 className="text-3xl md:text-5xl font-extrabold leading-tight">
                {t("إنجز خدمتك", "Get it done")}
                <br />
                <span className="text-[oklch(0.92_0.08_85)]">
                  {t("باحترافية وثقة", "professionally and reliably")}
                </span>
              </h1>
              <p className="mt-3 text-sm md:text-base text-white/85 max-w-md">
                {t(
                  "فنيون معتمدون من السويس على بُعد ضغطة زر — اطلب، استلم العروض، وأنجز.",
                  "Trusted technicians in Suez, one tap away — request, compare offers, and get it done.",
                )}
              </p>
              <div className="mt-6 flex flex-wrap gap-2.5">
                <Button
                  asChild
                  size="lg"
                  className="bg-white text-primary hover:bg-white/95 h-12 px-6 rounded-2xl font-bold shadow-lg"
                >
                  <Link to="/signup" search={{ role: "customer", specialty: undefined }}>
                    {t("اطلب خدمة", "Request a service")} <ArrowLeft className="mr-1.5 h-4 w-4" />
                  </Link>
                </Button>
                <Button
                  asChild
                  size="lg"
                  variant="outline"
                  className="border-white/40 bg-white/10 text-white hover:bg-white/20 h-12 px-6 rounded-2xl backdrop-blur"
                >
                  <Link to="/signup" search={{ role: "technician", specialty: undefined }}>
                    {t("انضم كفني", "Join as a technician")}
                  </Link>
                </Button>
              </div>
            </div>
            <div className="hidden md:flex justify-center">
              <div className="relative">
                <div className="absolute inset-0 rounded-full bg-white/20 blur-2xl" />
                <div className="relative flex h-56 w-56 items-center justify-center rounded-full bg-white/15 backdrop-blur-md border border-white/30">
                  <span className="text-[120px]">👷‍♂️</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Search */}
      <section className="px-5 pt-6">
        <form
          onSubmit={handleSearchSubmit}
          className="bg-card rounded-2xl p-1.5 flex items-center gap-1 border border-border shadow-[var(--shadow-soft)]"
        >
          <div className="pr-3 pl-1">
            <Search className="h-5 w-5 text-cyber" />
          </div>
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("ابحث عن خدمة...", "Search for a service...")}
            className="flex-1 border-0 bg-transparent shadow-none focus-visible:ring-0 text-sm h-11"
          />
          <Button
            type="submit"
            className="h-11 rounded-xl text-white border-0 px-5"
            style={{ background: "var(--gradient-accent)" }}
          >
            {t("بحث", "Search")}
          </Button>
        </form>
      </section>

      {/* Services grid */}
      <section id="services" className="px-5 pt-7">
        <div className="mb-4 flex items-end justify-between">
          <div>
            <h2 className="text-xl font-extrabold text-primary">{t("الخدمات", "Services")}</h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              {t("اختر التخصص المناسب لطلبك", "Choose the service you need")}
            </p>
          </div>
          <span className="text-xs text-cyber font-semibold">{t("عرض الكل", "View all")}</span>
        </div>
        {filtered.length === 0 ? (
          <div className="bg-card border border-border rounded-2xl p-8 text-center">
            <p className="text-sm text-muted-foreground">
              {t(
                "مفيش خدمة بالاسم ده. اضغط بحث عشان نسجّل طلبك للإدارة.",
                "No service matched. Search to let us know what you need.",
              )}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {filtered.map((s) => {
              const card = (
                <>
                  <div
                    className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl text-2xl transition group-hover:scale-110"
                    style={{
                      background:
                        "linear-gradient(135deg, oklch(0.94 0.04 250), oklch(0.97 0.02 250))",
                    }}
                  >
                    {s.icon}
                  </div>
                  <div className="text-sm font-bold text-primary leading-snug">
                    {t(s.name, SPECIALTY_NAMES_EN[s.id] ?? s.name)}
                  </div>
                  <div className="mt-1 text-[11px] text-muted-foreground">
                    {t("ابدأ طلب الخدمة", "Request this service")}
                  </div>
                </>
              );
              const className =
                "group rounded-2xl border border-border bg-card p-4 transition-all duration-200 hover:-translate-y-1 hover:border-cyber/30 hover:shadow-[var(--shadow-card)]";

              if (!user) {
                return (
                  <Link
                    key={s.id}
                    to="/signup"
                    search={{ role: "customer", specialty: s.id }}
                    className={className}
                  >
                    {card}
                  </Link>
                );
              }

              if (role === "technician") {
                return (
                  <Link key={s.id} to="/technician" className={className}>
                    {card}
                  </Link>
                );
              }

              if (role === "admin") {
                return (
                  <Link key={s.id} to="/admin" className={className}>
                    {card}
                  </Link>
                );
              }

              return (
                <Link key={s.id} to="/customer" search={{ specialty: s.id }} className={className}>
                  {card}
                </Link>
              );
            })}
          </div>
        )}
      </section>

      {/* Support card */}
      <section className="px-5 pt-7">
        <div className="relative overflow-hidden rounded-3xl p-5 border border-cyber/20 bg-card shadow-[var(--shadow-soft)]">
          <div className="flex items-center gap-4">
            <div
              className="flex h-14 w-14 items-center justify-center rounded-2xl text-white shrink-0"
              style={{ background: "var(--gradient-accent)" }}
            >
              <Headphones className="h-7 w-7" />
            </div>
            <div className="flex-1">
              <h3 className="text-base font-bold text-primary">
                {t("محتاج مساعدة؟", "Need help?")}
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                {t("فريق الدعم متاح لخدمتك في أي وقت", "Our support team is here to help")}
              </p>
            </div>
            <Button
              asChild
              size="sm"
              className="rounded-xl text-white border-0 h-10 px-4"
              style={{ background: "var(--gradient-accent)" }}
            >
              <Link to={user ? "/account" : "/login"}>{t("تواصل", "Contact")}</Link>
            </Button>
          </div>
        </div>
      </section>

      {/* How it works */}
      <section id="how" className="px-5 pt-8">
        <div className="mb-4">
          <h2 className="text-xl font-extrabold text-primary">
            {t("كيف يعمل Quickley؟", "How does Quickley work?")}
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            {t("ثلاث خطوات بسيطة", "Three simple steps")}
          </p>
        </div>
        <div className="grid gap-3 md:grid-cols-3">
          <Step
            n="1"
            icon={<Search className="h-5 w-5" />}
            title={t("اطلب خدمتك", "Request a service")}
            desc={t(
              "اختر التخصص واكتب وصف بسيط لما تحتاجه",
              "Choose a service and describe what you need",
            )}
          />
          <Step
            n="2"
            icon={<Users className="h-5 w-5" />}
            title={t("استلم العروض", "Get offers")}
            desc={t(
              "فنيون معتمدون من مدينتك يصلهم طلبك فوراً",
              "Local technicians receive your request right away",
            )}
          />
          <Step
            n="3"
            icon={<CheckCircle2 className="h-5 w-5" />}
            title={t("أنجز ثم قيّم", "Get it done and rate")}
            desc={t(
              "ادفع بأمان وقيّم الخدمة بعد الانتهاء",
              "Pay safely and rate the service when it's done",
            )}
          />
        </div>
      </section>

      {/* Why */}
      <section id="why" className="px-5 pt-8">
        <div className="grid grid-cols-3 gap-3">
          <Why icon={<ShieldCheck className="h-5 w-5" />} title={t("موثوق", "Trusted")} />
          <Why icon={<Star className="h-5 w-5" />} title={t("جودة", "Quality")} />
          <Why icon={<CheckCircle2 className="h-5 w-5" />} title={t("آمن", "Secure")} />
        </div>
      </section>

      <footer className="text-center text-xs text-muted-foreground pt-8">
        © {new Date().getFullYear()} Quickley. {t("جميع الحقوق محفوظة.", "All rights reserved.")}
      </footer>
    </div>
  );
}

function Step({
  n,
  icon,
  title,
  desc,
}: {
  n: string;
  icon: React.ReactNode;
  title: string;
  desc: string;
}) {
  return (
    <div className="relative rounded-2xl bg-card border border-border p-4 shadow-[var(--shadow-soft)]">
      <div
        className="absolute -top-3 right-4 flex h-7 w-7 items-center justify-center rounded-full text-white text-xs font-bold shadow-lg"
        style={{ background: "var(--gradient-accent)" }}
      >
        {n}
      </div>
      <div className="mb-2 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-cyber/10 text-cyber">
        {icon}
      </div>
      <h3 className="text-sm font-bold text-primary">{title}</h3>
      <p className="mt-1 text-xs text-muted-foreground leading-relaxed">{desc}</p>
    </div>
  );
}

function Why({ icon, title }: { icon: React.ReactNode; title: string }) {
  return (
    <div className="bg-card border border-border rounded-2xl p-4 text-center shadow-[var(--shadow-soft)]">
      <div className="mx-auto mb-2 flex h-11 w-11 items-center justify-center rounded-2xl bg-cyber/10 text-cyber">
        {icon}
      </div>
      <div className="text-sm font-bold text-primary">{title}</div>
    </div>
  );
}
