/**
 * Comprehensive TDD verification suite for the Mode-Transition Audit & Contract
 * (Cycle 2, C1-1, Issue #6). Covers pure contract derivation/guards/invariants
 * plus store-level tests for F1-F10, F4 input suppression, F6 boss handoff,
 * F7 flee policy, F8 dual-naval exclusion, F9 escape locomotion, and backwards-
 * compatible saves.
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ModeSnapshot,
  assertModeInvariants,
  checkTransitionAllowed,
  deriveLogicalMode,
  getBoardingParent,
  planExitCleanup,
} from './modeTransition';
import { SAVE_STORAGE_KEY, PersistedSaveData, useGameStore } from './store';
import { inputController } from './input';
import { simWorld } from './simState';
import {
  createInitialOpenSeaNavalState,
  createOpenSeaEnemyVessel,
} from './openSeaNavalEngine';
import { createNavalBattleState } from './navalEngine';
import { createSeedDatabase } from '../data/database';

function makeSnapshot(overrides: Partial<ModeSnapshot> = {}): ModeSnapshot {
  return {
    phase: 'playing',
    isSailing: false,
    playerMode: 'walk',
    openWorldFight: null,
    combat: null,
    navalBattle: null,
    escapeState: null,
    openSeaInCombat: false,
    ...overrides,
  };
}

function getCurrentStoreSnapshot(): ModeSnapshot {
  const s = useGameStore.getState();
  return {
    phase: s.phase,
    isSailing: s.isSailing,
    playerMode: simWorld.playerMode,
    openWorldFight: s.openWorldFight,
    combat: s.combat,
    navalBattle: s.navalBattle,
    escapeState: s.escapeState,
    openSeaInCombat: s.openSeaNaval.inCombat,
  };
}

function assertStoreInvariants(label: string) {
  const res = assertModeInvariants(getCurrentStoreSnapshot());
  assert.equal(
    res.ok,
    true,
    `${label}: expected valid mode invariants, got violations: ${res.violations.join('; ')}`,
  );
}

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, String(v));
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
    clear: () => map.clear(),
  };
}

function normalizeOpenSeaForEquality(
  s: ReturnType<typeof createInitialOpenSeaNavalState>,
) {
  return {
    ...s,
    vessels: s.vessels.map((v) => ({
      ...v,
      id: v.id.replace(/-\d+$/, '-#'),
      attackCooldown: 0,
      orbitSign: 1,
    })),
  };
}

// ============================================================================
// 1. PURE CONTRACT MODULE TESTS (deriveLogicalMode, guard matrix, invariants)
// ============================================================================

test('Pure contract: deriveLogicalMode classifies all 12 modes and both boarding parents', () => {
  assert.equal(deriveLogicalMode(makeSnapshot({ phase: 'title' })), 'title');
  assert.equal(deriveLogicalMode(makeSnapshot({ phase: 'paused' })), 'paused');
  assert.equal(deriveLogicalMode(makeSnapshot({ phase: 'playing', isSailing: false, playerMode: 'walk' })), 'exploration');
  assert.equal(deriveLogicalMode(makeSnapshot({ phase: 'playing', isSailing: true, playerMode: 'sail' })), 'sailing');
  assert.equal(deriveLogicalMode(makeSnapshot({ phase: 'playing', isSailing: false, playerMode: 'swim' })), 'swimming');
  assert.equal(
    deriveLogicalMode(makeSnapshot({ phase: 'playing', isSailing: true, openSeaInCombat: true })),
    'open_sea_naval',
  );
  assert.equal(
    deriveLogicalMode(makeSnapshot({ phase: 'naval', navalBattle: { id: 'nb' } })),
    'dedicated_naval',
  );
  assert.equal(
    deriveLogicalMode(makeSnapshot({ phase: 'playing', openWorldFight: { id: 'ow' } })),
    'open_world_combat',
  );
  assert.equal(
    deriveLogicalMode(makeSnapshot({ phase: 'combat', combat: { arenaKind: 'island' } })),
    'turn_based_combat',
  );
  assert.equal(
    deriveLogicalMode(makeSnapshot({ phase: 'escape', escapeState: { id: 'esc' } })),
    'escape',
  );
  assert.equal(
    deriveLogicalMode(
      makeSnapshot({
        phase: 'combat',
        combat: { arenaKind: 'island' },
        escapeState: { id: 'esc' },
      }),
    ),
    'escape_arena',
  );

  const dedicatedBoarding = makeSnapshot({
    phase: 'combat',
    combat: { arenaKind: 'ship-deck' },
    navalBattle: { id: 'nb' },
  });
  assert.equal(deriveLogicalMode(dedicatedBoarding), 'boarding');
  assert.equal(getBoardingParent(dedicatedBoarding), 'dedicated_naval');

  const openSeaBoarding = makeSnapshot({
    phase: 'combat',
    combat: { arenaKind: 'ship-deck', boardingMeta: { openSeaVesselId: 'osv-1' } },
    navalBattle: null,
    openSeaInCombat: true,
  });
  assert.equal(deriveLogicalMode(openSeaBoarding), 'boarding');
  assert.equal(getBoardingParent(openSeaBoarding), 'open_sea_naval');
});

test('Pure contract: guard matrix allows legal edges and enforces all hard blocks', () => {
  // Legal edges
  assert.equal(checkTransitionAllowed('title', 'exploration', 'start_game').ok, true);
  assert.equal(checkTransitionAllowed('exploration', 'open_world_combat', 'start_encounter').ok, true);
  assert.equal(checkTransitionAllowed('open_world_combat', 'turn_based_combat', 'combat_mode_handoff').ok, true);
  assert.equal(checkTransitionAllowed('turn_based_combat', 'open_world_combat', 'combat_mode_handoff').ok, true);
  assert.equal(checkTransitionAllowed('dedicated_naval', 'boarding', 'board_dedicated_naval').ok, true);
  assert.equal(checkTransitionAllowed('boarding', 'dedicated_naval', 'boarding_end').ok, true);
  assert.equal(checkTransitionAllowed('open_sea_naval', 'boarding', 'board_open_sea').ok, true);
  assert.equal(checkTransitionAllowed('boarding', 'open_sea_naval', 'boarding_end').ok, true);
  assert.equal(checkTransitionAllowed('escape', 'escape_arena', 'start_escape_arena').ok, true);
  assert.equal(checkTransitionAllowed('escape_arena', 'escape', 'escape_arena_breakout').ok, true);
  assert.equal(checkTransitionAllowed('open_world_combat', 'paused', 'pause').ok, true);
  assert.equal(checkTransitionAllowed('paused', 'open_world_combat', 'resume').ok, true);
  assert.equal(checkTransitionAllowed('dedicated_naval', 'title', 'quit_to_title').ok, true);
  assert.equal(checkTransitionAllowed('turn_based_combat', 'exploration', 'load_local').ok, true);
  assert.equal(checkTransitionAllowed('dedicated_naval', 'sailing', 'load_cloud').ok, true);

  // Hard block: boarding -> open-world combat handoff
  const boardToOw = checkTransitionAllowed('boarding', 'open_world_combat', 'combat_mode_handoff');
  assert.equal(boardToOw.ok, false);
  assert.equal(boardToOw.code, 'BLOCKED_BOARDING_TO_OPEN_WORLD');

  // Hard block: escape <-> dedicated naval
  const escToNaval = checkTransitionAllowed('escape', 'dedicated_naval', 'start_naval');
  assert.equal(escToNaval.ok, false);
  assert.equal(escToNaval.code, 'BLOCKED_NAVAL_FROM_ESCAPE');

  const arenaToNaval = checkTransitionAllowed('escape_arena', 'dedicated_naval', 'start_naval');
  assert.equal(arenaToNaval.ok, false);
  assert.equal(arenaToNaval.code, 'BLOCKED_NAVAL_FROM_ESCAPE');

  const navalToEsc = checkTransitionAllowed('dedicated_naval', 'escape', 'start_escape');
  assert.equal(navalToEsc.ok, false);
  assert.equal(navalToEsc.code, 'BLOCKED_ESCAPE_FROM_NAVAL');

  // Hard block: load into non-exploration/sailing modes
  for (const illegal of ['turn_based_combat', 'open_world_combat', 'dedicated_naval', 'escape', 'boarding', 'title'] as const) {
    const res = checkTransitionAllowed('playing' as never, illegal, 'load_local');
    assert.equal(res.ok, false, `load_local should block landing in ${illegal}`);
    assert.equal(res.code, 'BLOCKED_LOAD_TARGET');
  }

  // Hard block: pause from title & raw set_phase into specialized modes
  assert.equal(checkTransitionAllowed('title', 'paused', 'pause').ok, false);
  assert.equal(checkTransitionAllowed('exploration', 'dedicated_naval', 'set_phase').ok, false);

  // Cleanup plan sanity: pause preserves blobs + flushes input; quit clears all blobs
  const pausePlan = planExitCleanup('open_world_combat', 'paused', 'pause');
  assert.equal(pausePlan.flushInput, true);
  assert.equal(pausePlan.clearOpenWorldFight, false);
  const quitPlan = planExitCleanup('open_world_combat', 'title', 'quit_to_title');
  assert.equal(quitPlan.flushInput, true);
  assert.equal(quitPlan.clearOpenWorldFight, true);
  assert.equal(quitPlan.clearNavalBattle, true);
  assert.equal(quitPlan.clearEscapeState, true);
  assert.equal(quitPlan.clearOpenSeaCombat, true);
});

test('Pure contract: assertModeInvariants passes legal nestings and rejects illegal overlaps', () => {
  // Legal nesting 1: dedicated naval boarding
  assert.equal(
    assertModeInvariants(
      makeSnapshot({
        phase: 'combat',
        combat: { arenaKind: 'ship-deck' },
        navalBattle: { id: 'nb-1' },
      }),
    ).ok,
    true,
  );

  // Legal nesting 2: escape arena battle
  assert.equal(
    assertModeInvariants(
      makeSnapshot({
        phase: 'combat',
        combat: { arenaKind: 'island' },
        escapeState: { id: 'esc-1' },
      }),
    ).ok,
    true,
  );

  // Legal open-sea boarding (no navalBattle needed)
  assert.equal(
    assertModeInvariants(
      makeSnapshot({
        phase: 'combat',
        combat: { arenaKind: 'ship-deck', boardingMeta: { openSeaVesselId: 'osv-9' } },
        openSeaInCombat: true,
      }),
    ).ok,
    true,
  );

  // Illegal: navalBattle + escapeState
  const navalAndEscape = assertModeInvariants(
    makeSnapshot({
      phase: 'escape',
      navalBattle: { id: 'nb-1' },
      escapeState: { id: 'esc-1' },
    }),
  );
  assert.equal(navalAndEscape.ok, false);

  // Illegal: openWorldFight + combat
  const owAndCombat = assertModeInvariants(
    makeSnapshot({
      phase: 'combat',
      openWorldFight: { id: 'ow-1' },
      combat: { arenaKind: 'island' },
    }),
  );
  assert.equal(owAndCombat.ok, false);

  // Illegal: dedicated navalBattle + openSeaNaval.inCombat (F8)
  const dualNaval = assertModeInvariants(
    makeSnapshot({
      phase: 'naval',
      navalBattle: { id: 'nb-1' },
      openSeaInCombat: true,
    }),
  );
  assert.equal(dualNaval.ok, false);

  // Illegal: phase === 'gameover' (F10 / Invariant 7)
  assert.equal(assertModeInvariants(makeSnapshot({ phase: 'gameover' })).ok, false);

  // Illegal: stale blob on title (Invariant 4)
  assert.equal(
    assertModeInvariants(
      makeSnapshot({ phase: 'title', openWorldFight: { id: 'stale' } }),
    ).ok,
    false,
  );
});

// ============================================================================
// 2. S0 TESTS: F1 (Pause / Resume / Quit / startGame) & F2 (Load Teardown)
// ============================================================================

test('S0 F1: OW fight pause/resume preserves exact fight contents; quit to title tears down all blobs cleanly', () => {
  useGameStore.getState().resetNewVoyage();
  useGameStore.getState().setCombatMode('open-world');
  const encId = useGameStore.getState().db.encounters[0].id;
  useGameStore.getState().startCombatEncounter(encId);

  const fightBefore = useGameStore.getState().openWorldFight;
  assert.ok(fightBefore, 'Expected active open-world fight');

  // Mutate fight HP, class resource, and cooldowns to verify exact preservation across pause/resume
  const mutatedEnemyHp = Math.max(1, fightBefore.enemies[0].hp - 17);
  const activeCrewId = useGameStore.getState().activeCrewId;
  const origRes = fightBefore.classResources[activeCrewId];
  useGameStore.setState({
    openWorldFight: {
      ...fightBefore,
      enemies: fightBefore.enemies.map((e, i) => (i === 0 ? { ...e, hp: mutatedEnemyHp } : e)),
      cooldowns: { ...fightBefore.cooldowns, 'test-power': 3.5 },
      classResources: origRes
        ? { ...fightBefore.classResources, [activeCrewId]: { ...origRes, value: 42 } }
        : fightBefore.classResources,
    },
  });

  // Pause via setPhase('paused') (coordinator-backed)
  useGameStore.getState().setPhase('paused');
  assert.equal(useGameStore.getState().phase, 'paused');
  assert.ok(useGameStore.getState().openWorldFight, 'Pause must preserve openWorldFight');
  assertStoreInvariants('after pause during OW fight');

  // Resume via setPhase('playing')
  useGameStore.getState().setPhase('playing');
  const afterResume = useGameStore.getState();
  assert.equal(afterResume.phase, 'playing');
  assert.ok(afterResume.openWorldFight, 'Resume must preserve openWorldFight');
  assert.equal(afterResume.openWorldFight!.enemies[0].hp, mutatedEnemyHp);
  assert.equal(afterResume.openWorldFight!.cooldowns['test-power'], 3.5);
  if (origRes) {
    assert.equal(afterResume.openWorldFight!.classResources[activeCrewId]?.value, 42);
  }
  assertStoreInvariants('after resume during OW fight');

  // Pause then Quit to Title (also mark openSeaNaval.inCombat dirty to verify teardown)
  useGameStore.setState({
    openSeaNaval: { ...useGameStore.getState().openSeaNaval, inCombat: true },
    activePanel: 'map',
    activeStoryBeatModalId: 'beat-1',
    lockOnEnabled: true,
    lockedTargetId: 'e-1',
    lockedTargetLabel: 'Target',
  });
  useGameStore.getState().pauseGame();
  useGameStore.getState().quitToTitle();

  const onTitle = useGameStore.getState();
  assert.equal(onTitle.phase, 'title');
  assert.equal(onTitle.openWorldFight, null);
  assert.equal(onTitle.combat, null);
  assert.equal(onTitle.navalBattle, null);
  assert.equal(onTitle.escapeState, null);
  assert.equal(onTitle.openSeaNaval.inCombat, false);
  assert.equal(onTitle.lockOnEnabled, false);
  assert.equal(onTitle.activePanel, null);
  assert.equal(onTitle.activeStoryBeatModalId, null);
  assertStoreInvariants('after quitToTitle');

  // Direct invalid setPhase('gameover' | 'naval') is safely ignored
  useGameStore.getState().setPhase('gameover');
  assert.equal(useGameStore.getState().phase, 'title');
  useGameStore.getState().setPhase('naval');
  assert.equal(useGameStore.getState().phase, 'title');

  // Start game from title lands cleanly in exploration
  useGameStore.getState().startGame(true);
  assert.equal(useGameStore.getState().phase, 'playing');
  assertStoreInvariants('after startGame from title');
});

test('S0 F2: loadGame and shared cloud-load helper tear down all live blobs & reset openSeaNaval (Option A)', () => {
  const memoryStorage = createMemoryStorage();
  const prevWindow = (globalThis as { window?: unknown }).window;
  (globalThis as { window?: unknown }).window = {
    localStorage: memoryStorage,
    setTimeout: () => 0,
  };

  try {
    useGameStore.getState().resetNewVoyage();
    useGameStore.setState({ gold: 777, bounty: 2_500_000, isSailing: false });
    const savedOk = useGameStore.getState().saveGame();
    assert.equal(savedOk, true);
    const savedRaw = memoryStorage.getItem(SAVE_STORAGE_KEY);
    assert.ok(savedRaw, 'Expected persisted JSON under SAVE_STORAGE_KEY');
    const savedParsed = JSON.parse(savedRaw!) as PersistedSaveData;

    // Verify saved JSON never persists live combat/naval/escape blobs
    assert.equal('combat' in savedParsed, false);
    assert.equal('navalBattle' in savedParsed, false);
    assert.equal('escapeState' in savedParsed, false);
    assert.equal('openWorldFight' in savedParsed, false);

    // Dirty the store with every live blob + non-default openSeaNaval + sim transients + panels
    const s0 = useGameStore.getState();
    const fakeNaval = createNavalBattleState({
      island: s0.db.islands[0],
      bounty: s0.bounty,
      ship: {
        hull: s0.ship.hull,
        maxHull: s0.ship.maxHull,
        speed: s0.ship.baseSpeed,
        cannonPower: s0.ship.cannonPower,
        upgrades: s0.ship.upgradesInstalled,
      },
      crewBonuses: { speedBonus: 0, hullBonus: 0, cannonBonus: 0, healBonus: 0, yieldBonus: 0, moraleBonus: 0 },
      seaOrigin: { x: -120, z: 75 },
      forcedFleetSize: 1,
    });
    const dirtyVessel = createOpenSeaEnemyVessel({ shipClass: 'frigate', x: 140, z: 90 });

    useGameStore.setState({
      phase: 'naval',
      navalBattle: fakeNaval,
      combat: { arenaKind: 'island' } as never,
      escapeState: { islandId: 'windward-cay' } as never,
      openWorldFight: { encounterId: 'stale' } as never,
      openSeaNaval: {
        ...createInitialOpenSeaNavalState(),
        inCombat: true,
        wanted: { tier: 3, heatProgress: 310, hunterSpawnTimer: 5 },
        vessels: [dirtyVessel],
      },
      lockOnEnabled: true,
      lockedTargetId: 'stale-target',
      lockedTargetLabel: 'Stale',
      activePanel: 'crew',
      activeStoryBeatModalId: 'beat-1',
    });
    simWorld.cameraShake = 3.2;
    simWorld.dodgeDashTimer = 0.5;
    inputController.triggerAction('KeyJ');

    // Local loadGame()
    const loadedLocal = useGameStore.getState().loadGame();
    assert.equal(loadedLocal, true);
    const afterLocal = useGameStore.getState();
    assert.equal(afterLocal.phase, 'playing');
    assert.equal(afterLocal.gold, 777);
    assert.equal(afterLocal.combat, null);
    assert.equal(afterLocal.navalBattle, null);
    assert.equal(afterLocal.escapeState, null);
    assert.equal(afterLocal.openWorldFight, null);
    assert.deepEqual(
      normalizeOpenSeaForEquality(afterLocal.openSeaNaval),
      normalizeOpenSeaForEquality(createInitialOpenSeaNavalState()),
    );
    assert.equal(afterLocal.lockOnEnabled, false);
    assert.equal(afterLocal.lockedTargetId, null);
    assert.equal(afterLocal.activePanel, null);
    assert.equal(afterLocal.activeStoryBeatModalId, null);
    assert.equal(simWorld.cameraShake, 0);
    assert.equal(simWorld.dodgeDashTimer, 0);
    assert.equal(inputController.sampleAndConsume(0.016).attackJustPressed, false);
    assertStoreInvariants('after loadGame');

    // Shared cloud-load helper with sailing save
    const sailingSave: PersistedSaveData = { ...savedParsed, isSailing: true, gold: 999 };
    useGameStore.setState({
      phase: 'escape',
      escapeState: { islandId: 'windward-cay' } as never,
      navalBattle: fakeNaval,
      openSeaNaval: {
        ...createInitialOpenSeaNavalState(),
        inCombat: true,
        wanted: { tier: 2, heatProgress: 180, hunterSpawnTimer: 12 },
        vessels: [dirtyVessel],
      },
    });
    const loadedCloud = useGameStore.getState().applyLoadedVoyageSnapshot(sailingSave, 'load_cloud');
    assert.equal(loadedCloud, true);
    const afterCloud = useGameStore.getState();
    assert.equal(afterCloud.phase, 'playing');
    assert.equal(afterCloud.isSailing, true);
    assert.equal(afterCloud.hudMode, 'sail');
    assert.equal(simWorld.playerMode, 'sail');
    assert.equal(afterCloud.gold, 999);
    assert.equal(afterCloud.combat, null);
    assert.equal(afterCloud.navalBattle, null);
    assert.equal(afterCloud.escapeState, null);
    assert.equal(afterCloud.openWorldFight, null);
    assert.deepEqual(
      normalizeOpenSeaForEquality(afterCloud.openSeaNaval),
      normalizeOpenSeaForEquality(createInitialOpenSeaNavalState()),
    );
    assertStoreInvariants('after shared cloud load');

    // Backwards-compatibility: legacy save without fightingStyle / classKits / story / placedBuilds / combatMode
    const seed = createSeedDatabase();
    const legacyCrew = seed.crew.map((c) => {
      const copy = { ...c } as Record<string, unknown>;
      delete copy.fightingStyle;
      return copy;
    });
    const legacySave = {
      version: 1,
      savedAt: '2025-01-01T00:00:00.000Z',
      db: {
        ...seed,
        crew: legacyCrew,
        classKits: undefined,
        story: undefined,
      },
      gold: 333,
      bounty: 1_800_000,
      inventory: { driftwood: 5 },
      unlockedIslands: ['windward-cay'],
      discoveredLandmarks: [],
      openedChests: [],
      gatheredNodes: [],
      clearedEncounters: [],
      ship: s0.ship,
      timeOfDay: 9,
      weather: 'clear',
      playerPos: { x: 0, y: 1.5, z: 76 },
      shipPos: { x: 11.5, y: 0.25, z: 107.5 },
      shipYaw: 0,
      isSailing: false,
    };
    memoryStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(legacySave));
    assert.equal(useGameStore.getState().loadGame(), true);
    assert.equal(useGameStore.getState().gold, 333);
    assert.ok(
      useGameStore.getState().db.crew.every((c) => Boolean(c.fightingStyle)),
      'Legacy load must hydrate fightingStyle for every crew member',
    );
    assert.equal(useGameStore.getState().saveGame(), true);
    const reSaved = JSON.parse(memoryStorage.getItem(SAVE_STORAGE_KEY)!) as Record<string, unknown>;
    assert.equal('combat' in reSaved, false);
    assert.equal('navalBattle' in reSaved, false);
    assert.equal('escapeState' in reSaved, false);
    assert.equal('openWorldFight' in reSaved, false);
  } finally {
    if (prevWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = prevWindow;
    }
  }
});

// ============================================================================
// 3. S1 TESTS: F3 (Mutual Exclusion), F4 (Input Flush), F5 (Fresh Voyage)
// ============================================================================

test('S1 F3 & F8: mutual exclusion across escape, naval, open-sea squadron, and open-sea boarding', () => {
  useGameStore.getState().resetNewVoyage();
  const s0 = useGameStore.getState();
  const staleNaval = createNavalBattleState({
    island: s0.db.islands[0],
    bounty: s0.bounty,
    ship: {
      hull: s0.ship.hull,
      maxHull: s0.ship.maxHull,
      speed: s0.ship.baseSpeed,
      cannonPower: s0.ship.cannonPower,
      upgrades: s0.ship.upgradesInstalled,
    },
    crewBonuses: { speedBonus: 0, hullBonus: 0, cannonBonus: 0, healBonus: 0, yieldBonus: 0, moraleBonus: 0 },
    seaOrigin: { x: -120, z: 75 },
    forcedFleetSize: 1,
  });

  // 1) Stale navalBattle present while in playing -> startIslandEscape leaves navalBattle null
  useGameStore.setState({ phase: 'playing', navalBattle: staleNaval });
  useGameStore.getState().startIslandEscape({ islandId: 'windward-cay', reason: 'manual-drill' });
  assert.equal(useGameStore.getState().phase, 'escape');
  assert.equal(useGameStore.getState().navalBattle, null);
  assert.ok(useGameStore.getState().escapeState);
  assertStoreInvariants('after startIslandEscape with stale navalBattle');

  // 2) With escapeState active, startNavalBattle does NOT leave both active (blocked by guard)
  useGameStore.getState().startNavalBattle({ islandId: 'windward-cay', forcedFleetSize: 1 });
  assert.equal(useGameStore.getState().phase, 'escape');
  assert.equal(useGameStore.getState().navalBattle, null);
  assert.ok(useGameStore.getState().escapeState);
  assertStoreInvariants('after blocked startNavalBattle during escape');

  // Also spawnNearbyOpenSeaSquadron and startCombatEncounter are blocked during escape
  useGameStore.getState().spawnNearbyOpenSeaSquadron({ kind: 'patrol', maxShips: 1 });
  assert.equal(useGameStore.getState().openSeaNaval.inCombat, false);
  useGameStore.getState().startCombatEncounter(s0.db.encounters[0].id);
  assert.equal(useGameStore.getState().phase, 'escape');
  assert.equal(useGameStore.getState().openWorldFight, null);
  assertStoreInvariants('after blocked open-sea & encounter starts during escape');

  // 3) Dedicated naval blocks open-sea spawn and escape without leaving overlaps
  useGameStore.getState().resetNewVoyage();
  useGameStore.getState().startNavalBattle({ islandId: 'windward-cay', forcedFleetSize: 1 });
  assert.equal(useGameStore.getState().phase, 'naval');
  assert.equal(useGameStore.getState().openSeaNaval.inCombat, false);
  assertStoreInvariants('after startNavalBattle');

  useGameStore.getState().spawnNearbyOpenSeaSquadron({ kind: 'patrol', maxShips: 1 });
  assert.equal(useGameStore.getState().openSeaNaval.inCombat, false);
  useGameStore.getState().startIslandEscape({ islandId: 'windward-cay', reason: 'manual-drill' });
  assert.equal(useGameStore.getState().escapeState, null);
  assertStoreInvariants('after blocked open-sea & escape during dedicated naval');

  useGameStore.getState().finishNavalBattleAndReturn();
  assert.equal(useGameStore.getState().phase, 'playing');
  assert.equal(useGameStore.getState().navalBattle, null);
  assertStoreInvariants('after finishNavalBattleAndReturn');

  // 4) boardOpenSeaVessel leaves no stale navalBattle
  useGameStore.getState().resetNewVoyage();
  simWorld.shipHydro.x = 160;
  simWorld.shipHydro.z = 100;
  simWorld.shipHydro.sailGear = 'stopped';
  const disabledEnemy = {
    ...createOpenSeaEnemyVessel({ shipClass: 'brig', x: 168, z: 100 }),
    status: 'disabled' as const,
    hull: 0,
  };
  useGameStore.setState({
    phase: 'playing',
    isSailing: true,
    navalBattle: staleNaval, // stale legacy navalBattle injected
    openSeaNaval: {
      ...createInitialOpenSeaNavalState(),
      inCombat: true,
      selectedVesselId: disabledEnemy.id,
      vessels: [disabledEnemy],
    },
  });
  const boarded = useGameStore.getState().boardOpenSeaVessel(disabledEnemy.id);
  assert.equal(boarded, true);
  assert.equal(useGameStore.getState().phase, 'combat');
  assert.equal(useGameStore.getState().combat?.arenaKind, 'ship-deck');
  assert.equal(useGameStore.getState().combat?.boardingMeta?.openSeaVesselId, disabledEnemy.id);
  assert.equal(useGameStore.getState().navalBattle, null);
  assertStoreInvariants('after boardOpenSeaVessel with stale navalBattle');
});

test('S1 F4: transition input flush clears queued edges, virtual axes, and suppresses held keys until keyup', () => {
  useGameStore.getState().resetNewVoyage();

  // Queue mobile edge, virtual stick movement, and physically held keys
  inputController.triggerAction('KeyJ');
  inputController.setVirtualMove(1, -1);
  inputController.handleKeyDownCode('KeyW');
  inputController.handleKeyDownCode('KeyK');

  // Run a mode transition that flushes input (pause)
  useGameStore.getState().pauseGame();

  const afterFlush = inputController.sampleAndConsume(0.016);
  assert.equal(afterFlush.attackJustPressed, false, 'Queued KeyJ attack edge must be flushed');
  assert.equal(afterFlush.power1JustPressed, false, 'Held KeyK edge must be flushed');
  assert.equal(afterFlush.power1Held, false, 'Held KeyK state must be flushed');
  assert.equal(afterFlush.moveX, 0, 'Virtual moveX must be zeroed');
  assert.equal(afterFlush.moveZ, 0, 'Virtual moveZ and held KeyW must be zeroed');

  // Key still physically held (OS repeat keydown before keyup) must stay suppressed
  inputController.handleKeyDownCode('KeyW');
  inputController.handleKeyDownCode('KeyK');
  const whileStillHeld = inputController.sampleAndConsume(0.016);
  assert.equal(whileStillHeld.moveZ, 0, 'Suppressed KeyW must not register before keyup');
  assert.equal(whileStillHeld.power1JustPressed, false, 'Suppressed KeyK must not fire before keyup');
  assert.equal(whileStillHeld.power1Held, false);

  // Release and press again -> input works normally
  inputController.handleKeyUpCode('KeyW');
  inputController.handleKeyUpCode('KeyK');
  inputController.handleKeyDownCode('KeyW');
  const afterRepress = inputController.sampleAndConsume(0.016);
  assert.ok(afterRepress.moveZ < 0, 'Re-pressed KeyW after keyup should register movement');

  // Clean up held key
  inputController.handleKeyUpCode('KeyW');
  useGameStore.getState().resumeGame();
});

test('S1 F5: resetNewVoyage resets openSeaNaval (wanted tier, vessels, fleet, combat) to initial state', () => {
  useGameStore.getState().resetNewVoyage();
  const vessel = createOpenSeaEnemyVessel({ shipClass: 'frigate', x: 180, z: 120 });
  useGameStore.setState({
    openSeaNaval: {
      ...createInitialOpenSeaNavalState(),
      inCombat: true,
      wanted: { tier: 3, heatProgress: 340, hunterSpawnTimer: 4 },
      vessels: [vessel],
      selectedVesselId: vessel.id,
    },
  });
  simWorld.cameraShake = 2.0;

  useGameStore.getState().resetNewVoyage();
  const after = useGameStore.getState();
  assert.deepEqual(
    normalizeOpenSeaForEquality(after.openSeaNaval),
    normalizeOpenSeaForEquality(createInitialOpenSeaNavalState()),
  );
  assert.equal(after.phase, 'playing');
  assert.equal(after.combat, null);
  assert.equal(after.navalBattle, null);
  assert.equal(after.escapeState, null);
  assert.equal(after.openWorldFight, null);
  assert.equal(simWorld.cameraShake, 0);
  assertStoreInvariants('after resetNewVoyage');
});

// ============================================================================
// 4. S2 / S3 & REGRESSION TESTS (F6 handoff, boarding refusal, F7 flee, F9 escape)
// ============================================================================

test('S2 F6 & C1-2 wiring: store setCombatMode OW -> TB -> OW preserves vitals, resources, styles, and boss phase', () => {
  useGameStore.getState().resetNewVoyage();
  useGameStore.getState().setCombatMode('open-world');
  const encId = useGameStore.getState().db.encounters[0].id;
  useGameStore.getState().startCombatEncounter(encId);

  const before = useGameStore.getState();
  const owFight = before.openWorldFight!;
  const activeCrewId = before.activeCrewId;
  const activeCrew = before.db.crew.find((c) => c.id === activeCrewId)!;
  const expectedHp = Math.max(10, activeCrew.stats.hp - 12);
  const expectedEnemyHp = Math.max(5, owFight.enemies[0].hp - 11);
  const resBefore = owFight.classResources[activeCrewId];

  useGameStore.setState({
    db: {
      ...before.db,
      crew: before.db.crew.map((c) =>
        c.id === activeCrewId ? { ...c, stats: { ...c.stats, hp: expectedHp } } : c,
      ),
    },
    openWorldFight: {
      ...owFight,
      enemies: owFight.enemies.map((e, i) =>
        i === 0
          ? { ...e, hp: expectedEnemyHp, statuses: [{ id: 'burning', timeLeft: 8 }] }
          : e,
      ),
      cooldowns: { ...owFight.cooldowns, 'power-handoff-check': 8 },
      classResources: resBefore
        ? { ...owFight.classResources, [activeCrewId]: { ...resBefore, value: 37 } }
        : owFight.classResources,
    },
  });

  // OW -> TB via store setCombatMode
  useGameStore.getState().setCombatMode('turn-based');
  const inTb = useGameStore.getState();
  assert.equal(inTb.phase, 'combat');
  assert.equal(inTb.openWorldFight, null);
  assert.ok(inTb.combat);
  const tbHero = inTb.combat!.combatants.find((c) => c.team === 'party' && c.sourceId === activeCrewId)!;
  const tbEnemy = inTb.combat!.combatants.find((c) => c.team === 'enemy' && c.id === owFight.enemies[0].id)!;
  assert.equal(tbHero.hp, expectedHp);
  assert.equal(tbHero.role, activeCrew.role);
  assert.equal(tbHero.fightingStyle, activeCrew.fightingStyle);
  if (resBefore) {
    assert.equal(tbHero.classResource?.value, 37);
  }
  assert.equal(tbEnemy.hp, expectedEnemyHp);
  assert.ok(tbEnemy.statuses.some((s) => s.id === 'burning'));
  assertStoreInvariants('after OW -> TB handoff');

  // TB -> OW via store setCombatMode
  useGameStore.getState().setCombatMode('open-world');
  const backOw = useGameStore.getState();
  assert.equal(backOw.phase, 'playing');
  assert.equal(backOw.combat, null);
  assert.ok(backOw.openWorldFight);
  const heroBack = backOw.db.crew.find((c) => c.id === activeCrewId)!;
  assert.equal(heroBack.stats.hp, expectedHp);
  assert.equal(heroBack.role, activeCrew.role);
  assert.equal(heroBack.fightingStyle, activeCrew.fightingStyle);
  const enemyBack = backOw.openWorldFight!.enemies.find((e) => e.id === owFight.enemies[0].id)!;
  assert.equal(enemyBack.hp, expectedEnemyHp);
  assert.ok(enemyBack.statuses.some((s) => s.id === 'burning'));
  if (resBefore) {
    assert.equal(backOw.openWorldFight!.classResources[activeCrewId]?.value, 37);
  }
  assertStoreInvariants('after TB -> OW handoff');

  // F6 additive boss fields round-trip (isBoss, bossPhase, bossArchetype, telegraphStyle)
  useGameStore.getState().resetNewVoyage();
  useGameStore.getState().spawnBossVariationTest();
  const bossFight = useGameStore.getState().openWorldFight!;
  assert.equal(bossFight.enemies[0].isBoss, true);
  useGameStore.setState({
    openWorldFight: {
      ...bossFight,
      enemies: bossFight.enemies.map((e, i) => (i === 0 ? { ...e, bossPhase: 2 as const } : e)),
    },
  });
  useGameStore.getState().setCombatMode('turn-based');
  const tbBoss = useGameStore.getState().combat!.combatants.find((c) => c.team === 'enemy')!;
  assert.equal(tbBoss.isBoss, true);
  assert.equal(tbBoss.bossPhase, 2);
  assert.equal(tbBoss.bossArchetype, bossFight.enemies[0].bossArchetype);
  assert.equal(tbBoss.telegraphStyle, bossFight.enemies[0].telegraphStyle);
  useGameStore.getState().setCombatMode('open-world');
  const owBossBack = useGameStore.getState().openWorldFight!.enemies[0];
  assert.equal(owBossBack.isBoss, true);
  assert.equal(owBossBack.bossPhase, 2);
  assert.equal(owBossBack.bossArchetype, bossFight.enemies[0].bossArchetype);
  assert.equal(owBossBack.telegraphStyle, bossFight.enemies[0].telegraphStyle);
  assertStoreInvariants('after boss OW -> TB -> OW round trip');
});

test('Invariant 6: ship-deck boarding refuses open-world combat handoff', () => {
  useGameStore.getState().resetNewVoyage();
  useGameStore.getState().startNavalBattle({ islandId: 'windward-cay', forcedFleetSize: 1 });
  const nb = useGameStore.getState().navalBattle!;
  // Bring enemy ship into grapple range & weakened state
  useGameStore.setState({
    navalBattle: {
      ...nb,
      enemyShips: nb.enemyShips.map((s) => ({
        ...s,
        x: nb.playerShip.x + 8,
        z: nb.playerShip.z,
        hull: Math.max(1, Math.round(s.maxHull * 0.3)),
      })),
    },
  });
  useGameStore.getState().boardEnemyShip(nb.enemyShips[0].id);
  assert.equal(useGameStore.getState().phase, 'combat');
  assert.equal(useGameStore.getState().combat?.arenaKind, 'ship-deck');
  assertStoreInvariants('after boardEnemyShip');

  // Attempt open-world switch -> must be refused
  useGameStore.getState().setCombatMode('open-world');
  assert.equal(useGameStore.getState().phase, 'combat');
  assert.equal(useGameStore.getState().combat?.arenaKind, 'ship-deck');
  assert.equal(useGameStore.getState().openWorldFight, null);
  assertStoreInvariants('after refused boarding -> open-world handoff');
});

test('S2 F7: openWorldFlee clears fight & lock-on, flushes input, preserves HP, and keeps encounter re-triggerable', () => {
  useGameStore.getState().resetNewVoyage();
  useGameStore.getState().setCombatMode('open-world');
  const encId = useGameStore.getState().db.encounters[0].id;
  useGameStore.getState().startCombatEncounter(encId);
  useGameStore.setState({ lockOnEnabled: true });
  simWorld.cameraShake = 1.8;
  inputController.triggerAction('KeyJ');

  const hpBefore = useGameStore.getState().db.crew[0].stats.hp;
  useGameStore.getState().openWorldFlee();

  const after = useGameStore.getState();
  assert.equal(after.openWorldFight, null);
  assert.equal(after.lockOnEnabled, false);
  assert.equal(after.lockedTargetId, null);
  assert.equal(after.lockedTargetLabel, null);
  assert.equal(after.db.crew[0].stats.hp, hpBefore);
  assert.equal(after.clearedEncounters.includes(encId), false, 'Fleeing must leave encounter re-triggerable');
  assert.equal(simWorld.cameraShake, 0);
  assert.equal(inputController.sampleAndConsume(0.016).attackJustPressed, false);
  assertStoreInvariants('after openWorldFlee');
});

test('S2 F9: escape entry forces consistent on-foot locomotion; escape finish sails on success and walks on capture', () => {
  useGameStore.getState().resetNewVoyage();
  // Start from sailing state
  simWorld.playerMode = 'sail';
  simWorld.sailOpen = true;
  simWorld.shipSpeed = 10;
  useGameStore.setState({ isSailing: true, hudMode: 'sail' });

  useGameStore.getState().startIslandEscape({ islandId: 'windward-cay', reason: 'manual-drill' });
  const inEscape = useGameStore.getState();
  assert.equal(inEscape.phase, 'escape');
  assert.equal(inEscape.isSailing, false);
  assert.equal(inEscape.hudMode, 'walk');
  assert.equal(simWorld.playerMode, 'walk');
  assertStoreInvariants('after escape entry from sailing');

  // Escape retry resets cleanly
  useGameStore.getState().retryIslandEscape();
  assert.equal(useGameStore.getState().phase, 'escape');
  assert.equal(useGameStore.getState().isSailing, false);
  assert.equal(simWorld.playerMode, 'walk');
  assertStoreInvariants('after retryIslandEscape');

  // Escape finish (escaped) -> sailing
  useGameStore.setState({
    escapeState: {
      ...useGameStore.getState().escapeState!,
      outcome: {
        status: 'escaped',
        rank: 'S',
        headline: 'Escaped!',
        turnsTaken: 4,
        arenasFought: 0,
        viceAdmiralFought: false,
        goldReward: 200,
        bountyReward: 150000,
        wrongPaths: 0,
        timeRemainingSeconds: 45,
      },
    },
  });
  useGameStore.getState().finishEscapeSequence();
  assert.equal(useGameStore.getState().phase, 'playing');
  assert.equal(useGameStore.getState().escapeState, null);
  assert.equal(useGameStore.getState().isSailing, true);
  assert.equal(useGameStore.getState().hudMode, 'sail');
  assert.equal(simWorld.playerMode, 'sail');
  assertStoreInvariants('after escape finish (escaped)');

  // Escape finish (captured) -> on-foot at Windward Cay
  useGameStore.getState().startIslandEscape({ islandId: 'windward-cay', reason: 'manual-drill' });
  useGameStore.setState({
    escapeState: {
      ...useGameStore.getState().escapeState!,
      outcome: {
        status: 'captured',
        rank: 'C',
        headline: 'Blockaded!',
        turnsTaken: 6,
        arenasFought: 1,
        viceAdmiralFought: true,
        goldReward: 0,
        bountyReward: 50000,
        wrongPaths: 2,
        timeRemainingSeconds: 0,
      },
    },
  });
  useGameStore.getState().finishEscapeSequence();
  assert.equal(useGameStore.getState().phase, 'playing');
  assert.equal(useGameStore.getState().escapeState, null);
  assert.equal(useGameStore.getState().isSailing, false);
  assert.equal(useGameStore.getState().hudMode, 'walk');
  assert.equal(simWorld.playerMode, 'walk');
  assertStoreInvariants('after escape finish (captured)');
});
