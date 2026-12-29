/**
 * Unified keyboard, mouse, touch, and PS5 DualSense / Gamepad input manager.
 *
 * Features:
 *  - Data-driven action mapping backed by `controlBindings.ts` (live presets + custom rebinding)
 *  - True rising-edge (`justPressed`) vs continuous (`held`) gamepad detection
 *  - 2-button chord support (e.g. L1 + R1, L1 + Triangle) with automatic single-button suppression
 *  - Auto-detection of active input device ('keyboard' vs 'gamepad') for live HUD prompts
 *  - Transition-safe flushing (`flushForTransition` / `flush`) on mode changes and window blur
 */

import {
  ControlActionId,
  ControlSettings,
  evaluateGamepadFrame,
  isDualSenseGamepadId,
  loadControlSettings,
  saveControlSettings,
} from './controlBindings';
import {
  DualSenseHidBridge,
  NormalizedControllerState,
  normalizeBrowserGamepad,
} from './dualSenseHid';


export interface InputSnapshot {
  moveX: number; // -1..1
  moveZ: number; // -1..1 (forward = -1 or +1 normalized)
  sprint: boolean;
  jumpJustPressed: boolean;
  jumpHeld: boolean;
  interactJustPressed: boolean;
  ultimateJustPressed: boolean;
  combatJustPressed: boolean;
  dodgeJustPressed: boolean;
  attackJustPressed: boolean; // J / PS5 Attack
  heavyJustPressed: boolean; // H / PS5 Triangle heavy
  blockHeld: boolean;
  blockJustPressed: boolean;
  power1JustPressed: boolean; // K / PS5 Power 1
  power2JustPressed: boolean; // L / PS5 Power 2
  teamComboJustPressed: boolean; // I / PS5 Team Combo
  power1Held: boolean;
  power2Held: boolean;
  teamComboHeld: boolean;
  aimToggleJustPressed: boolean; // R / PS5 R3: toggle Free Aim / Target Lock
  gamepadAimToggleJustPressed: boolean; // Controller-only edge so App.tsx KeyR doesn't double-toggle
  pauseJustPressed: boolean; // Controller Options edge
  menuMapJustPressed: boolean; // Controller Touchpad (17) or Create (8) edge -> World Map / Slate
  targetCyclePrevJustPressed: boolean; // Q / PS5 Target Prev
  targetCycleNextJustPressed: boolean; // E / PS5 Target Next
  swapCrewIndexJustPressed: number | null; // 1-4 / PS5 D-Pad: Instant Crew Swap
  orbitDeltaX: number;
  orbitDeltaY: number;
  cameraRotateX: number; // -1 (Q or [) to +1 (E or ])
  bracketRotateX: number; // -1 ([) to +1 (]) always available even when Q/E cycle lock targets
  zoomDelta: number;
  pointerNdcX: number;
  pointerNdcY: number;
  pointerOverCanvas: boolean;
  // Gomu-Gomu Devil Fruit Controls (KeyG Gear Cycle, Shift+G Base, KeyV / Right-Click Rocket Grapple)
  gearCycleJustPressed: boolean;
  gearResetJustPressed: boolean;
  gomuGrappleHeld: boolean;
  gomuGrappleJustPressed: boolean;
  gomuAimHeld: boolean;
  gomuFireHeld: boolean;
  gomuFireJustPressed: boolean;
  gomuFireJustReleased: boolean;
  gomuLeftArmHeld: boolean;
  gomuLeftArmJustPressed: boolean;
  gomuLeftArmJustReleased: boolean;
  gomuRightArmHeld: boolean;
  gomuRightArmJustPressed: boolean;
  gomuRightArmJustReleased: boolean;
  lookStickX: number;
  lookStickY: number;
  jumpJustReleased: boolean;
  // Black Flag Seamless Open-Sea Naval Controls
  sailUpJustPressed: boolean;
  sailDownJustPressed: boolean;
  navalAimHeld: boolean;
  navalFireJustPressed: boolean;
  mortarToggleJustPressed: boolean;
  swivelJustPressed: boolean;
  cycleNavalWeaponJustPressed: boolean;
  spyglassToggleJustPressed: boolean;
}

export type MenuNavEvent =
  | 'up'
  | 'down'
  | 'left'
  | 'right'
  | 'confirm'
  | 'cancel'
  | 'prevPage'
  | 'nextPage'
  | 'prevSubTab'
  | 'nextSubTab'
  | 'square'
  | 'triangle'
  | 'options'
  | 'touchpad';

type InputListener = () => void;

function applyStickDeadzone(raw: number, deadzone: number): number {
  const abs = Math.abs(raw);
  if (abs <= deadzone) return 0;
  const scaled = (abs - deadzone) / Math.max(0.01, 1 - deadzone);
  return Math.sign(raw) * Math.min(1, scaled);
}

