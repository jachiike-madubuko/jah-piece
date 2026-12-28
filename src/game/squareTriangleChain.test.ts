import test from 'node:test';
import assert from 'node:assert/strict';
import { useGameStore } from './store';
import { simWorld } from './simState';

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

function dummyHp(id: string): number {
  return useGameStore.getState().openWorldFight!.enemies.find((e) => e.id === id)!.hp;
}

test('a second Square fires immediately so the light string can chain', () => {
  const dummy = enterArenaOnDummy();
  const hpStart = dummyHp(dummy.id);

  useGameStore.getState().openWorldAttack();
  const hpAfterFirst = dummyHp(dummy.id);
  assert.ok(hpAfterFirst < hpStart, 'first Square should damage the dummy');

  useGameStore.getState().openWorldAttack();
  const hpAfterSecond = dummyHp(dummy.id);
  assert.ok(
    hpAfterSecond < hpAfterFirst,
    'second Square must land without waiting on the basic-attack cooldown',
  );
  assert.equal(
    useGameStore.getState().openWorldFight!.cooldowns.weapon ?? 0,
    0,
    'Square must not start the shared weapon cooldown',
  );
});

test('a second Triangle fires immediately from neutral so heavy can chain', () => {
  const dummy = enterArenaOnDummy();
  const hpStart = dummyHp(dummy.id);

  useGameStore.getState().openWorldAttack(undefined, { heavy: true });
  const hpAfterFirst = dummyHp(dummy.id);
  assert.ok(hpAfterFirst < hpStart, 'first Triangle should damage the dummy');

  useGameStore.getState().openWorldAttack(undefined, { heavy: true });
  const hpAfterSecond = dummyHp(dummy.id);
  assert.ok(
    hpAfterSecond < hpAfterFirst,
    'second Triangle must land without waiting on the basic-attack cooldown or Square window',
  );
  assert.equal(
    useGameStore.getState().openWorldFight!.cooldowns.weapon ?? 0,
    0,
    'Triangle must not start the shared weapon cooldown',
  );
});

test('Square then Triangle fires c-base-02 during the live Square window', () => {
  const dummy = enterArenaOnDummy();
  useGameStore.getState().openWorldAttack();
  const hpAfterSquare = dummyHp(dummy.id);
  const stepAfterSquare = simWorld.gomuComboStep;

  useGameStore.getState().openWorldAttack(undefined, { heavy: true });
  assert.ok(
    dummyHp(dummy.id) < hpAfterSquare,
    'Square-then-Triangle must land the Base Gomu heavy during the Square window',
  );
  assert.equal(
    simWorld.gomuComboStep,
    stepAfterSquare,
    'Triangle must not advance or replace the four-step Square wrap',
  );
  assert.equal(
    useGameStore.getState().openWorldFight!.cooldowns.weapon ?? 0,
    0,
    'Square-then-Triangle must keep the basic cooldown removed',
  );
});

test('class powers still reject an immediate repeat while on cooldown', () => {
  enterArenaOnDummy();
  useGameStore.getState().openWorldAttack('pwr-gale-palm');
  const afterFirst = useGameStore.getState().openWorldFight!;
  assert.ok((afterFirst.cooldowns['pwr-gale-palm'] ?? 0) > 0, 'Gatling should start its cooldown');

  useGameStore.getState().openWorldAttack('pwr-gale-palm');
  const afterSecond = useGameStore.getState().openWorldFight!;
  assert.equal(
    afterSecond.cooldowns['pwr-gale-palm'],
    afterFirst.cooldowns['pwr-gale-palm'],
    'power cooldown must still block a second Gatling',
  );
});
