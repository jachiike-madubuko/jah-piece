import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CONTROL_ACTION_DEFS,
  CONTROL_PRESETS,
  DUALSENSE_BUTTON_META,
  applyControlPreset,
  captureGamepadRebindInput,
  createDefaultControlSettings,
  evaluateGamepadFrame,
  exportControlSettingsJson,
  formatGamepadBinding,
  getActionPromptBadge,
  importControlSettingsJson,
  isDualSenseGamepadId,
  rebindGamepadAction,
  rebindKeyboardAction,
} from './controlBindings';
import { InputController } from './input';
import {
  decodeDpadHat,
  decodeRawHatAxis,
  normalizeBrowserGamepad,
  parsePlayStationHidReport,
} from './dualSenseHid';

test('all 3 PS5 presets cover every registered action with valid DualSense indices and D-Pad crew slots', () => {
  for (const preset of Object.values(CONTROL_PRESETS)) {
    for (const def of CONTROL_ACTION_DEFS) {
      const entry = preset.bindings[def.id];
      assert.ok(entry, `Preset ${preset.id} missing binding for ${def.id}`);
      assert.ok(entry.keyboard.length > 0, `Preset ${preset.id} missing keyboard for ${def.id}`);
      const optionalOnAltPreset =
        preset.id !== 'ps5_action_brawler' && (def.id === 'heavy' || def.id === 'block');
      if (!optionalOnAltPreset) {
        assert.ok(entry.gamepad, `Preset ${preset.id} missing gamepad for ${def.id}`);
      }
      if (entry.gamepad) {
        assert.ok(
          entry.gamepad.button >= 0 && entry.gamepad.button <= 17,
          `Preset ${preset.id} button out of range for ${def.id}`,
        );
        assert.ok(
          DUALSENSE_BUTTON_META[entry.gamepad.button],
          `Missing DualSense metadata for button ${entry.gamepad.button}`,
        );
      }
    }
    // Crew Swap C1-3 alignment: D-Pad Up/Right/Down/Left -> Crew Slots 1–4
    assert.equal(preset.bindings.crewSlot1.gamepad?.button, 12);
    assert.equal(preset.bindings.crewSlot2.gamepad?.button, 15);
    assert.equal(preset.bindings.crewSlot3.gamepad?.button, 13);
    assert.equal(preset.bindings.crewSlot4.gamepad?.button, 14);
  }
});

test('evaluateGamepadFrame enforces rising-edge justPressed vs continuous held across frames', () => {
  const settings = createDefaultControlSettings('ps5_action_brawler');
  const empty = Array<boolean>(18).fill(false);
  const squarePressed = Array<boolean>(18).fill(false);
  squarePressed[2] = true; // Square = attack in Action-Brawler

  // Frame 1: Square goes from false -> true
  const f1 = evaluateGamepadFrame({ pressed: squarePressed, prevPressed: empty, settings });
  assert.equal(f1.justPressed.attack, true);
  assert.equal(f1.held.attack, true);

  // Frame 2: Square stays held
  const f2 = evaluateGamepadFrame({ pressed: squarePressed, prevPressed: squarePressed, settings });
  assert.equal(f2.justPressed.attack, false);
  assert.equal(f2.held.attack, true);

  // Frame 3: Square released
  const f3 = evaluateGamepadFrame({ pressed: empty, prevPressed: squarePressed, settings });
  assert.equal(f3.justPressed.attack, false);
  assert.equal(f3.held.attack, false);
});

test('evaluateGamepadFrame gives chord bindings priority and suppresses same-button single action', () => {
  const settings = createDefaultControlSettings('ps5_action_brawler');
  // In Action-Brawler: power1 = R1 (5), teamCombo = L1 (4) + R1 (5)
  const l1Only = Array<boolean>(18).fill(false);
  l1Only[4] = true;
  const l1PlusR1 = Array<boolean>(18).fill(false);
  l1PlusR1[4] = true;
  l1PlusR1[5] = true;

  const res = evaluateGamepadFrame({ pressed: l1PlusR1, prevPressed: l1Only, settings });
  assert.equal(res.justPressed.teamCombo, true, 'L1+R1 chord should trigger teamCombo');
  assert.equal(res.held.teamCombo, true);
  assert.equal(res.justPressed.power1, false, 'Single R1 power1 must be suppressed when L1+R1 fires');
  assert.equal(res.held.power1, false);
});

