-- F1.4: Make age_category_cutoffs.min_birth_date nullable for open/adult categories.
ALTER TABLE `age_category_cutoffs`
  MODIFY COLUMN `min_birth_date` DATE NULL;
