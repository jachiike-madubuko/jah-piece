import test from 'node:test';
import assert from 'node:assert/strict';
import {
  gomuAimSightPoint,
  gomuDrawnArms,
  gomuLaunchHitsEnemy,
  gomuRockGrabKeepsWorldPose,
  gomuSelectedRingLook,
  gomuShouldDropArms,
  stepGomuAimGesture,
  stepGomuLaunchCharge,
} from './gomuCombat';

const emptyArms = {
  right: { grabbed: false },
  left: { grabbed: false },
};

test('both grabbed arms stay drawn', () => {
  const drawn = gomuDrawnArms({
    right: { grabbed: true, target: { x: 4, y: 2, z: -6 } },
    left: { grabbed: true, target: { x: -3, y: 2, z: -5 } },
  });
  assert.equal(drawn.length, 2);
  assert.deepEqual(drawn[0]?.target, { x: 4, y: 2, z: -6 });
  assert.deepEqual(drawn[1]?.target, { x: -3, y: 2, z: -5 });
});

test('aim sight sits in front of the captain, not on the body', () => {
  const player = { x: 10, y: 1, z: 4 };
  const sight = gomuAimSightPoint(player, 0);
  assert.ok(sight.z > player.z + 2, 'sight must sit ahead along facing');
  assert.ok(Math.hypot(sight.x - player.x, sight.z - player.z) > 2);
});

test('the selected target reads differently from nearby rings', () => {
  const selected = gomuSelectedRingLook(true);
  const nearby = gomuSelectedRingLook(false);
  assert.notEqual(selected.color, nearby.color);
  assert.ok(selected.scale > nearby.scale);
});

test('arms drop when the held rock is gone', () => {
  assert.equal(
    gomuShouldDropArms({
      arms: {
        right: { grabbed: true, kind: 'rock', rockId: 'rock-1' },
        left: { grabbed: false, kind: null, rockId: null },
      },
      heldRock: null,
    }),
    true,
  );
  assert.equal(
    gomuShouldDropArms({
      arms: {
        right: { grabbed: true, kind: 'rock', rockId: 'rock-1' },
        left: { grabbed: false, kind: null, rockId: null },
      },
      heldRock: { id: 'rock-1', held: false },
    }),
    true,
  );
  assert.equal(
    gomuShouldDropArms({
      arms: {
        right: { grabbed: true, kind: 'rock', rockId: 'rock-1' },
        left: { grabbed: false, kind: null, rockId: null },
      },
      heldRock: { id: 'rock-1', held: true },
    }),
    false,
  );
});

test('tap R2 slings and brings the arm back', () => {
  const pressed = stepGomuAimGesture({
    aimHeld: true,
    fireHeld: true,
    fireJustPressed: true,
    fireJustReleased: false,
    arms: emptyArms,
    holdSec: 0,
    dt: 0.05,
  });
  assert.equal(pressed.fireArm, 'right');
  const tapped = stepGomuAimGesture({
    aimHeld: true,
    fireHeld: false,
    fireJustPressed: false,
    fireJustReleased: true,
    arms: pressed.next.arms,
    holdSec: pressed.next.holdSec,
    pressArm: pressed.next.pressArm,
    dt: 0.08,
  });
  assert.equal(tapped.tapSling, true);
  assert.equal(tapped.next.arms.right.grabbed, false);
});

test('hold R2 keeps the arm attached after release', () => {
  let state = stepGomuAimGesture({
    aimHeld: true,
    fireHeld: true,
    fireJustPressed: true,
    fireJustReleased: false,
    arms: emptyArms,
    holdSec: 0,
    dt: 0.05,
  });
  state = stepGomuAimGesture({
    aimHeld: true,
    fireHeld: true,
    fireJustPressed: false,
    fireJustReleased: false,
    arms: state.next.arms,
    holdSec: state.next.holdSec,
    pressArm: state.next.pressArm,
    dt: 0.25,
  });
  const released = stepGomuAimGesture({
    aimHeld: true,
    fireHeld: false,
    fireJustPressed: false,
    fireJustReleased: true,
    arms: state.next.arms,
    holdSec: state.next.holdSec,
    pressArm: state.next.pressArm,
    dt: 0.05,
  });
  assert.equal(released.tapSling, false);
  assert.equal(released.next.arms.right.grabbed, true);
});

test('grabbing a rock leaves it in the world until thrown', () => {
  const rock = { x: 3, y: 0.8, z: -7 };
  const grabbed = gomuRockGrabKeepsWorldPose(rock);
  assert.deepEqual(grabbed, rock);
});

test('holding X charges the launch and releasing X fires it', () => {
  const charging = stepGomuLaunchCharge({
    holdingTarget: true,
    jumpHeld: true,
    jumpJustReleased: false,
    charge: 0,
    walkingBack: true,
    dt: 0.2,
  });
  assert.equal(charging.fire, false);
  assert.ok(charging.charge > 0);
  const fired = stepGomuLaunchCharge({
    holdingTarget: true,
    jumpHeld: false,
    jumpJustReleased: true,
    charge: charging.charge,
    walkingBack: false,
    dt: 0.05,
  });
  assert.equal(fired.fire, true);
});

test('a fast launch damages a nearby enemy', () => {
  assert.equal(
    gomuLaunchHitsEnemy({
      playerPos: { x: 0, y: 1, z: 0 },
      speed: 12,
      enemy: { x: 0.8, y: 1, z: 0.2, hp: 10 },
    }),
    true,
  );
  assert.equal(
    gomuLaunchHitsEnemy({
      playerPos: { x: 0, y: 1, z: 0 },
      speed: 1,
      enemy: { x: 0.8, y: 1, z: 0.2, hp: 10 },
    }),
    false,
  );
});
