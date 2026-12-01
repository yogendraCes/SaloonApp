/**
 * Normalizes Indian / international phone inputs to E.164 (defaults 10-digit numbers to +91).
 */
export function normalizePhoneE164(raw: string): string | null {
  const cleaned = raw.replace(/[\s\-()]/g, '').trim();
  if (/^\+[1-9]\d{6,14}$/.test(cleaned)) {
    return cleaned;
  }
  if (/^0?[6-9]\d{9}$/.test(cleaned)) {
    const tenDigits = cleaned.startsWith('0') ? cleaned.slice(1) : cleaned;
    return `+91${tenDigits}`;
  }
  if (/^91[6-9]\d{9}$/.test(cleaned)) {
    return `+${cleaned}`;
  }
  return null;
}
