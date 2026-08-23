CREATE TABLE `classroom_avatars` (
	`id` text PRIMARY KEY NOT NULL,
	`mime_type` text NOT NULL,
	`image_data` blob NOT NULL,
	`byte_size` integer NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	CONSTRAINT "classroom_avatars_mime_type_check" CHECK("classroom_avatars"."mime_type" = 'image/webp'),
	CONSTRAINT "classroom_avatars_byte_size_check" CHECK("classroom_avatars"."byte_size" BETWEEN 1 AND 262144)
);
--> statement-breakpoint
ALTER TABLE `classes` ADD `avatar_id` text REFERENCES classroom_avatars(id) ON DELETE SET NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `classes_avatar_id_idx` ON `classes` (`avatar_id`) WHERE "classes"."avatar_id" is not null;
