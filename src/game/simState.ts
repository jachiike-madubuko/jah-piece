/**
 * High-frequency mutable 3D simulation state read/written inside the R3F frame loop.
 * Decoupled from React/Zustand so 60Hz kinematics never trigger React reconciliation.
 */

import {
  HydrodynamicsBody,
  createInitialHydrodynamicsBody,
} from './openSeaNavalEngine';
import type { GearState, GomuAimState, GomuArmTriggerState, GomuR2State, WorldGrappleAnchor } from './gomuCombat';

export type MovementMode = 'walk' | 'run' | 'jump' | 'climb' | 'glide' | 'swim' | 'sail';

/** Crew meshes render at half world scale so islands, trees, and buildings read 2x larger. */
export const CHARACTER_SCALE = 0.5;
export const CHARACTER_FOCUS_Y = 1.85 * CHARACTER_SCALE;
export const CHARACTER_ARM_Y = 1.25 * CHARACTER_SCALE;
export const CHARACTER_ATTACH_Y = 1.4 * CHARACTER_SCALE;
export const CHARACTER_HIT_Y = 1.2 * CHARACTER_SCALE;

export type CompanionBehavior = 'roam' | 'gather' | 'combat' | 'deck' | 'ko' | 'split_mission' | 'returning';

export interface CompanionSimState {
  crewId: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  walkDistance: number;
  behavior: CompanionBehavior;
  wanderAngle: number;
  wanderTimer: number;
  gatherTargetNodeId: string | null;
  gatherTimer: number;
  attackCooldown: number;
  hitFlashTimer: number;
  lungeTimer: number;
  kbVx?: number;
  kbVz?: number;
}

export interface SimWorldState {
  playerPos: { x: number; y: number; z: number };
  playerVel: { x: number; y: number; z: number };
  playerKnockbackVel: { x: number; z: number };
  playerYaw: number;
  playerMode: MovementMode;
  playerGrounded: boolean;
  coyoteTimer: number;
  jumpBufferTimer: number;
  walkDistance: number;

  shipPos: { x: number; y: number; z: number };
  shipYaw: number;
  shipSpeed: number;
  shipPitch: number;
  shipRoll: number;
  sailOpen: boolean;
  shipHydro: HydrodynamicsBody;

  patrolPos: { x: number; y: number; z: number };
  patrolYaw: number;
  patrolPhase: number;
  patrolChasing: boolean;
  patrolInterceptCooldown: number;

  cameraYaw: number;
  manualCameraYawOffset: number;
  cameraPitch: number;
  cameraZoom: number;
  cameraShake: number;

  staminaLive: number;
  maxStaminaLive: number;
  elapsedTime: number;

  // Visible Crimson Wake / Saga II Rival Flagship patrolling the sea lanes
  rivalPos: { x: number; y: number; z: number };
  rivalYaw: number;
  rivalPhase: number;

  seaGatePushToastCooldown: number;

  // High-speed DBZ dodge dash state
  dodgeDashTimer: number;
  dodgeDirX: number;
  dodgeDirZ: number;
  dodgeDashSpeed: number;

  // Live 3D open-world combat aiming & melee preview state
  freeAimWorldPos: { x: number; y: number; z: number } | null;
  isPlayerMoving: boolean;
  hoveredPreviewSlot: 'J' | 'K' | 'L' | 'I' | null;

  // Boss Encounter Mode transient aerial/dodge/hit-stun/containment fields
  bossJumpsUsed: number;
  bossAirDashesUsed: number;
  bossDodgeRecoveryTimer: number;
  bossHitStunTimer: number;
  bossFlipActive: boolean;
  bossFlipPeakTimer: number;
  bossMidAirHoverTimer: number;
  bossLastDoubleJumpTime: number;
  bossLastGroundDodgeTime: number;
  bossSlowMoTimer: number;
  bossLeashStrideTimer: number;
  bossOutsideHardRingTimer: number;

