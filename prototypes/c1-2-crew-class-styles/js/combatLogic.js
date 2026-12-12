/**
 * Pure combat logic for C1-2 prototype.
 * Role vs fightingStyle resolution, class resources, detonation lockout,
 * and open-world ↔ turn-based mode handoff (§3.4).
 *
 * No DOM / Three.js imports — safe for Node verify.mjs and the browser.
 */

import {
  ROLE_TO_DEFAULT_STYLE,
  CLASS_KITS,
  getKit,
  getPower,
  getSlotPower,
} from './kits.js';

export const TURN_SECONDS = 4.0;
export const DETONATION_LOCKOUT_SECONDS = 4.0;
export const HIGH_GROUND_Y = 2.4;
export const MELEE_ACCURACY_SOFTFAIL_RANGE = 3.0;

/** Status durations: OW uses seconds; TB uses turns. */
export const STATUS_DEFAULTS = Object.freeze({
  burning: { owSeconds: 8, tbTurns: 2 },
  stunned: { owSeconds: 2, tbTurns: 1 },
  bolstered: { owSeconds: 8, tbTurns: 2 },
  guarded: { owSeconds: 6, tbTurns: 2 },
  bleeding: { owSeconds: 8, tbTurns: 2 },
  primed: { owSeconds: 8, tbTurns: 2 },
  marked: { owSeconds: 8, tbTurns: 2 },
  resonating: { owSeconds: 8, tbTurns: 2 },
  braced: { owSeconds: 6, tbTurns: 2 },
});

export function resolveFightingStyle(member) {
  if (member?.fightingStyle && CLASS_KITS[member.fightingStyle]) {
    return member.fightingStyle;
  }
  const role = member?.role;
  if (role && role !== 'helmsman' && ROLE_TO_DEFAULT_STYLE[role]) {
    return ROLE_TO_DEFAULT_STYLE[role];
  }
  return 'gale-oathblade';
}

export function createClassResource(fightingStyle) {
  const kit = getKit(fightingStyle);
  if (!kit) {
    return { id: 'none', value: 0, max: 0, stanceActive: false, stanceTimeLeft: 0 };
  }
  return {
    id: kit.resource.id,
    value: 0,
    max: kit.resource.max,
    stanceActive: false,
    stanceTimeLeft: 0,
  };
}

export function clampResource(resource, nextValue) {
  const max = resource?.max ?? 0;
  return Math.max(0, Math.min(max, nextValue));
}

/**
 * Tick class resources in open-world time.
 * @param {object} fighter
 * @param {number} dtSeconds
 * @param {{ isMoving?: boolean, onHighGround?: boolean, inactiveSeconds?: number }} opts
 */
export function tickOpenWorldResource(fighter, dtSeconds, opts = {}) {
  const style = resolveFightingStyle(fighter);
  const kit = getKit(style);
  if (!kit || !fighter.classResource) return fighter.classResource;

  const res = { ...fighter.classResource };
  const def = kit.resource;

  if (style === 'crows-nest-marksman') {
    if (opts.isMoving) {
      res.value = clampResource(res, res.value - (def.moveDrainPerSecond ?? 28) * dtSeconds);
    } else {
      let gain = def.stillnessGainPerSecond ?? 18;
      if (opts.onHighGround) gain += def.highGroundBonusPerSecond ?? 12;
      res.value = clampResource(res, res.value + gain * dtSeconds);
    }
  } else if (style === 'shanty-weaver') {
    const inactive = opts.inactiveSeconds ?? 0;
    if (inactive > 0.6) {
      res.value = clampResource(res, res.value - (def.decayPerSecond ?? 0.35) * dtSeconds);
    }
  }

  if (res.stanceActive && res.stanceTimeLeft > 0) {
    res.stanceTimeLeft = Math.max(0, res.stanceTimeLeft - dtSeconds);
    if (res.stanceTimeLeft <= 0) {
      res.stanceActive = false;
    }
  }

  fighter.classResource = res;
  return res;
}

export function gainFocusEdge(fighter, amount = 1) {
  if (resolveFightingStyle(fighter) !== 'twin-tide-bladesman') return fighter.classResource;
  const res = { ...fighter.classResource };
  res.value = clampResource(res, res.value + amount);
  fighter.classResource = res;
  return res;
}

export function spendResource(fighter, cost) {
  const res = { ...fighter.classResource };
  if (res.value < cost) return { ok: false, resource: res };
  res.value = clampResource(res, res.value - cost);
  fighter.classResource = res;
  return { ok: true, resource: res };
}

