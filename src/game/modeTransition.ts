/**
 * Pure mode-transition contract module (Cycle 2, C1-1, Issue #6).
 *
 * Defines the logical game modes on top of AppPhase + mode blobs, the allowed
 * transition guard matrix, exit-cleanup plans, preserved payload snapshots,
 * and post-transition invariant assertions.
 *
 * Intentionally has ZERO Zustand or React imports so it can be unit-tested
 * in isolation and reused across store actions and test harnesses.
 */

import type { MovementMode } from './simState';
import type { FightingStyleId } from '../data/schema';

export type AppPhaseLike =
  | 'title'
  | 'playing'
  | 'paused'
  | 'combat'
  | 'naval'
  | 'escape'
  | 'gameover';

export type GameMode =
  | 'title'
  | 'paused'
  | 'exploration'
  | 'sailing'
  | 'swimming'
  | 'open_sea_naval'
  | 'dedicated_naval'
  | 'open_world_combat'
  | 'turn_based_combat'
  | 'boarding'
  | 'escape'
  | 'escape_arena';

export type TransitionReason =
  | 'start_game'
  | 'pause'
  | 'resume'
  | 'quit_to_title'
  | 'new_voyage'
  | 'load_local'
  | 'load_cloud'
  | 'start_encounter'
  | 'story_encounter'
  | 'boss_variation_test'
  | 'combat_mode_handoff'
  | 'combat_end'
  | 'open_world_flee'
  | 'start_naval'
  | 'naval_end'
  | 'start_open_sea_naval'
  | 'open_sea_naval_end'
  | 'board_dedicated_naval'
  | 'board_open_sea'
  | 'boarding_retreat'
  | 'boarding_end'
  | 'start_escape'
  | 'retry_escape'
  | 'start_escape_arena'
  | 'escape_arena_breakout'
  | 'escape_arena_end'
  | 'escape_end'
  | 'locomotion_change'
  | 'set_phase';

/** Minimal read-only view of the store + sim needed to classify the current mode. */
export interface ModeSnapshot {
  phase: AppPhaseLike;
  isSailing: boolean;
  playerMode: MovementMode;
  openWorldFight: unknown | null;
  combat: {
    arenaKind?: 'island' | 'ship-deck';
    boardingMeta?: { openSeaVesselId?: string; enemyShipName?: string };
  } | null;
  navalBattle: unknown | null;
  escapeState: unknown | null;
  openSeaInCombat: boolean;
}

export interface TransitionGuardResult {
  ok: boolean;
  code?: string;
  message?: string;
}

export interface ModeExitCleanup {
  flushInput: boolean;
  resetSimTransients: boolean;
  clearOpenWorldFight: boolean;
  clearCombat: boolean;
  clearNavalBattle: boolean;
  clearEscapeState: boolean;
  clearOpenSeaCombat: boolean;
  clearLockOn: boolean;
  closePanels: boolean;
  closeStoryModal: boolean;
}

export interface InvariantCheckResult {
  ok: boolean;
  violations: string[];
}

export interface PreservedPartyVital {
  id: string;
  hp: number;
  maxHp: number;
  stamina: number;
  maxStamina: number;
  role: string;
  fightingStyle?: FightingStyleId;
}

export interface PreservedPayloadSnapshot {
  playerPos: { x: number; y: number; z: number };
  playerVel: { x: number; y: number; z: number };
  playerYaw: number;
  playerMode: MovementMode;
  shipPos: { x: number; y: number; z: number };
  shipYaw: number;
  shipHull: number;
  shipMaxHull: number;
  isSailing: boolean;
  partyVitals: PreservedPartyVital[];
  activeCrewId: string;
  currentIslandId: string;
  clearedEncounterCount: number;
  storyBeatCount: number;
  bounty: number;
  openSeaWantedTier: number;
  combatMode: 'open-world' | 'turn-based';
  cameraYaw: number;
  cameraPitch: number;
  cameraZoom: number;
}

