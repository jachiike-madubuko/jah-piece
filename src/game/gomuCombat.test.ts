import assert from 'node:assert/strict';
import {
  GEAR_PROFILES,
  advanceGomuComboStep,
  computeApexSlingshotImpulse,
  computeGomuCameraAdjust,
  cycleGearState,
  isGomuUser,
  selectBestGrappleEnemy,
  selectBestWorldAnchor,
  gomuReach,
  type GomuR2State,
  selectGomuAttachPoint,
  stepElasticSpringPull,
  stepGearStamina,
  stepGomuCarryMomentum,
  gomuGrabEffect,
  gomuAimSceneryPullTarget,
  gomuTetherTension,
  computeTensionLaunch,
  selectGomuAimTarget,
  launchGrabbedEnemy,
  stepGomuAimGesture,
  stepGomuR2Gesture,
} from './gomuCombat';

// 1. Gear cycle wraps cleanly and reset returns BASE
assert.equal(cycleGearState('BASE'), 'GEAR_2');
assert.equal(cycleGearState('GEAR_2'), 'GEAR_3');
assert.equal(cycleGearState('GEAR_3'), 'GEAR_4_BOUNDMAN');
assert.equal(cycleGearState('GEAR_4_BOUNDMAN'), 'GEAR_5');
assert.equal(cycleGearState('GEAR_5'), 'BASE');
assert.equal(cycleGearState('GEAR_4_BOUNDMAN', true), 'BASE');

// 2. Stamina drain and auto-revert to BASE at zero
const drained = stepGearStamina({ gear: 'GEAR_4_BOUNDMAN', stamina: 100, maxStamina: 100, dt: 1 });
assert.equal(drained.gear, 'GEAR_4_BOUNDMAN');
assert.equal(drained.stamina, 90);
assert.equal(drained.reverted, false);

const exhausted = stepGearStamina({ gear: 'GEAR_4_BOUNDMAN', stamina: 5, maxStamina: 100, dt: 1 });
assert.equal(exhausted.gear, 'BASE');
assert.equal(exhausted.stamina, 0);
assert.equal(exhausted.reverted, true);

const regen = stepGearStamina({ gear: 'BASE', stamina: 50, maxStamina: 100, dt: 1 });
assert.equal(regen.gear, 'BASE');
assert.equal(regen.stamina, 62);

// 3. Hooke's Law spring pulls player toward anchor
const pulled = stepElasticSpringPull({
  playerPos: { x: 0, y: 1, z: 0 },
  playerVel: { x: 0, y: 0, z: 0 },
  anchorPos: { x: 0, y: 6, z: -20 },
  profile: GEAR_PROFILES.GEAR_2,
  dt: 0.1,
});
assert.ok(pulled.vz < -5, 'Spring should pull strongly toward -Z anchor');
assert.ok(pulled.vy > 0, 'Spring should lift player toward elevated anchor');

// Inside rest length does not add spring force
const slack = stepElasticSpringPull({
  playerPos: { x: 0, y: 1, z: 0 },
  playerVel: { x: 1, y: 0, z: 0 },
  anchorPos: { x: 1, y: 1, z: 0 },
  profile: GEAR_PROFILES.BASE,
  dt: 0.1,
});
assert.equal(slack.vx, 1);

// 4. Apex slingshot launch adds directional + upward boost
const launch = computeApexSlingshotImpulse({
  playerPos: { x: 0, y: 2, z: 0 },
  anchorPos: { x: 0, y: 2, z: -10 },
  profile: GEAR_PROFILES.BASE,
});
assert.ok(launch.vz < -8);
assert.ok(launch.vz > -10);
assert.ok(launch.vy > 3.5);
assert.ok(launch.vy < 5);

// 5. Camera FOV stays clamped and shifts per Gear
const g2Cam = computeGomuCameraAdjust({ speed: 30, gear: 'GEAR_2', isAnchored: true, lateralVelX: 10 });
const g3Cam = computeGomuCameraAdjust({ speed: 0, gear: 'GEAR_3', isAnchored: false });
assert.ok(g2Cam.targetFov > g3Cam.targetFov);
assert.ok(g2Cam.targetFov <= 95);
assert.ok(g3Cam.targetFov >= 48);
assert.ok(g2Cam.targetRoll > 0);
assert.equal(g3Cam.targetRoll, 0);

// 6. Grapple target selector prefers locked living target, otherwise aligned closest
const enemies = [
  { id: 'e1', x: 0, y: 1, z: -12, hp: 20 },
  { id: 'e2', x: 10, y: 1, z: 10, hp: 20 },
  { id: 'e3', x: 0, y: 1, z: -5, hp: 0 },
];
assert.equal(
  selectBestGrappleEnemy({ origin: { x: 0, y: 1, z: 0 }, forwardX: 0, forwardZ: -1, enemies })?.id,
  'e1',
);
assert.equal(
  selectBestGrappleEnemy({
    origin: { x: 0, y: 1, z: 0 },
    forwardX: 0,
    forwardZ: -1,
    enemies,
    lockedTargetId: 'e2',
  })?.id,
  'e2',
);

