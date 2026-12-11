import { relations, sql } from 'drizzle-orm';
import {
  bigserial,
  boolean,
  check,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export interface Vector3Json {
  x: number;
  y: number;
  z: number;
}

export interface ShipStateJson {
  name?: string;
  hull?: number;
  maxHull?: number;
  baseSpeed?: number;
  cannonPower?: number;
  upgradesInstalled?: string[];
  [key: string]: unknown;
}

export interface WeatherStateJson {
  kind?: string;
  intensity?: number;
  windAngle?: number;
  [key: string]: unknown;
}

/**
 * Primary cloud save slot catalog (`campaign_slots`).
 * Stores per-slot summary metadata for quick slot listing without transferring full state payloads.
 */
export const campaignSlots = pgTable(
  'campaign_slots',
  {
    slot: integer('slot').primaryKey(),
    label: text('label').notNull().default('Voyage Log'),
    islandName: text('island_name').notNull().default('Windward Cay'),
    activeArcTitle: text('active_arc_title').notNull().default("The Taxman's Tide"),
    bounty: integer('bounty').notNull().default(0),
    gold: integer('gold').notNull().default(0),
    saveVersion: text('save_version').notNull().default('3.0'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('campaign_slots_slot_check', sql`${table.slot} BETWEEN 1 AND 3`),
    check('campaign_slots_bounty_nonneg', sql`${table.bounty} >= 0`),
    check('campaign_slots_gold_nonneg', sql`${table.gold} >= 0`),
    index('campaign_slots_updated_at_idx').on(table.updatedAt),
  ],
);

/**
 * Normalized player progression and world snapshot (`player_state`).
 * Linked 1:1 to `campaign_slots.slot` with cascading delete when a slot is cleared.
 */
export const playerState = pgTable(
  'player_state',
  {
    slot: integer('slot')
      .primaryKey()
      .references(() => campaignSlots.slot, { onDelete: 'cascade' }),
    currentIslandId: text('current_island_id').notNull().default('windward-cay'),
    activeCrewId: text('active_crew_id').notNull().default('captain-kael'),
    combatMode: text('combat_mode').notNull().default('open-world'),
    gold: integer('gold').notNull().default(0),
    bounty: integer('bounty').notNull().default(0),
    timeOfDay: doublePrecision('time_of_day').notNull().default(9.5),
    isSailing: boolean('is_sailing').notNull().default(false),
    shipYaw: doublePrecision('ship_yaw').notNull().default(0),
    playerPos: jsonb('player_pos').$type<Vector3Json>().notNull().default({ x: 0, y: 0, z: 0 }),
    shipPos: jsonb('ship_pos').$type<Vector3Json>().notNull().default({ x: 0, y: 0, z: 0 }),
    shipState: jsonb('ship_state').$type<ShipStateJson>().notNull().default({}),
    inventory: jsonb('inventory').$type<Record<string, number>>().notNull().default({}),
    unlockedIslands: jsonb('unlocked_islands').$type<string[]>().notNull().default([]),
    discoveredLandmarks: jsonb('discovered_landmarks').$type<string[]>().notNull().default([]),
    openedChests: jsonb('opened_chests').$type<string[]>().notNull().default([]),
    gatheredNodes: jsonb('gathered_nodes').$type<string[]>().notNull().default([]),
    clearedEncounters: jsonb('cleared_encounters').$type<string[]>().notNull().default([]),
    placedBuilds: jsonb('placed_builds').$type<unknown[]>().notNull().default([]),
    weather: jsonb('weather').$type<WeatherStateJson>().notNull().default({}),
    storyState: jsonb('story_state').$type<Record<string, unknown> | null>(),
    payload: jsonb('payload').$type<Record<string, unknown>>().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('player_state_bounty_nonneg', sql`${table.bounty} >= 0`),
    check('player_state_gold_nonneg', sql`${table.gold} >= 0`),
    index('player_state_island_idx').on(table.currentIslandId),
  ],
);

export const campaignSlotsRelations = relations(campaignSlots, ({ one }) => ({
  playerState: one(playerState, {
    fields: [campaignSlots.slot],
    references: [playerState.slot],
  }),
}));

export const playerStateRelations = relations(playerState, ({ one }) => ({
  campaignSlot: one(campaignSlots, {
    fields: [playerState.slot],
    references: [campaignSlots.slot],
  }),
}));

/**
 * Legacy mirror table kept in sync for deployed Neon Functions (`hello` & `almanac`).
 */
export const saveSlots = pgTable(
  'save_slots',
  {
    slot: integer('slot').primaryKey(),
    label: text('label').notNull().default('Voyage Log'),
    islandName: text('island_name').notNull().default('Windward Cay'),
    activeArcTitle: text('active_arc_title').notNull().default("The Taxman's Tide"),
    bounty: integer('bounty').notNull().default(0),
    gold: integer('gold').notNull().default(0),
    payload: jsonb('payload').$type<Record<string, unknown>>().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [check('save_slots_slot_check', sql`${table.slot} BETWEEN 1 AND 3`)],
);

/**
 * Editable campaign table overrides (islands, arcs, beats, poneglyphs, rivals).
 */
export const campaignOverrides = pgTable(
  'campaign_overrides',
  {
    tableKey: text('table_key').notNull(),
    recordId: text('record_id').notNull(),
    data: jsonb('data').$type<Record<string, unknown>>().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.tableKey, table.recordId] }),
    check(
      'campaign_overrides_table_key_check',
      sql`${table.tableKey} IN ('islands', 'arcs', 'beats', 'poneglyphs', 'rivals')`,
    ),
  ],
);

