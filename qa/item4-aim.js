// L2 is the left arm, R2 is the right arm. Tap yanks. Hold lasts only while the trigger stays down.
await qa.title();
await qa.startGame();
await qa.closeScene();
await qa.wait(300);

await page.evaluate(async () => {
  const { simWorld: w } = await __mod('/src/game/simState.ts');
  w.playerPos.x = 0;
  w.playerPos.z = 50;
  w.playerYaw = Math.PI;
});
await qa.wait(400);

const idle = await page.evaluate(async () => {
  const crosshair = Boolean(document.querySelector('[data-testid="ow-slingshot-crosshair"]'));
  const rings = document.querySelectorAll('[data-gomu-targeted="true"]').length;
  const badge = document.querySelector('[data-testid="ow-slingshot-aim"]');
  return { crosshair, rings, badge: badge ? badge.textContent.trim() : null };
});
qa.check('HUD crosshair stays on for a gomu user on foot', idle.crosshair ? 'crosshair' : 'missing', 'crosshair', idle.crosshair);
qa.check('Grab rings stay off', String(idle.rings), '0', idle.rings === 0);
qa.check(
  'HUD names L2 left arm and R2 right arm',
  idle.badge ?? 'missing',
  'L2 LEFT ARM',
  Boolean(idle.badge && idle.badge.includes('L2 LEFT ARM') && idle.badge.includes('R2 RIGHT ARM')),
);

await qa.hold(BTN.L2, true);
await qa.wait(280);
let arms = await page.evaluate(async () => (await __mod('/src/game/simState.ts')).simWorld.gomuArms);
qa.check('L2 grabs the left arm', arms?.left?.grabbed ? 'grabbed' : 'free', 'grabbed', Boolean(arms?.left?.grabbed));
await qa.hold(BTN.L2, false);
await qa.wait(150);
arms = await page.evaluate(async () => (await __mod('/src/game/simState.ts')).simWorld.gomuArms);
qa.check('Releasing L2 drops the left arm', arms?.left?.grabbed ? 'grabbed' : 'free', 'free', !arms?.left?.grabbed);

await qa.hold(BTN.R2, true);
await qa.wait(280);
arms = await page.evaluate(async () => (await __mod('/src/game/simState.ts')).simWorld.gomuArms);
qa.check('R2 grabs the right arm', arms?.right?.grabbed ? 'grabbed' : 'free', 'grabbed', Boolean(arms?.right?.grabbed));
await qa.hold(BTN.L2, true);
await qa.wait(200);
arms = await page.evaluate(async () => (await __mod('/src/game/simState.ts')).simWorld.gomuArms);
qa.check(
  'Both arms can hold at once',
  `left ${arms.left.grabbed}, right ${arms.right.grabbed}`,
  'both grabbed',
  Boolean(arms.left.grabbed && arms.right.grabbed),
);
await qa.hold(BTN.R2, false);
await qa.wait(120);
arms = await page.evaluate(async () => (await __mod('/src/game/simState.ts')).simWorld.gomuArms);
qa.check(
  'Releasing R2 drops only the right arm',
  `left ${arms.left.grabbed}, right ${arms.right.grabbed}`,
  'left grabbed, right free',
  Boolean(arms.left.grabbed) && !arms.right.grabbed,
);
await qa.hold(BTN.L2, false);
await qa.wait(150);

await page.evaluate(async () => {
  const { simWorld: w } = await __mod('/src/game/simState.ts');
  w.playerPos.x = 0;
  w.playerPos.z = 50;
  w.playerYaw = Math.PI;
});
await qa.wait(300);
await qa.press(BTN.R2, 80);
await qa.wait(180);
arms = await page.evaluate(async () => (await __mod('/src/game/simState.ts')).simWorld.gomuArms);
qa.check('A tap returns the arm', arms?.right?.grabbed ? 'grabbed' : 'free', 'free', !arms?.right?.grabbed);
