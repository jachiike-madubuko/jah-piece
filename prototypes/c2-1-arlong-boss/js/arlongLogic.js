/**
 * Pure ArlongFishmanRuntime + combat + OW↔TB handoff + duel prompts.
 */

import {
  ARLONG,
  SWAP,
  ARENA,
  PLAYER,
  CREW,
  DUEL_PROMPTS,
  MODE_HANDOFF_SECONDS_PER_TURN,
  MAX_CONCURRENT_TELEGRAPHS,
  HINTS,
} from './arlongSpec.js';

export {
  ARLONG,
  SWAP,
  ARENA,
  PLAYER,
  CREW,
  DUEL_PROMPTS,
  MODE_HANDOFF_SECONDS_PER_TURN,
  MAX_CONCURRENT_TELEGRAPHS,
  HINTS,
};

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}
function deepClone(o) {
  return JSON.parse(JSON.stringify(o));
}
function distanceXZ(a, b) {
  return Math.hypot(a.x - b.x, a.z - b.z);
}
export { clamp, deepClone, distanceXZ };

export function createArlongRuntime() {
  return {
    kind: 'fishman_park',
    waterHazardDepth: 0,
    kiribachiHeat: 0,
    noseSwordUnbreakable: true,
    namiAssistBoundPartIds: [],
    namiAssistRemainingSec: 0,
    namiAssistRemainingTurns: 0,
    villageMasteryNoAllyKo: true,
    coreHp: ARLONG.coreMaxHp,
    coreMaxHp: ARLONG.coreMaxHp,
    corePosition: { x: 0, y: 0, z: -4 },
    allowFlee: false,
    phaseIndex: 1,
    namiAssistCooldownSec: ARLONG.namiAssistIntervalSec,
    attack: { kind: null, phase: 'idle', timer: 0, origin: null, yaw: 0 },
    chartPins: [], // { id, position }
  };
}

