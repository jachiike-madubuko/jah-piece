/**
 * Pure crew-swap logic for C1-3 proto.
 * Camera policy, cooldown, tag-in, lock/aim continuity, mid-air force-land,
 * AI handoff, input parity mapping. No DOM / Three.js.
 */

import {
  SWAP,
  ARENA,
  ENGAGEMENT_BAND,
  STYLE_COLORS,
  STYLE_LABELS,
  TAG_IN_VERBS,
  STYLE_VERBS,
  STYLE_SILHOUETTE,
  PROTO_ROSTER,
  INPUT_BINDINGS,
} from './swapSpec.js';

export {
  SWAP,
  ARENA,
  ENGAGEMENT_BAND,
  STYLE_COLORS,
  STYLE_LABELS,
  TAG_IN_VERBS,
  STYLE_VERBS,
  STYLE_SILHOUETTE,
  PROTO_ROSTER,
  INPUT_BINDINGS,
};

export function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

export function distanceXZ(a, b) {
  const dx = (a.x ?? 0) - (b.x ?? 0);
  const dz = (a.z ?? 0) - (b.z ?? 0);
  return Math.hypot(dx, dz);
}

export function normalizeYaw(yaw) {
  let y = yaw;
  while (y > Math.PI) y -= Math.PI * 2;
  while (y < -Math.PI) y += Math.PI * 2;
  return y;
}

export function pushLog(state, msg) {
  if (!state.log) state.log = [];
  state.log.unshift({ t: state.timeMs, msg });
  if (state.log.length > 40) state.log.length = 40;
}

function clonePos(p) {
  return { x: p.x ?? 0, y: p.y ?? 0, z: p.z ?? 0 };
}

function makeFighter(def) {
  return {
    id: def.id,
    name: def.name,
    styleId: def.styleId,
    squadSlot: def.squadSlot,
    bench: def.bench,
    hp: def.hp,
    maxHp: def.maxHp,
    dodgeCharges: def.dodgeCharges,
    maxDodgeCharges: def.maxDodgeCharges,
    classResource: def.classResource,
    maxClassResource: def.maxClassResource,
    position: clonePos(def.position),
    velocity: { x: 0, y: 0, z: 0 },
    knockback: { x: 0, y: 0, z: 0 },
    yaw: 0,
    grounded: true,
    airborne: false,
    jumpVel: 0,
    dodgeDashTimer: 0,
    dodgeIFrames: 0,
    attackCooldown: 0,
    behavior: def.bench ? 'bench' : 'combat',
    preferredTargetId: null,
    engagementBand: ENGAGEMENT_BAND[def.styleId],
    living: true,
    ko: false,
  };
}

export function createSwapState(opts = {}) {
  const fighters = PROTO_ROSTER.map(makeFighter);
  const activeSquadIds = fighters.filter((f) => !f.bench).map((f) => f.id);
  const benchIds = fighters.filter((f) => f.bench).map((f) => f.id);

  const skirmishDummies = [
    { id: 'dummy-a', name: 'Skirmish A', kind: 'skirmish', x: -14, y: 0, z: -4, hp: 80, maxHp: 80, living: true },
    { id: 'dummy-b', name: 'Skirmish B', kind: 'skirmish', x: -10, y: 0, z: 2, hp: 80, maxHp: 80, living: true },
    { id: 'dummy-c', name: 'Skirmish C', kind: 'skirmish', x: -18, y: 0, z: 0, hp: 80, maxHp: 80, living: true },
  ];
  const bossDummy = {
    id: 'boss-dummy',
    name: 'Boss-Lock Titan',
    kind: 'boss',
    x: ARENA.bossRingCenter.x,
    y: 0,
    z: ARENA.bossRingCenter.z,
    hp: 400,
    maxHp: 400,
    living: true,
    scale: ARENA.bossDummyScale,
  };

  return {
    timeMs: 0,
    mode: opts.mode ?? 'open-world-combat', // exploration | open-world-combat | boss-arena
    area: opts.area ?? 'skirmish', // skirmish | boss-ring
    fighters,
    activeSquadIds: [...activeSquadIds],
    benchIds: [...benchIds],
    activeCrewId: activeSquadIds[0],
    enemies: [...skirmishDummies, bossDummy],
    lockOnEnabled: true,
    lockedTargetId: 'dummy-a',
    freeAimYaw: 0,
    freeAimWorldPos: null,
    cameraYaw: 0,
    cameraPitch: 0.45,
    cameraZoom: 8,
    // Swap runtime
    globalCooldownRemaining: 0,
    lastSwapAtMs: -99999,
    lastSlotEdgeAtMs: -99999,
    pendingTagStyleId: null,
    tagWindowRemaining: 0,
    lastTagResult: null,
    cameraSwapMode: null, // 'blend' | 'cut'
    cameraSwapSettleMs: 0,
    lastSwapDistanceM: 0,
    cameraBlendActive: false,
    cameraBlendElapsedMs: 0,
    cameraFocus: clonePos(fighters[0].position),
    cameraFocusTarget: clonePos(fighters[0].position),
    // Toggles for A/B feel
    forceCutCamera: false,
    cooldownEnabled: true,
    tagInEnabled: true,
    // Guards
    ultimateCutsceneActive: false,
    hitStunRemaining: 0,
    queuedSwap: null,
    // Input / radial
    inputDevice: 'keyboard',
    tabHoldMs: 0,
    tabHolding: false,
    radialOpen: false,
    radialSelectedBenchId: null,
    radialPromoteSlot: 0,
    // Debug / log
    log: [],
    lastSwapBlockedReason: null,
    lastSwapResult: null,
    fightSwapCount: 0,
  };
}