export function enterRiposteStance(fighter, durationSeconds = 6) {
  const res = { ...fighter.classResource, stanceActive: true, stanceTimeLeft: durationSeconds };
  fighter.classResource = res;
  applyStatus(fighter, 'braced', { mode: 'open-world', duration: durationSeconds });
  fighter.reactionAvailable = true;
  return res;
}

/**
 * Create / refresh a status on an entity.
 * mode: 'open-world' | 'turn-based'
 */
export function applyStatus(entity, statusId, { mode = 'open-world', duration } = {}) {
  if (!entity.statuses) entity.statuses = {};
  const defaults = STATUS_DEFAULTS[statusId];
  if (!defaults) return null;

  let timeLeft;
  let turnsLeft;
  if (mode === 'turn-based') {
    turnsLeft = duration ?? defaults.tbTurns;
    timeLeft = turnsLeft * TURN_SECONDS;
  } else {
    timeLeft = duration ?? defaults.owSeconds;
    turnsLeft = Math.ceil(timeLeft / TURN_SECONDS);
  }

  entity.statuses[statusId] = {
    id: statusId,
    timeLeft,
    turnsLeft,
  };

  // Mark is concentration-like: unique per marker
  if (statusId === 'marked' && entity._markedBy) {
    // caller clears previous mark target
  }

  return entity.statuses[statusId];
}

export function clearStatus(entity, statusId) {
  if (!entity.statuses) return;
  delete entity.statuses[statusId];
}

export function hasStatus(entity, statusId) {
  return Boolean(entity.statuses?.[statusId] && (entity.statuses[statusId].timeLeft > 0 || entity.statuses[statusId].turnsLeft > 0));
}

export function tickStatusesOpenWorld(entity, dtSeconds) {
  if (!entity.statuses) return;
  for (const id of Object.keys(entity.statuses)) {
    const s = entity.statuses[id];
    s.timeLeft = Math.max(0, s.timeLeft - dtSeconds);
    s.turnsLeft = Math.ceil(s.timeLeft / TURN_SECONDS);
    if (s.timeLeft <= 0) delete entity.statuses[id];
  }
}

export function tickStatusesTurnBased(entity) {
  if (!entity.statuses) return;
  for (const id of Object.keys(entity.statuses)) {
    const s = entity.statuses[id];
    s.turnsLeft = Math.max(0, (s.turnsLeft ?? 0) - 1);
    s.timeLeft = s.turnsLeft * TURN_SECONDS;
    if (s.turnsLeft <= 0) delete entity.statuses[id];
  }
}

/** Detonation lockout: once per target per 4s / once per TB round. */
export function createDetonationTracker() {
  return {
    lockouts: Object.create(null), // targetId -> remaining seconds (OW) or round flag (TB)
    roundUsed: Object.create(null), // targetId -> true for current TB round
  };
}

export function canDetonate(tracker, targetId, mode) {
  if (mode === 'turn-based') {
    return !tracker.roundUsed[targetId];
  }
  return !(tracker.lockouts[targetId] > 0);
}

export function registerDetonation(tracker, targetId, mode) {
  if (mode === 'turn-based') {
    tracker.roundUsed[targetId] = true;
  } else {
    tracker.lockouts[targetId] = DETONATION_LOCKOUT_SECONDS;
  }
}

export function tickDetonationLockouts(tracker, dtSeconds) {
  for (const id of Object.keys(tracker.lockouts)) {
    tracker.lockouts[id] -= dtSeconds;
    if (tracker.lockouts[id] <= 0) delete tracker.lockouts[id];
  }
}

export function clearDetonationRound(tracker) {
  tracker.roundUsed = Object.create(null);
}

/**
 * Compute attack damage with primer→detonator bonus and solo burst fallback.
 */
