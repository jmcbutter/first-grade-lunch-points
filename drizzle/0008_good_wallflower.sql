CREATE TABLE `lunch_groups` (
	`id` integer PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`sort_order` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `lunch_groups_name_idx` ON `lunch_groups` (`name`);--> statement-breakpoint
CREATE UNIQUE INDEX `lunch_groups_sort_order_idx` ON `lunch_groups` (`sort_order`);--> statement-breakpoint
INSERT INTO `lunch_groups` (`id`, `name`, `sort_order`) VALUES
	(1, 'Kindergarten', 1),
	(2, '1st Grade', 2),
	(3, '2nd Grade', 3);--> statement-breakpoint
CREATE TABLE `beary_group_state` (
	`lunch_group_id` integer PRIMARY KEY NOT NULL,
	`stage` text DEFAULT 'baby' NOT NULL,
	`day_start` text NOT NULL,
	`day_end` text NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`lunch_group_id`) REFERENCES `lunch_groups`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "beary_group_state_stage_check" CHECK("beary_group_state"."stage" IN ('baby', 'toddler', 'kid', 'teen', 'adult', 'swole')),
	CONSTRAINT "beary_group_state_day_window_check" CHECK("beary_group_state"."day_start" < "beary_group_state"."day_end")
);
--> statement-breakpoint
INSERT INTO `beary_group_state`
	(`lunch_group_id`, `stage`, `day_start`, `day_end`, `updated_at`)
SELECT 1, `stage`, `day_start`, `day_end`, `updated_at`
FROM `beary_state`
WHERE `id` = 1;--> statement-breakpoint
CREATE TABLE `lunch_group_state` (
	`id` integer PRIMARY KEY NOT NULL,
	`active_lunch_group_id` integer DEFAULT 1 NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`active_lunch_group_id`) REFERENCES `lunch_groups`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "lunch_group_state_singleton_check" CHECK("lunch_group_state"."id" = 1)
);
--> statement-breakpoint
INSERT INTO `lunch_group_state` (`id`, `active_lunch_group_id`) VALUES (1, 1);--> statement-breakpoint
ALTER TABLE `classes` ADD `lunch_group_id` integer DEFAULT 1 NOT NULL;--> statement-breakpoint
CREATE INDEX `classes_lunch_group_sort_idx` ON `classes` (`lunch_group_id`,`sort_order`);--> statement-breakpoint
ALTER TABLE `lunch_ceremony` ADD `lunch_group_id` integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE `point_events` ADD `undone_at` text;--> statement-breakpoint
CREATE INDEX `point_events_active_created_at_idx` ON `point_events` (`undone_at`,`created_at`);
