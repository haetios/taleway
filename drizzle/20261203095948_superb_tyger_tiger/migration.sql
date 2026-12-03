CREATE TYPE "email_change_side" AS ENUM('current', 'new');--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "email_change_confirmed" "email_change_side";