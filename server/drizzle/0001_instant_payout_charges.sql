ALTER TABLE "wallet_txns" ADD COLUMN "stripe_charge_id" text;--> statement-breakpoint
ALTER TABLE "wallet_txns" ADD COLUMN "stripe_charge_used_cents" integer DEFAULT 0 NOT NULL;
