CREATE TABLE `login_attempts` (
	`key` text PRIMARY KEY NOT NULL,
	`failed_count` integer NOT NULL,
	`window_started` integer NOT NULL,
	`locked_until` integer
);
