# Reports (`reports`)

## Purpose

Provides aggregated basketball statistics, leaderboards, single-game records, admin analytical reports, and data-integrity audits across seasons, age categories, league series, league editions, organizations, teams, and Jalali date ranges.

## Public Endpoints (`/api/v1/reports`)

- `GET /leaders/players`: ranked player leaders (`metric`: `eff`, `ppg`, `rpg`, `apg`, `spg`, `bpg`, `fgPct`, `fg3Pct`, `ftPct`), scope filters (`seasonId`, `ageCategoryId`, `seriesId`, `editionId`), `minGames`, `minAttempts`, optional `search` (`u.full_name LIKE ... ESCAPE '|'`), paginated.
- `GET /leaders/teams`: ranked team leaders (`metric`: `winPct`, `ppgFor`, `ppgAgainst`, `pointDiff`, `trb`, `ast`, `fgPct`, `fg3Pct`), scope filters, `minGames`, optional `search` (`t.name` or `o.name`), paginated.
- `GET /records`: single-game player highs (`mostPoints`, `mostRebounds`, `mostAssists`, `mostSteals`, `mostBlocks`, `mostThreePointers`, `highestEfficiency`) and match highs (`highestScoringGame`, `closestGame`, `largestMarginGame`).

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
