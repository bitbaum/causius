CREATE TABLE "settlement_rooms" (
	"id" uuid PRIMARY KEY NOT NULL,
	"sealed_key" text NOT NULL,
	"party_a_token_hash" text NOT NULL,
	"party_b_token_hash" text NOT NULL,
	"status" text DEFAULT 'waiting_b' NOT NULL,
	"sealed_shared" text NOT NULL,
	"sealed_party_a" text NOT NULL,
	"sealed_party_b" text,
	"sealed_analysis" text,
	"party_a_decision" text DEFAULT 'pending' NOT NULL,
	"party_a_option_id" text,
	"party_b_decision" text DEFAULT 'pending' NOT NULL,
	"party_b_option_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "settlement_rooms_status_idx" ON "settlement_rooms" USING btree ("status","created_at");