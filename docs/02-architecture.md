# Architecture

- Style: Modular Monolith — one Express app split into self-contained domain folders under `src/modules/` sharing one Prisma client and one router.
- Layering inside a module: `routes` (wiring + middleware order) → `controller` (req/res mapping only) → `service` (business logic + Prisma queries). Validation runs as middleware before the controller, never called by it. Modules with 3+ services group them in `services/`; module-private logic lives in `lib/`.
- Admin endpoints without extra logic call the main service directly with `adminActor(req.userId)`; an admin service exists only for admin-specific logic. Cross-module imports target another module's service, policy, or `lib` only — never routes/controller/docs — and stay one-directional (no cycles).

## Auth flow

1. `auth.service` `register`/`login` verifies credentials via `bcrypt.compare` (or SMS OTP via `ISmsProvider` + `OtpCode`) and creates a per-device `UserSession`.
2. Service signs 15-min access token (`userId`, `roles`, `adminLevel`, `permissions`, `sessionId`) + rotating refresh token hashed on `UserSession`.
3. Client sends `Authorization: Bearer <token>`; `verifyJWT` verifies signature and attaches `req.userId/roles/adminLevel/permissions`.
4. **Organizer workspace routes (`/api/v1/organizer/*`)**: `resolveOrganizerContext` reads `X-Organizer-Id`, loads live membership + roles from DB (no stale JWT claims), computes union + expanded permissions (`isOwner` receives all `ORGANIZER_PERMISSION_CODES`), and attaches `req.organizerContext`; `verifyOrganizerPermission(...)` checks the tenant permission catalog (`ORGANIZER_PERMISSION_CATALOG`).
5. **Platform ops foundation (ready for `F5.2`)**: `resolvePlatformAdminContext` + `verifyPlatformPermission(...)` mirror the same 4-table Pure Multi-Role RBAC pattern against `PLATFORM_PERMISSION_CATALOG`.
6. **Legacy `/api/v1/admin/*` routes (preserved until `F5.8`)**: `verifyAdminLevel` / `verifyPermission` still check legacy JWT token claims (`SUPER_ADMIN` bypasses permission checks).
7. Domain policies (`organizations.policy.ts`, `teams.policy.ts`, `league-editions.policy.ts`) compute per-record `can` flags from `req.actor`; services enforce with `assertAllowed` (403).
8. Multi-role supported via `UserRole` rows (`[userId, role]` unique); token carries the full `roles` array.

## Authorization & tenant isolation layers

- **Domain role check** — token `roles`/`adminLevel` overlap; `verifyRole` (any `adminLevel` bypasses `verifyRole`).
- **Organizer RBAC (live DB, tenant-scoped)** — `resolveOrganizerContext` (`400` invalid header, `403` non-member/suspended) + `verifyOrganizerPermission` against `ORGANIZER_PERMISSION_CATALOG` (zero global permissions on Users/Organizations/Teams/Club Roster/Platform AgeCategories).
- **Mandatory `TenantScope` isolation (`F2.3`)** — `src/authz/tenant-scope.ts` enforces `{ mode: "ORGANIZER", organizerId }` on every `/api/v1/organizer/*` service call (`where: { id, organizerId }`, returning `404` on cross-tenant IDOR and cross-tenant reference injection). Legacy `/api/v1/admin/*` passes `LEGACY_ADMIN_SCOPE` until `F5.8`.
- **Legacy admin permission check** — `verifyPermission` on JWT claims (preserved until `F5.8`).
- **Record ownership** — policy computed from `Actor` (`managedOrgIds`, `memberOrgIds`, `memberTeamIds`, `membershipFor(teamId)`); implemented by `*.policy.ts` + `assertAllowed` in service, with `can` flags returned for UX.
- **List scoping** — non-admin queries filtered to owned records (`organizations`: `managers.some { userId }` OR active `teamMembers`; `organizer/*`: always scoped to `req.organizerContext.organizerId`).

See `05-middleware.md` for middleware details, `06-utilities.md` for error/response helpers, and `09-authorization.md` for RBAC & contextual authorization details.
