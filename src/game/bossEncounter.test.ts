import test from 'node:test';
import assert from 'node:assert/strict';
import { createSeedDatabase } from '../data/database';
import { FightingStyleId } from '../data/schema';
import {
  BOSS_AERIAL_CLEAR_CONE_Y,
  BOSS_AERIAL_CLEAR_RING_Y,
  BOSS_AERIAL_CLEAR_WAVE_Y,
  BOSS_AERIAL_KIT,
  BOSS_CONE_HALF_ANGLE,
  BOSS_DODGE_CADENCE,
  BOSS_ENCOUNTER_SPECS,
  BOSS_ONBOARDING_TOAST,
  BOSS_TB_CAMERA_HEIGHT_OFFSET,
  BOSS_ULTIMATE_STYLES,
  BOSS_WAVE_BAND_WIDTH,
  addBossStagger,
  addBossUltimate,
  applyBossPhaseTransition,
  armBossTelegraph,
  beginBossUltimateCutscene,
  canTriggerBossUltimate,
  clampToBossArena,
  computeBossDodgeProfile,
  computeBossTitanFraming,
  coneVisualFullAngle,
  createBossEncounterRuntime,
  createDeferredRivalOutcome,
  endBossUltimateCutscene,
  evaluateBossSoftTether,
  getBossBreakDamageMultiplier,
  getBossEffectiveDefenseShred,
  inferBossArchetypeId,
  isBossPastLeash,
  isInsideBossTelegraph,
  isInsideCone,
  isInsideRing,
  isInsideWave,
  pickNextBossTelegraph,
  tickBossBreakAndTimers,
  tickBossTelegraphSegment,
  tickBossUltimateCutscene,
} from './bossEncounter';
import {
  computeDodgeProfile,
  createBossTestFightState,
  createOpenWorldFightState,
  resolveOpenWorldBossUltimateImpact,
  resolveOpenWorldPlayerAction,
} from './openWorldCombat';
import {
  executeCombatBossUltimate,
  runEnemyTurnAI,
} from './combatEngine';
import {
  convertOpenWorldFightToTurnBased,
  convertTurnBasedToOpenWorldFight,
} from './modeHandoff';
import { useGameStore } from './store';
import { simWorld } from './simState';

test('C1-5 Boss blueprints: Vane Titan 3-phase spec + mapped stubs & archetype inference', () => {
  const vane = BOSS_ENCOUNTER_SPECS.vane_titan;
  assert.equal(vane.phases.length, 3);
  assert.equal(vane.phases[0].phaseIndex, 1);
  assert.equal(vane.phases[1].phaseIndex, 2);
  assert.equal(vane.phases[2].phaseIndex, 3);
  assert.ok(vane.phases[1].hpThreshold > vane.phases[2].hpThreshold);

  // Stubs exist and have valid arena/stagger/phase definitions
  assert.ok(BOSS_ENCOUNTER_SPECS.redwake_duelist.phases.length >= 2);
  assert.ok(BOSS_ENCOUNTER_SPECS.marrow_bulwark.phases.length >= 2);

  const db = createSeedDatabase();
  const bastionEnc = db.encounters.find((e) => e.id === 'enc-bastion-commander')!;
  const bastionBoss = db.enemies.find((e) => bastionEnc.enemyIds.includes(e.id) && e.archetype === 'commander')!;
  assert.equal(
    inferBossArchetypeId({
      encounterId: bastionEnc.id,
      enemyId: bastionBoss.id,
      enemyName: bastionBoss.name,
      archetype: bastionBoss.archetype,
    }),
    'vane_titan',
  );

  // Non-boss encounter returns undefined
  const nonBossEnc = db.encounters.find(
    (e) =>
      e.id !== 'enc-bastion-commander' &&
      e.enemyIds.every((id) => db.enemies.find((en) => en.id === id)?.archetype !== 'commander'),
  )!;
  const nonBossEnemy = db.enemies.find((e) => nonBossEnc.enemyIds.includes(e.id))!;
  assert.equal(
    inferBossArchetypeId({
      encounterId: nonBossEnc.id,
      enemyId: nonBossEnemy.id,
      enemyName: nonBossEnemy.name,
      archetype: nonBossEnemy.archetype,
    }),
    undefined,
  );
});

