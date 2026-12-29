import {
  createEncounterState,
  tickEncounter,
  attemptTagInSwap,
  playerBasicAttack,
  tryNoseAttack,
  tryJump,
  tryDodge,
  forcePhase2,
  forcePhase3,
  forceNamiAssist,
  armAttack,
  fakeOwTbRoundTrip,
  retryEncounter,
  pushLog,
  getDebugDump,
  toggleLockOn,
  togglePauseDebug,
  selectCrew,
  cycleDuelPrompt,
} from './arlongLogic.js';
import { SWAP, ARLONG, MODE_HANDOFF_SECONDS_PER_TURN, HINTS, DUEL_PROMPTS } from './arlongSpec.js';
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
  pushLog(state, 'Arlong Park — duel prompts are advice. Nose is unbreakable.');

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
  });
  pad.on('device', (d) => {
    state.promptDevice = d;
  });

  function doAttack(weight = 'light') {
    const r = playerBasicAttack(state, weight);
    if (r.ok) {
      arena.triggerHitShake(r.immune ? 0.25 : 0.14);
      pad.rumble(r.immune ? 100 : 60, 0.3, 0.4);
    }
    return r;
  }

  function fireAction(action, move) {
    if (state.victory || state.defeat) {
      if (action === 'retry') retryEncounter(state);
      return;
    }
    switch (action) {
      case 'tagIn':
        attemptTagInSwap(state);
        break;
      case 'namiAssist':
      case 'sanjiKick':
        forceNamiAssist(state);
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
        tryDodge(state, move);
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
      case 'advance':
        forcePhase2(state);
        break;
      case 'phase3':
        forcePhase3(state);
        break;
      case 'kiribachi':
      case 'barrage':
        armAttack(state, state.arlong.phaseIndex >= 2 ? 'kiribachi' : 'grab');
        break;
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
    return { x: x * Math.cos(yaw) + z * Math.sin(yaw), z: -x * Math.sin(yaw) + z * Math.cos(yaw) };
  }

  hud.bindActions({
    attack: () => doAttack('light'),
    nose: () => tryNoseAttack(state),
    phase2: () => forcePhase2(state),
    phase3: () => forcePhase3(state),
    namiAssist: () => forceNamiAssist(state),
    cyclePrompt: () => cycleDuelPrompt(state),
    roundTrip: () => fakeOwTbRoundTrip(state),
    retry: () => retryEncounter(state),
  });

  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (!keys.has(k)) keyEdge.add(k);
    keys.add(k);
    pad.markKeyboard();
  });
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));

  arena.domElement.addEventListener('pointerdown', (e) => {
    mouseDrag = { x: e.clientX, y: e.clientY, yaw: arena.camState.yaw, pitch: arena.camState.pitch };
    arena.domElement.setPointerCapture(e.pointerId);
  });
  arena.domElement.addEventListener('pointermove', (e) => {
    if (!mouseDrag) return;
    arena.camState.yaw = mouseDrag.yaw - (e.clientX - mouseDrag.x) * 0.005;
    arena.camState.pitch = Math.max(0.2, Math.min(1.2, mouseDrag.pitch + (e.clientY - mouseDrag.y) * 0.004));
  });
  arena.domElement.addEventListener('pointerup', () => {
    mouseDrag = null;
  });
  arena.domElement.addEventListener('wheel', (e) => {
    arena.camState.zoom = Math.max(10, Math.min(28, arena.camState.zoom + e.deltaY * 0.02));
    e.preventDefault();
  }, { passive: false });

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const padSample = pad.sample(state.timeSec);
    const move = moveVec(padSample);
    if (padSample?.look) {
      arena.camState.yaw -= padSample.look.x * 1.8 * dt;
      arena.camState.pitch = Math.max(0.2, Math.min(1.2, arena.camState.pitch + padSample.look.y * 1.1 * dt));
    }
    for (const k of keyEdge) {
      pad.markKeyboard();
      if (state.victory || state.defeat) {
        if (k === 'enter') retryEncounter(state);
        continue;
      }
      const map = {
        k: 'tagIn', n: 'namiAssist', j: 'lightAttack', h: 'heavyAttack', ' ': 'jump',
        shift: 'dodge', r: 'lock', escape: 'pauseDebug', p: 'phase2', o: 'phase3',
        b: 'kiribachi', t: 'roundTrip', m: 'nose', u: 'cyclePrompt', enter: 'retry',
      };
      if (map[k] === 'nose') tryNoseAttack(state);
      else if (map[k] === 'cyclePrompt') cycleDuelPrompt(state);
      else if (map[k]) fireAction(map[k], move);
    }
    keyEdge.clear();
    for (const action of ['tagIn', 'namiAssist', 'lightAttack', 'heavyAttack', 'jump', 'dodge', 'lock', 'pauseDebug', 'roundTrip', 'retry', 'phase2', 'phase3', 'advance', 'kiribachi', 'selectJahffy', 'selectZoro']) {
      if (pad.consume(action, state.timeSec)) fireAction(action, move);
    }
    if (state.controllerToast && state.timeSec > toastUntil) state.controllerToast = null;
    state.padLive = pad.getState();
    tickEncounter(state, dt, move);
    hud.render(state);
    arena.render(state);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  window.__ARLONG_PROTO__ = {
    getState: () => state,
    getDump: () => getDebugDump(state),
    attack: () => doAttack('light'),
    nose: () => tryNoseAttack(state),
    tagIn: () => attemptTagInSwap(state),
    forcePhase2: () => forcePhase2(state),
    forcePhase3: () => forcePhase3(state),
    namiAssist: () => forceNamiAssist(state),
    cyclePrompt: () => cycleDuelPrompt(state),
    roundTrip: () => fakeOwTbRoundTrip(state),
    retry: () => retryEncounter(state),
    pad,
    constants: () => ({
      SWAP, ARLONG, MODE_HANDOFF_SECONDS_PER_TURN, HINTS, DUEL_PROMPTS,
      STICK_DEADZONE, TRIGGER_THRESHOLD, BUFFER_WINDOW_SEC, PROTO_PAD_MAP, DS_BUTTON, DS_GLYPH,
    }),
  };
  return { state, arena, hud, pad };
}
