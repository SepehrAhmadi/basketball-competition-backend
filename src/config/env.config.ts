import { z } from "zod";
import { detectTestEnvironment } from "./logger.config.ts";

const VALID_LOG_LEVELS = new Set([
  "fatal",
  "error",
  "warn",
  "info",
  "debug",
  "trace",
  "silent",
  "http",
  "verbose",
  "silly",
]);

const optionalBooleanString = z
  .string()
  .optional()
  .refine(
    (val) => {
      const trimmed = val?.trim().toLowerCase();
      return !trimmed || trimmed === "true" || trimmed === "false";
    },
    { message: 'Must be "true" or "false"' },
  );

const optionalPositiveIntString = z
  .string()
  .optional()
  .refine(
    (val) => {
      const trimmed = val?.trim();
      if (!trimmed) return true;
      if (!/^\d+$/.test(trimmed)) return false;
      const num = Number.parseInt(trimmed, 10);
      return Number.isSafeInteger(num) && num > 0;
    },
    { message: "Must be a positive integer" },
  );

const portString = z
  .string({ required_error: "DATABASE_PORT is required" })
  .trim()
  .min(1, "DATABASE_PORT is required")
  .refine(
    (val) => {
      if (!/^\d+$/.test(val)) return false;
      const num = Number.parseInt(val, 10);
      return num >= 1 && num <= 65535;
    },
    { message: "Must be a valid port number (1-65535)" },
  );