test('rebindGamepadAction clears same-context conflicts while preserving cross-context naval bindings', () => {
  const settings = createDefaultControlSettings('ps5_action_brawler');
  // Currently dodge = Circle (1, on-foot), navalSpyglass = Circle (1, naval), attack = Square (2, on-foot)
  const { settings: next, clearedConflicts } = rebindGamepadAction(settings, 'attack', {
    button: 1,
    modifier: null,
  });

  assert.equal(next.presetId, 'custom');
  assert.equal(next.bindings.attack.gamepad?.button, 1);
  assert.equal(next.bindings.dodge.gamepad, null, 'Same-context on-foot dodge should be cleared');
  assert.deepEqual(clearedConflicts, ['dodge']);
  assert.equal(
    next.bindings.navalSpyglass.gamepad?.button,
    1,
    'Cross-context navalSpyglass should remain bound to Circle',
  );
});

test('captureGamepadRebindInput detects single button press and modifier chord', () => {
  const empty = Array<boolean>(18).fill(false);
  const crossOnly = Array<boolean>(18).fill(false);
  crossOnly[0] = true;

  const single = captureGamepadRebindInput(crossOnly, empty);
  assert.deepEqual(single, { button: 0, modifier: null });

  const l1Held = Array<boolean>(18).fill(false);
  l1Held[4] = true;
  const l1AndTri = Array<boolean>(18).fill(false);
  l1AndTri[4] = true;
  l1AndTri[3] = true;

  const chord = captureGamepadRebindInput(l1AndTri, l1Held);
  assert.deepEqual(chord, { button: 3, modifier: 4 });
  assert.equal(formatGamepadBinding(chord), 'L1+△');
});

test('JSON export/import round-trips custom bindings and rejects malformed input', () => {
  let settings = createDefaultControlSettings('ps5_souls_tactical');
  settings = { ...settings, promptMode: 'ps5', stickDeadzone: 0.22, cameraSensitivity: 1.6, invertLookY: true };
  settings = rebindGamepadAction(settings, 'dodge', { button: 0, modifier: null }).settings;

  const json = exportControlSettingsJson(settings);
  const imported = importControlSettingsJson(json);
  assert.equal(imported.ok, true);
  if (imported.ok) {
    assert.equal(imported.settings.promptMode, 'ps5');
    assert.equal(imported.settings.stickDeadzone, 0.22);
    assert.equal(imported.settings.cameraSensitivity, 1.6);
    assert.equal(imported.settings.invertLookY, true);
    assert.equal(imported.settings.bindings.dodge.gamepad?.button, 0);
  }

  const badJson = importControlSettingsJson('{invalid');
  assert.equal(badJson.ok, false);
  const missingBindings = importControlSettingsJson('{"foo":1}');
  assert.equal(missingBindings.ok, false);
});

test('getActionPromptBadge responds to auto, ps5, and keyboard prompt modes and DualSense detection', () => {
  const brawler = createDefaultControlSettings('ps5_action_brawler');
  assert.equal(getActionPromptBadge(brawler, 'attack', 'keyboard'), 'J');
  assert.equal(getActionPromptBadge(brawler, 'attack', 'gamepad'), '□');
  assert.equal(getActionPromptBadge(brawler, 'teamCombo', 'gamepad'), 'L1+R1');

  const forcedPs5 = { ...brawler, promptMode: 'ps5' as const };
  assert.equal(getActionPromptBadge(forcedPs5, 'attack', 'keyboard'), '□');

  const souls = applyControlPreset(forcedPs5, 'ps5_souls_tactical');
  assert.equal(getActionPromptBadge(souls, 'attack', 'keyboard'), 'R1');
  assert.equal(getActionPromptBadge(souls, 'power1', 'keyboard'), 'R2');

  const forcedKb = { ...souls, promptMode: 'keyboard' as const };
  assert.equal(getActionPromptBadge(forcedKb, 'attack', 'gamepad'), 'J');

  assert.equal(isDualSenseGamepadId('DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)'), true);
  assert.equal(isDualSenseGamepadId('Xbox Wireless Controller'), false);
});

