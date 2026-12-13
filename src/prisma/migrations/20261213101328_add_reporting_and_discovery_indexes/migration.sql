-- CreateIndex
CREATE INDEX `games_status_scheduled_date_scheduled_time_idx` ON `games`(`status`, `scheduled_date`, `scheduled_time`);

-- CreateIndex
CREATE INDEX `games_league_edition_id_status_scheduled_date_idx` ON `games`(`league_edition_id`, `status`, `scheduled_date`);

-- CreateIndex
CREATE INDEX `organizations_status_name_idx` ON `organizations`(`status`, `name`);

-- CreateIndex
CREATE INDEX `player_game_stats_league_team_id_game_id_idx` ON `player_game_stats`(`league_team_id`, `game_id`);

-- CreateIndex
CREATE INDEX `team_season_members_user_id_status_idx` ON `team_season_members`(`user_id`, `status`);

-- CreateIndex
CREATE INDEX `teams_organization_id_status_idx` ON `teams`(`organization_id`, `status`);

-- CreateIndex
CREATE INDEX `teams_status_name_idx` ON `teams`(`status`, `name`);

-- RenameIndex
ALTER TABLE `league_teams` RENAME INDEX `league_teams_team_id_fkey` TO `league_teams_team_id_idx`;
