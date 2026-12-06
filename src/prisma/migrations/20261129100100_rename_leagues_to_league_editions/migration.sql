-- Rename the table; child tables' FKs keep pointing to it automatically.
RENAME TABLE `leagues` TO `league_editions`;

-- Re-create the cutoff FK with the Prisma-expected name.
ALTER TABLE `league_editions` DROP FOREIGN KEY `leagues_age_category_cutoff_id_fkey`;
ALTER TABLE `league_editions` ADD CONSTRAINT `league_editions_age_category_cutoff_id_fkey`
  FOREIGN KEY (`age_category_cutoff_id`) REFERENCES `age_category_cutoffs`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
