import { createFileRoute, Link } from "@tanstack/react-router";
import { Logo } from "@/components/Logo";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/hooks/useLanguage";

export const Route = createFileRoute("/forgot-password")({
  component: ForgotPasswordPage,
});

function ForgotPasswordPage() {
  const { t } = useLanguage();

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
          <h1 className="text-2xl font-bold text-primary">
            {t("استعادة كلمة المرور", "Password recovery")}
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {t(
              "استعادة كلمة المرور قيد الإعداد، ولن يتم إرسال رمز تحقق حاليًا.",
              "Password recovery is being prepared. No verification code will be sent yet.",
            )}
          </p>
          <Button
            asChild
            className="mt-6 h-11 w-full border-0 accent-gradient text-white glow-ring"
          >
            <Link to="/login">{t("العودة لتسجيل الدخول", "Back to sign in")}</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
