CREATE TABLE "almanac_reports" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"invocation_id" text NOT NULL,
	"trigger_name" text NOT NULL,
	"scheduled_at" timestamp with time zone NOT NULL,
	"saved_voyages" integer DEFAULT 0 NOT NULL,
	"highest_bounty" integer DEFAULT 0 NOT NULL,
	"total_gold" integer DEFAULT 0 NOT NULL,
	"campaign_overrides" integer DEFAULT 0 NOT NULL,
	"top_island" text DEFAULT 'Windward Cay' NOT NULL,
	"summary_headline" text NOT NULL,
	"pruned_dispatches" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "campaign_overrides" (
	"table_key" text NOT NULL,
	"record_id" text NOT NULL,
	"data" jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "campaign_overrides_table_key_record_id_pk" PRIMARY KEY("table_key","record_id"),
	CONSTRAINT "campaign_overrides_table_key_check" CHECK ("campaign_overrides"."table_key" IN ('islands', 'arcs', 'beats', 'poneglyphs', 'rivals'))
);
--> statement-breakpoint
CREATE TABLE "campaign_slots" (
	"slot" integer PRIMARY KEY NOT NULL,
	"label" text DEFAULT 'Voyage Log' NOT NULL,
	"island_name" text DEFAULT 'Windward Cay' NOT NULL,
	"active_arc_title" text DEFAULT 'The Taxman''s Tide' NOT NULL,
	"bounty" integer DEFAULT 0 NOT NULL,
	"gold" integer DEFAULT 0 NOT NULL,
	"save_version" text DEFAULT '3.0' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "campaign_slots_slot_check" CHECK ("campaign_slots"."slot" BETWEEN 1 AND 3),
	CONSTRAINT "campaign_slots_bounty_nonneg" CHECK ("campaign_slots"."bounty" >= 0),
	CONSTRAINT "campaign_slots_gold_nonneg" CHECK ("campaign_slots"."gold" >= 0)
);
--> statement-breakpoint
CREATE TABLE "player_state" (
	"slot" integer PRIMARY KEY NOT NULL,
	"current_island_id" text DEFAULT 'windward-cay' NOT NULL,
	"active_crew_id" text DEFAULT 'captain-kael' NOT NULL,
	"combat_mode" text DEFAULT 'open-world' NOT NULL,
	"gold" integer DEFAULT 0 NOT NULL,
	"bounty" integer DEFAULT 0 NOT NULL,
	"time_of_day" double precision DEFAULT 9.5 NOT NULL,
	"is_sailing" boolean DEFAULT false NOT NULL,
	"ship_yaw" double precision DEFAULT 0 NOT NULL,
	"player_pos" jsonb DEFAULT '{"x":0,"y":0,"z":0}'::jsonb NOT NULL,
	"ship_pos" jsonb DEFAULT '{"x":0,"y":0,"z":0}'::jsonb NOT NULL,
	"ship_state" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"inventory" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"unlocked_islands" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"discovered_landmarks" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"opened_chests" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"gathered_nodes" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"cleared_encounters" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"placed_builds" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"weather" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"story_state" jsonb,
	"payload" jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "player_state_bounty_nonneg" CHECK ("player_state"."bounty" >= 0),
	CONSTRAINT "player_state_gold_nonneg" CHECK ("player_state"."gold" >= 0)
);
--> statement-breakpoint
CREATE TABLE "save_slots" (
	"slot" integer PRIMARY KEY NOT NULL,
	"label" text DEFAULT 'Voyage Log' NOT NULL,
	"island_name" text DEFAULT 'Windward Cay' NOT NULL,
	"active_arc_title" text DEFAULT 'The Taxman''s Tide' NOT NULL,
	"bounty" integer DEFAULT 0 NOT NULL,
	"gold" integer DEFAULT 0 NOT NULL,
	"payload" jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "save_slots_slot_check" CHECK ("save_slots"."slot" BETWEEN 1 AND 3)
);
--> statement-breakpoint
CREATE TABLE "uploaded_assets" (
	"object_key" text PRIMARY KEY NOT NULL,
	"bucket_name" text NOT NULL,
	"invocation_id" text NOT NULL,
	"content_type" text DEFAULT 'application/octet-stream' NOT NULL,
	"byte_size" integer DEFAULT 0 NOT NULL,
	"sha256" text NOT NULL,
	"pack_kind" text DEFAULT 'custom-asset' NOT NULL,
	"island_count" integer DEFAULT 0 NOT NULL,
	"arc_count" integer DEFAULT 0 NOT NULL,
	"crew_count" integer DEFAULT 0 NOT NULL,
	"validation_status" text DEFAULT 'valid' NOT NULL,
	"summary" text DEFAULT '' NOT NULL,
	"processed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "world_dispatches" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"headline" text NOT NULL,
	"island_name" text NOT NULL,
	"bounty" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "player_state" ADD CONSTRAINT "player_state_slot_campaign_slots_slot_fk" FOREIGN KEY ("slot") REFERENCES "public"."campaign_slots"("slot") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "campaign_slots_updated_at_idx" ON "campaign_slots" USING btree ("updated_at");--> statement-breakpoint
CREATE INDEX "player_state_island_idx" ON "player_state" USING btree ("current_island_id");