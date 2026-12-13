/**
 * Pure boss-encounter logic for C1-5 proto.
 * Telegraph geometry, dodge cadence, aerial kit, stagger/break,
 * Ultimate meter + cutscene lifecycle. No DOM / Three.js.
 */

import {
  ARENA,
  DODGE,
  AERIAL,
  STAGGER,
  ULTIMATE,
  CADENCE,
  PLAYER,
  PHASES,
  TELEGRAPHS,
  VANE,
  ULTIMATE_STYLES,
  STYLE_IDS,
  HALF_ANGLE,
  getPhaseForHpRatio,
  pickTelegraphId,
} from './bossSpec.js';

export {
  ARENA,
  DODGE,
  AERIAL,
  STAGGER,
  ULTIMATE,
  CADENCE,
  PLAYER,
  PHASES,
  TELEGRAPHS,
  VANE,
  ULTIMATE_STYLES,
  STYLE_IDS,
  HALF_ANGLE,
  getPhaseForHpRatio,
  pickTelegraphId,
};

export function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

export function distanceXZ(a, b) {
  const dx = (a.x ?? 0) - (b.x ?? 0);
  const dz = (a.z ?? 0) - (b.z ?? 0);
  return Math.hypot(dx, dz);
}

export function angleDelta(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function facingToward(from, to) {
  return Math.atan2(to.x - from.x, to.z - from.z);
}

/** Normalize yaw so 0 faces +Z (Three.js convention used in proto). */
export function normalizeYaw(yaw) {
  let y = yaw;
  while (y > Math.PI) y -= Math.PI * 2;
  while (y < -Math.PI) y += Math.PI * 2;
  return y;
}

// ---------------------------------------------------------------------------
// Telegraph hit tests (normative geometry — fix G4)
// ---------------------------------------------------------------------------

/**
 * Ring: disk on ground plane. Airborne clear if playerY > bossY + ringClearHeight.
 */
export function isInsideRing(playerPos, origin, radius, opts = {}) {
  const bossY = opts.bossY ?? 0;
  const clearH = opts.ringClearHeight ?? AERIAL.ringClearHeight;
  const playerY = playerPos.y ?? 0;
  if (playerY > bossY + clearH) return false;
  return distanceXZ(playerPos, origin) <= radius;
}

/**
 * Cone: radius + halfAngle. Mesh arc must equal 2 * halfAngle.
 * High double-jump clears if playerY > bossY + coneHighClearHeight.
 */
export function isInsideCone(playerPos, origin, facingYaw, radius, halfAngle, opts = {}) {
  const bossY = opts.bossY ?? 0;
  const clearH = opts.coneHighClearHeight ?? AERIAL.coneHighClearHeight;
  const playerY = playerPos.y ?? 0;
  if (playerY > bossY + clearH) return false;
  const dist = distanceXZ(playerPos, origin);
  if (dist > radius) return false;
  if (dist < 0.05) return true;
  const toPlayer = facingToward(origin, playerPos);
  return Math.abs(angleDelta(toPlayer, facingYaw)) <= (halfAngle ?? HALF_ANGLE);
}

/**
 * Wave: annular band. progress 0..1 expands outer edge to radius.
 * Safe inside hollow; airborne above waveClearHeight clears.
 */
export function isInsideWave(playerPos, origin, radius, progress, bandWidth, opts = {}) {
  const clearH = opts.waveClearHeight ?? AERIAL.waveClearHeight;
  const playerY = playerPos.y ?? 0;
  if (playerY > clearH) return false;
  const bw = bandWidth ?? 0.9;
  const p = clamp(progress, 0, 1);
  const outer = radius * p;
  const inner = Math.max(0, outer - bw);
  const dist = distanceXZ(playerPos, origin);
  return dist >= inner && dist <= outer;
}

/**
 * Unified hit test for an active telegraph.
 * @param {object} telegraph — runtime telegraph with style, origin, etc.
 * @param {object} playerPos — {x,y,z}
 * @param {object} [opts]
 */
export function isInsideTelegraph(telegraph, playerPos, opts = {}) {
  if (!telegraph) return false;
  const origin = telegraph.origin ?? { x: 0, y: 0, z: 0 };
  const radius = telegraph.radius ?? 5.8;
  const style = telegraph.style;

  if (style === 'ring') {
    return isInsideRing(playerPos, origin, radius, opts);
  }
  if (style === 'cone') {
    return isInsideCone(
      playerPos,
      origin,
      telegraph.facingYaw ?? 0,
      radius,
      telegraph.halfAngle ?? HALF_ANGLE,
      opts,
    );
  }
  if (style === 'wave') {
    const progress =
      telegraph.waveProgress != null
        ? telegraph.waveProgress
        : telegraph.segment === 'active'
          ? clamp(telegraph.segmentElapsed / Math.max(0.001, telegraph.activeSeconds), 0, 1)
          : telegraph.segment === 'windup'
            ? 0
            : 1;
    return isInsideWave(playerPos, origin, radius, progress, telegraph.bandWidth, opts);
  }
  return false;
}

/** Cone visual arc (radians) must match hit arc. */
export function coneVisualFullAngle(halfAngle = HALF_ANGLE) {
  return halfAngle * 2;
}

// ---------------------------------------------------------------------------
// Encounter runtime factory
// ---------------------------------------------------------------------------

export function createPlayerState(overrides = {}) {
  return {
    x: overrides.x ?? -6,
    y: overrides.y ?? 0,
    z: overrides.z ?? 0,
    vx: 0,
    vy: 0,
    vz: 0,
    facing: 0,
    hp: PLAYER.maxHp,
    maxHp: PLAYER.maxHp,
    stamina: PLAYER.maxStamina,
    maxStamina: PLAYER.maxStamina,
    grounded: true,
    jumpsUsed: 0,
    airDashesUsed: 0,
    dodgeCharges: 2,
    maxDodgeCharges: 2,
    dodgeChargeRegen: 0,
    iframeRemaining: 0,
    dodgeRecoveryRemaining: 0,
    hitStunRemaining: 0,
    invulnRemaining: 0,
    attacking: false,
    attackCooldown: 0,
    flipActive: false,
    midAirHoverRemaining: 0,
    styleId: overrides.styleId ?? 'twin-tide-bladesman',
    ...overrides,
  };
}

export function createBossState(overrides = {}) {
  return {
    x: overrides.x ?? 4,
    y: overrides.y ?? 0,
    z: overrides.z ?? 0,
    facing: Math.PI, // face player (toward -X initially)
    hp: VANE.maxHp,
    maxHp: VANE.maxHp,
    phaseIndex: 1,
    invulnRemaining: 0,
    moveSpeed: 2.4,
    attackCooldown: 1.0,
    chainCount: 0,
    idleForcedRemaining: 0,
    turnRateMult: 1,
    hyperArmor: false,
    ...overrides,
  };
}

export function createEncounterState(overrides = {}) {
  return {
    arena: { ...ARENA.center, ...ARENA },
    player: createPlayerState(overrides.player),
    boss: createBossState(overrides.boss),
    staggerGauge: 0,
    staggerMax: STAGGER.staggerMax,
    breakWindowRemaining: 0,
    ultimateMeter: 0,
    ultimateReady: false,
    ultimateCutsceneActive: false,
    ultimateCutsceneRemaining: 0,
    ultimateStyleId: overrides.ultimateStyleId ?? 'twin-tide-bladesman',
    activeTelegraph: null,
    lockOnEnabled: true,
    lockedTargetId: 'boss',
    preUltCamera: null,
    preUltSnapshot: null,
    timersPaused: false,
    softTetherWarning: false,
    combatLog: [],
    time: 0,
    victory: false,
    defeat: false,
    entryComplete: true,
    ...overrides,
  };
}

export function pushLog(state, msg) {
  state.combatLog.unshift({ t: state.time, msg });
  if (state.combatLog.length > 40) state.combatLog.length = 40;
}

// ---------------------------------------------------------------------------
// Stagger / Break
// ---------------------------------------------------------------------------

export function addStagger(state, amount) {
  if (state.boss.invulnRemaining > 0) return false;
  if (state.breakWindowRemaining > 0) return false; // locked at 0 during break
  state.staggerGauge = clamp(state.staggerGauge + amount, 0, state.staggerMax);
  if (state.staggerGauge >= state.staggerMax) {
    openBreakWindow(state);
    return true;
  }
  return false;
}

export function openBreakWindow(state) {
  state.staggerGauge = 0;
  state.breakWindowRemaining = STAGGER.breakDurationSeconds;
  addUltimate(state, ULTIMATE.build.breakOpened);
  // Cancel active telegraph safely
  if (state.activeTelegraph) {
    state.activeTelegraph = null;
  }
  state.boss.attackCooldown = Math.max(state.boss.attackCooldown, 0.5);
  state.boss.hyperArmor = false;
  pushLog(state, 'BREAK! Punish window open');
}

export function tickBreak(state, dt) {
  if (state.breakWindowRemaining <= 0) return;
  state.breakWindowRemaining = Math.max(0, state.breakWindowRemaining - dt);
  if (state.breakWindowRemaining <= 0) {
    pushLog(state, 'Break window closed');
  }
}

export function damageMultiplier(state) {
  return state.breakWindowRemaining > 0 ? STAGGER.breakDamageMultiplier : 1;
}

// ---------------------------------------------------------------------------
// Ultimate meter + cutscene
// ---------------------------------------------------------------------------

export function addUltimate(state, amount) {
  if (state.ultimateCutsceneActive) return;
  state.ultimateMeter = clamp(state.ultimateMeter + amount, 0, ULTIMATE.max);
  state.ultimateReady = state.ultimateMeter >= ULTIMATE.max;
}

export function fillUltimateForTest(state) {
  state.ultimateMeter = ULTIMATE.max;
  state.ultimateReady = true;
}

export function canTriggerUltimate(state) {
  if (!state.ultimateReady || state.ultimateMeter < ULTIMATE.max) return false;
  if (state.ultimateCutsceneActive) return false;
  if (state.boss.invulnRemaining > 0) return false;
  if (state.player.hitStunRemaining > 0) return false;
  if (state.victory || state.defeat) return false;
  return true;
}

/**
 * Begin Ultimate cutscene: snapshot camera/lock, freeze timers, invuln both.
 */
export function beginUltimateCutscene(state, cameraSnapshot = null) {
  if (!canTriggerUltimate(state)) return { ok: false, reason: 'not-ready' };
  const style = ULTIMATE_STYLES[state.ultimateStyleId] ?? ULTIMATE_STYLES['twin-tide-bladesman'];

  state.preUltCamera = cameraSnapshot ?? {
    lockOnEnabled: state.lockOnEnabled,
    lockedTargetId: state.lockedTargetId,
    cameraYaw: 0,
    cameraPitch: 0.35,
    cameraZoom: 14,
  };
  state.preUltSnapshot = {
    playerPos: { x: state.player.x, y: state.player.y, z: state.player.z },
    bossTimers: {
      attackCooldown: state.boss.attackCooldown,
      invulnRemaining: state.boss.invulnRemaining,
    },
    telegraph: state.activeTelegraph ? { ...state.activeTelegraph } : null,
    breakWindowRemaining: state.breakWindowRemaining,
  };

  state.ultimateCutsceneActive = true;
  state.ultimateCutsceneRemaining = style.duration;
  state.timersPaused = true;
  state.player.invulnRemaining = Math.max(state.player.invulnRemaining, style.duration);
  state.boss.invulnRemaining = Math.max(state.boss.invulnRemaining, style.duration);
  // Pause telegraph: freeze segment clock by flag; do not deal damage during cutscene
  if (state.activeTelegraph) {
    state.activeTelegraph.paused = true;
  }
  pushLog(state, `ULTIMATE: ${style.label}`);
  return { ok: true, style };
}

/**
 * Apply guaranteed Ultimate hit at impact frame (mid-cutscene or on exit).
 */
export function resolveUltimateHit(state) {
  const style = ULTIMATE_STYLES[state.ultimateStyleId] ?? ULTIMATE_STYLES['twin-tide-bladesman'];
  const mult = damageMultiplier(state);
  const dmg = Math.round(style.damage * mult);
  // Guaranteed hit — skip miss; pierce boss invuln from cutscene for this resolve only
  const prevInvuln = state.boss.invulnRemaining;
  state.boss.invulnRemaining = 0;
  applyDamageToBoss(state, dmg, { guaranteed: true, source: 'ultimate' });
  state.boss.invulnRemaining = prevInvuln;
  if (state.breakWindowRemaining <= 0) {
    addStagger(state, style.stagger);
  }
  if (style.partyHeal) {
    state.player.hp = clamp(state.player.hp + style.partyHeal, 0, state.player.maxHp);
  }
  pushLog(state, `Ultimate hit ${dmg} (${style.label})`);
  return dmg;
}

/**
 * Exit cleanup: meter 0, restore lock/camera flags, resume timers, flush phantom input.
 * Returns restore payload for the game/camera layer.
 */
export function endUltimateCutscene(state) {
  if (!state.ultimateCutsceneActive) return null;

  // Ensure hit applied once
  if (!state._ultimateHitApplied) {
    resolveUltimateHit(state);
  }
  state._ultimateHitApplied = false;

  state.ultimateMeter = 0;
  state.ultimateReady = false;
  state.ultimateCutsceneActive = false;
  state.ultimateCutsceneRemaining = 0;
  state.timersPaused = false;

  // Snap player back if cinematic drifted
  if (state.preUltSnapshot?.playerPos) {
    state.player.x = state.preUltSnapshot.playerPos.x;
    state.player.z = state.preUltSnapshot.playerPos.z;
    // Keep grounded unless they were airborne intentionally — land cleanly
    if (state.player.y < 0.05) {
      state.player.y = 0;
      state.player.grounded = true;
      state.player.jumpsUsed = 0;
      state.player.airDashesUsed = 0;
    }
  }

  if (state.activeTelegraph?.paused) {
    state.activeTelegraph.paused = false;
  }

  // Clear cutscene invuln leftovers; leave a brief grace only if boss phase invuln remains
  state.player.invulnRemaining = 0;
  // Boss invuln: restore pre-cutscene phase invuln only (not cutscene padding)
  if (state.preUltSnapshot) {
    state.boss.invulnRemaining = state.preUltSnapshot.bossTimers.invulnRemaining;
  } else {
    state.boss.invulnRemaining = 0;
  }

  const restore = {
    lockOnEnabled: state.preUltCamera?.lockOnEnabled ?? true,
    lockedTargetId: state.boss.hp > 0 ? 'boss' : null,
    cameraYaw: state.preUltCamera?.cameraYaw ?? 0,
    cameraPitch: state.preUltCamera?.cameraPitch ?? 0.35,
    cameraZoom: state.preUltCamera?.cameraZoom ?? 14,
    flushInput: true,
  };

  // Re-assert lock on boss if alive
  if (state.boss.hp > 0) {
    state.lockOnEnabled = restore.lockOnEnabled !== false ? true : false;
    if (state.lockOnEnabled) {
      state.lockedTargetId = 'boss';
    }
  } else {
    state.lockOnEnabled = false;
    state.lockedTargetId = null;
  }

  state.preUltCamera = null;
  state.preUltSnapshot = null;
  pushLog(state, 'Ultimate ended — battle resumed');
  return restore;
}

export function tickUltimateCutscene(state, dt) {
  if (!state.ultimateCutsceneActive) return null;
  state.ultimateCutsceneRemaining -= dt;
  const style = ULTIMATE_STYLES[state.ultimateStyleId];
  const total = style?.duration ?? 3.2;
  const elapsed = total - state.ultimateCutsceneRemaining;
  // Impact at ~55% of cutscene
  if (!state._ultimateHitApplied && elapsed >= total * 0.55) {
    resolveUltimateHit(state);
    state._ultimateHitApplied = true;
  }
  if (state.ultimateCutsceneRemaining <= 0) {
    return endUltimateCutscene(state);
  }
  return null;
}

// ---------------------------------------------------------------------------
// Damage
// ---------------------------------------------------------------------------

export function applyDamageToBoss(state, rawDamage, opts = {}) {
  if (state.boss.hp <= 0) return 0;
  if (!opts.guaranteed && state.boss.invulnRemaining > 0) return 0;
  const defense = state.breakWindowRemaining > 0 ? Math.max(0, VANE.defense - 4) : VANE.defense;
  const mult = opts.guaranteed ? damageMultiplier(state) : damageMultiplier(state);
  // For non-ultimate, mult already in caller often; apply once here for basics
  const dmg = Math.max(1, Math.round(rawDamage * (opts.skipMult ? 1 : opts.guaranteed ? 1 : mult) - defense * 0.15));
  state.boss.hp = Math.max(0, state.boss.hp - dmg);
  checkPhaseTransition(state);
  if (state.boss.hp <= 0) {
    state.victory = true;
    state.activeTelegraph = null;
    pushLog(state, 'Vane Titan defeated!');
  }
  return dmg;
}

export function applyDamageToPlayer(state, rawDamage) {
  if (state.player.iframeRemaining > 0 || state.player.invulnRemaining > 0) return 0;
  if (state.ultimateCutsceneActive) return 0;
  state.player.hp = Math.max(0, state.player.hp - rawDamage);
  state.player.hitStunRemaining = PLAYER.hitStunSeconds;
  state.player.flipActive = false;
  // Cancel aerial flip
  if (state.player.hp <= 0) {
    state.defeat = true;
    pushLog(state, 'Defeat — retry from Phase 1');
  }
  return rawDamage;
}

export function checkPhaseTransition(state) {
  const ratio = state.boss.hp / state.boss.maxHp;
  const next = getPhaseForHpRatio(ratio);
  if (next.index <= state.boss.phaseIndex) return false;

  const prev = state.boss.phaseIndex;
  state.boss.phaseIndex = next.index;
  state.boss.invulnRemaining = next.invulnOnEnterSeconds;
  state.boss.attackCooldown = 1.0;
  state.boss.chainCount = 0;
  state.boss.moveSpeed = 2.4 * next.moveSpeedMult;
  // Cancel telegraph without damage
  state.activeTelegraph = null;
  // End break on transition
  if (state.breakWindowRemaining > 0) {
    state.breakWindowRemaining = 0;
  }
  // Snap boss toward arena center if outside soft tether
  const dist = distanceXZ(state.boss, state.arena);
  if (dist > ARENA.softTetherRadius) {
    const ang = facingToward(state.arena, state.boss);
    state.boss.x = Math.sin(ang) * (ARENA.bossLeashRadius * 0.5);
    state.boss.z = Math.cos(ang) * (ARENA.bossLeashRadius * 0.5);
  }
  pushLog(state, `Phase ${next.index}: ${next.name} — "${next.shout}"`);
  return { from: prev, to: next.index, phase: next };
}

// ---------------------------------------------------------------------------
// Telegraphs
// ---------------------------------------------------------------------------

export function getCurrentPhase(state) {
  return PHASES[state.boss.phaseIndex - 1] ?? PHASES[0];
}

export function armTelegraph(state, telegraphId, facingYaw = null) {
  const spec = TELEGRAPHS[telegraphId];
  if (!spec) return null;
  const phase = getCurrentPhase(state);
  const speedMult = phase.telegraphSpeedMult;
  const windup = spec.windupSeconds * speedMult;
  const yaw =
    facingYaw != null
      ? facingYaw
      : facingToward(state.boss, state.player);

  state.activeTelegraph = {
    id: spec.id,
    name: spec.name,
    style: spec.style,
    radius: spec.radius * (phase.index >= 2 ? 1.2 : 1),
    halfAngle: spec.halfAngle ?? HALF_ANGLE,
    bandWidth: spec.bandWidth ?? 0.9,
    windupSeconds: windup,
    activeSeconds: spec.activeSeconds,
    recoverySeconds: spec.recoverySeconds,
    damage: Math.round(spec.damage * (phase.index === 3 ? 1.25 : 1)),
    origin: { x: state.boss.x, y: 0, z: state.boss.z },
    facingYaw: yaw,
    segment: 'windup',
    segmentElapsed: 0,
    hitResolved: false,
    perfectDodgeGranted: false,
    waveProgress: 0,
    paused: false,
    counterplayHint: spec.counterplayHint,
  };
  state.boss.facing = yaw;
  state.boss.hyperArmor = CADENCE.hyperArmorDuringWindupAndActive;
  state.boss.turnRateMult = 1;
  pushLog(state, `${spec.name} (${spec.style}) windup`);
  return state.activeTelegraph;
}

export function tickTelegraph(state, dt) {
  const t = state.activeTelegraph;
  if (!t || t.paused || state.timersPaused) return;

  t.segmentElapsed += dt;

  if (t.segment === 'windup') {
    if (t.segmentElapsed >= t.windupSeconds) {
      t.segment = 'active';
      t.segmentElapsed = 0;
      t.waveProgress = t.style === 'wave' ? 0 : 1;
      pushLog(state, `${t.name} ACTIVE`);
    }
    return;
  }

  if (t.segment === 'active') {
    if (t.style === 'wave') {
      t.waveProgress = clamp(t.segmentElapsed / Math.max(0.001, t.activeSeconds), 0, 1);
    }
    // Damage check each frame during active (single-hit for ring/cone; wave can tick once)
    const inside = isInsideTelegraph(t, state.player, { bossY: state.boss.y });
    const perfect =
      state.player.iframeRemaining > 0 &&
      state.player.iframeRemaining >= Math.min(DODGE.perfectIframeCoreSeconds, state.player.iframeRemaining);

    if (inside && state.player.iframeRemaining > 0 && !t.perfectDodgeGranted) {
      // Perfect dodge through active frames
      t.perfectDodgeGranted = true;
      addStagger(state, DODGE.perfectDodgeStagger);
      addUltimate(state, DODGE.perfectDodgeUltimate);
      pushLog(state, 'Perfect dodge!');
    } else if (inside && !t.hitResolved && state.player.iframeRemaining <= 0) {
      t.hitResolved = true;
      applyDamageToPlayer(state, t.damage);
      pushLog(state, `Hit by ${t.name} (−${t.damage})`);
    }

    if (t.segmentElapsed >= t.activeSeconds) {
      t.segment = 'recovery';
      t.segmentElapsed = 0;
      state.boss.hyperArmor = false;
      state.boss.turnRateMult = CADENCE.punishRecoveryTurnRateMult;
      pushLog(state, `${t.name} recovery — punish window`);
    }
    return;
  }

  if (t.segment === 'recovery') {
    if (t.segmentElapsed >= t.recoverySeconds) {
      state.activeTelegraph = null;
      state.boss.turnRateMult = 1;
      state.boss.chainCount += 1;
      if (state.boss.chainCount >= CADENCE.maxChainedTelegraphs) {
        state.boss.chainCount = 0;
        state.boss.idleForcedRemaining = CADENCE.forcedIdleAfterChainSeconds;
        state.boss.attackCooldown = CADENCE.forcedIdleAfterChainSeconds;
      } else {
        state.boss.attackCooldown = CADENCE.minIdleBetweenTelegraphsSeconds;
      }
    }
  }
}

export function tryArmNextTelegraph(state) {
  if (state.activeTelegraph) return null;
  if (state.breakWindowRemaining > 0) return null;
  if (state.boss.invulnRemaining > 0) return null;
  if (state.ultimateCutsceneActive || state.timersPaused) return null;
  if (state.boss.attackCooldown > 0) return null;
  if (state.boss.idleForcedRemaining > 0) return null;
  if (state.victory || state.defeat) return null;

  const dist = distanceXZ(state.boss, state.player);
  const phase = getCurrentPhase(state);
  // Only arm if player roughly in engagement range
  const engage = (TELEGRAPHS.anchor_cleave.radius + 2.2) * (phase.index >= 2 ? 1.2 : 1);
  if (dist > engage + 4) {
    // Approach instead
    return null;
  }

  const id = pickTelegraphId(phase, state.boss.chainCount + Math.floor(state.time));
  return armTelegraph(state, id);
}

// ---------------------------------------------------------------------------
// Dodge / stamina / aerial
// ---------------------------------------------------------------------------

export function canGroundDodge(state) {
  const p = state.player;
  if (!p.grounded) return false;
  if (p.dodgeRecoveryRemaining > 0) return false;
  if (p.hitStunRemaining > 0) return false;
  if (p.stamina < DODGE.staminaCost) return false;
  if (p.dodgeCharges < 1) return false;
  if (state.ultimateCutsceneActive) return false;
  return true;
}

export function canMidAirDash(state) {
  const p = state.player;
  if (p.grounded) return false;
  if (p.airDashesUsed >= 1) return false;
  if (p.hitStunRemaining > 0) return false;
  if (p.stamina < DODGE.midAirStaminaCost) return false;
  if (p.dodgeCharges < 1) return false;
  if (state.ultimateCutsceneActive) return false;
  return true;
}

export function startGroundDodge(state, dirX, dirZ, wantsFlip = false) {
  if (!canGroundDodge(state)) return { ok: false };
  const p = state.player;
  p.stamina -= DODGE.staminaCost;
  p.dodgeCharges -= 1;
  const len = Math.hypot(dirX, dirZ) || 1;
  let dx = dirX / len;
  let dz = dirZ / len;
  // Locked-on default: away from boss if no direction
  if (Math.hypot(dirX, dirZ) < 0.1 && state.lockOnEnabled) {
    const away = facingToward(state.boss, p);
    dx = Math.sin(away);
    dz = Math.cos(away);
  }
  p.vx = dx * DODGE.dashSpeed;
  p.vz = dz * DODGE.dashSpeed;
  const iframe = wantsFlip ? DODGE.flipIframeSeconds : DODGE.perfectIframeCoreSeconds;
  p.iframeRemaining = clamp(iframe, DODGE.perfectIframeCoreSeconds, DODGE.maxIframeSeconds);
  if (wantsFlip) {
    p.flipActive = true;
    p.iframeRemaining = DODGE.flipIframeSeconds;
    p.vy = AERIAL.jumpImpulse * 0.75;
    p.grounded = false;
    p.jumpsUsed = Math.max(p.jumpsUsed, 1);
  }
  p.dodgeRecoveryRemaining = wantsFlip ? DODGE.flipRecoverySeconds : DODGE.recoverySeconds;
  p.dodgeDashRemaining = DODGE.dashDuration;
  return { ok: true, flip: wantsFlip, iframe: p.iframeRemaining };
}

export function startMidAirDash(state, dirX, dirZ) {
  if (!canMidAirDash(state)) return { ok: false };
  const p = state.player;
  p.stamina -= DODGE.midAirStaminaCost;
  p.dodgeCharges -= 1;
  p.airDashesUsed += 1;
  const len = Math.hypot(dirX, dirZ) || 1;
  let dx = dirX / len;
  let dz = dirZ / len;
  if (Math.hypot(dirX, dirZ) < 0.1 && state.lockOnEnabled) {
    const away = facingToward(state.boss, p);
    dx = Math.sin(away);
    dz = Math.cos(away);
  }
  p.vx = dx * DODGE.midAirDashSpeed;
  p.vz = dz * DODGE.midAirDashSpeed;
  p.iframeRemaining = DODGE.midAirIframeSeconds;
  p.midAirHoverRemaining = AERIAL.midAirHoverSeconds;
  p.dodgeDashRemaining = DODGE.dashDuration * 0.85;
  return { ok: true, iframe: p.iframeRemaining };
}

export function tryJump(state) {
  const p = state.player;
  if (state.ultimateCutsceneActive || p.hitStunRemaining > 0) return { ok: false };
  if (p.grounded) {
    p.grounded = false;
    p.vy = AERIAL.jumpImpulse;
    p.jumpsUsed = 1;
    return { ok: true, kind: 'jump' };
  }
  if (p.jumpsUsed < 2) {
    p.vy = AERIAL.jumpImpulse * AERIAL.doubleJumpImpulseMult;
    p.jumpsUsed = 2;
    return { ok: true, kind: 'double-jump' };
  }
  return { ok: false };
}

/**
 * Acrobatic flip: double-jump + dodge within 0.1s, or grounded dodge+forward into jump.
 */
export function tryAcrobaticFlip(state, dirX, dirZ) {
  const p = state.player;
  if (state.ultimateCutsceneActive) return { ok: false };
  // Grounded path: dodge with forward intent + jump impulse
  if (p.grounded && canGroundDodge(state)) {
    return startGroundDodge(state, dirX, dirZ, true);
  }
  // Air path: if recently double-jumped, allow flip via mid-air dash with extended i-frames
  if (!p.grounded && p.jumpsUsed >= 2 && canMidAirDash(state)) {
    const r = startMidAirDash(state, dirX, dirZ);
    if (r.ok) {
      p.flipActive = true;
      p.iframeRemaining = DODGE.flipIframeSeconds;
      p.vy = Math.max(p.vy, AERIAL.jumpImpulse * 0.4);
      return { ok: true, flip: true, iframe: p.iframeRemaining };
    }
  }
  return { ok: false };
}

export function playerBasicAttack(state) {
  const p = state.player;
  if (p.attackCooldown > 0 || p.hitStunRemaining > 0 || state.ultimateCutsceneActive) {
    return { ok: false };
  }
  p.attackCooldown = PLAYER.attackCooldown;
  const reach = PLAYER.attackReach + VANE.hurtboxRadius;
  const dist = distanceXZ(p, state.boss);
  if (dist > reach) return { ok: false, reason: 'out-of-range' };
  // Facing check soft
  const dmg = applyDamageToBoss(state, PLAYER.attackDamage, { skipMult: false });
  addStagger(state, STAGGER.gains.basicHit);
  addUltimate(state, ULTIMATE.build.basicHit);
  pushLog(state, `Hit Vane for ${dmg}`);
  return { ok: true, damage: dmg };
}

// ---------------------------------------------------------------------------
// Arena containment
// ---------------------------------------------------------------------------

export function clampToArena(entity, hardRadius = ARENA.hardRadius) {
  const dist = Math.hypot(entity.x, entity.z);
  if (dist > hardRadius) {
    const s = hardRadius / dist;
    entity.x *= s;
    entity.z *= s;
    return true;
  }
  return false;
}

export function updateSoftTether(state) {
  const dist = distanceXZ(state.player, state.arena);
  state.softTetherWarning = dist > ARENA.softTetherRadius;
  return state.softTetherWarning
    ? { speedMult: 0.55, warning: true }
    : { speedMult: 1, warning: false };
}

// ---------------------------------------------------------------------------
// Lock-on
// ---------------------------------------------------------------------------

export function enableBossLock(state) {
  state.lockOnEnabled = true;
  state.lockedTargetId = 'boss';
}

export function disableBossLock(state) {
  state.lockOnEnabled = false;
  // Keep lockedTargetId for snap-back priority
}

export function toggleBossLock(state) {
  if (state.lockOnEnabled) {
    disableBossLock(state);
    return { lockOnEnabled: false };
  }
  enableBossLock(state);
  return { lockOnEnabled: true, snapBack: true };
}

export function bossFramingZoom(baseZoom = 12) {
  const bossScaleBonus = 4;
  return clamp(baseZoom + bossScaleBonus, 10, 22);
}

export function lookAtMidpoint(player, boss, playerBias = 0.35) {
  return {
    x: player.x * (0.5 + playerBias * 0.5) + boss.x * (0.5 - playerBias * 0.5),
    y: (player.y + boss.y) * 0.5 + 1.2,
    z: player.z * (0.5 + playerBias * 0.5) + boss.z * (0.5 - playerBias * 0.5),
  };
}

// ---------------------------------------------------------------------------
// Simulation tick
// ---------------------------------------------------------------------------

export function tickPlayerMovement(state, dt, input = {}) {
  if (state.ultimateCutsceneActive) return;
  const p = state.player;
  const tether = updateSoftTether(state);
  const speed =
    PLAYER.moveSpeed *
    tether.speedMult *
    (p.dodgeRecoveryRemaining > 0 && p.grounded ? 0.45 : 1);

  if (p.hitStunRemaining > 0) {
    p.hitStunRemaining = Math.max(0, p.hitStunRemaining - dt);
  }

  // Horizontal move (unless in dash)
  if ((p.dodgeDashRemaining ?? 0) <= 0 && p.hitStunRemaining <= 0) {
    const mx = (input.moveX ?? 0);
    const mz = (input.moveZ ?? 0);
    const len = Math.hypot(mx, mz);
    if (len > 0.01) {
      p.vx = (mx / len) * speed;
      p.vz = (mz / len) * speed;
      if (!state.lockOnEnabled) {
        p.facing = Math.atan2(mx, mz);
      }
    } else {
      p.vx *= Math.pow(0.01, dt);
      p.vz *= Math.pow(0.01, dt);
    }
  } else if ((p.dodgeDashRemaining ?? 0) > 0) {
    p.dodgeDashRemaining -= dt;
  }

  if (state.lockOnEnabled) {
    p.facing = facingToward(p, state.boss);
  }

  p.x += p.vx * dt;
  p.z += p.vz * dt;
  clampToArena(p);

  // Vertical
  if (!p.grounded || p.y > 0) {
    const gMult = p.midAirHoverRemaining > 0 ? AERIAL.midAirHoverGravityMult : 1;
    if (p.midAirHoverRemaining > 0) p.midAirHoverRemaining -= dt;
    p.vy -= AERIAL.gravity * gMult * dt;
    p.y += p.vy * dt;
    if (p.y <= 0) {
      p.y = 0;
      p.vy = 0;
      p.grounded = true;
      p.jumpsUsed = 0;
      p.airDashesUsed = 0;
      if (p.flipActive) {
        p.dodgeRecoveryRemaining = Math.max(p.dodgeRecoveryRemaining, DODGE.flipRecoverySeconds);
        p.flipActive = false;
      }
    } else {
      p.grounded = false;
    }
  }

  if (p.iframeRemaining > 0) p.iframeRemaining = Math.max(0, p.iframeRemaining - dt);
  if (p.invulnRemaining > 0) p.invulnRemaining = Math.max(0, p.invulnRemaining - dt);
  if (p.dodgeRecoveryRemaining > 0) p.dodgeRecoveryRemaining = Math.max(0, p.dodgeRecoveryRemaining - dt);
  if (p.attackCooldown > 0) p.attackCooldown = Math.max(0, p.attackCooldown - dt);

  // Stamina regen
  if (p.stamina < p.maxStamina) {
    p.stamina = clamp(p.stamina + PLAYER.staminaRegenPerSec * dt, 0, p.maxStamina);
  }
  // Dodge charge regen (slower in boss mode)
  if (p.dodgeCharges < p.maxDodgeCharges) {
    p.dodgeChargeRegen += dt / DODGE.chargeRechargeMult;
    if (p.dodgeChargeRegen >= 1.4) {
      p.dodgeChargeRegen = 0;
      p.dodgeCharges += 1;
    }
  }
}

export function tickBossAI(state, dt) {
  if (state.ultimateCutsceneActive || state.timersPaused) return;
  if (state.victory || state.defeat) return;

  if (state.boss.invulnRemaining > 0) {
    state.boss.invulnRemaining = Math.max(0, state.boss.invulnRemaining - dt);
  }
  if (state.boss.idleForcedRemaining > 0) {
    state.boss.idleForcedRemaining = Math.max(0, state.boss.idleForcedRemaining - dt);
  }
  if (state.boss.attackCooldown > 0) {
    state.boss.attackCooldown = Math.max(0, state.boss.attackCooldown - dt);
  }

  // During break: pause AI
  if (state.breakWindowRemaining > 0) {
    tickBreak(state, dt);
    return;
  }

  tickTelegraph(state, dt);

  // Face / approach player when idle
  if (!state.activeTelegraph) {
    const dist = distanceXZ(state.boss, state.player);
    const yaw = facingToward(state.boss, state.player);
    const turn = 2.2 * state.boss.turnRateMult * dt;
    state.boss.facing = normalizeYaw(
      state.boss.facing + clamp(angleDelta(yaw, state.boss.facing), -turn, turn),
    );

    // Leash
    const fromCenter = distanceXZ(state.boss, state.arena);
    if (fromCenter > ARENA.bossLeashRadius) {
      const home = facingToward(state.boss, state.arena);
      state.boss.x += Math.sin(home) * state.boss.moveSpeed * 1.8 * dt;
      state.boss.z += Math.cos(home) * state.boss.moveSpeed * 1.8 * dt;
    } else if (dist > 4.5) {
      state.boss.x += Math.sin(state.boss.facing) * state.boss.moveSpeed * dt;
      state.boss.z += Math.cos(state.boss.facing) * state.boss.moveSpeed * dt;
    }

    tryArmNextTelegraph(state);
  }
}

export function tickEncounter(state, dt, input = {}) {
  state.time += dt;
  const ultRestore = tickUltimateCutscene(state, dt);
  if (!state.ultimateCutsceneActive) {
    tickPlayerMovement(state, dt, input);
    tickBossAI(state, dt);
  }
  return { ultRestore };
}

/** Retry after defeat: reset boss Phase 1; keep player HP policy (retain). */
export function retryEncounter(state) {
  state.boss = createBossState({ x: 4, z: 0 });
  state.staggerGauge = 0;
  state.breakWindowRemaining = 0;
  state.ultimateMeter = 0;
  state.ultimateReady = false;
  state.ultimateCutsceneActive = false;
  state.timersPaused = false;
  state.activeTelegraph = null;
  state.defeat = false;
  state.victory = false;
  state.player.x = -6;
  state.player.z = 0;
  state.player.y = 0;
  state.player.grounded = true;
  enableBossLock(state);
  pushLog(state, 'Retry — Phase 1 Iron Wall');
  return state;
}
