/**
 * ============================================================================
 * PURE ARENA COMBAT MECHANICS ENGINE
 * ============================================================================
 * Decoupled, deterministic logic for:
 *  1. Knockback physics (light stagger -> heavy Smash-style launch scaling with missing HP)
 *  2. Blood splatter decals & fighter wound state tracking
 *  3. Battle Arena HP scaling (longer, high-tension PvP brawls without touching campaign HP)
 *  4. Super Smash Bros.-style Arena Power-Ups & Strategic AI pickup prioritization
 */

import { PowerData, WeaponData } from '../data/schema';
import { CombatFeelPresetId } from './variations';

/** Health multiplier applied specifically inside PvP Battle Arena mode (campaign stays 1.0x). */
export const PVP_ARENA_HP_MULTIPLIER = 2.8;

/** Exponential velocity damping rate (1/s) for Open-World knockback slide physics. */
export const KNOCKBACK_DAMPING_RATE = 6.2;

/** Maximum persistent blood splatter decals rendered simultaneously on an arena floor. */
export const MAX_ARENA_BLOOD_SPLATTERS = 52;

/** Maximum simultaneous Arena Power-Ups active in Battle Arena mode. */
export const MAX_ACTIVE_ARENA_POWERUPS = 3;

/** Seconds between periodic power-up spawns in Open-World PvP Arena. */
export const ARENA_POWERUP_RESPAWN_SECONDS = 9.5;

export type BloodSplatterIntensity = 'light' | 'medium' | 'heavy';

export interface BloodSplatterDroplet {
  dx: number;
  dz: number;
  r: number;
}

export interface BloodSplatterMark {
  id: string;
  x: number;
  y: number;
  z: number;
  radius: number;
  rotation: number;
  opacity: number;
  intensity: BloodSplatterIntensity;
  droplets: BloodSplatterDroplet[];
  createdAt: number;
}

export type FighterWoundTier = 'fresh' | 'scuffed' | 'bloodied' | 'critical';

export interface FighterWoundState {
  /** 0 = full health, 1 = knocked out */
  damageRatio: number;
  tier: FighterWoundTier;
  /** Number of visible crimson wound stains to display on character (0..4) */
  stainCount: number;
  label: string;
  badgeColor: string;
}

export type ArenaPowerUpKind =
  | 'sea-meat'
  | 'haki-surge'
  | 'gale-boots'
  | 'iron-aegis'
  | 'smash-core';

export interface ArenaPowerUpSpec {
  kind: ArenaPowerUpKind;
  name: string;
  shortLabel: string;
  description: string;
  color: string;
  accentColor: string;
  durationSeconds: number;
  durationTurns: number;
  healPct?: number;
  resourceGainPct?: number;
  damageMult?: number;
  knockbackMult?: number;
  damageReduction?: number;
  knockbackResist?: number;
  speedMult?: number;
  bonusTurnMove?: number;
  refillDodges?: boolean;
}

export const ARENA_POWERUP_SPECS: Record<ArenaPowerUpKind, ArenaPowerUpSpec> = {
  'sea-meat': {
    kind: 'sea-meat',
    name: 'Sea-Meat Feast',
    shortLabel: 'FEAST HEAL',
    description: 'Restores 28% Max HP and clears harmful debuffs.',
    color: '#22c55e',
    accentColor: '#86efac',
    durationSeconds: 0,
    durationTurns: 0,
    healPct: 0.28,
  },
  'haki-surge': {
    kind: 'haki-surge',
    name: 'Haki Surge Orb',
    shortLabel: 'HAKI SURGE',
    description: '+40% Attack Damage, +42% Knockback, and +45% Class Resource.',
    color: '#ff3b1f',
    accentColor: '#fef08a',
    durationSeconds: 11,
    durationTurns: 3,
    resourceGainPct: 0.45,
    damageMult: 1.4,
    knockbackMult: 1.42,
  },
  'gale-boots': {
    kind: 'gale-boots',
    name: 'Gale-Step Feather',
    shortLabel: 'GALE STEP',
    description: '+38% Speed, full Dodge charges, and +4m tactical movement.',
    color: '#06b6d4',
    accentColor: '#e0f2fe',
    durationSeconds: 11,
    durationTurns: 3,
    speedMult: 1.38,
    bonusTurnMove: 4,
    refillDodges: true,
  },
  'iron-aegis': {
    kind: 'iron-aegis',
    name: 'Iron Aegis Star',
    shortLabel: 'IRON AEGIS',
    description: '-35% Damage Taken and +55% Knockback Resistance.',
    color: '#a855f7',
    accentColor: '#f3e8ff',
    durationSeconds: 11,
    durationTurns: 3,
    damageReduction: 0.35,
    knockbackResist: 0.55,
  },
  'smash-core': {
    kind: 'smash-core',
    name: 'Grand Smash Core',
    shortLabel: 'SMASH CORE',
    description: '100% Class Resource + massive +55% Damage & +65% Knockback surge!',
    color: '#facc15',
    accentColor: '#ffffff',
    durationSeconds: 10,
    durationTurns: 2,
    resourceGainPct: 1.0,
    damageMult: 1.55,
    knockbackMult: 1.65,
  },
};

