import fs from "node:fs";
import path from "node:path";
import { getLoggerConfig } from "../../config/logger.config.ts";
import AppError from "../../utils/appError.ts";

export type LogLevelName =
  | "fatal"
  | "error"
  | "warn"
  | "info"
  | "debug"
  | "trace"
  | "unknown";

export type LogFileCategory = "error" | "app" | "other";

export interface LogFileInfo {
  name: string;
  category: LogFileCategory;
  sizeBytes: number;
  modifiedAt: string;
}

export interface LogErrorInfo {
  type: string | null;
  message: string | null;
  stack: string | null;
}

export interface LogEntry {
  id: number;
  time: string | null;
  level: LogLevelName;
  levelNum: number | null;
  module: string | null;
  msg: string;
  requestId: string | null;
  userId: number | string | null;
  method: string | null;
  url: string | null;
  statusCode: number | null;
  responseTime: number | null;
  err: LogErrorInfo | null;
  raw: Record<string, unknown>;
}

export interface LogSummaryCounts {
  total: number;
  fatal: number;
  error: number;
  warn: number;
  info: number;
  debug: number;
  trace: number;
}

export interface ReadLogEntriesInput {
  logDir?: string;
  file: string;
  level?: string;
  q?: string;
  requestId?: string;
  userId?: string;
  module?: string;
  page?: number;
  limit?: number;
}

export interface ReadLogEntriesResult {
  file: string;
  truncated: boolean;
  summary: LogSummaryCounts;
  totalFiltered: number;
  page: number;
  limit: number;
  totalPages: number;
  items: LogEntry[];
}

const VALID_LOG_FILE_NAME = /^[a-zA-Z0-9._-]+\.log$/;
const MAX_READ_BYTES = 10 * 1024 * 1024; // 10 MB cap per request

const PINO_LEVEL_MAP: Readonly<Record<number, LogLevelName>> = {
  60: "fatal",
  50: "error",
  40: "warn",
  30: "info",
  20: "debug",
  10: "trace",
};

const VALID_LEVEL_NAMES: ReadonlySet<string> = new Set([
  "fatal",
  "error",
  "warn",
  "info",
  "debug",
  "trace",
]);

export function validateLogFileName(fileName: string): string {
  const trimmed = fileName.trim();
  if (!trimmed || trimmed.includes("..") || !VALID_LOG_FILE_NAME.test(trimmed)) {
    throw new AppError(400, "Invalid log file name");
  }
  return trimmed;
}

export function resolveSafeLogPath(
  fileName: string,
  logDir: string = getLoggerConfig().dir,
): string {
  const safeName = validateLogFileName(fileName);
  const root = path.resolve(logDir);
  const resolved = path.resolve(root, safeName);
  const rel = path.relative(root, resolved);
  if (rel !== safeName || rel.startsWith("..") || path.isAbsolute(rel)) {
    throw new AppError(400, "Invalid log file path");
  }
  return resolved;
}

function classifyLogFile(name: string): LogFileCategory {
  if (name.startsWith("error")) return "error";
  if (name.startsWith("app")) return "app";
  return "other";
}

export async function listLogFiles(
  logDir: string = getLoggerConfig().dir,
): Promise<LogFileInfo[]> {
  let entries: fs.Dirent[];
  try {
    entries = await fs.promises.readdir(logDir, { withFileTypes: true });
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") {
      return [];
    }
    throw err;
  }

  const files: LogFileInfo[] = [];
  for (const entry of entries) {
    if (!entry.isFile() || !VALID_LOG_FILE_NAME.test(entry.name)) continue;
    const fullPath = path.join(logDir, entry.name);
    try {
      const stat = await fs.promises.stat(fullPath);
      files.push({
        name: entry.name,
        category: classifyLogFile(entry.name),
        sizeBytes: stat.size,
        modifiedAt: stat.mtime.toISOString(),
      });
    } catch {
      // Skip files that disappeared mid-rotation
    }
  }

  files.sort((a, b) => {
    const timeDiff =
      new Date(b.modifiedAt).getTime() - new Date(a.modifiedAt).getTime();
    if (timeDiff !== 0) return timeDiff;
    return b.name.localeCompare(a.name);
  });

  return files;
}

export function normalizePinoLevel(level: unknown): LogLevelName {
  if (typeof level === "number" && level in PINO_LEVEL_MAP) {
    return PINO_LEVEL_MAP[level];
  }
  if (typeof level === "string") {
    const lower = level.trim().toLowerCase();
    if (VALID_LEVEL_NAMES.has(lower)) {
      return lower as LogLevelName;
    }
    const asNum = Number(lower);
    if (Number.isFinite(asNum) && asNum in PINO_LEVEL_MAP) {
      return PINO_LEVEL_MAP[asNum];
    }
  }
  return "unknown";
}

function asNullableString(value: unknown): string | null {
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed ? trimmed : null;
  }
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  return null;
}

function asNullableNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function extractErrorInfo(errValue: unknown): LogErrorInfo | null {
  if (!errValue || typeof errValue !== "object") return null;
  const obj = errValue as Record<string, unknown>;
  const type = asNullableString(obj.type ?? obj.name);
  const message = asNullableString(obj.message);
  const stack = typeof obj.stack === "string" ? obj.stack : null;
  if (!type && !message && !stack) return null;
  return { type, message, stack };
}

