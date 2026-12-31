CREATE TABLE "ai_spend" (
	"id" uuid PRIMARY KEY NOT NULL,
	"sub" text NOT NULL,
	"source" text NOT NULL,
	"kind" text NOT NULL,
	"micro" bigint NOT NULL,
	"state" text DEFAULT 'spent' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "customer_payments" (
	"id" text PRIMARY KEY NOT NULL,
	"sub" text NOT NULL,
	"gross_micro" bigint NOT NULL,
	"fees_micro" bigint NOT NULL,
	"vat_micro" bigint NOT NULL,
	"covers_from" timestamp with time zone NOT NULL,
	"covers_until" timestamp with time zone NOT NULL,
	"refunded_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "growth_events" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"subject" text NOT NULL,
	"kind" text NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	"actor" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "growth_prospects" (
	"id" uuid PRIMARY KEY NOT NULL,
	"segment" text NOT NULL,
	"organisation" text NOT NULL,
	"region" text NOT NULL,
	"language" text NOT NULL,
	"role" text NOT NULL,
	"name" text,
	"email" text,
	"signal" text NOT NULL,
	"signal_url" text NOT NULL,
	"hook" text NOT NULL,
	"ask" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "owner_settings" (
	"key" text PRIMARY KEY NOT NULL,
	"value" text NOT NULL,
	"updated_by" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "ai_spend_sub_idx" ON "ai_spend" USING btree ("sub","created_at");--> statement-breakpoint
CREATE INDEX "ai_spend_at_idx" ON "ai_spend" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "customer_payments_sub_idx" ON "customer_payments" USING btree ("sub","covers_until");--> statement-breakpoint
CREATE INDEX "growth_events_subject_idx" ON "growth_events" USING btree ("subject","id");