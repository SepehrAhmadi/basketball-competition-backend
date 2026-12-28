-- AlterTable: add nullable organizer_id first so existing rows can be backfilled safely
ALTER TABLE `seasons` ADD COLUMN `organizer_id` INTEGER NULL;
ALTER TABLE `league_series` ADD COLUMN `organizer_id` INTEGER NULL;
ALTER TABLE `league_editions` ADD COLUMN `organizer_id` INTEGER NULL;

-- Create default organizer ONLY if legacy rows exist and slug does not already exist.
-- Owner defaults to the SUPER_ADMIN user with phone 09120000000, falling back to any SUPER_ADMIN/user.
INSERT INTO `organizers` (
    `name`,
    `slug`,
    `organizer_type`,
    `entity_kind`,
    `verification_badge`,
    `auto_approve_leagues`,
    `status`,
    `created_by_user_id`,
    `created_at`,
    `updated_at`
)
SELECT
    'برگزارکننده پیش‌فرض',
    'default-organizer',
    'FEDERATION',
    'LEGAL_ENTITY',
    'OFFICIAL',
    true,
    'ACTIVE',
    COALESCE(
        (SELECT `id` FROM `users` WHERE `phone` = '09120000000' LIMIT 1),
        (SELECT `user_id` FROM `platform_admins` WHERE `is_super_admin` = true ORDER BY `id` ASC LIMIT 1),
        (SELECT `user_id` FROM `user_admins` WHERE `level` = 'SUPER_ADMIN' ORDER BY `id` ASC LIMIT 1),
        (SELECT `id` FROM `users` ORDER BY `id` ASC LIMIT 1)
    ),
    CURRENT_TIMESTAMP(3),
    CURRENT_TIMESTAMP(3)
FROM DUAL
WHERE (
    EXISTS (SELECT 1 FROM `seasons` WHERE `organizer_id` IS NULL)
    OR EXISTS (SELECT 1 FROM `league_series` WHERE `organizer_id` IS NULL)
    OR EXISTS (SELECT 1 FROM `league_editions` WHERE `organizer_id` IS NULL)
)
AND NOT EXISTS (SELECT 1 FROM `organizers` WHERE `slug` = 'default-organizer');

-- Attach owner member for default-organizer
INSERT IGNORE INTO `organizer_members` (`organizer_id`, `user_id`, `is_owner`, `status`, `created_at`, `updated_at`)
SELECT
    o.`id`,
    o.`created_by_user_id`,
    true,
    'ACTIVE',
    CURRENT_TIMESTAMP(3),
    CURRENT_TIMESTAMP(3)
FROM `organizers` o
WHERE o.`slug` = 'default-organizer'
  AND o.`created_by_user_id` IS NOT NULL;

-- Seed the 4 editable default roles for default-organizer (matching organizer-default-roles.ts)
INSERT IGNORE INTO `organizer_roles` (`organizer_id`, `name`, `description`, `created_at`, `updated_at`)
SELECT o.`id`, r.`name`, r.`description`, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)
FROM `organizers` o
CROSS JOIN (
    SELECT 'مدیر لیگ' AS `name`, 'مدیریت کامل فصل‌ها، حدنصاب‌های سنی، لیگ‌ها، ثبت‌نام تیم‌ها، گروه‌ها، بازی‌ها، براکت و گزارش‌ها' AS `description`
    UNION ALL SELECT 'مسئول ثبت‌نام', 'مدیریت دعوت و ثبت‌نام تیم‌ها، بررسی درخواست‌های ثبت‌نام و راستر تیم‌ها در لیگ'
    UNION ALL SELECT 'آمارگیر زنده', 'ثبت نتیجه و آمار زنده مسابقات در اسکورشیت'
    UNION ALL SELECT 'ناظر', 'مشاهده فقط‌خواندنی کل اطلاعات مسابقات، تیم‌ها و گزارش‌ها'
) r
WHERE o.`slug` = 'default-organizer';

