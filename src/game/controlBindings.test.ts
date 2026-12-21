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

test('all 3 PS5 presets cover every registered action with valid DualSense indices and D-Pad crew slots', () => {
  for (const preset of Object.values(CONTROL_PRESETS)) {
    for (const def of CONTROL_ACTION_DEFS) {
      const entry = preset.bindings[def.id];
      assert.ok(entry, `Preset ${preset.id} missing binding for ${def.id}`);
      assert.ok(entry.keyboard.length > 0, `Preset ${preset.id} missing keyboard for ${def.id}`);
      assert.ok(entry.gamepad, `Preset ${preset.id} missing gamepad for ${def.id}`);
      assert.ok(
        entry.gamepad.button >= 0 && entry.gamepad.button <= 17,
        `Preset ${preset.id} button out of range for ${def.id}`,
      );
      assert.ok(
        DUALSENSE_BUTTON_META[entry.gamepad.button],
        `Missing DualSense metadata for button ${entry.gamepad.button}`,
      );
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
