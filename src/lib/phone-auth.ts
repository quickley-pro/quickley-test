// Phone-based auth helpers.
// We use Supabase email/password auth under the hood with synthesized credentials
// derived from the phone number. The phone number is the user-facing unique identifier.

export function normalizePhone(raw: string): string {
  // Keep digits and leading +. Strip spaces, dashes, parentheses.
  const cleaned = raw.replace(/[^\d+]/g, "");
  // If it's a local Egyptian number starting with 0, normalize to +20
  if (/^0\d{10}$/.test(cleaned)) return "+20" + cleaned.slice(1);
  if (/^\d{11}$/.test(cleaned) && cleaned.startsWith("01")) return "+20" + cleaned.slice(1);
  return cleaned;
}

export function isValidPhone(raw: string): boolean {
  const p = normalizePhone(raw);
  // Egyptian mobile: +20 followed by 10 digits starting with 1
  return /^\+201\d{9}$/.test(p) || /^\+\d{10,15}$/.test(p);
}

// Synthetic email used for Supabase auth backend (never shown to user).
export function phoneToSyntheticEmail(phone: string): string {
  const norm = normalizePhone(phone).replace(/^\+/, "");
  return `${norm}@engezny.local`;
}

// Deterministic password derived from phone (acceptable for OTP-gated flow:
// the OTP is the real authentication factor; the password is just a Supabase requirement).
// In production with real SMS, we'd use Supabase's native phone OTP provider instead.
export function phoneToPassword(phone: string): string {
  const norm = normalizePhone(phone).replace(/^\+/, "");
  return `engezny_${norm}_2026`;
}
