# Stats (`competition/player-stats`)

## Purpose

Owns live basketball scoresheet tracking (`GameEvent`) and atomic per-player-per-game box-score statistics (`PlayerGameStat`), serving both live `LIVE` games (lineup/substitutions, period tracking, instant event recording/undo, finish with bracket progression) and post-game manual box-score entry/edits for `FINISHED` (`NORMAL`) games.

## Entities

- `PlayerGameStat` (`player_game_stats`): one row per `(gameId, leagueTeamMemberId)` storing `isStarter`, `isOnCourt`, shooting counters (`fg2m/fg2a`, `fg3m/fg3a`, `ftm/fta`), `orb`, `drb`, `ast`, `stl`, `blk`, `tov`, `pf`, and `points`. Indexed by `[gameId, leagueTeamId]` and `[leagueTeamMemberId]` for future season/league/career aggregations.
- `GameEvent` (`game_events`): append-only play-by-play action log (`period`, `eventType` from `GameEventType`, `pointsDelta`, `createdByUserId`, `createdAt`) used for live undo, quarter-by-quarter score/foul breakdown, and substitutions.

## Responsibilities

- Public read (`GET /league-editions/:editionId/games/:gameId/scoresheet`): returns `edition`, `game`, `quarterScores`, `onCourt` (populated only when `LIVE`), `teamStats`, and `boxScore` (with player summary including `jerseyNumber`, `photoUrl`, `age`, `position`, `height`). Respects `hideInactiveFrom` and `PUBLISHED` bracket visibility. No admin fields.
- Admin endpoints (`/admin/league-editions/:editionId/games/:gameId/scoresheet`, gated by `games.view` for `GET` and `games.result` for mutations):
  - `GET /`: full scoresheet + `rosters`, `recentEvents`, `hasLiveEvents`, `liveLock`, `statsLock`, `issues` (`STATS_SCORE_MISMATCH`, `LINEUP_INCOMPLETE`).
  - `PUT /lineup`: `SET_STARTERS` (1..5 active players) or `SUBSTITUTE` (swaps on-court player or fills open slot up to 5).
  - `PATCH /period`: updates `Game.currentPeriod` (`1..4` for Q1..Q4, `5+` for OT).
  - `POST /events` / `DELETE /events/:eventId`: records or undoes stat events atomically inside `runReadCommittedTransaction` with `lockGame`, keeping `PlayerGameStat` and `Game.homeScore`/`awayScore` synchronized.
  - `POST /finish`: finishes a `LIVE` game (`NORMAL`, ties rejected, clears `isOnCourt`) and runs `syncBracketSeriesProgression` for bracket games.
  - `PUT /stats`: bulk upsert of `PlayerGameStat` for `FINISHED` (`NORMAL`) games; allowed even after bracket creation/progression (as long as the edition is not `FINISHED`) and emits `STATS_SCORE_MISMATCH` (`WARNING`) without blocking save if totals differ from the official game score.

## Relationships with other modules

- Lives under `competition/player-stats/` and reuses `competition/lib/` (`competition.access.ts`, `competition.locks.ts`), `games/lib/` (`games.queries.ts`, `games.mapper.ts`, `games.rules.ts`, `games.access.ts`), and `brackets/lib/brackets.progression.ts`.
- `games/admin/games.admin.service.ts` initializes `currentPeriod = 1` when starting a game, clears `isOnCourt` on `NORMAL` finish, and deletes `GameEvent`/`PlayerGameStat` when setting `FORFEIT` or clearing a result.
