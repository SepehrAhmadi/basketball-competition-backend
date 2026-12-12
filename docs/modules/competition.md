# Competition

## Purpose

Owns the competition structure and scoring rules of a league edition. Stage 1 stores the
format as settings on the existing `LeagueEdition` row and exposes admin endpoints for
reading and replacing it. Later stages add groups, games, standings, brackets and
player stats under the same parent folder.

## Entities

- `LeagueEdition.format`, `winPoints`, `lossPoints`, `groupRoundType` and
  `defaultQualifiersPerGroup` hold the format settings.
- `Group` (`league_groups`: `leagueEditionId`, unique `leagueEditionId`+`name`,
  `qualifiersOverride`) and `GroupTeam` (`league_group_teams`: `groupId`,
  unique `leagueTeamId`). One group per league team; hard-deleted on
  unregister; group delete unassigns teams first.
  - `Game` (`games`: `leagueEditionId`, nullable `groupId`, nullable `bracketSeriesId`,
  nullable `gameNumberInSeries`, `homeLeagueTeamId`,
  `awayLeagueTeamId`, `status` `SCHEDULED`/`LIVE`/`FINISHED`/`CANCELED`,
  nullable `currentPeriod`, separate `scheduledDate` (`@db.Date`) and `scheduledTime` (`HH:mm`), scores,
  `resultType` `NORMAL`/`FORFEIT`, `forfeitLeagueTeamId`, `resultNote`,
  `cancelReason`, unique `rescheduledFromGameId`). FKs to `group`,
  `bracketSeries`, and `forfeitTeam` are `Restrict`: a game's group or series
  is permanent history.
- `PlayerGameStat` (`player_game_stats`: unique `gameId`+`leagueTeamMemberId`)
  and `GameEvent` (`game_events`: `period`, `eventType`, `pointsDelta`) hold
  per-player box-score totals and live scoresheet events (Stage 6).
- `Bracket` (`league_brackets`: unique `leagueEditionId`, `status` `DRAFT`/`PUBLISHED`,
  `size`, `totalRounds`), `BracketRound` (`bracket_rounds`: unique `bracketId`+`roundNumber`,
  `bestOf` 1/3/5/7), `BracketSeries` (`bracket_series`: unique `bracketId`+`roundNumber`+`slot`,
  nullable `teamALeagueTeamId`/`teamBLeagueTeamId`/`teamASeed`/`teamBSeed`/`winnerLeagueTeamId`,
  nullable `nextSeriesId` + `feedsIntoSlot`).
- Standings are computed on every read (never stored) from `FINISHED` games.
  Player game stats are Stage 6.

## Sub-modules

- `format/` — done.
  - `format/admin/` — `GET` / `PUT` `/admin/league-editions/:editionId/format` (routes,
    controller, service, validation, docs).
  - `format/lib/format.rules.ts` — pure constants, value lists, format
    normalization, `isGroupedFormat`, `getFormatLockReason`, value lists derived
    from the Prisma enums, and `evaluateFormatChange`
    (`HAS_GROUPS` / `TOO_MANY_GROUPS`); no Prisma or `AppError`.
- `groups/` — done.
  - `groups/admin/` — admin grouping endpoints (list, unassigned list,
    create, update, delete, assign/move, remove) with `groups.*` permissions.
  - `groups/groups.*` — public read `GET /league-editions/:editionId/groups`.
  - `groups/lib/` — pure `groups.rules.ts` (create/qualifier/issue rules,
    lock reason), `groups.advisories.ts` (issue/lock builders),
    `groups.access.ts` (league/group/team loaders; `loadAssignmentContext`
    runs them in parallel but reports errors in a fixed order),
    `groups.queries.ts` (`groupWithTeamsInclude`, derived `GroupWithTeams`,
    `countUnassigned`, counter-only `loadGroupSummaries`), `groups.mapper.ts`
    (`toGroupItem`, `toGroupTeamItem`).
- `games/` — done (Stages 3 & 5, group-stage & bracket games).
  - `games/games.*` + `games.validation.ts` — public read
    `GET /league-editions/:editionId/games[/:gameId]` (no `resultNote`/`cancelReason`;
    `teamStatus` only in `FINISHED` editions).
  - `games/admin/` — `GET` (admin `adminGamesListQuerySchema`: shared filters plus `resultPending`), `GET /:gameId`, `POST`, `PUT /:gameId` (schedule),
    `PATCH /:gameId/status`, `PUT` and `DELETE /:gameId/result`,
    `DELETE /:gameId` under `/admin/league-editions/:editionId/games`. Permissions:
    `games.view`, `games.create`, `games.update` (schedule, status),
    `games.result` (enter, edit, clear), `games.delete`.
  - `games/lib/` — `games.rules.ts` (pure: `evaluateGameActions`,
    `buildResultData`, `notSwappedGameIds`, pair quota, warnings),
    `games.advisories.ts` (lock/issue builders), `games.access.ts` (loaders,
    `assertGamesCreatable`, `throwGameDenial`), `games.queries.ts` (single
    include, `buildGamesWhere`, order, pair/summary queries),
    `games.mapper.ts` (`toPublicGameItem`, `toAdminGameItem`).
