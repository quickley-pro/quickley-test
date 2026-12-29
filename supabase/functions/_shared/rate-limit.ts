import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

interface RateLimitRule {
  subject: "phone" | "email" | "ip" | "global";
  value: string;
  limit: number;
  windowSeconds: number;
}

async function bucketKey(
  key: CryptoKey,
  subject: RateLimitRule["subject"],
  value: string,
  windowSeconds: number,
) {
  const data = new TextEncoder().encode(`${subject}:${windowSeconds}:${value}`);
  const digest = await crypto.subtle.sign("HMAC", key, data);
  return `otp:${Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("")}`;
}

export async function enforceRateLimits(
  supabase: SupabaseClient,
  req: Request,
  rules: RateLimitRule[],
  hashSecret: string,
): Promise<boolean> {
  const forwardedIp =
    req.headers.get("cf-connecting-ip") ??
    req.headers.get("x-real-ip") ??
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(hashSecret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );

  for (const rule of rules) {
    if (rule.subject === "ip" && !forwardedIp) continue;
    const value = rule.subject === "ip" ? forwardedIp! : rule.value;
    const keyValue = await bucketKey(key, rule.subject, value, rule.windowSeconds);
    const { data, error } = await supabase.rpc("consume_otp_rate_limit", {
      _bucket_key: keyValue,
      _max_requests: rule.limit,
      _window_seconds: rule.windowSeconds,
    });

    if (error) throw error;
    if (data !== true) return false;
  }

  return true;
}

export function signupRateRules(phone: string, email: string): RateLimitRule[] {
  return [
    { subject: "global", value: "signup", limit: 500, windowSeconds: 3600 },
    { subject: "global", value: "signup", limit: 2000, windowSeconds: 86400 },
    { subject: "phone", value: phone, limit: 1, windowSeconds: 60 },
    { subject: "phone", value: phone, limit: 5, windowSeconds: 3600 },
    { subject: "email", value: email, limit: 1, windowSeconds: 60 },
    { subject: "email", value: email, limit: 5, windowSeconds: 3600 },
    { subject: "ip", value: "", limit: 10, windowSeconds: 60 },
    { subject: "ip", value: "", limit: 50, windowSeconds: 3600 },
  ];
}

export function signupRequestRateRules(phone: string, email: string): RateLimitRule[] {
  return [
    { subject: "global", value: "signup-request", limit: 5000, windowSeconds: 3600 },
    { subject: "phone", value: `request:${phone}`, limit: 30, windowSeconds: 3600 },
    { subject: "email", value: `request:${email}`, limit: 30, windowSeconds: 3600 },
    { subject: "ip", value: "", limit: 30, windowSeconds: 60 },
    { subject: "ip", value: "", limit: 100, windowSeconds: 3600 },
  ];
}

export function recoveryRateRules(phone: string, email?: string): RateLimitRule[] {
  return [
    { subject: "global", value: "recovery", limit: 500, windowSeconds: 3600 },
    { subject: "global", value: "recovery", limit: 2000, windowSeconds: 86400 },
    { subject: "phone", value: phone, limit: 1, windowSeconds: 60 },
    { subject: "phone", value: phone, limit: 5, windowSeconds: 3600 },
    { subject: "phone", value: phone, limit: 10, windowSeconds: 86400 },
    ...(email
      ? [
          { subject: "email" as const, value: email, limit: 1, windowSeconds: 60 },
          { subject: "email" as const, value: email, limit: 5, windowSeconds: 3600 },
          { subject: "email" as const, value: email, limit: 10, windowSeconds: 86400 },
        ]
      : []),
    { subject: "ip", value: "", limit: 10, windowSeconds: 60 },
    { subject: "ip", value: "", limit: 50, windowSeconds: 3600 },
  ];
}

export function recoveryEmailRateRules(email: string): RateLimitRule[] {
  return [
    { subject: "email", value: email, limit: 1, windowSeconds: 60 },
    { subject: "email", value: email, limit: 5, windowSeconds: 3600 },
    { subject: "email", value: email, limit: 10, windowSeconds: 86400 },
  ];
}

export function recoveryAttemptRateRules(phone: string, email?: string): RateLimitRule[] {
  return [
    { subject: "global", value: "recovery-attempt", limit: 1000, windowSeconds: 3600 },
    { subject: "phone", value: `verify:${phone}`, limit: 10, windowSeconds: 900 },
    ...(email
      ? [{ subject: "email" as const, value: `verify:${email}`, limit: 10, windowSeconds: 900 }]
      : []),
    { subject: "ip", value: "", limit: 30, windowSeconds: 900 },
  ];
}