export const ARENA_POWERUP_KINDS: ArenaPowerUpKind[] = [
  'sea-meat',
  'haki-surge',
  'gale-boots',
  'iron-aegis',
  'smash-core',
];

export interface ArenaPowerUp {
  id: string;
  kind: ArenaPowerUpKind;
  name: string;
  shortLabel: string;
  color: string;
  accentColor: string;
  x: number;
  y: number;
  z: number;
  radius: number;
  spawnedAt: number;
}

export interface ActiveArenaBuff {
  kind: ArenaPowerUpKind;
  label: string;
  color: string;
  timeLeft: number;
  turnsLeft: number;
  damageMult?: number;
  knockbackMult?: number;
  damageReduction?: number;
  knockbackResist?: number;
  speedMult?: number;
}

export interface KnockbackResult {
  /** Total horizontal knockback displacement in meters */
  distance: number;
  /** Initial Open-World horizontal velocity magnitude (m/s) that integrates to `distance` */
  launchSpeed: number;
  /** Brief vertical hop impulse (m) for weighty Smash-style launch readability */
  lift: number;
  /** True when the hit is a heavy/signature/burst knockback */
  heavy: boolean;
}

/**
 * Compute knockback distance & velocity for any attack.
 * Heavy moves (bursts, AoE slams, team combos, crits, heavy weapons) knock targets back much farther,
 * and low-HP fighters take Smash-style amplified knockback!
 */
