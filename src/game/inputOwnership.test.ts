import test from 'node:test';
import assert from 'node:assert/strict';
import { InputController } from './input';
import { createDefaultControlSettings } from './controlBindings';
import { NEUTRAL_INPUT, screenOwnsInput } from './inputOwnership';

const idle = {
  phase: 'playing',
  activeStoryBeatModalId: null as string | null,
  tutorialActive: false,
  tutorialPopupOpen: false,
  pvpActive: false,
  activePanel: null as string | null,
  pvpLobbyOpen: false,
};

test('story dialogue owns the input only while it is on screen', () => {
  assert.equal(screenOwnsInput({ ...idle, activeStoryBeatModalId: 'beat-wc-land' }), true);
  assert.equal(
    screenOwnsInput({ ...idle, phase: 'escape', activeStoryBeatModalId: 'beat-wc-land' }),
    false,
    'A scene marked open during an escape is not drawn, so it must not freeze the player',
  );
});

test('a tutorial pop-up owns the input while it is on screen', () => {
  assert.equal(
    screenOwnsInput({ ...idle, tutorialActive: true, tutorialPopupOpen: true }),
    true,
  );
  assert.equal(
    screenOwnsInput({ ...idle, phase: 'escape', tutorialActive: true, tutorialPopupOpen: true }),
    false,
  );
});

test('a side panel owns the input', () => {
  assert.equal(screenOwnsInput({ ...idle, activePanel: 'map' }), true);
});

test('the PvP lobby owns the input', () => {
  assert.equal(screenOwnsInput({ ...idle, pvpLobbyOpen: true }), true);
});

test('no screen owns the input when none is open', () => {
  assert.equal(screenOwnsInput(idle), false);
});

test('the neutral snapshot has no movement, camera, buttons or held R2', () => {
  assert.equal(NEUTRAL_INPUT.moveX, 0);
  assert.equal(NEUTRAL_INPUT.moveZ, 0);
  assert.equal(NEUTRAL_INPUT.sprint, false);
  assert.equal(NEUTRAL_INPUT.orbitDeltaX, 0);
  assert.equal(NEUTRAL_INPUT.orbitDeltaY, 0);
  assert.equal(NEUTRAL_INPUT.cameraRotateX, 0);
  assert.equal(NEUTRAL_INPUT.bracketRotateX, 0);
  assert.equal(NEUTRAL_INPUT.zoomDelta, 0);
  assert.equal(NEUTRAL_INPUT.gomuGrappleHeld, false);
  assert.equal(NEUTRAL_INPUT.gomuAimHeld, false);
  assert.equal(NEUTRAL_INPUT.gomuFireHeld, false);
  assert.equal(NEUTRAL_INPUT.gomuFireJustPressed, false);
  assert.equal(NEUTRAL_INPUT.gomuGrappleJustPressed, false);
  assert.equal(NEUTRAL_INPUT.gomuLeftArmHeld, false);
  assert.equal(NEUTRAL_INPUT.gomuRightArmHeld, false);
  assert.equal(NEUTRAL_INPUT.lookStickX, 0);
  assert.equal(NEUTRAL_INPUT.lookStickY, 0);
  assert.equal(NEUTRAL_INPUT.jumpJustPressed, false);
  assert.equal(NEUTRAL_INPUT.dodgeJustPressed, false);
  assert.equal(NEUTRAL_INPUT.attackJustPressed, false);
  assert.equal(NEUTRAL_INPUT.interactJustPressed, false);
  assert.equal(NEUTRAL_INPUT.pauseJustPressed, false);
  assert.equal(NEUTRAL_INPUT.menuMapJustPressed, false);
  assert.equal(NEUTRAL_INPUT.swapCrewIndexJustPressed, null);
  for (const [key, value] of Object.entries(NEUTRAL_INPUT)) {
    if (key === 'swapCrewIndexJustPressed') {
      assert.equal(value, null, `${key} must be empty`);
    } else if (typeof value === 'boolean') {
      assert.equal(value, false, `${key} must be false`);
    } else if (typeof value === 'number') {
      assert.equal(value, 0, `${key} must be 0`);
    }
  }
});

test('a button held through flushForTransition gives no fresh press until it is released', () => {
  const pressed = new Set<number>();
  const nav = globalThis.navigator as Navigator & { getGamepads?: () => unknown };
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
    const ctrl = new InputController();
    ctrl.setControlSettings(createDefaultControlSettings('ps5_action_brawler'));
    pressed.add(0); // X held
    assert.equal(ctrl.sampleAndConsume(0.016).jumpJustPressed, true);
    ctrl.flushForTransition();
    assert.equal(
      ctrl.sampleAndConsume(0.016).jumpJustPressed,
      false,
      'Still held after the flush, so it is not a fresh press',
    );
    pressed.clear();
    ctrl.sampleAndConsume(0.016);
    pressed.add(0);
    assert.equal(ctrl.sampleAndConsume(0.016).jumpJustPressed, true, 'A release and a new press jumps');
  } finally {
    if (original) Object.defineProperty(nav, 'getGamepads', original);
    else delete (nav as { getGamepads?: unknown }).getGamepads;
  }
});
