import bcrypt from "bcrypt";

import prisma from "../../../config/db.config.ts";
import { messages } from "../../../language/message.ts";
import AppError from "../../../utils/appError.ts";
import { revokeAllUserSessions } from "../auth/lib/auth.session.ts";
import { disconnectUserSockets } from "../../../realtime/socket.server.ts";
import type { Prisma } from "../../../prisma/generated/prisma/client.ts";
import type {
  UpdateProfileInput,
  UpdateUserByAdminInput,
  UserConflictOwner,
  UserLockCode,
  UserProfile,
  UserRestoreConflicts,
} from "./user.types.ts";
import type {
  AdminLevel,
  Role,
} from "../../../prisma/generated/prisma/enums.ts";
import getPublicFileUrl from "../../../utils/getFileUrl.ts";
import { removeFileIfExists, uploadUrlToPath } from "../../../utils/files.ts";
import {
  gregorianToJalali,
  jalaliToGregorian,
} from "../../../utils/date.util.ts";
import {
  evaluatePlayerAgeAdvisory,
  loadTeamSeasonCutoff,
} from "../../teams/lib/team.age.ts";
import { LEAGUE_STATUSES_BLOCKING_TEAM_DELETE } from "../../leagues/editions/lib/league-edition.rules.ts";
import { makeAdvisory, type Advisory } from "../../../shared/advisory.ts";
import type { Actor } from "../../../authz/actor.ts";
import { myLeagueTeamConditions } from "../../leagues/editions/lib/league-edition.my-scope.ts";
import {
  crossLeagueGameInclude,
  publicCrossLeagueGameWhere,
  recentResultsOrderBy,
  upcomingGamesOrderBy,
} from "../../competition/games/lib/games.queries.ts";
import { toCrossLeagueGameItem } from "../../competition/games/lib/games.mapper.ts";
import type { MyGamesQuery } from "./user.validation.ts";

const AVATAR_URL_PREFIX = "/uploads/avatars/";

export function toUserProfile(user: {
  id: number;
  fullName: string;
  phone: string | null;
  phoneVerifiedAt: Date | null;
  email: string | null;
  avatarUrl: string | null;
  birthDate: Date | null;
  nationalId: string | null;
  archivedPhone: string | null;
  archivedEmail: string | null;
  archivedNationalId: string | null;
  deletedAt: Date | null;
  status: UserProfile["status"];
  createdAt: Date;
  roles: { role: UserProfile["roles"][number] }[];
  userAdmin: { level: AdminLevel } | null;
}): UserProfile {
  return {
    id: user.id,
    fullName: user.fullName,
    phone: user.phone,
    phoneVerifiedAt: user.phoneVerifiedAt,
    email: user.email,
    avatarUrl: getPublicFileUrl(user.avatarUrl, baseUrl),
    birthDate: gregorianToJalali(user.birthDate),
    nationalId: user.nationalId,
    archivedPhone: user.archivedPhone,
    archivedEmail: user.archivedEmail,
    archivedNationalId: user.archivedNationalId,
    deletedAt: user.deletedAt,
    status: user.status,
    roles: user.roles.map((r) => r.role),
    adminLevel: user.userAdmin?.level ?? null,
    createdAt: user.createdAt,
  };
}

export function throwIfUserUniqueConstraint(err: unknown): never {
  if ((err as { code?: string })?.code === "P2002") {
    throw new AppError(409, messages.error.auth.phoneOrEmailInUse);
  }
  throw err;
}

