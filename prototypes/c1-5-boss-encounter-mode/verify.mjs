/**
 * Pure-JS verification for C1-5 Boss Encounter Mode logic.
 * Run: node prototypes/c1-5-boss-encounter-mode/verify.mjs
 */

import {
  HALF_ANGLE,
  coneVisualFullAngle,
  isInsideRing,
  isInsideCone,
  isInsideWave,
  isInsideTelegraph,
  createEncounterState,
  armTelegraph,
  tickTelegraph,
  tickEncounter,
  startGroundDodge,
  startMidAirDash,
  tryJump,
  tryAcrobaticFlip,
  canGroundDodge,
  addStagger,
  openBreakWindow,
  addUltimate,
  fillUltimateForTest,
  canTriggerUltimate,
  beginUltimateCutscene,
  endUltimateCutscene,
  tickUltimateCutscene,
  resolveUltimateHit,
  applyDamageToBoss,
  playerBasicAttack,
  enableBossLock,
  disableBossLock,
  toggleBossLock,
  bossFramingZoom,
  checkPhaseTransition,
  getCurrentPhase,
  retryEncounter,
  DODGE,
  AERIAL,
  STAGGER,
  ULTIMATE,
  TELEGRAPHS,
  VANE,
  PHASES,
  ULTIMATE_STYLES,
  distanceXZ,
} from './js/bossLogic.js';

let passed = 0;
let failed = 0;

function assert(cond, msg) {
  if (cond) {
    passed += 1;
    console.log(`  ✓ ${msg}`);
  } else {
    failed += 1;
    console.error(`  ✗ ${msg}`);
  }
}

console.log('\n=== C1-5 verify.mjs (Boss Encounter Mode) ===\n');

// ---------------------------------------------------------------------------
console.log('1) Telegraph geometry — ring / cone / wave (matched mesh arc)');
{
  const origin = { x: 0, y: 0, z: 0 };
  assert(isInsideRing({ x: 3, y: 0, z: 0 }, origin, 5.8) === true, 'ring: ground inside radius hits');
  assert(isInsideRing({ x: 6, y: 0, z: 0 }, origin, 5.8) === false, 'ring: outside radius misses');
  assert(
    isInsideRing({ x: 1, y: 1.4, z: 0 }, origin, 5.8, { bossY: 0 }) === false,
    'ring: airborne above clear height misses',
  );
  assert(
    isInsideRing({ x: 1, y: 1.2, z: 0 }, origin, 5.8, { bossY: 0 }) === true,
    'ring: below clear height still hits',
  );

  const half = HALF_ANGLE;
  assert(
    Math.abs(coneVisualFullAngle(half) - half * 2) < 1e-9,
    'cone visual full angle equals 2 * halfAngle (mesh/hit parity)',
  );
  assert(
    isInsideCone({ x: 0, y: 0, z: 4 }, origin, 0, 7.2, half) === true,
    'cone: on facing axis hits',
  );
  assert(
    isInsideCone({ x: 4, y: 0, z: 0 }, origin, 0, 7.2, half) === false,
    'cone: 90° off-axis misses',
  );
  // Edge near half-angle
  const edgeYaw = half * 0.9;
  const ex = Math.sin(edgeYaw) * 5;
  const ez = Math.cos(edgeYaw) * 5;
  assert(isInsideCone({ x: ex, y: 0, z: ez }, origin, 0, 7.2, half) === true, 'cone: inside half-angle hits');
  const outYaw = half * 1.15;
  const ox = Math.sin(outYaw) * 5;
  const oz = Math.cos(outYaw) * 5;
  assert(isInsideCone({ x: ox, y: 0, z: oz }, origin, 0, 7.2, half) === false, 'cone: past half-angle misses');
  assert(
    isInsideCone({ x: 0, y: 2.5, z: 4 }, origin, 0, 7.2, half, { bossY: 0 }) === false,
    'cone: high double-jump clears',
  );

  assert(isInsideWave({ x: 0, y: 0, z: 0 }, origin, 12, 0.5, 0.9) === false, 'wave: center hollow is safe');
  assert(isInsideWave({ x: 6, y: 0, z: 0 }, origin, 12, 0.5, 0.9) === true, 'wave: on expanding rim hits');
  assert(isInsideWave({ x: 11, y: 0, z: 0 }, origin, 12, 0.5, 0.9) === false, 'wave: ahead of rim safe');
  assert(
    isInsideWave({ x: 6, y: 1.2, z: 0 }, origin, 12, 0.5, 0.9) === false,
    'wave: airborne above clear height misses',
  );
  assert(
    isInsideWave({ x: 6, y: 1.0, z: 0 }, origin, 12, 0.5, 0.9) === true,
    'wave: low hop still hits rim',
  );
}

