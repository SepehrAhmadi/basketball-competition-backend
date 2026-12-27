-- CreateTable
CREATE TABLE `organizer_roles` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `organizer_id` INTEGER NOT NULL,
    `name` VARCHAR(100) NOT NULL,
    `description` VARCHAR(500) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `organizer_roles_organizer_id_idx`(`organizer_id`),
    UNIQUE INDEX `organizer_roles_organizer_id_name_key`(`organizer_id`, `name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `organizer_role_permissions` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `organizer_role_id` INTEGER NOT NULL,
    `permission` VARCHAR(80) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `organizer_role_permissions_organizer_role_id_idx`(`organizer_role_id`),
    UNIQUE INDEX `organizer_role_permissions_organizer_role_id_permission_key`(`organizer_role_id`, `permission`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `organizer_member_roles` (
    `organizer_member_id` INTEGER NOT NULL,
    `organizer_role_id` INTEGER NOT NULL,
    `assigned_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `organizer_member_roles_organizer_role_id_idx`(`organizer_role_id`),
    PRIMARY KEY (`organizer_member_id`, `organizer_role_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `organizer_member_invites` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `organizer_id` INTEGER NOT NULL,
    `target_user_id` INTEGER NOT NULL,
    `invited_by_user_id` INTEGER NOT NULL,
    `status` ENUM('PENDING', 'ACCEPTED', 'REJECTED', 'CANCELED', 'EXPIRED') NOT NULL DEFAULT 'PENDING',
    `note` VARCHAR(500) NULL,
    `response_note` VARCHAR(500) NULL,
    `responded_at` DATETIME(3) NULL,
    `expires_at` DATETIME(3) NULL,
    `resulting_member_id` INTEGER NULL,
    `pending_key` VARCHAR(120) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `organizer_member_invites_pending_key_key`(`pending_key`),
    INDEX `organizer_member_invites_target_user_id_status_created_at_idx`(`target_user_id`, `status`, `created_at`),
    INDEX `organizer_member_invites_organizer_id_status_created_at_idx`(`organizer_id`, `status`, `created_at`),
    INDEX `organizer_member_invites_status_expires_at_idx`(`status`, `expires_at`),
    INDEX `organizer_member_invites_invited_by_user_id_idx`(`invited_by_user_id`),
    INDEX `organizer_member_invites_resulting_member_id_idx`(`resulting_member_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `organizer_member_invite_roles` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `invite_id` INTEGER NOT NULL,
    `organizer_role_id` INTEGER NULL,
    `role_name_snapshot` VARCHAR(100) NOT NULL,

    INDEX `organizer_member_invite_roles_organizer_role_id_idx`(`organizer_role_id`),
    UNIQUE INDEX `organizer_member_invite_roles_invite_id_organizer_role_id_key`(`invite_id`, `organizer_role_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `platform_roles` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(100) NOT NULL,
    `description` VARCHAR(500) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `platform_roles_name_key`(`name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `platform_role_permissions` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `platform_role_id` INTEGER NOT NULL,
    `permission` VARCHAR(80) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `platform_role_permissions_platform_role_id_idx`(`platform_role_id`),
    UNIQUE INDEX `platform_role_permissions_platform_role_id_permission_key`(`platform_role_id`, `permission`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `platform_admin_roles` (
    `platform_admin_id` INTEGER NOT NULL,
    `platform_role_id` INTEGER NOT NULL,
    `assigned_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `platform_admin_roles_platform_role_id_idx`(`platform_role_id`),
    PRIMARY KEY (`platform_admin_id`, `platform_role_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `organizer_roles` ADD CONSTRAINT `organizer_roles_organizer_id_fkey` FOREIGN KEY (`organizer_id`) REFERENCES `organizers`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `organizer_role_permissions` ADD CONSTRAINT `organizer_role_permissions_organizer_role_id_fkey` FOREIGN KEY (`organizer_role_id`) REFERENCES `organizer_roles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `organizer_member_roles` ADD CONSTRAINT `organizer_member_roles_organizer_member_id_fkey` FOREIGN KEY (`organizer_member_id`) REFERENCES `organizer_members`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `organizer_member_roles` ADD CONSTRAINT `organizer_member_roles_organizer_role_id_fkey` FOREIGN KEY (`organizer_role_id`) REFERENCES `organizer_roles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `organizer_member_invites` ADD CONSTRAINT `organizer_member_invites_organizer_id_fkey` FOREIGN KEY (`organizer_id`) REFERENCES `organizers`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `organizer_member_invites` ADD CONSTRAINT `organizer_member_invites_target_user_id_fkey` FOREIGN KEY (`target_user_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `organizer_member_invites` ADD CONSTRAINT `organizer_member_invites_invited_by_user_id_fkey` FOREIGN KEY (`invited_by_user_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `organizer_member_invites` ADD CONSTRAINT `organizer_member_invites_resulting_member_id_fkey` FOREIGN KEY (`resulting_member_id`) REFERENCES `organizer_members`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `organizer_member_invite_roles` ADD CONSTRAINT `organizer_member_invite_roles_invite_id_fkey` FOREIGN KEY (`invite_id`) REFERENCES `organizer_member_invites`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `organizer_member_invite_roles` ADD CONSTRAINT `organizer_member_invite_roles_organizer_role_id_fkey` FOREIGN KEY (`organizer_role_id`) REFERENCES `organizer_roles`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `platform_role_permissions` ADD CONSTRAINT `platform_role_permissions_platform_role_id_fkey` FOREIGN KEY (`platform_role_id`) REFERENCES `platform_roles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `platform_admin_roles` ADD CONSTRAINT `platform_admin_roles_platform_admin_id_fkey` FOREIGN KEY (`platform_admin_id`) REFERENCES `platform_admins`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `platform_admin_roles` ADD CONSTRAINT `platform_admin_roles_platform_role_id_fkey` FOREIGN KEY (`platform_role_id`) REFERENCES `platform_roles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
