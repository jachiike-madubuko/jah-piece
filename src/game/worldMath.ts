import { IslandData, IslandZoneData, SeasonId } from '../data/schema';

/** Deterministic seeded PRNG (Mulberry32) */
export function createSeededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Deterministic 2D value noise for smooth low-poly island ridges */
function hash2(x: number, z: number, seed: number): number {
  const h = Math.sin(x * 127.1 + z * 311.7 + seed * 74.7) * 43758.5453123;
  return h - Math.floor(h);
}

export function smoothNoise2D(x: number, z: number, seed: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz, seed);
  const b = hash2(ix + 1, iz, seed);
  const c = hash2(ix, iz + 1, seed);
  const d = hash2(ix + 1, iz + 1, seed);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

/** Smooth ocean wave elevation at world (x, z) and elapsed time t */
export function getWaveHeight(x: number, z: number, time: number, weatherFactor = 1): number {
  const w1 = Math.sin(x * 0.08 + time * 1.4) * 0.22;
  const w2 = Math.cos(z * 0.065 + time * 1.15) * 0.18;
  const w3 = Math.sin((x + z) * 0.045 - time * 0.85) * 0.14;
  return (w1 + w2 + w3) * weatherFactor;
}

export interface SeasonPalette {
  sand: string;
  grass: string;
  rock: string;
  foliage: string;
  accent: string;
  label: string;
}

export const SEASON_PALETTES: Record<SeasonId, SeasonPalette> = {
  spring: {
    sand: '#ebd7a7',
    grass: '#56a85c',
    rock: '#7a7a74',
    foliage: '#e68fb2', // cherry blossom & lush spring canopy
    accent: '#f08db5',
    label: 'Spring Blossom',
  },
  summer: {
    sand: '#f0d28b',
    grass: '#6b9441',
    rock: '#6b584d',
    foliage: '#2f8c56',
    accent: '#f58b2c',
    label: 'Summer Heat',
  },
  autumn: {
    sand: '#d9bc86',
    grass: '#a87d39',
    rock: '#6e5e54',
    foliage: '#c95c2b', // amber & crimson maple canopy
    accent: '#e07a32',
    label: 'Autumn Amber',
  },
  winter: {
    sand: '#d4e2ed',
    grass: '#edf5fa',
    rock: '#718599',
    foliage: '#8dbad1', // frost-dusted evergreen
    accent: '#7cd8f5',
    label: 'Winter Frost',
  },
};

export function getSeasonPalette(season: SeasonId, biome?: IslandData['biome']): SeasonPalette {
  if (season === 'summer' && biome === 'volcanic-reef') {
    return {
      sand: '#755c4e',
      grass: '#7d4d31',
      rock: '#3a3034',
      foliage: '#d95b2b',
      accent: '#ff7034',
      label: 'Summer Volcanic',
    };
  }
  return SEASON_PALETTES[season];
}

/**
 * Computes seasonal blend (0 = primarySeason, 1 = secondarySeason) at island-local (lx, lz).
 * Uses an organic noise-warped split seam so half-and-half Grand Line islands look natural!
 */
export function getIslandSeasonBlend(
  island: IslandData,
  lx: number,
  lz: number,
): { primary: SeasonId; secondary: SeasonId; blend: number } {
  const profile = island.seasonProfile;
  if (!profile) {
    return { primary: 'summer', secondary: 'summer', blend: 0 };
  }
  if (profile.mode !== 'split' || !profile.secondarySeason) {
    return {
      primary: profile.primarySeason,
      secondary: profile.primarySeason,
      blend: 0,
    };
  }

  const axis = profile.splitAxisAngle ?? 0;
  // Project (lx, lz) onto normal perpendicular to the split axis
  // axis = 0 -> seam runs East-West (Z > 0 is primary South, Z < 0 is secondary North)
  // axis = PI/2 -> seam runs North-South (X < 0 is primary West, X > 0 is secondary East)
  const signedDist = -Math.cos(axis) * lz + Math.sin(axis) * lx;
  const warp = (smoothNoise2D(lx * 0.06, lz * 0.06, island.seed + 19) - 0.5) * 11.0;
  const seamWidth = Math.max(6.5, island.radius * 0.14);
  const t = (signedDist + warp) / seamWidth + 0.5;
  const clamped = Math.max(0, Math.min(1, t));
  const smoothBlend = clamped * clamped * (3 - 2 * clamped);
  return {
    primary: profile.primarySeason,
    secondary: profile.secondarySeason,
    blend: smoothBlend,
  };
}

