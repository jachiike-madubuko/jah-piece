import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CONTROL_PRESETS,
  createDefaultControlSettings,
  evaluateGamepadFrame,
  formatGamepadBinding,
  sanitizeControlSettings,
} from './controlBindings';
import { InputController } from './input';
import {
  GOMU_BASIC_COMBO,
  GOMU_BASE_HEAVY,
  GOMU_COMBO_WINDOW_SEC,
  advanceGomuComboStep,
  resolveGomuNeutralHeavy,
  stepGomuLaunchCharge,
} from './gomuCombat';
import {
  BLOCK_DAMAGE_MULT,
  PERFECT_PARRY_CHANCE,
  PERFECT_PARRY_WINDOW_SEC,
  canLandComboKnockUp,
  resolveHoldBlockHit,
  resolveCrossAction,
  routePadUltimateOrInteract,
  selectComboKnockUpTarget,
} from './padCombat';
import { createSeedDatabase } from '../data/database';
import {
  createOpenWorldFightState,
  resolveOpenWorldEnemyAttack,
} from './openWorldCombat';

function emptyPad(): boolean[] {
  return Array<boolean>(18).fill(false);
}

function withFakePad(fn: (setPressed: (...indices: number[]) => void) => void) {
  const pressed = new Set<number>();
  const nav = globalThis.navigator as unknown as Record<string, unknown>;
  const original = Object.getOwnPropertyDescriptor(nav, 'getGamepads');
  Object.defineProperty(nav, 'getGamepads', {
    configurable: true,
    value: () => [
      {
        id: 'DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)',
        index: 0,
        connected: true,
        mapping: 'standard',
        axes: [0, 0, 0, 0],
        buttons: Array.from({ length: 18 }, (_, i) => ({
          pressed: pressed.has(i),
          value: pressed.has(i) ? 1 : 0,
        })),
      },
    ],
  });
  try {
    fn((...indices) => {
      pressed.clear();
      indices.forEach((i) => pressed.add(i));
    });
  } finally {
    if (original) Object.defineProperty(nav, 'getGamepads', original);
    else delete nav.getGamepads;
  }
}

test('Action-Brawler pad keeps Square light, Circle dodge, R1 class skill, Cross jump', () => {
  const pad = CONTROL_PRESETS.ps5_action_brawler.bindings;
  assert.equal(pad.attack.gamepad?.button, 2);
  assert.equal(pad.dodge.gamepad?.button, 1);
  assert.equal(pad.power1.gamepad?.button, 5);
  assert.equal(pad.jump.gamepad?.button, 0);
  assert.equal(pad.teamCombo.gamepad?.button, 5);
  assert.equal(pad.teamCombo.gamepad?.modifier, 4);
});

test('Action-Brawler Triangle is heavy, not Ultimate or Interact', () => {
  const pad = CONTROL_PRESETS.ps5_action_brawler.bindings;
  assert.equal(pad.heavy.gamepad?.button, 3);
  assert.equal(pad.heavy.gamepad?.modifier ?? null, null);
  assert.equal(pad.ultimateInteract.gamepad?.modifier ?? null, 4);
  assert.equal(pad.ultimateInteract.gamepad?.modifier2 ?? null, 5);
  assert.equal(pad.interact.gamepad?.button, 17);
});

test('Action-Brawler Ultimate is L1+R1+Triangle and formats as that chord', () => {
  const binding = CONTROL_PRESETS.ps5_action_brawler.bindings.ultimateInteract.gamepad;
  assert.ok(binding);
  assert.equal(binding.button, 3);
  const mods = [binding.modifier ?? null, binding.modifier2 ?? null].filter((v) => v !== null).sort();
  assert.deepEqual(mods, [4, 5]);
  assert.equal(formatGamepadBinding(binding), 'L1+R1+△');
});

test('Action-Brawler L1 is block', () => {
  const pad = CONTROL_PRESETS.ps5_action_brawler.bindings;
  assert.equal(pad.block.gamepad?.button, 4);
  assert.equal(pad.block.gamepad?.modifier ?? null, null);
});