export function getFighter(state, id) {
  return state.fighters.find((f) => f.id === id) ?? null;
}

export function getActiveFighter(state) {
  return getFighter(state, state.activeCrewId);
}

export function getEnemy(state, id) {
  return state.enemies.find((e) => e.id === id) ?? null;
}

export function livingActiveSquad(state) {
  return state.activeSquadIds
    .map((id) => getFighter(state, id))
    .filter((f) => f && f.living && !f.ko);
}

export function livingBench(state) {
  return state.benchIds
    .map((id) => getFighter(state, id))
    .filter((f) => f && f.living && !f.ko);
}

export function decideCameraMode(distanceM, opts = {}) {
  if (opts.forceCut || opts.koHandoff) return 'cut';
  if (distanceM >= SWAP.cameraBlendMaxMeters) return 'cut';
  return 'blend';
}

/**
 * Dodge refill cap: inbound charges = min(oldCharges, newMax) after first fight swap.
 * Full refill only on KO handoff.
 */
export function applyDodgeRefillCap(inbound, oldCharges, { koHandoff = false } = {}) {
  if (koHandoff) {
    inbound.dodgeCharges = inbound.maxDodgeCharges;
    return { capped: false, charges: inbound.dodgeCharges };
  }
  const capped = Math.min(oldCharges, inbound.maxDodgeCharges);
  inbound.dodgeCharges = capped;
  return { capped: true, charges: capped };
}

export function clearVelocityAndDodge(fighter) {
  fighter.velocity = { x: 0, y: 0, z: 0 };
  fighter.knockback = { x: 0, y: 0, z: 0 };
  fighter.dodgeDashTimer = 0;
  fighter.dodgeIFrames = 0;
}

export function forceLand(fighter) {
  const wasAirborne = !fighter.grounded || fighter.airborne || (fighter.position.y ?? 0) > 0.05;
  fighter.grounded = true;
  fighter.airborne = false;
  fighter.jumpVel = 0;
  fighter.position.y = 0;
  clearVelocityAndDodge(fighter);
  return { forceLanded: wasAirborne };
}

export function resolveTagVerb(styleId, fighter) {
  const verb = TAG_IN_VERBS[styleId];
  if (!verb) return null;
  const cost = verb.resourceCost ?? 0;
  if (cost > 0 && (fighter.classResource ?? 0) < cost) {
    return {
      ...verb.basicFallback,
      slot: 'J',
      usedFallback: true,
      damageMult: SWAP.tagInDamageMult,
      finalDamage: Math.round((verb.basicFallback.damage ?? 0) * SWAP.tagInDamageMult * 10) / 10,
    };
  }
  return {
    powerId: verb.powerId,
    name: verb.name,
    slot: verb.slot,
    damage: verb.damage,
    usedFallback: false,
    damageMult: SWAP.tagInDamageMult,
    finalDamage: Math.round((verb.damage ?? 0) * SWAP.tagInDamageMult * 10) / 10,
    resourceCost: cost,
  };
}