-- Seed exact expanded permissions for each of the 4 default roles
INSERT IGNORE INTO `organizer_role_permissions` (`organizer_role_id`, `permission`, `created_at`)
SELECT r.`id`, p.`permission`, CURRENT_TIMESTAMP(3)
FROM `organizer_roles` r
INNER JOIN `organizers` o ON o.`id` = r.`organizer_id` AND o.`slug` = 'default-organizer'
INNER JOIN (
    SELECT 'مدیر لیگ' AS `role_name`, 'reports.audit.view' AS `permission`
    UNION ALL SELECT 'مدیر لیگ', 'reports.view'
    UNION ALL SELECT 'مدیر لیگ', 'brackets.delete'
    UNION ALL SELECT 'مدیر لیگ', 'brackets.view'
    UNION ALL SELECT 'مدیر لیگ', 'groups.view'
    UNION ALL SELECT 'مدیر لیگ', 'league-teams.view'
    UNION ALL SELECT 'مدیر لیگ', 'leagues.view'
    UNION ALL SELECT 'مدیر لیگ', 'competition.view'
    UNION ALL SELECT 'مدیر لیگ', 'brackets.update'
    UNION ALL SELECT 'مدیر لیگ', 'brackets.create'
    UNION ALL SELECT 'مدیر لیگ', 'games.delete'
    UNION ALL SELECT 'مدیر لیگ', 'games.view'
    UNION ALL SELECT 'مدیر لیگ', 'games.result'
    UNION ALL SELECT 'مدیر لیگ', 'league-roster.view'
    UNION ALL SELECT 'مدیر لیگ', 'games.update'
    UNION ALL SELECT 'مدیر لیگ', 'games.create'
    UNION ALL SELECT 'مدیر لیگ', 'groups.delete'
    UNION ALL SELECT 'مدیر لیگ', 'groups.update'
    UNION ALL SELECT 'مدیر لیگ', 'groups.create'
    UNION ALL SELECT 'مدیر لیگ', 'league-roster.delete'
    UNION ALL SELECT 'مدیر لیگ', 'league-roster.create'
    UNION ALL SELECT 'مدیر لیگ', 'league-registrations.review'
    UNION ALL SELECT 'مدیر لیگ', 'league-registrations.view'
    UNION ALL SELECT 'مدیر لیگ', 'league-teams.delete'
    UNION ALL SELECT 'مدیر لیگ', 'league-teams.create'
    UNION ALL SELECT 'مدیر لیگ', 'leagues.publish'
    UNION ALL SELECT 'مدیر لیگ', 'leagues.delete'
    UNION ALL SELECT 'مدیر لیگ', 'leagues.update'
    UNION ALL SELECT 'مدیر لیگ', 'age-category-cutoffs.view'
    UNION ALL SELECT 'مدیر لیگ', 'seasons.view'
    UNION ALL SELECT 'مدیر لیگ', 'league-series.view'
    UNION ALL SELECT 'مدیر لیگ', 'leagues.create'
    UNION ALL SELECT 'مدیر لیگ', 'league-series.delete'
    UNION ALL SELECT 'مدیر لیگ', 'league-series.update'
    UNION ALL SELECT 'مدیر لیگ', 'league-series.create'
    UNION ALL SELECT 'مدیر لیگ', 'age-category-cutoffs.delete'
    UNION ALL SELECT 'مدیر لیگ', 'age-category-cutoffs.update'
    UNION ALL SELECT 'مدیر لیگ', 'age-category-cutoffs.create'
    UNION ALL SELECT 'مدیر لیگ', 'seasons.delete'
    UNION ALL SELECT 'مدیر لیگ', 'seasons.update'
    UNION ALL SELECT 'مدیر لیگ', 'seasons.create'
    UNION ALL SELECT 'مسئول ثبت‌نام', 'league-roster.delete'
    UNION ALL SELECT 'مسئول ثبت‌نام', 'league-roster.view'
    UNION ALL SELECT 'مسئول ثبت‌نام', 'league-teams.view'
    UNION ALL SELECT 'مسئول ثبت‌نام', 'leagues.view'
    UNION ALL SELECT 'مسئول ثبت‌نام', 'league-roster.create'
    UNION ALL SELECT 'مسئول ثبت‌نام', 'league-registrations.review'
    UNION ALL SELECT 'مسئول ثبت‌نام', 'league-registrations.view'
    UNION ALL SELECT 'مسئول ثبت‌نام', 'league-teams.delete'
    UNION ALL SELECT 'مسئول ثبت‌نام', 'league-teams.create'
    UNION ALL SELECT 'مسئول ثبت‌نام', 'age-category-cutoffs.view'
    UNION ALL SELECT 'مسئول ثبت‌نام', 'seasons.view'
    UNION ALL SELECT 'آمارگیر زنده', 'games.result'
    UNION ALL SELECT 'آمارگیر زنده', 'league-roster.view'
    UNION ALL SELECT 'آمارگیر زنده', 'league-teams.view'
    UNION ALL SELECT 'آمارگیر زنده', 'leagues.view'
    UNION ALL SELECT 'آمارگیر زنده', 'games.view'
    UNION ALL SELECT 'آمارگیر زنده', 'groups.view'
    UNION ALL SELECT 'آمارگیر زنده', 'competition.view'
    UNION ALL SELECT 'ناظر', 'reports.audit.view'
    UNION ALL SELECT 'ناظر', 'reports.view'
    UNION ALL SELECT 'ناظر', 'brackets.view'
    UNION ALL SELECT 'ناظر', 'groups.view'
    UNION ALL SELECT 'ناظر', 'league-teams.view'
    UNION ALL SELECT 'ناظر', 'leagues.view'
    UNION ALL SELECT 'ناظر', 'competition.view'
    UNION ALL SELECT 'ناظر', 'games.view'
    UNION ALL SELECT 'ناظر', 'league-roster.view'
    UNION ALL SELECT 'ناظر', 'league-registrations.view'
    UNION ALL SELECT 'ناظر', 'league-series.view'
    UNION ALL SELECT 'ناظر', 'age-category-cutoffs.view'
    UNION ALL SELECT 'ناظر', 'seasons.view'
    UNION ALL SELECT 'ناظر', 'organizer.settings.view'
) p ON p.`role_name` = r.`name`;

