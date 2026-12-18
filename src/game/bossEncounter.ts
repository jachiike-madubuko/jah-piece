/**
 * ============================================================================
 * C1-5: BOSS ENCOUNTER MODE — PURE ENGINE, BLUEPRINTS & CONTRACTS
 * ============================================================================
 * Zero DOM / Three.js / Zustand imports so Node tests run directly.
 *
 * Architectural contract:
 *  - No AppPhase = 'boss'. BossEncounterRuntime is an overlay attached to
 *    OpenWorldFightState.bossEncounter and CombatState.bossEncounter.
 *  - Single source of truth for ground telegraph geometry (ring, cone, annular wave)
 *    and aerial vertical clearances shared by hit detection and 3D meshes.
 */

import type { FightingStyleId, StatusEffectId } from '../data/schema';
import {
  BOSS_ARCHETYPES,
  BossArchetypeId,
  COMBAT_FEEL_PRESETS,
  CombatFeelPresetId,
  TelegraphStyleId,
} from './variations';

export type BossPhaseIndex = 1 | 2 | 3;
export type TelegraphSegment = 'windup' | 'active' | 'recovery';
export type BossEntrySource = 'story' | 'exploration' | 'lab';

export const BOSS_ONBOARDING_TOAST =
  'Boss Arena: Read the ground tells — one clean dodge, punish recovery.';

export const BOSS_CONE_HALF_ANGLE = Math.PI * 0.34;
export const BOSS_WAVE_BAND_WIDTH = 0.9;
export const BOSS_AERIAL_CLEAR_RING_Y = 1.35;
export const BOSS_AERIAL_CLEAR_CONE_Y = 2.4;
export const BOSS_AERIAL_CLEAR_WAVE_Y = 1.15;
export const BOSS_TB_CAMERA_HEIGHT_OFFSET = 2.5;

export interface TelegraphSpec {
  id: string;
  name: string;
  style: TelegraphStyleId;
  radius: number;
  halfAngle?: number;
  bandWidth?: number;
  windupSeconds: number;
  activeSeconds: number;
  recoverySeconds: number;
  damageMult: number;
  counterplayHint: string;
}

export interface BossPhaseSpec {
  phaseIndex: BossPhaseIndex;
  name: string;
  hpThreshold: number;
  moveSpeedMult: number;
  telegraphSpeedMult: number;
  invulnOnEnterSeconds: number;
  invulnOnEnterTurns: number;
  telegraphRadiusMult: number;
  telegraphDamageMult: number;
  shout?: string;
  attackWeights?: Record<string, number>;
  strictScript?: string[];
}

export interface BossArenaSpec {
  softTetherRadius: number;
  hardRadius: number;
  bossLeashRadius: number;
  tetherSpeedMult: number;
  hardRingStuckSnapSeconds: number;
  leashMaxIframes: number;
}

export interface StaggerBreakSpec {
  staggerMax: number;
  breakDurationSeconds: number;
  breakDurationTurns: number;
  breakDamageMult: number;
  breakDefenseShred: number;
  breakUltimateBonus: number;
}

export interface BossCadenceSpec {
  minIdleSeconds: number;
  maxChainCount: number;
  forcedIdleSeconds: number;
  recoveryTurnRateMult: number;
  animeBrawlWindupCapReduction: number;
}

export interface BossDodgeCadenceSpec {
  iframeCoreSeconds: number;
  iframeMinSeconds: number;
  iframeMaxSeconds: number;
  recoverySeconds: number;
  recoverySpeedMult: number;
  staminaCost: number;
  rechargeSlowMult: number;
  perfectDodgeStagger: number;
  perfectDodgeUltimate: number;
  perfectDodgeSlowMoSeconds: number;
  failedHitStunSeconds: number;
}

export interface BossAerialKitSpec {
  maxExtraJumps: number;
  doubleJumpImpulseMult: number;
  maxAirDashes: number;
  airDashStaminaCost: number;
  airDashDistanceMult: number;
  airDashIframes: number;
  airDashHoverDuration: number;
  airDashHoverGravityMult: number;
  flipComboWindowSeconds: number;
  flipIframes: number;
  flipLandingRecoverySeconds: number;
  flipFovPunchDeg: number;
}

export interface BossUltimateMeterSpec {
  max: number;
  gains: {
    perfectDodge: number;
    basicHit: number;
    signatureHit: number;
    detonatorPayoff: number;
    primerApply: number;
    breakOpened: number;
    takingDamage: number;
    phaseTransition: number;
  };
}

export interface BossUltimateStyleSpec {
  styleId: FightingStyleId;
  name: string;
  tagline: string;
  damageDice: string;
  scalingStat: 'strength' | 'speed' | 'powerMastery' | 'willpower';
  durationSeconds: number;
  impactFraction: number;
  staggerGain: number;
  staggerOnlyInBreak?: boolean;
  applyStatus?: StatusEffectId;
  allyStatus?: StatusEffectId[];
  allyStatusRadius?: number;
  allyStatusDurationSeconds?: number;
  allyStatusDurationTurns?: number;
  defenseShred?: number;
  defenseShredSeconds?: number;
  defenseShredTurns?: number;
  partyHealPool?: number;
  cleanseOneDot?: boolean;
  selfHeatGain?: number;
  spawnStormZoneSeconds?: number;
  autoCritPresentation?: boolean;
  accentColor: string;
}

export interface BossEncounterSpec {
  id: BossArchetypeId;
  name: string;
  title: string;
  maxHp: number;
  bodyScale: number;
  hurtboxRadius: number;
  rangedCapsuleScale: number;
  phases: BossPhaseSpec[];
  telegraphs: Record<string, TelegraphSpec>;
  arena: BossArenaSpec;
  stagger: StaggerBreakSpec;
  cadence: BossCadenceSpec;
  postFight: {
    storyEncounterIds: string[];
    rivalCrewId?: string;
    allowFleeInStory: boolean;
    allowFleeInExploration: boolean;
    allowFleeInLab: boolean;
  };
}

export interface BossArenaRuntime {
  center: { x: number; y: number; z: number };
  softTetherRadius: number;
  hardRadius: number;
  bossLeashRadius: number;
  playerOutsideSoftTether: boolean;
  playerOutsideHardTimer: number;
}

export interface ActiveTelegraphRuntime {
  specId: string;
  name: string;
  style: TelegraphStyleId;
  segment: TelegraphSegment;
  elapsed: number;
  windupDuration: number;
  activeDuration: number;
  recoveryDuration: number;
  radius: number;
  halfAngle?: number;
  bandWidth?: number;
  originX: number;
  originY: number;
  originZ: number;
  yaw: number;
  damageMult: number;
  waveProgress: number;
  resolvedHit: boolean;
  perfectDodgeAwarded: boolean;
  counterplayHint: string;
}

export interface RivalBossOutcomeEvent {
  rivalCrewId: string;
  encounterId: string;
  specId: BossArchetypeId;
  outcome: 'won' | 'lost';
  resolution: 'deferred';
  timestamp: string;
}

export interface PreUltCameraSnapshot {
  lockOnEnabled: boolean;
  lockedTargetId: string | null;
  cameraYaw: number;
  cameraPitch: number;
  cameraZoom: number;
}

export interface PreUltCombatSnapshot {
  playerPos: { x: number; y: number; z: number };
  bossInvulnRemaining: number;
  attackCooldown: number;
  breakWindowRemaining: number;
}

