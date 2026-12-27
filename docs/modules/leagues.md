# Leagues

The leagues module is split into two sub-modules:

- **League Series** (`series/`) — the league identity: a name + an age category.
- **League Editions** (`editions/`) — one season of a series: competition settings, team registration and league rosters.

## Part 1 — League Series

### Purpose

Owns league identities. A series is the stable "who" of a league (e.g. "ستارگان" in "نوجوانان"), independent of season. See `league-series.md` for the dedicated page.

### Entities

- `LeagueSeries` (`league_series`) — `name` + `ageCategoryId` + nullable `logoUrl` (`/uploads/league-series/`); unique `[ageCategoryId, name]`. The age category is immutable after creation. Deletable only while it has zero editions (the logo file is removed from disk). Create accepts multipart/form-data with an optional `logo` file; update accepts `name` (required), optional `logo` file, and optional `removeLogo` flag; edition responses embed the series `logoUrl` as an absolute URL.

### Sub-modules

- `series/league-series.{routes,controller,service,validation,docs}.ts` — public `GET /league-series/:seriesId`.
- `series/admin/league-series.admin.*` — admin CRUD at `/admin/league-series`.
- `series/lib/league-series.rules.ts` (pure: `evaluateSeriesDelete`), `league-series.advisories.ts` (`buildSeriesDeleteLock`), `league-series.mapper.ts` (`toAdminSeriesItem`, `toPublicSeriesItem`).

## Part 2 — League Editions

### Purpose

One season of one series: team registration by organization managers or admins, league rosters as a selection of team season members, and the competition settings consumed by `competition/`.

### Entities

- `LeagueEdition` (`league_editions`) — `seriesId`, `ageCategoryCutoffId` (season + `minBirthDate` derived), status (`INACTIVE`/`REGISTRATION`/`ACTIVE`/`FINISHED`), dates, `rosterDeadline`, registration control & roster limits (`registrationMode`: `OPEN` | `APPROVAL_REQUIRED`, `maxTeams`, `minPlayersPerTeam`, `maxPlayersPerTeam`), lifecycle reminder stamps (`deadlineReminder48hSentAt`, `deadlineReminder24hSentAt`, `postDeadlineAlertSentAt`), format settings. Unique `[seriesId, ageCategoryCutoffId]`. No `name` (it lives on the series).
- Public edition access also requires `series.status = ACTIVE`; editions of inactive series are hidden from non-admins with the same 404 as a missing edition. This rule is shared by edition, team, roster, group, game, and standings reads.
- `LeagueTeam` — registration of a team in an edition (soft-delete via `DELETED`, plus `incompleteDeadlineAlertSentAt` for post-deadline alert dedup).
  `Group` / `GroupTeam` live in `competition/groups` (see `competition.md`): one group per league team; unregister hard-deletes the `GroupTeam` row (re-registration starts unassigned); deleting a group unassigns its teams; deleting an edition deletes groups first.
    `Game` (`competition/games`) references `LeagueTeam` (home, away, forfeit) and `Group` with `Restrict` FKs.
- `LeagueTeamMember` — snapshot of a `TeamMember` (`userId`, `role`, `jerseyNumber`, `isHeadCoach`, optional `teamMemberId?`) into a league roster (soft-delete). Synced only in `REGISTRATION`; immutable in `ACTIVE`/`FINISHED`.

### Sub-modules

- `editions/league-editions.{routes,controller,validation,docs,policy}.ts` — public reads + authenticated endpoints (`GET /league-editions`, `/league-editions/me`, `/league-editions/:editionId/my-teams`, `/league-editions/:editionId/teams/:leagueTeamId`, roster edit endpoints).
  - `services/league-editions.service.ts` — public list/detail, my editions, my teams, team detail (reads never write).
  - `services/league-teams.service.ts` — registration only: list, eligible, register, unregister.
  - `services/league-roster.service.ts` — roster only: members, candidates, add, remove.
  - `league-editions.policy.ts` — single source of truth for register/unregister/roster-edit rules (`evaluateRegister`/`evaluateUnregister`/`evaluateRosterEdit` return a reason; services map it to errors via `throwDenial`).