// 7. isGomuUser identifies Capt Jahffy / gomu style
assert.equal(isGomuUser({ id: 'capt-rowan' }), true);
assert.equal(isGomuUser({ fightingStyle: 'gomu' }), true);
assert.equal(isGomuUser({ id: 'kaelen-voss', fightingStyle: 'twin-tide-bladesman' }), false);

// 8. World anchor selector picks forward tree/building/landmark over behind anchor
const pickedAnchor = selectBestWorldAnchor({
  origin: { x: 0, y: 1, z: 0 },
  forwardX: 0,
  forwardZ: -1,
  anchors: [
    { x: 0, y: 5, z: 18, kind: 'tree' },
    { x: 2, y: 6, z: -18, kind: 'building' },
    { x: 1, y: 5, z: -40, kind: 'tree' },
  ],
});
assert.equal(pickedAnchor?.kind, 'building');

const attachEnemy = selectGomuAttachPoint({
  origin: { x: 0, y: 1, z: 0 },
  forwardX: 0,
  forwardZ: -1,
  enemies,
  anchors: [{ x: 2, y: 6, z: -18, kind: 'building' }],
  enemyAttachY: 0.7,
});
assert.equal(attachEnemy?.z, -12);
const attachWorld = selectGomuAttachPoint({
  origin: { x: 0, y: 1, z: 0 },
  forwardX: 0,
  forwardZ: -1,
  enemies: [],
  anchors: [{ x: 2, y: 6, z: -18, kind: 'building' }],
  enemyAttachY: 0.7,
});
assert.equal(attachWorld?.y, 6);
assert.equal(
  selectGomuAttachPoint({
    origin: { x: 0, y: 1, z: 0 },
    forwardX: 0,
    forwardZ: -1,
    enemies: [],
    anchors: [],
    enemyAttachY: 0.7,
  }),
  null,
);

// 9. Basic combo advances 0 -> 1 -> 2 -> 3 -> 0 inside window, resets outside
assert.equal(advanceGomuComboStep(0, 0.4).step, 1);
assert.equal(advanceGomuComboStep(2, 0.4).spec.heavyKnockback, true);
assert.equal(advanceGomuComboStep(3, 0.4).step, 0);
assert.equal(advanceGomuComboStep(2, 2.5).step, 0);

// 10. R2 gesture state machine: single yank, single pull, double yank, double slingshot
let r2 = { prevHeld: false, holdSec: 0, lastTapReleaseTime: -10, isDoubleSequence: false, twoHandedActive: false };
let res = stepGomuR2Gesture({ state: r2, held: true, dt: 0.05, elapsedTime: 1.0 });
r2 = res.next;
res = stepGomuR2Gesture({ state: r2, held: false, dt: 0.05, elapsedTime: 1.08 });
assert.equal(res.action, 'single_yank');
r2 = res.next;
// Double tap within 0.32s
res = stepGomuR2Gesture({ state: r2, held: true, dt: 0.05, elapsedTime: 1.2 });
r2 = res.next;
assert.equal(r2.twoHandedActive, true);
res = stepGomuR2Gesture({ state: r2, held: false, dt: 0.05, elapsedTime: 1.28 });
assert.equal(res.action, 'double_yank');
// Hold single R2 -> single_pull
r2 = { prevHeld: false, holdSec: 0, lastTapReleaseTime: -10, isDoubleSequence: false, twoHandedActive: false };
res = stepGomuR2Gesture({ state: r2, held: true, dt: 0.01, elapsedTime: 5.0 });
res = stepGomuR2Gesture({ state: res.next, held: true, dt: 0.3, elapsedTime: 5.3 });
assert.equal(res.action, 'single_pull');
// Double tap & hold -> double_slingshot -> releaseLaunch
r2 = { prevHeld: false, holdSec: 0, lastTapReleaseTime: 6.0, isDoubleSequence: false, twoHandedActive: false };
res = stepGomuR2Gesture({ state: r2, held: true, dt: 0.01, elapsedTime: 6.15 });
res = stepGomuR2Gesture({ state: res.next, held: true, dt: 0.3, elapsedTime: 6.45 });
assert.equal(res.action, 'double_slingshot');
res = stepGomuR2Gesture({ state: res.next, held: false, dt: 0.05, elapsedTime: 6.5 });
assert.equal(res.releaseLaunch, true);

