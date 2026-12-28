# Conventions

## Module files

- Every module uses `*.routes.ts` (wiring) → `*.controller.ts` (req/res) → `*.service.ts` (logic + Prisma) → `*.validation.ts` (Zod input) → `*.docs.ts` (Swagger response + `registerPath`); policy-gated modules add `*.policy.ts` (pure `(actor, scope) => can`).
- A module with 3+ services groups them in `services/`; modules with fewer keep a flat layout.
- `lib/` holds module-private domain logic (rules, loaders, mappers, lifecycle). Code other modules import lives in `lib/` (or the main service) and is named in that module's doc.
- Cross-module imports: a module may import from another module's service, policy, or `lib` file — never from its routes, controller, validation, or docs. Shared Zod schemas live in `src/shared/schemas.validation.ts` and shared OpenAPI fragments live in `src/swagger/`. Dependencies are one-directional (no cycles).
- Admin pattern: if an admin operation has no extra logic, the admin controller calls the main service with `adminActor(req.userId)`. An admin service exists only for admin-specific logic (different filters, validation, restore, status workflows).
- `*.admin.validation.ts` exists only when it contains admin-specific schemas; otherwise admin routes/docs import from the main `*.validation.ts` directly.
- Validation files import `swagger/zod-extend.ts` at top for `.openapi()` support.
- Routes reuse shared `idParamSchema`, `editionIdParamSchema`, `organizerIdHeaderSchema`, `paginationQuerySchema`, `paginatedResponseSchema`, and `optionalSearchSchema` from `shared/schemas.validation.ts`.
- **Module role layout convention:** root of each module holds only public/end-user app endpoints; `organizer/` holds tenant-scoped `/api/v1/organizer/*` routes; `ops/` holds platform-owner `/api/v1/ops/*` routes (starting `F5.2`); legacy `admin/` holds `/api/v1/admin/*` routes (preserved untouched until `F5.8`).
- **Tenant scoping rule:** every `*/organizer/*.service.ts` accepts mandatory `organizerId: number` and forwards `organizerScope(organizerId)` (`src/authz/tenant-scope.ts`) to shared service methods. `resolveLegacyDefaultOrganizerId` is strictly for legacy `/api/v1/admin/*` create paths and must never be imported inside `*/organizer/*`.
- **Permission catalogs:** live in `src/shared/permissions/` (`helpers.ts`, `organizer.permissions.ts`, `platform.permissions.ts`, `legacy.permissions.ts`, `index.ts`). Always import directly from the catalog file matching the route family.
- All messages come from `src/language/message.ts`; no inline strings.

## Swagger

- Two files per module: `*.validation.ts` for input schemas, `*.docs.ts` for response schemas + `registerPath()` on the shared `registry` with `bearerAuth`.
- `*.docs.ts` modules are aggregated in `src/swagger/swagger.ts` (`OpenAPI 3.0.0`, `servers: [/api/v1]`).
- Shared OpenAPI fragments live in `src/swagger/`: `Advisory` is registered once in `src/swagger/advisory.docs.ts` and `EditionSummary` / `LeagueRoleEnum` in `src/swagger/edition-summary.docs.ts`; import them from there instead of re-declaring or cross-importing another module's `*.docs.ts`. For a nullable advisory field use `z.union([advisorySchema, z.null()])` — `.nullable()` on a `$ref` drops the nullability.

## Advisories

`can` flags answer "may I?"; advisories answer "why not / what is wrong?".

Admin responses carry no `can` flags; restrictions are expressed as lock advisories.

```ts
type AdvisorySeverity = "INFO" | "WARNING" | "BLOCKER";
interface Advisory<C extends string = string> {
  code: C; severity: AdvisorySeverity; message: string; params: Record<string, string | number | boolean | null>;
}
```

| Severity | Meaning |
|---|---|
| `INFO` | Informational, nothing is wrong |
| `WARNING` | Allowed and saved, but incomplete or suspicious |
| `BLOCKER` | Prevents the action the user is looking at |