export interface BossEncounterRuntime {
  specId: BossArchetypeId;
  encounterId: string;
  phaseIndex: BossPhaseIndex;
  staggerGauge: number;
  staggerMax: number;
  /** Remaining Break duration: seconds in Open-World, turns in Turn-Based */
  breakWindowRemaining: number;
  /** Active defense shred amount (-4 during Break or Keel-Bulwark Ultimate) */
  defenseShred: number;
  defenseShredRemaining: number;
  ultimateMeter: number;
  ultimateReady: boolean;
  ultimateCutsceneActive: boolean;
  ultimateCutsceneRemaining?: number;
  ultimateCutsceneDuration?: number;
  ultimateCutsceneStyleId?: FightingStyleId;
  ultimateCutsceneActorId?: string;
  ultimateCutsceneImpactApplied?: boolean;
  arena: BossArenaRuntime;
  activeTelegraph: ActiveTelegraphRuntime | null;
  /** Cooldown intent preserved across OW <-> TB handoff so boss never casts instantaneously on switch */
  handoffTelegraphCooldown: number;
  invulnRemaining: number;
  chainCount: number;
  idleForcedRemaining: number;
  scriptCursor: number;
  turnRateMult: number;
  hyperArmor: boolean;
  entrySource: BossEntrySource;
  rivalCrewId?: string;
  allowFlee: boolean;
  preUltCamera?: PreUltCameraSnapshot;
  preUltSnapshot?: PreUltCombatSnapshot;
  pendingRivalOutcome?: RivalBossOutcomeEvent | null;
}

// ============================================================================
// NORMATIVE TUNING CONSTANTS (CYCLE 3 LOCK-INS)
// ============================================================================

export const BOSS_STAGGER_GAINS = {
  basicHit: 4,
  signatureHit: 6,
  primerApply: 8,
  detonatorPayoff: 18,
  perfectDodge: 5,
  riposteRecovery: 12,
  braceAbsorb: 4,
} as const;

export const BOSS_DODGE_CADENCE: BossDodgeCadenceSpec = {
  iframeCoreSeconds: 0.28,
  iframeMinSeconds: 0.28,
  iframeMaxSeconds: 0.42,
  recoverySeconds: 0.22,
  recoverySpeedMult: 0.45,
  staminaCost: 12,
  rechargeSlowMult: 1.15,
  perfectDodgeStagger: 5,
  perfectDodgeUltimate: 8,
  perfectDodgeSlowMoSeconds: 0.12,
  failedHitStunSeconds: 0.35,
};

export const BOSS_AERIAL_KIT: BossAerialKitSpec = {
  maxExtraJumps: 1,
  doubleJumpImpulseMult: 0.85,
  maxAirDashes: 1,
  airDashStaminaCost: 8,
  airDashDistanceMult: 0.85,
  airDashIframes: 0.2,
  airDashHoverDuration: 0.15,
  airDashHoverGravityMult: 0.35,
  flipComboWindowSeconds: 0.1,
  flipIframes: 0.32,
  flipLandingRecoverySeconds: 0.28,
  flipFovPunchDeg: 4,
};

export const BOSS_ULTIMATE_SPEC: BossUltimateMeterSpec = {
  max: 100,
  gains: {
    perfectDodge: 8,
    basicHit: 3,
    signatureHit: 6,
    detonatorPayoff: 10,
    primerApply: 4,
    breakOpened: 15,
    takingDamage: 0,
    phaseTransition: 0,
  },
};

export const DEFAULT_BOSS_CADENCE: BossCadenceSpec = {
  minIdleSeconds: 0.35,
  maxChainCount: 2,
  forcedIdleSeconds: 0.9,
  recoveryTurnRateMult: 0.4,
  animeBrawlWindupCapReduction: 0.15,
};

// ============================================================================
// 8 CHARACTER-CUSTOM AUTO-CONNECT ULTIMATES (PRODUCTION DICE EXPRESSIONS)
// ============================================================================

export const BOSS_ULTIMATE_STYLES: Record<FightingStyleId, BossUltimateStyleSpec> = {
  'gale-oathblade': {
    styleId: 'gale-oathblade',
    name: 'Horizon Severance',
    tagline: 'Tempest-edged skyward cleave that rallies the whole crew',
    damageDice: '4d8+8',
    scalingStat: 'strength',
    durationSeconds: 3.4,
    impactFraction: 0.55,
    staggerGain: 12,
    allyStatus: ['bolstered'],
    allyStatusRadius: 8,
    allyStatusDurationSeconds: 4.0,
    allyStatusDurationTurns: 1,
    accentColor: '#3be3cf',
  },
  'twin-tide-bladesman': {
    styleId: 'twin-tide-bladesman',
    name: 'Riptide Cross-Cut',
    tagline: 'Twin crossing currents carve deep crimson wake',
    damageDice: '5d8+6',
    scalingStat: 'speed',
    durationSeconds: 3.2,
    impactFraction: 0.55,
    staggerGain: 20,
    staggerOnlyInBreak: true,
    applyStatus: 'bleeding',
    accentColor: '#38bdf8',
  },
  'weather-mage': {
    styleId: 'weather-mage',
    name: 'Grand Line Maelstrom',
    tagline: 'Barometric funnel cracks the sky and primes a storm cell',
    damageDice: '4d6+10',
    scalingStat: 'powerMastery',
    durationSeconds: 3.8,
    impactFraction: 0.55,
    staggerGain: 10,
    applyStatus: 'primed',
    spawnStormZoneSeconds: 3.0,
    accentColor: '#60a5fa',
  },
  'hearth-striker': {
    styleId: 'hearth-striker',
    name: 'Galley Inferno Kick',
    tagline: 'Superheated sky-drop ignites the deck and surges Heat',
    damageDice: '4d8+7',
    scalingStat: 'strength',
    durationSeconds: 3.3,
    impactFraction: 0.55,
    staggerGain: 10,
    applyStatus: 'burning',
    selfHeatGain: 20,
    accentColor: '#fb923c',
  },
  'keel-bulwark': {
    styleId: 'keel-bulwark',
    name: 'Ironclad Keel-Breaker',
    tagline: 'Colossal hull-cracking impact that shatters boss armor',
    damageDice: '3d10+8',
    scalingStat: 'strength',
    durationSeconds: 3.9,
    impactFraction: 0.55,
    staggerGain: 15,
    defenseShred: 4,
    defenseShredSeconds: 5.0,
    defenseShredTurns: 1,
    accentColor: '#f59e0b',
  },
  'tide-mender': {
    styleId: 'tide-mender',
    name: 'Sovereign Remedy Pulse',
    tagline: 'Restorative sea-mist heals the crew and cleanses afflictions',
    damageDice: '3d6+6',
    scalingStat: 'willpower',
    durationSeconds: 3.5,
    impactFraction: 0.55,
    staggerGain: 6,
    partyHealPool: 14,
    cleanseOneDot: true,
    accentColor: '#34d399',
  },
  'crows-nest-marksman': {
    styleId: 'crows-nest-marksman',
    name: 'Zero-Horizon Deadeye',
    tagline: 'Pinpoint rail-shot locks the weakspot with guaranteed crit impact',
    damageDice: '5d8+5',
    scalingStat: 'speed',
    durationSeconds: 3.1,
    impactFraction: 0.55,
    staggerGain: 10,
    applyStatus: 'marked',
    autoCritPresentation: true,
    accentColor: '#f4c96b',
  },
  'shanty-weaver': {
    styleId: 'shanty-weaver',
    name: 'Grand Sea Crescendo',
    tagline: 'Harmonic shockwave resonates across the arena and bolsters allies',
    damageDice: '3d8+6',
    scalingStat: 'willpower',
    durationSeconds: 3.6,
    impactFraction: 0.55,
    staggerGain: 8,
    allyStatus: ['resonating', 'bolstered'],
    allyStatusRadius: 24,
    allyStatusDurationSeconds: 4.0,
    allyStatusDurationTurns: 1,
    accentColor: '#c084fc',
  },
};

