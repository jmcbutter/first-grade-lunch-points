CREATE TABLE `theme_settings` (
	`id` integer PRIMARY KEY NOT NULL,
	`seasonal_theme` text DEFAULT 'everyday' NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	CONSTRAINT "theme_settings_singleton_check" CHECK("theme_settings"."id" = 1),
	CONSTRAINT "theme_settings_seasonal_theme_check" CHECK("theme_settings"."seasonal_theme" IN ('everyday', 'fall-leaves', 'fall-pumpkins', 'fall-foliage'))
);
