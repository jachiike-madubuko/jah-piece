// Checkpoint after item 4: chain latches, stay in a boss arena and on a boarding deck, gears still cycle.
await qa.title();
await qa.startGame();
await qa.closeScene();
await qa.wait(300);

const chain = await page.evaluate(async () => {
  const { simWorld: w } = await __mod('/src/game/simState.ts');
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const frame = () => new Promise((r) => requestAnimationFrame(r));
  const btn = (i, v) => (window.__pad.buttons[i] = { pressed: v, touched: v, value: v ? 1 : 0 });
  w.playerPos.x = 0;
  w.playerPos.z = 50;
  w.playerYaw = Math.PI;
  await wait(700);
  let latches = 0;
  for (let n = 0; n < 3; n++) {
    btn(7, true);
    for (let i = 0; i < 40 && !w.gomuGrappleActive; i++) await wait(20);
    if (w.gomuGrappleActive) latches += 1;
    await wait(280);
    w.playerPos.y += 6;
    w.playerGrounded = false;
    btn(7, false);
    await wait(220);
    await frame();
  }
  return latches;
});
qa.check('Three latches can be chained at level 2', `${chain}`, '3', chain >= 3);

await page.evaluate(async () => {
  const s = (await __mod('/src/game/store.ts')).useGameStore.getState();
  s.startCombatEncounter('enc-bastion-commander', { entrySource: 'story', rivalCrewId: 'rival-crimson-tide' });
});
await qa.wait(900);
const boss = await page.evaluate(async () => {
  const { simWorld: w } = await __mod('/src/game/simState.ts');
  const s = (await __mod('/src/game/store.ts')).useGameStore.getState();
  const arena = s.openWorldFight?.bossEncounter?.arena;
  if (!arena) return { ok: false, dist: 99, radius: 0 };
  w.playerVel.x = 40;
  w.playerVel.z = 0;
  w.playerPos.y += 8;
  w.playerGrounded = false;
  await new Promise((r) => setTimeout(r, 700));
  const dist = Math.hypot(w.playerPos.x - arena.center.x, w.playerPos.z - arena.center.z);
  return { ok: true, dist, radius: arena.hardRadius ?? arena.radius ?? 28 };
});
qa.check(
  'Carry stays inside a boss arena',
  `${boss.dist.toFixed(1)} m from center, radius ${boss.radius}`,
  'inside hard ring',
  boss.ok && boss.dist <= boss.radius + 0.6,
);

await page.evaluate(async () => {
  const { useGameStore } = await __mod('/src/game/store.ts');
  useGameStore.getState().resetNewVoyage();
  useGameStore.getState().startGame(true);
  useGameStore.getState().skipTutorial();
  useGameStore.getState().startNavalBattle({ islandId: 'windward-cay', forcedFleetSize: 1 });
  useGameStore.getState().fireNavalBroadside('chain-shot');
  useGameStore.getState().boardEnemyShip();
});
await qa.wait(700);
const deck = await page.evaluate(async () => {
  const { simWorld: w } = await __mod('/src/game/simState.ts');
  const s = (await __mod('/src/game/store.ts')).useGameStore.getState();
  const center = s.openWorldFight?.arenaCenter;
  if (!center) return { ok: false, dist: 99 };
  w.playerVel.x = 30;
  w.playerVel.z = 10;
  w.playerPos.y = center.y + 6;
  w.playerGrounded = false;
  await new Promise((r) => setTimeout(r, 500));
  const dist = Math.hypot(w.playerPos.x - center.x, w.playerPos.z - center.z);
  return { ok: Boolean(s.openWorldFight?.boardingMeta), dist, x: w.playerPos.x, z: w.playerPos.z, cx: center.x, cz: center.z };
});
qa.check(
  'Slingshot carry on a boarding deck stays on the deck',
  deck.ok ? `${deck.dist.toFixed(1)} m from deck center` : 'no boarding fight',
  'still on deck',
  deck.ok && deck.dist < 12,
);

await page.evaluate(async () => {
  const { useGameStore } = await __mod('/src/game/store.ts');
  useGameStore.getState().resetNewVoyage();
  useGameStore.getState().startGame(true);
  useGameStore.getState().skipTutorial();
});
await qa.wait(500);
await qa.closeScene();
await page.keyboard.press('KeyG');
await qa.wait(200);
const gear = await page.evaluate(async () => (await __mod('/src/game/simState.ts')).simWorld.gomuGear);
qa.check('Gear cycle still works', gear, 'GEAR_2', gear === 'GEAR_2');
await page.keyboard.press('KeyG');
await qa.wait(100);

await qa.shot('4-REQ-009-checkpoint');
