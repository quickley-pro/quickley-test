import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { isAllowedOrigin, jsonResponse, optionsResponse } from "../_shared/http.ts";
import { isValidEmail, normalizePhone } from "../_shared/phone.ts";
import { generateOtp, hashOtp } from "../_shared/otp.ts";
import {
  enforceRateLimits,
  signupRateRules,
  signupRequestRateRules,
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

    if (typeof body !== "object" || body === null) {
      return jsonResponse(req, { error: "Invalid request" }, 400);
    }

    const request = body as Record<string, unknown>;
    if (typeof request.phone !== "string") {
      return jsonResponse(req, { error: "Invalid request" }, 400);
    }

    const role = request.role === undefined ? "technician" : request.role;
    if (role !== "customer" && role !== "technician") {
      return jsonResponse(req, { error: "Invalid request" }, 400);
    }

    const phone = normalizePhone(request.phone);
    if (!phone) return jsonResponse(req, { error: "Invalid request" }, 400);

    if (typeof request.email !== "string") {
      return jsonResponse(req, { error: "Invalid request" }, 400);
    }
    const email = request.email.trim().toLowerCase();
    if (!isValidEmail(email)) {
      return jsonResponse(req, { error: "Invalid request" }, 400);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const resendApiKey = Deno.env.get("RESEND_API_KEY");
    const fromEmail = Deno.env.get("RESEND_FROM_EMAIL");
    const otpHashSecret = Deno.env.get("OTP_HASH_SECRET");
    if (
      !supabaseUrl ||
      !serviceRoleKey ||
      !otpHashSecret ||
      new TextEncoder().encode(otpHashSecret).length < 32 ||
      !resendApiKey ||
      !fromEmail
    ) {
      console.error("signup-otp-start: missing required function configuration");
      return jsonResponse(
        req,
        { error: "Signup verification is not configured. Please contact support." },
        500,
      );
    }

    const supabase = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const requestAllowed = await enforceRateLimits(
      supabase,
      req,
      signupRequestRateRules(phone, email),
      otpHashSecret,
    );
    if (!requestAllowed) {
      return jsonResponse(
        req,
        { error: "Too many signup attempts. Please wait before trying again." },
        429,
        { "Retry-After": "60" },
      );
    }

    const { data: alreadyRegistered, error: phoneError } = await supabase.rpc("phone_exists", {
      _phone: phone,
    });
    if (phoneError) throw phoneError;
    if (alreadyRegistered) {
      return jsonResponse(req, { error: "This number is already registered" }, 409);
    }

    const now = new Date().toISOString();
    if (role === "technician") {
      const { data: activeChallenge, error: challengeLookupError } = await supabase
        .from("signup_otp_challenges")
        .select("id")
        .eq("phone", phone)
        .eq("email", email)
        .gt("expires_at", now)
        .is("completed_at", null)
        .is("invalidated_at", null)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (challengeLookupError) throw challengeLookupError;
      if (activeChallenge) {
        return jsonResponse(req, { success: true, challenge_id: activeChallenge.id });
      }
    }

    const allowed = await enforceRateLimits(
      supabase,
      req,
      signupRateRules(phone, email),
      otpHashSecret,
    );
    if (!allowed) {
      return jsonResponse(
        req,
        { error: "Too many verification code requests. Please wait before requesting another code." },
        429,
        { "Retry-After": "60" },
      );
    }

    const code = generateOtp();
    const otpHash = await hashOtp(otpHashSecret, phone, email, code);
    const { error: invalidateError } = await supabase
      .from("signup_otp_challenges")
      .update({ invalidated_at: new Date().toISOString() })
      .eq("phone", phone)
      .is("completed_at", null)
      .is("invalidated_at", null);
    if (invalidateError) throw invalidateError;

    const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();
    const { data: challenge, error: insertError } = await supabase
      .from("signup_otp_challenges")
      .insert({ phone, email, otp_hash: otpHash, expires_at: expiresAt })
      .select("id")
      .single();
    if (insertError) throw insertError;
    if (!challenge) throw new Error("Could not save signup challenge");

    if (!resendApiKey || !fromEmail) {
      throw new Error("Missing required email delivery configuration");
    }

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
          to: [email],
          subject: "Quickley verification code",
          text: `Your Quickley verification code is ${code}. It expires in 10 minutes. Do not share this code.\n\nرمز التحقق الخاص بك في Quickley هو ${code}. تنتهي صلاحيته خلال 10 دقائق. لا تشارك هذا الرمز مع أي شخص.`,
        }),
        signal: AbortSignal.timeout(10_000),
      });
    } catch (error) {
      const { error: invalidateChallengeError } = await supabase
        .from("signup_otp_challenges")
        .update({ invalidated_at: new Date().toISOString() })
        .eq("id", challenge.id);
      if (invalidateChallengeError) {
        console.error(
          "Could not invalidate an undelivered signup challenge.",
          invalidateChallengeError,
        );
      }
      console.error("Resend request failed.", error);
      return jsonResponse(req, { error: "Could not deliver the verification email" }, 502);
    }

    if (!delivery.ok) {
      const { error: invalidateChallengeError } = await supabase
        .from("signup_otp_challenges")
        .update({ invalidated_at: new Date().toISOString() })
        .eq("id", challenge.id);
      if (invalidateChallengeError) {

        console.error(
          "Could not invalidate an undelivered signup challenge.",
          invalidateChallengeError,
        );
      }
      console.error("Resend rejected the signup verification email.", { status: delivery.status });
      return jsonResponse(req, { error: "Could not deliver the verification email" }, 502);
    }

    return jsonResponse(req, { success: true, challenge_id: challenge.id });
  } catch (error) {
    console.error("signup-otp-start failed.", error);
    return jsonResponse(req, { error: "Could not start signup verification" }, 500);
  }
});
