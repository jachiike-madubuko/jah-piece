// REQ-007: level 2 reach is 18 m, and R2 with nothing in reach attaches to nothing.
await qa.title();
await qa.startGame();
await qa.closeScene();
await qa.wait(300);

const farthest = await page.evaluate(async () => {
  const { simWorld: w } = await __mod('/src/game/simState.ts');
  const frame = () => new Promise((r) => requestAnimationFrame(r));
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
  return farthest;
});
qa.check('Farthest slingshot target at level 2', `${farthest.toFixed(1)} m`, '18 m or less', farthest > 0 && farthest <= 18.05);

const empty = await page.evaluate(async () => {
  const { simWorld: w } = await __mod('/src/game/simState.ts');
  const frame = () => new Promise((r) => requestAnimationFrame(r));
  for (let x = -80; x <= 80; x += 10)
    for (let z = -80; z <= 80; z += 10) {
      w.playerPos.x = x;
      w.playerPos.z = z;
      w.playerYaw = Math.PI;
      await frame();
      await frame();
      if (!w.gomuSoftLockPos) return { x, z };
    }
  return null;
});
qa.check('Found a spot with nothing in reach', empty ? `${empty.x},${empty.z}` : 'none', 'a spot', Boolean(empty));
await qa.wait(200);
await qa.hold(BTN.R2, true);
await qa.wait(500);
const latched = (await qa.state()).latched;
await qa.hold(BTN.R2, false);
qa.check('R2 with nothing in reach attaches to nothing', latched ? 'latched' : 'free', 'free', !latched);
await page.evaluate(async () => {
  const { simWorld: w } = await __mod('/src/game/simState.ts');
  w.playerPos.x = 0;
  w.playerPos.z = 50;
  w.playerYaw = Math.PI;
});
await qa.wait(400);
await qa.shot('4-REQ-007');
