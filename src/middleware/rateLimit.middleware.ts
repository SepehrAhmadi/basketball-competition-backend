import type { Request, RequestHandler } from "express";
import {
  ipKeyGenerator,
  rateLimit,
  type Options,
  type Store,
} from "express-rate-limit";
import {
  rateLimitConfig,
  type RateLimitConfig,
  type RateLimitRuleConfig,
} from "../config/rateLimit.config.ts";
import { messages } from "../language/message.ts";
import { createModuleLogger } from "../logger/logger.ts";
import AppError from "../utils/appError.ts";
import { normalizeIdentifier } from "../utils/phone.util.ts";

const rateLimitLogger = createModuleLogger("rate-limit");

const expressRateLimitLogger: Options["logger"] = {
  error: (err, message) => {
    rateLimitLogger.error({ err }, message ?? "Rate limiter internal error");
  },
  warn: (err, message) => {
    rateLimitLogger.warn({ err }, message ?? "Rate limiter warning");
  },
};

export function getClientIpKey(req: Request): string {
  return ipKeyGenerator(req.ip ?? "");
}

/**
 * Prefers authenticated userId when available (mounted after verifyJWT / optionalJWT)
 * so multiple coaches/admins behind the same venue Wi-Fi NAT don't share one bucket.
 */
export function getUserOrIpKey(req: Request): string {
  if (typeof req.userId === "number" && Number.isFinite(req.userId)) {
    return `user:${req.userId}`;
  }
  return `ip:${getClientIpKey(req)}`;
}

/**
 * Combines normalized client IP + login identifier (phone/email) so a single user
 * mistyping their password at a shared venue Wi-Fi does not lock out teammates.
 */
export function getAuthIdentifierKey(req: Request): string {
  const ip = getClientIpKey(req);
  const body = req.body as Record<string, unknown> | undefined;
  const rawIdentifier = body?.identifier ?? body?.phone ?? body?.email;

  if (typeof rawIdentifier === "string") {
    const normalized = normalizeIdentifier(rawIdentifier)
      .toLowerCase()
      .slice(0, 120);
    if (normalized) {
      return `ip:${ip}:id:${normalized}`;
    }
  }

  return `ip:${ip}`;
}

export interface CreateRateLimiterOptions {
  identifier: string;
  rule: RateLimitRuleConfig;
  enabled?: boolean;
  keyGenerator?: (req: Request) => string;
  skipSuccessfulRequests?: boolean;
  skip?: (req: Request) => boolean;
  /**
   * Optional custom store factory (e.g. `rate-limit-redis` when scaling to
   * multiple instances). Omit to use the built-in MemoryStore.
   */
  store?: Store;
}

export function createRateLimiter(
  options: CreateRateLimiterOptions,
): RequestHandler {
  const enabled = options.enabled ?? rateLimitConfig.enabled;

  return rateLimit({
    windowMs: options.rule.windowMs,
    limit: options.rule.limit,
    identifier: options.identifier,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    skipSuccessfulRequests: options.skipSuccessfulRequests ?? false,
    keyGenerator: options.keyGenerator ?? ((req) => `ip:${getClientIpKey(req)}`),
    store: options.store,
    logger: expressRateLimitLogger,
    skip: (req) => {
      if (!enabled) return true;
      if (req.method === "OPTIONS") return true;
      return options.skip ? options.skip(req) : false;
    },
    handler: (_req, _res, next) => {
      next(new AppError(429, messages.error.common.tooManyRequests));
    },
  });
}

export interface RateLimiters {
  globalApiLimiter: RequestHandler;
  authStrictLimiter: RequestHandler;
  authIpLimiter: RequestHandler;
  authRegisterLimiter: RequestHandler;
  authOtpRequestLimiter: RequestHandler;
  authOtpVerifyLimiter: RequestHandler;
  authRefreshLimiter: RequestHandler;
  logDashboardLimiter: RequestHandler;
  heavyReadLimiter: RequestHandler;
  writeActionLimiter: RequestHandler;
  liveScoresheetLimiter: RequestHandler;
}

export function createRateLimiters(
  config: RateLimitConfig = rateLimitConfig,
): RateLimiters {
  const { enabled, rules } = config;

  return {
    // Baseline safety net across /api/v1 (static /uploads is mounted outside /api/v1)
    globalApiLimiter: createRateLimiter({
      identifier: "global-api",
      rule: rules.globalApi,
      enabled,
    }),

    // Per-account + IP brute-force protection for login endpoints
    authStrictLimiter: createRateLimiter({
      identifier: "auth-strict",
      rule: rules.authStrict,
      enabled,
      keyGenerator: getAuthIdentifierKey,
      skipSuccessfulRequests: true,
    }),

    // Companion IP cap to stop credential stuffing across many identifiers
    authIpLimiter: createRateLimiter({
      identifier: "auth-ip",
      rule: rules.authIp,
      enabled,
      skipSuccessfulRequests: true,
    }),

    // Account registration spam protection (counts both successes and failures)
    authRegisterLimiter: createRateLimiter({
      identifier: "auth-register",
      rule: rules.authRegister,
      enabled,
      skipSuccessfulRequests: false,
    }),

    // SMS OTP request throttling per IP + phone to prevent SMS bombing
    authOtpRequestLimiter: createRateLimiter({
      identifier: "auth-otp-request",
      rule: rules.authOtpRequest,
      enabled,
      keyGenerator: getAuthIdentifierKey,
      skipSuccessfulRequests: false,
    }),

    // OTP verify/login/reset brute-force guard per IP + phone
    authOtpVerifyLimiter: createRateLimiter({
      identifier: "auth-otp-verify",
      rule: rules.authOtpVerify,
      enabled,
      keyGenerator: getAuthIdentifierKey,
      skipSuccessfulRequests: true,
    }),

    // Moderate limit on refresh-token to tolerate multiple tabs while capping abuse
    authRefreshLimiter: createRateLimiter({
      identifier: "auth-refresh",
      rule: rules.authRefresh,
      enabled,
    }),

    // Brute-force guard on /dev/logs Basic Auth; valid 200 dashboard polling does not consume quota
    logDashboardLimiter: createRateLimiter({
      identifier: "log-dashboard",
      rule: rules.logDashboard,
      enabled,
      skipSuccessfulRequests: true,
    }),

    // Scraping / DB-load protection on /home, /reports, /directory
    heavyReadLimiter: createRateLimiter({
      identifier: "heavy-read",
      rule: rules.heavyRead,
      enabled,
      keyGenerator: getUserOrIpKey,
    }),

    // Disk / spam protection on file uploads and user-generated requests
    writeActionLimiter: createRateLimiter({
      identifier: "write-action",
      rule: rules.writeAction,
      enabled,
      keyGenerator: getUserOrIpKey,
    }),

    // High-burst per-user allowance for live basketball game scoresheet recording
    liveScoresheetLimiter: createRateLimiter({
      identifier: "live-scoresheet",
      rule: rules.liveScoresheet,
      enabled,
      keyGenerator: getUserOrIpKey,
    }),
  };
}

const defaultLimiters = createRateLimiters();

export const {
  globalApiLimiter,
  authStrictLimiter,
  authIpLimiter,
  authRegisterLimiter,
  authOtpRequestLimiter,
  authOtpVerifyLimiter,
  authRefreshLimiter,
  logDashboardLimiter,
  heavyReadLimiter,
  writeActionLimiter,
  liveScoresheetLimiter,
} = defaultLimiters;