// ============================================================================
// CANONICAL VANE TITAN BLUEPRINT + REDWAKE / MARROW MAPPED STUBS
// ============================================================================

export const BOSS_ENCOUNTER_SPECS: Record<BossArchetypeId, BossEncounterSpec> = {
  vane_titan: {
    id: 'vane_titan',
    name: BOSS_ARCHETYPES.vane_titan.name,
    title: BOSS_ARCHETYPES.vane_titan.title,
    maxHp: BOSS_ARCHETYPES.vane_titan.maxHp,
    bodyScale: 1.48,
    hurtboxRadius: 0.85,
    rangedCapsuleScale: 0.9,
    telegraphs: {
      anchor_cleave: {
        id: 'anchor_cleave',
        name: 'Anchor Cleave',
        style: 'ring',
        radius: 5.8,
        windupSeconds: 1.1,
        activeSeconds: 0.2,
        recoverySeconds: 0.7,
        damageMult: 1.0,
        counterplayHint: 'Dodge [U/Ctrl] or Jump >1.4m to clear the ring',
      },
      citadel_sweep: {
        id: 'citadel_sweep',
        name: 'Citadel Sweep',
        style: 'cone',
        radius: 7.2,
        halfAngle: BOSS_CONE_HALF_ANGLE,
        windupSeconds: 0.95,
        activeSeconds: 0.25,
        recoverySeconds: 0.65,
        damageMult: 1.0,
        counterplayHint: 'Flank behind the cone or Flip [U+Space] through',
      },
      shock_band: {
        id: 'shock_band',
        name: 'Sea-Gate Shock Band',
        style: 'wave',
        radius: 12.0,
        bandWidth: BOSS_WAVE_BAND_WIDTH,
        windupSeconds: 1.25,
        activeSeconds: 0.35,
        recoverySeconds: 0.75,
        damageMult: 0.9,
        counterplayHint: 'Jump over the rim (>1.15m) or step inside the safe hollow',
      },
    },
    phases: [
      {
        phaseIndex: 1,
        name: 'Iron Wall',
        hpThreshold: 1.0,
        moveSpeedMult: 1.0,
        telegraphSpeedMult: 1.0,
        invulnOnEnterSeconds: 0,
        invulnOnEnterTurns: 0,
        telegraphRadiusMult: 1.0,
        telegraphDamageMult: 1.0,
        attackWeights: {
          anchor_cleave: 3,
          citadel_sweep: 1,
        },
      },
      {
        phaseIndex: 2,
        name: 'Sea-Gate Overdrive',
        hpThreshold: 0.7,
        moveSpeedMult: 1.24,
        telegraphSpeedMult: 0.85,
        invulnOnEnterSeconds: 1.2,
        invulnOnEnterTurns: 1,
        telegraphRadiusMult: 1.2,
        telegraphDamageMult: 1.0,
        shout: BOSS_ARCHETYPES.vane_titan.phase2Shout,
        attackWeights: {
          citadel_sweep: 3,
          shock_band: 2,
          anchor_cleave: 1,
        },
      },
      {
        phaseIndex: 3,
        name: 'Citadel Collapse',
        hpThreshold: 0.35,
        moveSpeedMult: 1.35,
        telegraphSpeedMult: 0.75,
        invulnOnEnterSeconds: 1.2,
        invulnOnEnterTurns: 1,
        telegraphRadiusMult: 1.2,
        telegraphDamageMult: 1.25,
        shout: 'CITADEL COLLAPSE — NO QUARTER ON THE SEA-GATE!',
        strictScript: ['anchor_cleave', 'citadel_sweep', 'shock_band'],
      },
    ],
    arena: {
      softTetherRadius: 22,
      hardRadius: 28,
      bossLeashRadius: 14,
      tetherSpeedMult: 0.55,
      hardRingStuckSnapSeconds: 2.0,
      leashMaxIframes: 0.4,
    },
    stagger: {
      staggerMax: 100,
      breakDurationSeconds: 3.5,
      breakDurationTurns: 1,
      breakDamageMult: 1.75,
      breakDefenseShred: 4,
      breakUltimateBonus: 15,
    },
    cadence: { ...DEFAULT_BOSS_CADENCE },
    postFight: {
      storyEncounterIds: ['enc-bastion-commander'],
      allowFleeInStory: false,
      allowFleeInExploration: true,
      allowFleeInLab: true,
    },
  },

  // Data-only mapped stub using BOSS_ARCHETYPES.redwake_duelist fields
  redwake_duelist: {
    id: 'redwake_duelist',
    name: BOSS_ARCHETYPES.redwake_duelist.name,
    title: BOSS_ARCHETYPES.redwake_duelist.title,
    maxHp: BOSS_ARCHETYPES.redwake_duelist.maxHp,
    bodyScale: 1.28,
    hurtboxRadius: 0.7,
    rangedCapsuleScale: 0.9,
    telegraphs: {
      crimson_cresent_arc: {
        id: 'crimson_cresent_arc',
        name: BOSS_ARCHETYPES.redwake_duelist.primaryTelegraphName,
        style: 'cone',
        radius: BOSS_ARCHETYPES.redwake_duelist.telegraphRadius,
        halfAngle: BOSS_CONE_HALF_ANGLE,
        windupSeconds: 0.9,
        activeSeconds: 0.22,
        recoverySeconds: 0.65,
        damageMult: 1.0,
        counterplayHint: 'Dodge through the slash cone and punish recovery',
      },
      inferno_cross_slash: {
        id: 'inferno_cross_slash',
        name: BOSS_ARCHETYPES.redwake_duelist.phase2TelegraphName,
        style: 'ring',
        radius: BOSS_ARCHETYPES.redwake_duelist.telegraphRadius,
        windupSeconds: 1.0,
        activeSeconds: 0.2,
        recoverySeconds: 0.65,
        damageMult: 1.1,
        counterplayHint: 'Jump clear or time a perfect dodge',
      },
    },
    phases: [
      {
        phaseIndex: 1,
        name: 'Crimson Duel',
        hpThreshold: 1.0,
        moveSpeedMult: 1.0,
        telegraphSpeedMult: 1.0,
        invulnOnEnterSeconds: 0,
        invulnOnEnterTurns: 0,
        telegraphRadiusMult: 1.0,
        telegraphDamageMult: 1.0,
        attackWeights: { crimson_cresent_arc: 3, inferno_cross_slash: 1 },
      },
      {
        phaseIndex: 2,
        name: 'Inferno Wake',
        hpThreshold: 0.5,
        moveSpeedMult: 1.24,
        telegraphSpeedMult: 0.85,
        invulnOnEnterSeconds: 1.2,
        invulnOnEnterTurns: 1,
        telegraphRadiusMult: 1.2,
        telegraphDamageMult: 1.15,
        shout: BOSS_ARCHETYPES.redwake_duelist.phase2Shout,
        attackWeights: { inferno_cross_slash: 2, crimson_cresent_arc: 2 },
      },
    ],
    arena: {
      softTetherRadius: 20,
      hardRadius: 24,
      bossLeashRadius: 14,
      tetherSpeedMult: 0.55,
      hardRingStuckSnapSeconds: 2.0,
      leashMaxIframes: 0.4,
    },
    stagger: {
      staggerMax: 85,
      breakDurationSeconds: 3.0,
      breakDurationTurns: 1,
      breakDamageMult: 1.75,
      breakDefenseShred: 4,
      breakUltimateBonus: 15,
    },
    cadence: { ...DEFAULT_BOSS_CADENCE },
    postFight: {
      storyEncounterIds: ['enc-cinderwake-raiders'],
      rivalCrewId: 'crimson-wake',
      allowFleeInStory: false,
      allowFleeInExploration: true,
      allowFleeInLab: true,
    },
  },

  // Data-only mapped stub using BOSS_ARCHETYPES.marrow_bulwark fields
  marrow_bulwark: {
    id: 'marrow_bulwark',
    name: BOSS_ARCHETYPES.marrow_bulwark.name,
    title: BOSS_ARCHETYPES.marrow_bulwark.title,
    maxHp: BOSS_ARCHETYPES.marrow_bulwark.maxHp,
    bodyScale: 1.38,
    hurtboxRadius: 0.8,
    rangedCapsuleScale: 0.9,
    telegraphs: {
      harbor_quake_slam: {
        id: 'harbor_quake_slam',
        name: BOSS_ARCHETYPES.marrow_bulwark.primaryTelegraphName,
        style: 'ring',
        radius: BOSS_ARCHETYPES.marrow_bulwark.telegraphRadius,
        windupSeconds: 1.2,
        activeSeconds: 0.25,
        recoverySeconds: 0.75,
        damageMult: 1.0,
        counterplayHint: 'Jump over the ground quake or evade outside the ring',
      },
      seawall_tremor_wave: {
        id: 'seawall_tremor_wave',
        name: BOSS_ARCHETYPES.marrow_bulwark.phase2TelegraphName,
        style: 'wave',
        radius: BOSS_ARCHETYPES.marrow_bulwark.telegraphRadius + 3.5,
        bandWidth: BOSS_WAVE_BAND_WIDTH,
        windupSeconds: 1.3,
        activeSeconds: 0.35,
        recoverySeconds: 0.8,
        damageMult: 1.1,
        counterplayHint: 'Jump over the expanding tremor ring or stay inside the hollow',
      },
    },
    phases: [
      {
        phaseIndex: 1,
        name: 'Iron Breakwater',
        hpThreshold: 1.0,
        moveSpeedMult: 1.0,
        telegraphSpeedMult: 1.0,
        invulnOnEnterSeconds: 0,
        invulnOnEnterTurns: 0,
        telegraphRadiusMult: 1.0,
        telegraphDamageMult: 1.0,
        attackWeights: { harbor_quake_slam: 3, seawall_tremor_wave: 1 },
      },
      {
        phaseIndex: 2,
        name: 'Seawall Quake',
        hpThreshold: 0.5,
        moveSpeedMult: 1.2,
        telegraphSpeedMult: 0.85,
        invulnOnEnterSeconds: 1.2,
        invulnOnEnterTurns: 1,
        telegraphRadiusMult: 1.2,
        telegraphDamageMult: 1.15,
        shout: BOSS_ARCHETYPES.marrow_bulwark.phase2Shout,
        attackWeights: { seawall_tremor_wave: 2, harbor_quake_slam: 2 },
      },
    ],
    arena: {
      softTetherRadius: 24,
      hardRadius: 30,
      bossLeashRadius: 14,
      tetherSpeedMult: 0.55,
      hardRingStuckSnapSeconds: 2.0,
      leashMaxIframes: 0.4,
    },
    stagger: {
      staggerMax: 120,
      breakDurationSeconds: 4.0,
      breakDurationTurns: 1,
      breakDamageMult: 1.75,
      breakDefenseShred: 4,
      breakUltimateBonus: 15,
    },
    cadence: { ...DEFAULT_BOSS_CADENCE },
    postFight: {
      storyEncounterIds: ['enc-escape-vice-admiral'],
      allowFleeInStory: false,
      allowFleeInExploration: true,
      allowFleeInLab: true,
    },
  },
};

