// REQ-004: keyboard shortcuts, side panels, and keyboard parity with the controller.
const key = (code) => page.keyboard.press(code);
const panel = () => page.evaluate(async () => (await __mod('/src/game/store.ts')).useGameStore.getState().activePanel);
const scene = () => page.evaluate(async () => (await __mod('/src/game/store.ts')).useGameStore.getState().activeStoryBeatModalId);

await qa.title();
await qa.startGame();
await qa.closeScene();
await page.evaluate(async () => {
  const { simWorld: w } = await __mod('/src/game/simState.ts');
  w.autoTriggerCooldown = 999;
  w.dismissedBeatAnchorId = null;
});
await qa.wait(300);

const beat = await qa.standNearStory(6);
await page.evaluate(async (id) => {
  (await __mod('/src/game/store.ts')).useGameStore.getState().openStoryBeatModal(id);
}, beat);
await qa.wait(400);

for (const code of ['KeyM', 'KeyI', 'KeyB', 'KeyC', 'KeyL', 'Tab']) {
  await key(code);
  await qa.wait(120);
}
qa.check(
  'M, I, B, C, L and Tab do nothing while dialogue is open',
  `panel ${await panel()}, scene ${await scene()}`,
  'panel null, scene still open',
  !(await panel()) && (await scene()) === beat,
);

const before = await qa.state();
await page.keyboard.down('KeyW');
await qa.wait(3000);
await page.keyboard.up('KeyW');
let s = await qa.state();
const walked = Math.hypot(s.x - before.x, s.z - before.z);
qa.check('W held 3 s in dialogue moves the player', `${walked.toFixed(1)} m`, '0 m', walked < 0.05 && s.scene === beat);

await page.keyboard.down('Space');
let up = -99;
for (let i = 0; i < 8; i++) {
  await qa.wait(30);
  up = Math.max(up, (await qa.state()).vy);
}
s = await qa.state();
qa.check('Space in dialogue does not jump', `${up.toFixed(1)} m/s up`, '0 m/s up', up < 0.5);
await qa.wait(200);
s = await qa.state();
qa.check('Held Space after the scene closes does not jump', `${s.vy.toFixed(1)} m/s, grounded ${s.grounded}`, 'grounded', s.grounded && s.vy < 0.5);
await page.keyboard.up('Space');
await qa.wait(200);
await page.evaluate(() => {
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
});
await qa.wait(100);
await page.keyboard.down('Space');
up = -99;
for (let i = 0; i < 8; i++) {
  await qa.wait(30);
  up = Math.max(up, (await qa.state()).vy);
}
await page.keyboard.up('Space');
qa.check('The next fresh Space jumps', `${up.toFixed(1)} m/s up`, 'more than 1 m/s up', up > 1);
await qa.wait(800);

await qa.closeScene();
await page.evaluate(async (id) => {
  (await __mod('/src/game/store.ts')).useGameStore.getState().openStoryBeatModal(id);
}, beat);
await qa.wait(300);
await key('Enter');
await qa.wait(200);
s = await qa.state();
qa.check('Enter in dialogue does not jump', `${s.vy.toFixed(1)} m/s up`, '0 m/s up', s.vy < 0.5);
await qa.closeScene();
await page.evaluate(async (id) => {
  (await __mod('/src/game/store.ts')).useGameStore.getState().openStoryBeatModal(id);
}, beat);
await qa.wait(300);
await key('Escape');
await qa.wait(200);
qa.check('Escape still closes dialogue', (await scene()) ?? 'none', 'none', !(await scene()));

const panels = ['map', 'inventory', 'build', 'story', 'log', 'crew', 'craft', 'cook', 'quests', 'islands', 'data'];
for (const name of panels) {
  for (const how of ['options', 'circle', 'escape']) {
    await page.evaluate(async (name) => {
      (await __mod('/src/game/store.ts')).useGameStore.getState().setActivePanel(name);
    }, name);
    await qa.wait(250);
    const opened = await panel();
    if (how === 'options') await qa.press(BTN.OPTIONS);
    else if (how === 'circle') await qa.press(BTN.CIRCLE);
    else await key('Escape');
    await qa.wait(250);
    const closed = await panel();
    qa.check(
      `${name} closes with ${how}`,
      `opened ${opened}, then ${closed ?? 'none'}`,
      'closed',
      opened === name && !closed,
    );
  }
}

await page.evaluate(async () => {
  (await __mod('/src/game/store.ts')).useGameStore.getState().setActivePanel('map');
});
await qa.wait(250);
await qa.hold(17, true);
await qa.wait(120);
await qa.hold(17, false);
await qa.wait(250);
qa.check('Map closes with the touchpad', (await panel()) ?? 'none', 'none', !(await panel()));

await qa.shot('2-REQ-004-panels');
