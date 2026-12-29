import {
  createEncounterState,
  tickEncounter,
  attemptTagInSwap,
  playerBasicAttack,
  tryJump,
  tryDodge,
  armNextMihawkPattern,
  forceKriegPhase,
  sanjiKickCanister,
  armGalleonBarrage,
  fakeOwTbRoundTrip,
  retryEncounter,
  skipToKrieg,
  pushLog,
  getDebugDump,
  toggleLockOn,
  togglePauseDebug,
  selectCrew,
} from './baratieLogic.js';
import { SWAP, MIHAWK, KRIEG, MODE_HANDOFF_SECONDS_PER_TURN, HINTS } from './baratieSpec.js';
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
  pushLog(state, 'Baratie — Mihawk duel. Survive. Prove your will.');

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
      arena.triggerHitShake(r.clamped ? 0.2 : weight === 'heavy' ? 0.22 : 0.14);
      pad.rumble(r.clamped ? 90 : 60, 0.25, 0.4);
    }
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
      case 'sanjiKick':
      case 'usoppAssist':
      case 'bind':
        sanjiKickCanister(state);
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
        forceKriegPhase(state, 2);
        break;
      case 'phase3':
        forceKriegPhase(state, 3);
        break;
      case 'barrage':
      case 'shakushi':
      case 'buggyBall':
        if (state.stage === 'mihawk') armNextMihawkPattern(state);
        else armGalleonBarrage(state);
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

  function handleKeyEdge(k, move) {
    pad.markKeyboard();
    if (state.victory || state.defeat) {
      if (k === 'enter') retryEncounter(state);
      return;
    }
    const map = {
      k: 'tagIn',
      n: 'sanjiKick',
      j: 'lightAttack',
      h: 'heavyAttack',
      ' ': 'jump',
      spacebar: 'jump',
      shift: 'dodge',
      r: 'lock',
      escape: 'pauseDebug',
      p: 'phase2',
      o: 'phase3',
      b: 'barrage',
      t: 'roundTrip',
      enter: 'retry',
      g: 'skipKrieg',
    };
    if (map[k] === 'skipKrieg') {
      skipToKrieg(state);
      return;
    }
    if (map[k]) fireAction(map[k], move);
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
    attack: () => doAttack('light'),
    pattern: () => armNextMihawkPattern(state),
    skipKrieg: () => skipToKrieg(state),
    phase2: () => forceKriegPhase(state, 2),
    phase3: () => forceKriegPhase(state, 3),
    sanjiKick: () => sanjiKickCanister(state),
    roundTrip: () => fakeOwTbRoundTrip(state),
    retry: () => retryEncounter(state),
  });

  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (!keys.has(k)) keyEdge.add(k);
    keys.add(k);
    pad.markKeyboard();
    if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
  });
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));

  arena.domElement.addEventListener('pointerdown', (e) => {
    mouseDrag = { x: e.clientX, y: e.clientY, yaw: arena.camState.yaw, pitch: arena.camState.pitch };
    arena.domElement.setPointerCapture(e.pointerId);
  });
  arena.domElement.addEventListener('pointermove', (e) => {
    if (!mouseDrag) return;
    arena.camState.yaw = mouseDrag.yaw - (e.clientX - mouseDrag.x) * 0.005;
    arena.camState.pitch = Math.max(
      0.2,
      Math.min(1.2, mouseDrag.pitch + (e.clientY - mouseDrag.y) * 0.004),
    );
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
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const padSample = pad.sample(state.timeSec);
    const move = moveVec(padSample);
    if (padSample?.look) {
      arena.camState.yaw -= padSample.look.x * 1.8 * dt;
      arena.camState.pitch = Math.max(
        0.2,
        Math.min(1.2, arena.camState.pitch + padSample.look.y * 1.1 * dt),
      );
    }
    if (state.lockOn) {
      const crew = state.crew[state.activeCrewId];
      const boss = state.stage === 'krieg' ? state.krieg : state.mihawk;
      const dx = boss.corePosition.x - crew.position.x;
      const dz = boss.corePosition.z - crew.position.z;
      const desired = Math.atan2(dx, dz) + Math.PI;
      let err = desired - arena.camState.yaw;
      while (err > Math.PI) err -= Math.PI * 2;
      while (err < -Math.PI) err += Math.PI * 2;
      arena.camState.yaw += err * Math.min(1, 3.5 * dt);
    }
    for (const k of keyEdge) handleKeyEdge(k, move);
    keyEdge.clear();
    for (const action of [
      'tagIn',
      'sanjiKick',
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
      'advance',
      'barrage',
      'selectJahffy',
      'selectZoro',
    ]) {
      if (pad.consume(action, state.timeSec)) fireAction(action, move);
    }
    if (state.controllerToast && state.timeSec > toastUntil) state.controllerToast = null;
    state.promptDevice = pad.getState().activeDevice;
    state.padLive = pad.getState();
    tickEncounter(state, dt, move);
    hud.render(state);
    arena.render(state);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  window.__BARATIE_PROTO__ = {
    getState: () => state,
    getDump: () => getDebugDump(state),
    tagIn: doTagIn,
    attack: () => doAttack('light'),
    pattern: () => armNextMihawkPattern(state),
    skipKrieg: () => skipToKrieg(state),
    forcePhase2: () => forceKriegPhase(state, 2),
    forcePhase3: () => forceKriegPhase(state, 3),
    sanjiKick: () => sanjiKickCanister(state),
    roundTrip: () => fakeOwTbRoundTrip(state),
    retry: () => retryEncounter(state),
    pad,
    constants: () => ({
      SWAP,
      MIHAWK,
      KRIEG,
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
