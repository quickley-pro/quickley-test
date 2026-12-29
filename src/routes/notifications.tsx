import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Logo } from "@/components/Logo";
import { useAuth } from "@/hooks/useAuth";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Bell, CheckCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/hooks/useLanguage";
import { LoadingIndicator } from "@/components/LoadingIndicator";
import { toast } from "sonner";
import {
  notificationPreferenceEvent,
  notificationPreferenceStorageKey,
} from "@/lib/notification-preferences";

export const Route = createFileRoute("/notifications")({ component: NotificationsPage });

interface Notif {
  id: string;
  type: string;
  title: string;
  body: string | null;
  link: string | null;
  read: boolean;
  created_at: string;
}

function NotificationsPage() {
  const { user, loading } = useAuth();
  const { language, t } = useLanguage();
  const nav = useNavigate();
  const [items, setItems] = useState<Notif[]>([]);
  const [notificationsEnabled, setNotificationsEnabled] = useState<boolean | null>(null);
  const [preferenceRevision, setPreferenceRevision] = useState(0);

  useEffect(() => {
    if (!loading && !user) nav({ to: "/login" });
  }, [user, loading, nav]);

  useEffect(() => {
    const refresh = () => setPreferenceRevision((revision) => revision + 1);
    const onStorage = (event: StorageEvent) => {
      if (event.key === notificationPreferenceStorageKey) refresh();
    };

    window.addEventListener(notificationPreferenceEvent, refresh);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(notificationPreferenceEvent, refresh);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  useEffect(() => {
    if (!user) return;
    let active = true;
    let channel: ReturnType<typeof supabase.channel> | null = null;
    setNotificationsEnabled(null);
    setItems([]);

    const loadItems = async () => {
      const { data, error } = await supabase
        .from("notifications")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(50);

      if (error) {
        console.error("Could not load notifications.", error);
        if (active) toast.error(t("تعذّر تحميل الإشعارات", "Could not load notifications"));
        return;
      }
      if (active) setItems((data as Notif[]) ?? []);
    };

    const initialize = async () => {
      const { data: profile, error } = await supabase.rpc("get_my_profile");
      if (error) {
        console.error("Could not load notification preferences.", error);
        if (active) {
          setNotificationsEnabled(false);
          toast.error(t("تعذّر تحميل إعدادات الإشعارات", "Could not load notification settings"));
        }
        return;
      }
      if (!active) return;

      const enabled = profile?.notifications_enabled === true;
      setNotificationsEnabled(enabled);
      if (!enabled) return;

      await loadItems();
      if (!active) return;

      channel = supabase
        .channel(`notif:${user.id}`)
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "notifications",
            filter: `user_id=eq.${user.id}`,
          },
          () => void loadItems(),
        )
        .subscribe();
    };

    void initialize().catch((error: unknown) => {
      console.error("Could not initialize notifications.", error);
      if (active) {
        setNotificationsEnabled(false);
        toast.error(t("تعذّر تحميل الإشعارات", "Could not load notifications"));
      }
    });

    return () => {
      active = false;
      if (channel) void supabase.removeChannel(channel);
    };
  }, [preferenceRevision, t, user]);

  async function markAllRead() {
    if (!user) return;
    await supabase
      .from("notifications")
      .update({ read: true })
      .eq("user_id", user.id)
      .eq("read", false);
  }

  async function markRead(id: string) {
    await supabase.from("notifications").update({ read: true }).eq("id", id);
  }

  if (loading || !user || notificationsEnabled === null) return <LoadingIndicator fullscreen />;
  const unread = items.filter((i) => !i.read).length;

  return (
    <div className="min-h-screen pb-32">
      <header className="glass sticky top-[env(safe-area-inset-top)] z-40 border-b">
        <div className="mx-auto flex max-w-md items-center gap-3 px-4 py-4">
          <Link to="/" className="flex items-center gap-2">
            <Logo className="h-9 w-9" />
          </Link>
          <span className="font-bold text-primary">{t("الإشعارات", "Notifications")}</span>
          {unread > 0 && (
            <Button size="sm" variant="outline" className="mr-auto gap-1" onClick={markAllRead}>
              <CheckCheck className="h-4 w-4" /> {t("تعليم كقراءة", "Mark all as read")}
            </Button>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-md px-4 py-6 space-y-3">
        {!notificationsEnabled ? (
          <div className="glass rounded-3xl p-8 text-center">
            <Bell className="mx-auto h-10 w-10 text-muted-foreground" />
            <p className="mt-3 text-sm text-muted-foreground">
              {t(
                "الإشعارات متوقفة من إعدادات الحساب",
                "Notifications are disabled in account settings",
              )}
            </p>
            <Button asChild variant="outline" className="mt-4">
              <Link to="/account">{t("إعدادات الإشعارات", "Notification settings")}</Link>
            </Button>
          </div>
        ) : items.length === 0 ? (
          <div className="glass rounded-3xl p-8 text-center">
            <Bell className="mx-auto h-10 w-10 text-muted-foreground" />
            <p className="mt-3 text-sm text-muted-foreground">
              {t("مفيش إشعارات لسه", "No notifications yet")}
            </p>
          </div>
        ) : (
          items.map((n) => {
            const content = (
              <div
                className={`glass rounded-2xl p-4 flex items-start gap-3 ${!n.read ? "ring-2 ring-primary/30" : ""}`}
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyber/10 text-xl">
                  🔔
                </div>
                <div className="flex-1">
                  <div className="font-semibold text-primary">{n.title}</div>
                  {n.body && <div className="text-xs text-muted-foreground mt-0.5">{n.body}</div>}
                  <div className="text-[11px] text-muted-foreground mt-1">
                    {new Date(n.created_at).toLocaleString(language === "ar" ? "ar" : "en")}
                  </div>
                </div>
                {!n.read && <span className="h-2 w-2 rounded-full bg-primary" />}
              </div>
            );
            return n.link ? (
              <Link key={n.id} to={n.link as any} onClick={() => markRead(n.id)}>
                {content}
              </Link>
            ) : (
              <button key={n.id} className="w-full text-right" onClick={() => markRead(n.id)}>
                {content}
              </button>
            );
          })
        )}
      </main>
    </div>
  );
}