test('Triangle press fires heavy and does not fire Ultimate or Interact', () => {
  const settings = createDefaultControlSettings('ps5_action_brawler');
  const triangle = emptyPad();
  triangle[3] = true;
  const res = evaluateGamepadFrame({
    pressed: triangle,
    prevPressed: emptyPad(),
    settings,
  });
  assert.equal(res.justPressed.heavy, true);
  assert.equal(res.justPressed.ultimateInteract, false);
  assert.equal(res.justPressed.interact, false);
  assert.equal(res.justPressed.attack, false);
});

test('L1+R1+Triangle fires Ultimate and suppresses heavy, Gatling, burst, and block', () => {
  const settings = createDefaultControlSettings('ps5_action_brawler');
  const held = emptyPad();
  held[4] = true;
  held[5] = true;
  const chord = emptyPad();
  chord[4] = true;
  chord[5] = true;
  chord[3] = true;
  const res = evaluateGamepadFrame({
    pressed: chord,
    prevPressed: held,
    settings,
  });
  assert.equal(res.justPressed.ultimateInteract, true);
  assert.equal(res.justPressed.heavy, false);
  assert.equal(res.justPressed.power1, false);
  assert.equal(res.justPressed.teamCombo, false);
  assert.equal(res.held.block, false);
  assert.equal(res.held.teamCombo, false);
});

test('L1+R1 still fires burst and does not keep block held', () => {
  const settings = createDefaultControlSettings('ps5_action_brawler');
  const l1 = emptyPad();
  l1[4] = true;
  const chord = emptyPad();
  chord[4] = true;
  chord[5] = true;
  const res = evaluateGamepadFrame({
    pressed: chord,
    prevPressed: l1,
    settings,
  });
  assert.equal(res.justPressed.teamCombo, true);
  assert.equal(res.justPressed.power1, false);
  assert.equal(res.held.block, false);
});

test('hold L1 is block and does not fire a class skill', () => {
  const settings = createDefaultControlSettings('ps5_action_brawler');
  const l1 = emptyPad();
  l1[4] = true;
  const res = evaluateGamepadFrame({
    pressed: l1,
    prevPressed: emptyPad(),
    settings,
  });
  assert.equal(res.justPressed.block, true);
  assert.equal(res.held.block, true);
  assert.equal(res.justPressed.power1, false);
  assert.equal(res.justPressed.teamCombo, false);
});

test('touch pad click is Interact and Create still owns the map edge separately', () => {
  withFakePad((setPressed) => {
    const ctrl = new InputController();
    ctrl.setControlSettings(createDefaultControlSettings('ps5_action_brawler'));
    setPressed(17);
    const pad = ctrl.sampleAndConsume(0.016);
    assert.equal(pad.interactJustPressed, true);
    assert.equal(pad.heavyJustPressed, false);
    assert.equal(pad.ultimateJustPressed, false);
    assert.equal(pad.menuMapJustPressed, false, 'Touch pad click must not open the map');
    setPressed();
    ctrl.sampleAndConsume(0.016);
    setPressed(8);
    const create = ctrl.sampleAndConsume(0.016);
    assert.equal(create.menuMapJustPressed, true);
    assert.equal(create.interactJustPressed, false);
  });
});