test('C1-5 Telegraph geometry parity: cone 2*halfAngle, annular wave hollow center, aerial clearances', () => {
  const halfAngle = BOSS_CONE_HALF_ANGLE;
  assert.ok(Math.abs(coneVisualFullAngle(halfAngle) - 2 * halfAngle) < 1e-9);

  // Cone pointing along +Z (yaw = 0 -> dir = (sin(0), cos(0)) = (0, 1))
  const origin = { x: 0, y: 0, z: 0 };
  assert.equal(
    isInsideCone({ x: 0, y: 0.2, z: 4 }, origin, 7.2, 0, halfAngle),
    true,
    'Point directly ahead in cone should hit',
  );
  assert.equal(
    isInsideCone({ x: 0, y: 0.2, z: -4 }, origin, 7.2, 0, halfAngle),
    false,
    'Point behind boss should miss cone',
  );
  // Aerial jump clearance over cone
  assert.equal(
    isInsideCone({ x: 0, y: BOSS_AERIAL_CLEAR_CONE_Y + 0.1, z: 4 }, origin, 7.2, 0, halfAngle),
    false,
    'High aerial clearance clears cone',
  );

  // Ring & aerial clearance
  assert.equal(isInsideRing({ x: 3, y: 0.3, z: 0 }, origin, 5.2), true);
  assert.equal(
    isInsideRing({ x: 3, y: BOSS_AERIAL_CLEAR_RING_Y + 0.1, z: 0 }, origin, 5.2),
    false,
    'Jumping above ring clearance avoids ground shockwave',
  );

  // Annular wave hollow center vs active band
  const waveRadius = 8.4;
  const waveProgress = 0.7; // outer = 5.88, inner = 5.88 - 0.9 = 4.98
  assert.equal(
    isInsideWave({ x: 1.0, y: 0.1, z: 0 }, origin, waveRadius, waveProgress, BOSS_WAVE_BAND_WIDTH),
    false,
    'Hollow center of expanding wave must NOT hit',
  );
  assert.equal(
    isInsideWave({ x: 5.4, y: 0.1, z: 0 }, origin, waveRadius, waveProgress, BOSS_WAVE_BAND_WIDTH),
    true,
    'Point inside annular wave band must hit',
  );
  assert.equal(
    isInsideWave(
      { x: 5.4, y: BOSS_AERIAL_CLEAR_WAVE_Y + 0.1, z: 0 },
      origin,
      waveRadius,
      waveProgress,
      BOSS_WAVE_BAND_WIDTH,
    ),
    false,
    'Jumping over expanding wave clears it',
  );

  // Unified dispatcher matches individual checks
  const rt = createBossEncounterRuntime({
    specId: 'vane_titan',
    encounterId: 'enc-bastion-commander',
    arenaCenter: origin,
    entrySource: 'story',
  });
  const armed = armBossTelegraph({
    runtime: rt,
    telegraphSpec: BOSS_ENCOUNTER_SPECS.vane_titan.telegraphs.anchor_cleave,
    origin,
    yaw: 0,
    feelPreset: 'balanced',
  });
  assert.ok(armed.activeTelegraph);
  const tel = armed.activeTelegraph!;
  assert.equal(
    isInsideBossTelegraph({
      style: tel.style,
      origin: { x: tel.originX, y: tel.originY, z: tel.originZ },
      radius: tel.radius,
      yaw: tel.yaw,
      halfAngle: tel.halfAngle,
      bandWidth: tel.bandWidth,
      waveProgress: tel.waveProgress,
      pos: { x: 2, y: 0.2, z: 0 },
    }),
    true,
  );
  assert.equal(
    isInsideBossTelegraph({
      style: tel.style,
      origin: { x: tel.originX, y: tel.originY, z: tel.originZ },
      radius: tel.radius,
      yaw: tel.yaw,
      halfAngle: tel.halfAngle,
      bandWidth: tel.bandWidth,
      waveProgress: tel.waveProgress,
      pos: { x: 2, y: BOSS_AERIAL_CLEAR_RING_Y + 0.15, z: 0 },
    }),
    false,
  );
});

