import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import prisma from "../../../../config/db.config.ts";
import {
  getFixedSmsCode,
  getSmsProvider,
} from "../../../../infrastructure/sms/sms.factory.ts";
import type { SmsProviderName } from "../../../../infrastructure/sms/sms.types.ts";
import { messages } from "../../../../language/message.ts";
import type { OtpPurpose } from "../../../../prisma/generated/prisma/enums.ts";
import type { TransactionClient } from "../../../../shared/transaction.ts";
import AppError from "../../../../utils/appError.ts";
import { normalizeIpAddress } from "./auth.session.ts";

const DEFAULT_OTP_TTL_SECONDS = 60;
const DEFAULT_OTP_RESEND_COOLDOWN_SECONDS = 60;
const DEFAULT_OTP_MAX_ATTEMPTS = 5;
const DEFAULT_OTP_VERIFICATION_TOKEN_TTL_SECONDS = 600;
const OTP_RETENTION_MS = 24 * 60 * 60 * 1000;

export type VerifiableOtpPurpose = "REGISTER" | "RESET_PASSWORD";

export interface OtpVerificationTokenPayload {
  otpId: number;
  phone: string;
  purpose: VerifiableOtpPurpose;
  type: "otp_verification";
}

function parsePositiveIntEnv(
  raw: string | undefined,
  fallback: number,
): number {
  const trimmed = raw?.trim();
  if (!trimmed || !/^\d+$/.test(trimmed)) {
    return fallback;
  }
  const parsed = Number.parseInt(trimmed, 10);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : fallback;
}

export function getOtpTtlSeconds(
  env: NodeJS.ProcessEnv = process.env,
): number {
  return parsePositiveIntEnv(env.OTP_TTL_SECONDS, DEFAULT_OTP_TTL_SECONDS);
}

export function getOtpResendCooldownSeconds(
  env: NodeJS.ProcessEnv = process.env,
): number {
  return parsePositiveIntEnv(
    env.OTP_RESEND_COOLDOWN_SECONDS,
    DEFAULT_OTP_RESEND_COOLDOWN_SECONDS,
  );
}

export function getOtpMaxAttempts(
  env: NodeJS.ProcessEnv = process.env,
): number {
  return parsePositiveIntEnv(env.OTP_MAX_ATTEMPTS, DEFAULT_OTP_MAX_ATTEMPTS);
}

export function getOtpVerificationTokenTtlSeconds(
  env: NodeJS.ProcessEnv = process.env,
): number {
  return parsePositiveIntEnv(
    env.OTP_VERIFICATION_TOKEN_TTL_SECONDS,
    DEFAULT_OTP_VERIFICATION_TOKEN_TTL_SECONDS,
  );
}

export function generateOtpCode(
  providerName: SmsProviderName,
  env: NodeJS.ProcessEnv = process.env,
): string {
  if (providerName === "fixed") {
    return getFixedSmsCode(env);
  }
  return String(crypto.randomInt(100_000, 1_000_000));
}

function getOtpHmacSecret(): string {
  return process.env.REFRESH_TOKEN_SECRET || "dev-otp-hmac-secret";
}

export function hashOtpCode(
  phone: string,
  purpose: OtpPurpose,
  code: string,
): string {
  return crypto
    .createHmac("sha256", getOtpHmacSecret())
    .update(`${purpose}:${phone}:${code}`, "utf8")
    .digest("hex");
}

export function verifyOtpCodeHash(
  expectedHash: string,
  candidateHash: string,
): boolean {
  const expected = Buffer.from(expectedHash, "hex");
  const candidate = Buffer.from(candidateHash, "hex");
  if (expected.length === 0 || expected.length !== candidate.length) {
    return false;
  }
  return crypto.timingSafeEqual(expected, candidate);
}

export function signOtpVerificationToken(
  payload: { otpId: number; phone: string; purpose: VerifiableOtpPurpose },
  ttlSeconds: number = getOtpVerificationTokenTtlSeconds(),
): string {
  return jwt.sign(
    {
      otpId: payload.otpId,
      phone: payload.phone,
      purpose: payload.purpose,
      type: "otp_verification",
    } satisfies OtpVerificationTokenPayload,
    process.env.ACCESS_TOKEN_SECRET as string,
    { expiresIn: ttlSeconds },
  );
}

