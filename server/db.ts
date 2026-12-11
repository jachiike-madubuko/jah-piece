import fs from 'node:fs/promises';
import path from 'node:path';
import { asc, eq } from 'drizzle-orm';
import { getDrizzleDb, hasPostgresConnection } from './db/index.ts';
import {
  campaignOverrides,
  campaignSlots,
  playerState,
  saveSlots,
  type ShipStateJson,
  type Vector3Json,
  type WeatherStateJson,
} from './db/schema.ts';

export { hasPostgresConnection } from './db/index.ts';

export type CampaignTableKey = 'islands' | 'arcs' | 'beats' | 'poneglyphs' | 'rivals';

export const ALLOWED_CAMPAIGN_TABLES: ReadonlySet<CampaignTableKey> = new Set([
  'islands',
  'arcs',
  'beats',
  'poneglyphs',
  'rivals',
]);

export interface CloudSaveSlotSummary {
  slot: number;
  label: string;
  islandName: string;
  activeArcTitle: string;
  bounty: number;
  gold: number;
  updatedAt: string | null;
  hasData: boolean;
}

export interface StoredPlayerStateSummary {
  currentIslandId: string;
  activeCrewId: string;
  combatMode: string;
  timeOfDay: number;
  isSailing: boolean;
  shipYaw: number;
  unlockedIslandsCount: number;
  discoveredLandmarksCount: number;
  clearedEncountersCount: number;
}

export interface StoredSaveRecord extends CloudSaveSlotSummary {
  payload: unknown;
  playerState?: StoredPlayerStateSummary;
}

export interface CampaignOverrideRecord {
  tableKey: CampaignTableKey;
  recordId: string;
  data: Record<string, unknown>;
  updatedAt: string;
}

interface LocalFallbackStore {
  saves: Record<string, StoredSaveRecord>;
  overrides: Record<string, Record<string, CampaignOverrideRecord>>;
}

const LOCAL_DATA_DIR = path.resolve(process.cwd(), '.azure-horizon-data');
const LOCAL_DATA_FILE = path.join(LOCAL_DATA_DIR, 'store.json');

let memoryFallback: LocalFallbackStore = {
  saves: {},
  overrides: { islands: {}, arcs: {}, beats: {}, poneglyphs: {}, rivals: {} },
};
let localLoaded = false;

async function readLocalStore(): Promise<LocalFallbackStore> {
  if (localLoaded) return memoryFallback;
  localLoaded = true;
  try {
    const raw = await fs.readFile(LOCAL_DATA_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<LocalFallbackStore>;
    memoryFallback = {
      saves: parsed.saves && typeof parsed.saves === 'object' ? parsed.saves : {},
      overrides: {
        islands: parsed.overrides?.islands ?? {},
        arcs: parsed.overrides?.arcs ?? {},
        beats: parsed.overrides?.beats ?? {},
        poneglyphs: parsed.overrides?.poneglyphs ?? {},
        rivals: parsed.overrides?.rivals ?? {},
      },
    };
  } catch {
    // First run or non-writable dir — keep clean in-memory store
  }
  return memoryFallback;
}

async function persistLocalStore(): Promise<void> {
  try {
    await fs.mkdir(LOCAL_DATA_DIR, { recursive: true });
    await fs.writeFile(LOCAL_DATA_FILE, JSON.stringify(memoryFallback, null, 2), 'utf8');
  } catch {
    // Non-fatal in read-only runtimes; in-memory state stays intact
  }
}

export function isValidSlot(slot: number): boolean {
  return Number.isInteger(slot) && slot >= 1 && slot <= 3;
}

export function isValidRecordId(id: string): boolean {
  return typeof id === 'string' && id.length >= 1 && id.length <= 120 && /^[a-zA-Z0-9_-]+$/.test(id);
}

function asVector3(value: unknown): Vector3Json {
  if (value && typeof value === 'object') {
    const v = value as Record<string, unknown>;
    return {
      x: Number.isFinite(Number(v.x)) ? Number(v.x) : 0,
      y: Number.isFinite(Number(v.y)) ? Number(v.y) : 0,
      z: Number.isFinite(Number(v.z)) ? Number(v.z) : 0,
    };
  }
  return { x: 0, y: 0, z: 0 };
}

function asStringArray(value: unknown, maxLen = 500): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === 'string')
    .slice(0, maxLen)
    .map((item) => item.slice(0, 120));
}

function asInventory(value: unknown): Record<string, number> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const result: Record<string, number> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    const num = Number(v);
    if (typeof k === 'string' && k.length <= 80 && Number.isFinite(num) && num >= 0) {
      result[k] = Math.floor(num);
    }
  }
  return result;
}