Severity describes the effect on the action of the current endpoint: group issues (`GROUP_TOO_SMALL`, `QUALIFIERS_EXCEED_TEAMS`, `TEAM_UNASSIGNED`) are always `WARNING` because they never block saving; a groups `lock` is `BLOCKER` because it blocks the edit endpoints right now.

- A list of general warnings is always named `issues: Advisory[]`; empty is `[]`, never `null` and never omitted.
- A single reason attached to one concern is a nullable `Advisory` named after the concern (`lock`, `toggleLock`, `ineligibility`); `null` means "no reason" and is a legitimate answer.
- Rules and policies stay pure and return internal codes; the module mapper builds the advisory at the response boundary (`lib/*.advisories.ts`).
- Enforcement stays in services via `AppError` (403/409). The same code feeds both the error and the advisory.
- Advisory text lives in `messages.advisory.*` (short chip labels). Error envelopes keep the longer `messages.error.*` sentences.
- Each module owns its code union; `src/shared/advisory.ts` stays generic.

## Check placement

- DB query needed → service (ownership, existence, conflicts, transactions).
- Format/shape only → `validate` middleware with Zod.

## Backend specifics

- ESM `.ts` files with explicit `.ts` import suffixes; `__dirname` re-derived via `fileURLToPath`.
- Soft-delete via `status = DELETED` for orgs/teams/users + roster rows + league teams/members (with `POST .../restore` on admin org/team routes and roster reactivation); hard `delete` for seasons, age-categories, cutoffs, league series (only with zero editions) and league editions (guarded: only in `INACTIVE`/`REGISTRATION` with no ACTIVE teams and no games; `P2003` → 409 when referenced).
- Uploaded file URLs generated server-side (`/uploads/<dest>/...`), never trusted from client; deletes guarded by `basename` + prefix check; orphan uploads removed when the DB write fails.
- Write transactions requiring row locks use `runReadCommittedTransaction` (`TransactionClient`, `READ COMMITTED`) from `src/shared/transaction.ts` and lock rows in the global order `league_editions` → `league_teams` → `league_groups`: `lockLeagueEdition` and `lockLeagueTeams` live in `modules/leagues/editions/lib/league-edition.locks.ts` and `lockGroups` lives in `modules/competition/lib/competition.locks.ts` (all using `SELECT ... FOR UPDATE`). Re-read and check after acquiring locks. Do not use `Serializable` isolation (the database rejects it).
- Tests: pure unit tests live colocated next to pure modules (`lib/*.rules.test.ts`); DB-backed Supertest integration tests use the `*.integration.test.ts` suffix.
- Jalali dates accepted as `YYYY/MM/DD`, stored as UTC-noon Gregorian `Date`.
- Public league visibility uses `league-edition.visibility.ts`: non-admins see only non-INACTIVE editions of ACTIVE series; hidden resources use the same 404 behavior as missing resources. A season is in use if any cutoff or team-season membership references it (all statuses count), so it cannot be deleted or deactivated.

## Edition reference and edition locks

- Admin resource endpoints (`/admin/league-editions`, `/admin/league-editions/:id`) return the flat resource with lock fields.
- Any nested reference to an edition uses the key `edition`, built by `toEditionSummary()` in `league-edition.mapper.ts`: `{ id, status, registrationMode, maxTeams, minPlayersPerTeam, maxPlayersPerTeam, format, winPoints, lossPoints, groupRoundType, defaultQualifiersPerGroup, rosterDeadline, series{id,name}, season{id,name}, ageCategory{id,name} }`.
- Never use `leagueId`, `leagueEditionId`, or `league` as a response key for an edition.
- Format endpoints return `{ edition, lock }`.
- Admin edition responses carry no `can`. They carry `deleteLock` and `statusOptions[{status, lock}]`.
- Locks are built by pure functions in `league-edition.advisories.ts` from the rules in `league-edition.rules.ts`. Services throw by calling the same rule functions.
