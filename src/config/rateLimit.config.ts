import { detectTestEnvironment } from "./logger.config.ts";

export type TrustProxySetting = boolean | number | string;

export interface RateLimitRuleConfig {
  windowMs: number;
  limit: number;
}

export interface RateLimitConfig {
  enabled: boolean;
  trustProxy: TrustProxySetting;
  rules: {
    globalApi: RateLimitRuleConfig;
    authStrict: RateLimitRuleConfig;
    authIp: RateLimitRuleConfig;
    authRegister: RateLimitRuleConfig;
    authOtpRequest: RateLimitRuleConfig;
    authOtpVerify: RateLimitRuleConfig;
    authRefresh: RateLimitRuleConfig;
    logDashboard: RateLimitRuleConfig;
    heavyRead: RateLimitRuleConfig;
    writeAction: RateLimitRuleConfig;
    liveScoresheet: RateLimitRuleConfig;
  };
}

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw.trim(), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

/**
 * Parses Express `trust proxy` from env.
 *
 * Examples:
 * - unset / "false" / "0" -> false (local development without reverse proxy)
 * - "1" / "2"             -> numeric hop count (recommended behind Nginx/Cloudflare)
 * - "loopback" / CIDR     -> passed through as string
 * - "true"                -> boolean true (avoid in production; allows XFF spoofing)
 */
export function parseTrustProxy(raw?: string): TrustProxySetting {
  const trimmed = raw?.trim();
  if (!trimmed) return false;

  const lower = trimmed.toLowerCase();
  if (lower === "false" || lower === "0") return false;
  if (lower === "true") return true;

  if (/^\d+$/.test(trimmed)) {
    const hops = Number.parseInt(trimmed, 10);
    return hops > 0 ? hops : false;
  }

  return trimmed;
}

export function getRateLimitConfig(
  env: NodeJS.ProcessEnv = process.env,
): RateLimitConfig {
  const isTest = detectTestEnvironment(env);

  // Disabled automatically in test runs unless explicitly opted in via RATE_LIMIT_ENABLED=true.
  // Enabled by default outside tests unless explicitly disabled via RATE_LIMIT_ENABLED=false.
  const enabled = isTest
    ? env.RATE_LIMIT_ENABLED === "true"
    : env.RATE_LIMIT_ENABLED !== "false";

  return {
    enabled,
    trustProxy: parseTrustProxy(env.TRUST_PROXY),
    rules: {
      globalApi: {
        windowMs: parsePositiveInt(env.RATE_LIMIT_GLOBAL_WINDOW_MS, 60_000),
        limit: parsePositiveInt(env.RATE_LIMIT_GLOBAL_MAX, 250),
      },
      authStrict: {
        windowMs: parsePositiveInt(env.RATE_LIMIT_AUTH_WINDOW_MS, 15 * 60_000),
        limit: parsePositiveInt(env.RATE_LIMIT_AUTH_MAX, 10),
      },
      authIp: {
        windowMs: parsePositiveInt(
          env.RATE_LIMIT_AUTH_IP_WINDOW_MS,
          15 * 60_000,
        ),
        limit: parsePositiveInt(env.RATE_LIMIT_AUTH_IP_MAX, 40),
      },
      authRegister: {
        windowMs: parsePositiveInt(
          env.RATE_LIMIT_REGISTER_WINDOW_MS,
          15 * 60_000,
        ),
        limit: parsePositiveInt(env.RATE_LIMIT_REGISTER_MAX, 10),
      },
      authOtpRequest: {
        windowMs: parsePositiveInt(
          env.RATE_LIMIT_OTP_REQUEST_WINDOW_MS,
          15 * 60_000,
        ),
        limit: parsePositiveInt(env.RATE_LIMIT_OTP_REQUEST_MAX, 5),
      },
      authOtpVerify: {
        windowMs: parsePositiveInt(
          env.RATE_LIMIT_OTP_VERIFY_WINDOW_MS,
          15 * 60_000,
        ),
        limit: parsePositiveInt(env.RATE_LIMIT_OTP_VERIFY_MAX, 10),
      },
      authRefresh: {
        windowMs: parsePositiveInt(
          env.RATE_LIMIT_REFRESH_WINDOW_MS,
          15 * 60_000,
        ),
        limit: parsePositiveInt(env.RATE_LIMIT_REFRESH_MAX, 30),
      },
      logDashboard: {
        windowMs: parsePositiveInt(
          env.RATE_LIMIT_LOG_DASHBOARD_WINDOW_MS,
          15 * 60_000,
        ),
        limit: parsePositiveInt(env.RATE_LIMIT_LOG_DASHBOARD_MAX, 10),
      },
      heavyRead: {
        windowMs: parsePositiveInt(
          env.RATE_LIMIT_HEAVY_READ_WINDOW_MS,
          60_000,
        ),
        limit: parsePositiveInt(env.RATE_LIMIT_HEAVY_READ_MAX, 60),
      },
      writeAction: {
        windowMs: parsePositiveInt(env.RATE_LIMIT_WRITE_WINDOW_MS, 60_000),
        limit: parsePositiveInt(env.RATE_LIMIT_WRITE_MAX, 30),
      },
      liveScoresheet: {
        windowMs: parsePositiveInt(
          env.RATE_LIMIT_SCORESHEET_WINDOW_MS,
          60_000,
        ),
        limit: parsePositiveInt(env.RATE_LIMIT_SCORESHEET_MAX, 180),
      },
    },
  };
}

export const rateLimitConfig: RateLimitConfig = getRateLimitConfig();
