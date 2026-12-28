import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GOMU_R2_HOLD_THRESHOLD_SEC,
  computeGomuForwardLaunch,
  DEFAULT_GOMU_SLING_TUNING,
  exportGomuSlingTuning,
  computeGomuItemFlick,
  computeGomuRockThrow,
  emptyGomuArmTrigger,
  gomuAimSightPoint,
  gomuArmShoulderOffset,
  gomuDrawnArms,
  gomuHeldGrabHeight,
  gomuHoldWalkDelta,
  gomuLaunchHitsEnemy,
  gomuSceneryHoldAnchor,
  stepGomuLaunchRelease,
  gomuPointInCameraFov,
  gomuRockGrabKeepsWorldPose,
  gomuShouldDropArms,
  gomuSightHudPoint,
  selectGomuAimTarget,
  stepGomuArmTrigger,
  stepGomuLaunchCharge,
  stepGomuThrowAim,
} from './gomuCombat';

const idleTrigger = emptyGomuArmTrigger();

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

test('left arm tap under 0.22s yanks and returns without an aim flag', () => {
  const pressed = stepGomuArmTrigger({
    state: idleTrigger,
    held: true,
    dt: 0.05,
  });
  assert.equal(pressed.event, 'press');
  assert.equal(pressed.grabbed, true);
  const tapped = stepGomuArmTrigger({
    state: pressed.next,
    held: false,
    dt: 0.08,
  });
  assert.equal(tapped.event, 'tap');
  assert.equal(tapped.grabbed, false);
  assert.ok(pressed.next.holdSec < GOMU_R2_HOLD_THRESHOLD_SEC);
});

test('right arm hold past 0.22s keeps the grab only while the trigger stays down', () => {
  let state = stepGomuArmTrigger({
    state: idleTrigger,
    held: true,
    dt: 0.05,
  });
  state = stepGomuArmTrigger({
    state: state.next,
    held: true,
    dt: 0.25,
  });
  assert.equal(state.event, 'hold');
  assert.equal(state.grabbed, true);
  const released = stepGomuArmTrigger({
    state: state.next,
    held: false,
    dt: 0.05,
  });
  assert.equal(released.event, 'release');
  assert.equal(released.grabbed, false);
});

