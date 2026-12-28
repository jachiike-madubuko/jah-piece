// Crosshair aim, grabbable highlights, tether until X, and throwable rocks.
await qa.title();
await qa.startGame();
await qa.closeScene();
await qa.wait(400);

await qa.hold(BTN.L2, true);
await qa.wait(400);
const aiming = await page.evaluate(async () => {
  const { simWorld: w } = await __mod('/src/game/simState.ts');
  return {
    aiming: Boolean(w.gomuAiming),
    crosshair: Boolean(document.querySelector('[data-testid="ow-slingshot-crosshair"]')),
    diamond: Boolean(document.querySelector('[data-testid="ow-slingshot-diamond"]')),
    grabbable: document.querySelectorAll('[data-gomu-grabbable="true"]').length,
    targeted: document.querySelectorAll('[data-gomu-targeted="true"]').length,
    lock: w.gomuSoftLockPos,
  };
});
qa.check('L2 shows a crosshair sight', aiming.crosshair ? 'crosshair' : 'missing', 'crosshair', aiming.crosshair);
qa.check('The old diamond marker is gone', aiming.diamond ? 'diamond' : 'gone', 'gone', !aiming.diamond);
qa.check('Aiming marks nearby items as grabbable', String(aiming.grabbable), 'at least 1', aiming.grabbable > 0);
qa.check('The current target is highlighted green', String(aiming.targeted), '1', aiming.targeted === 1);

const before = await page.evaluate(async () => {
  const { simWorld: w } = await __mod('/src/game/simState.ts');
  return { x: w.playerPos.x, z: w.playerPos.z };
});
await qa.hold(BTN.R2, true);
await qa.wait(280);
await qa.hold(BTN.R2, false);
const grabbed = await page.evaluate(async () => {
  const { simWorld: w } = await __mod('/src/game/simState.ts');
  return {
    x: w.playerPos.x,
    z: w.playerPos.z,
    grabbed: Boolean(w.gomuArms.right.grabbed),
    tension: w.gomuTension ?? 0,
    tethered: Boolean(w.gomuGrappleActive),
  };
});
qa.check('R2 grabs and the arms stay attached', grabbed.grabbed && grabbed.tethered ? 'tethered' : 'free', 'tethered', grabbed.grabbed && grabbed.tethered);

await qa.stick(0, 1);
await qa.wait(450);
await qa.stick(0, 0);
const walked = await page.evaluate(async () => {
  const { simWorld: w } = await __mod('/src/game/simState.ts');
  return { x: w.playerPos.x, z: w.playerPos.z, tension: w.gomuTension ?? 0, tethered: Boolean(w.gomuGrappleActive) };
});
qa.check(
  'Walking while grabbed changes tension and the arms stay on until X',
  `tension ${walked.tension.toFixed(1)}, tethered ${walked.tethered}`,
  'still tethered and tension changed',
  walked.tethered && Math.abs(walked.tension - grabbed.tension) > 0.3,
);

await qa.press(BTN.X, 80);
await qa.wait(220);
const launched = await page.evaluate(async () => {
  const { simWorld: w } = await __mod('/src/game/simState.ts');
  return {
    tethered: Boolean(w.gomuGrappleActive),
    speed: Math.hypot(w.playerVel.x, w.playerVel.y, w.playerVel.z),
  };
});
qa.check(
  'X launches the tethered captain',
  `tethered ${launched.tethered}, speed ${launched.speed.toFixed(1)}`,
  'released with speed',
  !launched.tethered && launched.speed > 4,
);
await qa.hold(BTN.L2, false);
await qa.wait(200);

const rock = await page.evaluate(async () => {
  const { simWorld: w } = await __mod('/src/game/simState.ts');
  const anchors = Object.values(w.grappleAnchorsByIsland).flat();
  const rocks = anchors.filter((a) => a.kind === 'rock' && a.id);
  for (const found of rocks) {
    const others = anchors.filter((a) => a.id !== found.id);
    const crowded = others.some((a) => Math.hypot(a.x - found.x, a.z - found.z) < 6);
    if (crowded) continue;
    w.playerPos.x = found.x;
    w.playerPos.z = found.z + 7;
    w.playerYaw = Math.PI;
    return { id: found.id, x: found.x, y: found.y, z: found.z };
  }
  return null;
});
qa.check('Open world rocks are grabbable anchors', rock ? rock.id : 'none', 'a rock id', Boolean(rock?.id));
await qa.wait(250);
await qa.hold(BTN.L2, true);
await qa.wait(200);
await qa.hold(BTN.R2, true);
await qa.wait(180);
await qa.hold(BTN.R2, false);
const heldRock = await page.evaluate(async () => {
  const { simWorld: w } = await __mod('/src/game/simState.ts');
  return { kind: w.gomuArms.right.kind, rock: w.gomuHeldRock };
});
qa.check('R2 can grab a rock', heldRock.kind ?? 'none', 'rock', heldRock.kind === 'rock' && Boolean(heldRock.rock));
const rockBefore = heldRock.rock ? { x: heldRock.rock.x, z: heldRock.rock.z } : { x: 0, z: 0 };
await qa.press(BTN.X, 80);
await qa.wait(280);
const thrown = await page.evaluate(async () => {
  const { simWorld: w } = await __mod('/src/game/simState.ts');
  return w.gomuHeldRock;
});
const rockMoved = thrown ? Math.hypot(thrown.x - rockBefore.x, thrown.z - rockBefore.z) : 0;
qa.check('X throws the grabbed rock', `${rockMoved.toFixed(1)} m`, 'rock moves more than 1 m', rockMoved > 1);
await qa.hold(BTN.L2, false);
