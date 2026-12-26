const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
const ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";

export function toEnglishDigits(value: string): string {
  return value
    .replace(/[۰-۹]/g, (digit) => String(PERSIAN_DIGITS.indexOf(digit)))
    .replace(/[٠-٩]/g, (digit) => String(ARABIC_DIGITS.indexOf(digit)));
}

export function normalizeIranPhone(raw: string): string {
  const english = toEnglishDigits(raw.trim());
  const compact = english.replace(/[\s\-()]/g, "");

  if (compact.startsWith("+98")) {
    const local = compact.slice(3);
    if (/^9\d{9}$/.test(local)) return `0${local}`;
    if (/^09\d{9}$/.test(local)) return local;
    return compact;
  }

  if (compact.startsWith("0098")) {
    const local = compact.slice(4);
    if (/^9\d{9}$/.test(local)) return `0${local}`;
    if (/^09\d{9}$/.test(local)) return local;
    return compact;
  }

  if (compact.startsWith("98") && /^989\d{9}$/.test(compact)) {
    return `0${compact.slice(2)}`;
  }

  if (/^9\d{9}$/.test(compact)) {
    return `0${compact}`;
  }

  return compact;
}

export function isValidIranPhone(phone: string): boolean {
  return /^09\d{9}$/.test(phone);
}

export function normalizeIdentifier(raw: string): string {
  const trimmed = raw.trim();
  const normalizedPhone = normalizeIranPhone(trimmed);
  if (isValidIranPhone(normalizedPhone)) {
    return normalizedPhone;
  }
  return trimmed;
}
