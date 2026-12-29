/**
 * DualSense / standard Gamepad input for C2-1 proto.
 * Mirrors production Action-Brawler preset (src/game/controlBindings.ts)
 * with C1-3 R1 tag-in and proto-only binds flagged in README.
 */

/** Match production default stickDeadzone (controlBindings.ts:519). */
export const STICK_DEADZONE = 0.16;

/** Match production trigger digital threshold (dualSenseHid.ts:202-205). */
export const TRIGGER_THRESHOLD = 0.35;

/** Action buffer window (input-systems skill; attacks/dodges). */
export const BUFFER_WINDOW_SEC = 0.15;

/** Standard W3C Gamepad indices → DualSense names (controlBindings.ts:115-137). */
export const DS_BUTTON = Object.freeze({
  Cross: 0,
  Circle: 1,
  Square: 2,
  Triangle: 3,
  L1: 4,
  R1: 5,
  L2: 6,
  R2: 7,
  Create: 8,
  Options: 9,
  L3: 10,
  R3: 11,
  DUp: 12,
  DDown: 13,
  DLeft: 14,
  DRight: 15,
  PS: 16,
  Touchpad: 17,
});

export const DS_GLYPH = Object.freeze({
  0: { name: 'Cross', glyph: '✕', kb: 'Space' },
  1: { name: 'Circle', glyph: '○', kb: 'Shift' },
  2: { name: 'Square', glyph: '□', kb: 'J' },
  3: { name: 'Triangle', glyph: '△', kb: 'H' },
  4: { name: 'L1', glyph: 'L1', kb: 'N' },
  5: { name: 'R1', glyph: 'R1', kb: 'K' },
  6: { name: 'L2', glyph: 'L2', kb: '—' },
  7: { name: 'R2', glyph: 'R2', kb: '—' },
  8: { name: 'Create', glyph: 'Create', kb: 'T' },
  9: { name: 'Options', glyph: 'Options', kb: 'Esc' },
  10: { name: 'L3', glyph: 'L3', kb: '—' },
  11: { name: 'R3', glyph: 'R3', kb: 'R' },
  12: { name: 'D↑', glyph: 'D↑', kb: 'P' },
  13: { name: 'D↓', glyph: 'D↓', kb: 'Enter' },
  14: { name: 'D←', glyph: 'D←', kb: 'O' },
  15: { name: 'D→', glyph: 'D→', kb: 'B' },
  16: { name: 'PS', glyph: 'PS', kb: '—' },
  17: { name: 'Touchpad', glyph: 'Pad', kb: '`' },
});

/**
 * Proto action → DualSense button.
 * Production sources cited in README. Proto-only flagged with protoOnly:true.
 */
export const PROTO_PAD_MAP = Object.freeze({
  jump: { button: DS_BUTTON.Cross, production: 'jump', source: 'controlBindings.ts:414' },
  dodge: { button: DS_BUTTON.Circle, production: 'dodge', source: 'controlBindings.ts:407' },
  lightAttack: { button: DS_BUTTON.Square, production: 'attack', source: 'controlBindings.ts:402' },
  heavyAttack: { button: DS_BUTTON.Triangle, production: 'heavy', source: 'controlBindings.ts:403' },
  /** C1-3 one-button tag-in. Production R1 = Power Slot 1 — intentional override. */
  tagIn: {
    button: DS_BUTTON.R1,
    production: 'power1 (overridden → C1-3 tag-in)',
    source: 'C1-3 crew-swap-control; proto README',
    note: 'Production Action-Brawler binds R1 to Power Slot 1; C1-3 + this proto use R1 for tag-in.',
  },
  /** Proto-only: production L1 = block (unused here). */
  sanjiKick: {
    button: DS_BUTTON.L1,
    production: null,
    protoOnly: true,
    source: 'proto (production L1 = block)',
    note: 'Sanji kicks gas canister (Krieg P2); L1 reused because block is unused in this boss slice.',
  },
  lock: { button: DS_BUTTON.R3, production: 'aimToggle', source: 'controlBindings.ts:411' },
  pauseDebug: { button: DS_BUTTON.Options, production: 'pause', source: 'controlBindings.ts:420' },
  /** Proto-only debug. */
  roundTrip: {
    button: DS_BUTTON.Create,
    production: null,
    protoOnly: true,
    source: 'proto (Create unused in on-foot combat)',
  },
  retry: {
    button: DS_BUTTON.Touchpad,
    production: 'interact (repurposed)',
    protoOnly: true,
    source: 'proto debug — production Touchpad = interact',
    note: 'Retry/reset. Production interact unused in this arena slice.',
  },
  phase2: {
    button: DS_BUTTON.DUp,
    production: 'crewSlot1 (repurposed)',
    protoOnly: true,
    source: 'proto debug',
  },
  barrage: {
    button: DS_BUTTON.DRight,
    production: 'crewSlot2 (repurposed)',
    protoOnly: true,
    source: 'proto debug — force galleon barrage / next Mihawk pattern',
  },
  advance: {
    button: DS_BUTTON.DLeft,
    production: 'crewSlot4 (repurposed)',
    protoOnly: true,
    source: 'proto debug — advance stage / force Krieg phase',
  },
  selectZoro: {
    button: DS_BUTTON.DDown,
    production: 'crewSlot3',
    source: 'controlBindings.ts:418',
  },
  selectJahffy: {
    button: DS_BUTTON.Touchpad,
    production: 'interact (repurposed for crew)',
    protoOnly: true,
    source: 'proto — Touchpad also retries when ended',
  },
});

