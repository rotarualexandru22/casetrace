CREATE TYPE "public"."case_priority" AS ENUM('low', 'medium', 'high');--> statement-breakpoint
CREATE TYPE "public"."case_status" AS ENUM('open', 'in_progress', 'pending_rfi', 'pending_qa', 'closed_no_action', 'closed_sar');--> statement-breakpoint
CREATE TYPE "public"."rfi_outcome" AS ENUM('satisfactory', 'insufficient', 'no_response');--> statement-breakpoint
CREATE TABLE "case_alerts" (
	"case_id" bigint NOT NULL,
	"alert_id" bigint NOT NULL,
	CONSTRAINT "case_alerts_pkey" PRIMARY KEY("case_id","alert_id"),
	CONSTRAINT "case_alerts_alert_id_key" UNIQUE("alert_id")
);
--> statement-breakpoint
CREATE TABLE "case_notes" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "case_notes_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"case_id" bigint NOT NULL,
	"author_id" bigint NOT NULL,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "cases" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "cases_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"customer_id" bigint NOT NULL,
	"status" "case_status" DEFAULT 'open' NOT NULL,
	"priority" "case_priority" NOT NULL,
	"assignee_id" bigint NOT NULL,
	"opened_at" timestamp with time zone DEFAULT now() NOT NULL,
	"sla_due_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "cases_sla_after_opening" CHECK ("cases"."sla_due_at" > "cases"."opened_at")
);
--> statement-breakpoint
CREATE TABLE "rfis" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "rfis_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"case_id" bigint NOT NULL,
	"sent_by_id" bigint NOT NULL,
	"questions" text NOT NULL,
	"sent_at" timestamp with time zone DEFAULT now() NOT NULL,
	"due_at" timestamp with time zone NOT NULL,
	"first_reminder_at" timestamp with time zone,
	"final_reminder_at" timestamp with time zone,
	"response" text,
	"responded_at" timestamp with time zone,
	"response_simulated" boolean DEFAULT false NOT NULL,
	"outcome" "rfi_outcome",
	"decision_comment" text,
	"decided_by_id" bigint,
	"decided_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "rfis_due_after_sent" CHECK ("rfis"."due_at" > "rfis"."sent_at"),
	CONSTRAINT "rfis_response_complete" CHECK (num_nonnulls("rfis"."response", "rfis"."responded_at") IN (0, 2)),
	CONSTRAINT "rfis_decision_complete" CHECK (num_nonnulls("rfis"."outcome", "rfis"."decision_comment", "rfis"."decided_by_id", "rfis"."decided_at") IN (0, 4)),
	CONSTRAINT "rfis_outcome_matches_response" CHECK ("rfis"."outcome" IS NULL OR ("rfis"."outcome" = 'no_response') = ("rfis"."response" IS NULL))
);
--> statement-breakpoint
ALTER TABLE "case_alerts" ADD CONSTRAINT "case_alerts_case_id_cases_id_fk" FOREIGN KEY ("case_id") REFERENCES "public"."cases"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "case_alerts" ADD CONSTRAINT "case_alerts_alert_id_alerts_id_fk" FOREIGN KEY ("alert_id") REFERENCES "public"."alerts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "case_notes" ADD CONSTRAINT "case_notes_case_id_cases_id_fk" FOREIGN KEY ("case_id") REFERENCES "public"."cases"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "case_notes" ADD CONSTRAINT "case_notes_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cases" ADD CONSTRAINT "cases_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cases" ADD CONSTRAINT "cases_assignee_id_users_id_fk" FOREIGN KEY ("assignee_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rfis" ADD CONSTRAINT "rfis_case_id_cases_id_fk" FOREIGN KEY ("case_id") REFERENCES "public"."cases"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rfis" ADD CONSTRAINT "rfis_sent_by_id_users_id_fk" FOREIGN KEY ("sent_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rfis" ADD CONSTRAINT "rfis_decided_by_id_users_id_fk" FOREIGN KEY ("decided_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "case_notes_case_id_idx" ON "case_notes" USING btree ("case_id");--> statement-breakpoint
CREATE UNIQUE INDEX "cases_one_open_per_customer" ON "cases" USING btree ("customer_id") WHERE "cases"."status" NOT IN ('closed_no_action', 'closed_sar');--> statement-breakpoint
CREATE INDEX "cases_customer_id_idx" ON "cases" USING btree ("customer_id");--> statement-breakpoint
CREATE INDEX "cases_assignee_id_idx" ON "cases" USING btree ("assignee_id");--> statement-breakpoint
CREATE INDEX "cases_status_sla_idx" ON "cases" USING btree ("status","sla_due_at");--> statement-breakpoint
CREATE INDEX "rfis_case_id_idx" ON "rfis" USING btree ("case_id");--> statement-breakpoint
CREATE UNIQUE INDEX "rfis_one_open_per_case" ON "rfis" USING btree ("case_id") WHERE "rfis"."outcome" IS NULL;