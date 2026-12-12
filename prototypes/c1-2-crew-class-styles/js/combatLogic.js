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
  SHIP_ROLES,
  PROTO_FIGHTING_STYLES,
  WEAPON_TYPES,
  AIM_MODES,
  STRIKE_SHAPES,
  STRIKE_SHAPE_MODES,
  STYLE_LABELS,
  defaultRoleForStyle,
  isProtoStyle,
  isRangedPower,
  isMeleePower,
  resolveStrikeProfile,
  resolvePowerStrikeShape,
} from './kits.js';

export const TURN_SECONDS = 4.0;
export const DETONATION_LOCKOUT_SECONDS = 4.0;
export const HIGH_GROUND_Y = 2.4;
export const MELEE_ACCURACY_SOFTFAIL_RANGE = 3.0;
export const FREE_AIM_BEAM_HALF_WIDTH = 0.85;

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

/** True when ship role differs from the kit's defaultShipRole. */
export function isRoleStyleMismatched(member) {
  const style = resolveFightingStyle(member);
  const expected = defaultRoleForStyle(style);
  if (!expected) return false;
  return member?.role !== expected;
}

/**
 * Apply a new fighting style: kits/resources follow style; role is untouched.
 */
export function setFighterFightingStyle(fighter, fightingStyle) {
  if (!CLASS_KITS[fightingStyle]) return fighter;
  fighter.fightingStyle = fightingStyle;
  fighter.classResource = createClassResource(fightingStyle);
  const kit = getKit(fightingStyle);
  if (kit?.color) fighter.color = kit.color;
  if (kit?.preferredWeapon) fighter.weaponType = kit.preferredWeapon;
  fighter.cooldowns = {};
  fighter.charging = null;
  fighter.classResource.stanceActive = false;
  fighter.classResource.stanceTimeLeft = 0;
  fighter.reactionAvailable = false;
  return fighter;
}

export function setFighterRole(fighter, role) {
  if (!SHIP_ROLES.includes(role)) return fighter;
  fighter.role = role;
  return fighter;
}

/**
 * Coupled 1-to-1: changing role sets its default fighting style (all 8 are in-proto).
 * Returns { styleChanged, style, note }.
 */
export function coupleRoleToStyle(fighter, role) {
  setFighterRole(fighter, role);
  const defaultStyle = ROLE_TO_DEFAULT_STYLE[role];
  if (defaultStyle && isProtoStyle(defaultStyle)) {
    setFighterFightingStyle(fighter, defaultStyle);
    const kit = getKit(defaultStyle);
    if (kit?.preferredWeapon) fighter.weaponType = kit.preferredWeapon;
    return { styleChanged: true, style: defaultStyle, note: null };
  }
  return {
    styleChanged: false,
    style: resolveFightingStyle(fighter),
    note: `No default style for ${role}.`,
  };
}

/** Coupled: changing style snaps role to kit.defaultShipRole. */
export function coupleStyleToRole(fighter, fightingStyle) {
  setFighterFightingStyle(fighter, fightingStyle);
  const role = defaultRoleForStyle(fightingStyle);
  if (role) setFighterRole(fighter, role);
  return fighter;
}

/** Reset a fighter to 1-to-1 defaults for its current style (or role if style missing). */
export function forceCoupledDefaults(fighter) {
  const style = resolveFightingStyle(fighter);
  if (isProtoStyle(style)) {
    setFighterFightingStyle(fighter, style);
    setFighterRole(fighter, defaultRoleForStyle(style));
  } else if (ROLE_TO_DEFAULT_STYLE[fighter.role] && isProtoStyle(ROLE_TO_DEFAULT_STYLE[fighter.role])) {
    setFighterFightingStyle(fighter, ROLE_TO_DEFAULT_STYLE[fighter.role]);
  } else {
    // Fallback: swordsman / twin-tide
    setFighterRole(fighter, 'swordsman');
    setFighterFightingStyle(fighter, 'twin-tide-bladesman');
  }
  return fighter;
}

export function getWeaponProfile(weaponTypeId) {
  return WEAPON_TYPES[weaponTypeId] || WEAPON_TYPES.sword;
}

/**
 * Angle of vector from `from` to `to` in XZ, radians (0 = +Z).
 */
export function facingToward(from, to) {
  const dx = (to?.x ?? 0) - (from?.x ?? 0);
  const dz = (to?.z ?? 0) - (from?.z ?? 0);
  if (Math.abs(dx) < 1e-6 && Math.abs(dz) < 1e-6) return 0;
  return Math.atan2(dx, dz);
}