export function resolveAttackDamage({
  attacker,
  target,
  power,
  mode,
  detonationTracker,
  allyCount = 0,
  onHighGround = false,
  hasRiposteArmed = false,
}) {
  const style = resolveFightingStyle(attacker);
  let damage = power.damage ?? 0;
  let isCrit = false;
  let detonated = false;
  let reducedSolo = false;
  const notes = [];

  // Crow's Nest melee soft-fail
  if (style === 'crows-nest-marksman' && mode === 'open-world') {
    const dist = distanceXZ(attacker.position, target.position);
    if (dist < MELEE_ACCURACY_SOFTFAIL_RANGE && power.kitSlot !== 'signatureB') {
      damage = Math.floor(damage * 0.45);
      notes.push('melee soft-fail (Crow\'s Nest)');
    }
  }

  // Twin-Tide soft burst penalty beyond 6m
  if (style === 'twin-tide-bladesman' && power.kitSlot === 'burst') {
    const dist = distanceXZ(attacker.position, target.position);
    if (dist > 6) {
      damage = Math.floor(damage * 0.7);
      notes.push('burst soft range penalty');
    }
  }

  const primedOrMarked = hasStatus(target, 'primed') || hasStatus(target, 'marked');
  const isDetonator = power.comboTag === 'detonator';

  if (isDetonator && primedOrMarked && canDetonate(detonationTracker, target.id, mode)) {
    damage += 8; // +1 die analogue
    detonated = true;
    registerDetonation(detonationTracker, target.id, mode);
    notes.push('primer→detonator bonus');
    if (hasStatus(target, 'primed')) clearStatus(target, 'primed');
  } else if (isDetonator && primedOrMarked && !canDetonate(detonationTracker, target.id, mode)) {
    notes.push('detonation lockout');
  }

  // Gilded Execution auto-crit if marked + height
  if (power.id === 'pwr-gilded-execution' && hasStatus(target, 'marked') && onHighGround) {
    isCrit = true;
    damage = Math.floor(damage * 1.75);
    notes.push('Execution auto-crit (mark + high ground)');
  }

  // Twin Eclipse consumes Riposte for crit window
  if (power.id === 'pwr-twin-eclipse' && hasRiposteArmed) {
    isCrit = true;
    damage = Math.floor(damage * 1.5);
    notes.push('Eclipse crit via Riposte consume');
  }

  // Solo burst reduced fallback (Shanty Crescendo / amplifier bursts)
  if (power.kitSlot === 'burst' && power.comboTag === 'amplifier') {
    if (allyCount < 1) {
      damage = Math.floor(damage * 0.5);
      reducedSolo = true;
      notes.push('solo burst reduced (50%)');
    } else {
      damage += allyCount * 4;
      notes.push(`amplifier scale +${allyCount * 4}`);
    }
  }

  // Height advantage dice for Pinpoint
  if (power.id === 'pwr-pinpoint-shot' && onHighGround) {
    damage += 4;
    notes.push('height advantage +4');
  }

  return { damage: Math.max(0, damage), isCrit, detonated, reducedSolo, notes };
}

export function distanceXZ(a, b) {
  const dx = (a?.x ?? 0) - (b?.x ?? 0);
  const dz = (a?.z ?? 0) - (b?.z ?? 0);
  return Math.hypot(dx, dz);
}

export function isOnHighGround(position) {
  return (position?.y ?? 0) >= HIGH_GROUND_Y - 0.15;
}

/**
 * Cancel mid-charge: 50% resource refund + short CD (§7.3).
 */
export function cancelMidCharge(fighter, power, chargeProgress = 0.5) {
  const cost = power.resourceCost ?? power.openWorld?.resourceCost ?? 0;
  const refund = Math.floor(cost * 0.5);
  if (refund > 0 && fighter.classResource) {
    fighter.classResource = {
      ...fighter.classResource,
      value: clampResource(fighter.classResource, fighter.classResource.value + refund),
    };
  }
  const shortCd = 1.5;
  if (!fighter.cooldowns) fighter.cooldowns = {};
  fighter.cooldowns[power.id] = shortCd;
  fighter.charging = null;
  return { refund, shortCd, chargeProgress };
}

/**
 * Snapshot entity state for Mode Handoff Inspector.
 */
export function snapshotCombatantState(entity) {
  return {
    id: entity.id,
    name: entity.name,
    role: entity.role,
    fightingStyle: resolveFightingStyle(entity),
    hp: entity.hp,
    maxHp: entity.maxHp,
    position: { x: entity.position.x, y: entity.position.y, z: entity.position.z },
    classResource: entity.classResource
      ? { ...entity.classResource }
      : null,
    cooldowns: { ...(entity.cooldowns || {}) },
    statuses: Object.fromEntries(
      Object.entries(entity.statuses || {}).map(([k, v]) => [k, { ...v }]),
    ),
    reactionAvailable: Boolean(entity.reactionAvailable),
    charging: entity.charging ? { ...entity.charging } : null,
  };
}

/**
 * §3.4 Open-world → Turn-based conversion.
 */