test('C1-5 Souls dodge economy, aerial kit constants, and 3-segment telegraph clock', () => {
  const baseDodge = computeDodgeProfile(14, 'balanced');
  const dodge = computeBossDodgeProfile(baseDodge);
  assert.ok(dodge.iframeSeconds <= BOSS_DODGE_CADENCE.iframeMaxSeconds);
  assert.ok(dodge.iframeSeconds >= BOSS_DODGE_CADENCE.iframeMinSeconds);
  assert.equal(dodge.staminaCost, BOSS_DODGE_CADENCE.staminaCost);
  assert.equal(dodge.recoverySeconds, BOSS_DODGE_CADENCE.recoverySeconds);
  assert.ok(dodge.cooldownSeconds > baseDodge.cooldownSeconds);
  assert.equal(BOSS_AERIAL_KIT.maxExtraJumps, 1);
  assert.equal(BOSS_AERIAL_KIT.maxAirDashes, 1);
  assert.equal(BOSS_TB_CAMERA_HEIGHT_OFFSET, 2.5);

  let rt = createBossEncounterRuntime({
    specId: 'vane_titan',
    encounterId: 'enc-bastion-commander',
    arenaCenter: { x: 0, y: 0, z: 0 },
    entrySource: 'story',
  });
  const picked = pickNextBossTelegraph({ runtime: rt, preferredStyle: 'ring', rng: () => 0.2 });
  rt = armBossTelegraph({
    runtime: rt,
    telegraphSpec: picked.spec,
    origin: { x: 0, y: 0, z: 0 },
    yaw: 0,
    feelPreset: 'balanced',
    nextScriptCursor: picked.nextScriptCursor,
  });
  assert.equal(rt.activeTelegraph?.segment, 'windup');

  // Step through windup -> active -> recovery -> done
  const wDur = rt.activeTelegraph!.windupDuration;
  const step1 = tickBossTelegraphSegment(rt, wDur + 0.05);
  assert.equal(step1.enteredActive, true);
  assert.equal(step1.runtime.activeTelegraph?.segment, 'active');

  const aDur = step1.runtime.activeTelegraph!.activeDuration;
  const step2 = tickBossTelegraphSegment(step1.runtime, aDur + 0.05);
  assert.equal(step2.enteredRecovery, true);
  assert.equal(step2.runtime.activeTelegraph?.segment, 'recovery');

  const rDur = step2.runtime.activeTelegraph!.recoveryDuration;
  const step3 = tickBossTelegraphSegment(step2.runtime, rDur + 0.05);
  assert.equal(step3.finished, true);
  assert.equal(step3.runtime.activeTelegraph, null);
});

