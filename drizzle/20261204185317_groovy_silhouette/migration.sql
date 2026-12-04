CREATE TYPE "media_kind" AS ENUM('image', 'sound');--> statement-breakpoint
CREATE TABLE "story_media" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"story_id" integer NOT NULL,
	"kind" "media_kind" NOT NULL,
	"name" varchar(255) NOT NULL,
	"mime" varchar(50) NOT NULL,
	"size" integer NOT NULL,
	"path" text NOT NULL UNIQUE,
	"ready_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "story_media_story_id_index" ON "story_media" ("story_id");--> statement-breakpoint
ALTER TABLE "story_media" ADD CONSTRAINT "story_media_story_id_stories_id_fkey" FOREIGN KEY ("story_id") REFERENCES "stories"("id") ON DELETE CASCADE;