function extractPlayerStateFields(
  payload: unknown,
  fallbackGold: number,
  fallbackBounty: number,
) {
  const rec =
    payload && typeof payload === 'object' && !Array.isArray(payload)
      ? (payload as Record<string, unknown>)
      : {};

  const saveVersion =
    typeof rec.version === 'string' && rec.version.trim().length > 0
      ? rec.version.trim().slice(0, 32)
      : '3.0';

  const currentIslandId =
    typeof rec.currentIslandId === 'string' && rec.currentIslandId.trim().length > 0
      ? rec.currentIslandId.trim().slice(0, 80)
      : 'windward-cay';

  const activeCrewId =
    typeof rec.activeCrewId === 'string' && rec.activeCrewId.trim().length > 0
      ? rec.activeCrewId.trim().slice(0, 80)
      : 'captain-kael';

  const combatMode =
    rec.combatMode === 'turn-based' || rec.combatMode === 'open-world'
      ? rec.combatMode
      : 'open-world';

  const timeOfDayRaw = Number(rec.timeOfDay);
  const timeOfDay = Number.isFinite(timeOfDayRaw) ? Math.max(0, Math.min(24, timeOfDayRaw)) : 9.5;
  const shipYawRaw = Number(rec.shipYaw);
  const shipYaw = Number.isFinite(shipYawRaw) ? shipYawRaw : 0;

  const shipState: ShipStateJson =
    rec.ship && typeof rec.ship === 'object' && !Array.isArray(rec.ship)
      ? (rec.ship as ShipStateJson)
      : {};

  const weather: WeatherStateJson =
    rec.weather && typeof rec.weather === 'object' && !Array.isArray(rec.weather)
      ? (rec.weather as WeatherStateJson)
      : {};

  const storyState =
    rec.story && typeof rec.story === 'object' && !Array.isArray(rec.story)
      ? (rec.story as Record<string, unknown>)
      : null;

  const placedBuilds = Array.isArray(rec.placedBuilds) ? rec.placedBuilds.slice(0, 500) : [];

  return {
    saveVersion,
    currentIslandId,
    activeCrewId,
    combatMode,
    gold: Math.max(0, Math.floor(Number.isFinite(Number(rec.gold)) ? Number(rec.gold) : fallbackGold)),
    bounty: Math.max(
      0,
      Math.floor(Number.isFinite(Number(rec.bounty)) ? Number(rec.bounty) : fallbackBounty),
    ),
    timeOfDay,
    isSailing: Boolean(rec.isSailing),
    shipYaw,
    playerPos: asVector3(rec.playerPos),
    shipPos: asVector3(rec.shipPos),
    shipState,
    inventory: asInventory(rec.inventory),
    unlockedIslands: asStringArray(rec.unlockedIslands),
    discoveredLandmarks: asStringArray(rec.discoveredLandmarks),
    openedChests: asStringArray(rec.openedChests),
    gatheredNodes: asStringArray(rec.gatheredNodes),
    clearedEncounters: asStringArray(rec.clearedEncounters),
    placedBuilds,
    weather,
    storyState,
    payload: rec,
  };
}