export function canFireTagIn(state, { playerInitiated, koHandoff } = {}) {
  if (!state.tagInEnabled) return false;
  if (koHandoff) return false;
  if (!playerInitiated) return false;
  if (state.mode === 'exploration') return false;
  if (state.mode !== 'open-world-combat' && state.mode !== 'boss-arena') return false;
  return true;
}

/**
 * Attempt a crew swap. Returns result object; mutates state on success.
 */
export function attemptSwap(state, targetCrewId, opts = {}) {
  const {
    playerInitiated = true,
    koHandoff = false,
    source = 'direct',
    nowMs = state.timeMs,
  } = opts;

  state.lastSwapBlockedReason = null;

  if (state.ultimateCutsceneActive) {
    state.lastSwapBlockedReason = 'ultimate-locked';
    pushLog(state, 'Ultimate locked — swap blocked');
    return { ok: false, reason: 'ultimate-locked' };
  }

  if (state.hitStunRemaining > 0 && !koHandoff) {
    state.queuedSwap = { targetCrewId, opts };
    state.lastSwapBlockedReason = 'hit-stun-queued';
    return { ok: false, reason: 'hit-stun-queued', queued: true };
  }

  const inbound = getFighter(state, targetCrewId);
  if (!inbound || !inbound.living || inbound.ko) {
    state.lastSwapBlockedReason = 'invalid-target';
    return { ok: false, reason: 'invalid-target' };
  }

  if (targetCrewId === state.activeCrewId) {
    state.lastSwapBlockedReason = 'already-active';
    return { ok: false, reason: 'already-active' };
  }

  // Bench members must promote via radial (unless KO backfill)
  if (inbound.bench && source !== 'radial-promote' && source !== 'ko-backfill') {
    state.lastSwapBlockedReason = 'bench-requires-radial';
    return { ok: false, reason: 'bench-requires-radial' };
  }

  const cooldownActive = state.cooldownEnabled && state.globalCooldownRemaining > 0;
  if (cooldownActive && !koHandoff) {
    state.lastSwapBlockedReason = 'cooldown';
    pushLog(state, `Swap on cooldown (${state.globalCooldownRemaining.toFixed(2)}s)`);
    return { ok: false, reason: 'cooldown', remaining: state.globalCooldownRemaining };
  }

  const outbound = getActiveFighter(state);
  const oldCharges = outbound?.dodgeCharges ?? 0;
  const dist = outbound ? distanceXZ(outbound.position, inbound.position) : 0;

  // Mid-air / mid-dodge: force land inbound path; clear outbound dash
  if (outbound) {
    if (outbound.dodgeDashTimer > 0) {
      outbound.dodgeDashTimer = 0;
      outbound.dodgeIFrames = 0;
    }
  }
  const land = forceLand(inbound);
  clearVelocityAndDodge(inbound);

  const cameraMode = decideCameraMode(dist, {
    forceCut: state.forceCutCamera,
    koHandoff,
  });

  // AI handoff for outbound
  if (outbound) {
    outbound.behavior = state.mode === 'exploration' ? 'roam' : 'combat';
    outbound.attackCooldown = SWAP.aiHandoffAttackCooldown;
    const lockEnemy = state.lockOnEnabled ? getEnemy(state, state.lockedTargetId) : null;
    outbound.preferredTargetId =
      lockEnemy && lockEnemy.living ? lockEnemy.id : nearestLivingEnemyId(state, outbound.position);
    clearVelocityAndDodge(outbound);
  }

  // Dodge refill policy
  applyDodgeRefillCap(inbound, oldCharges, { koHandoff });

  // Lock / Free Aim continuity
  const yawBefore = state.cameraYaw;
  if (state.lockOnEnabled) {
    const locked = getEnemy(state, state.lockedTargetId);
    if (!locked || !locked.living) {
      state.lockedTargetId = nearestLivingEnemyId(state, inbound.position, { bossPriority: true });
    }
    // Preserve lockOnEnabled + lockedTargetId (do not clear)
  } else {
    // Free Aim: preserve yaw; reseed aim if far
    state.freeAimYaw = yawBefore;
    const aim = state.freeAimWorldPos;
    if (aim && distanceXZ(inbound.position, aim) > 14) {
      const fx = Math.sin(yawBefore) * 8;
      const fz = Math.cos(yawBefore) * 8;
      state.freeAimWorldPos = {
        x: inbound.position.x + fx,
        y: 1.2,
        z: inbound.position.z + fz,
      };
    }
  }

  state._blendFrom = clonePos(state.cameraFocus);
  state.activeCrewId = inbound.id;
  inbound.behavior = 'player';
  state.lastSwapDistanceM = dist;
  state.cameraSwapMode = cameraMode;
  state.cameraSwapSettleMs = cameraMode === 'blend' ? SWAP.cameraBlendSettleMs : 0;
  state.cameraFocusTarget = clonePos(inbound.position);
  if (cameraMode === 'cut') {
    state.cameraFocus = clonePos(inbound.position);
    state.cameraBlendActive = false;
    state.cameraBlendElapsedMs = 0;
    state._blendFrom = null;
  } else {
    state.cameraBlendActive = true;
    state.cameraBlendElapsedMs = 0;
  }

  if (state.cooldownEnabled && !koHandoff) {
    state.globalCooldownRemaining = SWAP.globalCooldownSeconds;
  } else if (koHandoff) {
    state.globalCooldownRemaining = 0;
  }
  state.lastSwapAtMs = nowMs;
  state.fightSwapCount += 1;

  // Tag-in window
  let tagArmed = false;
  if (canFireTagIn(state, { playerInitiated, koHandoff })) {
    state.pendingTagStyleId = inbound.styleId;
    state.tagWindowRemaining = SWAP.tagInWindowSeconds;
    tagArmed = true;
  } else {
    state.pendingTagStyleId = null;
    state.tagWindowRemaining = 0;
  }

  const result = {
    ok: true,
    inboundId: inbound.id,
    outboundId: outbound?.id ?? null,
    distanceM: dist,
    cameraMode,
    forceLanded: land.forceLanded,
    tagArmed,
    koHandoff,
    dodgeCharges: inbound.dodgeCharges,
    preservedLock: state.lockOnEnabled,
    lockedTargetId: state.lockedTargetId,
    freeAimYaw: state.freeAimYaw,
    cameraYaw: state.cameraYaw,
  };
  state.lastSwapResult = result;
  const tagNote = tagArmed ? ` · tag window ${SWAP.tagInWindowSeconds}s` : '';
  pushLog(
    state,
    `Swap → ${inbound.name} (${STYLE_LABELS[inbound.styleId]}) · ${dist.toFixed(1)}m · ${cameraMode}${tagNote}`,
  );
  return result;
}

