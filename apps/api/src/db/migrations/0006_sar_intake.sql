CREATE TYPE "public"."sar_source" AS ENUM('analyst', 'branch_staff', 'customer_service', 'other_team');--> statement-breakpoint
CREATE TYPE "public"."sar_status" AS ENUM('draft', 'queued', 'assigned', 'opened', 'discarded');--> statement-breakpoint
CREATE TABLE "sar_alerts" (
	"sar_id" bigint NOT NULL,
	"alert_id" bigint NOT NULL,
	CONSTRAINT "sar_alerts_pkey" PRIMARY KEY("sar_id","alert_id")
);
--> statement-breakpoint
CREATE TABLE "sars" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "sars_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"customer_id" bigint NOT NULL,
	"source" "sar_source" NOT NULL,
	"status" "sar_status" DEFAULT 'draft' NOT NULL,
	"priority" "case_priority" DEFAULT 'medium' NOT NULL,
	"summary" text DEFAULT '' NOT NULL,
	"who" text DEFAULT '' NOT NULL,
	"locations" text DEFAULT '' NOT NULL,
	"reason" text DEFAULT '' NOT NULL,
	"activity" text DEFAULT '' NOT NULL,
	"timing" text DEFAULT '' NOT NULL,
	"method" text DEFAULT '' NOT NULL,
	"author_id" bigint,
	"assignee_id" bigint,
	"case_id" bigint,
	"referral_key" text,
	"submitted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sars_referral_key" UNIQUE("referral_key"),
	CONSTRAINT "sars_author_unless_loaded" CHECK ("sars"."author_id" IS NOT NULL OR "sars"."referral_key" IS NOT NULL),
	CONSTRAINT "sars_submitted_complete" CHECK ("sars"."status" IN ('draft', 'discarded') OR ("sars"."submitted_at" IS NOT NULL AND "sars"."summary" <> '' AND "sars"."who" <> '' AND "sars"."locations" <> '' AND "sars"."reason" <> '')),
	CONSTRAINT "sars_assignee_matches_status" CHECK (("sars"."status" IN ('assigned', 'opened')) = ("sars"."assignee_id" IS NOT NULL)),
	CONSTRAINT "sars_case_matches_status" CHECK (("sars"."status" = 'opened') = ("sars"."case_id" IS NOT NULL))
);
--> statement-breakpoint
ALTER TABLE "sar_alerts" ADD CONSTRAINT "sar_alerts_sar_id_sars_id_fk" FOREIGN KEY ("sar_id") REFERENCES "public"."sars"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sar_alerts" ADD CONSTRAINT "sar_alerts_alert_id_alerts_id_fk" FOREIGN KEY ("alert_id") REFERENCES "public"."alerts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sars" ADD CONSTRAINT "sars_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sars" ADD CONSTRAINT "sars_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sars" ADD CONSTRAINT "sars_assignee_id_users_id_fk" FOREIGN KEY ("assignee_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sars" ADD CONSTRAINT "sars_case_id_cases_id_fk" FOREIGN KEY ("case_id") REFERENCES "public"."cases"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "sar_alerts_alert_id_idx" ON "sar_alerts" USING btree ("alert_id");--> statement-breakpoint
CREATE INDEX "sars_status_priority_idx" ON "sars" USING btree ("status","priority","submitted_at");--> statement-breakpoint
CREATE INDEX "sars_customer_id_idx" ON "sars" USING btree ("customer_id");--> statement-breakpoint
CREATE INDEX "sars_assignee_id_idx" ON "sars" USING btree ("assignee_id");--> statement-breakpoint
CREATE INDEX "sars_author_id_idx" ON "sars" USING btree ("author_id");--> statement-breakpoint
CREATE INDEX "sars_case_id_idx" ON "sars" USING btree ("case_id");