test('InputController honors rebound keyboard keys and flushes cleanly across transitions', () => {
  const ctrl = new InputController();
  const base = createDefaultControlSettings('ps5_action_brawler');
  const rebound = rebindKeyboardAction(base, 'attack', 'KeyZ').settings;
  ctrl.setControlSettings(rebound);

  ctrl.handleKeyDownCode('KeyZ');
  const frame1 = ctrl.sampleAndConsume(0.016);
  assert.equal(frame1.attackJustPressed, true, 'Rebound KeyZ should trigger attackJustPressed');

  ctrl.handleKeyDownCode('KeyJ');
  const frame2 = ctrl.sampleAndConsume(0.016);
  assert.equal(frame2.attackJustPressed, false, 'Old KeyJ should no longer trigger attack after rebind');

  ctrl.handleKeyDownCode('KeyZ');
  ctrl.flushForTransition();
  const frame3 = ctrl.sampleAndConsume(0.016);
  assert.equal(frame3.attackJustPressed, false, 'flushForTransition should clear queued presses');
});

test('parsePlayStationHidReport decodes DualSense USB 0x01 and Bluetooth 0x01 / 0x31 reports accurately', () => {
  // 1. DualSense USB Report (reportId 0x01, 63 bytes)
  const usbBuf = new ArrayBuffer(63);
  const usbView = new DataView(usbBuf);
  usbView.setUint8(0, 255); // LX = +1.0 (right)
  usbView.setUint8(1, 0); // LY = -1.0 (up)
  usbView.setUint8(2, 128); // RX = 0
  usbView.setUint8(3, 128); // RY = 0
  usbView.setUint8(4, 200); // L2 analog pressed
  usbView.setUint8(5, 0); // R2 released
  // b0: D-Pad Up (0) + Square (0x10) + Cross (0x20)
  usbView.setUint8(7, 0x00 | 0x10 | 0x20);
  // b1: R1 (0x02) + Options (0x20)
  usbView.setUint8(8, 0x02 | 0x20);
  // b2: Touchpad click (0x02)
  usbView.setUint8(9, 0x02);

  const usb = parsePlayStationHidReport({ reportId: 0x01, data: usbView, productId: 0x0ce6 });
  assert.ok(usb);
  assert.equal(usb.source, 'webhid');
  assert.ok(usb.axes[0] > 0.95);
  assert.ok(usb.axes[1] < -0.95);
  assert.equal(usb.buttons[0], true, 'Cross should be pressed');
  assert.equal(usb.buttons[2], true, 'Square should be pressed');
  assert.equal(usb.buttons[1], false, 'Circle should not be pressed');
  assert.equal(usb.buttons[5], true, 'R1 should be pressed');
  assert.equal(usb.buttons[6], true, 'L2 analog > 90 should register as pressed');
  assert.equal(usb.buttons[9], true, 'Options should be pressed');
  assert.equal(usb.buttons[12], true, 'D-Pad Up should be pressed');
  assert.equal(usb.buttons[13], false, 'D-Pad Down should be false');
  assert.equal(usb.buttons[17], true, 'Touchpad click should be pressed');

  // 2. DualSense Bluetooth Short Report (reportId 0x01, 9 bytes)
  const btShort = new DataView(new ArrayBuffer(9));
  btShort.setUint8(0, 128);
  btShort.setUint8(1, 128);
  btShort.setUint8(2, 128);
  btShort.setUint8(3, 128);
  btShort.setUint8(4, 0x02 | 0x40); // D-Pad Right (2) + Circle (0x40)
  btShort.setUint8(5, 0x01); // L1
  btShort.setUint8(6, 0x00);
  btShort.setUint8(7, 0);
  btShort.setUint8(8, 220); // R2 analog

  const shortParsed = parsePlayStationHidReport({
    reportId: 0x01,
    data: btShort,
    productId: 0x0ce6,
  });
  assert.ok(shortParsed);
  assert.equal(shortParsed.buttons[1], true, 'Circle should be pressed in BT short report');
  assert.equal(shortParsed.buttons[4], true, 'L1 should be pressed in BT short report');
  assert.equal(shortParsed.buttons[7], true, 'R2 analog should be pressed in BT short report');
  assert.equal(shortParsed.buttons[15], true, 'D-Pad Right should be pressed');

  // 3. DualSense Bluetooth Extended Report (reportId 0x31, 77 bytes)
  const btExt = new DataView(new ArrayBuffer(77));
  btExt.setUint8(0, 0x02); // BT header
  btExt.setUint8(1, 128);
  btExt.setUint8(2, 128);
  btExt.setUint8(3, 128);
  btExt.setUint8(4, 128);
  btExt.setUint8(8, 0x04 | 0x80); // D-Pad Down (4) + Triangle (0x80)
  btExt.setUint8(9, 0x80); // R3
  const extParsed = parsePlayStationHidReport({
    reportId: 0x31,
    data: btExt,
    productId: 0x0ce6,
  });
  assert.ok(extParsed);
  assert.equal(extParsed.buttons[3], true, 'Triangle should be pressed in BT 0x31 report');
  assert.equal(extParsed.buttons[11], true, 'R3 should be pressed in BT 0x31 report');
  assert.equal(extParsed.buttons[13], true, 'D-Pad Down should be pressed in BT 0x31 report');
});