function angleDelta(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return Math.abs(d);
}

/**
 * Melee hit test: weapon reach × strike shape (wide arc vs narrow cone).
 */
export function isInMeleeStrike({
  attackerPos,
  targetPos,
  facingRadians,
  weaponTypeId,
  strikeShapeMode = STRIKE_SHAPE_MODES.AUTO,
  power = null,
  profile = null,
}) {
  const p =
    profile ||
    resolveStrikeProfile(weaponTypeId || 'sword', strikeShapeMode, power);
  const dist = distanceXZ(attackerPos, targetPos);
  if (dist > p.reach + 0.05) return false;
  if (dist < 0.05) return true;
  const toTarget = facingToward(attackerPos, targetPos);
  const halfArc = ((p.arcDegrees * Math.PI) / 180) / 2;
  return angleDelta(toTarget, facingRadians) <= halfArc + 0.02;
}

export function filterMeleeTargets({
  attacker,
  targets,
  facingRadians,
  weaponTypeId,
  strikeShapeMode = STRIKE_SHAPE_MODES.AUTO,
  power = null,
}) {
  const profile = resolveStrikeProfile(
    weaponTypeId || attacker.weaponType || 'sword',
    strikeShapeMode,
    power,
  );
  return targets.filter((t) => {
    if (!t || t.hp <= 0) return false;
    return isInMeleeStrike({
      attackerPos: attacker.position,
      targetPos: t.position,
      facingRadians,
      profile,
    });
  });
}

/**
 * Distance from point P to segment AB in XZ.
 */
export function distancePointToSegmentXZ(px, pz, ax, az, bx, bz) {
  const abx = bx - ax;
  const abz = bz - az;
  const apx = px - ax;
  const apz = pz - az;
  const abLen2 = abx * abx + abz * abz;
  if (abLen2 < 1e-8) return Math.hypot(apx, apz);
  let t = (apx * abx + apz * abz) / abLen2;
  t = Math.max(0, Math.min(1, t));
  const cx = ax + abx * t;
  const cz = az + abz * t;
  return Math.hypot(px - cx, pz - cz);
}

/**
 * Free-aim: enemies near the aim segment from attacker to aimPoint, within power range.
 * Target-lock: locked target if in range (else empty).
 */