// ---------------------------------------------------------------------------
console.log('\n2) Vertical clearance constants match aerial kit');
{
  assert(AERIAL.ringClearHeight === 1.35, 'ring clear height 1.35');
  assert(AERIAL.waveClearHeight === 1.15, 'wave clear height 1.15');
  assert(AERIAL.coneHighClearHeight === 2.4, 'cone high clear 2.4');
}

// ---------------------------------------------------------------------------
console.log('\n3) I-frame dodge + stamina / recovery economy');
{
  const state = createEncounterState();
  state.player.stamina = 100;
  state.player.dodgeCharges = 2;
  const r1 = startGroundDodge(state, 1, 0, false);
  assert(r1.ok === true, 'ground dodge starts');
  assert(state.player.iframeRemaining >= DODGE.perfectIframeCoreSeconds, 'i-frame core ≥ 0.28s');
  assert(state.player.iframeRemaining <= DODGE.maxIframeSeconds, 'i-frame ≤ 0.42s boss clamp');
  assert(state.player.stamina === 100 - DODGE.staminaCost, 'dodge costs 12 stamina');
  assert(state.player.dodgeRecoveryRemaining === DODGE.recoverySeconds, '0.22s recovery armed');
  assert(canGroundDodge(state) === false, 'cannot spam dodge during recovery');

  // Drain stamina
  state.player.dodgeRecoveryRemaining = 0;
  state.player.stamina = 5;
  state.player.dodgeCharges = 2;
  assert(startGroundDodge(state, 1, 0).ok === false, 'dodge blocked when stamina < cost');
}

// ---------------------------------------------------------------------------
console.log('\n4) Perfect dodge rewards during telegraph active');
{
  const state = createEncounterState({ player: { x: 3, z: 0 }, boss: { x: 0, z: 0 } });
  armTelegraph(state, 'anchor_cleave', 0);
  // Force active segment
  state.activeTelegraph.segment = 'active';
  state.activeTelegraph.segmentElapsed = 0;
  state.activeTelegraph.origin = { x: 0, y: 0, z: 0 };
  state.player.iframeRemaining = 0.3;
  const beforeStagger = state.staggerGauge;
  const beforeUlt = state.ultimateMeter;
  tickTelegraph(state, 0.05);
  assert(state.activeTelegraph.perfectDodgeGranted === true, 'perfect dodge granted in active frames');
  assert(state.staggerGauge === beforeStagger + DODGE.perfectDodgeStagger, '+5 stagger on perfect dodge');
  assert(state.ultimateMeter === beforeUlt + DODGE.perfectDodgeUltimate, '+8 ultimate on perfect dodge');
}

// ---------------------------------------------------------------------------
console.log('\n5) Stagger / punish (break) window');
{
  const state = createEncounterState();
  for (let i = 0; i < 25; i++) addStagger(state, 4);
  assert(state.breakWindowRemaining > 0 || state.staggerGauge === 0, 'break opens at stagger max');
  // Fresh open
  const s2 = createEncounterState();
  openBreakWindow(s2);
  assert(s2.breakWindowRemaining === STAGGER.breakDurationSeconds, 'break duration 3.5s');
  assert(s2.activeTelegraph === null, 'break cancels telegraph');
  assert(s2.ultimateMeter >= ULTIMATE.build.breakOpened, 'break opens grants +15 ultimate');

  s2.breakWindowRemaining = 3.5;
  applyDamageToBoss(s2, 10);
  // During break, damage multiplier applies via applyDamageToBoss
  assert(s2.boss.hp < VANE.maxHp, 'boss takes damage in break');
}