export function nearestLivingEnemyId(state, fromPos, opts = {}) {
  const living = state.enemies.filter((e) => e.living);
  if (!living.length) return null;
  if (opts.bossPriority) {
    const boss = living.find((e) => e.kind === 'boss');
    if (boss) return boss.id;
  }
  let best = null;
  let bestD = Infinity;
  for (const e of living) {
    const d = distanceXZ(fromPos, e);
    if (d < bestD) {
      bestD = d;
      best = e.id;
    }
  }
  return best;
}

export function swapToSlot(state, slotIndex, opts = {}) {
  if (slotIndex < 0 || slotIndex > 3) return { ok: false, reason: 'bad-slot' };
  const nowMs = opts.nowMs ?? state.timeMs;
  if (nowMs - state.lastSlotEdgeAtMs < SWAP.slotDebounceSeconds * 1000 && !opts.koHandoff) {
    return { ok: false, reason: 'slot-debounce' };
  }
  const id = state.activeSquadIds[slotIndex];
  if (!id) return { ok: false, reason: 'empty-slot' };
  state.lastSlotEdgeAtMs = nowMs;
  return attemptSwap(state, id, { ...opts, source: opts.source ?? 'direct', nowMs });
}

export function cycleActiveSquad(state, direction = 1, opts = {}) {
  const living = livingActiveSquad(state);
  if (living.length < 2) return { ok: false, reason: 'no-cycle-target' };
  const idx = living.findIndex((f) => f.id === state.activeCrewId);
  const next = living[(idx + direction + living.length) % living.length];
  return attemptSwap(state, next.id, { ...opts, source: 'cycle' });
}

