import { useEffect, useRef, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { playNotificationSound } from "@/lib/notification-sound";
import { toast } from "sonner";
import {
  notificationPreferenceEvent,
  notificationPreferenceStorageKey,
} from "@/lib/notification-preferences";

type NotificationRow = {
  id: string;
  user_id: string;
  title: string;
  body: string | null;
};

async function notificationsAreEnabled() {
  const { data: profile, error } = await supabase.rpc("get_my_profile");
  if (error) {
    console.error("Could not check notification preferences.", error);
    return false;
  }
  return profile?.notifications_enabled === true;
}

export function NotificationSoundListener() {
  const { user } = useAuth();
  const [preferenceRevision, setPreferenceRevision] = useState(0);
  const seenNotifications = useRef(new Set<string>());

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

    const userId = user.id;
    let cancelled = false;
    let channel: RealtimeChannel | null = null;

    async function subscribe() {
      if (!(await notificationsAreEnabled())) return;
      if (cancelled) return;

      channel = supabase.channel(`notification-sounds:${userId}`);
      channel.on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          const notification = payload.new as NotificationRow;
          if (
            notification.user_id !== userId ||
            typeof notification.id !== "string" ||
            seenNotifications.current.has(notification.id)
          ) {
            return;
          }

          seenNotifications.current.add(notification.id);
          if (seenNotifications.current.size > 500) {
            const oldestId = seenNotifications.current.values().next().value;
            if (typeof oldestId === "string") seenNotifications.current.delete(oldestId);
          }

          void notificationsAreEnabled().then((enabled) => {
            if (!enabled || cancelled || document.visibilityState !== "visible") return;
            toast(notification.title, { description: notification.body ?? undefined });
            playNotificationSound();
          });
        },
      );

      channel.subscribe((status, error) => {
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          console.error("Realtime notification subscription failed.", error);
          toast.error("انقطع اتصال التنبيهات الفورية. تحقق من اتصال الإنترنت.");
        }
      });
    }

    void subscribe();

    return () => {
      cancelled = true;
      if (channel) void supabase.removeChannel(channel);
    };
  }, [preferenceRevision, user]);

  return null;
}