export function parseLogLine(line: string, lineNumber: number): LogEntry {
  try {
    const parsed = JSON.parse(line) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("Log line is not a JSON object");
    }

    const reqObj =
      parsed.req && typeof parsed.req === "object"
        ? (parsed.req as Record<string, unknown>)
        : null;
    const resObj =
      parsed.res && typeof parsed.res === "object"
        ? (parsed.res as Record<string, unknown>)
        : null;

    const levelNum = asNullableNumber(parsed.level);
    const level = normalizePinoLevel(parsed.level);

    const userIdRaw = parsed.userId;
    const userId =
      typeof userIdRaw === "number" || typeof userIdRaw === "string"
        ? userIdRaw
        : null;

    const time =
      typeof parsed.time === "string"
        ? parsed.time
        : typeof parsed.time === "number"
          ? new Date(parsed.time).toISOString()
          : null;

    return {
      id: lineNumber,
      time,
      level,
      levelNum,
      module: asNullableString(parsed.module),
      msg: typeof parsed.msg === "string" ? parsed.msg : "",
      requestId: asNullableString(parsed.requestId ?? parsed.reqId),
      userId,
      method: asNullableString(parsed.method ?? reqObj?.method),
      url: asNullableString(parsed.url ?? reqObj?.url),
      statusCode: asNullableNumber(parsed.statusCode ?? resObj?.statusCode),
      responseTime: asNullableNumber(parsed.responseTime),
      err: extractErrorInfo(parsed.err),
      raw: parsed,
    };
  } catch {
    return {
      id: lineNumber,
      time: null,
      level: "unknown",
      levelNum: null,
      module: null,
      msg: line,
      requestId: null,
      userId: null,
      method: null,
      url: null,
      statusCode: null,
      responseTime: null,
      err: null,
      raw: { rawLine: line },
    };
  }
}

export async function readLogEntries(
  input: ReadLogEntriesInput,
): Promise<ReadLogEntriesResult> {
  const logDir = input.logDir ?? getLoggerConfig().dir;
  const safeName = validateLogFileName(input.file);
  const filePath = resolveSafeLogPath(safeName, logDir);

  let handle: fs.promises.FileHandle;
  try {
    handle = await fs.promises.open(filePath, "r");
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") {
      throw new AppError(404, "Log file not found");
    }
    throw err;
  }

  let content = "";
  let truncated = false;
  try {
    const stat = await handle.stat();
    if (stat.size > 0) {
      const bytesToRead = Math.min(stat.size, MAX_READ_BYTES);
      const startOffset = Math.max(0, stat.size - bytesToRead);
      truncated = startOffset > 0;
      const buffer = Buffer.allocUnsafe(bytesToRead);
      const { bytesRead } = await handle.read(buffer, 0, bytesToRead, startOffset);
      content = buffer.subarray(0, bytesRead).toString("utf8");
    }
  } finally {
    await handle.close();
  }

  const lines = content.split(/\r?\n/);
  if (truncated && lines.length > 0) {
    lines.shift();
  }

  const parsedEntries: LogEntry[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]?.trim();
    if (!line) continue;
    parsedEntries.push(parseLogLine(line, i + 1));
  }

  const summary: LogSummaryCounts = {
    total: parsedEntries.length,
    fatal: 0,
    error: 0,
    warn: 0,
    info: 0,
    debug: 0,
    trace: 0,
  };

  for (const entry of parsedEntries) {
    if (entry.level !== "unknown") {
      summary[entry.level] += 1;
    }
  }

  const levelFilter = input.level?.trim().toLowerCase();
  const qFilter = input.q?.trim().toLowerCase();
  const reqIdFilter = input.requestId?.trim().toLowerCase();
  const userIdFilter = input.userId?.trim();
  const moduleFilter = input.module?.trim().toLowerCase();

  const filtered = parsedEntries.filter((entry) => {
    if (levelFilter && levelFilter !== "all" && entry.level !== levelFilter) {
      return false;
    }
    if (
      reqIdFilter &&
      !(entry.requestId?.toLowerCase().includes(reqIdFilter) ?? false)
    ) {
      return false;
    }
    if (userIdFilter && String(entry.userId ?? "") !== userIdFilter) {
      return false;
    }
    if (
      moduleFilter &&
      !(entry.module?.toLowerCase().includes(moduleFilter) ?? false)
    ) {
      return false;
    }
    if (qFilter) {
      const haystack = [
        entry.msg,
        entry.url ?? "",
        entry.method ?? "",
        entry.requestId ?? "",
        entry.module ?? "",
        entry.err?.type ?? "",
        entry.err?.message ?? "",
        entry.err?.stack ?? "",
      ]
        .join("\n")
        .toLowerCase();
      if (!haystack.includes(qFilter)) {
        return false;
      }
    }
    return true;
  });

  // Newest entries first
  filtered.reverse();

  const rawLimit = Number.isFinite(input.limit) ? Number(input.limit) : 50;
  const limit = Math.min(200, Math.max(1, Math.trunc(rawLimit)));
  const totalFiltered = filtered.length;
  const totalPages = Math.max(1, Math.ceil(totalFiltered / limit));
  const rawPage = Number.isFinite(input.page) ? Number(input.page) : 1;
  const page = Math.min(totalPages, Math.max(1, Math.trunc(rawPage)));
  const start = (page - 1) * limit;
  const items = filtered.slice(start, start + limit);

  return {
    file: safeName,
    truncated,
    summary,
    totalFiltered,
    page,
    limit,
    totalPages,
    items,
  };
}