export const envSchema = z
  .object({
    NODE_ENV: z
      .enum(["develop", "development", "production", "test"])
      .optional()
      .default("develop"),

    PORT: z
      .string()
      .optional()
      .refine(
        (val) => {
          const trimmed = val?.trim();
          if (!trimmed) return true;
          if (!/^\d+$/.test(trimmed)) return false;
          const num = Number.parseInt(trimmed, 10);
          return num >= 1 && num <= 65535;
        },
        { message: "Must be a valid port number (1-65535)" },
      ),

    BASE_URL: z
      .string({ required_error: "BASE_URL is required" })
      .trim()
      .min(1, "BASE_URL is required")
      .url("BASE_URL must be a valid URL (e.g. http://localhost:8081)")
      .refine(
        (val) => val.startsWith("http://") || val.startsWith("https://"),
        { message: "BASE_URL must start with http:// or https://" },
      ),

    DATABASE_HOST: z
      .string({ required_error: "DATABASE_HOST is required" })
      .trim()
      .min(1, "DATABASE_HOST is required"),
    DATABASE_PORT: portString,
    DATABASE_USER: z
      .string({ required_error: "DATABASE_USER is required" })
      .trim()
      .min(1, "DATABASE_USER is required"),
    DATABASE_PASSWORD: z.string().optional(),
    DATABASE_NAME: z
      .string({ required_error: "DATABASE_NAME is required" })
      .trim()
      .min(1, "DATABASE_NAME is required"),

    ACCESS_TOKEN_SECRET: z
      .string({ required_error: "ACCESS_TOKEN_SECRET is required" })
      .trim()
      .min(1, "ACCESS_TOKEN_SECRET is required"),
    REFRESH_TOKEN_SECRET: z
      .string({ required_error: "REFRESH_TOKEN_SECRET is required" })
      .trim()
      .min(1, "REFRESH_TOKEN_SECRET is required"),
    REFRESH_TOKEN_TTL_DAYS: optionalPositiveIntString,
    MAX_ACTIVE_SESSIONS_PER_USER: optionalPositiveIntString,

    SMS_PROVIDER: z
      .enum(["console", "fixed", "sms"])
      .optional()
      .default("console"),
    SMS_FIXED_CODE: z.string().optional(),
    SMS_API_KEY: z.string().optional(),
    SMS_API_URL: z.string().optional(),
    SMS_OTP_TEMPLATE: z.string().optional(),

    OTP_TTL_SECONDS: optionalPositiveIntString,
    OTP_RESEND_COOLDOWN_SECONDS: optionalPositiveIntString,
    OTP_MAX_ATTEMPTS: optionalPositiveIntString,
    OTP_VERIFICATION_TOKEN_TTL_SECONDS: optionalPositiveIntString,

    LOG_LEVEL: z
      .string()
      .optional()
      .refine(
        (val) => {
          const trimmed = val?.trim().toLowerCase();
          return !trimmed || VALID_LOG_LEVELS.has(trimmed);
        },
        {
          message:
            "Must be one of: fatal, error, warn, info, debug, trace, silent",
        },
      ),
    LOG_DIR: z.string().optional(),
    LOG_TO_FILE: optionalBooleanString,
    LOG_MAX_SIZE: z.string().optional(),
    LOG_APP_RETENTION_DAYS: optionalPositiveIntString,
    LOG_ERROR_RETENTION_DAYS: optionalPositiveIntString,

    LOG_DASHBOARD_ENABLED: optionalBooleanString,
    LOG_DASHBOARD_USER: z.string().optional(),
    LOG_DASHBOARD_PASS: z.string().optional(),

    TRUST_PROXY: z.string().optional(),
    JOBS_ENABLED: optionalBooleanString,
    RATE_LIMIT_ENABLED: optionalBooleanString,
    RATE_LIMIT_GLOBAL_WINDOW_MS: optionalPositiveIntString,
    RATE_LIMIT_GLOBAL_MAX: optionalPositiveIntString,
    RATE_LIMIT_AUTH_WINDOW_MS: optionalPositiveIntString,
    RATE_LIMIT_AUTH_MAX: optionalPositiveIntString,
    RATE_LIMIT_AUTH_IP_WINDOW_MS: optionalPositiveIntString,
    RATE_LIMIT_AUTH_IP_MAX: optionalPositiveIntString,
    RATE_LIMIT_REGISTER_WINDOW_MS: optionalPositiveIntString,
    RATE_LIMIT_REGISTER_MAX: optionalPositiveIntString,
    RATE_LIMIT_OTP_REQUEST_WINDOW_MS: optionalPositiveIntString,
    RATE_LIMIT_OTP_REQUEST_MAX: optionalPositiveIntString,
    RATE_LIMIT_OTP_VERIFY_WINDOW_MS: optionalPositiveIntString,
    RATE_LIMIT_OTP_VERIFY_MAX: optionalPositiveIntString,
    RATE_LIMIT_REFRESH_WINDOW_MS: optionalPositiveIntString,
    RATE_LIMIT_REFRESH_MAX: optionalPositiveIntString,
    RATE_LIMIT_LOG_DASHBOARD_WINDOW_MS: optionalPositiveIntString,
    RATE_LIMIT_LOG_DASHBOARD_MAX: optionalPositiveIntString,
    RATE_LIMIT_HEAVY_READ_WINDOW_MS: optionalPositiveIntString,
    RATE_LIMIT_HEAVY_READ_MAX: optionalPositiveIntString,
    RATE_LIMIT_WRITE_WINDOW_MS: optionalPositiveIntString,
    RATE_LIMIT_WRITE_MAX: optionalPositiveIntString,
    RATE_LIMIT_SCORESHEET_WINDOW_MS: optionalPositiveIntString,
    RATE_LIMIT_SCORESHEET_MAX: optionalPositiveIntString,
  })
  .superRefine((data, ctx) => {
    const isProduction = data.NODE_ENV === "production";

    if (data.ACCESS_TOKEN_SECRET === data.REFRESH_TOKEN_SECRET) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["REFRESH_TOKEN_SECRET"],
        message: "REFRESH_TOKEN_SECRET must differ from ACCESS_TOKEN_SECRET",
      });
    }

    if (isProduction) {
      if (!data.DATABASE_PASSWORD || data.DATABASE_PASSWORD.trim().length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["DATABASE_PASSWORD"],
          message: "DATABASE_PASSWORD is required in production",
        });
      }

      if (data.ACCESS_TOKEN_SECRET.length < 32) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["ACCESS_TOKEN_SECRET"],
          message: "ACCESS_TOKEN_SECRET must be at least 32 characters in production",
        });
      }

      if (data.REFRESH_TOKEN_SECRET.length < 32) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["REFRESH_TOKEN_SECRET"],
          message: "REFRESH_TOKEN_SECRET must be at least 32 characters in production",
        });
      }

      if (data.TRUST_PROXY?.trim().toLowerCase() === "true") {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["TRUST_PROXY"],
          message:
            'TRUST_PROXY must not be "true" in production (use a numeric hop count like "1" instead)',
        });
      }

      if (data.SMS_PROVIDER === "fixed") {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["SMS_PROVIDER"],
          message: 'SMS_PROVIDER="fixed" is forbidden in production',
        });
      }
    }

    if (data.SMS_PROVIDER === "fixed") {
      const fixedCode = data.SMS_FIXED_CODE?.trim() || "123456";
      if (!/^\d{6}$/.test(fixedCode)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["SMS_FIXED_CODE"],
          message: "SMS_FIXED_CODE must be exactly 6 digits",
        });
      }
    }

    if (data.SMS_PROVIDER === "sms") {
      if (!data.SMS_API_KEY?.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["SMS_API_KEY"],
          message: "SMS_API_KEY is required when SMS_PROVIDER=sms",
        });
      }
      const apiUrl = data.SMS_API_URL?.trim() ?? "";
      if (
        !apiUrl ||
        (!apiUrl.startsWith("http://") && !apiUrl.startsWith("https://"))
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["SMS_API_URL"],
          message:
            "SMS_API_URL must be a valid http:// or https:// URL when SMS_PROVIDER=sms",
        });
      }
    }

    if (data.LOG_DASHBOARD_ENABLED?.trim().toLowerCase() === "true") {
      if (!data.LOG_DASHBOARD_USER?.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["LOG_DASHBOARD_USER"],
          message:
            "LOG_DASHBOARD_USER is required when LOG_DASHBOARD_ENABLED=true",
        });
      }
      if (!data.LOG_DASHBOARD_PASS?.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["LOG_DASHBOARD_PASS"],
          message:
            "LOG_DASHBOARD_PASS is required when LOG_DASHBOARD_ENABLED=true",
        });
      }
    }
  });

export type ValidatedEnv = z.infer<typeof envSchema>;

export function validateEnv(
  rawEnv: NodeJS.ProcessEnv = process.env,
): ValidatedEnv {
  const result = envSchema.safeParse(rawEnv);

  if (!result.success) {
    const details = result.error.issues
      .map((issue) => {
        const key = issue.path.length > 0 ? issue.path.join(".") : "ENV";
        return `  - ${key}: ${issue.message}`;
      })
      .join("\n");

    console.error(
      `\n[ENV VALIDATION ERROR] Invalid or missing environment variables:\n${details}\n`,
    );
    process.exit(1);
  }

  return result.data;
}

if (!detectTestEnvironment()) {
  validateEnv();
}