// ============================================================================
// SHARED TELEGRAPH GEOMETRY (SINGLE SOURCE OF TRUTH FOR 3D MESH & HIT TESTS)
// ============================================================================

export function normalizeBossAngle(angle: number): number {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/** Single source of truth: visual cone sweep angle equals 2 * halfAngle. */
export function coneVisualFullAngle(halfAngle: number = BOSS_CONE_HALF_ANGLE): number {
  return halfAngle * 2;
}

export function isInsideRing(
  pos: { x: number; y?: number; z: number },
  origin: { x: number; y?: number; z: number },
  radius: number,
): boolean {
  const distXZ = Math.hypot(pos.x - origin.x, pos.z - origin.z);
  if (distXZ > radius) return false;
  if (typeof pos.y === 'number') {
    const bossY = origin.y ?? 0;
    if (pos.y > bossY + BOSS_AERIAL_CLEAR_RING_Y) return false;
  }
  return true;
}

export function isInsideCone(
  pos: { x: number; y?: number; z: number },
  origin: { x: number; y?: number; z: number },
  radius: number,
  facingYaw: number,
  halfAngle: number = BOSS_CONE_HALF_ANGLE,
): boolean {
  const dx = pos.x - origin.x;
  const dz = pos.z - origin.z;
  const distXZ = Math.hypot(dx, dz);
  if (distXZ > radius) return false;
  if (typeof pos.y === 'number') {
    const bossY = origin.y ?? 0;
    if (pos.y > bossY + BOSS_AERIAL_CLEAR_CONE_Y) return false;
  }
  if (distXZ < 0.05) return true;
  const toPlayerYaw = Math.atan2(dx, dz);
  return Math.abs(normalizeBossAngle(toPlayerYaw - facingYaw)) <= halfAngle;
}

export function isInsideWave(
  pos: { x: number; y?: number; z: number },
  origin: { x: number; y?: number; z: number },
  radius: number,
  waveProgress: number = 1.0,
  bandWidth: number = BOSS_WAVE_BAND_WIDTH,
): boolean {
  const clampedProg = Math.max(0.05, Math.min(1, waveProgress));
  const outer = radius * clampedProg;
  const inner = Math.max(0, outer - bandWidth);
  const distXZ = Math.hypot(pos.x - origin.x, pos.z - origin.z);
  if (distXZ < inner || distXZ > outer) return false;
  if (typeof pos.y === 'number') {
    const groundY = origin.y ?? 0;
    if (pos.y > groundY + BOSS_AERIAL_CLEAR_WAVE_Y) return false;
  }
  return true;
}

export function isInsideBossTelegraph(params: {
  style: TelegraphStyleId;
  origin: { x: number; y?: number; z: number };
  radius: number;
  yaw?: number;
  halfAngle?: number;
  bandWidth?: number;
  waveProgress?: number;
  pos: { x: number; y?: number; z: number };
}): boolean {
  const { style, origin, radius, yaw = 0, halfAngle, bandWidth, waveProgress = 1.0, pos } = params;
  if (style === 'cone') {
    return isInsideCone(pos, origin, radius, yaw, halfAngle ?? BOSS_CONE_HALF_ANGLE);
  }
  if (style === 'wave') {
    return isInsideWave(pos, origin, radius, waveProgress, bandWidth ?? BOSS_WAVE_BAND_WIDTH);
  }
  return isInsideRing(pos, origin, radius);
}

// ============================================================================
// ARCHETYPE INFERENCE, BLUEPRINT LOOKUP & RUNTIME CREATION
// ============================================================================

export function getBossSpec(specId: BossArchetypeId): BossEncounterSpec {
  return BOSS_ENCOUNTER_SPECS[specId] ?? BOSS_ENCOUNTER_SPECS.vane_titan;
}

export function getBossPhaseSpec(
  specId: BossArchetypeId,
  phaseIndex: BossPhaseIndex,
): BossPhaseSpec {
  const spec = getBossSpec(specId);
  return (
    spec.phases.find((p) => p.phaseIndex === phaseIndex) ??
    spec.phases[spec.phases.length - 1]
  );
}

export function getBossHurtboxRadius(specId?: BossArchetypeId): number {
  if (!specId) return 0;
  return getBossSpec(specId).hurtboxRadius;
}

export function getBossRangedCapsuleRadius(specId?: BossArchetypeId): number {
  if (!specId) return 0;
  const spec = getBossSpec(specId);
  return Number((spec.rangedCapsuleScale * spec.bodyScale).toFixed(2));
}

/**
 * Fix for main bug: matches explicit storyEncounterIds first (so `enc-bastion-commander`
 * with `enemy-navy-commander` / "Commander Vane" resolves `vane_titan` rather than
 * falling through to `marrow_bulwark`), then falls back to enemyId / enemyName heuristics.
 */
export function inferBossArchetypeId(params: {
  encounterId?: string;
  enemyId?: string;
  enemyName?: string;
  archetype?: string;
}): BossArchetypeId | undefined {
  if (params.archetype && params.archetype !== 'commander') {
    return undefined;
  }

  // 1. Explicit story encounter mapping first
  if (params.encounterId) {
    for (const spec of Object.values(BOSS_ENCOUNTER_SPECS)) {
      if (spec.postFight.storyEncounterIds.includes(params.encounterId)) {
        return spec.id;
      }
    }
  }

  // 2. Match enemyId / enemyName tokens
  const idLower = (params.enemyId ?? '').toLowerCase();
  const nameLower = (params.enemyName ?? '').toLowerCase();
  if (
    idLower.includes('vane') ||
    nameLower.includes('vane') ||
    idLower === 'enemy-navy-commander'
  ) {
    return 'vane_titan';
  }
  if (
    idLower.includes('redwake') ||
    idLower.includes('crimson') ||
    nameLower.includes('redwake') ||
    nameLower.includes('crimson')
  ) {
    return 'redwake_duelist';
  }
  if (
    idLower.includes('marrow') ||
    idLower.includes('garrick') ||
    nameLower.includes('marrow') ||
    nameLower.includes('bulwark')
  ) {
    return 'marrow_bulwark';
  }

  return params.archetype === 'commander' ? 'marrow_bulwark' : undefined;
}

export function createBossEncounterRuntime(params: {
  specId: BossArchetypeId;
  encounterId: string;
  arenaCenter: { x: number; y: number; z: number };
  entrySource: BossEntrySource;
}): BossEncounterRuntime {
  const spec = getBossSpec(params.specId);
  const allowFlee =
    params.entrySource === 'story'
      ? spec.postFight.allowFleeInStory
      : params.entrySource === 'lab'
        ? spec.postFight.allowFleeInLab
        : spec.postFight.allowFleeInExploration;

  return {
    specId: spec.id,
    encounterId: params.encounterId,
    phaseIndex: 1,
    staggerGauge: 0,
    staggerMax: spec.stagger.staggerMax,
    breakWindowRemaining: 0,
    defenseShred: 0,
    defenseShredRemaining: 0,
    ultimateMeter: 0,
    ultimateReady: false,
    ultimateCutsceneActive: false,
    arena: {
      center: { ...params.arenaCenter },
      softTetherRadius: spec.arena.softTetherRadius,
      hardRadius: spec.arena.hardRadius,
      bossLeashRadius: spec.arena.bossLeashRadius,
      playerOutsideSoftTether: false,
      playerOutsideHardTimer: 0,
    },
    activeTelegraph: null,
    handoffTelegraphCooldown: 0,
    invulnRemaining: 0,
    chainCount: 0,
    idleForcedRemaining: 0,
    scriptCursor: 0,
    turnRateMult: 1.0,
    hyperArmor: false,
    entrySource: params.entrySource,
    rivalCrewId: spec.postFight.rivalCrewId,
    allowFlee,
    pendingRivalOutcome: null,
  };
}

// ============================================================================
// DODGE CADENCE, TELEGRAPH CLOCK & PHASE TRANSITIONS
// ============================================================================

export function computeBossDodgeProfile(baseProfile: {
  maxCharges: number;
  cooldownSeconds: number;
  dashDistance: number;
  iframeSeconds: number;
}): {
  maxCharges: number;
  cooldownSeconds: number;
  dashDistance: number;
  iframeSeconds: number;
  staminaCost: number;
  recoverySeconds: number;
  recoverySpeedMult: number;
} {
  const clampedIframes = Number(
    Math.max(
      BOSS_DODGE_CADENCE.iframeMinSeconds,
      Math.min(BOSS_DODGE_CADENCE.iframeMaxSeconds, baseProfile.iframeSeconds),
    ).toFixed(2),
  );
  const cooldownSeconds = Number(
    (baseProfile.cooldownSeconds * BOSS_DODGE_CADENCE.rechargeSlowMult).toFixed(2),
  );
  return {
    maxCharges: baseProfile.maxCharges,
    cooldownSeconds,
    dashDistance: baseProfile.dashDistance,
    iframeSeconds: clampedIframes,
    staminaCost: BOSS_DODGE_CADENCE.staminaCost,
    recoverySeconds: BOSS_DODGE_CADENCE.recoverySeconds,
    recoverySpeedMult: BOSS_DODGE_CADENCE.recoverySpeedMult,
  };
}

/**
 * Computes effective windup duration: divides by feel.telegraphSpeedMult while
 * capping `anime_brawl` windup reduction at -15% so tells stay readable.
 */
export function computeEffectiveWindupSeconds(
  baseWindup: number,
  phaseTelegraphSpeedMult: number,
  feelPreset: CombatFeelPresetId = 'balanced',
): number {
  const rawFeelMult = COMBAT_FEEL_PRESETS[feelPreset].telegraphSpeedMult;
  const maxAllowedFeelMult =
    feelPreset === 'anime_brawl'
      ? 1 / (1 - DEFAULT_BOSS_CADENCE.animeBrawlWindupCapReduction)
      : rawFeelMult;
  const cappedFeelMult = Math.min(rawFeelMult, maxAllowedFeelMult);
  const scaled = (baseWindup * phaseTelegraphSpeedMult) / Math.max(0.5, cappedFeelMult);
  return Number(Math.max(0.55, scaled).toFixed(3));
}

export function pickNextBossTelegraph(params: {
  runtime: BossEncounterRuntime;
  preferredStyle?: TelegraphStyleId;
  rng?: () => number;
}): { spec: TelegraphSpec; nextScriptCursor: number } {
  const rng = params.rng ?? Math.random;
  const bossSpec = getBossSpec(params.runtime.specId);
  const phaseSpec = getBossPhaseSpec(params.runtime.specId, params.runtime.phaseIndex);
  const library = bossSpec.telegraphs;
  const allSpecs = Object.values(library);

  // Strict alternating script (Vane Phase 3: anchor_cleave -> citadel_sweep -> shock_band)
  if (phaseSpec.strictScript && phaseSpec.strictScript.length > 0) {
    const idx = params.runtime.scriptCursor % phaseSpec.strictScript.length;
    const key = phaseSpec.strictScript[idx];
    const picked = library[key] ?? allSpecs[0];
    return { spec: picked, nextScriptCursor: params.runtime.scriptCursor + 1 };
  }

  // Weighted random selection per phase
  if (phaseSpec.attackWeights && Object.keys(phaseSpec.attackWeights).length > 0) {
    const entries = Object.entries(phaseSpec.attackWeights).filter(([k, w]) => w > 0 && library[k]);
    // In Lab mode, give a mild preference if user toggled a specific style and it exists in library
    if (params.runtime.entrySource === 'lab' && params.preferredStyle) {
      const styleMatch = entries.find(([k]) => library[k].style === params.preferredStyle);
      if (styleMatch && rng() < 0.45) {
        return { spec: library[styleMatch[0]], nextScriptCursor: params.runtime.scriptCursor };
      }
    }
    const totalWeight = entries.reduce((sum, [, w]) => sum + w, 0);
    let roll = rng() * totalWeight;
    for (const [key, w] of entries) {
      roll -= w;
      if (roll <= 0) {
        return { spec: library[key], nextScriptCursor: params.runtime.scriptCursor };
      }
    }
    return { spec: library[entries[0][0]], nextScriptCursor: params.runtime.scriptCursor };
  }

  const preferred = params.preferredStyle
    ? allSpecs.find((t) => t.style === params.preferredStyle)
    : undefined;
  return { spec: preferred ?? allSpecs[0], nextScriptCursor: params.runtime.scriptCursor };
}

export function armBossTelegraph(params: {
  runtime: BossEncounterRuntime;
  telegraphSpec: TelegraphSpec;
  origin: { x: number; y: number; z: number };
  yaw: number;
  feelPreset?: CombatFeelPresetId;
  nextScriptCursor?: number;
}): BossEncounterRuntime {
  const phaseSpec = getBossPhaseSpec(params.runtime.specId, params.runtime.phaseIndex);
  const windupDuration = computeEffectiveWindupSeconds(
    params.telegraphSpec.windupSeconds,
    phaseSpec.telegraphSpeedMult,
    params.feelPreset ?? 'balanced',
  );
  const radius = Number((params.telegraphSpec.radius * phaseSpec.telegraphRadiusMult).toFixed(2));
  const damageMult = Number(
    (params.telegraphSpec.damageMult * phaseSpec.telegraphDamageMult).toFixed(2),
  );

  const activeTelegraph: ActiveTelegraphRuntime = {
    specId: params.telegraphSpec.id,
    name: params.telegraphSpec.name,
    style: params.telegraphSpec.style,
    segment: 'windup',
    elapsed: 0,
    windupDuration,
    activeDuration: params.telegraphSpec.activeSeconds,
    recoveryDuration: params.telegraphSpec.recoverySeconds,
    radius,
    halfAngle: params.telegraphSpec.halfAngle,
    bandWidth: params.telegraphSpec.bandWidth,
    originX: params.origin.x,
    originY: params.origin.y,
    originZ: params.origin.z,
    yaw: params.yaw,
    damageMult,
    waveProgress: 0.08,
    resolvedHit: false,
    perfectDodgeAwarded: false,
    counterplayHint: params.telegraphSpec.counterplayHint,
  };

  return {
    ...params.runtime,
    activeTelegraph,
    hyperArmor: true,
    turnRateMult: 1.0,
    scriptCursor: params.nextScriptCursor ?? params.runtime.scriptCursor,
  };
}

export function tickBossTelegraphSegment(
  runtime: BossEncounterRuntime,
  dt: number,
): {
  runtime: BossEncounterRuntime;
  enteredActive: boolean;
  enteredRecovery: boolean;
  finished: boolean;
} {
  const tele = runtime.activeTelegraph;
  if (!tele) {
    return { runtime, enteredActive: false, enteredRecovery: false, finished: false };
  }

  const bossSpec = getBossSpec(runtime.specId);
  let segment: TelegraphSegment = tele.segment;
  let elapsed = tele.elapsed + dt;
  let enteredActive = false;
  let enteredRecovery = false;
  let finished = false;
  let waveProgress = tele.waveProgress;

  if (segment === 'windup') {
    if (tele.style === 'wave') {
      waveProgress = Math.max(0.08, Math.min(0.95, elapsed / Math.max(0.1, tele.windupDuration)));
    }
    if (elapsed >= tele.windupDuration) {
      segment = 'active';
      elapsed = elapsed - tele.windupDuration;
      enteredActive = true;
      if (tele.style === 'wave') waveProgress = 0.72;
    }
  }

  if (segment === 'active') {
    if (tele.style === 'wave') {
      waveProgress = Math.max(
        0.55,
        Math.min(1.0, 0.55 + (elapsed / Math.max(0.08, tele.activeDuration)) * 0.45),
      );
    }
    if (elapsed >= tele.activeDuration) {
      segment = 'recovery';
      elapsed = elapsed - tele.activeDuration;
      enteredRecovery = true;
      if (tele.style === 'wave') waveProgress = 1.0;
    }
  }

  if (segment === 'recovery') {
    if (elapsed >= tele.recoveryDuration) {
      finished = true;
    }
  }

  if (finished) {
    const nextChain = runtime.chainCount + 1;
    const hitCap = nextChain >= bossSpec.cadence.maxChainCount;
    return {
      enteredActive,
      enteredRecovery,
      finished: true,
      runtime: {
        ...runtime,
        activeTelegraph: null,
        hyperArmor: false,
        turnRateMult: 1.0,
        chainCount: hitCap ? 0 : nextChain,
        idleForcedRemaining: hitCap
          ? bossSpec.cadence.forcedIdleSeconds
          : Math.max(runtime.idleForcedRemaining, bossSpec.cadence.minIdleSeconds),
      },
    };
  }

  return {
    enteredActive,
    enteredRecovery,
    finished: false,
    runtime: {
      ...runtime,
      hyperArmor: segment === 'windup' || segment === 'active',
      turnRateMult: segment === 'recovery' ? bossSpec.cadence.recoveryTurnRateMult : 1.0,
      activeTelegraph: {
        ...tele,
        segment,
        elapsed,
        waveProgress,
      },
    },
  };
}

export function getTargetPhaseForHpRatio(
  specId: BossArchetypeId,
  hpRatio: number,
): BossPhaseIndex {
  const spec = getBossSpec(specId);
  let target: BossPhaseIndex = 1;
  for (const p of spec.phases) {
    if (hpRatio <= p.hpThreshold && p.phaseIndex > target) {
      target = p.phaseIndex;
    }
  }
  return target;
}

/**
 * Evaluates & applies phase threshold transitions (e.g. Vane <= 70% -> P2, <= 35% -> P3).
 * Guardrails:
 *  - Sets invulnRemaining = 1.2s (OW) / 1 turn (TB)
 *  - Cancels active telegraph with no damage
 *  - Ends active Break WITHOUT resetting staggerGauge
 *  - Resets chainCount and awards 0 Ultimate (phase transition +0)
 */
export function applyBossPhaseTransition(params: {
  runtime: BossEncounterRuntime;
  hp: number;
  maxHp: number;
  mode: 'open-world' | 'turn-based';
  bossPos?: { x: number; z: number };
}): {
  runtime: BossEncounterRuntime;
  transitioned: boolean;
  newPhase?: BossPhaseSpec;
  shouldSnapTowardCenter: boolean;
} {
  if (params.hp <= 0 || params.maxHp <= 0) {
    return { runtime: params.runtime, transitioned: false, shouldSnapTowardCenter: false };
  }
  const ratio = params.hp / params.maxHp;
  const targetPhase = getTargetPhaseForHpRatio(params.runtime.specId, ratio);
  if (targetPhase <= params.runtime.phaseIndex) {
    return { runtime: params.runtime, transitioned: false, shouldSnapTowardCenter: false };
  }

  const newPhase = getBossPhaseSpec(params.runtime.specId, targetPhase);
  const outsideSoft = params.bossPos
    ? Math.hypot(
        params.bossPos.x - params.runtime.arena.center.x,
        params.bossPos.z - params.runtime.arena.center.z,
      ) > params.runtime.arena.softTetherRadius
    : false;

  const invuln =
    params.mode === 'turn-based'
      ? newPhase.invulnOnEnterTurns
      : newPhase.invulnOnEnterSeconds;

  return {
    transitioned: true,
    newPhase,
    shouldSnapTowardCenter: outsideSoft,
    runtime: {
      ...params.runtime,
      phaseIndex: targetPhase,
      invulnRemaining: Math.max(params.runtime.invulnRemaining, invuln),
      activeTelegraph: null,
      breakWindowRemaining: 0, // End active Break without resetting staggerGauge
      hyperArmor: false,
      turnRateMult: 1.0,
      chainCount: 0,
      idleForcedRemaining: Math.max(params.runtime.idleForcedRemaining, 1.0),
      scriptCursor: 0,
    },
  };
}

// ============================================================================
// STAGGER / BREAK & SHARED PARTY ULTIMATE METER
// ============================================================================

export function addBossUltimate(
  runtime: BossEncounterRuntime,
  amount: number,
): BossEncounterRuntime {
  if (amount <= 0) return runtime;
  const next = Math.min(BOSS_ULTIMATE_SPEC.max, Math.round(runtime.ultimateMeter + amount));
  return {
    ...runtime,
    ultimateMeter: next,
    ultimateReady: next >= BOSS_ULTIMATE_SPEC.max,
  };
}

export function openBossBreakWindow(
  runtime: BossEncounterRuntime,
  mode: 'open-world' | 'turn-based',
): BossEncounterRuntime {
  const spec = getBossSpec(runtime.specId);
  const dur =
    mode === 'turn-based'
      ? spec.stagger.breakDurationTurns
      : spec.stagger.breakDurationSeconds;
  const withUlt = addBossUltimate(runtime, spec.stagger.breakUltimateBonus);
  return {
    ...withUlt,
    staggerGauge: 0,
    breakWindowRemaining: dur,
    defenseShred: Math.max(withUlt.defenseShred, spec.stagger.breakDefenseShred),
    defenseShredRemaining: Math.max(withUlt.defenseShredRemaining, dur),
    activeTelegraph: null,
    hyperArmor: false,
    turnRateMult: 0,
  };
}

export function addBossStagger(
  runtime: BossEncounterRuntime,
  amount: number,
  mode: 'open-world' | 'turn-based',
): { runtime: BossEncounterRuntime; breakOpened: boolean } {
  if (amount <= 0) return { runtime, breakOpened: false };
  // Blocked during phase transition invulnerability and active Break windows
  if (runtime.invulnRemaining > 0 || runtime.breakWindowRemaining > 0) {
    return { runtime, breakOpened: false };
  }
  const nextGauge = Math.min(runtime.staggerMax, runtime.staggerGauge + amount);
  if (nextGauge >= runtime.staggerMax) {
    return {
      runtime: openBossBreakWindow(runtime, mode),
      breakOpened: true,
    };
  }
  return {
    runtime: { ...runtime, staggerGauge: nextGauge },
    breakOpened: false,
  };
}

export function tickBossBreakAndTimers(
  runtime: BossEncounterRuntime,
  dt: number,
): BossEncounterRuntime {
  if (runtime.ultimateCutsceneActive) return runtime;
  const invulnRemaining = Math.max(0, runtime.invulnRemaining - dt);
  const breakWindowRemaining = Math.max(0, runtime.breakWindowRemaining - dt);
  const idleForcedRemaining = Math.max(0, runtime.idleForcedRemaining - dt);
  const handoffTelegraphCooldown = Math.max(0, runtime.handoffTelegraphCooldown - dt);
  const defenseShredRemaining = Math.max(0, runtime.defenseShredRemaining - dt);
  const defenseShred =
    breakWindowRemaining > 0
      ? Math.max(runtime.defenseShred, getBossSpec(runtime.specId).stagger.breakDefenseShred)
      : defenseShredRemaining > 0
        ? runtime.defenseShred
        : 0;
  return {
    ...runtime,
    invulnRemaining,
    breakWindowRemaining,
    idleForcedRemaining,
    handoffTelegraphCooldown,
    defenseShredRemaining,
    defenseShred,
    turnRateMult: breakWindowRemaining > 0 ? 0 : runtime.turnRateMult,
  };
}

export function getBossBreakDamageMultiplier(runtime?: BossEncounterRuntime | null): number {
  if (!runtime || runtime.breakWindowRemaining <= 0) return 1.0;
  return getBossSpec(runtime.specId).stagger.breakDamageMult;
}

export function getBossEffectiveDefenseShred(runtime?: BossEncounterRuntime | null): number {
  if (!runtime) return 0;
  if (runtime.breakWindowRemaining > 0) {
    return Math.max(runtime.defenseShred, getBossSpec(runtime.specId).stagger.breakDefenseShred);
  }
  return runtime.defenseShredRemaining > 0 ? runtime.defenseShred : 0;
}

// ============================================================================
// ULTIMATE CUTSCENE STATE MACHINE & LEAK-FREE EXIT CLEANUP
// ============================================================================

export function canTriggerBossUltimate(params: {
  runtime?: BossEncounterRuntime | null;
  playerHitStunTimer?: number;
  bossAlive?: boolean;
}): { ok: boolean; reason?: string } {
  const { runtime, playerHitStunTimer = 0, bossAlive = true } = params;
  if (!runtime) return { ok: false, reason: 'No active boss encounter.' };
  if (!bossAlive) return { ok: false, reason: 'Boss is already defeated.' };
  if (runtime.ultimateCutsceneActive) return { ok: false, reason: 'Ultimate already in progress.' };
  if (runtime.ultimateMeter < BOSS_ULTIMATE_SPEC.max || !runtime.ultimateReady) {
    return { ok: false, reason: `Ultimate Meter at ${Math.floor(runtime.ultimateMeter)}/100.` };
  }
  if (runtime.invulnRemaining > 0) {
    return { ok: false, reason: 'Boss is invulnerable during phase transition!' };
  }
  if (playerHitStunTimer > 0) {
    return { ok: false, reason: 'Cannot trigger Ultimate while staggered!' };
  }
  return { ok: true };
}

export function beginBossUltimateCutscene(params: {
  runtime: BossEncounterRuntime;
  styleId: FightingStyleId;
  actorId: string;
  preUltCamera: PreUltCameraSnapshot;
  preUltSnapshot: PreUltCombatSnapshot;
}): BossEncounterRuntime {
  const styleSpec = BOSS_ULTIMATE_STYLES[params.styleId];
  return {
    ...params.runtime,
    ultimateCutsceneActive: true,
    ultimateCutsceneRemaining: styleSpec.durationSeconds,
    ultimateCutsceneDuration: styleSpec.durationSeconds,
    ultimateCutsceneStyleId: params.styleId,
    ultimateCutsceneActorId: params.actorId,
    ultimateCutsceneImpactApplied: false,
    preUltCamera: { ...params.preUltCamera },
    preUltSnapshot: {
      playerPos: { ...params.preUltSnapshot.playerPos },
      bossInvulnRemaining: params.preUltSnapshot.bossInvulnRemaining,
      attackCooldown: params.preUltSnapshot.attackCooldown,
      breakWindowRemaining: params.preUltSnapshot.breakWindowRemaining,
    },
  };
}

export function tickBossUltimateCutscene(
  runtime: BossEncounterRuntime,
  dt: number,
): {
  runtime: BossEncounterRuntime;
  impactNow: boolean;
  finishedNow: boolean;
  progress: number;
} {
  if (!runtime.ultimateCutsceneActive) {
    return { runtime, impactNow: false, finishedNow: false, progress: 0 };
  }
  const duration = Math.max(0.5, runtime.ultimateCutsceneDuration ?? 3.4);
  const styleId = runtime.ultimateCutsceneStyleId ?? 'gale-oathblade';
  const impactFrac = BOSS_ULTIMATE_STYLES[styleId].impactFraction;
  const remaining = Math.max(0, (runtime.ultimateCutsceneRemaining ?? duration) - dt);
  const progress = Math.max(0, Math.min(1, 1 - remaining / duration));
  const impactNow = !runtime.ultimateCutsceneImpactApplied && progress >= impactFrac;
  const finishedNow = remaining <= 0;

  return {
    impactNow,
    finishedNow,
    progress,
    runtime: {
      ...runtime,
      ultimateCutsceneRemaining: remaining,
      ultimateCutsceneImpactApplied: runtime.ultimateCutsceneImpactApplied || impactNow,
    },
  };
}

/**
 * Leak-free exit cleanup:
 *  - Sets ultimateMeter = 0, ultimateReady = false, ultimateCutsceneActive = false
 *  - Restores preUltSnapshot.bossInvulnRemaining (never leaves cutscene invuln padding on boss)
 *  - Returns preUltCamera & preUltSnapshot so caller restores camera, snaps drifted XZ,
 *    re-asserts boss lock, and calls inputController.flush().
 */
export function endBossUltimateCutscene(runtime: BossEncounterRuntime): {
  runtime: BossEncounterRuntime;
  preUltCamera?: PreUltCameraSnapshot;
  preUltSnapshot?: PreUltCombatSnapshot;
} {
  const preUltCamera = runtime.preUltCamera ? { ...runtime.preUltCamera } : undefined;
  const preUltSnapshot = runtime.preUltSnapshot
    ? {
        ...runtime.preUltSnapshot,
        playerPos: { ...runtime.preUltSnapshot.playerPos },
      }
    : undefined;

  return {
    preUltCamera,
    preUltSnapshot,
    runtime: {
      ...runtime,
      ultimateMeter: 0,
      ultimateReady: false,
      ultimateCutsceneActive: false,
      ultimateCutsceneRemaining: undefined,
      ultimateCutsceneDuration: undefined,
      ultimateCutsceneStyleId: undefined,
      ultimateCutsceneActorId: undefined,
      ultimateCutsceneImpactApplied: undefined,
      invulnRemaining: preUltSnapshot ? preUltSnapshot.bossInvulnRemaining : 0,
      preUltCamera: undefined,
      preUltSnapshot: undefined,
    },
  };
}

// ============================================================================
// ARENA CONTAINMENT (SOFT TETHER, HARD RING, BOSS LEASH) & TITAN CAMERA FRAMING
// ============================================================================

export function evaluateBossSoftTether(
  pos: { x: number; z: number },
  arena: BossArenaRuntime,
): {
  outsideSoftTether: boolean;
  distFromCenter: number;
  speedMult: number;
  inwardDir: { x: number; z: number };
} {
  const dx = pos.x - arena.center.x;
  const dz = pos.z - arena.center.z;
  const dist = Math.hypot(dx, dz);
  const outsideSoftTether = dist > arena.softTetherRadius;
  const inwardDir = dist > 0.01 ? { x: -dx / dist, z: -dz / dist } : { x: 0, z: 0 };
  return {
    outsideSoftTether,
    distFromCenter: dist,
    speedMult: outsideSoftTether ? 0.55 : 1.0,
    inwardDir,
  };
}

export function clampToBossArena(
  pos: { x: number; z: number },
  arena: BossArenaRuntime,
  dt: number = 0,
): {
  x: number;
  z: number;
  clamped: boolean;
  failSafeSnapped: boolean;
  nextOutsideHardTimer: number;
} {
  const dx = pos.x - arena.center.x;
  const dz = pos.z - arena.center.z;
  const dist = Math.hypot(dx, dz);
  if (dist <= arena.hardRadius) {
    return {
      x: pos.x,
      z: pos.z,
      clamped: false,
      failSafeSnapped: false,
      nextOutsideHardTimer: 0,
    };
  }

  const nextTimer = arena.playerOutsideHardTimer + dt;
  const nx = dx / dist;
  const nz = dz / dist;

  if (nextTimer >= 2.0) {
    const safeR = Math.max(2, arena.softTetherRadius - 2.0);
    return {
      x: arena.center.x + nx * safeR,
      z: arena.center.z + nz * safeR,
      clamped: true,
      failSafeSnapped: true,
      nextOutsideHardTimer: 0,
    };
  }

  return {
    x: arena.center.x + nx * arena.hardRadius,
    z: arena.center.z + nz * arena.hardRadius,
    clamped: true,
    failSafeSnapped: false,
    nextOutsideHardTimer: nextTimer,
  };
}

export function isBossPastLeash(
  bossPos: { x: number; z: number },
  arena: BossArenaRuntime,
): boolean {
  return Math.hypot(bossPos.x - arena.center.x, bossPos.z - arena.center.z) > arena.bossLeashRadius;
}

export function computeBossTitanFraming(params: {
  baseZoom: number;
  basePitch: number;
  playerPos: { x: number; y: number; z: number };
  bossPos: { x: number; y: number; z: number };
  specId: BossArchetypeId;
  lockOnEnabled: boolean;
}): {
  zoom: number;
  pitchFloor: number;
  lookAt: { x: number; y: number; z: number };
} {
  const isTitan = params.specId === 'vane_titan';
  const zoom = isTitan
    ? Math.max(10, Math.min(22, params.baseZoom + 4))
    : Math.max(9.5, Math.min(20, params.baseZoom + 2.5));
  const pitchFloor = isTitan ? 0.24 : 0.2;
  const bossWeight = params.lockOnEnabled ? 0.42 : 0.2;
  const playerWeight = 1 - bossWeight;
  return {
    zoom,
    pitchFloor: Math.max(params.basePitch, pitchFloor),
    lookAt: {
      x: params.playerPos.x * playerWeight + params.bossPos.x * bossWeight,
      y: params.playerPos.y * 0.65 + (params.bossPos.y + (isTitan ? 1.85 : 1.45)) * 0.35 + 0.9,
      z: params.playerPos.z * playerWeight + params.bossPos.z * bossWeight,
    },
  };
}

export function createDeferredRivalOutcome(
  runtime: BossEncounterRuntime,
  outcome: 'won' | 'lost',
): RivalBossOutcomeEvent | null {
  if (!runtime.rivalCrewId) return null;
  return {
    rivalCrewId: runtime.rivalCrewId,
    encounterId: runtime.encounterId,
    specId: runtime.specId,
    outcome,
    resolution: 'deferred',
    timestamp: new Date().toISOString(),
  };
}
