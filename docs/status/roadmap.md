# Roadmap (backend only)

- Leagues: series (identity + status ACTIVE/INACTIVE) and editions (one per season) done; league-teams, league-roster, competition format, groups, games, standings, brackets, live scoresheet/player game stats, home/schedule/directory/public profiles, and public + admin aggregate reports done.
- Series visibility: an INACTIVE series is hidden from every non-admin path, including `/me` lists and manager/head-coach paths. Only the admin panel sees it. Deactivation is blocked while an edition is REGISTRATION or ACTIVE.
- Seasons: a season referenced by any age-category cutoff or team-season membership cannot be deleted or deactivated. Public reads show active seasons only; admins with `seasons.view` also see inactive ones in both list and detail.
- Competition: format (Stage 1), groups (Stage 2), games (Stage 3), standings (Stage 4), brackets (Stage 5) and player-stats scoresheet (Stage 6) done. `HAS_GAMES` / `HAS_BRACKET` / `BRACKET_EXISTS` / `DEPENDENT_STARTED` enforce lock boundaries.
- Games: referee assignment endpoints remain.
- Stats & Reports: `player_game_stats`, `game_events`, public leaderboards/records (with search), and admin reports/audit done; lightweight in-memory caching (`lru-cache`) planned for heavy read endpoints (`/home`, `standings`, `/reports`, public dropdowns), ready to swap to Redis later if multi-instance scaling is needed.
- Security & Operations: `helmet`, `TRUST_PROXY` config, tiered `express-rate-limit` presets, `GET /health`, Zod env validation (`env.config.ts`), global Prisma error handling, and overlap-safe `JobScheduler` with graceful shutdown done.
- Deployment Architecture (R&D decided, not yet implemented): keep `test` on Render free + TiDB Cloud; target production MVP on a single Linux VPS with Nginx reverse proxy + Docker Compose (Backend, MariaDB, Frontend, Admin — Admin can run as static SPA in Nginx). Continue native Windows development locally (do not run Docker Desktop on the current 2-core / low-`C:`-space laptop). Next steps when ready: `lru-cache` layer, `Dockerfile`/`docker-compose.yml`, and `nginx.conf`.
- Media: decide dedicated module vs current inline uploader + URL-string approach.
- Seasons: `deactivateExpiredSeasons()` respects the usage rule; scheduling it via cron remains outstanding.
- Permissions: `leagues.*`, `league-teams.*`, `league-roster.*`, `competition.*`, `groups.*`, `games.*`, `brackets.*`, `league-series.*`, `reports.view`, `reports.audit.view` added.