export function computeKnockbackImpulse(params: {
  power?: PowerData | null;
  weapon?: WeaponData | null;
  damage: number;
  targetHpAfter: number;
  targetMaxHp: number;
  isCrit?: boolean;
  isTeamCombo?: boolean;
  attackerBuffs?: ActiveArenaBuff[];
  targetBuffs?: ActiveArenaBuff[];
  feelPreset?: CombatFeelPresetId;
}): KnockbackResult {
  const {
    power,
    weapon,
    damage,
    targetHpAfter,
    targetMaxHp,
    isCrit = false,
    isTeamCombo = false,
    attackerBuffs,
    targetBuffs,
    feelPreset = 'balanced',
  } = params;

  if (damage <= 0) {
    return { distance: 0, launchSpeed: 0, lift: 0, heavy: false };
  }

  let baseDist = 1.6;
  let heavy = false;

  if (isTeamCombo) {
    baseDist = 6.2;
    heavy = true;
  } else if (power) {
    const hasAoe = Boolean(power.aoeRadius && power.aoeRadius > 0);
    const chargeSec = power.openWorld?.chargeSeconds ?? 0;
    const cdTurns = power.turnBased?.cooldownTurns ?? 0;
    const isSig = power.kitSlot === 'sigA' || power.kitSlot === 'sigB';

    if (power.kitSlot === 'burst') {
      baseDist = 4.8;
      heavy = true;
    } else if (hasAoe || power.category === 'fruit' || power.category === 'willpower') {
      baseDist = 3.7;
      heavy = true;
    } else if (isSig) {
      baseDist = 3.1;
      heavy = cdTurns >= 2 || chargeSec > 0;
    } else if (power.kitSlot === 'basic') {
      baseDist = 1.45;
    } else {
      baseDist = 2.5;
    }

    if (chargeSec > 0) {
      baseDist += 1.1;
      heavy = true;
    }
    if (
      power.statusEffect === 'stunned' ||
      power.statusEffect === 'bleeding' ||
      power.statusEffect === 'burning'
    ) {
      baseDist += 0.7;
      heavy = true;
    }
  } else if (weapon) {
    const wName = weapon.name.toLowerCase();
    const isHeavyWeapon =
      weapon.kind === 'heavy' ||
      weapon.reachClass === 'spear' ||
      weapon.reachClass === 'staff' ||
      wName.includes('anchor') ||
      wName.includes('hammer') ||
      wName.includes('cannon') ||
      wName.includes('halberd') ||
      wName.includes('greatsword');
    if (isHeavyWeapon) {
      baseDist = 3.3;
      heavy = true;
    } else if (weapon.kind === 'ranged') {
      baseDist = 2.1;
    } else {
      baseDist = 1.7;
    }
  }

  // Scale slightly with raw damage weight (higher damage hits push harder)
  const damageWeight = Math.min(1.45, 0.8 + damage / 32);

  // Super Smash Bros.-style missing-HP launch scaling (up to +75% knockback when battered!)
  const safeMaxHp = Math.max(1, targetMaxHp);
  const hpPct = Math.max(0, Math.min(1, targetHpAfter / safeMaxHp));
  const smashMissingHpScale = 1 + (1 - hpPct) * 0.75;

  // Crit & feel preset modifiers
  const critMult = isCrit ? 1.35 : 1.0;
  if (isCrit && baseDist >= 2.2) heavy = true;

  const feelMult =
    feelPreset === 'heavy_tactical' ? 1.2 : feelPreset === 'anime_brawl' ? 1.08 : 1.0;

  // Arena power-up buff multipliers
  const kbAttackMult = getBuffKnockbackMultiplier(attackerBuffs);
  const kbResist = getBuffKnockbackResistance(targetBuffs);

  const rawDistance =
    baseDist * damageWeight * smashMissingHpScale * critMult * feelMult * kbAttackMult * (1 - kbResist);

  const distance = Number(Math.max(0.65, Math.min(12.0, rawDistance)).toFixed(2));
  if (distance >= 3.4) heavy = true;

  // For exponential decay v(t) = v0 * e^(-k*t), total travel distance = v0 / k => v0 = distance * k
  const launchSpeed = Number((distance * KNOCKBACK_DAMPING_RATE).toFixed(2));
  const lift = heavy ? Math.min(1.35, 0.45 + distance * 0.08) : 0.18;

  return { distance, launchSpeed, lift, heavy };
}

/**
 * Compute horizontal knockback unit direction and velocity vector from attacker -> target.
 */
export function computeKnockbackVector(
  fromPos: { x: number; z: number },
  toPos: { x: number; z: number },
  launchSpeed: number,
  fallbackYaw = 0,
): { dirX: number; dirZ: number; vx: number; vz: number } {
  const dx = toPos.x - fromPos.x;
  const dz = toPos.z - fromPos.z;
  const dist = Math.hypot(dx, dz);
  const dirX = dist > 0.05 ? dx / dist : Math.sin(fallbackYaw);
  const dirZ = dist > 0.05 ? dz / dist : Math.cos(fallbackYaw);
  return {
    dirX,
    dirZ,
    vx: dirX * launchSpeed,
    vz: dirZ * launchSpeed,
  };
}

/**
 * Resolve a Turn-Based knockback destination clamped cleanly inside the arena perimeter.
 */
