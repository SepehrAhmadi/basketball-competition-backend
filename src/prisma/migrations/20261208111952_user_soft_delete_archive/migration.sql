-- AlterTable
ALTER TABLE `users` ADD COLUMN `archived_email` VARCHAR(191) NULL,
    ADD COLUMN `archived_national_id` VARCHAR(191) NULL,
    ADD COLUMN `archived_phone` VARCHAR(191) NULL,
    ADD COLUMN `deleted_at` DATETIME(3) NULL,
    MODIFY `phone` VARCHAR(191) NULL,
    MODIFY `email` VARCHAR(191) NULL;

-- CreateIndex
CREATE INDEX `users_archived_phone_idx` ON `users`(`archived_phone`);

-- CreateIndex
CREATE INDEX `users_archived_email_idx` ON `users`(`archived_email`);

-- CreateIndex
CREATE INDEX `users_archived_national_id_idx` ON `users`(`archived_national_id`);
