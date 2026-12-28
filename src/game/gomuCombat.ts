/**
 * Gomu-Gomu (Gumi no Fruit) Physics, Gear System, and Elastic Grapple Engine.
 * Ported cleanly from the Three.js Luffy traversal handoff as pure TypeScript
 * so it plugs straight into existing simWorld, openWorldCombat, and R3F OceanWorld.
 */

export type GearState =
  | 'BASE'
  | 'GEAR_2'
  | 'GEAR_3'
  | 'GEAR_4_BOUNDMAN'
  | 'GEAR_5';

export const GEAR_ORDER: readonly GearState[] = [
  'BASE',
  'GEAR_2',
  'GEAR_3',
  'GEAR_4_BOUNDMAN',
  'GEAR_5',
];

export interface GearPhysicsProfile {
  state: GearState;
  shortLabel: string;
  label: string;
  mass: number;
  moveSpeedMult: number;
  zipSpeedMult: number;
  springK: number;
  dampingC: number;
  restitution: number;
  gravityScale: number;
  impactRadius: number;
  damageMult: number;
  reachMult: number;
  canAirJump: boolean;
  rubberizeEnvironment: boolean;
  staminaCostPerSec: number;
  bodyScale: [number, number, number];
  fovOffset: number;
  cameraDistOffset: number;
  auraColor: string | null;
  armColor: string;
}

export const GEAR_PROFILES: Record<GearState, GearPhysicsProfile> = {
  BASE: {
    state: 'BASE',
    shortLabel: 'BASE',
    label: 'Gomu Base Form',
    mass: 1.0,
    moveSpeedMult: 1.0,
    zipSpeedMult: 1.0,
    springK: 4.5,
    dampingC: 0.25,
    restitution: 0.1,
    gravityScale: 1.0,
    impactRadius: 1.0,
    damageMult: 1.0,
    reachMult: 1.0,
    canAirJump: false,
    rubberizeEnvironment: false,
    staminaCostPerSec: 0.0,
    bodyScale: [1.0, 1.0, 1.0],
    fovOffset: 0.0,
    cameraDistOffset: 0.0,
    auraColor: null,
    armColor: '#e0ac69',
  },
  GEAR_2: {
    state: 'GEAR_2',
    shortLabel: 'G2',
    label: 'GEAR 2: Jet Speed',
    mass: 0.9,
    moveSpeedMult: 1.8,
    zipSpeedMult: 2.2,
    springK: 7.5,
    dampingC: 0.15,
    restitution: 0.2,
    gravityScale: 1.0,
    impactRadius: 1.2,
    damageMult: 1.35,
    reachMult: 1.2,
    canAirJump: false,
    rubberizeEnvironment: false,
    staminaCostPerSec: 5.0,
    bodyScale: [1.0, 1.0, 1.0],
    fovOffset: 12.0,
    cameraDistOffset: -0.8,
    auraColor: '#ff7070',
    armColor: '#f29e8a',
  },
  GEAR_3: {
    state: 'GEAR_3',
    shortLabel: 'G3',
    label: 'GEAR 3: Gigant Mass',
    mass: 3.5,
    moveSpeedMult: 0.65,
    zipSpeedMult: 0.8,
    springK: 3.0,
    dampingC: 0.4,
    restitution: 0.05,
    gravityScale: 1.4,
    impactRadius: 3.0,
    damageMult: 1.9,
    reachMult: 1.45,
    canAirJump: false,
    rubberizeEnvironment: false,
    staminaCostPerSec: 3.0,
    bodyScale: [1.75, 1.75, 1.75],
    fovOffset: -8.0,
    cameraDistOffset: 3.5,
    auraColor: '#fbbf24',
    armColor: '#e0ac69',
  },
  GEAR_4_BOUNDMAN: {
    state: 'GEAR_4_BOUNDMAN',
    shortLabel: 'G4',
    label: 'GEAR 4: Boundman',
    mass: 2.0,
    moveSpeedMult: 1.3,
    zipSpeedMult: 1.6,
    springK: 6.0,
    dampingC: 0.1,
    restitution: 0.85,
    gravityScale: 0.8,
    impactRadius: 2.0,
    damageMult: 2.25,
    reachMult: 1.35,
    canAirJump: true,
    rubberizeEnvironment: false,
    staminaCostPerSec: 10.0,
    bodyScale: [1.5, 1.25, 1.5],
    fovOffset: 4.0,
    cameraDistOffset: 1.8,
    auraColor: '#991b1b',
    armColor: '#2d1c24',
  },
  GEAR_5: {
    state: 'GEAR_5',
    shortLabel: 'G5',
    label: 'GEAR 5: Sun God Nika',
    mass: 1.0,
    moveSpeedMult: 2.0,
    zipSpeedMult: 2.5,
    springK: 9.0,
    dampingC: 0.05,
    restitution: 1.1,
    gravityScale: 0.45,
    impactRadius: 3.5,
    damageMult: 2.6,
    reachMult: 1.65,
    canAirJump: true,
    rubberizeEnvironment: true,
    staminaCostPerSec: 8.0,
    bodyScale: [1.1, 1.1, 1.1],
    fovOffset: 8.0,
    cameraDistOffset: 1.5,
    auraColor: '#f8fafc',
    armColor: '#f1f5f9',
  },
};

export const GOMU_STAMINA_RECOVERY_PER_SEC = 12.0;
export const GOMU_REST_LENGTH = 2.2;
export const GOMU_MAX_LOCK_DISTANCE = 75.0;
export const GOMU_SLINGSHOT_SPEED_BOOST = 9.0;
export const GOMU_SLINGSHOT_UPWARD_BOOST = 4.25;