- `editions/lib/league-edition.access.ts` — DB loaders that resolve the caller's roster role (`ADMIN`/`MANAGER`/`HEAD_COACH`/null) for a league team; `league-edition.head-coach-sync.ts` — auto-adds the head coach to league rosters (batched). Imported by `teams.service` (see Relationships).
- `editions/lib/league-edition.types.ts` — shared types (`LeagueEditionContext`, `LeagueTeamAccess`, `MyRosterRow`, roles); `league-edition.locks.ts` — edition lock fact loaders plus `lockLeagueEdition` & `lockLeagueTeams` (`SELECT ... FOR UPDATE`, lock order `league_editions` -> `league_teams` -> `league_groups`); `league-team.writes.ts` — shared atomic team registration helper (`registerLeagueTeamTx`) reused by `requests/league-registration`; `league-edition.players.ts` — one-team-per-edition player lookup; `league-edition.candidates.ts` — candidate filters, two-phase paging, `mapPublicCandidate`/`mapAdminCandidate`; `league-edition.roster-writes.ts` — roster write helpers (load/validate/persist).
- `editions/admin/edition/league-editions.admin.*` — admin CRUD + status (`/admin/league-editions`).
- `editions/admin/league-team/league-teams.admin.*` — admin registration + roster (`/admin/league-editions/:editionId/teams`, `/admin/league-editions/:editionId/eligible-teams` via a second router in the same file). `league-teams.admin.service.ts` composes shared core loaders/writes from `services/` with admin lock advisories and admin mappers; operations with no admin-specific response shape (`listEligibleTeams`, `unregisterTeam`, `removeMember`) delegate directly to the main services with `adminActor`.
- Edition responses include read-only format fields (`format`, `winPoints`, `lossPoints`, `groupRoundType`, `defaultQualifiersPerGroup`); format editing lives in `competition/format`. Nested edition references use `EditionSummary`.
- `editions/lib/` — pure rules (`isRosterWindowOpen`, `canEditByStatus`, age eligibility) + response mappers + lifecycle job.

### Responsibilities

