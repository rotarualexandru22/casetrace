ALTER TABLE "cases" ADD COLUMN "origin_alert_id" bigint;--> statement-breakpoint
ALTER TABLE "cases" ADD CONSTRAINT "cases_origin_alert_id_alerts_id_fk" FOREIGN KEY ("origin_alert_id") REFERENCES "public"."alerts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cases" ADD CONSTRAINT "cases_origin_alert_id_key" UNIQUE("origin_alert_id");