/**
 * Hold-Tab radial: open after ≥ benchHoldMs.
 */
export function updateTabHold(state, holding, dtMs) {
  if (holding) {
    state.tabHolding = true;
    state.tabHoldMs += dtMs;
    if (!state.radialOpen && state.tabHoldMs >= SWAP.benchHoldMs && livingBench(state).length > 0) {
      state.radialOpen = true;
      state.radialSelectedBenchId = livingBench(state)[0]?.id ?? null;
      state.radialPromoteSlot = state.activeSquadIds.indexOf(state.activeCrewId);
      if (state.radialPromoteSlot < 0) state.radialPromoteSlot = 0;
      pushLog(state, 'Bench radial open');
    }
  } else {
    const wasOpen = state.radialOpen;
    const holdMs = state.tabHoldMs;
    state.tabHolding = false;
    state.tabHoldMs = 0;
    if (wasOpen) {
      // Release without confirm cancels unless confirmPromote called
      state.radialOpen = false;
      return { action: 'cancel-radial', holdMs };
    }
    if (holdMs > 0 && holdMs < SWAP.benchHoldMs) {
      return { action: 'tap-cycle', holdMs };
    }
    return { action: 'none', holdMs };
  }
  return { action: state.radialOpen ? 'holding-radial' : 'holding', holdMs: state.tabHoldMs };
}

export function confirmRadialPromote(state, benchId, slotIndex, opts = {}) {
  const bench = getFighter(state, benchId);
  if (!bench || !bench.bench || !bench.living) {
    return { ok: false, reason: 'invalid-bench' };
  }
  const slot = clamp(slotIndex ?? state.radialPromoteSlot ?? 0, 0, 3);
  const outgoingId = state.activeSquadIds[slot];
  const outgoing = getFighter(state, outgoingId);

  // Swap roster membership
  state.activeSquadIds[slot] = bench.id;
  bench.bench = false;
  bench.squadSlot = slot;
  bench.behavior = 'combat';

  const bi = state.benchIds.indexOf(bench.id);
  if (bi >= 0) state.benchIds.splice(bi, 1);

  if (outgoing) {
    outgoing.bench = true;
    outgoing.squadSlot = null;
    outgoing.behavior = 'bench';
    state.benchIds.push(outgoing.id);
  }

  state.radialOpen = false;
  state.tabHoldMs = 0;
  state.tabHolding = false;

  // If promoting into active slot, swap control; else just roster change + CD
  if (outgoingId === state.activeCrewId || opts.forceControl) {
    return attemptSwap(state, bench.id, {
      ...opts,
      playerInitiated: true,
      source: 'radial-promote',
    });
  }
  // Roster-only promote still costs cooldown
  if (state.cooldownEnabled) {
    state.globalCooldownRemaining = SWAP.globalCooldownSeconds;
  }
  pushLog(state, `Bench promote ${bench.name} → slot ${slot + 1}`);
  return { ok: true, rosterOnly: true, benchId: bench.id, slot };
}

/**
 * Fire tag-in if window active and player presses K/L (or auto-cast on window start in proto).
 * Spec: tag window auto-casts the style's listed verb — proto fires on K/L during window
 * OR auto on arm for verify clarity. Game can call fireTagIn with auto:true right after swap.
 */