export async function listSaveSlots(): Promise<{
  backend: 'neon-postgres' | 'local-server';
  slots: CloudSaveSlotSummary[];
}> {
  const defaults = [1, 2, 3].map<CloudSaveSlotSummary>((slot) => ({
    slot,
    label: `Log Pose Slot ${slot}`,
    islandName: 'Empty Slot',
    activeArcTitle: 'Not Started',
    bounty: 0,
    gold: 0,
    updatedAt: null,
    hasData: false,
  }));

  if (hasPostgresConnection()) {
    try {
      const db = getDrizzleDb();
      const rows = await db
        .select({
          slot: campaignSlots.slot,
          label: campaignSlots.label,
          islandName: campaignSlots.islandName,
          activeArcTitle: campaignSlots.activeArcTitle,
          bounty: campaignSlots.bounty,
          gold: campaignSlots.gold,
          updatedAt: campaignSlots.updatedAt,
        })
        .from(campaignSlots)
        .orderBy(asc(campaignSlots.slot));

      for (const row of rows) {
        const idx = row.slot - 1;
        if (idx >= 0 && idx < 3) {
          defaults[idx] = {
            slot: row.slot,
            label: row.label,
            islandName: row.islandName,
            activeArcTitle: row.activeArcTitle,
            bounty: row.bounty,
            gold: row.gold,
            updatedAt: row.updatedAt ? row.updatedAt.toISOString() : null,
            hasData: true,
          };
        }
      }

      // If any slot is missing in `campaign_slots`, surface legacy `save_slots` rows transparently
      if (rows.length < 3) {
        const legacyRows = await db
          .select({
            slot: saveSlots.slot,
            label: saveSlots.label,
            islandName: saveSlots.islandName,
            activeArcTitle: saveSlots.activeArcTitle,
            bounty: saveSlots.bounty,
            gold: saveSlots.gold,
            updatedAt: saveSlots.updatedAt,
          })
          .from(saveSlots)
          .orderBy(asc(saveSlots.slot));

        for (const row of legacyRows) {
          const idx = row.slot - 1;
          if (idx >= 0 && idx < 3 && !defaults[idx].hasData) {
            defaults[idx] = {
              slot: row.slot,
              label: row.label,
              islandName: row.islandName,
              activeArcTitle: row.activeArcTitle,
              bounty: row.bounty,
              gold: row.gold,
              updatedAt: row.updatedAt ? row.updatedAt.toISOString() : null,
              hasData: true,
            };
          }
        }
      }

      return { backend: 'neon-postgres', slots: defaults };
    } catch (error) {
      console.error('Drizzle listSaveSlots fallback:', error);
    }
  }

  const local = await readLocalStore();
  for (const s of [1, 2, 3]) {
    const rec = local.saves[String(s)];
    if (rec) {
      defaults[s - 1] = {
        slot: s,
        label: rec.label,
        islandName: rec.islandName,
        activeArcTitle: rec.activeArcTitle,
        bounty: rec.bounty,
        gold: rec.gold,
        updatedAt: rec.updatedAt,
        hasData: true,
      };
    }
  }
  return { backend: 'local-server', slots: defaults };
}

export async function getSaveSlot(slot: number): Promise<StoredSaveRecord | null> {
  if (!isValidSlot(slot)) return null;

  if (hasPostgresConnection()) {
    try {
      const db = getDrizzleDb();
      const joined = await db
        .select({
          slot: campaignSlots.slot,
          label: campaignSlots.label,
          islandName: campaignSlots.islandName,
          activeArcTitle: campaignSlots.activeArcTitle,
          bounty: campaignSlots.bounty,
          gold: campaignSlots.gold,
          updatedAt: campaignSlots.updatedAt,
          currentIslandId: playerState.currentIslandId,
          activeCrewId: playerState.activeCrewId,
          combatMode: playerState.combatMode,
          timeOfDay: playerState.timeOfDay,
          isSailing: playerState.isSailing,
          shipYaw: playerState.shipYaw,
          unlockedIslands: playerState.unlockedIslands,
          discoveredLandmarks: playerState.discoveredLandmarks,
          clearedEncounters: playerState.clearedEncounters,
          payload: playerState.payload,
        })
        .from(campaignSlots)
        .innerJoin(playerState, eq(campaignSlots.slot, playerState.slot))
        .where(eq(campaignSlots.slot, slot))
        .limit(1);

      if (joined.length > 0) {
        const row = joined[0];
        return {
          slot: row.slot,
          label: row.label,
          islandName: row.islandName,
          activeArcTitle: row.activeArcTitle,
          bounty: row.bounty,
          gold: row.gold,
          updatedAt: row.updatedAt ? row.updatedAt.toISOString() : null,
          hasData: true,
          payload: row.payload,
          playerState: {
            currentIslandId: row.currentIslandId,
            activeCrewId: row.activeCrewId,
            combatMode: row.combatMode,
            timeOfDay: row.timeOfDay,
            isSailing: row.isSailing,
            shipYaw: row.shipYaw,
            unlockedIslandsCount: Array.isArray(row.unlockedIslands) ? row.unlockedIslands.length : 0,
            discoveredLandmarksCount: Array.isArray(row.discoveredLandmarks)
              ? row.discoveredLandmarks.length
              : 0,
            clearedEncountersCount: Array.isArray(row.clearedEncounters)
              ? row.clearedEncounters.length
              : 0,
          },
        };
      }

      // Graceful read fallback for any pre-Drizzle rows still in legacy `save_slots`
      const legacy = await db
        .select()
        .from(saveSlots)
        .where(eq(saveSlots.slot, slot))
        .limit(1);
      if (legacy.length === 0) return null;
      const row = legacy[0];
      return {
        slot: row.slot,
        label: row.label,
        islandName: row.islandName,
        activeArcTitle: row.activeArcTitle,
        bounty: row.bounty,
        gold: row.gold,
        updatedAt: row.updatedAt ? row.updatedAt.toISOString() : null,
        hasData: true,
        payload: row.payload,
      };
    } catch (error) {
      console.error('Drizzle getSaveSlot fallback:', error);
    }
  }

  const local = await readLocalStore();
  return local.saves[String(slot)] ?? null;
}