/** Tuning for Jah's DualSense check. Reach is 18 m at level 2, +2 m per level, capped at 40 m. */
export const GOMU_REACH_BASE_M = 18;
export const GOMU_REACH_PER_LEVEL_M = 2;
export const GOMU_REACH_CAP_M = 40;
export const GOMU_REACH_BASE_LEVEL = 2;

/** Air carry keeps 78% of horizontal speed after 0.5 s. Ground carry is near zero within 0.3 s. */
export const GOMU_CARRY_AIR_KEEP_PER_HALF_SEC = 0.78;
export const GOMU_CARRY_GROUND_KEEP_PER_03_SEC = 0.005;
export const GOMU_CARRY_SNAP_SPEED = 0.12;

export function stepGomuCarryMomentum(params: {
  vx: number;
  vz: number;
  dt: number;
  grounded: boolean;
  attached: boolean;
}): { vx: number; vz: number } {
  if (params.attached) return { vx: params.vx, vz: params.vz };
  const keep = params.grounded
    ? GOMU_CARRY_GROUND_KEEP_PER_03_SEC ** (params.dt / 0.3)
    : GOMU_CARRY_AIR_KEEP_PER_HALF_SEC ** (params.dt / 0.5);
  let vx = params.vx * keep;
  let vz = params.vz * keep;
  if (Math.hypot(vx, vz) < GOMU_CARRY_SNAP_SPEED) {
    vx = 0;
    vz = 0;
  }
  return { vx, vz };
}

export function gomuReach(level: number): number {
  return Math.min(
    GOMU_REACH_CAP_M,
    GOMU_REACH_BASE_M + GOMU_REACH_PER_LEVEL_M * Math.max(0, level - GOMU_REACH_BASE_LEVEL),
  );
}

export function isGomuUser(fighter?: { id?: string; fightingStyle?: string } | null): boolean {
  if (!fighter) return false;
  return fighter.id === 'capt-rowan' || fighter.fightingStyle === 'gomu';
}

export function cycleGearState(current: GearState, resetToBase = false): GearState {
  if (resetToBase) return 'BASE';
  const idx = GEAR_ORDER.indexOf(current);
  return GEAR_ORDER[(idx + 1) % GEAR_ORDER.length];
}

export function stepGearStamina(params: {
  gear: GearState;
  stamina: number;
  maxStamina: number;
  dt: number;
}): { gear: GearState; stamina: number; reverted: boolean } {
  const { gear, maxStamina, dt } = params;
  let { stamina } = params;
  const profile = GEAR_PROFILES[gear];

  if (profile.staminaCostPerSec > 0) {
    stamina -= profile.staminaCostPerSec * dt;
    if (stamina <= 0) {
      return { gear: 'BASE', stamina: 0, reverted: true };
    }
    return { gear, stamina, reverted: false };
  }

  if (stamina < maxStamina) {
    stamina = Math.min(maxStamina, stamina + GOMU_STAMINA_RECOVERY_PER_SEC * dt);
  }
  return { gear, stamina, reverted: false };
}

export interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

/**
 * Hooke's Law critically-damped elastic spring pull toward an anchor point.
 * Returns updated velocity components without mutating inputs.
 */
export function stepElasticSpringPull(params: {
  playerPos: Vec3Like;
  playerVel: Vec3Like;
  anchorPos: Vec3Like;
  profile: GearPhysicsProfile;
  dt: number;
  restLength?: number;
}): { vx: number; vy: number; vz: number; distance: number } {
  const { playerPos, playerVel, anchorPos, profile, dt, restLength = GOMU_REST_LENGTH } = params;
  const dx = anchorPos.x - playerPos.x;
  const dy = anchorPos.y - playerPos.y;
  const dz = anchorPos.z - playerPos.z;
  const dist = Math.hypot(dx, dy, dz);

  if (dist <= restLength || dist < 1e-4) {
    return { vx: playerVel.x, vy: playerVel.y, vz: playerVel.z, distance: dist };
  }

  const stretch = Math.min(dist - restLength, GOMU_MAX_LOCK_DISTANCE);
  const nx = dx / dist;
  const ny = dy / dist;
  const nz = dz / dist;
  const accel = (profile.springK * stretch) / Math.max(0.5, profile.mass) * profile.zipSpeedMult;
  const damp = Math.max(0, 1.0 - profile.dampingC * dt);

  return {
    vx: (playerVel.x + nx * accel * dt) * damp,
    vy: (playerVel.y + ny * accel * dt) * damp,
    vz: (playerVel.z + nz * accel * dt) * damp,
    distance: dist,
  };
}

/** Compute catapult launch impulse when releasing Space while tethered to an anchor. */
export function computeApexSlingshotImpulse(params: {
  playerPos: Vec3Like;
  anchorPos: Vec3Like;
  profile: GearPhysicsProfile;
}): { vx: number; vy: number; vz: number } {
  const dx = params.anchorPos.x - params.playerPos.x;
  const dy = params.anchorPos.y - params.playerPos.y;
  const dz = params.anchorPos.z - params.playerPos.z;
  const dist = Math.hypot(dx, dy, dz) || 1;
  const boost = GOMU_SLINGSHOT_SPEED_BOOST * Math.min(1.5, params.profile.zipSpeedMult);
  return {
    vx: (dx / dist) * boost,
    vy: (dy / dist) * boost + GOMU_SLINGSHOT_UPWARD_BOOST,
    vz: (dz / dist) * boost,
  };
}

