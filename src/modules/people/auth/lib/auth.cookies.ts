import type { CookieOptions } from "express";

export const REFRESH_COOKIE_NAME = "jwt";

const DEFAULT_REFRESH_TOKEN_TTL_DAYS = 7;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function getRefreshTokenTtlDays(
  env: NodeJS.ProcessEnv = process.env,
): number {
  const raw = env.REFRESH_TOKEN_TTL_DAYS?.trim();
  if (!raw || !/^\d+$/.test(raw)) {
    return DEFAULT_REFRESH_TOKEN_TTL_DAYS;
  }
  const parsed = Number.parseInt(raw, 10);
  return Number.isSafeInteger(parsed) && parsed > 0
    ? parsed
    : DEFAULT_REFRESH_TOKEN_TTL_DAYS;
}

export function getRefreshTokenTtlMs(
  env: NodeJS.ProcessEnv = process.env,
): number {
  return getRefreshTokenTtlDays(env) * MS_PER_DAY;
}

function getBaseRefreshCookieOptions(
  env: NodeJS.ProcessEnv = process.env,
): CookieOptions {
  const isProd = env.NODE_ENV === "production";
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? "none" : "lax",
    path: "/",
  };
}

export function getRefreshCookieOptions(
  env: NodeJS.ProcessEnv = process.env,
): CookieOptions {
  return {
    ...getBaseRefreshCookieOptions(env),
    maxAge: getRefreshTokenTtlMs(env),
  };
}

export function getClearRefreshCookieOptions(
  env: NodeJS.ProcessEnv = process.env,
): CookieOptions {
  return getBaseRefreshCookieOptions(env);
}
