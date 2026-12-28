/**
 * Pure Buggy Chop-Chop runtime + combat + handoff.
 * Safe for Node verify.mjs and the browser (no DOM / Three.js).
 */

import {
  CHOP,
  SWAP,
  ARENA,
  PLAYER,
  CREW,
  PART_DEFS,
  CORE_PART_ID,
  MODE_HANDOFF_SECONDS_PER_TURN,
  HINTS,
} from './chopChopSpec.js';

export {
  CHOP,
  SWAP,
  ARENA,
  PLAYER,
  CREW,
  PART_DEFS,
  CORE_PART_ID,
  MODE_HANDOFF_SECONDS_PER_TURN,
  HINTS,
};

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function distanceXZ(a, b) {
  const dx = a.x - b.x;
  const dz = a.z - b.z;
  return Math.hypot(dx, dz);
}

export { distanceXZ, clamp, deepClone };

function makePart(def, corePos) {
  return {
    id: def.id,
    kind: def.kind,
    label: def.label,
    state: 'attached',
    hp: CHOP.partMaxHp,
    maxHp: CHOP.partMaxHp,
    position: [
      corePos.x + def.offset[0],
      def.offset[1],
      corePos.z + def.offset[2],
    ],
    gridCell: null,
    attackCooldownSec: 0,
    attackCooldownTurns: 0,
    telegraphId: null,
    telegraphPhase: null,
    telegraphTimer: 0,
    telegraphOrigin: null,
  };
}

/**
 * Create a fresh BuggyChopChopRuntime matching §8.4.1.
 */
export function createChopChopRuntime(corePos = { x: 0, y: 0, z: -4 }) {
  const parts = PART_DEFS.map((d) => makePart(d, corePos));
  // Core is tracked separately for defeat; head stays with it (not a detachable part).
  return {
    kind: 'bara_bara',
    cutImmune: true,
    cutBuildsStagger: CHOP.cutBuildsStagger,
    allowFlee: CHOP.allowFlee,
    corePartId: CORE_PART_ID,
    coreHp: CHOP.coreMaxHp,
    coreMaxHp: CHOP.coreMaxHp,
    corePosition: { x: corePos.x, y: corePos.y, z: corePos.z },
    parts,
    reassemblyRemainingSec: 0,
    reassemblyRemainingTurns: 0,
    reassemblyDurationSec: CHOP.reassemblyDurationSec,
    reassemblyDurationTurns: CHOP.reassemblyDurationTurns,
    boundPartIds: [],
    bindRemainingSec: 0,
    bindRemainingTurns: 0,
    bindCooldownRemainingSec: 0,
    splitActive: false,
    phaseIndex: 1,
    buggyBall: {
      phase: 'idle', // idle | windup | active | recovery
      timer: 0,
      origin: null,
      radius: CHOP.buggyBallRadius,
    },
    coreAttackCooldownSec: 0,
  };
}

