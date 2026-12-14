-- CreateTable
CREATE TABLE `player_positions` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `player_id` INTEGER NOT NULL,
    `position` ENUM('PG', 'SG', 'SF', 'PF', 'C') NOT NULL,

    UNIQUE INDEX `player_positions_player_id_position_key`(`player_id`, `position`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `player_positions` ADD CONSTRAINT `player_positions_player_id_fkey` FOREIGN KEY (`player_id`) REFERENCES `players`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- Migrate existing valid single positions before dropping the legacy column
INSERT IGNORE INTO `player_positions` (`player_id`, `position`)
SELECT `id`, UPPER(TRIM(`position`))
FROM `players`
WHERE `position` IS NOT NULL
  AND UPPER(TRIM(`position`)) IN ('PG', 'SG', 'SF', 'PF', 'C');

-- AlterTable
ALTER TABLE `players` DROP COLUMN `position`;
