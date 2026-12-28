import prisma from "../config/db.config.ts";
import AppError from "../utils/appError.ts";
import { messages } from "../language/message.ts";

export type OrganizerTenantScope = {
  readonly mode: "ORGANIZER";
  readonly organizerId: number;
};

export type LegacyAdminScope = {
  readonly mode: "LEGACY_ADMIN";
};

export type TenantScope = OrganizerTenantScope | LegacyAdminScope;

export const LEGACY_ADMIN_SCOPE: LegacyAdminScope = Object.freeze({
  mode: "LEGACY_ADMIN",
});

export const DEFAULT_LEGACY_ORGANIZER_SLUG = "default-organizer";

export function organizerScope(organizerId: number): OrganizerTenantScope {
  if (!Number.isSafeInteger(organizerId) || organizerId <= 0) {
    throw new AppError(400, messages.error.organizer.invalidHeader);
  }
  return { mode: "ORGANIZER", organizerId };
}

export function organizerIdFromScope(scope: TenantScope): number | undefined {
  return scope.mode === "ORGANIZER" ? scope.organizerId : undefined;
}

export function organizerWhere(
  scope: TenantScope,
): { organizerId: number } | Record<string, never> {
  return scope.mode === "ORGANIZER" ? { organizerId: scope.organizerId } : {};
}

// Temporary bridge ONLY for legacy `/api/v1/admin/*` creation endpoints until F5.8.
// MUST NEVER be imported by any `*/organizer/*` module.
export async function resolveLegacyDefaultOrganizerId(
  client: Pick<typeof prisma, "organizer"> = prisma,
): Promise<number> {
  const defaultOrganizer = await client.organizer.findUnique({
    where: { slug: DEFAULT_LEGACY_ORGANIZER_SLUG },
    select: { id: true },
  });
  if (defaultOrganizer) return defaultOrganizer.id;

  const fallback = await client.organizer.findFirst({
    where: { status: "ACTIVE" },
    orderBy: { id: "asc" },
    select: { id: true },
  });
  if (fallback) return fallback.id;

  throw new AppError(
    500,
    "Default organizer is missing. Run database migrations or create an organizer first.",
  );
}
