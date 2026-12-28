// REQ-005: walk within 4 m and press Triangle. Auto-open is still present until 3.4, so hold it off here.
const prompt = () =>
  page.evaluate(async () => (await __mod('/src/game/store.ts')).useGameStore.getState().nearbyPrompt);
const scene = () =>
  page.evaluate(async () => (await __mod('/src/game/store.ts')).useGameStore.getState().activeStoryBeatModalId);

await qa.title();
await qa.startGame();
await qa.closeScene();
await page.evaluate(async () => {
  const { simWorld: w } = await __mod('/src/game/simState.ts');
  w.autoTriggerCooldown = 999;
});
await qa.wait(300);

const beat = await qa.standNearStory(3.5);
await qa.wait(400);
await qa.closeScene();
await qa.wait(250);
let p = await prompt();
qa.check(
  'At 3.5 m the prompt names the speaker',
  p ? `${p.kind}: ${p.label}` : 'none',
  'story_anchor naming the speaker',
  Boolean(p && p.kind === 'story_anchor' && p.label && !p.label.startsWith('Story Scene')),
);
await qa.shot('3-REQ-005-prompt');
await qa.press(BTN.TRIANGLE);
await qa.wait(300);
qa.check('Triangle at 3.5 m opens the scene', (await scene()) ?? 'none', beat, (await scene()) === beat);
await qa.closeScene();
await page.evaluate(async () => {
  (await __mod('/src/game/simState.ts')).simWorld.autoTriggerCooldown = 999;
});

await qa.standNearStory(4.5);
await qa.wait(400);
p = await prompt();
qa.check(
  'At 4.5 m there is no story prompt',
  p ? `${p.kind}: ${p.label}` : 'none',
  'no story prompt',
  !p || p.kind !== 'story_anchor',
);
await qa.press(BTN.TRIANGLE);
await qa.wait(300);
qa.check('Triangle at 4.5 m does not open the scene', (await scene()) ?? 'none', 'none', !(await scene()));

await page.evaluate(async () => {
  const { useGameStore } = await __mod('/src/game/store.ts');
  useGameStore.getState().recruitCrewMember('kaelen-voss');
});
await qa.wait(400);
await qa.standNearStory(3.5);
await page.evaluate(async () => {
  const { simWorld: w } = await __mod('/src/game/simState.ts');
  const { useGameStore } = await __mod('/src/game/store.ts');
  const id = 'kaelen-voss';
  if (w.companions[id]) {
    w.companions[id].x = w.playerPos.x + 0.6;
    w.companions[id].z = w.playerPos.z;
  }
  w.autoTriggerCooldown = 999;
  useGameStore.getState().closeStoryBeatModal();
});
await qa.wait(400);
p = await prompt();
qa.check(
  'Story prompt wins over a crewmate standing closer',
  p ? `${p.kind}: ${p.label}` : 'none',
  'story_anchor',
  Boolean(p && p.kind === 'story_anchor'),
);

await page.evaluate(async () => {
  const s = (await __mod('/src/game/store.ts')).useGameStore.getState();
  s.closeStoryBeatModal();
  s.startCombatEncounter('enc-windward-skirmish');
});
await qa.wait(800);
await qa.standNearStory(3.5);
await qa.wait(400);
await qa.press(BTN.TRIANGLE);
await qa.wait(300);
qa.check('Triangle does not open a scene during a fight', (await scene()) ?? 'none', 'none', !(await scene()));
