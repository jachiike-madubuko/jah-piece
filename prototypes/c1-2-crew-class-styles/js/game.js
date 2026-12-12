/**
 * Prototype game loop: scenarios, role/style controls, aim modes,
 * weapon reach, mode handoff, AI, skill use.
 */

import {
  createFighter,
  createEnemy,
  createDetonationTracker,
  resolveFightingStyle,
  getKit,
  tickOpenWorldResource,
  tickStatusesOpenWorld,
  tickStatusesTurnBased,
  tickDetonationLockouts,
  tickCooldownsOpenWorld,
  useSkill,
  switchCombatMode,
  assertHandoffParity,
  distanceXZ,
  isOnHighGround,
  hasStatus,
  clearStatus,
  cancelMidCharge,
  getPower,
  gainFocusEdge,
  formatSkillLogLine,
  coupleRoleToStyle,
  coupleStyleToRole,
  setFighterRole,
  setFighterFightingStyle,
  forceCoupledDefaults,
  isRangedPower,
  isMeleePower,
  facingToward,
  AIM_MODES,
  WEAPON_TYPES,
  STRIKE_SHAPE_MODES,
  getSlotPower,
} from './combatLogic.js';
import { createArena } from './arena.js';
import { createHud } from './hud.js';
import { updateCompanionAI, updateEnemyAI } from './ai.js';

const MOVE_SPEED = 6.2;
const DODGE_SPEED = 14;
const DODGE_TIME = 0.28;

function enemyLayout() {
  return [
    createEnemy({ id: 'rusher-1', name: 'Rusher A', kind: 'rusher', position: { x: 6, y: 0, z: 4 }, hp: 40 }),
    createEnemy({ id: 'rusher-2', name: 'Rusher B', kind: 'rusher', position: { x: 8, y: 0, z: -1 }, hp: 40 }),
    createEnemy({ id: 'rusher-3', name: 'Rusher C', kind: 'rusher', position: { x: 5, y: 0, z: -5 }, hp: 40 }),
    createEnemy({
      id: 'officer-1',
      name: 'Ranged Officer',
      kind: 'officer',
      position: { x: 11, y: 0, z: 2 },
      hp: 55,
    }),
  ];
}

function mk(opts) {
  const kit = getKit(opts.fightingStyle);
  return createFighter({
    weaponType: kit?.preferredWeapon || 'sword',
    ...opts,
  });
}

function buildParty(scenarioId, startDecoupled) {
  const bladesman = mk({
    id: 'crew-1',
    name: 'Ryo Tide',
    role: startDecoupled ? 'navigator' : 'swordsman',
    fightingStyle: 'twin-tide-bladesman',
    position: { x: -2, y: 0, z: 2 },
    hp: 110,
  });
  const marksman = mk({
    id: 'crew-2',
    name: 'Nell Crow',
    role: 'sniper',
    fightingStyle: 'crows-nest-marksman',
    position: { x: -4, y: 0, z: 0 },
    hp: 90,
  });
  const shanty = mk({
    id: 'crew-3',
    name: 'Pip Weaver',
    role: 'musician',
    fightingStyle: 'shanty-weaver',
    position: { x: -3, y: 0, z: -2 },
    hp: 95,
  });
  const captain = mk({
    id: 'crew-1',
    name: 'Kaelen Gale',
    role: 'captain',
    fightingStyle: 'gale-oathblade',
    position: { x: -2, y: 0, z: 2 },
    hp: 115,
  });
  const mage = mk({
    id: 'crew-2',
    name: 'Mira Squall',
    role: 'navigator',
    fightingStyle: 'weather-mage',
    position: { x: -4, y: 0, z: 0 },
    hp: 88,
  });
  const doctor = mk({
    id: 'crew-3',
    name: 'Sera Tide',
    role: 'doctor',
    fightingStyle: 'tide-mender',
    position: { x: -3, y: 0, z: -2 },
    hp: 92,
  });

  switch (scenarioId) {
    case 'solo-bladesman':
      return [bladesman];
    case 'solo-marksman':
      return [marksman];
    case 'solo-shanty':
      return [shanty];
    case 'duo':
      return [bladesman, marksman];
    case 'full-eight':
      return [captain, mage, doctor];
    case 'decoupled':
      return [bladesman, marksman, shanty];
    case 'trio':
    default:
      return [bladesman, marksman, shanty];
  }
}

