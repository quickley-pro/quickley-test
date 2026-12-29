import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Logo } from "@/components/Logo";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SPECIALTIES, CITIES } from "@/lib/specialties";
import { toast } from "sonner";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { isValidPhone, normalizePhone, phoneToSyntheticEmail } from "@/lib/phone-auth";
import { Upload, CheckCircle2 } from "lucide-react";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { useLanguage } from "@/hooks/useLanguage";
import { CITY_NAMES_EN, SPECIALTY_NAMES_EN } from "@/lib/localization";

export const Route = createFileRoute("/signup")({
  component: SignupPage,
  validateSearch: (s: Record<string, unknown>) => {
    const specialty =
      typeof s.specialty === "string" && SPECIALTIES.some((item) => item.id === s.specialty)
        ? s.specialty
        : undefined;
    return {
      role: (s.role === "technician" ? "technician" : "customer") as "customer" | "technician",
      ...(specialty ? { specialty } : {}),
    };
  },
});

type Step = "form" | "tech_details" | "tech_ids" | "otp";
function SignupPage() {
  const { t } = useLanguage();
  const { role: initialRole, specialty: requestedSpecialty } = Route.useSearch();
  const nav = useNavigate();
  const [role, setRole] = useState<"customer" | "technician">(initialRole);
  const [step, setStep] = useState<Step>("form");
  const [loading, setLoading] = useState(false);
  const [otp, setOtp] = useState("");
  const [signupChallengeId, setSignupChallengeId] = useState<string | null>(null);
  const [form, setForm] = useState({
    full_name: "",
    phone: "",
    email: "",
    city: "السويس",
    password: "",
    password2: "",
    age: "",
    experience_years: "",
    profession: "",
  });
  const [specialties, setSpecialties] = useState<string[]>([]);
  const [normPhone, setNormPhone] = useState<string>("");

  // ID files
  const [idPhoto, setIdPhoto] = useState<File | null>(null);
  const [idFront, setIdFront] = useState<File | null>(null);
  const [idBack, setIdBack] = useState<File | null>(null);

  function validateStep1() {
    if (!form.full_name.trim()) {
      toast.error(t("ادخل اسمك", "Enter your name"));
      return false;
    }
    if (!isValidPhone(form.phone)) {
      toast.error(
        t(
          "رقم موبايل مصري غير صالح (مثال: 01xxxxxxxxx)",
          "Invalid Egyptian phone number (e.g. 01xxxxxxxxx)",
        ),
      );
      return false;
    }
    const emailTrim = form.email.trim();
    if (!emailTrim) {
      toast.error(t("ادخل البريد الإلكتروني للتحقق", "Enter an email address for verification"));
      return false;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailTrim)) {
      toast.error(t("البريد الإلكتروني غير صالح", "Invalid email address"));
      return false;
    }
    if (form.password.length < 6) {
      toast.error(t("كلمة المرور 6 أحرف على الأقل", "Password must be at least 6 characters"));
      return false;
    }
    if (form.password !== form.password2) {
      toast.error(t("كلمتا المرور غير متطابقتين", "Passwords do not match"));
      return false;
    }
    return true;
  }

  function validateStep2() {
    const age = parseInt(form.age, 10);
    const exp = parseInt(form.experience_years, 10);
    if (!age || age < 18 || age > 80) {
      toast.error(t("ادخل سن صحيح (18 - 80)", "Enter a valid age (18–80)"));
      return false;
    }
    if (isNaN(exp) || exp < 0 || exp > 60) {
      toast.error(t("ادخل سنوات خبرة صحيحة", "Enter valid years of experience"));
      return false;
    }
    if (!form.profession.trim()) {
      toast.error(t("ادخل المهنة الأساسية", "Enter your main trade"));
      return false;
    }
    if (specialties.length === 0) {
      toast.error(t("اختر تخصصاً واحداً على الأقل", "Select at least one specialty"));
      return false;
    }
    return true;
  }

  function validateStep3() {
    if (!idPhoto) {
      toast.error(t("ارفع صورة شخصية", "Upload a profile photo"));
      return false;
    }
    if (!idFront) {
      toast.error(t("ارفع صورة وجه البطاقة", "Upload the front of your ID"));
      return false;
    }
    if (!idBack) {
      toast.error(t("ارفع صورة ظهر البطاقة", "Upload the back of your ID"));
      return false;
    }
    for (const f of [idPhoto, idFront, idBack]) {
      if (f.size > 5 * 1024 * 1024) {
        toast.error(t("حجم الصورة لازم يكون أقل من 5 ميجا", "Image size must be under 5 MB"));
        return false;
      }
      if (!f.type.startsWith("image/")) {
        toast.error(t("الملف لازم يكون صورة", "The file must be an image"));
        return false;
      }
    }
    return true;
  }

  function handleNext(e: React.FormEvent) {
    e.preventDefault();
    if (step === "form") {
      if (!validateStep1()) return;
      if (role === "technician") setStep("tech_details");
      else void doSignup();
    } else if (step === "tech_details") {
      if (!validateStep2()) return;
      setStep("tech_ids");
    } else if (step === "tech_ids") {
      if (!validateStep3()) return;
      void doSignup();
    }
  }

  async function uploadIdFiles(uid: string) {
    async function up(file: File, kind: string) {
      const ext = file.name.split(".").pop() || "jpg";
      const path = `${uid}/${kind}-${Date.now()}.${ext}`;
      const { error } = await supabase.storage.from("tech-ids").upload(path, file, {
        upsert: true,
        contentType: file.type,
      });
      if (error) throw error;
      return path;
    }
    const [photo, front, back] = await Promise.all([
      up(idPhoto!, "photo"),
      up(idFront!, "id-front"),
      up(idBack!, "id-back"),
    ]);
    return { photo, front, back };
  }

  async function doSignup() {
    setLoading(true);
    try {
      const phone = normalizePhone(form.phone);
      setNormPhone(phone);

      const email = form.email.trim();
      const { data, error } = await supabase.functions.invoke("signup-otp-start", {
        body: { phone, role, email },
      });
      if (error) {
        if (error.context instanceof Response && error.context.status === 409) {
          toast.error(
            t(
              "الرقم ده مسجّل قبل كده. سجّل دخول.",
              "This number is already registered. Please sign in.",
            ),
          );
          return;
        }
        throw error;
      }
      if (!data?.success || typeof data.challenge_id !== "string") {
        throw new Error(t("تعذّر إرسال رمز التحقق", "Could not send the verification code"));
      }
      setSignupChallengeId(data.challenge_id);
      setOtp("");
      setStep("otp");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : t("حدث خطأ", "Something went wrong"));
    } finally {
      setLoading(false);
    }
  }

  async function handleVerify(e: React.FormEvent) {
    e.preventDefault();
    if (otp.length !== 6 || !signupChallengeId) return;
    setLoading(true);
    try {
      const { data: completion, error: completionError } = await supabase.functions.invoke(
        "signup-otp-complete",
        {
          body: {
            challenge_id: signupChallengeId,
            phone: normPhone,
            email: form.email.trim(),
            code: otp,
            password: form.password,
            full_name: form.full_name,
            role,
            city: form.city,
            specialty: role === "technician" ? (specialties[0] ?? null) : null,
            specialties: role === "technician" ? specialties : [],
            age: role === "technician" ? form.age : null,
            experience_years: role === "technician" ? form.experience_years : null,
            profession: role === "technician" ? form.profession : null,
          },
        },
      );
      if (completionError) throw completionError;
      if (!completion?.success) {
        throw new Error(
          completion?.error || t("تعذّر إنشاء الحساب", "Could not create the account"),
        );
      }

      const { data: signedIn, error: signInError } = await supabase.auth.signInWithPassword({
        email: phoneToSyntheticEmail(normPhone),
        password: form.password,
      });
      if (signInError) {
        toast.success(
          t(
            "تم إنشاء الحساب والتحقق منه. سجّل الدخول للمتابعة.",
            "Your account is verified. Sign in to continue.",
          ),
        );
        nav({ to: "/login" });
        return;
      }

      if (role === "technician" && signedIn.user) {
        try {
          const paths = await uploadIdFiles(signedIn.user.id);
          const { error: uploadProfileError } = await supabase
            .from("profiles")
            .update({
              id_photo_path: paths.photo,
              id_card_front_path: paths.front,
              id_card_back_path: paths.back,
            })
            .eq("id", signedIn.user.id);
          if (uploadProfileError) throw uploadProfileError;
        } catch (uploadError) {
          console.error("ID upload failed:", uploadError);
          toast.error(
            t(
              "تعذر رفع صور الهوية. يمكنك رفعها لاحقاً من صفحة الحساب.",
              "Could not upload ID images. You can upload them later from your profile.",
            ),
          );
        }
      }

      if (role === "technician") {
        toast.success(
          t(
            "تم استلام طلبك وهيتم مراجعته من الإدارة",
            "Your application was received and will be reviewed by our team.",
          ),
        );
      } else {
        toast.success(t("تم التحقق بنجاح! أهلاً بيك", "Verified successfully! Welcome."));
      }
      if (role === "technician") {
        nav({ to: "/technician" });
      } else if (requestedSpecialty) {
        nav({ to: "/customer", search: { specialty: requestedSpecialty } });
      } else {
        nav({ to: "/customer", search: { specialty: undefined } });
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : t("رمز غير صحيح", "Invalid code"));
    } finally {
      setLoading(false);
    }
  }

  const totalSteps = role === "technician" ? 4 : 2;
  const currentStepIdx =
    step === "form"
      ? 1
      : step === "tech_details"
        ? 2
        : step === "tech_ids"
          ? 3
          : role === "technician"
            ? 4
            : 2;

  return (
    <div className="min-h-screen bg-background py-10 px-4 pb-32">
      <div className="mx-auto max-w-md">
        <div className="mb-6 flex items-center justify-between gap-3">
          <Link to="/" className="flex items-center gap-2">
            <Logo className="h-10 w-10" />
            <span className="text-xl font-bold text-primary">Quickley</span>
          </Link>
          <LanguageSwitcher compact />
        </div>

        <div className="glass-strong rounded-3xl p-6 md:p-8">
          {step !== "otp" && (
            <div className="mb-4 flex items-center gap-2">
              {Array.from({ length: totalSteps }).map((_, i) => {
                const n = i + 1;
                const done = n < currentStepIdx;
                const active = n === currentStepIdx;
                return (
                  <div
                    key={n}
                    className={`h-1.5 flex-1 rounded-full transition ${
                      done ? "bg-cyber" : active ? "bg-cyber/60" : "bg-muted"
                    }`}
                  />
                );
              })}
            </div>
          )}

          {step === "form" && (
            <>
              <h1 className="text-2xl font-bold text-primary">
                {t("إنشاء حساب جديد", "Create an account")}
              </h1>
              <p className="mt-1 text-sm text-muted-foreground">
                {t(
                  `الخطوة ${currentStepIdx} من ${totalSteps} — البيانات الأساسية`,
                  `Step ${currentStepIdx} of ${totalSteps} — Basic information`,
                )}
              </p>

              <div className="mt-6 grid grid-cols-2 gap-2 rounded-2xl bg-muted p-1">
                <button
                  type="button"
                  onClick={() => setRole("customer")}
                  disabled={loading}
                  className={`rounded-xl py-2.5 text-sm font-semibold transition ${role === "customer" ? "bg-card shadow text-primary" : "text-muted-foreground"}`}
                >
                  {t("عميل", "Customer")}
                </button>
                <button
                  type="button"
                  onClick={() => setRole("technician")}
                  disabled={loading}
                  className={`rounded-xl py-2.5 text-sm font-semibold transition ${role === "technician" ? "bg-card shadow text-primary" : "text-muted-foreground"}`}
                >
                  {t("فني", "Technician")}
                </button>
              </div>

              <form onSubmit={handleNext} className="mt-6 space-y-4">
                <Field label={t("الاسم بالكامل", "Full name")}>
                  <Input
                    required
                    value={form.full_name}
                    onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                    placeholder={
                      role === "technician"
                        ? t("الاسم بالكامل ثلاثي", "Full three-part name")
                        : ""
                    }
                  />
                </Field>
                <Field label={t("رقم الموبايل", "Phone number")}>
                  <Input
                    type="tel"
                    required
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    dir="ltr"
                    placeholder="01xxxxxxxxx"
                  />
                </Field>
                <Field label={t("البريد الإلكتروني للتحقق", "Verification email")}>
                  <Input
                    type="email"
                    required
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    dir="ltr"
                    placeholder="name@example.com"
                  />
                </Field>
                <Field
                  label={t("كلمة المرور (6 أحرف على الأقل)", "Password (at least 6 characters)")}
                >
                  <PasswordInput
                    minLength={6}
                    required
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    placeholder={t("كلمة المرور", "Password")}
                    dir="ltr"
                  />
                </Field>
                <Field label={t("تأكيد كلمة المرور", "Confirm password")}>
                  <PasswordInput
                    minLength={6}
                    required
                    value={form.password2}
                    onChange={(e) => setForm({ ...form, password2: e.target.value })}
                    placeholder="••••••"
                    dir="ltr"
                  />
                </Field>
                <Field label={t("المدينة", "City")}>
                  <Select value={form.city} onValueChange={(v) => setForm({ ...form, city: v })}>
                    <SelectTrigger>
                      <SelectValue placeholder={t("اختر المدينة", "Choose a city")} />
                    </SelectTrigger>
                    <SelectContent>
                      {CITIES.map((c) => (
                        <SelectItem key={c} value={c}>
                          {t(c, CITY_NAMES_EN[c] ?? c)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
                <Button
                  type="submit"
                  className="w-full h-11 accent-gradient text-white border-0 glow-ring"
                  disabled={loading}
                >
                  {loading
                    ? t("جاري...", "Please wait...")
                    : role === "technician"
                      ? t("التالي", "Next")
                      : t("إنشاء حساب جديد", "Create account")}
                </Button>
                <p className="text-center text-sm text-muted-foreground">
                  {t("عندك حساب؟", "Already have an account?")}{" "}
                  <Link
                    to="/login"
                    search={{ specialty: requestedSpecialty }}
                    className="font-semibold text-cyber"
                  >
                    {t("دخول", "Sign in")}
                  </Link>
                </p>
                <p className="text-center text-xs leading-relaxed text-muted-foreground">
                  {t("بإنشاء حساب، أنت توافق على", "By creating an account, you agree to the")}{" "}
                  <Link to="/terms" className="font-semibold text-cyber hover:underline">
                    {t("الشروط والأحكام وسياسة الخصوصية", "Terms and Privacy Policy")}
                  </Link>
                  .
                </p>
              </form>
            </>
          )}

          {step === "tech_details" && (
            <>
              <h1 className="text-2xl font-bold text-primary">
                {t("بيانات الفني", "Technician details")}
              </h1>
              <p className="mt-1 text-sm text-muted-foreground">
                {t(
                  `الخطوة ${currentStepIdx} من ${totalSteps} — الخبرة والتخصص`,
                  `Step ${currentStepIdx} of ${totalSteps} — Experience and specialty`,
                )}
              </p>

              <form onSubmit={handleNext} className="mt-6 space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <Field label={t("السن", "Age")}>
                    <Input
                      type="number"
                      min={18}
                      max={80}
                      required
                      value={form.age}
                      onChange={(e) => setForm({ ...form, age: e.target.value })}
                      dir="ltr"
                      placeholder="مثلاً: 30"
                    />
                  </Field>
                  <Field label={t("سنوات الخبرة", "Years of experience")}>
                    <Input
                      type="number"
                      min={0}
                      max={60}
                      required
                      value={form.experience_years}
                      onChange={(e) => setForm({ ...form, experience_years: e.target.value })}
                      dir="ltr"
                      placeholder="مثلاً: 5"
                    />
                  </Field>
                </div>
                <Field label={t("المهنة الأساسية", "Main trade")}>
                  <Input
                    required
                    value={form.profession}
                    onChange={(e) => setForm({ ...form, profession: e.target.value })}
                    placeholder={t("مثلاً: سباك صحي ومواسرجي", "e.g. plumber")}
                  />
                </Field>
                <Field
                  label={t(
                    "تخصصاتك (يمكنك اختيار أكثر من تخصص)",
                    "Your specialties (select all that apply)",
                  )}
                >
                  <div className="grid grid-cols-2 gap-2">
                    {SPECIALTIES.map((s) => {
                      const active = specialties.includes(s.id);
                      return (
                        <button
                          type="button"
                          key={s.id}
                          onClick={() =>
                            setSpecialties((prev) =>
                              active ? prev.filter((x) => x !== s.id) : [...prev, s.id],
                            )
                          }
                          className={`flex items-center gap-2 rounded-2xl border p-2.5 text-right text-sm transition ${active ? "border-cyber bg-cyber/10 text-primary glow-ring" : "border-border bg-card hover:border-primary/40"}`}
                        >
                          <span className="text-lg">{s.icon}</span>
                          <span className="font-medium">
                            {t(s.name, SPECIALTY_NAMES_EN[s.id] ?? s.name)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  {specialties.length > 0 && (
                    <p className="text-xs text-muted-foreground mt-1">
                      {t(
                        `تم اختيار ${specialties.length} تخصصاً`,
                        `${specialties.length} specialties selected`,
                      )}
                    </p>
                  )}
                </Field>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    className="flex-1"
                    onClick={() => setStep("form")}
                  >
                    {t("رجوع", "Back")}
                  </Button>
                  <Button type="submit" className="flex-1 accent-gradient text-white border-0">
                    {t("التالي", "Next")}
                  </Button>
                </div>
              </form>
            </>
          )}

          {step === "tech_ids" && (
            <>
              <h1 className="text-2xl font-bold text-primary">
                {t("توثيق الهوية", "Identity verification")}
              </h1>
              <p className="mt-1 text-sm text-muted-foreground">
                {t(
                  `الخطوة ${currentStepIdx} من ${totalSteps} — هنرفع صور بطاقتك. الصور دي خاصة وبيشوفها الإدارة بس للموافقة على حسابك.`,
                  `Step ${currentStepIdx} of ${totalSteps} — Upload your ID images. These are private and only visible to the team reviewing your account.`,
                )}
              </p>

              <form onSubmit={handleNext} className="mt-6 space-y-4">
                <FileField
                  label={t("صورة شخصية واضحة", "Clear profile photo")}
                  file={idPhoto}
                  onChange={setIdPhoto}
                />
                <FileField
                  label={t("وجه بطاقة الرقم القومي", "Front of national ID")}
                  file={idFront}
                  onChange={setIdFront}
                />
                <FileField
                  label={t("ظهر بطاقة الرقم القومي", "Back of national ID")}
                  file={idBack}
                  onChange={setIdBack}
                />

                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    className="flex-1"
                    onClick={() => setStep("tech_details")}
                    disabled={loading}
                  >
                    {t("رجوع", "Back")}
                  </Button>
                  <Button
                    type="submit"
                    className="flex-1 accent-gradient text-white border-0"
                    disabled={loading}
                  >
                    {loading
                      ? t("جاري الإرسال...", "Submitting...")
                      : t("إرسال الطلب", "Submit application")}
                  </Button>
                </div>
              </form>
            </>
          )}

          {step === "otp" && (
            <>
              <h1 className="text-2xl font-bold text-primary">
                {role === "customer"
                  ? t("تأكيد رمز التحقق", "Verify your code")
                  : t("تأكيد البريد الإلكتروني", "Verify email address")}
              </h1>
              {role === "customer" ? (
                <div
                  role="status"
                  className="mt-4 rounded-2xl border-2 border-cyber/50 bg-cyber/10 p-4 text-center"
                >
                  <p className="text-sm font-semibold text-primary">
                    {t("ادخل الرمز المكوّن من 6 أرقام المرسل إلى", "Enter the 6-digit code sent to")}
                  </p>
                  <p className="mt-2 font-semibold text-cyber" dir="ltr">
                    {form.email.trim()}
                  </p>
                </div>
              ) : (
                <p className="mt-1 text-sm text-muted-foreground">
                  {t("ادخل الرمز المكوّن من 6 أرقام المرسل إلى", "Enter the 6-digit code sent to")}{" "}
                  <span dir="ltr" className="font-semibold">
                    {form.email.trim()}
                  </span>
                </p>
              )}
              <form onSubmit={handleVerify} className="mt-6 space-y-6">
                <div dir="ltr" className="flex justify-center">
                  <InputOTP maxLength={6} value={otp} onChange={setOtp}>
                    <InputOTPGroup>
                      {[0, 1, 2, 3, 4, 5].map((i) => (
                        <InputOTPSlot key={i} index={i} />
                      ))}
                    </InputOTPGroup>
                  </InputOTP>
                </div>
                <Button
                  type="submit"
                  className="w-full h-11 accent-gradient text-white border-0"
                  disabled={loading || otp.length !== 6}
                >
                  {loading ? t("جاري التحقق...", "Verifying...") : t("تأكيد", "Verify")}
                </Button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-sm font-medium">{label}</Label>
      {children}
    </div>
  );
}

function FileField({
  label,
  file,
  onChange,
}: {
  label: string;
  file: File | null;
  onChange: (f: File | null) => void;
}) {
  const { t } = useLanguage();
  return (
    <div className="space-y-1.5">
      <Label className="text-sm font-medium">{label}</Label>
      <label
        className={`flex cursor-pointer items-center justify-between gap-3 rounded-2xl border-2 border-dashed p-3 transition ${file ? "border-cyber bg-cyber/5" : "border-border hover:border-primary/40"}`}
      >
        <div className="flex items-center gap-2">
          {file ? (
            <CheckCircle2 className="h-5 w-5 text-cyber" />
          ) : (
            <Upload className="h-5 w-5 text-muted-foreground" />
          )}
          <span className="text-sm">
            {file ? file.name : t("اضغط لاختيار صورة", "Tap to choose an image")}
          </span>
        </div>
        <span className="text-xs text-muted-foreground">{t("حد أقصى 5 ميجا", "Maximum 5 MB")}</span>
        <input
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => onChange(e.target.files?.[0] ?? null)}
        />
      </label>
    </div>
  );
}