export interface PayloadSnapshotInput {
  playerPos: { x: number; y: number; z: number };
  playerVel: { x: number; y: number; z: number };
  playerYaw: number;
  playerMode: MovementMode;
  shipPos: { x: number; y: number; z: number };
  shipYaw: number;
  shipHull: number;
  shipMaxHull: number;
  isSailing: boolean;
  crew: Array<{
    id: string;
    recruited?: boolean;
    role: string;
    fightingStyle?: FightingStyleId;
    stats: { hp: number; maxHp: number; stamina: number; maxStamina: number };
  }>;
  activeCrewId: string;
  currentIslandId: string;
  clearedEncounters: string[];
  completedStoryBeats: string[];
  bounty: number;
  openSeaWantedTier: number;
  combatMode: 'open-world' | 'turn-based';
  cameraYaw: number;
  cameraPitch: number;
  cameraZoom: number;
}

/**
 * Identifies the parent naval system when currently in ship-deck boarding.
 */
export function getBoardingParent(
  s: ModeSnapshot,
): 'dedicated_naval' | 'open_sea_naval' | null {
  const owBoarding = (s.openWorldFight as { boardingMeta?: { openSeaVesselId?: string } } | null)?.boardingMeta;
  const boardingMeta = s.combat?.arenaKind === 'ship-deck' ? s.combat.boardingMeta : owBoarding;
  if (!boardingMeta && s.combat?.arenaKind !== 'ship-deck') return null;
  if (boardingMeta?.openSeaVesselId) return 'open_sea_naval';
  if (s.navalBattle != null) return 'dedicated_naval';
  return boardingMeta ? 'open_sea_naval' : null;
}

/**
 * Classifies the underlying active mode even when the game is currently paused.
 */
export function deriveUnderlyingMode(s: ModeSnapshot): Exclude<GameMode, 'paused'> {
  if (s.phase === 'title') return 'title';

  if (s.phase === 'combat' || (s.phase === 'paused' && s.combat != null)) {
    if (s.combat?.arenaKind === 'ship-deck') return 'boarding';
    if (s.escapeState != null) return 'escape_arena';
    return 'turn_based_combat';
  }

  if ((s.openWorldFight as { boardingMeta?: unknown } | null)?.boardingMeta) return 'boarding';

  if (s.phase === 'naval' || (s.phase === 'paused' && s.navalBattle != null)) {
    return 'dedicated_naval';
  }

  if (s.phase === 'escape' || (s.phase === 'paused' && s.escapeState != null)) {
    if (s.openWorldFight != null) return 'escape_arena';
    return 'escape';
  }

  if (s.openWorldFight != null) return 'open_world_combat';
  if (s.openSeaInCombat) return 'open_sea_naval';
  if (s.isSailing || s.playerMode === 'sail') return 'sailing';
  if (s.playerMode === 'swim') return 'swimming';
  return 'exploration';
}

/**
 * Classifies the active logical game mode from the store phase + mode blobs.
 */
export function deriveLogicalMode(s: ModeSnapshot): GameMode {
  if (s.phase === 'paused') return 'paused';
  return deriveUnderlyingMode(s);
}

/**
 * Allowed-transition matrix for standard transitions (spec section 3.2).
 * Special hard blocks (boarding -> open-world, escape <-> dedicated naval,
 * load targets, raw setPhase) are checked explicitly before this table.
 */
