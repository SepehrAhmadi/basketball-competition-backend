-- Admins who already hold edition permissions get the matching series permissions.
-- SUPER_ADMIN has no rows; it bypasses permission checks. `admin_permissions` is
-- unique on [user_admin_id, permission], so INSERT IGNORE is idempotent.
INSERT IGNORE INTO `admin_permissions` (`user_admin_id`, `permission`)
SELECT `user_admin_id`, 'league-series.view'   FROM `admin_permissions` WHERE `permission` = 'leagues.view';
INSERT IGNORE INTO `admin_permissions` (`user_admin_id`, `permission`)
SELECT `user_admin_id`, 'league-series.create' FROM `admin_permissions` WHERE `permission` = 'leagues.create';
INSERT IGNORE INTO `admin_permissions` (`user_admin_id`, `permission`)
SELECT `user_admin_id`, 'league-series.update' FROM `admin_permissions` WHERE `permission` = 'leagues.update';
INSERT IGNORE INTO `admin_permissions` (`user_admin_id`, `permission`)
SELECT `user_admin_id`, 'league-series.delete' FROM `admin_permissions` WHERE `permission` = 'leagues.delete';
