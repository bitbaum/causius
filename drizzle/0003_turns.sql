CREATE TABLE "turns" (
	"id" uuid PRIMARY KEY NOT NULL,
	"matter_id" uuid NOT NULL,
	"sub" text NOT NULL,
	"status" text DEFAULT 'queued' NOT NULL,
	"stage" text,
	"attempts" integer DEFAULT 0 NOT NULL,
	"idempotency_key" text,
	"message_event_id" bigint,
	"model" text,
	"locale" text,
	"byok" boolean DEFAULT false NOT NULL,
	"error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"started_at" timestamp with time zone,
	"finished_at" timestamp with time zone,
	"lease_until" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "turns" ADD CONSTRAINT "turns_matter_id_matters_id_fk" FOREIGN KEY ("matter_id") REFERENCES "public"."matters"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "turns_matter_idx" ON "turns" USING btree ("matter_id","created_at");--> statement-breakpoint
CREATE INDEX "turns_status_idx" ON "turns" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "turns_idempotency_idx" ON "turns" USING btree ("matter_id","idempotency_key") WHERE idempotency_key is not null;