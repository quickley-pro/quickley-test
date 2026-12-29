import { useEffect } from "react";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import {
  arePushNotificationsEnabled,
  disablePushNotifications,
  syncPushIdentity,
} from "@/lib/onesignal";

export function OneSignalIdentitySync() {
  const { user } = useAuth();
  const userId = user?.id;

  useEffect(() => {
    if (!userId || !arePushNotificationsEnabled()) return;

    let active = true;
    void (async () => {
      const { data: profile, error } = await supabase.rpc("get_my_profile");
      if (error) {
        console.error("Could not load notification preferences for push identity sync.", error);
        return;
      }
      if (!active) return;

      try {
        if (profile?.notifications_enabled !== true) {
          await disablePushNotifications();
          return;
        }
        await syncPushIdentity(userId);
      } catch (error: unknown) {
        console.error("Could not sync the signed-in user with push notifications.", error);
      }
    })();

    return () => {
      active = false;
    };
  }, [userId]);

  return null;
}
