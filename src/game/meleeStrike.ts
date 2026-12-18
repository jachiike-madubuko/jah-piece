/**
 * ============================================================================
 * TWO-AXIS MELEE STRIKE GEOMETRY & FREE-AIM / TARGET-LOCK RANGED TARGETING
 * ============================================================================
 * Single pure source of truth shared between:
 *  - Open-world hit detection (`src/game/openWorldCombat.ts`)
 *  - Live 3D melee floor preview wedge (`src/scene/OceanWorld.tsx`)
 *
 * Coordinate convention: Three.js XZ plane with character yaw where
 *   forward = (sin(yaw), cos(yaw)), so angle to target = atan2(dx, dz).
 */

import {
  AimMode,
  ClassKitData,
  MeleeProfile,
  PowerData,
  StrikeShape,
  WeaponData,
  WeaponReachClass,
} from '../data/schema';

export const WEAPON_REACH: Record<WeaponReachClass, number> = {
  hand: 1.6,
  sword: 2.8,
  staff: 3.6,
  spear: 4.6,
};

export const STRIKE_SHAPES: Record<StrikeShape, { reachMult: number; arcDeg: number }> = {
  wide: { reachMult: 1.0, arcDeg: 120 },
  narrow: { reachMult: 1.12, arcDeg: 36 },
};

export const MELEE_REACH_EPSILON = 0.05;
export const MELEE_ANGLE_EPSILON = 0.02;
export const RANGED_DISTANCE_TOLERANCE = 0.75;
export const RANGED_BEAM_PADDING = 0.35;
export const DEFAULT_BEAM_HALF_WIDTH = 0.6;

