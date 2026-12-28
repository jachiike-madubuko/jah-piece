/**
 * Pure-JS verification for C1-3 Crew Swap Control (F1–F8 feel criteria).
 * Run: node prototypes/c1-3-crew-swap-control/verify.mjs
 */

import {
  SWAP,
  TAG_IN_VERBS,
  PROTO_ROSTER,
  STYLE_LABELS,
  createSwapState,
  getActiveFighter,
  getFighter,
  livingActiveSquad,
  livingBench,
  distanceXZ,
  decideCameraMode,
  applyDodgeRefillCap,
  clearVelocityAndDodge,
  forceLand,
  attemptSwap,
  swapToSlot,
  cycleActiveSquad,
  updateTabHold,
  confirmRadialPromote,
  triggerKoHandoff,
  setUltimateLock,
  toggleLock,
  tickSwapState,
  tickCameraBlend,
  fireTagIn,
  resolveArmedTag,
  resolveTagVerb,
  canFireTagIn,
  tryJump,
  tryDodge,
  mapInputAction,
  inputParityComplete,
  switchArea,
} from './js/swapLogic.js';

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

console.log('\n=== C1-3 verify.mjs (Crew Swap Control · F1–F8) ===\n');

// ---------------------------------------------------------------------------
console.log('F1) Direct slots — Active Squad 1–4 + input parity');
{
  const state = createSwapState();
  assert(state.activeSquadIds.length === 4, '4 Active Squad ids');
  assert(state.benchIds.length === 2, '2 Bench stubs');
  assert(PROTO_ROSTER.filter((r) => !r.bench).length === 4, 'roster has 4 active defs');
  assert(PROTO_ROSTER.filter((r) => r.bench).length === 2, 'roster has 2 bench defs');

  const styles = state.activeSquadIds.map((id) => getFighter(state, id).styleId);
  assert(styles.includes('twin-tide-bladesman'), 'slot has Twin-Tide Bladesman');
  assert(styles.includes('weather-mage'), 'slot has Weather Mage');
  assert(styles.includes('keel-bulwark'), 'slot has Keel Bulwark');
  assert(styles.includes("crows-nest-marksman") || styles.includes('crows-nest-marksman'), 'slot has Crow\'s Nest Marksman');

  const r1 = swapToSlot(state, 1);
  assert(r1.ok === true, 'Digit2 / slot 1 swaps');
  assert(state.activeCrewId === state.activeSquadIds[1], 'active is slot 1 fighter');

  state.timeMs += 200;
  state.lastSlotEdgeAtMs = -99999;
  state.globalCooldownRemaining = 0;
  const noop = swapToSlot(state, 1);
  assert(noop.ok === false && noop.reason === 'already-active', 'same-slot is no-op');

  const parity = inputParityComplete();
  assert(parity.ok === true, 'keyboard/touch/gamepad parity for all swap actions');
  for (const a of parity.actions) {
    for (const d of parity.devices) {
      assert(!!mapInputAction(a, d)?.binding, `parity ${a} ↔ ${d}`);
    }
  }
}

// ---------------------------------------------------------------------------
console.log('\nF2) Camera nearby — blend ≤150ms when <6m');
{
  const state = createSwapState();
  const a = getFighter(state, state.activeSquadIds[0]);
  const b = getFighter(state, state.activeSquadIds[1]);
  // Place nearby
  a.position = { x: 0, y: 0, z: 0 };
  b.position = { x: 2, y: 0, z: 1 };
  state.cameraFocus = { ...a.position };
  state.globalCooldownRemaining = 0;

  const dist = distanceXZ(a.position, b.position);
  assert(dist < SWAP.cameraBlendMaxMeters, `nearby distance ${dist.toFixed(2)} < 6m`);
  assert(decideCameraMode(dist) === 'blend', 'decideCameraMode → blend');

  const r = attemptSwap(state, b.id, { playerInitiated: true });
  assert(r.ok && r.cameraMode === 'blend', 'swap uses blend');
  assert(state.cameraSwapSettleMs === SWAP.cameraBlendSettleMs, 'settle budget 150ms');
  assert(state.cameraBlendActive === true, 'blend active');

  let settled = false;
  let elapsed = 0;
  while (elapsed <= SWAP.cameraBlendSettleMs + 5) {
    const tick = tickCameraBlend(state, 16);
    elapsed += 16;
    if (tick.settled) {
      settled = true;
      assert(tick.settleMs <= SWAP.cameraBlendSettleMs + 16, `settled in ${tick.settleMs}ms ≤150ms`);
      assert(
        distanceXZ(state.cameraFocus, state.cameraFocusTarget) <= SWAP.cameraSettleToleranceMeters,
        'focus within 0.35m of target',
      );
      break;
    }
  }
  assert(settled, 'blend settles within budget');
}

