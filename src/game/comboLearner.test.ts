import test from 'node:test';
import assert from 'node:assert/strict';
import { useGameStore } from './store';
import { simWorld } from './simState';
import { GOMU_BASIC_COMBO, GOMU_COMBO_WINDOW_SEC } from './gomuCombat';
import {
  COMBO_LEARNER_CATALOG,
  COMBO_LEARNER_SKIPPED_BASE_LUFFY,
  applyComboLearnerPress,
  createComboLearnerSession,
  currentComboLearnerRow,
  expandJahPiecePad,
  tickComboLearner,
} from './comboLearner';

function startVoyage() {
  const store = useGameStore.getState();
  store.resetNewVoyage();
  store.quitToTitle();
  store.startGame(true);
}

function enterArenaOnDummy() {
  startVoyage();
  useGameStore.getState().startPracticeArena();
  const live = useGameStore.getState();
  const dummy = live.openWorldFight!.enemies[0];
  simWorld.playerPos = { x: dummy.x, y: dummy.y, z: dummy.z + 1.8 };
  simWorld.playerYaw = Math.PI;
  simWorld.playerGrounded = true;
  simWorld.gomuGear = 'BASE';
  simWorld.gomuComboStep = 0;
  simWorld.gomuComboLastHitTime = -10;
  simWorld.elapsedTime = 20;
  useGameStore.setState({
    lockOnEnabled: true,
    lockedTargetId: dummy.id,
    lockedTargetLabel: dummy.name,
  });
  return dummy;
}

test('learner catalog is Base Luffy grounded keep rows the pad can press', () => {
  assert.deepEqual(
    COMBO_LEARNER_CATALOG.map((row) => row.moveId),
    [
      'luffy-base-01',
      'luffy-base-02',
      'luffy-base-04',
      'luffy-base-05',
      'luffy-base-06',
      'luffy-base-07',
    ],
  );
  assert.deepEqual(COMBO_LEARNER_CATALOG[0].inputs, [
    'Square',
    'Square',
    'Square',
    'Square',
    'Square',
  ]);
  assert.deepEqual(COMBO_LEARNER_CATALOG[1].inputs, ['Triangle']);
  assert.deepEqual(COMBO_LEARNER_CATALOG[2].inputs, ['Square', 'Triangle', 'Triangle', 'Triangle']);
  assert.deepEqual(COMBO_LEARNER_CATALOG[5].inputs, [
    'Square',
    'Square',
    'Square',
    'Square',
    'Triangle',
    'Triangle',
    'Triangle',
  ]);
  for (const row of COMBO_LEARNER_CATALOG) {
    assert.equal(row.character, 'Monkey D. Luffy');
    assert.equal(row.form, 'Base');
    assert.equal(row.status, 'keep');
    assert.equal(row.grounded, 'yes');
    assert.ok(row.inputs.every((press) => press === 'Square' || press === 'Triangle'));
  }
});

test('first learner pass skips hold, aerials, dodge, unmapped shapes, and other characters', () => {
  const skippedIds = COMBO_LEARNER_SKIPPED_BASE_LUFFY.map((row) => row.moveId);
  assert.deepEqual(skippedIds, [
    'luffy-base-03',
    'luffy-base-08',
    'luffy-base-09',
    'luffy-base-10',
    'luffy-base-11',
    'luffy-base-12',
    'luffy-base-13',
    'luffy-base-14',
    'luffy-base-15',
    'luffy-base-16',
    'luffy-base-17',
  ]);
  assert.equal(
    COMBO_LEARNER_CATALOG.some((row) => skippedIds.includes(row.moveId)),
    false,
  );
  assert.equal(expandJahPiecePad('Triangle (hold)'), null);
  assert.equal(expandJahPiecePad('Triangle LEVEL 1'), null);
  assert.equal(expandJahPiecePad('Cross jump + Square light x5'), null);
  assert.equal(expandJahPiecePad('Circle dodge'), null);
  assert.equal(expandJahPiecePad('unmapped'), null);
});

test('expandJahPiecePad reads Square strings, Triangle, and Square-then-Triangle branches', () => {
  assert.deepEqual(expandJahPiecePad('Square light x5'), [
    'Square',
    'Square',
    'Square',
    'Square',
    'Square',
  ]);
  assert.deepEqual(expandJahPiecePad('Triangle'), ['Triangle']);
  assert.deepEqual(expandJahPiecePad('Square + Triangle x3'), [
    'Square',
    'Triangle',
    'Triangle',
    'Triangle',
  ]);
  assert.deepEqual(expandJahPiecePad('Square x2 + Triangle x3'), [
    'Square',
    'Square',
    'Triangle',
    'Triangle',
    'Triangle',
  ]);
});