export async function upsertSaveSlot(input: {
  slot: number;
  label: string;
  islandName: string;
  activeArcTitle: string;
  bounty: number;
  gold: number;
  payload: unknown;
}): Promise<CloudSaveSlotSummary> {
  const nowDate = new Date();
  const nowIso = nowDate.toISOString();
  const safeLabel = input.label.trim().slice(0, 64) || `Log Pose Slot ${input.slot}`;
  const safeIsland = input.islandName.trim().slice(0, 80) || 'Windward Cay';
  const safeArc = input.activeArcTitle.trim().slice(0, 120) || "The Taxman's Tide";
  const safeBounty = Math.max(0, Math.floor(Number(input.bounty) || 0));
  const safeGold = Math.max(0, Math.floor(Number(input.gold) || 0));
  const extracted = extractPlayerStateFields(input.payload, safeGold, safeBounty);

  if (hasPostgresConnection()) {
    try {
      const db = getDrizzleDb();
      await db.transaction(async (tx) => {
        await tx
          .insert(campaignSlots)
          .values({
            slot: input.slot,
            label: safeLabel,
            islandName: safeIsland,
            activeArcTitle: safeArc,
            bounty: safeBounty,
            gold: safeGold,
            saveVersion: extracted.saveVersion,
            createdAt: nowDate,
            updatedAt: nowDate,
          })
          .onConflictDoUpdate({
            target: campaignSlots.slot,
            set: {
              label: safeLabel,
              islandName: safeIsland,
              activeArcTitle: safeArc,
              bounty: safeBounty,
              gold: safeGold,
              saveVersion: extracted.saveVersion,
              updatedAt: nowDate,
            },
          });

        await tx
          .insert(playerState)
          .values({
            slot: input.slot,
            currentIslandId: extracted.currentIslandId,
            activeCrewId: extracted.activeCrewId,
            combatMode: extracted.combatMode,
            gold: extracted.gold,
            bounty: extracted.bounty,
            timeOfDay: extracted.timeOfDay,
            isSailing: extracted.isSailing,
            shipYaw: extracted.shipYaw,
            playerPos: extracted.playerPos,
            shipPos: extracted.shipPos,
            shipState: extracted.shipState,
            inventory: extracted.inventory,
            unlockedIslands: extracted.unlockedIslands,
            discoveredLandmarks: extracted.discoveredLandmarks,
            openedChests: extracted.openedChests,
            gatheredNodes: extracted.gatheredNodes,
            clearedEncounters: extracted.clearedEncounters,
            placedBuilds: extracted.placedBuilds,
            weather: extracted.weather,
            storyState: extracted.storyState,
            payload: extracted.payload,
            updatedAt: nowDate,
          })
          .onConflictDoUpdate({
            target: playerState.slot,
            set: {
              currentIslandId: extracted.currentIslandId,
              activeCrewId: extracted.activeCrewId,
              combatMode: extracted.combatMode,
              gold: extracted.gold,
              bounty: extracted.bounty,
              timeOfDay: extracted.timeOfDay,
              isSailing: extracted.isSailing,
              shipYaw: extracted.shipYaw,
              playerPos: extracted.playerPos,
              shipPos: extracted.shipPos,
              shipState: extracted.shipState,
              inventory: extracted.inventory,
              unlockedIslands: extracted.unlockedIslands,
              discoveredLandmarks: extracted.discoveredLandmarks,
              openedChests: extracted.openedChests,
              gatheredNodes: extracted.gatheredNodes,
              clearedEncounters: extracted.clearedEncounters,
              placedBuilds: extracted.placedBuilds,
              weather: extracted.weather,
              storyState: extracted.storyState,
              payload: extracted.payload,
              updatedAt: nowDate,
            },
          });

        // Keep legacy `save_slots` mirrored for deployed Neon Functions (`hello` & `almanac`)
        await tx
          .insert(saveSlots)
          .values({
            slot: input.slot,
            label: safeLabel,
            islandName: safeIsland,
            activeArcTitle: safeArc,
            bounty: safeBounty,
            gold: safeGold,
            payload: extracted.payload,
            updatedAt: nowDate,
          })
          .onConflictDoUpdate({
            target: saveSlots.slot,
            set: {
              label: safeLabel,
              islandName: safeIsland,
              activeArcTitle: safeArc,
              bounty: safeBounty,
              gold: safeGold,
              payload: extracted.payload,
              updatedAt: nowDate,
            },
          });
      });

      return {
        slot: input.slot,
        label: safeLabel,
        islandName: safeIsland,
        activeArcTitle: safeArc,
        bounty: safeBounty,
        gold: safeGold,
        updatedAt: nowIso,
        hasData: true,
      };
    } catch (error) {
      console.error('Drizzle upsertSaveSlot fallback:', error);
    }
  }

  const local = await readLocalStore();
  local.saves[String(input.slot)] = {
    slot: input.slot,
    label: safeLabel,
    islandName: safeIsland,
    activeArcTitle: safeArc,
    bounty: safeBounty,
    gold: safeGold,
    updatedAt: nowIso,
    hasData: true,
    payload: input.payload,
  };
  await persistLocalStore();
  return {
    slot: input.slot,
    label: safeLabel,
    islandName: safeIsland,
    activeArcTitle: safeArc,
    bounty: safeBounty,
    gold: safeGold,
    updatedAt: nowIso,
    hasData: true,
  };
}