/** Dynamic FOV, distance, and bank/roll adjustments driven by speed and active Gear. */
export function computeGomuCameraAdjust(params: {
  speed: number;
  gear: GearState;
  isAnchored: boolean;
  lateralVelX?: number;
}): {
  targetFov: number;
  distOffset: number;
  targetRoll: number;
} {
  const profile = GEAR_PROFILES[params.gear];
  const normalizedSpeed = Math.min(params.speed / 40.0, 1.0);
  const rawFov = 58.0 + normalizedSpeed * 26.0 + profile.fovOffset;
  const targetFov = Math.max(48.0, Math.min(95.0, rawFov));
  const roll = params.isAnchored
    ? Math.max(-0.14, Math.min(0.14, (params.lateralVelX ?? 0) * 0.01))
    : 0;
  return {
    targetFov,
    distOffset: profile.cameraDistOffset,
    targetRoll: roll,
  };
}

/** Pick best living enemy grapple anchor aligned with camera forward direction. */
export function selectBestGrappleEnemy<T extends { id: string; x: number; y: number; z: number; hp: number }>(params: {
  origin: Vec3Like;
  forwardX: number;
  forwardZ: number;
  enemies: readonly T[];
  lockedTargetId?: string | null;
  maxDist?: number;
}): T | null {
  const maxDist = params.maxDist ?? GOMU_MAX_LOCK_DISTANCE;
  if (params.lockedTargetId) {
    const locked = params.enemies.find((e) => e.id === params.lockedTargetId && e.hp > 0);
    if (locked) {
      const d = Math.hypot(locked.x - params.origin.x, locked.z - params.origin.z);
      if (d <= maxDist) return locked;
    }
  }

  let best: T | null = null;
  let bestScore = -Infinity;
  for (const e of params.enemies) {
    if (e.hp <= 0) continue;
    const dx = e.x - params.origin.x;
    const dz = e.z - params.origin.z;
    const dist = Math.hypot(dx, dz);
    if (dist > maxDist || dist < 1.5) continue;
    const align = (dx * params.forwardX + dz * params.forwardZ) / dist;
    const score = (align + 1.2) / Math.max(dist, 2.0);
    if (score > bestScore) {
      bestScore = score;
      best = e;
    }
  }
  return best;
}

export interface WorldGrappleAnchor extends Vec3Like {
  kind: 'tree' | 'building' | 'landmark' | 'rock';
  id?: string;
}

/** Pick best real tree/building/landmark anchor for rubber-arm web slinging. */
export function selectBestWorldAnchor(params: {
  origin: Vec3Like;
  forwardX: number;
  forwardZ: number;
  anchors: readonly WorldGrappleAnchor[];
  minDist?: number;
  maxDist?: number;
}): WorldGrappleAnchor | null {
  const minDist = params.minDist ?? 4.0;
  const maxDist = params.maxDist ?? 48.0;
  let best: WorldGrappleAnchor | null = null;
  let bestScore = -Infinity;

  for (const a of params.anchors) {
    const dx = a.x - params.origin.x;
    const dz = a.z - params.origin.z;
    const dist = Math.hypot(dx, dz);
    if (dist < minDist || dist > maxDist) continue;
    const align = (dx * params.forwardX + dz * params.forwardZ) / dist;
    if (align < -0.15) continue;
    const kindBonus =
      a.kind === 'landmark' ? 0.35 : a.kind === 'building' ? 0.25 : a.kind === 'rock' ? 0.18 : 0.1;
    const score = (align * 1.8 + kindBonus) / Math.max(dist * 0.12, 1.0);
    if (score > bestScore) {
      bestScore = score;
      best = a;
    }
  }
  return best;
}

/** Same pick order as attach: living enemy first, then tree/building/landmark. No phantom fallback. */
export function selectGomuAttachPoint<T extends { id: string; x: number; y: number; z: number; hp: number }>(params: {
  origin: Vec3Like;
  forwardX: number;
  forwardZ: number;
  enemies: readonly T[];
  lockedTargetId?: string | null;
  anchors: readonly WorldGrappleAnchor[];
  enemyAttachY: number;
  maxDist?: number;
}): Vec3Like | null {
  const enemy = selectBestGrappleEnemy(params);
  if (enemy) return { x: enemy.x, y: enemy.y + params.enemyAttachY, z: enemy.z };
  const anchor = selectBestWorldAnchor(params);
  return anchor ? { x: anchor.x, y: anchor.y, z: anchor.z } : null;
}

export interface GomuAimTarget extends Vec3Like {
  kind: 'enemy' | 'scenery' | 'rock';
  id: string | null;
}

export interface GomuCameraView {
  pos: Vec3Like;
  forward: Vec3Like;
  fovDeg: number;
}

/** True when the point sits in front of the camera and inside the vertical field of view. */
export function gomuPointInCameraFov(params: {
  cameraPos: Vec3Like;
  cameraForward: Vec3Like;
  target: Vec3Like;
  fovDeg: number;
}): boolean {
  const dx = params.target.x - params.cameraPos.x;
  const dy = params.target.y - params.cameraPos.y;
  const dz = params.target.z - params.cameraPos.z;
  const dist = Math.hypot(dx, dy, dz);
  if (dist < 1e-4) return true;
  const fl = Math.hypot(params.cameraForward.x, params.cameraForward.y, params.cameraForward.z) || 1;
  const ndot =
    (dx * params.cameraForward.x + dy * params.cameraForward.y + dz * params.cameraForward.z) /
    (dist * fl);
  if (ndot <= 0) return false;
  const half = ((params.fovDeg * Math.PI) / 180) * 0.5 * 1.35;
  return Math.acos(Math.max(-1, Math.min(1, ndot))) <= half;
}

