CREATE TABLE `beary_settings` (
	`id` integer PRIMARY KEY NOT NULL,
	`toddler` integer DEFAULT 10 NOT NULL,
	`kid` integer DEFAULT 20 NOT NULL,
	`adult` integer DEFAULT 30 NOT NULL,
	`swole` integer DEFAULT 40 NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	CONSTRAINT "beary_settings_singleton_check" CHECK("beary_settings"."id" = 1),
	CONSTRAINT "beary_settings_thresholds_check" CHECK("beary_settings"."toddler" BETWEEN 1 AND 999
          AND "beary_settings"."kid" BETWEEN 1 AND 999
          AND "beary_settings"."adult" BETWEEN 1 AND 999
          AND "beary_settings"."swole" BETWEEN 1 AND 999
          AND "beary_settings"."toddler" < "beary_settings"."kid"
          AND "beary_settings"."kid" < "beary_settings"."adult"
          AND "beary_settings"."adult" < "beary_settings"."swole")
);
--> statement-breakpoint
INSERT OR IGNORE INTO `beary_settings` (`id`, `toddler`, `kid`, `adult`, `swole`)
VALUES (1, 10, 20, 30, 40);