const ALLOWED_EDGES: Record<GameMode, ReadonlySet<GameMode>> = {
  title: new Set<GameMode>(['title', 'exploration', 'sailing']),
  paused: new Set<GameMode>([
    'title',
    'paused',
    'exploration',
    'sailing',
    'swimming',
    'open_sea_naval',
    'dedicated_naval',
    'open_world_combat',
    'turn_based_combat',
    'boarding',
    'escape',
    'escape_arena',
  ]),
  exploration: new Set<GameMode>([
    'title',
    'paused',
    'exploration',
    'sailing',
    'swimming',
    'open_sea_naval',
    'dedicated_naval',
    'open_world_combat',
    'turn_based_combat',
    'escape',
  ]),
  sailing: new Set<GameMode>([
    'title',
    'paused',
    'exploration',
    'sailing',
    'swimming',
    'open_sea_naval',
    'dedicated_naval',
    'open_world_combat',
    'turn_based_combat',
    'boarding',
    'escape',
  ]),
  swimming: new Set<GameMode>([
    'title',
    'paused',
    'exploration',
    'sailing',
    'swimming',
    'open_sea_naval',
    'dedicated_naval',
    'open_world_combat',
    'turn_based_combat',
    'escape',
  ]),
  open_sea_naval: new Set<GameMode>([
    'title',
    'paused',
    'exploration',
    'sailing',
    'open_sea_naval',
    'dedicated_naval',
    'boarding',
    'open_world_combat',
    'turn_based_combat',
    'escape',
  ]),
  dedicated_naval: new Set<GameMode>([
    'title',
    'paused',
    'dedicated_naval',
    'boarding',
    'sailing',
    'exploration',
  ]),
  open_world_combat: new Set<GameMode>([
    'title',
    'paused',
    'open_world_combat',
    'turn_based_combat',
    'exploration',
    'sailing',
    'dedicated_naval',
    'escape',
  ]),
  turn_based_combat: new Set<GameMode>([
    'title',
    'paused',
    'turn_based_combat',
    'open_world_combat',
    'exploration',
    'sailing',
    'dedicated_naval',
    'escape',
  ]),
  boarding: new Set<GameMode>([
    'title',
    'paused',
    'boarding',
    'dedicated_naval',
    'open_sea_naval',
    'sailing',
    'exploration',
  ]),
  escape: new Set<GameMode>([
    'title',
    'paused',
    'escape',
    'escape_arena',
    'sailing',
    'exploration',
  ]),
  escape_arena: new Set<GameMode>([
    'title',
    'paused',
    'escape_arena',
    'escape',
    'turn_based_combat',
    'open_world_combat',
    'sailing',
    'exploration',
  ]),
};

/**
 * Checks whether transitioning from `from` to `to` under `reason` is legal.
 */