function gomuCameraForwardXZ(camera: GomuCameraView): { forwardX: number; forwardZ: number } {
  const len = Math.hypot(camera.forward.x, camera.forward.z) || 1;
  return { forwardX: camera.forward.x / len, forwardZ: camera.forward.z / len };
}

/** Aim pick: living enemy, then rock, tree, building, or landmark. Camera FOV rejects off-screen targets. */
export function selectGomuAimTarget<T extends { id: string; x: number; y: number; z: number; hp: number }>(params: {
  origin: Vec3Like;
  forwardX: number;
  forwardZ: number;
  enemies: readonly T[];
  lockedTargetId?: string | null;
  anchors: readonly WorldGrappleAnchor[];
  enemyAttachY: number;
  maxDist?: number;
  camera?: GomuCameraView;
}): GomuAimTarget | null {
  const camera = params.camera;
  const enemies = camera
    ? params.enemies.filter((enemy) =>
        gomuPointInCameraFov({
          cameraPos: camera.pos,
          cameraForward: camera.forward,
          target: { x: enemy.x, y: enemy.y + params.enemyAttachY, z: enemy.z },
          fovDeg: camera.fovDeg,
        }),
      )
    : params.enemies;
  const anchors = camera
    ? params.anchors.filter((anchor) =>
        gomuPointInCameraFov({
          cameraPos: camera.pos,
          cameraForward: camera.forward,
          target: anchor,
          fovDeg: camera.fovDeg,
        }),
      )
    : params.anchors;
  const facing = camera ? gomuCameraForwardXZ(camera) : { forwardX: params.forwardX, forwardZ: params.forwardZ };
  const pick = {
    ...params,
    ...facing,
    enemies,
    anchors,
  };
  const enemy = selectBestGrappleEnemy(pick);
  if (enemy) {
    return { x: enemy.x, y: enemy.y + params.enemyAttachY, z: enemy.z, kind: 'enemy', id: enemy.id };
  }
  const anchor = selectBestWorldAnchor(pick);
  if (!anchor) return null;
  return {
    x: anchor.x,
    y: anchor.y,
    z: anchor.z,
    kind: anchor.kind === 'rock' ? 'rock' : 'scenery',
    id: anchor.id ?? null,
  };
}

export function gomuTetherTension(
  playerPos: Vec3Like,
  anchorPos: Vec3Like,
  restLength = GOMU_REST_LENGTH,
): number {
  return Math.max(0, Math.hypot(anchorPos.x - playerPos.x, anchorPos.y - playerPos.y, anchorPos.z - playerPos.z) - restLength);
}

/** Launch speed grows with how far the captain walked the arms taut. */
export function computeTensionLaunch(params: {
  playerPos: Vec3Like;
  anchorPos: Vec3Like;
  tension: number;
  profile: GearPhysicsProfile;
}): { vx: number; vy: number; vz: number } {
  const base = computeApexSlingshotImpulse(params);
  const scale = 0.55 + Math.min(1.45, Math.max(0, params.tension) / 7);
  return { vx: base.vx * scale, vy: base.vy * scale, vz: base.vz * scale };
}

export interface GomuComboStepSpec {
  step: number;
  label: string;
  damageMult: number;
  reachMult: number;
  armMode: 'pistol' | 'gatling' | 'bazooka';
  heavyKnockback: boolean;
}

export const GOMU_BASIC_COMBO: readonly GomuComboStepSpec[] = [
  { step: 0, label: 'Pistol', damageMult: 1.0, reachMult: 1.0, armMode: 'pistol', heavyKnockback: false },
  { step: 1, label: 'Cross-Pistol', damageMult: 1.15, reachMult: 1.1, armMode: 'pistol', heavyKnockback: false },
  { step: 2, label: 'Whip Kick', damageMult: 1.3, reachMult: 1.22, armMode: 'gatling', heavyKnockback: false },
  { step: 3, label: 'Jet Bazooka Finisher', damageMult: 1.65, reachMult: 1.35, armMode: 'bazooka', heavyKnockback: true },
];

export const GOMU_BASE_HEAVY = {
  catalogId: 'c-base-02',
  label: 'Gomu Heavy',
  damageMult: 1.55,
  reachMult: 1.28,
  heavyKnockback: true,
};

export const GOMU_COMBO_WINDOW_SEC = 1.45;

/** Catalog c-base-02: one grounded Base heavy from neutral. Does not advance the Square wrap. */
export function resolveGomuNeutralHeavy(params: {
  gear: GearState;
  grounded: boolean;
  comboStep: number;
  timeSinceLastHit?: number;
}): { fired: boolean; spec: typeof GOMU_BASE_HEAVY | null; comboStep: number } {
  const inSquareWindow =
    typeof params.timeSinceLastHit === 'number' &&
    params.timeSinceLastHit <= GOMU_COMBO_WINDOW_SEC;
  if (params.gear !== 'BASE' || !params.grounded || inSquareWindow) {
    return { fired: false, spec: null, comboStep: params.comboStep };
  }
  return { fired: true, spec: GOMU_BASE_HEAVY, comboStep: params.comboStep };
}

export const GOMU_GATLING_TOTAL_HITS = 5;
export const GOMU_GATLING_TICK_SEC = 0.085;