export function convertOpenWorldToTurnBased(fightState) {
  const pre = {
    fighters: fightState.fighters.map(snapshotCombatantState),
    enemies: fightState.enemies.map(snapshotCombatantState),
    mode: 'open-world',
  };

  for (const unit of [...fightState.fighters, ...fightState.enemies]) {
    // Mid-charge cancel
    if (unit.charging) {
      const power = getPower(unit.charging.powerId);
      if (power) cancelMidCharge(unit, power, unit.charging.progress);
    }

    // Cooldowns: seconds → ceil(seconds / 4) turns unavailable
    const nextCd = {};
    for (const [powerId, seconds] of Object.entries(unit.cooldowns || {})) {
      if (seconds > 0) {
        nextCd[powerId] = Math.ceil(seconds / TURN_SECONDS);
      }
    }
    unit.cooldowns = nextCd;
    unit.cooldownUnit = 'turns';

    // Statuses: timeLeft → turnsLeft
    for (const s of Object.values(unit.statuses || {})) {
      s.turnsLeft = Math.max(1, Math.ceil(s.timeLeft / TURN_SECONDS));
      s.timeLeft = s.turnsLeft * TURN_SECONDS;
    }

    // Mid-Riposte: preserve braced + reaction
    if (unit.classResource?.stanceActive || hasStatus(unit, 'braced')) {
      unit.reactionAvailable = true;
      if (!hasStatus(unit, 'braced')) {
        applyStatus(unit, 'braced', { mode: 'turn-based', duration: 1 });
      }
      unit.classResource = {
        ...unit.classResource,
        stanceActive: true,
        stanceTimeLeft: (unit.statuses.braced?.turnsLeft ?? 1) * TURN_SECONDS,
      };
    }

    // Class resources preserved (value/max)
    // HP / position / role / fightingStyle already on unit
  }

  fightState.mode = 'turn-based';
  fightState.turnIndex = 0;
  fightState.round = 1;
  clearDetonationRound(fightState.detonationTracker);

  const post = {
    fighters: fightState.fighters.map(snapshotCombatantState),
    enemies: fightState.enemies.map(snapshotCombatantState),
    mode: 'turn-based',
  };

  return { pre, post, direction: 'ow→tb' };
}

/**
 * §3.4 Turn-based → Open-world conversion.
 */
export function convertTurnBasedToOpenWorld(fightState) {
  const pre = {
    fighters: fightState.fighters.map(snapshotCombatantState),
    enemies: fightState.enemies.map(snapshotCombatantState),
    mode: 'turn-based',
  };

  for (const unit of [...fightState.fighters, ...fightState.enemies]) {
    // Cooldowns: turns × 4s
    const nextCd = {};
    for (const [powerId, turns] of Object.entries(unit.cooldowns || {})) {
      if (turns > 0) {
        nextCd[powerId] = turns * TURN_SECONDS;
      }
    }
    unit.cooldowns = nextCd;
    unit.cooldownUnit = 'seconds';

    // Statuses: turns → seconds
    for (const s of Object.values(unit.statuses || {})) {
      s.timeLeft = (s.turnsLeft ?? 0) * TURN_SECONDS;
      s.turnsLeft = Math.ceil(s.timeLeft / TURN_SECONDS);
    }

    if (unit.classResource?.stanceActive || hasStatus(unit, 'braced')) {
      unit.reactionAvailable = true;
    }
  }

  fightState.mode = 'open-world';

  const post = {
    fighters: fightState.fighters.map(snapshotCombatantState),
    enemies: fightState.enemies.map(snapshotCombatantState),
    mode: 'open-world',
  };

  return { pre, post, direction: 'tb→ow' };
}

export function switchCombatMode(fightState) {
  if (fightState.mode === 'open-world') {
    return convertOpenWorldToTurnBased(fightState);
  }
  return convertTurnBasedToOpenWorld(fightState);
}

/**
 * Assert handoff did not lose HP / role / style / resource value.
 */
export function assertHandoffParity(pre, post) {
  const errors = [];
  const pairs = [
    ...pre.fighters.map((p, i) => [p, post.fighters[i]]),
    ...pre.enemies.map((p, i) => [p, post.enemies[i]]),
  ];

  for (const [a, b] of pairs) {
    if (!b) {
      errors.push(`missing unit ${a.id}`);
      continue;
    }
    if (a.hp !== b.hp) errors.push(`${a.id} HP ${a.hp}→${b.hp}`);
    if (a.role !== b.role) errors.push(`${a.id} role changed`);
    if (a.fightingStyle !== b.fightingStyle) errors.push(`${a.id} fightingStyle changed`);
    if ((a.classResource?.value ?? 0) !== (b.classResource?.value ?? 0)) {
      // Mid-charge cancel may refund — only flag if not charging before
      if (!a.charging) {
        errors.push(`${a.id} resource ${a.classResource?.value}→${b.classResource?.value}`);
      }
    }
    if (a.position.x !== b.position.x || a.position.z !== b.position.z) {
      errors.push(`${a.id} position lost`);
    }
  }
  return { ok: errors.length === 0, errors };
}