export function verifyOtpVerificationToken(
  token: string,
  expectedPurpose: VerifiableOtpPurpose,
): { otpId: number; phone: string; purpose: VerifiableOtpPurpose } {
  try {
    const decoded = jwt.verify(
      token,
      process.env.ACCESS_TOKEN_SECRET as string,
    ) as Partial<OtpVerificationTokenPayload>;

    if (
      decoded.type !== "otp_verification" ||
      decoded.purpose !== expectedPurpose ||
      typeof decoded.otpId !== "number" ||
      !Number.isInteger(decoded.otpId) ||
      decoded.otpId <= 0 ||
      typeof decoded.phone !== "string" ||
      !decoded.phone
    ) {
      throw new AppError(400, messages.error.auth.otpVerificationTokenInvalid);
    }

    return {
      otpId: decoded.otpId,
      phone: decoded.phone,
      purpose: decoded.purpose,
    };
  } catch (err) {
    if (err instanceof AppError) {
      throw err;
    }
    throw new AppError(400, messages.error.auth.otpVerificationTokenInvalid);
  }
}

export async function issueOtpCode(input: {
  phone: string;
  purpose: OtpPurpose;
  ipAddress?: string | null;
  now?: Date;
}): Promise<{ expiresInSeconds: number; resendAvailableInSeconds: number }> {
  const now = input.now ?? new Date();
  const ttlSeconds = getOtpTtlSeconds();
  const cooldownSeconds = getOtpResendCooldownSeconds();
  const maxAttempts = getOtpMaxAttempts();

  const latest = await prisma.otpCode.findFirst({
    where: {
      phone: input.phone,
      purpose: input.purpose,
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: {
      id: true,
      createdAt: true,
      verifiedAt: true,
      consumedAt: true,
    },
  });

  const wasLegitimatelyConsumed =
    latest?.verifiedAt !== null && latest?.consumedAt !== null;

  if (
    latest &&
    !wasLegitimatelyConsumed &&
    now.getTime() - latest.createdAt.getTime() < cooldownSeconds * 1000
  ) {
    throw new AppError(429, messages.error.auth.otpCooldownActive);
  }

  const provider = getSmsProvider();
  const code = generateOtpCode(provider.name);
  const codeHash = hashOtpCode(input.phone, input.purpose, code);
  const expiresAt = new Date(now.getTime() + ttlSeconds * 1000);
  const ipAddress = normalizeIpAddress(input.ipAddress);

  const created = await prisma.$transaction(async (tx) => {
    await tx.otpCode.updateMany({
      where: {
        phone: input.phone,
        purpose: input.purpose,
        consumedAt: null,
      },
      data: { consumedAt: now },
    });

    return tx.otpCode.create({
      data: {
        phone: input.phone,
        purpose: input.purpose,
        codeHash,
        maxAttempts,
        expiresAt,
        ipAddress,
        createdAt: now,
      },
      select: { id: true },
    });
  });

  try {
    await provider.sendOtp({
      phone: input.phone,
      code,
      purpose: input.purpose,
      expiresInSeconds: ttlSeconds,
    });
  } catch (err) {
    // Delete the failed row so SMS gateway outages do not lock the user in cooldown.
    await prisma.otpCode.delete({
      where: { id: created.id },
    });
    throw err;
  }

  return {
    expiresInSeconds: ttlSeconds,
    resendAvailableInSeconds: cooldownSeconds,
  };
}

export async function validateAndMatchOtp(input: {
  phone: string;
  purpose: OtpPurpose;
  code: string;
  consumeImmediately: false;
  now?: Date;
}): Promise<{ otpVerificationToken: string; expiresInSeconds: number }>;
export async function validateAndMatchOtp(input: {
  phone: string;
  purpose: OtpPurpose;
  code: string;
  consumeImmediately: true;
  now?: Date;
}): Promise<{ otpId: number }>;
export async function validateAndMatchOtp(input: {
  phone: string;
  purpose: OtpPurpose;
  code: string;
  consumeImmediately: boolean;
  now?: Date;
}): Promise<
  | { otpId: number }
  | { otpVerificationToken: string; expiresInSeconds: number }
> {
  const now = input.now ?? new Date();

  const otp = await prisma.otpCode.findFirst({
    where: {
      phone: input.phone,
      purpose: input.purpose,
      consumedAt: null,
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });

  if (!otp) {
    throw new AppError(400, messages.error.auth.otpInvalid);
  }

  if (otp.expiresAt <= now) {
    throw new AppError(400, messages.error.auth.otpExpired);
  }

  if (otp.attempts >= otp.maxAttempts) {
    await prisma.otpCode.update({
      where: { id: otp.id },
      data: { consumedAt: now },
    });
    throw new AppError(429, messages.error.auth.otpTooManyAttempts);
  }

  const candidateHash = hashOtpCode(input.phone, input.purpose, input.code);
  const matched = verifyOtpCodeHash(otp.codeHash, candidateHash);

  if (!matched) {
    const updated = await prisma.otpCode.update({
      where: { id: otp.id },
      data: { attempts: { increment: 1 } },
      select: { attempts: true, maxAttempts: true },
    });

    if (updated.attempts >= updated.maxAttempts) {
      await prisma.otpCode.update({
        where: { id: otp.id },
        data: { consumedAt: now },
      });
      throw new AppError(429, messages.error.auth.otpTooManyAttempts);
    }

    throw new AppError(400, messages.error.auth.otpInvalid);
  }

  if (input.consumeImmediately) {
    const consumed = await prisma.otpCode.updateMany({
      where: {
        id: otp.id,
        consumedAt: null,
        expiresAt: { gt: now },
      },
      data: {
        verifiedAt: now,
        consumedAt: now,
      },
    });

    if (consumed.count !== 1) {
      throw new AppError(400, messages.error.auth.otpExpired);
    }

    return { otpId: otp.id };
  }

  await prisma.otpCode.updateMany({
    where: {
      id: otp.id,
      consumedAt: null,
      expiresAt: { gt: now },
    },
    data: { verifiedAt: now },
  });

  const verificationPurpose = input.purpose as VerifiableOtpPurpose;
  const expiresInSeconds = getOtpVerificationTokenTtlSeconds();
  const otpVerificationToken = signOtpVerificationToken(
    {
      otpId: otp.id,
      phone: input.phone,
      purpose: verificationPurpose,
    },
    expiresInSeconds,
  );

  return { otpVerificationToken, expiresInSeconds };
}

export async function consumeVerifiedOtpToken(input: {
  token: string;
  expectedPurpose: VerifiableOtpPurpose;
  expectedPhone?: string;
  tx: TransactionClient;
  now?: Date;
}): Promise<{ phone: string; otpId: number }> {
  const now = input.now ?? new Date();
  const payload = verifyOtpVerificationToken(
    input.token,
    input.expectedPurpose,
  );

  if (input.expectedPhone && payload.phone !== input.expectedPhone) {
    throw new AppError(400, messages.error.auth.otpVerificationTokenInvalid);
  }

  const consumed = await input.tx.otpCode.updateMany({
    where: {
      id: payload.otpId,
      phone: payload.phone,
      purpose: input.expectedPurpose,
      verifiedAt: { not: null },
      consumedAt: null,
    },
    data: { consumedAt: now },
  });

  if (consumed.count !== 1) {
    throw new AppError(400, messages.error.auth.otpVerificationTokenInvalid);
  }

  return { phone: payload.phone, otpId: payload.otpId };
}

export async function cleanupExpiredOtpCodes(
  now: Date = new Date(),
): Promise<number> {
  const cutoff = new Date(now.getTime() - OTP_RETENTION_MS);
  const result = await prisma.otpCode.deleteMany({
    where: {
      OR: [{ expiresAt: { lt: cutoff } }, { consumedAt: { lt: cutoff } }],
    },
  });
  return result.count;
}