export async function assertUniqueUserFields(
  fields: {
    phone?: string | null;
    email?: string | null;
    nationalId?: string | null;
  },
  excludeUserId?: number,
): Promise<void> {
  const orConditions: Prisma.UserWhereInput[] = [];
  if (fields.phone) orConditions.push({ phone: fields.phone });
  if (fields.email) orConditions.push({ email: fields.email });
  if (fields.nationalId) orConditions.push({ nationalId: fields.nationalId });
  if (orConditions.length === 0) return;

  const duplicate = await prisma.user.findFirst({
    where: {
      OR: orConditions,
      ...(excludeUserId !== undefined ? { id: { not: excludeUserId } } : {}),
    },
    select: { id: true, phone: true, email: true, nationalId: true },
  });
  if (!duplicate) return;

  if (fields.phone && duplicate.phone === fields.phone) {
    throw new AppError(409, messages.error.auth.phoneInUse);
  }
  if (fields.email && duplicate.email === fields.email) {
    throw new AppError(409, messages.error.auth.emailInUse);
  }
  if (fields.nationalId && duplicate.nationalId === fields.nationalId) {
    throw new AppError(409, messages.error.auth.nationalIdInUse);
  }
  throw new AppError(409, messages.error.auth.phoneOrEmailInUse);
}

export async function loadOpenLeagueUserIds(
  userIds: number[],
): Promise<Set<number>> {
  if (userIds.length === 0) return new Set();
  const rows = await prisma.leagueTeamMember.findMany({
    where: {
      status: "ACTIVE",
      userId: { in: userIds },
      leagueTeam: {
        status: "ACTIVE",
        leagueEdition: {
          status: { in: [...LEAGUE_STATUSES_BLOCKING_TEAM_DELETE] },
        },
      },
    },
    select: {
      userId: true,
    },
  });
  return new Set(rows.map((r) => r.userId));
}

export function buildUserDeleteLock(
  inOpenLeague: boolean,
): Advisory<UserLockCode> | null {
  return inOpenLeague
    ? makeAdvisory(
        "IN_OPEN_LEAGUE",
        "BLOCKER",
        messages.advisory.user.inOpenLeague,
      )
    : null;
}

export async function loadRestoreConflicts(archived: {
  archivedPhone: string | null;
  archivedEmail: string | null;
  archivedNationalId: string | null;
}): Promise<UserRestoreConflicts> {
  const orConditions: Prisma.UserWhereInput[] = [];
  if (archived.archivedPhone) orConditions.push({ phone: archived.archivedPhone });
  if (archived.archivedEmail) orConditions.push({ email: archived.archivedEmail });
  if (archived.archivedNationalId)
    orConditions.push({ nationalId: archived.archivedNationalId });

  if (orConditions.length === 0) {
    return { phone: null, email: null, nationalId: null };
  }

  const matches = await prisma.user.findMany({
    where: { OR: orConditions },
    select: {
      id: true,
      fullName: true,
      phone: true,
      email: true,
      nationalId: true,
    },
  });

  const toOwner = (
    match: { id: number; fullName: string } | undefined,
  ): UserConflictOwner | null =>
    match ? { userId: match.id, fullName: match.fullName } : null;

  return {
    phone: archived.archivedPhone
      ? toOwner(matches.find((m) => m.phone === archived.archivedPhone))
      : null,
    email: archived.archivedEmail
      ? toOwner(matches.find((m) => m.email === archived.archivedEmail))
      : null,
    nationalId: archived.archivedNationalId
      ? toOwner(
          matches.find((m) => m.nationalId === archived.archivedNationalId),
        )
      : null,
  };
}

