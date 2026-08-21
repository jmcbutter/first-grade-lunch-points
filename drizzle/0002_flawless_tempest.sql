ALTER TABLE `classes` ADD `avatar_key` text;--> statement-breakpoint
UPDATE `classes`
SET `avatar_key` = CASE `id`
	WHEN 1 THEN 'teacher-1'
	WHEN 2 THEN 'teacher-2'
	WHEN 3 THEN 'teacher-3'
	WHEN 4 THEN 'teacher-4'
	WHEN 5 THEN 'teacher-5'
	WHEN 6 THEN 'teacher-6'
	ELSE `avatar_key`
END
WHERE `id` BETWEEN 1 AND 6
	AND `avatar_key` IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `classes_avatar_key_idx` ON `classes` (`avatar_key`) WHERE "classes"."avatar_key" is not null;
