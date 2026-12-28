// REQ-004: open dialogue owns the controls. Gravity still runs. Escape-phase scenes that are not drawn must not freeze the player.
await qa.title();
await qa.startGame();
await qa.closeScene();
await qa.wait(300);

const openBeat = async () => {
  const beat = await qa.standNearStory(6);
  await page.evaluate(async (id) => {
    (await __mod('/src/game/store.ts')).useGameStore.getState().openStoryBeatModal(id);
  }, beat);
  await qa.wait(400);
  return beat;
};

const beat = await openBeat();
await qa.shot('2-REQ-004');
const before = await qa.state();
await qa.stick(0, -1);
await qa.wait(3000);
await qa.stick(0, 0);
let s = await qa.state();
const walked = Math.hypot(s.x - before.x, s.z - before.z);
qa.check('Stick held 3 s in dialogue moves the player', `${walked.toFixed(1)} m`, '0 m', walked < 0.05 && s.scene === beat);

const crewBefore = s.crew;
await qa.press(BTN.RIGHT);
s = await qa.state();
qa.check('D-pad in dialogue does not swap crew', `${crewBefore} -> ${s.crew}`, crewBefore, s.crew === crewBefore && s.scene === beat);

await qa.hold(BTN.R2, true);
await qa.wait(400);
s = await qa.state();
await qa.hold(BTN.R2, false);
qa.check('R2 in dialogue does not latch', s.latched ? 'latched' : 'free', 'free', !s.latched && s.scene === beat);

await qa.hold(BTN.X, true);
let up = -99;
for (let i = 0; i < 8; i++) {
  await qa.wait(30);
  up = Math.max(up, (await qa.state()).vy);
}
s = await qa.state();
qa.check('X held in dialogue does not jump', `${up.toFixed(1)} m/s up, scene ${s.scene ?? 'none'}`, '0 m/s up', up < 0.5);
await qa.wait(200);
s = await qa.state();
qa.check(
  'Held X after the scene closes does not jump',
  `${s.vy.toFixed(1)} m/s up, grounded ${s.grounded}`,
  'still grounded',
  s.vy < 0.5 && s.grounded && !s.scene,
);
await qa.hold(BTN.X, false);
await qa.wait(200);
await qa.hold(BTN.X, true);
up = -99;
for (let i = 0; i < 8; i++) {
  await qa.wait(30);
  up = Math.max(up, (await qa.state()).vy);
}
await qa.hold(BTN.X, false);
qa.check('The next fresh X jumps', `${up.toFixed(1)} m/s up`, 'more than 1 m/s up', up > 1);

await qa.wait(800);
await qa.closeScene();
await openBeat();
await qa.hold(BTN.CIRCLE, true);
await qa.wait(250);
s = await qa.state();
qa.check('Circle held through close does not dodge', s.dashing ? 'dodging' : 'still', 'still', !s.dashing && !s.scene);
await qa.hold(BTN.CIRCLE, false);
await qa.wait(200);

await page.evaluate(async () => {
  const { simWorld: w } = await __mod('/src/game/simState.ts');
  w.playerPos.y += 8;
  w.playerVel.y = 0;
  w.playerGrounded = false;
});
await openBeat();
const air = await qa.state();
await qa.wait(1500);
s = await qa.state();
qa.check(
  'A scene opened in mid-air still lets the player land',
  `y ${air.y.toFixed(1)} -> ${s.y.toFixed(1)}, grounded ${s.grounded}`,
  'grounded',
  air.y > s.y + 1 && s.grounded,
);
await qa.closeScene();

await page.evaluate(async () => {
  const { useGameStore } = await __mod('/src/game/store.ts');
  useGameStore.setState({ phase: 'escape', activeStoryBeatModalId: 'beat-wc-land' });
});
await qa.wait(200);
const escBefore = await qa.state();
await qa.stick(0, -1);
await qa.wait(800);
await qa.stick(0, 0);
s = await qa.state();
const escWalk = Math.hypot(s.x - escBefore.x, s.z - escBefore.z);
qa.check(
  'A scene marked open during an escape does not freeze the player',
  `${escWalk.toFixed(1)} m, phase ${s.phase}, scene ${s.scene ?? 'none'}`,
  'walks, scene not drawn',
  s.phase === 'escape' && escWalk > 0.4,
);