// 11. Reach grows with level: 18 m at 1-2, then +2 m, capped at 40 m
assert.equal(gomuReach(1), 18);
assert.equal(gomuReach(2), 18);
assert.equal(gomuReach(3), 20);
assert.equal(gomuReach(5), 24);
assert.equal(gomuReach(8), 30);
assert.equal(gomuReach(13), 40);
assert.equal(gomuReach(20), 40);

// 12. One press, one latch
const pressTarget = { x: 0, y: 4, z: -10 };
let latch: GomuR2State = {
  prevHeld: false,
  holdSec: 0,
  lastTapReleaseTime: -10,
  isDoubleSequence: false,
  twoHandedActive: false,
};
let latchRes = stepGomuR2Gesture({
  state: latch,
  held: true,
  dt: 0.05,
  elapsedTime: 10,
  grounded: true,
  target: pressTarget,
  latched: false,
});
latch = latchRes.next;
assert.deepEqual(latch.pressTarget, pressTarget);
latchRes = stepGomuR2Gesture({
  state: latch,
  held: true,
  dt: 0.3,
  elapsedTime: 10.3,
  grounded: true,
  target: pressTarget,
  latched: false,
});
assert.equal(latchRes.action, 'single_pull');
assert.equal(latchRes.canStartLatch, true);
latch = { ...latchRes.next, pressUsed: true };
latchRes = stepGomuR2Gesture({
  state: latch,
  held: true,
  dt: 0.05,
  elapsedTime: 10.4,
  grounded: false,
  target: { x: 4, y: 4, z: -8 },
  latched: false,
});
assert.equal(latchRes.canStartLatch, false, 'A used press cannot start another latch after a jump');

latch = {
  prevHeld: false,
  holdSec: 0,
  lastTapReleaseTime: -10,
  isDoubleSequence: false,
  twoHandedActive: false,
};
latchRes = stepGomuR2Gesture({
  state: latch,
  held: true,
  dt: 0.05,
  elapsedTime: 11,
  grounded: true,
  target: null,
  latched: false,
});
latch = latchRes.next;
latchRes = stepGomuR2Gesture({
  state: latch,
  held: true,
  dt: 0.3,
  elapsedTime: 11.3,
  grounded: true,
  target: pressTarget,
  latched: false,
});
assert.equal(latchRes.canStartLatch, false, 'A press with no target cannot grab one that appears later');

latch = {
  prevHeld: false,
  holdSec: 0,
  lastTapReleaseTime: -10,
  isDoubleSequence: false,
  twoHandedActive: false,
};
latchRes = stepGomuR2Gesture({
  state: latch,
  held: true,
  dt: 0.05,
  elapsedTime: 12,
  grounded: false,
  target: pressTarget,
  latched: false,
});
assert.equal(latchRes.action, 'single_pull');
assert.equal(latchRes.canStartLatch, true, 'In the air the latch starts on the press');
latch = { ...latchRes.next, pressUsed: true, pressLatched: true };
latchRes = stepGomuR2Gesture({
  state: latch,
  held: false,
  dt: 0.05,
  elapsedTime: 12.08,
  grounded: false,
  target: pressTarget,
  latched: true,
});
assert.equal(latchRes.action, 'none', 'A quick air release after a latch does not also yank');

// 13. Carry momentum: keep about 78% after 0.5 s in the air, clear on the ground within 0.3 s
let carry = { vx: 20, vz: 0 };
for (let t = 0; t < 0.5; t += 0.05) {
  carry = stepGomuCarryMomentum({ vx: carry.vx, vz: carry.vz, dt: 0.05, grounded: false, attached: false });
}
assert.ok(Math.hypot(carry.vx, carry.vz) >= 20 * 0.7, 'Air carry keeps at least 70% after 0.5 s');
assert.ok(Math.abs(Math.hypot(carry.vx, carry.vz) - 20 * 0.78) < 0.6, 'Air carry keeps about 78% after 0.5 s');
carry = { vx: 20, vz: 0 };
for (let t = 0; t < 0.3; t += 0.05) {
  carry = stepGomuCarryMomentum({ vx: carry.vx, vz: carry.vz, dt: 0.05, grounded: true, attached: false });
}
assert.ok(Math.hypot(carry.vx, carry.vz) < 0.2, 'Grounded carry is near zero within 0.3 s');
carry = stepGomuCarryMomentum({ vx: 0.04, vz: 0.03, dt: 0.05, grounded: false, attached: false });
assert.equal(carry.vx, 0);
assert.equal(carry.vz, 0);
carry = stepGomuCarryMomentum({ vx: 20, vz: 0, dt: 0.05, grounded: false, attached: true });
assert.equal(carry.vx, 20, 'Attached pull already owns horizontal speed');

