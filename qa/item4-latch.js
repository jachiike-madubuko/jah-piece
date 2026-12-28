// REQ-008: one R2 press, one latch. Release and press again uses the target marked at that press.
await qa.title();
await qa.startGame();
await qa.closeScene();
await qa.wait(300);

const sling = await page.evaluate(async () => {
  const { simWorld: w } = await __mod('/src/game/simState.ts');
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const frame = () => new Promise((r) => requestAnimationFrame(r));
  const btn = (i, v) => (window.__pad.buttons[i] = { pressed: v, touched: v, value: v ? 1 : 0 });
  const reset = async () => {
    btn(0, false);
    btn(7, false);
    w.playerPos.x = 0;
    w.playerPos.z = 50;
    w.playerYaw = Math.PI;
    w.playerVel.x = w.playerVel.y = w.playerVel.z = 0;
    await wait(900);
  };

  await reset();
  const latches = [];
  let on = true;
  let was = false;
  (async () => {
    while (on) {
      if (w.gomuGrappleActive && !was) latches.push(`${w.gomuGrappleAnchor.x.toFixed(1)},${w.gomuGrappleAnchor.z.toFixed(1)}`);
      was = w.gomuGrappleActive;
      await frame();
    }
  })();
  btn(7, true);
  for (let i = 0; i < 4; i++) {
    await wait(700);
    btn(0, true);
    await wait(90);
    btn(0, false);
  }
  await wait(300);
  on = false;
  btn(7, false);
  await wait(200);

  await reset();
  btn(7, true);
  await wait(400);
  const first = w.gomuGrappleAnchor ? `${w.gomuGrappleAnchor.x.toFixed(1)},${w.gomuGrappleAnchor.z.toFixed(1)}` : 'none';
  btn(7, false);
  await wait(250);
  w.playerYaw = 0;
  await wait(200);
  const marked = w.gomuSoftLockPos ? `${w.gomuSoftLockPos.x.toFixed(1)},${w.gomuSoftLockPos.z.toFixed(1)}` : 'none';
  btn(7, true);
  await wait(400);
  const second = w.gomuGrappleAnchor ? `${w.gomuGrappleAnchor.x.toFixed(1)},${w.gomuGrappleAnchor.z.toFixed(1)}` : 'none';
  btn(7, false);

  return { latches, first, marked, second };
});

qa.check(
  'Holding R2 and tapping X four times gives one latch',
  `${sling.latches.length} latches, ${new Set(sling.latches).size} targets`,
  '1 latch',
  sling.latches.length === 1,
);
qa.check(
  'Release and press again latches the target marked at that press',
  `marked ${sling.marked}, latched ${sling.second}`,
  'same target',
  sling.marked !== 'none' && sling.second === sling.marked,
);

await page.evaluate(async () => {
  const { useGameStore } = await __mod('/src/game/store.ts');
  useGameStore.getState().openStoryBeatModal('beat-wc-land');
});
await qa.wait(300);
await qa.hold(BTN.R2, true);
await qa.wait(200);
await page.evaluate(async () => {
  (await __mod('/src/game/store.ts')).useGameStore.getState().closeStoryBeatModal();
});
await qa.wait(400);
qa.check('R2 held through the end of a scene does not latch', (await qa.state()).latched ? 'latched' : 'free', 'free', !(await qa.state()).latched);
await qa.hold(BTN.R2, false);
await qa.shot('4-REQ-008');
