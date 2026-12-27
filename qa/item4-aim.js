// L2 aims, R2 fires one arm, a second R2 press fires the other arm, L2 release launches an enemy.
await qa.title();
await qa.startGame();
await qa.closeScene();
await qa.wait(300);

await page.evaluate(async () => {
  const { simWorld: w } = await __mod('/src/game/simState.ts');
  w.playerPos.x = 0;
  w.playerPos.z = 50;
  w.playerYaw = Math.PI;
});
await qa.wait(400);

await qa.hold(BTN.R2, true);
await qa.wait(350);
let arms = await page.evaluate(async () => (await __mod('/src/game/simState.ts')).simWorld.gomuArms);
qa.check('R2 with L2 up does not grab', arms?.right?.grabbed ? 'grabbed' : 'free', 'free', !arms?.right?.grabbed);
await qa.hold(BTN.R2, false);
await qa.wait(150);

await qa.hold(BTN.L2, true);
await qa.wait(120);
await qa.hold(BTN.R2, true);
await qa.wait(200);
arms = await page.evaluate(async () => (await __mod('/src/game/simState.ts')).simWorld.gomuArms);
qa.check('L2 plus R2 grabs the right arm', arms?.right?.grabbed ? 'grabbed' : 'free', 'grabbed', Boolean(arms?.right?.grabbed));

await qa.hold(BTN.R2, false);
await qa.wait(120);
arms = await page.evaluate(async () => (await __mod('/src/game/simState.ts')).simWorld.gomuArms);
qa.check('Releasing R2 keeps the first grab while L2 stays held', arms?.right?.grabbed ? 'grabbed' : 'free', 'grabbed', Boolean(arms?.right?.grabbed));

await qa.hold(BTN.R2, true);
await qa.wait(200);
arms = await page.evaluate(async () => (await __mod('/src/game/simState.ts')).simWorld.gomuArms);
qa.check('Second R2 press grabs the left arm', arms?.left?.grabbed ? 'grabbed' : 'free', 'grabbed', Boolean(arms?.left?.grabbed && arms?.right?.grabbed));
await qa.hold(BTN.R2, false);
await qa.hold(BTN.L2, false);
await qa.wait(150);
await page.evaluate(async () => {
  const { simWorld: w } = await __mod('/src/game/simState.ts');
  w.playerPos.x = 0;
  w.playerPos.z = 50;
  w.playerYaw = Math.PI;
});
await qa.wait(300);
await qa.hold(BTN.L2, true);
await qa.hold(BTN.R2, true);
await qa.wait(200);
await qa.hold(BTN.R2, false);
await page.evaluate(async () => {
  const { simWorld: w } = await __mod('/src/game/simState.ts');
  w.playerPos.x = -80;
  w.playerPos.z = -80;
});
await qa.wait(250);
await qa.hold(BTN.R2, true);
await qa.wait(150);
arms = await page.evaluate(async () => (await __mod('/src/game/simState.ts')).simWorld.gomuArms);
qa.check(
  'A second shot at empty space keeps the first grab',
  `right ${arms.right.grabbed}, left ${arms.left.grabbed}`,
  'right grabbed, left free',
  Boolean(arms.right.grabbed) && !arms.left.grabbed,
);
await qa.hold(BTN.R2, false);
await qa.hold(BTN.L2, false);
await qa.wait(150);

await page.evaluate(async () => {
  const s = (await __mod('/src/game/store.ts')).useGameStore.getState();
  s.startCombatEncounter('enc-windward-skirmish');
});
await qa.wait(800);
const before = await page.evaluate(async () => {
  const { simWorld: w } = await __mod('/src/game/simState.ts');
  const s = (await __mod('/src/game/store.ts')).useGameStore.getState();
  const enemy = s.openWorldFight.enemies.find((e) => e.hp > 0);
  w.playerPos.x = enemy.x;
  w.playerPos.z = enemy.z + 6;
  w.playerYaw = Math.PI;
  return { id: enemy.id, x: enemy.x, z: enemy.z, px: w.playerPos.x, pz: w.playerPos.z };
});
await qa.wait(300);
await qa.hold(BTN.L2, true);
await qa.wait(80);
await qa.hold(BTN.R2, true);
await qa.wait(250);
await qa.hold(BTN.R2, false);
await qa.hold(BTN.L2, false);
await qa.wait(250);
const after = await page.evaluate(async (id) => {
  const { simWorld: w } = await __mod('/src/game/simState.ts');
  const s = (await __mod('/src/game/store.ts')).useGameStore.getState();
  const enemy = s.openWorldFight.enemies.find((e) => e.id === id);
  return { x: enemy.x, z: enemy.z, px: w.playerPos.x, pz: w.playerPos.z };
}, before.id);
const enemyMoved = Math.hypot(after.x - before.x, after.z - before.z);
const playerMoved = Math.hypot(after.px - before.px, after.pz - before.pz);
qa.check(
  'Releasing L2 launches the grabbed enemy and leaves the player',
  `enemy ${enemyMoved.toFixed(1)} m, player ${playerMoved.toFixed(1)} m`,
  'enemy moves more than the player',
  enemyMoved > 1.5 && playerMoved < 0.6,
);
