import fs from "node:fs";
import path from "node:path";
import pino, {
  type DestinationStream,
  type Logger,
  type LoggerOptions,
  type TransportTargetOptions,
} from "pino";
import {
  getLoggerConfig,
  LOG_REDACT_PATHS,
  type LoggerConfig,
} from "../config/logger.config.ts";

export function createLogger(
  overrides: Partial<LoggerConfig> = {},
  destination?: DestinationStream,
): Logger {
  const resolved: LoggerConfig = {
    ...getLoggerConfig(),
    ...overrides,
  };

  const options: LoggerOptions = {
    level: resolved.level,
    redact: {
      paths: LOG_REDACT_PATHS,
      censor: "[REDACTED]",
    },
    timestamp: pino.stdTimeFunctions.isoTime,
    serializers: {
      err: pino.stdSerializers.err,
    },
    base: {
      env: process.env.NODE_ENV || "develop",
    },
  };

  if (destination) {
    return pino(options, destination);
  }

  if (resolved.isTest) {
    return pino({
      ...options,
      level: "silent",
    });
  }

  const targets: TransportTargetOptions[] = [];

  if (resolved.isProduction) {
    targets.push({
      target: "pino/file",
      level: resolved.level,
      options: { destination: 1 },
    });
  } else {
    targets.push({
      target: "pino-pretty",
      level: resolved.level,
      options: {
        colorize: true,
        translateTime: "SYS:yyyy-mm-dd HH:MM:ss.l",
        ignore: "pid,hostname",
      },
    });
  }

  if (resolved.toFile) {
    fs.mkdirSync(resolved.dir, { recursive: true });

    targets.push(
      {
        target: "pino-roll",
        level: resolved.level,
        options: {
          file: path.join(resolved.dir, "app"),
          extension: ".log",
          frequency: "daily",
          size: resolved.maxSize,
          dateFormat: "yyyy-MM-dd",
          mkdir: true,
          limit: {
            count: resolved.appRetentionDays,
            removeOtherLogFiles: true,
          },
        },
      },
      {
        target: "pino-roll",
        level: "error",
        options: {
          file: path.join(resolved.dir, "error"),
          extension: ".log",
          frequency: "daily",
          size: resolved.maxSize,
          dateFormat: "yyyy-MM-dd",
          mkdir: true,
          limit: {
            count: resolved.errorRetentionDays,
            removeOtherLogFiles: true,
          },
        },
      },
    );
  }

  return pino(options, pino.transport({ targets }));
}

const logger: Logger = createLogger();

export function createModuleLogger(moduleName: string): Logger {
  return logger.child({ module: moduleName });
}

export default logger;