test('gamepad Triangle samples as heavy, L1 as block, and Ultimate chord as ultimate', () => {
  withFakePad((setPressed) => {
    const ctrl = new InputController();
    ctrl.setControlSettings(createDefaultControlSettings('ps5_action_brawler'));
    ctrl.setGomuOnFootArms(true);

    setPressed(3);
    const heavy = ctrl.sampleAndConsume(0.016);
    assert.equal(heavy.heavyJustPressed, true);
    assert.equal(heavy.interactJustPressed, false);
    assert.equal(heavy.ultimateJustPressed, false);

    setPressed();
    ctrl.sampleAndConsume(0.016);
    setPressed(4);
    const block = ctrl.sampleAndConsume(0.016);
    assert.equal(block.blockHeld, true);
    assert.equal(block.blockJustPressed, true);
    assert.equal(block.power1JustPressed, false);

    setPressed();
    ctrl.sampleAndConsume(0.016);
    setPressed(4, 5, 3);
    const ult = ctrl.sampleAndConsume(0.016);
    assert.equal(ult.ultimateJustPressed, true);
    assert.equal(ult.heavyJustPressed, false);
    assert.equal(ult.interactJustPressed, false);
    assert.equal(ult.teamComboJustPressed, false);

    setPressed(6);
    const leftArm = ctrl.sampleAndConsume(0.016);
    assert.equal(leftArm.gomuLeftArmHeld, true);
    assert.equal(leftArm.targetCycleNextJustPressed, false);
    setPressed(7);
    const rightArm = ctrl.sampleAndConsume(0.016);
    assert.equal(rightArm.gomuRightArmHeld, true);
    assert.equal(rightArm.power2JustPressed, false);
  });
});

test('c-base-02: one Triangle from neutral is one grounded Base Gomu heavy', () => {
  assert.equal(GOMU_BASE_HEAVY.catalogId, 'c-base-02');
  assert.equal(GOMU_BASE_HEAVY.heavyKnockback, true);
  assert.ok(GOMU_BASE_HEAVY.damageMult > 1);
  const fired = resolveGomuNeutralHeavy({
    gear: 'BASE',
    grounded: true,
    comboStep: 0,
    timeSinceLastHit: GOMU_COMBO_WINDOW_SEC + 0.2,
  });
  assert.equal(fired.fired, true);
  assert.equal(fired.comboStep, 0, 'Heavy must not advance the Square wrap');
  assert.equal(fired.spec?.catalogId, 'c-base-02');
});

test('Triangle during the live Square window fires c-base-02', () => {
  const branched = resolveGomuNeutralHeavy({
    gear: 'BASE',
    grounded: true,
    comboStep: 0,
    timeSinceLastHit: 0.8,
  });
  assert.equal(branched.fired, true, 'Square-then-Triangle must land during the Square window');
  assert.equal(branched.spec?.catalogId, 'c-base-02');
  assert.equal(branched.comboStep, 0, 'Heavy must not advance the Square wrap');
});

test('Gomu Square wrap stays four steps after the heavy slice', () => {
  assert.equal(GOMU_BASIC_COMBO.length, 4);
  assert.equal(advanceGomuComboStep(3, 0.4).step, 0);
  const airborne = resolveGomuNeutralHeavy({
    gear: 'BASE',
    grounded: false,
    comboStep: 2,
  });
  assert.equal(airborne.fired, false);
  assert.equal(airborne.comboStep, 2);
  const geared = resolveGomuNeutralHeavy({
    gear: 'GEAR_2',
    grounded: true,
    comboStep: 1,
  });
  assert.equal(geared.fired, false);
  assert.equal(geared.comboStep, 1);
});

test('hold L1 cuts incoming damage; a timed L1 press can perfect-parry', () => {
  const blocked = resolveHoldBlockHit({
    blocking: true,
    blockHeldSeconds: 0.4,
    incomingDamage: 10,
    parryRoll: 0,
  });
  assert.equal(blocked.perfectParry, false);
  assert.equal(blocked.damage, Math.max(1, Math.round(10 * BLOCK_DAMAGE_MULT)));

  const parried = resolveHoldBlockHit({
    blocking: true,
    blockHeldSeconds: PERFECT_PARRY_WINDOW_SEC * 0.5,
    incomingDamage: 10,
    parryRoll: 0,
  });
  assert.equal(parried.perfectParry, true);
  assert.equal(parried.damage, 0);

  const missedChance = resolveHoldBlockHit({
    blocking: true,
    blockHeldSeconds: 0.05,
    incomingDamage: 10,
    parryRoll: PERFECT_PARRY_CHANCE + 0.01,
  });
  assert.equal(missedChance.perfectParry, false);
  assert.ok(missedChance.damage > 0);

  const open = resolveHoldBlockHit({
    blocking: false,
    blockHeldSeconds: 0,
    incomingDamage: 10,
    parryRoll: 0,
  });
  assert.equal(open.damage, 10);
  assert.equal(open.perfectParry, false);
});

