import { normalizePersianText } from "../../../utils/persian.util.ts";
import { toEnglishDigits } from "../../../utils/phone.util.ts";
import type { OrganizerVerificationBadge } from "../../../prisma/generated/prisma/enums.ts";

export const MAX_OWNED_ORGANIZERS_PER_USER = 5;

export const ORGANIZER_SLUG_MIN_LENGTH = 3;
export const ORGANIZER_SLUG_MAX_LENGTH = 60;
const ORGANIZER_SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const RESERVED_ORGANIZER_SLUGS: ReadonlySet<string> = new Set([
  "admin",
  "api",
  "ops",
  "panel",
  "profile",
  "auth",
  "login",
  "register",
  "logout",
  "new",
  "mine",
  "settings",
  "o",
  "org",
  "orgs",
  "organizer",
  "organizers",
  "competitions",
  "leagues",
  "schedule",
  "games",
  "reports",
  "directory",
  "teams",
  "organizations",
  "users",
  "players",
  "coaches",
  "referees",
  "pricing",
  "plans",
  "about",
  "contact",
  "support",
  "help",
  "docs",
  "health",
  "uploads",
  "static",
  "assets",
  "check-slug",
  "public",
  "private",
  "system",
  "platform",
  "app",
  "www",
  "mail",
  "status",
  "terms",
  "privacy",
]);

export function normalizeOrganizerSlug(raw: string): string {
  return raw.trim().toLowerCase();
}

export type SlugValidationResult =
  | { valid: true; slug: string }
  | { valid: false; slug: string; reason: "INVALID_FORMAT" | "RESERVED" };

export function validateOrganizerSlug(raw: string): SlugValidationResult {
  const slug = normalizeOrganizerSlug(raw);
  if (
    slug.length < ORGANIZER_SLUG_MIN_LENGTH ||
    slug.length > ORGANIZER_SLUG_MAX_LENGTH ||
    !ORGANIZER_SLUG_REGEX.test(slug)
  ) {
    return { valid: false, slug, reason: "INVALID_FORMAT" };
  }
  if (RESERVED_ORGANIZER_SLUGS.has(slug)) {
    return { valid: false, slug, reason: "RESERVED" };
  }
  return { valid: true, slug };
}

export function canChangeOrganizerSlug(
  badge: OrganizerVerificationBadge,
): boolean {
  return badge === "NONE";
}

export function normalizeOptionalPersianField(
  value: string | undefined,
): string | null | undefined {
  if (value === undefined) return undefined;
  const normalized = normalizePersianText(value);
  return normalized.length ? normalized : null;
}

export function normalizeOptionalPhone(
  value: string | undefined,
): string | null | undefined {
  if (value === undefined) return undefined;
  const normalized = toEnglishDigits(value.trim());
  return normalized.length ? normalized : null;
}

export function isValidWebsiteUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function normalizeOptionalWebsite(
  value: string | undefined,
): string | null | undefined {
  if (value === undefined) return undefined;
  const trimmed = value.trim();
  return trimmed.length ? trimmed : null;
}

export type MediaFieldUpdate =
  | { action: "REPLACE"; url: string }
  | { action: "REMOVE" }
  | { action: "KEEP" };

export function resolveMediaFieldUpdate(
  hasNewFile: boolean,
  newUrl: string | undefined,
  removeRequested: boolean | undefined,
): MediaFieldUpdate {
  if (hasNewFile && newUrl !== undefined) {
    return { action: "REPLACE", url: newUrl };
  }
  if (removeRequested === true) {
    return { action: "REMOVE" };
  }
  return { action: "KEEP" };
}