- `standings/` — done (Stage 4, leaf library, no routes of its own).
  - `standings/lib/standings.rules.ts` — pure `computeGroupStandings`
    (zeroed stats per team, only `FINISHED` group games, forfeits count as
    0/20, ties impossible so equal scores are ignored), FIBA Appendix D
    recursive tiebreak (table points, then over each tied block: head-to-head
    points, head-to-head difference, head-to-head `pointsFor`, overall
    difference, overall `pointsFor` — restarting from head-to-head on any
    still-tied subgroup whenever a step separates teams, then lower
    `leagueTeamId` fallback), gapless ranks, `TiedRun` detection, plus
    `expectedGroupGames` and `isGroupComplete`.
  - `standings/lib/standings.queries.ts` — one `loadFinishedGroupGames`
    query grouped in memory by `groupId`.
  - `standings/lib/standings.advisories.ts` — `UNRESOLVED_TIE` (`WARNING`)
    builder, one advisory per tied run.
  - `standings/lib/standings.build.ts` — `buildGroupsStandings` merges
    ranked rows with team items (`qualified = qualifiers !== null &&
    rank <= qualifiers`); tie issues only for complete groups.
  - `standings/standings.docs.ts` — `StandingRow` schema only.
  - Surfaced inside the existing group-list responses (public and admin);
    admin additionally carries `UNRESOLVED_TIE` in `issues`.
- `brackets/` — done (Stage 5).
  - `brackets/brackets.*` — public read `GET /league-editions/:editionId/bracket`
    (returns `bracket: null` while `DRAFT`).
  - `brackets/admin/` — `GET`, `GET /preview`, `POST`, `PATCH /rounds/:roundNumber`,
    `POST /swap`, `PATCH /status`, `DELETE` under `/admin/league-editions/:editionId/bracket`
    with `brackets.*` permissions.
  - `brackets/lib/` — pure `brackets.rules.ts` (`computeBracketSeeds`, `standardBracketOrder`,
    `buildBracketStructure` with Byes & best-effort same-group separation,
    `evaluateSeriesOutcome`, lock evaluators), `brackets.advisories.ts`,
    `brackets.access.ts`, `brackets.queries.ts`, `brackets.mapper.ts`,
    `brackets.progression.ts` (leaf progression + auto-cancel of excess `SCHEDULED` games).
- `player-stats/` — done (Stage 6: live scoresheet + post-game box-score stats; see `modules/stats.md`).

## Responsibilities

- Format responses return `{ edition, lock }`. Group and game list responses (admin and public) return `edition` as `EditionSummary`, not `format` or `league`.

- `PUT` replaces the whole format object. `groupRoundType` and
  `defaultQualifiersPerGroup` are required for group formats and ignored
  (stored as `null`) for `KNOCKOUT_ONLY`. `winPoints` and `lossPoints` are
  required (`winPoints` must exceed `lossPoints`) and are always stored. The
  DB defaults (2 / 1) only apply to new or not-yet-configured leagues.
- `format = null` means "not configured yet"; a league is created without a
  format because its team count is unknown at creation time.
- Format editing is allowed in `INACTIVE`, `REGISTRATION` and `ACTIVE` while no
  game or bracket exists. `FINISHED` is always locked for format changes.
- Admin responses expose `lock` (an `Advisory` with `code`, `severity`,
  `message`, `params`; `null` when editable) so the UI can show why editing is
  blocked; the admin format response has no `can` flag. Codes: `FINISHED`
  (`BLOCKER`), `HAS_GAMES` (`BLOCKER`), and `HAS_BRACKET` (`BLOCKER`). Render `lock.message`; use `lock.code` for icon/color.
  App-facing league responses keep their `can` flags.
- Permissions reuse `leagues.view` for `GET` and `leagues.update` for `PUT`; no
  new permission in Stage 1.
- `competition.view` is the page-level permission (frontend-enforced; no route requires it): it implies `leagues.view`, and `groups.view`, `games.view` and `brackets.view` depend on it.
- Groups use `groups.view` (implies `competition.view` + `leagues.view` + `league-teams.view`),
  `groups.create`, `groups.update` (assign/move/remove), `groups.delete`.
  Creation needs a group format (`GROUPS_KNOCKOUT` / `SINGLE_GROUP_KNOCKOUT`;
  409 otherwise, single-group limit for `SINGLE_GROUP_KNOCKOUT`). Editing is
  allowed in `INACTIVE`/`REGISTRATION`/`ACTIVE`; `FINISHED` returns 409 with
  a `BLOCKER` lock. Issues (`GROUP_TOO_SMALL`, `QUALIFIERS_EXCEED_TEAMS`,
  `TEAM_UNASSIGNED`) are always `WARNING` and never block saving.
  `GET .../groups/unassigned-teams` is a read and is allowed in every league
  status (including `FINISHED`).
  Switching format to `KNOCKOUT_ONLY` with groups, or to
  `SINGLE_GROUP_KNOCKOUT` with more than one group, returns 409.