export function fireTagIn(state, opts = {}) {
  const { slotKey = null, auto = false } = opts;
  if (!state.pendingTagStyleId || state.tagWindowRemaining <= 0) {
    return { ok: false, reason: 'no-tag-window' };
  }
  const styleId = state.pendingTagStyleId;
  const verb = TAG_IN_VERBS[styleId];
  if (!verb) return { ok: false, reason: 'no-verb' };

  if (!auto && slotKey && slotKey !== verb.slot && slotKey !== 'J') {
    // Wrong slot during window — ignore (do not consume window)
    return { ok: false, reason: 'wrong-slot' };
  }

  const fighter = getActiveFighter(state);
  const resolved = resolveTagVerb(styleId, fighter);
  if (!resolved) return { ok: false, reason: 'resolve-failed' };

  if (resolved.resourceCost > 0 && !resolved.usedFallback) {
    fighter.classResource = Math.max(0, fighter.classResource - resolved.resourceCost);
  }

  const target = state.lockOnEnabled
    ? getEnemy(state, state.lockedTargetId)
    : getEnemy(state, nearestLivingEnemyId(state, fighter.position));

  if (target && target.living && resolved.finalDamage > 0) {
    target.hp = Math.max(0, target.hp - resolved.finalDamage);
    if (target.hp <= 0) target.living = false;
  }

  state.lastTagResult = {
    styleId,
    ...resolved,
    targetId: target?.id ?? null,
  };
  state.pendingTagStyleId = null;
  state.tagWindowRemaining = 0;
  pushLog(
    state,
    `Tag-in ${resolved.name} (${resolved.slot}) · ${resolved.damageMult}× → ${resolved.finalDamage} dmg`,
  );
  return { ok: true, tag: state.lastTagResult };
}

/**
 * Auto-cast tag at end of hop (spec: tag resolves after position hop + camera decision).
 */
export function resolveArmedTag(state) {
  if (!state.pendingTagStyleId || state.tagWindowRemaining <= 0) return { ok: false };
  return fireTagIn(state, { auto: true });
}

export function triggerKoHandoff(state, opts = {}) {
  const active = getActiveFighter(state);
  if (!active) return { ok: false, reason: 'no-active' };
  active.hp = 0;
  active.living = false;
  active.ko = true;
  active.behavior = 'ko';

  const living = livingActiveSquad(state).filter((f) => f.id !== active.id);
  let next = living[0] ?? null;

  // Bench backfill into emptied slot without tag-in
  if (!next) {
    const bench = livingBench(state)[0];
    if (bench) {
      const slot = state.activeSquadIds.indexOf(active.id);
      if (slot >= 0) {
        confirmRadialPromote(state, bench.id, slot, { koHandoff: true });
        // confirm may have swapped; ensure KO path
      }
      next = getFighter(state, bench.id);
    }
  }

  if (!next) {
    pushLog(state, 'Whole squad down — defeat');
    return { ok: false, reason: 'defeat' };
  }

  // Place next at KO position for readable handoff
  if (opts.keepPosition !== false) {
    next.position = clonePos(active.position);
  }

  const result = attemptSwap(state, next.id, {
    playerInitiated: false,
    koHandoff: true,
    source: 'ko-handoff',
  });
  state.pendingTagStyleId = null;
  state.tagWindowRemaining = 0;
  pushLog(state, `KO handoff → ${next.name} (CD bypass · hard cut · no tag)`);
  return result;
}

export function setUltimateLock(state, active) {
  state.ultimateCutsceneActive = !!active;
  if (active) pushLog(state, 'Ultimate cutscene — swaps blocked');
}

export function toggleLock(state) {
  state.lockOnEnabled = !state.lockOnEnabled;
  if (state.lockOnEnabled) {
    const active = getActiveFighter(state);
    if (!getEnemy(state, state.lockedTargetId)?.living) {
      state.lockedTargetId = nearestLivingEnemyId(state, active.position, { bossPriority: true });
    }
    pushLog(state, `Lock ON → ${state.lockedTargetId}`);
  } else {
    state.freeAimYaw = state.cameraYaw;
    pushLog(state, 'Free Aim — Lock Off');
  }
  return { lockOnEnabled: state.lockOnEnabled, lockedTargetId: state.lockedTargetId };
}