/** Returns the dominant SeasonId at island-local (lx, lz) */
export function getIslandSeasonAt(island: IslandData, lx: number, lz: number): SeasonId {
  const res = getIslandSeasonBlend(island, lx, lz);
  return res.blend >= 0.5 ? res.secondary : res.primary;
}

/** Find the named geographic zone on an island containing world (wx, wz) (or nearest zone on that island) */
export function getIslandZoneAt(
  island: IslandData,
  wx: number,
  wz: number,
): IslandZoneData | null {
  const zones = island.zones;
  if (!zones || zones.length === 0) return null;
  const lx = wx - island.travelPosition.x;
  const lz = wz - island.travelPosition.z;
  let best: IslandZoneData = zones[0];
  let bestScore = Infinity;
  for (const z of zones) {
    const d = Math.hypot(lx - z.offsetX, lz - z.offsetZ);
    const norm = d / Math.max(1, z.radius);
    if (norm < bestScore) {
      bestScore = norm;
      best = z;
    }
  }
  return best;
}

/**
 * Deterministic terrain height for a single island in local coordinates (lx, lz).
 * Guarantees:
 *  - Gentle sloped sandy beach transitioning smoothly below sea level (y = 0)
 *  - Flattened, safe landing zone and dock approach
 *  - Flattened build zone pad if present
 *  - Interesting cliffs and elevated central ridge for climbing, gliding, and tactical height advantage
 */
export function getIslandLocalHeight(island: IslandData, lx: number, lz: number): number {
  const dist = Math.hypot(lx, lz);
  const r = island.radius;
  if (dist >= r * 1.18) {
    return -2.4;
  }

  // Radial island envelope
  const norm = dist / r;
  const coastFalloff = Math.max(0, 1 - norm * norm);
  const baseDome = Math.pow(coastFalloff, 1.15) * island.maxElevation;

  // Multi-octave organic relief scaled cleanly for larger open-world islands
  const noiseScale = 34 / Math.max(32, r);
  const n1 = smoothNoise2D(lx * 0.075 * noiseScale, lz * 0.075 * noiseScale, island.seed) * 2 - 1;
  const n2 = smoothNoise2D(lx * 0.16 * noiseScale, lz * 0.16 * noiseScale, island.seed + 31) * 2 - 1;
  let height = baseDome + (n1 * 2.5 + n2 * 1.05) * Math.pow(coastFalloff, 0.8);

  // Smooth beach shelf near water edge
  if (norm > 0.72) {
    const beachBlend = Math.min(1, (norm - 0.72) / 0.34);
    height = height * (1 - beachBlend) + (-1.8) * beachBlend;
  }

  // Flatten the landing zone so player/crew spawn cleanly with wide clearance
  const landDx = lx - island.landingZoneOffset.x;
  const landDz = lz - island.landingZoneOffset.z;
  const landDist = Math.hypot(landDx, landDz);
  if (landDist < 11.5) {
    const t = Math.max(0, 1 - landDist / 11.5);
    const smoothT = t * t * (3 - 2 * t);
    height = height * (1 - smoothT) + 1.25 * smoothT;
  }

  // Flatten build zone pad if island has one
  if (island.hasBuildZone && island.buildZoneOffset) {
    const bDist = Math.hypot(lx - island.buildZoneOffset.x, lz - island.buildZoneOffset.z);
    const padR = island.buildZoneOffset.radius + 2.5;
    if (bDist < padR) {
      const t = Math.max(0, 1 - bDist / padR);
      const smoothT = t * t * (3 - 2 * t);
      height = height * (1 - smoothT) + 2.2 * smoothT;
    }
  }

  // Flatten dock approach road toward center
  const dockDx = lx - island.dockOffset.x * 0.78;
  const dockDz = lz - island.dockOffset.z * 0.78;
  const dockDist = Math.hypot(dockDx, dockDz);
  if (dockDist < 8.0) {
    const t = Math.max(0, 1 - dockDist / 8.0);
    height = height * (1 - t * 0.7) + 0.9 * (t * 0.7);
  }

  return Number.isFinite(height) ? height : -2.0;
}