/**
 * Build attack slots from fighting style (never ship role).
 */
export function getFighterAttackSlots(fighter) {
  const style = resolveFightingStyle(fighter);
  const kit = getKit(style);
  if (!kit) return { J: null, K: null, L: null, I: null, fightingStyle: style };
  return {
    fightingStyle: style,
    J: getSlotPower(style, 'J'),
    K: getSlotPower(style, 'K'),
    L: getSlotPower(style, 'L'),
    I: getSlotPower(style, 'I'),
  };
}

export function tickCooldownsOpenWorld(fighter, dtSeconds) {
  if (!fighter.cooldowns) return;
  for (const id of Object.keys(fighter.cooldowns)) {
    fighter.cooldowns[id] = Math.max(0, fighter.cooldowns[id] - dtSeconds);
    if (fighter.cooldowns[id] <= 0) delete fighter.cooldowns[id];
  }
}

export function setCooldown(fighter, power, mode) {
  if (!fighter.cooldowns) fighter.cooldowns = {};
  if (mode === 'turn-based') {
    const turns = Math.max(1, Math.ceil((power.openWorld?.cooldownSeconds ?? 4) / TURN_SECONDS));
    fighter.cooldowns[power.id] = turns;
  } else {
    fighter.cooldowns[power.id] = power.openWorld?.cooldownSeconds ?? 1;
  }
}

export function isOnCooldown(fighter, powerId) {
  return (fighter.cooldowns?.[powerId] ?? 0) > 0;
}

/**
 * Apply a skill use: resource spend/gain, CD, optional status, damage resolve.
 */