export function tickCameraBlend(state, dtMs) {
  if (!state.cameraBlendActive) {
    const active = getActiveFighter(state);
    if (active) {
      state.cameraFocus.x = active.position.x;
      state.cameraFocus.y = active.position.y;
      state.cameraFocus.z = active.position.z;
    }
    return { settled: true, mode: state.cameraSwapMode };
  }

  state.cameraBlendElapsedMs += dtMs;
  const t = clamp(state.cameraBlendElapsedMs / SWAP.cameraBlendSettleMs, 0, 1);
  // Smoothstep damp
  const s = t * t * (3 - 2 * t);
  const target = state.cameraFocusTarget;
  const from = state.cameraFocus;
  // Blend from previous focus snapshot — store blendFrom on swap start
  if (!state._blendFrom) state._blendFrom = clonePos(from);
  state.cameraFocus = {
    x: state._blendFrom.x + (target.x - state._blendFrom.x) * s,
    y: state._blendFrom.y + (target.y - state._blendFrom.y) * s,
    z: state._blendFrom.z + (target.z - state._blendFrom.z) * s,
  };

  const err = distanceXZ(state.cameraFocus, target);
  if (t >= 1 || err <= SWAP.cameraSettleToleranceMeters) {
    state.cameraFocus = clonePos(target);
    state.cameraBlendActive = false;
    state.cameraBlendElapsedMs = SWAP.cameraBlendSettleMs;
    state._blendFrom = null;
    return { settled: true, settleMs: state.cameraBlendElapsedMs, mode: 'blend', errorM: err };
  }
  return { settled: false, settleMs: state.cameraBlendElapsedMs, mode: 'blend', errorM: err };
}

export function tickSwapState(state, dt, input = {}) {
  const dtMs = dt * 1000;
  state.timeMs += dtMs;

  if (state.globalCooldownRemaining > 0) {
    state.globalCooldownRemaining = Math.max(0, state.globalCooldownRemaining - dt);
  }
  if (state.tagWindowRemaining > 0) {
    state.tagWindowRemaining = Math.max(0, state.tagWindowRemaining - dt);
    if (state.tagWindowRemaining <= 0) {
      state.pendingTagStyleId = null;
    }
  }
  if (state.hitStunRemaining > 0) {
    state.hitStunRemaining = Math.max(0, state.hitStunRemaining - dt);
    if (state.hitStunRemaining <= 0 && state.queuedSwap) {
      const q = state.queuedSwap;
      state.queuedSwap = null;
      attemptSwap(state, q.targetCrewId, q.opts);
    }
  }

  // Tick fighters
  for (const f of state.fighters) {
    if (f.attackCooldown > 0) f.attackCooldown = Math.max(0, f.attackCooldown - dt);
    if (f.dodgeDashTimer > 0) f.dodgeDashTimer = Math.max(0, f.dodgeDashTimer - dt);
    if (f.dodgeIFrames > 0) f.dodgeIFrames = Math.max(0, f.dodgeIFrames - dt);

    if (f.id === state.activeCrewId) {
      // Player locomotion
      if (f.grounded === false || f.airborne) {
        f.jumpVel -= 18 * dt;
        f.position.y += f.jumpVel * dt;
        if (f.position.y <= 0) {
          f.position.y = 0;
          f.jumpVel = 0;
          f.grounded = true;
          f.airborne = false;
        }
      }
      const spd = 6;
      f.velocity.x = (input.moveX ?? 0) * spd;
      f.velocity.z = (input.moveZ ?? 0) * spd;
      f.position.x += f.velocity.x * dt;
      f.position.z += f.velocity.z * dt;
    } else if (f.behavior === 'combat' && f.living && !f.ko) {
      // Simple AI stance toward preferred target / engagement band
      const target =
        getEnemy(state, f.preferredTargetId) ||
        getEnemy(state, nearestLivingEnemyId(state, f.position));
      if (target && target.living) {
        const band = f.engagementBand ?? { desiredDist: 3 };
        const d = distanceXZ(f.position, target);
        const desired = band.desiredDist;
        if (d > desired + 0.4) {
          const dx = target.x - f.position.x;
          const dz = target.z - f.position.z;
          const len = Math.hypot(dx, dz) || 1;
          f.position.x += (dx / len) * 3.2 * dt;
          f.position.z += (dz / len) * 3.2 * dt;
        } else if (d < (band.kiteFloor ?? 1)) {
          const dx = f.position.x - target.x;
          const dz = f.position.z - target.z;
          const len = Math.hypot(dx, dz) || 1;
          f.position.x += (dx / len) * 2.5 * dt;
          f.position.z += (dz / len) * 2.5 * dt;
        }
      }
    }
  }

  tickCameraBlend(state, dtMs);

  // Keep focus target on active when not blending
  const active = getActiveFighter(state);
  if (active && !state.cameraBlendActive) {
    state.cameraFocusTarget = clonePos(active.position);
    state.cameraFocus = clonePos(active.position);
  } else if (active && state.cameraBlendActive) {
    state.cameraFocusTarget = clonePos(active.position);
  }

  return state;
}