export function resolveTurnBasedKnockbackPosition(params: {
  attackerPos: { x: number; z: number };
  targetPos: { x: number; y: number; z: number };
  arenaCenter: { x: number; z: number };
  distance: number;
  maxArenaRadius?: number;
  getGroundHeight?: (x: number, z: number) => number;
}): { x: number; y: number; z: number; movedDistance: number } {
  const { attackerPos, targetPos, arenaCenter, distance, maxArenaRadius = 15.5, getGroundHeight } = params;
  if (distance <= 0.1) {
    return { ...targetPos, movedDistance: 0 };
  }
  const vec = computeKnockbackVector(attackerPos, targetPos, 1);
  let nx = targetPos.x + vec.dirX * distance;
  let nz = targetPos.z + vec.dirZ * distance;

  // Clamp inside circular tactical arena perimeter so targets stay on playable ground
  const relX = nx - arenaCenter.x;
  const relZ = nz - arenaCenter.z;
  const relDist = Math.hypot(relX, relZ);
  if (relDist > maxArenaRadius && relDist > 0.01) {
    const scale = maxArenaRadius / relDist;
    nx = arenaCenter.x + relX * scale;
    nz = arenaCenter.z + relZ * scale;
  }

  const ny = getGroundHeight ? Math.max(0.45, getGroundHeight(nx, nz)) : targetPos.y;
  const movedDistance = Number(Math.hypot(nx - targetPos.x, nz - targetPos.z).toFixed(2));
  return { x: nx, y: ny, z: nz, movedDistance };
}

/**
 * Create a scaled crimson blood splatter mark on the arena floor when damage lands.
 */
export function createBloodSplatter(params: {
  pos: { x: number; y: number; z: number };
  damage: number;
  targetMaxHp: number;
  isCrit?: boolean;
  isHeavyKnockback?: boolean;
  nowMs?: number;
  rng?: () => number;
}): BloodSplatterMark {
  const {
    pos,
    damage,
    targetMaxHp,
    isCrit = false,
    isHeavyKnockback = false,
    nowMs = Date.now(),
    rng = Math.random,
  } = params;

  const ratio = damage / Math.max(1, targetMaxHp);
  const severity =
    ratio + (isCrit ? 0.16 : 0) + (isHeavyKnockback ? 0.1 : 0);

  let intensity: BloodSplatterIntensity = 'light';
  let baseRadius = 0.48;
  let dropletCount = 4;
  let opacity = 0.72;

  if (severity >= 0.24 || isCrit) {
    intensity = 'heavy';
    baseRadius = Math.min(1.75, 1.05 + severity * 1.45);
    dropletCount = 8;
    opacity = 0.9;
  } else if (severity >= 0.12 || isHeavyKnockback) {
    intensity = 'medium';
    baseRadius = Math.min(1.25, 0.72 + severity * 1.3);
    dropletCount = 6;
    opacity = 0.82;
  } else {
    baseRadius = Math.max(0.42, 0.44 + severity * 1.1);
  }

  const jitterX = (rng() - 0.5) * 0.45;
  const jitterZ = (rng() - 0.5) * 0.45;
  const droplets: BloodSplatterDroplet[] = [];
  for (let i = 0; i < dropletCount; i++) {
    const angle = (i / dropletCount) * Math.PI * 2 + (rng() - 0.5) * 0.65;
    const dist = baseRadius * (0.65 + rng() * 0.95);
    const r = baseRadius * (0.14 + rng() * 0.26);
    droplets.push({
      dx: Number((Math.cos(angle) * dist).toFixed(3)),
      dz: Number((Math.sin(angle) * dist).toFixed(3)),
      r: Number(r.toFixed(3)),
    });
  }

  return {
    id: `blood-${nowMs}-${Math.floor(rng() * 100000)}`,
    x: Number((pos.x + jitterX).toFixed(3)),
    y: Number(pos.y.toFixed(3)),
    z: Number((pos.z + jitterZ).toFixed(3)),
    radius: Number(baseRadius.toFixed(3)),
    rotation: Number((rng() * Math.PI * 2).toFixed(3)),
    opacity,
    intensity,
    droplets,
    createdAt: nowMs,
  };
}

export function appendBloodSplatter(
  existing: BloodSplatterMark[] | undefined,
  mark: BloodSplatterMark,
  maxMarks = MAX_ARENA_BLOOD_SPLATTERS,
): BloodSplatterMark[] {
  const prev = existing ?? [];
  const next = [...prev, mark];
  return next.length > maxMarks ? next.slice(next.length - maxMarks) : next;
}

/**
 * Determine visible wound/bloodied state for a fighter based on remaining HP.
 */
