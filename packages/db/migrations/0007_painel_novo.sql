ALTER TABLE `gift_orders` ADD `refunded_at` datetime(3);--> statement-breakpoint
ALTER TABLE `gift_orders` ADD `refund_note` varchar(191);--> statement-breakpoint
ALTER TABLE `messages` ADD `hidden_at` datetime(3);--> statement-breakpoint
ALTER TABLE `settings` ADD `updated_by` varchar(191);