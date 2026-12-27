import prisma from "../../config/db.config.ts";
import { Prisma } from "../../prisma/generated/prisma/client.ts";
import type {
  OrganizerEntityKind,
  OrganizerType,
} from "../../prisma/generated/prisma/enums.ts";
import AppError from "../../utils/appError.ts";
import { messages } from "../../language/message.ts";
import { removeFileIfExists } from "../../utils/files.ts";
import type { OrganizerContext } from "../../authz/organizer-context.ts";
import { resolveMemberRolesAndPermissions } from "../../authz/organizer-context.ts";
import { ORGANIZER_PERMISSION_CODES } from "../../shared/permissions/organizer.permissions.ts";
import { seedDefaultOrganizerRoles } from "./lib/organizer-default-roles.ts";
import {
  canChangeOrganizerSlug,
  MAX_OWNED_ORGANIZERS_PER_USER,
  normalizeOptionalPersianField,
  normalizeOptionalPhone,
  normalizeOptionalWebsite,
  resolveMediaFieldUpdate,
  validateOrganizerSlug,
} from "./lib/organizer.rules.ts";
import {
  cleanupUploadedOrganizerMedia,
  ORGANIZER_MEDIA_URL_PREFIX,
  organizerMediaUrlToPath,
  withPublicOrganizerMediaUrls,
  type UploadedOrganizerMedia,
} from "./lib/organizer.media.ts";

export interface CreateOrganizerInput {
  name: string;
  slug: string;
  organizerType: OrganizerType;
  entityKind: OrganizerEntityKind;
  description?: string;
  province?: string;
  city?: string;
  phone?: string;
  email?: string;
  website?: string;
  removeLogo?: boolean;
  removeBanner?: boolean;
}

export interface UpdateOrganizerProfileInput {
  name?: string;
  slug?: string;
  organizerType?: OrganizerType;
  entityKind?: OrganizerEntityKind;
  description?: string;
  province?: string;
  city?: string;
  phone?: string;
  email?: string;
  website?: string;
  removeLogo?: boolean;
  removeBanner?: boolean;
}

function isSlugUniqueConstraintError(err: unknown): boolean {
  if (!(err instanceof Prisma.PrismaClientKnownRequestError)) return false;
  if (err.code !== "P2002") return false;
  const target = err.meta?.target;
  if (typeof target === "string") return target.includes("slug");
  if (Array.isArray(target)) return target.some((t) => String(t).includes("slug"));
  return false;
}

function normalizeOptionalEmail(value: string | undefined): string | null | undefined {
  if (value === undefined) return undefined;
  const trimmed = value.trim();
  return trimmed.length ? trimmed : null;
}