export function useSkill({
  attacker,
  targets,
  slotKey,
  mode,
  detonationTracker,
  allies = [],
}) {
  const slots = getFighterAttackSlots(attacker);
  const power = slots[slotKey];
  if (!power) return { ok: false, reason: 'no-power' };
  if (isOnCooldown(attacker, power.id)) return { ok: false, reason: 'cooldown' };

  const style = resolveFightingStyle(attacker);
  const cost = power.resourceCost ?? power.openWorld?.resourceCost ?? 0;
  const gain = power.openWorld?.resourceGain ?? power.turnBased?.resourceGain ?? 0;

  if (cost > 0) {
    const spent = spendResource(attacker, cost);
    if (!spent.ok) return { ok: false, reason: 'resource' };
  }

  // Riposte stance
  if (power.id === 'pwr-riposte-stance') {
    enterRiposteStance(attacker, mode === 'turn-based' ? TURN_SECONDS * 2 : 6);
    setCooldown(attacker, power, mode);
    return { ok: true, power, results: [], notes: ['riposte armed'] };
  }

  // Horizon Shanty: heal + bolster allies in aura
  if (power.id === 'pwr-horizon-shanty') {
    const results = [];
    for (const ally of [attacker, ...allies]) {
      if (distanceXZ(attacker.position, ally.position) <= power.range) {
        ally.hp = Math.min(ally.maxHp, ally.hp + (power.healAmount ?? 10));
        applyStatus(ally, 'bolstered', { mode });
        results.push({ targetId: ally.id, heal: power.healAmount ?? 10 });
      }
    }
    setCooldown(attacker, power, mode);
    if (gain) {
      attacker.classResource.value = clampResource(
        attacker.classResource,
        attacker.classResource.value + gain,
      );
    }
    return { ok: true, power, results, notes: ['shanty aura'] };
  }

  // Hunter's Mark: unique mark
  if (power.id === 'pwr-hunters-mark') {
    const target = targets[0];
    if (!target) return { ok: false, reason: 'no-target' };
    if (attacker._activeMarkTargetId && attacker._activeMarkTargetId !== target.id) {
      const prev = targets.find((t) => t.id === attacker._activeMarkTargetId)
        || allies.find((t) => t.id === attacker._activeMarkTargetId);
      // clear via fight state's enemies — caller should clear; we mark field
    }
    // Clear previous mark on any provided target list
    for (const t of targets) {
      if (t.id !== target.id && hasStatus(t, 'marked') && t._markedBy === attacker.id) {
        clearStatus(t, 'marked');
      }
    }
    applyStatus(target, 'marked', { mode });
    target._markedBy = attacker.id;
    attacker._activeMarkTargetId = target.id;
    setCooldown(attacker, power, mode);
    return { ok: true, power, results: [{ targetId: target.id, status: 'marked' }], notes: ['mark applied'] };
  }

  const allyCount = allies.filter((a) => a.id !== attacker.id && a.hp > 0).length;
  const onHighGround = isOnHighGround(attacker.position);
  const hasRiposte = Boolean(attacker.classResource?.stanceActive || attacker.reactionAvailable);
  const results = [];
  const allNotes = [];

  for (const target of targets) {
    if (!target || target.hp <= 0) continue;
    const dist = distanceXZ(attacker.position, target.position);
    if (dist > power.range + 0.75 && power.range > 0) continue;

    const resolved = resolveAttackDamage({
      attacker,
      target,
      power,
      mode,
      detonationTracker,
      allyCount,
      onHighGround,
      hasRiposteArmed: hasRiposte && power.id === 'pwr-twin-eclipse',
    });

    target.hp = Math.max(0, target.hp - resolved.damage);
    if (power.statusEffect && power.statusEffect !== 'braced') {
      applyStatus(target, power.statusEffect, { mode });
    }

    if (power.id === 'pwr-twin-eclipse' && hasRiposte) {
      attacker.classResource = {
        ...attacker.classResource,
        stanceActive: false,
        stanceTimeLeft: 0,
      };
      attacker.reactionAvailable = false;
      clearStatus(attacker, 'braced');
    }

    // Focus Edge gain on riposte/crit for Twin-Tide
    if (style === 'twin-tide-bladesman' && (resolved.isCrit || power.id === 'pwr-rising-slash')) {
      gainFocusEdge(attacker, 1);
    }

    results.push({
      targetId: target.id,
      damage: resolved.damage,
      isCrit: resolved.isCrit,
      detonated: resolved.detonated,
      notes: resolved.notes,
    });
    allNotes.push(...resolved.notes);
  }

  if (gain) {
    if (style === 'twin-tide-bladesman' && power.id === 'pwr-twin-sabre') {
      // basics don't grant Focus Edge by default — crit/riposte does
    } else if (style === 'shanty-weaver') {
      attacker.classResource.value = clampResource(
        attacker.classResource,
        attacker.classResource.value + gain,
      );
    }
  }

  // Concertina bash +1 beat
  if (power.id === 'pwr-concertina-bash') {
    attacker.classResource.value = clampResource(
      attacker.classResource,
      attacker.classResource.value + 1,
    );
  }

  setCooldown(attacker, power, mode);
  attacker.lastSkillAt = performanceTime();

  return { ok: true, power, results, notes: allNotes };
}

function performanceTime() {
  if (typeof performance !== 'undefined' && performance.now) return performance.now() / 1000;
  return Date.now() / 1000;
}

export function createFighter({
  id,
  name,
  role,
  fightingStyle,
  hp = 100,
  position = { x: 0, y: 0, z: 0 },
  color,
}) {
  const style = resolveFightingStyle({ role, fightingStyle });
  const kit = getKit(style);
  return {
    id,
    name,
    role,
    fightingStyle: style,
    hp,
    maxHp: hp,
    position: { ...position },
    classResource: createClassResource(style),
    cooldowns: {},
    cooldownUnit: 'seconds',
    statuses: {},
    reactionAvailable: false,
    charging: null,
    color: color || kit?.color || '#888',
    team: 'crew',
    isMoving: false,
    lastSkillAt: 0,
    _activeMarkTargetId: null,
  };
}

export function createEnemy({
  id,
  name,
  kind = 'rusher',
  hp = 45,
  position = { x: 0, y: 0, z: 0 },
}) {
  return {
    id,
    name,
    role: 'enemy',
    fightingStyle: null,
    kind,
    hp,
    maxHp: hp,
    position: { ...position },
    classResource: { id: 'none', value: 0, max: 0 },
    cooldowns: {},
    cooldownUnit: 'seconds',
    statuses: {},
    reactionAvailable: false,
    charging: null,
    color: kind === 'officer' ? '#c44' : '#a66',
    team: 'enemy',
    isMoving: false,
  };
}

export {
  ROLE_TO_DEFAULT_STYLE,
  CLASS_KITS,
  getKit,
  getPower,
  getSlotPower,
};