test('normalizeBrowserGamepad repairs non-standard raw Sony DualSense layouts and hat axis', () => {
  assert.deepEqual(decodeDpadHat(8), [false, false, false, false]);
  assert.deepEqual(decodeRawHatAxis(-1), [true, false, false, false]); // Up
  assert.deepEqual(decodeRawHatAxis(3.2857), [false, false, false, false]); // Neutral

  const rawButtons = Array.from({ length: 14 }, () => ({ pressed: false, value: 0 }));
  rawButtons[0] = { pressed: true, value: 1 }; // Raw Square -> standard index 2
  rawButtons[1] = { pressed: true, value: 1 }; // Raw Cross -> standard index 0
  const rawAxes = [0.5, -0.25, 0.75, -1, -1, -0.6, 0, 0, 0, -1]; // axis 9 = -1 (D-Pad Up)

  const norm = normalizeBrowserGamepad({
    id: 'DualSense Wireless Controller (Vendor: 054c Product: 0ce6)',
    connected: true,
    mapping: '',
    buttons: rawButtons,
    axes: rawAxes,
  });

  assert.equal(norm.mapping, 'raw-dualsense-normalized');
  assert.equal(norm.buttons[2], true, 'Raw 0 should normalize to Square (index 2)');
  assert.equal(norm.buttons[0], true, 'Raw 1 should normalize to Cross (index 0)');
  assert.equal(norm.buttons[12], true, 'Raw axis 9 = -1 should normalize to D-Pad Up (index 12)');
  assert.equal(norm.axes[2], 0.75, 'Right stick X should read axis 2');
  assert.equal(norm.axes[3], -0.6, 'Right stick Y should read axis 5');
});


/** Runs `fn` with a fake standard gamepad whose pressed buttons the test controls. */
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
        buttons: Array.from({ length: 18 }, (_, i) => ({ pressed: pressed.has(i), value: pressed.has(i) ? 1 : 0 })),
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