/** Query world terrain height across all islands */
export function getWorldTerrainHeight(
  islands: IslandData[],
  wx: number,
  wz: number,
): { height: number; island: IslandData | null } {
  let maxH = -2.4;
  let found: IslandData | null = null;

  for (const island of islands) {
    const lx = wx - island.travelPosition.x;
    const lz = wz - island.travelPosition.z;
    const distSq = lx * lx + lz * lz;
    const maxR = island.radius * 1.18;
    if (distSq < maxR * maxR) {
      const h = getIslandLocalHeight(island, lx, lz);
      if (h > maxH) {
        maxH = h;
        found = island;
      }
    }
  }

  return { height: maxH, island: found };
}

/** Compute local slope magnitude (rise/run) for climbing detection */
export function getWorldTerrainSlope(islands: IslandData[], wx: number, wz: number): number {
  const eps = 0.75;
  const hL = getWorldTerrainHeight(islands, wx - eps, wz).height;
  const hR = getWorldTerrainHeight(islands, wx + eps, wz).height;
  const hD = getWorldTerrainHeight(islands, wx, wz - eps).height;
  const hU = getWorldTerrainHeight(islands, wx, wz + eps).height;
  const dx = (hR - hL) / (2 * eps);
  const dz = (hU - hD) / (2 * eps);
  return Math.hypot(dx, dz);
}

/** World coordinates of an island's dock mooring point */
export function getIslandDockWorldPos(island: IslandData): { x: number; y: number; z: number; yaw: number } {
  return {
    x: island.travelPosition.x + island.dockOffset.x,
    y: 0.25,
    z: island.travelPosition.z + island.dockOffset.z,
    yaw: island.dockOffset.yaw,
  };
}

/** World coordinates of an island's clear landing / fast-travel spawn point */
export function getIslandLandingWorldPos(island: IslandData): { x: number; y: number; z: number } {
  const wx = island.travelPosition.x + island.landingZoneOffset.x;
  const wz = island.travelPosition.z + island.landingZoneOffset.z;
  const y = Math.max(0.5, getIslandLocalHeight(island, island.landingZoneOffset.x, island.landingZoneOffset.z));
  return { x: wx, y, z: wz };
}

export interface ProceduralPropTransform {
  x: number;
  y: number;
  z: number;
  rotY: number;
  scale: number;
  tint: number; // -0.15 to +0.15
  season: SeasonId;
}

/**
 * Deterministically generate tree and rock instance transforms for an island,
 * keeping docks, landing zones, buildings, landmarks, resources, and build zones clear.
 * Also stamps each prop with its local SeasonId for vivid split-season foliage & rocks.
 */