export async function softDeleteUser(userId: number) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) {
    throw new AppError(404, messages.error.user.notFound);
  }
  if (user.status === "DELETED") {
    throw new AppError(400, messages.error.user.alreadyDeleted);
  }

  const openIds = await loadOpenLeagueUserIds([userId]);
  if (openIds.has(userId)) {
    throw new AppError(409, messages.error.user.inOpenLeague);
  }

  const ownedOrganizersCount = await prisma.organizerMember.count({
    where: { userId, isOwner: true, status: "ACTIVE" },
  });
  if (ownedOrganizersCount > 0) {
    throw new AppError(409, messages.error.user.isOrganizerOwner);
  }

  const deleted = await prisma.$transaction(async (tx) => {
    const updatedUser = await tx.user.update({
      where: { id: userId },
      data: {
        status: "DELETED",
        archivedPhone: user.phone,
        archivedEmail: user.email,
        archivedNationalId: user.nationalId,
        phone: null,
        email: null,
        nationalId: null,
        deletedAt: new Date(),
      },
    });
    await tx.organizerMember.updateMany({
      where: { userId, isOwner: false, status: "ACTIVE" },
      data: { status: "SUSPENDED" },
    });
    await tx.platformAdmin.updateMany({
      where: { userId, status: "ACTIVE" },
      data: { status: "SUSPENDED" },
    });
    await tx.organizerMemberInvite.updateMany({
      where: { targetUserId: userId, status: "PENDING" },
      data: { status: "CANCELED" },
    });
    await revokeAllUserSessions(userId, tx);
    return updatedUser;
  });

  await disconnectUserSockets(userId);
  return deleted;
}

const baseUrl = process.env.BASE_URL;

function avatarUrlToPath(avatarUrl: string | null): string | null {
  return uploadUrlToPath(avatarUrl, AVATAR_URL_PREFIX, "avatars");
}

async function getOwnProfile(userId: number): Promise<UserProfile> {
  const [user, openIds] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      include: { roles: true, userAdmin: true },
    }),
    loadOpenLeagueUserIds([userId]),
  ]);
  if (!user) {
    throw new AppError(404, messages.error.user.notFound);
  }
  return {
    ...toUserProfile(user),
    lock:
      user.status !== "DELETED"
        ? buildUserDeleteLock(openIds.has(user.id))
        : null,
  };
}

async function updateOwnProfile(
  userId: number,
  data: UpdateProfileInput,
): Promise<UserProfile> {
  return applyProfileUpdate(userId, data);
}

type ProfileUpdateData = UpdateProfileInput | UpdateUserByAdminInput;

export async function applyProfileUpdate(
  userId: number,
  data: ProfileUpdateData,
): Promise<UserProfile> {
  const existing = await prisma.user.findUnique({ where: { id: userId } });
  if (!existing) {
    throw new AppError(404, messages.error.user.notFound);
  }
  if (existing.status === "DELETED") {
    throw new AppError(400, messages.error.user.alreadyDeleted);
  }

  // Explicit allow-list — status/passwordHash can never be set here.
  const updateData: {
    fullName?: string;
    phone?: string;
    phoneVerifiedAt?: Date | null;
    email?: string;
    birthDate?: Date | null;
    nationalId?: string;
  } = {};
  if (data.fullName !== undefined) updateData.fullName = data.fullName;
  if (data.phone !== undefined) {
    updateData.phone = data.phone;
    if (data.phone !== existing.phone) {
      updateData.phoneVerifiedAt = null;
    }
  }
  if (data.email !== undefined) updateData.email = data.email;
  if (data.birthDate !== undefined) {
    updateData.birthDate =
      data.birthDate === "" || data.birthDate === null
        ? null
        : jalaliToGregorian(data.birthDate);
  }
  if (data.nationalId !== undefined) {
    updateData.nationalId = data.nationalId;
  }

  const roles = data.roles !== undefined ? [...new Set(data.roles)] : undefined;

  if (Object.keys(updateData).length === 0 && roles === undefined) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: { roles: true, userAdmin: true },
    });
    return toUserProfile(user!);
  }

  await assertUniqueUserFields(updateData, userId);

  try {
    const user = await prisma.$transaction(async (tx) => {
      if (Object.keys(updateData).length > 0) {
        await tx.user.update({ where: { id: userId }, data: updateData });
      }
      if (roles !== undefined) {
        await syncUserRoles(tx, userId, roles);
      }
      return tx.user.findUnique({
        where: { id: userId },
        include: { roles: true, userAdmin: true },
      });
    });
    return toUserProfile(user!);
  } catch (err) {
    throwIfUserUniqueConstraint(err);
  }
}

