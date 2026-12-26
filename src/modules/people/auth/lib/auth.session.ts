import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import prisma from "../../../../config/db.config.ts";
import { messages } from "../../../../language/message.ts";
import type { TransactionClient } from "../../../../shared/transaction.ts";
import AppError from "../../../../utils/appError.ts";
import {
  getRefreshTokenTtlDays,
  getRefreshTokenTtlMs,
} from "./auth.cookies.ts";

export const ROTATION_GRACE_WINDOW_MS = 15 * 1000;
export const REVOKED_RETENTION_DAYS = 7;

const DEFAULT_MAX_ACTIVE_SESSIONS = 10;
const MAX_USER_AGENT_LENGTH = 512;
const MAX_IP_LENGTH = 64;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

export interface SessionClientMeta {
  userAgent?: string | null;
  ipAddress?: string | null;
  now?: Date;
}

export interface RefreshTokenPayload {
  userId: number;
  sid?: number;
  jti?: string;
}

export interface SessionItem {
  id: number;
  deviceLabel: string;
  userAgent: string | null;
  ipAddress: string | null;
  createdAt: Date;
  lastUsedAt: Date;
  expiresAt: Date;
  isCurrent: boolean;
}

export function getMaxActiveSessionsPerUser(
  env: NodeJS.ProcessEnv = process.env,
): number {
  const raw = env.MAX_ACTIVE_SESSIONS_PER_USER?.trim();
  if (!raw || !/^\d+$/.test(raw)) {
    return DEFAULT_MAX_ACTIVE_SESSIONS;
  }
  const parsed = Number.parseInt(raw, 10);
  return Number.isSafeInteger(parsed) && parsed > 0
    ? parsed
    : DEFAULT_MAX_ACTIVE_SESSIONS;
}

export function hashSessionToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken, "utf8").digest("hex");
}

export function normalizeUserAgent(ua?: string | null): string | null {
  const trimmed = ua?.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, MAX_USER_AGENT_LENGTH);
}

export function normalizeIpAddress(ip?: string | null): string | null {
  const trimmed = ip?.trim();
  if (!trimmed) return null;
  const normalized = trimmed.startsWith("::ffff:") ? trimmed.slice(7) : trimmed;
  return normalized.slice(0, MAX_IP_LENGTH);
}