export function generateIslandPropPlacements(island: IslandData): {
  trees: ProceduralPropTransform[];
  rocks: ProceduralPropTransform[];
  seamMarkers: ProceduralPropTransform[];
} {
  const rng = createSeededRng(island.seed * 17 + 91);
  const trees: ProceduralPropTransform[] = [];
  const rocks: ProceduralPropTransform[] = [];
  const seamMarkers: ProceduralPropTransform[] = [];

  const clearancePoints: Array<{ x: number; z: number; r: number }> = [
    { x: island.landingZoneOffset.x, z: island.landingZoneOffset.z, r: 8.5 },
    { x: island.dockOffset.x, z: island.dockOffset.z, r: 8.0 },
  ];

  if (island.hasBuildZone && island.buildZoneOffset) {
    clearancePoints.push({
      x: island.buildZoneOffset.x,
      z: island.buildZoneOffset.z,
      r: island.buildZoneOffset.radius + 2.5,
    });
  }
  if (island.craftingOffset) clearancePoints.push({ ...island.craftingOffset, r: 4.5 });
  if (island.cookingOffset) clearancePoints.push({ ...island.cookingOffset, r: 4.5 });
  if (island.recruitOffset) clearancePoints.push({ ...island.recruitOffset, r: 4.5 });
  if (island.enemySpawnOffset) clearancePoints.push({ ...island.enemySpawnOffset, r: 13.5 });

  for (const lm of island.landmarks) clearancePoints.push({ x: lm.offsetX, z: lm.offsetZ, r: 7.5 });
  for (const b of island.buildings) clearancePoints.push({ x: b.offsetX, z: b.offsetZ, r: 6.2 });
  for (const res of island.resources) clearancePoints.push({ x: res.offsetX, z: res.offsetZ, r: 3.6 });
  for (const ch of island.chests) clearancePoints.push({ x: ch.offsetX, z: ch.offsetZ, r: 3.6 });

  const isClear = (lx: number, lz: number, minPad: number) => {
    for (const p of clearancePoints) {
      if (Math.hypot(lx - p.x, lz - p.z) < p.r + minPad) return false;
    }
    return true;
  };

  // Seeded trees scaled cleanly from tiny intermediate islets to sprawling major islands
  const targetTrees = island.radius < 26 ? 10 : island.radius >= 70 ? 56 : island.radius >= 50 ? 44 : 30;
  let attempts = 0;
  while (trees.length < targetTrees && attempts < 520) {
    attempts++;
    const angle = rng() * Math.PI * 2;
    const rad = Math.sqrt(rng()) * (island.radius * 0.85);
    const lx = Math.cos(angle) * rad;
    const lz = Math.sin(angle) * rad;
    const y = getIslandLocalHeight(island, lx, lz);
    if (y < 0.72) continue;
    if (!isClear(lx, lz, island.radius < 26 ? 1.0 : 1.5)) continue;
    const minSpacing = island.radius < 26 ? 2.8 : 4.6;
    if (trees.some((t) => Math.hypot(t.x - lx, t.z - lz) < minSpacing)) continue;
    trees.push({
      x: lx,
      y: y - 0.1,
      z: lz,
      rotY: rng() * Math.PI * 2,
      scale: (island.radius < 26 ? 0.78 : 0.92) + rng() * 0.45,
      tint: (rng() - 0.5) * 0.18,
      season: getIslandSeasonAt(island, lx, lz),
    });
  }

  // Seeded coastal & ridge rocks
  const targetRocks = island.radius < 26 ? 9 : island.radius >= 70 ? 42 : island.radius >= 50 ? 32 : 22;
  attempts = 0;
  while (rocks.length < targetRocks && attempts < 400) {
    attempts++;
    const angle = rng() * Math.PI * 2;
    const rad = Math.sqrt(rng()) * (island.radius * 0.94);
    const lx = Math.cos(angle) * rad;
    const lz = Math.sin(angle) * rad;
    const y = getIslandLocalHeight(island, lx, lz);
    if (y < 0.15) continue;
    if (!isClear(lx, lz, 1.0)) continue;
    rocks.push({
      x: lx,
      y: y - 0.15,
      z: lz,
      rotY: rng() * Math.PI * 2,
      scale: (island.radius < 26 ? 0.68 : 0.82) + rng() * 0.85,
      tint: (rng() - 0.5) * 0.16,
      season: getIslandSeasonAt(island, lx, lz),
    });
  }

  // Split-season crystalline / thermal seam markers along the micro-climate divide
  if (island.seasonProfile?.mode === 'split' && island.seasonProfile.secondarySeason) {
    const axis = island.seasonProfile.splitAxisAngle ?? 0;
    const dirX = Math.cos(axis);
    const dirZ = Math.sin(axis);
    const seamStep = island.radius < 26 ? 6.5 : 13.5;
    for (let s = -island.radius * 0.68; s <= island.radius * 0.68; s += seamStep) {
      const lx = dirX * s + (rng() - 0.5) * 3.5;
      const lz = dirZ * s + (rng() - 0.5) * 3.5;
      const y = getIslandLocalHeight(island, lx, lz);
      if (y < 0.75 || !isClear(lx, lz, 1.2)) continue;
      seamMarkers.push({
        x: lx,
        y: y - 0.08,
        z: lz,
        rotY: rng() * Math.PI * 2,
        scale: 0.95 + rng() * 0.55,
        tint: (rng() - 0.5) * 0.1,
        season:
          seamMarkers.length % 2 === 0
            ? island.seasonProfile.primarySeason
            : island.seasonProfile.secondarySeason,
      });
    }
  }

  return { trees, rocks, seamMarkers };
}