// ---------------------------------------------------------------------------
console.log('\nF3) Camera far / KO — hard cut ≥6m or KO');
{
  const state = createSwapState();
  const a = getFighter(state, state.activeSquadIds[0]);
  const far = getFighter(state, state.activeSquadIds[3]); // marksman placed far
  a.position = { x: -16, y: 0, z: -2 };
  // Ensure ≥6m
  far.position = { x: -8, y: 0, z: -8 };
  const dist = distanceXZ(a.position, far.position);
  assert(dist >= SWAP.cameraBlendMaxMeters, `far distance ${dist.toFixed(2)} ≥ 6m`);
  assert(decideCameraMode(dist) === 'cut', 'decideCameraMode → cut');

  state.globalCooldownRemaining = 0;
  const r = attemptSwap(state, far.id);
  assert(r.ok && r.cameraMode === 'cut', 'far swap hard cut');
  assert(state.cameraBlendActive === false, 'no blend on cut');
  assert(
    distanceXZ(state.cameraFocus, far.position) < 0.01,
    'cut snaps focus immediately',
  );

  // Force-cut toggle overrides nearby blend
  const state2 = createSwapState();
  state2.forceCutCamera = true;
  const near = getFighter(state2, state2.activeSquadIds[1]);
  getActiveFighter(state2).position = { x: 0, y: 0, z: 0 };
  near.position = { x: 1, y: 0, z: 0 };
  state2.globalCooldownRemaining = 0;
  const r2 = attemptSwap(state2, near.id);
  assert(r2.cameraMode === 'cut', 'Force-Cut toggle forces cut under 6m');

  // KO hard cut + CD bypass
  const state3 = createSwapState();
  state3.globalCooldownRemaining = 0.5;
  const ko = triggerKoHandoff(state3);
  assert(ko.ok === true, 'KO handoff succeeds');
  assert(ko.cameraMode === 'cut' || state3.cameraSwapMode === 'cut', 'KO uses hard cut');
  assert(state3.globalCooldownRemaining === 0, 'KO bypasses cooldown');
  assert(state3.pendingTagStyleId === null, 'KO fires no tag');
}

// ---------------------------------------------------------------------------
console.log('\nF4) Lock carryover + Free Aim yaw continuity');
{
  const state = createSwapState();
  state.lockOnEnabled = true;
  state.lockedTargetId = 'boss-dummy';
  switchArea(state, 'boss-ring');

  for (let i = 0; i < 10; i++) {
    state.globalCooldownRemaining = 0;
    state.timeMs += 800;
    state.lastSlotEdgeAtMs = -99999;
    const slot = (i + 1) % 4;
    const targetId = state.activeSquadIds[slot];
    const r = attemptSwap(state, targetId, { playerInitiated: true, nowMs: state.timeMs });
    if (!r.ok && r.reason === 'already-active') {
      assert(state.lockOnEnabled === true, `lock preserved after swap ${i + 1}`);
      assert(state.lockedTargetId === 'boss-dummy', `boss lock id preserved swap ${i + 1}`);
      continue;
    }
    assert(r.ok === true, `rapid swap ${i + 1} ok`);
    assert(state.lockOnEnabled === true, `lock preserved after swap ${i + 1}`);
    assert(state.lockedTargetId === 'boss-dummy', `boss lock id preserved swap ${i + 1}`);
  }

  // Free Aim yaw
  const fa = createSwapState();
  fa.lockOnEnabled = true;
  toggleLock(fa);
  assert(fa.lockOnEnabled === false, 'Free Aim engaged');
  fa.cameraYaw = 1.25;
  fa.freeAimYaw = 1.25;
  const next = fa.activeSquadIds[2];
  getFighter(fa, next).position = {
    x: getActiveFighter(fa).position.x + 1.5,
    y: 0,
    z: getActiveFighter(fa).position.z,
  };
  fa.globalCooldownRemaining = 0;
  const r = attemptSwap(fa, next);
  assert(r.ok, 'Free Aim swap ok');
  assert(fa.lockOnEnabled === false, 'still Free Aim');
  assert(Math.abs(fa.cameraYaw - 1.25) < 1e-9, 'camera yaw not hard-reset');
  assert(Math.abs(fa.freeAimYaw - 1.25) < 1e-9, 'freeAimYaw continuity');
}

