/**
 * Pure Baratie runtime: Mihawk scripted loss → Krieg armada + OW↔TB handoff.
 */

import {
  MIHAWK,
  KRIEG,
  SWAP,
  ARENA,
  PLAYER,
  CREW,
  MODE_HANDOFF_SECONDS_PER_TURN,
  MAX_CONCURRENT_TELEGRAPHS,
  HINTS,
} from './baratieSpec.js';

export {
  MIHAWK,
  KRIEG,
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
export { clamp, deepClone, distanceXZ };

export function createMihawkRuntime() {
  return {
    kind: 'scripted_loss',
    patternsSurvived: 0,
    patternsRequired: MIHAWK.patternsRequired,
    zoroHpFloor: 1,
    scarCutsceneArmed: false,
    suppressBossKillReward: true,
    coreHp: MIHAWK.coreMaxHp,
    coreMaxHp: MIHAWK.coreMaxHp,
    corePosition: { x: 0, y: 0, z: -5 },
    allowFlee: false,
    patternIndex: 0,
    pattern: { kind: null, phase: 'idle', timer: 0, yaw: 0, origin: null },
    scarPlayed: false,
  };
}

export function createKriegRuntime() {
  return {
    kind: 'krieg_armada',
    armorIntegrity: KRIEG.armorStart,
    mh5GasActive: false,
    gasSafeWedgeAngle: KRIEG.gasSafeWedgeAngle,
    gasSafeWedgeYaw: 0,
    galleonBarrageCooldownSec: 2,
    galleonBarrageCooldownTurns: 2 / MODE_HANDOFF_SECONDS_PER_TURN,
    ginMercyTriggered: false,
    coreHp: KRIEG.coreMaxHp,
    coreMaxHp: KRIEG.coreMaxHp,
    corePosition: { x: 0, y: 0, z: -4 },
    allowFlee: false,
    phaseIndex: 1,
    sanjiKickRemainingSec: 0,
    spear: { phase: 'idle', timer: 0, origin: null, yaw: 0 },
    barrage: { phase: 'idle', timer: 0, origin: null, radius: KRIEG.galleonRingRadius },
  };
}

export function createEncounterState() {
  return {
    timeSec: 0,
    mode: 'ow',
    stage: 'mihawk', // mihawk | scar | krieg
    allowFlee: false,
    mihawk: createMihawkRuntime(),
    krieg: createKriegRuntime(),
    activeCrewId: CREW.zoro.id, // Mihawk entry switches control to Zoro
    crew: {
      jahffy: {
        ...CREW.jahffy,
        hp: PLAYER.maxHp,
        maxHp: PLAYER.maxHp,
        position: { x: 2.2, y: 0, z: 7 },
        attackCooldown: 0,
        present: true,
      },
      zoro: {
        ...CREW.zoro,
        hp: PLAYER.maxHp,
        maxHp: PLAYER.maxHp,
        position: { x: 0, y: 0, z: 6 },
        attackCooldown: 0,
        present: true,
      },
      usopp: {
        ...CREW.usopp,
        hp: PLAYER.maxHp,
        maxHp: PLAYER.maxHp,
        position: { x: -2.5, y: 0, z: 7.5 },
        attackCooldown: 0,
        present: true,
      },
    },
    swapCooldownRemaining: 0,
    lastHitFeedback: null,
    floatingNumbers: [],
    sparks: [],
    log: [],
    victory: false,
    defeat: false,
    lockOn: true,
    debugPanelOpen: true,
    teachToast: null,
    taughtMihawkClamp: false,
    controllerToast: null,
    promptDevice: 'keyboard',
    padLive: null,
    lastRoundTrip: null,
    ba_mihawk_loss_complete: false,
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

export function getBoss(state) {
  return state.stage === 'krieg' ? state.krieg : state.mihawk;
}

export function countActiveTelegraphs(state) {
  let n = 0;
  if (state.stage === 'mihawk') {
    const p = state.mihawk.pattern;
    if (p.phase === 'windup' || p.phase === 'active') n += 1;
  } else if (state.stage === 'krieg') {
    const k = state.krieg;
    if (k.spear.phase === 'windup' || k.spear.phase === 'active') n += 1;
    if (k.barrage.phase === 'windup' || k.barrage.phase === 'active') n += 1;
  }
  return n;
}

export function canStartTelegraph(state) {
  return countActiveTelegraphs(state) < MAX_CONCURRENT_TELEGRAPHS;
}

export function attemptTagInSwap(state) {
  if (state.victory || state.defeat) return { ok: false, reason: 'ended' };
  if (state.stage === 'mihawk' || state.stage === 'scar') {
    pushLog(state, 'Mihawk duel — Zoro only (control locked)');
    return { ok: false, reason: 'mihawk-zoro-only' };
  }
  if (state.swapCooldownRemaining > 0) {
    return { ok: false, reason: 'cooldown', remaining: state.swapCooldownRemaining };
  }
  const order = ['jahffy', 'zoro', 'usopp'].filter((id) => state.crew[id].present);
  const idx = order.indexOf(state.activeCrewId);
  const to = order[(idx + 1) % order.length];
  const outgoing = state.crew[state.activeCrewId];
  const incoming = state.crew[to];
  incoming.position = { x: outgoing.position.x, y: 0, z: outgoing.position.z };
  state.activeCrewId = to;
  state.swapCooldownRemaining = SWAP.globalCooldownSeconds;
  pushLog(state, `Tag-in: ${incoming.name}`);
  return { ok: true, to };
}

export function selectCrew(state, crewId) {
  if (state.stage !== 'krieg') return { ok: false, reason: 'locked' };
  if (!state.crew[crewId]?.present) return { ok: false, reason: 'absent' };
  if (state.activeCrewId === crewId) return { ok: false, reason: 'already' };
  if (state.swapCooldownRemaining > 0) return { ok: false, reason: 'cooldown' };
  const outgoing = state.crew[state.activeCrewId];
  const incoming = state.crew[crewId];
  incoming.position = { ...outgoing.position, y: 0 };
  state.activeCrewId = crewId;
  state.swapCooldownRemaining = SWAP.globalCooldownSeconds;
  return { ok: true, to: crewId };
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
  const boss = getBoss(state);
  if (len < 0.05) {
    const crew = getActiveCrew(state);
    dx = crew.position.x - boss.corePosition.x;
    dz = crew.position.z - boss.corePosition.z;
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
  pushLog(state, 'Dodge');
  return { ok: true };
}

export function toggleLockOn(state) {
  state.lockOn = !state.lockOn;
  return { lockOn: state.lockOn };
}

export function togglePauseDebug(state) {
  state.debugPanelOpen = !state.debugPanelOpen;
  return { debugPanelOpen: state.debugPanelOpen };
}

function hurtPlayer(state, amount, source) {
  if (state.player.dodgeIframeRemaining > 0) {
    pushLog(state, `I-frame vs ${source}`);
    return false;
  }
  const crew = getActiveCrew(state);
  crew.hp = Math.max(0, crew.hp - amount);
  pushLog(state, `${source} hits ${crew.name} for ${amount}`);
  if (crew.hp <= 0) {
    if (state.stage === 'mihawk') {
      // Revive Zoro to 30% and reset patterns — not game over
      crew.hp = Math.ceil(crew.maxHp * MIHAWK.zoroReviveRatio);
      state.mihawk.patternsSurvived = 0;
      state.mihawk.patternIndex = 0;
      state.mihawk.pattern.phase = 'idle';
      pushLog(state, 'Zoro falls — revive 30%, patterns reset (not game over)');
      showTeachToast(state, 'warn', 'Stand again. Patterns reset.', 2.4);
      return true;
    }
    state.defeat = true;
    pushLog(state, 'Defeat — retry from Krieg phase 1');
  }
  return true;
}

export function armNextMihawkPattern(state) {
  if (state.stage !== 'mihawk') return { ok: false };
  if (!canStartTelegraph(state)) return { ok: false, reason: 'telegraph-cap' };
  const m = state.mihawk;
  if (m.pattern.phase !== 'idle') return { ok: false, reason: 'busy' };
  if (m.patternsSurvived >= m.patternsRequired) return { ok: false, reason: 'done' };
  const kind = MIHAWK.patternKinds[m.patternIndex % MIHAWK.patternKinds.length];
  const crew = getActiveCrew(state);
  const dx = crew.position.x - m.corePosition.x;
  const dz = crew.position.z - m.corePosition.z;
  m.pattern = {
    kind,
    phase: 'windup',
    timer: MIHAWK.patternWindupSec,
    yaw: Math.atan2(dx, dz),
    origin: { ...m.corePosition },
  };
  pushLog(state, `Mihawk pattern: ${kind} (${m.patternsSurvived + 1}/${m.patternsRequired})`);
  return { ok: true, kind };
}

function completeMihawkPattern(state, survived) {
  const m = state.mihawk;
  m.pattern.phase = 'idle';
  m.pattern.timer = 0;
  if (survived) {
    m.patternsSurvived += 1;
    m.patternIndex += 1;
    pushLog(state, `Pattern survived ${m.patternsSurvived}/${m.patternsRequired}`);
  }
  if (m.patternsSurvived >= m.patternsRequired) {
    m.scarCutsceneArmed = true;
    beginScarCutscene(state);
  }
}

function beginScarCutscene(state) {
  state.stage = 'scar';
  state.mihawk.scarPlayed = true;
  state.ba_mihawk_loss_complete = true;
  pushLog(state, HINTS.scarVow);
  showTeachToast(state, 'ok', HINTS.scarVow, 3.2);
  state._scarTimer = 2.5;
}

export function startKrieg(state) {
  state.stage = 'krieg';
  state.activeCrewId = CREW.jahffy.id;
  state.defeat = false;
  state.victory = false;
  state.krieg = createKriegRuntime();
  pushLog(state, 'Don Krieg — armored bulwark. Blunt shreds armor.');
  showTeachToast(state, 'warn', HINTS.armor, 2.5);
  return { ok: true };
}

export function forceKriegPhase(state, phase) {
  if (state.stage !== 'krieg') startKrieg(state);
  const k = state.krieg;
  if (phase >= 2 && k.phaseIndex < 2) {
    k.phaseIndex = 2;
    k.mh5GasActive = true;
    k.gasSafeWedgeAngle = KRIEG.gasSafeWedgeAngle;
    pushLog(state, 'Phase 2 — MH5 poison gas');
  }
  if (phase >= 3 && k.phaseIndex < 3) {
    k.phaseIndex = 3;
    k.armorIntegrity = 0;
    k.mh5GasActive = false;
    pushLog(state, 'Phase 3 — armor breaks, spear + galleon');
  }
  return { ok: true, phase: k.phaseIndex };
}

export function sanjiKickCanister(state) {
  if (state.stage !== 'krieg') return { ok: false, reason: 'wrong-stage' };
  const k = state.krieg;
  if (!k.mh5GasActive) return { ok: false, reason: 'no-gas' };
  if (k.sanjiKickRemainingSec > 0) return { ok: false, reason: 'already' };
  k.sanjiKickRemainingSec = KRIEG.sanjiKickDurationSec;
  k.gasSafeWedgeAngle = KRIEG.gasSafeWedgeBoosted;
  pushLog(state, HINTS.sanjiKick);
  showTeachToast(state, 'ok', HINTS.sanjiKick, 2.0);
  return { ok: true };
}

export function armGalleonBarrage(state) {
  if (state.stage !== 'krieg') return { ok: false };
  const k = state.krieg;
  if (k.phaseIndex < 3) return { ok: false, reason: 'wrong-phase' };
  if (!canStartTelegraph(state)) return { ok: false, reason: 'telegraph-cap' };
  if (k.barrage.phase !== 'idle') return { ok: false, reason: 'busy' };
  const crew = getActiveCrew(state);
  k.barrage.phase = 'windup';
  k.barrage.timer = 1.2;
  k.barrage.origin = { x: crew.position.x, y: 0, z: crew.position.z };
  k.barrage.radius = KRIEG.galleonRingRadius;
  k.galleonBarrageCooldownSec = KRIEG.galleonBarrageCooldownSec;
  k.galleonBarrageCooldownTurns =
    KRIEG.galleonBarrageCooldownSec / MODE_HANDOFF_SECONDS_PER_TURN;
  pushLog(state, 'Galleon broadside — ring on deck!');
  return { ok: true };
}

export function armSpear(state) {
  if (state.stage !== 'krieg') return { ok: false };
  const k = state.krieg;
  if (k.phaseIndex < 3) return { ok: false };
  if (!canStartTelegraph(state)) return { ok: false, reason: 'telegraph-cap' };
  if (k.spear.phase !== 'idle') return { ok: false };
  const crew = getActiveCrew(state);
  const dx = crew.position.x - k.corePosition.x;
  const dz = crew.position.z - k.corePosition.z;
  k.spear = {
    phase: 'windup',
    timer: KRIEG.spearWindupSec,
    origin: { ...k.corePosition },
    yaw: Math.atan2(dx, dz),
  };
  return { ok: true };
}

/**
 * Attack boss. Mihawk: clamp HP floor 90%. Krieg: armor first.
 */
export function resolveAttack(state, weight = 'light') {
  const crew = getActiveCrew(state);
  if (crew.attackCooldown > 0) return { ok: false, reason: 'cooldown' };
  if (state.victory || state.defeat) return { ok: false, reason: 'ended' };
  if (state.stage === 'scar') return { ok: false, reason: 'cutscene' };

  const boss = getBoss(state);
  const dist = distanceXZ(crew.position, boss.corePosition);
  if (dist > PLAYER.attackReach + 0.9) return { ok: false, reason: 'out-of-range' };

  const mul = weight === 'heavy' ? PLAYER.heavyDamageMul : 1;
  let damage = Math.round(crew.attackDamage * mul);
  crew.attackCooldown =
    weight === 'heavy' ? PLAYER.heavyAttackCooldown : PLAYER.attackCooldown;

  if (state.stage === 'mihawk') {
    const floor = Math.ceil(boss.coreMaxHp * MIHAWK.hpFloorRatio);
    const room = Math.max(0, boss.coreHp - floor);
    const applied = Math.min(damage, room);
    boss.coreHp = Math.max(floor, boss.coreHp - damage);
    if (applied < damage) {
      if (!state.taughtMihawkClamp) {
        state.taughtMihawkClamp = true;
        showTeachToast(state, 'warn', HINTS.firstInvalid, 3.0);
      }
      pushLog(state, `Mihawk HP clamped at ${floor} (90% floor)`);
    }
    state.lastHitFeedback = {
      at: state.timeSec,
      damage: applied,
      clamped: applied < damage,
      position: { ...boss.corePosition },
    };
    state.floatingNumbers.push({
      id: `fn-${state.timeSec}`,
      value: applied,
      immune: applied === 0,
      x: boss.corePosition.x,
      y: 2,
      z: boss.corePosition.z,
      age: 0,
      life: 1,
    });
    return { ok: true, damage: applied, clamped: applied < damage };
  }

  // Krieg
  const k = state.krieg;
  const isBluntOrHeavy =
    crew.damageType === 'blunt' || weight === 'heavy';
  if (k.armorIntegrity > 0) {
    const armorHit = isBluntOrHeavy ? damage * KRIEG.bluntArmorMul : damage;
    k.armorIntegrity = Math.max(0, k.armorIntegrity - armorHit * 0.35);
    damage = Math.round(damage * KRIEG.armorDamageFactor);
    pushLog(
      state,
      `Armor ${k.armorIntegrity.toFixed(0)} — dealt ${damage} (50% while armored)`,
    );
    if (k.armorIntegrity <= 0 && k.phaseIndex >= 3) {
      pushLog(state, 'Armor shattered');
    }
  }
  k.coreHp = Math.max(0, k.coreHp - damage);
  state.lastHitFeedback = {
    at: state.timeSec,
    damage,
    position: { ...k.corePosition },
  };
  state.floatingNumbers.push({
    id: `fn-${state.timeSec}`,
    value: damage,
    immune: false,
    x: k.corePosition.x,
    y: 2,
    z: k.corePosition.z,
    age: 0,
    life: 1,
  });
  checkKriegPhase(state);
  if (k.coreHp <= 0) {
    state.victory = true;
    pushLog(state, 'Victory — Krieg down. Escape after: off.');
  }
  return { ok: true, damage };
}

export function playerBasicAttack(state, weight = 'light') {
  return resolveAttack(state, weight);
}

function checkKriegPhase(state) {
  const k = state.krieg;
  const ratio = k.coreHp / k.coreMaxHp;
  if (k.phaseIndex === 1 && ratio <= KRIEG.phase2HpRatio) {
    forceKriegPhase(state, 2);
  } else if (k.phaseIndex === 2 && ratio <= KRIEG.phase3HpRatio) {
    forceKriegPhase(state, 3);
  }
}

function pointInWedge(px, pz, ox, oz, yaw, halfAngleRad) {
  const dx = px - ox;
  const dz = pz - oz;
  const ang = Math.atan2(dx, dz);
  let d = ang - yaw;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return Math.abs(d) <= halfAngleRad;
}

function tickMihawk(state, dt) {
  const m = state.mihawk;
  if (m.pattern.phase === 'idle') {
    if (m.patternsSurvived < m.patternsRequired && state.timeSec > 0.8) {
      if (
        Math.floor(state.timeSec / 3.2) !== Math.floor((state.timeSec - dt) / 3.2)
      ) {
        armNextMihawkPattern(state);
      }
    }
    return;
  }
  m.pattern.timer -= dt;
  if (m.pattern.timer > 0) return;
  if (m.pattern.phase === 'windup') {
    m.pattern.phase = 'active';
    m.pattern.timer = MIHAWK.patternActiveSec;
    const crew = getActiveCrew(state);
    const hit = evaluateMihawkHit(m.pattern, crew);
    if (hit && crew.position.y < 1.4) {
      hurtPlayer(state, MIHAWK.patternDamage, m.pattern.kind);
      // Taking the hit still counts as surviving the pattern if still up
      if (crew.hp > 0) completeMihawkPattern(state, true);
      else {
        // revive path already reset; don't complete
        m.pattern.phase = 'idle';
      }
    } else {
      // Dodged — still counts
      completeMihawkPattern(state, true);
    }
  } else {
    m.pattern.phase = 'idle';
  }
}

function evaluateMihawkHit(pattern, crew) {
  const o = pattern.origin;
  const dx = crew.position.x - o.x;
  const dz = crew.position.z - o.z;
  const dist = Math.hypot(dx, dz);
  switch (pattern.kind) {
    case 'slash_line': {
      const ex = o.x + Math.sin(pattern.yaw) * 12;
      const ez = o.z + Math.cos(pattern.yaw) * 12;
      return pointNearSegment(crew.position.x, crew.position.z, o.x, o.z, ex, ez, 1.2);
    }
    case 'wide_cone':
      return dist < 9 && pointInWedge(crew.position.x, crew.position.z, o.x, o.z, pattern.yaw, (55 * Math.PI) / 180);
    case 'ring_shockwave':
      return dist > 3.5 && dist < 8.5;
    case 'cross_slash': {
      const a = pointNearSegment(
        crew.position.x,
        crew.position.z,
        o.x - 8,
        o.z,
        o.x + 8,
        o.z,
        1.1,
      );
      const b = pointNearSegment(
        crew.position.x,
        crew.position.z,
        o.x,
        o.z - 8,
        o.x,
        o.z + 8,
        1.1,
      );
      return a || b;
    }
    default: {
      const _exhaustive = pattern.kind;
      void _exhaustive;
      return dist < 4;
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
  return Math.hypot(px - (ax + abx * t), pz - (az + abz * t)) <= radius;
}

function tickKrieg(state, dt) {
  const k = state.krieg;
  if (k.mh5GasActive) {
    k.gasSafeWedgeYaw += ((KRIEG.gasWedgeYawSpeedDeg * Math.PI) / 180) * dt;
    if (k.sanjiKickRemainingSec > 0) {
      k.sanjiKickRemainingSec = Math.max(0, k.sanjiKickRemainingSec - dt);
      if (k.sanjiKickRemainingSec <= 0) {
        k.gasSafeWedgeAngle = KRIEG.gasSafeWedgeAngle;
        pushLog(state, 'Safe wedge returns to 70°');
      }
    }
    const crew = getActiveCrew(state);
    const half = ((k.gasSafeWedgeAngle / 2) * Math.PI) / 180;
    const safe = pointInWedge(
      crew.position.x,
      crew.position.z,
      k.corePosition.x,
      k.corePosition.z,
      k.gasSafeWedgeYaw,
      half,
    );
    if (!safe && state.player.dodgeIframeRemaining <= 0) {
      const dmg = crew.maxHp * KRIEG.gasDpsRatio * dt;
      // accumulate softly
      crew._gasAcc = (crew._gasAcc || 0) + dmg;
      if (crew._gasAcc >= 1) {
        const tick = Math.floor(crew._gasAcc);
        crew._gasAcc -= tick;
        hurtPlayer(state, tick, 'MH5 gas');
      }
    }
  }

  if (k.phaseIndex >= 3) {
    k.galleonBarrageCooldownSec = Math.max(0, k.galleonBarrageCooldownSec - dt);
    k.galleonBarrageCooldownTurns =
      k.galleonBarrageCooldownSec / MODE_HANDOFF_SECONDS_PER_TURN;
    if (k.galleonBarrageCooldownSec <= 0 && k.barrage.phase === 'idle') {
      armGalleonBarrage(state);
    }
    if (k.spear.phase === 'idle' && Math.floor(state.timeSec / 2.6) !== Math.floor((state.timeSec - dt) / 2.6)) {
      armSpear(state);
    }
  }

  // Spear
  if (k.spear.phase !== 'idle') {
    k.spear.timer -= dt;
    if (k.spear.timer <= 0) {
      if (k.spear.phase === 'windup') {
        k.spear.phase = 'active';
        k.spear.timer = KRIEG.spearActiveSec;
        const crew = getActiveCrew(state);
        const o = k.spear.origin;
        const ex = o.x + Math.sin(k.spear.yaw) * 11;
        const ez = o.z + Math.cos(k.spear.yaw) * 11;
        if (
          pointNearSegment(crew.position.x, crew.position.z, o.x, o.z, ex, ez, 1.15) &&
          crew.position.y < 1.4
        ) {
          hurtPlayer(state, KRIEG.spearDamage, 'Spear thrust');
        }
      } else {
        k.spear.phase = 'idle';
      }
    }
  }

  // Barrage
  if (k.barrage.phase !== 'idle') {
    k.barrage.timer -= dt;
    if (k.barrage.timer <= 0) {
      if (k.barrage.phase === 'windup') {
        k.barrage.phase = 'active';
        k.barrage.timer = 0.4;
        const crew = getActiveCrew(state);
        const dist = distanceXZ(crew.position, k.barrage.origin);
        if (dist <= k.barrage.radius && crew.position.y < 1.35) {
          hurtPlayer(state, KRIEG.galleonDamage, 'Galleon barrage');
        }
      } else {
        k.barrage.phase = 'idle';
        k.barrage.origin = null;
      }
    }
  }
}

export function tickEncounter(state, dt, move = { x: 0, z: 0 }) {
  if (state.victory || state.defeat) {
    state.timeSec += dt;
    return;
  }
  state.timeSec += dt;

  if (state.teachToast && state.timeSec >= state.teachToast.until) state.teachToast = null;

  if (state.stage === 'scar') {
    state._scarTimer = (state._scarTimer || 0) - dt;
    if (state._scarTimer <= 0) startKrieg(state);
    return;
  }

  if (state.swapCooldownRemaining > 0) {
    state.swapCooldownRemaining = Math.max(0, state.swapCooldownRemaining - dt);
  }

  const crew = getActiveCrew(state);
  if (crew.attackCooldown > 0) crew.attackCooldown = Math.max(0, crew.attackCooldown - dt);

  if (state.player.dodgeCooldownRemaining > 0) {
    state.player.dodgeCooldownRemaining = Math.max(0, state.player.dodgeCooldownRemaining - dt);
  }
  if (state.player.dodgeIframeRemaining > 0) {
    state.player.dodgeIframeRemaining = Math.max(0, state.player.dodgeIframeRemaining - dt);
    crew.position.x += state.player.dodgeVx * dt;
    crew.position.z += state.player.dodgeVz * dt;
  } else {
    const len = Math.hypot(move.x, move.z);
    if (len > 0.01) {
      crew.position.x += (move.x / len) * PLAYER.moveSpeed * dt;
      crew.position.z += (move.z / len) * PLAYER.moveSpeed * dt;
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

  if (state.stage === 'mihawk') tickMihawk(state, dt);
  else if (state.stage === 'krieg') tickKrieg(state, dt);

  state.floatingNumbers = state.floatingNumbers.filter((n) => {
    n.age += dt;
    n.y += dt * 1.2;
    return n.age < n.life;
  });
  state.sparks = state.sparks.filter((s) => {
    s.age += dt;
    return s.age < s.life;
  });
}

export function retryEncounter(state) {
  if (state.stage === 'krieg' || state.ba_mihawk_loss_complete) {
    const keep = state.ba_mihawk_loss_complete;
    const fresh = createEncounterState();
    Object.assign(state, fresh);
    if (keep) {
      state.ba_mihawk_loss_complete = true;
      startKrieg(state);
      pushLog(state, 'Retry Krieg from phase 1');
    } else {
      pushLog(state, 'Retry Mihawk from start');
    }
    return state;
  }
  const fresh = createEncounterState();
  Object.assign(state, fresh);
  pushLog(state, 'Retry Mihawk — patterns reset');
  return state;
}

export function skipToKrieg(state) {
  state.ba_mihawk_loss_complete = true;
  state.mihawk.patternsSurvived = MIHAWK.patternsRequired;
  state.mihawk.scarCutsceneArmed = true;
  return startKrieg(state);
}

// ---------------------------------------------------------------------------
// Handoff — deep-copy MihawkScriptedLossRuntime / KriegArmadaRuntime
// ---------------------------------------------------------------------------

export function serializeOwToTb(runtime) {
  const r = deepClone(runtime);
  if (r.kind === 'krieg_armada') {
    r.galleonBarrageCooldownTurns =
      r.galleonBarrageCooldownSec / MODE_HANDOFF_SECONDS_PER_TURN;
    if (r.corePosition) r.coreGridCell = worldToGrid(r.corePosition);
  }
  if (r.kind === 'scripted_loss' && r.corePosition) {
    r.coreGridCell = worldToGrid(r.corePosition);
  }
  r._expression = 'tb';
  return r;
}

export function serializeTbToOw(runtime) {
  const r = deepClone(runtime);
  if (r.kind === 'krieg_armada') {
    r.galleonBarrageCooldownSec =
      r.galleonBarrageCooldownTurns * MODE_HANDOFF_SECONDS_PER_TURN;
  }
  if (
    (!r.corePosition || !Number.isFinite(r.corePosition.x)) &&
    r.coreGridCell
  ) {
    r.corePosition = gridToWorld(r.coreGridCell);
  }
  r._expression = 'ow';
  return r;
}

export function worldToGrid(position) {
  const x = position.x;
  const z = position.z;
  return { x: Math.round(x / 2), y: Math.round(z / 2) };
}

export function gridToWorld(cell, y = 0) {
  return { x: cell.x * 2, y, z: cell.y * 2 };
}

export function roundTripOwTbOw(runtime) {
  const tb = serializeOwToTb(runtime);
  const ow2 = serializeTbToOw(tb);
  return { tb, ow2 };
}

export function canonicalRuntimeSnapshot(r) {
  if (r.kind === 'scripted_loss') {
    return {
      kind: r.kind,
      patternsSurvived: r.patternsSurvived,
      patternsRequired: r.patternsRequired,
      zoroHpFloor: r.zoroHpFloor,
      scarCutsceneArmed: r.scarCutsceneArmed,
      suppressBossKillReward: r.suppressBossKillReward,
      coreHp: r.coreHp,
      coreMaxHp: r.coreMaxHp,
      corePosition: { ...r.corePosition },
      allowFlee: r.allowFlee,
      patternIndex: r.patternIndex,
    };
  }
  return {
    kind: r.kind,
    armorIntegrity: r.armorIntegrity,
    mh5GasActive: r.mh5GasActive,
    gasSafeWedgeAngle: r.gasSafeWedgeAngle,
    gasSafeWedgeYaw: r.gasSafeWedgeYaw,
    galleonBarrageCooldownSec: r.galleonBarrageCooldownSec,
    // Turns are a TB view derived from seconds (authority).
    galleonBarrageCooldownTurns:
      r.galleonBarrageCooldownSec / MODE_HANDOFF_SECONDS_PER_TURN,
    ginMercyTriggered: r.ginMercyTriggered,
    coreHp: r.coreHp,
    coreMaxHp: r.coreMaxHp,
    corePosition: { ...r.corePosition },
    allowFlee: r.allowFlee,
    phaseIndex: r.phaseIndex,
    sanjiKickRemainingSec: r.sanjiKickRemainingSec,
  };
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
    if (ka.length !== kb.length || ka.some((k, i) => k !== kb[i])) return false;
    return ka.every((k) => deepEqualValue(a[k], b[k], eps));
  }
  return false;
}

export function deepEqualRuntime(a, b, eps = 1e-9) {
  return deepEqualValue(canonicalRuntimeSnapshot(a), canonicalRuntimeSnapshot(b), eps);
}

export function fakeOwTbRoundTrip(state) {
  const live = state.stage === 'krieg' ? state.krieg : state.mihawk;
  const before = canonicalRuntimeSnapshot(live);
  const { tb, ow2 } = roundTripOwTbOw(live);
  Object.assign(live, ow2);
  // Keep nested objects assigned
  const after = canonicalRuntimeSnapshot(live);
  const equal = deepEqualValue(before, after, 1e-9);
  state.lastRoundTrip = {
    at: state.timeSec,
    equal,
    secondsPerTurn: MODE_HANDOFF_SECONDS_PER_TURN,
    kind: live.kind,
    before,
    after,
    tbExpression: canonicalRuntimeSnapshot(tb),
  };
  pushLog(
    state,
    equal
      ? `OW↔TB OK (${live.kind}, 4.0s/turn)`
      : `OW↔TB DRIFT (${live.kind})`,
  );
  return state.lastRoundTrip;
}

export function getDebugDump(state) {
  return {
    timeSec: state.timeSec,
    stage: state.stage,
    activeCrewId: state.activeCrewId,
    ba_mihawk_loss_complete: state.ba_mihawk_loss_complete,
    lastRoundTrip: state.lastRoundTrip
      ? { equal: state.lastRoundTrip.equal, kind: state.lastRoundTrip.kind }
      : null,
    mihawk: canonicalRuntimeSnapshot(state.mihawk),
    krieg: canonicalRuntimeSnapshot(state.krieg),
  };
}

export function mapInputAction(action, device) {
  const table = {
    tagIn: { keyboard: 'KeyK', gamepad: 'R1', touch: 'btn-tag-in' },
    attack: { keyboard: 'KeyJ', gamepad: 'Square', touch: 'btn-attack' },
    jump: { keyboard: 'Space', gamepad: 'Cross', touch: 'btn-jump' },
    dodge: { keyboard: 'Shift', gamepad: 'Circle', touch: 'btn-dodge' },
    sanjiKick: { keyboard: 'KeyN', gamepad: 'L1', touch: 'btn-kick' },
    roundTrip: { keyboard: 'KeyT', gamepad: 'Create', touch: 'btn-rt' },
  };
  const row = table[action];
  if (!row) return null;
  return { action, device, binding: row[device] || null };
}

export function inputParityComplete() {
  const actions = ['tagIn', 'attack', 'jump', 'dodge', 'sanjiKick'];
  for (const a of actions) {
    for (const d of ['keyboard', 'gamepad', 'touch']) {
      if (!mapInputAction(a, d)?.binding) return { ok: false, action: a, device: d };
    }
  }
  return { ok: true };
}
