/**
 * Boss encounter game loop: input, sim tick, arena sync, Ultimate pipeline.
 */

import {
  createEncounterState,
  tickEncounter,
  tryJump,
  startGroundDodge,
  startMidAirDash,
  tryAcrobaticFlip,
  playerBasicAttack,
  toggleBossLock,
  enableBossLock,
  canTriggerUltimate,
  beginUltimateCutscene,
  fillUltimateForTest,
  retryEncounter,
  getCurrentPhase,
  pushLog,
} from './bossLogic.js';
import { createArena } from './arena.js';
import { createHud } from './hud.js';

export function startGame({ canvasHost, hudRoot }) {
  const state = createEncounterState();
  enableBossLock(state);
  pushLog(state, 'Boss auto-lock engaged — read the tells');

  const arena = createArena(canvasHost);
  const hud = createHud(hudRoot);

  const keys = new Set();
  const edge = new Set();
  let mouseDrag = null;
  let lastPhase = 1;

  function lockToggle() {
    const r = toggleBossLock(state);
    if (r.snapBack) {
      const dx = state.boss.x - state.player.x;
      const dz = state.boss.z - state.player.z;
      arena.camState.yaw = Math.atan2(dx, dz) + Math.PI;
      pushLog(state, 'Lock snap-back to Vane');
    } else {
      pushLog(state, 'Free Aim — Lock Off');
    }
  }

  function triggerUltimate() {
    if (!canTriggerUltimate(state)) return;
    const snapshot = {
      lockOnEnabled: state.lockOnEnabled,
      lockedTargetId: state.lockedTargetId,
      cameraYaw: arena.camState.yaw,
      cameraPitch: arena.camState.pitch,
      cameraZoom: arena.camState.zoom,
    };
    const r = beginUltimateCutscene(state, snapshot);
    if (r.ok) {
      arena.startCinematic(state.ultimateStyleId);
      keys.clear();
      edge.clear();
    }
  }

  function moveVec() {
    let x = 0;
    let z = 0;
    if (keys.has('w') || keys.has('arrowup')) z -= 1;
    if (keys.has('s') || keys.has('arrowdown')) z += 1;
    if (keys.has('a') || keys.has('arrowleft')) x -= 1;
    if (keys.has('d') || keys.has('arrowright')) x += 1;

    if (!state.lockOnEnabled) {
      const yaw = arena.camState.yaw;
      const sx = Math.sin(yaw);
      const cx = Math.cos(yaw);
      return { x: x * cx + z * sx, z: -x * sx + z * cx };
    }
    return { x, z };
  }

  function handleEdge(k) {
    if (state.ultimateCutsceneActive) return;
    if (state.victory || state.defeat) {
      if (k === 'enter') {
        retryEncounter(state);
        arena.endCinematic();
        arena.setFloorTint('#2a4a5c');
      }
      return;
    }

    const { x, z } = moveVec();

    if (k === ' ' || k === 'spacebar') {
      const jump = tryJump(state);
      if (jump.ok && jump.kind === 'double-jump' && (keys.has('shift') || keys.has('u'))) {
        tryAcrobaticFlip(state, x, z);
      }
      return;
    }

    if (k === 'shift' || k === 'u' || k === 'control') {
      if (state.player.grounded) {
        if (keys.has(' ') || keys.has('spacebar')) {
          tryAcrobaticFlip(state, x, z);
        } else {
          startGroundDodge(state, x, z, false);
        }
      } else if (state.player.jumpsUsed >= 2) {
        tryAcrobaticFlip(state, x, z);
      } else {
        startMidAirDash(state, x, z);
      }
      return;
    }

    if (k === 'j') playerBasicAttack(state);
    if (k === 'r') lockToggle();
    if (k === 'f') triggerUltimate();
    if (k === 't') {
      fillUltimateForTest(state);
      pushLog(state, 'Ultimate filled (T)');
    }
  }

  function onKeyDown(e) {
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key.toLowerCase();
    const code = e.code === 'Space' ? ' ' : k;
    if ([' ', 'shift', 'u', 'j', 'f', 'r', 'control', 't'].includes(code) || code === 'control') {
      e.preventDefault();
    }
    if (keys.has(code)) return;
    keys.add(code);
    edge.add(code);
    handleEdge(code);
  }

  function onKeyUp(e) {
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key.toLowerCase();
    const code = e.code === 'Space' ? ' ' : k;
    keys.delete(code);
  }

  hud.on('onToggleLock', lockToggle);
  hud.on('onStyleChange', (id) => {
    state.ultimateStyleId = id;
    state.player.styleId = id;
    pushLog(state, `Ultimate style: ${id}`);
  });
  hud.on('onFillUlt', () => {
    fillUltimateForTest(state);
    pushLog(state, 'Ultimate meter filled (test)');
  });
  hud.on('onUltimate', triggerUltimate);
  hud.on('onRetry', () => {
    retryEncounter(state);
    arena.endCinematic();
    arena.setFloorTint('#2a4a5c');
  });

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);

  arena.domElement.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 && e.button !== 2) return;
    mouseDrag = { x: e.clientX, y: e.clientY };
    arena.domElement.setPointerCapture(e.pointerId);
  });
  arena.domElement.addEventListener('pointermove', (e) => {
    if (!mouseDrag) return;
    const dx = e.clientX - mouseDrag.x;
    const dy = e.clientY - mouseDrag.y;
    mouseDrag = { x: e.clientX, y: e.clientY };
    if (!state.lockOnEnabled) {
      arena.camState.yaw -= dx * 0.005;
      arena.camState.pitch = Math.max(0.12, Math.min(1.1, arena.camState.pitch + dy * 0.004));
    } else {
      arena.camState.yaw -= dx * 0.002;
    }
  });
  arena.domElement.addEventListener('pointerup', () => {
    mouseDrag = null;
  });
  arena.domElement.addEventListener('contextmenu', (e) => e.preventDefault());

  let last = performance.now();

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;

    const input = moveVec();
    const { ultRestore } = tickEncounter(state, dt, {
      moveX: input.x,
      moveZ: input.z,
    });

    if (ultRestore) {
      arena.endCinematic();
      arena.camState.yaw = ultRestore.cameraYaw;
      arena.camState.pitch = ultRestore.cameraPitch;
      arena.camState.zoom = ultRestore.cameraZoom;
      keys.clear();
      edge.clear();
    }

    if (state.boss.phaseIndex !== lastPhase) {
      lastPhase = state.boss.phaseIndex;
      const phase = getCurrentPhase(state);
      arena.setFloorTint(phase.floorTint || '#2a4a5c');
    }

    arena.sync(state, dt);
    arena.render();
    hud.update(state);
    edge.clear();

    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
  console.info('[C1-5] Boss Encounter Mode prototype ready');
  return { state, arena, hud };
}
