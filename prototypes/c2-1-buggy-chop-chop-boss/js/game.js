/**
 * Game loop: input, sim tick, arena sync, HUD.
 */

import {
  createEncounterState,
  tickEncounter,
  attemptTagInSwap,
  attemptNamiBind,
  playerBasicAttack,
  tryJump,
  forcePhase2,
  armBuggyBall,
  fakeOwTbRoundTrip,
  retryEncounter,
  pushLog,
  getDebugDump,
} from './chopChopLogic.js';
import { SWAP, CHOP, MODE_HANDOFF_SECONDS_PER_TURN, PART_DEFS, HINTS } from './chopChopSpec.js';
import { createArena } from './arena.js';
import { createHud } from './hud.js';

export function startGame({ canvasHost, hudRoot }) {
  const state = createEncounterState();
  pushLog(state, 'Orange Town pier — Buggy awaits. Swords deal 0; swap to Jahffy or bind.');

  const arena = createArena(canvasHost);
  const hud = createHud(hudRoot);

  const keys = new Set();
  const edge = new Set();
  let mouseDrag = null;
  let lastGpTag = false;
  let lastGpBind = false;
  let lastGpAttack = false;

  function moveVec() {
    let x = 0;
    let z = 0;
    if (keys.has('w') || keys.has('arrowup')) z -= 1;
    if (keys.has('s') || keys.has('arrowdown')) z += 1;
    if (keys.has('a') || keys.has('arrowleft')) x -= 1;
    if (keys.has('d') || keys.has('arrowright')) x += 1;

    const gp = navigator.getGamepads?.()[0];
    if (gp) {
      const dead = 0.22;
      const ax = Math.abs(gp.axes[0]) > dead ? gp.axes[0] : 0;
      const az = Math.abs(gp.axes[1]) > dead ? gp.axes[1] : 0;
      x += ax;
      z += az;
    }

    const yaw = arena.camState.yaw;
    const sx = Math.sin(yaw);
    const cx = Math.cos(yaw);
    return { x: x * cx + z * sx, z: -x * sx + z * cx };
  }

  function doTagIn() {
    const r = attemptTagInSwap(state);
    if (r.ok) arena.triggerHitShake(0.12);
  }

  function doBind() {
    attemptNamiBind(state);
  }

  function doAttack() {
    const r = playerBasicAttack(state);
    if (r.ok) {
      arena.triggerHitShake(r.immune ? 0.28 : 0.14);
    }
  }

  function handleEdge(k) {
    if (state.victory || state.defeat) {
      if (k === 'enter') retryEncounter(state);
      return;
    }
    if (k === 'k') doTagIn();
    else if (k === 'n') doBind();
    else if (k === 'j') doAttack();
    else if (k === ' ' || k === 'spacebar') tryJump(state);
    else if (k === 'p') forcePhase2(state);
    else if (k === 'b') armBuggyBall(state);
    else if (k === 't') fakeOwTbRoundTrip(state);
  }

  function pollGamepad() {
    const gp = navigator.getGamepads?.()[0];
    if (!gp) return;
    // R1 = buttons[5] on standard mapping
    const r1 = !!gp.buttons[5]?.pressed;
    const yBtn = !!gp.buttons[3]?.pressed; // Nami bind
    const xBtn = !!gp.buttons[2]?.pressed; // attack
    if (r1 && !lastGpTag) doTagIn();
    if (yBtn && !lastGpBind) doBind();
    if (xBtn && !lastGpAttack) doAttack();
    lastGpTag = r1;
    lastGpBind = yBtn;
    lastGpAttack = xBtn;
  }

  hud.bindActions({
    tagIn: doTagIn,
    bind: doBind,
    attack: doAttack,
    phase2: () => forcePhase2(state),
    buggyBall: () => armBuggyBall(state),
    roundTrip: () => fakeOwTbRoundTrip(state),
    retry: () => retryEncounter(state),
  });

  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (!keys.has(k)) edge.add(k);
    keys.add(k);
    if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
      e.preventDefault();
    }
  });
  window.addEventListener('keyup', (e) => {
    keys.delete(e.key.toLowerCase());
  });

  arena.domElement.addEventListener('pointerdown', (e) => {
    mouseDrag = { x: e.clientX, y: e.clientY, yaw: arena.camState.yaw, pitch: arena.camState.pitch };
    arena.domElement.setPointerCapture(e.pointerId);
  });
  arena.domElement.addEventListener('pointermove', (e) => {
    if (!mouseDrag) return;
    const dx = e.clientX - mouseDrag.x;
    const dy = e.clientY - mouseDrag.y;
    arena.camState.yaw = mouseDrag.yaw - dx * 0.005;
    arena.camState.pitch = Math.max(0.2, Math.min(1.2, mouseDrag.pitch + dy * 0.004));
  });
  arena.domElement.addEventListener('pointerup', () => {
    mouseDrag = null;
  });
  arena.domElement.addEventListener(
    'wheel',
    (e) => {
      arena.camState.zoom = Math.max(10, Math.min(28, arena.camState.zoom + e.deltaY * 0.02));
      e.preventDefault();
    },
    { passive: false },
  );

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;

    for (const k of edge) handleEdge(k);
    edge.clear();
    pollGamepad();

    tickEncounter(state, dt, moveVec());
    hud.render(state);
    arena.render(state);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // Test / playtest hooks
  window.__BUGGY_PROTO__ = {
    getState: () => state,
    getDump: () => getDebugDump(state),
    tagIn: doTagIn,
    bind: doBind,
    attack: doAttack,
    forcePhase2: () => forcePhase2(state),
    armBuggyBall: () => armBuggyBall(state),
    roundTrip: () => fakeOwTbRoundTrip(state),
    retry: () => retryEncounter(state),
    constants: () => ({
      SWAP,
      CHOP,
      MODE_HANDOFF_SECONDS_PER_TURN,
      PART_DEFS,
      HINTS,
    }),
  };

  return { state, arena, hud };
}