assert.equal(
  selectGomuAttachPoint({
    origin: { x: 0, y: 1, z: 0 },
    forwardX: 0,
    forwardZ: -1,
    enemies: [],
    anchors: [{ x: 0, y: 5, z: -19, kind: 'building' }],
    enemyAttachY: 0.7,
    maxDist: gomuReach(2),
  }),
  null,
);
assert.equal(
  selectGomuAttachPoint({
    origin: { x: 0, y: 1, z: 0 },
    forwardX: 0,
    forwardZ: -1,
    enemies: [],
    anchors: [{ x: 0, y: 5, z: -17, kind: 'building' }],
    enemyAttachY: 0.7,
    maxDist: gomuReach(2),
  })?.z,
  -17,
);
assert.equal(
  selectBestGrappleEnemy({
    origin: { x: 0, y: 1, z: 0 },
    forwardX: 0,
    forwardZ: -1,
    enemies: [{ id: 'far', x: 0, y: 1, z: -19, hp: 10 }],
    maxDist: gomuReach(2),
  }),
  null,
);

const emptyArms = {
  right: { grabbed: false },
  left: { grabbed: false },
};
assert.equal(
  stepGomuAimGesture({ aimHeld: false, fireHeld: true, fireJustPressed: true, arms: emptyArms }).fireArm,
  null,
);
const first = stepGomuAimGesture({ aimHeld: true, fireHeld: true, fireJustPressed: true, arms: emptyArms });
assert.equal(first.fireArm, 'right');
const held = stepGomuAimGesture({
  aimHeld: true,
  fireHeld: true,
  fireJustPressed: false,
  arms: first.next.arms,
  holdSec: first.next.holdSec,
  dt: 0.25,
});
assert.equal(held.next.arms.right.grabbed, true);
const second = stepGomuAimGesture({
  aimHeld: true,
  fireHeld: true,
  fireJustPressed: true,
  arms: held.next.arms,
  holdSec: held.next.holdSec,
  dt: 0.05,
});
assert.equal(second.fireArm, 'left');
const released = stepGomuAimGesture({
  aimHeld: false,
  fireHeld: false,
  fireJustPressed: false,
  arms: second.next.arms,
});
assert.equal(released.releaseAll, true);

assert.equal(gomuGrabEffect('scenery'), 'move-character');
assert.equal(gomuGrabEffect('enemy'), 'move-target');
assert.equal(gomuGrabEffect('rock'), 'move-target');
assert.equal(
  selectGomuAimTarget({
    origin: { x: 0, y: 1, z: 0 },
    forwardX: 0,
    forwardZ: -1,
    enemies: [],
    anchors: [{ id: 'rock-1', x: 1, y: 1.2, z: -8, kind: 'rock' }],
    enemyAttachY: 0.7,
  })?.kind,
  'rock',
);
assert.ok(gomuTetherTension({ x: 0, y: 1, z: 0 }, { x: 0, y: 1, z: -10 }) > gomuTetherTension({ x: 0, y: 1, z: -4 }, { x: 0, y: 1, z: -10 }));
const slackLaunch = computeTensionLaunch({
  playerPos: { x: 0, y: 1, z: -8 },
  anchorPos: { x: 0, y: 4, z: -10 },
  tension: 1,
  profile: GEAR_PROFILES.BASE,
});
const tautLaunch = computeTensionLaunch({
  playerPos: { x: 0, y: 1, z: -2 },
  anchorPos: { x: 0, y: 4, z: -10 },
  tension: 8,
  profile: GEAR_PROFILES.BASE,
});
assert.ok(Math.hypot(tautLaunch.vx, tautLaunch.vy, tautLaunch.vz) > Math.hypot(slackLaunch.vx, slackLaunch.vy, slackLaunch.vz));
assert.equal(
  gomuAimSceneryPullTarget({
    right: { grabbed: false, kind: null, target: null },
    left: { grabbed: false, kind: null, target: null },
  }),
  null,
);
assert.deepEqual(
  gomuAimSceneryPullTarget({
    right: { grabbed: true, kind: 'scenery', target: { x: 4, y: 8, z: 2 } },
    left: { grabbed: false, kind: null, target: null },
  }),
  { x: 4, y: 8, z: 2 },
);
assert.deepEqual(
  gomuAimSceneryPullTarget({
    right: { grabbed: true, kind: 'scenery', target: { x: 0, y: 4, z: 0 } },
    left: { grabbed: true, kind: 'scenery', target: { x: 10, y: 6, z: 2 } },
  }),
  { x: 5, y: 5, z: 1 },
);
assert.equal(
  gomuAimSceneryPullTarget({
    right: { grabbed: true, kind: 'enemy', target: { x: 3, y: 1, z: 3 } },
    left: { grabbed: false, kind: null, target: null },
  }),
  null,
);
const launched = launchGrabbedEnemy({ enemy: { x: 0, z: 0 }, aimX: 0, aimZ: -1, speed: 18 });
assert.ok(launched.vz < 0);

console.log('gomuCombat.test.ts PASSED');
