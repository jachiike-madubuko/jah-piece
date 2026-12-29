/**
 * Game loop: DualSense-first input (Action-Brawler + C1-3 R1 tag-in),
 * keyboard still works. Sim tick, arena sync, HUD.
 */

import {
  createEncounterState,
  tickEncounter,
  attemptTagInSwap,
  playerBasicAttack,
  tryJump,
  tryDodge,
  forcePhase2,
  forcePhase3,
  armShakushiChain,
  forceUsoppAssist,
  fakeOwTbRoundTrip,
  retryEncounter,
  pushLog,
  getDebugDump,
  toggleLockOn,
  togglePauseDebug,
  selectCrew,
  setUsoppPlanSuccess,
  setSkipJango,
  setSkipNyaban,
} from './kuroLogic.js';
import { SWAP, KURO, MODE_HANDOFF_SECONDS_PER_TURN, HINTS } from './kuroSpec.js';
import {
  createPadInput,
  PROTO_PAD_MAP,
  DS_BUTTON,
  DS_GLYPH,
  STICK_DEADZONE,
  TRIGGER_THRESHOLD,
  BUFFER_WINDOW_SEC,
} from './padInput.js';
import { createArena } from './arena.js';
import { createHud } from './hud.js';

export function startGame({ canvasHost, hudRoot, getGamepads } = {}) {
  const state = createEncounterState();
  pushLog(state, 'Syrup Village — Kuro awaits. DualSense ready. □ light · R1 tag-in.');

  const arena = createArena(canvasHost);
  const hud = createHud(hudRoot, { getArena: () => arena });
  const pad = createPadInput({ getGamepads });

  const keys = new Set();
  const keyEdge = new Set();
  let mouseDrag = null;
  let toastUntil = 0;

  pad.on('toast', (t) => {
    state.controllerToast = t;
    toastUntil = state.timeSec + 2.4;
    pushLog(state, t.msg);
  });
  pad.on('device', (dev) => {
    state.promptDevice = dev;
  });

  function doTagIn() {
    const r = attemptTagInSwap(state);
    if (r.ok) {
      arena.triggerHitShake(0.12);
      pad.rumble(70, 0.2, 0.35);
    }
    return r;
  }

  function doAttack(weight = 'light') {
    const r = playerBasicAttack(state, weight);
    if (r.ok) {
      arena.triggerHitShake(r.immune || r.fake ? 0.28 : weight === 'heavy' ? 0.22 : 0.14);
      if (r.immune || r.fake) pad.rumble(110, 0.55, 0.15);
      else pad.rumble(weight === 'heavy' ? 120 : 60, 0.25, weight === 'heavy' ? 0.7 : 0.4);
    }
    return r;
  }

  function doDodge(move) {
    const r = tryDodge(state, move);
    if (r.ok) pad.rumble(40, 0.15, 0.2);
    return r;
  }

  function fireAction(action, move) {
    if (state.victory || state.defeat) {
      if (action === 'retry' || action === 'selectJahffy') retryEncounter(state);
      return;
    }
    switch (action) {
      case 'tagIn':
        doTagIn();
        break;
      case 'usoppAssist':
      case 'bind':
        forceUsoppAssist(state);
        break;
      case 'lightAttack':
      case 'attack':
        doAttack('light');
        break;
      case 'heavyAttack':
        doAttack('heavy');
        break;
      case 'jump':
        tryJump(state);
        break;
      case 'dodge':
        doDodge(move);
        break;
      case 'lock':
        toggleLockOn(state);
        break;
      case 'pauseDebug':
        togglePauseDebug(state);
        break;
      case 'roundTrip':
        fakeOwTbRoundTrip(state);
        break;
      case 'retry':
        retryEncounter(state);
        break;
      case 'phase2':
        forcePhase2(state);
        break;
      case 'phase3':
        forcePhase3(state);
        break;
      case 'shakushi':
      case 'buggyBall': {
        const r = armShakushiChain(state);
        if (r.ok) pad.rumble(180, 0.4, 0.85);
        break;
      }
      case 'selectJahffy':
        selectCrew(state, 'jahffy');
        break;
      case 'selectZoro':
        selectCrew(state, 'zoro');
        break;
      default:
        break;
    }
  }

  function handleKeyEdge(k, move) {
    pad.markKeyboard();
    if (state.victory || state.defeat) {
      if (k === 'enter') retryEncounter(state);
      return;
    }
    const map = {
      k: 'tagIn',
      n: 'usoppAssist',
      j: 'lightAttack',
      h: 'heavyAttack',
      ' ': 'jump',
      spacebar: 'jump',
      shift: 'dodge',
      r: 'lock',
      escape: 'pauseDebug',
      p: 'phase2',
      o: 'phase3',
      b: 'shakushi',
      t: 'roundTrip',
      enter: 'retry',
      '`': 'retry',
      '1': 'togglePlan',
      '2': 'toggleJango',
      '3': 'toggleNyaban',
    };
    const action = map[k];
    if (action === 'togglePlan') {
      setUsoppPlanSuccess(state, !state.usoppPlanSuccess);
      return;
    }
    if (action === 'toggleJango') {
      setSkipJango(state, !state.skipJango);
      return;
    }
    if (action === 'toggleNyaban') {
      setSkipNyaban(state, !state.skipNyaban);
      return;
    }
    if (action) fireAction(action, move);
  }

  function moveVec(padSample) {
    let x = 0;
    let z = 0;
    if (keys.has('w') || keys.has('arrowup')) z -= 1;
    if (keys.has('s') || keys.has('arrowdown')) z += 1;
    if (keys.has('a') || keys.has('arrowleft')) x -= 1;
    if (keys.has('d') || keys.has('arrowright')) x += 1;
    if (padSample?.move) {
      x += padSample.move.x;
      z += padSample.move.y;
    }
    const yaw = arena.camState.yaw;
    const sx = Math.sin(yaw);
    const cx = Math.cos(yaw);
    return { x: x * cx + z * sx, z: -x * sx + z * cx };
  }

  hud.bindActions({
    tagIn: doTagIn,
    attack: () => doAttack('light'),
    usoppAssist: () => forceUsoppAssist(state),
    phase2: () => forcePhase2(state),
    phase3: () => forcePhase3(state),
    shakushi: () => {
      const r = armShakushiChain(state);
      if (r.ok) pad.rumble(180, 0.4, 0.85);
    },
    roundTrip: () => fakeOwTbRoundTrip(state),
    retry: () => retryEncounter(state),
    togglePlan: () => setUsoppPlanSuccess(state, !state.usoppPlanSuccess),
    toggleJango: () => setSkipJango(state, !state.skipJango),
    toggleNyaban: () => setSkipNyaban(state, !state.skipNyaban),
  });

  window.addEventListener('keydown', (e) => {
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key.toLowerCase();
    if (!keys.has(k)) keyEdge.add(k);
    keys.add(k);
    pad.markKeyboard();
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
    const nowSec = state.timeSec;

    const padSample = pad.sample(nowSec);
    const move = moveVec(padSample);

    if (padSample?.look && (padSample.look.x || padSample.look.y)) {
      arena.camState.yaw -= padSample.look.x * 1.8 * dt;
      arena.camState.pitch = Math.max(
        0.2,
        Math.min(1.2, arena.camState.pitch + padSample.look.y * 1.1 * dt),
      );
    }
    if (state.lockOn) {
      const crew = state.crew[state.activeCrewId];
      const dx = state.kuro.corePosition.x - crew.position.x;
      const dz = state.kuro.corePosition.z - crew.position.z;
      const desired = Math.atan2(dx, dz) + Math.PI;
      let err = desired - arena.camState.yaw;
      while (err > Math.PI) err -= Math.PI * 2;
      while (err < -Math.PI) err += Math.PI * 2;
      arena.camState.yaw += err * Math.min(1, 3.5 * dt);
    }

    for (const k of keyEdge) handleKeyEdge(k, move);
    keyEdge.clear();

    const padActions = [
      'tagIn',
      'usoppAssist',
      'lightAttack',
      'heavyAttack',
      'jump',
      'dodge',
      'lock',
      'pauseDebug',
      'roundTrip',
      'retry',
      'phase2',
      'phase3',
      'shakushi',
      'selectJahffy',
      'selectZoro',
    ];
    for (const action of padActions) {
      if (pad.consume(action, nowSec)) fireAction(action, move);
    }

    if (state.kuro.shakushi.phase === 'active') {
      pad.rumble(40, 0.5, 0.6);
    }

    if (state.controllerToast && state.timeSec > toastUntil) {
      state.controllerToast = null;
    }

    state.promptDevice = pad.getState().activeDevice;
    state.padDebugOverlay = pad.getDebugOverlay();
    state.padLive = pad.getState();
    state.prompts = pad.allPrompts();

    tickEncounter(state, dt, move);
    hud.render(state);
    arena.render(state);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  window.__KURO_PROTO__ = {
    getState: () => state,
    getDump: () => getDebugDump(state),
    tagIn: doTagIn,
    attack: () => doAttack('light'),
    heavy: () => doAttack('heavy'),
    dodge: () => doDodge({ x: 0, z: 0 }),
    forcePhase2: () => forcePhase2(state),
    forcePhase3: () => forcePhase3(state),
    armShakushi: () => armShakushiChain(state),
    usoppAssist: () => forceUsoppAssist(state),
    roundTrip: () => fakeOwTbRoundTrip(state),
    retry: () => retryEncounter(state),
    setPlan: (ok) => setUsoppPlanSuccess(state, ok),
    lock: () => toggleLockOn(state),
    pad,
    constants: () => ({
      SWAP,
      KURO,
      MODE_HANDOFF_SECONDS_PER_TURN,
      HINTS,
      STICK_DEADZONE,
      TRIGGER_THRESHOLD,
      BUFFER_WINDOW_SEC,
      PROTO_PAD_MAP,
      DS_BUTTON,
      DS_GLYPH,
    }),
  };

  return { state, arena, hud, pad };
}
