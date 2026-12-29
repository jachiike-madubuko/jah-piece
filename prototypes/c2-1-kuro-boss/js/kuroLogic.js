/**
 * Pure Kuro Shakushi runtime + combat + OW↔TB handoff.
 * Safe for Node verify.mjs and the browser (no DOM / Three.js).
 */

import {
  KURO,
  SWAP,
  ARENA,
  PLAYER,
  CREW,
  MODE_HANDOFF_SECONDS_PER_TURN,
  MAX_CONCURRENT_TELEGRAPHS,
  HINTS,
} from './kuroSpec.js';

export {
  KURO,
  SWAP,
  ARENA,
  PLAYER,
  CREW,
  MODE_HANDOFF_SECONDS_PER_TURN,
  MAX_CONCURRENT_TELEGRAPHS,
  HINTS,
};

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function distanceXZ(a, b) {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

export { distanceXZ, clamp, deepClone };

/**
 * Create a fresh KuroShakushiRuntime (spec interface).
 */
export function createKuroShakushiRuntime() {
  return {
    kind: 'shakushi',
    dashActive: false,
    realImageIndex: 0,
    imageCount: KURO.imageCount,
    hypnosisStacksOnParty: 0,
    usoppAssistRemainingSec: 0,
    usoppAssistRemainingTurns: 0,
    glovesOff: false,
    // Proto bookkeeping (still deep-copied on handoff)
    phaseIndex: 1,
    coreHp: KURO.coreMaxHp,
    coreMaxHp: KURO.coreMaxHp,
    corePosition: { x: 0, y: 0, z: -4 },
    allowFlee: KURO.allowFlee,
    invulnRemaining: 0,
    pinned: false,
    usoppAssistCooldownSec: KURO.usoppAssistIntervalSuccessSec,
    shakushi: {
      phase: 'idle', // idle | windup | active | recovery
      timer: 0,
      chainIndex: 0,
      chainLength: KURO.shakushiChainBase,
      origin: null,
      direction: null,
      telegraphId: null,
    },
    claw: {
      phase: 'idle',
      timer: 0,
      origin: null,
      yaw: 0,
      telegraphId: null,
    },
    images: [], // phase 3 feint ghosts: { index, position, isReal }
    telegraphs: [], // active telegraph descriptors for cap + view
  };
}

export function createEncounterState(opts = {}) {
  const kuro = createKuroShakushiRuntime();
  return {
    timeSec: 0,
    mode: 'ow',
    allowFlee: KURO.allowFlee,
    kuro,
    /** Optional mid-boss skip toggles (proto UI). */
    skipJango: opts.skipJango ?? true,
    skipNyaban: opts.skipNyaban ?? true,
    /** Soft-fail Usopp barricade plan → longer P2 + slower assist. */
    usoppPlanSuccess: opts.usoppPlanSuccess ?? true,
    activeCrewId: CREW.jahffy.id,
    crew: {
      jahffy: {
        ...CREW.jahffy,
        hp: PLAYER.maxHp,
        maxHp: PLAYER.maxHp,
        position: { x: 0, y: 0, z: 6 },
        attackCooldown: 0,
      },
      zoro: {
        ...CREW.zoro,
        hp: PLAYER.maxHp,
        maxHp: PLAYER.maxHp,
        position: { x: -2.2, y: 0, z: 7.2 },
        attackCooldown: 0,
      },
    },
    swapCooldownRemaining: 0,
    lastSwapBlockedReason: null,
    lastHitFeedback: null,
    floatingNumbers: [],
    sparks: [],
    log: [],
    victory: false,
    defeat: false,
    lockOn: true,
    debugPanelOpen: true,
    teachToast: null,
    taughtFakeImage: false,
    taughtInvalidHit: false,
    controllerToast: null,
    promptDevice: 'keyboard',
    padDebugOverlay: false,
    padLive: null,
    prompts: null,
    lastRoundTrip: null,
    player: {
      grounded: true,
      vy: 0,
      y: 0,
      dodgeIframeRemaining: 0,
      dodgeCooldownRemaining: 0,
      dodgeVx: 0,
      dodgeVz: 0,
    },
  };
}

export function getActiveCrew(state) {
  return state.crew[state.activeCrewId];
}

export function pushLog(state, msg) {
  state.log.unshift({ t: state.timeSec, msg });
  if (state.log.length > 24) state.log.length = 24;
}

export function showTeachToast(state, kind, msg, duration = 2.8) {
  state.teachToast = { kind, msg, until: state.timeSec + duration };
}

export function usoppAssistInterval(state) {
  return state.usoppPlanSuccess
    ? KURO.usoppAssistIntervalSuccessSec
    : KURO.usoppAssistIntervalFailSec;
}

export function shakushiChainLength(state) {
  return (
    KURO.shakushiChainBase +
    (state.usoppPlanSuccess ? 0 : KURO.shakushiChainExtraOnPlanFail)
  );
}

export function countActiveTelegraphs(kuro) {
  let n = 0;
  if (kuro.claw.phase === 'windup' || kuro.claw.phase === 'active') n += 1;
  if (kuro.shakushi.phase === 'windup' || kuro.shakushi.phase === 'active') n += 1;
  n += kuro.telegraphs.filter((t) => t.phase === 'windup' || t.phase === 'active').length;
  return n;
}

export function canStartTelegraph(kuro) {
  return countActiveTelegraphs(kuro) < MAX_CONCURRENT_TELEGRAPHS;
}

export function canSwap(state) {
  if (state.victory || state.defeat) return { ok: false, reason: 'ended' };
  if (state.swapCooldownRemaining > 0) {
    return { ok: false, reason: 'cooldown', remaining: state.swapCooldownRemaining };
  }
  return { ok: true };
}

export function attemptTagInSwap(state) {
  const gate = canSwap(state);
  if (!gate.ok) {
    state.lastSwapBlockedReason = gate.reason;
    if (gate.reason === 'cooldown') {
      pushLog(state, `Swap on cooldown (${gate.remaining.toFixed(2)}s)`);
    }
    return { ok: false, reason: gate.reason, remaining: gate.remaining };
  }
  const from = state.activeCrewId;
  const to = from === CREW.jahffy.id ? CREW.zoro.id : CREW.jahffy.id;
  const outgoing = state.crew[from];
  const incoming = state.crew[to];
  incoming.position = {
    x: outgoing.position.x + (to === CREW.jahffy.id ? 0.4 : -0.4),
    y: 0,
    z: outgoing.position.z,
  };
  state.activeCrewId = to;
  state.swapCooldownRemaining = SWAP.globalCooldownSeconds;
  state.lastSwapBlockedReason = null;
  pushLog(state, `Tag-in: ${incoming.name} (${SWAP.tagInButton}/${SWAP.tagInGamepad})`);
  return { ok: true, from, to, cooldown: SWAP.globalCooldownSeconds };
}

export function selectCrew(state, crewId) {
  if (crewId !== 'jahffy' && crewId !== 'zoro') return { ok: false, reason: 'bad-id' };
  if (state.activeCrewId === crewId) return { ok: false, reason: 'already-active' };
  if (state.swapCooldownRemaining > 0) {
    return { ok: false, reason: 'cooldown', remaining: state.swapCooldownRemaining };
  }
  const from = state.activeCrewId;
  const outgoing = state.crew[from];
  const incoming = state.crew[crewId];
  incoming.position = { x: outgoing.position.x, y: 0, z: outgoing.position.z };
  state.activeCrewId = crewId;
  state.swapCooldownRemaining = SWAP.globalCooldownSeconds;
  pushLog(state, `Crew select: ${incoming.name}`);
  return { ok: true, from, to: crewId };
}

export function tryJump(state) {
  if (!state.player.grounded) return { ok: false };
  state.player.grounded = false;
  state.player.vy = PLAYER.jumpImpulse;
  return { ok: true };
}

export function tryDodge(state, move = { x: 0, z: 0 }) {
  if (state.player.dodgeCooldownRemaining > 0) return { ok: false, reason: 'cooldown' };
  if (state.victory || state.defeat) return { ok: false, reason: 'ended' };
  let dx = move.x;
  let dz = move.z;
  const len = Math.hypot(dx, dz);
  if (len < 0.05) {
    const crew = getActiveCrew(state);
    dx = crew.position.x - state.kuro.corePosition.x;
    dz = crew.position.z - state.kuro.corePosition.z;
    const d = Math.hypot(dx, dz) || 1;
    dx /= d;
    dz /= d;
  } else {
    dx /= len;
    dz /= len;
  }
  state.player.dodgeIframeRemaining = PLAYER.dodgeIframeSec;
  state.player.dodgeCooldownRemaining = PLAYER.dodgeCooldownSec;
  state.player.dodgeVx = dx * PLAYER.dodgeSpeed;
  state.player.dodgeVz = dz * PLAYER.dodgeSpeed;
  pushLog(state, 'Dodge (○)');
  return { ok: true };
}

export function toggleLockOn(state) {
  state.lockOn = !state.lockOn;
  pushLog(state, state.lockOn ? 'Lock On (R3)' : 'Free Aim (R3)');
  return { lockOn: state.lockOn };
}

export function togglePauseDebug(state) {
  state.debugPanelOpen = !state.debugPanelOpen;
  return { debugPanelOpen: state.debugPanelOpen };
}

export function setUsoppPlanSuccess(state, ok) {
  state.usoppPlanSuccess = !!ok;
  state.kuro.usoppAssistCooldownSec = Math.min(
    state.kuro.usoppAssistCooldownSec,
    usoppAssistInterval(state),
  );
  pushLog(
    state,
    ok
      ? 'Usopp plan SUCCESS — assist every 18s, base Shakushi chain'
      : `Usopp plan FAILED — assist every 26s, +${KURO.shakushiChainExtraOnPlanFail} dash/chain`,
  );
  return { usoppPlanSuccess: state.usoppPlanSuccess };
}

export function setSkipJango(state, skip) {
  state.skipJango = !!skip;
  pushLog(state, `Skip Jango: ${state.skipJango ? 'ON' : 'OFF'}`);
  return state.skipJango;
}

export function setSkipNyaban(state, skip) {
  state.skipNyaban = !!skip;
  pushLog(state, `Skip Nyaban Brothers: ${state.skipNyaban ? 'ON' : 'OFF'}`);
  return state.skipNyaban;
}

function spawnImages(kuro) {
  const images = [];
  const base = kuro.corePosition;
  const real = clamp(Math.floor(Math.random() * KURO.imageCount), 0, KURO.imageCount - 1);
  kuro.realImageIndex = real;
  kuro.imageCount = KURO.imageCount;
  for (let i = 0; i < KURO.imageCount; i += 1) {
    const ang = (i / KURO.imageCount) * Math.PI * 2 - Math.PI / 2;
    const r = 4.2;
    images.push({
      index: i,
      isReal: i === real,
      position: {
        x: base.x + Math.cos(ang) * r,
        y: 0,
        z: base.z + Math.sin(ang) * r,
      },
      gridCell: null,
    });
  }
  // Snap real image body to its slot for hit tests.
  const realImg = images[real];
  kuro.corePosition = { ...realImg.position };
  kuro.images = images;
  for (const img of images) {
    img.gridCell = worldToGrid(img.position);
  }
}

export function enterPhase2(state) {
  const kuro = state.kuro;
  if (kuro.phaseIndex >= 2) return { ok: false, reason: 'already' };
  kuro.phaseIndex = 2;
  kuro.glovesOff = false;
  kuro.images = [];
  kuro.shakushi.chainLength = shakushiChainLength(state);
  pushLog(state, `Phase 2 — Shakushi dash chains (windup ${KURO.shakushiWindupSec}s)`);
  armShakushiChain(state);
  return { ok: true };
}

export function enterPhase3(state) {
  const kuro = state.kuro;
  if (kuro.phaseIndex >= 3) return { ok: false, reason: 'already' };
  kuro.phaseIndex = 3;
  kuro.glovesOff = true;
  kuro.invulnRemaining = KURO.feintInvulnSec;
  kuro.shakushi.phase = 'idle';
  kuro.shakushi.dashActive = false;
  kuro.dashActive = false;
  spawnImages(kuro);
  kuro.usoppAssistCooldownSec = usoppAssistInterval(state);
  pushLog(state, `Phase 3 — Gloves off! ${KURO.imageCount} images; real=#${kuro.realImageIndex}`);
  showTeachToast(state, 'warn', HINTS.glovesOff, 2.2);
  return { ok: true };
}

export function forcePhase2(state) {
  if (state.kuro.phaseIndex < 2) return enterPhase2(state);
  return { ok: false, reason: 'already' };
}

export function forcePhase3(state) {
  if (state.kuro.phaseIndex < 2) enterPhase2(state);
  return enterPhase3(state);
}

export function checkPhaseTransition(state) {
  const kuro = state.kuro;
  const ratio = kuro.coreHp / kuro.coreMaxHp;
  if (kuro.phaseIndex === 1 && ratio <= KURO.phase2HpRatio) enterPhase2(state);
  else if (kuro.phaseIndex === 2 && ratio <= KURO.phase3HpRatio) enterPhase3(state);
}

export function worldToGrid(position) {
  const x = Array.isArray(position) ? position[0] : position.x;
  const z = Array.isArray(position) ? position[2] : position.z;
  return { x: Math.round(x / 2), y: Math.round(z / 2) };
}

export function gridToWorld(cell, y = 0) {
  return { x: cell.x * 2, y, z: cell.y * 2 };
}

function hurtPlayer(state, amount, source) {
  if (state.player.dodgeIframeRemaining > 0) {
    pushLog(state, `I-frame: ${source} whiffs`);
    return false;
  }
  const crew = getActiveCrew(state);
  crew.hp = Math.max(0, crew.hp - amount);
  pushLog(state, `${source} hits ${crew.name} for ${amount}`);
  if (crew.hp <= 0) {
    state.defeat = true;
    pushLog(state, 'Defeat — crew KO (bossRetryPrompt)');
  }
  return true;
}

export function armClaw(state) {
  const kuro = state.kuro;
  if (kuro.phaseIndex !== 1) return { ok: false, reason: 'wrong-phase' };
  if (kuro.claw.phase !== 'idle') return { ok: false, reason: 'busy' };
  if (!canStartTelegraph(kuro)) return { ok: false, reason: 'telegraph-cap' };
  const crew = getActiveCrew(state);
  const dx = crew.position.x - kuro.corePosition.x;
  const dz = crew.position.z - kuro.corePosition.z;
  kuro.claw.phase = 'windup';
  kuro.claw.timer = KURO.clawWindupSec;
  kuro.claw.origin = { ...kuro.corePosition };
  kuro.claw.yaw = Math.atan2(dx, dz);
  kuro.claw.telegraphId = `claw-${state.timeSec.toFixed(2)}`;
  pushLog(state, 'Claw cone telegraph');
  return { ok: true };
}

export function armShakushiChain(state) {
  const kuro = state.kuro;
  if (kuro.phaseIndex < 2 || kuro.glovesOff) return { ok: false, reason: 'wrong-phase' };
  if (kuro.shakushi.phase !== 'idle') return { ok: false, reason: 'busy' };
  if (!canStartTelegraph(kuro)) return { ok: false, reason: 'telegraph-cap' };
  kuro.shakushi.chainLength = shakushiChainLength(state);
  kuro.shakushi.chainIndex = 0;
  return startShakushiDash(state);
}

function startShakushiDash(state) {
  const kuro = state.kuro;
  if (!canStartTelegraph(kuro) && kuro.shakushi.phase === 'idle') {
    return { ok: false, reason: 'telegraph-cap' };
  }
  const crew = getActiveCrew(state);
  const dx = crew.position.x - kuro.corePosition.x;
  const dz = crew.position.z - kuro.corePosition.z;
  const len = Math.hypot(dx, dz) || 1;
  kuro.shakushi.phase = 'windup';
  kuro.shakushi.timer = KURO.shakushiWindupSec;
  kuro.shakushi.origin = { ...kuro.corePosition };
  kuro.shakushi.direction = { x: dx / len, z: dz / len };
  kuro.shakushi.telegraphId = `shakushi-${kuro.shakushi.chainIndex}`;
  kuro.shakushi.dashActive = false;
  kuro.dashActive = false;
  pushLog(
    state,
    `Shakushi windup ${KURO.shakushiWindupSec}s (${kuro.shakushi.chainIndex + 1}/${kuro.shakushi.chainLength})`,
  );
  return { ok: true };
}

export function forceUsoppAssist(state) {
  return triggerUsoppAssist(state, true);
}

function triggerUsoppAssist(state, forced = false) {
  const kuro = state.kuro;
  if (kuro.phaseIndex < 3) return { ok: false, reason: 'wrong-phase' };
  if (!forced && kuro.usoppAssistCooldownSec > 0) return { ok: false, reason: 'cooldown' };
  kuro.usoppAssistRemainingSec = KURO.usoppAssistPinSec;
  kuro.usoppAssistRemainingTurns = KURO.usoppAssistPinSec / MODE_HANDOFF_SECONDS_PER_TURN;
  kuro.pinned = true;
  kuro.usoppAssistCooldownSec = usoppAssistInterval(state);
  // Cancel active dashes while pinned.
  kuro.shakushi.phase = 'idle';
  kuro.shakushi.dashActive = false;
  kuro.dashActive = false;
  pushLog(state, `Usopp star shot — Kuro pinned ${KURO.usoppAssistPinSec}s`);
  showTeachToast(state, 'ok', HINTS.usoppAssist, 2.0);
  return { ok: true };
}

/**
 * Resolve attack against Kuro. Phase 3: only realImageIndex is hittable.
 */
export function resolveAttack(state, targetKind = 'core', imageIndex = null, weight = 'light') {
  const crew = getActiveCrew(state);
  if (crew.attackCooldown > 0) return { ok: false, reason: 'cooldown' };
  if (state.victory || state.defeat) return { ok: false, reason: 'ended' };

  const kuro = state.kuro;
  const mul = weight === 'heavy' ? PLAYER.heavyDamageMul : 1;
  const damage = Math.round(crew.attackDamage * mul);
  const reach = PLAYER.attackReach;

  if (kuro.invulnRemaining > 0) {
    pushLog(state, 'Kuro invulnerable (phase shout)');
    if (!state.taughtInvalidHit) {
      state.taughtInvalidHit = true;
      showTeachToast(state, 'warn', 'Invulnerable during phase shift', 2.2);
    }
    return { ok: false, reason: 'invuln' };
  }

  let targetPos = kuro.corePosition;
  let hitReal = true;

  if (kuro.glovesOff && kuro.images.length) {
    // Nearest image under reach
    let best = null;
    for (const img of kuro.images) {
      const dist = distanceXZ(crew.position, img.position);
      if (dist <= reach + 0.9 && (!best || dist < best.dist)) {
        best = { img, dist };
      }
    }
    if (!best) return { ok: false, reason: 'out-of-range' };
    targetPos = best.img.position;
    hitReal = best.img.isReal;
    imageIndex = best.img.index;
    if (!hitReal) {
      crew.attackCooldown =
        weight === 'heavy' ? PLAYER.heavyAttackCooldown : PLAYER.attackCooldown;
      state.lastHitFeedback = {
        at: state.timeSec,
        attackerId: crew.id,
        targetKind: 'fake',
        imageIndex,
        damage: 0,
        immune: true,
        hint: HINTS.fakeImage,
        position: { ...targetPos },
      };
      state.floatingNumbers.push({
        id: `fn-${state.timeSec}-${Math.random().toString(36).slice(2, 6)}`,
        value: 0,
        immune: true,
        x: targetPos.x,
        y: 1.8,
        z: targetPos.z,
        age: 0,
        life: 1.0,
      });
      state.sparks.push({
        id: `sp-${state.timeSec}-${Math.random().toString(36).slice(2, 6)}`,
        x: targetPos.x,
        y: 1.4,
        z: targetPos.z,
        age: 0,
        life: 0.35,
      });
      pushLog(state, `${crew.name}: fake image #${imageIndex} — ${HINTS.fakeImage}`);
      if (!state.taughtFakeImage) {
        state.taughtFakeImage = true;
        showTeachToast(state, 'warn', HINTS.firstFakeToast, 3.0);
      }
      return { ok: true, damage: 0, immune: true, fake: true, imageIndex };
    }
  } else {
    const dist = distanceXZ(crew.position, targetPos);
    if (dist > reach + 0.8) return { ok: false, reason: 'out-of-range' };
  }

  crew.attackCooldown =
    weight === 'heavy' ? PLAYER.heavyAttackCooldown : PLAYER.attackCooldown;

  // Punish window bonus while Usopp-pinned
  const finalDmg = kuro.pinned ? Math.round(damage * 1.35) : damage;
  kuro.coreHp = Math.max(0, kuro.coreHp - finalDmg);

  state.lastHitFeedback = {
    at: state.timeSec,
    attackerId: crew.id,
    targetKind: 'core',
    imageIndex: kuro.realImageIndex,
    damage: finalDmg,
    immune: false,
    hint: null,
    position: { ...targetPos },
  };
  state.floatingNumbers.push({
    id: `fn-${state.timeSec}-${Math.random().toString(36).slice(2, 6)}`,
    value: finalDmg,
    immune: false,
    x: targetPos.x,
    y: 1.8,
    z: targetPos.z,
    age: 0,
    life: 1.1,
  });
  pushLog(
    state,
    `${crew.name} ${weight}: ${finalDmg} → Kuro (${kuro.coreHp}/${kuro.coreMaxHp})` +
      (kuro.pinned ? ' [pin]' : ''),
  );

  checkPhaseTransition(state);
  if (kuro.coreHp <= 0) {
    state.victory = true;
    pushLog(state, 'Victory — Kuro defeated (escape after: off)');
  }
  return { ok: true, damage: finalDmg, immune: false, imageIndex: kuro.realImageIndex };
}

export function playerBasicAttack(state, weight = 'light') {
  return resolveAttack(state, 'core', null, weight);
}

function tickClaw(state, dt) {
  const claw = state.kuro.claw;
  if (claw.phase === 'idle') return;
  claw.timer -= dt;
  if (claw.timer > 0) return;
  if (claw.phase === 'windup') {
    claw.phase = 'active';
    claw.timer = KURO.clawActiveSec;
    const crew = getActiveCrew(state);
    const origin = claw.origin;
    const dx = crew.position.x - origin.x;
    const dz = crew.position.z - origin.z;
    const dist = Math.hypot(dx, dz);
    const ang = Math.atan2(dx, dz);
    let dAng = ang - claw.yaw;
    while (dAng > Math.PI) dAng -= Math.PI * 2;
    while (dAng < -Math.PI) dAng += Math.PI * 2;
    const half = (KURO.clawConeAngleDeg * Math.PI) / 180 / 2;
    if (dist <= KURO.clawReach && Math.abs(dAng) <= half && crew.position.y < 1.4) {
      hurtPlayer(state, KURO.clawDamage, 'Claw');
    }
  } else {
    claw.phase = 'idle';
    claw.timer = 0;
    claw.telegraphId = null;
  }
}

function tickShakushi(state, dt) {
  const kuro = state.kuro;
  const s = kuro.shakushi;
  if (s.phase === 'idle') return;
  if (kuro.pinned) {
    s.phase = 'idle';
    s.dashActive = false;
    kuro.dashActive = false;
    return;
  }
  s.timer -= dt;
  if (s.timer > 0) {
    if (s.phase === 'active' && s.direction) {
      // Move along dash
      const speed = KURO.shakushiDashLength / Math.max(0.05, KURO.shakushiActiveSec);
      kuro.corePosition.x += s.direction.x * speed * dt;
      kuro.corePosition.z += s.direction.z * speed * dt;
      const dist = Math.hypot(kuro.corePosition.x, kuro.corePosition.z);
      if (dist > ARENA.hardRadius - 1) {
        const sc = (ARENA.hardRadius - 1) / dist;
        kuro.corePosition.x *= sc;
        kuro.corePosition.z *= sc;
      }
    }
    return;
  }

  if (s.phase === 'windup') {
    s.phase = 'active';
    s.timer = KURO.shakushiActiveSec;
    s.dashActive = true;
    kuro.dashActive = true;
    const crew = getActiveCrew(state);
    // Line hit: near the dash segment
    const ox = s.origin.x;
    const oz = s.origin.z;
    const ex = ox + s.direction.x * KURO.shakushiDashLength;
    const ez = oz + s.direction.z * KURO.shakushiDashLength;
    const hit = pointNearSegment(crew.position.x, crew.position.z, ox, oz, ex, ez, 1.15);
    if (hit && crew.position.y < 1.45) {
      hurtPlayer(state, KURO.shakushiDamage, 'Shakushi');
    }
  } else if (s.phase === 'active') {
    s.phase = 'recovery';
    s.timer = KURO.shakushiRecoverySec;
    s.dashActive = false;
    kuro.dashActive = false;
  } else if (s.phase === 'recovery') {
    s.chainIndex += 1;
    if (s.chainIndex < s.chainLength) {
      startShakushiDash(state);
    } else {
      s.phase = 'idle';
      s.timer = 0;
      s.telegraphId = null;
      // Schedule next cycle
      kuro._nextShakushiIn = 3.2;
    }
  }
}

function pointNearSegment(px, pz, ax, az, bx, bz, radius) {
  const abx = bx - ax;
  const abz = bz - az;
  const apx = px - ax;
  const apz = pz - az;
  const ab2 = abx * abx + abz * abz || 1;
  let t = (apx * abx + apz * abz) / ab2;
  t = clamp(t, 0, 1);
  const cx = ax + abx * t;
  const cz = az + abz * t;
  return Math.hypot(px - cx, pz - cz) <= radius;
}

function tickUsoppAssist(state, dt) {
  const kuro = state.kuro;
  if (kuro.phaseIndex < 3) return;

  if (kuro.usoppAssistRemainingSec > 0) {
    kuro.usoppAssistRemainingSec = Math.max(0, kuro.usoppAssistRemainingSec - dt);
    kuro.usoppAssistRemainingTurns =
      kuro.usoppAssistRemainingSec / MODE_HANDOFF_SECONDS_PER_TURN;
    kuro.pinned = kuro.usoppAssistRemainingSec > 0;
    if (!kuro.pinned) pushLog(state, 'Usopp pin expired');
  } else {
    kuro.pinned = false;
  }

  if (kuro.usoppAssistCooldownSec > 0) {
    kuro.usoppAssistCooldownSec = Math.max(0, kuro.usoppAssistCooldownSec - dt);
  } else if (kuro.usoppAssistRemainingSec <= 0) {
    triggerUsoppAssist(state);
  }
}

function tickFx(state, dt) {
  state.floatingNumbers = state.floatingNumbers.filter((n) => {
    n.age += dt;
    n.y += dt * 1.2;
    return n.age < n.life;
  });
  state.sparks = state.sparks.filter((s) => {
    s.age += dt;
    return s.age < s.life;
  });
  if (state.teachToast && state.timeSec >= state.teachToast.until) {
    state.teachToast = null;
  }
}

export function tickEncounter(state, dt, move = { x: 0, z: 0 }) {
  if (state.victory || state.defeat) {
    state.timeSec += dt;
    return;
  }
  state.timeSec += dt;

  if (state.swapCooldownRemaining > 0) {
    state.swapCooldownRemaining = Math.max(0, state.swapCooldownRemaining - dt);
  }

  const kuro = state.kuro;
  if (kuro.invulnRemaining > 0) {
    kuro.invulnRemaining = Math.max(0, kuro.invulnRemaining - dt);
  }

  const crew = getActiveCrew(state);
  if (crew.attackCooldown > 0) {
    crew.attackCooldown = Math.max(0, crew.attackCooldown - dt);
  }

  // Dodge slide
  if (state.player.dodgeCooldownRemaining > 0) {
    state.player.dodgeCooldownRemaining = Math.max(0, state.player.dodgeCooldownRemaining - dt);
  }
  if (state.player.dodgeIframeRemaining > 0) {
    state.player.dodgeIframeRemaining = Math.max(0, state.player.dodgeIframeRemaining - dt);
    crew.position.x += state.player.dodgeVx * dt;
    crew.position.z += state.player.dodgeVz * dt;
  } else {
    const speed = PLAYER.moveSpeed;
    const len = Math.hypot(move.x, move.z);
    if (len > 0.01 && !kuro.pinned) {
      // player not pinned; Kuro is
    }
    if (len > 0.01) {
      const nx = move.x / len;
      const nz = move.z / len;
      crew.position.x += nx * speed * dt;
      crew.position.z += nz * speed * dt;
    }
  }

  const dist = Math.hypot(crew.position.x, crew.position.z);
  if (dist > ARENA.hardRadius) {
    const s = ARENA.hardRadius / dist;
    crew.position.x *= s;
    crew.position.z *= s;
  }

  if (!state.player.grounded) {
    state.player.vy -= PLAYER.gravity * dt;
    state.player.y += state.player.vy * dt;
    if (state.player.y <= 0) {
      state.player.y = 0;
      state.player.vy = 0;
      state.player.grounded = true;
    }
  }
  crew.position.y = state.player.y;

  // Boss AI cadence
  if (kuro.phaseIndex === 1 && kuro.claw.phase === 'idle' && state.timeSec > 1.2) {
    if (Math.floor(state.timeSec / 2.8) !== Math.floor((state.timeSec - dt) / 2.8)) {
      armClaw(state);
    }
  }
  if (kuro.phaseIndex === 2 && !kuro.glovesOff) {
    if (kuro._nextShakushiIn != null) {
      kuro._nextShakushiIn -= dt;
      if (kuro._nextShakushiIn <= 0 && kuro.shakushi.phase === 'idle') {
        kuro._nextShakushiIn = null;
        armShakushiChain(state);
      }
    } else if (kuro.shakushi.phase === 'idle' && state.timeSec > 0.5) {
      armShakushiChain(state);
    }
  }
  if (kuro.phaseIndex === 3 && kuro.images.length && !kuro.pinned) {
    // Mild drift of fake images for readability
    for (const img of kuro.images) {
      if (img.isReal) {
        img.position = { ...kuro.corePosition };
      } else {
        const ang = state.timeSec * 0.55 + img.index;
        img.position.x = kuro.corePosition.x + Math.cos(ang) * 4.2;
        img.position.z = kuro.corePosition.z + Math.sin(ang) * 4.2;
      }
      img.gridCell = worldToGrid(img.position);
    }
  }

  tickClaw(state, dt);
  tickShakushi(state, dt);
  tickUsoppAssist(state, dt);
  tickFx(state, dt);
}

export function retryEncounter(state) {
  const fresh = createEncounterState({
    skipJango: state.skipJango,
    skipNyaban: state.skipNyaban,
    usoppPlanSuccess: state.usoppPlanSuccess,
  });
  Object.assign(state, fresh);
  pushLog(state, 'Retry — Kuro from phase 1 (bossRetryPrompt)');
  return state;
}

// ---------------------------------------------------------------------------
// OW ↔ TB handoff — deep-copy KuroShakushiRuntime; preserve realImageIndex
// ---------------------------------------------------------------------------

export function serializeOwToTb(kuroOw) {
  const kuro = deepClone(kuroOw);
  kuro.usoppAssistRemainingTurns =
    kuro.usoppAssistRemainingSec / MODE_HANDOFF_SECONDS_PER_TURN;
  // realImageIndex unchanged
  for (const img of kuro.images || []) {
    img.gridCell = worldToGrid(img.position);
    // Keep world position for zero-drift round-trip (Buggy fix).
  }
  if (kuro.corePosition) {
    kuro.coreGridCell = worldToGrid(kuro.corePosition);
  }
  kuro._expression = 'tb';
  return kuro;
}

export function serializeTbToOw(kuroTb) {
  const kuro = deepClone(kuroTb);
  kuro.usoppAssistRemainingSec =
    kuro.usoppAssistRemainingTurns * MODE_HANDOFF_SECONDS_PER_TURN;
  for (const img of kuro.images || []) {
    const hasPos =
      img.position &&
      Number.isFinite(img.position.x) &&
      Number.isFinite(img.position.z);
    if (!hasPos && img.gridCell) {
      img.position = gridToWorld(img.gridCell, 0);
    }
  }
  if (
    (!kuro.corePosition ||
      !Number.isFinite(kuro.corePosition.x) ||
      !Number.isFinite(kuro.corePosition.z)) &&
    kuro.coreGridCell
  ) {
    kuro.corePosition = gridToWorld(kuro.coreGridCell, 0);
  }
  kuro._expression = 'ow';
  return kuro;
}

export function roundTripOwTbOw(kuroOw) {
  const tb = serializeOwToTb(kuroOw);
  const ow2 = serializeTbToOw(tb);
  return { tb, ow2 };
}

export function canonicalKuroSnapshot(kuro) {
  return {
    kind: kuro.kind,
    dashActive: kuro.dashActive,
    realImageIndex: kuro.realImageIndex,
    imageCount: kuro.imageCount,
    hypnosisStacksOnParty: kuro.hypnosisStacksOnParty,
    usoppAssistRemainingSec: kuro.usoppAssistRemainingSec,
    usoppAssistRemainingTurns: kuro.usoppAssistRemainingTurns,
    glovesOff: kuro.glovesOff,
    phaseIndex: kuro.phaseIndex,
    coreHp: kuro.coreHp,
    coreMaxHp: kuro.coreMaxHp,
    corePosition: { ...kuro.corePosition },
    allowFlee: kuro.allowFlee,
    invulnRemaining: kuro.invulnRemaining,
    pinned: kuro.pinned,
    usoppAssistCooldownSec: kuro.usoppAssistCooldownSec,
    images: (kuro.images || []).map((img) => ({
      index: img.index,
      isReal: img.isReal,
      position: { ...img.position },
      // gridCell is a TB view derived from world position (authority).
      gridCell: img.position ? worldToGrid(img.position) : img.gridCell ? { ...img.gridCell } : null,
    })),
    shakushi: {
      phase: kuro.shakushi.phase,
      timer: kuro.shakushi.timer,
      chainIndex: kuro.shakushi.chainIndex,
      chainLength: kuro.shakushi.chainLength,
      dashActive: kuro.shakushi.dashActive,
    },
    claw: {
      phase: kuro.claw.phase,
      timer: kuro.claw.timer,
    },
  };
}

export function deepEqualKuro(a, b, eps = 1e-9) {
  return deepEqualValue(canonicalKuroSnapshot(a), canonicalKuroSnapshot(b), eps);
}

function deepEqualValue(a, b, eps) {
  if (a === b) return true;
  if (typeof a === 'number' && typeof b === 'number') {
    if (Number.isNaN(a) && Number.isNaN(b)) return true;
    return Math.abs(a - b) <= eps;
  }
  if (a == null || b == null) return a === b;
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return false;
    return a.every((v, i) => deepEqualValue(v, b[i], eps));
  }
  if (typeof a === 'object' && typeof b === 'object') {
    const ka = Object.keys(a).sort();
    const kb = Object.keys(b).sort();
    if (ka.length !== kb.length) return false;
    if (ka.some((k, i) => k !== kb[i])) return false;
    return ka.every((k) => deepEqualValue(a[k], b[k], eps));
  }
  return false;
}

