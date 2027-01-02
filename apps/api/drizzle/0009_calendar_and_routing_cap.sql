CREATE TABLE "calendar_days" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"date" date NOT NULL,
	"region_id" uuid,
	"kind" text NOT NULL,
	"note" text NOT NULL,
	CONSTRAINT "calendar_days_unique" UNIQUE NULLS NOT DISTINCT("org_id","date","region_id"),
	CONSTRAINT "calendar_days_kind_check" CHECK ("calendar_days"."kind" = 'off' or ("calendar_days"."kind" = 'extra' and "calendar_days"."region_id" is not null))
);
--> statement-breakpoint
CREATE TABLE "routing_settings" (
	"id" boolean PRIMARY KEY DEFAULT true NOT NULL,
	"monthly_cap" integer NOT NULL,
	CONSTRAINT "routing_settings_one_row" CHECK ("routing_settings"."id")
);
--> statement-breakpoint
ALTER TABLE "regions" ADD COLUMN "weekdays" integer[] DEFAULT '{}'::integer[] NOT NULL;--> statement-breakpoint
ALTER TABLE "calendar_days" ADD CONSTRAINT "calendar_days_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "calendar_days" ADD CONSTRAINT "calendar_days_region_id_regions_id_fk" FOREIGN KEY ("region_id") REFERENCES "public"."regions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE calendar_days ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY read_own_org ON calendar_days FOR SELECT USING (org_id = (select app_org()));
--> statement-breakpoint
CREATE POLICY change_by_admin ON calendar_days USING (org_id = (select app_org()) and (select app_role()) = 'admin');
--> statement-breakpoint
ALTER TABLE routing_settings ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY read_by_staff ON routing_settings FOR SELECT USING ((select app_role()) in ('admin', 'warehouse'));
--> statement-breakpoint
CREATE POLICY change_by_admin ON routing_settings USING ((select app_role()) = 'admin');