export function checkTransitionAllowed(
  from: GameMode,
  to: GameMode,
  reason: TransitionReason,
): TransitionGuardResult {
  // Hard block 1: Load may ONLY land in clean exploration or sailing.
  if (reason === 'load_local' || reason === 'load_cloud') {
    if (to === 'exploration' || to === 'sailing') {
      return { ok: true };
    }
    return {
      ok: false,
      code: 'BLOCKED_LOAD_TARGET',
      message: 'Saves may only load into clean exploration or sailing.',
    };
  }

  // Hard block 2: Fresh voyage may only land in exploration.
  if (reason === 'new_voyage') {
    if (to === 'exploration') {
      return { ok: true };
    }
    return {
      ok: false,
      code: 'BLOCKED_NEW_VOYAGE_TARGET',
      message: 'New voyage must start in exploration mode.',
    };
  }

  // Quit to title is always allowed from any mode.
  if (reason === 'quit_to_title' && to === 'title') {
    return { ok: true };
  }

  // Pause is allowed from any in-game mode (never from title).
  if (to === 'paused' || reason === 'pause') {
    if (from === 'title') {
      return {
        ok: false,
        code: 'BLOCKED_PAUSE_ON_TITLE',
        message: 'Cannot pause while on the title screen.',
      };
    }
    return { ok: true };
  }

  // Resume is only valid when currently paused and targeting a non-title active mode.
  if (reason === 'resume') {
    if (from !== 'paused' || to === 'title') {
      return {
        ok: false,
        code: 'BLOCKED_INVALID_RESUME',
        message: 'Resume requires returning from paused to an active mode.',
      };
    }
    return { ok: true };
  }

  // Hard block 3: Raw setPhase cannot jump directly into specialized combat/naval/escape modes.
  if (
    reason === 'set_phase' &&
    (to === 'turn_based_combat' ||
      to === 'boarding' ||
      to === 'dedicated_naval' ||
      to === 'escape' ||
      to === 'escape_arena')
  ) {
    return {
      ok: false,
      code: 'BLOCKED_RAW_SET_PHASE',
      message: `Direct setPhase cannot enter ${to}; use its dedicated transition action.`,
    };
  }

  // Hard block 4: Boarding stays real-time. No turn-based handoff.
  if (from === 'boarding' && to === 'turn_based_combat') {
    return {
      ok: false,
      code: 'BLOCKED_BOARDING_TO_TURN_BASED',
      message: 'Ship-deck boarding stays real-time. Finish or retreat to leave the deck.',
    };
  }

  // Hard block 5: Escape <-> Dedicated Naval without finishing one first.
  if ((from === 'escape' || from === 'escape_arena') && to === 'dedicated_naval') {
    return {
      ok: false,
      code: 'BLOCKED_NAVAL_FROM_ESCAPE',
      message: 'Finish or break out of the island escape before starting a naval battle.',
    };
  }
  if (from === 'dedicated_naval' && (to === 'escape' || to === 'escape_arena')) {
    return {
      ok: false,
      code: 'BLOCKED_ESCAPE_FROM_NAVAL',
      message: 'Finish the naval battle before starting an island escape.',
    };
  }

  // Hard block 6: Open-sea naval spawn cannot overlap dedicated naval, escape, or active island combat.
  if (
    reason === 'start_open_sea_naval' &&
    (from === 'dedicated_naval' ||
      from === 'escape' ||
      from === 'escape_arena' ||
      from === 'turn_based_combat' ||
      from === 'open_world_combat')
  ) {
    return {
      ok: false,
      code: 'BLOCKED_OPEN_SEA_CONFLICT',
      message: 'Cannot spawn an open-sea naval encounter while another battle or escape is active.',
    };
  }

  // Hard block 7: Starting a fresh combat encounter cannot clobber active naval, escape, or boarding.
  if (
    (reason === 'start_encounter' ||
      reason === 'story_encounter' ||
      reason === 'boss_variation_test') &&
    (from === 'dedicated_naval' ||
      from === 'escape' ||
      from === 'escape_arena' ||
      from === 'boarding')
  ) {
    return {
      ok: false,
      code: 'BLOCKED_ENCOUNTER_CONFLICT',
      message: 'Finish the active naval battle, boarding, or escape before starting a new encounter.',
    };
  }

  const allowed = ALLOWED_EDGES[from];
  if (!allowed || !allowed.has(to)) {
    return {
      ok: false,
      code: 'BLOCKED_TRANSITION_EDGE',
      message: `Transition from ${from} to ${to} (${reason}) is not permitted.`,
    };
  }

  return { ok: true };
}

function getInputScheme(mode: GameMode): 'menu' | 'on_foot' | 'sailing' | 'turn_based' | 'dedicated_naval' | 'escape' {
  switch (mode) {
    case 'title':
    case 'paused':
      return 'menu';
    case 'sailing':
    case 'open_sea_naval':
      return 'sailing';
    case 'dedicated_naval':
      return 'dedicated_naval';
    case 'turn_based_combat':
    case 'boarding':
      return 'on_foot';
    case 'escape_arena':
      return 'turn_based';
    case 'escape':
      return 'escape';
    case 'exploration':
    case 'swimming':
    case 'open_world_combat':
    default:
      return 'on_foot';
  }
}

/**
 * Computes the exact cleanup actions required when leaving `from` for `to`.
 */
