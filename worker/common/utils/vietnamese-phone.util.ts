/**
 * Vietnamese phone number validation utilities.
 *
 * Convention follows existing acta-api DTOs (e.g., register.dto.ts) which match
 * 10-digit phone numbers (`^\d{10}$`). Centralized here so callers do not duplicate
 * the regex and to allow future tightening (e.g., explicit carrier prefix list).
 */
export const VN_PHONE_REGEX = /^\d{10}$/;

export function isVietnamesePhone(value: string | null | undefined): boolean {
  if (!value) return false;
  return VN_PHONE_REGEX.test(value);
}

/**
 * Normalize a phone candidate before validation: strip spaces / dashes / plus,
 * convert leading "+84" or "84" prefixes to the local "0" form expected by the regex.
 *
 * Returns the normalized value if valid, otherwise null.
 */
export function normalizeVietnamesePhone(input: string | null | undefined): string | null {
  if (!input) return null;
  let v = String(input).replace(/[\s\-().]/g, '');
  if (v.startsWith('+84')) v = '0' + v.slice(3);
  else if (v.startsWith('84') && v.length === 11) v = '0' + v.slice(2);
  return VN_PHONE_REGEX.test(v) ? v : null;
}
