CREATE TABLE "room_contact_log" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"matter_id" uuid NOT NULL,
	"contact_id" uuid NOT NULL,
	"actor" text NOT NULL,
	"action" text NOT NULL,
	"sealed_body" text NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "room_contact_log" ADD CONSTRAINT "room_contact_log_matter_id_matters_id_fk" FOREIGN KEY ("matter_id") REFERENCES "public"."matters"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "room_contact_log_matter_idx" ON "room_contact_log" USING btree ("matter_id","contact_id");--> statement-breakpoint
CREATE FUNCTION prevent_room_contact_edit() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'the contact log is never rewritten';
END;
$$;
--> statement-breakpoint
CREATE TRIGGER room_contact_log_no_update BEFORE UPDATE ON room_contact_log
FOR EACH STATEMENT EXECUTE FUNCTION prevent_room_contact_edit();
