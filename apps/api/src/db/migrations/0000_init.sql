CREATE TYPE "public"."account_status" AS ENUM('active', 'dormant', 'closed');--> statement-breakpoint
CREATE TYPE "public"."counterparty_type" AS ENUM('individual', 'business', 'crypto_exchange', 'utility_provider', 'tax_authority');--> statement-breakpoint
CREATE TYPE "public"."customer_type" AS ENUM('individual', 'business');--> statement-breakpoint
CREATE TYPE "public"."risk_rating" AS ENUM('low', 'medium', 'high');--> statement-breakpoint
CREATE TYPE "public"."transaction_channel" AS ENUM('transfer', 'card', 'cash', 'crypto', 'p2p');--> statement-breakpoint
CREATE TYPE "public"."transaction_direction" AS ENUM('in', 'out');--> statement-breakpoint
CREATE TYPE "public"."typology" AS ENUM('structuring', 'pass_through', 'funnel', 'high_risk_jurisdiction', 'profile_deviation', 'shell_company', 'p2p_crypto');--> statement-breakpoint
CREATE TABLE "accounts" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "accounts_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"customer_id" bigint NOT NULL,
	"iban" text NOT NULL,
	"currency" char(3) DEFAULT 'EUR' NOT NULL,
	"status" "account_status" DEFAULT 'active' NOT NULL,
	"opened_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "accounts_iban_key" UNIQUE("iban"),
	CONSTRAINT "accounts_currency_iso" CHECK ("accounts"."currency" ~ '^[A-Z]{3}$')
);
--> statement-breakpoint
CREATE TABLE "counterparties" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "counterparties_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"name" text NOT NULL,
	"country" char(2) NOT NULL,
	"type" "counterparty_type" NOT NULL,
	"iban" text,
	"account_ref" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "counterparties_iban_key" UNIQUE("iban"),
	CONSTRAINT "counterparties_account_ref_key" UNIQUE("account_ref"),
	CONSTRAINT "counterparties_country_iso" CHECK ("counterparties"."country" ~ '^[A-Z]{2}$'),
	CONSTRAINT "counterparties_has_reference" CHECK ("counterparties"."iban" IS NOT NULL OR "counterparties"."account_ref" IS NOT NULL)
);
--> statement-breakpoint
CREATE TABLE "customers" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "customers_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"type" "customer_type" NOT NULL,
	"name" text NOT NULL,
	"country" char(2) NOT NULL,
	"risk_rating" "risk_rating" NOT NULL,
	"declared_activity" text NOT NULL,
	"expected_monthly_volume" numeric(18, 2) NOT NULL,
	"onboarded_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "customers_country_iso" CHECK ("customers"."country" ~ '^[A-Z]{2}$'),
	CONSTRAINT "customers_expected_volume_non_negative" CHECK ("customers"."expected_monthly_volume" >= 0)
);
--> statement-breakpoint
CREATE TABLE "synthetic_labels" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "synthetic_labels_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"customer_id" bigint NOT NULL,
	"typology" "typology" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "synthetic_labels_customer_typology_key" UNIQUE("customer_id","typology")
);
--> statement-breakpoint
CREATE TABLE "transactions" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "transactions_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"account_id" bigint NOT NULL,
	"counterparty_id" bigint,
	"direction" "transaction_direction" NOT NULL,
	"amount" numeric(18, 2) NOT NULL,
	"currency" char(3) DEFAULT 'EUR' NOT NULL,
	"channel" "transaction_channel" NOT NULL,
	"reference" text DEFAULT '' NOT NULL,
	"booked_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "transactions_amount_positive" CHECK ("transactions"."amount" > 0),
	CONSTRAINT "transactions_currency_iso" CHECK ("transactions"."currency" ~ '^[A-Z]{3}$'),
	CONSTRAINT "transactions_counterparty_unless_cash" CHECK ("transactions"."channel" = 'cash' OR "transactions"."counterparty_id" IS NOT NULL)
);
--> statement-breakpoint
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "synthetic_labels" ADD CONSTRAINT "synthetic_labels_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_counterparty_id_counterparties_id_fk" FOREIGN KEY ("counterparty_id") REFERENCES "public"."counterparties"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "accounts_customer_id_idx" ON "accounts" USING btree ("customer_id");--> statement-breakpoint
CREATE INDEX "transactions_account_booked_at_idx" ON "transactions" USING btree ("account_id","booked_at");--> statement-breakpoint
CREATE INDEX "transactions_counterparty_id_idx" ON "transactions" USING btree ("counterparty_id");--> statement-breakpoint
CREATE INDEX "transactions_booked_at_idx" ON "transactions" USING btree ("booked_at");