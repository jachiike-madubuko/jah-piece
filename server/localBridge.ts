import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { getAllCampaignOverrides, listSaveSlots } from './db.ts';
import { getNeonRuntimeConfig } from './env.ts';

export interface LocalWorldDispatchRecord {
  id: string;
  headline: string;
  islandName: string;
  bounty: number;
  createdAt: string;
}

export interface LocalWorldPulseSummary {
  ok: true;
  runtime: 'local-server';
  branch: string;
  branchId: string;
  dbTime: string;
  savedVoyages: number;
  highestBounty: number;
  totalGold: number;
  campaignOverrides: number;
  recentDispatches: LocalWorldDispatchRecord[];
}

export interface LocalAlmanacReportRecord {
  id: string;
  invocationId: string;
  triggerName: string;
  scheduledAt: string;
  savedVoyages: number;
  highestBounty: number;
  totalGold: number;
  campaignOverrides: number;
  topIsland: string;
  summaryHeadline: string;
  prunedDispatches: number;
  createdAt: string;
}

export interface LocalUploadedPackRecord {
  objectKey: string;
  bucketName: string;
  invocationId: string;
  contentType: string;
  byteSize: number;
  sha256: string;
  packKind: string;
  islandCount: number;
  arcCount: number;
  crewCount: number;
  validationStatus: string;
  summary: string;
  processedAt: string;
}

interface LocalBridgeStore {
  nextDispatchId: number;
  nextAlmanacId: number;
  dispatches: LocalWorldDispatchRecord[];
  almanacReports: LocalAlmanacReportRecord[];
  uploadedPacks: LocalUploadedPackRecord[];
}

const LOCAL_DATA_DIR = path.resolve(process.cwd(), '.azure-horizon-data');
const LOCAL_BRIDGE_FILE = path.join(LOCAL_DATA_DIR, 'bridge.json');
const MAX_JSON_INSPECT_BYTES = 2 * 1024 * 1024;
const PACK_KEY_REGEX = /^packs\/[a-zA-Z0-9._-]+$/;

let bridgeLoaded = false;
let bridgeMemory: LocalBridgeStore = {
  nextDispatchId: 1,
  nextAlmanacId: 1,
  dispatches: [],
  almanacReports: [],
  uploadedPacks: [],
};

