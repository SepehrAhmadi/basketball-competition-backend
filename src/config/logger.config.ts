import path from "node:path";
import { fileURLToPath } from "node:url";

export type PinoLogLevel =
  | "fatal"
  | "error"
  | "warn"
  | "info"
  | "debug"
  | "trace"
  | "silent";

const VALID_PINO_LEVELS: ReadonlySet<string> = new Set([
  "fatal",
  "error",
  "warn",
  "info",
  "debug",
  "trace",
  "silent",
]);

const LEGACY_LEVEL_MAP: Readonly<Record<string, PinoLogLevel>> = {
  http: "info",
  verbose: "debug",
  silly: "trace",
};

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const DEFAULT_LOG_DIR = path.resolve(__dirname, "..", "..", "logs");

export const LOG_REDACT_PATHS: string[] = [
  "req.headers.authorization",
  "req.headers.cookie",
  'res.headers["set-cookie"]',
  "*.password",
  "*.newPassword",
  "*.oldPassword",
  "*.confirmPassword",
  "*.refreshToken",
  "*.accessToken",
  "*.token",
  "password",
  "refreshToken",
  "accessToken",
  "token",
];

export interface LoggerDashboardConfig {
  enabled: boolean;
  user: string;
  pass: string;
}

export interface LoggerConfig {
  level: PinoLogLevel;
  dir: string;
  toFile: boolean;
  maxSize: string;
  appRetentionDays: number;
  errorRetentionDays: number;
  isProduction: boolean;
  isTest: boolean;
  dashboard: LoggerDashboardConfig;
}

export function detectTestEnvironment(
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  return (
    env.NODE_ENV === "test" ||
    Boolean(env.NODE_TEST_CONTEXT) ||
    process.argv.includes("--test") ||
    process.execArgv.includes("--test")
  );
}

export function normalizeLogLevel(
  raw?: string,
  isProduction = process.env.NODE_ENV === "production",
): PinoLogLevel {
  const normalized = raw?.trim().toLowerCase();
  if (normalized) {
    if (VALID_PINO_LEVELS.has(normalized)) {
      return normalized as PinoLogLevel;
    }
    const mapped = LEGACY_LEVEL_MAP[normalized];
    if (mapped) {
      return mapped;
    }
  }
  return isProduction ? "info" : "debug";
}

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export function getLoggerConfig(
  env: NodeJS.ProcessEnv = process.env,
): LoggerConfig {
  const isProduction = env.NODE_ENV === "production";
  const isTest = detectTestEnvironment(env);

  return {
    level: normalizeLogLevel(env.LOG_LEVEL, isProduction),
    dir: env.LOG_DIR?.trim() ? path.resolve(env.LOG_DIR.trim()) : DEFAULT_LOG_DIR,
    toFile: !isTest && env.LOG_TO_FILE !== "false",
    maxSize: env.LOG_MAX_SIZE?.trim() || "20m",
    appRetentionDays: parsePositiveInt(env.LOG_APP_RETENTION_DAYS, 14),
    errorRetentionDays: parsePositiveInt(env.LOG_ERROR_RETENTION_DAYS, 30),
    isProduction,
    isTest,
    dashboard: {
      enabled: env.LOG_DASHBOARD_ENABLED === "true",
      user: env.LOG_DASHBOARD_USER ?? "",
      pass: env.LOG_DASHBOARD_PASS ?? "",
    },
  };
}

export const loggerConfig: LoggerConfig = getLoggerConfig();
