// The eight checks from the agent spec's "Reproduced on the baseline" table.
// On untouched main all eight fail. Each one passes when its item is done.

// --- Item 1: menus
await qa.title();
await page.getByTestId('title-controls-btn').click();
await qa.wait(300);
await qa.press(BTN.CIRCLE);
let open = await qa.has('controls-remapper-modal');
qa.check('1 Circle closes the Controls screen', open ? 'still open' : 'closed', 'closed', !open);
if (!open) {
  await page.getByTestId('title-controls-btn').click();
  await qa.wait(300);
}
await page.getByTestId('controls-close-btn').click();
await qa.wait(300);
await qa.press(BTN.RIGHT);
const f = await qa.focus();
qa.check('2 Highlight shows after leaving Controls by mouse, then D-pad', `${f.text}, ring ${f.ring}`, 'ring true', f.ring);

// --- Items 2 and 3: dialogue
await qa.startGame();
await qa.closeScene();
await page.evaluate(async () => {
  const { simWorld: w } = await import('/src/game/simState.ts');
  w.autoTriggerCooldown = 0;
  w.dismissedBeatAnchorId = null;
});
const beat = await qa.standNearStory(6);
await qa.wait(700);
let s = await qa.state();
qa.check('3 No scene opens without a button', s.scene ?? 'none', 'none', !s.scene);
await page.evaluate(async (id) => (await import('/src/game/store.ts')).useGameStore.getState().openStoryBeatModal(id), beat);
await qa.wait(400);
const before = await qa.state();
await qa.stick(0, -1);
await qa.wait(3000);
await qa.stick(0, 0);
s = await qa.state();
const walked = Math.hypot(s.x - before.x, s.z - before.z);
qa.check('4 Stick held 3 s in dialogue moves the player', `${walked.toFixed(1)} m`, '0 m', walked < 0.05 && s.scene === beat);
await qa.wait(300);
await qa.hold(BTN.X, true);
let up = -99;
for (let i = 0; i < 6; i++) {
  await qa.wait(30);
  up = Math.max(up, (await qa.state()).vy);
}
await qa.hold(BTN.X, false);
qa.check('5 X in dialogue makes the player jump', `${up.toFixed(1)} m/s up`, '0 m/s up', up < 0.5);
await qa.wait(1200);
await qa.closeScene();

// --- Item 4: slingshot. Runs inside the page so no frame is missed.
const sling = await page.evaluate(async () => {
  const { simWorld: w } = await import('/src/game/simState.ts');
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const frame = () => new Promise((r) => requestAnimationFrame(r));
  const btn = (i, v) => (window.__pad.buttons[i] = { pressed: v, touched: v, value: v ? 1 : 0 });
  w.autoTriggerCooldown = 999;
  const reset = async () => {
    btn(0, false);
    btn(7, false);
    w.playerPos.x = 0;
    w.playerPos.z = 50;
    w.playerYaw = Math.PI;
    w.playerVel.x = w.playerVel.y = w.playerVel.z = 0;
    await wait(900);
  };
  const latchOn = async () => {
    btn(7, true);
    for (let i = 0; i < 60 && !w.gomuGrappleActive; i++) await wait(20);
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

  await reset();
  await latchOn();
  await wait(260);
  const speed = async (ms) => {
    const [x, z, t] = [w.playerPos.x, w.playerPos.z, performance.now()];
    await wait(ms);
    return Math.hypot(w.playerPos.x - x, w.playerPos.z - z) / ((performance.now() - t) / 1000);
  };
  const attached = await speed(80);
  w.playerPos.y += 14;
  btn(7, false);
  await wait(400);
  const after = await speed(100);
  const airborne = !w.playerGrounded;

  await reset();
  let farthest = 0;
  for (let x = -60; x <= 60; x += 20)
    for (let z = -60; z <= 60; z += 20) {
      w.playerPos.x = x;
      w.playerPos.z = z;
      await frame();
      await frame();
      const t = w.gomuSoftLockPos;
      if (t) farthest = Math.max(farthest, Math.hypot(t.x - w.playerPos.x, t.z - w.playerPos.z));
    }
  return { latches, attached, after, airborne, farthest };
});
qa.check('6 One R2 hold with four jumps', `${sling.latches.length} latches, ${new Set(sling.latches).size} targets`, '1 latch', sling.latches.length === 1);
qa.check(
  '7 Speed 0.5 s after a mid-air release',
  `${sling.attached.toFixed(1)} -> ${sling.after.toFixed(1)} m/s${sling.airborne ? '' : ' (landed)'}`,
  'at least 70% kept',
  sling.attached > 5 && sling.airborne && sling.after >= sling.attached * 0.7,
);
qa.check('8 Farthest slingshot target at level 2', `${sling.farthest.toFixed(1)} m`, '18 m or less', sling.farthest > 0 && sling.farthest <= 18.05);