export function createEncounterState() {
  const chop = createChopChopRuntime();
  return {
    timeSec: 0,
    mode: 'ow', // ow is the only rendered mode; tb is faked via serializer
    allowFlee: CHOP.allowFlee,
    chop,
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
    paused: false,
    debugPanelOpen: true,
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

export function livingParts(chop) {
  return chop.parts.filter((p) => p.state !== 'disabled_temp');
}

export function detachedParts(chop) {
  return chop.parts.filter((p) => p.state === 'detached' || p.state === 'bound');
}

export function canSwap(state) {
  if (state.victory || state.defeat) return { ok: false, reason: 'ended' };
  if (state.swapCooldownRemaining > 0) {
    return { ok: false, reason: 'cooldown', remaining: state.swapCooldownRemaining };
  }
  return { ok: true };
}

/**
 * Single-button tag-in swap (K / R1). Switches between Jahffy and Zoro.
 * Arms 0.75s global cooldown per C1-3.
 */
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

  // Snap incoming near outgoing position (tag-in feel).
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

export function canBind(state) {
  const chop = state.chop;
  if (state.victory || state.defeat) return { ok: false, reason: 'ended' };
  if (chop.bindCooldownRemainingSec > 0) {
    return { ok: false, reason: 'cooldown', remaining: chop.bindCooldownRemainingSec };
  }
  if (!chop.splitActive) return { ok: false, reason: 'not-split' };
  const bindable = chop.parts.filter(
    (p) => p.state === 'detached' || p.state === 'bound',
  );
  if (bindable.length === 0) return { ok: false, reason: 'no-parts' };
  return { ok: true };
}

/**
 * Nami bind: set detached parts to bound, pause reassembly, expose core.
 */
export function attemptNamiBind(state) {
  const gate = canBind(state);
  if (!gate.ok) {
    pushLog(state, `Bind blocked (${gate.reason})`);
    return { ok: false, reason: gate.reason };
  }
  const chop = state.chop;
  const ids = [];
  for (const p of chop.parts) {
    if (p.state === 'detached' || p.state === 'bound') {
      p.state = 'bound';
      ids.push(p.id);
    }
  }
  chop.boundPartIds = ids;
  chop.bindRemainingSec = CHOP.bindDurationSec;
  chop.bindRemainingTurns = CHOP.bindDurationSec / MODE_HANDOFF_SECONDS_PER_TURN;
  chop.bindCooldownRemainingSec = CHOP.bindCooldownSec;
  // Pause reassembly while bound.
  chop.reassemblyRemainingSec = 0;
  chop.reassemblyRemainingTurns = 0;
  pushLog(state, `Nami Bind! Parts tied (${ids.length}) — core exposed ${CHOP.bindDurationSec}s`);
  return { ok: true, boundPartIds: ids };
}

/**
 * Apply attack from active crew to a target (core or part).
 * Cut (Zoro) → 0 HP on core AND parts; hint + clang feedback.
 * Blunt (Jahffy) → full damage to core; normal damage to parts.
 * @param {'light'|'heavy'} weight Square=light, Triangle=heavy (Action-Brawler).
 */
export function resolveAttack(state, targetKind, targetId = null, weight = 'light') {
  const crew = getActiveCrew(state);
  // Square/Triangle chain: no basic cooldown gate (PR #31) — only a tiny chain lock
  // so one edge cannot double-fire the same frame. Heavy may follow light freely.
  if (crew.attackCooldown > 0 && weight === 'light') {
    // Allow buffer consume path to retry; still block spam within 0.08s
    if (crew.attackCooldown > PLAYER.attackCooldown - 0.08) {
      return { ok: false, reason: 'cooldown' };
    }
  }
  if (state.victory || state.defeat) return { ok: false, reason: 'ended' };

  const chop = state.chop;
  const isCut = crew.damageType === 'cut';
  const reach = PLAYER.attackReach;
  const pos = crew.position;
  const dmgMult = weight === 'heavy' ? 1.55 : 1;

  let targetPos;
  let targetLabel;
  let applyHp;

  if (targetKind === 'core') {
    targetPos = chop.corePosition;
    targetLabel = 'Buggy Core';
    const dist = distanceXZ(pos, targetPos);
    if (dist > reach + 0.8) return { ok: false, reason: 'out-of-range' };

    if (isCut) {
      applyHp = 0;
    } else {
      applyHp = Math.round(crew.attackDamage * dmgMult);
    }
  } else {
    const part = chop.parts.find((p) => p.id === targetId);
    if (!part) return { ok: false, reason: 'no-target' };
    if (part.state === 'attached' || part.state === 'disabled_temp') {
      return { ok: false, reason: 'part-unavailable' };
    }
    targetPos = { x: part.position[0], y: part.position[1], z: part.position[2] };
    targetLabel = part.label;
    const dist = distanceXZ(pos, targetPos);
    if (dist > reach + 0.6) return { ok: false, reason: 'out-of-range' };
    // Swords deal 0 to parts too.
    applyHp = isCut ? 0 : Math.round(crew.attackDamage * 0.85 * dmgMult);
  }

  // Chain-friendly: short recovery so Square→Triangle works without waiting full CD.
  crew.attackCooldown = weight === 'heavy' ? 0.28 : 0.12;

  const feedback = {
    at: state.timeSec,
    attackerId: crew.id,
    damageType: crew.damageType,
    weight,
    targetKind,
    targetId: targetId || CORE_PART_ID,
    targetLabel,
    damage: applyHp,
    immune: isCut,
    hint: isCut ? HINTS.cutImmune : null,
    position: { ...targetPos },
  };
  state.lastHitFeedback = feedback;
  state.floatingNumbers.push({
    id: `fn-${state.timeSec}-${Math.random().toString(36).slice(2, 7)}`,
    value: applyHp,
    immune: isCut,
    x: targetPos.x,
    y: (targetPos.y || 1.4) + 0.6,
    z: targetPos.z,
    age: 0,
    life: 1.1,
  });

  if (isCut) {
    state.sparks.push({
      id: `sp-${state.timeSec}-${Math.random().toString(36).slice(2, 7)}`,
      x: targetPos.x,
      y: (targetPos.y || 1.2) + 0.4,
      z: targetPos.z,
      age: 0,
      life: 0.45,
    });
    // cutBuildsStagger is false — no stagger from blades.
    pushLog(state, `${crew.name}: 0 dmg — ${HINTS.cutImmune}`);
    return { ok: true, damage: 0, immune: true, feedback };
  }

  if (targetKind === 'core') {
    chop.coreHp = Math.max(0, chop.coreHp - applyHp);
    pushLog(state, `${crew.name} ${crew.attackLabel}: ${applyHp} → Core (${chop.coreHp}/${chop.coreMaxHp})`);
    checkPhaseTransition(state);
    if (chop.coreHp <= 0) {
      state.victory = true;
      pushLog(state, 'Buggy defeated!');
    }
  } else {
    const part = chop.parts.find((p) => p.id === targetId);
    part.hp = Math.max(0, part.hp - applyHp);
    pushLog(state, `${crew.name}: ${applyHp} → ${part.label} (${part.hp}/${part.maxHp})`);
    if (part.hp <= 0) {
      part.state = 'disabled_temp';
      part.telegraphId = null;
      part.telegraphPhase = null;
      chop.boundPartIds = chop.boundPartIds.filter((id) => id !== part.id);
      pushLog(state, `${part.label} disabled_temp — will return on reassembly`);
    }
  }

  return { ok: true, damage: applyHp, immune: false, feedback };
}

/**
 * Auto-pick nearest valid target for attack (Square light / Triangle heavy).
 */
export function playerBasicAttack(state, weight = 'light') {
  const crew = getActiveCrew(state);
  const chop = state.chop;
  const candidates = [];

  candidates.push({
    kind: 'core',
    id: null,
    dist: distanceXZ(crew.position, chop.corePosition),
  });

  for (const p of chop.parts) {
    if (p.state === 'detached' || p.state === 'bound') {
      candidates.push({
        kind: 'part',
        id: p.id,
        dist: distanceXZ(crew.position, {
          x: p.position[0],
          y: p.position[1],
          z: p.position[2],
        }),
      });
    }
  }

  candidates.sort((a, b) => a.dist - b.dist);
  const best = candidates[0];
  if (!best || best.dist > PLAYER.attackReach + 1.2) {
    return { ok: false, reason: 'no-target-in-range' };
  }
  return resolveAttack(state, best.kind, best.id, weight);
}

export function tryDodge(state, move = { x: 0, z: 0 }) {
  if (state.player.dodgeCooldownRemaining > 0) return { ok: false, reason: 'cooldown' };
  if (state.victory || state.defeat) return { ok: false, reason: 'ended' };
  let dx = move.x;
  let dz = move.z;
  const len = Math.hypot(dx, dz);
  if (len < 0.05) {
    // Dodge away from core if no stick
    const crew = getActiveCrew(state);
    dx = crew.position.x - state.chop.corePosition.x;
    dz = crew.position.z - state.chop.corePosition.z;
    const d = Math.hypot(dx, dz) || 1;
    dx /= d;
    dz /= d;
  } else {
    dx /= len;
    dz /= len;
  }
  state.player.dodgeIframeRemaining = 0.28;
  state.player.dodgeCooldownRemaining = 0.55;
  state.player.dodgeVx = dx * 16;
  state.player.dodgeVz = dz * 16;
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

/** Direct D-pad crew select (production crew slots) — still respects 0.75s swap CD. */
export function selectCrew(state, crewId) {
  if (crewId !== 'jahffy' && crewId !== 'zoro') return { ok: false, reason: 'bad-id' };
  if (state.activeCrewId === crewId) return { ok: false, reason: 'already-active' };
  if (state.swapCooldownRemaining > 0) {
    return { ok: false, reason: 'cooldown', remaining: state.swapCooldownRemaining };
  }
  const from = state.activeCrewId;
  const outgoing = state.crew[from];
  const incoming = state.crew[crewId];
  incoming.position = {
    x: outgoing.position.x,
    y: 0,
    z: outgoing.position.z,
  };
  state.activeCrewId = crewId;
  state.swapCooldownRemaining = SWAP.globalCooldownSeconds;
  pushLog(state, `Crew select: ${incoming.name}`);
  return { ok: true, from, to: crewId };
}

export function checkPhaseTransition(state) {
  const chop = state.chop;
  const ratio = chop.coreHp / chop.coreMaxHp;
  if (chop.phaseIndex === 1 && ratio <= CHOP.phase2HpRatio) {
    enterPhase2(state);
  }
}

export function enterPhase2(state) {
  const chop = state.chop;
  if (chop.phaseIndex >= 2 && chop.splitActive) return { ok: false, reason: 'already' };
  chop.phaseIndex = 2;
  chop.splitActive = true;
  detachAllParts(chop);
  chop.reassemblyRemainingSec = CHOP.reassemblyDurationSec;
  chop.reassemblyRemainingTurns =
    CHOP.reassemblyDurationSec / MODE_HANDOFF_SECONDS_PER_TURN;
  pushLog(state, 'Phase 2 — Chop-Chop! Parts detach as independent hitboxes');
  return { ok: true };
}

/** Force phase 2 for tests / debug. */
export function forcePhase2(state) {
  return enterPhase2(state);
}

function detachAllParts(chop) {
  const angles = [0.4, -0.4, 2.2, -2.2];
  const radii = [5.5, 5.8, 4.8, 5.0];
  chop.parts.forEach((p, i) => {
    if (p.state === 'disabled_temp') {
      // Destroyed parts stay disabled until reassembly restores them.
      return;
    }
    p.state = 'detached';
    const a = angles[i % angles.length];
    const r = radii[i % radii.length];
    p.position = [
      chop.corePosition.x + Math.cos(a) * r,
      p.kind === 'hand' ? 1.2 : 0.35,
      chop.corePosition.z + Math.sin(a) * r,
    ];
    p.gridCell = worldToGrid(p.position);
    p.attackCooldownSec = 0.6 + i * 0.25;
    p.attackCooldownTurns = p.attackCooldownSec / MODE_HANDOFF_SECONDS_PER_TURN;
    p.hp = p.maxHp;
  });
}

export function worldToGrid(position) {
  const [x, , z] = Array.isArray(position)
    ? position
    : [position.x, position.y, position.z];
  return {
    x: Math.round(x / 2),
    y: Math.round(z / 2),
  };
}

export function gridToWorld(cell, y = 0.5) {
  return [cell.x * 2, y, cell.y * 2];
}

function reassembleParts(chop) {
  for (const p of chop.parts) {
    p.state = 'attached';
    p.hp = p.maxHp;
    p.telegraphId = null;
    p.telegraphPhase = null;
    p.telegraphTimer = 0;
    p.gridCell = null;
    p.attackCooldownSec = 0;
    p.attackCooldownTurns = 0;
  }
  chop.boundPartIds = [];
  chop.bindRemainingSec = 0;
  chop.bindRemainingTurns = 0;
  chop.reassemblyRemainingSec = 0;
  chop.reassemblyRemainingTurns = 0;
  chop.splitActive = false;
  // Stay in phase 2+; next detach after a short delay via boss AI.
}

/**
 * After reassembly, schedule next split if still in phase 2+.
 */
function scheduleNextSplit(chop) {
  chop._nextSplitIn = 4.5;
}

export function armBuggyBall(state) {
  const chop = state.chop;
  if (chop.buggyBall.phase !== 'idle') return { ok: false };
  chop.buggyBall.phase = 'windup';
  chop.buggyBall.timer = CHOP.buggyBallWindupSec;
  chop.buggyBall.origin = { ...chop.corePosition };
  chop.buggyBall.radius = CHOP.buggyBallRadius;
  pushLog(state, 'Buggy Ball — ring telegraph windup!');
  return { ok: true };
}

function tickBuggyBall(state, dt) {
  const ball = state.chop.buggyBall;
  if (ball.phase === 'idle') return;

  ball.timer -= dt;
  if (ball.timer > 0) return;

  if (ball.phase === 'windup') {
    ball.phase = 'active';
    ball.timer = CHOP.buggyBallActiveSec;
    // Hit check on enter active.
    const crew = getActiveCrew(state);
    const dist = distanceXZ(crew.position, ball.origin);
    if (dist <= ball.radius && crew.position.y < 1.35 && state.player.dodgeIframeRemaining <= 0) {
      crew.hp = Math.max(0, crew.hp - 22);
      pushLog(state, `Buggy Ball hits ${crew.name} for 22`);
      if (crew.hp <= 0) {
        state.defeat = true;
        pushLog(state, 'Defeat — crew KO');
      }
    }
  } else if (ball.phase === 'active') {
    ball.phase = 'recovery';
    ball.timer = CHOP.buggyBallRecoverySec;
  } else if (ball.phase === 'recovery') {
    ball.phase = 'idle';
    ball.timer = 0;
    ball.origin = null;
  }
}

function tickPartCombat(state, dt) {
  const chop = state.chop;
  if (!chop.splitActive) return;
  const crew = getActiveCrew(state);

  for (const p of chop.parts) {
    if (p.state !== 'detached') continue; // bound parts don't attack

    if (p.telegraphPhase) {
      p.telegraphTimer -= dt;
      if (p.telegraphTimer <= 0) {
        if (p.telegraphPhase === 'windup') {
          p.telegraphPhase = 'active';
          p.telegraphTimer = CHOP.partTelegraphActiveSec;
          const origin = p.telegraphOrigin;
          const dist = distanceXZ(crew.position, origin);
          if (dist <= CHOP.partAttackReach && state.player.dodgeIframeRemaining <= 0) {
            crew.hp = Math.max(0, crew.hp - CHOP.partAttackDamage);
            pushLog(state, `${p.label} hits ${crew.name} for ${CHOP.partAttackDamage}`);
            if (crew.hp <= 0) {
              state.defeat = true;
              pushLog(state, 'Defeat — crew KO');
            }
          }
        } else {
          p.telegraphPhase = null;
          p.telegraphId = null;
          p.telegraphOrigin = null;
          p.attackCooldownSec = CHOP.partAttackCooldownSec;
        }
      }
      continue;
    }

    p.attackCooldownSec = Math.max(0, p.attackCooldownSec - dt);
    if (p.attackCooldownSec > 0) continue;

    // Start telegraph toward player.
    p.telegraphId = `tg-${p.id}`;
    p.telegraphPhase = 'windup';
    p.telegraphTimer = CHOP.partTelegraphWindupSec;
    p.telegraphOrigin = {
      x: p.position[0],
      y: p.position[1],
      z: p.position[2],
    };
  }
}

function tickReassembly(state, dt) {
  const chop = state.chop;
  if (!chop.splitActive) {
    if (chop._nextSplitIn != null) {
      chop._nextSplitIn -= dt;
      if (chop._nextSplitIn <= 0 && chop.phaseIndex >= 2 && chop.coreHp > 0) {
        detachAllParts(chop);
        chop.splitActive = true;
        chop.reassemblyRemainingSec = CHOP.reassemblyDurationSec;
        chop.reassemblyRemainingTurns =
          CHOP.reassemblyDurationSec / MODE_HANDOFF_SECONDS_PER_TURN;
        chop._nextSplitIn = null;
        pushLog(state, 'Parts detach again!');
      }
    }
    return;
  }

  // Bound pauses reassembly.
  if (chop.bindRemainingSec > 0) {
    return;
  }

  if (chop.reassemblyRemainingSec > 0) {
    chop.reassemblyRemainingSec = Math.max(0, chop.reassemblyRemainingSec - dt);
    chop.reassemblyRemainingTurns =
      chop.reassemblyRemainingSec / MODE_HANDOFF_SECONDS_PER_TURN;
    if (chop.reassemblyRemainingSec <= 0) {
      reassembleParts(chop);
      scheduleNextSplit(chop);
      pushLog(state, 'Reassembly — parts snap back to core');
    }
  }
}

function tickBind(state, dt) {
  const chop = state.chop;
  if (chop.bindCooldownRemainingSec > 0) {
    chop.bindCooldownRemainingSec = Math.max(0, chop.bindCooldownRemainingSec - dt);
  }
  if (chop.bindRemainingSec <= 0) return;

  chop.bindRemainingSec = Math.max(0, chop.bindRemainingSec - dt);
  chop.bindRemainingTurns = chop.bindRemainingSec / MODE_HANDOFF_SECONDS_PER_TURN;

  if (chop.bindRemainingSec <= 0) {
    // Unbind: bound → detached, restart reassembly clock.
    for (const p of chop.parts) {
      if (p.state === 'bound') p.state = 'detached';
    }
    chop.boundPartIds = [];
    if (chop.splitActive) {
      chop.reassemblyRemainingSec = CHOP.reassemblyDurationSec;
      chop.reassemblyRemainingTurns =
        CHOP.reassemblyDurationSec / MODE_HANDOFF_SECONDS_PER_TURN;
    }
    pushLog(state, 'Bind expired — reassembly clock restarted');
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
}

export function tickEncounter(state, dt, move = { x: 0, z: 0 }) {
  if (state.victory || state.defeat) return;
  if (state.paused) {
    state.timeSec += dt; // keep clock for toasts; skip sim
    return;
  }
  state.timeSec += dt;

  if (state.swapCooldownRemaining > 0) {
    state.swapCooldownRemaining = Math.max(0, state.swapCooldownRemaining - dt);
  }

  const crew = getActiveCrew(state);
  if (crew.attackCooldown > 0) {
    crew.attackCooldown = Math.max(0, crew.attackCooldown - dt);
  }

  if (state.player.dodgeCooldownRemaining > 0) {
    state.player.dodgeCooldownRemaining = Math.max(0, state.player.dodgeCooldownRemaining - dt);
  }
  if (state.player.dodgeIframeRemaining > 0) {
    state.player.dodgeIframeRemaining = Math.max(0, state.player.dodgeIframeRemaining - dt);
    crew.position.x += state.player.dodgeVx * dt;
    crew.position.z += state.player.dodgeVz * dt;
    state.player.dodgeVx *= Math.pow(0.05, dt);
    state.player.dodgeVz *= Math.pow(0.05, dt);
  }

  // Move active crew.
  const speed = PLAYER.moveSpeed;
  const len = Math.hypot(move.x, move.z);
  if (len > 0.01 && state.player.dodgeIframeRemaining <= 0) {
    const nx = move.x / len;
    const nz = move.z / len;
    crew.position.x += nx * speed * dt;
    crew.position.z += nz * speed * dt;
    const dist = Math.hypot(crew.position.x, crew.position.z);
    if (dist > ARENA.hardRadius) {
      const s = ARENA.hardRadius / dist;
      crew.position.x *= s;
      crew.position.z *= s;
    }
  }

  // Simple jump.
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

  // Core faces player slowly; idle attack cadence when parts attached.
  const chop = state.chop;
  if (chop.coreAttackCooldownSec > 0) {
    chop.coreAttackCooldownSec = Math.max(0, chop.coreAttackCooldownSec - dt);
  } else if (chop.buggyBall.phase === 'idle' && !state.victory) {
    // Prefer Buggy Ball every ~6s when split, else sooner when attached.
    const interval = chop.splitActive ? 7.5 : 5.5;
    if (state.timeSec > 2 && Math.floor(state.timeSec / interval) !== Math.floor((state.timeSec - dt) / interval)) {
      armBuggyBall(state);
    }
  }

  tickBuggyBall(state, dt);
  // Reassembly before bind so a same-tick bind expiry can arm a fresh 12s clock
  // without immediately consuming this frame's dt.
  tickReassembly(state, dt);
  tickBind(state, dt);
  tickPartCombat(state, dt);
  tickFx(state, dt);

  // Sync attackCooldownTurns for handoff fidelity.
  for (const p of chop.parts) {
    p.attackCooldownTurns = p.attackCooldownSec / MODE_HANDOFF_SECONDS_PER_TURN;
  }
}

export function tryJump(state) {
  if (!state.player.grounded) return { ok: false };
  state.player.grounded = false;
  state.player.vy = PLAYER.jumpImpulse;
  return { ok: true };
}

export function retryEncounter(state) {
  const fresh = createEncounterState();
  Object.assign(state, fresh);
  pushLog(state, 'Retry — Buggy reassembled');
  return state;
}

// ---------------------------------------------------------------------------
// OW ↔ TB handoff serialization (normative §8.4.1)
// ---------------------------------------------------------------------------

/**
 * Convert OW runtime → TB expression (seconds → turns via 4.0).
 * Does NOT mutate the source; returns a deep clone with TB fields filled.
 * Positions are preserved exactly; gridCell is derived for TB consumers.
 */
export function serializeOwToTb(chopOw) {
  const chop = deepClone(chopOw);
  chop.reassemblyRemainingTurns =
    chop.reassemblyRemainingSec / MODE_HANDOFF_SECONDS_PER_TURN;
  chop.bindRemainingTurns = chop.bindRemainingSec / MODE_HANDOFF_SECONDS_PER_TURN;
  for (const p of chop.parts) {
    p.attackCooldownTurns = p.attackCooldownSec / MODE_HANDOFF_SECONDS_PER_TURN;
    if (p.state !== 'attached') {
      p.gridCell = worldToGrid(p.position);
      // Keep OW world position alongside gridCell so OW→TB→OW has zero drift.
    } else {
      p.gridCell = null;
    }
  }
  chop._expression = 'tb';
  return chop;
}

/**
 * Convert TB runtime → OW expression (turns → seconds via 4.0).
 * Prefers preserved world position when present (round-trip fidelity).
 * Derives position from gridCell only when position is missing.
 */
export function serializeTbToOw(chopTb) {
  const chop = deepClone(chopTb);
  chop.reassemblyRemainingSec =
    chop.reassemblyRemainingTurns * MODE_HANDOFF_SECONDS_PER_TURN;
  chop.bindRemainingSec = chop.bindRemainingTurns * MODE_HANDOFF_SECONDS_PER_TURN;
  for (const p of chop.parts) {
    p.attackCooldownSec = p.attackCooldownTurns * MODE_HANDOFF_SECONDS_PER_TURN;
    if (p.state !== 'attached') {
      const hasPos =
        Array.isArray(p.position) &&
        p.position.length === 3 &&
        p.position.every((n) => Number.isFinite(n));
      if (!hasPos && p.gridCell) {
        const y = p.kind === 'hand' ? 1.2 : 0.35;
        p.position = gridToWorld(p.gridCell, y);
      }
    }
  }
  chop._expression = 'ow';
  return chop;
}

/**
 * Round-trip OW → TB → OW. Must preserve parts, binds, and timers exactly
 * (within float epsilon for the 4.0 conversion invertibility).
 */
export function roundTripOwTbOw(chopOw) {
  const tb = serializeOwToTb(chopOw);
  const ow2 = serializeTbToOw(tb);
  return { tb, ow2 };
}

/**
 * Canonical comparable snapshot for deep-equal (strip ephemeral FX / private).
 */
export function canonicalChopSnapshot(chop) {
  return {
    kind: chop.kind,
    cutImmune: chop.cutImmune,
    corePartId: chop.corePartId,
    coreHp: chop.coreHp,
    coreMaxHp: chop.coreMaxHp,
    corePosition: { ...chop.corePosition },
    parts: chop.parts.map((p) => ({
      id: p.id,
      kind: p.kind,
      state: p.state,
      hp: p.hp,
      maxHp: p.maxHp,
      position: [...p.position],
      gridCell: p.gridCell ? { ...p.gridCell } : null,
      attackCooldownSec: p.attackCooldownSec,
      attackCooldownTurns: p.attackCooldownTurns,
      telegraphId: p.telegraphId,
    })),
    reassemblyRemainingSec: chop.reassemblyRemainingSec,
    reassemblyRemainingTurns: chop.reassemblyRemainingTurns,
    reassemblyDurationSec: chop.reassemblyDurationSec,
    reassemblyDurationTurns: chop.reassemblyDurationTurns,
    boundPartIds: [...chop.boundPartIds],
    bindRemainingSec: chop.bindRemainingSec,
    bindRemainingTurns: chop.bindRemainingTurns,
    bindCooldownRemainingSec: chop.bindCooldownRemainingSec,
    splitActive: chop.splitActive,
    phaseIndex: chop.phaseIndex,
    allowFlee: chop.allowFlee,
    buggyBall: {
      phase: chop.buggyBall.phase,
      timer: chop.buggyBall.timer,
      radius: chop.buggyBall.radius,
      origin: chop.buggyBall.origin ? { ...chop.buggyBall.origin } : null,
    },
  };
}

export function deepEqualChop(a, b, eps = 1e-9) {
  const sa = canonicalChopSnapshot(a);
  const sb = canonicalChopSnapshot(b);
  return deepEqualValue(sa, sb, eps);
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

/**
 * Fake OW↔TB round-trip button: simulate one TB turn (4.0s) worth of timer
 * conversion without leaving OW render mode.
 */
export function fakeOwTbRoundTrip(state) {
  const before = canonicalChopSnapshot(state.chop);
  const { tb, ow2 } = roundTripOwTbOw(state.chop);
  // Apply restored OW expression back onto live state.
  const restored = ow2;
  // Preserve live buggyBall / ephemeral that round-trip must keep.
  state.chop.reassemblyRemainingSec = restored.reassemblyRemainingSec;
  state.chop.reassemblyRemainingTurns = restored.reassemblyRemainingTurns;
  state.chop.bindRemainingSec = restored.bindRemainingSec;
  state.chop.bindRemainingTurns = restored.bindRemainingTurns;
  state.chop.boundPartIds = restored.boundPartIds;
  state.chop.splitActive = restored.splitActive;
  state.chop.parts = restored.parts;
  state.chop.coreHp = restored.coreHp;
  state.chop.phaseIndex = restored.phaseIndex;
  state.chop.buggyBall = restored.buggyBall;
  state.chop.bindCooldownRemainingSec = restored.bindCooldownRemainingSec;
  state.chop.allowFlee = restored.allowFlee;
  state.chop.cutImmune = restored.cutImmune;

  const after = canonicalChopSnapshot(state.chop);
  const equal = deepEqualValue(before, after, 1e-9);
  state.lastRoundTrip = {
    at: state.timeSec,
    equal,
    secondsPerTurn: MODE_HANDOFF_SECONDS_PER_TURN,
    before,
    after,
    tbExpression: canonicalChopSnapshot(tb),
  };
  pushLog(
    state,
    equal
      ? `OW↔TB round-trip OK (4.0s/turn) — zero field drift`
      : `OW↔TB round-trip DRIFT DETECTED`,
  );
  return state.lastRoundTrip;
}

/** Expose runtime dump for debug panel. */
export function getDebugDump(state) {
  return {
    timeSec: state.timeSec,
    mode: state.mode,
    activeCrewId: state.activeCrewId,
    swapCooldownRemaining: state.swapCooldownRemaining,
    allowFlee: state.allowFlee,
    lastHitFeedback: state.lastHitFeedback,
    lastRoundTrip: state.lastRoundTrip
      ? { equal: state.lastRoundTrip.equal, at: state.lastRoundTrip.at }
      : null,
    chop: canonicalChopSnapshot(state.chop),
  };
}

/** Input action map — keyboard + gamepad parity for tag-in. */
export function mapInputAction(action, device) {
  // DualSense standard-mapping names (PS glyphs). Xbox letters retired.
  const table = {
    tagIn: { keyboard: 'KeyK', gamepad: 'R1', touch: 'btn-tag-in' },
    lightAttack: { keyboard: 'KeyJ', gamepad: 'Square', touch: 'btn-attack' },
    heavyAttack: { keyboard: 'KeyH', gamepad: 'Triangle', touch: 'btn-heavy' },
    attack: { keyboard: 'KeyJ', gamepad: 'Square', touch: 'btn-attack' },
    bind: { keyboard: 'KeyN', gamepad: 'L1', touch: 'btn-bind' },
    jump: { keyboard: 'Space', gamepad: 'Cross', touch: 'btn-jump' },
    dodge: { keyboard: 'Shift', gamepad: 'Circle', touch: 'btn-dodge' },
    lock: { keyboard: 'KeyR', gamepad: 'R3', touch: 'btn-lock' },
    pauseDebug: { keyboard: 'Escape', gamepad: 'Options', touch: 'btn-pause' },
    buggyBall: { keyboard: 'KeyB', gamepad: 'DRight', touch: 'btn-ball' },
    phase2: { keyboard: 'KeyP', gamepad: 'DUp', touch: 'btn-phase2' },
    roundTrip: { keyboard: 'KeyT', gamepad: 'Create', touch: 'btn-rt' },
    retry: { keyboard: 'Enter', gamepad: 'Touchpad', touch: 'btn-retry' },
  };
  const row = table[action];
  if (!row) return null;
  return { action, device, binding: row[device] || null };
}

export function inputParityComplete() {
  const actions = [
    'tagIn',
    'lightAttack',
    'heavyAttack',
    'bind',
    'jump',
    'dodge',
    'lock',
    'pauseDebug',
    'roundTrip',
    'retry',
  ];
  const devices = ['keyboard', 'gamepad', 'touch'];
  for (const a of actions) {
    for (const d of devices) {
      if (!mapInputAction(a, d)?.binding) return { ok: false, action: a, device: d };
    }
  }
  return { ok: true, actions, devices };
}
