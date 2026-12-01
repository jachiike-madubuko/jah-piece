import { IslandData } from '../data/schema';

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

  // Multi-octave organic relief
  const n1 = smoothNoise2D(lx * 0.075, lz * 0.075, island.seed) * 2 - 1;
  const n2 = smoothNoise2D(lx * 0.16, lz * 0.16, island.seed + 31) * 2 - 1;
  let height = baseDome + (n1 * 2.1 + n2 * 0.85) * Math.pow(coastFalloff, 0.8);

  // Smooth beach shelf near water edge
  if (norm > 0.72) {
    const beachBlend = Math.min(1, (norm - 0.72) / 0.34);
    height = height * (1 - beachBlend) + (-1.8) * beachBlend;
  }

  // Flatten the landing zone so player/crew spawn cleanly with wide clearance
  const landDx = lx - island.landingZoneOffset.x;
  const landDz = lz - island.landingZoneOffset.z;
  const landDist = Math.hypot(landDx, landDz);
  if (landDist < 9.5) {
    const t = Math.max(0, 1 - landDist / 9.5);
    const smoothT = t * t * (3 - 2 * t);
    height = height * (1 - smoothT) + 1.15 * smoothT;
  }

  // Flatten build zone pad if island has one
  if (island.hasBuildZone && island.buildZoneOffset) {
    const bDist = Math.hypot(lx - island.buildZoneOffset.x, lz - island.buildZoneOffset.z);
    const padR = island.buildZoneOffset.radius + 2;
    if (bDist < padR) {
      const t = Math.max(0, 1 - bDist / padR);
      const smoothT = t * t * (3 - 2 * t);
      height = height * (1 - smoothT) + 2.2 * smoothT;
    }
  }

  // Flatten dock approach road toward center
  const dockDx = lx - island.dockOffset.x * 0.75;
  const dockDz = lz - island.dockOffset.z * 0.75;
  const dockDist = Math.hypot(dockDx, dockDz);
  if (dockDist < 6.5) {
    const t = Math.max(0, 1 - dockDist / 6.5);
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
}

/**
 * Deterministically generate tree and rock instance transforms for an island,
 * keeping docks, landing zones, buildings, landmarks, resources, and build zones clear.
 */
export function generateIslandPropPlacements(island: IslandData): {
  trees: ProceduralPropTransform[];
  rocks: ProceduralPropTransform[];
} {
  const rng = createSeededRng(island.seed * 17 + 91);
  const trees: ProceduralPropTransform[] = [];
  const rocks: ProceduralPropTransform[] = [];

  const clearancePoints: Array<{ x: number; z: number; r: number }> = [
    { x: island.landingZoneOffset.x, z: island.landingZoneOffset.z, r: 7.5 },
    { x: island.dockOffset.x, z: island.dockOffset.z, r: 7.0 },
  ];

  if (island.hasBuildZone && island.buildZoneOffset) {
    clearancePoints.push({
      x: island.buildZoneOffset.x,
      z: island.buildZoneOffset.z,
      r: island.buildZoneOffset.radius + 2,
    });
  }
  if (island.craftingOffset) clearancePoints.push({ ...island.craftingOffset, r: 4.0 });
  if (island.cookingOffset) clearancePoints.push({ ...island.cookingOffset, r: 4.0 });
  if (island.recruitOffset) clearancePoints.push({ ...island.recruitOffset, r: 4.0 });
  if (island.enemySpawnOffset) clearancePoints.push({ ...island.enemySpawnOffset, r: 12.5 });

  for (const lm of island.landmarks) clearancePoints.push({ x: lm.offsetX, z: lm.offsetZ, r: 6.5 });
  for (const b of island.buildings) clearancePoints.push({ x: b.offsetX, z: b.offsetZ, r: 5.5 });
  for (const res of island.resources) clearancePoints.push({ x: res.offsetX, z: res.offsetZ, r: 3.2 });
  for (const ch of island.chests) clearancePoints.push({ x: ch.offsetX, z: ch.offsetZ, r: 3.2 });

  const isClear = (lx: number, lz: number, minPad: number) => {
    for (const p of clearancePoints) {
      if (Math.hypot(lx - p.x, lz - p.z) < p.r + minPad) return false;
    }
    return true;
  };

  // Seeded trees (28-36 per island)
  const targetTrees = 32;
  let attempts = 0;
  while (trees.length < targetTrees && attempts < 260) {
    attempts++;
    const angle = rng() * Math.PI * 2;
    const rad = Math.sqrt(rng()) * (island.radius * 0.84);
    const lx = Math.cos(angle) * rad;
    const lz = Math.sin(angle) * rad;
    const y = getIslandLocalHeight(island, lx, lz);
    if (y < 0.85) continue;
    if (!isClear(lx, lz, 1.4)) continue;
    if (trees.some((t) => Math.hypot(t.x - lx, t.z - lz) < 3.4)) continue;
    trees.push({
      x: lx,
      y: y - 0.1,
      z: lz,
      rotY: rng() * Math.PI * 2,
      scale: 0.85 + rng() * 0.35,
      tint: (rng() - 0.5) * 0.18,
    });
  }

  // Seeded coastal & ridge rocks (24 per island)
  const targetRocks = 24;
  attempts = 0;
  while (rocks.length < targetRocks && attempts < 220) {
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
      scale: 0.75 + rng() * 0.75,
      tint: (rng() - 0.5) * 0.16,
    });
  }

  return { trees, rocks };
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
