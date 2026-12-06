-- league_teams
ALTER TABLE `league_teams` DROP FOREIGN KEY `league_teams_league_id_fkey`;
ALTER TABLE `league_teams` CHANGE COLUMN `league_id` `league_edition_id` INTEGER NOT NULL;
ALTER TABLE `league_teams` RENAME INDEX `league_teams_league_id_team_id_key` TO `league_teams_league_edition_id_team_id_key`;
ALTER TABLE `league_teams` ADD CONSTRAINT `league_teams_league_edition_id_fkey`
  FOREIGN KEY (`league_edition_id`) REFERENCES `league_editions`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- league_groups
ALTER TABLE `league_groups` DROP FOREIGN KEY `league_groups_league_id_fkey`;
ALTER TABLE `league_groups` CHANGE COLUMN `league_id` `league_edition_id` INTEGER NOT NULL;
ALTER TABLE `league_groups` RENAME INDEX `league_groups_league_id_name_key` TO `league_groups_league_edition_id_name_key`;
ALTER TABLE `league_groups` ADD CONSTRAINT `league_groups_league_edition_id_fkey`
  FOREIGN KEY (`league_edition_id`) REFERENCES `league_editions`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- games
ALTER TABLE `games` DROP FOREIGN KEY `games_league_id_fkey`;
ALTER TABLE `games` CHANGE COLUMN `league_id` `league_edition_id` INTEGER NOT NULL;
ALTER TABLE `games` RENAME INDEX `games_league_id_idx` TO `games_league_edition_id_idx`;
ALTER TABLE `games` ADD CONSTRAINT `games_league_edition_id_fkey`
  FOREIGN KEY (`league_edition_id`) REFERENCES `league_editions`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