export function filterRangedTargets({
  attacker,
  targets,
  power,
  aimMode = AIM_MODES.LOCK,
  aimPoint = null,
  lockedTargetId = null,
  beamHalfWidth = FREE_AIM_BEAM_HALF_WIDTH,
}) {
  const maxRange = power?.range ?? 10;
  const living = targets.filter((t) => t && t.hp > 0);

  if (aimMode === AIM_MODES.LOCK) {
    if (!lockedTargetId) return [];
    const locked = living.find((t) => t.id === lockedTargetId);
    if (!locked) return [];
    if (distanceXZ(attacker.position, locked.position) > maxRange + 0.75) return [];
    return [locked];
  }

  // Free aim
  const end = aimPoint || {
    x: attacker.position.x,
    z: attacker.position.z + Math.min(maxRange, 8),
  };
  const ax = attacker.position.x;
  const az = attacker.position.z;
  let bx = end.x;
  let bz = end.z;
  const aimDist = Math.hypot(bx - ax, bz - az);
  if (aimDist > maxRange && aimDist > 1e-6) {
    const s = maxRange / aimDist;
    bx = ax + (bx - ax) * s;
    bz = az + (bz - az) * s;
  }

  const hits = [];
  for (const t of living) {
    const dSeg = distancePointToSegmentXZ(t.position.x, t.position.z, ax, az, bx, bz);
    const dAtk = distanceXZ(attacker.position, t.position);
    if (dAtk <= maxRange + 0.75 && dSeg <= beamHalfWidth + 0.35) {
      hits.push(t);
    }
  }
  // Prefer closest to aim point along the beam
  hits.sort(
    (a, b) =>
      distanceXZ(a.position, { x: bx, y: 0, z: bz }) -
      distanceXZ(b.position, { x: bx, y: 0, z: bz }),
  );
  return hits;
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
  } else if (style === 'keel-bulwark' && (opts.damageTakenWhileBraced || 0) > 0) {
    // Damage taken while Braced converts to Brace Integrity
    res.value = clampResource(res, res.value + opts.damageTakenWhileBraced);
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
 * Optional aim/weapon options drive open-world hit filtering.
 */
export function useSkill({
  attacker,
  targets,
  slotKey,
  mode,
  detonationTracker,
  allies = [],
  aimMode = AIM_MODES.LOCK,
  aimPoint = null,
  lockedTargetId = null,
  facingRadians = null,
  weaponTypeId = null,
  strikeShapeMode = STRIKE_SHAPE_MODES.AUTO,
  useWeaponMelee = false,
  useAimFilter = false,
}) {
  const slots = getFighterAttackSlots(attacker);
  const power = slots[slotKey];
  if (!power) return { ok: false, reason: 'no-power' };
  if (isOnCooldown(attacker, power.id)) return { ok: false, reason: 'cooldown' };

  const style = resolveFightingStyle(attacker);
  const cost = power.resourceCost ?? power.openWorld?.resourceCost ?? 0;
  const gain = power.openWorld?.resourceGain ?? power.turnBased?.resourceGain ?? 0;
  const weaponId = weaponTypeId || attacker.weaponType || 'sword';
  const facing = facingRadians ?? attacker.facing ?? 0;

  // Banquet requires Heat ≥ 60 (cost is 60; also gate)
  if (power.id === 'pwr-banquet-break' && (attacker.classResource?.value ?? 0) < 60) {
    return { ok: false, reason: 'need-heat-60' };
  }
  // Execution needs Focus ≥ 80 — cost is 80 so spend check covers it
  if (power.id === 'pwr-gilded-execution' && (attacker.classResource?.value ?? 0) < 80 && cost > 0) {
    return { ok: false, reason: 'resource' };
  }
  // Squall interrupted if enemy within 2 m
  if (power.id === 'pwr-squall-bolt') {
    const tooClose = targets.some(
      (t) => t && t.hp > 0 && distanceXZ(attacker.position, t.position) < 2,
    );
    if (tooClose) return { ok: false, reason: 'interrupted-melee' };
  }

  if (cost > 0) {
    const spent = spendResource(attacker, cost);
    if (!spent.ok) return { ok: false, reason: 'resource' };
  }

  // Self / support utilities (no enemy targeting)
  if (power.id === 'pwr-riposte-stance' || power.id === 'pwr-brace-plate') {
    enterRiposteStance(attacker, mode === 'turn-based' ? TURN_SECONDS * 2 : 6);
    if (power.id === 'pwr-brace-plate') {
      applyStatus(attacker, 'guarded', { mode });
    }
    setCooldown(attacker, power, mode);
    return {
      ok: true,
      power,
      results: [
        {
          targetId: attacker.id,
          targetName: attacker.name,
          status: power.id === 'pwr-brace-plate' ? 'braced+guarded' : 'braced',
          kind: 'buff',
        },
      ],
      notes: [power.id === 'pwr-riposte-stance' ? 'riposte armed' : 'brace plate'],
    };
  }

  if (power.id === 'pwr-foresight-step') {
    const dash = power.openWorld?.dashDistance ?? 4;
    const ang = facing;
    attacker.position.x += Math.sin(ang) * dash;
    attacker.position.z += Math.cos(ang) * dash;
    applyStatus(attacker, 'bolstered', { mode });
    setCooldown(attacker, power, mode);
    return {
      ok: true,
      power,
      results: [
        {
          targetId: attacker.id,
          targetName: attacker.name,
          status: 'bolstered',
          kind: 'buff',
        },
      ],
      notes: ['foresight step'],
    };
  }

  if (
    power.id === 'pwr-horizon-shanty' ||
    power.id === 'pwr-order-iron-horizon' ||
    power.id === 'pwr-drydock-barricade' ||
    power.id === 'pwr-field-surgery'
  ) {
    const results = [];
    const seen = new Set();
    const pool = power.id === 'pwr-field-surgery' ? power.healAmount ?? 36 : null;
    let remaining = pool;
    const recipients = [attacker, ...allies].filter((a) => a && a.hp > 0);
    for (const ally of recipients) {
      if (seen.has(ally.id)) continue;
      seen.add(ally.id);
      if (distanceXZ(attacker.position, ally.position) > (power.range || 8)) continue;
      let heal = power.healAmount ?? 0;
      if (pool != null) {
        heal = Math.floor(pool / recipients.length);
        remaining -= heal;
      }
      if (heal > 0) ally.hp = Math.min(ally.maxHp, ally.hp + heal);
      if (power.id === 'pwr-horizon-shanty' || power.id === 'pwr-order-iron-horizon') {
        applyStatus(ally, 'bolstered', { mode });
      }
      if (power.id === 'pwr-order-iron-horizon' && ally.id === attacker.id) {
        applyStatus(attacker, 'guarded', { mode });
      }
      if (power.id === 'pwr-drydock-barricade') {
        applyStatus(ally, 'guarded', { mode });
      }
      if (power.id === 'pwr-field-surgery') {
        clearStatus(ally, 'burning');
        clearStatus(ally, 'bleeding');
        applyStatus(ally, 'bolstered', { mode });
      }
      results.push({
        targetId: ally.id,
        targetName: ally.name,
        heal: heal || undefined,
        status:
          power.id === 'pwr-drydock-barricade'
            ? 'guarded'
            : power.id === 'pwr-order-iron-horizon' && ally.id === attacker.id
              ? 'guarded+bolstered'
              : 'bolstered',
        kind: 'buff',
      });
    }
    setCooldown(attacker, power, mode);
    attacker.lastSkillAt = performanceTime();
    return { ok: true, power, results, notes: [power.id] };
  }

  if (power.id === 'pwr-galley-tonic' || power.id === 'pwr-triage-dart') {
    let target =
      (useAimFilter
        ? filterRangedTargets({
            attacker,
            targets: [...allies, attacker].filter((t) => t && t.hp > 0),
            power,
            aimMode,
            aimPoint,
            lockedTargetId,
          })[0]
        : null) ||
      allies.find((a) => a.hp > 0 && a.id !== attacker.id) ||
      attacker;
    if (useAimFilter && aimMode === AIM_MODES.LOCK && lockedTargetId) {
      const lockedAlly = allies.find((a) => a.id === lockedTargetId) || (attacker.id === lockedTargetId ? attacker : null);
      if (lockedAlly) target = lockedAlly;
    }
    const heal = power.healAmount ?? 12;
    target.hp = Math.min(target.maxHp, target.hp + heal);
    if (power.id === 'pwr-triage-dart') {
      clearStatus(target, 'burning');
      clearStatus(target, 'bleeding');
    }
    setCooldown(attacker, power, mode);
    attacker.lastSkillAt = performanceTime();
    return {
      ok: true,
      power,
      results: [
        {
          targetId: target.id,
          targetName: target.name,
          heal,
          status: power.id === 'pwr-triage-dart' ? 'cleansed' : 'healed',
          kind: 'buff',
        },
      ],
      notes: [power.id],
    };
  }

  // Resolve target list with optional aim / melee weapon filters
  let effectiveTargets = targets.filter((t) => t && t.hp > 0);

  if (useAimFilter && (isRangedPower(power) || power.openWorld?.hitShape === 'cone')) {
    effectiveTargets = filterRangedTargets({
      attacker,
      targets: effectiveTargets,
      power,
      aimMode,
      aimPoint,
      lockedTargetId,
    });
    if (!effectiveTargets.length && power.damage > 0) {
      if (cost > 0) {
        attacker.classResource.value = clampResource(
          attacker.classResource,
          attacker.classResource.value + cost,
        );
      }
      return { ok: false, reason: aimMode === AIM_MODES.LOCK ? 'no-lock' : 'no-aim-hit', power };
    }
  } else if (useWeaponMelee && isMeleePower(power) && mode === 'open-world') {
    effectiveTargets = filterMeleeTargets({
      attacker,
      targets: effectiveTargets,
      facingRadians: facing,
      weaponTypeId: weaponId,
      strikeShapeMode,
      power,
    });
  } else if (
    mode === 'open-world' &&
    (power.openWorld?.hitShape === 'aoePulse' || power.aoeRadius) &&
    aimPoint &&
    useAimFilter
  ) {
    // Point AoE at aim / lock
    const center =
      aimMode === AIM_MODES.LOCK && lockedTargetId
        ? targets.find((t) => t.id === lockedTargetId)?.position || aimPoint
        : aimPoint;
    const radius = power.aoeRadius ?? 3;
    effectiveTargets = effectiveTargets.filter(
      (t) => distanceXZ(center, t.position) <= radius + 0.5,
    );
  }

  if (power.id === 'pwr-hunters-mark') {
    const target = effectiveTargets[0] || targets[0];
    if (!target) return { ok: false, reason: 'no-target' };
    for (const t of targets) {
      if (t.id !== target.id && hasStatus(t, 'marked') && t._markedBy === attacker.id) {
        clearStatus(t, 'marked');
      }
    }
    applyStatus(target, 'marked', { mode });
    target._markedBy = attacker.id;
    attacker._activeMarkTargetId = target.id;
    setCooldown(attacker, power, mode);
    return {
      ok: true,
      power,
      results: [{ targetId: target.id, targetName: target.name, status: 'marked', kind: 'buff' }],
      notes: ['mark applied'],
    };
  }

  const allyCount = allies.filter((a) => a.id !== attacker.id && a.hp > 0).length;
  const onHighGround = isOnHighGround(attacker.position);
  const hasRiposte = Boolean(attacker.classResource?.stanceActive || attacker.reactionAvailable);
  const results = [];
  const allNotes = [];

  // AoE without aim filter: hit all in radius of attacker
  if (
    mode === 'open-world' &&
    power.aoeRadius &&
    !useAimFilter &&
    power.openWorld?.hitShape === 'aoePulse'
  ) {
    effectiveTargets = targets.filter(
      (t) => t && t.hp > 0 && distanceXZ(attacker.position, t.position) <= (power.aoeRadius || 3) + 0.5,
    );
  }

  for (const target of effectiveTargets) {
    if (!target || target.hp <= 0) continue;

    if (!(useWeaponMelee && isMeleePower(power) && mode === 'open-world') && !power.aoeRadius) {
      const dist = distanceXZ(attacker.position, target.position);
      if (dist > power.range + 0.75 && power.range > 0) continue;
    }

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

    if (style === 'twin-tide-bladesman' && (resolved.isCrit || power.id === 'pwr-rising-slash')) {
      gainFocusEdge(attacker, 1);
    }

    if (power.id === 'pwr-banquet-break') {
      const heal = power.healAmount ?? 8;
      for (const ally of [attacker, ...allies]) {
        if (ally.hp > 0 && distanceXZ(attacker.position, ally.position) <= (power.aoeRadius || 3.5)) {
          ally.hp = Math.min(ally.maxHp, ally.hp + heal);
        }
      }
    }

    results.push({
      targetId: target.id,
      targetName: target.name,
      damage: resolved.damage,
      isCrit: resolved.isCrit,
      detonated: resolved.detonated,
      notes: resolved.notes,
      kind: 'damage',
      status: power.statusEffect && power.statusEffect !== 'braced' ? power.statusEffect : null,
    });
    allNotes.push(...resolved.notes);
  }

  // Resource gains from basics / sigs
  if (gain > 0) {
    attacker.classResource.value = clampResource(
      attacker.classResource,
      attacker.classResource.value + gain,
    );
  }

  if (power.id === 'pwr-concertina-bash') {
    allNotes.push('+Beat');
  }

  setCooldown(attacker, power, mode);
  attacker.lastSkillAt = performanceTime();

  return { ok: true, power, results, notes: allNotes, strikeProfile: resolveStrikeProfile(weaponId, strikeShapeMode, power) };
}

/** Format a skill result row for the combat log (no "for undefined"). */
export function formatSkillLogLine(attackerName, power, resultRow) {
  const who = resultRow.targetName || resultRow.targetId || 'target';
  const verb = power?.name || 'Skill';
  if (resultRow.kind === 'buff' || resultRow.heal != null || (resultRow.status && resultRow.damage == null)) {
    const parts = [`${attackerName}: ${verb} → ${who}`];
    if (resultRow.heal != null) parts.push(`healed +${resultRow.heal}`);
    if (resultRow.status) parts.push(resultRow.status);
    return parts.join(' · ');
  }
  if (resultRow.damage != null) {
    const parts = [`${attackerName}: ${verb} → ${who} for ${resultRow.damage}`];
    if (resultRow.isCrit) parts.push('CRIT');
    if (resultRow.detonated) parts.push('DETONATE');
    if (resultRow.status) parts.push(resultRow.status);
    if (resultRow.notes?.length) parts.push(resultRow.notes.join(', '));
    return parts.join(' · ');
  }
  return `${attackerName}: ${verb} → ${who}`;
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
  weaponType = 'sword',
}) {
  const style = resolveFightingStyle({ role, fightingStyle });
  const kit = getKit(style);
  return {
    id,
    name,
    role,
    fightingStyle: style,
    weaponType: WEAPON_TYPES[weaponType] ? weaponType : 'sword',
    facing: 0,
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
  SHIP_ROLES,
  PROTO_FIGHTING_STYLES,
  WEAPON_TYPES,
  AIM_MODES,
  STRIKE_SHAPES,
  STRIKE_SHAPE_MODES,
  STYLE_LABELS,
  defaultRoleForStyle,
  isProtoStyle,
  isRangedPower,
  isMeleePower,
  resolveStrikeProfile,
  resolvePowerStrikeShape,
};