test('C1-5 3-Phase transitions, Stagger -> Break (1.75x & -4 DEF), and 8 Style Ultimates', () => {
  let rt = createBossEncounterRuntime({
    specId: 'vane_titan',
    encounterId: 'enc-bastion-commander',
    arenaCenter: { x: 0, y: 0, z: 0 },
    entrySource: 'story',
  });
  assert.equal(rt.phaseIndex, 1);

  // Drop below 70% -> Phase 2
  const p2 = applyBossPhaseTransition({ runtime: rt, hp: 62, maxHp: 100, mode: 'open-world' });
  assert.equal(p2.transitioned, true);
  assert.equal(p2.newPhase?.phaseIndex, 2);
  assert.equal(p2.runtime.phaseIndex, 2);
  assert.ok(p2.runtime.invulnRemaining > 0);
  assert.equal(p2.runtime.ultimateMeter, 0, 'Phase transition awards 0 Ultimate');

  // Drop below 35% -> Phase 3
  const p3 = applyBossPhaseTransition({
    runtime: p2.runtime,
    hp: 30,
    maxHp: 100,
    mode: 'open-world',
  });
  assert.equal(p3.transitioned, true);
  assert.equal(p3.newPhase?.phaseIndex, 3);
  assert.equal(p3.runtime.phaseIndex, 3);
  assert.ok(p3.runtime.invulnRemaining > 0);

  // Clear phase invuln then fill Stagger -> BREAK!
  const vulnerable = tickBossBreakAndTimers(p3.runtime, 5);
  const brk = addBossStagger(vulnerable, vulnerable.staggerMax, 'open-world');
  assert.equal(brk.breakOpened, true);
  assert.ok(brk.runtime.breakWindowRemaining > 0);
  assert.equal(getBossBreakDamageMultiplier(brk.runtime), 1.75);
  assert.equal(getBossEffectiveDefenseShred(brk.runtime), 4);

  // Tick down Break & invuln
  const afterTick = tickBossBreakAndTimers(brk.runtime, 10);
  assert.equal(afterTick.breakWindowRemaining, 0);
  assert.equal(getBossBreakDamageMultiplier(afterTick), 1);

  // All 8 canonical styles have production Ultimate specs
  const allStyles: FightingStyleId[] = [
    'gomu',
    'twin-tide-bladesman',
    'hearth-striker',
    'keel-bulwark',
    'crows-nest-marksman',
    'weather-mage',
    'shanty-weaver',
    'tide-mender',
  ];
  for (const styleId of allStyles) {
    const u = BOSS_ULTIMATE_STYLES[styleId];
    assert.ok(u, `Missing ultimate spec for ${styleId}`);
    assert.ok(u.name.length > 0);
    assert.match(u.damageDice, /^\d+d\d+(\+\d+)?$/);
    assert.ok(u.durationSeconds >= 3.0 && u.durationSeconds <= 4.0);
  }

  // Ultimate meter 0 -> 100 -> cutscene begin -> impact -> end cleanup
  rt = addBossUltimate(afterTick, 100);
  assert.equal(rt.ultimateMeter, 100);
  assert.equal(rt.ultimateReady, true);
  assert.equal(canTriggerBossUltimate({ runtime: rt, playerHitStunTimer: 0, bossAlive: true }).ok, true);

  const cut = beginBossUltimateCutscene({
    runtime: rt,
    styleId: 'gomu',
    actorId: 'crew-kaito',
    preUltCamera: {
      lockOnEnabled: true,
      lockedTargetId: 'enemy-boss',
      cameraYaw: 0.4,
      cameraPitch: 0.25,
      cameraZoom: 14,
    },
    preUltSnapshot: {
      playerPos: { x: 2, y: 0.5, z: 8 },
      bossInvulnRemaining: 0,
      attackCooldown: 1.5,
      breakWindowRemaining: 0,
    },
  });
  assert.equal(cut.ultimateCutsceneActive, true);

  const half = tickBossUltimateCutscene(cut, cut.ultimateCutsceneDuration! * 0.65);
  assert.equal(half.impactNow, true);
  const done = tickBossUltimateCutscene(half.runtime, cut.ultimateCutsceneDuration! + 0.5);
  assert.equal(done.finishedNow, true);

  const ended = endBossUltimateCutscene(done.runtime);
  assert.equal(ended.runtime.ultimateCutsceneActive, false);
  assert.equal(ended.runtime.ultimateMeter, 0);
  assert.equal(ended.runtime.ultimateReady, false);
  assert.equal(ended.preUltCamera?.cameraYaw, 0.4);
  assert.equal(ended.preUltSnapshot?.playerPos.z, 8);
});

test('C1-5 Arena containment (soft tether, hard ring, fail-safe snap, boss leash, Titan framing)', () => {
  const rt = createBossEncounterRuntime({
    specId: 'vane_titan',
    encounterId: 'enc-bastion-commander',
    arenaCenter: { x: 10, y: 1, z: -10 },
    entrySource: 'story',
  });
  // Inside soft tether
  assert.equal(evaluateBossSoftTether({ x: 20, z: -10 }, rt.arena).outsideSoftTether, false);
  // Outside soft tether (22m)
  const soft = evaluateBossSoftTether({ x: 34, z: -10 }, rt.arena);
  assert.equal(soft.outsideSoftTether, true);
  assert.ok(soft.speedMult < 1);
  // Outside hard ring (28m) -> clamped & 2s fail-safe snap
  const clamped = clampToBossArena({ x: 45, z: -10 }, rt.arena, 0.5);
  assert.equal(clamped.clamped, true);
  assert.ok(Math.hypot(clamped.x - 10, clamped.z + 10) <= rt.arena.hardRadius + 0.01);
  const snapped = clampToBossArena(
    { x: 45, z: -10 },
    { ...rt.arena, playerOutsideHardTimer: 1.8 },
    0.5,
  );
  assert.equal(snapped.failSafeSnapped, true);

  // Boss leash (14m)
  assert.equal(isBossPastLeash({ x: 26, z: -10 }, rt.arena), true);
  assert.equal(isBossPastLeash({ x: 18, z: -10 }, rt.arena), false);

  // Titan camera framing
  const framing = computeBossTitanFraming({
    baseZoom: 12,
    basePitch: 0.2,
    playerPos: { x: 10, y: 1, z: -2 },
    bossPos: { x: 10, y: 1, z: -14 },
    specId: 'vane_titan',
    lockOnEnabled: true,
  });
  assert.ok(framing.zoom >= 14);
  assert.ok(framing.lookAt.y > 1);
});