test('held L1 block reduces a live enemy hit on the active player', () => {
  const db = createSeedDatabase();
  const luffy = db.crew.find((c) => c.fightingStyle === 'gomu') ?? db.crew[0];
  const fight = createOpenWorldFightState({
    encounter: db.encounters[0],
    activeFighter: luffy,
    squad: [luffy],
    enemiesDb: db.enemies,
    classKitsDb: db.classKits,
    centerPos: { x: 0, y: 1, z: 2.5 },
    getGroundHeight: () => 1,
  });
  const enemy = fight.enemies[0];
  const open = resolveOpenWorldEnemyAttack({
    fight,
    enemy,
    player: luffy,
    isActivePlayerTarget: true,
    rng: () => 0.95,
  });
  const guarded = resolveOpenWorldEnemyAttack({
    fight,
    enemy,
    player: luffy,
    isActivePlayerTarget: true,
    rng: () => 0.95,
    blockHeld: true,
    blockHeldSeconds: 0.5,
  });
  assert.ok(open.damageToPlayer > 0, 'Unblocked hit must land with this rng');
  assert.ok(guarded.damageToPlayer < open.damageToPlayer);
  assert.ok(guarded.damageToPlayer > 0);
});

test('Ultimate fires only when the meter is charged; Interact stays on its own press', () => {
  assert.deepEqual(
    routePadUltimateOrInteract({
      ultimatePressed: true,
      interactPressed: false,
      ultimateReady: true,
      keyboardCombined: false,
    }),
    { fireUltimate: true, fireInteract: false },
  );
  assert.deepEqual(
    routePadUltimateOrInteract({
      ultimatePressed: true,
      interactPressed: false,
      ultimateReady: false,
      keyboardCombined: false,
    }),
    { fireUltimate: false, fireInteract: false },
  );
  assert.deepEqual(
    routePadUltimateOrInteract({
      ultimatePressed: false,
      interactPressed: true,
      ultimateReady: true,
      keyboardCombined: false,
    }),
    { fireUltimate: false, fireInteract: true },
  );
  assert.deepEqual(
    routePadUltimateOrInteract({
      ultimatePressed: true,
      interactPressed: true,
      ultimateReady: false,
      keyboardCombined: true,
    }),
    { fireUltimate: false, fireInteract: true },
  );
});

test('Cross during a combo does a knock-up', () => {
  assert.equal(
    resolveCrossAction({
      grabbing: false,
      comboLastHitTime: 10,
      now: 10.4,
      comboWindowSec: GOMU_COMBO_WINDOW_SEC,
      canKnockUp: true,
    }),
    'knockup',
  );
});

test('Cross stays jump when combo knock-up cannot land, unless a grab is held', () => {
  assert.equal(
    resolveCrossAction({
      grabbing: false,
      comboLastHitTime: 10,
      now: 10.4,
      comboWindowSec: GOMU_COMBO_WINDOW_SEC,
      canKnockUp: false,
    }),
    'jump',
  );
  assert.equal(
    resolveCrossAction({
      grabbing: true,
      comboLastHitTime: 10,
      now: 10.4,
      comboWindowSec: GOMU_COMBO_WINDOW_SEC,
      canKnockUp: false,
    }),
    'sling-launch',
  );
  assert.equal(
    canLandComboKnockUp({ inFight: false, isGomu: true, nearestLivingDist: 2 }),
    false,
  );
  assert.equal(
    canLandComboKnockUp({ inFight: true, isGomu: false, nearestLivingDist: 2 }),
    false,
  );
  assert.equal(
    canLandComboKnockUp({ inFight: true, isGomu: true, nearestLivingDist: 4.3 }),
    false,
  );
  assert.equal(
    canLandComboKnockUp({ inFight: true, isGomu: true, nearestLivingDist: 3.1 }),
    true,
  );
});

