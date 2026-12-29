import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

Deno.serve(async (request) => {
  if (request.method !== "POST") {
    return new Response("Method not allowed", { status: 405 });
  }

  const webhookSecret = Deno.env.get("ONESIGNAL_WEBHOOK_SECRET");
  if (!webhookSecret) {
    console.error("ONESIGNAL_WEBHOOK_SECRET is not configured.");
    return new Response("Push webhook is not configured.", { status: 500 });
  }
  if (request.headers.get("x-webhook-secret") !== webhookSecret) {
    return new Response("Unauthorized", { status: 401 });
  }

  let payload: { type?: string; table?: string; record?: Record<string, unknown> };
  try {
    payload = await request.json();
  } catch {
    return new Response("Invalid JSON payload.", { status: 400 });
  }
  const notification = payload?.record;
  if (
    payload?.type !== "INSERT" ||
    payload?.table !== "notifications" ||
    typeof notification?.user_id !== "string" ||
    typeof notification?.title !== "string"
  ) {
    return new Response("Invalid notification webhook payload.", { status: 400 });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) {
    console.error("Supabase service credentials are not configured for push preference checks.");
    return new Response("Push preference check is not configured.", { status: 500 });
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: profile, error: preferenceError } = await supabase
    .from("profiles")
    .select("notifications_enabled")
    .eq("id", notification.user_id)
    .maybeSingle();

  if (preferenceError) {
    console.error("Could not check notification preferences.", preferenceError);
    return new Response("Could not check notification preferences.", { status: 500 });
  }
  if (profile?.notifications_enabled !== true) {
    return Response.json({ sent: false, skipped: "notifications_disabled" });
  }

  const appId = Deno.env.get("ONESIGNAL_APP_ID");
  const apiKey = Deno.env.get("ONESIGNAL_REST_API_KEY");
  if (!appId || !apiKey) {
    console.error("OneSignal server credentials are not configured.");
    return new Response("Push delivery is not configured.", { status: 500 });
  }

  const pushResponse = await fetch("https://api.onesignal.com/notifications", {
    method: "POST",
    headers: {
      Authorization: `Key ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      app_id: appId,
      target_channel: "push",
      priority: 10,
      include_aliases: { external_id: [notification.user_id] },
      headings: { ar: notification.title, en: notification.title },
      contents: {
        ar: notification.body ?? notification.title,
        en: notification.body ?? notification.title,
      },
      data: { path: notification.link ?? "/notifications" },
    }),
  });

  if (!pushResponse.ok) {
    const responseBody = await pushResponse.text();
    console.error("OneSignal rejected a push notification.", responseBody);
    return new Response("OneSignal delivery failed.", { status: 502 });
  }

  return Response.json({ sent: true });
});
