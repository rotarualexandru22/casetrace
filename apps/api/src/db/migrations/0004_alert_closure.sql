CREATE TYPE "public"."alert_close_reason" AS ENUM('explained_by_profile', 'documented_activity', 'duplicate', 'data_error', 'other');--> statement-breakpoint
ALTER TABLE "alerts" ADD COLUMN "closed_reason" "alert_close_reason";--> statement-breakpoint
ALTER TABLE "alerts" ADD COLUMN "closed_note" text;--> statement-breakpoint
ALTER TABLE "alerts" ADD COLUMN "closed_by_id" bigint;--> statement-breakpoint
ALTER TABLE "alerts" ADD COLUMN "closed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "alerts" ADD CONSTRAINT "alerts_closed_by_id_users_id_fk" FOREIGN KEY ("closed_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "alerts_assignee_id_idx" ON "alerts" USING btree ("assignee_id");--> statement-breakpoint
ALTER TABLE "alerts" ADD CONSTRAINT "alerts_closure_complete" CHECK (num_nonnulls("alerts"."closed_reason", "alerts"."closed_note", "alerts"."closed_by_id", "alerts"."closed_at") IN (0, 4));