  // Gomu-Gomu (Gumi no Fruit) Gear, Elastic Grapple, Combo & Gatling Flurry transient state
  gomuGear: GearState;
  gomuGrappleActive: boolean;
  gomuGrappleAnchor: { x: number; y: number; z: number } | null;
  gomuArmVisualTimer: number;
  gomuArmEndPos: { x: number; y: number; z: number } | null;
  gomuArmMode: 'pistol' | 'gatling' | 'bazooka' | 'rocket' | null;
  gomuSpringBackDist: number;
  gomuComboStep: number;
  gomuComboLastHitTime: number;
  blockHeld: boolean;
  blockPressedAt: number;
  gomuGatlingHitsLeft: number;
  gomuGatlingTickTimer: number;
  gomuGatlingTargetId: string | null;
  gomuTwoHanded: boolean;
  gomuR2: GomuR2State;
  gomuSoftLockPos: { x: number; y: number; z: number } | null;
  gomuAimTarget: { x: number; y: number; z: number; kind: 'enemy' | 'scenery' | 'rock'; id: string | null } | null;
  gomuAiming: boolean;
  gomuArmHeld: boolean;
  gomuSightNdc: { x: number; y: number } | null;
  gomuTension: number;
  gomuLaunchCharge: number;
  gomuLaunchRelease: { vx: number; vy: number; vz: number; left: number } | null;
  gomuLaunchStruck: string[];
  gomuHeldRock: {
    id: string;
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    held: boolean;
  } | null;
  gomuAim: GomuAimState;
  gomuLeftArm: GomuArmTriggerState;
  gomuRightArm: GomuArmTriggerState;
  gomuThrowAimYaw: number;
  gomuThrowAimPitch: number;
  gomuArms: {
    right: {
      grabbed: boolean;
      kind: 'scenery' | 'enemy' | 'rock' | null;
      enemyId: string | null;
      rockId: string | null;
      target: { x: number; y: number; z: number } | null;
    };
    left: {
      grabbed: boolean;
      kind: 'scenery' | 'enemy' | 'rock' | null;
      enemyId: string | null;
      rockId: string | null;
      target: { x: number; y: number; z: number } | null;
    };
  };
  escapeForkKey: string;
  escapeForks: Array<{ id: string; x: number; y: number; z: number }>;
  escapeForkLock: boolean;
  grappleAnchorsByIsland: Record<string, WorldGrappleAnchor[]>;

  // Live 3D roaming & combat crew companions (keyed by CrewMemberData.id)
  companions: Record<string, CompanionSimState>;
}

export function createInitialSimState(): SimWorldState {
  return {
    // Spawn on enlarged Windward Cay landing zone facing inland toward Blossom Valley, Plateau & Amber Crest Mountain
    playerPos: { x: 0, y: 1.5, z: 76 },
    playerVel: { x: 0, y: 0, z: 0 },
    playerKnockbackVel: { x: 0, z: 0 },
    playerYaw: Math.PI, // facing -Z (north toward Windward Beacon Lighthouse & mountains)
    playerMode: 'walk',
    playerGrounded: true,
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    walkDistance: 0,

    // Ship moored cleanly on the starboard side of enlarged Windward Cay timber dock (z=102)
    shipPos: { x: 11.5, y: 0.25, z: 107.5 },
    shipYaw: -0.35,
    shipSpeed: 0,
    shipPitch: 0,
    shipRoll: 0,
    sailOpen: false,
    shipHydro: createInitialHydrodynamicsBody(11.5, 107.5, -0.35),

    // Navy Patrol Cutter cruising east-northeast sea lane between Windward Cay, Gullrock Spit, and Saltspire
    patrolPos: { x: 205, y: 0.25, z: -18 },
    patrolYaw: 0.8,
    patrolPhase: 0,
    patrolChasing: false,
    patrolInterceptCooldown: 45,

    // Crimson Wake Rival Flagship prowling grand central-north sea lane
    rivalPos: { x: -85, y: 0.25, z: -465 },
    rivalYaw: 0.45,
    rivalPhase: 1.2,

    seaGatePushToastCooldown: 0,

    cameraYaw: 0,
    manualCameraYawOffset: 0,
    cameraPitch: 0.28,
    cameraZoom: 8.0,
    cameraShake: 0,

    staminaLive: 100,
    maxStaminaLive: 100,
    elapsedTime: 0,

    dodgeDashTimer: 0,
    dodgeDirX: 0,
    dodgeDirZ: -1,
    dodgeDashSpeed: 24,

    freeAimWorldPos: null,
    isPlayerMoving: false,
    hoveredPreviewSlot: null,

    bossJumpsUsed: 0,
    bossAirDashesUsed: 0,
    bossDodgeRecoveryTimer: 0,
    bossHitStunTimer: 0,
    bossFlipActive: false,
    bossFlipPeakTimer: 0,
    bossMidAirHoverTimer: 0,
    bossLastDoubleJumpTime: -10,
    bossLastGroundDodgeTime: -10,
    bossSlowMoTimer: 0,
    bossLeashStrideTimer: 0,
    bossOutsideHardRingTimer: 0,

    gomuGear: 'BASE',
    gomuGrappleActive: false,
    gomuGrappleAnchor: null,
    gomuArmVisualTimer: 0,
    gomuArmEndPos: null,
    gomuArmMode: null,
    gomuSpringBackDist: 0,
    gomuComboStep: 0,
    gomuComboLastHitTime: -10,
    blockHeld: false,
    blockPressedAt: -10,
    gomuGatlingHitsLeft: 0,
    gomuGatlingTickTimer: 0,
    gomuGatlingTargetId: null,
    gomuTwoHanded: false,
    gomuSoftLockPos: null,
    gomuAimTarget: null,
    gomuAiming: false,
    gomuArmHeld: false,
    gomuSightNdc: null,
    gomuTension: 0,
    gomuLaunchCharge: 0,
    gomuLaunchRelease: null,
    gomuLaunchStruck: [],
    gomuHeldRock: null,
    gomuAim: {
      arms: { right: { grabbed: false }, left: { grabbed: false } },
      firePrevHeld: false,
      holdSec: 0,
      pressArm: null,
    },
    gomuLeftArm: { prevHeld: false, holdSec: 0 },
    gomuRightArm: { prevHeld: false, holdSec: 0 },
    gomuThrowAimYaw: 0,
    gomuThrowAimPitch: 0.2,
    gomuArms: {
      right: { grabbed: false, kind: null, enemyId: null, rockId: null, target: null },
      left: { grabbed: false, kind: null, enemyId: null, rockId: null, target: null },
    },
    escapeForkKey: '',
    escapeForks: [],
    escapeForkLock: false,
    gomuR2: {
      prevHeld: false,
      holdSec: 0,
      lastTapReleaseTime: -10,
      isDoubleSequence: false,
      twoHandedActive: false,
      pressTarget: null,
      pressUsed: false,
      pressLatched: false,
    },
    grappleAnchorsByIsland: {},

    companions: {},
  };
}