type TransactionClient = Parameters<
  Parameters<typeof prisma.$transaction>[0]
>[0];

async function syncUserRoles(
  tx: TransactionClient,
  userId: number,
  roles: Role[],
): Promise<void> {
  const current = await tx.userRole.findMany({
    where: { userId },
    select: { role: true },
  });
  const currentRoles = new Set(current.map((r) => r.role));
  const nextRoles = new Set(roles);

  const toRemove = [...currentRoles].filter((role) => !nextRoles.has(role));
  const toAdd = [...nextRoles].filter((role) => !currentRoles.has(role));

  if (toRemove.length > 0) {
    await tx.userRole.deleteMany({
      where: { userId, role: { in: toRemove } },
    });
  }
  if (toAdd.length > 0) {
    await tx.userRole.createMany({
      data: toAdd.map((role) => ({ userId, role })),
    });
  }
}

async function getUserById(userId: number): Promise<UserProfile> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { roles: true, userAdmin: true },
  });
  if (!user) {
    throw new AppError(404, messages.error.user.notFound);
  }
  return toUserProfile(user);
}

async function uploadOwnAvatar(
  userId: number,
  file: Express.Multer.File,
): Promise<{ avatarUrl: string }> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) {
    removeFileIfExists(file.path);
    throw new AppError(404, messages.error.user.notFound);
  }

  const oldPath = avatarUrlToPath(user.avatarUrl);
  const avatarUrl = `${AVATAR_URL_PREFIX}${file.filename}`;

  try {
    await prisma.user.update({ where: { id: userId }, data: { avatarUrl } });
  } catch (err) {
    removeFileIfExists(file.path);
    throw err;
  }

  if (oldPath && oldPath !== file.path) {
    removeFileIfExists(oldPath);
  }

  return { avatarUrl: getPublicFileUrl(avatarUrl, baseUrl) as string };
}

async function removeOwnAvatar(userId: number): Promise<{ avatarUrl: null }> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) {
    throw new AppError(404, messages.error.user.notFound);
  }
  if (!user.avatarUrl) {
    throw new AppError(404, messages.error.user.avatarNotFound);
  }

  const filePath = avatarUrlToPath(user.avatarUrl);
  await prisma.user.update({
    where: { id: userId },
    data: { avatarUrl: null },
  });
  removeFileIfExists(filePath);

  return { avatarUrl: null };
}

async function changeOwnPassword(
  userId: number,
  currentPassword: string,
  newPassword: string,
): Promise<void> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) {
    throw new AppError(404, messages.error.user.notFound);
  }

  const match = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!match) {
    throw new AppError(400, messages.error.user.currentPasswordIncorrect);
  }

  const passwordHash = await bcrypt.hash(newPassword, 10);
  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: userId },
      data: { passwordHash },
    });
    await revokeAllUserSessions(userId, tx);
  });
}

async function deleteOwnAccount(userId: number): Promise<void> {
  await softDeleteUser(userId);
}

interface SearchUsersQuery {
  page: number;
  pageSize: number;
  role?: Role;
  query?: string;
  ageCategoryId?: number;
  seasonId?: number;
  onlyEligible?: boolean;
}