export function getFighterWoundState(hp: number, maxHp: number): FighterWoundState {
  const safeMax = Math.max(1, maxHp);
  const hpPct = Math.max(0, Math.min(1, hp / safeMax));
  const damageRatio = Number((1 - hpPct).toFixed(3));

  if (hpPct <= 0.32) {
    return {
      damageRatio,
      tier: 'critical',
      stainCount: 4,
      label: 'CRITICAL',
      badgeColor: '#dc2626',
    };
  }
  if (hpPct <= 0.62) {
    return {
      damageRatio,
      tier: 'bloodied',
      stainCount: 3,
      label: 'BLOODIED',
      badgeColor: '#ef4444',
    };
  }
  if (hpPct <= 0.86) {
    return {
      damageRatio,
      tier: 'scuffed',
      stainCount: 1,
      label: 'SCUFFED',
      badgeColor: '#f59e0b',
    };
  }
  return {
    damageRatio,
    tier: 'fresh',
    stainCount: 0,
    label: 'FRESH',
    badgeColor: '#10b981',
  };
}

/**
 * Spawn a Super Smash Bros.-style Arena Power-Up at a walkable ring coordinate around `center`.
 */
export function spawnArenaPowerUp(params: {
  center: { x: number; y: number; z: number };
  existing: ArenaPowerUp[];
  getGroundHeight?: (x: number, z: number) => number;
  preferredKind?: ArenaPowerUpKind;
  minRadius?: number;
  maxRadius?: number;
  nowSec?: number;
  rng?: () => number;
}): ArenaPowerUp | null {
  const {
    center,
    existing,
    getGroundHeight,
    preferredKind,
    minRadius = 3.2,
    maxRadius = 10.2,
    nowSec = 0,
    rng = Math.random,
  } = params;

  if (existing.length >= MAX_ACTIVE_ARENA_POWERUPS) return null;

  // Choose a kind not already on the arena when possible so power-ups stay diverse
  let kind: ArenaPowerUpKind;
  if (preferredKind) {
    kind = preferredKind;
  } else {
    const activeKinds = new Set(existing.map((p) => p.kind));
    const candidates = ARENA_POWERUP_KINDS.filter((k) => !activeKinds.has(k));
    const pool = candidates.length > 0 ? candidates : ARENA_POWERUP_KINDS;
    kind = pool[Math.floor(rng() * pool.length)];
  }

  const spec = ARENA_POWERUP_SPECS[kind];

  let bestX = center.x + minRadius;
  let bestZ = center.z;
  let bestY = center.y;

  for (let attempt = 0; attempt < 16; attempt++) {
    const angle = rng() * Math.PI * 2;
    const dist = minRadius + rng() * (maxRadius - minRadius);
    const x = center.x + Math.cos(angle) * dist;
    const z = center.z + Math.sin(angle) * dist;
    const y = getGroundHeight ? getGroundHeight(x, z) : center.y;

    // Avoid water and avoid stacking on existing pickups
    if (y < 0.35) continue;
    const tooClose = existing.some((p) => Math.hypot(p.x - x, p.z - z) < 3.4);
    if (tooClose) continue;

    bestX = x;
    bestZ = z;
    bestY = Math.max(0.45, y);
    break;
  }

  return {
    id: `pwr-${kind}-${Math.floor(nowSec * 100)}-${Math.floor(rng() * 100000)}`,
    kind,
    name: spec.name,
    shortLabel: spec.shortLabel,
    color: spec.color,
    accentColor: spec.accentColor,
    x: Number(bestX.toFixed(2)),
    y: Number(bestY.toFixed(2)),
    z: Number(bestZ.toFixed(2)),
    radius: 1.55,
    spawnedAt: nowSec,
  };
}

/**
 * Spawn initial diverse power-ups when a PvP Battle Arena starts.
 */
