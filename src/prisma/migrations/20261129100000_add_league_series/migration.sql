-- CreateTable
CREATE TABLE `league_series` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(191) NOT NULL,
    `age_category_id` INTEGER NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `league_series_age_category_id_name_key`(`age_category_id`, `name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `league_series` ADD CONSTRAINT `league_series_age_category_id_fkey`
  FOREIGN KEY (`age_category_id`) REFERENCES `age_categories`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- Backfill: one series per (normalized name, age category). Arabic ي/ك are normalized to Persian ی/ک.
INSERT INTO `league_series` (`name`, `age_category_id`, `updated_at`)
SELECT t.`normalized_name`, t.`age_category_id`, NOW(3)
FROM (
  SELECT REPLACE(REPLACE(TRIM(l.`name`), 'ي', 'ی'), 'ك', 'ک') AS `normalized_name`,
         c.`age_category_id` AS `age_category_id`
  FROM `leagues` l
  JOIN `age_category_cutoffs` c ON c.`id` = l.`age_category_cutoff_id`
) t
GROUP BY t.`normalized_name`, t.`age_category_id`;

-- AlterTable
ALTER TABLE `leagues` ADD COLUMN `series_id` INTEGER NULL;

-- Backfill: link every existing edition to its series.
UPDATE `leagues` l
JOIN `age_category_cutoffs` c ON c.`id` = l.`age_category_cutoff_id`
JOIN `league_series` s
  ON s.`name` = REPLACE(REPLACE(TRIM(l.`name`), 'ي', 'ی'), 'ك', 'ک')
 AND s.`age_category_id` = c.`age_category_id`
SET l.`series_id` = s.`id`;

-- Fails loudly if any row was not backfilled.
ALTER TABLE `leagues` MODIFY `series_id` INTEGER NOT NULL;

-- The old unique (cutoff_id, name) guarantees at most one edition per (category, name, season),
-- so this unique cannot be violated by the backfill.
CREATE UNIQUE INDEX `league_editions_series_id_age_category_cutoff_id_key`
  ON `leagues`(`series_id`, `age_category_cutoff_id`);

-- Index backing the cutoff FK (required before the old unique can be dropped later).
CREATE INDEX `league_editions_age_category_cutoff_id_idx` ON `leagues`(`age_category_cutoff_id`);

-- AddForeignKey
ALTER TABLE `leagues` ADD CONSTRAINT `league_editions_series_id_fkey`
  FOREIGN KEY (`series_id`) REFERENCES `league_series`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
