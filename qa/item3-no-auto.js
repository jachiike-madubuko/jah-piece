// REQ-005: no scene opens by itself. Auto-open is still in the game until this step lands.
await qa.title();
await qa.startGame();
await qa.wait(800);
let s = await qa.state();
qa.check('Set Sail opens no scene by itself', s.scene ?? 'none', 'none', !s.scene);
await qa.closeScene();
await page.evaluate(async () => {
  const { simWorld: w } = await __mod('/src/game/simState.ts');
  w.playerPos.x += 40;
});
await qa.wait(400);
await qa.standNearStory(3.0);
await qa.wait(1200);
s = await qa.state();
qa.check('Standing near a story marker opens nothing', s.scene ?? 'none', 'none', !s.scene);

await page.evaluate(async () => {
  (await __mod('/src/game/store.ts')).useGameStore.setState({ isSailing: true, hudMode: 'sail' });
});
await qa.wait(800);
s = await qa.state();
qa.check('Sailing near a story marker opens nothing', s.scene ?? 'none', 'none', !s.scene);

await page.evaluate(async () => {
  (await __mod('/src/game/store.ts')).useGameStore.setState({ isSailing: false, phase: 'escape' });
  const { getBeatWorldAnchor } = await __mod('/src/game/variations.ts');
  const st = (await __mod('/src/game/store.ts')).useGameStore.getState();
  const beat = st.db.story.beats[0];
  const a = getBeatWorldAnchor(st.db, beat);
  const w = (await __mod('/src/game/simState.ts')).simWorld;
  w.playerPos.x = a.x;
  w.playerPos.z = a.z - 2;
});
await qa.wait(400);
await qa.press(BTN.TRIANGLE);
await qa.wait(300);
s = await qa.state();
qa.check('Triangle during an escape opens no story scene', s.scene ?? 'none', 'none', !s.scene);