- Group lock: once a group has games, its name and `qualifiersOverride` stay
  editable, but assign, move, remove and delete return 409 `group.hasGames`.
  Once a bracket exists, `qualifiersOverride` and group composition are locked
  (`BRACKET_EXISTS`, `qualifiersLock`); `name` stays editable.
  Re-assigning a team to the group it already belongs to is idempotent and is
  not blocked by the group lock.
- Row locks: competition writes use `runReadCommittedTransaction` (`src/shared/transaction.ts`) at `READ
  COMMITTED`; the global lock order is `league_teams` → `league_groups` → `league_brackets` → `bracket_series` → `games`.
  `assignTeam` first locks the league-team row with `lockLeagueTeams` (`leagues/editions/lib/league-edition.locks.ts`), verifies
  it is still ACTIVE, reads the current membership, then locks the union of the
  target and current groups with `lockGroups` (`competition/lib/competition.locks.ts`, ids sorted), re-reads membership,
  and if the team moved in between throws 409 `teamAssignConflict` (the client
  retries with fresh state); otherwise it checks `hasGames` and upserts.
  `createGame` first locks both league-team rows and verifies they remain ACTIVE,
  then locks the shared group, re-reads both memberships (409
  `teamAssignConflict` if a team moved), and checks the pair quota before insert.
  `removeTeam` also locks its league-team row before its group row. These locks
  serialize team moves, game creation, unregister and removal. `Serializable`
  is not used.
  Admin group items carry `lock` (`HAS_GAMES` or `null`) plus `gamesCount` (non-`CANCELED` games) and `finishedGamesCount` (status `FINISHED`), from one `game.groupBy` query (`loadGroupGameCounts`); the lock still counts all games including canceled.
- Games exist in `ACTIVE` leagues once format is set (group games require a
  group format and no bracket; bracket games require a ready `BracketSeries`
  with no winner yet and `< bestOf` non-canceled games). One pure function
  (`evaluateGameActions`) decides `schedule`, `start`, `cancel`, `result` and
  `delete`; its output feeds both the admin lock fields (`scheduleLock`,
  `startLock`, `cancelLock`, `resultLock`, `deleteLock`) and the service errors.
  Denials: `FINISHED`, `LEAGUE_NOT_ACTIVE`, `STATUS_LOCKED`, `HAS_REPLACEMENT`,
  `BRACKET_EXISTS`, `DEPENDENT_STARTED`.
- State machine: `SCHEDULED` → `LIVE`/`CANCELED`, `LIVE` → `CANCELED`; `FINISHED`
  only through result entry and back to `SCHEDULED` only through
  `DELETE .../result`; a `FINISHED` game is never canceled and a `CANCELED`
  game has no transitions (a replay is a new game with `rescheduledFromGameId`).
- Results: `NORMAL` (non-negative integer scores, no ties) or `FORFEIT` (stored
  as 0/20). Admin items carry `issues`: `RESULT_PENDING`, `UNSCHEDULED`
  (produced only for `SCHEDULED` and `LIVE` games), `HOME_AWAY_NOT_SWAPPED`
  (second game of a `DOUBLE_ROUND` pair with the same
  home team), `OUTSIDE_LEAGUE_PERIOD`. The list `summary` has zero-filled
  `byStatus`, `resultPending`, `unfinished` and `issues` (`UNFINISHED_GAMES`).
  The games list supports `search` (home or away team name, shared by public
  and admin, Persian-normalized) and admin-only `resultPending=true` (open
  `SCHEDULED`/`LIVE` games dated before today in Tehran, via
  `resultPendingWhere`, shared with the summary count).
- A league with games or a bracket can only move between `ACTIVE` and `FINISHED` (409
  `leagueEdition.hasGames` / `leagueEdition.hasBracket` otherwise) and cannot be deleted.
- Once a bracket exists, format changes, group composition, group `qualifiersOverride`,
  and group-stage game results are locked (`BRACKET_EXISTS` / `HAS_BRACKET`) until
  the bracket is deleted (allowed while no bracket game is `LIVE`/`FINISHED`).

## Relationships with other modules

- → `leagues`: one-way dependency. `competition` imports `leagues/editions/lib/*`
  helpers (`league-edition.locks.ts`, `league-edition.mapper.ts`, `league-edition.rules.ts`),
  shared param schemas from `src/shared/schemas.validation.ts` (`editionIdParamSchema`),
  and shared OpenAPI schemas from `src/swagger/edition-summary.docs.ts`, and reads/writes
  the `LeagueEdition` row. `leagues` never imports `competition`; it only exposes the
  competition columns in its own response through its own mapper.
- Chain (one-way): `format ← groups ← games ← standings ← brackets`.
  Game/group-existence checks use direct Prisma queries so `format` never
  imports from `games` or `groups`; `groups` imports format rules and league
  mappers only. `standings` is a leaf: it never imports from `groups` or
  `games`; `groups` consumes it. `brackets` consumes `computeGroupStandings`
  and `buildGroupsStandings`; `games.admin.service` imports only the leaf
  `brackets/lib/brackets.progression.ts` (never vice-versa, zero cycles).

See `competition-structure.md` for the Stage 1 decision record.
