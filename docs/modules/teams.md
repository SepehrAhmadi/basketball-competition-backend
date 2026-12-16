# Teams

## Purpose

Manages teams and their per-season rosters of coaches and players.

## Entities

- `Team`, `TeamSeasonMember` (plus reads of `OrganizationManager`, `Season`, `User`, `UserRole`)

## Responsibilities

- Authenticated team list (`GET /`, optional `organizationId` filter) scoped to visible teams (admin: all; manager: managed organizations; others: member teams of the active season); detail/roster require `verifyJWT` + `attachActor` and return `can` flags (`teamPolicy` view gate, 404 before 403).
- Mutations require `verifyJWT` + `attachActor`; record checks via `teamPolicy`/`rosterPolicy` + `assertAllowed` with `can` on responses.
- Team create/update/soft-delete with Jalali `foundedDate` conversion and logo handling (server-generated URL, `basename` + prefix guard, orphan cleanup); org transfer requires managing the target org and, in one transaction, syncs the denormalized `TeamSeasonMember.organizationId` of every row of the team; `foundedDate` uses `jalaliPatchValue` (`null` clears, `undefined` keeps) on manager and admin routes; file helpers come from `utils/files.ts`; `admin/` adds status filter + `POST /:teamId/restore` (`teams.restore`).
- Roster read (resolved season — explicit `seasonId` or active — `status = ACTIVE`, user include) with top-level `can` (`assignHeadCoach/manageCoaches/managePlayers`), `myMembership` (when the caller has an active `TeamSeasonMember` row in that team/season, including `can.leave` + `leaveLock`), plus per-item `can { edit, delete }` (head-coach rows manager-only).
- Roster routes validate `:memberId` with `rosterMemberParamSchema` (400 on non-numeric ids).
- Roster add/update/remove & direct-add restriction: `POST /teams/:teamId/roster` only permits direct additions for `ADMIN` actors (via `/admin/teams/:teamId/roster`) or an Org Manager adding themselves (`req.userId === targetUserId`); all other app roster additions are rejected with `403` and must go through `POST /api/v1/requests` (`requests/membership`). Shared write helpers (`demoteOtherHeadCoaches`, `upsertTeamSeasonMember` with `fallbackNullJerseyOnConflict`) live in `teams/lib/team-roster.writes.ts` and are reused by `requests/membership`.
- Voluntary Self-Leave (`POST /teams/:teamId/roster/:memberId/leave`): allows an active member (`req.userId === member.userId`) to leave their own team-season roster when not locked. Pure denial logic (`getMemberLeaveDenial` in `teams/lib/team.rules.ts`), Prisma lock loader (`loadMemberLeaveDenials`, `loadMemberLeaveDenial`, `assertMemberLeavable` in `teams/lib/team.locks.ts`), and advisory builder (`buildMemberLeaveLock` in `teams/lib/team.advisories.ts`) enforce precedence: `SEASON_CLOSED` → `HAS_GAME_RECORDS` (`PlayerGameStat`/`GameEvent` in that team/season) → `IN_ACTIVE_LEAGUE` → `IN_FINISHED_LEAGUE` → `IN_REGISTRATION_LEAGUE` (only if the member is actually registered in `LeagueTeamMember` for a `REGISTRATION` edition; teams in `REGISTRATION` where the user is not yet in the league roster remain leavable) → `LAST_HEAD_COACH` (head coach cannot leave if `activeCoachCount <= 1`; regular coaches with `isHeadCoach = false` may leave even as sole coach). On success, `teams.controller.ts` dispatches `roster.member_left` via `notifyUserEvent` to org managers (+ active head coach when a `PLAYER` leaves), excluding the leaving user.
- Head-coach sync: `addRosterMember` (new/reactivated head coach) and `updateRosterMember` (promotion) call `syncHeadCoachToRegistrationLeagues` (from `leagues/lib/league.head-coach-sync.ts`, batched via `createMany`/`updateMany`) in the same transaction, adding the head coach to ACTIVE league registrations whose league is in `REGISTRATION` for that season. This is an intentional module-level dependency: teams imports the leagues helper, leagues never imports `teams.service` (no cycle).
- League guards: `isLockedByLeague` blocks remove and role/jersey updates with 409 `memberInActiveLeague` when the member is in an `ACTIVE`/`FINISHED` league roster; removes and role changes otherwise cascade-soft-delete the league roster rows.
- Team delete guard (`teams/lib/team.rules.ts` pure, `team.locks.ts` Prisma, `team.advisories.ts` builder): both `DELETE /teams/:teamId` and `DELETE /admin/teams/:teamId` return 409 when the team is in an open edition (`IN_OPEN_LEAGUE`) or has any game in any edition (`HAS_GAMES`), including canceled games; no admin bypass. Responses carry the corresponding `BLOCKER` lock and `can.delete` is false in either case. `HAS_GAMES` is reported first if both apply. Restoring or re-activating is done through `INACTIVE` status, not by deletion. `isLockedByLeague` continues to use `ROSTER_LOCKING_LEAGUE_STATUSES` from `leagues/editions/lib/league-edition.rules.ts`.

## Relationships with other modules

- → organizations: `organizationPolicy(actor, organizationId).createTeam` gates team create; `managedOrgIds` drives `teamPolicy`/`rosterPolicy` (shared FK, no service import).
- → seasons: resolves explicit `seasonId` or active season via `getActiveSeasonOrThrow`; roster rows carry `seasonId` (shared FK, no service import).
- → people: validates roster adds against `User` + `UserRole` (shared FK, no service import).
- → leagues: league roster is a selection of `TeamSeasonMember`; guards above keep selections consistent.
- Admin roster mutations (`admin/` controller) call `teams.service` directly with `adminActor` — no admin-service wrappers.