export function applyStickDeadzone(raw, deadzone = STICK_DEADZONE) {
  const abs = Math.abs(raw);
  if (abs <= deadzone) return 0;
  const scaled = (abs - deadzone) / Math.max(0.01, 1 - deadzone);
  return Math.sign(raw) * Math.min(1, scaled);
}

/** Radial deadzone on a 2D stick (input-systems skill). */
export function applyRadialDeadzone(x, y, deadzone = STICK_DEADZONE) {
  const mag = Math.hypot(x, y);
  if (mag <= deadzone) return { x: 0, y: 0, mag: 0 };
  const scaled = Math.min((mag - deadzone) / (1 - deadzone), 1);
  return { x: (x / mag) * scaled, y: (y / mag) * scaled, mag: scaled };
}

export function buttonDown(btn) {
  if (!btn) return false;
  return Boolean(btn.pressed || (btn.value ?? 0) > TRIGGER_THRESHOLD);
}

export function createActionBuffer(windowSec = BUFFER_WINDOW_SEC) {
  const pressedAt = new Map();
  return {
    windowSec,
    press(action, now) {
      pressedAt.set(action, now);
    },
    consume(action, now) {
      const t = pressedAt.get(action);
      if (t == null || now - t > windowSec) return false;
      pressedAt.delete(action);
      return true;
    },
    peek(action, now) {
      const t = pressedAt.get(action);
      return t != null && now - t <= windowSec;
    },
    clear() {
      pressedAt.clear();
    },
    _map: pressedAt,
  };
}

