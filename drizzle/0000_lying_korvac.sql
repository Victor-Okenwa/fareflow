CREATE TABLE `devices` (
	`id` text PRIMARY KEY NOT NULL,
	`device_code` text NOT NULL,
	`device_type` text NOT NULL,
	`vehicle_id` text,
	`station_id` text,
	`is_simulated` integer DEFAULT true NOT NULL,
	`status` text DEFAULT 'online' NOT NULL,
	`last_seen_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`vehicle_id`) REFERENCES `vehicles`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`station_id`) REFERENCES `stations`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `devices_device_code_unique` ON `devices` (`device_code`);--> statement-breakpoint
CREATE INDEX `devices_vehicle_id_idx` ON `devices` (`vehicle_id`);--> statement-breakpoint
CREATE INDEX `devices_station_id_idx` ON `devices` (`station_id`);--> statement-breakpoint
CREATE TABLE `driver_profiles` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`license_number` text,
	`is_verified` integer DEFAULT false NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `driver_profiles_user_id_unique` ON `driver_profiles` (`user_id`);--> statement-breakpoint
CREATE TABLE `fuel_transactions` (
	`id` text PRIMARY KEY NOT NULL,
	`station_id` text NOT NULL,
	`pump_id` text NOT NULL,
	`driver_user_id` text NOT NULL,
	`attendant_user_id` text,
	`transaction_id` text,
	`fuel_type` text NOT NULL,
	`litres_dispensed` text,
	`expected_amount` text NOT NULL,
	`dispensed_amount` text,
	`lifecycle_status` text DEFAULT 'initiated' NOT NULL,
	`notes` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`station_id`) REFERENCES `stations`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`pump_id`) REFERENCES `pumps`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`driver_user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`attendant_user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`transaction_id`) REFERENCES `transactions`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `fuel_transactions_transaction_id_unique` ON `fuel_transactions` (`transaction_id`);--> statement-breakpoint
CREATE INDEX `fuel_transactions_station_id_idx` ON `fuel_transactions` (`station_id`);--> statement-breakpoint
CREATE INDEX `fuel_transactions_pump_id_idx` ON `fuel_transactions` (`pump_id`);--> statement-breakpoint
CREATE INDEX `fuel_transactions_driver_user_id_idx` ON `fuel_transactions` (`driver_user_id`);--> statement-breakpoint
CREATE TABLE `pumps` (
	`id` text PRIMARY KEY NOT NULL,
	`station_id` text NOT NULL,
	`pump_number` text NOT NULL,
	`qr_code` text NOT NULL,
	`fuel_type` text NOT NULL,
	`price_per_litre` text,
	`is_active` integer DEFAULT true NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`station_id`) REFERENCES `stations`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `pumps_qr_code_unique` ON `pumps` (`qr_code`);--> statement-breakpoint
CREATE INDEX `pumps_station_id_idx` ON `pumps` (`station_id`);--> statement-breakpoint
CREATE TABLE `refunds` (
	`id` text PRIMARY KEY NOT NULL,
	`original_transaction_id` text NOT NULL,
	`refund_transaction_id` text,
	`station_id` text NOT NULL,
	`initiated_by_user_id` text NOT NULL,
	`approved_by_user_id` text,
	`amount` text NOT NULL,
	`asset` text DEFAULT 'CKB' NOT NULL,
	`reason` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`original_transaction_id`) REFERENCES `transactions`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`refund_transaction_id`) REFERENCES `transactions`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`station_id`) REFERENCES `stations`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`initiated_by_user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`approved_by_user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `refunds_refund_transaction_id_unique` ON `refunds` (`refund_transaction_id`);--> statement-breakpoint
CREATE INDEX `refunds_original_transaction_id_idx` ON `refunds` (`original_transaction_id`);--> statement-breakpoint
CREATE INDEX `refunds_station_id_idx` ON `refunds` (`station_id`);--> statement-breakpoint
CREATE TABLE `sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`active_role` text NOT NULL,
	`expires_at` integer NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `sessions_user_id_idx` ON `sessions` (`user_id`);--> statement-breakpoint
CREATE TABLE `stations` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`address` text NOT NULL,
	`city` text NOT NULL,
	`owner_user_id` text NOT NULL,
	`fiber_node_pubkey` text,
	`is_active` integer DEFAULT true NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`owner_user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `stations_owner_user_id_idx` ON `stations` (`owner_user_id`);--> statement-breakpoint
CREATE TABLE `transactions` (
	`id` text PRIMARY KEY NOT NULL,
	`idempotency_key` text NOT NULL,
	`payer_user_id` text NOT NULL,
	`recipient_user_id` text,
	`purpose` text NOT NULL,
	`destination_type` text NOT NULL,
	`vehicle_id` text,
	`station_id` text,
	`pump_id` text,
	`amount` text NOT NULL,
	`asset` text DEFAULT 'CKB' NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`fiber_payment_hash` text,
	`fiber_invoice` text,
	`fiber_preimage` text,
	`failure_reason` text,
	`verified_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`payer_user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`recipient_user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`vehicle_id`) REFERENCES `vehicles`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`station_id`) REFERENCES `stations`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`pump_id`) REFERENCES `pumps`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `transactions_idempotency_key_unique` ON `transactions` (`idempotency_key`);--> statement-breakpoint
CREATE UNIQUE INDEX `transactions_fiber_payment_hash_unique` ON `transactions` (`fiber_payment_hash`);--> statement-breakpoint
CREATE INDEX `transactions_payer_user_id_idx` ON `transactions` (`payer_user_id`);--> statement-breakpoint
CREATE INDEX `transactions_recipient_user_id_idx` ON `transactions` (`recipient_user_id`);--> statement-breakpoint
CREATE INDEX `transactions_vehicle_id_idx` ON `transactions` (`vehicle_id`);--> statement-breakpoint
CREATE INDEX `transactions_station_id_idx` ON `transactions` (`station_id`);--> statement-breakpoint
CREATE INDEX `transactions_status_idx` ON `transactions` (`status`);--> statement-breakpoint
CREATE TABLE `user_roles` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`role` text NOT NULL,
	`station_id` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `user_roles_user_id_idx` ON `user_roles` (`user_id`);--> statement-breakpoint
CREATE INDEX `user_roles_station_id_idx` ON `user_roles` (`station_id`);--> statement-breakpoint
CREATE TABLE `users` (
	`id` text PRIMARY KEY NOT NULL,
	`full_name` text NOT NULL,
	`phone` text NOT NULL,
	`email` text,
	`password_hash` text NOT NULL,
	`fiber_node_pubkey` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_phone_unique` ON `users` (`phone`);--> statement-breakpoint
CREATE UNIQUE INDEX `users_email_unique` ON `users` (`email`);--> statement-breakpoint
CREATE TABLE `vehicles` (
	`id` text PRIMARY KEY NOT NULL,
	`driver_user_id` text NOT NULL,
	`vehicle_type` text NOT NULL,
	`plate_number` text NOT NULL,
	`display_code` text NOT NULL,
	`route_label` text,
	`default_fare` text NOT NULL,
	`asset` text DEFAULT 'CKB' NOT NULL,
	`is_active` integer DEFAULT true NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`driver_user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `vehicles_plate_number_unique` ON `vehicles` (`plate_number`);--> statement-breakpoint
CREATE INDEX `vehicles_driver_user_id_idx` ON `vehicles` (`driver_user_id`);--> statement-breakpoint
CREATE INDEX `vehicles_display_code_idx` ON `vehicles` (`display_code`);