PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_users` (
	`id` text PRIMARY KEY NOT NULL,
	`supabase_id` text,
	`full_name` text NOT NULL,
	`phone` text,
	`email` text,
	`password_hash` text,
	`avatar_url` text,
	`active_role` text,
	`fiber_node_pubkey` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
INSERT INTO `__new_users`("id", "supabase_id", "full_name", "phone", "email", "password_hash", "avatar_url", "active_role", "fiber_node_pubkey", "created_at", "updated_at") SELECT "id", NULL, "full_name", "phone", "email", "password_hash", NULL, NULL, "fiber_node_pubkey", "created_at", "updated_at" FROM `users`;--> statement-breakpoint
DROP TABLE `users`;--> statement-breakpoint
ALTER TABLE `__new_users` RENAME TO `users`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE UNIQUE INDEX `users_supabase_id_unique` ON `users` (`supabase_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `users_phone_unique` ON `users` (`phone`);--> statement-breakpoint
CREATE UNIQUE INDEX `users_email_unique` ON `users` (`email`);