-- AlterTable
ALTER TABLE `notifications` ADD COLUMN `organizer_id` INTEGER NULL,
    MODIFY `scope` ENUM('USER', 'ADMIN', 'ORGANIZER', 'PLATFORM_ADMIN') NOT NULL;

-- CreateIndex
CREATE INDEX `notifications_scope_organizer_id_created_at_idx` ON `notifications`(`scope`, `organizer_id`, `created_at`);

-- CreateIndex
CREATE INDEX `notifications_scope_organizer_id_required_permission_created_idx` ON `notifications`(`scope`, `organizer_id`, `required_permission`, `created_at`);

-- AddForeignKey
ALTER TABLE `notifications` ADD CONSTRAINT `notifications_organizer_id_fkey` FOREIGN KEY (`organizer_id`) REFERENCES `organizers`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