export function fakeOwTbRoundTrip(state) {
  const before = canonicalKuroSnapshot(state.kuro);
  const realBefore = state.kuro.realImageIndex;
  const { tb, ow2 } = roundTripOwTbOw(state.kuro);

  // Apply restored fields onto live runtime (deep copy semantics).
  const restored = ow2;
  state.kuro.kind = restored.kind;
  state.kuro.dashActive = restored.dashActive;
  state.kuro.realImageIndex = restored.realImageIndex;
  state.kuro.imageCount = restored.imageCount;
  state.kuro.hypnosisStacksOnParty = restored.hypnosisStacksOnParty;
  state.kuro.usoppAssistRemainingSec = restored.usoppAssistRemainingSec;
  state.kuro.usoppAssistRemainingTurns = restored.usoppAssistRemainingTurns;
  state.kuro.glovesOff = restored.glovesOff;
  state.kuro.phaseIndex = restored.phaseIndex;
  state.kuro.coreHp = restored.coreHp;
  state.kuro.coreMaxHp = restored.coreMaxHp;
  state.kuro.corePosition = restored.corePosition;
  state.kuro.allowFlee = restored.allowFlee;
  state.kuro.invulnRemaining = restored.invulnRemaining;
  state.kuro.pinned = restored.pinned;
  state.kuro.usoppAssistCooldownSec = restored.usoppAssistCooldownSec;
  state.kuro.images = restored.images;
  state.kuro.shakushi = restored.shakushi;
  state.kuro.claw = restored.claw;

  const after = canonicalKuroSnapshot(state.kuro);
  const equal = deepEqualValue(before, after, 1e-9);
  const realPreserved = state.kuro.realImageIndex === realBefore;
  state.lastRoundTrip = {
    at: state.timeSec,
    equal: equal && realPreserved,
    realImageIndexPreserved: realPreserved,
    secondsPerTurn: MODE_HANDOFF_SECONDS_PER_TURN,
    before,
    after,
    tbExpression: canonicalKuroSnapshot(tb),
  };
  pushLog(
    state,
    equal && realPreserved
      ? `OW↔TB round-trip OK (4.0s/turn) — realImageIndex=${realBefore} preserved`
      : `OW↔TB round-trip DRIFT (real preserved=${realPreserved})`,
  );
  return state.lastRoundTrip;
}

