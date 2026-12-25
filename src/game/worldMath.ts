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

/** Multi-octave Fractional Brownian Motion (0..1) */
function fbm2D(x: number, z: number, seed: number, octaves = 3): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += smoothNoise2D(x * freq, z * freq, seed + i * 37) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.04;
  }
  return norm > 0 ? sum / norm : 0.5;
}

/** Ridged multifractal noise (0..1, sharp mountain crest lines) */
function ridgedNoise2D(x: number, z: number, seed: number, octaves = 3): number {
  let sum = 0;
  let amp = 0.55;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    const n = smoothNoise2D(x * freq, z * freq, seed + i * 53) * 2 - 1;
    const ridge = 1 - Math.abs(n);
    sum += ridge * ridge * amp;
    norm += amp;
    amp *= 0.48;
    freq *= 2.1;
  }
  return norm > 0 ? sum / norm : 0;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge0 > edge1) {
    const t = clamp((x - edge1) / Math.max(1e-5, edge0 - edge1), 0, 1);
    return 1 - t * t * (3 - 2 * t);
  }
  const t = clamp((x - edge0) / Math.max(1e-5, edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Distance from point (px, pz) to line segment (ax, az) -> (bx, bz) with parametric t */
function distToSegment2D(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number,
): { dist: number; t: number; cx: number; cz: number } {
  const abx = bx - ax;
  const abz = bz - az;
  const lenSq = abx * abx + abz * abz;
  const t = lenSq > 1e-6 ? clamp(((px - ax) * abx + (pz - az) * abz) / lenSq, 0, 1) : 0;
  const cx = ax + abx * t;
  const cz = az + abz * t;
  return { dist: Math.hypot(px - cx, pz - cz), t, cx, cz };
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

// ======================== ISLAND GEOLOGICAL TOPOLOGY ENGINE ========================

export interface CoastLobeSpec {
  freq: number;
  phase: number;
  amp: number; // fraction of radius
}

export interface MountainPeakSpec {
  name: string;
  x: number; // local X
  z: number; // local Z
  radius: number;
  height: number;
  sharpness: number; // 1.1 = broad peak, 2.2 = jagged alpine horn
  ridgeAngle?: number;
  ridgeStretch?: number; // > 1 stretches along ridgeAngle
}

export interface PlateauSpec {
  name: string;
  x: number;
  z: number;
  rx: number;
  rz: number;
  rotation: number;
  elevation: number;
  cliffSharpness: number; // 0.15 = crisp mesa rim, 0.38 = terraced bluff
}

export interface ValleySpec {
  name: string;
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  width: number;
  depth: number;
}

export interface CalderaSpec {
  name: string;
  x: number;
  z: number;
  rimRadius: number;
  rimHeight: number;
  craterFloor: number;
  breachAngle?: number; // optional crater wall breach toward lava river
}

export interface LagoonSpec {
  name: string;
  x: number;
  z: number;
  rx: number;
  rz: number;
  rotation: number;
  depth: number; // negative elevation below sea level
}

export interface RiverSpec {
  id: string;
  name: string;
  points: Array<{ x: number; z: number }>;
  width: number;
  depth: number;
  isLava?: boolean;
  hasSpringPool?: boolean;
  bridgeAtProgress?: number; // 0..1 along polyline where a scenic footbridge spans the river
}

export interface IslandGeologyProfile {
  coastLobes: CoastLobeSpec[];
  baseReliefScale: number;
  terraceStrength: number; // 0..0.45 sedimentary strata stepping
  terraceHeight: number;
  mountains: MountainPeakSpec[];
  plateaus: PlateauSpec[];
  valleys: ValleySpec[];
  caldera?: CalderaSpec;
  lagoon?: LagoonSpec;
  rivers: RiverSpec[];
}

export interface RiverSampleResult {
  inRiver: boolean;
  nearBank: boolean;
  distToCenter: number;
  channelFactor: number; // 1 at river center, 0 outside channel
  bankFactor: number; // 1 along alluvial banks, 0 far away
  progress: number; // 0 at headwaters -> 1 at sea mouth
  isLava: boolean;
  river: RiverSpec | null;
}

export interface RiverRibbonSample {
  x: number;
  z: number;
  waterY: number;
  bedY: number;
  width: number;
  tangentX: number;
  tangentZ: number;
  isWaterfall: boolean;
  isLava: boolean;
  progress: number;
}

export interface IslandRiverGeometryData {
  id: string;
  name: string;
  isLava: boolean;
  samples: RiverRibbonSample[];
  springPool?: { x: number; z: number; y: number; radius: number };
  bridge?: { x: number; z: number; y: number; rotY: number; span: number };
}

const geologyCache = new Map<string, IslandGeologyProfile>();

/**
 * Returns the rich, deterministic geological profile (coastline lobes, mountains, plateaus,
 * valleys, calderas, lagoons, and winding rivers) for every major island and tiny sea-stack.
 */
export function getIslandGeologyProfile(island: IslandData): IslandGeologyProfile {
  const cacheKey = `${island.id}:${island.radius}:${island.seed}:${island.biome}`;
  const cached = geologyCache.get(cacheKey);
  if (cached) return cached;

  let profile: IslandGeologyProfile;

  if (island.id === 'windward-cay') {
    profile = {
      coastLobes: [
        { freq: 2, phase: 0.4, amp: 0.08 },
        { freq: 3, phase: -0.9, amp: 0.09 },
        { freq: 5, phase: 1.2, amp: 0.045 },
      ],
      baseReliefScale: 0.42,
      terraceStrength: 0.14,
      terraceHeight: 4.5,
      mountains: [
        {
          name: 'Amber Crest Mountain',
          x: -54,
          z: -42,
          radius: 44,
          height: 31,
          sharpness: 1.55,
          ridgeAngle: 0.52,
          ridgeStretch: 1.38,
        },
        {
          name: 'Wind-Fang Peak',
          x: 56,
          z: -48,
          radius: 36,
          height: 25,
          sharpness: 1.75,
          ridgeAngle: -0.45,
          ridgeStretch: 1.28,
        },
      ],
      plateaus: [
        {
          name: 'Suncrest Overlook Plateau',
          x: 54,
          z: 20,
          rx: 28,
          rz: 22,
          rotation: 0.25,
          elevation: 11.2,
          cliffSharpness: 0.24,
        },
        {
          name: 'Beacon Citadel Terrace',
          x: -2,
          z: -30,
          rx: 24,
          rz: 19,
          rotation: -0.1,
          elevation: 14.0,
          cliffSharpness: 0.26,
        },
      ],
      valleys: [
        {
          name: 'Blossom Creek Valley',
          x1: -6,
          z1: -68,
          x2: 26,
          z2: 96,
          width: 24,
          depth: 6.5,
        },
      ],
      rivers: [
        {
          id: 'river-windward-creek',
          name: 'Windward Cascade Creek',
          points: [
            { x: -10, z: -64 },
            { x: 16, z: -38 },
            { x: 24, z: -6 },
            { x: 18, z: 26 },
            { x: 26, z: 62 },
            { x: 30, z: 108 },
          ],
          width: 6.2,
          depth: 2.3,
          hasSpringPool: true,
          bridgeAtProgress: 0.56,
        },
      ],
    };
  } else if (island.id === 'saltspire-outpost') {
    profile = {
      coastLobes: [
        { freq: 2, phase: 1.3, amp: 0.11 },
        { freq: 3, phase: 0.35, amp: 0.085 },
        { freq: 5, phase: -1.1, amp: 0.055 },
      ],
      baseReliefScale: 0.44,
      terraceStrength: 0.28,
      terraceHeight: 4.2,
      mountains: [
        {
          name: 'Frostbite Spire',
          x: -56,
          z: -52,
          radius: 46,
          height: 37,
          sharpness: 2.0,
          ridgeAngle: 0.78,
          ridgeStretch: 1.42,
        },
        {
          name: 'Sun-Basalt Horn',
          x: 56,
          z: 42,
          radius: 38,
          height: 29,
          sharpness: 1.85,
          ridgeAngle: -0.62,
          ridgeStretch: 1.3,
        },
        {
          name: 'Rime-Tooth Ridge',
          x: -64,
          z: 2,
          radius: 30,
          height: 21,
          sharpness: 1.65,
          ridgeAngle: 1.2,
          ridgeStretch: 1.25,
        },
      ],
      plateaus: [
        {
          name: 'Sun-Basalt Garrison Mesa',
          x: 52,
          z: -24,
          rx: 32,
          rz: 26,
          rotation: -0.18,
          elevation: 15.5,
          cliffSharpness: 0.2,
        },
        {
          name: 'Solis Frost Shelf',
          x: -36,
          z: -22,
          rx: 24,
          rz: 20,
          rotation: 0.22,
          elevation: 11.0,
          cliffSharpness: 0.24,
        },
      ],
      valleys: [
        {
          name: 'Steam-Crack Geothermal Gorge',
          x1: 2,
          z1: -98,
          x2: 14,
          z2: 102,
          width: 24,
          depth: 9.5,
        },
      ],
      rivers: [
        {
          id: 'river-saltspire-thermal',
          name: 'Thermal Rift River',
          points: [
            { x: 0, z: -76 },
            { x: 8, z: -38 },
            { x: 4, z: -2 },
            { x: 10, z: 38 },
            { x: 12, z: 76 },
            { x: 16, z: 118 },
          ],
          width: 6.8,
          depth: 2.6,
          hasSpringPool: true,
          bridgeAtProgress: 0.52,
        },
      ],
    };
  } else if (island.id === 'coralhaven-atoll') {
    profile = {
      coastLobes: [
        { freq: 2, phase: -0.5, amp: 0.09 },
        { freq: 3, phase: 1.45, amp: 0.1 },
        { freq: 4, phase: 0.4, amp: 0.06 },
      ],
      baseReliefScale: 0.34,
      terraceStrength: 0.16,
      terraceHeight: 3.6,
      lagoon: {
        name: 'Turquoise Pearl Lagoon',
        x: -10,
        z: -8,
        rx: 26,
        rz: 21,
        rotation: 0.3,
        depth: -2.5,
      },
      mountains: [
        {
          name: 'Coral Crown Ridge',
          x: 24,
          z: -64,
          radius: 38,
          height: 25,
          sharpness: 1.5,
          ridgeAngle: 0.15,
          ridgeStretch: 1.48,
        },
        {
          name: 'Spice-Wind Bluff',
          x: -60,
          z: 42,
          radius: 36,
          height: 22,
          sharpness: 1.45,
          ridgeAngle: -0.5,
          ridgeStretch: 1.32,
        },
      ],
      plateaus: [
        {
          name: 'Sun-Sail Bazaar Terrace',
          x: 44,
          z: -18,
          rx: 26,
          rz: 22,
          rotation: -0.2,
          elevation: 8.8,
          cliffSharpness: 0.28,
        },
        {
          name: 'Apothecary Palm Mesa',
          x: -58,
          z: -14,
          rx: 25,
          rz: 21,
          rotation: 0.25,
          elevation: 9.6,
          cliffSharpness: 0.26,
        },
      ],
      valleys: [
        {
          name: 'Lagoon Outflow Channel',
          x1: -24,
          z1: -22,
          x2: -88,
          z2: -78,
          width: 20,
          depth: 6.2,
        },
      ],
      rivers: [
        {
          id: 'river-coralhaven-tideway',
          name: 'Emerald Spring Tideway',
          points: [
            { x: 42, z: -66 },
            { x: 24, z: -42 },
            { x: 6, z: -22 },
            { x: -12, z: -8 },
            { x: -38, z: -34 },
            { x: -64, z: -58 },
            { x: -94, z: -86 },
          ],
          width: 7.4,
          depth: 2.5,
          hasSpringPool: true,
          bridgeAtProgress: 0.24,
        },
      ],
    };
  } else if (island.id === 'cinderwake-reef') {
    profile = {
      coastLobes: [
        { freq: 2, phase: 0.85, amp: 0.1 },
        { freq: 3, phase: -1.4, amp: 0.095 },
        { freq: 5, phase: 0.7, amp: 0.065 },
      ],
      baseReliefScale: 0.45,
      terraceStrength: 0.22,
      terraceHeight: 4.8,
      caldera: {
        name: 'Mount Cinderwake Caldera',
        x: -10,
        z: -34,
        rimRadius: 38,
        rimHeight: 41,
        craterFloor: 14.5,
        breachAngle: 0.55, // breaches toward SE magma ravine
      },
      mountains: [
        {
          name: 'Basalt Fang Spire',
          x: 62,
          z: -48,
          radius: 36,
          height: 31,
          sharpness: 2.05,
          ridgeAngle: -0.7,
          ridgeStretch: 1.35,
        },
        {
          name: 'Black-Ice Crag',
          x: -66,
          z: 36,
          radius: 34,
          height: 24,
          sharpness: 1.8,
          ridgeAngle: 0.4,
          ridgeStretch: 1.28,
        },
      ],
      plateaus: [
        {
          name: 'Cinder Den Tableland',
          x: -44,
          z: 28,
          rx: 28,
          rz: 23,
          rotation: 0.2,
          elevation: 11.4,
          cliffSharpness: 0.22,
        },
        {
          name: 'Redwake Plunder Terrace',
          x: 52,
          z: -38,
          rx: 25,
          rz: 21,
          rotation: -0.3,
          elevation: 16.0,
          cliffSharpness: 0.22,
        },
      ],
      valleys: [
        {
          name: 'Obsidian Magma Breach Ravine',
          x1: 6,
          z1: -26,
          x2: 108,
          z2: 42,
          width: 22,
          depth: 8.8,
        },
      ],
      rivers: [
        {
          id: 'river-cinderwake-magma',
          name: 'Molten Caldera River',
          points: [
            { x: -8, z: -32 },
            { x: 18, z: -18 },
            { x: 46, z: 2 },
            { x: 74, z: 20 },
            { x: 114, z: 46 },
          ],
          width: 6.4,
          depth: 2.4,
          isLava: true,
          hasSpringPool: true,
          bridgeAtProgress: 0.58,
        },
      ],
    };
  } else if (island.id === 'bastion-shoal') {
    profile = {
      coastLobes: [
        { freq: 2, phase: -0.2, amp: 0.085 },
        { freq: 4, phase: 0.65, amp: 0.085 },
        { freq: 5, phase: -0.8, amp: 0.05 },
      ],
      baseReliefScale: 0.4,
      terraceStrength: 0.36,
      terraceHeight: 4.6,
      mountains: [
        {
          name: 'Ironwatch North Peak',
          x: -60,
          z: -56,
          radius: 44,
          height: 39,
          sharpness: 1.95,
          ridgeAngle: 0.35,
          ridgeStretch: 1.4,
        },
        {
          name: 'Admiral Crag Peak',
          x: 62,
          z: -52,
          radius: 42,
          height: 37,
          sharpness: 1.9,
          ridgeAngle: -0.42,
          ridgeStretch: 1.38,
        },
      ],
      plateaus: [
        {
          name: 'Grand Sea-Gate Citadel Plateau',
          x: 0,
          z: -42,
          rx: 34,
          rz: 26,
          rotation: 0,
          elevation: 21.5,
          cliffSharpness: 0.18,
        },
        {
          name: 'East Garrison Cannon Mesa',
          x: 54,
          z: 10,
          rx: 28,
          rz: 24,
          rotation: -0.15,
          elevation: 13.2,
          cliffSharpness: 0.2,
        },
        {
          name: 'West Quartermaster Plateau',
          x: -54,
          z: 4,
          rx: 28,
          rz: 24,
          rotation: 0.15,
          elevation: 11.8,
          cliffSharpness: 0.22,
        },
      ],
      valleys: [
        {
          name: 'Glacial Meltwater Gorge',
          x1: -28,
          z1: -76,
          x2: -10,
          z2: 112,
          width: 22,
          depth: 8.6,
        },
      ],
      rivers: [
        {
          id: 'river-bastion-glacial',
          name: 'Ironwatch Glacial River',
          points: [
            { x: -30, z: -68 },
            { x: -24, z: -28 },
            { x: -16, z: 12 },
            { x: -12, z: 54 },
            { x: -10, z: 120 },
          ],
          width: 6.4,
          depth: 2.5,
          hasSpringPool: true,
          bridgeAtProgress: 0.56,
        },
      ],
    };
  } else if (island.radius >= 55) {
    // Saga II Frontier Island (Stormspire Reach / Frostmaw Atoll / Nautilus Abyss)
    const isVolcanic = island.biome === 'volcanic-reef';
    const isCoral = island.biome === 'coral-atoll';
    profile = {
      coastLobes: [
        { freq: 2, phase: island.seed * 0.11, amp: 0.1 },
        { freq: 3, phase: island.seed * 0.23, amp: 0.09 },
        { freq: 5, phase: island.seed * 0.37, amp: 0.06 },
      ],
      baseReliefScale: 0.42,
      terraceStrength: isVolcanic ? 0.24 : 0.28,
      terraceHeight: 4.5,
      caldera: isVolcanic
        ? {
            name: 'Stormspire Magma Caldera',
            x: 12,
            z: -28,
            rimRadius: 34,
            rimHeight: 36,
            craterFloor: 13,
            breachAngle: 1.9,
          }
        : undefined,
      lagoon: isCoral
        ? {
            name: 'Biolume Trench Lagoon',
            x: 8,
            z: -12,
            rx: 24,
            rz: 18,
            rotation: -0.25,
            depth: -2.4,
          }
        : undefined,
      mountains: [
        {
          name: 'Frontier Spire North',
          x: -46,
          z: -42,
          radius: 38,
          height: Math.round(island.maxElevation * 0.96),
          sharpness: 1.95,
          ridgeAngle: 0.6,
          ridgeStretch: 1.35,
        },
        {
          name: 'Tempest Crag East',
          x: 52,
          z: 24,
          radius: 32,
          height: Math.round(island.maxElevation * 0.75),
          sharpness: 1.75,
          ridgeAngle: -0.5,
          ridgeStretch: 1.28,
        },
      ],
      plateaus: [
        {
          name: 'Reliquary Summit Plateau',
          x: 0,
          z: -26,
          rx: 26,
          rz: 20,
          rotation: 0.1,
          elevation: 15.5,
          cliffSharpness: 0.22,
        },
        {
          name: 'Frontier Outpost Mesa',
          x: -36,
          z: 14,
          rx: 22,
          rz: 18,
          rotation: -0.2,
          elevation: 9.5,
          cliffSharpness: 0.25,
        },
      ],
      valleys: [
        {
          name: 'Frontier Rift Valley',
          x1: -12,
          z1: -72,
          x2: 24,
          z2: 92,
          width: 20,
          depth: 7.4,
        },
      ],
      rivers: [
        {
          id: `river-${island.id}`,
          name: isVolcanic ? 'Frontier Lava Stream' : 'Tempest Falls Creek',
          points: [
            { x: -10, z: -58 },
            { x: 6, z: -22 },
            { x: 14, z: 18 },
            { x: 24, z: 58 },
            { x: 32, z: 102 },
          ],
          width: 5.8,
          depth: 2.2,
          isLava: isVolcanic,
          hasSpringPool: true,
          bridgeAtProgress: 0.55,
        },
      ],
    };
  } else if (island.id === 'corsair-cove') {
    // Corsair's Cove (Tutorial Training Atoll): wide gentle sandy beach on north pier,
    // flat central courtyard for sparring & supply gathering, scenic southern watchtower rise
    profile = {
      coastLobes: [
        { freq: 2, phase: 0.4, amp: 0.08 },
        { freq: 3, phase: 1.7, amp: 0.06 },
      ],
      baseReliefScale: 0.28,
      terraceStrength: 0.08,
      terraceHeight: 1.8,
      mountains: [
        {
          name: 'Southern Watchtower Rise',
          x: 2,
          z: 24,
          radius: 22,
          height: 7.4,
          sharpness: 1.15,
          ridgeAngle: 0.1,
          ridgeStretch: 1.25,
        },
      ],
      plateaus: [
        {
          name: 'Training Courtyard',
          x: 2,
          z: -2,
          rx: 26,
          rz: 20,
          rotation: 0,
          elevation: 2.3,
          cliffSharpness: 0.36,
        },
      ],
      valleys: [],
      rivers: [],
    };
  } else {
    // Tiny Intermediate Islets & Sea-Stacks: organic multi-lobed coastlines + mini crag/mesa personality!
    const rng = createSeededRng(island.seed * 31 + 7);
    const cragAngle = rng() * Math.PI * 2;
    const isMesa = island.biome === 'limestone-fortress' || island.biome === 'coral-atoll';
    profile = {
      coastLobes: [
        { freq: 2, phase: rng() * Math.PI * 2, amp: 0.12 },
        { freq: 3, phase: rng() * Math.PI * 2, amp: 0.09 },
      ],
      baseReliefScale: 0.52,
      terraceStrength: isMesa ? 0.24 : 0.1,
      terraceHeight: 2.2,
      mountains: [
        {
          name: `${island.name} Sea-Crag`,
          x: Math.cos(cragAngle) * island.radius * 0.28,
          z: Math.sin(cragAngle) * island.radius * 0.28 - 2,
          radius: island.radius * 0.55,
          height: island.maxElevation * 0.95,
          sharpness: island.biome === 'craggy-outpost' || island.biome === 'volcanic-reef' ? 1.85 : 1.35,
          ridgeAngle: cragAngle + 0.6,
          ridgeStretch: 1.25,
        },
      ],
      plateaus: isMesa
        ? [
            {
              name: `${island.name} Shelf`,
              x: -Math.cos(cragAngle) * island.radius * 0.2,
              z: -Math.sin(cragAngle) * island.radius * 0.2,
              rx: island.radius * 0.36,
              rz: island.radius * 0.28,
              rotation: cragAngle,
              elevation: island.maxElevation * 0.52,
              cliffSharpness: 0.28,
            },
          ]
        : [],
      valleys: [],
      rivers: [],
    };
  }

  geologyCache.set(cacheKey, profile);
  return profile;
}

/**
 * Returns the organic warped coastline radius at polar angle `angle` (atan2(lz, lx)),
 * creating natural peninsulas, bays, and headlands while honoring the island's dock bay.
 */
export function getIslandCoastRadiusAtAngle(island: IslandData, angle: number): number {
  const geo = getIslandGeologyProfile(island);
  let mult = 1.0;
  for (const lobe of geo.coastLobes) {
    mult += Math.sin(angle * lobe.freq + lobe.phase) * lobe.amp;
  }
  // Keep dock approach bay cleanly positioned near dockOffset
  const dockAngle = Math.atan2(island.dockOffset.z, island.dockOffset.x);
  const dockDiff = Math.atan2(Math.sin(angle - dockAngle), Math.cos(angle - dockAngle));
  const dockCove = Math.exp(-(dockDiff * dockDiff) / 0.16);
  const dockDist = Math.hypot(island.dockOffset.x, island.dockOffset.z);
  const targetDockMult = clamp((dockDist + 4) / Math.max(1, island.radius), 0.86, 1.08);
  mult = mult * (1 - dockCove * 0.65) + targetDockMult * (dockCove * 0.65);

  return island.radius * clamp(mult, 0.78, 1.16);
}

/** Sample river proximity & channel mask at island-local (lx, lz) */
export function sampleIslandRiver(island: IslandData, lx: number, lz: number): RiverSampleResult {
  const geo = getIslandGeologyProfile(island);
  if (geo.rivers.length === 0) {
    return {
      inRiver: false,
      nearBank: false,
      distToCenter: Infinity,
      channelFactor: 0,
      bankFactor: 0,
      progress: 0,
      isLava: false,
      river: null,
    };
  }

  let bestDist = Infinity;
  let bestRiver: RiverSpec | null = null;
  let bestProgress = 0;

  for (const river of geo.rivers) {
    const pts = river.points;
    if (pts.length < 2) continue;
    let totalLen = 0;
    const segLens: number[] = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const l = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].z - pts[i].z);
      segLens.push(l);
      totalLen += l;
    }
    let accLen = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const seg = distToSegment2D(lx, lz, pts[i].x, pts[i].z, pts[i + 1].x, pts[i + 1].z);
      if (seg.dist < bestDist) {
        bestDist = seg.dist;
        bestRiver = river;
        bestProgress = totalLen > 0 ? (accLen + seg.t * segLens[i]) / totalLen : 0;
      }
      accLen += segLens[i];
    }
  }

  if (!bestRiver) {
    return {
      inRiver: false,
      nearBank: false,
      distToCenter: Infinity,
      channelFactor: 0,
      bankFactor: 0,
      progress: 0,
      isLava: false,
      river: null,
    };
  }

  // Slight organic meander widening toward the river delta/mouth
  const localWidth = bestRiver.width * (0.92 + bestProgress * 0.58);
  const halfW = localWidth * 0.5;
  const channelFactor = 1 - smoothstep(halfW * 0.42, halfW * 1.18, bestDist);
  const bankFactor = 1 - smoothstep(halfW * 0.9, halfW * 2.35, bestDist);

  return {
    inRiver: bestDist <= halfW * 1.05,
    nearBank: bestDist <= halfW * 2.35,
    distToCenter: bestDist,
    channelFactor,
    bankFactor,
    progress: bestProgress,
    isLava: Boolean(bestRiver.isLava),
    river: bestRiver,
  };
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
  const warp = (smoothNoise2D(lx * 0.045, lz * 0.045, island.seed + 19) - 0.5) * 14.0;
  const seamWidth = Math.max(8.5, island.radius * 0.14);
  const t = (signedDist + warp) / seamWidth + 0.5;
  const clamped = clamp(t, 0, 1);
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
 * Computes raw geological terrain height BEFORE river channel carving (used both by
 * getIslandLocalHeight and by river ribbon water-surface calculation).
 */
