import {
  createEncounterState,
  tickEncounter,
  attemptTagInSwap,
  playerBasicAttack,
  tryJump,
  tryDodge,
  useSeastone,
  forceDragonWind,
  openGateModal,
  closeGateModal,
  setGateFlags,
  gateChoose,
  fakeOwTbRoundTrip,
  retryEncounter,
  pushLog,
  getDebugDump,
  toggleLockOn,
  togglePauseDebug,
  selectCrew,
} from './smokerLogic.js';
import { SWAP, SMOKER, GATE, MODE_HANDOFF_SECONDS_PER_TURN, HINTS } from './smokerSpec.js';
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
  const state = createEncounterState({
    gate: {
      storyComplete: false,
      vesselKind: 'going_merry',
      upgradesInstalled: [],
      averageCrewLevel: 10,
    },
  });
  pushLog(state, 'Loguetown — Escape Smoker. Reach the Merry.');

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

  function doAttack(weight = 'light') {
    const r = playerBasicAttack(state, weight);
    if (r.ok) {
      arena.triggerHitShake(r.immune ? 0.2 : 0.14);
      pad.rumble(r.immune ? 80 : 50, 0.25, 0.35);
    }
    return r;
  }

  function fireAction(action, move) {
    if (state.escaped && action === 'retry') {
      retryEncounter(state);
      return;
    }
    switch (action) {
      case 'tagIn':
        attemptTagInSwap(state);
        break;
      case 'seastone':
      case 'namiAssist':
        useSeastone(state);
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
      case 'gateModal':
      case 'kiribachi':
      case 'barrage':
        openGateModal(state);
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
    seastone: () => useSeastone(state),
    dragon: () => forceDragonWind(state),
    gate: () => openGateModal(state),
    gateChoose: (id) => gateChoose(state, id),
    roundTrip: () => fakeOwTbRoundTrip(state),
    retry: () => retryEncounter(state),
    toggleStory: () =>
      setGateFlags(state, { storyComplete: !state.gate.storyComplete }),
    toggleShip: () =>
      setGateFlags(state, {
        upgradesInstalled:
          state.gate.upgradesInstalled?.length >= 2
            ? []
            : ['upg-reinforced-hull', 'upg-storm-sails'],
        vesselKind: 'going_merry',
      }),
    toggleLevel: () =>
      setGateFlags(state, {
        averageCrewLevel: state.gate.averageCrewLevel >= 12 ? 10 : 13,
      }),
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
    arena.camState.zoom = Math.max(12, Math.min(32, arena.camState.zoom + e.deltaY * 0.02));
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
      if (state.gate.open && k === 'escape') {
        closeGateModal(state);
        continue;
      }
      const map = {
        k: 'tagIn', n: 'seastone', j: 'lightAttack', h: 'heavyAttack', ' ': 'jump',
        shift: 'dodge', r: 'lock', escape: 'pauseDebug', g: 'gateModal', t: 'roundTrip',
        enter: 'retry',
      };
      if (map[k]) fireAction(map[k], move);
    }
    keyEdge.clear();
    for (const action of ['tagIn', 'seastone', 'lightAttack', 'heavyAttack', 'jump', 'dodge', 'lock', 'pauseDebug', 'roundTrip', 'retry', 'gateModal', 'selectJahffy', 'selectZoro']) {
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

  window.__SMOKER_PROTO__ = {
    getState: () => state,
    getDump: () => getDebugDump(state),
    attack: () => doAttack('light'),
    seastone: () => useSeastone(state),
    dragon: () => forceDragonWind(state),
    openGate: () => openGateModal(state),
    closeGate: () => closeGateModal(state),
    setGate: (p) => setGateFlags(state, p),
    gateChoose: (id) => gateChoose(state, id),
    roundTrip: () => fakeOwTbRoundTrip(state),
    retry: () => retryEncounter(state),
    pad,
    constants: () => ({
      SWAP, SMOKER, GATE, MODE_HANDOFF_SECONDS_PER_TURN, HINTS,
      STICK_DEADZONE, TRIGGER_THRESHOLD, BUFFER_WINDOW_SEC, PROTO_PAD_MAP, DS_BUTTON, DS_GLYPH,
    }),
  };
  return { state, arena, hud, pad };
}