export function parseDeviceLabel(userAgent?: string | null): string {
  const ua = userAgent?.trim() ?? "";
  if (!ua) return "مرورگر ناشناس";

  let browser = "";
  if (/Edg\//i.test(ua)) browser = "Edge";
  else if (/OPR\/|Opera/i.test(ua)) browser = "Opera";
  else if (/SamsungBrowser/i.test(ua)) browser = "Samsung Internet";
  else if (/Chrome\/|CriOS\//i.test(ua)) browser = "Chrome";
  else if (/Firefox\/|FxiOS\//i.test(ua)) browser = "Firefox";
  else if (/Safari\//i.test(ua) && !/Chrome\/|CriOS\//i.test(ua)) browser = "Safari";

  let os = "";
  if (/iPhone|iPad|iPod/i.test(ua)) os = "iOS";
  else if (/Android/i.test(ua)) os = "Android";
  else if (/Windows/i.test(ua)) os = "Windows";
  else if (/Mac OS X|Macintosh/i.test(ua)) os = "macOS";
  else if (/Linux/i.test(ua)) os = "Linux";

  if (browser && os) return `${browser} روی ${os}`;
  if (browser) return browser;
  if (os) return `دستگاه ${os}`;
  return "مرورگر ناشناس";
}

export function isWithinRotationGraceWindow(
  rotatedAt: Date | null,
  now: Date = new Date(),
  graceWindowMs: number = ROTATION_GRACE_WINDOW_MS,
): boolean {
  if (!rotatedAt) return false;
  const elapsed = now.getTime() - rotatedAt.getTime();
  return elapsed >= 0 && elapsed <= graceWindowMs;
}

export function signRefreshJwt(
  userId: number,
  sessionId: number,
  ttlDays: number = getRefreshTokenTtlDays(),
): string {
  return jwt.sign(
    { userId, sid: sessionId, jti: crypto.randomUUID() },
    process.env.REFRESH_TOKEN_SECRET as string,
    { expiresIn: `${ttlDays}d` },
  );
}

export function verifyRefreshJwt(rawToken: string): RefreshTokenPayload {
  return jwt.verify(
    rawToken,
    process.env.REFRESH_TOKEN_SECRET as string,
  ) as RefreshTokenPayload;
}

export async function createUserSession(input: {
  userId: number;
  userAgent?: string | null;
  ipAddress?: string | null;
  now?: Date;
}): Promise<{ sessionId: number; refreshToken: string; expiresAt: Date }> {
  const now = input.now ?? new Date();
  const ttlDays = getRefreshTokenTtlDays();
  const expiresAt = new Date(now.getTime() + getRefreshTokenTtlMs());
  const maxSessions = getMaxActiveSessionsPerUser();
  const userAgent = normalizeUserAgent(input.userAgent);
  const ipAddress = normalizeIpAddress(input.ipAddress);

  return prisma.$transaction(async (tx) => {
    const activeSessions = await tx.userSession.findMany({
      where: {
        userId: input.userId,
        revokedAt: null,
        expiresAt: { gt: now },
      },
      orderBy: [{ lastUsedAt: "asc" }, { id: "asc" }],
      select: { id: true },
    });

    const excessCount = activeSessions.length - maxSessions + 1;
    if (excessCount > 0) {
      const idsToRevoke = activeSessions
        .slice(0, excessCount)
        .map((session) => session.id);
      await tx.userSession.updateMany({
        where: { id: { in: idsToRevoke } },
        data: { revokedAt: now },
      });
    }

    const pendingHash = `pending:${crypto.randomUUID()}`;
    const created = await tx.userSession.create({
      data: {
        userId: input.userId,
        tokenHash: pendingHash,
        userAgent,
        ipAddress,
        lastUsedAt: now,
        expiresAt,
      },
      select: { id: true },
    });

    const refreshToken = signRefreshJwt(input.userId, created.id, ttlDays);
    const tokenHash = hashSessionToken(refreshToken);

    await tx.userSession.update({
      where: { id: created.id },
      data: { tokenHash },
    });

    return { sessionId: created.id, refreshToken, expiresAt };
  });
}

const sessionUserInclude = {
  user: {
    include: {
      roles: true,
      userAdmin: true,
    },
  },
} as const;

export async function rotateOrValidateUserSession(
  rawToken: string,
  meta: SessionClientMeta = {},
) {
  let decoded: RefreshTokenPayload;
  try {
    decoded = verifyRefreshJwt(rawToken);
  } catch {
    throw new AppError(403, messages.error.auth.invalidRefreshToken);
  }

  const now = meta.now ?? new Date();
  const tokenHash = hashSessionToken(rawToken);

  const session = await prisma.userSession.findUnique({
    where: { tokenHash },
    include: sessionUserInclude,
  });

  if (session) {
    if (
      session.userId !== decoded.userId ||
      (decoded.sid !== undefined && session.id !== decoded.sid) ||
      session.revokedAt !== null ||
      session.expiresAt <= now
    ) {
      throw new AppError(403, messages.error.auth.invalidRefreshToken);
    }

    if (session.user.status !== "ACTIVE") {
      await prisma.userSession.update({
        where: { id: session.id },
        data: { revokedAt: now },
      });
      throw new AppError(403, messages.error.auth.accountNotActive);
    }

    const ttlDays = getRefreshTokenTtlDays();
    const newRefreshToken = signRefreshJwt(session.userId, session.id, ttlDays);
    const newTokenHash = hashSessionToken(newRefreshToken);
    const newExpiresAt = new Date(now.getTime() + getRefreshTokenTtlMs());
    const userAgent = normalizeUserAgent(meta.userAgent);
    const ipAddress = normalizeIpAddress(meta.ipAddress);

    const rotated = await prisma.userSession.updateMany({
      where: {
        id: session.id,
        tokenHash: session.tokenHash,
        revokedAt: null,
        expiresAt: { gt: now },
      },
      data: {
        previousTokenHash: session.tokenHash,
        tokenHash: newTokenHash,
        rotatedAt: now,
        lastUsedAt: now,
        expiresAt: newExpiresAt,
        ...(userAgent !== null ? { userAgent } : {}),
        ...(ipAddress !== null ? { ipAddress } : {}),
      },
    });

    if (rotated.count === 1) {
      return {
        user: session.user,
        sessionId: session.id,
        refreshToken: newRefreshToken,
        rotated: true,
      };
    }
  }

  // Fallback check against previousTokenHash for multi-tab race vs replay detection
  const fallbackNow = meta.now ?? new Date();
  const previousSession = await prisma.userSession.findFirst({
    where: { previousTokenHash: tokenHash },
    include: sessionUserInclude,
  });

  if (!previousSession) {
    throw new AppError(403, messages.error.auth.invalidRefreshToken);
  }

  if (
    previousSession.userId !== decoded.userId ||
    (decoded.sid !== undefined && previousSession.id !== decoded.sid) ||
    previousSession.revokedAt !== null ||
    previousSession.expiresAt <= fallbackNow
  ) {
    throw new AppError(403, messages.error.auth.invalidRefreshToken);
  }

  if (previousSession.user.status !== "ACTIVE") {
    await prisma.userSession.update({
      where: { id: previousSession.id },
      data: { revokedAt: fallbackNow },
    });
    throw new AppError(403, messages.error.auth.accountNotActive);
  }

  if (!isWithinRotationGraceWindow(previousSession.rotatedAt, fallbackNow)) {
    await prisma.userSession.update({
      where: { id: previousSession.id },
      data: { revokedAt: fallbackNow },
    });
    throw new AppError(403, messages.error.auth.invalidRefreshToken);
  }

  return {
    user: previousSession.user,
    sessionId: previousSession.id,
    refreshToken: null,
    rotated: false,
  };
}

export async function resolveSessionIdByToken(
  rawToken: string | undefined,
  userId: number,
  now: Date = new Date(),
): Promise<number | null> {
  if (!rawToken) return null;
  const tokenHash = hashSessionToken(rawToken);
  const session = await prisma.userSession.findFirst({
    where: {
      userId,
      revokedAt: null,
      expiresAt: { gt: now },
      OR: [{ tokenHash }, { previousTokenHash: tokenHash }],
    },
    select: { id: true },
  });
  return session?.id ?? null;
}

export async function revokeSessionByToken(
  rawToken: string | undefined,
  now: Date = new Date(),
): Promise<{ hadSession: boolean; userId?: number; sessionId?: number }> {
  if (!rawToken) {
    return { hadSession: false };
  }

  const tokenHash = hashSessionToken(rawToken);
  const session = await prisma.userSession.findFirst({
    where: {
      revokedAt: null,
      OR: [{ tokenHash }, { previousTokenHash: tokenHash }],
    },
    select: { id: true, userId: true },
  });

  if (!session) {
    return { hadSession: false };
  }

  await prisma.userSession.update({
    where: { id: session.id },
    data: { revokedAt: now },
  });

  return { hadSession: true, userId: session.userId, sessionId: session.id };
}

export async function revokeSessionById(
  userId: number,
  sessionId: number,
  now: Date = new Date(),
): Promise<void> {
  const session = await prisma.userSession.findFirst({
    where: {
      id: sessionId,
      userId,
      revokedAt: null,
      expiresAt: { gt: now },
    },
    select: { id: true },
  });

  if (!session) {
    throw new AppError(404, messages.error.auth.sessionNotFound);
  }

  await prisma.userSession.update({
    where: { id: session.id },
    data: { revokedAt: now },
  });
}

export async function revokeAllUserSessions(
  userId: number,
  client: typeof prisma | TransactionClient = prisma,
  now: Date = new Date(),
): Promise<number> {
  const result = await client.userSession.updateMany({
    where: { userId, revokedAt: null },
    data: { revokedAt: now },
  });
  return result.count;
}

export function toSessionItem(
  row: {
    id: number;
    userAgent: string | null;
    ipAddress: string | null;
    createdAt: Date;
    lastUsedAt: Date;
    expiresAt: Date;
  },
  currentSessionId?: number | null,
): SessionItem {
  return {
    id: row.id,
    deviceLabel: parseDeviceLabel(row.userAgent),
    userAgent: row.userAgent,
    ipAddress: row.ipAddress,
    createdAt: row.createdAt,
    lastUsedAt: row.lastUsedAt,
    expiresAt: row.expiresAt,
    isCurrent: currentSessionId != null && row.id === currentSessionId,
  };
}

export async function listActiveUserSessions(
  userId: number,
  currentSessionId?: number | null,
  now: Date = new Date(),
): Promise<SessionItem[]> {
  const rows = await prisma.userSession.findMany({
    where: {
      userId,
      revokedAt: null,
      expiresAt: { gt: now },
    },
    orderBy: [{ lastUsedAt: "desc" }, { id: "desc" }],
    select: {
      id: true,
      userAgent: true,
      ipAddress: true,
      createdAt: true,
      lastUsedAt: true,
      expiresAt: true,
    },
  });

  return rows.map((row) => toSessionItem(row, currentSessionId));
}

export async function cleanupExpiredSessions(
  now: Date = new Date(),
): Promise<number> {
  const revokedCutoff = new Date(
    now.getTime() - REVOKED_RETENTION_DAYS * MS_PER_DAY,
  );
  const result = await prisma.userSession.deleteMany({
    where: {
      OR: [
        { expiresAt: { lt: now } },
        { revokedAt: { lt: revokedCutoff } },
      ],
    },
  });
  return result.count;
}
