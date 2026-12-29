import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CONTROL_ACTION_DEFS,
  CONTROL_PRESETS,
} from './controlBindings';
import { InputController } from './input';
import { createDefaultControlSettings } from './controlBindings';
import {
  QA_TEST_LOG_STORAGE_KEY,
  QA_TEST_LOG_TOGGLE_CODE,
  addQaNote,
  describeQaScreen,
  formatQaNotes,
  isQaTestLogToggleCode,
  loadQaNotes,
  qaToggleStealsCombatControl,
} from './qaTestLog';

function withMemoryStorage(fn: (mem: Map<string, string>) => void) {
  const mem = new Map<string, string>();
  const prevWindow = (globalThis as { window?: unknown }).window;
  (globalThis as { window?: unknown }).window = {
    localStorage: {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => {
        mem.set(k, v);
      },
    },
  };
  try {
    fn(mem);
  } finally {
    (globalThis as { window?: unknown }).window = prevWindow;
  }
}

test('saving a note stores time, current screen, and text, then survives a reload', () => {
  withMemoryStorage((mem) => {
    const now = new Date('2026-12-29T03:20:00.000Z');
    const notes = addQaNote('Square felt late on dummy 2', 'practice-arena', now);
    assert.equal(notes.length, 1);
    assert.equal(notes[0]?.text, 'Square felt late on dummy 2');
    assert.equal(notes[0]?.screen, 'practice-arena');
    assert.equal(notes[0]?.at, '2026-12-29T03:20:00.000Z');
    assert.ok(mem.get(QA_TEST_LOG_STORAGE_KEY), 'note must land in localStorage');

    const reloaded = loadQaNotes();
    assert.equal(reloaded.length, 1);
    assert.equal(reloaded[0]?.text, 'Square felt late on dummy 2');
    assert.equal(reloaded[0]?.screen, 'practice-arena');
    assert.equal(reloaded[0]?.at, '2026-12-29T03:20:00.000Z');
  });
});

test('empty notes are rejected and later notes append', () => {
  withMemoryStorage(() => {
    assert.deepEqual(addQaNote('   ', 'title', new Date('2026-12-29T03:21:00.000Z')), []);
    addQaNote('title note', 'title', new Date('2026-12-29T03:21:00.000Z'));
    const notes = addQaNote('open world note', 'open-world', new Date('2026-12-29T03:22:00.000Z'));
    assert.equal(notes.length, 2);
    assert.equal(notes[1]?.screen, 'open-world');
  });
});

test('formatQaNotes is copyable plain text with time, screen, and body', () => {
  const text = formatQaNotes([
    {
      id: 'n1',
      at: '2026-12-29T03:20:00.000Z',
      screen: 'title',
      text: 'Need a QA log',
    },
  ]);
  assert.match(text, /2026-12-29T03:20:00.000Z/);
  assert.match(text, /title/);
  assert.match(text, /Need a QA log/);
});

test('describeQaScreen names title, practice arena, and open world', () => {
  assert.equal(
    describeQaScreen({
      phase: 'title',
      practiceArenaActive: false,
      openWorldFight: null,
      isSailing: false,
      pausedFromPhase: null,
    }),
    'title',
  );
  assert.equal(
    describeQaScreen({
      phase: 'playing',
      practiceArenaActive: true,
      openWorldFight: { isPracticeArena: true },
      isSailing: false,
      pausedFromPhase: null,
    }),
    'practice-arena',
  );
  assert.equal(
    describeQaScreen({
      phase: 'playing',
      practiceArenaActive: false,
      openWorldFight: null,
      isSailing: false,
      pausedFromPhase: null,
    }),
    'open-world',
  );
});

test('the QA log toggle is Backquote and does not steal Square, Triangle, Circle, Cross, L1, or R1', () => {
  assert.equal(QA_TEST_LOG_TOGGLE_CODE, 'Backquote');
  assert.equal(isQaTestLogToggleCode('Backquote'), true);
  assert.equal(isQaTestLogToggleCode('KeyJ'), false);
  assert.equal(qaToggleStealsCombatControl(), false);

  const combatPadButtons = new Set([0, 1, 2, 3, 4, 5]); // Cross, Circle, Square, Triangle, L1, R1
  for (const preset of Object.values(CONTROL_PRESETS)) {
    for (const def of CONTROL_ACTION_DEFS) {
      const entry = preset.bindings[def.id];
      assert.notEqual(
        entry.keyboard,
        QA_TEST_LOG_TOGGLE_CODE,
        `${preset.id} ${def.id} must not use the QA toggle key`,
      );
      if (entry.gamepad && combatPadButtons.has(entry.gamepad.button)) {
        assert.notEqual(
          entry.gamepad.button,
          16,
          'QA log must not bind a combat face or shoulder button',
        );
      }
    }
  }
});

test('opening the QA log blocks combat so typing a note cannot fire Square or Triangle', () => {
  const ctrl = new InputController();
  ctrl.setControlSettings(createDefaultControlSettings('ps5_action_brawler'));
  ctrl.setQaLogOpen(true);
  ctrl.handleKeyDownCode('KeyJ');
  ctrl.handleKeyDownCode('KeyH');
  const blocked = ctrl.sampleAndConsume(0.016);
  assert.equal(blocked.attackJustPressed, false, 'J / Square must not attack while the log is open');
  assert.equal(blocked.heavyJustPressed, false, 'H / Triangle must not heavy while the log is open');

  ctrl.setQaLogOpen(false);
  ctrl.handleKeyDownCode('KeyJ');
  assert.equal(ctrl.sampleAndConsume(0.016).attackJustPressed, true, 'closing the log restores combat keys');
});
