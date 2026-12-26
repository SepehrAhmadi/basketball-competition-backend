-- F1.3: Convert seasonal team_season_members into live team_members
--       and store immutable snapshot fields directly on league_team_members.
-- Compatible with MySQL 8+ and TiDB Cloud.

-- 1. Add nullable snapshot columns to league_team_members
ALTER TABLE `league_team_members`
  ADD COLUMN `team_member_id` INTEGER NULL,
  ADD COLUMN `user_id` INTEGER NULL,
  ADD COLUMN `role` ENUM('COACH', 'PLAYER') NULL,
  ADD COLUMN `jersey_number` INTEGER NULL,
  ADD COLUMN `is_head_coach` BOOLEAN NOT NULL DEFAULT false;

-- 2. Backfill league_team_members snapshot columns from team_season_members
UPDATE `league_team_members` ltm
INNER JOIN `team_season_members` tsm ON tsm.`id` = ltm.`team_season_member_id`
SET
  ltm.`user_id` = tsm.`user_id`,
  ltm.`role` = tsm.`role`,
  ltm.`jersey_number` = tsm.`jersey_number`,
  ltm.`is_head_coach` = tsm.`is_head_coach`;

-- 3. Tighten required snapshot columns on league_team_members
ALTER TABLE `league_team_members`
  MODIFY COLUMN `user_id` INTEGER NOT NULL,
  MODIFY COLUMN `role` ENUM('COACH', 'PLAYER') NOT NULL;

