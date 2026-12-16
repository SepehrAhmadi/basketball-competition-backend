-- AlterTable
ALTER TABLE `league_editions` ADD COLUMN `deadline_blocked_notified_at` DATETIME(3) NULL,
    ADD COLUMN `max_players_per_team` INTEGER NULL,
    ADD COLUMN `max_teams` INTEGER NULL,
    ADD COLUMN `min_players_per_team` INTEGER NULL,
    ADD COLUMN `registration_mode` ENUM('OPEN', 'APPROVAL_REQUIRED') NOT NULL DEFAULT 'OPEN';

-- AlterTable
ALTER TABLE `league_teams` ADD COLUMN `deadline_incomplete_notified_at` DATETIME(3) NULL,
    ADD COLUMN `reminder_24h_sent_at` DATETIME(3) NULL,
    ADD COLUMN `reminder_48h_sent_at` DATETIME(3) NULL;

-- CreateTable
CREATE TABLE `league_registration_requests` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `league_edition_id` INTEGER NOT NULL,
    `team_id` INTEGER NOT NULL,
    `organization_id` INTEGER NOT NULL,
    `requested_by_user_id` INTEGER NOT NULL,
    `status` ENUM('PENDING', 'APPROVED', 'REJECTED', 'CANCELED', 'EXPIRED') NOT NULL DEFAULT 'PENDING',
    `note` VARCHAR(500) NULL,
    `response_note` VARCHAR(500) NULL,
    `reviewed_by_user_id` INTEGER NULL,
    `reviewed_at` DATETIME(3) NULL,
    `resulting_league_team_id` INTEGER NULL,
    `pending_key` VARCHAR(120) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `league_registration_requests_pending_key_key`(`pending_key`),
    INDEX `league_registration_requests_league_edition_id_status_create_idx`(`league_edition_id`, `status`, `created_at`),
    INDEX `league_registration_requests_status_created_at_idx`(`status`, `created_at`),
    INDEX `league_registration_requests_organization_id_status_created__idx`(`organization_id`, `status`, `created_at`),
    INDEX `league_registration_requests_requested_by_user_id_status_cre_idx`(`requested_by_user_id`, `status`, `created_at`),
    INDEX `league_registration_requests_team_id_league_edition_id_statu_idx`(`team_id`, `league_edition_id`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `league_registration_requests` ADD CONSTRAINT `league_registration_requests_league_edition_id_fkey` FOREIGN KEY (`league_edition_id`) REFERENCES `league_editions`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `league_registration_requests` ADD CONSTRAINT `league_registration_requests_team_id_fkey` FOREIGN KEY (`team_id`) REFERENCES `teams`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `league_registration_requests` ADD CONSTRAINT `league_registration_requests_organization_id_fkey` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `league_registration_requests` ADD CONSTRAINT `league_registration_requests_requested_by_user_id_fkey` FOREIGN KEY (`requested_by_user_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `league_registration_requests` ADD CONSTRAINT `league_registration_requests_reviewed_by_user_id_fkey` FOREIGN KEY (`reviewed_by_user_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `league_registration_requests` ADD CONSTRAINT `league_registration_requests_resulting_league_team_id_fkey` FOREIGN KEY (`resulting_league_team_id`) REFERENCES `league_teams`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