export class InputController {
  private held = new Set<string>();
  private justPressed = new Set<string>();
  /** Keys physically held at transition flush time; ignored until released via keyup. */
  private suppressedUntilKeyUp = new Set<string>();
  private virtualMoveX = 0;
  private virtualMoveZ = 0;
  private pointerDragging = false;
  private pointerMovedDist = 0;
  private rightMouseHeld = false;
  private leftMouseHeld = false;
  private leftMouseJustPressed = false;
  private canvasPrimaryClickPending = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private pointerNdcX = 0;
  private pointerNdcY = 0;
  private pointerOverCanvas = false;
  private orbitDeltaX = 0;
  private orbitDeltaY = 0;
  private zoomDelta = 0;
  private attached = false;

  // Data-driven PS5 DualSense & Keyboard control bindings
  private controlSettings: ControlSettings = loadControlSettings();
  private prevGamepadButtons: boolean[] = [];
  private lastGamepadPower1Held = false;
  private lastGamepadPower2Held = false;
  private lastGamepadTeamComboHeld = false;
  private prevGomuFirePad = false;
  private prevGomuFireHeld = false;
  private prevGomuLeftArmHeld = false;
  private prevGomuRightArmHeld = false;
  private gomuOnFootArms = false;
  private gomuRockHeld = false;
  private prevJumpHeld = false;
  private leftMouseJustReleased = false;
  private activeInputDevice: 'keyboard' | 'gamepad' = 'keyboard';
  private connectedGamepadName: string | null = null;
  private gamepadApiBlocked = false;
  private gamepadApiError: string | null = null;
  private controlsScreenOpen = false;
  private rebindCaptureActive = false;
  private qaLogOpen = false;
  private hidBridge = new DualSenseHidBridge();
  private listeners = new Set<InputListener>();
  private sprintMode: 'hold' | 'toggle' = 'hold';
  private sprintToggleActive = false;
  private menuNavPrevButtons: boolean[] = [];
  private menuNavLastRepeatAt = 0;
  private menuNavPrevStickDir: 'up' | 'down' | 'left' | 'right' | null = null;
  private menuNavPrevRightStickDir: 'prevSubTab' | 'nextSubTab' | null = null;
  private menuNavRightRepeatAt = 0;

