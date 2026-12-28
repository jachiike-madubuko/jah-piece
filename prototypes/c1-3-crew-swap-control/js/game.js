/**
 * Crew swap game loop: input parity, sim tick, arena sync.
 */

import {
  createSwapState,
  tickSwapState,
  swapToSlot,
  cycleActiveSquad,
  updateTabHold,
  confirmRadialPromote,
  triggerKoHandoff,
  setUltimateLock,
  toggleLock,
  tryJump,
  tryDodge,
  fireTagIn,
  resolveArmedTag,
  switchArea,
  getActiveFighter,
  pushLog,
  SWAP,
} from './swapLogic.js';
import { createArena } from './arena.js';
import { createHud } from './hud.js';

export function startGame({ canvasHost, hudRoot }) {
  const state = createSwapState({ mode: 'open-world-combat', area: 'skirmish' });
  pushLog(state, 'Skirmish Pad ready — try 1–4, Tab cycle, hold-Tab bench');

  const arena = createArena(canvasHost);
  const hud = createHud(hudRoot);

  const keys = new Set();
  let tabDownAt = null;
  let mouseDrag = null;
  let gamepadIndex = null;
  const gpEdge = {
    dpadUp: false,
    dpadRight: false,
    dpadDown: false,
    dpadLeft: false,
    LB: false,
    RB: false,
    Back: false,
  };
  let gpBackHoldMs = 0;

  function setDevice(d) {
    state.inputDevice = d;
  }

  function doSlot(slot, source = 'direct') {
    const r = swapToSlot(state, slot, { source });
    if (r.ok && r.tagArmed) {
      // Spec: tag resolves after hop + camera; auto-cast for readable proto feedback
      const tag = resolveArmedTag(state);
      if (tag.ok) {
        const f = getActiveFighter(state);
        if (f) arena.pulseTag(f.position);
      }
    }
    return r;
  }

  function doCycle(dir) {
    const r = cycleActiveSquad(state, dir);
    if (r.ok && r.tagArmed) {
      const tag = resolveArmedTag(state);
      if (tag.ok) {
        const f = getActiveFighter(state);
        if (f) arena.pulseTag(f.position);
      }
    }
    return r;
  }

  function doRadialConfirm(benchId, slot) {
    const r = confirmRadialPromote(state, benchId, slot, { forceControl: true });
    if (r.ok && r.tagArmed) {
      const tag = resolveArmedTag(state);
      if (tag.ok) {
        const f = getActiveFighter(state);
        if (f) arena.pulseTag(f.position);
      }
    }
    return r;
  }

  function moveVec() {
    let x = 0;
    let z = 0;
    if (keys.has('w') || keys.has('arrowup')) z -= 1;
    if (keys.has('s') || keys.has('arrowdown')) z += 1;
    if (keys.has('a') || keys.has('arrowleft')) x -= 1;
    if (keys.has('d') || keys.has('arrowright')) x += 1;

    // Gamepad left stick
    const gps = navigator.getGamepads?.() || [];
    const gp = gamepadIndex != null ? gps[gamepadIndex] : gps.find((g) => g);
    if (gp) {
      const lx = gp.axes[0] || 0;
      const ly = gp.axes[1] || 0;
      if (Math.hypot(lx, ly) > 0.22) {
        x += lx;
        z += ly;
        setDevice('gamepad');
      }
    }

    if (!state.lockOnEnabled) {
      const yaw = arena.camState.yaw;
      const sx = Math.sin(yaw);
      const cx = Math.cos(yaw);
      return { x: x * cx + z * sx, z: -x * sx + z * cx };
    }
    const len = Math.hypot(x, z) || 1;
    if (len > 1) return { x: x / len, z: z / len };
    return { x, z };
  }

  function onKeyDown(e) {
    setDevice('keyboard');
    const code = e.code;
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key.toLowerCase();

    if (['Tab', 'Space', 'Digit1', 'Digit2', 'Digit3', 'Digit4'].includes(code) || key === 'tab') {
      e.preventDefault();
    }

    if (code === 'Digit1') return void doSlot(0);
    if (code === 'Digit2') return void doSlot(1);
    if (code === 'Digit3') return void doSlot(2);
    if (code === 'Digit4') return void doSlot(3);

    if (code === 'Tab' || key === 'tab') {
      if (tabDownAt == null) tabDownAt = performance.now();
      keys.add('tab');
      return;
    }

    if (key === 'r') {
      toggleLock(state);
      return;
    }
    if (key === 'g') {
      switchArea(state, state.area === 'boss-ring' ? 'skirmish' : 'boss-ring');
      return;
    }
    if (key === 'x') {
      triggerKoHandoff(state);
      return;
    }
    if (key === ' ' || code === 'Space') {
      tryJump(state);
      keys.add(' ');
      return;
    }
    if (key === 'shift') {
      tryDodge(state);
      keys.add('shift');
      return;
    }
    if (key === 'k') {
      const r = fireTagIn(state, { slotKey: 'K' });
      if (r.ok) {
        const f = getActiveFighter(state);
        if (f) arena.pulseTag(f.position);
      }
      return;
    }
    if (key === 'l') {
      const r = fireTagIn(state, { slotKey: 'L' });
      if (r.ok) {
        const f = getActiveFighter(state);
        if (f) arena.pulseTag(f.position);
      }
      return;
    }
    if (key === 'j') {
      fireTagIn(state, { slotKey: 'J' });
      return;
    }

    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) {
      keys.add(key);
    }
  }

  function onKeyUp(e) {
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key.toLowerCase();
    const code = e.code;

    if (code === 'Tab' || key === 'tab') {
      const holdMs = tabDownAt != null ? performance.now() - tabDownAt : 0;
      tabDownAt = null;
      keys.delete('tab');
      const shift = e.shiftKey || keys.has('shift');

      if (state.radialOpen) {
        // Cancel on release without wedge click
        state.radialOpen = false;
        state.tabHoldMs = 0;
        state.tabHolding = false;
        pushLog(state, 'Radial cancelled');
        return;
      }

      state.tabHoldMs = 0;
      state.tabHolding = false;

      if (holdMs < SWAP.benchHoldMs) {
        if (shift) doCycle(-1);
        else doCycle(1);
      }
      return;
    }

    keys.delete(key);
    if (key === ' ') keys.delete(' ');
  }

  // Gamepad connect
  window.addEventListener('gamepadconnected', (e) => {
    gamepadIndex = e.gamepad.index;
    setDevice('gamepad');
    pushLog(state, `Gamepad connected: ${e.gamepad.id}`);
  });

  function pollGamepad(dtMs) {
    const gps = navigator.getGamepads?.() || [];
    const gp = gamepadIndex != null ? gps[gamepadIndex] : [...gps].find((g) => g);
    if (!gp) return;

    const pressed = (i) => !!gp.buttons[i]?.pressed;
    // Standard mapping: 12–15 D-pad, 4 LB, 5 RB, 8 Back/Select
    const edges = {
      dpadUp: pressed(12),
      dpadRight: pressed(15),
      dpadDown: pressed(13),
      dpadLeft: pressed(14),
      LB: pressed(4),
      RB: pressed(5),
      Back: pressed(8) || pressed(9),
    };

    const rise = (name) => edges[name] && !gpEdge[name];
    if (rise('dpadUp')) {
      setDevice('gamepad');
      doSlot(0);
    }
    if (rise('dpadRight')) {
      setDevice('gamepad');
      doSlot(1);
    }
    if (rise('dpadDown')) {
      setDevice('gamepad');
      doSlot(2);
    }
    if (rise('dpadLeft')) {
      setDevice('gamepad');
      doSlot(3);
    }
    if (rise('RB')) {
      setDevice('gamepad');
      doCycle(1);
    }
    if (rise('LB')) {
      setDevice('gamepad');
      doCycle(-1);
    }

    if (edges.Back) {
      setDevice('gamepad');
      gpBackHoldMs += dtMs;
      updateTabHold(state, true, dtMs);
    } else if (gpEdge.Back) {
      updateTabHold(state, false, 0);
      gpBackHoldMs = 0;
    }

    Object.assign(gpEdge, edges);
  }

  hud.on('onSlot', (slot) => {
    setDevice('touch');
    doSlot(slot);
  });
  hud.on('onTouch', (action) => {
    setDevice('touch');
    if (action === 'cycle-next') doCycle(1);
    if (action === 'cycle-prev') doCycle(-1);
    if (action === 'lock') toggleLock(state);
  });
  hud.on('onBenchHoldStart', () => {
    setDevice('touch');
    state.tabHolding = true;
    state.tabHoldMs = 0;
  });
  hud.on('onBenchHoldEnd', () => {
    const r = updateTabHold(state, false, 0);
    if (r.action === 'tap-cycle') doCycle(1);
  });
  hud.on('onRadialConfirm', (benchId, slot) => {
    setDevice(state.inputDevice === 'gamepad' ? 'gamepad' : 'touch');
    doRadialConfirm(benchId, slot);
  });
  hud.on('onToggleCam', () => {
    state.forceCutCamera = !state.forceCutCamera;
    pushLog(state, `Camera mode: ${state.forceCutCamera ? 'Force-Cut' : 'Blend'}`);
  });
  hud.on('onToggleCd', () => {
    state.cooldownEnabled = !state.cooldownEnabled;
    if (!state.cooldownEnabled) state.globalCooldownRemaining = 0;
    pushLog(state, `Cooldown: ${state.cooldownEnabled ? 'On' : 'Off'}`);
  });
  hud.on('onToggleTag', () => {
    state.tagInEnabled = !state.tagInEnabled;
    pushLog(state, `Tag-In: ${state.tagInEnabled ? 'On' : 'Off'}`);
  });
  hud.on('onToggleLock', () => toggleLock(state));
  hud.on('onToggleArea', () => {
    switchArea(state, state.area === 'boss-ring' ? 'skirmish' : 'boss-ring');
  });
  hud.on('onTestKo', () => triggerKoHandoff(state));
  hud.on('onToggleUlt', () => {
    setUltimateLock(state, !state.ultimateCutsceneActive);
  });
  hud.on('onJump', () => tryJump(state));

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);

  arena.domElement.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 && e.button !== 2) return;
    mouseDrag = { x: e.clientX, y: e.clientY };
    arena.domElement.setPointerCapture(e.pointerId);
    setDevice('touch');
  });
  arena.domElement.addEventListener('pointermove', (e) => {
    if (!mouseDrag) return;
    const dx = e.clientX - mouseDrag.x;
    const dy = e.clientY - mouseDrag.y;
    mouseDrag = { x: e.clientX, y: e.clientY };
    if (!state.lockOnEnabled) {
      arena.camState.yaw -= dx * 0.005;
      state.cameraYaw = arena.camState.yaw;
      state.freeAimYaw = arena.camState.yaw;
      arena.camState.pitch = Math.max(0.15, Math.min(1.15, arena.camState.pitch + dy * 0.004));
    } else {
      arena.camState.yaw -= dx * 0.002;
      state.cameraYaw = arena.camState.yaw;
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
    const dtMs = dt * 1000;

    // Tab hold tracking while key down
    if (tabDownAt != null) {
      const holdMs = now - tabDownAt;
      state.tabHoldMs = holdMs;
      state.tabHolding = true;
      if (!state.radialOpen && holdMs >= SWAP.benchHoldMs) {
        updateTabHold(state, true, dtMs);
      }
    }

    // Touch bench chip hold
    if (state.tabHolding && tabDownAt == null && state.inputDevice === 'touch') {
      updateTabHold(state, true, dtMs);
    }

    pollGamepad(dtMs);

    const mv = moveVec();
    tickSwapState(state, dt, { moveX: mv.x, moveZ: mv.z });

    // Sync free-aim yaw into arena when unlocked
    if (!state.lockOnEnabled) {
      state.cameraYaw = arena.camState.yaw;
    }

    arena.sync(state);
    arena.render();
    hud.update(state);

    requestAnimationFrame(frame);
  }

  arena.sync(state);
  arena.render();
  hud.update(state);
  requestAnimationFrame(frame);

  return { state, arena, hud };
}