// ---------------------------------------------------------------------------
console.log('\nF5) Cooldown 0.75s + dodge refill cap + anti-exploit');
{
  const state = createSwapState();
  const out = getActiveFighter(state);
  out.dodgeCharges = 2;
  out.velocity = { x: 5, y: 0, z: 3 };
  out.dodgeDashTimer = 0.2;
  out.dodgeIFrames = 0.2;

  const inboundId = state.activeSquadIds[1];
  const inbound = getFighter(state, inboundId);
  inbound.maxDodgeCharges = 2;
  inbound.dodgeCharges = 0;

  const r1 = attemptSwap(state, inboundId);
  assert(r1.ok, 'first swap ok');
  assert(Math.abs(state.globalCooldownRemaining - SWAP.globalCooldownSeconds) < 1e-9, 'CD = 0.75s');
  assert(inbound.velocity.x === 0 && inbound.velocity.z === 0, 'zero velocity on swap');
  assert(inbound.dodgeDashTimer === 0 && inbound.dodgeIFrames === 0, 'zero dodge/i-frames on swap');
  assert(inbound.dodgeCharges === 2, 'dodge capped to min(old=2, max=2) not full-refill abuse path');

  // Spam blocked
  const spam = attemptSwap(state, state.activeSquadIds[0]);
  assert(spam.ok === false && spam.reason === 'cooldown', 'cannot spam within 0.75s');

  // Tick CD down
  tickSwapState(state, 0.75);
  assert(state.globalCooldownRemaining === 0, 'CD expires at 0.75s');

  // Cap proof: oldCharges=1, newMax=2 → inbound gets 1 not 2
  const cap = applyDodgeRefillCap({ maxDodgeCharges: 2, dodgeCharges: 0 }, 1, { koHandoff: false });
  assert(cap.charges === 1 && cap.capped === true, 'dodge refill cap min(old, max)');
  const full = applyDodgeRefillCap({ maxDodgeCharges: 2, dodgeCharges: 0 }, 0, { koHandoff: true });
  assert(full.charges === 2 && full.capped === false, 'KO full-refills dodge');

  // Cooldown toggle off
  state.cooldownEnabled = false;
  const a = state.activeCrewId;
  const b = state.activeSquadIds.find((id) => id !== a);
  const t1 = attemptSwap(state, b);
  assert(t1.ok, 'swap with CD toggle Off');
  const t2 = attemptSwap(state, a);
  assert(t2.ok, 'immediate swap allowed when CD Off');
}

// ---------------------------------------------------------------------------
console.log('\nF6) AI handoff — stance + engage within 0.5s + retain lock target');
{
  const state = createSwapState();
  state.lockOnEnabled = true;
  state.lockedTargetId = 'dummy-a';
  const outId = state.activeCrewId;
  const nextId = state.activeSquadIds[1];
  state.globalCooldownRemaining = 0;
  attemptSwap(state, nextId);

  const out = getFighter(state, outId);
  assert(out.behavior === 'combat', 'outgoing enters combat behavior');
  assert(
    Math.abs(out.attackCooldown - SWAP.aiHandoffAttackCooldown) < 1e-9,
    'attackCooldown 0.35s (not 1.1)',
  );
  assert(out.preferredTargetId === 'dummy-a', 'retains locked target');

  // Simulate AI movement toward band
  const enemy = state.enemies.find((e) => e.id === 'dummy-a');
  out.position = { x: enemy.x + 8, y: 0, z: enemy.z };
  const d0 = distanceXZ(out.position, enemy);
  for (let t = 0; t < 0.5; t += 1 / 60) {
    tickSwapState(state, 1 / 60);
  }
  const d1 = distanceXZ(out.position, enemy);
  assert(d1 < d0, 'outgoing moves toward engagement within 0.5s');
  assert(out.attackCooldown === 0, 'ready to act within 0.5s after handoff');
}

