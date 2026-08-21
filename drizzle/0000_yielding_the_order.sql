CREATE TABLE `classes` (
	`id` integer PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`mascot` text NOT NULL,
	`color` text NOT NULL,
	`shape` text NOT NULL,
	`sort_order` integer NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `classes_sort_order_idx` ON `classes` (`sort_order`);--> statement-breakpoint
CREATE TABLE `point_batches` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`undone_at` text
);
--> statement-breakpoint
CREATE INDEX `point_batches_active_created_at_idx` ON `point_batches` (`undone_at`,`created_at`);--> statement-breakpoint
CREATE TABLE `point_events` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`batch_id` text NOT NULL,
	`class_id` integer NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`batch_id`) REFERENCES `point_batches`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`class_id`) REFERENCES `classes`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE UNIQUE INDEX `point_events_batch_class_idx` ON `point_events` (`batch_id`,`class_id`);--> statement-breakpoint
CREATE INDEX `point_events_created_at_idx` ON `point_events` (`created_at`);--> statement-breakpoint
CREATE INDEX `point_events_class_created_at_idx` ON `point_events` (`class_id`,`created_at`);--> statement-breakpoint
INSERT INTO `classes` (`id`, `name`, `mascot`, `color`, `shape`, `sort_order`) VALUES
	(1, 'Sunny Bunnies', '🐰', '#FF7FA3', 'heart', 1),
	(2, 'Fantastic Foxes', '🦊', '#FF914D', 'star', 2),
	(3, 'Happy Frogs', '🐸', '#62C96B', 'circle', 3),
	(4, 'Brave Bears', '🐻', '#A97A5B', 'diamond', 4),
	(5, 'Wise Owls', '🦉', '#8B78D7', 'flower', 5),
	(6, 'Cool Cats', '🐱', '#54A8E8', 'cloud', 6);
