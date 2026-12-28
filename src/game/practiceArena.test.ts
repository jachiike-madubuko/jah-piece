import test from 'node:test';
import assert from 'node:assert/strict';
import { useGameStore } from './store';
import { simWorld } from './simState';
import {
  PRACTICE_ARENA_ENCOUNTER_ID,
  isPracticeDummy,
  practiceDummyFightsBack,
  stepPracticeDummies,
} from './practiceArena';

function startVoyage() {
  const store = useGameStore.getState();
  store.resetNewVoyage();
  store.quitToTitle();
  store.startGame(true);
}

test('player can enter the practice arena', () => {
  startVoyage();
  const before = useGameStore.getState();
  assert.equal(before.phase, 'playing');
  assert.equal(before.openWorldFight, null);

  before.startPracticeArena();
  const live = useGameStore.getState();
  assert.equal(live.practiceArenaActive, true);
  assert.equal(live.phase, 'playing');
  assert.equal(live.combatMode, 'open-world');
  assert.equal(live.openWorldFight?.encounterId, PRACTICE_ARENA_ENCOUNTER_ID);
  assert.equal(live.openWorldFight?.isPracticeArena, true);
  assert.ok((live.openWorldFight?.enemies.length ?? 0) >= 1);
  assert.equal(live.pvpActive, false);
});

test('practice dummies are present and stay passive', () => {
  startVoyage();
  useGameStore.getState().startPracticeArena();
  const live = useGameStore.getState();
  const fight = live.openWorldFight!;
  assert.ok(fight.enemies.length >= 1, 'practice arena should spawn dummies');
  assert.ok(fight.enemies.every((e) => isPracticeDummy(e)));
  assert.ok(fight.enemies.every((e) => practiceDummyFightsBack(e) === false));

  const before = fight.enemies.map((e) => ({ id: e.id, x: e.x, z: e.z, hp: e.hp }));
  const playerHpBefore = live.db.crew.find((c) => c.id === live.activeCrewId)!.stats.hp;
  const stepped = stepPracticeDummies(fight.enemies, 1.0);
  for (const snap of before) {
    const dummy = stepped.find((e) => e.id === snap.id)!;
    assert.equal(dummy.x, snap.x);
    assert.equal(dummy.z, snap.z);
    assert.equal(dummy.hp, snap.hp);
    assert.equal(dummy.telegraphTimer, 0);
  }

  live.openWorldStepSimulation(1.0, stepped, []);
  const after = useGameStore.getState();
  const playerHpAfter = after.db.crew.find((c) => c.id === after.activeCrewId)!.stats.hp;
  assert.equal(playerHpAfter, playerHpBefore, 'passive dummies must not damage the player');
  assert.equal(after.openWorldFight?.enemies.every((e) => e.hp > 0), true);
});

test('hits land on practice dummies and they recover for another string', () => {
  startVoyage();
  useGameStore.getState().startPracticeArena();
  let live = useGameStore.getState();
  const dummy = live.openWorldFight!.enemies[0];
  simWorld.playerPos = { x: dummy.x, y: dummy.y, z: dummy.z + 1.8 };
  simWorld.playerYaw = Math.PI;
  useGameStore.setState({
    lockOnEnabled: true,
    lockedTargetId: dummy.id,
    lockedTargetLabel: dummy.name,
  });

  const hpBefore = dummy.hp;
  live.openWorldAttack();
  live = useGameStore.getState();
  const hitDummy = live.openWorldFight!.enemies.find((e) => e.id === dummy.id)!;
  assert.ok(hitDummy.hp < hpBefore, 'a live pad light should damage the dummy');
  assert.ok(hitDummy.hitFlashTimer > 0, 'dummy should show hit reaction');
  assert.ok((live.openWorldFight!.hitPopups?.length ?? 0) >= 1);

  const downed = live.openWorldFight!.enemies.map((e) =>
    e.id === dummy.id ? { ...e, hp: 0, hitFlashTimer: 0.24 } : e,
  );
  useGameStore.setState({
    openWorldFight: { ...live.openWorldFight!, enemies: downed },
  });
  useGameStore.getState().openWorldStepSimulation(2.0, downed, []);
  live = useGameStore.getState();
  const recovered = live.openWorldFight!.enemies.find((e) => e.id === dummy.id)!;
  assert.ok(recovered.hp > 0, 'dummy should recover so a string can be repeated');
  assert.equal(recovered.hp, recovered.maxHp);
  assert.equal(live.openWorldFight?.encounterId, PRACTICE_ARENA_ENCOUNTER_ID);
  assert.equal(live.practiceArenaActive, true);
});

test('practice arena does not replace the open world', () => {
  startVoyage();
  const start = useGameStore.getState();
  const island = start.currentIslandId;
  const gold = start.gold;
  const bounty = start.bounty;
  const cleared = [...start.clearedEncounters];
  const pos = { ...simWorld.playerPos };
  assert.equal(start.openWorldFight, null);
  assert.equal(start.practiceArenaActive, false);

  start.startPracticeArena();
  const inArena = useGameStore.getState();
  assert.equal(inArena.practiceArenaActive, true);
  assert.equal(inArena.gold, gold);
  assert.equal(inArena.bounty, bounty);
  assert.deepEqual(inArena.clearedEncounters, cleared);

  inArena.exitPracticeArena();
  const restored = useGameStore.getState();
  assert.equal(restored.practiceArenaActive, false);
  assert.equal(restored.openWorldFight, null);
  assert.equal(restored.phase, 'playing');
  assert.equal(restored.currentIslandId, island);
  assert.equal(restored.gold, gold);
  assert.equal(restored.bounty, bounty);
  assert.deepEqual(restored.clearedEncounters, cleared);
  assert.equal(simWorld.playerPos.x, pos.x);
  assert.equal(simWorld.playerPos.z, pos.z);
  assert.equal(restored.pvpActive, false);
});