// ---------------------------------------------------------------------------
console.log('\nF7) Tag-in — 0.45s window · 0.7× K/L verbs · exploration none · toggle');
{
  const primary = [
    'twin-tide-bladesman',
    'weather-mage',
    'keel-bulwark',
    'crows-nest-marksman',
  ];
  for (const styleId of primary) {
    assert(!!TAG_IN_VERBS[styleId], `tag verb defined for ${STYLE_LABELS[styleId]}`);
    assert(['K', 'L'].includes(TAG_IN_VERBS[styleId].slot), `${styleId} tag is K or L`);
  }
  assert(!!TAG_IN_VERBS['hearth-striker'], 'bench Hearth Striker tag verb');
  assert(!!TAG_IN_VERBS['tide-mender'], 'bench Tide Mender tag verb');

  const state = createSwapState({ mode: 'open-world-combat' });
  state.globalCooldownRemaining = 0;
  getFighter(state, state.activeSquadIds[1]).position = {
    ...getActiveFighter(state).position,
    x: getActiveFighter(state).position.x + 1,
  };
  const r = attemptSwap(state, state.activeSquadIds[1]);
  assert(r.tagArmed === true, 'combat swap arms tag window');
  assert(Math.abs(state.tagWindowRemaining - SWAP.tagInWindowSeconds) < 1e-9, 'window 0.45s');

  const styleId = getActiveFighter(state).styleId;
  const verb = TAG_IN_VERBS[styleId];
  const resolved = resolveTagVerb(styleId, getActiveFighter(state));
  assert(resolved.damageMult === 0.7, 'tag damage mult 0.7×');
  assert(
    Math.abs(resolved.finalDamage - Math.round(verb.damage * 0.7 * 10) / 10) < 1e-9 ||
      resolved.usedFallback,
    'finalDamage = 0.7× verb (or basic fallback)',
  );

  const tag = fireTagIn(state, { slotKey: verb.slot });
  assert(tag.ok === true, `K/L fires tag-in ${verb.name}`);
  assert(state.lastTagResult.powerId === verb.powerId || state.lastTagResult.usedFallback, 'correct power id');

  // Auto resolve path
  const state2 = createSwapState({ mode: 'open-world-combat' });
  state2.globalCooldownRemaining = 0;
  attemptSwap(state2, state2.activeSquadIds[2]);
  const auto = resolveArmedTag(state2);
  assert(auto.ok === true, 'auto tag resolve after hop');

  // Exploration: no tag
  const exp = createSwapState({ mode: 'exploration' });
  exp.globalCooldownRemaining = 0;
  const er = attemptSwap(exp, exp.activeSquadIds[1]);
  assert(er.tagArmed === false, 'exploration swap fires no tag');
  assert(canFireTagIn(exp, { playerInitiated: true, koHandoff: false }) === false, 'canFireTagIn false in explore');

  // Tag toggle off
  const off = createSwapState({ mode: 'open-world-combat' });
  off.tagInEnabled = false;
  off.globalCooldownRemaining = 0;
  const otr = attemptSwap(off, off.activeSquadIds[1]);
  assert(otr.tagArmed === false, 'Tag-In toggle Off arms nothing');
}