export function planExitCleanup(
  from: GameMode,
  to: GameMode,
  reason: TransitionReason,
): ModeExitCleanup {
  // Pause preserves every live mode blob but always flushes held/buffered input.
  if (to === 'paused' || reason === 'pause') {
    return {
      flushInput: true,
      resetSimTransients: false,
      clearOpenWorldFight: false,
      clearCombat: false,
      clearNavalBattle: false,
      clearEscapeState: false,
      clearOpenSeaCombat: false,
      clearLockOn: false,
      closePanels: false,
      closeStoryModal: false,
    };
  }

  // Resume preserves every live mode blob and flushes input so buffered edges do not fire.
  if (from === 'paused' && reason === 'resume') {
    return {
      flushInput: true,
      resetSimTransients: false,
      clearOpenWorldFight: false,
      clearCombat: false,
      clearNavalBattle: false,
      clearEscapeState: false,
      clearOpenSeaCombat: false,
      clearLockOn: false,
      closePanels: false,
      closeStoryModal: false,
    };
  }

  // Full teardown transitions: title, start_game, load, fresh voyage.
  if (
    to === 'title' ||
    reason === 'quit_to_title' ||
    reason === 'start_game' ||
    reason === 'load_local' ||
    reason === 'load_cloud' ||
    reason === 'new_voyage'
  ) {
    return {
      flushInput: true,
      resetSimTransients: true,
      clearOpenWorldFight: true,
      clearCombat: true,
      clearNavalBattle: true,
      clearEscapeState: true,
      clearOpenSeaCombat: true,
      clearLockOn: true,
      closePanels: true,
      closeStoryModal: true,
    };
  }

  const schemeChanged = getInputScheme(from) !== getInputScheme(to);

  // Legal nesting 1: boarding from dedicated naval preserves navalBattle.
  if (to === 'boarding' && reason === 'board_dedicated_naval') {
    return {
      flushInput: true,
      resetSimTransients: true,
      clearOpenWorldFight: false,
      clearCombat: true,
      clearNavalBattle: false,
      clearEscapeState: true,
      clearOpenSeaCombat: true,
      clearLockOn: true,
      closePanels: true,
      closeStoryModal: true,
    };
  }

  // Open-sea boarding: clears any stale dedicated navalBattle (F3), keeps openSeaNaval parent.
  if (to === 'boarding' && reason === 'board_open_sea') {
    return {
      flushInput: true,
      resetSimTransients: true,
      clearOpenWorldFight: false,
      clearCombat: true,
      clearNavalBattle: true,
      clearEscapeState: true,
      clearOpenSeaCombat: false,
      clearLockOn: true,
      closePanels: true,
      closeStoryModal: true,
    };
  }

  // Legal nesting 2: escape arena battle preserves escapeState.
  if (to === 'escape_arena') {
    return {
      flushInput: true,
      resetSimTransients: true,
      clearOpenWorldFight: false,
      clearCombat: true,
      clearNavalBattle: true,
      clearEscapeState: false,
      clearOpenSeaCombat: true,
      clearLockOn: true,
      closePanels: true,
      closeStoryModal: true,
    };
  }

  // Entering or returning to island escape.
  if (to === 'escape') {
    const returningFromArena =
      from === 'escape_arena' ||
      reason === 'escape_arena_breakout' ||
      reason === 'escape_arena_end';
    return {
      flushInput: true,
      resetSimTransients: true,
      clearOpenWorldFight: true,
      clearCombat: true,
      clearNavalBattle: true, // F3: never leave stale navalBattle behind
      clearEscapeState: reason === 'retry_escape' || (!returningFromArena && from !== 'escape'),
      clearOpenSeaCombat: true,
      clearLockOn: true,
      closePanels: true,
      closeStoryModal: true,
    };
  }

  // Entering or returning to dedicated naval battle.
  if (to === 'dedicated_naval') {
    const returningFromBoarding =
      from === 'boarding' || reason === 'boarding_retreat' || reason === 'boarding_end';
    return {
      flushInput: true,
      resetSimTransients: true,
      clearOpenWorldFight: true,
      clearCombat: true,
      clearNavalBattle: !returningFromBoarding && from !== 'dedicated_naval',
      clearEscapeState: true,
      clearOpenSeaCombat: true, // F8: dedicated naval and open-sea combat are mutually exclusive
      clearLockOn: true,
      closePanels: true,
      closeStoryModal: true,
    };
  }

  // Entering open-world combat (fresh start or TB -> OW handoff).
  if (to === 'open_world_combat') {
    return {
      flushInput: schemeChanged || reason === 'combat_mode_handoff' || from !== 'open_world_combat',
      resetSimTransients: true,
      clearOpenWorldFight: false,
      clearCombat: true,
      clearNavalBattle: true,
      clearEscapeState: true,
      clearOpenSeaCombat: true,
      clearLockOn: reason !== 'combat_mode_handoff' && from !== 'open_world_combat',
      closePanels: true,
      closeStoryModal: true,
    };
  }

  // Entering turn-based combat (fresh start or OW -> TB handoff).
  if (to === 'turn_based_combat') {
    return {
      flushInput: true,
      resetSimTransients: true,
      clearOpenWorldFight: true,
      clearCombat: false,
      clearNavalBattle: true,
      clearEscapeState: from !== 'escape_arena',
      clearOpenSeaCombat: true,
      clearLockOn: true,
      closePanels: true,
      closeStoryModal: true,
    };
  }

  // Entering or returning to seamless open-sea naval combat.
  if (to === 'open_sea_naval') {
    return {
      flushInput: schemeChanged || from === 'boarding',
      resetSimTransients: from !== 'sailing' && from !== 'open_sea_naval',
      clearOpenWorldFight: true,
      clearCombat: true,
      clearNavalBattle: true, // F8: mutually exclusive with dedicated naval
      clearEscapeState: true,
      clearOpenSeaCombat: false,
      clearLockOn: from === 'boarding' || from === 'open_world_combat' || from === 'turn_based_combat',
      closePanels: from !== 'sailing' && from !== 'open_sea_naval',
      closeStoryModal: from !== 'sailing' && from !== 'open_sea_naval',
    };
  }

  // Returning to free exploration, sailing, or swimming.
  const keepOpenSeaCombat =
    reason === 'locomotion_change' ||
    (from === 'boarding' && reason === 'boarding_retreat');
  return {
    flushInput:
      schemeChanged ||
      reason === 'open_world_flee' ||
      reason === 'combat_end' ||
      reason === 'escape_end' ||
      reason === 'naval_end' ||
      reason === 'boarding_end' ||
      reason === 'boarding_retreat',
    resetSimTransients:
      from === 'open_world_combat' ||
      from === 'turn_based_combat' ||
      from === 'boarding' ||
      from === 'dedicated_naval' ||
      from === 'escape' ||
      from === 'escape_arena' ||
      reason === 'open_world_flee',
    clearOpenWorldFight: true,
    clearCombat: true,
    clearNavalBattle: true,
    clearEscapeState: true,
    clearOpenSeaCombat: !keepOpenSeaCombat,
    clearLockOn:
      from === 'open_world_combat' ||
      from === 'turn_based_combat' ||
      from === 'boarding' ||
      from === 'escape' ||
      from === 'escape_arena' ||
      from === 'dedicated_naval' ||
      reason === 'open_world_flee',
    closePanels:
      from !== 'exploration' &&
      from !== 'sailing' &&
      from !== 'swimming' &&
      reason !== 'locomotion_change',
    closeStoryModal: from !== to && reason !== 'locomotion_change',
  };
}