export function advanceGomuComboStep(
  prevStep: number,
  timeSinceLastHit: number,
): { step: number; spec: GomuComboStepSpec } {
  const nextStep =
    timeSinceLastHit <= GOMU_COMBO_WINDOW_SEC
      ? (prevStep + 1) % GOMU_BASIC_COMBO.length
      : 0;
  return { step: nextStep, spec: GOMU_BASIC_COMBO[nextStep] };
}

export const GOMU_R2_HOLD_THRESHOLD_SEC = 0.22;
export const GOMU_R2_DOUBLE_TAP_WINDOW_SEC = 0.32;
export const GOMU_AIM_SIGHT_AHEAD_M = 4.2;
export const GOMU_LAUNCH_HIT_SPEED = 6;
export const GOMU_LAUNCH_HIT_RADIUS_M = 1.6;
export const GOMU_LAUNCH_DAMAGE = 8;
export const GOMU_SELECTED_RING_RADIUS_M = 1.6;

export type GomuR2Action =
  | 'none'
  | 'single_yank'
  | 'single_pull'
  | 'double_yank'
  | 'double_slingshot';

export interface GomuR2State {
  prevHeld: boolean;
  holdSec: number;
  lastTapReleaseTime: number;
  isDoubleSequence: boolean;
  twoHandedActive: boolean;
  pressTarget?: { x: number; y: number; z: number } | null;
  pressUsed?: boolean;
  pressLatched?: boolean;
}

/**
 * Pure PS5 R2 gesture state machine:
 * - Single tap R2: 'single_yank' (1 hand yanks enemy/item toward you)
 * - Hold R2: 'single_pull' (1 hand pulls you to enemy/tree/building)
 * - Double-tap R2: 'double_yank' (2 hands yank heavy enemy toward you)
 * - Double-tap R2 & hold: 'double_slingshot' (2 hands super-slingshot pull)
 */
export function stepGomuR2Gesture(params: {
  state: GomuR2State;
  held: boolean;
  dt: number;
  elapsedTime: number;
  grounded?: boolean;
  target?: { x: number; y: number; z: number } | null;
  latched?: boolean;
}): { next: GomuR2State; action: GomuR2Action; releaseLaunch: boolean; canStartLatch: boolean } {
  const { state, held, dt, elapsedTime } = params;
  const grounded = params.grounded ?? true;
  const justPressed = held && !state.prevHeld;
  const justReleased = !held && state.prevHeld;

  let holdSec = state.holdSec;
  let lastTapReleaseTime = state.lastTapReleaseTime;
  let isDoubleSequence = state.isDoubleSequence;
  let pressTarget = state.pressTarget ?? null;
  let pressUsed = Boolean(state.pressUsed);
  let pressLatched = Boolean(state.pressLatched);
  let action: GomuR2Action = 'none';
  let releaseLaunch = false;
  let canStartLatch = false;

  if (justPressed) {
    holdSec = 0;
    isDoubleSequence = elapsedTime - lastTapReleaseTime <= GOMU_R2_DOUBLE_TAP_WINDOW_SEC;
    pressTarget = params.target ?? null;
    pressLatched = false;
    pressUsed = !pressTarget;
    if (!grounded && pressTarget && !params.latched) {
      action = isDoubleSequence ? 'double_slingshot' : 'single_pull';
      canStartLatch = true;
    }
  } else if (held) {
    holdSec += dt;
    if (holdSec >= GOMU_R2_HOLD_THRESHOLD_SEC) {
      action = isDoubleSequence ? 'double_slingshot' : 'single_pull';
      canStartLatch = Boolean(pressTarget) && !pressUsed;
    }
  } else if (justReleased) {
    if (holdSec < GOMU_R2_HOLD_THRESHOLD_SEC) {
      if (!(pressLatched && !grounded)) {
        action = isDoubleSequence ? 'double_yank' : 'single_yank';
      }
      lastTapReleaseTime = isDoubleSequence ? -10 : elapsedTime;
    } else if (isDoubleSequence) {
      // Releasing a double-tap-hold fires the 2-hand slingshot launch!
      releaseLaunch = true;
      lastTapReleaseTime = -10;
    }
    holdSec = 0;
    isDoubleSequence = false;
    pressUsed = false;
    pressLatched = false;
    pressTarget = null;
  }

  if (params.latched) {
    pressUsed = true;
    pressLatched = true;
  }

  return {
    next: {
      prevHeld: held,
      holdSec,
      lastTapReleaseTime,
      isDoubleSequence,
      twoHandedActive: isDoubleSequence && held,
      pressTarget,
      pressUsed,
      pressLatched,
    },
    action,
    releaseLaunch,
    canStartLatch,
  };
}

export type GomuGrabKind = 'scenery' | 'enemy' | 'rock';

export function gomuGrabEffect(kind: GomuGrabKind): 'move-character' | 'move-target' {
  switch (kind) {
    case 'scenery':
      return 'move-character';
    case 'enemy':
    case 'rock':
      return 'move-target';
    default: {
      const exhaustive: never = kind;
      return exhaustive;
    }
  }
}

export interface GomuArmHold {
  grabbed: boolean;
  kind: GomuGrabKind | null;
  target: { x: number; y: number; z: number } | null;
}

/** Scenery grabs pull the captain. One arm pulls to that point. Two arms pull to the midpoint. */
export function gomuAimSceneryPullTarget(arms: {
  right: GomuArmHold;
  left: GomuArmHold;
}): { x: number; y: number; z: number } | null {
  const points = [arms.right, arms.left]
    .filter((arm) => arm.grabbed && arm.kind === 'scenery' && arm.target)
    .map((arm) => arm.target!);
  if (points.length === 0) return null;
  if (points.length === 1) return { ...points[0] };
  return {
    x: (points[0].x + points[1].x) / 2,
    y: (points[0].y + points[1].y) / 2,
    z: (points[0].z + points[1].z) / 2,
  };
}