export function spawnInitialArenaPowerUps(params: {
  center: { x: number; y: number; z: number };
  count?: number;
  getGroundHeight?: (x: number, z: number) => number;
  rng?: () => number;
}): ArenaPowerUp[] {
  const { center, count = 3, getGroundHeight, rng = Math.random } = params;
  const starterKinds: ArenaPowerUpKind[] = ['sea-meat', 'haki-surge', 'gale-boots', 'smash-core', 'iron-aegis'];
  const list: ArenaPowerUp[] = [];

  for (let i = 0; i < Math.min(count, MAX_ACTIVE_ARENA_POWERUPS); i++) {
    // Space starter power-ups symmetrically around the neutral zone so both teams can contest them!
    const angle = (i / Math.min(count, MAX_ACTIVE_ARENA_POWERUPS)) * Math.PI * 2 + 0.35;
    const dist = i === 0 ? 4.4 : 6.8;
    const x = center.x + Math.cos(angle) * dist;
    const z = center.z + Math.sin(angle) * (dist * 0.72);
    const y = getGroundHeight ? Math.max(0.45, getGroundHeight(x, z)) : Math.max(0.45, center.y);
    const kind = starterKinds[i % starterKinds.length];
    const spec = ARENA_POWERUP_SPECS[kind];

    list.push({
      id: `pwr-init-${i}-${kind}-${Math.floor(rng() * 10000)}`,
      kind,
      name: spec.name,
      shortLabel: spec.shortLabel,
      color: spec.color,
      accentColor: spec.accentColor,
      x: Number(x.toFixed(2)),
      y: Number(y.toFixed(2)),
      z: Number(z.toFixed(2)),
      radius: 1.55,
      spawnedAt: 0,
    });
  }
  return list;
}

/**
 * Create an ActiveArenaBuff entry for timed/turn-based Arena Power-Ups.
 */
export function createBuffFromPowerUp(kind: ArenaPowerUpKind): ActiveArenaBuff | null {
  const spec = ARENA_POWERUP_SPECS[kind];
  if (spec.durationSeconds <= 0 && spec.durationTurns <= 0) return null;
  return {
    kind: spec.kind,
    label: spec.shortLabel,
    color: spec.color,
    timeLeft: spec.durationSeconds,
    turnsLeft: spec.durationTurns,
    damageMult: spec.damageMult,
    knockbackMult: spec.knockbackMult,
    damageReduction: spec.damageReduction,
    knockbackResist: spec.knockbackResist,
    speedMult: spec.speedMult,
  };
}

export function upsertArenaBuff(
  existing: ActiveArenaBuff[] | undefined,
  buff: ActiveArenaBuff | null,
): ActiveArenaBuff[] {
  const prev = existing ?? [];
  if (!buff) return prev;
  return [...prev.filter((b) => b.kind !== buff.kind), buff];
}

export function tickActiveArenaBuffs(
  buffs: ActiveArenaBuff[] | undefined,
  dt: number,
): ActiveArenaBuff[] {
  if (!buffs || buffs.length === 0) return [];
  return buffs
    .map((b) => ({ ...b, timeLeft: Math.max(0, b.timeLeft - dt) }))
    .filter((b) => b.timeLeft > 0);
}

export function tickActiveArenaBuffsTurn(
  buffs: ActiveArenaBuff[] | undefined,
): ActiveArenaBuff[] {
  if (!buffs || buffs.length === 0) return [];
  return buffs
    .map((b) => ({ ...b, turnsLeft: Math.max(0, b.turnsLeft - 1) }))
    .filter((b) => b.turnsLeft > 0);
}

export function getBuffDamageMultiplier(buffs?: ActiveArenaBuff[]): number {
  if (!buffs || buffs.length === 0) return 1;
  return buffs.reduce((acc, b) => acc * (b.damageMult ?? 1), 1);
}

export function getBuffKnockbackMultiplier(buffs?: ActiveArenaBuff[]): number {
  if (!buffs || buffs.length === 0) return 1;
  return buffs.reduce((acc, b) => acc * (b.knockbackMult ?? 1), 1);
}

export function getBuffDamageReduction(buffs?: ActiveArenaBuff[]): number {
  if (!buffs || buffs.length === 0) return 0;
  const total = buffs.reduce((acc, b) => acc + (b.damageReduction ?? 0), 0);
  return Math.min(0.65, total);
}

export function getBuffKnockbackResistance(buffs?: ActiveArenaBuff[]): number {
  if (!buffs || buffs.length === 0) return 0;
  const total = buffs.reduce((acc, b) => acc + (b.knockbackResist ?? 0), 0);
  return Math.min(0.75, total);
}

export function getBuffSpeedMultiplier(buffs?: ActiveArenaBuff[]): number {
  if (!buffs || buffs.length === 0) return 1;
  return buffs.reduce((acc, b) => acc * (b.speedMult ?? 1), 1);
}

