export const notificationPreferenceEvent = "quickley:notification-preference-changed";
export const notificationPreferenceStorageKey = "quickley.notifications-enabled";

export function announceNotificationPreferenceChange(enabled: boolean) {
  if (typeof window === "undefined") return;

  try {
    window.localStorage.setItem(notificationPreferenceStorageKey, String(enabled));
  } catch (error) {
    console.error("Could not sync notification preferences across tabs.", error);
  }

  window.dispatchEvent(new Event(notificationPreferenceEvent));
}
