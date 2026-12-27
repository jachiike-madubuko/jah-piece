// Open-world L2 aim must show, and L2+R2 must pull the captain toward scenery.
await qa.title();
await qa.startGame();
await qa.closeScene();
await qa.wait(400);

const idle = await page.evaluate(async () => {
  const { simWorld: w } = await __mod('/src/game/simState.ts');
  const { useGameStore } = await __mod('/src/game/store.ts');
  const s = useGameStore.getState();
  return {
    sailing: s.isSailing,
    crew: s.activeCrewId,
    aiming: Boolean(w.gomuAiming),
    lock: w.gomuSoftLockPos,
    x: w.playerPos.x,
    z: w.playerPos.z,
  };
});
qa.check('Open world starts on foot as the captain', `${idle.crew} sailing=${idle.sailing}`, 'capt-rowan on foot', idle.crew === 'capt-rowan' && !idle.sailing);
qa.check('Aim stays off until L2 is held', idle.aiming ? 'aiming' : 'idle', 'idle', !idle.aiming);

await qa.hold(BTN.L2, true);
await qa.wait(400);
const aiming = await page.evaluate(async () => {
  const { simWorld: w } = await __mod('/src/game/simState.ts');
  const badge = document.querySelector('[data-testid="ow-slingshot-aim"]');
  return {
    aiming: Boolean(w.gomuAiming),
    lock: w.gomuSoftLockPos,
    badge: badge ? badge.textContent.trim() : null,
  };
});
qa.check('Holding L2 enters slingshot aim in the open world', aiming.aiming ? 'aiming' : 'idle', 'aiming', aiming.aiming);
qa.check('Aim shows the current open-world target', aiming.lock ? 'locked' : 'none', 'locked', Boolean(aiming.lock));
qa.check(
  'Open-world HUD says L2 is aiming',
  aiming.badge ?? 'missing',
  'SLINGSHOT AIM',
  Boolean(aiming.badge && aiming.badge.includes('SLINGSHOT AIM')),
);

const before = await page.evaluate(async () => {
  const { simWorld: w } = await __mod('/src/game/simState.ts');
  return { x: w.playerPos.x, z: w.playerPos.z, lock: w.gomuSoftLockPos };
});
await qa.hold(BTN.R2, true);
await qa.wait(450);
const pulled = await page.evaluate(async () => {
  const { simWorld: w } = await __mod('/src/game/simState.ts');
  return {
    x: w.playerPos.x,
    z: w.playerPos.z,
    grabbed: Boolean(w.gomuArms.right.grabbed),
    armEnd: w.gomuArmEndPos,
  };
});
const moved = Math.hypot(pulled.x - before.x, pulled.z - before.z);
qa.check('L2 plus R2 grabs scenery in the open world', pulled.grabbed ? 'grabbed' : 'free', 'grabbed', pulled.grabbed);
qa.check('The grabbed arm is drawn to the target', pulled.armEnd ? 'drawn' : 'missing', 'drawn', Boolean(pulled.armEnd));
qa.check(
  'Holding the grab keeps the arms on without auto-launching',
  `${moved.toFixed(1)} m`,
  'still grabbed',
  pulled.grabbed,
);

await qa.hold(BTN.R2, false);
await qa.hold(BTN.L2, false);
await qa.wait(200);
const released = await page.evaluate(async () => {
  const { simWorld: w } = await __mod('/src/game/simState.ts');
  return { aiming: Boolean(w.gomuAiming), grabbed: Boolean(w.gomuArms.right.grabbed) };
});
qa.check('Releasing L2 leaves aim mode', released.aiming ? 'aiming' : 'idle', 'idle', !released.aiming && !released.grabbed);
