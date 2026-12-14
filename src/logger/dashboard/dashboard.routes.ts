import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Router, type RequestHandler } from "express";
import { getLoggerConfig } from "../../config/logger.config.ts";
import defaultLogDashboardAuth from "../../middleware/logDashboardAuth.middleware.ts";
import AppError from "../../utils/appError.ts";
import {
  listLogFiles,
  parseLogLine,
  resolveSafeLogPath,
} from "./logReader.service.ts";
import { readLogEntries } from "./logReader.service.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DASHBOARD_VIEW_PATH = path.resolve(
  __dirname,
  "..",
  "..",
  "views",
  "log-dashboard.html",
);

export interface LogDashboardRouterOptions {
  logDir?: string;
  authMiddleware?: RequestHandler;
}

function queryString(value: unknown): string | undefined {
  if (typeof value === "string") return value;
  if (Array.isArray(value) && typeof value[0] === "string") return value[0];
  return undefined;
}

function queryInt(value: unknown): number | undefined {
  const str = queryString(value);
  if (!str) return undefined;
  const parsed = Number.parseInt(str, 10);
  return Number.isFinite(parsed) ? parsed : undefined;
}

export function createLogDashboardRouter(
  options: LogDashboardRouterOptions = {},
): Router {
  const router = Router();
  const resolveDir = () => options.logDir ?? getLoggerConfig().dir;
  const auth = options.authMiddleware ?? defaultLogDashboardAuth;

  router.use(auth);

  router.get("/", (_req, res, next) => {
    res.sendFile(DASHBOARD_VIEW_PATH, (err) => {
      if (err) next(err);
    });
  });

  router.get("/api/files", async (_req, res, next) => {
    try {
      const files = await listLogFiles(resolveDir());
      res.json({ files });
    } catch (err) {
      next(err);
    }
  });

  router.get("/api/entries", async (req, res, next) => {
    try {
      const logDir = resolveDir();
      let file = queryString(req.query.file)?.trim();

      if (!file) {
        const files = await listLogFiles(logDir);
        if (files.length === 0) {
          return res.json({
            file: null,
            truncated: false,
            summary: {
              total: 0,
              fatal: 0,
              error: 0,
              warn: 0,
              info: 0,
              debug: 0,
              trace: 0,
            },
            totalFiltered: 0,
            page: 1,
            limit: 50,
            totalPages: 1,
            items: [],
          });
        }
        file = files[0].name;
      }

      const result = await readLogEntries({
        logDir,
        file,
        level: queryString(req.query.level),
        q: queryString(req.query.q),
        requestId: queryString(req.query.requestId),
        userId: queryString(req.query.userId),
        module: queryString(req.query.module),
        page: queryInt(req.query.page),
        limit: queryInt(req.query.limit),
      });

      return res.json(result);
    } catch (err) {
      return next(err);
    }
  });

  router.get("/api/stream", async (req, res, next) => {
    try {
      const logDir = resolveDir();
      const requestedFile = queryString(req.query.file)?.trim();
      if (!requestedFile) {
        throw new AppError(400, "Query parameter 'file' is required");
      }

      const filePath = resolveSafeLogPath(requestedFile, logDir);
      let initialSize = 0;
      try {
        const stat = await fs.promises.stat(filePath);
        initialSize = stat.size;
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code === "ENOENT") {
          throw new AppError(404, "Log file not found");
        }
        throw err;
      }

      res.setHeader("Content-Type", "text/event-stream");
      res.setHeader("Cache-Control", "no-cache, no-transform");
      res.setHeader("Connection", "keep-alive");
      res.setHeader("X-Accel-Buffering", "no");
      res.flushHeaders?.();
      res.write(`event: ready\ndata: ${JSON.stringify({ file: requestedFile })}\n\n`);

      let offset = initialSize;
      let remainder = "";
      let lineSeq = 0;
      let closed = false;
      let reading = false;

      const poll = async () => {
        if (closed || reading) return;
        reading = true;
        try {
          const stat = await fs.promises.stat(filePath);
          if (stat.size < offset) {
            // File was truncated or rotated
            offset = 0;
            remainder = "";
          }
          if (stat.size > offset) {
            const bytesToRead = stat.size - offset;
            const handle = await fs.promises.open(filePath, "r");
            try {
              const buffer = Buffer.allocUnsafe(bytesToRead);
              const { bytesRead } = await handle.read(
                buffer,
                0,
                bytesToRead,
                offset,
              );
              offset += bytesRead;
              const chunk = remainder + buffer.subarray(0, bytesRead).toString("utf8");
              const parts = chunk.split(/\r?\n/);
              remainder = parts.pop() ?? "";

              for (const rawLine of parts) {
                const line = rawLine.trim();
                if (!line) continue;
                lineSeq += 1;
                const entry = parseLogLine(line, lineSeq);
                if (!closed) {
                  res.write(`event: log\ndata: ${JSON.stringify(entry)}\n\n`);
                }
              }
            } finally {
              await handle.close();
            }
          }
        } catch {
          // File temporarily unavailable during rotation; retry next tick
        } finally {
          reading = false;
        }
      };

      const pollTimer = setInterval(() => {
        void poll();
      }, 1000);
      pollTimer.unref?.();

      const heartbeatTimer = setInterval(() => {
        if (!closed) {
          res.write(": heartbeat\n\n");
        }
      }, 25000);
      heartbeatTimer.unref?.();

      req.on("close", () => {
        closed = true;
        clearInterval(pollTimer);
        clearInterval(heartbeatTimer);
      });
    } catch (err) {
      next(err);
    }
  });

  router.get("/api/download/:file", (req, res, next) => {
    try {
      const rawFile = req.params.file;
      const fileName = Array.isArray(rawFile) ? rawFile[0] ?? "" : rawFile ?? "";
      const filePath = resolveSafeLogPath(fileName, resolveDir());
      if (!fs.existsSync(filePath)) {
        return next(new AppError(404, "Log file not found"));
      }
      return res.download(filePath, path.basename(filePath));
    } catch (err) {
      return next(err);
    }
  });

  return router;
}

const logDashboardRoutes = createLogDashboardRouter();

export default logDashboardRoutes;
