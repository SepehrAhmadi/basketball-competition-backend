-- The name now lives on league_series; the edition has no name.
ALTER TABLE `league_editions` DROP INDEX `leagues_age_category_cutoff_id_name_key`;
ALTER TABLE `league_editions` DROP COLUMN `name`;
