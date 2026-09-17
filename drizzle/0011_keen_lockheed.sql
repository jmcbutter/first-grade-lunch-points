PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_beary_settings` (
	`id` integer PRIMARY KEY NOT NULL,
	`toddler` integer DEFAULT 10 NOT NULL,
	`kid` integer DEFAULT 20 NOT NULL,
	`teen_threshold` integer DEFAULT 30 NOT NULL,
	`adult` integer DEFAULT 40 NOT NULL,
	`swole` integer DEFAULT 50 NOT NULL,
	`daily_drop_limit` integer DEFAULT 0 NOT NULL,
	`swole_beary` text DEFAULT 'classic' NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	CONSTRAINT "beary_settings_singleton_check" CHECK("__new_beary_settings"."id" = 1),
	CONSTRAINT "beary_settings_thresholds_check" CHECK("__new_beary_settings"."toddler" BETWEEN 1 AND 999
          AND "__new_beary_settings"."kid" BETWEEN 1 AND 999
          AND "__new_beary_settings"."teen_threshold" BETWEEN 1 AND 999
          AND "__new_beary_settings"."adult" BETWEEN 1 AND 999
          AND "__new_beary_settings"."swole" BETWEEN 1 AND 999
          AND "__new_beary_settings"."toddler" < "__new_beary_settings"."kid"
          AND "__new_beary_settings"."kid" < "__new_beary_settings"."teen_threshold"
          AND "__new_beary_settings"."teen_threshold" < "__new_beary_settings"."adult"
          AND "__new_beary_settings"."adult" < "__new_beary_settings"."swole"),
	CONSTRAINT "beary_settings_daily_drop_limit_check" CHECK("__new_beary_settings"."daily_drop_limit" BETWEEN 0 AND 999),
	CONSTRAINT "beary_settings_swole_beary_check" CHECK("__new_beary_settings"."swole_beary" IN ('classic', 'cheer', 'band', 'football'))
);
--> statement-breakpoint
INSERT INTO `__new_beary_settings`("id", "toddler", "kid", "teen_threshold", "adult", "swole", "daily_drop_limit", "swole_beary", "updated_at") SELECT "id", "toddler", "kid", "teen_threshold", "adult", "swole", "daily_drop_limit", 'classic', "updated_at" FROM `beary_settings`;--> statement-breakpoint
DROP TABLE `beary_settings`;--> statement-breakpoint
ALTER TABLE `__new_beary_settings` RENAME TO `beary_settings`;--> statement-breakpoint
PRAGMA foreign_keys=ON;