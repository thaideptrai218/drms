CREATE TABLE "delivery_events" (
	"id" uuid PRIMARY KEY NOT NULL,
	"seq" bigserial NOT NULL,
	"org_id" uuid NOT NULL,
	"trip_id" uuid NOT NULL,
	"invoice_id" uuid NOT NULL,
	"actor_id" uuid NOT NULL,
	"outcome" text NOT NULL,
	"reason" text,
	"date" date,
	"replaces" uuid,
	"verdict" text NOT NULL,
	"office" boolean DEFAULT false NOT NULL,
	"why" text,
	"lat" double precision,
	"lng" double precision,
	"accuracy_m" double precision,
	"gps_problem" text,
	"device_at" timestamp with time zone NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "delivery_events_office_check" CHECK ("delivery_events"."office" = ("delivery_events"."why" is not null))
);
--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN "deliver_on" date;--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN "needs_review" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "trip_invoices" ADD COLUMN "returned" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "trips" ADD COLUMN "started_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "trips" ADD COLUMN "finished_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "delivery_events" ADD CONSTRAINT "delivery_events_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_events" ADD CONSTRAINT "delivery_events_trip_id_trips_id_fk" FOREIGN KEY ("trip_id") REFERENCES "public"."trips"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_events" ADD CONSTRAINT "delivery_events_invoice_id_invoices_id_fk" FOREIGN KEY ("invoice_id") REFERENCES "public"."invoices"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_events" ADD CONSTRAINT "delivery_events_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "delivery_events_trip_id_seq_index" ON "delivery_events" USING btree ("trip_id","seq");--> statement-breakpoint
CREATE INDEX "delivery_events_invoice_id_seq_index" ON "delivery_events" USING btree ("invoice_id","seq");--> statement-breakpoint
CREATE UNIQUE INDEX "trips_one_running_per_person" ON "trips" USING btree ("assignee_id") WHERE "trips"."status" = 'running';--> statement-breakpoint
CREATE UNIQUE INDEX "trips_one_running_per_vehicle" ON "trips" USING btree ("vehicle_id") WHERE "trips"."status" = 'running';