async function createOrganizer(
  data: CreateOrganizerInput,
  userId: number,
  media: UploadedOrganizerMedia,
) {
  try {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { status: true },
    });
    if (!user || user.status !== "ACTIVE") {
      throw new AppError(403, messages.error.organizer.userNotActive);
    }

    const ownedCount = await prisma.organizerMember.count({
      where: { userId, isOwner: true, status: "ACTIVE" },
    });
    if (ownedCount >= MAX_OWNED_ORGANIZERS_PER_USER) {
      throw new AppError(400, messages.error.organizer.ownedLimitReached);
    }

    const existingSlug = await prisma.organizer.findUnique({
      where: { slug: data.slug },
      select: { id: true },
    });
    if (existingSlug) {
      throw new AppError(409, messages.error.organizer.slugInUse);
    }

    const logoUrl = media.logoFile
      ? `${ORGANIZER_MEDIA_URL_PREFIX}${media.logoFile.filename}`
      : null;
    const bannerUrl = media.bannerFile
      ? `${ORGANIZER_MEDIA_URL_PREFIX}${media.bannerFile.filename}`
      : null;

    // Explicit field whitelist — never allow client-supplied status, badge,
    // autoApproveLeagues, logoUrl, bannerUrl, or createdByUserId.
    const { created, member } = await prisma.$transaction(async (tx) => {
      const organizer = await tx.organizer.create({
        data: {
          name: data.name,
          slug: data.slug,
          organizerType: data.organizerType,
          entityKind: data.entityKind,
          description: normalizeOptionalPersianField(data.description) ?? null,
          province: normalizeOptionalPersianField(data.province) ?? null,
          city: normalizeOptionalPersianField(data.city) ?? null,
          phone: normalizeOptionalPhone(data.phone) ?? null,
          email: normalizeOptionalEmail(data.email) ?? null,
          website: normalizeOptionalWebsite(data.website) ?? null,
          logoUrl,
          bannerUrl,
          createdByUserId: userId,
        },
      });

      const ownerMember = await tx.organizerMember.create({
        data: {
          organizerId: organizer.id,
          userId,
          isOwner: true,
          status: "ACTIVE",
        },
      });

      await seedDefaultOrganizerRoles(tx, organizer.id);

      return { created: organizer, member: ownerMember };
    });

    return {
      ...withPublicOrganizerMediaUrls(created),
      membership: {
        id: member.id,
        isOwner: member.isOwner,
        status: member.status,
        roles: [] as { id: number; name: string }[],
        permissions: [...ORGANIZER_PERMISSION_CODES],
      },
    };
  } catch (err) {
    cleanupUploadedOrganizerMedia(media);
    if (isSlugUniqueConstraintError(err)) {
      throw new AppError(409, messages.error.organizer.slugInUse);
    }
    throw err;
  }
}

async function listMyOrganizers(userId: number) {
  const rows = await prisma.organizerMember.findMany({
    where: { userId, status: "ACTIVE" },
    include: {
      organizer: true,
      roles: {
        orderBy: { assignedAt: "asc" },
        select: {
          organizerRole: {
            select: {
              id: true,
              name: true,
              permissions: { select: { permission: true } },
            },
          },
        },
      },
    },
    orderBy: [{ isOwner: "desc" }, { createdAt: "desc" }],
  });

  return {
    items: rows.map((row) => {
      const { roles, permissions } = resolveMemberRolesAndPermissions(
        row.isOwner,
        row.roles,
      );
      return {
        ...withPublicOrganizerMediaUrls(row.organizer),
        membership: {
          id: row.id,
          isOwner: row.isOwner,
          status: row.status,
          roles,
          permissions,
          createdAt: row.createdAt,
        },
      };
    }),
  };
}

async function checkOrganizerSlug(rawSlug: string) {
  const validation = validateOrganizerSlug(rawSlug);
  if (!validation.valid) {
    return {
      slug: validation.slug,
      available: false,
      reason: validation.reason,
    };
  }

  const existing = await prisma.organizer.findUnique({
    where: { slug: validation.slug },
    select: { id: true },
  });

  return {
    slug: validation.slug,
    available: !existing,
    reason: existing ? ("TAKEN" as const) : null,
  };
}

async function getCurrentOrganizerProfile(ctx: OrganizerContext) {
  const organizer = await prisma.organizer.findUnique({
    where: { id: ctx.organizerId },
  });
  if (!organizer) {
    throw new AppError(404, messages.error.organizer.notFound);
  }

  return {
    ...withPublicOrganizerMediaUrls(organizer),
    membership: {
      id: ctx.memberId,
      isOwner: ctx.isOwner,
      roles: ctx.roles,
      permissions: ctx.permissions,
    },
  };
}

