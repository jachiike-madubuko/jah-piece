export type CampaignTableKey = 'islands' | 'arcs' | 'beats' | 'poneglyphs' | 'rivals';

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

const LOCAL_SLOTS_KEY = 'azure_horizon_cloud_slots_fallback_v3';

function readLocalFallbackSlots(): Record<string, CloudSaveSlotSummary & { payload?: unknown }> {
  try {
    const raw = localStorage.getItem(LOCAL_SLOTS_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, CloudSaveSlotSummary & { payload?: unknown }>;
  } catch {
    return {};
  }
}

function writeLocalFallbackSlots(map: Record<string, CloudSaveSlotSummary & { payload?: unknown }>) {
  try {
    localStorage.setItem(LOCAL_SLOTS_KEY, JSON.stringify(map));
  } catch {
    // ignore quota errors
  }
}

export async function fetchSaveSlotsApi(): Promise<{
  backend: 'neon-postgres' | 'local-server' | 'browser';
  slots: CloudSaveSlotSummary[];
}> {
  try {
    const res = await fetch('/api/saves');
    if (res.ok) {
      const data = (await res.json()) as {
        backend: 'neon-postgres' | 'local-server';
        slots: CloudSaveSlotSummary[];
      };
      return data;
    }
  } catch {
    // Fall back to local multi-slot storage
  }

  const map = readLocalFallbackSlots();
  const slots = [1, 2, 3].map<CloudSaveSlotSummary>((slot) => {
    const found = map[String(slot)];
    if (found) {
      return {
        slot,
        label: found.label,
        islandName: found.islandName,
        activeArcTitle: found.activeArcTitle,
        bounty: found.bounty,
        gold: found.gold,
        updatedAt: found.updatedAt,
        hasData: true,
      };
    }
    return {
      slot,
      label: `Log Pose Slot ${slot}`,
      islandName: 'Empty Slot',
      activeArcTitle: 'Not Started',
      bounty: 0,
      gold: 0,
      updatedAt: null,
      hasData: false,
    };
  });
  return { backend: 'browser', slots };
}

export async function saveSlotApi(input: {
  slot: number;
  label: string;
  islandName: string;
  activeArcTitle: string;
  bounty: number;
  gold: number;
  payload: unknown;
}): Promise<CloudSaveSlotSummary> {
  const now = new Date().toISOString();
  try {
    const res = await fetch(`/api/saves/${input.slot}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    if (res.ok) {
      const data = (await res.json()) as { slot: CloudSaveSlotSummary };
      return data.slot;
    }
  } catch {
    // Fall back to browser storage
  }

  const map = readLocalFallbackSlots();
  const rec = {
    slot: input.slot,
    label: input.label,
    islandName: input.islandName,
    activeArcTitle: input.activeArcTitle,
    bounty: input.bounty,
    gold: input.gold,
    updatedAt: now,
    hasData: true,
    payload: input.payload,
  };
  map[String(input.slot)] = rec;
  writeLocalFallbackSlots(map);
  return {
    slot: rec.slot,
    label: rec.label,
    islandName: rec.islandName,
    activeArcTitle: rec.activeArcTitle,
    bounty: rec.bounty,
    gold: rec.gold,
    updatedAt: rec.updatedAt,
    hasData: true,
  };
}

export async function loadSlotApi(slot: number): Promise<unknown | null> {
  try {
    const res = await fetch(`/api/saves/${slot}`);
    if (res.ok) {
      const data = (await res.json()) as { payload?: unknown };
      return data.payload ?? null;
    }
  } catch {
    // Fall back to browser storage
  }
  const map = readLocalFallbackSlots();
  return map[String(slot)]?.payload ?? null;
}

export async function deleteSlotApi(slot: number): Promise<void> {
  try {
    await fetch(`/api/saves/${slot}`, { method: 'DELETE' });
  } catch {
    // ignore
  }
  const map = readLocalFallbackSlots();
  delete map[String(slot)];
  writeLocalFallbackSlots(map);
}

export async function fetchCampaignOverridesApi(): Promise<{
  backend: 'neon-postgres' | 'local-server' | 'browser';
  overrides: Record<CampaignTableKey, Record<string, Record<string, unknown>>>;
}> {
  try {
    const res = await fetch('/api/campaign');
    if (res.ok) {
      return (await res.json()) as {
        backend: 'neon-postgres' | 'local-server';
        overrides: Record<CampaignTableKey, Record<string, Record<string, unknown>>>;
      };
    }
  } catch {
    // ignore
  }
  return {
    backend: 'browser',
    overrides: { islands: {}, arcs: {}, beats: {}, poneglyphs: {}, rivals: {} },
  };
}

export async function saveCampaignOverrideApi(
  tableKey: CampaignTableKey,
  recordId: string,
  data: Record<string, unknown>,
): Promise<boolean> {
  try {
    const res = await fetch(`/api/campaign/${tableKey}/${encodeURIComponent(recordId)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function resetCampaignOverridesApi(): Promise<boolean> {
  try {
    const res = await fetch('/api/campaign/reset', { method: 'POST' });
    return res.ok;
  } catch {
    return false;
  }
}

export interface WorldDispatchRecord {
  id: string;
  headline: string;
  islandName: string;
  bounty: number;
  createdAt: string;
}

export interface WorldPulseSummary {
  ok: boolean;
  runtime: string;
  branch: string;
  branchId: string;
  dbTime: string;
  savedVoyages: number;
  highestBounty: number;
  totalGold: number;
  campaignOverrides: number;
  recentDispatches: WorldDispatchRecord[];
}

export async function fetchWorldSummaryApi(): Promise<WorldPulseSummary | null> {
  try {
    const res = await fetch('/api/world-summary');
    if (res.ok) {
      return (await res.json()) as WorldPulseSummary;
    }
  } catch {
    // ignore offline/fallback
  }
  return null;
}

export async function postWorldDispatchApi(input: {
  headline: string;
  islandName: string;
  bounty: number;
}): Promise<WorldDispatchRecord | null> {
  try {
    const res = await fetch('/api/world-dispatch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    if (res.ok) {
      const data = (await res.json()) as { dispatch?: WorldDispatchRecord };
      return data.dispatch ?? null;
    }
  } catch {
    // ignore
  }
  return null;
}

export interface AlmanacReportRecord {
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

export interface UploadedPackRecord {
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
  downloadUrl?: string;
}

export async function fetchAlmanacReportsApi(): Promise<AlmanacReportRecord[]> {
  try {
    const res = await fetch('/api/almanac');
    if (res.ok) {
      const data = (await res.json()) as { reports?: AlmanacReportRecord[] };
      return data.reports ?? [];
    }
  } catch {
    // ignore
  }
  return [];
}

export async function runAlmanacDigestApi(): Promise<AlmanacReportRecord | null> {
  try {
    const res = await fetch('/api/almanac/run', { method: 'POST' });
    if (res.ok) {
      const data = (await res.json()) as { report?: AlmanacReportRecord };
      return data.report ?? null;
    }
  } catch {
    // ignore
  }
  return null;
}

export async function fetchUploadedPacksApi(): Promise<UploadedPackRecord[]> {
  try {
    const res = await fetch('/api/packs');
    if (res.ok) {
      const data = (await res.json()) as { assets?: UploadedPackRecord[] };
      return data.assets ?? [];
    }
  } catch {
    // ignore
  }
  return [];
}

export async function uploadVoyagePackApi(input: {
  filename: string;
  content: string;
  contentType?: string;
}): Promise<{ ok: boolean; objectKey?: string; error?: string }> {
  try {
    const res = await fetch('/api/packs/upload', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    const data = (await res.json()) as { ok?: boolean; objectKey?: string; error?: string };
    return { ok: res.ok && Boolean(data.ok), objectKey: data.objectKey, error: data.error };
  } catch {
    return { ok: false, error: 'Network error uploading pack.' };
  }
}