export interface AiPowerUpDecision {
  pickup: ArenaPowerUp;
  score: number;
  reason: string;
}

/**
 * Strategic Smash-style AI Power-Up Evaluator.
 * Used by BOTH Open-World AI (Team B rivals & Team A allies) and D&D Turn-Based AI.
 * Weighs fighter HP, role/archetype, distance to pickup, active buffs, and strategic denial
 * when an opponent is also racing toward a high-value orb.
 */
export function evaluateAiPowerUpTarget(params: {
  fighterPos: { x: number; z: number };
  hp: number;
  maxHp: number;
  archetype?: string;
  role?: string;
  enemyPos?: { x: number; z: number } | null;
  powerUps?: ArenaPowerUp[];
  activeBuffs?: ActiveArenaBuff[];
  maxChaseDistance?: number;
}): AiPowerUpDecision | null {
  const {
    fighterPos,
    hp,
    maxHp,
    archetype = 'rusher',
    role = '',
    enemyPos,
    powerUps,
    activeBuffs = [],
    maxChaseDistance = 16,
  } = params;

  if (!powerUps || powerUps.length === 0 || hp <= 0) return null;

  const hpPct = hp / Math.max(1, maxHp);
  const distToEnemy = enemyPos
    ? Math.hypot(enemyPos.x - fighterPos.x, enemyPos.z - fighterPos.z)
    : 12;

  let best: AiPowerUpDecision | null = null;

  for (const p of powerUps) {
    const dist = Math.hypot(p.x - fighterPos.x, p.z - fighterPos.z);
    if (dist > maxChaseDistance) continue;

    let utility = 0;
    let reason = 'tactical pickup';

    switch (p.kind) {
      case 'sea-meat': {
        if (hpPct < 0.35) {
          utility = 148;
          reason = 'emergency heal';
        } else if (hpPct < 0.62) {
          utility = 104;
          reason = 'mid-fight sustain';
        } else if (hpPct < 0.85) {
          utility = 56;
          reason = 'top-off heal';
        } else {
          // Healthy fighters only grab meat if right next to it or to deny a wounded rival
          utility = 22;
          reason = 'deny heal';
        }
        break;
      }
      case 'smash-core': {
        utility = 106;
        reason = 'Smash Core power surge';
        break;
      }
      case 'haki-surge': {
        utility = archetype === 'bruiser' || archetype === 'ranged' || role === 'sniper' ? 86 : 74;
        reason = 'Haki damage surge';
        break;
      }
      case 'iron-aegis': {
        utility = hpPct < 0.68 || archetype === 'bruiser' || role === 'shipwright' ? 84 : 62;
        reason = 'Aegis defense shield';
        break;
      }
      case 'gale-boots': {
        utility = archetype === 'flanker' || archetype === 'ranged' || role === 'navigator' ? 76 : 56;
        reason = 'Gale speed boost';
        break;
      }
    }

    // Avoid wasting time re-collecting a buff already active with plenty of duration left
    const alreadyActive = activeBuffs.some(
      (b) => b.kind === p.kind && (b.timeLeft > 4 || b.turnsLeft > 1),
    );
    if (alreadyActive) {
      utility *= 0.35;
    }

    // Strategic denial bonus: if opponent is also close to a high-value power-up, contest it!
    if (enemyPos) {
      const enemyDistToPickup = Math.hypot(p.x - enemyPos.x, p.z - enemyPos.z);
      if (enemyDistToPickup < 7.5 && dist <= enemyDistToPickup + 2.8) {
        if (p.kind === 'smash-core' || p.kind === 'sea-meat' || p.kind === 'haki-surge') {
          utility += 26;
          reason = `contest & deny ${p.shortLabel}`;
        }
      }
    }

    // Penalize travel distance, and add slight hesitation if opponent is in immediate melee range
    // (unless critical heal or Smash Core)
    const travelPenalty = dist * 4.3;
    const meleeEngagementPenalty =
      distToEnemy < 2.6 && hpPct >= 0.42 && p.kind !== 'smash-core' ? 20 : 0;

    const score = utility - travelPenalty - meleeEngagementPenalty;
    if (score >= 28 && (!best || score > best.score)) {
      best = { pickup: p, score: Number(score.toFixed(1)), reason };
    }
  }

  return best;
}
