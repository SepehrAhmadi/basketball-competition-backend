import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import prisma from "../../../config/db.config.ts";
import { messages } from "../../../language/message.ts";
import AppError from "../../../utils/appError.ts";
import userService, {
  assertUniqueUserFields,
  throwIfUserUniqueConstraint,
} from "../user/user.service.ts";
import type { AdminLevel, Role } from "../../../prisma/generated/prisma/enums.ts";
import { jalaliToGregorian } from "../../../utils/date.util.ts";
import { expandPermissions } from "../../../shared/permissions.ts";
import {
  createUserSession,
  listActiveUserSessions,
  resolveSessionIdByToken,
  revokeAllUserSessions,
  revokeSessionById,
  revokeSessionByToken,
  rotateOrValidateUserSession,
  type SessionClientMeta,
} from "./lib/auth.session.ts";

// SUPER_ADMIN bypasses permission checks entirely at check-time (see
// verifyPermission), so there's no need to enumerate "all permissions" here.
async function getPermissionsForUser(
  userAdminId: number | undefined,
  adminLevel: AdminLevel | null,
): Promise<string[]> {
  if (!userAdminId || adminLevel === "SUPER_ADMIN") return [];
  const rows = await prisma.adminPermission.findMany({ where: { userAdminId } });
  return expandPermissions(rows.map((r) => r.permission));
}

function signAccessToken(
  userId: number,
  roles: Role[],
  adminLevel: AdminLevel | null,
  permissions: string[],
  sessionId?: number,
) {
  return jwt.sign(
    {
      userId,
      roles,
      adminLevel,
      permissions,
      ...(sessionId !== undefined ? { sessionId } : {}),
    },
    process.env.ACCESS_TOKEN_SECRET as string,
    {
      expiresIn: "15m",
    },
  );
}

interface RegisterInput {
  fullName: string;
  phone: string;
  email: string;
  password: string;
  birthDate?: string | null;
  nationalId: string;
  roles: Role[];
}

async function register(input: RegisterInput) {
  const roles = [...new Set(input.roles)];

  await assertUniqueUserFields({
    phone: input.phone,
    email: input.email,
    nationalId: input.nationalId,
  });

  const passwordHash = await bcrypt.hash(input.password, 10);

  try {
    return await prisma.user.create({
      data: {
        fullName: input.fullName,
        phone: input.phone,
        email: input.email,
        passwordHash,
        birthDate:
          input.birthDate == null || input.birthDate === ""
            ? null
            : jalaliToGregorian(input.birthDate),
        nationalId: input.nationalId,
        roles: { create: roles.map((role) => ({ role })) },
      },
    });
  } catch (err) {
    throwIfUserUniqueConstraint(err);
  }
}

interface LoginInput {
  identifier: string;
  password: string;
}

// shared core — both /auth/login and /auth/admin/login call this
async function authenticateUser(
  { identifier, password }: LoginInput,
  options: { requireAdmin?: boolean } & SessionClientMeta = {},
) {
  const user = await prisma.user.findFirst({
    where: {
      status: { not: "DELETED" },
      OR: [{ phone: identifier }, { email: identifier }],
    },
    include: { roles: true, userAdmin: true },
  });

  if (!user) {
    throw new AppError(401, messages.error.auth.invalidCredentials);
  }

  if (user.status !== "ACTIVE") {
    throw new AppError(403, messages.error.auth.accountNotActive);
  }

  const match = await bcrypt.compare(password, user.passwordHash);
  if (!match) {
    throw new AppError(401, messages.error.auth.invalidCredentials);
  }

  const roles = user.roles.map((r) => r.role);
  const adminLevel = user.userAdmin?.level ?? null;

  if (options.requireAdmin && adminLevel == null) {
    throw new AppError(403, messages.error.auth.notAuthorizedAdminPanel);
  }

  const permissions = await getPermissionsForUser(user.userAdmin?.id, adminLevel);
  const { sessionId, refreshToken } = await createUserSession({
    userId: user.id,
    userAgent: options.userAgent,
    ipAddress: options.ipAddress,
    now: options.now,
  });
  const accessToken = signAccessToken(
    user.id,
    roles,
    adminLevel,
    permissions,
    sessionId,
  );

  return {
    user,
    roles,
    adminLevel,
    permissions,
    accessToken,
    refreshToken,
    sessionId,
  };
}

async function login(input: LoginInput, meta: SessionClientMeta = {}) {
  return authenticateUser(input, meta);
}

// admin-panel-only — same credentials check, plus a hard admin-level gate before creating session
async function adminLogin(input: LoginInput, meta: SessionClientMeta = {}) {
  return authenticateUser(input, { ...meta, requireAdmin: true });
}

async function refreshAccessToken(
  refreshTokenFromCookie: string | undefined,
  meta: SessionClientMeta = {},
) {
  if (!refreshTokenFromCookie) {
    throw new AppError(401, messages.error.auth.refreshTokenNotFound);
  }

  const { user, sessionId, refreshToken } = await rotateOrValidateUserSession(
    refreshTokenFromCookie,
    meta,
  );

  const roles = user.roles.map((r) => r.role);
  const adminLevel = user.userAdmin?.level ?? null;
  const permissions = await getPermissionsForUser(user.userAdmin?.id, adminLevel);
  return {
    accessToken: signAccessToken(
      user.id,
      roles,
      adminLevel,
      permissions,
      sessionId,
    ),
    refreshToken,
  };
}

async function logout(refreshTokenFromCookie: string | undefined) {
  return revokeSessionByToken(refreshTokenFromCookie);
}

async function logoutAll(userId: number) {
  const revokedCount = await revokeAllUserSessions(userId);
  return { revokedCount };
}

async function resolveCurrentSessionId(
  userId: number,
  sessionIdFromToken: number | undefined,
  refreshTokenFromCookie: string | undefined,
): Promise<number | null> {
  if (sessionIdFromToken !== undefined) {
    return sessionIdFromToken;
  }
  return resolveSessionIdByToken(refreshTokenFromCookie, userId);
}

async function listSessions(
  userId: number,
  currentSessionId: number | null = null,
) {
  const items = await listActiveUserSessions(userId, currentSessionId);
  return { items };
}

async function revokeSession(
  userId: number,
  sessionId: number,
  currentSessionId: number | null = null,
) {
  await revokeSessionById(userId, sessionId);
  return {
    revokedCurrent: currentSessionId != null && currentSessionId === sessionId,
  };
}

async function deleteOwnAccount(userId: number) {
  // Self-service account deletion lives in user.service — kept here only
  // as a backward-compatible delegate for DELETE /auth/account.
  return userService.deleteOwnAccount(userId);
}

export default {
  register,
  login,
  adminLogin,
  refreshAccessToken,
  logout,
  logoutAll,
  resolveCurrentSessionId,
  listSessions,
  revokeSession,
  deleteOwnAccount,
};
