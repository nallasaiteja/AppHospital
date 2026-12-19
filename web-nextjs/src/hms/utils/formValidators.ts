/**
 * Shared Hospital Form Value Validators (Frontend)
 * Enforces realistic, domain-accurate values across Receptionist & Staff forms:
 * - Person names / City / State / Relationship: letters only, no digits/symbols
 * - Indian 10-digit mobile numbers: starts with 6-9, not all identical digits
 * - UIDAI 12-digit Aadhaar: starts with 2-9, not all identical digits
 * - Indian 6-digit PIN code: starts with 1-9
 * - Realistic DOB (0–120 years, not in future)
 * - Meaningful text (not pure numbers/symbols) & numeric bounds
 */

export function normalizeIndianPhone(raw: string): string {
  const digits = (raw || '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
  return digits;
}

export function isValidPersonName(value: string): boolean {
  const v = (value || '').trim();
  if (v.length < 2 || v.length > 80) return false;
  return /^[A-Za-z]+(?:[ '\-.][A-Za-z]+)*$/.test(v);
}

export function isValidPlaceOrRelation(value: string): boolean {
  const v = (value || '').trim();
  if (v.length < 2 || v.length > 80) return false;
  return /^[A-Za-z]+(?:[ '\-/][A-Za-z]+)*$/.test(v);
}

export function isValidIndianMobile(raw: string): boolean {
  const norm = normalizeIndianPhone(raw);
  if (!/^[6-9]\d{9}$/.test(norm)) return false;
  // Reject all identical digits like 9999999999
  if (/^(\d)\1{9}$/.test(norm)) return false;
  return true;
}

export function isValidAadhaar(raw: string): boolean {
  const digits = (raw || '').replace(/\D/g, '');
  // UIDAI Aadhaar numbers are 12 digits and never start with 0 or 1
  if (!/^[2-9]\d{11}$/.test(digits)) return false;
  if (/^(\d)\1{11}$/.test(digits)) return false;
  return true;
}

export function isValidPinCode(raw: string): boolean {
  const clean = (raw || '').replace(/\s+/g, '');
  return /^[1-9]\d{5}$/.test(clean);
}

export function isValidEmail(raw: string): boolean {
  const v = (raw || '').trim();
  return /^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/.test(v);
}

export function validateDob(dobStr: string): string | null {
  if (!dobStr) return 'Date of birth is required.';
  const dt = new Date(dobStr);
  if (Number.isNaN(dt.getTime())) return 'Enter a valid date of birth.';
  const today = new Date();
  today.setHours(23, 59, 59, 999);
  if (dt > today) return 'Date of birth cannot be in the future.';
  const oldest = new Date();
  oldest.setFullYear(oldest.getFullYear() - 120);
  if (dt < oldest) return 'Date of birth cannot be more than 120 years ago.';
  return null;
}

export function isMeaningfulText(value: string, minLen = 3): boolean {
  const v = (value || '').trim();
  if (v.length < minLen) return false;
  // Must contain at least 2 alphabetic characters (rejects "12345", "....", "---")
  const letters = v.match(/[A-Za-z]/g);
  return Boolean(letters && letters.length >= 2);
}