export async function deleteSaveSlot(slot: number): Promise<void> {
  if (!isValidSlot(slot)) return;

  if (hasPostgresConnection()) {
    try {
      const db = getDrizzleDb();
      await db.transaction(async (tx) => {
        // Cascading FK on player_state.slot removes the linked player_state row automatically
        await tx.delete(campaignSlots).where(eq(campaignSlots.slot, slot));
        await tx.delete(saveSlots).where(eq(saveSlots.slot, slot));
      });
      return;
    } catch (error) {
      console.error('Drizzle deleteSaveSlot fallback:', error);
    }
  }

  const local = await readLocalStore();
  delete local.saves[String(slot)];
  await persistLocalStore();
}

export async function getAllCampaignOverrides(): Promise<{
  backend: 'neon-postgres' | 'local-server';
  overrides: Record<CampaignTableKey, Record<string, Record<string, unknown>>>;
}> {
  const grouped: Record<CampaignTableKey, Record<string, Record<string, unknown>>> = {
    islands: {},
    arcs: {},
    beats: {},
    poneglyphs: {},
    rivals: {},
  };

  if (hasPostgresConnection()) {
    try {
      const db = getDrizzleDb();
      const rows = await db
        .select({
          tableKey: campaignOverrides.tableKey,
          recordId: campaignOverrides.recordId,
          data: campaignOverrides.data,
        })
        .from(campaignOverrides);

      for (const row of rows) {
        const tk = row.tableKey as CampaignTableKey;
        if (ALLOWED_CAMPAIGN_TABLES.has(tk)) {
          grouped[tk][row.recordId] = row.data;
        }
      }
      return { backend: 'neon-postgres', overrides: grouped };
    } catch (error) {
      console.error('Drizzle getAllCampaignOverrides fallback:', error);
    }
  }

  const local = await readLocalStore();
  for (const tk of ALLOWED_CAMPAIGN_TABLES) {
    const entries = local.overrides[tk] ?? {};
    for (const [recId, rec] of Object.entries(entries)) {
      grouped[tk][recId] = rec.data;
    }
  }
  return { backend: 'local-server', overrides: grouped };
}

export async function upsertCampaignOverride(
  tableKey: CampaignTableKey,
  recordId: string,
  data: Record<string, unknown>,
): Promise<void> {
  const nowDate = new Date();
  const nowIso = nowDate.toISOString();

  if (hasPostgresConnection()) {
    try {
      const db = getDrizzleDb();
      await db
        .insert(campaignOverrides)
        .values({
          tableKey,
          recordId,
          data,
          updatedAt: nowDate,
        })
        .onConflictDoUpdate({
          target: [campaignOverrides.tableKey, campaignOverrides.recordId],
          set: {
            data,
            updatedAt: nowDate,
          },
        });
      return;
    } catch (error) {
      console.error('Drizzle upsertCampaignOverride fallback:', error);
    }
  }

  const local = await readLocalStore();
  if (!local.overrides[tableKey]) local.overrides[tableKey] = {};
  local.overrides[tableKey][recordId] = {
    tableKey,
    recordId,
    data,
    updatedAt: nowIso,
  };
  await persistLocalStore();
}

export async function resetAllCampaignOverrides(): Promise<void> {
  if (hasPostgresConnection()) {
    try {
      const db = getDrizzleDb();
      await db.delete(campaignOverrides);
      return;
    } catch (error) {
      console.error('Drizzle resetAllCampaignOverrides fallback:', error);
    }
  }

  const local = await readLocalStore();
  local.overrides = { islands: {}, arcs: {}, beats: {}, poneglyphs: {}, rivals: {} };
  await persistLocalStore();
}