test('matcher marks success on the shown DualSense string and miss on a wrong press', () => {
  const triangle = COMBO_LEARNER_CATALOG[1];
  let session = createComboLearnerSession(1);
  session = applyComboLearnerPress(session, 'Triangle', 1);
  assert.equal(session.result, 'success');
  assert.equal(currentComboLearnerRow(session)?.moveId, triangle.moveId);

  session = createComboLearnerSession(0);
  session = applyComboLearnerPress(session, 'Triangle', 1);
  assert.equal(session.result, 'miss');
  assert.equal(session.stepIndex, 0);
});

test('matcher misses when the next press lands after the Square window', () => {
  let session = createComboLearnerSession(0);
  session = applyComboLearnerPress(session, 'Square', 10);
  assert.equal(session.result, null);
  assert.equal(session.stepIndex, 1);
  session = tickComboLearner(session, 10 + GOMU_COMBO_WINDOW_SEC + 0.01);
  assert.equal(session.result, 'miss');
});

test('combo learner opens inside the practice arena and does not add a playMode', () => {
  startVoyage();
  const before = useGameStore.getState() as unknown as Record<string, unknown>;
  assert.equal('playMode' in before, false);
  useGameStore.getState().startComboLearner();
  assert.equal(useGameStore.getState().comboLearnerActive, false);

  enterArenaOnDummy();
  useGameStore.getState().startComboLearner();
  const live = useGameStore.getState();
  assert.equal(live.practiceArenaActive, true);
  assert.equal(live.comboLearnerActive, true);
  assert.equal(live.combatMode, 'open-world');
  assert.equal(live.openWorldFight?.isPracticeArena, true);
  assert.equal(currentComboLearnerRow(live.comboLearnerSession!)?.moveId, 'luffy-base-01');
  assert.equal('playMode' in (live as unknown as Record<string, unknown>), false);
});

test('live pad Square and Triangle presses complete a learner combo and can miss one', () => {
  enterArenaOnDummy();
  useGameStore.getState().startComboLearner();
  assert.equal(currentComboLearnerRow(useGameStore.getState().comboLearnerSession!)?.moveId, 'luffy-base-01');

  for (let i = 0; i < 5; i += 1) {
    simWorld.elapsedTime = 20 + i * 0.2;
    useGameStore.getState().openWorldAttack();
  }
  let live = useGameStore.getState();
  assert.equal(live.comboLearnerSession?.result, 'success');
  assert.equal(live.comboLearnerSession?.stepIndex, 5);
  assert.equal(GOMU_BASIC_COMBO.length, 4, 'learner must not grow the live Square wrap');

  live.nextComboLearner();
  live = useGameStore.getState();
  assert.equal(currentComboLearnerRow(live.comboLearnerSession!)?.moveId, 'luffy-base-02');
  assert.equal(live.comboLearnerSession?.result, null);

  simWorld.elapsedTime = 22;
  useGameStore.getState().openWorldAttack();
  live = useGameStore.getState();
  assert.equal(live.comboLearnerSession?.result, 'miss');

  live.retryComboLearner();
  simWorld.elapsedTime = 23;
  useGameStore.getState().openWorldAttack(undefined, { heavy: true });
  live = useGameStore.getState();
  assert.equal(live.comboLearnerSession?.result, 'success');
});

test('Square-then-Triangle branch succeeds from live pad presses', () => {
  enterArenaOnDummy();
  useGameStore.getState().startComboLearner();
  useGameStore.getState().nextComboLearner();
  useGameStore.getState().nextComboLearner();
  assert.equal(
    currentComboLearnerRow(useGameStore.getState().comboLearnerSession!)?.moveId,
    'luffy-base-04',
  );

  simWorld.elapsedTime = 30;
  useGameStore.getState().openWorldAttack();
  simWorld.elapsedTime = 30.2;
  useGameStore.getState().openWorldAttack(undefined, { heavy: true });
  simWorld.elapsedTime = 30.4;
  useGameStore.getState().openWorldAttack(undefined, { heavy: true });
  simWorld.elapsedTime = 30.6;
  useGameStore.getState().openWorldAttack(undefined, { heavy: true });
  assert.equal(useGameStore.getState().comboLearnerSession?.result, 'success');
});

test('leaving the practice arena closes the combo learner', () => {
  enterArenaOnDummy();
  useGameStore.getState().startComboLearner();
  assert.equal(useGameStore.getState().comboLearnerActive, true);
  useGameStore.getState().exitPracticeArena();
  const live = useGameStore.getState();
  assert.equal(live.practiceArenaActive, false);
  assert.equal(live.comboLearnerActive, false);
  assert.equal(live.comboLearnerSession, null);
});
