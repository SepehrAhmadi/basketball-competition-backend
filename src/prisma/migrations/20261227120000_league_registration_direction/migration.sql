ALTER TABLE `league_registration_requests`
  ADD COLUMN `direction` ENUM('CLUB_REQUEST', 'ORGANIZER_INVITE') NOT NULL DEFAULT 'CLUB_REQUEST';

CREATE INDEX `lrr_direction_status_created_at_idx`
  ON `league_registration_requests`(`direction`, `status`, `created_at`);

CREATE INDEX `lrr_org_direction_status_created_at_idx`
  ON `league_registration_requests`(`organization_id`, `direction`, `status`, `created_at`);