export function createPadInput(opts = {}) {
  const deadzone = opts.stickDeadzone ?? STICK_DEADZONE;
  const getGamepads = opts.getGamepads ?? (() => navigator.getGamepads?.() ?? []);
  const buffer = createActionBuffer(opts.bufferWindowSec ?? BUFFER_WINDOW_SEC);

  let prevButtons = Array(18).fill(false);
  let connected = false;
  let padId = null;
  let activeDevice = 'keyboard'; // keyboard | gamepad
  let toast = null;
  let debugOverlay = false;
  let lastSample = null;
  const listeners = { connect: [], disconnect: [], device: [], toast: [] };

  function emit(kind, payload) {
    for (const fn of listeners[kind] || []) fn(payload);
  }

  function on(kind, fn) {
    listeners[kind].push(fn);
    return () => {
      listeners[kind] = listeners[kind].filter((f) => f !== fn);
    };
  }

  function setDevice(dev) {
    if (activeDevice === dev) return;
    activeDevice = dev;
    emit('device', dev);
  }

  function markKeyboard() {
    setDevice('keyboard');
  }

  function pickPad() {
    const pads = [...getGamepads()].filter(Boolean);
    if (!pads.length) return null;
    // Prefer DualSense-looking ids, else first connected
    const ds = pads.find((p) => /dualsense|054c|sony|wireless controller/i.test(p.id || ''));
    return ds || pads[0];
  }

  function sample(nowSec) {
    const pad = pickPad();
    if (!pad) {
      if (connected) {
        connected = false;
        const was = padId;
        padId = null;
        prevButtons = Array(18).fill(false);
        toast = { kind: 'disconnect', msg: 'Controller disconnected', at: nowSec };
        emit('disconnect', { id: was });
        emit('toast', toast);
      }
      lastSample = {
        connected: false,
        move: { x: 0, y: 0 },
        look: { x: 0, y: 0 },
        edges: {},
        held: {},
        rawButtons: Array(18).fill(false),
        rawAxes: [0, 0, 0, 0],
        padId: null,
      };
      return lastSample;
    }

    if (!connected || padId !== pad.id) {
      connected = true;
      padId = pad.id;
      toast = { kind: 'connect', msg: `Controller connected: ${pad.id}`, at: nowSec };
      emit('connect', { id: pad.id });
      emit('toast', toast);
      // Baseline so held buttons don't fire on connect
      prevButtons = Array.from({ length: 18 }, (_, i) => buttonDown(pad.buttons[i]));
    }

    setDevice('gamepad');

    const held = {};
    const edges = {};
    const rawButtons = [];
    for (let i = 0; i < 18; i += 1) {
      const down = buttonDown(pad.buttons[i]);
      rawButtons[i] = down;
      held[i] = down;
      const edge = down && !prevButtons[i];
      edges[i] = edge;
      if (edge) {
        // Map button → action names for buffer
        for (const [action, spec] of Object.entries(PROTO_PAD_MAP)) {
          if (spec.button === i) buffer.press(action, nowSec);
        }
      }
    }
    prevButtons = rawButtons.slice();

    const move = applyRadialDeadzone(pad.axes[0] || 0, pad.axes[1] || 0, deadzone);
    const look = applyRadialDeadzone(pad.axes[2] || 0, pad.axes[3] || 0, deadzone);

    lastSample = {
      connected: true,
      move,
      look,
      edges,
      held,
      rawButtons,
      rawAxes: [pad.axes[0] || 0, pad.axes[1] || 0, pad.axes[2] || 0, pad.axes[3] || 0],
      padId: pad.id,
      mapping: pad.mapping || 'standard',
    };
    return lastSample;
  }

  function consume(action, nowSec) {
    return buffer.consume(action, nowSec);
  }

  function edge(action) {
    const spec = PROTO_PAD_MAP[action];
    if (!spec || !lastSample) return false;
    return !!lastSample.edges[spec.button];
  }

  function promptFor(action) {
    const spec = PROTO_PAD_MAP[action];
    if (!spec) return { glyph: '?', name: action, mode: activeDevice };
    const meta = DS_GLYPH[spec.button];
    if (activeDevice === 'gamepad') {
      return { glyph: meta.glyph, name: meta.name, mode: 'gamepad', button: spec.button };
    }
    return { glyph: meta.kb, name: meta.kb, mode: 'keyboard', button: spec.button };
  }

  function allPrompts() {
    const out = {};
    for (const action of Object.keys(PROTO_PAD_MAP)) out[action] = promptFor(action);
    return out;
  }

  async function rumble(durationMs = 80, weak = 0.3, strong = 0.5) {
    const pad = pickPad();
    if (!pad) return false;
    const actuator = pad.vibrationActuator;
    if (!actuator?.playEffect) return false;
    try {
      await actuator.playEffect('dual-rumble', {
        startDelay: 0,
        duration: durationMs,
        weakMagnitude: weak,
        strongMagnitude: strong,
      });
      return true;
    } catch {
      return false;
    }
  }

  function toggleDebugOverlay() {
    debugOverlay = !debugOverlay;
    return debugOverlay;
  }

  function getDebugOverlay() {
    return debugOverlay;
  }

  function getState() {
    return {
      connected,
      padId,
      activeDevice,
      stickDeadzone: deadzone,
      triggerThreshold: TRIGGER_THRESHOLD,
      bufferWindowSec: buffer.windowSec,
      debugOverlay,
      toast,
      lastSample,
      map: PROTO_PAD_MAP,
      glyphs: DS_GLYPH,
    };
  }

  // Wire browser connect/disconnect when available
  if (typeof window !== 'undefined') {
    window.addEventListener('gamepadconnected', (e) => {
      connected = true;
      padId = e.gamepad?.id ?? 'gamepad';
      toast = { kind: 'connect', msg: `Controller connected: ${padId}`, at: performance.now() / 1000 };
      emit('connect', { id: padId });
      emit('toast', toast);
      setDevice('gamepad');
    });
    window.addEventListener('gamepaddisconnected', (e) => {
      toast = {
        kind: 'disconnect',
        msg: `Controller disconnected: ${e.gamepad?.id ?? ''}`,
        at: performance.now() / 1000,
      };
      connected = false;
      padId = null;
      emit('disconnect', { id: e.gamepad?.id });
      emit('toast', toast);
    });
  }

  return {
    sample,
    consume,
    edge,
    promptFor,
    allPrompts,
    rumble,
    markKeyboard,
    on,
    toggleDebugOverlay,
    getDebugOverlay,
    getState,
    buffer,
    STICK_DEADZONE: deadzone,
    TRIGGER_THRESHOLD,
    PROTO_PAD_MAP,
    DS_BUTTON,
    DS_GLYPH,
  };
}

/** Build a fake standard-mapping DualSense for headless tests. */
export function createFakeDualSense(overrides = {}) {
  const buttons = Array.from({ length: 18 }, () => ({ pressed: false, value: 0 }));
  const axes = [0, 0, 0, 0];
  const pad = {
    id: overrides.id ?? 'Sony Interactive Entertainment DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)',
    index: 0,
    connected: true,
    mapping: 'standard',
    buttons,
    axes,
    timestamp: Date.now(),
    vibrationActuator: overrides.vibrationActuator ?? {
      playEffect: async () => 'complete',
    },
  };
  return {
    pad,
    press(index, value = 1) {
      buttons[index] = { pressed: value > TRIGGER_THRESHOLD, value };
    },
    release(index) {
      buttons[index] = { pressed: false, value: 0 };
    },
    setStick(which, x, y) {
      if (which === 'left') {
        axes[0] = x;
        axes[1] = y;
      } else {
        axes[2] = x;
        axes[3] = y;
      }
    },
    clearAll() {
      for (let i = 0; i < 18; i += 1) buttons[i] = { pressed: false, value: 0 };
      axes[0] = axes[1] = axes[2] = axes[3] = 0;
    },
  };
}
