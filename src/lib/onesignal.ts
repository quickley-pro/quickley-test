const appId = import.meta.env.VITE_ONESIGNAL_APP_ID as string | undefined;
const enabledStorageKey = "engezny-push-enabled";

interface OneSignalClient {
  init(options: { appId: string; allowLocalhostAsSecureOrigin?: boolean }): Promise<void>;
  login(externalId: string): Promise<void>;
  logout(): Promise<void>;
  Notifications: {
    requestPermission(): Promise<void>;
    addEventListener(
      event: "click",
      listener: (event: {
        notification: { additionalData?: Record<string, unknown> | null };
      }) => void,
    ): void;
  };
  User: {
    PushSubscription: {
      optedIn: boolean;
      optIn(): Promise<void>;
      optOut(): Promise<void>;
    };
  };
}

export type PushNotificationStatus = "enabled" | "disabled" | "denied" | "unavailable";

type OneSignalDeferredCallback = (client: OneSignalClient) => void | Promise<void>;

declare global {
  interface Window {
    OneSignalDeferred?: OneSignalDeferredCallback[];
  }
}

let clientPromise: Promise<OneSignalClient> | null = null;

export const isOneSignalConfigured = Boolean(appId);

export async function getPushNotificationStatus(): Promise<PushNotificationStatus> {
  if (!isOneSignalConfigured || typeof window === "undefined" || !("Notification" in window)) {
    return "unavailable";
  }
  if (Notification.permission === "denied") return "denied";

  const client = await getOneSignalClient();
  if (Notification.permission !== "granted") return "disabled";
  return client.User.PushSubscription.optedIn ? "enabled" : "disabled";
}

function getOneSignalClient(): Promise<OneSignalClient> {
  if (!appId) {
    return Promise.reject(new Error("Push notifications are not configured."));
  }
  if (typeof window === "undefined") {
    return Promise.reject(new Error("Push notifications are only available in a browser."));
  }
  if (clientPromise) return clientPromise;

  clientPromise = new Promise<OneSignalClient>((resolve, reject) => {
    const callbacks = (window.OneSignalDeferred ??= []);
    callbacks.push(async (client) => {
      try {
        const localhost = ["localhost", "127.0.0.1"].includes(window.location.hostname);
        await client.init({ appId, allowLocalhostAsSecureOrigin: localhost });
        client.Notifications.addEventListener("click", (event) => {
          const path = event.notification.additionalData?.path;
          if (typeof path === "string" && path.startsWith("/") && !path.startsWith("//")) {
            window.location.assign(path);
          }
        });
        resolve(client);
      } catch (error) {
        reject(error);
      }
    });

    if (!document.getElementById("onesignal-page-sdk")) {
      const script = document.createElement("script");
      script.id = "onesignal-page-sdk";
      script.src = "https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js";
      script.defer = true;
      script.onerror = () => reject(new Error("Could not load the OneSignal SDK."));
      document.head.appendChild(script);
    }
  }).catch((error: unknown) => {
    clientPromise = null;
    throw error;
  });

  return clientPromise;
}

export async function enablePushNotifications(userId: string) {
  const client = await getOneSignalClient();
  if (!("Notification" in window)) {
    throw new Error("This browser does not support push notifications.");
  }
  await client.Notifications.requestPermission();
  if (Notification.permission !== "granted") {
    throw new Error("Notification permission was not granted.");
  }

  await client.User.PushSubscription.optIn();
  if (!client.User.PushSubscription.optedIn) {
    throw new Error("The browser did not complete the push subscription.");
  }
  await client.login(userId);
  localStorage.setItem(enabledStorageKey, "true");
}

export async function syncPushIdentity(userId: string) {
  if (localStorage.getItem(enabledStorageKey) !== "true") return;
  const client = await getOneSignalClient();
  await client.login(userId);
}

export async function disablePushNotifications() {
  if (typeof window !== "undefined") {
    localStorage.removeItem(enabledStorageKey);
  }
  if (!isOneSignalConfigured) return;

  const client = await getOneSignalClient();
  await client.User.PushSubscription.optOut();
  await client.logout();
}

export async function logoutPushIdentity() {
  if (!isOneSignalConfigured || localStorage.getItem(enabledStorageKey) !== "true") return;
  const client = await getOneSignalClient();
  await client.logout();
}

export function arePushNotificationsEnabled() {
  return typeof window !== "undefined" && localStorage.getItem(enabledStorageKey) === "true";
}
