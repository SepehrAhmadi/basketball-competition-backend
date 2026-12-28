# Reports (`reports`)

## Purpose

Provides aggregated basketball statistics, leaderboards, single-game records, admin analytical reports, and data-integrity audits across seasons, age categories, league series, league editions, organizations, teams, and Jalali date ranges.

## Public Endpoints (`/api/v1/reports`)

- `GET /leaders/players`: ranked player leaders (`metric`: `eff`, `ppg`, `rpg`, `apg`, `spg`, `bpg`, `fgPct`, `fg3Pct`, `ftPct`), scope filters (`organizerId`, `province`, `city`, `seasonId` *requires `organizerId`*, `ageCategoryId`, `seriesId`, `editionId`, `dateFrom`, `dateTo`), `minGames`, `minAttempts`, optional `search` (`u.full_name LIKE ... ESCAPE '|'`), paginated. Excludes `SUSPENDED` organizers.
- `GET /leaders/teams`: ranked team leaders (`metric`: `winPct`, `ppgFor`, `ppgAgainst`, `pointDiff`, `trb`, `ast`, `fgPct`, `fg3Pct`), same scope filters (`seasonId` *requires `organizerId`*), `minGames`, optional `search` (`t.name` or `o.name`), paginated. Excludes `SUSPENDED` organizers.
- `GET /records`: single-game player highs (`mostPoints`, `mostRebounds`, `mostAssists`, `mostSteals`, `mostBlocks`, `mostThreePointers`, `highestEfficiency`) and match highs (`highestScoringGame`, `closestGame`, `largestMarginGame`). Supports same scope filters (`seasonId` *requires `organizerId`*).

## Organizer Dashboard & Reports (`/api/v1/organizer/dashboard`, `/api/v1/organizer/reports`)

Protected by `verifyJWT` + `resolveOrganizerContext` (`X-Organizer-Id`) + `verifyOrganizerPermission(...)`, 100% scoped to `organizerId`:

- `GET /api/v1/organizer/dashboard` (`reports.view`, standalone `src/modules/dashboard/organizer/`): tenant-scoped `activeSeason`, 8 overview KPIs (participating active clubs/teams/players/coaches, editions, live/finished games), 4 audit alert counts, `todayGames`, and `games.{live, upcoming, finished}`.
- `GET /api/v1/organizer/reports/players` (`reports.view`): tenant-scoped player stats table (`mode`, `sortBy`, `sortDir`, `search`, scope + Jalali dates); player team/org context hydrated from `leagueTeamMember` scoped to `organizerId`.
- `GET /api/v1/organizer/reports/players/:userId/game-log` (`reports.view`): per-game log scoped to `organizerId` (returns `404` if user has no active participation in this organizer; includes draft/inactive editions of this organizer).
- `GET /api/v1/organizer/reports/teams` (`reports.view`): tenant-scoped team stats table.
- `GET /api/v1/organizer/reports/teams/:teamId/detail` (`reports.view`): team summary + roster stats + games scoped to `organizerId` (`404` if team does not participate in this organizer).
- `GET /api/v1/organizer/reports/competitions` (`reports.view`): tenant-scoped game status breakdown, shooting/scoring averages, records, and edition summary rows.
- `GET /api/v1/organizer/reports/organizations` (`reports.view`): clubs participating in this organizer's editions with counts and W-L computed strictly inside `organizerId`.
- `GET /api/v1/organizer/reports/audit` (`reports.audit.view`): tenant-scoped data-integrity audit report.

## Admin Endpoints (`/api/v1/admin/reports`)

Protected by `verifyJWT` + `verifyAdminLevel("ADMIN", "SUPER_ADMIN")`:

- `GET /dashboard` (`reports.view`): active season, 7 overview KPIs, 4 audit alert counts, today's games.
- `GET /players` (`reports.view`): full player stats table with `mode` (`perGame` | `total`), `sortBy`, `sortDir`, `search`, scope + Jalali date range filters.
- `GET /players/:userId/game-log` (`reports.view`): per-game box-score log for a player within scope.
- `GET /teams` (`reports.view`): full team stats table with `mode`, `sortBy`, `sortDir`, `search`, scope + date filters.
- `GET /teams/:teamId/detail` (`reports.view`): detailed team summary + roster stats in scope.
- `GET /competitions` (`reports.view`): game status breakdown, shooting/scoring averages, records, and per-edition summary rows.
- `GET /organizations` (`reports.view`): organization comparison report with teams, editions, players, coaches, and W-L records.
- `GET /audit` (`reports.audit.view`): operational & data-integrity audit (`finishedWithoutStats`, `scoreMismatches`, `overdueScheduled`, `forfeits`, `highFoulPlayers`).

## Rules & Performance

- **Player GP Rule**: a game counts as `GP` only when `g.status = 'FINISHED'`, `g.result_type = 'NORMAL'`, and the player genuinely appeared (`is_starter = 1`, any non-zero stat counter, or a `SUB_IN` event in `game_events`).
- **Indexes**: migration `20261213101328_add_reporting_and_discovery_indexes` adds composite indexes on `games`, `player_game_stats`, `game_events`, `teams`, and `organizations` for fast SQL aggregations and directory search.
