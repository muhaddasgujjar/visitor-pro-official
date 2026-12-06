/** Pakistani CNIC in the canonical form 12345-1234567-1 (PRD section 5). */
export const CNIC_PATTERN = /^\d{5}-\d{7}-\d$/;

export function isValidCnic(value: string): boolean {
  return CNIC_PATTERN.test(value.trim());
}

/** Formats raw digits as the user types: 3520212345671 -> 35202-1234567-1. */
export function formatCnicInput(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 13);
  if (digits.length <= 5) return digits;
  if (digits.length <= 12) return `${digits.slice(0, 5)}-${digits.slice(5)}`;
  return `${digits.slice(0, 5)}-${digits.slice(5, 12)}-${digits.slice(12)}`;
}

const MASK = '·';

/**
 * Masks an ID number for display, keeping only the last four characters (PRD section 9).
 * A CNIC always renders as ·····-·······-NNNN (the PRD's example "CNIC ·····-·······-4821"),
 * so the masked form gives away nothing about the length or grouping.
 * Passport and licence numbers keep their last four characters: AB1234567 -> ·····4567.
 */
export function maskIdNumber(value: string): string {
  const trimmed = value.trim();
  if (isValidCnic(trimmed)) {
    const digits = trimmed.replace(/\D/g, '');
    return `${MASK.repeat(5)}-${MASK.repeat(7)}-${digits.slice(-4)}`;
  }
  const chars = trimmed.replace(/[^0-9A-Za-z]/g, '');
  if (chars.length <= 4) return MASK.repeat(chars.length);
  return MASK.repeat(chars.length - 4) + chars.slice(-4);
}

/** A Pakistani mobile number, with spaces or dashes allowed: +92 300 1234567 or 0300-1234567. */
export function isValidMobile(value: string): boolean {
  return /^(\+92|0)3\d{9}$/.test(value.replace(/[\s-]/g, ''));
}

/** A plain email address check (the server confirms delivery). */
export function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

/**
 * A vehicle number as stored and searched: upper case, letter and digit groups joined by one dash.
 * "lea 5521", "LEA5521" and "lea--5521" all become "LEA-5521" (Pakistani plates such as LHR-6620).
 */
export function normalizePlate(raw: string): string {
  return (raw.toUpperCase().match(/[A-Z]+|\d+/g) ?? []).join('-');
}

/** 4 to 10 letters and digits, with at least one digit. */
export function isValidPlate(raw: string): boolean {
  const chars = normalizePlate(raw).replace(/-/g, '');
  return chars.length >= 4 && chars.length <= 10 && /\d/.test(chars);
}