test('Cross knock-up checks the lock-on target, not a nearer enemy', () => {
  const playerPos = { x: 0, z: 0 };
  const lockedFar = { id: 'dummy-0', hp: 10, x: 6.65, z: 0 };
  const nearer = { id: 'dummy-2', hp: 10, x: 1.8, z: 0 };
  const locked = selectComboKnockUpTarget({
    lockOnEnabled: true,
    lockedTargetId: 'dummy-0',
    living: [lockedFar, nearer],
    playerPos,
  });
  assert.equal(locked?.id, 'dummy-0');
  const lockedDist = Math.hypot(locked!.x - playerPos.x, locked!.z - playerPos.z);
  assert.equal(
    canLandComboKnockUp({ inFight: true, isGomu: true, nearestLivingDist: lockedDist }),
    false,
  );
  assert.equal(
    resolveCrossAction({
      grabbing: false,
      comboLastHitTime: 10,
      now: 10.4,
      comboWindowSec: GOMU_COMBO_WINDOW_SEC,
      canKnockUp: canLandComboKnockUp({
        inFight: true,
        isGomu: true,
        nearestLivingDist: lockedDist,
      }),
    }),
    'jump',
  );

  const unlocked = selectComboKnockUpTarget({
    lockOnEnabled: false,
    lockedTargetId: 'dummy-0',
    living: [lockedFar, nearer],
    playerPos,
  });
  assert.equal(unlocked?.id, 'dummy-2');
});

test('Cross while an arm is grabbing still launches the captain', () => {
  assert.equal(
    resolveCrossAction({
      grabbing: true,
      comboLastHitTime: 10,
      now: 10.2,
      comboWindowSec: GOMU_COMBO_WINDOW_SEC,
    }),
    'sling-launch',
  );
  const charging = stepGomuLaunchCharge({
    holdingTarget: true,
    jumpHeld: true,
    jumpJustReleased: false,
    charge: 0,
    walkingBack: false,
    dt: 0.2,
  });
  assert.equal(charging.fire, false);
  assert.ok(charging.charge > 0);
  const fired = stepGomuLaunchCharge({
    holdingTarget: true,
    jumpHeld: false,
    jumpJustReleased: true,
    charge: charging.charge,
    walkingBack: false,
    dt: 0.05,
  });
  assert.equal(fired.fire, true);
});

test('Cross with no combo and no grab stays jump', () => {
  assert.equal(
    resolveCrossAction({
      grabbing: false,
      comboLastHitTime: 10,
      now: 10 + GOMU_COMBO_WINDOW_SEC + 0.05,
      comboWindowSec: GOMU_COMBO_WINDOW_SEC,
    }),
    'jump',
  );
  assert.equal(
    resolveCrossAction({
      grabbing: false,
      comboLastHitTime: -10,
      now: 4,
      comboWindowSec: GOMU_COMBO_WINDOW_SEC,
    }),
    'jump',
  );
});

test('saved v2 Action-Brawler maps cannot keep Ultimate on lone Triangle', () => {
  const migrated = sanitizeControlSettings({
    presetId: 'ps5_action_brawler',
    promptMode: 'auto',
    stickDeadzone: 0.16,
    cameraSensitivity: 1,
    invertLookY: false,
    bindings: {
      ultimateInteract: {
        keyboard: 'KeyF',
        gamepad: { button: 3 },
      },
    },
  });
  assert.notEqual(
    migrated.bindings.ultimateInteract.gamepad?.button === 3 &&
      (migrated.bindings.ultimateInteract.gamepad?.modifier ?? null) === null,
    true,
    'Ultimate must not stay on lone Triangle after load',
  );
  assert.equal(migrated.bindings.heavy.gamepad?.button, 3);
  assert.equal(migrated.bindings.ultimateInteract.gamepad?.button, 3);
  assert.equal(migrated.bindings.ultimateInteract.gamepad?.modifier, 4);
  assert.equal(migrated.bindings.ultimateInteract.gamepad?.modifier2, 5);
});
