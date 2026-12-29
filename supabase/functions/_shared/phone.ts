export function normalizePhone(value: string): string | null {
  const cleaned = value.trim().replace(/[^\d+]/g, "");
  const digits = cleaned.replace(/\D/g, "");

  if (/^01\d{9}$/.test(digits)) return `+20${digits.slice(1)}`;
  if (/^201\d{9}$/.test(digits)) return `+${digits}`;
  if (/^\+[1-9]\d{9,14}$/.test(cleaned)) return `+${digits}`;

  return null;
}

export function isValidEmail(value: string): boolean {
  return (
    value.length <= 254 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) &&
    !value.toLowerCase().endsWith("@engezny.local")
  );
}