export function getDebugDump(state) {
  return {
    timeSec: state.timeSec,
    mode: state.mode,
    activeCrewId: state.activeCrewId,
    swapCooldownRemaining: state.swapCooldownRemaining,
    allowFlee: state.allowFlee,
    skipJango: state.skipJango,
    skipNyaban: state.skipNyaban,
    usoppPlanSuccess: state.usoppPlanSuccess,
    lastHitFeedback: state.lastHitFeedback,
    lastRoundTrip: state.lastRoundTrip
      ? {
          equal: state.lastRoundTrip.equal,
          realImageIndexPreserved: state.lastRoundTrip.realImageIndexPreserved,
          at: state.lastRoundTrip.at,
        }
      : null,
    kuro: canonicalKuroSnapshot(state.kuro),
  };
}

/** Input action map — keyboard + gamepad parity. */
export function mapInputAction(action, device) {
  const table = {
    tagIn: { keyboard: 'KeyK', gamepad: 'R1', touch: 'btn-tag-in' },
    attack: { keyboard: 'KeyJ', gamepad: 'Square', touch: 'btn-attack' },
    heavy: { keyboard: 'KeyH', gamepad: 'Triangle', touch: 'btn-heavy' },
    jump: { keyboard: 'Space', gamepad: 'Cross', touch: 'btn-jump' },
    dodge: { keyboard: 'Shift', gamepad: 'Circle', touch: 'btn-dodge' },
    usoppAssist: { keyboard: 'KeyN', gamepad: 'L1', touch: 'btn-assist' },
    shakushi: { keyboard: 'KeyB', gamepad: 'DRight', touch: 'btn-shakushi' },
    phase2: { keyboard: 'KeyP', gamepad: 'DUp', touch: 'btn-phase2' },
    phase3: { keyboard: 'KeyO', gamepad: 'DLeft', touch: 'btn-phase3' },
    roundTrip: { keyboard: 'KeyT', gamepad: 'Create', touch: 'btn-rt' },
  };
  const row = table[action];
  if (!row) return null;
  return { action, device, binding: row[device] || null };
}

export function inputParityComplete() {
  const actions = ['tagIn', 'attack', 'jump', 'dodge', 'usoppAssist'];
  const devices = ['keyboard', 'gamepad', 'touch'];
  for (const a of actions) {
    for (const d of devices) {
      if (!mapInputAction(a, d)?.binding) return { ok: false, action: a, device: d };
    }
  }
  return { ok: true, actions, devices };
}
