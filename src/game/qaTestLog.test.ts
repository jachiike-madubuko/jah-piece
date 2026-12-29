import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CONTROL_ACTION_DEFS,
  CONTROL_PRESETS,
} from './controlBindings';
import { InputController } from './input';
import { createDefaultControlSettings } from './controlBindings';
import {
  QA_CONSOLE_LINE_CAP,
  QA_TEST_LOG_STORAGE_KEY,
  QA_TEST_LOG_TOGGLE_CODE,
  addQaNote,
  buildQaAppSnapshot,
  describeQaScreen,
  formatQaNotes,
  isQaTestLogToggleCode,
  loadQaNotes,
  qaToggleStealsCombatControl,
  recordQaConsoleLine,
  redactQaSecrets,
  resetQaConsoleCapture,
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

test('saving a note stores recent console lines and a small app snapshot, then survives a reload', () => {
  withMemoryStorage(() => {
    resetQaConsoleCapture();
    recordQaConsoleLine('log', 'dummy 2 took a late Square');
    const snapshot = buildQaAppSnapshot({
      phase: 'playing',
      practiceArenaActive: true,
      isSailing: false,
      gold: 180,
      bounty: 0,
      currentIslandId: 'windward',
      currentZoneName: 'Practice Arena',
      hudMode: 'foot',
      activeCrewId: 'luffy',
      combatMode: 'action',
      pausedFromPhase: null,
      openWorldFight: {
        encounterId: 'practice',
        enemies: [{ id: 'dummy-1', hp: 230, maxHp: 240 }],
      },
    });
    const notes = addQaNote('Square felt late', 'practice-arena', new Date('2026-12-29T03:40:00.000Z'), {
      consoleLines: undefined,
      snapshot,
    });
    assert.equal(notes.length, 1);
    assert.ok(notes[0]?.consoleLines?.some((line) => line.includes('dummy 2 took a late Square')));
    assert.equal(notes[0]?.snapshot?.phase, 'playing');
    assert.equal(notes[0]?.snapshot?.practiceArenaActive, true);
    assert.equal(notes[0]?.snapshot?.gold, 180);
    assert.equal(notes[0]?.snapshot?.fightEnemyCount, 1);

    const reloaded = loadQaNotes();
    assert.ok(reloaded[0]?.consoleLines?.some((line) => line.includes('dummy 2 took a late Square')));
    assert.equal(reloaded[0]?.snapshot?.currentIslandId, 'windward');
  });
});

test('copy text includes console capture and the app snapshot', () => {
  const text = formatQaNotes([
    {
      id: 'n1',
      at: '2026-12-29T03:40:00.000Z',
      screen: 'practice-arena',
      text: 'Square felt late',
      consoleLines: ['[log] dummy 2 took a late Square'],
      snapshot: {
        phase: 'playing',
        practiceArenaActive: true,
        isSailing: false,
        gold: 180,
        bounty: 0,
        currentIslandId: 'windward',
        currentZoneName: 'Practice Arena',
        hudMode: 'foot',
        activeCrewId: 'luffy',
        combatMode: 'action',
        pausedFromPhase: null,
        fightEnemyCount: 1,
      },
    },
  ]);
  assert.match(text, /Square felt late/);
  assert.match(text, /dummy 2 took a late Square/);
  assert.match(text, /practiceArenaActive/);
  assert.match(text, /windward/);
});

test('console capture is capped and secret-looking values are redacted', () => {
  resetQaConsoleCapture();
  for (let i = 0; i < QA_CONSOLE_LINE_CAP + 12; i += 1) {
    recordQaConsoleLine('log', `line-${i}`);
  }
  const fakeDbPassword = 'PLACEHOLDER_NOT_A_PASSWORD';
  const fakeApiKey = 'PLACEHOLDER_NOT_AN_API_KEY';
  recordQaConsoleLine(
    'warn',
    `DATABASE_URL=postgres://placeholder-user:${fakeDbPassword}@example.invalid/placeholder-db`,
  );
  recordQaConsoleLine('error', `apiKey=${fakeApiKey}`);

  withMemoryStorage(() => {
    const notes = addQaNote('cap check', 'title', new Date('2026-12-29T03:41:00.000Z'));
    const lines = notes[0]?.consoleLines ?? [];
    assert.ok(lines.length <= QA_CONSOLE_LINE_CAP, 'one note cannot keep unbounded console lines');
    assert.equal(lines.some((line) => line.includes('line-0')), false, 'oldest lines drop first');
    assert.equal(lines.some((line) => line.includes(fakeDbPassword)), false);
    assert.equal(lines.some((line) => line.includes(fakeApiKey)), false);
    assert.ok(lines.some((line) => /redacted/i.test(line)));
  });

  const fakePassword = 'PLACEHOLDER_NOT_A_PASSWORD';
  assert.equal(redactQaSecrets(`password=${fakePassword}`), 'password=[redacted]');
  const fakeBearer = 'PLACEHOLDER_NOT_A_BEARER';
  const snap = buildQaAppSnapshot({
    phase: 'title',
    practiceArenaActive: false,
    isSailing: false,
    gold: 0,
    bounty: 0,
    currentIslandId: 'cove',
    currentZoneName: 'Cove',
    hudMode: 'foot',
    activeCrewId: 'luffy',
    combatMode: 'action',
    pausedFromPhase: null,
    openWorldFight: null,
    crewAgentError: `Bearer ${fakeBearer}`,
  });
  assert.equal(JSON.stringify(snap).includes(fakeBearer), false);
});

test('notes saved before capture still load', () => {
  withMemoryStorage((mem) => {
    mem.set(
      QA_TEST_LOG_STORAGE_KEY,
      JSON.stringify([
        {
          id: 'old-1',
          at: '2026-12-29T03:20:00.000Z',
          screen: 'title',
          text: 'old note',
        },
      ]),
    );
    const notes = loadQaNotes();
    assert.equal(notes.length, 1);
    assert.equal(notes[0]?.text, 'old note');
  });
});