/**
 * News Coo dispatches written/read by the `hello` World Pulse Neon Function.
 */
export const worldDispatches = pgTable('world_dispatches', {
  id: bigserial('id', { mode: 'bigint' }).primaryKey(),
  headline: text('headline').notNull(),
  islandName: text('island_name').notNull(),
  bounty: integer('bounty').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Scheduled Grand Sea Almanac digests written by the `almanac` Neon Function.
 */
export const almanacReports = pgTable('almanac_reports', {
  id: bigserial('id', { mode: 'bigint' }).primaryKey(),
  invocationId: text('invocation_id').notNull(),
  triggerName: text('trigger_name').notNull(),
  scheduledAt: timestamp('scheduled_at', { withTimezone: true }).notNull(),
  savedVoyages: integer('saved_voyages').notNull().default(0),
  highestBounty: integer('highest_bounty').notNull().default(0),
  totalGold: integer('total_gold').notNull().default(0),
  campaignOverrides: integer('campaign_overrides').notNull().default(0),
  topIsland: text('top_island').notNull().default('Windward Cay'),
  summaryHeadline: text('summary_headline').notNull(),
  prunedDispatches: integer('pruned_dispatches').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Voyage Pack upload ledger indexed by the `assetproc` Neon Function trigger.
 */
export const uploadedAssets = pgTable('uploaded_assets', {
  objectKey: text('object_key').primaryKey(),
  bucketName: text('bucket_name').notNull(),
  invocationId: text('invocation_id').notNull(),
  contentType: text('content_type').notNull().default('application/octet-stream'),
  byteSize: integer('byte_size').notNull().default(0),
  sha256: text('sha256').notNull(),
  packKind: text('pack_kind').notNull().default('custom-asset'),
  islandCount: integer('island_count').notNull().default(0),
  arcCount: integer('arc_count').notNull().default(0),
  crewCount: integer('crew_count').notNull().default(0),
  validationStatus: text('validation_status').notNull().default('valid'),
  summary: text('summary').notNull().default(''),
  processedAt: timestamp('processed_at', { withTimezone: true }).notNull().defaultNow(),
});

export type CampaignSlotRow = typeof campaignSlots.$inferSelect;
export type NewCampaignSlotRow = typeof campaignSlots.$inferInsert;
export type PlayerStateRow = typeof playerState.$inferSelect;
export type NewPlayerStateRow = typeof playerState.$inferInsert;