export function startGame({ canvasHost, hudRoot }) {
  const arena = createArena(canvasHost);
  const hud = createHud(hudRoot);

  const keys = new Set();
  let scenarioId = 'trio';
  let couplingMode = 'coupled'; // 'coupled' | 'decoupled'
  let aimMode = AIM_MODES.FREE;
  let strikeShapeMode = STRIKE_SHAPE_MODES.AUTO;
  let lockedTargetId = null;
  let aimPoint = { x: 0, y: 0, z: 4 };
  let lastHandoff = null;
  let dodgeTimer = 0;
  let iFrames = 0;
  let chargeState = null;
  let anim = 0;

  const state = {
    mode: 'open-world',
    fighters: [],
    enemies: [],
    activeIndex: 0,
    detonationTracker: createDetonationTracker(),
    time: 0,
    round: 1,
    turnIndex: 0,
    aimMode,
    strikeShapeMode,
    couplingMode,
    lockedTargetId,
  };

  function activeFighter() {
    return state.fighters[state.activeIndex] || state.fighters[0] || null;
  }

  function lockedEnemy() {
    if (!lockedTargetId) return null;
    return state.enemies.find((e) => e.id === lockedTargetId && e.hp > 0) || null;
  }

  function refreshHud() {
    const f = activeFighter();
    hud.renderFighter(f, state.mode, { aimMode });
    hud.renderSlots(f, state.mode);
    hud.renderParty(state.fighters, f?.id);
    hud.syncIdentityControls(f, couplingMode, strikeShapeMode);
    hud.setAimModeUI(aimMode);
    hud.setStrikeShapeUI(strikeShapeMode);
    hud.setLockReadout(lockedEnemy());
  }

  function resetEncounter(nextScenario = scenarioId) {
    scenarioId = nextScenario;
    const startDecoupled = nextScenario === 'decoupled';
    couplingMode = startDecoupled ? 'decoupled' : 'coupled';
    state.couplingMode = couplingMode;
    state.fighters = buildParty(scenarioId, startDecoupled);
    state.enemies = enemyLayout();
    state.activeIndex = 0;
    state.mode = 'open-world';
    state.detonationTracker = createDetonationTracker();
    state.time = 0;
    state.round = 1;
    state.turnIndex = 0;
    chargeState = null;
    dodgeTimer = 0;
    iFrames = 0;
    lastHandoff = null;
    lockedTargetId = null;
    state.lockedTargetId = null;
    aimMode = AIM_MODES.FREE;
    state.aimMode = aimMode;
    strikeShapeMode = STRIKE_SHAPE_MODES.AUTO;
    state.strikeShapeMode = strikeShapeMode;
    hud.setMode(state.mode);
    hud.setActiveScenario(scenarioId);
    hud.setHandoff(null);
    hud.log(
      `Scenario: ${scenarioId} · coupling=${couplingMode}`,
      'system',
    );
    refreshHud();
  }

  function nearestEnemy(from, maxRange = 99) {
    let best = null;
    let bestD = maxRange;
    for (const e of state.enemies) {
      if (e.hp <= 0) continue;
      const d = distanceXZ(from.position, e.position);
      if (d < bestD) {
        bestD = d;
        best = e;
      }
    }
    return best;
  }

  function cycleLock(dir = 1) {
    const living = state.enemies.filter((e) => e.hp > 0);
    if (!living.length) {
      lockedTargetId = null;
      state.lockedTargetId = null;
      refreshHud();
      return;
    }
    const idx = living.findIndex((e) => e.id === lockedTargetId);
    const next = living[(idx + dir + living.length) % living.length];
    lockedTargetId = next.id;
    state.lockedTargetId = lockedTargetId;
    aimMode = AIM_MODES.LOCK;
    state.aimMode = aimMode;
    hud.log(`Target lock: ${next.name}`, 'system');
    refreshHud();
  }

  function setAimMode(mode) {
    aimMode = mode === AIM_MODES.LOCK ? AIM_MODES.LOCK : AIM_MODES.FREE;
    state.aimMode = aimMode;
    if (aimMode === AIM_MODES.LOCK && !lockedEnemy()) {
      const n = nearestEnemy(activeFighter() || { position: { x: 0, z: 0 } });
      if (n) {
        lockedTargetId = n.id;
        state.lockedTargetId = lockedTargetId;
      }
    }
    hud.log(`Aim mode: ${aimMode === AIM_MODES.LOCK ? 'Target Lock' : 'Free Aim'}`, 'system');
    refreshHud();
  }

  function setCouplingMode(mode) {
    couplingMode = mode === 'decoupled' ? 'decoupled' : 'coupled';
    state.couplingMode = couplingMode;
    if (couplingMode === 'coupled') {
      for (const f of state.fighters) forceCoupledDefaults(f);
      hud.log('Coupled mode: party snapped to 1-to-1 role↔style defaults', 'system');
    } else {
      hud.log('Decoupled mode: role and fighting style are independent', 'system');
    }
    refreshHud();
  }

  function onRoleChange(role) {
    const f = activeFighter();
    if (!f) return;
    if (couplingMode === 'coupled') {
      const result = coupleRoleToStyle(f, role);
      hud.log(
        result.styleChanged
          ? `${f.name}: role→${role}, style auto→${result.style}`
          : `${f.name}: role→${role}. ${result.note}`,
        'system',
      );
    } else {
      setFighterRole(f, role);
      hud.log(`${f.name}: role→${role} (style stays ${resolveFightingStyle(f)})`, 'system');
    }
    refreshHud();
  }

  function onStyleChange(style) {
    const f = activeFighter();
    if (!f) return;
    if (couplingMode === 'coupled') {
      coupleStyleToRole(f, style);
      hud.log(`${f.name}: style→${style}, role auto→${f.role}`, 'system');
    } else {
      setFighterFightingStyle(f, style);
      hud.log(`${f.name}: style→${style} (role stays ${f.role})`, 'system');
    }
    refreshHud();
  }

  function onWeaponChange(weaponType) {
    const f = activeFighter();
    if (!f || !WEAPON_TYPES[weaponType]) return;
    f.weaponType = weaponType;
    const w = WEAPON_TYPES[weaponType];
    hud.log(`${f.name}: weapon→${w.label} (${w.reach}u)`, 'system');
    refreshHud();
  }

  function onStrikeShape(mode) {
    strikeShapeMode =
      mode === 'wide'
        ? STRIKE_SHAPE_MODES.WIDE
        : mode === 'narrow'
          ? STRIKE_SHAPE_MODES.NARROW
          : STRIKE_SHAPE_MODES.AUTO;
    state.strikeShapeMode = strikeShapeMode;
    hud.log(`Strike shape: ${strikeShapeMode}`, 'system');
    refreshHud();
  }

  function onSkillResult(attacker, result) {
    if (!result?.ok) {
      if (result?.reason) hud.log(`${attacker.name}: ${result.reason}`, 'warn');
      return;
    }
    const firstId = result.results?.[0]?.targetId;
    arena.telegraphSkill(
      attacker,
      result.power,
      state.enemies.find((e) => e.id === firstId) ||
        state.fighters.find((e) => e.id === firstId),
    );

    if (isMeleePower(result.power)) {
      arena.flashMeleeStrike(attacker.weaponType || 'sword', strikeShapeMode, result.power);
    }

    for (const r of result.results || []) {
      arena.flashHit(r.targetId);
      const line = formatSkillLogLine(attacker.name, result.power, r);
      const kind = r.detonated ? 'combo' : r.kind === 'buff' || r.heal != null ? 'buff' : 'hit';
      hud.log(line, kind);
    }

    if (result.notes?.includes('riposte armed') && !(result.results || []).length) {
      hud.log(`${attacker.name}: Riposte Stance armed (braced + reaction)`, 'buff');
    }
    refreshHud();
  }

  function skillOptions(fighter) {
    return {
      aimMode,
      aimPoint,
      lockedTargetId,
      facingRadians: fighter.facing ?? 0,
      weaponTypeId: fighter.weaponType || 'sword',
      strikeShapeMode,
      useWeaponMelee: true,
      useAimFilter: true,
    };
  }

  function tryUseSlot(slotKey) {
    const fighter = activeFighter();
    if (!fighter || fighter.hp <= 0) return;

    const kit = getKit(resolveFightingStyle(fighter));
    const powerId = kit?.slots?.[slotKey];
    const power = powerId ? getPower(powerId) : null;

    // Face toward aim / lock / nearest before strike
    if (aimMode === AIM_MODES.LOCK && lockedEnemy()) {
      fighter.facing = facingToward(fighter.position, lockedEnemy().position);
    } else if (aimPoint) {
      fighter.facing = facingToward(fighter.position, aimPoint);
    }

    if (state.mode === 'turn-based') {
      const result = useSkill({
        attacker: fighter,
        targets: state.enemies.filter((e) => e.hp > 0),
        slotKey,
        mode: 'turn-based',
        detonationTracker: state.detonationTracker,
        allies: state.fighters,
        ...skillOptions(fighter),
        useWeaponMelee: false,
        useAimFilter: isRangedPower(power),
      });
      onSkillResult(fighter, result);
      if (result.ok) advanceTurnBased();
      return;
    }

    if (power?.openWorld?.chargeSeconds && slotKey === 'I') {
      if (chargeState) return;
      const cost = power.resourceCost ?? 0;
      if ((fighter.classResource?.value ?? 0) < cost) {
        hud.log(`${fighter.name}: need ${cost} Focus for Execution`, 'warn');
        return;
      }
      fighter.classResource.value -= cost;
      chargeState = {
        fighterId: fighter.id,
        powerId: power.id,
        elapsed: 0,
        required: power.openWorld.chargeSeconds,
        slotKey,
      };
      fighter.charging = { powerId: power.id, progress: 0 };
      hud.log(`${fighter.name}: charging ${power.name}…`, 'system');
      return;
    }

    const result = useSkill({
      attacker: fighter,
      targets: state.enemies.filter((e) => e.hp > 0),
      slotKey,
      mode: 'open-world',
      detonationTracker: state.detonationTracker,
      allies: state.fighters,
      ...skillOptions(fighter),
    });
    onSkillResult(fighter, result);
  }

  function finishCharge() {
    if (!chargeState) return;
    const fighter = state.fighters.find((f) => f.id === chargeState.fighterId);
    const power = getPower(chargeState.powerId);
    chargeState = null;
    if (!fighter || !power) return;
    fighter.charging = null;
    const savedCost = power.resourceCost;
    power.resourceCost = 0;
    const result = useSkill({
      attacker: fighter,
      targets: state.enemies.filter((e) => e.hp > 0),
      slotKey: 'I',
      mode: 'open-world',
      detonationTracker: state.detonationTracker,
      allies: state.fighters,
      ...skillOptions(fighter),
    });
    power.resourceCost = savedCost;
    onSkillResult(fighter, result);
  }

  function cancelChargeIfAny(reason = 'cancelled') {
    if (!chargeState) return;
    const fighter = state.fighters.find((f) => f.id === chargeState.fighterId);
    const power = getPower(chargeState.powerId);
    if (fighter && power) {
      const { refund, shortCd } = cancelMidCharge(
        fighter,
        power,
        chargeState.elapsed / chargeState.required,
      );
      hud.log(`${fighter.name}: charge ${reason} — refund ${refund}, CD ${shortCd}s`, 'warn');
    }
    chargeState = null;
    if (fighter) fighter.charging = null;
  }

  function toggleMode() {
    cancelChargeIfAny('mode switch');
    const report = switchCombatMode(state);
    const parity = assertHandoffParity(report.pre, report.post);
    lastHandoff = { ...report, parity };
    state.mode = report.post.mode;
    hud.setMode(state.mode);
    hud.setHandoff(lastHandoff);
    hud.log(
      `Mode handoff ${report.direction} — parity ${parity.ok ? 'OK' : 'FAIL'}`,
      parity.ok ? 'system' : 'warn',
    );
    if (!parity.ok) parity.errors.forEach((e) => hud.log(e, 'warn'));
    refreshHud();
  }

  function advanceTurnBased() {
    state.turnIndex += 1;
    const total =
      state.fighters.filter((f) => f.hp > 0).length +
      state.enemies.filter((e) => e.hp > 0).length;
    if (state.turnIndex >= Math.max(1, total)) {
      state.turnIndex = 0;
      state.round += 1;
      state.detonationTracker.roundUsed = Object.create(null);
      for (const u of [...state.fighters, ...state.enemies]) {
        tickStatusesTurnBased(u);
        for (const id of Object.keys(u.cooldowns || {})) {
          u.cooldowns[id] = Math.max(0, u.cooldowns[id] - 1);
          if (u.cooldowns[id] <= 0) delete u.cooldowns[id];
        }
      }
      hud.log(`Round ${state.round}`, 'system');
    }
    refreshHud();
  }

  function dodge() {
    if (state.mode !== 'open-world') return;
    if (dodgeTimer > 0) return;
    dodgeTimer = DODGE_TIME;
    iFrames = DODGE_TIME;
    cancelChargeIfAny('dodge interrupt');
    const f = activeFighter();
    if (f) hud.log(`${f.name}: dodge`, 'system');
  }

  function swapTo(index) {
    if (index < 0 || index >= state.fighters.length) return;
    if (state.fighters[index].hp <= 0) {
      hud.log('Cannot swap to KO fighter', 'warn');
      return;
    }
    cancelChargeIfAny('swap interrupt');
    state.activeIndex = index;
    const f = activeFighter();
    hud.log(
      `Swapped to ${f.name} (${f.role} / ${getKit(resolveFightingStyle(f))?.displayName})`,
      'system',
    );
    refreshHud();
  }

  function handleEnemyAttack(enemy, target, dmg) {
    if (iFrames > 0) return;
    const fighter = target;
    if (fighter.classResource?.stanceActive || hasStatus(fighter, 'braced')) {
      // Keel: damage taken while braced → Brace Integrity
      if (resolveFightingStyle(fighter) === 'keel-bulwark') {
        fighter.classResource.value = Math.min(
          fighter.classResource.max,
          fighter.classResource.value + dmg,
        );
      }
      if (resolveFightingStyle(fighter) === 'twin-tide-bladesman') {
        fighter.classResource = {
          ...fighter.classResource,
          stanceActive: false,
          stanceTimeLeft: 0,
        };
        clearStatus(fighter, 'braced');
        fighter.reactionAvailable = false;
        gainFocusEdge(fighter, 1);
        enemy.hp = Math.max(0, enemy.hp - 12);
        arena.flashHit(enemy.id);
        arena.telegraphSkill(fighter, getPower('pwr-rising-slash'), enemy);
        hud.log(`${fighter.name}: RIPOSTE! Negated hit and countered ${enemy.name} for 12`, 'combo');
        refreshHud();
        return;
      }
      // Brace plate / other braced: reduce incoming, keep stance briefly
      dmg = Math.max(1, Math.floor(dmg * 0.4));
    }
    fighter.hp = Math.max(0, fighter.hp - dmg);
    arena.flashHit(fighter.id);
    hud.log(`${enemy.name} hits ${fighter.name} for ${dmg}`, 'hurt');
    if (fighter.hp <= 0) {
      hud.log(`${fighter.name} is down!`, 'warn');
      const next = state.fighters.findIndex((f) => f.hp > 0);
      if (next >= 0) swapTo(next);
    }
    refreshHud();
  }

  // Pointer aiming
  function onPointerMove(e) {
    const hit = arena.raycastGround(e.clientX, e.clientY);
    if (hit) aimPoint = hit;
  }

  function onPointerDown(e) {
    if (e.target !== arena.canvas) return;
    const picked = arena.pickEnemyAt(e.clientX, e.clientY, state.enemies);
    if (picked) {
      lockedTargetId = picked.id;
      state.lockedTargetId = lockedTargetId;
      aimMode = AIM_MODES.LOCK;
      state.aimMode = aimMode;
      hud.log(`Clicked lock: ${picked.name}`, 'system');
      refreshHud();
      return;
    }
    const hit = arena.raycastGround(e.clientX, e.clientY);
    if (hit) {
      aimPoint = hit;
      if (aimMode === AIM_MODES.FREE) {
        const f = activeFighter();
        if (f) f.facing = facingToward(f.position, aimPoint);
      }
    }
  }

  window.addEventListener('pointermove', onPointerMove);
  arena.canvas.addEventListener('pointerdown', onPointerDown);

  window.addEventListener('keydown', (e) => {
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    const block = [
      ' ',
      'Tab',
      'Shift',
      'w',
      'a',
      's',
      'd',
      'j',
      'k',
      'l',
      'i',
      '1',
      '2',
      '3',
      'q',
      'e',
      'r',
    ];
    if ([' ', 'Tab', 'Shift'].includes(e.key) || block.includes(key)) {
      e.preventDefault();
    }
    keys.add(e.key === ' ' ? 'space' : key);

    if (key === 'tab') toggleMode();
    if (key === 'j') tryUseSlot('J');
    if (key === 'k') tryUseSlot('K');
    if (key === 'l') tryUseSlot('L');
    if (key === 'i') tryUseSlot('I');
    if (key === '1') swapTo(0);
    if (key === '2') swapTo(1);
    if (key === '3') swapTo(2);
    if (key === 'q') cycleLock(-1);
    if (key === 'e') cycleLock(1);
    if (key === 'r') {
      setAimMode(aimMode === AIM_MODES.FREE ? AIM_MODES.LOCK : AIM_MODES.FREE);
    }
    if (key === 'space' || e.key === 'Shift') dodge();
  });

  window.addEventListener('keyup', (e) => {
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    keys.delete(e.key === ' ' ? 'space' : key);
    keys.delete('Shift');
  });

  hud.bind({
    onScenario: (id) => resetEncounter(id),
    onModeToggle: () => toggleMode(),
    onReset: () => resetEncounter(scenarioId),
    onCouplingMode: setCouplingMode,
    onAimMode: setAimMode,
    onRoleChange,
    onStyleChange,
    onWeaponChange,
    onStrikeShape,
    onCycleLock: cycleLock,
  });

  let last = performance.now();
  function frame(now) {
    anim = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    state.time += dt;
    if (iFrames > 0) iFrames = Math.max(0, iFrames - dt);
    if (dodgeTimer > 0) dodgeTimer = Math.max(0, dodgeTimer - dt);

    // Clear dead lock
    if (lockedTargetId && !lockedEnemy()) {
      lockedTargetId = null;
      state.lockedTargetId = null;
    }

    const fighter = activeFighter();

    if (state.mode === 'open-world' && fighter && fighter.hp > 0) {
      let mx = 0;
      let mz = 0;
      if (keys.has('w')) mz -= 1;
      if (keys.has('s')) mz += 1;
      if (keys.has('a')) mx -= 1;
      if (keys.has('d')) mx += 1;
      const moving = mx !== 0 || mz !== 0;
      fighter.isMoving = moving;
      if (moving) {
        const len = Math.hypot(mx, mz) || 1;
        const speed = dodgeTimer > 0 ? DODGE_SPEED : MOVE_SPEED;
        fighter.position.x += (mx / len) * speed * dt;
        fighter.position.z += (mz / len) * speed * dt;
        const lim = 13;
        fighter.position.x = Math.max(-lim, Math.min(lim, fighter.position.x));
        fighter.position.z = Math.max(-lim, Math.min(lim, fighter.position.z));
        fighter.facing = Math.atan2(mx / len, mz / len);
      }
      fighter.position.y = arena.sampleGroundHeight(fighter.position.x, fighter.position.z);

      // Face lock / aim when standing still
      if (!moving) {
        if (aimMode === AIM_MODES.LOCK && lockedEnemy()) {
          fighter.facing = facingToward(fighter.position, lockedEnemy().position);
        } else if (aimPoint) {
          fighter.facing = facingToward(fighter.position, aimPoint);
        }
      }

      if (chargeState && chargeState.fighterId === fighter.id) {
        if (moving) {
          cancelChargeIfAny('moved');
        } else {
          chargeState.elapsed += dt;
          fighter.charging = {
            powerId: chargeState.powerId,
            progress: chargeState.elapsed / chargeState.required,
          };
          if (chargeState.elapsed >= chargeState.required) finishCharge();
        }
      }

      for (const f of state.fighters) {
        if (f.hp <= 0) continue;
        const inactive = state.time - (f.lastSkillAt || 0);
        tickOpenWorldResource(f, dt, {
          isMoving: f.id === fighter.id ? moving : f.isMoving,
          onHighGround: isOnHighGround(f.position),
          inactiveSeconds: inactive,
        });
        tickStatusesOpenWorld(f, dt);
        tickCooldownsOpenWorld(f, dt);
      }
      for (const e of state.enemies) tickStatusesOpenWorld(e, dt);
      tickDetonationLockouts(state.detonationTracker, dt);

      for (const c of state.fighters) {
        updateCompanionAI(c, {
          dt,
          player: fighter,
          enemies: state.enemies,
          allies: state.fighters,
          mode: state.mode,
          detonationTracker: state.detonationTracker,
          sampleGroundHeight: arena.sampleGroundHeight,
          onSkillUsed: onSkillResult,
        });
      }
      for (const e of state.enemies) {
        updateEnemyAI(e, {
          dt,
          player: fighter,
          sampleGroundHeight: arena.sampleGroundHeight,
          mode: state.mode,
          onEnemyAttack: handleEnemyAttack,
        });
      }
    }

    const band = fighter ? getKit(resolveFightingStyle(fighter))?.engagementBand : null;
    const previewPower = fighter ? getSlotPower(resolveFightingStyle(fighter), 'J') : null;
    const showMelee =
      state.mode === 'open-world' &&
      fighter &&
      fighter.hp > 0 &&
      (band === 'melee' || isMeleePower(previewPower));

    const showAim =
      state.mode === 'open-world' &&
      fighter &&
      fighter.hp > 0 &&
      (aimMode === AIM_MODES.FREE || aimMode === AIM_MODES.LOCK);

    arena.update(
      state.fighters,
      state.enemies,
      dt,
      fighter ? fighter.position : { x: 0, y: 0, z: 0 },
      {
        melee: {
          visible: Boolean(showMelee),
          position: fighter?.position,
          facing: fighter?.facing ?? 0,
          weaponTypeId: fighter?.weaponType || 'sword',
          strikeShapeMode,
          power: previewPower,
        },
        aim: {
          mode: aimMode,
          aimPoint,
          attackerPos: fighter?.position,
          lockedEnemy: lockedEnemy(),
          showAim: Boolean(showAim),
        },
      },
    );

    if (Math.floor(state.time * 10) !== Math.floor((state.time - dt) * 10)) {
      refreshHud();
    }
  }

  resetEncounter('trio');
  requestAnimationFrame(frame);

  const api = {
    getState: () => ({
      ...state,
      aimMode,
      strikeShapeMode,
      couplingMode,
      lockedTargetId,
      aimPoint,
    }),
    resetEncounter,
    toggleMode,
    tryUseSlot,
    swapTo,
    setCouplingMode,
    setAimMode,
    onStrikeShape,
    cycleLock,
    onRoleChange,
    onStyleChange,
    onWeaponChange,
    getLastHandoff: () => lastHandoff,
    activeFighter,
    getAimPoint: () => aimPoint,
    setAimPoint: (p) => {
      aimPoint = p;
    },
    hud,
    arena,
    applyDecouple: (on) => setCouplingMode(on ? 'decoupled' : 'coupled'),
  };
  window.__C12_PROTO__ = api;
  return api;
}