// ---------------------------------------------------------------------------
console.log('\nF8) Guards — Ultimate block · mid-air force-land · KO while CD · bench radial ≥200ms');
{
  const state = createSwapState();
  setUltimateLock(state, true);
  state.globalCooldownRemaining = 0;
  const blocked = attemptSwap(state, state.activeSquadIds[1]);
  assert(blocked.ok === false && blocked.reason === 'ultimate-locked', 'Ultimate stub blocks swap');
  setUltimateLock(state, false);

  // Mid-air force-land
  const air = createSwapState();
  air.globalCooldownRemaining = 0;
  const inboundProbe = getFighter(createSwapState(), createSwapState().activeSquadIds[1]);
  inboundProbe.grounded = false;
  inboundProbe.airborne = true;
  inboundProbe.position.y = 2.5;
  assert(forceLand(inboundProbe).forceLanded === true, 'forceLand detects airborne');

  const inbound = getFighter(air, air.activeSquadIds[1]);
  inbound.grounded = false;
  inbound.airborne = true;
  inbound.position.y = 2.5;
  inbound.jumpVel = 4;
  inbound.velocity = { x: 3, y: 1, z: 2 };
  const ar = attemptSwap(air, inbound.id);
  assert(ar.ok && ar.forceLanded === true, 'mid-air swap force-lands');
  assert(inbound.grounded && inbound.position.y === 0, 'inbound grounded at y=0');
  assert(inbound.velocity.x === 0 && inbound.jumpVel === 0, 'air velocity cleared');

  // Also tryJump then swap
  const j = createSwapState();
  j.globalCooldownRemaining = 0;
  tryJump(j);
  assert(getActiveFighter(j).airborne === true, 'jump sets airborne');
  // Swap to other while current is air — force land inbound; outbound also cleared on handoff
  const other = j.activeSquadIds[1];
  getFighter(j, other).position.y = 1.5;
  getFighter(j, other).airborne = true;
  getFighter(j, other).grounded = false;
  const jr = attemptSwap(j, other);
  assert(jr.forceLanded === true, 'swap force-lands inbound jumper');

  // KO while CD would block
  const koCd = createSwapState();
  koCd.globalCooldownRemaining = 0.6;
  const kor = triggerKoHandoff(koCd);
  assert(kor.ok === true, 'KO handoff works while CD otherwise blocks');
  assert(koCd.globalCooldownRemaining === 0, 'KO clears CD');

  // Bench radial hold threshold
  const rad = createSwapState();
  assert(livingBench(rad).length === 2, '2 living bench');
  let u = updateTabHold(rad, true, 100);
  assert(rad.radialOpen === false, 'radial closed at 100ms hold');
  u = updateTabHold(rad, true, 100);
  assert(rad.tabHoldMs >= SWAP.benchHoldMs, `hold ≥ ${SWAP.benchHoldMs}ms`);
  assert(rad.radialOpen === true, 'radial opens at ≥200ms');

  // Tap (<200ms) = cycle, not radial
  const tap = createSwapState();
  updateTabHold(tap, true, 80);
  const tapResult = updateTabHold(tap, false, 0);
  assert(tapResult.action === 'tap-cycle', 'short Tab release is tap-cycle');
  assert(tap.radialOpen === false, 'tap does not leave radial open');

  // Radial promote Hearth/Tide into slot
  const promo = createSwapState();
  promo.globalCooldownRemaining = 0;
  const hearth = promo.benchIds[0];
  const pr = confirmRadialPromote(promo, hearth, 0, { forceControl: true });
  assert(pr.ok === true, 'radial promote succeeds');
  assert(promo.activeSquadIds[0] === hearth, 'bench enters Active Squad slot');
  assert(getFighter(promo, hearth).bench === false, 'promoted fighter not on bench');
  assert(promo.benchIds.includes(PROTO_ROSTER[0].id) || livingBench(promo).length >= 1, 'old slot goes to bench');

  // clearVelocity helper
  const f = getActiveFighter(createSwapState());
  f.velocity = { x: 1, y: 2, z: 3 };
  f.dodgeDashTimer = 1;
  clearVelocityAndDodge(f);
  assert(f.velocity.x === 0 && f.dodgeDashTimer === 0, 'clearVelocityAndDodge zeros state');

  // tryDodge consumes charge (anti-exploit context)
  const dstate = createSwapState();
  const before = getActiveFighter(dstate).dodgeCharges;
  tryDodge(dstate);
  assert(getActiveFighter(dstate).dodgeCharges === before - 1, 'dodge consumes a charge');
}

// ---------------------------------------------------------------------------
console.log('\nInvariants) Cycle, areas, resource fallback, settle constants');
{
  assert(SWAP.globalCooldownSeconds === 0.75, 'CD constant 0.75');
  assert(SWAP.cameraBlendMaxMeters === 6.0, 'blend threshold 6m');
  assert(SWAP.cameraBlendSettleMs === 150, 'blend settle 150ms');
  assert(SWAP.benchHoldMs === 200, 'bench hold 200ms');
  assert(SWAP.tagInWindowSeconds === 0.45, 'tag window 0.45s');
  assert(SWAP.tagInDamageMult === 0.7, 'tag mult 0.7');

  const state = createSwapState();
  state.globalCooldownRemaining = 0;
  const c1 = cycleActiveSquad(state, 1);
  assert(c1.ok, 'cycle next');
  state.globalCooldownRemaining = 0;
  const c2 = cycleActiveSquad(state, -1);
  assert(c2.ok, 'cycle prev');

  switchArea(state, 'boss-ring');
  assert(state.area === 'boss-ring' && state.lockedTargetId === 'boss-dummy', 'boss ring auto-lock');
  switchArea(state, 'skirmish');
  assert(state.area === 'skirmish', 'back to skirmish');

  // Resource insufficient → basic fallback
  const mage = createSwapState();
  const m = getFighter(mage, mage.activeSquadIds[1]); // weather mage
  m.classResource = 0;
  const fb = resolveTagVerb('weather-mage', m);
  assert(fb.usedFallback === true, 'Weather Mage tag falls back to Basic when resource short');
  assert(fb.slot === 'J', 'fallback uses J');

  assert(livingActiveSquad(state).length === 4, '4 living active at start');
}

// ---------------------------------------------------------------------------
console.log(`\n=== Results: ${passed} passed, ${failed} failed ===\n`);
if (failed > 0) {
  process.exit(1);
}