async function updateCurrentOrganizerProfile(
  ctx: OrganizerContext,
  data: UpdateOrganizerProfileInput,
  media: UploadedOrganizerMedia,
) {
  const existing = await prisma.organizer.findUnique({
    where: { id: ctx.organizerId },
  });
  if (!existing) {
    cleanupUploadedOrganizerMedia(media);
    throw new AppError(404, messages.error.organizer.notFound);
  }

  if (data.slug !== undefined && data.slug !== existing.slug) {
    if (!canChangeOrganizerSlug(existing.verificationBadge)) {
      cleanupUploadedOrganizerMedia(media);
      throw new AppError(403, messages.error.organizer.slugLockedAfterVerification);
    }

    const taken = await prisma.organizer.findUnique({
      where: { slug: data.slug },
      select: { id: true },
    });
    if (taken && taken.id !== existing.id) {
      cleanupUploadedOrganizerMedia(media);
      throw new AppError(409, messages.error.organizer.slugInUse);
    }
  }

  const updateData: Prisma.OrganizerUpdateInput = {};
  if (data.name !== undefined) updateData.name = data.name;
  if (data.slug !== undefined) updateData.slug = data.slug;
  if (data.organizerType !== undefined) updateData.organizerType = data.organizerType;
  if (data.entityKind !== undefined) updateData.entityKind = data.entityKind;

  const description = normalizeOptionalPersianField(data.description);
  if (description !== undefined) updateData.description = description;

  const province = normalizeOptionalPersianField(data.province);
  if (province !== undefined) updateData.province = province;

  const city = normalizeOptionalPersianField(data.city);
  if (city !== undefined) updateData.city = city;

  const phone = normalizeOptionalPhone(data.phone);
  if (phone !== undefined) updateData.phone = phone;

  const email = normalizeOptionalEmail(data.email);
  if (email !== undefined) updateData.email = email;

  const website = normalizeOptionalWebsite(data.website);
  if (website !== undefined) updateData.website = website;

  const newLogoUrl = media.logoFile
    ? `${ORGANIZER_MEDIA_URL_PREFIX}${media.logoFile.filename}`
    : undefined;
  const logoUpdate = resolveMediaFieldUpdate(
    Boolean(media.logoFile),
    newLogoUrl,
    data.removeLogo,
  );
  if (logoUpdate.action === "REPLACE") updateData.logoUrl = logoUpdate.url;
  else if (logoUpdate.action === "REMOVE") updateData.logoUrl = null;

  const newBannerUrl = media.bannerFile
    ? `${ORGANIZER_MEDIA_URL_PREFIX}${media.bannerFile.filename}`
    : undefined;
  const bannerUpdate = resolveMediaFieldUpdate(
    Boolean(media.bannerFile),
    newBannerUrl,
    data.removeBanner,
  );
  if (bannerUpdate.action === "REPLACE") updateData.bannerUrl = bannerUpdate.url;
  else if (bannerUpdate.action === "REMOVE") updateData.bannerUrl = null;

  let updated;
  try {
    updated = await prisma.organizer.update({
      where: { id: ctx.organizerId },
      data: updateData,
    });
  } catch (err) {
    cleanupUploadedOrganizerMedia(media);
    if (isSlugUniqueConstraintError(err)) {
      throw new AppError(409, messages.error.organizer.slugInUse);
    }
    throw err;
  }

  // Delete replaced/removed old physical files only after DB commit succeeds.
  if (
    (logoUpdate.action === "REPLACE" || logoUpdate.action === "REMOVE") &&
    existing.logoUrl
  ) {
    const oldLogoPath = organizerMediaUrlToPath(existing.logoUrl);
    if (oldLogoPath && oldLogoPath !== media.logoFile?.path) {
      removeFileIfExists(oldLogoPath);
    }
  }

  if (
    (bannerUpdate.action === "REPLACE" || bannerUpdate.action === "REMOVE") &&
    existing.bannerUrl
  ) {
    const oldBannerPath = organizerMediaUrlToPath(existing.bannerUrl);
    if (oldBannerPath && oldBannerPath !== media.bannerFile?.path) {
      removeFileIfExists(oldBannerPath);
    }
  }

  return {
    ...withPublicOrganizerMediaUrls(updated),
    membership: {
      id: ctx.memberId,
      isOwner: ctx.isOwner,
      roles: ctx.roles,
      permissions: ctx.permissions,
    },
  };
}

export default {
  createOrganizer,
  listMyOrganizers,
  checkOrganizerSlug,
  getCurrentOrganizerProfile,
  updateCurrentOrganizerProfile,
};
