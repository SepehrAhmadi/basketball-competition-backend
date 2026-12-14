-- CreateTable
CREATE TABLE `membership_requests` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `kind` ENUM('TEAM_INVITE') NOT NULL DEFAULT 'TEAM_INVITE',
    `status` ENUM('PENDING', 'ACCEPTED', 'REJECTED', 'CANCELED', 'EXPIRED') NOT NULL DEFAULT 'PENDING',
    `organization_id` INTEGER NOT NULL,
    `team_id` INTEGER NOT NULL,
    `season_id` INTEGER NOT NULL,
    `target_user_id` INTEGER NOT NULL,
    `requested_by_user_id` INTEGER NOT NULL,
    `role` ENUM('COACH', 'PLAYER') NOT NULL,
    `jersey_number` INTEGER NULL,
    `is_head_coach` BOOLEAN NOT NULL DEFAULT false,
    `note` VARCHAR(500) NULL,
    `response_note` VARCHAR(500) NULL,
    `responded_by_user_id` INTEGER NULL,
    `responded_at` DATETIME(3) NULL,
    `expires_at` DATETIME(3) NULL,
    `resulting_member_id` INTEGER NULL,
    `pending_key` VARCHAR(120) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `membership_requests_pending_key_key`(`pending_key`),
    INDEX `membership_requests_target_user_id_status_created_at_idx`(`target_user_id`, `status`, `created_at`),
    INDEX `membership_requests_requested_by_user_id_status_created_at_idx`(`requested_by_user_id`, `status`, `created_at`),
    INDEX `membership_requests_organization_id_status_created_at_idx`(`organization_id`, `status`, `created_at`),
    INDEX `membership_requests_team_id_season_id_status_idx`(`team_id`, `season_id`, `status`),
    INDEX `membership_requests_status_expires_at_idx`(`status`, `expires_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `membership_requests` ADD CONSTRAINT `membership_requests_organization_id_fkey` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `membership_requests` ADD CONSTRAINT `membership_requests_team_id_fkey` FOREIGN KEY (`team_id`) REFERENCES `teams`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `membership_requests` ADD CONSTRAINT `membership_requests_season_id_fkey` FOREIGN KEY (`season_id`) REFERENCES `seasons`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `membership_requests` ADD CONSTRAINT `membership_requests_target_user_id_fkey` FOREIGN KEY (`target_user_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `membership_requests` ADD CONSTRAINT `membership_requests_requested_by_user_id_fkey` FOREIGN KEY (`requested_by_user_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `membership_requests` ADD CONSTRAINT `membership_requests_responded_by_user_id_fkey` FOREIGN KEY (`responded_by_user_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `membership_requests` ADD CONSTRAINT `membership_requests_resulting_member_id_fkey` FOREIGN KEY (`resulting_member_id`) REFERENCES `team_season_members`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