/** Playable Suncrest Sea world bounds covering the enlarged archipelago, tiny islets, and Saga II preview */
export const SUNCREST_WORLD_BOUNDS = {
  minX: -480,
  maxX: 540,
  minZ: -640,
  maxZ: 200,
} as const;

/**
 * Six small, walkable, sail-around islets and sea-stacks nestled in the ocean channels
 * between the 5 major Suncrest Sea islands. Kept separate from db.islands so story/save
 * schemas stay cleanly anchored to the 5 campaign islands while enriching open-sea exploration.
 */
export const TINY_INTERMEDIATE_ISLETS: IslandData[] = [
  {
    id: 'islet-gullrock-spit',
    name: 'Gullrock Spit',
    seaRegion: 'Suncrest Sea',
    biome: 'tropical-cove',
    seasonProfile: {
      mode: 'single',
      primarySeason: 'spring',
      label: 'Spring Blossom Sea-Stack',
    },
    zones: [
      {
        id: 'iz-gullrock-beach',
        name: 'Gullrock Cove',
        offsetX: 0,
        offsetZ: 6,
        radius: 14,
        season: 'spring',
        stealthRisk: 'low',
        temptationTags: ['gold'],
        description: 'A tiny windswept blossom islet halfway between Windward Cay and Saltspire Outpost.',
      },
    ],
    dangerLevel: 1,
    factionControl: 'neutral',
    controllingFactionId: 'island-civilians',
    reputation: 0,
    taxRate: 0,
    seed: 7101,
    radius: 17,
    maxElevation: 6.2,
    travelPosition: { x: 158, y: 0, z: -84 },
    dockOffset: { x: -13, z: 9, yaw: -0.95 },
    landingZoneOffset: { x: -7, z: 6 },
    description: 'A small sandy sea-stack dotted with wind-bent palms between Windward Cay and Saltspire.',
    palette: {
      sand: '#ebd7a7',
      grass: '#5aa65c',
      rock: '#7a7770',
      foliage: '#2f8c56',
      accent: '#e6b85c',
    },
    landmarks: [],
    buildings: [],
    resources: [
      { id: 'res-islet-gullrock', itemId: 'driftwood', label: 'Washed-Up Timber', offsetX: 5, offsetZ: -4, yieldQty: 2 },
    ],
    chests: [
      {
        id: 'chest-islet-gullrock',
        name: 'Castaway Salt-Chest',
        offsetX: 2,
        offsetZ: -7,
        loot: [{ itemId: 'rum', qty: 1 }],
        goldReward: 65,
      },
    ],
    questHooks: [],
  },
  {
    id: 'islet-driftwood-sandbar',
    name: 'Driftwood Sandbar',
    seaRegion: 'Suncrest Sea',
    biome: 'coral-atoll',
    seasonProfile: {
      mode: 'single',
      primarySeason: 'summer',
      label: 'Sunlit Palm Sandbar',
    },
    zones: [
      {
        id: 'iz-driftwood-shoal',
        name: 'Sun-Bleached Shoal',
        offsetX: 0,
        offsetZ: 5,
        radius: 15,
        season: 'summer',
        stealthRisk: 'low',
        temptationTags: ['feast', 'gold'],
        description: 'A golden palm sandbar nestled along the trade route between Windward Cay and Coralhaven.',
      },
    ],
    dangerLevel: 1,
    factionControl: 'neutral',
    controllingFactionId: 'free-merchants',
    reputation: 0,
    taxRate: 0,
    seed: 7202,
    radius: 18,
    maxElevation: 5.4,
    travelPosition: { x: -156, y: 0, z: -92 },
    dockOffset: { x: 14, z: 9, yaw: 0.95 },
    landingZoneOffset: { x: 8, z: 5 },
    description: 'A sun-bleached coral sandbar with swaying palms and tidepools between Windward and Coralhaven.',
    palette: {
      sand: '#f4e2b8',
      grass: '#52ad70',
      rock: '#8d8078',
      foliage: '#2b9468',
      accent: '#2aa89c',
    },
    landmarks: [],
    buildings: [],
    resources: [
      { id: 'res-islet-driftwood', itemId: 'sea-herb', label: 'Sandbar Spice Tuft', offsetX: -5, offsetZ: -5, yieldQty: 2 },
    ],
    chests: [
      {
        id: 'chest-islet-driftwood',
        name: 'Merchant Flotsam Coffer',
        offsetX: -3,
        offsetZ: -8,
        loot: [{ itemId: 'sugar', qty: 2 }],
        goldReward: 70,
      },
    ],
    questHooks: [],
  },
  {
    id: 'islet-lantern-key',
    name: 'Lantern Key',
    seaRegion: 'Suncrest Sea',
    biome: 'tropical-cove',
    seasonProfile: {
      mode: 'split',
      primarySeason: 'spring',
      secondarySeason: 'autumn',
      splitAxisAngle: 0.35,
      label: 'Crossroads Amber Cay',
    },
    zones: [
      {
        id: 'iz-lantern-knoll',
        name: 'Lantern Watch Knoll',
        offsetX: 0,
        offsetZ: 0,
        radius: 17,
        season: 'autumn',
        stealthRisk: 'low',
        temptationTags: ['lore', 'gold'],
        description: 'A central crossroads cay where free captains leave signal lanterns for passing crews.',
      },
    ],
    dangerLevel: 2,
    factionControl: 'neutral',
    controllingFactionId: 'island-civilians',
    reputation: 0,
    taxRate: 0,
    seed: 7303,
    radius: 21,
    maxElevation: 7.5,
    travelPosition: { x: 8, y: 0, z: -228 },
    dockOffset: { x: 0, z: 19, yaw: 0 },
    landingZoneOffset: { x: 0, z: 12 },
    description: 'A rocky amber-leafed crossroads cay sitting at the very heart of the Suncrest Sea channels.',
    palette: {
      sand: '#e2c790',
      grass: '#94773e',
      rock: '#6c6560',
      foliage: '#c45e2b',
      accent: '#e09a3c',
    },
    landmarks: [],
    buildings: [],
    resources: [
      { id: 'res-islet-lantern', itemId: 'iron-ore', label: 'Crossroads Iron Outcrop', offsetX: -7, offsetZ: -6, yieldQty: 2 },
    ],
    chests: [
      {
        id: 'chest-islet-lantern',
        name: 'Wayfarer Dead-Drop Box',
        offsetX: 6,
        offsetZ: -8,
        loot: [{ itemId: 'sailcloth', qty: 2 }],
        goldReward: 95,
      },
    ],
    questHooks: [],
  },
  {
    id: 'islet-frostfin-skag',
    name: 'Frostfin Skag',
    seaRegion: 'Suncrest Sea',
    biome: 'craggy-outpost',
    seasonProfile: {
      mode: 'single',
      primarySeason: 'winter',
      label: 'Rime Basalt Sea-Stack',
    },
    zones: [
      {
        id: 'iz-frostfin-crag',
        name: 'Frostfin Shelf',
        offsetX: 0,
        offsetZ: 4,
        radius: 14,
        season: 'winter',
        stealthRisk: 'medium',
        temptationTags: ['relic'],
        description: 'A jagged frost-dusted basalt skag standing watch between Saltspire and Bastion Shoal.',
      },
    ],
    dangerLevel: 3,
    factionControl: 'neutral',
    controllingFactionId: 'grand-navy',
    reputation: 0,
    taxRate: 0,
    seed: 7404,
    radius: 17,
    maxElevation: 7.8,
    travelPosition: { x: 292, y: 0, z: -342 },
    dockOffset: { x: -14, z: 8, yaw: -1.0 },
    landingZoneOffset: { x: -8, z: 5 },
    description: 'A sharp winter basalt outcrop dusted in sea-rime between Saltspire Outpost and Bastion Shoal.',
    palette: {
      sand: '#d4e2ed',
      grass: '#e2eef7',
      rock: '#667b90',
      foliage: '#7aa9c4',
      accent: '#7cd8f5',
    },
    landmarks: [],
    buildings: [],
    resources: [
      { id: 'res-islet-frostfin', itemId: 'shock-coil', label: 'Frosted Signal Capacitor', offsetX: 5, offsetZ: -5, yieldQty: 1 },
    ],
    chests: [],
    questHooks: [],
  },
  {
    id: 'islet-ember-tide-atoll',
    name: 'Ember-Tide Atoll',
    seaRegion: 'Suncrest Sea',
    biome: 'volcanic-reef',
    seasonProfile: {
      mode: 'single',
      primarySeason: 'summer',
      label: 'Scorched Volcanic Reeflet',
    },
    zones: [
      {
        id: 'iz-ember-tide',
        name: 'Basalt Tide Shelf',
        offsetX: 0,
        offsetZ: 4,
        radius: 15,
        season: 'summer',
        stealthRisk: 'medium',
        temptationTags: ['relic', 'gold'],
        description: 'A warm cinder-stone reeflet marking the passage from Coralhaven toward Cinderwake Reef.',
      },
    ],
    dangerLevel: 2,
    factionControl: 'neutral',
    controllingFactionId: 'crimson-wake',
    reputation: 0,
    taxRate: 0,
    seed: 7505,
    radius: 18,
    maxElevation: 6.8,
    travelPosition: { x: -272, y: 0, z: -340 },
    dockOffset: { x: 14, z: 9, yaw: 0.9 },
    landingZoneOffset: { x: 8, z: 5 },
    description: 'A dark volcanic reeflet with glowing ember pebbles between Coralhaven Atoll and Cinderwake Reef.',
    palette: {
      sand: '#755c4e',
      grass: '#7d4d31',
      rock: '#3a3034',
      foliage: '#b85026',
      accent: '#ff7034',
    },
    landmarks: [],
    buildings: [],
    resources: [
      { id: 'res-islet-embertide', itemId: 'flame-stone', label: 'Warm Cinder Node', offsetX: -5, offsetZ: -6, yieldQty: 1 },
    ],
    chests: [],
    questHooks: [],
  },
  {
    id: 'islet-smugglers-shoal',
    name: "Smuggler's Shoal",
    seaRegion: 'Suncrest Sea',
    biome: 'limestone-fortress',
    seasonProfile: {
      mode: 'split',
      primarySeason: 'winter',
      secondarySeason: 'autumn',
      splitAxisAngle: 1.3,
      label: 'Frost & Amber Smuggler Cay',
    },
    zones: [
      {
        id: 'iz-smugglers-cove',
        name: 'Contraband Cove',
        offsetX: 0,
        offsetZ: 6,
        radius: 16,
        season: 'winter',
        stealthRisk: 'medium',
        temptationTags: ['contraband', 'gold'],
        description: 'A hidden limestone shoal in the northern channel where free crews cache supplies between Cinderwake and Bastion.',
      },
    ],
    dangerLevel: 3,
    factionControl: 'neutral',
    controllingFactionId: 'island-civilians',
    reputation: 0,
    taxRate: 0,
    seed: 7606,
    radius: 20,
    maxElevation: 7.2,
    travelPosition: { x: 18, y: 0, z: -468 },
    dockOffset: { x: 0, z: 18, yaw: 0 },
    landingZoneOffset: { x: 0, z: 11 },
    description: 'A secluded limestone cay in the broad northern channel between Cinderwake Reef and Bastion Shoal.',
    palette: {
      sand: '#dcd2bd',
      grass: '#7a8a56',
      rock: '#8d969e',
      foliage: '#587854',
      accent: '#d4a24c',
    },
    landmarks: [],
    buildings: [],
    resources: [
      { id: 'res-islet-smugglers', itemId: 'iron-ore', label: 'Hidden Salvage Crate', offsetX: -6, offsetZ: -5, yieldQty: 2 },
    ],
    chests: [
      {
        id: 'chest-islet-smugglers',
        name: "Smuggler's Rum & Reales Stash",
        offsetX: 6,
        offsetZ: -7,
        loot: [
          { itemId: 'rum', qty: 2 },
          { itemId: 'iron-ore', qty: 2 },
        ],
        goldReward: 135,
      },
    ],
    questHooks: [],
  },
];

export function isTinyIntermediateIslet(islandId: string): boolean {
  return TINY_INTERMEDIATE_ISLETS.some((i) => i.id === islandId);
}

/** Find nearest island to a world position */
export function findNearestIsland(
  islands: IslandData[],
  wx: number,
  wz: number,
): { island: IslandData; distance: number } {
  let best = islands[0];
  let bestDist = Infinity;
  for (const isl of islands) {
    const d = Math.hypot(wx - isl.travelPosition.x, wz - isl.travelPosition.z);
    if (d < bestDist) {
      bestDist = d;
      best = isl;
    }
  }
  return { island: best, distance: bestDist };
}