- `GET /league-editions/me` accepts an optional `seriesId` filter. The "mine" rule is shared through `lib/league-edition.my-scope.ts` and `lib/league-edition.my-aggregate.ts`, and is also used by `GET /league-series/me` (which supports `status` incl. `PENDING_APPROVAL`, `seasonId`, `ageCategoryId`, `search`, plus `pendingRequestsCount` & `hasPendingRegistration`).
- Edition create takes `{ seriesId, seasonId, startDate?, endDate?, rosterDeadline?, registrationMode?, maxTeams?, minPlayersPerTeam?, maxPlayersPerTeam?, description? }`; the cutoff is resolved from the series' age category + season (missing → 400 `cutoffMissing`); the client never sends a cutoff id. The season and series of an edition are immutable (a different season is a new edition); update changes dates/deadline/description as well as limits (`maxTeams` >= active teams count, `maxPlayersPerTeam` >= `max(effectiveMin, maxCurrentPlayers)`) and `registrationMode` (blocked with 409 `registrationModeLock` while `pendingRequestsCount > 0`).
- Registration & roster limits: `maxTeams` applies equally to managers and admins (`EDITION_CAPACITY_FULL` 409 + `registerLock`); only `ACTIVE` `LeagueTeam` rows consume slots (`PENDING` requests do not). `maxPlayersPerTeam` applies to all actors including admins (`ROSTER_CAPACITY_FULL` 409 + `addPlayersLock`), and `minPlayersPerTeam` (default `1`) drives active-readiness (`checkActiveRequirements`) and `ROSTER_INCOMPLETE` advisories.
- Games guards: an edition with games can only move between `ACTIVE` and `FINISHED` (→ `INACTIVE`/`REGISTRATION` returns 409 `leagueEdition.hasGames`) and cannot be deleted (409 `leagueEdition.hasGames`).
- Status machine: status changes require `leagues.update`; → `ACTIVE` needs ≥ 2 teams each with ≥ `effectiveMin` (`minPlayersPerTeam ?? 1`) players (`checkActiveRequirements`). `REGISTRATION` requires a today-or-future deadline; clearing the deadline moves `REGISTRATION` back to `INACTIVE`.
- Lifecycle: `startLeagueEditionLifecycleJob` (startup + every ~90s) owns `REGISTRATION` → `ACTIVE` promotion in one batched pass (SQL date filter, grouped counts, conditional `updateMany`), 48h & 24h pre-deadline incomplete-roster reminders (`league_roster.deadline_reminder`), and post-deadline non-destructive alerts (`league_edition.activation_blocked` to admins + `league_roster.deadline_incomplete` to incomplete teams without deleting teams); reads never write. Write paths that move the deadline call `advanceLeagueEditionIfExpired` once after the update.
- Unregistering a team and removing players below `effectiveMin` are forbidden (409) in an `ACTIVE` edition (`evaluateUnregister` returns `UNREGISTER_IN_ACTIVE`; `leagueTeamPolicy` mirrors it for the ADMIN `unregister` flag).
- Unregistering a team is also blocked (409 `teamHasGames`) when that `LeagueTeam` has any game in the edition, regardless of game status.
- Admin team, member and candidate responses use `registerLock`, `unregisterLock` and `rosterLock` advisories; they never return `can` or `canToggle` flags. Admin edition responses expose `deleteLock` and `statusOptions`; these come from the pure lock builder. `deleteLock` counts only ACTIVE teams whose team is not DELETED, matching `teamsCount`.
- Unregister checks the edition status and game history inside `runReadCommittedTransaction` (`src/shared/transaction.ts`) after acquiring a league-team row lock via `lockLeagueTeams` (`lib/league-edition.locks.ts`).
- Registration checks: org ACTIVE + managed by caller, team ACTIVE, team has season roster; identity → status → window order.
- Roster: PLAYER age rule (`birthDate >= cutoff.minBirthDate` when `cutoff.minBirthDate !== null`; `null` means no age limit), one-team-per-edition for players; manager edits in `REGISTRATION` + before deadline, admin in `REGISTRATION`/`ACTIVE`.
- League head coach = the team's head coach (`isHeadCoach`, role `COACH`, `ACTIVE`) who has an `ACTIVE` league-roster row. Registering a team auto-adds its head coach to the roster; assigning/promoting a head coach at team level adds them to rosters of `REGISTRATION` editions. A manager/admin can deactivate that row, after which the head coach loses league access.
- Head coach may toggle COACH/PLAYER rows (in `REGISTRATION`, before the deadline) but never head-coach rows or their own (403 `headCoachRowManagerOnly`, or `ownRowLocked` for their own row via `lockReasonMessage`); cannot unregister the team. Regular coaches/players are view-only. Manager rules win when a user is both (policy in `league-editions.policy.ts` is pure; the service loads the facts).
- `GET /league-editions/me` returns `{ edition, myRoles, myTeamsCount }` with `edition` as `EditionSummary` (DB-paginated, no teams); per-edition teams come from `GET /league-editions/:editionId/my-teams`.
- Candidates are ordered selected → head coach → coaches → players (two-phase paging) and expose `leagueTeamMemberId`, `canToggle`, `toggleLock`, `eligible` and `ineligibility`; public members are ordered head coach → coaches → players → jersey. `toggleLock` and `ineligibility` are `Advisory` objects built by `lib/league-edition.advisories.ts` from the internal policy/rule codes; `null` means "no specific reason". Candidates list is viewable by any ACTIVE member of that league team; only outsiders get 403.
- Public roster is genuinely public (no ownership check) and exposes safe fields only; admin variants add phone + birth date.
- League-team list and detail apply a FINISHED exception: non-FINISHED reads filter `team.status != DELETED`, while FINISHED reads include DELETED teams and surface `teamStatus` (list) / `team.status` (detail) plus the `group` field.

## Relationships with other modules

- → age-categories: series belongs to a category (category delete blocked with 409 `hasSeries`); cutoff edit/delete is blocked while editions reference it (`inUse`).
- → seasons: via cutoff (`cutoff.season`); never a direct `seasonId` on the edition.
- → teams: roster is a snapshot on `LeagueTeamMember` with optional `teamMemberId?` referencing live `TeamMember`. Reverse: `teams.service` imports `lib/league-edition.head-coach-sync.ts` (same-transaction batch sync; one-directional, no cycle).
- → organizations: scoping via `managedOrgIds`.
- ← games/groups: reference `LeagueTeam`; planned stats will reference `LeagueTeam`/`LeagueTeamMember`.