/**
 * Captures the preserved voyage/combat payload prior to applying a transition.
 */
export function snapshotPreservedPayload(
  input: PayloadSnapshotInput,
): PreservedPayloadSnapshot {
  return {
    playerPos: { ...input.playerPos },
    playerVel: { ...input.playerVel },
    playerYaw: input.playerYaw,
    playerMode: input.playerMode,
    shipPos: { ...input.shipPos },
    shipYaw: input.shipYaw,
    shipHull: input.shipHull,
    shipMaxHull: input.shipMaxHull,
    isSailing: input.isSailing,
    partyVitals: input.crew
      .filter((c) => c.recruited !== false)
      .map((c) => ({
        id: c.id,
        hp: c.stats.hp,
        maxHp: c.stats.maxHp,
        stamina: c.stats.stamina,
        maxStamina: c.stats.maxStamina,
        role: c.role,
        fightingStyle: c.fightingStyle,
      })),
    activeCrewId: input.activeCrewId,
    currentIslandId: input.currentIslandId,
    clearedEncounterCount: input.clearedEncounters.length,
    storyBeatCount: input.completedStoryBeats.length,
    bounty: input.bounty,
    openSeaWantedTier: input.openSeaWantedTier,
    combatMode: input.combatMode,
    cameraYaw: input.cameraYaw,
    cameraPitch: input.cameraPitch,
    cameraZoom: input.cameraZoom,
  };
}

/**
 * Asserts the 7 mode invariants from the Mode-Transition Contract.
 * Never throws; returns `{ ok, violations }` so callers can warn in dev/test
 * without crashing production.
 */