function getIslandHeightPreRiver(island: IslandData, lx: number, lz: number): number {
  const dist = Math.hypot(lx, lz);
  const maxOuter = island.radius * 1.24;
  if (dist >= maxOuter) {
    return -2.6;
  }

  const geo = getIslandGeologyProfile(island);
  const angle = Math.atan2(lz, lx);
  const coastR = getIslandCoastRadiusAtAngle(island, angle);

  // Subtle domain warp on radial coastline for rocky inlets & coves
  const warpNoise = (smoothNoise2D(lx * 0.032, lz * 0.032, island.seed + 11) - 0.5) * (island.radius * 0.09);
  const effectiveDist = Math.max(0, dist + warpNoise);
  const norm = effectiveDist / Math.max(1, coastR);
  if (norm >= 1.18) {
    return -2.6;
  }

  // 1. Base landmass shelf (gentler coastal foothills so mountains & plateaus dominate silhouette)
  const coastFalloff = Math.max(0, 1 - norm * norm);
  const inlandMask = 1 - smoothstep(0.72, 0.98, norm);
  const shelfBase = Math.pow(coastFalloff, 0.78) * (island.maxElevation * geo.baseReliefScale);

  // Multi-octave organic rolling hills + ridged geology detail
  const noiseFreq = 0.028 * (80 / Math.max(24, island.radius));
  const fbm = fbm2D(lx * noiseFreq, lz * noiseFreq, island.seed, 3) * 2 - 1;
  const ridgeDetail = ridgedNoise2D(lx * noiseFreq * 1.45, lz * noiseFreq * 1.45, island.seed + 71, 3);
  let height = shelfBase + (fbm * 3.4 + (ridgeDetail - 0.35) * 3.6) * Math.pow(coastFalloff, 0.65);

  // 2. Dramatic Ridged Mountain Peaks & Alpine Spires
  for (const m of geo.mountains) {
    const dx = lx - m.x;
    const dz = lz - m.z;
    let mDist: number;
    if (m.ridgeAngle !== undefined && m.ridgeStretch && m.ridgeStretch > 1) {
      const ca = Math.cos(m.ridgeAngle);
      const sa = Math.sin(m.ridgeAngle);
      const rx = (dx * ca + dz * sa) / m.ridgeStretch;
      const rz = -dx * sa + dz * ca;
      mDist = Math.hypot(rx, rz);
    } else {
      mDist = Math.hypot(dx, dz);
    }
    if (mDist < m.radius * 1.25) {
      const t = clamp(1 - mDist / (m.radius * 1.12), 0, 1);
      const cragNoise = ridgedNoise2D(lx * 0.055, lz * 0.055, island.seed + 137, 3);
      const peakContrib = Math.pow(t, m.sharpness) * m.height * (0.82 + cragNoise * 0.32);
      height = Math.max(height, shelfBase * 0.55 + peakContrib);
    }
  }

  // 3. Volcanic Caldera Cone & Sunken Crater Bowl (e.g. Cinderwake Reef)
  if (geo.caldera) {
    const cal = geo.caldera;
    const cdx = lx - cal.x;
    const cdz = lz - cal.z;
    const cDist = Math.hypot(cdx, cdz);
    const outerSpan = cal.rimRadius * 1.85;
    if (cDist < outerSpan) {
      const cAngle = Math.atan2(cdz, cdx);
      // Slight rocky irregularity along the caldera rim
      const rimWarp = 1 + (smoothNoise2D(cdx * 0.05, cdz * 0.05, island.seed + 211) - 0.5) * 0.16;
      const rNorm = cDist / (cal.rimRadius * rimWarp);
      let calderaH = 0;
      if (rNorm <= 1.0) {
        // Inside crater: dips smoothly from high rim down to sunken volcanic bowl
        const rimCurve = smoothstep(0.32, 0.96, rNorm);
        calderaH = cal.craterFloor + (cal.rimHeight - cal.craterFloor) * rimCurve;
      } else {
        // Outer volcanic cone flanks sweeping smoothly down
        const flankT = clamp(1 - (rNorm - 1.0) / 0.85, 0, 1);
        calderaH = Math.pow(flankT, 1.35) * cal.rimHeight;
      }
      // Optional lava breach notch on one side of the crater rim
      if (cal.breachAngle !== undefined) {
        const diff = Math.atan2(Math.sin(cAngle - cal.breachAngle), Math.cos(cAngle - cal.breachAngle));
        const breachMask =
          Math.exp(-(diff * diff) / 0.12) *
          smoothstep(0.45, 0.95, rNorm) *
          (1 - smoothstep(0.95, 1.5, rNorm));
        calderaH -= breachMask * 14.0;
      }
      const ridgeRough = (ridgedNoise2D(lx * 0.06, lz * 0.06, island.seed + 229, 2) - 0.35) * 3.8;
      height = Math.max(height, calderaH + ridgeRough * (1 - smoothstep(0.5, 1.85, rNorm)));
    }
  }

  // 4. Flat-Topped Stepped Mesas & Plateaus with Crisp Cliff Escarpments
  for (const p of geo.plateaus) {
    const dx = lx - p.x;
    const dz = lz - p.z;
    const ca = Math.cos(p.rotation);
    const sa = Math.sin(p.rotation);
    const rx = (dx * ca + dz * sa) / Math.max(1, p.rx);
    const rz = (-dx * sa + dz * ca) / Math.max(1, p.rz);
    const pDist = Math.hypot(rx, rz);
    // Subtle organic scalloped cliff rim
    const rimRipple = (smoothNoise2D(lx * 0.065, lz * 0.065, island.seed + 307) - 0.5) * 0.14;
    const effDist = pDist + rimRipple;
    if (effDist < 1.35) {
      const topMask = 1 - smoothstep(1.0 - p.cliffSharpness, 1.0 + p.cliffSharpness * 1.25, effDist);
      const subtleTopUndulation = (smoothNoise2D(lx * 0.07, lz * 0.07, island.seed + 331) - 0.5) * 0.65;
      const plateauTarget = p.elevation + subtleTopUndulation;
      // Blend strongly toward flat tabletop elevation while preserving taller adjacent mountain flanks
      if (height < plateauTarget + 4.5) {
        height = height * (1 - topMask) + plateauTarget * topMask;
      }
    }
  }

  // 5. Sedimentary Rock Terracing / Strata Steps (gives cliffs dramatic layered geology!)
  if (geo.terraceStrength > 0 && height > 2.8) {
    const stepH = Math.max(2.0, geo.terraceHeight);
    const tier = Math.floor(height / stepH);
    const frac = (height - tier * stepH) / stepH;
    // Smooth terrace curve: flattens mid-step, steepens risers
    const steppedFrac = frac < 0.55 ? frac * 0.45 : 0.2475 + ((frac - 0.55) / 0.45) * 0.7525;
    const terraced = (tier + steppedFrac) * stepH;
    height = height * (1 - geo.terraceStrength) + terraced * geo.terraceStrength;
  }

  // 6. Carved Deep Valleys, Canyons & Geothermal Rifts
  for (const v of geo.valleys) {
    const seg = distToSegment2D(lx, lz, v.x1, v.z1, v.x2, v.z2);
    if (seg.dist < v.width * 1.45) {
      const vMask = 1 - smoothstep(v.width * 0.16, v.width * 1.35, seg.dist);
      // Carve U-shaped valley floor while keeping it safely above ocean floor inland
      const carved = Math.max(1.6, height - v.depth * vMask);
      height = height * (1 - vMask * 0.85) + carved * (vMask * 0.85);
    }
  }

  // 7. Interior Coral Atoll Lagoon Basin (carves below sea level inside the island ring)
  if (geo.lagoon) {
    const lag = geo.lagoon;
    const dx = lx - lag.x;
    const dz = lz - lag.z;
    const ca = Math.cos(lag.rotation);
    const sa = Math.sin(lag.rotation);
    const rx = (dx * ca + dz * sa) / Math.max(1, lag.rx);
    const rz = (-dx * sa + dz * ca) / Math.max(1, lag.rz);
    const lDist = Math.hypot(rx, rz);
    if (lDist < 1.35) {
      const lagMask = 1 - smoothstep(0.62, 1.25, lDist);
      height = height * (1 - lagMask) + lag.depth * lagMask;
    }
  }

  // 8. Coastal Beach Shelf & Headland Drop-Off to Sea Floor
  height *= 0.2 + 0.8 * inlandMask;
  if (norm > 0.78) {
    const beachBlend = smoothstep(0.78, 1.08, norm);
    height = height * (1 - beachBlend) + -2.2 * beachBlend;
  }

  // 9. Gameplay Grounding Pads (guarantee dry harbor, clear landing zone, build zone, and flat building footings)
  const landDist = Math.hypot(lx - island.landingZoneOffset.x, lz - island.landingZoneOffset.z);
  if (landDist < 13.5) {
    const smoothT = 1 - smoothstep(4.0, 13.5, landDist);
    height = height * (1 - smoothT) + 1.45 * smoothT;
  }

  if (island.hasBuildZone && island.buildZoneOffset) {
    const bDist = Math.hypot(lx - island.buildZoneOffset.x, lz - island.buildZoneOffset.z);
    const padR = island.buildZoneOffset.radius + 3.5;
    if (bDist < padR) {
      const smoothT = 1 - smoothstep(island.buildZoneOffset.radius * 0.55, padR, bDist);
      // Match surrounding plateau elevation if the build zone sits atop a mesa!
      const padBase = Math.max(2.2, Math.min(12.0, height));
      const padTarget = island.id === 'windward-cay' ? 11.2 : island.id === 'saltspire-outpost' ? 6.5 : padBase;
      height = height * (1 - smoothT) + padTarget * smoothT;
    }
  }

  const dockApproachX = island.dockOffset.x * 0.82;
  const dockApproachZ = island.dockOffset.z * 0.82;
  const dockDist = Math.hypot(lx - dockApproachX, lz - dockApproachZ);
  if (dockDist < 10.5) {
    const t = 1 - smoothstep(2.5, 10.5, dockDist);
    height = height * (1 - t * 0.78) + 0.95 * (t * 0.78);
  }

  return Number.isFinite(height) ? height : -2.2;
}

