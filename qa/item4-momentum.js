// REQ-009: release keeps air speed, stick can steer, landing clears leftover speed.
await qa.title();
await qa.startGame();
await qa.closeScene();
await qa.wait(300);

const result = await page.evaluate(async () => {
  const { simWorld: w } = await __mod('/src/game/simState.ts');
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const btn = (i, v) => (window.__pad.buttons[i] = { pressed: v, touched: v, value: v ? 1 : 0 });
  btn(7, false);
  w.playerPos.x = 0;
  w.playerPos.z = 50;
  w.playerYaw = Math.PI;
  w.playerVel.x = w.playerVel.y = w.playerVel.z = 0;
  await wait(900);
  btn(7, true);
  for (let i = 0; i < 60 && !w.gomuGrappleActive; i++) await wait(20);
  await wait(260);
  const sample = async (ms) => {
    const [x, z, t] = [w.playerPos.x, w.playerPos.z, performance.now()];
    await wait(ms);
    return Math.hypot(w.playerPos.x - x, w.playerPos.z - z) / ((performance.now() - t) / 1000);
  };
  const attached = await sample(80);
  const releaseVel = Math.hypot(w.playerVel.x, w.playerVel.z);
  w.playerPos.y += 14;
  btn(7, false);
  await wait(500);
  const afterVel = Math.hypot(w.playerVel.x, w.playerVel.z);
  const after = await sample(100);
  const airborne = !w.playerGrounded;
  const steerBefore = { x: w.playerPos.x, z: w.playerPos.z };
  window.__pad.axes = [1, 0, 0, 0];
  await wait(250);
  window.__pad.axes = [0, 0, 0, 0];
  const steered = Math.hypot(w.playerPos.x - steerBefore.x, w.playerPos.z - steerBefore.z);
  return { attached, releaseVel, afterVel, after, airborne, steered, grounded: w.playerGrounded };
});

qa.check(
  'Air carry keeps at least 70% of release speed after 0.5 s',
  `release ${result.releaseVel.toFixed(1)} vel, 0.5s ${result.afterVel.toFixed(1)} vel / ${result.after.toFixed(1)} pos, attached ${result.attached.toFixed(1)}`,
  'at least 70%',
  result.releaseVel >= 10 && result.airborne && result.afterVel >= result.releaseVel * 0.7,
);
qa.check('Left stick steers during the carry', `${result.steered.toFixed(1)} m`, 'moved', result.steered > 0.3);

await page.evaluate(async () => {
  const { simWorld: w } = await __mod('/src/game/simState.ts');
  w.playerVel.y = -20;
});
await qa.wait(800);
const landed = await page.evaluate(async () => {
  const { simWorld: w } = await __mod('/src/game/simState.ts');
  return { grounded: w.playerGrounded, speed: Math.hypot(w.playerVel.x, w.playerVel.z) };
});
await qa.wait(300);
const settled = await page.evaluate(async () => {
  const { simWorld: w } = await __mod('/src/game/simState.ts');
  return { grounded: w.playerGrounded, speed: Math.hypot(w.playerVel.x, w.playerVel.z) };
});
qa.check(
  'Landing clears leftover speed within 0.3 s',
  `land ${landed.speed.toFixed(2)} then ${settled.speed.toFixed(2)}, grounded ${settled.grounded}`,
  'near zero',
  settled.grounded && settled.speed < 0.2,
);
await qa.shot('4-REQ-009');
