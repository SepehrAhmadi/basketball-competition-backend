# Logging & Developer Log Dashboard

## Overview

Technical/system logging uses **Pino** (`pino`, `pino-http`, `pino-roll`, and `pino-pretty` in development) and is intentionally separated from domain/business activity tracking (handled by `src/modules/notifications/` in MariaDB). Logs are written as structured NDJSON rather than stored in the primary database so logging remains operational even if the database is unreachable or under load.

---

## Architecture & File Layout

| Component | Responsibility | Location |
|---|---|---|
| Logger config | Env parsing (`LOG_*`), legacy level mapping (`http` → `info`), `LOG_REDACT_PATHS` | `src/config/logger.config.ts` |
| Core logger | `createLogger()`, `createModuleLogger(name)`, multi-target Pino transports | `src/logger/logger.ts` |
| Process handlers | `SIGTERM`/`SIGINT` graceful shutdown, `unhandledRejection`, `uncaughtException` | `src/logger/processHandlers.ts` |
| HTTP logger | `X-Request-Id` generation/forwarding + `pino-http` request logging | `src/middleware/httpLogger.middleware.ts` |
| Dashboard auth | Fail-closed Basic Auth (`timingSafeEqual`) protecting `/dev/logs` | `src/middleware/logDashboardAuth.middleware.ts` |
| Log reader | Safe NDJSON file listing, tail reading (up to 10 MB), filtering, pagination | `src/logger/dashboard/logReader.service.ts` |
| Dashboard routes | Express router mounted at `/dev/logs` (UI, JSON APIs, SSE stream, download) | `src/logger/dashboard/dashboard.routes.ts` |
| Dashboard UI | Self-contained English developer log viewer HTML | `src/views/log-dashboard.html` |
| Tests | Unit & integration tests (`node:test` + `supertest`) | `src/logger/logger.test.ts` |

---

## Transports, Rotation & Redaction

- **Development (`NODE_ENV !== "production"`):** Pretty-printed colorized output via `pino-pretty` to console, plus rotating NDJSON files when `LOG_TO_FILE !== "false"`.
- **Production (`NODE_ENV === "production"`):** Structured JSON to `stdout` (`pino/file`), plus rotating NDJSON files.
- **Test (`NODE_ENV === "test"` or `tsx --test`):** Logger runs in `silent` mode with no worker threads or file writes.
- **File Rotation (`pino-roll`):**
  - `logs/app.YYYY-MM-DD.<n>.log`: all logs at `LOG_LEVEL` and above (default retention: `14` files, max `20m` per file).
  - `logs/error.YYYY-MM-DD.<n>.log`: `error` and `fatal` only (default retention: `30` files, max `20m` per file).
- **Redaction:** `LOG_REDACT_PATHS` automatically replaces `req.headers.authorization`, `req.headers.cookie`, `res.headers["set-cookie"]`, `password`, `newPassword`, `oldPassword`, `confirmPassword`, `refreshToken`, `accessToken`, and `token` (top-level and nested `*.field`) with `"[REDACTED]"`.

---

## Request Correlation & Error Handling

1. `httpLogger` (`src/middleware/httpLogger.middleware.ts`) reads a valid incoming `X-Request-Id` header or generates a `crypto.randomUUID()`, sets `X-Request-Id` on the response, and attaches `requestId`, `userId`, and `module: "http"` to HTTP logs. Static/meta paths (`/uploads`, `/docs`, `/dev/logs`, `/favicon.ico`) are excluded from HTTP auto-logging.
2. `errorHandler` (`src/middleware/errorHandler.ts`):
   - `AppError` (4xx) and `MulterError` (400): logged at `warn` with `requestId` and `userId`.
   - Unexpected 5xx errors: logged at `error` with full `err` (`stack`), `requestId`, and `userId`. Responses include `requestId` and hide raw `err.message` when `NODE_ENV === "production"`.
3. Runtime modules (`socket.server.ts`, emitters, `league-edition.lifecycle.ts`, `notification.dispatcher.ts`, `files.ts`) use `createModuleLogger("<module>")` instead of `console.error`.
4. `registerProcessHandlers(server)` in `src/server.ts` logs `unhandledRejection` and `uncaughtException` at `fatal` and performs graceful shutdown (Socket.IO, HTTP server, Prisma disconnect, `logger.flush()`).

---

## Developer Log Dashboard (`/dev/logs`)

Mounted in `src/app.ts` at `/dev/logs` and protected by `logDashboardAuth`:
- **Fail-closed:** Returns `404 Not Found` unless `LOG_DASHBOARD_ENABLED=true` and both `LOG_DASHBOARD_USER` and `LOG_DASHBOARD_PASS` are non-empty.
- **Endpoints:**
  - `GET /dev/logs` — Serves `src/views/log-dashboard.html`.
  - `GET /dev/logs/api/files` — Lists `.log` files in `LOG_DIR` (newest first).
  - `GET /dev/logs/api/entries` — Queries `file`, `level`, `q`, `requestId`, `userId`, `module`, `page`, `limit`.
  - `GET /dev/logs/api/stream?file=...` — Server-Sent Events (SSE) Live Tail.
  - `GET /dev/logs/api/download/:file` — Downloads raw log file (protected against path traversal).

---

## Environment Variables

| Variable | Default | Description |
|---|---|---|
| `LOG_LEVEL` | `info` (prod) / `debug` (dev) | Pino level (`fatal`, `error`, `warn`, `info`, `debug`, `trace`, `silent`; maps `http` → `info`) |
| `LOG_DIR` | `<repo>/logs` | Directory for rotating log files (ignored by git via `/logs` in `.gitignore`) |
| `LOG_TO_FILE` | `true` | Set `false` to disable file output (e.g. stdout-only containers) |
| `LOG_MAX_SIZE` | `20m` | Max size before rotating a log file |
| `LOG_APP_RETENTION_DAYS` | `14` | Max retained `app.*.log` files |
| `LOG_ERROR_RETENTION_DAYS` | `30` | Max retained `error.*.log` files |
| `LOG_DASHBOARD_ENABLED` | `false` | Enables `/dev/logs` when `true` |
| `LOG_DASHBOARD_USER` | `""` | Basic Auth username for `/dev/logs` |
| `LOG_DASHBOARD_PASS` | `""` | Basic Auth password for `/dev/logs` |