/**
 * Deterministic terrain height for a single island in local coordinates (lx, lz).
 * Composes warped coastlines, ridged mountains, flat-topped plateaus, carved valleys,
 * volcanic calderas, coral lagoons, and carved river channels.
 */
export function getIslandLocalHeight(island: IslandData, lx: number, lz: number): number {
  let height = getIslandHeightPreRiver(island, lx, lz);
  if (height <= -2.3) return height;

  // Carve winding riverbeds & waterfall canyons cleanly into the terrain mesh
  const riverSample = sampleIslandRiver(island, lx, lz);
  if (riverSample.river && riverSample.bankFactor > 0.01) {
    const bedDrop = riverSample.river.depth * riverSample.channelFactor + 0.65 * riverSample.bankFactor;
    // Don't carve below deep seafloor at the coastal mouth
    const targetBed = Math.max(-1.65, height - bedDrop);
    // Keep harbor landing zone dry even if nearby
    const landDist = Math.hypot(lx - island.landingZoneOffset.x, lz - island.landingZoneOffset.z);
    const landProtect = smoothstep(7.5, 13.5, landDist);
    height = height * (1 - landProtect) + targetBed * landProtect;
  }

  return Number.isFinite(height) ? height : -2.2;
}

/** Fast local slope magnitude on a single island (rise / run) */
export function getIslandLocalSlope(island: IslandData, lx: number, lz: number): number {
  const eps = 1.1;
  const hL = getIslandLocalHeight(island, lx - eps, lz);
  const hR = getIslandLocalHeight(island, lx + eps, lz);
  const hD = getIslandLocalHeight(island, lx, lz - eps);
  const hU = getIslandLocalHeight(island, lx, lz + eps);
  return Math.hypot((hR - hL) / (2 * eps), (hU - hD) / (2 * eps));
}