export function shortestAngleDelta(targetRad: number, sourceRad: number): number {
  let d = targetRad - sourceRad;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function resolveWeaponReachClass(
  weapon?: Pick<WeaponData, 'id' | 'kind' | 'reachClass' | 'range'> | null,
  kit?: Pick<ClassKitData, 'preferredWeaponReach'> | null,
): WeaponReachClass {
  if (weapon?.reachClass) return weapon.reachClass;
  if (weapon?.id) {
    if (weapon.id.includes('halberd') || weapon.id.includes('spear')) return 'spear';
    if (weapon.id.includes('staff')) return 'staff';
    if (weapon.id.includes('cutlass') || weapon.id.includes('sabre') || weapon.id.includes('blade')) {
      return 'sword';
    }
    if (weapon.id.includes('flintlock') || weapon.id.includes('pistol') || weapon.id.includes('wraps')) {
      return 'hand';
    }
  }
  if (kit?.preferredWeaponReach) return kit.preferredWeaponReach;
  if (weapon?.kind === 'heavy') return 'spear';
  if (weapon?.kind === 'ranged') return 'hand';
  return 'sword';
}

export function resolvePowerStrikeShape(
  power?: Pick<PowerData, 'openWorld'> | null,
): StrikeShape {
  return power?.openWorld?.strikeShape === 'narrow' ? 'narrow' : 'wide';
}

export function resolveMeleeProfile(
  reachClass: WeaponReachClass,
  strikeShape: StrikeShape,
): MeleeProfile {
  const baseReach = WEAPON_REACH[reachClass] ?? WEAPON_REACH.sword;
  const shape = STRIKE_SHAPES[strikeShape] ?? STRIKE_SHAPES.wide;
  const reach = Math.round(baseReach * shape.reachMult * 100) / 100;
  const arcDeg = shape.arcDeg;
  const halfArcRad = ((arcDeg * Math.PI) / 180) * 0.5;
  return {
    reachClass,
    strikeShape,
    reach,
    arcDeg,
    halfArcRad,
  };
}

export function resolveMeleeStrikeProfile(
  weapon?: Pick<WeaponData, 'id' | 'kind' | 'reachClass' | 'range'> | null,
  power?: Pick<PowerData, 'openWorld'> | null,
  kit?: Pick<ClassKitData, 'preferredWeaponReach'> | null,
): MeleeProfile {
  const reachClass = resolveWeaponReachClass(weapon, kit);
  const strikeShape = resolvePowerStrikeShape(power);
  const profile = resolveMeleeProfile(reachClass, strikeShape);
  // If a cone power specifies a custom cone arc (e.g. Gale Palm Burst 100 deg), honor it
  if (power?.openWorld?.hitShape === 'cone' && power.openWorld.coneArcDeg) {
    const customArc = power.openWorld.coneArcDeg;
    const customReach = Math.max(profile.reach, power.openWorld.radius ?? profile.reach);
    return {
      ...profile,
      reach: Math.round(customReach * 100) / 100,
      arcDeg: customArc,
      halfArcRad: ((customArc * Math.PI) / 180) * 0.5,
    };
  }
  return profile;
}

export function isInMeleeStrike(
  attackerPos: { x: number; z: number },
  facingYaw: number,
  targetPos: { x: number; z: number; hurtboxRadius?: number },
  profile: MeleeProfile,
): boolean {
  const dx = targetPos.x - attackerPos.x;
  const dz = targetPos.z - attackerPos.z;
  const dist = Math.hypot(dx, dz);
  const hurtbox = Math.max(0, targetPos.hurtboxRadius ?? 0);
  if (dist < MELEE_REACH_EPSILON + hurtbox) return true;
  if (dist > profile.reach + hurtbox + MELEE_REACH_EPSILON) return false;
  const toTargetYaw = Math.atan2(dx, dz);
  return Math.abs(shortestAngleDelta(toTargetYaw, facingYaw)) <= profile.halfArcRad + MELEE_ANGLE_EPSILON;
}

export function filterMeleeTargets<T extends { x: number; z: number; hurtboxRadius?: number }>(
  attackerPos: { x: number; z: number },
  facingYaw: number,
  targets: readonly T[],
  profile: MeleeProfile,
): T[] {
  return targets
    .filter((t) => isInMeleeStrike(attackerPos, facingYaw, t, profile))
    .sort(
      (a, b) =>
        Math.hypot(a.x - attackerPos.x, a.z - attackerPos.z) -
        Math.hypot(b.x - attackerPos.x, b.z - attackerPos.z),
    );
}

export function distancePointToSegmentXZ(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number,
): number {
  const abx = bx - ax;
  const abz = bz - az;
  const abLenSq = abx * abx + abz * abz;
  if (abLenSq < 1e-8) return Math.hypot(px - ax, pz - az);
  const t = Math.max(0, Math.min(1, ((px - ax) * abx + (pz - az) * abz) / abLenSq));
  const cx = ax + abx * t;
  const cz = az + abz * t;
  return Math.hypot(px - cx, pz - cz);
}

export interface RangedTargetFilterInput<
  T extends { id: string; x: number; z: number; capsuleRadius?: number },
> {
  origin: { x: number; z: number };
  aimMode: AimMode;
  aimPoint?: { x: number; z: number } | null;
  facingYaw: number;
  range: number;
  beamHalfWidth?: number;
  lockedTargetId?: string | null;
  targets: readonly T[];
  pierce?: boolean;
}

export function filterRangedTargets<
  T extends { id: string; x: number; z: number; capsuleRadius?: number },
>(
  input: RangedTargetFilterInput<T>,
): { hits: T[]; noLockCue: boolean; aimYaw: number; beamEnd: { x: number; z: number } } {
  const {
    origin,
    aimMode,
    aimPoint,
    facingYaw,
    range,
    beamHalfWidth = DEFAULT_BEAM_HALF_WIDTH,
    lockedTargetId,
    targets,
    pierce = false,
  } = input;

  const effectiveRange = range + RANGED_DISTANCE_TOLERANCE;

  if (aimMode === 'target-lock') {
    const locked = lockedTargetId ? targets.find((t) => t.id === lockedTargetId) : undefined;
    if (!locked) {
      const end = {
        x: origin.x + Math.sin(facingYaw) * effectiveRange,
        z: origin.z + Math.cos(facingYaw) * effectiveRange,
      };
      return { hits: [], noLockCue: true, aimYaw: facingYaw, beamEnd: end };
    }
    const dx = locked.x - origin.x;
    const dz = locked.z - origin.z;
    const dist = Math.hypot(dx, dz);
    const aimYaw = dist > 0.01 ? Math.atan2(dx, dz) : facingYaw;
    const targetExtra = Math.max(0, locked.capsuleRadius ?? 0);
    const beamEnd = {
      x: origin.x + Math.sin(aimYaw) * Math.min(effectiveRange + targetExtra, Math.max(1, dist)),
      z: origin.z + Math.cos(aimYaw) * Math.min(effectiveRange + targetExtra, Math.max(1, dist)),
    };
    if (dist > effectiveRange + targetExtra) {
      return { hits: [], noLockCue: false, aimYaw, beamEnd };
    }
    return { hits: [locked], noLockCue: false, aimYaw, beamEnd };
  }

  // Free Aim: shoot along aimPoint (cursor/ground) or facingYaw if aimPoint is absent
  let dirX = Math.sin(facingYaw);
  let dirZ = Math.cos(facingYaw);
  let aimYaw = facingYaw;
  if (aimPoint) {
    const adx = aimPoint.x - origin.x;
    const adz = aimPoint.z - origin.z;
    const adist = Math.hypot(adx, adz);
    if (adist > 0.15) {
      dirX = adx / adist;
      dirZ = adz / adist;
      aimYaw = Math.atan2(dirX, dirZ);
    }
  }

  const beamEnd = {
    x: origin.x + dirX * effectiveRange,
    z: origin.z + dirZ * effectiveRange,
  };
  const corridor = beamHalfWidth + RANGED_BEAM_PADDING;

  const candidates = targets
    .filter((t) => {
      const targetExtra = Math.max(0, t.capsuleRadius ?? 0);
      const dist = Math.hypot(t.x - origin.x, t.z - origin.z);
      if (dist > effectiveRange + targetExtra) return false;
      const segDist = distancePointToSegmentXZ(t.x, t.z, origin.x, origin.z, beamEnd.x, beamEnd.z);
      return segDist <= corridor + targetExtra;
    })
    .sort((a, b) => {
      if (aimPoint) {
        const da = Math.hypot(a.x - aimPoint.x, a.z - aimPoint.z);
        const db = Math.hypot(b.x - aimPoint.x, b.z - aimPoint.z);
        return da - db;
      }
      const da = Math.hypot(a.x - origin.x, a.z - origin.z);
      const db = Math.hypot(b.x - origin.x, b.z - origin.z);
      return da - db;
    });

  return {
    hits: pierce ? candidates : candidates.slice(0, 1),
    noLockCue: false,
    aimYaw,
    beamEnd,
  };
}
