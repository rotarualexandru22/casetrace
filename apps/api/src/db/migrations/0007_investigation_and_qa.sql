CREATE TYPE "public"."investigation_outcome" AS ENUM('close_after_review', 'escalate');--> statement-breakpoint
CREATE TYPE "public"."qa_result" AS ENUM('approved', 'returned');--> statement-breakpoint
CREATE TYPE "public"."red_flag_decision" AS ENUM('confirmed', 'dismissed');--> statement-breakpoint
CREATE TYPE "public"."red_flag_origin" AS ENUM('suggested', 'manual');--> statement-breakpoint
CREATE TABLE "case_investigations" (
	"case_id" bigint PRIMARY KEY NOT NULL,
	"sar_summary" text DEFAULT '' NOT NULL,
	"period_from" date,
	"period_to" date,
	"analysis" text DEFAULT '' NOT NULL,
	"outcome" "investigation_outcome",
	"rationale" text DEFAULT '' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "case_investigations_period" CHECK (num_nonnulls("case_investigations"."period_from", "case_investigations"."period_to") IN (0, 2) AND "case_investigations"."period_from" <= "case_investigations"."period_to")
);
--> statement-breakpoint
CREATE TABLE "case_red_flags" (
	"case_id" bigint NOT NULL,
	"code" text NOT NULL,
	"origin" "red_flag_origin" NOT NULL,
	"decision" "red_flag_decision" NOT NULL,
	"evidence" text,
	"decided_by_id" bigint NOT NULL,
	"decided_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "case_red_flags_pkey" PRIMARY KEY("case_id","code")
);
--> statement-breakpoint
CREATE TABLE "case_submissions" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "case_submissions_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"case_id" bigint NOT NULL,
	"version" smallint NOT NULL,
	"submitted_by_id" bigint NOT NULL,
	"submitted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"outcome" "investigation_outcome" NOT NULL,
	"snapshot" jsonb NOT NULL,
	CONSTRAINT "case_submissions_case_version_key" UNIQUE("case_id","version"),
	CONSTRAINT "case_submissions_version_positive" CHECK ("case_submissions"."version" > 0)
);
--> statement-breakpoint
CREATE TABLE "qa_reviews" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "qa_reviews_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"submission_id" bigint NOT NULL,
	"reviewer_id" bigint NOT NULL,
	"result" "qa_result" NOT NULL,
	"checklist" jsonb NOT NULL,
	"reasons" text[] NOT NULL,
	"comment" text NOT NULL,
	"reviewed_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "qa_reviews_submission_key" UNIQUE("submission_id"),
	CONSTRAINT "qa_reviews_return_explained" CHECK ("qa_reviews"."result" = 'approved' OR (cardinality("qa_reviews"."reasons") > 0 AND "qa_reviews"."comment" <> ''))
);
--> statement-breakpoint
-- Renaming keeps the existing rows, the default and the partial index on open cases.
ALTER TYPE "public"."case_status" RENAME VALUE 'closed_no_action' TO 'closed_reviewed';--> statement-breakpoint
ALTER TYPE "public"."case_status" RENAME VALUE 'closed_sar' TO 'closed_escalated';--> statement-breakpoint
ALTER TABLE "case_investigations" ADD CONSTRAINT "case_investigations_case_id_cases_id_fk" FOREIGN KEY ("case_id") REFERENCES "public"."cases"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "case_red_flags" ADD CONSTRAINT "case_red_flags_case_id_cases_id_fk" FOREIGN KEY ("case_id") REFERENCES "public"."cases"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "case_red_flags" ADD CONSTRAINT "case_red_flags_decided_by_id_users_id_fk" FOREIGN KEY ("decided_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "case_submissions" ADD CONSTRAINT "case_submissions_case_id_cases_id_fk" FOREIGN KEY ("case_id") REFERENCES "public"."cases"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "case_submissions" ADD CONSTRAINT "case_submissions_submitted_by_id_users_id_fk" FOREIGN KEY ("submitted_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "qa_reviews" ADD CONSTRAINT "qa_reviews_submission_id_case_submissions_id_fk" FOREIGN KEY ("submission_id") REFERENCES "public"."case_submissions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "qa_reviews" ADD CONSTRAINT "qa_reviews_reviewer_id_users_id_fk" FOREIGN KEY ("reviewer_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint--> statement-breakpoint
-- Submissions and reviews are written once.
CREATE FUNCTION reject_record_change() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION '% is read-only: % is not allowed', TG_TABLE_NAME, TG_OP
    USING ERRCODE = 'insufficient_privilege';
END;
$$;
--> statement-breakpoint
CREATE TRIGGER case_submissions_no_update_or_delete
  BEFORE UPDATE OR DELETE ON case_submissions
  FOR EACH ROW EXECUTE FUNCTION reject_record_change();
--> statement-breakpoint
CREATE TRIGGER qa_reviews_no_update_or_delete
  BEFORE UPDATE OR DELETE ON qa_reviews
  FOR EACH ROW EXECUTE FUNCTION reject_record_change();
--> statement-breakpoint
-- Cases sent to QA before submissions were stored return to their owner, who submits them again.
INSERT INTO audit_log (actor_id, action, entity_type, entity_id, before, after)
SELECT NULL, 'case.reopened_for_investigation', 'case', id::text,
       '{"status":"pending_qa"}'::jsonb, '{"status":"in_progress"}'::jsonb
FROM cases WHERE status = 'pending_qa';
--> statement-breakpoint
UPDATE cases SET status = 'in_progress', updated_at = now() WHERE status = 'pending_qa';