// ---------------------------------------------------------------------------
console.log('\n6) Boss auto-lock + Free Aim toggle / snap-back');
{
  const state = createEncounterState();
  enableBossLock(state);
  assert(state.lockOnEnabled === true && state.lockedTargetId === 'boss', 'entry auto-lock on boss');
  disableBossLock(state);
  assert(state.lockOnEnabled === false, 'toggle off → Free Aim');
  const snap = toggleBossLock(state);
  assert(snap.lockOnEnabled === true && snap.snapBack === true, 're-lock snap-back flag');
  assert(state.lockedTargetId === 'boss', 'snap-back priority is boss');
  assert(bossFramingZoom(12) >= 10 && bossFramingZoom(12) <= 22, 'Titan framing zoom clamped 10–22');
}

// ---------------------------------------------------------------------------
console.log('\n7) Double jump / mid-air dash / acrobatic flip');
{
  const state = createEncounterState();
  assert(tryJump(state).kind === 'jump', 'first jump');
  assert(state.player.grounded === false, 'airborne after jump');
  assert(tryJump(state).kind === 'double-jump', 'double jump once per flight');
  assert(tryJump(state).ok === false, 'no triple jump');

  state.player.stamina = 100;
  state.player.dodgeCharges = 2;
  const dash = startMidAirDash(state, 1, 0);
  assert(dash.ok === true, 'mid-air dash ok');
  assert(state.player.iframeRemaining === DODGE.midAirIframeSeconds, 'air dash i-frames 0.20s');
  assert(state.player.airDashesUsed === 1, 'one air dash per flight');
  assert(startMidAirDash(state, 1, 0).ok === false, 'no second air dash');

  const s3 = createEncounterState();
  s3.player.stamina = 100;
  s3.player.dodgeCharges = 2;
  const flip = tryAcrobaticFlip(s3, 0, -1);
  assert(flip.ok === true && flip.flip === true, 'grounded acrobatic flip');
  assert(s3.player.iframeRemaining === DODGE.flipIframeSeconds, 'flip i-frames 0.32s');
}

// ---------------------------------------------------------------------------
console.log('\n8) Wave / ring vertical clearance via jump kit');
{
  // Simulate player above wave rim
  assert(
    isInsideTelegraph(
      { style: 'wave', origin: { x: 0, z: 0 }, radius: 12, waveProgress: 0.5, bandWidth: 0.9, segment: 'active' },
      { x: 6, y: 1.2, z: 0 },
    ) === false,
    'wave telegraph cleared by Y > 1.15',
  );
  assert(
    isInsideTelegraph(
      { style: 'ring', origin: { x: 0, z: 0 }, radius: 5.8, segment: 'active' },
      { x: 2, y: 1.4, z: 0 },
      { bossY: 0 },
    ) === false,
    'ring telegraph cleared by Y > boss+1.35',
  );
}

