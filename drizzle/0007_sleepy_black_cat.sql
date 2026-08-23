CREATE TABLE `lunch_ceremony` (
	`id` integer PRIMARY KEY NOT NULL,
	`triggered_at` text NOT NULL,
	`reveal_at` text NOT NULL,
	`ends_at` text NOT NULL,
	`winner_class_ids` text NOT NULL,
	CONSTRAINT "lunch_ceremony_singleton_check" CHECK("lunch_ceremony"."id" = 1),
	CONSTRAINT "lunch_ceremony_timing_check" CHECK("lunch_ceremony"."triggered_at" < "lunch_ceremony"."reveal_at" AND "lunch_ceremony"."reveal_at" < "lunch_ceremony"."ends_at")
);
