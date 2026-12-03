DROP INDEX IF EXISTS "posts_author_idx";--> statement-breakpoint
DROP INDEX IF EXISTS "stances_voter_idx";--> statement-breakpoint
DROP INDEX IF EXISTS "votes_voter_idx";--> statement-breakpoint
DROP INDEX IF EXISTS "webhooks_owner_idx";--> statement-breakpoint
DELETE FROM "webhook_deliveries";--> statement-breakpoint
DELETE FROM "webhooks";--> statement-breakpoint
DELETE FROM "stances";--> statement-breakpoint
DELETE FROM "votes";--> statement-breakpoint
DELETE FROM "profiles";--> statement-breakpoint
ALTER TABLE "stances" DROP CONSTRAINT IF EXISTS "stances_post_id_voter_pubkey_pk";--> statement-breakpoint
ALTER TABLE "votes" DROP CONSTRAINT IF EXISTS "votes_post_id_voter_pubkey_pk";--> statement-breakpoint
ALTER TABLE "profiles" DROP CONSTRAINT IF EXISTS "profiles_pkey";--> statement-breakpoint
ALTER TABLE "posts" ADD COLUMN "author_key_id" text;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "key_id" text NOT NULL;--> statement-breakpoint
ALTER TABLE "stances" ADD COLUMN "voter_key_id" text NOT NULL;--> statement-breakpoint
ALTER TABLE "votes" ADD COLUMN "voter_key_id" text NOT NULL;--> statement-breakpoint
ALTER TABLE "webhook_deliveries" ADD COLUMN "owner_key_id" text NOT NULL;--> statement-breakpoint
ALTER TABLE "webhooks" ADD COLUMN "owner_key_id" text NOT NULL;--> statement-breakpoint
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_pkey" PRIMARY KEY("key_id");--> statement-breakpoint
ALTER TABLE "stances" ADD CONSTRAINT "stances_post_id_voter_key_id_pk" PRIMARY KEY("post_id","voter_key_id");--> statement-breakpoint
ALTER TABLE "votes" ADD CONSTRAINT "votes_post_id_voter_key_id_pk" PRIMARY KEY("post_id","voter_key_id");--> statement-breakpoint
CREATE INDEX "posts_author_key_id_idx" ON "posts" USING btree ("author_key_id");--> statement-breakpoint
CREATE INDEX "stances_voter_idx" ON "stances" USING btree ("voter_key_id");--> statement-breakpoint
CREATE INDEX "votes_voter_idx" ON "votes" USING btree ("voter_key_id");--> statement-breakpoint
CREATE INDEX "webhooks_owner_idx" ON "webhooks" USING btree ("owner_key_id");--> statement-breakpoint
ALTER TABLE "webhook_deliveries" DROP COLUMN "owner_pubkey";
