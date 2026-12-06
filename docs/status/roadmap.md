# Roadmap (backend only)

- Leagues: series (identity + status ACTIVE/INACTIVE) and editions (one per season) done; league-teams, league-roster, competition format, groups, games and standings done; brackets and player stats next.
- Series visibility: an INACTIVE series is hidden from every non-admin path, including `/me` lists and manager/head-coach paths. Only the admin panel sees it. Deactivation is blocked while an edition is REGISTRATION or ACTIVE.
- Seasons: a season referenced by any age-category cutoff or team-season membership cannot be deleted or deactivated. Public reads show active seasons only; admins with `seasons.view` also see inactive ones in both list and detail.
- Competition: format (Stage 1), groups (Stage 2), games (Stage 3) and standings (Stage 4) done. `HAS_GAMES` locks format, group composition and league status/delete. Next: brackets (Stage 5, which also emits `DEPENDENT_STARTED`).
- Games: series and referee assignment endpoints remain.
- Stats: add atomic per-player-per-game table plus report aggregations.
- Media: decide dedicated module vs current inline uploader + URL-string approach.
- Seasons: `deactivateExpiredSeasons()` respects the usage rule; scheduling it via cron remains outstanding.
- Permissions: `leagues.*`, `league-teams.*`, `league-roster.*`, `competition.*`, `groups.*`, `games.*`, `league-series.*` added; expand further as games and stats land.