/** Hold stretch stays on walking. Two opposite arms keep the taut grab, not the slack midpoint. */
export function gomuSceneryHoldAnchor(
  playerPos: Vec3Like,
  arms: {
    right: GomuArmHold;
    left: GomuArmHold;
  },
): { x: number; y: number; z: number } | null {
  const points = [arms.right, arms.left]
    .filter((arm) => arm.grabbed && arm.kind === 'scenery' && arm.target)
    .map((arm) => arm.target!);
  if (points.length === 0) return null;
  if (points.length === 1) return { ...points[0] };
  let best = points[0];
  let bestDist = Math.hypot(best.x - playerPos.x, best.y - playerPos.y, best.z - playerPos.z);
  for (let i = 1; i < points.length; i += 1) {
    const point = points[i];
    const dist = Math.hypot(point.x - playerPos.x, point.y - playerPos.y, point.z - playerPos.z);
    if (dist > bestDist) {
      best = point;
      bestDist = dist;
    }
  }
  return { ...best };
}

/** While a scenery hold is active, only walk moves the captain. Spring pull stays off the body. */
export function gomuHoldWalkDelta(params: {
  walkDx: number;
  walkDz: number;
  springVx: number;
  springVz: number;
  dt: number;
  grappleActive: boolean;
}): { dx: number; dz: number } {
  if (params.grappleActive) {
    return { dx: params.walkDx, dz: params.walkDz };
  }
  return {
    dx: params.walkDx + params.springVx * params.dt,
    dz: params.walkDz + params.springVz * params.dt,
  };
}

export const GOMU_LAUNCH_RELEASE_SEC = 0.14;

/** Short release toward the facing launch numbers. Carry and gravity take over after this window. */
export function stepGomuLaunchRelease(params: {
  vel: { x: number; y: number; z: number };
  target: { vx: number; vy: number; vz: number };
  left: number;
  dt: number;
}): { vel: { x: number; y: number; z: number }; left: number; done: boolean } {
  const left = Math.max(0, params.left);
  const alpha = left <= 1e-6 ? 1 : Math.min(1, params.dt / left);
  const nextLeft = Math.max(0, left - params.dt);
  return {
    vel: {
      x: params.vel.x + (params.target.vx - params.vel.x) * alpha,
      y: params.vel.y + (params.target.vy - params.vel.y) * alpha,
      z: params.vel.z + (params.target.vz - params.vel.z) * alpha,
    },
    left: nextLeft,
    done: nextLeft <= 0,
  };
}

export function launchGrabbedEnemy(params: {
  enemy: { x: number; z: number };
  aimX: number;
  aimZ: number;
  speed: number;
}): { x: number; z: number; vx: number; vz: number } {
  const len = Math.hypot(params.aimX, params.aimZ) || 1;
  return {
    x: params.enemy.x,
    z: params.enemy.z,
    vx: (params.aimX / len) * params.speed,
    vz: (params.aimZ / len) * params.speed,
  };
}

export type GomuArmId = 'right' | 'left';

export interface GomuArmGrab {
  grabbed: boolean;
}

export interface GomuAimState {
  arms: Record<GomuArmId, GomuArmGrab>;
  firePrevHeld: boolean;
  holdSec: number;
  pressArm: GomuArmId | null;
}

export interface GomuArmTriggerState {
  prevHeld: boolean;
  holdSec: number;
}

export type GomuArmTriggerEvent = 'none' | 'press' | 'hold' | 'tap' | 'release';

export function emptyGomuArmTrigger(): GomuArmTriggerState {
  return { prevHeld: false, holdSec: 0 };
}

/** One trigger owns one arm. Tap under 0.22 s yanks. Hold lasts only while the trigger stays down. */
export function stepGomuArmTrigger(params: {
  state: GomuArmTriggerState;
  held: boolean;
  dt: number;
}): { next: GomuArmTriggerState; event: GomuArmTriggerEvent; grabbed: boolean } {
  const justPressed = params.held && !params.state.prevHeld;
  const justReleased = !params.held && params.state.prevHeld;
  let holdSec = params.state.holdSec;
  let event: GomuArmTriggerEvent = 'none';
  if (justPressed) {
    holdSec = 0;
    event = 'press';
  } else if (params.held) {
    holdSec += params.dt;
    event = holdSec >= GOMU_R2_HOLD_THRESHOLD_SEC ? 'hold' : 'none';
  } else if (justReleased) {
    event = holdSec < GOMU_R2_HOLD_THRESHOLD_SEC ? 'tap' : 'release';
    holdSec = 0;
  }
  return {
    next: { prevHeld: params.held, holdSec },
    event,
    grabbed: params.held,
  };
}

export interface GomuSlingTuning {
  launchStrength: number;
  windBackScale: number;
  bothArmBoost: number;
}

export const GOMU_SLING_TUNING_KEY = 'jahpiece_gomu_sling_tuning_v1';

export const DEFAULT_GOMU_SLING_TUNING: GomuSlingTuning = {
  launchStrength: 16,
  windBackScale: 0.28,
  bothArmBoost: 1.7,
};