test('release drops that arm only, and both arms can hold in the same step', () => {
  const left = stepGomuArmTrigger({ state: idleTrigger, held: true, dt: 0.05 });
  const right = stepGomuArmTrigger({ state: idleTrigger, held: true, dt: 0.05 });
  const leftHeld = stepGomuArmTrigger({ state: left.next, held: true, dt: 0.25 });
  const rightHeld = stepGomuArmTrigger({ state: right.next, held: true, dt: 0.25 });
  assert.equal(leftHeld.grabbed, true);
  assert.equal(rightHeld.grabbed, true);
  const leftReleased = stepGomuArmTrigger({ state: leftHeld.next, held: false, dt: 0.05 });
  assert.equal(leftReleased.grabbed, false);
  assert.equal(rightHeld.grabbed, true);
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

test('X launch sends the captain along facing, not toward the held object', () => {
  const launch = computeGomuForwardLaunch({
    yaw: 0,
    tension: 8,
    charge: 1,
    bothArms: false,
  });
  assert.ok(launch.vz > 6, 'facing +Z must carry the launch');
  assert.ok(Math.abs(launch.vx) < 0.01);
  assert.ok(launch.vy > 2);
});

function landOnUphill(launch: { vx: number; vy: number; vz: number }, slope: number) {
  const gravity = 24;
  const dt = 1 / 60;
  let x = 0;
  let y = 0;
  let vy = launch.vy;
  const speed = Math.hypot(launch.vx, launch.vz);
  for (let step = 0; step < 360; step += 1) {
    vy -= gravity * dt;
    y += vy * dt;
    x += speed * dt;
    const ground = slope * x;
    if (step > 2 && y <= ground) return { x, y, t: (step + 1) * dt };
  }
  return { x, y, t: 6 };
}

test('held grab height uses the higher arm above the captain', () => {
  const height = gomuHeldGrabHeight(2, {
    left: { grabbed: true, target: { y: 5.4 } },
    right: { grabbed: true, target: { y: 6.2 } },
  });
  assert.equal(height, 4.2);
});

test('a higher grab launches the captain higher', () => {
  const low = computeGomuForwardLaunch({
    yaw: 0,
    tension: 8,
    charge: 0,
    bothArms: false,
    grabHeight: 0.55,
  });
  const high = computeGomuForwardLaunch({
    yaw: 0,
    tension: 8,
    charge: 0,
    bothArms: false,
    grabHeight: 4.2,
  });
  assert.ok(high.vy > low.vy + 6, 'a building-height grab must climb harder than a rock grab');
  assert.ok(high.vz > 6, 'the launch still travels along facing');
});

test('a high grab clears a slight uphill that a low grab hits', () => {
  const slope = 0.12;
  const low = computeGomuForwardLaunch({
    yaw: 0,
    tension: 8,
    charge: 0,
    bothArms: false,
    grabHeight: 0.55,
  });
  const high = computeGomuForwardLaunch({
    yaw: 0,
    tension: 8,
    charge: 0,
    bothArms: false,
    grabHeight: 3.4,
  });
  const lowLand = landOnUphill(low, slope);
  const highLand = landOnUphill(high, slope);
  assert.ok(lowLand.x < 12, 'a low grab still meets the rising slope early');
  assert.ok(highLand.x > lowLand.x + 10, 'a tree-height grab must carry farther up the slope');
  assert.ok(highLand.t > 0.45, 'the high grab stays airborne long enough to clear the rise');
});

test('the right arm starts on the captain right shoulder at spawn facing', () => {
  const right = gomuArmShoulderOffset('right', Math.PI, 0.225);
  const left = gomuArmShoulderOffset('left', Math.PI, 0.225);
  assert.ok(right.x > 0.1, 'facing north, the right shoulder sits on +X');
  assert.ok(left.x < -0.1, 'facing north, the left shoulder sits on -X');
});

test('a scenery hold does not move the captain by spring pull', () => {
  const held = gomuHoldWalkDelta({
    walkDx: 0.12,
    walkDz: -0.4,
    springVx: 18,
    springVz: 22,
    dt: 0.05,
    grappleActive: true,
  });
  assert.equal(held.dx, 0.12);
  assert.equal(held.dz, -0.4);
});

test('opposite two-arm scenery holds keep a taut anchor instead of the midpoint', () => {
  const player = { x: 0, y: 2, z: 0 };
  const anchor = gomuSceneryHoldAnchor(player, {
    left: { grabbed: true, kind: 'scenery', target: { x: -8, y: 6, z: 0 } },
    right: { grabbed: true, kind: 'scenery', target: { x: 8, y: 6, z: 0 } },
  });
  assert.ok(anchor, 'two scenery holds must keep a live anchor');
  assert.ok(Math.hypot(anchor!.x - player.x, anchor!.z - player.z) > 6, 'the hold point must stay on an arm, not the slack midpoint');
});

test('X release spends a short window reaching the launch numbers', () => {
  const launch = computeGomuForwardLaunch({
    yaw: 0,
    tension: 8,
    charge: 0.4,
    bothArms: true,
    grabHeight: 3.4,
  });
  const first = stepGomuLaunchRelease({
    vel: { x: 0, y: 0, z: 0 },
    target: launch,
    left: 0.14,
    dt: 1 / 60,
  });
  const firstSpeed = Math.hypot(first.vel.x, first.vel.y, first.vel.z);
  const launchSpeed = Math.hypot(launch.vx, launch.vy, launch.vz);
  assert.ok(firstSpeed < launchSpeed * 0.55, 'the first release frame must not jump to full launch speed');
  let vel = first.vel;
  let left = first.left;
  for (let i = 0; i < 20 && left > 0; i += 1) {
    const next = stepGomuLaunchRelease({ vel, target: launch, left, dt: 1 / 60 });
    vel = next.vel;
    left = next.left;
  }
  assert.ok(Math.abs(vel.z - launch.vz) < 0.05, 'release must finish on the facing launch numbers');
  assert.ok(Math.abs(vel.y - launch.vy) < 0.05, 'release must finish on the grab-height lift');
});

test('launch still scales with tension, both arms, and grab height', () => {
  const slack = computeGomuForwardLaunch({
    yaw: 0,
    tension: 2,
    charge: 0,
    bothArms: false,
    grabHeight: 0.55,
  });
  const taut = computeGomuForwardLaunch({
    yaw: 0,
    tension: 10,
    charge: 0,
    bothArms: false,
    grabHeight: 0.55,
  });
  const both = computeGomuForwardLaunch({
    yaw: 0,
    tension: 10,
    charge: 0,
    bothArms: true,
    grabHeight: 0.55,
  });
  const high = computeGomuForwardLaunch({
    yaw: 0,
    tension: 10,
    charge: 0,
    bothArms: true,
    grabHeight: 4.2,
  });
  assert.ok(Math.hypot(taut.vx, taut.vy, taut.vz) > Math.hypot(slack.vx, slack.vy, slack.vz) + 4);
  assert.ok(Math.hypot(both.vx, both.vy, both.vz) > Math.hypot(taut.vx, taut.vy, taut.vz) + 3);
  assert.ok(high.vy > both.vy + 4);
  assert.ok(high.vz > 6);
});

test('launch grows with wind-back tension', () => {
  const slack = computeGomuForwardLaunch({ yaw: 0, tension: 1, charge: 0, bothArms: false });
  const taut = computeGomuForwardLaunch({ yaw: 0, tension: 10, charge: 0, bothArms: false });
  assert.ok(Math.hypot(taut.vx, taut.vy, taut.vz) > Math.hypot(slack.vx, slack.vy, slack.vz) + 4);
});

test('both arms launch harder than one arm at the same wind-back', () => {
  const one = computeGomuForwardLaunch({ yaw: 0, tension: 8, charge: 0.4, bothArms: false });
  const two = computeGomuForwardLaunch({ yaw: 0, tension: 8, charge: 0.4, bothArms: true });
  assert.ok(Math.hypot(two.vx, two.vy, two.vz) > Math.hypot(one.vx, one.vy, one.vz) + 3);
});

test('raising launch strength makes the same wind-back launch faster', () => {
  const base = computeGomuForwardLaunch({
    yaw: 0,
    tension: 8,
    charge: 0,
    bothArms: false,
    tuning: DEFAULT_GOMU_SLING_TUNING,
  });
  const stronger = computeGomuForwardLaunch({
    yaw: 0,
    tension: 8,
    charge: 0,
    bothArms: false,
    tuning: { ...DEFAULT_GOMU_SLING_TUNING, launchStrength: DEFAULT_GOMU_SLING_TUNING.launchStrength + 8 },
  });
  assert.ok(stronger.vz > base.vz + 4);
});

test('raising wind-back scale makes a taut launch faster than a slack one', () => {
  const slack = computeGomuForwardLaunch({
    yaw: 0,
    tension: 2,
    charge: 0,
    bothArms: false,
    tuning: { ...DEFAULT_GOMU_SLING_TUNING, windBackScale: 0.4 },
  });
  const taut = computeGomuForwardLaunch({
    yaw: 0,
    tension: 12,
    charge: 0,
    bothArms: false,
    tuning: { ...DEFAULT_GOMU_SLING_TUNING, windBackScale: 0.4 },
  });
  assert.ok(taut.vz > slack.vz + 6);
});

test('raising both-arm boost makes two arms launch harder', () => {
  const mild = computeGomuForwardLaunch({
    yaw: 0,
    tension: 8,
    charge: 0,
    bothArms: true,
    tuning: { ...DEFAULT_GOMU_SLING_TUNING, bothArmBoost: 1.2 },
  });
  const hard = computeGomuForwardLaunch({
    yaw: 0,
    tension: 8,
    charge: 0,
    bothArms: true,
    tuning: { ...DEFAULT_GOMU_SLING_TUNING, bothArmBoost: 2.2 },
  });
  assert.ok(hard.vz > mild.vz + 4);
});

test('export lists the three slingshot power numbers', () => {
  const json = exportGomuSlingTuning({
    launchStrength: 18,
    windBackScale: 0.35,
    bothArmBoost: 1.8,
  });
  const parsed = JSON.parse(json) as {
    launchStrength: number;
    windBackScale: number;
    bothArmBoost: number;
  };
  assert.equal(parsed.launchStrength, 18);
  assert.equal(parsed.windBackScale, 0.35);
  assert.equal(parsed.bothArmBoost, 1.8);
});

test('right stick flick sends a grabbed item off facing', () => {
  const flicked = computeGomuItemFlick({
    facingYaw: 0,
    aimYaw: 0.8,
    aimPitch: 0.2,
    speed: 18,
  });
  assert.ok(flicked.vx > 4, 'flick follows stick aim, not facing');
});

test('the crosshair moves onto the grab target while an arm is pressed', () => {
  const idle = gomuSightHudPoint({
    armHeld: false,
    targetNdc: { x: 0.4, y: -0.2 },
  });
  assert.equal(idle.locked, false);
  const held = gomuSightHudPoint({
    armHeld: true,
    targetNdc: { x: 0.4, y: -0.2 },
  });
  assert.equal(held.locked, true);
  assert.ok(Math.abs(held.leftPct - 70) < 0.01);
  assert.ok(Math.abs(held.topPct - 60) < 0.01);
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

test('a candidate behind the camera is not targeted', () => {
  const camera = {
    pos: { x: 0, y: 3, z: 8 },
    forward: { x: 0, y: 0, z: -1 },
    fovDeg: 54,
  };
  assert.equal(
    gomuPointInCameraFov({
      cameraPos: camera.pos,
      cameraForward: camera.forward,
      target: { x: 0, y: 1, z: 16 },
      fovDeg: camera.fovDeg,
    }),
    false,
  );
  const picked = selectGomuAimTarget({
    origin: { x: 0, y: 1, z: 0 },
    forwardX: 0,
    forwardZ: -1,
    enemies: [],
    anchors: [{ id: 'behind', x: 0, y: 1.2, z: 16, kind: 'rock' }],
    enemyAttachY: 0.7,
    camera,
  });
  assert.equal(picked, null);
});

test('a candidate in the camera field of view and in reach can be targeted', () => {
  const camera = {
    pos: { x: 0, y: 3, z: 8 },
    forward: { x: 0, y: 0, z: -1 },
    fovDeg: 54,
  };
  assert.equal(
    gomuPointInCameraFov({
      cameraPos: camera.pos,
      cameraForward: camera.forward,
      target: { x: 1, y: 1.2, z: -8 },
      fovDeg: camera.fovDeg,
    }),
    true,
  );
  const picked = selectGomuAimTarget({
    origin: { x: 0, y: 1, z: 0 },
    forwardX: 0,
    forwardZ: -1,
    enemies: [],
    anchors: [{ id: 'rock-1', x: 1, y: 1.2, z: -8, kind: 'rock' }],
    enemyAttachY: 0.7,
    camera,
  });
  assert.equal(picked?.kind, 'rock');
  assert.equal(picked?.id, 'rock-1');
});

test('combat lock-on does not target an object outside the camera field of view', () => {
  const picked = selectGomuAimTarget({
    origin: { x: 0, y: 1, z: 0 },
    forwardX: 0,
    forwardZ: -1,
    enemies: [{ id: 'e-lock', x: 0, y: 1, z: 12, hp: 20 }],
    lockedTargetId: 'e-lock',
    anchors: [],
    enemyAttachY: 0.7,
    camera: {
      pos: { x: 0, y: 3, z: 8 },
      forward: { x: 0, y: 0, z: -1 },
      fovDeg: 54,
    },
  });
  assert.equal(picked, null);
});

test('idle stick throws a held rock along facing', () => {
  const thrown = computeGomuRockThrow({
    facingYaw: 0,
    aimYaw: 0,
    aimPitch: 0,
    speed: 16,
  });
  assert.ok(thrown.vz > 10);
  assert.ok(Math.abs(thrown.vx) < 0.01);
});

test('right stick aim changes the rock throw and idle stick stays on facing', () => {
  const aimed = stepGomuThrowAim({
    facingYaw: 0,
    aimYaw: 0,
    aimPitch: 0.2,
    stickX: 1,
    stickY: 0,
    dt: 0.2,
  });
  assert.ok(aimed.aimYaw > 0.2);
  const thrown = computeGomuRockThrow({
    facingYaw: 0,
    aimYaw: aimed.aimYaw,
    aimPitch: aimed.aimPitch,
    speed: 16,
  });
  assert.ok(thrown.vx > 2, 'throw follows the stick aim, not facing');
});