async function searchUsers(searchQuery: SearchUsersQuery) {
  const minBirthDate =
    searchQuery.ageCategoryId && searchQuery.seasonId
      ? await loadTeamSeasonCutoff(searchQuery.ageCategoryId, searchQuery.seasonId)
      : null;

  const where: Prisma.UserWhereInput = { status: "ACTIVE" };

  if (searchQuery.role) {
    where.roles = { some: { role: searchQuery.role } };
  }

  if (searchQuery.query) {
    where.OR = [
      { fullName: { contains: searchQuery.query } },
      { phone: { contains: searchQuery.query } },
    ];
  }

  if (minBirthDate && searchQuery.onlyEligible === true) {
    where.birthDate = { gte: minBirthDate };
  }

  const [items, total] = await prisma.$transaction([
    prisma.user.findMany({
      where,
      select: {
        id: true,
        fullName: true,
        phone: true,
        avatarUrl: true,
        birthDate: true,
      },
      orderBy: { fullName: "asc" },
      skip: (searchQuery.page - 1) * searchQuery.pageSize,
      take: searchQuery.pageSize,
    }),
    prisma.user.count({ where }),
  ]);

  return {
    items: items.map((item) => ({
      id: item.id,
      fullName: item.fullName,
      phone: item.phone,
      avatarUrl: getPublicFileUrl(item.avatarUrl, baseUrl),
      ageAdvisory: minBirthDate
        ? evaluatePlayerAgeAdvisory("PLAYER", item.birthDate, minBirthDate)
        : null,
    })),
    cutoffDefined: minBirthDate !== null,
    total,
    page: searchQuery.page,
    pageSize: searchQuery.pageSize,
  };
}

async function getMyGames(
  userId: number,
  actor: Actor,
  query: MyGamesQuery,
) {
  const myTeams = await prisma.leagueTeam.findMany({
    where: myLeagueTeamConditions(userId, actor),
    select: { id: true },
  });
  const myLeagueTeamIds = myTeams.map((t) => t.id);

  if (myLeagueTeamIds.length === 0) {
    return {
      upcoming: [],
      results: {
        items: [],
        total: 0,
        page: query.page,
        pageSize: query.pageSize,
      },
    };
  }

  const filters: Prisma.GameWhereInput[] = [
    publicCrossLeagueGameWhere,
    {
      OR: [
        { homeLeagueTeamId: { in: myLeagueTeamIds } },
        { awayLeagueTeamId: { in: myLeagueTeamIds } },
      ],
    },
  ];
  if (query.editionId !== undefined) {
    filters.push({ leagueEditionId: query.editionId });
  }
  if (
    query.seriesId !== undefined ||
    query.ageCategoryId !== undefined ||
    query.seasonId !== undefined
  ) {
    filters.push({
      leagueEdition: {
        ...(query.seriesId !== undefined ? { seriesId: query.seriesId } : {}),
        ...(query.ageCategoryId !== undefined
          ? { series: { ageCategoryId: query.ageCategoryId } }
          : {}),
        ...(query.seasonId !== undefined
          ? { ageCategoryCutoff: { seasonId: query.seasonId } }
          : {}),
      },
    });
  }

  const baseWhere: Prisma.GameWhereInput = { AND: filters };
  const resultsWhere: Prisma.GameWhereInput = {
    AND: [baseWhere, { status: "FINISHED" }],
  };

  const [liveRows, scheduledRows, resultRows, resultsTotal] =
    await prisma.$transaction([
      prisma.game.findMany({
        where: { AND: [baseWhere, { status: "LIVE" }] },
        orderBy: upcomingGamesOrderBy,
        take: 10,
        include: crossLeagueGameInclude,
      }),
      prisma.game.findMany({
        where: { AND: [baseWhere, { status: "SCHEDULED" }] },
        orderBy: upcomingGamesOrderBy,
        take: 20,
        include: crossLeagueGameInclude,
      }),
      prisma.game.findMany({
        where: resultsWhere,
        orderBy: recentResultsOrderBy,
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        include: crossLeagueGameInclude,
      }),
      prisma.game.count({ where: resultsWhere }),
    ]);

  const upcomingRows = [...liveRows, ...scheduledRows].slice(0, 20);

  return {
    upcoming: upcomingRows.map(toCrossLeagueGameItem),
    results: {
      items: resultRows.map(toCrossLeagueGameItem),
      total: resultsTotal,
      page: query.page,
      pageSize: query.pageSize,
    },
  };
}

export default {
  getOwnProfile,
  updateOwnProfile,
  uploadOwnAvatar,
  removeOwnAvatar,
  changeOwnPassword,
  deleteOwnAccount,
  searchUsers,
  getUserById,
  getMyGames,
};
