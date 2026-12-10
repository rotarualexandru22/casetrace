CREATE TABLE "rule_versions" (
	"rule_id" bigint NOT NULL,
	"version" smallint NOT NULL,
	"params" jsonb NOT NULL,
	"reason" text NOT NULL,
	"changed_by_id" bigint,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "rule_versions_pkey" PRIMARY KEY("rule_id","version"),
	CONSTRAINT "rule_versions_version_positive" CHECK ("rule_versions"."version" > 0)
);
--> statement-breakpoint
ALTER TABLE "rule_versions" ADD CONSTRAINT "rule_versions_rule_id_rules_id_fk" FOREIGN KEY ("rule_id") REFERENCES "public"."rules"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rule_versions" ADD CONSTRAINT "rule_versions_changed_by_id_users_id_fk" FOREIGN KEY ("changed_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
-- Versions are written once.
CREATE TRIGGER rule_versions_no_update_or_delete
  BEFORE UPDATE OR DELETE ON rule_versions
  FOR EACH ROW EXECUTE FUNCTION reject_record_change();
--> statement-breakpoint
-- Rules that already exist keep their current parameters as their first recorded version.
INSERT INTO rule_versions (rule_id, version, params, reason, changed_by_id, created_at)
SELECT id, version, params, 'Parameters in use when version history started.', NULL, updated_at
FROM rules;
