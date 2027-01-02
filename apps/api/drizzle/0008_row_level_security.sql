-- A second wall behind the checks in the API. The API works as the role drms_app, which owns nothing:
-- without a person set for the transaction it sees no rows at all. Rights of the role itself are
-- given after every migration, see src/db/app-role.ts.
CREATE FUNCTION app_org() RETURNS uuid LANGUAGE sql STABLE AS $$ select nullif(current_setting('app.org_id', true), '')::uuid $$;
--> statement-breakpoint
CREATE FUNCTION app_user() RETURNS uuid LANGUAGE sql STABLE AS $$ select nullif(current_setting('app.user_id', true), '')::uuid $$;
--> statement-breakpoint
CREATE FUNCTION app_role() RETURNS text LANGUAGE sql STABLE AS $$ select current_setting('app.role', true) $$;
--> statement-breakpoint
-- Everybody of the organization reads these; what a driver is shown of it is up to the API.
DO $$ DECLARE name text; BEGIN
  FOREACH name IN ARRAY ARRAY['users', 'warehouses', 'vehicles', 'regions', 'region_names', 'customers', 'delivery_points', 'customer_locations',
    'invoices', 'imports', 'trips', 'trip_invoices', 'trip_versions', 'delivery_events'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', name);
    EXECUTE format('CREATE POLICY read_own_org ON %I FOR SELECT USING (org_id = (select app_org()))', name);
  END LOOP;
  -- Anybody of the organization keeps these up to date.
  FOREACH name IN ARRAY ARRAY['customers', 'delivery_points', 'customer_locations', 'invoices', 'imports'] LOOP
    EXECUTE format('CREATE POLICY add_own_org ON %I FOR INSERT WITH CHECK (org_id = (select app_org()))', name);
    EXECUTE format('CREATE POLICY change_own_org ON %I FOR UPDATE USING (org_id = (select app_org()))', name);
    EXECUTE format('CREATE POLICY remove_own_org ON %I FOR DELETE USING (org_id = (select app_org()))', name);
  END LOOP;
  -- Only an admin changes these.
  FOREACH name IN ARRAY ARRAY['users', 'warehouses', 'vehicles', 'regions', 'region_names'] LOOP
    EXECUTE format('CREATE POLICY add_by_admin ON %I FOR INSERT WITH CHECK (org_id = (select app_org()) and (select app_role()) = ''admin'')', name);
    EXECUTE format('CREATE POLICY change_by_admin ON %I FOR UPDATE USING (org_id = (select app_org()) and (select app_role()) = ''admin'')', name);
  END LOOP;
END $$;
--> statement-breakpoint
CREATE POLICY remove_by_admin ON region_names FOR DELETE USING (org_id = (select app_org()) and (select app_role()) = 'admin');
--> statement-breakpoint
ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY read_own_org ON organizations FOR SELECT USING (id = (select app_org()));
--> statement-breakpoint
-- Its row is locked to take turns, and never changed.
CREATE POLICY lock_own_org ON organizations FOR UPDATE USING (id = (select app_org())) WITH CHECK (false);
--> statement-breakpoint
ALTER TABLE customer_photos ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY own_org ON customer_photos USING (exists (select from customers c where c.id = customer_id));
--> statement-breakpoint
-- Passwords and sessions: an admin resets them here, signing in does not go through this role.
ALTER TABLE accounts ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY by_admin ON accounts USING ((select app_role()) = 'admin' and exists (select from users u where u.id = user_id));
--> statement-breakpoint
ALTER TABLE sessions ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY by_admin ON sessions USING ((select app_role()) = 'admin' and exists (select from users u where u.id = user_id));
--> statement-breakpoint
ALTER TABLE verifications ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
-- A driver prepares and drives only their own trips.
CREATE POLICY add_trip ON trips FOR INSERT
  WITH CHECK (org_id = (select app_org()) and ((select app_role()) in ('admin', 'warehouse') or assignee_id = (select app_user())));
--> statement-breakpoint
CREATE POLICY change_trip ON trips FOR UPDATE
  USING (org_id = (select app_org()) and ((select app_role()) in ('admin', 'warehouse') or assignee_id = (select app_user())));
--> statement-breakpoint
CREATE FUNCTION may_change_trip(trip uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
  select (select public.app_role()) in ('admin', 'warehouse') or exists (select from public.trips t where t.id = trip and t.assignee_id = (select public.app_user()))
$$;
--> statement-breakpoint
CREATE POLICY add_to_trip ON trip_invoices FOR INSERT WITH CHECK (org_id = (select app_org()) and may_change_trip(trip_id));
--> statement-breakpoint
CREATE POLICY change_in_trip ON trip_invoices FOR UPDATE USING (org_id = (select app_org()) and may_change_trip(trip_id));
--> statement-breakpoint
CREATE POLICY add_version ON trip_versions FOR INSERT
  WITH CHECK (org_id = (select app_org()) and created_by = (select app_user()) and may_change_trip(trip_id));
--> statement-breakpoint
-- Nobody reports in another person's name, and only an admin for somebody else's trip.
CREATE POLICY add_event ON delivery_events FOR INSERT WITH CHECK (
  org_id = (select app_org()) and actor_id = (select app_user())
  and case when office then (select app_role()) = 'admin' else exists (select from trips t where t.id = trip_id and t.assignee_id = (select app_user())) end
);
--> statement-breakpoint
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY read_by_admin ON audit_logs FOR SELECT USING (org_id = (select app_org()) and (select app_role()) = 'admin');
--> statement-breakpoint
CREATE POLICY add_own_deed ON audit_logs FOR INSERT WITH CHECK (org_id = (select app_org()) and actor_id = (select app_user()));
--> statement-breakpoint
-- Counted for everybody together, outside of any person's transaction.
ALTER TABLE routing_usage ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY read_by_staff ON routing_usage FOR SELECT USING ((select app_role()) in ('admin', 'warehouse'));
