/**
 * ============================================================================
 * ARENA POWER-UP 3D AURA & PARTICLE KINEMATICS (PURE / DETERMINISTIC)
 * ============================================================================
 * Pure visual configuration & zero-allocation 3D particle orbit math for
 * Super Smash Bros.-style Arena Power-Ups:
 *  - Health (`sea-meat`): Emerald Vitality Green glow + rising healing motes
 *  - Attack Buff (`haki-surge`): Blazing Crimson-Orange glow + flame vortex sparks
 *  - Speed Boost (`gale-boots`): Electric Aero Cyan glow + wind cyclone slipstream
 *  - Defense (`iron-aegis`): Royal Amethyst Violet glow + geometric barrier orbit
 *  - Smash Core (`smash-core`): Radiant Solar Gold glow + super-nova star sparks
 */

import type { ArenaPowerUpKind } from './arenaMechanics';

export type PowerUpCategory = 'health' | 'attack' | 'speed' | 'defense';

export type AuraParticlePattern =
  | 'rising-heal'
  | 'flame-vortex'
  | 'wind-cyclone'
  | 'shield-orbit'
  | 'smash-nova';

export type AuraSpriteShape = 'heal-cross' | 'sparkle' | 'soft-glow';

export interface PowerUpAuraProfile {
  kind: ArenaPowerUpKind;
  category: PowerUpCategory;
  categoryLabel: string;
  /** Primary saturated glow color (hex) */
  primaryHex: string;
  /** Secondary mid-tone aura color (hex) */
  secondaryHex: string;
  /** Bright inner core / highlight color (hex) */
  coreHex: string;
  /** Point light intensity peak */
  lightIntensity: number;
  /** Point light falloff radius in meters */
  lightDistance: number;
  /** Aura Fresnel shell radius around the emblem */
  fresnelRadius: number;
  /** Base opacity of the Fresnel aura shell */
  fresnelOpacity: number;
  /** Height of the vertical energy beacon pillar */
  pillarHeight: number;
  /** Particle animation pattern */
  particlePattern: AuraParticlePattern;
  /** Procedural particle sprite shape */
  spriteShape: AuraSpriteShape;
  /** Number of 3D floating aura particles in the Points cloud */
  particleCount: number;
  /** Base point size for particles */
  particleSize: number;
  /** Number of orbiting 3D geometric micro-motes */
  orbiterCount: number;
  /** Pulse frequency (rad/s) for glow breathing */
  pulseSpeed: number;
}

export const POWERUP_AURA_PROFILES: Record<ArenaPowerUpKind, PowerUpAuraProfile> = {
  'sea-meat': {
    kind: 'sea-meat',
    category: 'health',
    categoryLabel: 'HEALTH',
    primaryHex: '#22c55e',
    secondaryHex: '#4ade80',
    coreHex: '#dcfce7',
    lightIntensity: 3.4,
    lightDistance: 6.2,
    fresnelRadius: 0.92,
    fresnelOpacity: 0.62,
    pillarHeight: 3.6,
    particlePattern: 'rising-heal',
    spriteShape: 'heal-cross',
    particleCount: 30,
    particleSize: 0.34,
    orbiterCount: 6,
    pulseSpeed: 2.6,
  },
  'haki-surge': {
    kind: 'haki-surge',
    category: 'attack',
    categoryLabel: 'ATTACK BUFF',
    primaryHex: '#ff3b1f',
    secondaryHex: '#ff8c1a',
    coreHex: '#fef08a',
    lightIntensity: 4.0,
    lightDistance: 6.6,
    fresnelRadius: 0.96,
    fresnelOpacity: 0.72,
    pillarHeight: 4.1,
    particlePattern: 'flame-vortex',
    spriteShape: 'sparkle',
    particleCount: 36,
    particleSize: 0.32,
    orbiterCount: 7,
    pulseSpeed: 4.2,
  },
  'gale-boots': {
    kind: 'gale-boots',
    category: 'speed',
    categoryLabel: 'SPEED BOOST',
    primaryHex: '#06b6d4',
    secondaryHex: '#38bdf8',
    coreHex: '#e0f2fe',
    lightIntensity: 3.6,
    lightDistance: 6.4,
    fresnelRadius: 0.94,
    fresnelOpacity: 0.66,
    pillarHeight: 3.9,
    particlePattern: 'wind-cyclone',
    spriteShape: 'sparkle',
    particleCount: 34,
    particleSize: 0.3,
    orbiterCount: 7,
    pulseSpeed: 5.1,
  },
  'iron-aegis': {
    kind: 'iron-aegis',
    category: 'defense',
    categoryLabel: 'DEFENSE',
    primaryHex: '#a855f7',
    secondaryHex: '#c084fc',
    coreHex: '#f3e8ff',
    lightIntensity: 3.4,
    lightDistance: 6.0,
    fresnelRadius: 0.96,
    fresnelOpacity: 0.65,
    pillarHeight: 3.5,
    particlePattern: 'shield-orbit',
    spriteShape: 'soft-glow',
    particleCount: 28,
    particleSize: 0.3,
    orbiterCount: 6,
    pulseSpeed: 2.3,
  },
  'smash-core': {
    kind: 'smash-core',
    category: 'attack',
    categoryLabel: 'SMASH SURGE',
    primaryHex: '#facc15',
    secondaryHex: '#fb923c',
    coreHex: '#ffffff',
    lightIntensity: 4.4,
    lightDistance: 7.0,
    fresnelRadius: 1.04,
    fresnelOpacity: 0.76,
    pillarHeight: 4.5,
    particlePattern: 'smash-nova',
    spriteShape: 'sparkle',
    particleCount: 40,
    particleSize: 0.36,
    orbiterCount: 8,
    pulseSpeed: 4.8,
  },
};

