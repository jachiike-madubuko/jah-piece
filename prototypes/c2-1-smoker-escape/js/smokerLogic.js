/**
 * SmokerLogiaEscapeRuntime + Reverse Mountain gate evaluation + OW↔TB handoff.
 */

import {
  SMOKER,
  GATE,
  SWAP,
  ARENA,
  PLAYER,
  CREW,
  CHECKPOINTS,
  MERRY,
  MODE_HANDOFF_SECONDS_PER_TURN,
  MAX_CONCURRENT_TELEGRAPHS,
  HINTS,
} from './smokerSpec.js';

export {
  SMOKER,
  GATE,
  SWAP,
  ARENA,
  PLAYER,
  CREW,
  CHECKPOINTS,
  MERRY,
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

export function createSmokerRuntime() {
  return {
    kind: 'smoker_escape',
    smokeFormActive: true,
    seastoneStunRemainingSec: 0,
    seastoneStunRemainingTurns: 0,
    extractProgress: 0,
    killDisabled: true,
    dragonWindArmed: false,
    coreHp: SMOKER.coreMaxHp,
    coreMaxHp: SMOKER.coreMaxHp,
    corePosition: { x: -4, y: 0, z: 8 },
    allowFlee: true, // reframed as success path
    chase: { phase: 'idle', timer: 0, origin: null },
    lastCheckpointIndex: 0,
  };
}

export function createGateState(overrides = {}) {
  return {
    storyComplete: overrides.storyComplete ?? false,
    vesselKind: overrides.vesselKind ?? 'going_merry',
    upgradesInstalled: overrides.upgradesInstalled ?? [
      'upg-reinforced-hull',
      'upg-storm-sails',
    ],
    averageCrewLevel: overrides.averageCrewLevel ?? 12,
    open: false,
    lastResult: null,
  };
}

export function evaluateRouteGate(gate) {
  const storyOk = !!gate.storyComplete;
  const shipOk =
    gate.vesselKind === GATE.vesselKind &&
    GATE.requiredUpgrades.every((u) => (gate.upgradesInstalled || []).includes(u));
  const levelOk = (gate.averageCrewLevel || 0) >= GATE.minCrewLevel;

  const checks = {
    story: {
      ok: storyOk,
      hard: true,
      label: 'East Blue finale',
      detail: storyOk ? 'Loguetown complete' : 'Story incomplete (rm_story_gate_satisfied)',
    },
    ship: {
      ok: shipOk,
      hard: true,
      label: 'Going Merry with reinforced hull and storm sails',
      detail: shipOk
        ? 'Merry ready'
        : 'The Going Merry needs an Iron-Ribbed Hull and Suncrest Storm Sails.',
    },
    level: {
      ok: levelOk,
      hard: false,
      label: 'Crew strength (level 12+)',
      detail: levelOk
        ? `Avg level ${gate.averageCrewLevel}`
        : `Avg level ${gate.averageCrewLevel} < 12 — extreme currents if you climb`,
    },
  };

  let outcome;
  let buttons;
  let message;
  if (!storyOk || !shipOk) {
    outcome = 'blocked';
    message = !shipOk ? checks.ship.detail : checks.story.detail;
    buttons = [{ id: 'turn_back', label: 'Turn back' }];
  } else if (!levelOk) {
    outcome = 'soft_warn';
    message = 'The current is far beyond your crew\'s strength. Go anyway?';
    buttons = [
      { id: 'turn_back', label: 'Turn back' },
      { id: 'climb_anyway', label: 'Climb anyway' },
    ];
  } else {
    outcome = 'pass';
    message = 'The Grand Line awaits.';
    buttons = [
      { id: 'turn_back', label: 'Turn back' },
      { id: 'coming_soon', label: 'Coming soon', disabled: true },
    ];
  }
  return { checks, outcome, message, buttons, title: GATE.title };
}

export function createEncounterState(opts = {}) {
  const crew = {};
  for (const id of Object.keys(CREW)) {
    crew[id] = {
      ...CREW[id],
      hp: PLAYER.maxHp,
      maxHp: PLAYER.maxHp,
      position: { x: (Object.keys(CREW).indexOf(id) - 2) * 1.4, y: 0, z: 10 },
      attackCooldown: 0,
      present: true,
      ko: false,
    };
  }
  return {
    timeSec: 0,
    mode: 'ow',
    allowFlee: true,
    smoker: createSmokerRuntime(),
    gate: createGateState(opts.gate),
    escapeTimerRemaining: SMOKER.escapeTimerSec,
    checkpointsReached: 0,
    escaped: false,
    escapeViaDragonWind: false,
    activeCrewId: CREW.jahffy.id,
    crew,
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
    taughtSmoke: false,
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

export function attemptTagInSwap(state) {
  if (state.escaped || state.victory) return { ok: false, reason: 'ended' };
  if (state.swapCooldownRemaining > 0) return { ok: false, reason: 'cooldown' };
  const order = Object.keys(CREW).filter((id) => !state.crew[id].ko);
  if (order.length < 2) return { ok: false, reason: 'alone' };
  const idx = order.indexOf(state.activeCrewId);
  const to = order[(idx + 1) % order.length];
  const outgoing = state.crew[state.activeCrewId];
  state.crew[to].position = { ...outgoing.position, y: 0 };
  state.activeCrewId = to;
  state.swapCooldownRemaining = SWAP.globalCooldownSeconds;
  pushLog(state, `Tag-in: ${state.crew[to].name}`);
  return { ok: true, to };
}

export function selectCrew(state, crewId) {
  if (state.crew[crewId]?.ko) return { ok: false };
  if (state.swapCooldownRemaining > 0) return { ok: false, reason: 'cooldown' };
  if (state.activeCrewId === crewId) return { ok: false };
  state.crew[crewId].position = { ...state.crew[state.activeCrewId].position, y: 0 };
  state.activeCrewId = crewId;
  state.swapCooldownRemaining = SWAP.globalCooldownSeconds;
  return { ok: true };
}

export function tryJump(state) {
  if (!state.player.grounded) return { ok: false };
  state.player.grounded = false;
  state.player.vy = PLAYER.jumpImpulse;
  return { ok: true };
}

export function tryDodge(state, move = { x: 0, z: 0 }) {
  if (state.player.dodgeCooldownRemaining > 0) return { ok: false };
  let dx = move.x;
  let dz = move.z;
  const len = Math.hypot(dx, dz);
  if (len < 0.05) {
    dx = 0;
    dz = -1;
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

export function countActiveTelegraphs(s) {
  return s.chase.phase === 'windup' || s.chase.phase === 'active' ? 1 : 0;
}

export function canStartTelegraph(s) {
  return countActiveTelegraphs(s) < MAX_CONCURRENT_TELEGRAPHS;
}

function hurtPlayer(state, amount, source) {
  if (state.player.dodgeIframeRemaining > 0) return false;
  const crew = getActiveCrew(state);
  crew.hp = Math.max(0, crew.hp - amount);
  pushLog(state, `${source} hits ${crew.name} for ${amount}`);
  if (crew.hp <= 0) {
    crew.ko = true;
    const next = Object.keys(CREW).find((id) => !state.crew[id].ko);
    if (!next) {
      // Whole squad down → restart from last checkpoint (not game over)
      restartFromCheckpoint(state);
    } else {
      state.activeCrewId = next;
      pushLog(state, `${crew.name} KO — ${state.crew[next].name} takes over`);
    }
  }
  return true;
}

export function restartFromCheckpoint(state) {
  const idx = Math.max(0, state.checkpointsReached - 1);
  const cp = CHECKPOINTS[idx] || CHECKPOINTS[0];
  for (const id of Object.keys(CREW)) {
    state.crew[id].hp = PLAYER.maxHp;
    state.crew[id].ko = false;
    state.crew[id].position = {
      x: cp.position.x + (Object.keys(CREW).indexOf(id) - 2) * 0.8,
      y: 0,
      z: cp.position.z + 1.5,
    };
  }
  state.activeCrewId = CREW.jahffy.id;
  state.smoker.corePosition = {
    x: cp.position.x - 4,
    y: 0,
    z: cp.position.z + 4,
  };
  pushLog(state, `Squad down — restart from ${cp.label} (not game over)`);
  showTeachToast(state, 'warn', `Restart at ${cp.label}`, 2.2);
  return { ok: true, checkpoint: cp.id };
}

export function useSeastone(state) {
  const s = state.smoker;
  if (s.seastoneStunRemainingSec > 0) return { ok: false, reason: 'already' };
  s.seastoneStunRemainingSec = SMOKER.seastoneStunSec;
  s.seastoneStunRemainingTurns = SMOKER.seastoneStunSec / MODE_HANDOFF_SECONDS_PER_TURN;
  s.smokeFormActive = false;
  s.chase.phase = 'idle';
  pushLog(state, HINTS.seastone);
  showTeachToast(state, 'ok', HINTS.seastone, 2.0);
  return { ok: true };
}

/**
 * Attacks pass through smoke (0 dmg). HP floor 50% if somehow damaged.
 */
export function resolveAttack(state, weight = 'light') {
  const crew = getActiveCrew(state);
  if (crew.attackCooldown > 0) return { ok: false, reason: 'cooldown' };
  if (state.escaped) return { ok: false, reason: 'ended' };
  const s = state.smoker;
  const dist = distanceXZ(crew.position, s.corePosition);
  if (dist > PLAYER.attackReach + 1) return { ok: false, reason: 'out-of-range' };

  crew.attackCooldown =
    weight === 'heavy' ? PLAYER.heavyAttackCooldown : PLAYER.attackCooldown;

  if (s.smokeFormActive || s.killDisabled) {
    // Pass through — 0 damage
    if (!state.taughtSmoke) {
      state.taughtSmoke = true;
      showTeachToast(state, 'warn', HINTS.firstSmoke, 3.2);
    }
    state.lastHitFeedback = {
      at: state.timeSec,
      damage: 0,
      immune: true,
      hint: HINTS.smoke,
      position: { ...s.corePosition },
    };
    state.floatingNumbers.push({
      id: `fn-${state.timeSec}`,
      value: 0,
      immune: true,
      x: s.corePosition.x,
      y: 2,
      z: s.corePosition.z,
      age: 0,
      life: 1.1,
    });
    pushLog(state, HINTS.smoke);
    // Even if bug deals damage, clamp floor
    const floor = Math.ceil(s.coreMaxHp * SMOKER.hpFloorRatio);
    if (s.coreHp < floor) s.coreHp = floor;
    return { ok: true, damage: 0, immune: true, smoke: true };
  }

  // Only while stunned can "hits" land — still clamp floor
  const dmg = Math.round(crew.attackDamage * (weight === 'heavy' ? PLAYER.heavyDamageMul : 1));
  const floor = Math.ceil(s.coreMaxHp * SMOKER.hpFloorRatio);
  s.coreHp = Math.max(floor, s.coreHp - dmg);
  state.lastHitFeedback = {
    at: state.timeSec,
    damage: dmg,
    clamped: s.coreHp === floor,
    position: { ...s.corePosition },
  };
  state.floatingNumbers.push({
    id: `fn-${state.timeSec}`,
    value: dmg,
    immune: false,
    x: s.corePosition.x,
    y: 2,
    z: s.corePosition.z,
    age: 0,
    life: 1,
  });
  pushLog(state, `${crew.name}: ${dmg} (floor ${floor})`);
  return { ok: true, damage: dmg };
}

export function playerBasicAttack(state, weight = 'light') {
  return resolveAttack(state, weight);
}

export function openGateModal(state) {
  state.gate.open = true;
  state.gate.lastResult = evaluateRouteGate(state.gate);
  pushLog(state, `Gate modal: ${state.gate.lastResult.outcome}`);
  return state.gate.lastResult;
}

export function closeGateModal(state) {
  state.gate.open = false;
  return { ok: true };
}

export function setGateFlags(state, patch) {
  Object.assign(state.gate, patch);
  if (state.gate.open) state.gate.lastResult = evaluateRouteGate(state.gate);
  return state.gate;
}

export function gateChoose(state, buttonId) {
  const result = state.gate.lastResult || evaluateRouteGate(state.gate);
  if (buttonId === 'turn_back') {
    state.gate.open = false;
    pushLog(state, 'Turn back from Reverse Mountain');
    return { ok: true, action: 'turn_back' };
  }
  if (buttonId === 'climb_anyway' && result.outcome === 'soft_warn') {
    state.gate.open = false;
    state.gate.climbedUnderleveled = true;
    pushLog(state, 'Climb anyway — extreme currents (next arc stub)');
    showTeachToast(state, 'warn', 'Extreme difficulty flagged for Grand Line climb', 2.5);
    return { ok: true, action: 'climb_anyway' };
  }
  return { ok: false, reason: 'disabled' };
}

function completeEscape(state, viaDragon) {
  state.escaped = true;
  state.victory = true;
  state.escapeViaDragonWind = !!viaDragon;
  state.smoker.extractProgress = 1;
  state.smoker.dragonWindArmed = !!viaDragon;
  pushLog(state, viaDragon ? HINTS.dragonWind : HINTS.escapeOk);
  showTeachToast(state, 'ok', HINTS.escapeOk, 3.0);
}

export function tickEncounter(state, dt, move = { x: 0, z: 0 }) {
  if (state.escaped) {
    state.timeSec += dt;
    return;
  }
  state.timeSec += dt;
  if (state.teachToast && state.timeSec >= state.teachToast.until) state.teachToast = null;
  if (state.swapCooldownRemaining > 0) {
    state.swapCooldownRemaining = Math.max(0, state.swapCooldownRemaining - dt);
  }

  const s = state.smoker;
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
    const sc = ARENA.hardRadius / dist;
    crew.position.x *= sc;
    crew.position.z *= sc;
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

  // Timer
  state.escapeTimerRemaining = Math.max(0, state.escapeTimerRemaining - dt);
  if (state.escapeTimerRemaining <= 0 && !state.escaped) {
    completeEscape(state, true);
    return;
  }

  // Checkpoints / extract progress
  if (state.checkpointsReached < CHECKPOINTS.length) {
    const cp = CHECKPOINTS[state.checkpointsReached];
    if (distanceXZ(crew.position, cp.position) < 2.2) {
      state.checkpointsReached += 1;
      s.lastCheckpointIndex = state.checkpointsReached;
      s.extractProgress = state.checkpointsReached / CHECKPOINTS.length;
      pushLog(state, `Checkpoint: ${cp.label} (${state.checkpointsReached}/${CHECKPOINTS.length})`);
    }
  }
  if (distanceXZ(crew.position, MERRY.position) < 2.5) {
    completeEscape(state, false);
    return;
  }

  // Seastone stun
  if (s.seastoneStunRemainingSec > 0) {
    s.seastoneStunRemainingSec = Math.max(0, s.seastoneStunRemainingSec - dt);
    s.seastoneStunRemainingTurns =
      s.seastoneStunRemainingSec / MODE_HANDOFF_SECONDS_PER_TURN;
    if (s.seastoneStunRemainingSec <= 0) {
      s.smokeFormActive = true;
      pushLog(state, 'Smoker reforms into smoke');
    }
  } else {
    // Chase player
    const dx = crew.position.x - s.corePosition.x;
    const dz = crew.position.z - s.corePosition.z;
    const d = Math.hypot(dx, dz) || 1;
    s.corePosition.x += (dx / d) * 4.2 * dt;
    s.corePosition.z += (dz / d) * 4.2 * dt;

    if (s.chase.phase === 'idle' && canStartTelegraph(s)) {
      if (Math.floor(state.timeSec / SMOKER.smokerChaseCooldownSec) !== Math.floor((state.timeSec - dt) / SMOKER.smokerChaseCooldownSec)) {
        s.chase = {
          phase: 'windup',
          timer: SMOKER.smokerChaseWindupSec,
          origin: { ...s.corePosition },
        };
      }
    }
  }

  if (s.chase.phase !== 'idle') {
    s.chase.timer -= dt;
    if (s.chase.timer <= 0) {
      if (s.chase.phase === 'windup') {
        s.chase.phase = 'active';
        s.chase.timer = 0.3;
        if (distanceXZ(crew.position, s.corePosition) < 2.4 && crew.position.y < 1.4) {
          hurtPlayer(state, SMOKER.smokerChaseDamage, 'Smoker');
        }
      } else {
        s.chase.phase = 'idle';
      }
    }
  }

  // Clamp HP floor always
  const floor = Math.ceil(s.coreMaxHp * SMOKER.hpFloorRatio);
  if (s.coreHp < floor) s.coreHp = floor;

  state.floatingNumbers = state.floatingNumbers.filter((n) => {
    n.age += dt;
    n.y += dt * 1.2;
    return n.age < n.life;
  });
}

export function retryEncounter(state) {
  const gate = { ...state.gate, open: false };
  const fresh = createEncounterState({ gate });
  Object.assign(state, fresh);
  state.gate = createGateState(gate);
  pushLog(state, 'Retry escape from start');
  return state;
}

export function forceDragonWind(state) {
  completeEscape(state, true);
  return { ok: true };
}

export function worldToGrid(position) {
  return { x: Math.round(position.x / 2), y: Math.round(position.z / 2) };
}
export function gridToWorld(cell, y = 0) {
  return { x: cell.x * 2, y, z: cell.y * 2 };
}

export function serializeOwToTb(runtime) {
  const r = deepClone(runtime);
  r.seastoneStunRemainingTurns =
    r.seastoneStunRemainingSec / MODE_HANDOFF_SECONDS_PER_TURN;
  if (r.corePosition) r.coreGridCell = worldToGrid(r.corePosition);
  r._expression = 'tb';
  return r;
}

export function serializeTbToOw(runtime) {
  const r = deepClone(runtime);
  r.seastoneStunRemainingSec =
    r.seastoneStunRemainingTurns * MODE_HANDOFF_SECONDS_PER_TURN;
  if ((!r.corePosition || !Number.isFinite(r.corePosition.x)) && r.coreGridCell) {
    r.corePosition = gridToWorld(r.coreGridCell);
  }
  r._expression = 'ow';
  return r;
}

export function roundTripOwTbOw(runtime) {
  const tb = serializeOwToTb(runtime);
  return { tb, ow2: serializeTbToOw(tb) };
}

export function canonicalSmokerSnapshot(r) {
  return {
    kind: r.kind,
    smokeFormActive: r.smokeFormActive,
    seastoneStunRemainingSec: r.seastoneStunRemainingSec,
    seastoneStunRemainingTurns:
      r.seastoneStunRemainingSec / MODE_HANDOFF_SECONDS_PER_TURN,
    extractProgress: r.extractProgress,
    killDisabled: r.killDisabled,
    dragonWindArmed: r.dragonWindArmed,
    coreHp: r.coreHp,
    coreMaxHp: r.coreMaxHp,
    corePosition: { ...r.corePosition },
    lastCheckpointIndex: r.lastCheckpointIndex,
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

export function deepEqualSmoker(a, b, eps = 1e-9) {
  return deepEqualValue(canonicalSmokerSnapshot(a), canonicalSmokerSnapshot(b), eps);
}

export function fakeOwTbRoundTrip(state) {
  const before = canonicalSmokerSnapshot(state.smoker);
  const { tb, ow2 } = roundTripOwTbOw(state.smoker);
  Object.keys(ow2).forEach((k) => {
    state.smoker[k] = ow2[k];
  });
  const after = canonicalSmokerSnapshot(state.smoker);
  const equal = deepEqualValue(before, after, 1e-9);
  state.lastRoundTrip = {
    at: state.timeSec,
    equal,
    secondsPerTurn: MODE_HANDOFF_SECONDS_PER_TURN,
    before,
    after,
    tbExpression: canonicalSmokerSnapshot(tb),
  };
  pushLog(state, equal ? 'OW↔TB OK (smoker_escape, 4.0s/turn)' : 'OW↔TB DRIFT');
  return state.lastRoundTrip;
}

export function getDebugDump(state) {
  return {
    timeSec: state.timeSec,
    escapeTimerRemaining: state.escapeTimerRemaining,
    checkpointsReached: state.checkpointsReached,
    escaped: state.escaped,
    gate: {
      open: state.gate.open,
      storyComplete: state.gate.storyComplete,
      vesselKind: state.gate.vesselKind,
      upgradesInstalled: state.gate.upgradesInstalled,
      averageCrewLevel: state.gate.averageCrewLevel,
      result: state.gate.lastResult
        ? { outcome: state.gate.lastResult.outcome, message: state.gate.lastResult.message }
        : null,
    },
    lastRoundTrip: state.lastRoundTrip ? { equal: state.lastRoundTrip.equal } : null,
    smoker: canonicalSmokerSnapshot(state.smoker),
  };
}

export function mapInputAction(action, device) {
  const table = {
    tagIn: { keyboard: 'KeyK', gamepad: 'R1', touch: 'btn-tag-in' },
    attack: { keyboard: 'KeyJ', gamepad: 'Square', touch: 'btn-attack' },
    jump: { keyboard: 'Space', gamepad: 'Cross', touch: 'btn-jump' },
    dodge: { keyboard: 'Shift', gamepad: 'Circle', touch: 'btn-dodge' },
    seastone: { keyboard: 'KeyN', gamepad: 'L1', touch: 'btn-seastone' },
    roundTrip: { keyboard: 'KeyT', gamepad: 'Create', touch: 'btn-rt' },
  };
  const row = table[action];
  if (!row) return null;
  return { action, device, binding: row[device] || null };
}

export function inputParityComplete() {
  for (const a of ['tagIn', 'attack', 'jump', 'dodge', 'seastone']) {
    for (const d of ['keyboard', 'gamepad', 'touch']) {
      if (!mapInputAction(a, d)?.binding) return { ok: false, action: a, device: d };
    }
  }
  return { ok: true };
}