export function assertModeInvariants(s: ModeSnapshot): InvariantCheckResult {
  const violations: string[] = [];

  // Invariant 7: 'gameover' phase is unused and must never be entered.
  if (s.phase === 'gameover') {
    violations.push("Invariant 7: phase must never be 'gameover'.");
  }

  // Invariant 4: title implies every exclusive mode blob is null and openSeaNaval.inCombat is false.
  if (s.phase === 'title') {
    if (s.openWorldFight != null) {
      violations.push("Invariant 4: phase 'title' must not retain openWorldFight.");
    }
    if (s.combat != null) {
      violations.push("Invariant 4: phase 'title' must not retain combat.");
    }
    if (s.navalBattle != null) {
      violations.push("Invariant 4: phase 'title' must not retain navalBattle.");
    }
    if (s.escapeState != null) {
      violations.push("Invariant 4: phase 'title' must not retain escapeState.");
    }
    if (s.openSeaInCombat) {
      violations.push("Invariant 4: phase 'title' must have openSeaNaval.inCombat === false.");
    }
  }

  // Invariant 2: phase matches its primary blob.
  if (s.phase === 'combat' && s.combat == null) {
    violations.push("Invariant 2: phase 'combat' requires non-null combat state.");
  }
  if (s.phase === 'naval' && s.navalBattle == null) {
    violations.push("Invariant 2: phase 'naval' requires non-null navalBattle state.");
  }
  if (s.phase === 'escape' && s.escapeState == null) {
    violations.push("Invariant 2: phase 'escape' requires non-null escapeState.");
  }

  // Invariant 3: openWorldFight implies playing or paused.
  if (s.openWorldFight != null && s.phase !== 'playing' && s.phase !== 'paused' && s.phase !== 'escape') {
    violations.push(
      `Invariant 3: openWorldFight requires phase 'playing', 'paused', or 'escape' (found '${s.phase}').`,
    );
  }

  // Phase 'playing' must not carry stale specialized phase blobs.
  if (s.phase === 'playing') {
    if (s.combat != null) {
      violations.push("Invariant 1/2: phase 'playing' must not carry a live combat blob.");
    }
    if (s.navalBattle != null && !(s.openWorldFight as { boardingMeta?: unknown } | null)?.boardingMeta) {
      violations.push("Invariant 1/2: phase 'playing' must not carry a live navalBattle blob.");
    }
    if (s.escapeState != null) {
      violations.push("Invariant 1/2: phase 'playing' must not carry a live escapeState blob.");
    }
  }

  // Invariant 1: Mutual exclusivity with the 2 legal nestings:
  //   (a) combat (ship-deck) + navalBattle (dedicated naval boarding)
  //   (b) combat + escapeState (escape arena battle)
  if (s.openWorldFight != null && s.combat != null) {
    violations.push('Invariant 1: openWorldFight and combat cannot coexist.');
  }
  if (
    s.openWorldFight != null &&
    s.navalBattle != null &&
    !(s.openWorldFight as { boardingMeta?: unknown }).boardingMeta
  ) {
    violations.push('Invariant 1: openWorldFight and navalBattle cannot coexist.');
  }
  if (s.openWorldFight != null && s.escapeState != null && s.phase !== 'playing' && s.phase !== 'escape') {
    violations.push('Invariant 1: openWorldFight and escapeState cannot coexist.');
  }
  if (s.navalBattle != null && s.escapeState != null) {
    violations.push('Invariant 1: navalBattle and escapeState cannot coexist.');
  }
  if (s.combat != null && s.navalBattle != null && s.combat.arenaKind !== 'ship-deck') {
    violations.push(
      "Invariant 1: combat and navalBattle may only coexist during ship-deck boarding (arenaKind === 'ship-deck').",
    );
  }

  // Dual naval exclusion (F8): dedicated naval and open-sea naval combat cannot both be active.
  if (s.navalBattle != null && s.openSeaInCombat) {
    violations.push(
      'Invariant 1 (F8): dedicated navalBattle and openSeaNaval.inCombat cannot both be active.',
    );
  }

  return {
    ok: violations.length === 0,
    violations,
  };
}