  public subscribe(listener: InputListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emitChange() {
    for (const listener of this.listeners) {
      listener();
    }
  }

  public getControlSettings(): ControlSettings {
    return this.controlSettings;
  }

  /** Gomu user on foot: L2/R2 and mouse arms own the triggers. */
  public setGomuOnFootArms(active: boolean) {
    this.gomuOnFootArms = active;
  }

  /** While a rock is held, right stick aims the throw and does not orbit the camera. */
  public setGomuRockHeld(held: boolean) {
    this.gomuRockHeld = held;
  }

  /** While a grabbed item is held, right stick aims the flick and freezes camera look. */
  public setGomuItemHeld(held: boolean) {
    this.gomuRockHeld = held;
  }

  /** Test helper for canvas mouse buttons. */
  public setCanvasMouseButton(button: 0 | 2, down: boolean) {
    if (button === 2) {
      this.rightMouseHeld = down;
      return;
    }
    if (down && !this.leftMouseHeld) this.leftMouseJustPressed = true;
    if (!down && this.leftMouseHeld) this.leftMouseJustReleased = true;
    this.leftMouseHeld = down;
  }

  /** Test helper so mouse look can be injected without a DOM drag. */
  public addOrbitDeltaForTest(dx: number, dy: number) {
    this.orbitDeltaX += dx * 0.0065;
    this.orbitDeltaY += dy * 0.0045;
  }

  public setControlSettings(next: ControlSettings) {
    this.controlSettings = next;
    saveControlSettings(next);
    this.emitChange();
  }

  public getActiveInputDevice(): 'keyboard' | 'gamepad' {
    return this.activeInputDevice;
  }

  public setSprintMode(mode: 'hold' | 'toggle') {
    this.sprintMode = mode;
    if (mode === 'hold') {
      this.sprintToggleActive = false;
    }
  }

  public getConnectedGamepadName(): string | null {
    return this.connectedGamepadName;
  }

  public getGamepadAccessStatus(): { blocked: boolean; error: string | null } {
    return { blocked: this.gamepadApiBlocked, error: this.gamepadApiError };
  }

  public async connectDualSenseWebHid(): Promise<{
    ok: boolean;
    deviceName?: string;
    error?: string;
  }> {
    const res = await this.hidBridge.requestPair();
    if (res.ok) {
      this.setConnectedGamepadName(res.deviceName ?? 'PS5 DualSense (WebHID)');
      this.setActiveInputDevice('gamepad');
    }
    return res;
  }

  /** Controls screen is showing: the game ignores all input, but menu navigation still works. */
  public setControlsScreenOpen(open: boolean) {
    this.controlsScreenOpen = open;
    this.syncGameInputBlock();
  }

  /** Waiting for a new button or key: menu navigation is ignored as well, so the press is only recorded. */
  public setRebindCaptureActive(active: boolean) {
    this.rebindCaptureActive = active;
    this.syncGameInputBlock();
  }

  /** QA log is showing: typing a note must not fire combat. */
  public setQaLogOpen(open: boolean) {
    this.qaLogOpen = open;
    this.syncGameInputBlock();
  }

  public isQaLogOpen(): boolean {
    return this.qaLogOpen;
  }

  private isGameInputBlocked(): boolean {
    return this.controlsScreenOpen || this.rebindCaptureActive || this.qaLogOpen;
  }

  private syncGameInputBlock() {
    if (this.isGameInputBlocked()) {
      this.clearHeld();
      this.prevGamepadButtons = [];
    } else {
      // Snapshot currently held gamepad buttons so the closing press never fires in-game
      const ctrl = this.readNormalizedController();
      this.prevGamepadButtons = ctrl ? [...ctrl.buttons] : [];
    }
  }

  private setActiveInputDevice(device: 'keyboard' | 'gamepad') {
    if (this.activeInputDevice !== device) {
      this.activeInputDevice = device;
      this.emitChange();
    }
  }

  private setConnectedGamepadName(name: string | null) {
    if (this.connectedGamepadName !== name) {
      this.connectedGamepadName = name;
      this.emitChange();
    }
  }

  public readPrimaryGamepad(): Gamepad | null {
    if (typeof navigator === 'undefined') return null;
    const nav = navigator as Navigator & { webkitGetGamepads?: () => (Gamepad | null)[] };
    const getter =
      typeof nav.getGamepads === 'function'
        ? nav.getGamepads.bind(nav)
        : typeof nav.webkitGetGamepads === 'function'
          ? nav.webkitGetGamepads.bind(nav)
          : null;
    if (!getter) return null;

    let pads: (Gamepad | null)[] | null = null;
    try {
      pads = getter();
      if (this.gamepadApiBlocked) {
        this.gamepadApiBlocked = false;
        this.gamepadApiError = null;
        this.emitChange();
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (!this.gamepadApiBlocked || this.gamepadApiError !== msg) {
        this.gamepadApiBlocked = true;
        this.gamepadApiError = msg;
        this.emitChange();
      }
      return null;
    }
    if (!pads) return null;

    let best: Gamepad | null = null;
    let bestScore = -1;
    for (let i = 0; i < pads.length; i++) {
      const p = pads[i];
      if (!p || !p.connected) continue;
      let score = 1;
      if (isDualSenseGamepadId(p.id || '')) score += 100;
      if (p.mapping === 'standard') score += 20;
      const hasPressed = p.buttons.some((b) => Boolean(b?.pressed || (b?.value ?? 0) > 0.35));
      if (hasPressed) score += 50;
      if (score > bestScore) {
        best = p;
        bestScore = score;
      }
    }
    return best;
  }

  /**
   * Unified controller reader:
   *  1. Checks WebHID Direct DualSense first if explicitly paired & connected (zero OS/browser remap bugs)
   *  2. Falls back to standard/raw-normalized Browser Gamepad API (`navigator.getGamepads()`)
   */
  public readNormalizedController(): NormalizedControllerState | null {
    const hidState = this.hidBridge.getState();
    if (hidState && hidState.connected) {
      return hidState;
    }
    const pad = this.readPrimaryGamepad();
    if (!pad) return null;
    return normalizeBrowserGamepad(pad);
  }

  public attach() {
    if (this.attached || typeof window === 'undefined') return;
    this.attached = true;

    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    document.addEventListener('visibilitychange', this.onVisibility);
    window.addEventListener('wheel', this.onWheel, { passive: true });
    window.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('contextmenu', this.onContextMenu);
    window.addEventListener('gamepadconnected', this.onGamepadConnected);
    window.addEventListener('gamepaddisconnected', this.onGamepadDisconnected);

    this.hidBridge.setOnChange(() => {
      const st = this.hidBridge.getState();
      if (st?.connected) {
        this.setConnectedGamepadName(st.id);
        this.setActiveInputDevice('gamepad');
      } else {
        this.emitChange();
      }
    });
    void this.hidBridge.tryAutoReconnect();

    const existing = this.readNormalizedController();
    if (existing) {
      this.setConnectedGamepadName(existing.id);
    }
  }

  public detach() {
    if (!this.attached || typeof window === 'undefined') return;
    this.attached = false;
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    document.removeEventListener('visibilitychange', this.onVisibility);
    window.removeEventListener('wheel', this.onWheel);
    window.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('contextmenu', this.onContextMenu);
    window.removeEventListener('gamepadconnected', this.onGamepadConnected);
    window.removeEventListener('gamepaddisconnected', this.onGamepadDisconnected);
    this.hidBridge.setOnChange(null);
  }

  private onGamepadConnected = (e: GamepadEvent) => {
    this.setConnectedGamepadName(e.gamepad?.id ?? 'PS5 DualSense Controller');
    this.setActiveInputDevice('gamepad');
  };

  private onGamepadDisconnected = () => {
    const remaining = this.readNormalizedController();
    this.setConnectedGamepadName(remaining?.id ?? null);
    if (!remaining) {
      this.prevGamepadButtons = [];
      this.lastGamepadPower1Held = false;
      this.lastGamepadPower2Held = false;
      this.lastGamepadTeamComboHeld = false;
    }
  };

  public clearHeld() {
    this.held.clear();
    this.justPressed.clear();
    this.virtualMoveX = 0;
    this.virtualMoveZ = 0;
    this.pointerDragging = false;
    this.pointerMovedDist = 0;
    this.rightMouseHeld = false;
    this.canvasPrimaryClickPending = false;
    this.orbitDeltaX = 0;
    this.orbitDeltaY = 0;
    this.zoomDelta = 0;
    this.lastGamepadPower1Held = false;
    this.lastGamepadPower2Held = false;
    this.lastGamepadTeamComboHeld = false;
    this.sprintToggleActive = false;
  }

  /**
   * Flushes all held keys, buffered justPressed edges (including mobile triggerAction
   * edges), virtual stick axes, pointer drag/clicks, and camera deltas on a mode switch.
   * Any key currently held down is suppressed until keyup so OS key-repeat or a physically
   * held key cannot immediately fire in the destination mode.
   */
  public flushForTransition() {
    for (const code of this.held) {
      this.suppressedUntilKeyUp.add(code);
    }
    // Snapshot currently held gamepad buttons so held buttons don't re-trigger after mode transition
    const ctrl = this.readNormalizedController();
    if (ctrl) {
      this.prevGamepadButtons = [...ctrl.buttons];
    }
    this.clearHeld();
  }

  /** Alias used by boss Ultimate cutscene exits and combat transitions. */
  public flush() {
    this.flushForTransition();
  }

  public setVirtualMove(x: number, z: number) {
    this.virtualMoveX = Math.max(-1, Math.min(1, x));
    this.virtualMoveZ = Math.max(-1, Math.min(1, z));
  }

  public triggerAction(
    code:
      | 'Space'
      | 'KeyF'
      | 'KeyE'
      | 'KeyJ'
      | 'KeyK'
      | 'KeyL'
      | 'KeyI'
      | 'KeyU'
      | 'KeyQ'
      | 'KeyR'
      | 'KeyM'
      | 'KeyB'
      | 'KeyT'
      | 'Digit1'
      | 'Digit2'
      | 'Digit3'
      | 'Digit4',
  ) {
    this.justPressed.add(code);
  }

  /** Processes a keydown code (shared by DOM events and deterministic tests). */
  public handleKeyDownCode(code: string) {
    if (this.isGameInputBlocked()) return;
    if (this.suppressedUntilKeyUp.has(code)) {
      return;
    }
    if (!this.held.has(code)) {
      this.justPressed.add(code);
    }
    this.held.add(code);
    this.setActiveInputDevice('keyboard');
  }

  /** Processes a keyup code (clears held state and releases transition suppression). */
  public handleKeyUpCode(code: string) {
    this.held.delete(code);
    this.suppressedUntilKeyUp.delete(code);
  }

  private isTypingInField(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false;
    const tag = target.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
  }

  private onKeyDown = (e: KeyboardEvent) => {
    if (this.isTypingInField(e.target)) return;
    this.handleKeyDownCode(e.code);
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.handleKeyUpCode(e.code);
  };

  private onBlur = () => {
    this.suppressedUntilKeyUp.clear();
    this.clearHeld();
  };

  private onVisibility = () => {
    if (document.hidden) {
      this.suppressedUntilKeyUp.clear();
      this.clearHeld();
    }
  };

  private onContextMenu = (e: MouseEvent) => {
    if (e.target instanceof HTMLCanvasElement) {
      e.preventDefault();
    }
  };

  private onWheel = (e: WheelEvent) => {
    // Only zoom when scrolling over canvas
    if (e.target instanceof HTMLCanvasElement) {
      this.zoomDelta += e.deltaY * 0.008;
    }
  };

  private onPointerDown = (e: PointerEvent) => {
    if (e.target instanceof HTMLCanvasElement) {
      if (e.button === 2) {
        this.rightMouseHeld = true;
      } else if (e.button === 0) {
        this.leftMouseHeld = true;
        this.leftMouseJustPressed = true;
      }
      this.pointerDragging = true;
      this.pointerMovedDist = 0;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    }
  };

  private onPointerMove = (e: PointerEvent) => {
    if (e.target instanceof HTMLCanvasElement) {
      const rect = e.target.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        this.pointerNdcX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        this.pointerNdcY = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
        this.pointerOverCanvas = true;
      }
    } else {
      this.pointerOverCanvas = false;
    }
    if (!this.pointerDragging) return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.pointerMovedDist += Math.hypot(dx, dy);
    this.orbitDeltaX += dx * 0.0065;
    this.orbitDeltaY += dy * 0.0045;
  };

  private onPointerUp = (e: PointerEvent) => {
    if (e.button === 2) {
      this.rightMouseHeld = false;
    } else if (e.button === 0) {
      this.leftMouseHeld = false;
      this.leftMouseJustReleased = true;
      if (this.pointerDragging && this.pointerMovedDist < 6) {
        this.canvasPrimaryClickPending = true;
      }
    }
    this.pointerDragging = false;
  };

  private getActionKeyboardCodes(actionId: ControlActionId): string[] {
    const entry = this.controlSettings.bindings[actionId];
    if (!entry) return [];
    return entry.keyboardAlt ? [entry.keyboard, ...entry.keyboardAlt] : [entry.keyboard];
  }

  private isKeyboardActionHeld(actionId: ControlActionId): boolean {
    for (const code of this.getActionKeyboardCodes(actionId)) {
      if (this.held.has(code)) return true;
    }
    return false;
  }

  private isKeyboardActionJustPressed(actionId: ControlActionId): boolean {
    for (const code of this.getActionKeyboardCodes(actionId)) {
      if (this.justPressed.has(code)) return true;
    }
    return false;
  }

  /** Non-consuming held checks for live 3D melee floor preview wedge */
  public isPower1Held(): boolean {
    return this.isKeyboardActionHeld('power1') || this.lastGamepadPower1Held;
  }
  public isPower2Held(): boolean {
    return this.isKeyboardActionHeld('power2') || this.lastGamepadPower2Held;
  }
  public isTeamComboHeld(): boolean {
    return this.isKeyboardActionHeld('teamCombo') || this.lastGamepadTeamComboHeld;
  }

  /**
   * Lightweight poll used while paused / in non-3D-loop phases so pressing
   * DualSense Options still resumes/pauses cleanly.
   */
  public pollGamepadPauseEdge(): boolean {
    if (this.isGameInputBlocked()) return false;
    const ctrl = this.readNormalizedController();
    if (!ctrl) return false;
    this.setConnectedGamepadName(ctrl.id);
    const pressed = ctrl.buttons;
    const evalRes = evaluateGamepadFrame({
      pressed,
      prevPressed: this.prevGamepadButtons,
      settings: this.controlSettings,
    });
    this.prevGamepadButtons = [...pressed];
    if (evalRes.anyActive) {
      this.setActiveInputDevice('gamepad');
    }
    return Boolean(evalRes.justPressed.pause);
  }

  /** Polls Cross (0) or Options (9) on the Title Screen so pressing PS5 buttons starts the voyage */
  public pollTitleStartEdge(): boolean {
    if (this.isGameInputBlocked()) return false;
    const ctrl = this.readNormalizedController();
    if (!ctrl) return false;
    this.setConnectedGamepadName(ctrl.id);
    const pressed = ctrl.buttons;
    const crossEdge = Boolean(pressed[0]) && !Boolean(this.prevGamepadButtons[0]);
    const optionsEdge = Boolean(pressed[9]) && !Boolean(this.prevGamepadButtons[9]);
    this.prevGamepadButtons = [...pressed];
    if (pressed.some(Boolean)) {
      this.setActiveInputDevice('gamepad');
    }
    return crossEdge || optionsEdge;
  }

  /** Snapshots current gamepad buttons when a menu opens so held trigger/options buttons do not immediately re-fire. */
  public syncMenuNavBaseline() {
    const ctrl = this.readNormalizedController();
    this.menuNavPrevButtons = ctrl ? [...ctrl.buttons] : [];
    this.menuNavPrevStickDir = null;
    this.menuNavPrevRightStickDir = null;
  }

  /**
   * Polls full PS5 DualSense / Gamepad menu navigation:
   * - D-pad (12-15) & Left Stick -> up/down/left/right
   * - Cross (0) -> confirm, Circle (1) -> cancel
   * - Square (2) -> square action, Triangle (3) -> triangle action (Sort/Filter)
   * - L1 (4) / R1 (5) -> prevPage / nextPage (top Zelda section switch)
   * - L2 (6) / R2 (7) or Right Stick X -> prevSubTab / nextSubTab (category icon switch)
   * - Options (9) -> options (close/resume), Touchpad (17) / Create (8) -> touchpad (Map)
   */
  public pollMenuNav(): MenuNavEvent | null {
    if (this.rebindCaptureActive) return null;
    const ctrl = this.readNormalizedController();
    if (!ctrl) return null;
    this.setConnectedGamepadName(ctrl.id);
    const pressed = ctrl.buttons;
    const prev = this.menuNavPrevButtons;
    const edge = (idx: number) => Boolean(pressed[idx]) && !Boolean(prev[idx]);

    let result: MenuNavEvent | null = null;
    if (edge(0)) result = 'confirm';
    else if (edge(1)) result = 'cancel';
    else if (edge(2)) result = 'square';
    else if (edge(3)) result = 'triangle';
    else if (edge(4)) result = 'prevPage';
    else if (edge(5)) result = 'nextPage';
    else if (edge(6)) result = 'prevSubTab';
    else if (edge(7)) result = 'nextSubTab';
    else if (edge(9)) result = 'options';
    else if (edge(17) || edge(8)) result = 'touchpad';
    else if (edge(12)) result = 'up';
    else if (edge(13)) result = 'down';
    else if (edge(14)) result = 'left';
    else if (edge(15)) result = 'right';

    const now = performance.now();

    // Left stick navigation with clean deadzone + 200ms repeat cadence
    if (!result) {
      const lx = ctrl.axes[0] ?? 0;
      const ly = ctrl.axes[1] ?? 0;
      let stickDir: 'up' | 'down' | 'left' | 'right' | null = null;
      if (Math.abs(ly) > 0.56 && Math.abs(ly) >= Math.abs(lx)) {
        stickDir = ly < 0 ? 'up' : 'down';
      } else if (Math.abs(lx) > 0.56) {
        stickDir = lx < 0 ? 'left' : 'right';
      }

      if (stickDir) {
        if (stickDir !== this.menuNavPrevStickDir || now - this.menuNavLastRepeatAt > 200) {
          result = stickDir;
          this.menuNavLastRepeatAt = now;
        }
      }
      this.menuNavPrevStickDir = stickDir;
    }

    // Right stick horizontal switches inventory/log categories (matching BOTW < (R) > control!)
    if (!result) {
      const rx = ctrl.axes[2] ?? 0;
      let rDir: 'prevSubTab' | 'nextSubTab' | null = null;
      if (rx < -0.62) rDir = 'prevSubTab';
      else if (rx > 0.62) rDir = 'nextSubTab';

      if (rDir) {
        if (rDir !== this.menuNavPrevRightStickDir || now - this.menuNavRightRepeatAt > 280) {
          result = rDir;
          this.menuNavRightRepeatAt = now;
        }
      }
      this.menuNavPrevRightStickDir = rDir;
    }

    this.menuNavPrevButtons = [...pressed];
    if (result || pressed.some(Boolean)) {
      this.setActiveInputDevice('gamepad');
    }
    return result;
  }

  /** Poll combined keyboard + touch + PS5 DualSense (Gamepad API + WebHID) input and consume one-shot edges */
  public sampleAndConsume(dt: number): InputSnapshot {
    let mx = this.virtualMoveX;
    let mz = this.virtualMoveZ;

    if (this.held.has('KeyA') || this.held.has('ArrowLeft')) mx -= 1;
    if (this.held.has('KeyD') || this.held.has('ArrowRight')) mx += 1;
    if (this.held.has('KeyW') || this.held.has('ArrowUp')) mz -= 1;
    if (this.held.has('KeyS') || this.held.has('ArrowDown')) mz += 1;

    // Manual camera rotation via Q (rotate left) / E (rotate right) + bracket keys fallback
    let bracketRotateX = 0;
    if (this.held.has('BracketLeft')) bracketRotateX -= 1;
    if (this.held.has('BracketRight')) bracketRotateX += 1;
    let cameraRotateX = bracketRotateX;
    if (this.held.has('KeyQ')) cameraRotateX = Math.max(-1, cameraRotateX - 1);
    if (this.held.has('KeyE')) cameraRotateX = Math.min(1, cameraRotateX + 1);

    let gpEval: ReturnType<typeof evaluateGamepadFrame> | null = null;
    let lookStickX = 0;
    let lookStickY = 0;

    // PS5 DualSense / Standard Gamepad API + WebHID polling with true rising-edge & chord resolution
    if (!this.isGameInputBlocked()) {
      const ctrl = this.readNormalizedController();
      if (ctrl) {
        this.setConnectedGamepadName(ctrl.id);
        const dz = this.controlSettings.stickDeadzone;
        const sens = this.controlSettings.cameraSensitivity;
        const ax0 = applyStickDeadzone(ctrl.axes[0] ?? 0, dz);
        const ax1 = applyStickDeadzone(ctrl.axes[1] ?? 0, dz);
        const ax2 = applyStickDeadzone(ctrl.axes[2] ?? 0, dz);
        const ax3 = applyStickDeadzone(ctrl.axes[3] ?? 0, dz);

        mx += ax0;
        mz += ax1;
        lookStickX = ax2;
        lookStickY = ax3;
        if (!this.gomuRockHeld) {
          this.orbitDeltaX += ax2 * 2.4 * sens * dt;
          const ySign = this.controlSettings.invertLookY ? -1 : 1;
          this.orbitDeltaY += ax3 * 1.35 * sens * ySign * dt;
        }

        const pressed = ctrl.buttons;
        const touchpadJustPressed =
          Boolean(pressed[8]) && !Boolean(this.prevGamepadButtons[8]);
        gpEval = evaluateGamepadFrame({
          pressed,
          prevPressed: this.prevGamepadButtons,
          settings: this.controlSettings,
        });
        this.prevGamepadButtons = [...pressed];
        (gpEval as unknown as { menuMapJustPressed?: boolean }).menuMapJustPressed = touchpadJustPressed;

        this.lastGamepadPower1Held = gpEval.held.power1;
        this.lastGamepadPower2Held = gpEval.held.power2;
        this.lastGamepadTeamComboHeld = gpEval.held.teamCombo;

        if (
          gpEval.anyActive ||
          Math.abs(ax0) > 0 ||
          Math.abs(ax1) > 0 ||
          Math.abs(ax2) > 0 ||
          Math.abs(ax3) > 0
        ) {
          this.setActiveInputDevice('gamepad');
        }
      } else {
        this.lastGamepadPower1Held = false;
        this.lastGamepadPower2Held = false;
        this.lastGamepadTeamComboHeld = false;
      }
    }

    const len = Math.hypot(mx, mz);
    if (len > 1) {
      mx /= len;
      mz /= len;
    }

    const gpJust = gpEval?.justPressed;
    const gpHeld = gpEval?.held;

    let swapCrewIndexJustPressed: number | null = null;
    if (this.isKeyboardActionJustPressed('crewSlot1') || gpJust?.crewSlot1) {
      swapCrewIndexJustPressed = 0;
    } else if (this.isKeyboardActionJustPressed('crewSlot2') || gpJust?.crewSlot2) {
      swapCrewIndexJustPressed = 1;
    } else if (this.isKeyboardActionJustPressed('crewSlot3') || gpJust?.crewSlot3) {
      swapCrewIndexJustPressed = 2;
    } else if (this.isKeyboardActionJustPressed('crewSlot4') || gpJust?.crewSlot4) {
      swapCrewIndexJustPressed = 3;
    }

    const sprintEdge = this.isKeyboardActionJustPressed('sprint') || Boolean(gpJust?.sprint);
    if (this.sprintMode === 'toggle') {
      if (sprintEdge) {
        this.sprintToggleActive = !this.sprintToggleActive;
      }
      if (len < 0.08) {
        this.sprintToggleActive = false;
      }
    }
    const sprintActive =
      this.sprintMode === 'toggle'
        ? this.sprintToggleActive
        : this.isKeyboardActionHeld('sprint') || Boolean(gpHeld?.sprint);

    const l2Held = Boolean(this.prevGamepadButtons[6]);
    const r2Held = Boolean(this.prevGamepadButtons[7]);
    this.prevGomuFirePad = r2Held;
    const gomuLeftArmHeld = this.gomuOnFootArms && (this.rightMouseHeld || l2Held);
    const gomuRightArmHeld =
      this.gomuOnFootArms && (r2Held || this.held.has('KeyV') || this.leftMouseHeld);
    const gomuLeftArmJustPressed = gomuLeftArmHeld && !this.prevGomuLeftArmHeld;
    const gomuLeftArmJustReleased = !gomuLeftArmHeld && this.prevGomuLeftArmHeld;
    const gomuRightArmJustPressed = gomuRightArmHeld && !this.prevGomuRightArmHeld;
    const gomuRightArmJustReleased = !gomuRightArmHeld && this.prevGomuRightArmHeld;
    this.prevGomuLeftArmHeld = gomuLeftArmHeld;
    this.prevGomuRightArmHeld = gomuRightArmHeld;
    const gomuAimHeld = false;
    const gomuFireHeld = false;
    const gomuFireJustPressed = false;
    const gomuFireJustReleased = false;
    this.prevGomuFireHeld = false;
    this.leftMouseJustPressed = false;
    this.leftMouseJustReleased = false;
    const jumpHeld = this.isKeyboardActionHeld('jump') || Boolean(gpHeld?.jump);
    const jumpJustReleased = this.prevJumpHeld && !jumpHeld;
    this.prevJumpHeld = jumpHeld;

    const snap: InputSnapshot = {
      moveX: mx,
      moveZ: mz,
      sprint: sprintActive,
      jumpJustPressed: this.isKeyboardActionJustPressed('jump') || Boolean(gpJust?.jump),
      jumpHeld,
      jumpJustReleased,
      interactJustPressed:
        this.isKeyboardActionJustPressed('interact') ||
        this.isKeyboardActionJustPressed('ultimateInteract') ||
        Boolean(gpJust?.interact),
      ultimateJustPressed:
        this.isKeyboardActionJustPressed('ultimateInteract') || Boolean(gpJust?.ultimateInteract),
      combatJustPressed: this.justPressed.has('KeyB'),
      dodgeJustPressed: this.isKeyboardActionJustPressed('dodge') || Boolean(gpJust?.dodge),
      attackJustPressed: this.isKeyboardActionJustPressed('attack') || Boolean(gpJust?.attack),
      heavyJustPressed: this.isKeyboardActionJustPressed('heavy') || Boolean(gpJust?.heavy),
      blockHeld: this.isKeyboardActionHeld('block') || Boolean(gpHeld?.block),
      blockJustPressed: this.isKeyboardActionJustPressed('block') || Boolean(gpJust?.block),
      power1JustPressed: this.isKeyboardActionJustPressed('power1') || Boolean(gpJust?.power1),
      power2JustPressed:
        !this.gomuOnFootArms &&
        (this.isKeyboardActionJustPressed('power2') || Boolean(gpJust?.power2)),
      teamComboJustPressed:
        this.isKeyboardActionJustPressed('teamCombo') || Boolean(gpJust?.teamCombo),
      power1Held: this.isKeyboardActionHeld('power1') || Boolean(gpHeld?.power1),
      power2Held: this.isKeyboardActionHeld('power2') || Boolean(gpHeld?.power2),
      teamComboHeld: this.isKeyboardActionHeld('teamCombo') || Boolean(gpHeld?.teamCombo),
      aimToggleJustPressed:
        this.isKeyboardActionJustPressed('aimToggle') || Boolean(gpJust?.aimToggle),
      gamepadAimToggleJustPressed: Boolean(gpJust?.aimToggle),
      pauseJustPressed: Boolean(gpJust?.pause),
      menuMapJustPressed: Boolean(
        (gpEval as unknown as { menuMapJustPressed?: boolean } | null)?.menuMapJustPressed,
      ),
      targetCyclePrevJustPressed:
        this.isKeyboardActionJustPressed('targetPrev') || Boolean(gpJust?.targetPrev),
      targetCycleNextJustPressed:
        !this.gomuOnFootArms &&
        (this.isKeyboardActionJustPressed('targetNext') || Boolean(gpJust?.targetNext)),
      swapCrewIndexJustPressed,
      orbitDeltaX: this.orbitDeltaX,
      orbitDeltaY: this.orbitDeltaY,
      cameraRotateX,
      bracketRotateX,
      zoomDelta: this.zoomDelta,
      pointerNdcX: this.pointerNdcX,
      pointerNdcY: this.pointerNdcY,
      pointerOverCanvas: this.pointerOverCanvas,
      gearCycleJustPressed:
        this.justPressed.has('KeyG') && !(this.held.has('ShiftLeft') || this.held.has('ShiftRight')),
      gearResetJustPressed:
        this.justPressed.has('KeyG') && (this.held.has('ShiftLeft') || this.held.has('ShiftRight')),
      gomuGrappleHeld: !this.gomuOnFootArms && r2Held,
      gomuGrappleJustPressed: false,
      gomuAimHeld,
      gomuFireHeld,
      gomuFireJustPressed,
      gomuFireJustReleased,
      gomuLeftArmHeld,
      gomuLeftArmJustPressed,
      gomuLeftArmJustReleased,
      gomuRightArmHeld,
      gomuRightArmJustPressed,
      gomuRightArmJustReleased,
      lookStickX,
      lookStickY,
      sailUpJustPressed: this.isKeyboardActionJustPressed('sailUp') || Boolean(gpJust?.sailUp),
      sailDownJustPressed:
        this.isKeyboardActionJustPressed('sailDown') || Boolean(gpJust?.sailDown),
      navalAimHeld:
        this.rightMouseHeld || this.isKeyboardActionHeld('navalAim') || Boolean(gpHeld?.navalAim),
      navalFireJustPressed:
        this.canvasPrimaryClickPending ||
        this.isKeyboardActionJustPressed('navalFire') ||
        Boolean(gpJust?.navalFire),
      mortarToggleJustPressed:
        this.isKeyboardActionJustPressed('navalMortar') || Boolean(gpJust?.navalMortar),
      swivelJustPressed:
        this.isKeyboardActionJustPressed('navalSwivel') || Boolean(gpJust?.navalSwivel),
      cycleNavalWeaponJustPressed:
        this.isKeyboardActionJustPressed('navalCycleAmmo') || Boolean(gpJust?.navalCycleAmmo),
      spyglassToggleJustPressed:
        this.isKeyboardActionJustPressed('navalSpyglass') || Boolean(gpJust?.navalSpyglass),
    };

    this.justPressed.clear();
    this.canvasPrimaryClickPending = false;
    this.orbitDeltaX = 0;
    this.orbitDeltaY = 0;
    this.zoomDelta = 0;
    return snap;
  }
}

export const inputController = new InputController();