-- Backfill existing seasons, league_series, and league_editions
UPDATE `seasons`
SET `organizer_id` = (SELECT `id` FROM `organizers` WHERE `slug` = 'default-organizer' LIMIT 1)
WHERE `organizer_id` IS NULL;

UPDATE `league_series`
SET `organizer_id` = (SELECT `id` FROM `organizers` WHERE `slug` = 'default-organizer' LIMIT 1)
WHERE `organizer_id` IS NULL;

UPDATE `league_editions` le
INNER JOIN `league_series` ls ON ls.`id` = le.`series_id`
SET le.`organizer_id` = ls.`organizer_id`
WHERE le.`organizer_id` IS NULL;

-- Fallback if any edition had not been updated above
UPDATE `league_editions`
SET `organizer_id` = (SELECT `id` FROM `organizers` WHERE `slug` = 'default-organizer' LIMIT 1)
WHERE `organizer_id` IS NULL;

-- Enforce NOT NULL after backfill
ALTER TABLE `seasons` MODIFY COLUMN `organizer_id` INTEGER NOT NULL;
ALTER TABLE `league_series` MODIFY COLUMN `organizer_id` INTEGER NOT NULL;
ALTER TABLE `league_editions` MODIFY COLUMN `organizer_id` INTEGER NOT NULL;

-- CRITICAL MySQL FK index ordering: create standalone index on age_category_id
-- BEFORE dropping the old unique index backing league_series_age_category_id_fkey (avoids error 1553).
CREATE INDEX `league_series_age_category_id_idx` ON `league_series`(`age_category_id`);
DROP INDEX `league_series_age_category_id_name_key` ON `league_series`;
CREATE UNIQUE INDEX `league_series_organizer_id_age_category_id_name_key` ON `league_series`(`organizer_id`, `age_category_id`, `name`);
CREATE INDEX `league_series_organizer_id_status_idx` ON `league_series`(`organizer_id`, `status`);

-- Add tenant-scoped indexes on seasons and league_editions
CREATE INDEX `seasons_organizer_id_start_date_idx` ON `seasons`(`organizer_id`, `start_date`);
CREATE INDEX `seasons_organizer_id_is_active_idx` ON `seasons`(`organizer_id`, `is_active`);
CREATE INDEX `league_editions_organizer_id_status_idx` ON `league_editions`(`organizer_id`, `status`);
CREATE INDEX `league_editions_organizer_id_series_id_idx` ON `league_editions`(`organizer_id`, `series_id`);

-- AddForeignKey
ALTER TABLE `seasons` ADD CONSTRAINT `seasons_organizer_id_fkey` FOREIGN KEY (`organizer_id`) REFERENCES `organizers`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `league_series` ADD CONSTRAINT `league_series_organizer_id_fkey` FOREIGN KEY (`organizer_id`) REFERENCES `organizers`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `league_editions` ADD CONSTRAINT `league_editions_organizer_id_fkey` FOREIGN KEY (`organizer_id`) REFERENCES `organizers`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