export function createEncounterState() {
  const crew = {};
  for (const id of Object.keys(CREW)) {
    crew[id] = {
      ...CREW[id],
      hp: PLAYER.maxHp,
      maxHp: PLAYER.maxHp,
      position: {
        x: (Object.keys(CREW).indexOf(id) - 2) * 1.6,
        y: 0,
        z: 6.5,
      },
      attackCooldown: 0,
      present: true,
      ko: false,
    };
  }
  return {
    timeSec: 0,
    mode: 'ow',
    allowFlee: false,
    arlong: createArlongRuntime(),
    activeCrewId: CREW.jahffy.id,
    crew,
    swapCooldownRemaining: 0,
    duelPromptIndex: 0,
    duelPrompt: DUEL_PROMPTS[0],
    showDuelPrompt: true,
    lastHitFeedback: null,
    floatingNumbers: [],
    sparks: [],
    log: [],
    victory: false,
    defeat: false,
    lockOn: true,
    debugPanelOpen: true,
    teachToast: null,
    taughtNose: false,
    controllerToast: null,
    promptDevice: 'keyboard',
    padLive: null,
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

export function cycleDuelPrompt(state) {
  state.duelPromptIndex = (state.duelPromptIndex + 1) % DUEL_PROMPTS.length;
  state.duelPrompt = DUEL_PROMPTS[state.duelPromptIndex];
  state.showDuelPrompt = true;
  pushLog(state, `Duel prompt: ${state.duelPrompt.label}`);
  return state.duelPrompt;
}

export function countActiveTelegraphs(a) {
  return a.attack.phase === 'windup' || a.attack.phase === 'active' ? 1 : 0;
}

export function canStartTelegraph(a) {
  return countActiveTelegraphs(a) < MAX_CONCURRENT_TELEGRAPHS;
}

export function attemptTagInSwap(state) {
  if (state.victory || state.defeat) return { ok: false, reason: 'ended' };
  if (state.swapCooldownRemaining > 0) {
    return { ok: false, reason: 'cooldown', remaining: state.swapCooldownRemaining };
  }
  const order = Object.keys(CREW).filter((id) => state.crew[id].present && !state.crew[id].ko);
  if (order.length < 2) return { ok: false, reason: 'alone' };
  const idx = order.indexOf(state.activeCrewId);
  const to = order[(idx + 1) % order.length];
  const outgoing = state.crew[state.activeCrewId];
  const incoming = state.crew[to];
  incoming.position = { x: outgoing.position.x, y: 0, z: outgoing.position.z };
  state.activeCrewId = to;
  state.swapCooldownRemaining = SWAP.globalCooldownSeconds;
  const advice =
    state.duelPrompt?.suggested === to
      ? ` (matches prompt: ${state.duelPrompt.label})`
      : '';
  pushLog(state, `Tag-in: ${incoming.name}${advice}`);
  return { ok: true, to };
}

export function selectCrew(state, crewId) {
  if (!state.crew[crewId] || state.crew[crewId].ko) return { ok: false, reason: 'unavailable' };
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
  if (len < 0.05) {
    const crew = getActiveCrew(state);
    dx = crew.position.x - state.arlong.corePosition.x;
    dz = crew.position.z - state.arlong.corePosition.z;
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
  if (state.player.dodgeIframeRemaining > 0) return false;
  const crew = getActiveCrew(state);
  crew.hp = Math.max(0, crew.hp - amount);
  pushLog(state, `${source} hits ${crew.name} for ${amount}`);
  if (crew.hp <= 0) {
    crew.ko = true;
    state.arlong.villageMasteryNoAllyKo = false;
    const next = Object.keys(CREW).find(
      (id) => state.crew[id].present && !state.crew[id].ko,
    );
    if (!next) {
      state.defeat = true;
      pushLog(state, 'Defeat — retry from phase 1');
    } else {
      state.activeCrewId = next;
      pushLog(state, `${crew.name} KO — swap to ${state.crew[next].name}`);
    }
  }
  return true;
}

export function enterPhase(state, phase) {
  const a = state.arlong;
  if (phase >= 2 && a.phaseIndex < 2) {
    a.phaseIndex = 2;
    a.waterHazardDepth = 0.35;
    pushLog(state, 'Phase 2 — Kiribachi + pool floor');
    showTeachToast(state, 'warn', HINTS.water, 2.2);
  }
  if (phase >= 3 && a.phaseIndex < 3) {
    a.phaseIndex = 3;
    a.waterHazardDepth = 0.85;
    a.namiAssistCooldownSec = 1;
    pushLog(state, 'Phase 3 — berserk; Nami chart pins');
  }
  return { ok: true, phase: a.phaseIndex };
}

export function forcePhase2(state) {
  return enterPhase(state, 2);
}
export function forcePhase3(state) {
  enterPhase(state, 2);
  return enterPhase(state, 3);
}

export function checkPhase(state) {
  const a = state.arlong;
  const ratio = a.coreHp / a.coreMaxHp;
  if (a.phaseIndex === 1 && ratio <= ARLONG.phase2HpRatio) enterPhase(state, 2);
  else if (a.phaseIndex === 2 && ratio <= ARLONG.phase3HpRatio) enterPhase(state, 3);
}

export function armAttack(state, kind) {
  const a = state.arlong;
  if (!canStartTelegraph(a)) return { ok: false, reason: 'telegraph-cap' };
  if (a.attack.phase !== 'idle') return { ok: false, reason: 'busy' };
  const crew = getActiveCrew(state);
  const dx = crew.position.x - a.corePosition.x;
  const dz = crew.position.z - a.corePosition.z;
  let windup = ARLONG.grabWindupSec;
  if (kind === 'nose') windup = ARLONG.noseThrustWindupSec;
  if (kind === 'kiribachi') windup = ARLONG.kiribachiWindupSec;
  a.attack = {
    kind,
    phase: 'windup',
    timer: windup,
    origin: { ...a.corePosition },
    yaw: Math.atan2(dx, dz),
  };
  if (kind === 'kiribachi' || kind === 'nose') {
    a.kiribachiHeat = Math.min(100, a.kiribachiHeat + 12);
  }
  pushLog(state, `Arlong: ${kind} telegraph`);
  return { ok: true };
}

export function forceNamiAssist(state) {
  return triggerNamiAssist(state, true);
}

function triggerNamiAssist(state, forced = false) {
  const a = state.arlong;
  if (a.phaseIndex < 3) return { ok: false, reason: 'wrong-phase' };
  if (!forced && a.namiAssistCooldownSec > 0) return { ok: false, reason: 'cooldown' };
  a.namiAssistRemainingSec = ARLONG.namiAssistDurationSec;
  a.namiAssistRemainingTurns =
    ARLONG.namiAssistDurationSec / MODE_HANDOFF_SECONDS_PER_TURN;
  a.namiAssistCooldownSec = ARLONG.namiAssistIntervalSec;
  a.chartPins = [
    {
      id: 'pin-a',
      position: {
        x: a.corePosition.x + 2.5,
        y: 0,
        z: a.corePosition.z,
      },
    },
    {
      id: 'pin-b',
      position: {
        x: a.corePosition.x - 2.5,
        y: 0,
        z: a.corePosition.z + 1.5,
      },
    },
  ];
  a.namiAssistBoundPartIds = a.chartPins.map((p) => p.id);
  // Soft-lock Arlong near pins
  pushLog(state, HINTS.namiPin);
  showTeachToast(state, 'ok', HINTS.namiPin, 2.0);
  return { ok: true };
}

export function resolveAttack(state, target = 'body', weight = 'light') {
  const crew = getActiveCrew(state);
  if (crew.attackCooldown > 0) return { ok: false, reason: 'cooldown' };
  if (state.victory || state.defeat) return { ok: false, reason: 'ended' };
  const a = state.arlong;
  const dist = distanceXZ(crew.position, a.corePosition);
  if (dist > PLAYER.attackReach + 1.0) return { ok: false, reason: 'out-of-range' };

  if (target === 'nose') {
    crew.attackCooldown = PLAYER.attackCooldown;
    if (!state.taughtNose) {
      state.taughtNose = true;
      showTeachToast(state, 'warn', HINTS.firstInvalid, 3.0);
    }
    state.lastHitFeedback = {
      at: state.timeSec,
      damage: 0,
      immune: true,
      hint: HINTS.noseUnbreakable,
      position: { ...a.corePosition },
    };
    state.floatingNumbers.push({
      id: `fn-${state.timeSec}`,
      value: 0,
      immune: true,
      x: a.corePosition.x,
      y: 2.2,
      z: a.corePosition.z,
      age: 0,
      life: 1,
    });
    pushLog(state, HINTS.noseUnbreakable);
    return { ok: true, damage: 0, immune: true, nose: true };
  }

  let damage = Math.round(
    crew.attackDamage * (weight === 'heavy' ? PLAYER.heavyDamageMul : 1),
  );
  if (state.duelPrompt?.suggested === crew.id) {
    damage = Math.round(damage * ARLONG.suggestedDamageBonus);
  }
  if (a.namiAssistRemainingSec > 0) {
    damage = Math.round(damage * ARLONG.namiExposeDamageMul);
  }
  crew.attackCooldown =
    weight === 'heavy' ? PLAYER.heavyAttackCooldown : PLAYER.attackCooldown;
  a.coreHp = Math.max(0, a.coreHp - damage);
  state.lastHitFeedback = {
    at: state.timeSec,
    damage,
    position: { ...a.corePosition },
  };
  state.floatingNumbers.push({
    id: `fn-${state.timeSec}`,
    value: damage,
    immune: false,
    x: a.corePosition.x,
    y: 2,
    z: a.corePosition.z,
    age: 0,
    life: 1,
  });
  pushLog(state, `${crew.name}: ${damage} → Arlong (${a.coreHp}/${a.coreMaxHp})`);
  checkPhase(state);
  if (a.coreHp <= 0) {
    state.victory = true;
    pushLog(
      state,
      `Victory — Arlong down${a.villageMasteryNoAllyKo ? ' (mastery: no ally KO)' : ''}`,
    );
  }
  return { ok: true, damage };
}

export function playerBasicAttack(state, weight = 'light') {
  // Prefer body; nose attempt if holding Shift+J is separate — default body.
  return resolveAttack(state, 'body', weight);
}

export function tryNoseAttack(state) {
  return resolveAttack(state, 'nose', 'light');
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

function tickAttack(state, dt) {
  const a = state.arlong;
  if (a.attack.phase === 'idle') return;
  a.attack.timer -= dt;
  if (a.attack.timer > 0) return;
  if (a.attack.phase === 'windup') {
    a.attack.phase = 'active';
    a.attack.timer =
      a.attack.kind === 'nose'
        ? ARLONG.noseThrustActiveSec
        : a.attack.kind === 'kiribachi'
          ? ARLONG.kiribachiActiveSec
          : 0.35;
    const crew = getActiveCrew(state);
    const o = a.attack.origin;
    let hit = false;
    if (a.attack.kind === 'nose') {
      const ex = o.x + Math.sin(a.attack.yaw) * 10;
      const ez = o.z + Math.cos(a.attack.yaw) * 10;
      hit = pointNearSegment(crew.position.x, crew.position.z, o.x, o.z, ex, ez, 1.1);
    } else if (a.attack.kind === 'kiribachi') {
      const dx = crew.position.x - o.x;
      const dz = crew.position.z - o.z;
      const dist = Math.hypot(dx, dz);
      let dAng = Math.atan2(dx, dz) - a.attack.yaw;
      while (dAng > Math.PI) dAng -= Math.PI * 2;
      while (dAng < -Math.PI) dAng += Math.PI * 2;
      hit = dist < 8 && Math.abs(dAng) < (40 * Math.PI) / 180;
    } else {
      hit = distanceXZ(crew.position, o) < 3.2;
    }
    if (hit && crew.position.y < 1.45) {
      const dmg =
        a.attack.kind === 'nose'
          ? ARLONG.noseThrustDamage
          : a.attack.kind === 'kiribachi'
            ? ARLONG.kiribachiDamage
            : ARLONG.grabDamage;
      hurtPlayer(state, dmg, a.attack.kind);
    }
  } else {
    a.attack.phase = 'idle';
    a.attack.kind = null;
  }
}

export function tickEncounter(state, dt, move = { x: 0, z: 0 }) {
  if (state.victory || state.defeat) {
    state.timeSec += dt;
    return;
  }
  state.timeSec += dt;
  if (state.teachToast && state.timeSec >= state.teachToast.until) state.teachToast = null;
  if (state.swapCooldownRemaining > 0) {
    state.swapCooldownRemaining = Math.max(0, state.swapCooldownRemaining - dt);
  }

  const a = state.arlong;
  const crew = getActiveCrew(state);
  if (crew.attackCooldown > 0) crew.attackCooldown = Math.max(0, crew.attackCooldown - dt);

  if (state.player.dodgeCooldownRemaining > 0) {
    state.player.dodgeCooldownRemaining = Math.max(0, state.player.dodgeCooldownRemaining - dt);
  }

  let speed = PLAYER.moveSpeed;
  if (a.phaseIndex >= 2 && a.waterHazardDepth > 0 && state.player.y < 0.4) {
    speed *= ARLONG.waterSlowFactor;
  }

  if (state.player.dodgeIframeRemaining > 0) {
    state.player.dodgeIframeRemaining = Math.max(0, state.player.dodgeIframeRemaining - dt);
    crew.position.x += state.player.dodgeVx * dt;
    crew.position.z += state.player.dodgeVz * dt;
  } else {
    const len = Math.hypot(move.x, move.z);
    if (len > 0.01) {
      crew.position.x += (move.x / len) * speed * dt;
      crew.position.z += (move.z / len) * speed * dt;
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

  // Deep water DoT
  if (a.phaseIndex >= 2 && a.waterHazardDepth > 0.5 && state.player.y < 0.25) {
    crew._waterAcc = (crew._waterAcc || 0) + crew.maxHp * ARLONG.waterDpsRatio * dt;
    if (crew._waterAcc >= 1) {
      const tick = Math.floor(crew._waterAcc);
      crew._waterAcc -= tick;
      hurtPlayer(state, tick, 'Deep water');
    }
  }
  if (a.phaseIndex >= 2) {
    a.waterHazardDepth = Math.min(1, a.waterHazardDepth + dt * 0.02);
  }

  // AI
  if (a.attack.phase === 'idle' && state.timeSec > 1) {
    const interval = a.phaseIndex === 1 ? 2.8 : a.phaseIndex === 2 ? 2.2 : 1.8;
    if (Math.floor(state.timeSec / interval) !== Math.floor((state.timeSec - dt) / interval)) {
      if (a.phaseIndex === 1) armAttack(state, 'grab');
      else if (a.phaseIndex === 2) {
        armAttack(state, Math.random() < 0.45 ? 'nose' : 'kiribachi');
      } else armAttack(state, Math.random() < 0.5 ? 'nose' : 'kiribachi');
    }
  }

  // Nami assist
  if (a.phaseIndex >= 3) {
    if (a.namiAssistRemainingSec > 0) {
      a.namiAssistRemainingSec = Math.max(0, a.namiAssistRemainingSec - dt);
      a.namiAssistRemainingTurns =
        a.namiAssistRemainingSec / MODE_HANDOFF_SECONDS_PER_TURN;
      if (a.namiAssistRemainingSec <= 0) {
        a.chartPins = [];
        a.namiAssistBoundPartIds = [];
        pushLog(state, 'Chart pin expired');
      } else {
        // Keep Arlong near first pin
        const pin = a.chartPins[0];
        if (pin) {
          a.corePosition.x += (pin.position.x - a.corePosition.x) * Math.min(1, 2 * dt);
          a.corePosition.z += (pin.position.z - a.corePosition.z) * Math.min(1, 2 * dt);
        }
      }
    } else {
      a.namiAssistCooldownSec = Math.max(0, a.namiAssistCooldownSec - dt);
      if (a.namiAssistCooldownSec <= 0) triggerNamiAssist(state);
    }
  }

  tickAttack(state, dt);
  state.floatingNumbers = state.floatingNumbers.filter((n) => {
    n.age += dt;
    n.y += dt * 1.2;
    return n.age < n.life;
  });
}

export function retryEncounter(state) {
  const fresh = createEncounterState();
  Object.assign(state, fresh);
  pushLog(state, 'Retry — Arlong from phase 1');
  return state;
}

export function worldToGrid(position) {
  return { x: Math.round(position.x / 2), y: Math.round(position.z / 2) };
}
export function gridToWorld(cell, y = 0) {
  return { x: cell.x * 2, y, z: cell.y * 2 };
}

export function serializeOwToTb(runtime) {
  const r = deepClone(runtime);
  r.namiAssistRemainingTurns =
    r.namiAssistRemainingSec / MODE_HANDOFF_SECONDS_PER_TURN;
  if (r.corePosition) r.coreGridCell = worldToGrid(r.corePosition);
  for (const pin of r.chartPins || []) {
    pin.gridCell = worldToGrid(pin.position);
  }
  r._expression = 'tb';
  return r;
}

export function serializeTbToOw(runtime) {
  const r = deepClone(runtime);
  r.namiAssistRemainingSec =
    r.namiAssistRemainingTurns * MODE_HANDOFF_SECONDS_PER_TURN;
  if ((!r.corePosition || !Number.isFinite(r.corePosition.x)) && r.coreGridCell) {
    r.corePosition = gridToWorld(r.coreGridCell);
  }
  for (const pin of r.chartPins || []) {
    if ((!pin.position || !Number.isFinite(pin.position.x)) && pin.gridCell) {
      pin.position = gridToWorld(pin.gridCell);
    }
  }
  r._expression = 'ow';
  return r;
}

export function roundTripOwTbOw(runtime) {
  const tb = serializeOwToTb(runtime);
  return { tb, ow2: serializeTbToOw(tb) };
}

export function canonicalArlongSnapshot(r) {
  return {
    kind: r.kind,
    waterHazardDepth: r.waterHazardDepth,
    kiribachiHeat: r.kiribachiHeat,
    noseSwordUnbreakable: r.noseSwordUnbreakable,
    namiAssistBoundPartIds: [...(r.namiAssistBoundPartIds || [])],
    namiAssistRemainingSec: r.namiAssistRemainingSec,
    namiAssistRemainingTurns:
      r.namiAssistRemainingSec / MODE_HANDOFF_SECONDS_PER_TURN,
    villageMasteryNoAllyKo: r.villageMasteryNoAllyKo,
    coreHp: r.coreHp,
    coreMaxHp: r.coreMaxHp,
    corePosition: { ...r.corePosition },
    allowFlee: r.allowFlee,
    phaseIndex: r.phaseIndex,
    chartPins: (r.chartPins || []).map((p) => ({
      id: p.id,
      position: { ...p.position },
    })),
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

export function deepEqualArlong(a, b, eps = 1e-9) {
  return deepEqualValue(canonicalArlongSnapshot(a), canonicalArlongSnapshot(b), eps);
}

export function fakeOwTbRoundTrip(state) {
  const before = canonicalArlongSnapshot(state.arlong);
  const { tb, ow2 } = roundTripOwTbOw(state.arlong);
  Object.keys(ow2).forEach((k) => {
    state.arlong[k] = ow2[k];
  });
  const after = canonicalArlongSnapshot(state.arlong);
  const equal = deepEqualValue(before, after, 1e-9);
  state.lastRoundTrip = {
    at: state.timeSec,
    equal,
    secondsPerTurn: MODE_HANDOFF_SECONDS_PER_TURN,
    before,
    after,
    tbExpression: canonicalArlongSnapshot(tb),
  };
  pushLog(state, equal ? 'OW↔TB OK (fishman_park, 4.0s/turn)' : 'OW↔TB DRIFT');
  return state.lastRoundTrip;
}

export function getDebugDump(state) {
  return {
    timeSec: state.timeSec,
    activeCrewId: state.activeCrewId,
    duelPrompt: state.duelPrompt,
    lastRoundTrip: state.lastRoundTrip
      ? { equal: state.lastRoundTrip.equal }
      : null,
    arlong: canonicalArlongSnapshot(state.arlong),
  };
}

export function mapInputAction(action, device) {
  const table = {
    tagIn: { keyboard: 'KeyK', gamepad: 'R1', touch: 'btn-tag-in' },
    attack: { keyboard: 'KeyJ', gamepad: 'Square', touch: 'btn-attack' },
    jump: { keyboard: 'Space', gamepad: 'Cross', touch: 'btn-jump' },
    dodge: { keyboard: 'Shift', gamepad: 'Circle', touch: 'btn-dodge' },
    namiAssist: { keyboard: 'KeyN', gamepad: 'L1', touch: 'btn-nami' },
    roundTrip: { keyboard: 'KeyT', gamepad: 'Create', touch: 'btn-rt' },
  };
  const row = table[action];
  if (!row) return null;
  return { action, device, binding: row[device] || null };
}

export function inputParityComplete() {
  for (const a of ['tagIn', 'attack', 'jump', 'dodge', 'namiAssist']) {
    for (const d of ['keyboard', 'gamepad', 'touch']) {
      if (!mapInputAction(a, d)?.binding) return { ok: false, action: a, device: d };
    }
  }
  return { ok: true };
}
