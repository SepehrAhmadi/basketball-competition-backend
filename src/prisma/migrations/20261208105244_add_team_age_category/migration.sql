-- AlterTable
ALTER TABLE `teams` ADD COLUMN `age_category_id` INTEGER NULL;

-- CreateIndex
CREATE INDEX `teams_age_category_id_idx` ON `teams`(`age_category_id`);

-- AddForeignKey
ALTER TABLE `teams` ADD CONSTRAINT `teams_age_category_id_fkey` FOREIGN KEY (`age_category_id`) REFERENCES `age_categories`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
