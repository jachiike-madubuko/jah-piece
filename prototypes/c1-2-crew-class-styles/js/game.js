/**
 * Prototype game loop: scenarios, controls, mode handoff, AI, skill use.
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

function buildParty(scenarioId, decoupled) {
  const bladesman = createFighter({
    id: 'crew-bladesman',
    name: 'Ryo Tide',
    role: decoupled ? 'navigator' : 'swordsman',
    fightingStyle: 'twin-tide-bladesman',
    position: { x: -2, y: 0, z: 2 },
    hp: 110,
  });
  const marksman = createFighter({
    id: 'crew-marksman',
    name: 'Nell Crow',
    role: 'sniper',
    fightingStyle: 'crows-nest-marksman',
    position: { x: -4, y: 0, z: 0 },
    hp: 90,
  });
  const shanty = createFighter({
    id: 'crew-shanty',
    name: 'Pip Weaver',
    role: 'musician',
    fightingStyle: 'shanty-weaver',
    position: { x: -3, y: 0, z: -2 },
    hp: 95,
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
  let decoupled = false;
  let lastHandoff = null;
  let dodgeTimer = 0;
  let iFrames = 0;
  let chargeState = null; // { fighterId, powerId, elapsed, required }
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
  };

  function activeFighter() {
    return state.fighters[state.activeIndex] || state.fighters[0] || null;
  }

  function resetEncounter(nextScenario = scenarioId) {
    scenarioId = nextScenario;
    if (nextScenario === 'decoupled') decoupled = true;
    state.fighters = buildParty(scenarioId, decoupled);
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
    hud.setMode(state.mode);
    hud.setActiveScenario(scenarioId);
    hud.setDecoupleChecked(decoupled);
    hud.setHandoff(null);
    hud.log(`Scenario: ${scenarioId}${decoupled ? ' (decoupled role/style on Twin-Tide)' : ''}`, 'system');
    refreshHud();
  }

  function refreshHud() {
    const f = activeFighter();
    hud.renderFighter(f, state.mode);
    hud.renderSlots(f, state.mode);
    hud.renderParty(state.fighters, f?.id);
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

  function onSkillResult(attacker, result) {
    if (!result?.ok) {
      if (result?.reason) hud.log(`${attacker.name}: ${result.reason}`, 'warn');
      return;
    }
    arena.telegraphSkill(attacker, result.power, state.enemies.find((e) => e.id === result.results?.[0]?.targetId));
    for (const r of result.results || []) {
      arena.flashHit(r.targetId);
      const bits = [`${result.power.name} → ${r.targetId} for ${r.damage}`];
      if (r.isCrit) bits.push('CRIT');
      if (r.detonated) bits.push('DETONATE');
      if (r.notes?.length) bits.push(r.notes.join(', '));
      hud.log(`${attacker.name}: ${bits.join(' · ')}`, r.detonated ? 'combo' : 'hit');
    }
    if (result.notes?.includes('riposte armed')) {
      hud.log(`${attacker.name}: Riposte Stance armed (braced + reaction)`, 'buff');
    }
    if (result.notes?.includes('mark applied')) {
      hud.log(`${attacker.name}: Hunter's Mark applied`, 'buff');
    }
    if (result.notes?.includes('shanty aura')) {
      hud.log(`${attacker.name}: Horizon Shanty amplified allies`, 'buff');
    }
    refreshHud();
  }

  function tryUseSlot(slotKey) {
    const fighter = activeFighter();
    if (!fighter || fighter.hp <= 0) return;

    if (state.mode === 'turn-based') {
      // Spend current unit's action-like slot simply
      const targets =
        slotKey === 'L' && resolveFightingStyle(fighter) === 'shanty-weaver'
          ? state.fighters
          : [nearestEnemy(fighter)].filter(Boolean);
      // For mark / wave need enemies
      const result = useSkill({
        attacker: fighter,
        targets: state.enemies.filter((e) => e.hp > 0),
        slotKey,
        mode: 'turn-based',
        detonationTracker: state.detonationTracker,
        allies: state.fighters,
      });
      onSkillResult(fighter, result);
      if (result.ok) advanceTurnBased();
      return;
    }

    // Open-world: Gilded Execution charges
    const slots = fighter;
    const style = resolveFightingStyle(fighter);
    const kit = getKit(style);
    const powerId = kit?.slots?.[slotKey];
    const power = powerId ? getPower(powerId) : null;

    if (power?.openWorld?.chargeSeconds && slotKey === 'I') {
      if (chargeState) return;
      const cost = power.resourceCost ?? 0;
      if ((fighter.classResource?.value ?? 0) < cost) {
        hud.log(`${fighter.name}: need ${cost} Focus for Execution`, 'warn');
        return;
      }
      // Spend upfront; cancel refunds 50%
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

    const targets = state.enemies.filter((e) => e.hp > 0);
    const result = useSkill({
      attacker: fighter,
      targets,
      slotKey,
      mode: 'open-world',
      detonationTracker: state.detonationTracker,
      allies: state.fighters,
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
    // Resource already spent; temporarily set cost 0 for resolve
    const savedCost = power.resourceCost;
    power.resourceCost = 0;
    const result = useSkill({
      attacker: fighter,
      targets: state.enemies.filter((e) => e.hp > 0),
      slotKey: 'I',
      mode: 'open-world',
      detonationTracker: state.detonationTracker,
      allies: state.fighters,
    });
    power.resourceCost = savedCost;
    onSkillResult(fighter, result);
  }

  function cancelChargeIfAny(reason = 'cancelled') {
    if (!chargeState) return;
    const fighter = state.fighters.find((f) => f.id === chargeState.fighterId);
    const power = getPower(chargeState.powerId);
    if (fighter && power) {
      const { refund, shortCd } = cancelMidCharge(fighter, power, chargeState.elapsed / chargeState.required);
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
    // End of "action": tick statuses for current unit lightly; rotate turn index
    state.turnIndex += 1;
    const total = state.fighters.filter((f) => f.hp > 0).length + state.enemies.filter((e) => e.hp > 0).length;
    if (state.turnIndex >= Math.max(1, total)) {
      state.turnIndex = 0;
      state.round += 1;
      state.detonationTracker.roundUsed = Object.create(null);
      for (const u of [...state.fighters, ...state.enemies]) {
        tickStatusesTurnBased(u);
        // Tick TB cooldowns by 1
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
    hud.log(`Swapped to ${f.name} (${f.role} / ${getKit(resolveFightingStyle(f))?.displayName})`, 'system');
    refreshHud();
  }

  function applyDecouple(on) {
    decoupled = on;
    const blades = state.fighters.find((f) => f.fightingStyle === 'twin-tide-bladesman');
    if (blades) {
      blades.role = on ? 'navigator' : 'swordsman';
      // fightingStyle stays twin-tide-bladesman — proves orthogonality
      hud.log(
        on
          ? `Decoupled: ${blades.name} role=navigator, fightingStyle=twin-tide-bladesman`
          : `Recoupled: ${blades.name} role=swordsman, fightingStyle=twin-tide-bladesman`,
        'system',
      );
      refreshHud();
    }
  }

  // Input
  window.addEventListener('keydown', (e) => {
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if ([' ', 'Tab', 'Shift'].includes(e.key) || ['w', 'a', 's', 'd', 'j', 'k', 'l', 'i', '1', '2', '3'].includes(key)) {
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
    onDecouple: (on) => applyDecouple(on),
  });

  function handleEnemyAttack(enemy, target, dmg) {
    if (iFrames > 0) return;
    const fighter = target;
    // Riposte: negate once + counter
    if (fighter.classResource?.stanceActive || hasStatus(fighter, 'braced')) {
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

  let last = performance.now();
  function frame(now) {
    anim = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    state.time += dt;
    if (iFrames > 0) iFrames = Math.max(0, iFrames - dt);
    if (dodgeTimer > 0) dodgeTimer = Math.max(0, dodgeTimer - dt);

    const fighter = activeFighter();

    if (state.mode === 'open-world' && fighter && fighter.hp > 0) {
      // Movement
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
      }
      fighter.position.y = arena.sampleGroundHeight(fighter.position.x, fighter.position.z);

      // Charge progress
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

      // Resources / statuses / CDs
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
      for (const e of state.enemies) {
        tickStatusesOpenWorld(e, dt);
      }
      tickDetonationLockouts(state.detonationTracker, dt);

      // AI companions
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

    arena.update(
      state.fighters,
      state.enemies,
      dt,
      fighter ? fighter.position : { x: 0, y: 0, z: 0 },
    );

    // Soft HUD refresh ~10Hz
    if (Math.floor(state.time * 10) !== Math.floor((state.time - dt) * 10)) {
      refreshHud();
    }
  }

  resetEncounter('trio');
  requestAnimationFrame(frame);

  // Expose for headless verification
  const api = {
    getState: () => state,
    resetEncounter,
    toggleMode,
    tryUseSlot,
    swapTo,
    applyDecouple,
    getLastHandoff: () => lastHandoff,
    activeFighter,
    hud,
    arena,
  };
  window.__C12_PROTO__ = api;
  return api;
}
