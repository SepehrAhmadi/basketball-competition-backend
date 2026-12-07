-- CreateTable
CREATE TABLE `league_brackets` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `league_edition_id` INTEGER NOT NULL,
    `status` ENUM('DRAFT', 'PUBLISHED') NOT NULL DEFAULT 'DRAFT',
    `size` INTEGER NOT NULL,
    `total_rounds` INTEGER NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `league_brackets_league_edition_id_key`(`league_edition_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `bracket_rounds` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `bracket_id` INTEGER NOT NULL,
    `round_number` INTEGER NOT NULL,
    `best_of` INTEGER NOT NULL DEFAULT 1,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `bracket_rounds_bracket_id_round_number_key`(`bracket_id`, `round_number`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `bracket_series` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `bracket_id` INTEGER NOT NULL,
    `round_id` INTEGER NOT NULL,
    `round_number` INTEGER NOT NULL,
    `slot` INTEGER NOT NULL,
    `team_a_league_team_id` INTEGER NULL,
    `team_b_league_team_id` INTEGER NULL,
    `team_a_seed` INTEGER NULL,
    `team_b_seed` INTEGER NULL,
    `winner_league_team_id` INTEGER NULL,
    `next_series_id` INTEGER NULL,
    `feeds_into_slot` ENUM('A', 'B') NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `bracket_series_bracket_id_round_number_slot_key`(`bracket_id`, `round_number`, `slot`),
    INDEX `bracket_series_round_id_idx`(`round_id`),
    INDEX `bracket_series_next_series_id_idx`(`next_series_id`),
    INDEX `bracket_series_team_a_league_team_id_idx`(`team_a_league_team_id`),
    INDEX `bracket_series_team_b_league_team_id_idx`(`team_b_league_team_id`),
    INDEX `bracket_series_winner_league_team_id_idx`(`winner_league_team_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AlterTable
ALTER TABLE `games` ADD COLUMN `bracket_series_id` INTEGER NULL,
    ADD COLUMN `game_number_in_series` INTEGER NULL;

-- CreateIndex
CREATE INDEX `games_bracket_series_id_idx` ON `games`(`bracket_series_id`);

-- AddForeignKey
ALTER TABLE `league_brackets` ADD CONSTRAINT `league_brackets_league_edition_id_fkey` FOREIGN KEY (`league_edition_id`) REFERENCES `league_editions`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bracket_rounds` ADD CONSTRAINT `bracket_rounds_bracket_id_fkey` FOREIGN KEY (`bracket_id`) REFERENCES `league_brackets`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bracket_series` ADD CONSTRAINT `bracket_series_bracket_id_fkey` FOREIGN KEY (`bracket_id`) REFERENCES `league_brackets`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bracket_series` ADD CONSTRAINT `bracket_series_round_id_fkey` FOREIGN KEY (`round_id`) REFERENCES `bracket_rounds`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bracket_series` ADD CONSTRAINT `bracket_series_team_a_league_team_id_fkey` FOREIGN KEY (`team_a_league_team_id`) REFERENCES `league_teams`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bracket_series` ADD CONSTRAINT `bracket_series_team_b_league_team_id_fkey` FOREIGN KEY (`team_b_league_team_id`) REFERENCES `league_teams`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bracket_series` ADD CONSTRAINT `bracket_series_winner_league_team_id_fkey` FOREIGN KEY (`winner_league_team_id`) REFERENCES `league_teams`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bracket_series` ADD CONSTRAINT `bracket_series_next_series_id_fkey` FOREIGN KEY (`next_series_id`) REFERENCES `bracket_series`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `games` ADD CONSTRAINT `games_bracket_series_id_fkey` FOREIGN KEY (`bracket_series_id`) REFERENCES `bracket_series`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
