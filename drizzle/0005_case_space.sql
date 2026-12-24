CREATE TABLE "room_audit" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"matter_id" uuid NOT NULL,
	"invite_id" uuid NOT NULL,
	"actor" text NOT NULL,
	"action" text NOT NULL,
	"detail" text,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "room_invites" (
	"id" uuid PRIMARY KEY NOT NULL,
	"matter_id" uuid NOT NULL,
	"invitee" text,
	"invitee_email" text,
	"helper_id" uuid,
	"engagement_id" uuid,
	"role" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "dedupe_key" text;--> statement-breakpoint
ALTER TABLE "matters" ADD COLUMN "room_shared" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "participants" ADD COLUMN "sealed_member_key" text;--> statement-breakpoint
ALTER TABLE "room_invites" ADD CONSTRAINT "room_invites_matter_id_matters_id_fk" FOREIGN KEY ("matter_id") REFERENCES "public"."matters"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "room_invites" ADD CONSTRAINT "room_invites_invitee_users_id_fk" FOREIGN KEY ("invitee") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "room_invites" ADD CONSTRAINT "room_invites_helper_id_helpers_id_fk" FOREIGN KEY ("helper_id") REFERENCES "public"."helpers"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "room_invites" ADD CONSTRAINT "room_invites_engagement_id_engagements_id_fk" FOREIGN KEY ("engagement_id") REFERENCES "public"."engagements"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "room_audit_invite_idx" ON "room_audit" USING btree ("invite_id","action");--> statement-breakpoint
CREATE UNIQUE INDEX "room_invites_slot_idx" ON "room_invites" USING btree ("matter_id") WHERE status in ('pending', 'accepted');--> statement-breakpoint
CREATE INDEX "room_invites_invitee_idx" ON "room_invites" USING btree ("invitee");--> statement-breakpoint
CREATE UNIQUE INDEX "events_dedupe_idx" ON "events" USING btree ("matter_id","dedupe_key");--> statement-breakpoint
CREATE FUNCTION prevent_room_audit_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'room audit is append-only';
END;
$$;
--> statement-breakpoint
CREATE TRIGGER room_audit_append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON room_audit
FOR EACH STATEMENT EXECUTE FUNCTION prevent_room_audit_mutation();
