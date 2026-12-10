ALTER TABLE "chunk" ADD COLUMN "section_title" text;--> statement-breakpoint
ALTER TABLE "document" ADD COLUMN "orgao" varchar(255);--> statement-breakpoint
ALTER TABLE "document" ADD COLUMN "ano" integer;--> statement-breakpoint
ALTER TABLE "document" ADD COLUMN "edital_numero" varchar(255);--> statement-breakpoint
ALTER TABLE "document" ADD COLUMN "content_hash" varchar(255);--> statement-breakpoint
ALTER TABLE "chunk" DROP COLUMN "search_vector";--> statement-breakpoint
ALTER TABLE "chunk" ADD COLUMN "search_vector" "tsvector" GENERATED ALWAYS AS (setweight(to_tsvector('portuguese', coalesce(section_title, '')), 'A') || setweight(to_tsvector('portuguese', content), 'B')) STORED;--> statement-breakpoint
CREATE INDEX "chunk_search_vector_idx" ON "chunk" USING gin ("search_vector");