async function readBridgeStore(): Promise<LocalBridgeStore> {
  if (bridgeLoaded) return bridgeMemory;
  bridgeLoaded = true;
  try {
    const raw = await fs.readFile(LOCAL_BRIDGE_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<LocalBridgeStore>;
    bridgeMemory = {
      nextDispatchId:
        typeof parsed.nextDispatchId === 'number' && parsed.nextDispatchId > 0
          ? Math.floor(parsed.nextDispatchId)
          : 1,
      nextAlmanacId:
        typeof parsed.nextAlmanacId === 'number' && parsed.nextAlmanacId > 0
          ? Math.floor(parsed.nextAlmanacId)
          : 1,
      dispatches: Array.isArray(parsed.dispatches) ? parsed.dispatches : [],
      almanacReports: Array.isArray(parsed.almanacReports) ? parsed.almanacReports : [],
      uploadedPacks: Array.isArray(parsed.uploadedPacks) ? parsed.uploadedPacks : [],
    };
  } catch {
    // First run or non-writable dir — keep clean in-memory store
  }
  return bridgeMemory;
}

async function persistBridgeStore(): Promise<void> {
  try {
    await fs.mkdir(LOCAL_DATA_DIR, { recursive: true });
    await fs.writeFile(LOCAL_BRIDGE_FILE, JSON.stringify(bridgeMemory, null, 2), 'utf8');
  } catch {
    // Non-fatal in read-only runtimes; in-memory state stays intact
  }
}

async function computeAggregateStats(): Promise<{
  savedVoyages: number;
  highestBounty: number;
  totalGold: number;
  campaignOverrides: number;
  topIsland: string;
  topLabel: string;
}> {
  const [slotsResult, overridesResult] = await Promise.all([
    listSaveSlots(),
    getAllCampaignOverrides(),
  ]);

  const activeSlots = slotsResult.slots.filter((s) => s.hasData);
  let highestBounty = 0;
  let totalGold = 0;
  let topIsland = 'Windward Cay';
  let topLabel = 'Uncharted Fleet';

  for (const slot of activeSlots) {
    totalGold += Number(slot.gold) || 0;
    const slotBounty = Number(slot.bounty) || 0;
    if (slotBounty >= highestBounty) {
      highestBounty = slotBounty;
      topIsland = slot.islandName || 'Windward Cay';
      topLabel = slot.label || `Log Pose Slot ${slot.slot}`;
    }
  }

  let overrideCount = 0;
  for (const table of Object.values(overridesResult.overrides)) {
    overrideCount += Object.keys(table).length;
  }

  return {
    savedVoyages: activeSlots.length,
    highestBounty,
    totalGold,
    campaignOverrides: overrideCount,
    topIsland,
    topLabel,
  };
}

export function isValidPackObjectKey(key: string): boolean {
  return PACK_KEY_REGEX.test(key);
}

export async function getLocalWorldSummary(): Promise<LocalWorldPulseSummary> {
  const [store, stats] = await Promise.all([readBridgeStore(), computeAggregateStats()]);
  const cfg = getNeonRuntimeConfig();
  return {
    ok: true,
    runtime: 'local-server',
    branch: cfg.branchName ?? 'local',
    branchId: cfg.branchId ?? '',
    dbTime: new Date().toISOString(),
    savedVoyages: stats.savedVoyages,
    highestBounty: stats.highestBounty,
    totalGold: stats.totalGold,
    campaignOverrides: stats.campaignOverrides,
    recentDispatches: store.dispatches.slice(0, 5),
  };
}

export async function createLocalWorldDispatch(input: {
  headline: string;
  islandName: string;
  bounty: number;
}): Promise<{
  ok: true;
  runtime: 'local-server';
  branch: string;
  dispatch: LocalWorldDispatchRecord;
}> {
  const store = await readBridgeStore();
  const cfg = getNeonRuntimeConfig();
  const dispatch: LocalWorldDispatchRecord = {
    id: String(store.nextDispatchId++),
    headline: input.headline.trim().slice(0, 180),
    islandName: input.islandName.trim().slice(0, 80) || 'Windward Cay',
    bounty: Math.max(0, Math.floor(Number(input.bounty) || 0)),
    createdAt: new Date().toISOString(),
  };
  store.dispatches.unshift(dispatch);
  if (store.dispatches.length > 50) {
    store.dispatches = store.dispatches.slice(0, 50);
  }
  await persistBridgeStore();
  return {
    ok: true,
    runtime: 'local-server',
    branch: cfg.branchName ?? 'local',
    dispatch,
  };
}

export async function deleteLocalWorldDispatch(id: string): Promise<{ ok: true; deletedId: string }> {
  const store = await readBridgeStore();
  store.dispatches = store.dispatches.filter((d) => d.id !== id);
  await persistBridgeStore();
  return { ok: true, deletedId: id };
}

export async function listLocalAlmanacReports(): Promise<{
  ok: true;
  runtime: 'local-server';
  branch: string;
  reports: LocalAlmanacReportRecord[];
}> {
  const store = await readBridgeStore();
  const cfg = getNeonRuntimeConfig();
  return {
    ok: true,
    runtime: 'local-server',
    branch: cfg.branchName ?? 'local',
    reports: store.almanacReports.slice(0, 8),
  };
}

export async function runLocalAlmanacDigest(): Promise<{
  ok: true;
  runtime: 'local-server';
  branch: string;
  report: LocalAlmanacReportRecord;
}> {
  const [store, stats] = await Promise.all([readBridgeStore(), computeAggregateStats()]);
  const cfg = getNeonRuntimeConfig();
  const nowIso = new Date().toISOString();

  let prunedDispatches = 0;
  if (store.dispatches.length > 30) {
    prunedDispatches = store.dispatches.length - 30;
    store.dispatches = store.dispatches.slice(0, 30);
  }

  const summaryHeadline =
    stats.savedVoyages > 0
      ? `Almanac Edition: ${stats.topLabel} leads the Grand Sea near ${stats.topIsland} at ฿${stats.highestBounty.toLocaleString()} across ${stats.savedVoyages} active voyage(s).`
      : `Almanac Edition: Calm tides over Windward Cay — awaiting the next captain's voyage log.`;

  const report: LocalAlmanacReportRecord = {
    id: String(store.nextAlmanacId++),
    invocationId: `local-${Date.now()}`,
    triggerName: 'local-almanac-run',
    scheduledAt: nowIso,
    savedVoyages: stats.savedVoyages,
    highestBounty: stats.highestBounty,
    totalGold: stats.totalGold,
    campaignOverrides: stats.campaignOverrides,
    topIsland: stats.topIsland,
    summaryHeadline,
    prunedDispatches,
    createdAt: nowIso,
  };

  store.almanacReports.unshift(report);
  if (store.almanacReports.length > 20) {
    store.almanacReports = store.almanacReports.slice(0, 20);
  }
  await persistBridgeStore();

  return {
    ok: true,
    runtime: 'local-server',
    branch: cfg.branchName ?? 'local',
    report,
  };
}

export async function deleteLocalAlmanacReport(id: string): Promise<{ ok: true; deletedId: string }> {
  const store = await readBridgeStore();
  store.almanacReports = store.almanacReports.filter((r) => r.id !== id);
  await persistBridgeStore();
  return { ok: true, deletedId: id };
}

export function inspectPackContent(params: {
  objectKey: string;
  content: string;
  contentType: string;
}): Omit<LocalUploadedPackRecord, 'bucketName' | 'invocationId' | 'processedAt'> {
  const bytes = Buffer.from(params.content, 'utf8');
  const byteSize = bytes.byteLength;
  const sha256 = createHash('sha256').update(bytes).digest('hex');

  let packKind = 'custom-asset';
  let islandCount = 0;
  let arcCount = 0;
  let crewCount = 0;
  let validationStatus = 'binary_asset';
  let summary = `Stored ${byteSize.toLocaleString()} bytes (${params.contentType})`;

  const looksJson =
    params.contentType.includes('json') || params.objectKey.toLowerCase().endsWith('.json');

  if (looksJson) {
    if (byteSize > MAX_JSON_INSPECT_BYTES) {
      validationStatus = 'too_large';
      summary = `JSON pack exceeded ${MAX_JSON_INSPECT_BYTES} byte inspection limit.`;
    } else {
      try {
        const parsed = JSON.parse(params.content) as Record<string, unknown>;
        if (Array.isArray(parsed.islands)) {
          packKind = 'campaign-database';
          islandCount = parsed.islands.length;
          crewCount = Array.isArray(parsed.crew) ? parsed.crew.length : 0;
          const story = parsed.story as Record<string, unknown> | undefined;
          arcCount = story && Array.isArray(story.arcs) ? story.arcs.length : 0;
          validationStatus = islandCount > 0 ? 'valid' : 'empty_campaign';
          summary = `Campaign Pack: ${islandCount} island(s), ${arcCount} story arc(s), ${crewCount} crew member(s).`;
        } else if (parsed.db && typeof parsed.db === 'object') {
          const innerDb = parsed.db as Record<string, unknown>;
          packKind = 'voyage-snapshot';
          islandCount = Array.isArray(innerDb.islands) ? innerDb.islands.length : 0;
          crewCount = Array.isArray(innerDb.crew) ? innerDb.crew.length : 0;
          const story = innerDb.story as Record<string, unknown> | undefined;
          arcCount = story && Array.isArray(story.arcs) ? story.arcs.length : 0;
          validationStatus = 'valid';
          summary = `Voyage Snapshot: ${islandCount} island(s), ${arcCount} arc(s), ${crewCount} crew.`;
        } else {
          packKind = 'json-manifest';
          validationStatus = 'valid';
          summary = `JSON asset with ${Object.keys(parsed).length} top-level field(s).`;
        }
      } catch {
        packKind = 'campaign-database';
        validationStatus = 'invalid_json';
        summary = 'Uploaded JSON could not be parsed.';
      }
    }
  }

  return {
    objectKey: params.objectKey,
    contentType: params.contentType,
    byteSize,
    sha256,
    packKind,
    islandCount,
    arcCount,
    crewCount,
    validationStatus,
    summary,
  };
}

export async function listLocalUploadedPacks(): Promise<{
  ok: true;
  runtime: 'local-server';
  branch: string;
  assets: LocalUploadedPackRecord[];
}> {
  const store = await readBridgeStore();
  const cfg = getNeonRuntimeConfig();
  return {
    ok: true,
    runtime: 'local-server',
    branch: cfg.branchName ?? 'local',
    assets: store.uploadedPacks.slice(0, 20),
  };
}

export async function storeLocalUploadedPack(params: {
  objectKey: string;
  content: string;
  contentType: string;
}): Promise<{
  ok: true;
  bucket: string;
  objectKey: string;
  byteSize: number;
  asset: LocalUploadedPackRecord;
}> {
  const store = await readBridgeStore();
  const inspected = inspectPackContent(params);
  const asset: LocalUploadedPackRecord = {
    ...inspected,
    bucketName: 'local-voyage-packs',
    invocationId: `local-pack-${Date.now()}`,
    processedAt: new Date().toISOString(),
  };

  store.uploadedPacks = [
    asset,
    ...store.uploadedPacks.filter((p) => p.objectKey !== asset.objectKey),
  ].slice(0, 20);
  await persistBridgeStore();

  return {
    ok: true,
    bucket: asset.bucketName,
    objectKey: asset.objectKey,
    byteSize: asset.byteSize,
    asset,
  };
}

export async function deleteLocalUploadedPack(key: string): Promise<{ ok: true; deletedKey: string }> {
  const store = await readBridgeStore();
  store.uploadedPacks = store.uploadedPacks.filter((p) => p.objectKey !== key);
  await persistBridgeStore();
  return { ok: true, deletedKey: key };
}