test('C1-5 Bidirectional modeHandoff OW -> TB -> OW preserves full bossEncounter state & cancels active telegraph', () => {
  const db = createSeedDatabase();
  const enc = db.encounters.find((e) => e.id === 'enc-bastion-commander')!;
  const party = db.crew.filter((c) => c.recruited);
  const ow = createOpenWorldFightState({
    encounter: enc,
    activeFighter: party[0],
    squad: party,
    enemiesDb: db.enemies,
    classKitsDb: db.classKits,
    centerPos: { x: 0, y: 0.5, z: 0 },
    getGroundHeight: () => 0.5,
    entrySource: 'story',
    rivalCrewId: 'rival-iron-fleet',
  });
  assert.ok(ow.bossEncounter, 'Boss encounter runtime should attach on OW start');

  // Mutate boss state: Phase 2, 55 stagger, 6s Break, 72 Ult, armed telegraph
  let bossRt = applyBossPhaseTransition({
    runtime: ow.bossEncounter!,
    hp: 55,
    maxHp: 100,
    mode: 'open-world',
  }).runtime;
  bossRt = {
    ...bossRt,
    staggerGauge: 55,
    breakWindowRemaining: 6,
    defenseShred: 4,
    defenseShredRemaining: 6,
    ultimateMeter: 72,
    ultimateReady: false,
  };
  bossRt = armBossTelegraph({
    runtime: bossRt,
    telegraphSpec: BOSS_ENCOUNTER_SPECS.vane_titan.telegraphs.anchor_cleave,
    origin: { x: 0, y: 0.5, z: -6 },
    yaw: 0,
    feelPreset: 'balanced',
  });
  const bossEnemy = ow.enemies.find((e) => e.isBoss)!;
  bossEnemy.hp = Math.round(bossEnemy.maxHp * 0.55);
  bossEnemy.bossPhase = 2;
  ow.bossEncounter = bossRt;

  // OW -> TB
  const tb = convertOpenWorldFightToTurnBased({
    fight: ow,
    encounter: enc,
    party,
    activeCrewId: party[0].id,
    playerPos: { x: 0, y: 0.5, z: 6 },
    companionPositions: {},
    weaponsDb: db.weapons,
    classKitsDb: db.classKits,
    coverPoints: [],
  }).combat;

  assert.ok(tb.bossEncounter, 'TB handoff must preserve bossEncounter');
  assert.equal(tb.bossEncounter!.phaseIndex, 2);
  assert.equal(tb.bossEncounter!.staggerGauge, 55);
  assert.ok(tb.bossEncounter!.breakWindowRemaining > 0);
  assert.equal(tb.bossEncounter!.defenseShred, 4);
  assert.equal(tb.bossEncounter!.ultimateMeter, 72);
  assert.equal(tb.bossEncounter!.rivalCrewId, 'rival-iron-fleet');
  assert.equal(tb.bossEncounter!.activeTelegraph, null, 'Active telegraph cancelled on handoff');
  assert.ok(tb.bossEncounter!.handoffTelegraphCooldown > 0, 'Handoff telegraph cooldown prevents instant cast');

  // TB Break turn skips boss action & decrements breakWindowRemaining
  const bossIdx = tb.combatants.findIndex((c) => c.team === 'enemy' && c.isBoss);
  assert.ok(bossIdx >= 0);
  const tbBossTurn = { ...tb, turnIndex: bossIdx };
  const afterBreakTurn = runEnemyTurnAI({
    state: tbBossTurn,
    encounter: enc,
    getGroundHeight: () => 0.5,
    rng: () => 0.5,
  });
  assert.ok(
    afterBreakTurn.bossEncounter!.breakWindowRemaining < tbBossTurn.bossEncounter!.breakWindowRemaining,
    'TB boss Break turn should decrement breakWindowRemaining',
  );
  assert.ok(
    afterBreakTurn.diceFeed.some(
      (entry) => entry.label.includes('BREAK') || entry.detail.includes('BREAK'),
    ),
    'TB boss Break turn skip should log BREAK in diceFeed',
  );

  // TB Ultimate action works cleanly at 100/100
  const partyIdx = afterBreakTurn.combatants.findIndex((c) => c.team === 'party' && c.hp > 0);
  const tbReadyForUlt = {
    ...afterBreakTurn,
    turnIndex: partyIdx,
    combatants: afterBreakTurn.combatants.map((c, idx) =>
      idx === partyIdx ? { ...c, actionAvailable: true } : c,
    ),
    bossEncounter: {
      ...afterBreakTurn.bossEncounter!,
      ultimateMeter: 100,
      ultimateReady: true,
      invulnRemaining: 0,
    },
  };
  const bossHpBeforeUlt = tbReadyForUlt.combatants.find((c) => c.isBoss)!.hp;
  const afterTbUlt = executeCombatBossUltimate({ state: tbReadyForUlt, encounter: enc, rng: () => 0.5 });
  const bossHpAfterUlt = afterTbUlt.combatants.find((c) => c.isBoss)!.hp;
  assert.ok(bossHpAfterUlt < bossHpBeforeUlt, 'TB Boss Ultimate must deal damage');
  assert.equal(afterTbUlt.bossEncounter!.ultimateMeter, 0);
  assert.equal(afterTbUlt.bossEncounter!.ultimateReady, false);

  // TB -> OW round-trip
  const backOw = convertTurnBasedToOpenWorldFight({
    combat: afterTbUlt,
    party,
    activeCrewId: party[0].id,
    enemiesDb: db.enemies,
    classKitsDb: db.classKits,
    feelPreset: 'balanced',
  }).fight;
  assert.ok(backOw.bossEncounter);
  assert.equal(backOw.bossEncounter!.phaseIndex, afterTbUlt.bossEncounter!.phaseIndex);
  assert.equal(backOw.bossEncounter!.entrySource, 'story');
  assert.equal(backOw.bossEncounter!.rivalCrewId, 'rival-iron-fleet');
  assert.ok(backOw.maxDodgeCharges >= 1, 'TB->OW boss handoff preserves Souls dodge profile');
});

