import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { isAllowedOrigin, jsonResponse, optionsResponse } from "../_shared/http.ts";
import { normalizePhone, isValidEmail } from "../_shared/phone.ts";
import { generateOtp, hashOtp } from "../_shared/otp.ts";
import {
  enforceRateLimits,
  recoveryEmailRateRules,
  recoveryRateRules,
} from "../_shared/rate-limit.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return optionsResponse(req);
  if (!isAllowedOrigin(req)) return jsonResponse(req, { error: "Origin not allowed" }, 403);
  if (req.method !== "POST") return jsonResponse(req, { error: "Method not allowed" }, 405);

  try {
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return jsonResponse(req, { error: "Invalid request" }, 400);
    }

    if (
      typeof body !== "object" ||
      body === null ||
      !("phone" in body) ||
      typeof body.phone !== "string" ||
      "email" in body
    ) {
      return jsonResponse(req, { error: "Invalid request" }, 400);
    }

    const phone = normalizePhone(body.phone);
    if (!phone) return jsonResponse(req, { error: "Invalid request" }, 400);

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const resendApiKey = Deno.env.get("RESEND_API_KEY");
    const fromEmail = Deno.env.get("RESEND_FROM_EMAIL");
    const otpHashSecret = Deno.env.get("OTP_HASH_SECRET");
    if (
      !supabaseUrl ||
      !serviceRoleKey ||
      !resendApiKey ||
      !fromEmail ||
      !otpHashSecret ||
      new TextEncoder().encode(otpHashSecret).length < 32
    ) {
      throw new Error("Missing required function configuration");
    }

    const supabase = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const phoneAllowed = await enforceRateLimits(
      supabase,
      req,
      recoveryRateRules(phone),
      otpHashSecret,
    );
    if (!phoneAllowed) {
      return jsonResponse(req, { error: "Please wait before requesting another code" }, 429);
    }

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("email")
      .eq("phone", phone)
      .maybeSingle();
    if (profileError) throw profileError;

    const recipient = profile?.email?.trim().toLowerCase();
    if (!recipient || !isValidEmail(recipient)) {
      return jsonResponse(req, { success: true });
    }

    const emailAllowed = await enforceRateLimits(
      supabase,
      req,
      recoveryEmailRateRules(recipient),
      otpHashSecret,
    );
    if (!emailAllowed) {
      return jsonResponse(req, { error: "Please wait before requesting another code" }, 429);
    }

    const { error: invalidateError } = await supabase
      .from("otp_codes")
      .update({ consumed: true })
      .eq("email", phone)
      .eq("consumed", false);
    if (invalidateError) throw invalidateError;

    const code = generateOtp();
    const otpHash = await hashOtp(otpHashSecret, phone, recipient, code);
    const expires = new Date(Date.now() + 10 * 60 * 1000).toISOString();
    const { data: otpRecord, error: insertError } = await supabase
      .from("otp_codes")
      .insert({ email: phone, code: null, otp_hash: otpHash, expires_at: expires })
      .select("id")
      .single();
    if (insertError) throw insertError;
    if (!otpRecord) throw new Error("Could not save OTP");

    const invalidateUndeliveredOtp = async () => {
      const { error } = await supabase
        .from("otp_codes")
        .update({ consumed: true })
        .eq("id", otpRecord.id);
      if (error) console.error("Could not invalidate an undelivered OTP.", error);
    };

    let delivery: Response;
    try {
      delivery = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [recipient],
          subject: "Quickley verification code",
          text: `Your Quickley verification code is ${code}. It expires in 10 minutes. Do not share this code.\n\nرمز التحقق الخاص بك في Quickley هو ${code}. تنتهي صلاحيته خلال 10 دقائق. لا تشارك هذا الرمز مع أي شخص.`,
        }),
        signal: AbortSignal.timeout(10_000),
      });
    } catch (error) {
      await invalidateUndeliveredOtp();
      console.error("Resend request failed.", error);
      return jsonResponse(req, { error: "Could not deliver the verification email" }, 502);
    }

    if (!delivery.ok) {
      await invalidateUndeliveredOtp();
      console.error("Resend rejected the verification email.", { status: delivery.status });
      return jsonResponse(req, { error: "Could not deliver the verification email" }, 502);
    }

    return jsonResponse(req, { success: true });
  } catch (error) {
    console.error("send-otp failed.", error);
    return jsonResponse(req, { error: "Could not send the verification code" }, 500);
  }
});
