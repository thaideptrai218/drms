ALTER TABLE "customers" ADD COLUMN "ward" text DEFAULT '' NOT NULL;--> statement-breakpoint
-- Regions now come with the customers, whom everybody may add. Renaming them stays with the admin.
DROP POLICY add_by_admin ON regions;
--> statement-breakpoint
DROP POLICY add_by_admin ON region_names;
--> statement-breakpoint
CREATE POLICY add_own_org ON regions FOR INSERT WITH CHECK (org_id = (select app_org()));
--> statement-breakpoint
CREATE POLICY add_own_org ON region_names FOR INSERT WITH CHECK (org_id = (select app_org()));