// ---------------------------------------------------------------------------
console.log('\n9) Ultimate meter 0–100 + cutscene auto-connect / protected timers / clean return');
{
  const state = createEncounterState();
  assert(ULTIMATE.max === 100, 'meter max 100');
  assert(Object.keys(ULTIMATE_STYLES).length === 8, '8 character-custom ultimate styles');

  fillUltimateForTest(state);
  assert(state.ultimateMeter === 100 && state.ultimateReady === true, 'fill to ready');
  assert(canTriggerUltimate(state) === true, 'can trigger when full');

  const cam = {
    lockOnEnabled: true,
    lockedTargetId: 'boss',
    cameraYaw: 0.5,
    cameraPitch: 0.3,
    cameraZoom: 14,
  };
  // Arm a telegraph to prove pause
  armTelegraph(state, 'citadel_sweep', 0);
  const windupBefore = state.activeTelegraph.segmentElapsed;
  state.boss.attackCooldown = 0.8;

  const begin = beginUltimateCutscene(state, cam);
  assert(begin.ok === true, 'cutscene begins');
  assert(state.ultimateCutsceneActive === true, 'ultimateCutsceneActive');
  assert(state.timersPaused === true, 'timers paused');
  assert(state.player.invulnRemaining > 0 && state.boss.invulnRemaining > 0, 'both invulnerable');
  assert(state.activeTelegraph.paused === true, 'telegraph paused during cutscene');

  // Tick cutscene through impact + end
  let restore = null;
  for (let i = 0; i < 200 && state.ultimateCutsceneActive; i++) {
    restore = tickUltimateCutscene(state, 0.05) || restore;
  }
  assert(state.ultimateCutsceneActive === false, 'cutscene ended');
  assert(state.ultimateMeter === 0 && state.ultimateReady === false, 'meter spent to 0');
  assert(state.timersPaused === false, 'timers resumed');
  assert(restore && restore.flushInput === true, 'exit cleanup requests input flush');
  assert(state.lockOnEnabled === true && state.lockedTargetId === 'boss', 'lock restored on boss');
  assert(state.boss.hp < VANE.maxHp, 'guaranteed ultimate damage applied');
  // No stuck invuln from cutscene
  assert(state.player.invulnRemaining === 0, 'player invuln cleared after exit');
}

// ---------------------------------------------------------------------------
console.log('\n10) Phase progression (Vane 1→2→3)');
{
  const state = createEncounterState();
  assert(getCurrentPhase(state).index === 1, 'starts Phase 1');
  state.boss.hp = VANE.maxHp * 0.65;
  const t1 = checkPhaseTransition(state);
  assert(t1 && t1.to === 2, '≤70% enters Phase 2');
  assert(state.boss.invulnRemaining === PHASES[1].invulnOnEnterSeconds, 'phase invuln 1.2s');
  state.boss.hp = VANE.maxHp * 0.3;
  state.boss.invulnRemaining = 0;
  const t2 = checkPhaseTransition(state);
  assert(t2 && t2.to === 3, '≤35% enters Phase 3');
}

// ---------------------------------------------------------------------------
console.log('\n11) Cadence: windup → active → recovery punish window');
{
  const state = createEncounterState({ player: { x: 20, z: 0 }, boss: { x: 0, z: 0 } });
  armTelegraph(state, 'anchor_cleave', 0);
  const t = state.activeTelegraph;
  assert(t.segment === 'windup', 'starts windup');
  tickTelegraph(state, t.windupSeconds + 0.01);
  assert(state.activeTelegraph.segment === 'active', 'enters active');
  tickTelegraph(state, state.activeTelegraph.activeSeconds + 0.01);
  assert(state.activeTelegraph.segment === 'recovery', 'enters recovery punish');
  assert(state.boss.turnRateMult < 1, 'boss turn rate slowed in recovery');
}

// ---------------------------------------------------------------------------
console.log('\n12) Retry resets boss / ultimate, re-enables lock');
{
  const state = createEncounterState();
  state.defeat = true;
  state.ultimateMeter = 80;
  state.boss.phaseIndex = 3;
  state.boss.hp = 10;
  retryEncounter(state);
  assert(state.boss.phaseIndex === 1 && state.boss.hp === VANE.maxHp, 'retry Phase 1 full HP');
  assert(state.ultimateMeter === 0, 'retry clears ultimate');
  assert(state.lockOnEnabled === true, 'retry re-enables auto-lock');
  assert(state.defeat === false, 'defeat cleared');
}

// ---------------------------------------------------------------------------
console.log('\n13) Sim smoke: tick without throw');
{
  const state = createEncounterState();
  for (let i = 0; i < 30; i++) {
    tickEncounter(state, 1 / 30, { moveX: 0.2, moveZ: 0 });
  }
  assert(state.time > 0, 'encounter time advances');
  assert(Number.isFinite(state.player.x) && Number.isFinite(state.boss.x), 'positions finite');
}

// ---------------------------------------------------------------------------
console.log(`\n=== Results: ${passed} passed, ${failed} failed ===\n`);
process.exit(failed > 0 ? 1 : 0);
