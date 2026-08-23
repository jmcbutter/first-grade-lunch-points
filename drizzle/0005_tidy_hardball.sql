CREATE TABLE `beary_state` (
	`id` integer PRIMARY KEY NOT NULL,
	`stage` text DEFAULT 'baby' NOT NULL,
	`day_start` text NOT NULL,
	`day_end` text NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	CONSTRAINT "beary_state_singleton_check" CHECK("beary_state"."id" = 1),
	CONSTRAINT "beary_state_stage_check" CHECK("beary_state"."stage" IN ('baby', 'toddler', 'kid', 'teen', 'adult', 'swole')),
	CONSTRAINT "beary_state_day_window_check" CHECK("beary_state"."day_start" < "beary_state"."day_end")
);
--> statement-breakpoint
ALTER TABLE `beary_settings` ADD `daily_drop_limit` integer DEFAULT 0 NOT NULL;