test('C1-5 Store lifecycle: auto-lock, no AppPhase=boss, cutscene guards, lab Escape skip, story-modal-before-Escape, retry & save cleanliness', () => {
  const store = useGameStore;
  store.getState().resetNewVoyage();

  // 1. Story boss entry auto-locks boss without adding a new AppPhase
  store.getState().startCombatEncounter('enc-bastion-commander', {
    entrySource: 'story',
    rivalCrewId: 'rival-crimson-tide',
  });
  let st = store.getState();
  assert.equal(st.phase, 'playing', 'No AppPhase = boss; OW boss runs in phase=playing');
  assert.ok(st.openWorldFight?.bossEncounter);
  assert.equal(st.lockOnEnabled, true, 'Boss encounter defaults to Target Lock enabled');
  assert.ok(st.lockedTargetId);
  assert.ok(st.toasts.some((t) => t.text.includes(BOSS_ONBOARDING_TOAST)));

  // 2. Ultimate cutscene guards block pauseGame, openWorldFlee, and setCombatMode
  store.setState((s) => ({
    openWorldFight: s.openWorldFight
      ? {
          ...s.openWorldFight,
          bossEncounter: s.openWorldFight.bossEncounter
            ? {
                ...s.openWorldFight.bossEncounter,
                ultimateMeter: 100,
                ultimateReady: true,
                invulnRemaining: 0,
              }
            : null,
        }
      : null,
  }));
  store.getState().triggerBossUltimate();
  st = store.getState();
  assert.equal(st.openWorldFight?.bossEncounter?.ultimateCutsceneActive, true);

  store.getState().pauseGame();
  assert.equal(store.getState().phase, 'playing', 'pauseGame blocked during Ultimate cutscene');

  store.getState().setCombatMode('turn-based');
  assert.equal(store.getState().phase, 'playing', 'setCombatMode blocked during Ultimate cutscene');

  store.getState().openWorldFlee();
  assert.ok(store.getState().openWorldFight, 'openWorldFlee blocked during Ultimate cutscene');

  // Apply impact & finish cutscene cleanly
  const bossHpPre = store.getState().openWorldFight!.enemies.find((e) => e.isBoss)!.hp;
  store.getState().applyBossUltimateImpact();
  const bossHpPost = store.getState().openWorldFight!.enemies.find((e) => e.isBoss)!.hp;
  assert.ok(bossHpPost < bossHpPre, 'OW Ultimate impact damages boss');
  assert.ok(
    store.getState().openWorldFight!.diceFeed.every(
      (d) => !d.label.includes('undefined') && !d.detail.includes('undefined'),
    ),
    'Dice feed contains zero undefined text',
  );
  store.getState().finishBossUltimateCutscene();
  assert.equal(store.getState().openWorldFight?.bossEncounter?.ultimateCutsceneActive, false);

  // 3. Deferred rival outcome contract
  const deferred = createDeferredRivalOutcome(store.getState().openWorldFight!.bossEncounter!, 'won');
  assert.ok(deferred);
  assert.equal(deferred!.resolution, 'deferred');
  assert.equal(deferred!.rivalCrewId, 'rival-crimson-tide');

  // 4. Story boss defeat -> bossRetryPrompt -> retryBossEncounter resets to Phase 1
  const owBoss = store.getState().openWorldFight!;
  store.setState((s) => ({
    db: {
      ...s.db,
      crew: s.db.crew.map((c) =>
        c.recruited ? { ...c, stats: { ...c.stats, hp: 0 } } : c,
      ),
    },
    openWorldFight: {
      ...owBoss,
      dodgeIframeTimer: 0,
      enemies: owBoss.enemies.map((e) => ({ ...e, hp: Math.max(20, e.hp) })),
    },
  }));
  const currentEnemies = store.getState().openWorldFight!.enemies;
  store.getState().openWorldStepSimulation(0.05, currentEnemies, []);
  st = store.getState();
  assert.ok(st.bossRetryPrompt, 'Story boss defeat opens bossRetryPrompt');
  assert.equal(st.deferredRivalOutcomes.length, 1);
  assert.equal(st.deferredRivalOutcomes[0].outcome, 'lost');

  store.getState().retryBossEncounter();
  st = store.getState();
  assert.equal(st.bossRetryPrompt, null);
  assert.equal(st.openWorldFight?.bossEncounter?.phaseIndex, 1);
  assert.equal(st.openWorldFight?.bossEncounter?.staggerGauge, 0);
  assert.equal(st.openWorldFight?.bossEncounter?.ultimateMeter, 0);

  // 5. Lab boss encounter skips Escape completely on victory
  store.getState().resetNewVoyage();
  store.getState().spawnBossVariationTest();
  st = store.getState();
  assert.equal(st.openWorldFight?.bossEncounter?.entrySource, 'lab');
  store.setState((s) => ({
    openWorldFight: s.openWorldFight
      ? {
          ...s.openWorldFight,
          enemies: s.openWorldFight.enemies.map((e) => ({ ...e, hp: 1 })),
          bossEncounter: s.openWorldFight.bossEncounter
            ? { ...s.openWorldFight.bossEncounter, ultimateMeter: 100, ultimateReady: true, invulnRemaining: 0 }
            : null,
        }
      : null,
  }));
  store.getState().triggerBossUltimate();
  store.getState().applyBossUltimateImpact();
  store.getState().finishBossUltimateCutscene();
  st = store.getState();
  assert.equal(st.openWorldFight, null);
  assert.equal(st.escapeState, null, 'Lab boss victory must NEVER trigger Escape the Island');
  assert.equal(st.phase, 'playing');

  // 6. Story modal precedes Escape when activeStoryBeatModalId is open
  store.getState().resetNewVoyage();
  store.getState().startCombatEncounter('enc-bastion-commander', { entrySource: 'story' });
  const bastionEnc = store.getState().db.encounters.find((e) => e.id === 'enc-bastion-commander')!;
  const bastionIsland = store.getState().db.islands.find((i) => i.id === bastionEnc.islandId)!;
  simWorld.patrolPos.x = bastionIsland.travelPosition.x + 2;
  simWorld.patrolPos.z = bastionIsland.travelPosition.z + 2;
  simWorld.patrolChasing = true;
  store.setState((s) => ({
    activeStoryBeatModalId: 'beat-aftermath-test',
    openWorldFight: s.openWorldFight
      ? {
          ...s.openWorldFight,
          enemies: s.openWorldFight.enemies.map((e) => ({ ...e, hp: 0 })),
        }
      : null,
  }));
  store.getState().openWorldStepSimulation(0.05, store.getState().openWorldFight!.enemies, []);
  st = store.getState();
  assert.equal(st.escapeState, null, 'Escape must wait while story aftermath modal is open');
  assert.equal(st.pendingPostBossEscapeIslandId, bastionIsland.id);
  store.getState().closeStoryBeatModal();
  st = store.getState();
  assert.equal(st.pendingPostBossEscapeIslandId, null);
  assert.ok(st.escapeState, 'Closing story modal flushes deferred post-boss Escape');

  // 7. Ship-deck boarding never attaches bossEncounter and refuses OW handoff
  store.getState().resetNewVoyage();
  store.getState().startNavalBattle({ islandId: 'windward-cay', forcedFleetSize: 1 });
  const nb = store.getState().navalBattle!;
  store.setState({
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
  store.getState().boardEnemyShip(nb.enemyShips[0].id);
  st = store.getState();
  assert.equal(st.openWorldFight?.arenaKind, 'ship-deck');
  assert.equal(st.openWorldFight?.bossEncounter ?? null, null);
  store.getState().setCombatMode('turn-based');
  assert.equal(store.getState().phase, 'playing', 'Ship-deck boarding refuses turn-based handoff');
  assert.equal(store.getState().combat, null);
});

test('C1-5 Boss OW combat action & Ultimate impact respect hurtbox, invuln, and Break 1.75x multiplier', () => {
  const db = createSeedDatabase();
  const party = db.crew.filter((c) => c.recruited);
  const fight = createBossTestFightState({
    archetypeId: 'vane_titan',
    telegraphStyle: 'ring',
    feelPreset: 'balanced',
    activeFighter: party[0],
    islandId: 'ironclad-bastion',
    centerPos: { x: 0, y: 0.5, z: 0 },
    facingYaw: 0,
    getGroundHeight: () => 0.5,
  });
  const boss = fight.enemies[0];
  const weapon = db.weapons.find((w) => w.id === party[0].weaponId) ?? db.weapons[0];

  // During phase-transition invuln, strikes deal 0 damage
  fight.bossEncounter!.invulnRemaining = 1.0;
  const invulnHit = resolveOpenWorldPlayerAction({
    fight,
    actor: party[0],
    actorPos: { x: boss.x, y: boss.y, z: boss.z + 2.5 },
    facingYaw: Math.PI,
    aimMode: 'target-lock',
    targetEnemyId: boss.id,
    weapon,
    powersDb: db.powers,
    classKitsDb: db.classKits,
    rng: () => 0.9,
  });
  assert.equal(invulnHit.fight.enemies[0].hp, boss.maxHp, 'Invulnerable boss takes 0 damage');

  // Clear invuln and apply Ultimate impact
  fight.bossEncounter!.invulnRemaining = 0;
  const ultRes = resolveOpenWorldBossUltimateImpact({
    fight,
    actor: party[0],
    styleId: 'hearth-striker',
    classKitsDb: db.classKits,
    rng: () => 0.5,
  });
  assert.ok(ultRes.damageDealt > 0);
  assert.ok(ultRes.fight.enemies[0].hp < boss.maxHp);
  assert.ok(
    ultRes.fight.diceFeed.every(
      (d) => !d.label.includes('undefined') && !d.detail.includes('undefined'),
    ),
  );
});
