CREATE TYPE "public"."related_party_role" AS ENUM('director', 'owner');--> statement-breakpoint
CREATE TABLE "customer_related_parties" (
	"customer_id" bigint NOT NULL,
	"related_party_id" bigint NOT NULL,
	"role" "related_party_role" NOT NULL,
	CONSTRAINT "customer_related_parties_pkey" PRIMARY KEY("customer_id","related_party_id","role")
);
--> statement-breakpoint
CREATE TABLE "related_parties" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "related_parties_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"name" text NOT NULL,
	"birth_date" date NOT NULL,
	"country" char(2) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "related_parties_person_key" UNIQUE("name","birth_date"),
	CONSTRAINT "related_parties_country_iso" CHECK ("related_parties"."country" ~ '^[A-Z]{2}$')
);
--> statement-breakpoint
ALTER TABLE "customers" ADD COLUMN "address_line" text;--> statement-breakpoint
ALTER TABLE "customers" ADD COLUMN "postal_code" text;--> statement-breakpoint
ALTER TABLE "customers" ADD COLUMN "city" text;--> statement-breakpoint
ALTER TABLE "customer_related_parties" ADD CONSTRAINT "customer_related_parties_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "customer_related_parties" ADD CONSTRAINT "customer_related_parties_related_party_id_related_parties_id_fk" FOREIGN KEY ("related_party_id") REFERENCES "public"."related_parties"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "customer_related_parties_party_idx" ON "customer_related_parties" USING btree ("related_party_id");--> statement-breakpoint
ALTER TABLE "customers" ADD CONSTRAINT "customers_address_complete" CHECK (num_nonnulls("customers"."address_line", "customers"."postal_code", "customers"."city") IN (0, 3));