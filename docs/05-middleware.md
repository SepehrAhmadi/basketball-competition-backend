# Middleware

| Middleware | Responsibility | Location |
|---|---|---|
| `credentials` | Sets `Access-Control-Allow-Credentials` for listed origins | `src/middleware/credentials.ts` |
| `helmet` | Sets HTTP security headers (`cross-origin` CORP for `/uploads`, prod-only HSTS, relaxed inline CSP for `/docs` & `/dev/logs`) | `src/middleware/helmet.middleware.ts` |
| `rateLimit` | Tiered `express-rate-limit` presets (`globalApi`, `authStrict`, `authIp`, `authRegister`, `authRefresh`, `logDashboard`, `heavyRead`, `writeAction`, `liveScoresheet`) returning Persian `AppError(429)` | `src/middleware/rateLimit.middleware.ts` |
| `verifyJWT` | Verifies Bearer token, attaches `userId/roles/adminLevel/permissions`; skips `/uploads` paths | `src/middleware/auth/verifyJWT.middleware.ts` |
| `optionalJWT` | Non-failing variant for public reads; missing/invalid token → guest | `src/middleware/auth/optionalJWT.middleware.ts` |
| `attachActor` / `optionalActor` | Builds `req.actor` once per request via `loadActor()`; protected vs public variant | `src/middleware/auth/attachActor.middleware.ts` |
| `accessToken.utils` | Shared `getBearerToken` / `verifyAccessToken` helpers (no duplication) | `src/middleware/auth/accessToken.utils.ts` |
| `verifyRole` | Allows listed domain roles; any `adminLevel` bypasses | `src/middleware/auth/verifyRole.middleware.ts` |
| `verifyAdminLevel` | Legacy admin gate requiring `adminLevel` in allowed list (preserved until `F5.8`) | `src/middleware/auth/verifyAdminLevel.middleware.ts` |
| `verifyPermission` | Legacy token permission check; `SUPER_ADMIN` bypasses, no DB call (preserved until `F5.8`) | `src/middleware/auth/verifyPermission.middleware.ts` |
| `resolveOrganizerContext` | Reads `X-Organizer-Id`, validates active organizer + member, loads multi-role union + expanded permissions into `req.organizerContext` (`400`/`403`, never `404`); also exports `requireOrganizerOwner` | `src/middleware/auth/resolveOrganizerContext.middleware.ts` |
| `verifyOrganizerPermission` | Checks `req.organizerContext.permissions` against `ORGANIZER_PERMISSION_CATALOG` (`isOwner` bypasses) | `src/middleware/auth/verifyOrganizerPermission.middleware.ts` |
| `resolvePlatformAdminContext` | Loads active `PlatformAdmin` + multi-role union + expanded permissions into `req.platformAdminContext` | `src/middleware/auth/resolvePlatformAdminContext.middleware.ts` |
| `verifyPlatformPermission` | Checks `req.platformAdminContext.permissions` against `PLATFORM_PERMISSION_CATALOG` (`isSuperAdmin` bypasses) | `src/middleware/auth/verifyPlatformPermission.middleware.ts` |
| `validate` | Generic Zod runner for `body`/`query`/`params`, sets `req.validated*` (400 `path: message` on first issue) | `src/middleware/validate.ts` |
| `createUploader` | Factory for multer instances (dest, size, MIME filter) | `src/middleware/upload/createUploader.ts` |
| `httpLogger` | Attaches `X-Request-Id` and logs HTTP requests via `pino-http` | `src/middleware/httpLogger.middleware.ts` |
| `logDashboardAuth` | Fail-closed Basic Auth guarding `/dev/logs` | `src/middleware/logDashboardAuth.middleware.ts` |
| `errorHandler` | Logs errors with `requestId` and maps `AppError`/Multer/Prisma/unknown to JSON | `src/middleware/errorHandler.ts` |

Notes:
- `validate` is only the execution engine; schemas live per-module in `*.validation.ts`.
- `errorHandler` must be the last `app.use()` in `src/app.ts`; maps `AppError` → `{statusCode, message}`, multer `LIMIT_FILE_SIZE` → 400 `upload.largeFile`, Prisma errors (`P2002`/`P2003` → 409, `P2025` → 404, `P2014`/`P2000`/validation → 400, `P2024`/init → 503, unknown/panic → 500) to localized `messages.error.database.*`, and unknown → 500.
- Record-level ownership is enforced by domain policies (`*.policy.ts` + `assertAllowed`), not by middleware — there is no `verifyOrgAccess`/`verifyTeamAccess` middleware in this codebase.
- `httpLogger` sets `X-Request-Id` on every response and ignores `/uploads`, `/docs`, `/dev/logs`, and `/favicon.ico` in auto-logging (see `docs/10-logging.md`).
- `optionalJWT` + `optionalActor` are used by public league routes (`GET /league-editions*` and `GET /league-series/:seriesId`); logged-in callers additionally get `can` flags.
- `app.set("trust proxy", rateLimitConfig.trustProxy)` is configured in `src/app.ts` via `TRUST_PROXY` (`false` locally, `1` behind Nginx; production env validation forbids `"true"`). Rate limiters sit after `cors` + `httpLogger` so `429` responses retain CORS headers and `X-Request-Id` logs, and static `/uploads` stays excluded.
- `src/routes/health.routes.ts` exposes `GET /health` (`Cache-Control: no-store`), returning `200` (`status: "ok"`, `database: "up"`) or `503` (`status: "error"`, `database: "down"`) with `uptime` and `timestamp`.
