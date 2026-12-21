export const MAX_TEXT_WORDS = 200;

export const hasMinText = (value: string | null | undefined) => (value?.trim().length ?? 0) >= 3;
export const hasOptionalMinText = (value: string | null | undefined) => !value?.trim() || hasMinText(value);
export const wordCount = (value: string) => value.trim() ? value.trim().split(/\s+/).length : 0;
export const isTextAreaValid = (value: string | null | undefined, required = false) =>
  (!required && !value?.trim() || hasMinText(value)) && wordCount(value || '') <= MAX_TEXT_WORDS;

export function isHttpUrl(value: string | null | undefined): boolean {
  if (!value?.trim()) return false;
  try {
    const url = new URL(value.trim());
    return ['http:', 'https:'].includes(url.protocol) && Boolean(url.hostname);
  } catch { return false; }
}

export const isOptionalHttpUrl = (value: string | null | undefined) => !value?.trim() || isHttpUrl(value);
export const isUrlOrHandle = (value: string | null | undefined) =>
  !value?.trim() || isHttpUrl(value) || /^@?[A-Za-z0-9._-]{3,}$/.test(value.trim());

// Local numbers use the default Philippine country code. Explicit international
// prefixes are preserved, and formatting characters are removed.
export function normalizePhone(value: string | null | undefined): string {
  const raw = (value || '').trim();
  if (!raw) return '';
  const digits = raw.replace(/\D/g, '');
  if (raw.startsWith('+')) return `+${digits.startsWith('630') ? `63${digits.slice(3)}` : digits}`;
  if (raw.startsWith('00')) return `+${digits.slice(2)}`;
  if (digits.startsWith('63')) return `+${digits.startsWith('630') ? `63${digits.slice(3)}` : digits}`;
  return `+63${digits.replace(/^0/, '')}`;
}

export const isCanonicalPhone = (value: string | null | undefined) => /^\+[1-9]\d{7,14}$/.test(value || '');
export const isPhoneValid = (value: string | null | undefined) =>
  !/[A-Za-z]/.test(value || '') && isCanonicalPhone(normalizePhone(value));
