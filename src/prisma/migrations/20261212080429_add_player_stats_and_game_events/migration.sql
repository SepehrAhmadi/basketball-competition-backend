-- AlterTable
ALTER TABLE `games` ADD COLUMN `current_period` INTEGER NULL;

-- CreateTable
CREATE TABLE `player_game_stats` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `game_id` INTEGER NOT NULL,
    `league_team_id` INTEGER NOT NULL,
    `league_team_member_id` INTEGER NOT NULL,
    `is_starter` BOOLEAN NOT NULL DEFAULT false,
    `is_on_court` BOOLEAN NOT NULL DEFAULT false,
    `fg2m` INTEGER NOT NULL DEFAULT 0,
    `fg2a` INTEGER NOT NULL DEFAULT 0,
    `fg3m` INTEGER NOT NULL DEFAULT 0,
    `fg3a` INTEGER NOT NULL DEFAULT 0,
    `ftm` INTEGER NOT NULL DEFAULT 0,
    `fta` INTEGER NOT NULL DEFAULT 0,
    `orb` INTEGER NOT NULL DEFAULT 0,
    `drb` INTEGER NOT NULL DEFAULT 0,
    `ast` INTEGER NOT NULL DEFAULT 0,
    `stl` INTEGER NOT NULL DEFAULT 0,
    `blk` INTEGER NOT NULL DEFAULT 0,
    `tov` INTEGER NOT NULL DEFAULT 0,
    `pf` INTEGER NOT NULL DEFAULT 0,
    `points` INTEGER NOT NULL DEFAULT 0,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `player_game_stats_game_id_league_team_id_idx`(`game_id`, `league_team_id`),
    INDEX `player_game_stats_league_team_member_id_idx`(`league_team_member_id`),
    UNIQUE INDEX `player_game_stats_game_id_league_team_member_id_key`(`game_id`, `league_team_member_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `game_events` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `game_id` INTEGER NOT NULL,
    `league_team_id` INTEGER NOT NULL,
    `league_team_member_id` INTEGER NOT NULL,
    `period` INTEGER NOT NULL,
    `event_type` ENUM('TWO_PT_MADE', 'TWO_PT_MISS', 'THREE_PT_MADE', 'THREE_PT_MISS', 'FT_MADE', 'FT_MISS', 'OFF_REBOUND', 'DEF_REBOUND', 'ASSIST', 'STEAL', 'BLOCK', 'TURNOVER', 'PERSONAL_FOUL', 'SUB_IN', 'SUB_OUT') NOT NULL,
    `points_delta` INTEGER NOT NULL DEFAULT 0,
    `created_by_user_id` INTEGER NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `game_events_game_id_period_idx`(`game_id`, `period`),
    INDEX `game_events_game_id_id_idx`(`game_id`, `id`),
    INDEX `game_events_league_team_member_id_idx`(`league_team_member_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `player_game_stats` ADD CONSTRAINT `player_game_stats_game_id_fkey` FOREIGN KEY (`game_id`) REFERENCES `games`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `player_game_stats` ADD CONSTRAINT `player_game_stats_league_team_id_fkey` FOREIGN KEY (`league_team_id`) REFERENCES `league_teams`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `player_game_stats` ADD CONSTRAINT `player_game_stats_league_team_member_id_fkey` FOREIGN KEY (`league_team_member_id`) REFERENCES `league_team_members`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `game_events` ADD CONSTRAINT `game_events_game_id_fkey` FOREIGN KEY (`game_id`) REFERENCES `games`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `game_events` ADD CONSTRAINT `game_events_league_team_id_fkey` FOREIGN KEY (`league_team_id`) REFERENCES `league_teams`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `game_events` ADD CONSTRAINT `game_events_league_team_member_id_fkey` FOREIGN KEY (`league_team_member_id`) REFERENCES `league_team_members`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `game_events` ADD CONSTRAINT `game_events_created_by_user_id_fkey` FOREIGN KEY (`created_by_user_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
