-- CreateTable
CREATE TABLE `organizers` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(191) NOT NULL,
    `slug` VARCHAR(100) NOT NULL,
    `organizer_type` ENUM('FEDERATION', 'REGIONAL_BOARD', 'CLUB_ACADEMY', 'INDEPENDENT') NOT NULL,
    `entity_kind` ENUM('LEGAL_ENTITY', 'INDIVIDUAL') NOT NULL DEFAULT 'LEGAL_ENTITY',
    `description` TEXT NULL,
    `logo_url` VARCHAR(191) NULL,
    `banner_url` VARCHAR(191) NULL,
    `province` VARCHAR(100) NULL,
    `city` VARCHAR(100) NULL,
    `phone` VARCHAR(30) NULL,
    `email` VARCHAR(191) NULL,
    `website` VARCHAR(255) NULL,
    `verification_badge` ENUM('NONE', 'VERIFIED', 'OFFICIAL') NOT NULL DEFAULT 'NONE',
    `auto_approve_leagues` BOOLEAN NOT NULL DEFAULT false,
    `status` ENUM('ACTIVE', 'SUSPENDED') NOT NULL DEFAULT 'ACTIVE',
    `created_by_user_id` INTEGER NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `organizers_slug_key`(`slug`),
    INDEX `organizers_status_organizer_type_idx`(`status`, `organizer_type`),
    INDEX `organizers_status_province_city_idx`(`status`, `province`, `city`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `organizer_members` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `organizer_id` INTEGER NOT NULL,
    `user_id` INTEGER NOT NULL,
    `is_owner` BOOLEAN NOT NULL DEFAULT false,
    `status` ENUM('ACTIVE', 'SUSPENDED') NOT NULL DEFAULT 'ACTIVE',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `organizer_members_user_id_status_idx`(`user_id`, `status`),
    INDEX `organizer_members_organizer_id_status_idx`(`organizer_id`, `status`),
    UNIQUE INDEX `organizer_members_organizer_id_user_id_key`(`organizer_id`, `user_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `platform_admins` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `user_id` INTEGER NOT NULL,
    `is_super_admin` BOOLEAN NOT NULL DEFAULT false,
    `status` ENUM('ACTIVE', 'SUSPENDED') NOT NULL DEFAULT 'ACTIVE',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `platform_admins_user_id_key`(`user_id`),
    INDEX `platform_admins_status_idx`(`status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `organizers` ADD CONSTRAINT `organizers_created_by_user_id_fkey` FOREIGN KEY (`created_by_user_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `organizer_members` ADD CONSTRAINT `organizer_members_organizer_id_fkey` FOREIGN KEY (`organizer_id`) REFERENCES `organizers`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `organizer_members` ADD CONSTRAINT `organizer_members_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `platform_admins` ADD CONSTRAINT `platform_admins_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- Non-destructive backfill of existing UserAdmin rows into PlatformAdmin (user_admins remains untouched)
INSERT IGNORE INTO `platform_admins` (`user_id`, `is_super_admin`, `status`, `created_at`, `updated_at`)
SELECT
    `user_id`,
    CASE WHEN `level` = 'SUPER_ADMIN' THEN true ELSE false END,
    'ACTIVE',
    `created_at`,
    CURRENT_TIMESTAMP(3)
FROM `user_admins`;