export function getPowerUpAuraProfile(kind: ArenaPowerUpKind): PowerUpAuraProfile {
  return POWERUP_AURA_PROFILES[kind];
}

export interface AuraParticleSeed {
  /** Initial azimuth angle (rad) */
  angle: number;
  /** Radial band factor [0..1] */
  radiusFactor: number;
  /** Normalized cycle phase [0..1] */
  phase: number;
  /** Speed multiplier [0.7..1.45] */
  speed: number;
  /** Inclination / tilt angle (rad) for spherical/orbital patterns */
  tilt: number;
  /** Color blend factor [0..1] between primary -> secondary -> core */
  colorMix: number;
}

/** Deterministic mulberry32 PRNG for reproducible particle layouts */
function createSeededRng(seed: number): () => number {
  let state = (seed >>> 0) || 1;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Generate deterministic 3D aura particle seeds for a pickup */
export function generateAuraParticleSeeds(
  count: number,
  seedNumber = 1337,
): AuraParticleSeed[] {
  const rng = createSeededRng(seedNumber);
  const seeds: AuraParticleSeed[] = [];
  for (let i = 0; i < count; i++) {
    const goldenAngle = i * 2.399963229728653;
    seeds.push({
      angle: (goldenAngle + rng() * 0.45) % (Math.PI * 2),
      radiusFactor: 0.25 + rng() * 0.75,
      phase: (i / Math.max(1, count) + rng() * 0.15) % 1,
      speed: 0.75 + rng() * 0.65,
      tilt: (rng() - 0.5) * Math.PI * 0.85,
      colorMix: rng(),
    });
  }
  return seeds;
}

export interface Vec3Mutable {
  x: number;
  y: number;
  z: number;
}

/**
 * Evaluate a single 3D aura particle's local position at `time` (seconds).
 * Writes directly into `out` for zero-allocation per-frame updates.
 * Returns normalized brightness/fade [0..1] for smooth lifecycle transitions.
 */
export function evaluateAuraParticlePosition(
  seed: AuraParticleSeed,
  pattern: AuraParticlePattern,
  time: number,
  out: Vec3Mutable,
): number {
  const cycle = (seed.phase + time * 0.34 * seed.speed) % 1;
  // Smooth fade-in at spawn and fade-out at top/end of lifecycle
  const envelope = Math.sin(cycle * Math.PI);

  switch (pattern) {
    case 'rising-heal': {
      // Buoyant emerald healing motes floating upward in a gentle widening chalice
      const r = 0.42 + seed.radiusFactor * 0.72 + Math.sin(time * 1.9 + seed.angle) * 0.08;
      const theta = seed.angle + time * 0.75 * seed.speed + cycle * 1.1;
      out.x = Math.cos(theta) * r;
      out.z = Math.sin(theta) * r;
      out.y = 0.22 + cycle * 2.75;
      return 0.35 + envelope * 0.65;
    }

    case 'flame-vortex': {
      // Aggressive blazing red-orange ember spiral tightening then flaring upward
      const taper = 1.05 - Math.abs(cycle - 0.42) * 0.65;
      const r = (0.36 + seed.radiusFactor * 0.76) * Math.max(0.45, taper);
      const theta = seed.angle + time * 2.4 * seed.speed + cycle * 4.2;
      const flicker = Math.sin(time * 9.0 + seed.angle * 3.0) * 0.06;
      out.x = Math.cos(theta) * (r + flicker);
      out.z = Math.sin(theta) * (r + flicker);
      out.y = 0.18 + cycle * 3.15;
      return 0.4 + envelope * 0.6;
    }

    case 'wind-cyclone': {
      // Rapid aero-cyan slipstream ribbons sweeping briskly in wide horizontal cyclone bands
      const r = 0.55 + seed.radiusFactor * 0.85 + Math.sin(cycle * Math.PI) * 0.22;
      const theta = seed.angle + time * 3.8 * seed.speed;
      const waveY = Math.sin(theta * 2.0 + seed.phase * Math.PI * 2) * 0.22;
      out.x = Math.cos(theta) * r;
      out.z = Math.sin(theta) * r;
      out.y = 0.35 + cycle * 2.55 + waveY;
      return 0.42 + envelope * 0.58;
    }

    case 'shield-orbit': {
      // Steady arcane violet particles orbiting on tilted geometric bastion shells
      const orbitR = 0.72 + seed.radiusFactor * 0.44;
      const theta = seed.angle + time * 1.35 * seed.speed * (seed.colorMix > 0.5 ? 1 : -1);
      const cosT = Math.cos(seed.tilt);
      const sinT = Math.sin(seed.tilt);
      const bx = Math.cos(theta) * orbitR;
      const by = Math.sin(theta) * orbitR * sinT;
      const bz = Math.sin(theta) * orbitR * cosT;
      out.x = bx;
      out.y = 1.25 + by + Math.sin(time * 2.0 + seed.angle) * 0.12;
      out.z = bz;
      return 0.55 + 0.45 * Math.sin(time * 3.2 + seed.angle);
    }

    case 'smash-nova': {
      // Iconic Smash Ball multi-axis golden-white starburst orbit + upward burst sparks
      const isBurst = seed.colorMix > 0.55;
      if (isBurst) {
        const r = 0.28 + cycle * 1.15 * (0.65 + seed.radiusFactor * 0.5);
        const theta = seed.angle + time * 2.8 * seed.speed;
        out.x = Math.cos(theta) * r;
        out.z = Math.sin(theta) * r;
        out.y = 0.3 + cycle * 3.25;
        return 0.35 + envelope * 0.65;
      } else {
        const orbitR = 0.78 + seed.radiusFactor * 0.48;
        const theta = seed.angle + time * 2.3 * seed.speed;
        out.x = Math.cos(theta) * orbitR;
        out.y = 1.25 + Math.sin(theta * 1.5 + seed.tilt) * orbitR * 0.78;
        out.z = Math.sin(theta) * orbitR * Math.cos(seed.tilt * 0.65);
        return 0.6 + 0.4 * Math.sin(time * 5.0 + seed.angle);
      }
    }
  }
}

/**
 * Parse a 6-digit `#rrggbb` hex color into linear-friendly RGB floats [0..1].
 * Pure helper usable in both Three.js scene setup and Node unit tests.
 */
export function parseHexRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return {
    r: ((n >> 16) & 255) / 255,
    g: ((n >> 8) & 255) / 255,
    b: (n & 255) / 255,
  };
}

/** Euclidean RGB color separation [0..1.732] for verifying distinct color-coded glows */
export function computeHexColorDistance(hexA: string, hexB: string): number {
  const a = parseHexRgb(hexA);
  const b = parseHexRgb(hexB);
  return Math.hypot(a.r - b.r, a.g - b.g, a.b - b.b);
}