test('Controls screen open: menu navigation works while the game ignores the controller and keyboard', () => {
  withFakePad((setPressed) => {
    const ctrl = new InputController();
    ctrl.setControlSettings(createDefaultControlSettings('ps5_action_brawler'));
    setPressed(7); // R2 already held when the screen opens
    ctrl.sampleAndConsume(0.016);
    ctrl.setControlsScreenOpen(true);
    ctrl.syncMenuNavBaseline();
    assert.equal(ctrl.sampleAndConsume(0.016).gomuGrappleHeld, false, 'A held R2 must not leak into the game');

    setPressed(1);
    assert.equal(ctrl.pollMenuNav(), 'cancel', 'Circle must reach the Controls screen');
    assert.equal(ctrl.sampleAndConsume(0.016).dodgeJustPressed, false, 'Circle must not dodge');
    setPressed(9);
    assert.equal(ctrl.pollGamepadPauseEdge(), false, 'Options must not pause the game underneath');
    ctrl.handleKeyDownCode('KeyJ');
    assert.equal(ctrl.sampleAndConsume(0.016).attackJustPressed, false, 'Keyboard must not attack');

    // The press that closes the screen must not reach the game, but the next one must
    setPressed(1);
    ctrl.setControlsScreenOpen(false);
    assert.equal(ctrl.sampleAndConsume(0.016).dodgeJustPressed, false, 'Closing press must not dodge');
    setPressed();
    ctrl.sampleAndConsume(0.016);
    setPressed(1);
    assert.equal(ctrl.sampleAndConsume(0.016).dodgeJustPressed, true, 'A fresh Circle dodges again');
  });
});

test('Listening for a new button blocks menu navigation too, and ending it keeps the game blocked', () => {
  withFakePad((setPressed) => {
    const ctrl = new InputController();
    ctrl.setControlSettings(createDefaultControlSettings('ps5_action_brawler'));
    ctrl.setControlsScreenOpen(true);
    ctrl.setRebindCaptureActive(true);
    setPressed(1);
    assert.equal(ctrl.pollMenuNav(), null, 'Circle is being recorded, so it must not navigate');

    ctrl.setRebindCaptureActive(false);
    ctrl.syncMenuNavBaseline();
    assert.equal(ctrl.pollMenuNav(), null, 'The recorded press, still held, must not navigate');
    assert.equal(ctrl.sampleAndConsume(0.016).dodgeJustPressed, false, 'Screen is still open, so the game stays blocked');
    setPressed();
    ctrl.pollMenuNav();
    setPressed(1);
    assert.equal(ctrl.pollMenuNav(), 'cancel', 'Navigation resumes on the next press');
  });
});

test('L2 is the left arm and R2 is the right arm for a gomu user on foot', () => {
  withFakePad((setPressed) => {
    const ctrl = new InputController();
    ctrl.setControlSettings(createDefaultControlSettings('ps5_action_brawler'));
    ctrl.setGomuOnFootArms(true);
    setPressed(6);
    const left = ctrl.sampleAndConsume(0.016);
    assert.equal(left.gomuLeftArmHeld, true);
    assert.equal(left.gomuLeftArmJustPressed, true);
    assert.equal(left.gomuAimHeld, false, 'L2 is not aim mode');
    assert.equal(left.targetCycleNextJustPressed, false, 'L2 must not cycle lock targets for a gomu user on foot');
    setPressed(7);
    const right = ctrl.sampleAndConsume(0.016);
    assert.equal(right.gomuRightArmHeld, true);
    assert.equal(right.gomuRightArmJustPressed, true);
    assert.equal(right.gomuLeftArmJustReleased, true);
    assert.equal(right.power2JustPressed, false, 'R2 must not fire Power Slot 2 for a gomu user on foot');
    setPressed();
    const released = ctrl.sampleAndConsume(0.016);
    assert.equal(released.gomuRightArmJustReleased, true);
    assert.equal(released.gomuRightArmHeld, false);
  });
});

test('right mouse is the left arm and left mouse or KeyV is the right arm', () => {
  const ctrl = new InputController();
  ctrl.setControlSettings(createDefaultControlSettings('ps5_action_brawler'));
  ctrl.setGomuOnFootArms(true);
  ctrl.setCanvasMouseButton(2, true);
  const left = ctrl.sampleAndConsume(0.016);
  assert.equal(left.gomuLeftArmHeld, true);
  assert.equal(left.gomuAimHeld, false);
  ctrl.setCanvasMouseButton(2, false);
  ctrl.setCanvasMouseButton(0, true);
  const rightMouse = ctrl.sampleAndConsume(0.016);
  assert.equal(rightMouse.gomuRightArmHeld, true);
  assert.equal(rightMouse.gomuRightArmJustPressed, true);
  ctrl.setCanvasMouseButton(0, false);
  ctrl.sampleAndConsume(0.016);
  ctrl.handleKeyDownCode('KeyV');
  const keyV = ctrl.sampleAndConsume(0.016);
  assert.equal(keyV.gomuRightArmHeld, true);
  assert.equal(keyV.gomuRightArmJustPressed, true);
});

