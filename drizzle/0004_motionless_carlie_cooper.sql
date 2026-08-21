PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_beary_settings` (
	`id` integer PRIMARY KEY NOT NULL,
	`toddler` integer DEFAULT 10 NOT NULL,
	`kid` integer DEFAULT 20 NOT NULL,
	`teen_threshold` integer DEFAULT 30 NOT NULL,
	`adult` integer DEFAULT 40 NOT NULL,
	`swole` integer DEFAULT 50 NOT NULL,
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
          AND "__new_beary_settings"."adult" < "__new_beary_settings"."swole")
);
--> statement-breakpoint
INSERT INTO `__new_beary_settings`
  ("id", "toddler", "kid", "teen_threshold", "adult", "swole", "updated_at")
SELECT
  "id",
  CASE
    WHEN "toddler" = 10 AND "kid" = 20 AND "adult" = 30 AND "swole" = 40 THEN 10
    WHEN "adult" - "kid" >= 2 OR "swole" - "adult" >= 2 OR "swole" <= 998 THEN "toddler"
    ELSE 10
  END,
  CASE
    WHEN "toddler" = 10 AND "kid" = 20 AND "adult" = 30 AND "swole" = 40 THEN 20
    WHEN "adult" - "kid" >= 2 OR "swole" - "adult" >= 2 OR "swole" <= 998 THEN "kid"
    ELSE 20
  END,
  CASE
    WHEN "toddler" = 10 AND "kid" = 20 AND "adult" = 30 AND "swole" = 40 THEN 30
    WHEN "adult" - "kid" >= 2 THEN "kid" + CAST(("adult" - "kid") / 2 AS INTEGER)
    WHEN "swole" - "adult" >= 2 THEN "adult"
    WHEN "swole" <= 998 THEN "adult"
    ELSE 30
  END,
  CASE
    WHEN "toddler" = 10 AND "kid" = 20 AND "adult" = 30 AND "swole" = 40 THEN 40
    WHEN "adult" - "kid" >= 2 THEN "adult"
    WHEN "swole" - "adult" >= 2 THEN "adult" + CAST(("swole" - "adult") / 2 AS INTEGER)
    WHEN "swole" <= 998 THEN "swole"
    ELSE 40
  END,
  CASE
    WHEN "toddler" = 10 AND "kid" = 20 AND "adult" = 30 AND "swole" = 40 THEN 50
    WHEN "adult" - "kid" >= 2 OR "swole" - "adult" >= 2 THEN "swole"
    WHEN "swole" <= 998 THEN "swole" + 1
    ELSE 50
  END,
  "updated_at"
FROM `beary_settings`;--> statement-breakpoint
DROP TABLE `beary_settings`;--> statement-breakpoint
ALTER TABLE `__new_beary_settings` RENAME TO `beary_settings`;--> statement-breakpoint
PRAGMA foreign_keys=ON;
