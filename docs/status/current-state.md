# Current State

| Module | Backend Status | Frontend Status |
|---|---|---|
| organizations | ✅ Done (+ `admin/` restore + status filter) | Out of scope |
| seasons | ✅ Done (active-only public visibility, inactive admin listing, in-use delete/deactivation guards and advisories) | Out of scope |
| teams | ✅ Done (+ `admin/` restore + roster manage + voluntary self-leave with lock checks & notifications) | Out of scope |
| requests (membership + league-registration + feed/{incoming,sent}) | ✅ Done (`membership/` TEAM_INVITE + 7-day expiry, `league-registration/` two-way `CLUB_REQUEST`/`ORGANIZER_INVITE`, `feed/{incoming,sent}` UNION ALL feeds) | ✅ Integrated |
| age-categories | ✅ Done (`admin/age-categories` CRUD) | Out of scope |
| age-category-cutoffs | ✅ Done (`admin/age-category-cutoffs` CRUD, nullable `minBirthDate` for unlimited/adult categories, `lock` advisory) | ✅ Integrated |
| auth | ✅ Done (multi-device `UserSession` + SMS OTP & forgot/reset password via `ISmsProvider`) | ✅ Integrated |
| user | ✅ Done | Out of scope |
| user/admin (admin-users) | ✅ Done | Out of scope |
| players | ✅ Done | Out of scope |
| coaches | ✅ Done | Out of scope |
| referees | ✅ Done | Out of scope |
| roles | ✅ Done | Out of scope |
| coach-degrees | ✅ Done | Out of scope |
| referee-levels | ✅ Done | Out of scope |
| dropdowns | ✅ Done (JWT-required reference lookups + admin league-editions/league-series selectors at `/dropdowns/admin/league-editions`, `/dropdowns/admin/league-series`) | Out of scope |
| league-series | ✅ Done (status + guarded admin update, shared public visibility, season-aware public list/detail; permissions `league-series.*`; `GET /league-series/me`) | Out of scope |
| league-editions | ✅ Done (LeagueEdition per series+season; `maxTeams`, `registrationMode`, `minPlayersPerTeam`, `maxPlayersPerTeam`, `lockLeagueEdition`, 48h/24h/post-deadline non-destructive alerts; `PENDING_APPROVAL` in `my-teams`/`league-series/me`) | ✅ Integrated |
| league-statuses | ✅ Done | Out of scope |
| league-formats | ✅ Done | Out of scope |
| group-round-types | ✅ Done | Out of scope |
| dropdown/seasons (public) | ✅ Done | Out of scope |
| dropdown/age-categories (public) | ✅ Done | Out of scope |
| competition/format | ✅ Done (Stage 1: plan format + scoring settings; admin GET/PUT) | Out of scope |
| competition/groups | ✅ Done (Stage 2: Group/GroupTeam, manual placement, public read, format guards) | Out of scope |
| teams delete guard | ✅ Done (409 in REGISTRATION/ACTIVE editions + `lock`/`can.delete`, no admin bypass) | Out of scope |
| competition/games | ✅ Done (Stage 3: group-stage games, schedule, status, results, clear result, locks) | Out of scope |
| competition/standings | ✅ Done (Stage 4: computed tables from `FINISHED` games in group lists, fixed tiebreak chain, `UNRESOLVED_TIE`) | Out of scope |
| competition/brackets | ✅ Done (Stage 5: cross-group seeding, Bye placement, `BracketRound` bestOf, initial-slot/Bye swap, `DRAFT`/`PUBLISHED`, manual bracket games, automatic series progression & excess `SCHEDULED` cancel) | Out of scope |
| series | ✅ Done (LeagueSeries + LeagueEdition split; see `modules/league-series.md`) | Out of scope |
| stats (competition/player-stats) | ✅ Done (Stage 6: live scoresheet `GameEvent` + `PlayerGameStat` box score, lineup/subs, period tracking, undo, finish, post-game manual edit) | Out of scope |
| notifications + realtime | ✅ Done (Socket.IO tenant/ops isolated rooms + live RBAC sync, `organizer:subscribe`/`unsubscribe`, user/admin/organizer notification feeds, `F2.4` dual-dispatch & staff invite events) | Out of scope |
| home | ✅ Done (`GET /home` hybrid feed + `organizerId`/`province`/`city`/`dateFrom`/`dateTo`/conditional `seasonId` filters; global `topLeaders` defaults to current Jalali year w/ 365d fallback + `period`) | Out of scope |
| directory | ✅ Done (`GET /directory` unified search for organizations & teams) | Out of scope |
| games/schedule | ✅ Done (`GET /games/schedule` & `GET /games/my` public & personal schedules/results) | Out of scope |
| public profiles (`public/*`) | ✅ Done (`/public/organizations`, `/public/teams`, `/public/users` profiles, scoped stats, career, rosters, recent results) | Out of scope |
| reports (public + admin + organizer) + dashboard/organizer | ✅ Done (public `/reports/*` w/ organizer/location/date filters & conditional `seasonId`; `/organizer/dashboard` + 7 `/organizer/reports/*` tenant/IDOR isolated; legacy `/admin/reports/*` preserved) | Out of scope |
| security (`helmet` + `trust proxy` + `rateLimit`) | ✅ Done (`src/config/rateLimit.config.ts`, `helmet.middleware.ts`, tiered `rateLimit.middleware.ts`, `security.test.ts` — 10 tests) | Out of scope |
| health check (`/health`) | ✅ Done (`src/routes/health.routes.ts` — DB `SELECT 1` ping, `200`/`503`, `no-store`) | Out of scope |
| env validation (`env.config.ts`) | ✅ Done (Zod startup validation, production secret & `TRUST_PROXY` guards) | Out of scope |
| global Prisma error handling | ✅ Done (`errorHandler.ts` maps Prisma known/validation/init/panic errors to localized JSON) | Out of scope |
| background job scheduler (`src/jobs/`) | ✅ Done (`JobScheduler` with overlap prevention, `JOBS_ENABLED`, graceful shutdown, tenant-scoped edition lifecycle notifications + `organizer-invite.expire-stale`) | Out of scope |
| media / uploads | ⏳ In Progress (infra only, no module) | Out of scope |

Based on mounted routes in `src/routes/index.ts` and existing service files.

## Known Issues Fixed

- Prisma v7 MariaDB driver adapter wired via `PrismaMariaDb` in `db.config.ts`.
- ESM `.ts` import suffixes with `moduleFormat = "esm"` generator.
- `founded_year` (Int) migrated to `founded_date` (DATE).
- `TeamSeasonMember.status` added (`ACTIVE` default).
- Admin level separated from `Role` into `UserAdmin` + `AdminPermission` (migration `20260926072520`).
- `ORG_MANAGER` role removed; management is relation-only via `OrganizationManager` (migration `20261005000000_remove_org_manager_role`).
- Raw reason codes replaced by the shared `Advisory` contract (breaking): `lockReason` → `lock`, `toggleLockReason` → `toggleLock`, `ineligibleReason` → `ineligibility`. Admin panel and PWA consume `message` directly.
- Profile upsert mass assignment, admin `can` leakage, profile GET contract, competition transaction isolation, `RefreeLevel` naming.
