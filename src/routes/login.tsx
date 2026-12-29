import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { Logo } from "@/components/Logo";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import { useLanguage } from "@/hooks/useLanguage";
import { supabase } from "@/integrations/supabase/client";
import { isValidPhone, phoneToSyntheticEmail } from "@/lib/phone-auth";
import { SPECIALTIES } from "@/lib/specialties";
import { toast } from "sonner";

export const Route = createFileRoute("/login")({
  component: LoginPage,
  validateSearch: (search: Record<string, unknown>) => {
    const specialty =
      typeof search.specialty === "string" &&
      SPECIALTIES.some((item) => item.id === search.specialty)
        ? search.specialty
        : undefined;
    return specialty ? { specialty } : {};
  },
});

function LoginPage() {
  const { t } = useLanguage();
  const { specialty } = Route.useSearch();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const submissionInFlight = useRef(false);

  async function handleLogin(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submissionInFlight.current) return;

    const formData = new FormData(event.currentTarget);
    const identifier = String(formData.get("identifier") ?? "").trim();
    const password = String(formData.get("password") ?? "");

    if (!identifier || !password) {
      toast.error(
        t("أدخل رقم الموبايل أو البريد وكلمة المرور", "Enter your phone or email and password"),
      );
      return;
    }

    let email: string;
    if (identifier.includes("@")) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier)) {
        toast.error(t("البريد الإلكتروني غير صالح", "Enter a valid email address"));
        return;
      }
      email = identifier.toLowerCase();
    } else {
      if (!isValidPhone(identifier)) {
        toast.error(t("رقم موبايل غير صالح", "Enter a valid phone number"));
        return;
      }
      email = phoneToSyntheticEmail(identifier);
    }

    submissionInFlight.current = true;
    setLoading(true);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      if (!data.user) throw new Error(t("تعذّر تسجيل الدخول", "Could not sign in"));
    } catch (error: unknown) {
      console.error("Login authentication failed.", error);
      toast.error(
        error instanceof Error ? error.message : t("تعذّر تسجيل الدخول", "Could not sign in"),
      );
      submissionInFlight.current = false;
      setLoading(false);
      return;
    }

    toast.success(t("أهلاً بعودتك!", "Welcome back!"));
    try {
      await navigate({ to: "/" });
    } catch (error: unknown) {
      console.error("Could not navigate after successful login.", error);
    } finally {
      submissionInFlight.current = false;
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-background px-4 py-10 pb-32">
      <div className="mx-auto max-w-md">
        <div className="mb-6 flex items-center justify-between gap-3">
          <Link to="/" className="flex items-center gap-2">
            <Logo className="h-10 w-10" />
            <span className="text-xl font-bold text-primary">Quickley</span>
          </Link>
          <LanguageSwitcher compact />
        </div>

        <div className="glass-strong rounded-3xl p-6 md:p-8">
          <h1 className="text-2xl font-bold text-primary">{t("دخول", "Sign in")}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {t(
              "ادخل رقم موبايلك أو بريدك الإلكتروني وكلمة المرور",
              "Enter your phone or email and password",
            )}
          </p>

          <form onSubmit={handleLogin} className="mt-6 space-y-4">
            <div className="space-y-1.5">
              <Label>{t("رقم الموبايل أو البريد الإلكتروني", "Phone number or email")}</Label>
              <Input
                name="identifier"
                autoComplete="username"
                required
                disabled={loading}
                dir="ltr"
                placeholder="01xxxxxxxxx"
              />
            </div>
            <div className="space-y-1.5">
              <Label>{t("كلمة المرور", "Password")}</Label>
              <PasswordInput
                name="password"
                autoComplete="current-password"
                required
                disabled={loading}
                placeholder="••••••"
                dir="ltr"
              />
            </div>
            <Button
              type="submit"
              disabled={loading}
              className="h-11 w-full border-0 accent-gradient text-white glow-ring"
            >
              {loading ? t("جاري الدخول...", "Signing in...") : t("دخول", "Sign in")}
            </Button>
            <p className="text-center text-sm text-muted-foreground">
              <Link to="/forgot-password" className="font-semibold text-cyber">
                {t("نسيت كلمة المرور؟", "Forgot password?")}
              </Link>
            </p>
            <p className="text-center text-sm text-muted-foreground">
              {t("مفيش حساب؟", "Don't have an account?")}{" "}
              <Link
                to="/signup"
                search={{ role: "customer", specialty: specialty ?? undefined }}
                className="font-semibold text-cyber"
              >
                {t("إنشاء حساب جديد", "Create an account")}
              </Link>
            </p>
          </form>
        </div>
      </div>
    </div>
  );
}