/**
 * Generates smooth 3D river ribbon samples (monotonically descending water surface from
 * highland spring / caldera down to sea level), waterfall cascade flags, spring tarn pool,
 * and scenic timber footbridge placement for an island.
 */
export function getIslandRiverGeometries(island: IslandData): IslandRiverGeometryData[] {
  const geo = getIslandGeologyProfile(island);
  if (geo.rivers.length === 0) return [];

  const results: IslandRiverGeometryData[] = [];

  for (const river of geo.rivers) {
    const pts = river.points;
    if (pts.length < 2) continue;

    // Resample polyline smoothly using Catmull-Rom interpolation (28 steps)
    const steps = 28;
    const rawPts: Array<{ x: number; z: number; progress: number }> = [];
    for (let s = 0; s <= steps; s++) {
      const u = s / steps;
      const scaled = u * (pts.length - 1);
      const idx = Math.min(pts.length - 2, Math.floor(scaled));
      const localT = scaled - idx;
      const p0 = pts[Math.max(0, idx - 1)];
      const p1 = pts[idx];
      const p2 = pts[idx + 1];
      const p3 = pts[Math.min(pts.length - 1, idx + 2)];

      const t2 = localT * localT;
      const t3 = t2 * localT;
      const x =
        0.5 *
        (2 * p1.x +
          (-p0.x + p2.x) * localT +
          (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
          (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3);
      const z =
        0.5 *
        (2 * p1.z +
          (-p0.z + p2.z) * localT +
          (2 * p0.z - 5 * p1.z + 4 * p2.z - p3.z) * t2 +
          (-p0.z + 3 * p1.z - 3 * p2.z + p3.z) * t3);
      rawPts.push({ x, z, progress: u });
    }

    // Compute terrain heights along river centerline and enforce monotonic downhill flow
    // Smoothly taper estuary below sea level where the river meets the coastline so no plank juts into the sea
    const bedHeights = rawPts.map((p) => getIslandLocalHeight(island, p.x, p.z));
    const bankHeights = rawPts.map((p) => getIslandHeightPreRiver(island, p.x, p.z));
    const waterHeights: number[] = [];

    for (let i = 0; i < rawPts.length; i++) {
      const bankH = bankHeights[i];
      let targetWater: number;
      if (bankH <= 0.15) {
        // Estuary reaches sea level and submerges smoothly beneath the ocean plane
        targetWater = -0.22;
      } else {
        const raisedWater = bedHeights[i] + river.depth * 0.72;
        const maxInsideBanks = Math.max(0.18, bankH - 0.14);
        targetWater = Math.max(0.16, Math.min(raisedWater, maxInsideBanks));
      }
      if (i === 0) {
        waterHeights.push(targetWater);
      } else {
        // Rivers always flow downhill toward the ocean (never climb back up!)
        waterHeights.push(Math.min(waterHeights[i - 1], targetWater));
      }
    }

    const samples: RiverRibbonSample[] = rawPts.map((p, i) => {
      const prev = rawPts[Math.max(0, i - 1)];
      const next = rawPts[Math.min(rawPts.length - 1, i + 1)];
      const tx = next.x - prev.x;
      const tz = next.z - prev.z;
      const tLen = Math.max(1e-4, Math.hypot(tx, tz));
      const drop = i > 0 ? waterHeights[i - 1] - waterHeights[i] : 0;
      const segDist = i > 0 ? Math.hypot(p.x - rawPts[i - 1].x, p.z - rawPts[i - 1].z) : 1;
      const slope = drop / Math.max(0.5, segDist);
      const width = river.width * (0.92 + p.progress * 0.52);
      return {
        x: p.x,
        z: p.z,
        waterY: waterHeights[i],
        bedY: bedHeights[i],
        width,
        tangentX: tx / tLen,
        tangentZ: tz / tLen,
        isWaterfall: slope > 0.22 && waterHeights[i] > 0.45,
        isLava: Boolean(river.isLava),
        progress: p.progress,
      };
    });

    const first = samples[0];
    const springPool =
      river.hasSpringPool && first && first.waterY > 1.0
        ? {
            x: first.x,
            z: first.z,
            y: first.waterY + 0.05,
            radius: river.width * 1.25,
          }
        : undefined;

    let bridge: IslandRiverGeometryData['bridge'];
    if (river.bridgeAtProgress !== undefined) {
      const bIdx = clamp(Math.round(river.bridgeAtProgress * (samples.length - 1)), 2, samples.length - 3);
      const bs = samples[bIdx];
      if (bs && bs.waterY > 0.25) {
        bridge = {
          x: bs.x,
          z: bs.z,
          y: Math.max(bs.waterY + 0.72, getIslandHeightPreRiver(island, bs.x, bs.z) - 0.15),
          rotY: Math.atan2(bs.tangentX, bs.tangentZ) + Math.PI / 2,
          span: bs.width + 4.4,
        };
      }
    }

    results.push({
      id: river.id,
      name: river.name,
      isLava: Boolean(river.isLava),
      samples,
      springPool,
      bridge,
    });
  }

  return results;
}

/** Query world terrain height across all islands */
export function getWorldTerrainHeight(
  islands: IslandData[],
  wx: number,
  wz: number,
): { height: number; island: IslandData | null } {
  let maxH = -2.6;
  let found: IslandData | null = null;

  for (const island of islands) {
    const lx = wx - island.travelPosition.x;
    const lz = wz - island.travelPosition.z;
    const distSq = lx * lx + lz * lz;
    const maxR = island.radius * 1.24;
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
 * Deterministically generate tree, boulder, cliff outcrop, and split-season seam transforms,
 * keeping docks, landing zones, buildings, landmarks, resources, build zones, rivers,
 * and lagoons cleanly clear while dressing cliffs and plateaus naturally.
 */
export function generateIslandPropPlacements(island: IslandData): {
  trees: ProceduralPropTransform[];
  rocks: ProceduralPropTransform[];
  cliffOutcrops: ProceduralPropTransform[];
  seamMarkers: ProceduralPropTransform[];
} {
  const rng = createSeededRng(island.seed * 17 + 91);
  const trees: ProceduralPropTransform[] = [];
  const rocks: ProceduralPropTransform[] = [];
  const cliffOutcrops: ProceduralPropTransform[] = [];
  const seamMarkers: ProceduralPropTransform[] = [];

  const clearancePoints: Array<{ x: number; z: number; r: number }> = [
    { x: island.landingZoneOffset.x, z: island.landingZoneOffset.z, r: 10.0 },
    { x: island.dockOffset.x, z: island.dockOffset.z, r: 9.0 },
  ];

  if (island.hasBuildZone && island.buildZoneOffset) {
    clearancePoints.push({
      x: island.buildZoneOffset.x,
      z: island.buildZoneOffset.z,
      r: island.buildZoneOffset.radius + 3.0,
    });
  }
  if (island.craftingOffset) clearancePoints.push({ ...island.craftingOffset, r: 4.8 });
  if (island.cookingOffset) clearancePoints.push({ ...island.cookingOffset, r: 4.8 });
  if (island.recruitOffset) clearancePoints.push({ ...island.recruitOffset, r: 4.8 });
  if (island.enemySpawnOffset) clearancePoints.push({ ...island.enemySpawnOffset, r: 14.0 });

  for (const lm of island.landmarks) clearancePoints.push({ x: lm.offsetX, z: lm.offsetZ, r: 8.5 });
  for (const b of island.buildings) clearancePoints.push({ x: b.offsetX, z: b.offsetZ, r: 6.8 });
  for (const res of island.resources) clearancePoints.push({ x: res.offsetX, z: res.offsetZ, r: 3.8 });
  for (const ch of island.chests) clearancePoints.push({ x: ch.offsetX, z: ch.offsetZ, r: 3.8 });

  const isClear = (lx: number, lz: number, minPad: number) => {
    for (const p of clearancePoints) {
      if (Math.hypot(lx - p.x, lz - p.z) < p.r + minPad) return false;
    }
    return true;
  };

  // Seeded trees in valleys, foothills, and plateau groves (never inside rivers or sheer cliffs!)
  const targetTrees = island.radius < 26 ? 11 : island.radius >= 95 ? 78 : island.radius >= 70 ? 58 : 34;
  let attempts = 0;
  while (trees.length < targetTrees && attempts < 760) {
    attempts++;
    const angle = rng() * Math.PI * 2;
    const coastR = getIslandCoastRadiusAtAngle(island, angle);
    const rad = Math.sqrt(rng()) * (coastR * 0.88);
    const lx = Math.cos(angle) * rad;
    const lz = Math.sin(angle) * rad;
    const y = getIslandLocalHeight(island, lx, lz);
    // Stay above waterline and below barren alpine snow/volcanic peaks
    if (y < 0.85 || y > island.maxElevation * 0.72) continue;
    const river = sampleIslandRiver(island, lx, lz);
    if (river.inRiver) continue;
    const slope = getIslandLocalSlope(island, lx, lz);
    if (slope > 0.68) continue;
    if (!isClear(lx, lz, island.radius < 26 ? 1.0 : 1.6)) continue;
    const minSpacing = island.radius < 26 ? 2.8 : 5.4;
    if (trees.some((t) => Math.hypot(t.x - lx, t.z - lz) < minSpacing)) continue;
    trees.push({
      x: lx,
      y: y - 0.12,
      z: lz,
      rotY: rng() * Math.PI * 2,
      scale: (island.radius < 26 ? 0.78 : 0.96) + rng() * 0.52,
      tint: (rng() - 0.5) * 0.18,
      season: getIslandSeasonAt(island, lx, lz),
    });
  }

  // Seeded coastal, riverbank & ridge boulders
  const targetRocks = island.radius < 26 ? 10 : island.radius >= 95 ? 58 : island.radius >= 70 ? 44 : 24;
  attempts = 0;
  while (rocks.length < targetRocks && attempts < 560) {
    attempts++;
    const angle = rng() * Math.PI * 2;
    const coastR = getIslandCoastRadiusAtAngle(island, angle);
    const rad = Math.sqrt(rng()) * (coastR * 0.95);
    const lx = Math.cos(angle) * rad;
    const lz = Math.sin(angle) * rad;
    const y = getIslandLocalHeight(island, lx, lz);
    if (y < 0.1) continue;
    const river = sampleIslandRiver(island, lx, lz);
    if (river.inRiver && river.channelFactor > 0.65) continue;
    if (!isClear(lx, lz, 1.2)) continue;
    rocks.push({
      x: lx,
      y: y - 0.18,
      z: lz,
      rotY: rng() * Math.PI * 2,
      scale: (island.radius < 26 ? 0.7 : 0.92) + rng() * 1.05,
      tint: (rng() - 0.5) * 0.16,
      season: getIslandSeasonAt(island, lx, lz),
    });
  }

  // Dramatic geological cliff buttresses & craggy outcrops along steep escarpments and mountain shoulders
  const targetOutcrops = island.radius < 26 ? 5 : island.radius >= 95 ? 32 : 22;
  attempts = 0;
  while (cliffOutcrops.length < targetOutcrops && attempts < 720) {
    attempts++;
    const angle = rng() * Math.PI * 2;
    const coastR = getIslandCoastRadiusAtAngle(island, angle);
    const rad = (0.2 + rng() * 0.72) * coastR;
    const lx = Math.cos(angle) * rad;
    const lz = Math.sin(angle) * rad;
    const y = getIslandLocalHeight(island, lx, lz);
    if (y < 2.6) continue;
    const slope = getIslandLocalSlope(island, lx, lz);
    // Only dress genuinely steep cliff walls, plateau rims, and high mountain ridges (never flat meadows!)
    if (slope < 0.48 && y < island.maxElevation * 0.58) continue;
    const river = sampleIslandRiver(island, lx, lz);
    if (river.inRiver) continue;
    if (!isClear(lx, lz, 2.6)) continue;
    if (cliffOutcrops.some((c) => Math.hypot(c.x - lx, c.z - lz) < 7.2)) continue;
    cliffOutcrops.push({
      x: lx,
      y: y - 0.55,
      z: lz,
      rotY: rng() * Math.PI * 2,
      scale: (island.radius < 26 ? 0.85 : 1.4) + rng() * 1.15,
      tint: (rng() - 0.5) * 0.14,
      season: getIslandSeasonAt(island, lx, lz),
    });
  }

  // Split-season crystalline / thermal seam markers along the micro-climate divide
  if (island.seasonProfile?.mode === 'split' && island.seasonProfile.secondarySeason) {
    const axis = island.seasonProfile.splitAxisAngle ?? 0;
    const dirX = Math.cos(axis);
    const dirZ = Math.sin(axis);
    const seamStep = island.radius < 26 ? 6.5 : 15.5;
    for (let s = -island.radius * 0.68; s <= island.radius * 0.68; s += seamStep) {
      const lx = dirX * s + (rng() - 0.5) * 4.5;
      const lz = dirZ * s + (rng() - 0.5) * 4.5;
      const y = getIslandLocalHeight(island, lx, lz);
      if (y < 0.85 || !isClear(lx, lz, 1.4)) continue;
      if (sampleIslandRiver(island, lx, lz).inRiver) continue;
      seamMarkers.push({
        x: lx,
        y: y - 0.1,
        z: lz,
        rotY: rng() * Math.PI * 2,
        scale: 1.05 + rng() * 0.6,
        tint: (rng() - 0.5) * 0.1,
        season:
          seamMarkers.length % 2 === 0
            ? island.seasonProfile.primarySeason
            : island.seasonProfile.secondarySeason,
      });
    }
  }

  return { trees, rocks, cliffOutcrops, seamMarkers };
}

/** Playable Suncrest Sea world bounds covering the expanded geological archipelago, tiny islets, and Saga II preview */
export const SUNCREST_WORLD_BOUNDS = {
  minX: -640,
  maxX: 860,
  minZ: -880,
  maxZ: 340,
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
        radius: 15,
        season: 'spring',
        stealthRisk: 'low',
        temptationTags: ['gold'],
        description: 'A windswept blossom sea-stack halfway between Windward Cay and Saltspire Outpost.',
      },
    ],
    dangerLevel: 1,
    factionControl: 'neutral',
    controllingFactionId: 'island-civilians',
    reputation: 0,
    taxRate: 0,
    seed: 7101,
    radius: 18,
    maxElevation: 8.4,
    travelPosition: { x: 215, y: 0, z: -115 },
    dockOffset: { x: -14, z: 9, yaw: -0.95 },
    landingZoneOffset: { x: -7, z: 6 },
    description: 'A rocky sandy sea-stack dotted with wind-bent palms between Windward Cay and Saltspire.',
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
        description: 'A terraced golden palm sandbar nestled along the trade route between Windward Cay and Coralhaven.',
      },
    ],
    dangerLevel: 1,
    factionControl: 'neutral',
    controllingFactionId: 'free-merchants',
    reputation: 0,
    taxRate: 0,
    seed: 7202,
    radius: 19,
    maxElevation: 6.8,
    travelPosition: { x: -212, y: 0, z: -120 },
    dockOffset: { x: 15, z: 9, yaw: 0.95 },
    landingZoneOffset: { x: 8, z: 5 },
    description: 'A sun-bleached coral sandbar with a limestone shelf and swaying palms between Windward and Coralhaven.',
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
        radius: 18,
        season: 'autumn',
        stealthRisk: 'low',
        temptationTags: ['lore', 'gold'],
        description: 'A central crossroads crag where free captains leave signal lanterns for passing crews.',
      },
    ],
    dangerLevel: 2,
    factionControl: 'neutral',
    controllingFactionId: 'island-civilians',
    reputation: 0,
    taxRate: 0,
    seed: 7303,
    radius: 22,
    maxElevation: 9.8,
    travelPosition: { x: 10, y: 0, z: -315 },
    dockOffset: { x: 0, z: 20, yaw: 0 },
    landingZoneOffset: { x: 0, z: 12 },
    description: 'A steep amber-leafed crossroads crag sitting at the very heart of the Suncrest Sea channels.',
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
        radius: 15,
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
    radius: 18,
    maxElevation: 10.6,
    travelPosition: { x: 398, y: 0, z: -460 },
    dockOffset: { x: -15, z: 8, yaw: -1.0 },
    landingZoneOffset: { x: -8, z: 5 },
    description: 'A sharp winter basalt sea-stack dusted in sea-rime between Saltspire Outpost and Bastion Shoal.',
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
        radius: 16,
        season: 'summer',
        stealthRisk: 'medium',
        temptationTags: ['relic', 'gold'],
        description: 'A jagged cinder-stone reeflet marking the passage from Coralhaven toward Cinderwake Reef.',
      },
    ],
    dangerLevel: 2,
    factionControl: 'neutral',
    controllingFactionId: 'crimson-wake',
    reputation: 0,
    taxRate: 0,
    seed: 7505,
    radius: 19,
    maxElevation: 9.4,
    travelPosition: { x: -375, y: 0, z: -455 },
    dockOffset: { x: 15, z: 9, yaw: 0.9 },
    landingZoneOffset: { x: 8, z: 5 },
    description: 'A dark jagged volcanic reeflet with glowing ember pebbles between Coralhaven Atoll and Cinderwake Reef.',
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
        radius: 17,
        season: 'winter',
        stealthRisk: 'medium',
        temptationTags: ['contraband', 'gold'],
        description: 'A stepped limestone mesa shoal in the northern channel where free crews cache supplies between Cinderwake and Bastion.',
      },
    ],
    dangerLevel: 3,
    factionControl: 'neutral',
    controllingFactionId: 'island-civilians',
    reputation: 0,
    taxRate: 0,
    seed: 7606,
    radius: 21,
    maxElevation: 9.6,
    travelPosition: { x: 22, y: 0, z: -645 },
    dockOffset: { x: 0, z: 19, yaw: 0 },
    landingZoneOffset: { x: 0, z: 11 },
    description: 'A secluded stepped-limestone cay in the broad northern channel between Cinderwake Reef and Bastion Shoal.',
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
