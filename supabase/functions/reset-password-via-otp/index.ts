import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { isAllowedOrigin, jsonResponse, optionsResponse } from "../_shared/http.ts";
import { isValidEmail, normalizePhone } from "../_shared/phone.ts";
import { hashOtp } from "../_shared/otp.ts";
import { enforceRateLimits, recoveryAttemptRateRules } from "../_shared/rate-limit.ts";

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
      !("code" in body) ||
      typeof body.code !== "string" ||
      !("new_password" in body) ||
      typeof body.new_password !== "string"
    ) {
      return jsonResponse(req, { error: "Invalid request" }, 400);
    }

    const phone = normalizePhone(body.phone);
    if (
      !phone ||
      !/^\d{6}$/.test(body.code) ||
      body.new_password.length < 6 ||
      body.new_password.length > 128
    ) {
      return jsonResponse(req, { error: "Invalid request" }, 400);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const otpHashSecret = Deno.env.get("OTP_HASH_SECRET");
    if (
      !supabaseUrl ||
      !serviceRoleKey ||
      !otpHashSecret ||
      new TextEncoder().encode(otpHashSecret).length < 32
    ) {
      throw new Error("Missing required function configuration");
    }

    const supabase = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const allowed = await enforceRateLimits(
      supabase,
      req,
      recoveryAttemptRateRules(phone),
      otpHashSecret,
    );
    if (!allowed) {
      return jsonResponse(req, { error: "Too many attempts. Please wait and try again." }, 429);
    }

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("id, email")
      .eq("phone", phone)
      .maybeSingle();
    if (profileError) throw profileError;

    const recipient = profile?.email?.trim().toLowerCase();
    if (!profile || !recipient || !isValidEmail(recipient)) {
      return jsonResponse(req, { error: "Invalid or expired verification code" }, 400);
    }

    const otpHash = await hashOtp(otpHashSecret, phone, recipient, body.code);

    const { data: otp, error: otpError } = await supabase
      .from("otp_codes")
      .select("id")
      .eq("email", phone)
      .eq("otp_hash", otpHash)
      .eq("consumed", false)
      .gt("expires_at", new Date().toISOString())
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (otpError) throw otpError;
    if (!otp) return jsonResponse(req, { error: "Invalid or expired verification code" }, 400);

    const { data: consumed, error: consumeError } = await supabase
      .from("otp_codes")
      .update({ consumed: true })
      .eq("id", otp.id)
      .eq("consumed", false)
      .select("id")
      .maybeSingle();
    if (consumeError) throw consumeError;
    if (!consumed) return jsonResponse(req, { error: "Invalid or expired verification code" }, 400);

    if (!profile.id) return jsonResponse(req, { error: "Could not reset the password" }, 400);

    const { error: updateError } = await supabase.auth.admin.updateUserById(profile.id, {
      password: body.new_password,
    });
    if (updateError) {
      console.error("Password reset failed.", updateError);
      return jsonResponse(req, { error: "Could not reset the password" }, 400);
    }

    return jsonResponse(req, { success: true });
  } catch (error) {
    console.error("reset-password-via-otp failed.", error);
    return jsonResponse(req, { error: "Could not reset the password" }, 500);
  }
});
