# Roadmap (backend only)

- Leagues: series (identity + status ACTIVE/INACTIVE) and editions (one per season) done; league-teams, league-roster, competition format, groups, games, standings, brackets and live scoresheet/player game stats done; aggregate stat reports next.
- Series visibility: an INACTIVE series is hidden from every non-admin path, including `/me` lists and manager/head-coach paths. Only the admin panel sees it. Deactivation is blocked while an edition is REGISTRATION or ACTIVE.
- Seasons: a season referenced by any age-category cutoff or team-season membership cannot be deleted or deactivated. Public reads show active seasons only; admins with `seasons.view` also see inactive ones in both list and detail.
- Competition: format (Stage 1), groups (Stage 2), games (Stage 3), standings (Stage 4), brackets (Stage 5) and player-stats scoresheet (Stage 6) done. `HAS_GAMES` / `HAS_BRACKET` / `BRACKET_EXISTS` / `DEPENDENT_STARTED` enforce lock boundaries.
- Games: referee assignment endpoints remain.
- Stats: `player_game_stats` and `game_events` implemented; league/season leader and career report aggregations remain.
- Media: decide dedicated module vs current inline uploader + URL-string approach.
- Seasons: `deactivateExpiredSeasons()` respects the usage rule; scheduling it via cron remains outstanding.
- Permissions: `leagues.*`, `league-teams.*`, `league-roster.*`, `competition.*`, `groups.*`, `games.*`, `brackets.*`, `league-series.*` added; expand further as stats land.