export function tryJump(state) {
  const f = getActiveFighter(state);
  if (!f || !f.grounded) return { ok: false };
  f.grounded = false;
  f.airborne = true;
  f.jumpVel = 7.5;
  f.position.y = 0.05;
  return { ok: true };
}

export function tryDodge(state) {
  const f = getActiveFighter(state);
  if (!f || f.dodgeCharges <= 0) return { ok: false };
  f.dodgeCharges -= 1;
  f.dodgeDashTimer = 0.28;
  f.dodgeIFrames = 0.28;
  return { ok: true, charges: f.dodgeCharges };
}

/**
 * Input parity: map device actions to the same swap intents.
 */
export function mapInputAction(action, device = 'keyboard') {
  const table = {
    'slot-1': { keyboard: 'Digit1', touch: 'squad-card-1', gamepad: 'dpadUp' },
    'slot-2': { keyboard: 'Digit2', touch: 'squad-card-2', gamepad: 'dpadRight' },
    'slot-3': { keyboard: 'Digit3', touch: 'squad-card-3', gamepad: 'dpadDown' },
    'slot-4': { keyboard: 'Digit4', touch: 'squad-card-4', gamepad: 'dpadLeft' },
    'cycle-next': { keyboard: 'Tab', touch: 'cycle-next-btn', gamepad: 'RB' },
    'cycle-prev': { keyboard: 'Shift+Tab', touch: 'cycle-prev-btn', gamepad: 'LB' },
    'bench-hold': { keyboard: 'Tab-hold', touch: 'overflow-hold', gamepad: 'Back-hold' },
  };
  const row = table[action];
  if (!row) return null;
  return { action, device, binding: row[device], parity: Object.keys(row) };
}

export function inputParityComplete() {
  const actions = ['slot-1', 'slot-2', 'slot-3', 'slot-4', 'cycle-next', 'cycle-prev', 'bench-hold'];
  const devices = ['keyboard', 'touch', 'gamepad'];
  const missing = [];
  for (const a of actions) {
    for (const d of devices) {
      const m = mapInputAction(a, d);
      if (!m?.binding) missing.push(`${a}/${d}`);
    }
  }
  return { ok: missing.length === 0, missing, actions, devices };
}

export function getDebugOverlay(state) {
  return {
    lastSwapDistanceM: state.lastSwapDistanceM,
    cameraSwapMode: state.cameraSwapMode,
    cameraSwapSettleMs: state.cameraSwapSettleMs,
    cameraBlendElapsedMs: state.cameraBlendElapsedMs,
    globalCooldownRemaining: state.globalCooldownRemaining,
    tagWindowRemaining: state.tagWindowRemaining,
    lockOnEnabled: state.lockOnEnabled,
    lockedTargetId: state.lockedTargetId,
    forceCutCamera: state.forceCutCamera,
    cooldownEnabled: state.cooldownEnabled,
    tagInEnabled: state.tagInEnabled,
    inputDevice: state.inputDevice,
    radialOpen: state.radialOpen,
    area: state.area,
    mode: state.mode,
  };
}

export function switchArea(state, area) {
  state.area = area === 'boss-ring' ? 'boss-ring' : 'skirmish';
  if (state.area === 'boss-ring') {
    state.lockedTargetId = 'boss-dummy';
    state.lockOnEnabled = true;
    pushLog(state, 'Boss-Lock Dummy Ring — auto-lock Titan');
  } else {
    state.lockedTargetId = 'dummy-a';
    pushLog(state, 'Skirmish Pad');
  }
}

export function damageActive(state, amount) {
  const f = getActiveFighter(state);
  if (!f) return;
  f.hp = Math.max(0, f.hp - amount);
  if (f.hp <= 0) {
    triggerKoHandoff(state);
  }
}