-- 4. Create live club roster table team_members
CREATE TABLE `team_members` (
  `id` INTEGER NOT NULL AUTO_INCREMENT,
  `team_id` INTEGER NOT NULL,
  `user_id` INTEGER NOT NULL,
  `organization_id` INTEGER NOT NULL,
  `role` ENUM('COACH', 'PLAYER') NOT NULL,
  `jersey_number` INTEGER NULL,
  `is_head_coach` BOOLEAN NOT NULL DEFAULT false,
  `status` ENUM('ACTIVE', 'LEFT') NOT NULL DEFAULT 'ACTIVE',
  `joined_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `left_at` DATETIME(3) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

  UNIQUE INDEX `team_members_team_id_user_id_role_key`(`team_id`, `user_id`, `role`),
  UNIQUE INDEX `team_members_team_id_jersey_number_key`(`team_id`, `jersey_number`),
  INDEX `team_members_organization_id_user_id_idx`(`organization_id`, `user_id`),
  INDEX `team_members_user_id_status_idx`(`user_id`, `status`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `team_members`
  ADD CONSTRAINT `team_members_team_id_fkey` FOREIGN KEY (`team_id`) REFERENCES `teams`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT `team_members_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT `team_members_organization_id_fkey` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- 5. Backfill deduplicated team_members from team_season_members
--    Priority: ACTIVE > LEFT, newest season start_date, highest season_id, highest id.
--    For LEFT rows: jersey_number = NULL, is_head_coach = false, left_at = created_at.
--    For ACTIVE rows: deduplicate jersey_number per (team_id, jersey_number) and is_head_coach per team_id.
INSERT INTO `team_members` (
  `team_id`,
  `user_id`,
  `organization_id`,
  `role`,
  `jersey_number`,
  `is_head_coach`,
  `status`,
  `joined_at`,
  `left_at`,
  `created_at`
)
SELECT
  d.`team_id`,
  d.`user_id`,
  d.`organization_id`,
  d.`role`,
  CASE
    WHEN d.`next_status` = 'ACTIVE' AND d.`jersey_number` IS NOT NULL AND d.`jersey_rn` = 1
      THEN d.`jersey_number`
    ELSE NULL
  END AS `jersey_number`,
  CASE
    WHEN d.`next_status` = 'ACTIVE' AND d.`is_head_coach` = true AND d.`hc_rn` = 1
      THEN true
    ELSE false
  END AS `is_head_coach`,
  d.`next_status` AS `status`,
  d.`created_at` AS `joined_at`,
  CASE WHEN d.`next_status` = 'LEFT' THEN d.`created_at` ELSE NULL END AS `left_at`,
  d.`created_at`
FROM (
  SELECT
    ranked.*,
    ROW_NUMBER() OVER (
      PARTITION BY ranked.`team_id`, ranked.`jersey_number`
      ORDER BY (ranked.`next_status` = 'ACTIVE') DESC, ranked.`season_start` DESC, ranked.`season_id` DESC, ranked.`id` DESC
    ) AS `jersey_rn`,
    ROW_NUMBER() OVER (
      PARTITION BY ranked.`team_id`, ranked.`is_head_coach`
      ORDER BY (ranked.`next_status` = 'ACTIVE') DESC, ranked.`season_start` DESC, ranked.`season_id` DESC, ranked.`id` DESC
    ) AS `hc_rn`
  FROM (
    SELECT
      tsm.`id`,
      tsm.`team_id`,
      tsm.`season_id`,
      tsm.`user_id`,
      tsm.`organization_id`,
      tsm.`role`,
      tsm.`jersey_number`,
      tsm.`is_head_coach`,
      CASE WHEN tsm.`status` = 'ACTIVE' THEN 'ACTIVE' ELSE 'LEFT' END AS `next_status`,
      tsm.`created_at`,
      s.`start_date` AS `season_start`,
      ROW_NUMBER() OVER (
        PARTITION BY tsm.`team_id`, tsm.`user_id`, tsm.`role`
        ORDER BY (tsm.`status` = 'ACTIVE') DESC, s.`start_date` DESC, tsm.`season_id` DESC, tsm.`id` DESC
      ) AS `member_rn`
    FROM `team_season_members` tsm
    INNER JOIN `seasons` s ON s.`id` = tsm.`season_id`
  ) ranked
  WHERE ranked.`member_rn` = 1
) d;

-- 6. Link league_team_members.team_member_id to the new team_members rows
UPDATE `league_team_members` ltm
INNER JOIN `league_teams` lt ON lt.`id` = ltm.`league_team_id`
INNER JOIN `team_members` tm
  ON tm.`team_id` = lt.`team_id`
 AND tm.`user_id` = ltm.`user_id`
 AND tm.`role` = ltm.`role`
SET ltm.`team_member_id` = tm.`id`;

-- 7. Update membership_requests (remove season_id, remap resulting_member_id, update pending_key)
ALTER TABLE `membership_requests`
  DROP FOREIGN KEY `membership_requests_resulting_member_id_fkey`,
  DROP FOREIGN KEY `membership_requests_season_id_fkey`;

-- Create the replacement index BEFORE dropping the old one so MySQL keeps an index for team_id FK
CREATE INDEX `membership_requests_team_id_status_idx` ON `membership_requests`(`team_id`, `status`);

DROP INDEX `membership_requests_team_id_season_id_status_idx` ON `membership_requests`;

UPDATE `membership_requests` mr
LEFT JOIN `team_members` tm
  ON tm.`team_id` = mr.`team_id`
 AND tm.`user_id` = mr.`target_user_id`
 AND tm.`role` = mr.`role`
SET mr.`resulting_member_id` = tm.`id`
WHERE mr.`resulting_member_id` IS NOT NULL;

-- Expire older duplicate PENDING requests that collapse onto the same (kind, team_id, target_user_id, role)
UPDATE `membership_requests` mr
INNER JOIN (
  SELECT `id`
  FROM (
    SELECT
      `id`,
      ROW_NUMBER() OVER (
        PARTITION BY `kind`, `team_id`, `target_user_id`, `role`
        ORDER BY `id` DESC
      ) AS `rn`
    FROM `membership_requests`
    WHERE `status` = 'PENDING'
  ) dup
  WHERE dup.`rn` > 1
) old_dup ON old_dup.`id` = mr.`id`
SET mr.`status` = 'EXPIRED', mr.`pending_key` = NULL;

UPDATE `membership_requests`
SET `pending_key` = CONCAT(`kind`, ':', `team_id`, ':', `target_user_id`, ':', `role`)
WHERE `status` = 'PENDING';

ALTER TABLE `membership_requests`
  DROP COLUMN `season_id`;

ALTER TABLE `membership_requests`
  ADD CONSTRAINT `membership_requests_resulting_member_id_fkey`
  FOREIGN KEY (`resulting_member_id`) REFERENCES `team_members`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- 8. Finalize league_team_members (drop old column/indexes, add snapshot unique + indexes + FKs)
-- Create replacement unique/indexes BEFORE dropping old ones so MySQL keeps an index for league_team_id FK
CREATE UNIQUE INDEX `league_team_members_league_team_id_user_id_role_key` ON `league_team_members`(`league_team_id`, `user_id`, `role`);
CREATE INDEX `league_team_members_team_member_id_idx` ON `league_team_members`(`team_member_id`);
CREATE INDEX `league_team_members_user_id_status_idx` ON `league_team_members`(`user_id`, `status`);

ALTER TABLE `league_team_members`
  DROP FOREIGN KEY `league_team_members_team_season_member_id_fkey`;

DROP INDEX `league_team_members_league_team_id_team_season_member_id_key` ON `league_team_members`;
DROP INDEX `league_team_members_team_season_member_id_idx` ON `league_team_members`;

ALTER TABLE `league_team_members`
  DROP COLUMN `team_season_member_id`;

ALTER TABLE `league_team_members`
  ADD CONSTRAINT `league_team_members_team_member_id_fkey`
  FOREIGN KEY (`team_member_id`) REFERENCES `team_members`(`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT `league_team_members_user_id_fkey`
  FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- 9. Drop legacy seasonal table
DROP TABLE `team_season_members`;