export function clampGomuSlingTuning(raw: Partial<GomuSlingTuning> | null | undefined): GomuSlingTuning {
  const launchStrength = Number(raw?.launchStrength);
  const windBackScale = Number(raw?.windBackScale);
  const bothArmBoost = Number(raw?.bothArmBoost);
  return {
    launchStrength: Number.isFinite(launchStrength)
      ? Math.max(4, Math.min(40, launchStrength))
      : DEFAULT_GOMU_SLING_TUNING.launchStrength,
    windBackScale: Number.isFinite(windBackScale)
      ? Math.max(0, Math.min(1.2, windBackScale))
      : DEFAULT_GOMU_SLING_TUNING.windBackScale,
    bothArmBoost: Number.isFinite(bothArmBoost)
      ? Math.max(1, Math.min(3.5, bothArmBoost))
      : DEFAULT_GOMU_SLING_TUNING.bothArmBoost,
  };
}

export function loadGomuSlingTuning(): GomuSlingTuning {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return { ...DEFAULT_GOMU_SLING_TUNING };
    const raw = window.localStorage.getItem(GOMU_SLING_TUNING_KEY);
    if (!raw) return { ...DEFAULT_GOMU_SLING_TUNING };
    return clampGomuSlingTuning(JSON.parse(raw) as Partial<GomuSlingTuning>);
  } catch {
    return { ...DEFAULT_GOMU_SLING_TUNING };
  }
}

export function saveGomuSlingTuning(tuning: GomuSlingTuning): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(GOMU_SLING_TUNING_KEY, JSON.stringify(clampGomuSlingTuning(tuning)));
  } catch {
    // Ignore storage quota or restricted-iframe errors
  }
}

export function exportGomuSlingTuning(tuning: GomuSlingTuning = loadGomuSlingTuning()): string {
  return JSON.stringify(clampGomuSlingTuning(tuning), null, 2);
}

/** Highest held grab above the captain's feet. A tree or roof grab sits higher than a rock. */
export function gomuHeldGrabHeight(
  playerY: number,
  arms: {
    left: { grabbed: boolean; target: { y: number } | null };
    right: { grabbed: boolean; target: { y: number } | null };
  },
): number {
  let highest = playerY;
  for (const arm of [arms.left, arms.right]) {
    if (arm.grabbed && arm.target) highest = Math.max(highest, arm.target.y);
  }
  return Math.max(0, highest - playerY);
}

export function computeGomuForwardLaunch(params: {
  yaw: number;
  tension: number;
  charge: number;
  bothArms?: boolean;
  grabHeight?: number;
  tuning?: GomuSlingTuning;
}): { vx: number; vy: number; vz: number } {
  const tuning = clampGomuSlingTuning(params.tuning ?? DEFAULT_GOMU_SLING_TUNING);
  const wind = Math.max(0, params.tension) * tuning.windBackScale;
  const arms = params.bothArms ? tuning.bothArmBoost : 1;
  const scale = (0.85 + wind + Math.max(0, params.charge) * 1.15) * arms;
  const speed = tuning.launchStrength * scale;
  const grabUp = Math.max(0, params.grabHeight ?? 0);
  // Lift grows with grab height. A harder sling also climbs more so the arc still clears rising ground.
  const heightLift = grabUp * (1.35 + Math.min(1.6, scale * 0.28));
  return {
    vx: Math.sin(params.yaw) * speed,
    vy: GOMU_SLINGSHOT_UPWARD_BOOST * Math.min(1.8, scale) + heightLift,
    vz: Math.cos(params.yaw) * speed,
  };
}

export function gomuArmShoulderOffset(
  armId: GomuArmId,
  yaw: number,
  reach = 0.225,
): { x: number; z: number } {
  const rightX = -Math.cos(yaw) * reach;
  const rightZ = Math.sin(yaw) * reach;
  switch (armId) {
    case 'right':
      return { x: rightX, z: rightZ };
    case 'left':
      return { x: -rightX, z: -rightZ };
    default: {
      const exhaustive: never = armId;
      return exhaustive;
    }
  }
}

export function gomuSightHudPoint(params: {
  armHeld: boolean;
  targetNdc: { x: number; y: number } | null;
}): { locked: boolean; leftPct: number; topPct: number } {
  if (!params.armHeld || !params.targetNdc) {
    return { locked: false, leftPct: 50, topPct: 38 };
  }
  return {
    locked: true,
    leftPct: ((params.targetNdc.x + 1) / 2) * 100,
    topPct: ((1 - params.targetNdc.y) / 2) * 100,
  };
}

export function stepGomuThrowAim(params: {
  facingYaw: number;
  aimYaw: number;
  aimPitch: number;
  stickX: number;
  stickY: number;
  dt: number;
}): { aimYaw: number; aimPitch: number } {
  if (Math.abs(params.stickX) < 0.08 && Math.abs(params.stickY) < 0.08) {
    return { aimYaw: params.facingYaw, aimPitch: params.aimPitch };
  }
  return {
    aimYaw: params.aimYaw + params.stickX * 2.4 * params.dt,
    aimPitch: Math.max(-0.4, Math.min(0.9, params.aimPitch + params.stickY * 1.4 * params.dt)),
  };
}

export function computeGomuRockThrow(params: {
  facingYaw: number;
  aimYaw: number;
  aimPitch: number;
  speed: number;
}): { vx: number; vy: number; vz: number } {
  const yaw = params.aimYaw;
  const pitch = params.aimPitch;
  const horiz = Math.cos(pitch) * params.speed;
  return {
    vx: Math.sin(yaw) * horiz,
    vy: 6 + Math.sin(pitch) * params.speed * 0.45,
    vz: Math.cos(yaw) * horiz,
  };
}

