ALTER TABLE `gift_orders` ADD `installments` int DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE `gift_orders` ADD `interest_cents` int DEFAULT 0 NOT NULL;