# Seasons

## Purpose

Owns the season lifecycle and active-season resolution.

## Entities

- `Season`

## Responsibilities

- Public season list (paginated, `createdAt desc`) and detail hide inactive seasons. Admins with `seasons.view` may pass `includeInactive=true` on the list and can read inactive detail. Mutations require `verifyJWT` + `verifyAdminLevel(ADMIN, SUPER_ADMIN)` + `seasons.create|update|delete` permissions.
- Create/update with Jalali date conversion and end ≥ start check (string compare pre-convert on create; resolved Jalali compare on update).
- A season is in use when any `AgeCategoryCutoff` or `TeamSeasonMember` references it, regardless of member status. In-use seasons cannot be deleted or deactivated; name/date edits and activation remain allowed. Admin responses include `inUse`, `deleteLock`, and `statusLock`.
- Hard `delete` (no soft-delete); explicit in-use guard returns 409 `IN_USE`, with Prisma `P2003` mapped as a safety net.
- `deactivateExpiredSeasons()` skips in-use seasons; no cron schedules it yet.
- Public `GET /dropdown/seasons` returns active seasons only. Authenticated `/dropdowns/seasons` remains unfiltered for admin use.

## Relationships with other modules

- → teams: `teams.service` resolves explicit/active season via `getActiveSeasonOrThrow` and writes roster rows with `seasonId`; `Season.members` FK blocks season delete.
- → age-categories: `Season` is read/validated by cutoff create/update and included in cutoff responses; `Season.ageCategoryCutoffs` FK blocks season delete.