test('R2 still fires Power Slot 2 when the gomu arm scheme is off', () => {
  withFakePad((setPressed) => {
    const ctrl = new InputController();
    ctrl.setControlSettings(createDefaultControlSettings('ps5_action_brawler'));
    ctrl.setGomuOnFootArms(false);
    setPressed(7);
    const power = ctrl.sampleAndConsume(0.016);
    assert.equal(power.gomuRightArmHeld, false);
    assert.equal(power.power2JustPressed, true, 'R2 still fires Power Slot 2 when the arm scheme is off');
  });
});

test('analog L2 still holds the left arm when the browser reports trigger travel without a pressed flag', () => {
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
          pressed: false,
          value: i === 6 ? 0.72 : 0,
        })),
      },
    ],
  });
  try {
    const ctrl = new InputController();
    ctrl.setControlSettings(createDefaultControlSettings('ps5_action_brawler'));
    ctrl.setGomuOnFootArms(true);
    assert.equal(ctrl.sampleAndConsume(0.016).gomuLeftArmHeld, true);
  } finally {
    if (original) Object.defineProperty(nav, 'getGamepads', original);
    else delete nav.getGamepads;
  }
});

test('right-stick axes stay on the snapshot while a rock can take throw aim', () => {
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
        axes: [0, 0, 0.8, -0.4],
        buttons: Array.from({ length: 18 }, () => ({ pressed: false, value: 0 })),
      },
    ],
  });
  try {
    const ctrl = new InputController();
    ctrl.setControlSettings(createDefaultControlSettings('ps5_action_brawler'));
    const snap = ctrl.sampleAndConsume(0.016);
    assert.ok(snap.lookStickX > 0.4, 'right stick X stays readable for throw aim');
    assert.ok(snap.lookStickY < -0.1, 'right stick Y stays readable for throw aim');
    assert.ok(Math.abs(snap.orbitDeltaX) > 0, 'orbit look still uses the right stick by default');
  } finally {
    if (original) Object.defineProperty(nav, 'getGamepads', original);
    else delete nav.getGamepads;
  }
});

test('holding a grabbed item freezes stick camera look so the stick can flick', () => {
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
        axes: [0, 0, 0.85, 0.2],
        buttons: Array.from({ length: 18 }, () => ({ pressed: false, value: 0 })),
      },
    ],
  });
  try {
    const ctrl = new InputController();
    ctrl.setControlSettings(createDefaultControlSettings('ps5_action_brawler'));
    ctrl.setGomuItemHeld(true);
    const frozen = ctrl.sampleAndConsume(0.016);
    assert.equal(frozen.orbitDeltaX, 0);
    assert.equal(frozen.orbitDeltaY, 0);
    assert.ok(frozen.lookStickX > 0.4);
  } finally {
    if (original) Object.defineProperty(nav, 'getGamepads', original);
    else delete nav.getGamepads;
  }
});

test('holding a rock freezes stick camera look and leaves mouse look', () => {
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
        axes: [0, 0, 0.9, 0.5],
        buttons: Array.from({ length: 18 }, () => ({ pressed: false, value: 0 })),
      },
    ],
  });
  try {
    const ctrl = new InputController();
    ctrl.setControlSettings(createDefaultControlSettings('ps5_action_brawler'));
    ctrl.setGomuRockHeld(true);
    const frozen = ctrl.sampleAndConsume(0.016);
    assert.equal(frozen.orbitDeltaX, 0);
    assert.equal(frozen.orbitDeltaY, 0);
    assert.ok(frozen.lookStickX > 0.4);
    ctrl.addOrbitDeltaForTest(4, 2);
    const mouse = ctrl.sampleAndConsume(0.016);
    assert.ok(Math.abs(mouse.orbitDeltaX) > 0, 'mouse drag still looks while a rock is held');
  } finally {
    if (original) Object.defineProperty(nav, 'getGamepads', original);
    else delete nav.getGamepads;
  }
});
