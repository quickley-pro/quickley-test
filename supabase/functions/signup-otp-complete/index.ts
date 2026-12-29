import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { isAllowedOrigin, jsonResponse, optionsResponse } from "../_shared/http.ts";
import { isValidEmail, normalizePhone } from "../_shared/phone.ts";
import { hashOtp } from "../_shared/otp.ts";

interface SignupRequestBase {
  challenge_id: string;
  phone: string;
  email: string;
  code: string;
  password: string;
  full_name: string;
  city: string;
  specialty?: string | null;
  specialties?: string[];
  age?: string | null;
  experience_years?: string | null;
  profession?: string | null;
}

type SignupRequest = SignupRequestBase &
  ({ role: "customer" } | { role: "technician" });

function isSignupRequest(body: unknown): body is SignupRequest {
  if (typeof body !== "object" || body === null) return false;
  const value = body as Record<string, unknown>;
  return (
    typeof value.challenge_id === "string" &&
    typeof value.phone === "string" &&
    typeof value.email === "string" &&
    typeof value.code === "string" &&
    typeof value.password === "string" &&
    typeof value.full_name === "string" &&
    (value.role === "customer" || value.role === "technician") &&
    typeof value.city === "string" &&
    (value.specialty === undefined ||
      value.specialty === null ||
      (typeof value.specialty === "string" && value.specialty.length <= 80)) &&
    (value.specialties === undefined ||
      (Array.isArray(value.specialties) &&
        value.specialties.length <= 10 &&
        value.specialties.every((item) => typeof item === "string" && item.length <= 80))) &&
    (value.age === undefined || value.age === null || typeof value.age === "string") &&
    (value.experience_years === undefined ||
      value.experience_years === null ||
      typeof value.experience_years === "string") &&
    (value.profession === undefined ||
      value.profession === null ||
      typeof value.profession === "string")
  );
}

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
    if (!isSignupRequest(body)) return jsonResponse(req, { error: "Invalid request" }, 400);

    const phone = normalizePhone(body.phone);
    const fullName = body.full_name.trim();
    const city = body.city.trim();
    if (
      !phone ||
      !isValidEmail(body.email) ||
      !/^[0-9]{6}$/.test(body.code) ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(body.challenge_id) ||
      body.password.length < 6 ||
      body.password.length > 128 ||
      fullName.length < 1 ||
      fullName.length > 120 ||
      city.length < 1 ||
      city.length > 80
    ) {
      return jsonResponse(req, { error: "Invalid signup details or verification code" }, 400);
    }

    const email = body.email.trim().toLowerCase();

    const specialties = [
      ...new Set((body.specialties ?? []).map((item) => item.trim()).filter(Boolean)),
    ];
    if (
      body.role === "technician" &&
      (!body.profession?.trim() ||
        body.profession.trim().length > 120 ||
        specialties.length === 0 ||
        !/^\d{1,2}$/.test(body.age ?? "") ||
        Number(body.age) < 18 ||
        Number(body.age) > 80 ||
        !/^\d{1,2}$/.test(body.experience_years ?? "") ||
        Number(body.experience_years) > 60)
    ) {
      return jsonResponse(req, { error: "Invalid technician signup details" }, 400);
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
    const otpHash = await hashOtp(otpHashSecret, phone, email, body.code);
    const { data: verified, error: verifyError } = await supabase.rpc(
      "verify_signup_otp_challenge",
      {
        _challenge_id: body.challenge_id,
        _phone: phone,
        _email: email,
        _otp_hash: otpHash,
      },
    );
    if (verifyError) throw verifyError;
    if (verified !== true) {
      return jsonResponse(req, { error: "Invalid or expired verification code" }, 400);
    }

    const authEmail = `${phone.replace(/\D/g, "")}@engezny.local`;
    const metadata = {
      signup_challenge_id: body.challenge_id,
      full_name: fullName,
      phone,
      contact_email: email,
      role: body.role,
      specialty: body.role === "technician" ? body.specialty?.trim() || specialties[0] : null,
      specialties: body.role === "technician" ? specialties : [],
      city,
      age: body.role === "technician" ? body.age : null,
      experience_years: body.role === "technician" ? body.experience_years : null,
      profession: body.role === "technician" ? body.profession?.trim() : null,
    };

    const { data, error: createError } = await supabase.auth.admin.createUser({
      email: authEmail,
      password: body.password,
      email_confirm: true,
      user_metadata: metadata,
    });
    if (createError || !data.user) {
      console.error("Verified signup account creation failed.", createError);
      return jsonResponse(
        req,
        { error: "Could not create the account. Check the details or sign in." },
        409,
      );
    }

    const { error: profileError } = await supabase
      .from("profiles")
      .update({ email_verified: true })
      .eq("id", data.user.id);
    if (profileError) {
      console.error("Could not mark the verified profile.", profileError);
      return jsonResponse(
        req,
        { error: "Account created, but setup could not finish. Please sign in." },
        500,
      );
    }

    return jsonResponse(req, { success: true });
  } catch (error) {
    console.error("signup-otp-complete failed.", error);
    return jsonResponse(req, { error: "Could not complete signup" }, 500);
  }
});
