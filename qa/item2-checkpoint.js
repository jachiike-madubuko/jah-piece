// Checkpoint after item 2: open screens freeze the world; sailing and fights still respond.
const holdStick = async (ms) => {
  await qa.stick(0, -1);
  await qa.wait(ms);
  await qa.stick(0, 0);
};

await qa.title();
await qa.startGame();
await qa.closeScene();
await page.evaluate(async () => {
  (await __mod('/src/game/simState.ts')).simWorld.autoTriggerCooldown = 999;
});
await qa.wait(300);

await page.evaluate(async () => {
  (await __mod('/src/game/store.ts')).useGameStore.getState().setActivePanel('inventory');
});
await qa.wait(250);
let before = await qa.state();
await holdStick(800);
let after = await qa.state();
qa.check(
  'Inventory open: stick does not walk',
  `${Math.hypot(after.x - before.x, after.z - before.z).toFixed(1)} m`,
  '0 m',
  Math.hypot(after.x - before.x, after.z - before.z) < 0.05,
);
await qa.press(BTN.CIRCLE);
await qa.wait(200);

await page.evaluate(async () => {
  const { useGameStore } = await __mod('/src/game/store.ts');
  const tut = useGameStore.getState().tutorial;
  useGameStore.setState({ tutorial: { ...tut, active: true, completed: false, skipped: false, popupOpen: true } });
});
await qa.wait(250);
const popup = await page.getByTestId('tutorial-popup').count();
before = await qa.state();
await holdStick(800);
after = await qa.state();
qa.check(
  'Tutorial pop-up: stick does not walk',
  `popup ${popup}, ${Math.hypot(after.x - before.x, after.z - before.z).toFixed(1)} m`,
  '0 m',
  popup > 0 && Math.hypot(after.x - before.x, after.z - before.z) < 0.05,
);
await page.evaluate(async () => {
  (await __mod('/src/game/store.ts')).useGameStore.getState().dismissTutorialPopup();
  (await __mod('/src/game/store.ts')).useGameStore.getState().skipTutorial();
});
await qa.wait(200);

await page.evaluate(async () => {
  (await __mod('/src/game/store.ts')).useGameStore.getState().openPvpLobby();
});
await qa.wait(250);
before = await qa.state();
await holdStick(800);
after = await qa.state();
qa.check(
  'PvP lobby: stick does not walk',
  `${Math.hypot(after.x - before.x, after.z - before.z).toFixed(1)} m`,
  '0 m',
  Math.hypot(after.x - before.x, after.z - before.z) < 0.05,
);
await page.evaluate(async () => {
  (await __mod('/src/game/store.ts')).useGameStore.getState().closePvpLobby();
});
await qa.wait(200);

await page.evaluate(async () => {
  const { useGameStore } = await __mod('/src/game/store.ts');
  const { simWorld: w } = await __mod('/src/game/simState.ts');
  useGameStore.setState({ isSailing: true, hudMode: 'sail', hudSailGear: 'half' });
  w.shipHydro.sailGear = 'half';
});
await qa.wait(400);
await qa.closeScene();
const sailBefore = await page.evaluate(async () => {
  const { simWorld: w } = await __mod('/src/game/simState.ts');
  return { x: w.shipHydro.x, z: w.shipHydro.z, yaw: w.shipHydro.yaw };
});
await qa.stick(1, 0);
await qa.wait(900);
await qa.stick(0, 0);
const sailAfter = await page.evaluate(async () => {
  const { simWorld: w } = await __mod('/src/game/simState.ts');
  return { x: w.shipHydro.x, z: w.shipHydro.z, yaw: w.shipHydro.yaw };
});
const sailed = Math.hypot(sailAfter.x - sailBefore.x, sailAfter.z - sailBefore.z);
const turned = Math.abs(sailAfter.yaw - sailBefore.yaw);
qa.check(
  'Sailing: the stick still steers the ship',
  `${sailed.toFixed(1)} m, yaw ${turned.toFixed(2)}`,
  'moved or turned',
  sailed > 0.4 || turned > 0.05,
);

await page.evaluate(async () => {
  (await __mod('/src/game/store.ts')).useGameStore.setState({ isSailing: false });
  const s = (await __mod('/src/game/store.ts')).useGameStore.getState();
  s.startCombatEncounter(s.db.encounters[0].id);
});
await qa.wait(900);
before = await qa.state();
await holdStick(700);
after = await qa.state();
qa.check(
  'Normal fight: the stick still walks',
  `${Math.hypot(after.x - before.x, after.z - before.z).toFixed(1)} m`,
  'more than 0.4 m',
  Math.hypot(after.x - before.x, after.z - before.z) > 0.4,
);

await page.evaluate(async () => {
  const s = (await __mod('/src/game/store.ts')).useGameStore.getState();
  s.startCombatEncounter('enc-bastion-commander', { entrySource: 'story', rivalCrewId: 'rival-crimson-tide' });
});
await qa.wait(900);
before = await qa.state();
await holdStick(700);
after = await qa.state();
qa.check(
  'Boss fight: the stick still walks',
  `${Math.hypot(after.x - before.x, after.z - before.z).toFixed(1)} m, boss ${Boolean(await page.evaluate(async () => (await __mod('/src/game/store.ts')).useGameStore.getState().openWorldFight?.bossEncounter))}`,
  'more than 0.4 m',
  Math.hypot(after.x - before.x, after.z - before.z) > 0.4,
);

await qa.title();
await qa.startGame();
await qa.closeScene();
await page.setViewportSize({ width: 390, height: 844 });
await qa.wait(300);
await page.evaluate(async () => {
  (await __mod('/src/game/simState.ts')).simWorld.autoTriggerCooldown = 999;
});
const beat = await qa.standNearStory(6);
await page.evaluate(async (id) => {
  (await __mod('/src/game/store.ts')).useGameStore.getState().openStoryBeatModal(id);
}, beat);
await qa.wait(400);
before = await qa.state();
await holdStick(1500);
after = await qa.state();
qa.check(
  'Phone 390x844: stick in dialogue moves 0 m',
  `${Math.hypot(after.x - before.x, after.z - before.z).toFixed(1)} m`,
  '0 m',
  Math.hypot(after.x - before.x, after.z - before.z) < 0.05 && after.scene === beat,
);
await qa.shot('2-REQ-004-phone');
