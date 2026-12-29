import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Logo } from "@/components/Logo";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { CITIES } from "@/lib/specialties";
import {
  LogOut,
  ShieldCheck,
  AlertCircle,
  Star,
  Save,
  Moon,
  BellRing,
  KeyRound,
  MapPin,
} from "lucide-react";
import { ComplaintDialog } from "@/components/ComplaintDialog";
import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";
import { useTheme } from "@/hooks/useTheme";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { useLanguage } from "@/hooks/useLanguage";
import { CITY_NAMES_EN } from "@/lib/localization";
import { LoadingIndicator } from "@/components/LoadingIndicator";
import { announceNotificationPreferenceChange } from "@/lib/notification-preferences";
import {
  arePushNotificationsEnabled,
  disablePushNotifications,
  enablePushNotifications,
  getPushNotificationStatus,
  isOneSignalConfigured,
  type PushNotificationStatus,
} from "@/lib/onesignal";

export const Route = createFileRoute("/account")({ component: AccountPage });

type PasskeySummary = {
  id: string;
  friendly_name?: string;
  created_at: string;
};

function AccountPage() {
  const { user, role, loading, signOut } = useAuth();
  const { preference, resolvedTheme, setPreference } = useTheme();
  const { t } = useLanguage();
  const nav = useNavigate();
  const [profile, setProfile] = useState<any>(null);
  const [form, setForm] = useState({ full_name: "", phone: "", city: "" });
  const [saving, setSaving] = useState(false);
  const [notificationsEnabled, setNotificationsEnabled] = useState(false);
  const [pushStatus, setPushStatus] = useState<PushNotificationStatus>("unavailable");
  const [locationEnabled, setLocationEnabled] = useState(false);
  const [preferencesLoaded, setPreferencesLoaded] = useState(false);
  const [updatingNotifications, setUpdatingNotifications] = useState(false);
  const [updatingLocation, setUpdatingLocation] = useState(false);
  const [passkeys, setPasskeys] = useState<PasskeySummary[]>([]);
  const [passkeysLoading, setPasskeysLoading] = useState(true);
  const [passkeyListError, setPasskeyListError] = useState<string | null>(null);
  const [registeringPasskey, setRegisteringPasskey] = useState(false);

  useEffect(() => {
    if (!loading && !user) nav({ to: "/login" });
  }, [user, loading, nav]);

  useEffect(() => {
    if (!user) return;
    supabase.rpc("get_my_profile").then(({ data, error }) => {
      if (error) {
        console.error("Could not load the account profile.", error);
        toast.error(t("تعذّر تحميل بيانات الحساب", "Could not load account details"));
        return;
      }
      setProfile(data);
      if (data) {
        setNotificationsEnabled(data.notifications_enabled === true);
        setLocationEnabled(data.location_enabled === true);
        setForm({
          full_name: data.full_name ?? "",
          phone: data.phone ?? "",
          city: data.city ?? "",
        });
      }
      setPreferencesLoaded(true);
    });
  }, [user, t]);

  useEffect(() => {
    if (!user?.id) {
      setPushStatus("unavailable");
      return;
    }

    let active = true;
    const refreshStatus = async () => {
      try {
        const status = await getPushNotificationStatus();
        if (active) setPushStatus(status);
      } catch (error) {
        console.error("Could not read the OneSignal subscription status.", error);
        if (active) setPushStatus("unavailable");
      }
    };
    const refreshOnVisibility = () => {
      if (document.visibilityState === "visible") void refreshStatus();
    };

    void refreshStatus();
    window.addEventListener("focus", refreshOnVisibility);
    document.addEventListener("visibilitychange", refreshOnVisibility);
    return () => {
      active = false;
      window.removeEventListener("focus", refreshOnVisibility);
      document.removeEventListener("visibilitychange", refreshOnVisibility);
    };
  }, [user]);

  useEffect(() => {
    let active = true;
    if (!user) {
      setPasskeys([]);
      setPasskeysLoading(false);
      return;
    }

    setPasskeysLoading(true);
    setPasskeys([]);
    setPasskeyListError(null);
    void supabase.auth.passkey
      .list()
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          setPasskeyListError(error.message);
          return;
        }
        setPasskeyListError(null);
        setPasskeys(data ?? []);
      })
      .catch((error: unknown) => {
        if (active) {
          setPasskeyListError(
            error instanceof Error
              ? error.message
              : t("تعذّر تحميل مفاتيح المرور", "Could not load passkeys"),
          );
        }
      })
      .finally(() => {
        if (active) setPasskeysLoading(false);
      });

    return () => {
      active = false;
    };
  }, [user?.id, t]);

  if (loading || !user) return <LoadingIndicator fullscreen />;

  const passkeySupported =
    typeof window !== "undefined" &&
    window.isSecureContext &&
    "PublicKeyCredential" in window &&
    "credentials" in navigator;
  const roleLabel =
    role === "admin"
      ? t("مسؤول", "Administrator")
      : role === "technician"
        ? t("فني", "Technician")
        : t("عميل", "Customer");

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const { error } = await supabase
      .from("profiles")
      .update({ city: form.city || null })
      .eq("id", user!.id);
    setSaving(false);
    if (error) {
      toast.error(`${t("تعذّر حفظ التعديلات: ", "Could not save changes: ")}${error.message}`);
      return;
    }
    setProfile({ ...(profile ?? {}), ...form });
    toast.success(t("تم حفظ التعديلات بنجاح", "Changes saved successfully"));
  }

  async function handleNotificationsToggle(enabled: boolean) {
    const userId = user?.id;
    if (!userId) return;

    setUpdatingNotifications(true);
    let pushSetupError: unknown = null;
    try {
      if (enabled && isOneSignalConfigured) {
        try {
          await enablePushNotifications(userId);
        } catch (error) {
          pushSetupError = error;
        }
      }

      const { error } = await supabase
        .from("profiles")
        .update({ notifications_enabled: enabled })
        .eq("id", userId);
      if (error) {
        if (enabled && arePushNotificationsEnabled()) {
          try {
            await disablePushNotifications();
          } catch (cleanupError) {
            console.error(
              "Could not undo a push subscription after saving preferences failed.",
              cleanupError,
            );
          }
        }
        throw error;
      }

      setNotificationsEnabled(enabled);
      announceNotificationPreferenceChange(enabled);

      if (
        !enabled &&
        isOneSignalConfigured &&
        (arePushNotificationsEnabled() || pushStatus === "enabled")
      ) {
        try {
          await disablePushNotifications();
        } catch (error) {
          console.error(
            "Notification preference is disabled, but this device could not opt out of OneSignal.",
            error,
          );
          toast.error(
            t(
              "تم إيقاف الإشعارات في الحساب، لكن تعذّر إلغاء اشتراك هذا الجهاز. أعد المحاولة أو أوقف الإشعارات من إعدادات الجهاز.",
              "Notifications are disabled for the account, but this device could not unsubscribe. Retry or disable notifications in device settings.",
            ),
          );
          return;
        }
      }

      try {
        setPushStatus(await getPushNotificationStatus());
      } catch (error) {
        console.error("Could not refresh the OneSignal subscription status.", error);
        setPushStatus("unavailable");
      }

      if (pushSetupError) {
        console.error(
          "In-app notifications were enabled, but push permission setup failed.",
          pushSetupError,
        );
        toast.error(
          pushSetupError instanceof Error
            ? pushSetupError.message
            : t(
                "تم تفعيل إشعارات التطبيق، لكن تعذّر تفعيل إشعارات الجهاز.",
                "In-app notifications are enabled, but device push could not be enabled.",
              ),
        );
        return;
      }

      toast.success(
        enabled
          ? t("تم تفعيل الإشعارات", "Notifications enabled")
          : t("تم إيقاف الإشعارات", "Notifications disabled"),
      );
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : t("تعذر تحديث إعداد الإشعارات", "Could not update notification settings"),
      );
    } finally {
      setUpdatingNotifications(false);
    }
  }

  async function handleLocationToggle(enabled: boolean) {
    const userId = user?.id;
    if (!userId) return;

    setUpdatingLocation(true);
    try {
      const { error } = await supabase
        .from("profiles")
        .update({ location_enabled: enabled })
        .eq("id", userId);
      if (error) throw error;

      setLocationEnabled(enabled);
      toast.success(
        enabled
          ? t("تم السماح باستخدام الموقع عند الحاجة", "Location may be used when needed")
          : t("تم إيقاف مشاركة الموقع", "Location sharing disabled"),
      );
    } catch (error) {
      console.error("Could not update location preference.", error);
      toast.error(
        t(
          "تعذّر حفظ إعداد الموقع. حاول مرة أخرى.",
          "Could not save location preference. Please try again.",
        ),
      );
    } finally {
      setUpdatingLocation(false);
    }
  }

  async function handleRegisterPasskey() {
    setRegisteringPasskey(true);
    try {
      const { data, error } = await supabase.auth.registerPasskey();
      if (error) throw error;
      if (!data) throw new Error(t("تعذّر تسجيل مفتاح المرور", "Could not register passkey"));
      setPasskeys((current) => [data, ...current.filter((passkey) => passkey.id !== data.id)]);
      toast.success(t("تم تسجيل مفتاح المرور", "Passkey registered"));
    } catch (error: unknown) {
      toast.error(
        error instanceof Error
          ? error.message
          : t("تعذّر تسجيل مفتاح المرور", "Could not register passkey"),
      );
    } finally {
      setRegisteringPasskey(false);
    }
  }

  return (
    <div className="min-h-screen pb-32">
      <header className="glass sticky top-[env(safe-area-inset-top)] z-40 border-b">
        <div className="mx-auto flex max-w-md items-center justify-between px-4 py-4">
          <Link to="/" className="flex items-center gap-2">
            <Logo className="h-9 w-9" />
            <span className="font-bold text-primary">{t("الحساب", "Profile")}</span>
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-md px-4 py-6 space-y-4">
        <div className="glass-strong rounded-3xl p-6 text-center">
          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full accent-gradient text-3xl text-white font-bold glow-ring">
            {(form.full_name || profile?.full_name || "?").slice(0, 1)}
          </div>
          <h2 className="mt-4 text-xl font-bold text-primary">{form.full_name || "—"}</h2>
          <span className="mt-1 inline-block rounded-full bg-cyber/10 px-3 py-0.5 text-xs font-semibold text-cyber">
            {roleLabel}
          </span>
          {role === "technician" && profile && (
            <div className="mt-3 inline-flex items-center gap-1 text-sm text-muted-foreground">
              <Star className="h-4 w-4 fill-[oklch(var(--gold))] text-[oklch(var(--gold))]" />
              {(profile.avg_rating ?? 0).toFixed(1)} ({profile.ratings_count ?? 0} تقييم)
            </div>
          )}
        </div>

        <form onSubmit={handleSave} className="glass rounded-3xl p-5 space-y-4">
          <h3 className="font-bold text-primary">{t("بيانات الحساب", "Profile details")}</h3>
          <div className="space-y-1.5">
            <Label>{t("الاسم", "Name")}</Label>
            <Input
              readOnly
              value={form.full_name}
              placeholder="—"
              maxLength={120}
              className="bg-muted/50 cursor-not-allowed"
            />
            <p className="text-[11px] text-muted-foreground">
              {t("تم جلبه من حسابك", "Retrieved from your account")}
            </p>
          </div>
          <div className="space-y-1.5">
            <Label>{t("رقم الموبايل", "Phone number")}</Label>
            <Input
              readOnly
              dir="ltr"
              value={form.phone}
              placeholder="—"
              maxLength={30}
              className="bg-muted/50 cursor-not-allowed"
            />
            <p className="text-[11px] text-muted-foreground">
              {t("تم جلبه من حسابك", "Retrieved from your account")}
            </p>
          </div>
          <div className="space-y-1.5">
            <Label>{t("المدينة", "City")}</Label>
            <Select
              value={form.city || undefined}
              onValueChange={(v) => setForm({ ...form, city: v })}
            >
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
          </div>
          <Button
            type="submit"
            className="w-full h-12 rounded-2xl accent-gradient text-white border-0 gap-2"
            disabled={saving}
          >
            <Save className="h-4 w-4" />{" "}
            {saving ? t("جاري الحفظ...", "Saving...") : t("حفظ التعديلات", "Save changes")}
          </Button>
        </form>

        <div className="glass rounded-2xl p-4 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyber/10 text-cyber">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div className="flex-1">
            <div className="text-xs text-muted-foreground">{t("الحالة", "Status")}</div>
            <div className="font-semibold text-primary">{roleLabel}</div>
          </div>
        </div>

        <section className="glass rounded-2xl p-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-cyber/10 text-cyber">
              <KeyRound className="h-5 w-5" />
            </div>
            <div className="flex-1">
              <h3 className="font-semibold text-primary">
                {t("مفاتيح المرور", "Passkeys")}
              </h3>
              <p className="mt-1 text-xs text-muted-foreground">
                {t(
                  "سجّل الدخول ببصمة أو رمز جهازك دون الحاجة إلى كلمة مرور.",
                  "Sign in with your device biometrics or PIN instead of a password.",
                )}
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            className="mt-4 w-full gap-2"
            onClick={handleRegisterPasskey}
            disabled={registeringPasskey || !passkeySupported}
          >
            <KeyRound className="h-4 w-4" />
            {registeringPasskey
              ? t("جاري التسجيل...", "Registering...")
              : t("إضافة مفتاح مرور", "Add a passkey")}
          </Button>
          {!passkeySupported && (
            <p className="mt-2 text-xs text-muted-foreground">
              {t(
                "مفاتيح المرور تتطلب متصفحاً مدعوماً واتصالاً آمناً عبر HTTPS.",
                "Passkeys require a supported browser and a secure HTTPS connection.",
              )}
            </p>
          )}
          <div className="mt-3 space-y-2">
            {passkeysLoading ? (
              <p className="text-xs text-muted-foreground">
                {t("جاري تحميل المفاتيح...", "Loading passkeys...")}
              </p>
            ) : passkeyListError ? (
              <p className="text-xs text-destructive">
                {t("تعذّر تحميل مفاتيح المرور: ", "Could not load passkeys: ")}
                {passkeyListError}
              </p>
            ) : passkeys.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                {t("لم يتم تسجيل مفاتيح مرور بعد.", "No passkeys registered yet.")}
              </p>
            ) : (
              passkeys.map((passkey) => (
                <div
                  key={passkey.id}
                  className="rounded-xl bg-muted/60 px-3 py-2 text-sm text-foreground"
                >
                  {passkey.friendly_name || t("مفتاح مرور", "Passkey")}
                </div>
              ))
            )}
          </div>
        </section>

        <div className="glass rounded-2xl p-4 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyber/10 text-cyber">
            <Moon className="h-5 w-5" />
          </div>
          <div className="flex-1">
            <div className="font-semibold text-primary">{t("الوضع الداكن", "Dark mode")}</div>
            <div className="text-xs text-muted-foreground">
              {t(
                "يتبع إعداد جهازك تلقائيًا حتى تختار بنفسك",
                "Follows your device setting until you choose manually",
              )}
            </div>
          </div>
          <div className="flex items-center gap-2">
            {preference !== "system" && (
              <button
                type="button"
                onClick={() => setPreference("system")}
                className="text-xs font-semibold text-cyber"
              >
                {t("تلقائي", "Automatic")}
              </button>
            )}
            <Switch
              checked={resolvedTheme === "dark"}
              onCheckedChange={(enabled) => setPreference(enabled ? "dark" : "light")}
              aria-label={t("تفعيل الوضع الداكن", "Enable dark mode")}
            />
          </div>
        </div>

        <div className="glass rounded-2xl p-4 flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-cyber/10 text-cyber">
            <BellRing className="h-5 w-5" />
          </div>
          <div className="flex-1">
            <div className="font-semibold text-primary">{t("الإشعارات", "Notifications")}</div>
            <p className="mt-1 text-xs text-muted-foreground">
              {isOneSignalConfigured
                ? t(
                    "تحكم في إشعارات التطبيق. عند التفعيل سيُطلب إذن الجهاز لتلقي الإشعارات الفورية.",
                    "Control app notifications. Enabling them requests device permission for push notifications.",
                  )
                : t(
                    "يمكنك التحكم في سجل الإشعارات داخل التطبيق. الإشعارات الفورية تحتاج إعداد OneSignal.",
                    "Control in-app notifications here. Push notifications require OneSignal configuration.",
                  )}
            </p>
            <div className="mt-3 flex items-center justify-between gap-3">
              <span className="text-sm">{t("السماح بالإشعارات", "Allow notifications")}</span>
              <Switch
                checked={notificationsEnabled}
                onCheckedChange={handleNotificationsToggle}
                disabled={!preferencesLoaded || updatingNotifications}
                aria-label={t("السماح بالإشعارات", "Allow notifications")}
              />
            </div>
            <p className="mt-2 text-[11px] text-muted-foreground">
              {t(
                "على iPhone/iPad: أضف التطبيق إلى الشاشة الرئيسية، ثم افتحه وفعّل الإشعارات. يلزم iOS/iPadOS 16.4 أو أحدث.",
                "On iPhone/iPad, add the app to your Home Screen, open it, then enable notifications. iOS/iPadOS 16.4 or later is required.",
              )}
            </p>
            {isOneSignalConfigured && (
              <p className="mt-2 text-[11px] text-muted-foreground" aria-live="polite">
                {t("حالة الإشعارات الفورية: ", "Push notification status: ")}
                {pushStatus === "enabled"
                  ? t("مفعّلة", "Enabled")
                  : pushStatus === "denied"
                    ? t("مرفوضة من المتصفح", "Blocked by the browser")
                    : pushStatus === "disabled"
                      ? t("غير مفعّلة", "Disabled")
                      : t("غير متاحة على هذا الجهاز", "Unavailable on this device")}
              </p>
            )}
          </div>
        </div>

        <div className="glass rounded-2xl p-4 flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-cyber/10 text-cyber">
            <MapPin className="h-5 w-5" />
          </div>
          <div className="flex-1">
            <div className="font-semibold text-primary">
              {t("مشاركة الموقع", "Location sharing")}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {t(
                "لن يطلب التطبيق موقعك تلقائياً. لن يُستخدم إلا عند تفعيل الخيار واحتياج الخدمة إليه.",
                "The app will not request your location automatically. It will only be used when enabled and needed for a service.",
              )}
            </p>
            <div className="mt-3 flex items-center justify-between gap-3">
              <span className="text-sm">{t("السماح باستخدام الموقع", "Allow location use")}</span>
              <Switch
                checked={locationEnabled}
                onCheckedChange={handleLocationToggle}
                disabled={!preferencesLoaded || updatingLocation}
                aria-label={t("السماح باستخدام الموقع", "Allow location use")}
              />
            </div>
          </div>
        </div>

        <div className="glass rounded-2xl p-4 flex items-center justify-between gap-3">
          <div>
            <div className="font-semibold text-primary">{t("اللغة", "Language")}</div>
            <div className="text-xs text-muted-foreground">
              {t("اختر لغة التطبيق", "Choose the app language")}
            </div>
          </div>
          <LanguageSwitcher compact />
        </div>

        <ComplaintDialog>
          <Button variant="outline" className="w-full h-12 rounded-2xl gap-2">
            <AlertCircle className="h-4 w-4" /> {t("تقديم شكوى", "Submit a complaint")}
          </Button>
        </ComplaintDialog>

        {role === "admin" && (
          <Button asChild className="w-full h-12 rounded-2xl">
            <Link to="/admin">{t("لوحة الإدارة", "Admin dashboard")}</Link>
          </Button>
        )}

        <Button
          variant="destructive"
          className="w-full h-12 rounded-2xl gap-2"
          onClick={async () => {
            await signOut();
            nav({ to: "/" });
          }}
        >
          <LogOut className="h-4 w-4" /> {t("تسجيل خروج", "Sign out")}
        </Button>
      </main>
    </div>
  );
}
