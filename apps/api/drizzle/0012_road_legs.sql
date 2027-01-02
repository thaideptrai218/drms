CREATE TABLE "road_legs" (
	"from_place" text NOT NULL,
	"to_place" text NOT NULL,
	"km" double precision NOT NULL,
	"minutes" double precision NOT NULL,
	"line" text NOT NULL,
	"found_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "road_legs_from_place_to_place_pk" PRIMARY KEY("from_place","to_place")
);
--> statement-breakpoint
-- Without a policy, so that no person sees it: it is read by the routing code alone.
ALTER TABLE road_legs ENABLE ROW LEVEL SECURITY;