export const simWorld: SimWorldState = createInitialSimState();

/**
 * Resets transient combat/aim/camera-shake simulation fields during mode transitions
 * without wiping voyage positions (playerPos, shipPos, cameraYaw, companions).
 */
export function resetTransientCombatSim(sim: SimWorldState = simWorld): void {
  sim.dodgeDashTimer = 0;
  sim.freeAimWorldPos = null;
  sim.hoveredPreviewSlot = null;
  sim.cameraShake = 0;
  sim.playerKnockbackVel = { x: 0, z: 0 };
  sim.jumpBufferTimer = 0;
  sim.isPlayerMoving = false;
  sim.bossJumpsUsed = 0;
  sim.bossAirDashesUsed = 0;
  sim.bossDodgeRecoveryTimer = 0;
  sim.bossHitStunTimer = 0;
  sim.bossFlipActive = false;
  sim.bossFlipPeakTimer = 0;
  sim.bossMidAirHoverTimer = 0;
  sim.bossLastDoubleJumpTime = -10;
  sim.bossLastGroundDodgeTime = -10;
  sim.bossSlowMoTimer = 0;
  sim.bossLeashStrideTimer = 0;
  sim.bossOutsideHardRingTimer = 0;
  sim.gomuGrappleActive = false;
  sim.gomuGrappleAnchor = null;
  sim.gomuArmVisualTimer = 0;
  sim.gomuArmEndPos = null;
  sim.gomuArmMode = null;
  sim.gomuSpringBackDist = 0;
  sim.gomuComboStep = 0;
  sim.gomuComboLastHitTime = -10;
  sim.blockHeld = false;
  sim.blockPressedAt = -10;
  sim.gomuGatlingHitsLeft = 0;
  sim.gomuGatlingTickTimer = 0;
  sim.gomuGatlingTargetId = null;
  sim.gomuTwoHanded = false;
  sim.gomuSoftLockPos = null;
  sim.gomuAimTarget = null;
  sim.gomuAiming = false;
  sim.gomuArmHeld = false;
  sim.gomuSightNdc = null;
  sim.gomuTension = 0;
  sim.gomuLaunchCharge = 0;
  sim.gomuLaunchRelease = null;
  sim.gomuLaunchStruck = [];
  sim.gomuHeldRock = null;
  sim.gomuAim = {
    arms: { right: { grabbed: false }, left: { grabbed: false } },
    firePrevHeld: false,
    holdSec: 0,
    pressArm: null,
  };
  sim.gomuLeftArm = { prevHeld: false, holdSec: 0 };
  sim.gomuRightArm = { prevHeld: false, holdSec: 0 };
  sim.gomuThrowAimYaw = 0;
  sim.gomuThrowAimPitch = 0.2;
  sim.gomuArms = {
    right: { grabbed: false, kind: null, enemyId: null, rockId: null, target: null },
    left: { grabbed: false, kind: null, enemyId: null, rockId: null, target: null },
  };
  sim.gomuR2 = {
    prevHeld: false,
    holdSec: 0,
    lastTapReleaseTime: -10,
    isDoubleSequence: false,
    twoHandedActive: false,
    pressTarget: null,
    pressUsed: false,
    pressLatched: false,
  };
}

