import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import prisma from "../../../config/db.config.ts";
import { messages } from "../../../language/message.ts";
import AppError from "../../../utils/appError.ts";
import userService, {
  assertUniqueUserFields,
  throwIfUserUniqueConstraint,
} from "../user/user.service.ts";
import type {
  AdminLevel,
  OtpPurpose,
  Role,
  UserStatus,
} from "../../../prisma/generated/prisma/enums.ts";
import { jalaliToGregorian } from "../../../utils/date.util.ts";
import { expandPermissions } from "../../../shared/permissions/legacy.permissions.ts";
import { normalizeIdentifier } from "../../../utils/phone.util.ts";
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
import {
  consumeVerifiedOtpToken,
  issueOtpCode,
  validateAndMatchOtp,
  verifyOtpVerificationToken,
  type VerifiableOtpPurpose,
} from "./lib/auth.otp.ts";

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

interface SessionUserRecord {
  id: number;
  fullName: string;
  roles: { role: Role }[];
  userAdmin: { id: number; level: AdminLevel } | null;
}

async function createSessionAndTokensForUser(
  user: SessionUserRecord,
  meta: SessionClientMeta = {},
) {
  const roles = user.roles.map((r) => r.role);
  const adminLevel = user.userAdmin?.level ?? null;
  const permissions = await getPermissionsForUser(user.userAdmin?.id, adminLevel);
  const { sessionId, refreshToken } = await createUserSession({
    userId: user.id,
    userAgent: meta.userAgent,
    ipAddress: meta.ipAddress,
    now: meta.now,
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

interface RegisterInput {
  fullName: string;
  phone: string;
  email: string;
  password: string;
  birthDate?: string | null;
  nationalId: string;
  roles: Role[];
  otpVerificationToken: string;
}

async function register(input: RegisterInput) {
  const roles = [...new Set(input.roles)];

  // Validate token format/purpose/phone early before checking unique fields.
  const tokenPayload = verifyOtpVerificationToken(
    input.otpVerificationToken,
    "REGISTER",
  );
  if (tokenPayload.phone !== input.phone) {
    throw new AppError(400, messages.error.auth.otpVerificationTokenInvalid);
  }

  // Keep uniqueness checks BEFORE consuming OTP so a 409 on email/nationalId
  // allows the user to correct the form and resubmit without re-verifying SMS.
  await assertUniqueUserFields({
    phone: input.phone,
    email: input.email,
    nationalId: input.nationalId,
  });

  const passwordHash = await bcrypt.hash(input.password, 10);
  const now = new Date();

  try {
    return await prisma.$transaction(async (tx) => {
      await consumeVerifiedOtpToken({
        token: input.otpVerificationToken,
        expectedPurpose: "REGISTER",
        expectedPhone: input.phone,
        tx,
        now,
      });

      return tx.user.create({
        data: {
          fullName: input.fullName,
          phone: input.phone,
          phoneVerifiedAt: now,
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
  const normalizedIdentifier = normalizeIdentifier(identifier);

  const user = await prisma.user.findFirst({
    where: {
      status: { not: "DELETED" },
      OR: [{ phone: normalizedIdentifier }, { email: normalizedIdentifier }],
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

  if (options.requireAdmin && user.userAdmin?.level == null) {
    throw new AppError(403, messages.error.auth.notAuthorizedAdminPanel);
  }

  return createSessionAndTokensForUser(user, options);
}

async function login(input: LoginInput, meta: SessionClientMeta = {}) {
  return authenticateUser(input, meta);
}

// admin-panel-only — same credentials check, plus a hard admin-level gate before creating session
async function adminLogin(input: LoginInput, meta: SessionClientMeta = {}) {
  return authenticateUser(input, { ...meta, requireAdmin: true });
}

function assertUserEligibleForPhoneAction(
  user: { status: UserStatus; userAdmin: { level: AdminLevel } | null } | null,
  requireAdmin: boolean,
) {
  if (!user) {
    throw new AppError(404, messages.error.auth.userNotFound);
  }
  if (user.status !== "ACTIVE") {
    throw new AppError(403, messages.error.auth.accountNotActive);
  }
  if (requireAdmin && user.userAdmin?.level == null) {
    throw new AppError(403, messages.error.auth.notAuthorizedAdminPanel);
  }
}

async function requestOtp(
  input: { phone: string; purpose: OtpPurpose },
  meta: SessionClientMeta = {},
) {
  if (input.purpose === "REGISTER") {
    const existing = await prisma.user.findFirst({
      where: {
        phone: input.phone,
        status: { not: "DELETED" },
      },
      select: { id: true },
    });
    if (existing) {
      throw new AppError(409, messages.error.auth.phoneInUse);
    }
  } else {
    const user = await prisma.user.findFirst({
      where: {
        phone: input.phone,
        status: { not: "DELETED" },
      },
      select: {
        status: true,
        userAdmin: { select: { level: true } },
      },
    });
    assertUserEligibleForPhoneAction(user, input.purpose === "ADMIN_LOGIN");
  }

  return issueOtpCode({
    phone: input.phone,
    purpose: input.purpose,
    ipAddress: meta.ipAddress,
    now: meta.now,
  });
}

async function verifyOtp(
  input: { phone: string; purpose: VerifiableOtpPurpose; code: string },
  meta: SessionClientMeta = {},
) {
  return validateAndMatchOtp({
    phone: input.phone,
    purpose: input.purpose,
    code: input.code,
    consumeImmediately: false,
    now: meta.now,
  });
}

async function loginWithOtp(
  input: { phone: string; code: string },
  options: { requireAdmin?: boolean } & SessionClientMeta = {},
) {
  const purpose: OtpPurpose = options.requireAdmin ? "ADMIN_LOGIN" : "LOGIN";
  const now = options.now ?? new Date();

  const user = await prisma.user.findFirst({
    where: {
      phone: input.phone,
      status: { not: "DELETED" },
    },
    include: { roles: true, userAdmin: true },
  });

  assertUserEligibleForPhoneAction(user, Boolean(options.requireAdmin));

  await validateAndMatchOtp({
    phone: input.phone,
    purpose,
    code: input.code,
    consumeImmediately: true,
    now,
  });

  if (!user!.phoneVerifiedAt) {
    await prisma.user.update({
      where: { id: user!.id },
      data: { phoneVerifiedAt: now },
    });
  }

  return createSessionAndTokensForUser(user!, options);
}

async function adminLoginWithOtp(
  input: { phone: string; code: string },
  meta: SessionClientMeta = {},
) {
  return loginWithOtp(input, { ...meta, requireAdmin: true });
}

async function resetPassword(input: {
  otpVerificationToken: string;
  newPassword: string;
}) {
  const payload = verifyOtpVerificationToken(
    input.otpVerificationToken,
    "RESET_PASSWORD",
  );

  const user = await prisma.user.findFirst({
    where: {
      phone: payload.phone,
      status: { not: "DELETED" },
    },
    select: {
      id: true,
      phone: true,
      status: true,
      phoneVerifiedAt: true,
    },
  });

  if (!user) {
    throw new AppError(404, messages.error.auth.userNotFound);
  }
  if (user.status !== "ACTIVE") {
    throw new AppError(403, messages.error.auth.accountNotActive);
  }

  const passwordHash = await bcrypt.hash(input.newPassword, 10);
  const now = new Date();

  await prisma.$transaction(async (tx) => {
    await consumeVerifiedOtpToken({
      token: input.otpVerificationToken,
      expectedPurpose: "RESET_PASSWORD",
      expectedPhone: user.phone ?? payload.phone,
      tx,
      now,
    });

    await tx.user.update({
      where: { id: user.id },
      data: {
        passwordHash,
        phoneVerifiedAt: user.phoneVerifiedAt ?? now,
      },
    });

    await revokeAllUserSessions(user.id, tx, now);
  });

  return { userId: user.id };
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
  requestOtp,
  verifyOtp,
  loginWithOtp,
  adminLoginWithOtp,
  resetPassword,
  refreshAccessToken,
  logout,
  logoutAll,
  resolveCurrentSessionId,
  listSessions,
  revokeSession,
  deleteOwnAccount,
};