export function computeGomuItemFlick(params: {
  facingYaw: number;
  aimYaw: number;
  aimPitch: number;
  speed: number;
}): { vx: number; vy: number; vz: number } {
  return computeGomuRockThrow(params);
}

export function stepGomuAimGesture(params: {
  aimHeld: boolean;
  fireHeld: boolean;
  fireJustPressed: boolean;
  arms: Record<GomuArmId, GomuArmGrab>;
  firePrevHeld?: boolean;
  fireJustReleased?: boolean;
  holdSec?: number;
  pressArm?: GomuArmId | null;
  dt?: number;
}): {
  next: GomuAimState;
  fireArm: GomuArmId | null;
  releaseAll: boolean;
  tapSling: boolean;
} {
  const arms = {
    right: { grabbed: params.arms.right.grabbed },
    left: { grabbed: params.arms.left.grabbed },
  };
  const fireJustReleased =
    params.fireJustReleased ?? (Boolean(params.firePrevHeld) && !params.fireHeld);
  let holdSec = params.holdSec ?? 0;
  let pressArm = params.pressArm ?? null;
  if (!params.aimHeld) {
    return {
      next: {
        arms: { right: { grabbed: false }, left: { grabbed: false } },
        firePrevHeld: params.fireHeld,
        holdSec: 0,
        pressArm: null,
      },
      fireArm: null,
      releaseAll: arms.right.grabbed || arms.left.grabbed,
      tapSling: false,
    };
  }

  let fireArm: GomuArmId | null = null;
  if (params.fireJustPressed) {
    holdSec = 0;
    if (!arms.right.grabbed) {
      arms.right.grabbed = true;
      fireArm = 'right';
    } else if (!arms.left.grabbed) {
      arms.left.grabbed = true;
      fireArm = 'left';
    }
    pressArm = fireArm;
  } else if (params.fireHeld) {
    holdSec += params.dt ?? 0;
  }

  let tapSling = false;
  if (fireJustReleased && holdSec < GOMU_R2_HOLD_THRESHOLD_SEC && pressArm) {
    tapSling = arms[pressArm].grabbed;
    arms[pressArm].grabbed = false;
    holdSec = 0;
    pressArm = null;
  } else if (fireJustReleased) {
    holdSec = 0;
    pressArm = null;
  }

  return {
    next: { arms, firePrevHeld: params.fireHeld, holdSec, pressArm },
    fireArm,
    releaseAll: false,
    tapSling,
  };
}

export function gomuDrawnArms(arms: {
  right: { grabbed: boolean; target: { x: number; y: number; z: number } | null };
  left: { grabbed: boolean; target: { x: number; y: number; z: number } | null };
}): { id: GomuArmId; target: { x: number; y: number; z: number } }[] {
  const drawn: { id: GomuArmId; target: { x: number; y: number; z: number } }[] = [];
  if (arms.right.grabbed && arms.right.target) drawn.push({ id: 'right', target: { ...arms.right.target } });
  if (arms.left.grabbed && arms.left.target) drawn.push({ id: 'left', target: { ...arms.left.target } });
  return drawn;
}

export function gomuAimSightPoint(
  playerPos: Vec3Like,
  yaw: number,
  aheadM = GOMU_AIM_SIGHT_AHEAD_M,
): Vec3Like {
  return {
    x: playerPos.x + Math.sin(yaw) * aheadM,
    y: playerPos.y + 1.15,
    z: playerPos.z + Math.cos(yaw) * aheadM,
  };
}

export function gomuSelectedRingLook(selected: boolean): { color: string; scale: number } {
  return selected ? { color: '#22c55e', scale: 2.35 } : { color: '#f59e0b', scale: 1.55 };
}

export function gomuShouldDropArms(params: {
  arms: {
    right: { grabbed: boolean; kind: GomuGrabKind | null; rockId: string | null };
    left: { grabbed: boolean; kind: GomuGrabKind | null; rockId: string | null };
  };
  heldRock: { id: string; held: boolean } | null;
}): boolean {
  const holdingRock = [params.arms.right, params.arms.left].some(
    (arm) => arm.grabbed && arm.kind === 'rock',
  );
  if (!holdingRock) return false;
  return !params.heldRock?.held;
}

export function gomuRockGrabKeepsWorldPose(rock: Vec3Like): Vec3Like {
  return { x: rock.x, y: rock.y, z: rock.z };
}

export function stepGomuLaunchCharge(params: {
  holdingTarget: boolean;
  jumpHeld: boolean;
  jumpJustReleased: boolean;
  charge: number;
  walkingBack: boolean;
  dt: number;
}): { charge: number; fire: boolean } {
  if (!params.holdingTarget) return { charge: 0, fire: false };
  if (params.jumpHeld) {
    const add = params.walkingBack ? params.dt * 1.8 : params.dt * 0.35;
    return { charge: Math.min(1.5, params.charge + add), fire: false };
  }
  if (params.jumpJustReleased && params.charge > 0) {
    return { charge: 0, fire: true };
  }
  return { charge: params.charge, fire: false };
}

export function gomuLaunchHitsEnemy(params: {
  playerPos: Vec3Like;
  speed: number;
  enemy: { x: number; y: number; z: number; hp: number };
}): boolean {
  if (params.enemy.hp <= 0 || params.speed < GOMU_LAUNCH_HIT_SPEED) return false;
  return (
    Math.hypot(
      params.enemy.x - params.playerPos.x,
      params.enemy.y - params.playerPos.y,
      params.enemy.z - params.playerPos.z,
    ) <= GOMU_LAUNCH_HIT_RADIUS_M
  );
}
