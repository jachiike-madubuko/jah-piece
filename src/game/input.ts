/**
 * Unified keyboard, mouse, touch, and Gamepad input manager.
 * Separates continuous `held` intents from single-frame `justPressed` edges
 * and clears all held keys on window blur/visibilitychange.
 */

export interface InputSnapshot {
  moveX: number; // -1..1
  moveZ: number; // -1..1 (forward = -1 or +1 normalized)
  sprint: boolean;
  jumpJustPressed: boolean;
  jumpHeld: boolean;
  interactJustPressed: boolean;
  combatJustPressed: boolean;
  dodgeJustPressed: boolean;
  attackJustPressed: boolean; // J: Weapon Strike
  power1JustPressed: boolean; // K: Power Slot 1
  power2JustPressed: boolean; // L: Power Slot 2
  teamComboJustPressed: boolean; // I: Coordinated Team Combo
  power1Held: boolean; // K held: preview K strike geometry
  power2Held: boolean; // L held: preview L strike geometry
  teamComboHeld: boolean; // I held: preview I strike geometry
  aimToggleJustPressed: boolean; // R (on-foot fight): toggle Free Aim / Target Lock
  targetCyclePrevJustPressed: boolean; // Q (Target Lock fight): cycle previous target
  targetCycleNextJustPressed: boolean; // E (Target Lock fight): cycle next target
  swapCrewIndexJustPressed: number | null; // 1-4: Instant Crew Swap
  orbitDeltaX: number;
  orbitDeltaY: number;
  cameraRotateX: number; // -1 (Q or [) to +1 (E or ])
  bracketRotateX: number; // -1 ([) to +1 (]) always available even when Q/E cycle lock targets
  zoomDelta: number;
  pointerNdcX: number;
  pointerNdcY: number;
  pointerOverCanvas: boolean;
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

class InputController {
  private held = new Set<string>();
  private justPressed = new Set<string>();
  /** Keys physically held at transition flush time; ignored until released via keyup. */
  private suppressedUntilKeyUp = new Set<string>();
  private virtualMoveX = 0;
  private virtualMoveZ = 0;
  private pointerDragging = false;
  private pointerMovedDist = 0;
  private rightMouseHeld = false;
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
  }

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
    if (this.suppressedUntilKeyUp.has(code)) {
      return;
    }
    if (!this.held.has(code)) {
      this.justPressed.add(code);
    }
    this.held.add(code);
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
    } else if (e.button === 0 && this.pointerDragging && this.pointerMovedDist < 6) {
      this.canvasPrimaryClickPending = true;
    }
    this.pointerDragging = false;
  };

  /** Non-consuming held-key checks for live 3D melee floor preview wedge */
  public isPower1Held(): boolean {
    return this.held.has('KeyK');
  }
  public isPower2Held(): boolean {
    return this.held.has('KeyL');
  }
  public isTeamComboHeld(): boolean {
    return this.held.has('KeyI');
  }

  /** Poll combined keyboard + touch + standard Gamepad input and consume one-shot edges */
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

    let gpSprint = false;
    let gpJump = false;
    let gpDodge = false;
    let gpAttack = false;

    // Controller-friendly Gamepad API polling
    if (typeof navigator !== 'undefined' && navigator.getGamepads) {
      const pads = navigator.getGamepads();
      const pad = pads?.[0];
      if (pad) {
        const ax0 = Math.abs(pad.axes[0] ?? 0) > 0.18 ? pad.axes[0] : 0;
        const ax1 = Math.abs(pad.axes[1] ?? 0) > 0.18 ? pad.axes[1] : 0;
        const ax2 = Math.abs(pad.axes[2] ?? 0) > 0.2 ? pad.axes[2] : 0;
        mx += ax0;
        mz += ax1;
        this.orbitDeltaX += ax2 * 2.2 * dt;
        gpSprint = Boolean(pad.buttons[4]?.pressed || pad.buttons[7]?.pressed);
        gpJump = Boolean(pad.buttons[0]?.pressed);
        gpDodge = Boolean(pad.buttons[1]?.pressed);
        gpAttack = Boolean(pad.buttons[2]?.pressed);
      }
    }

    const len = Math.hypot(mx, mz);
    if (len > 1) {
      mx /= len;
      mz /= len;
    }

    let swapCrewIndexJustPressed: number | null = null;
    if (this.justPressed.has('Digit1')) swapCrewIndexJustPressed = 0;
    else if (this.justPressed.has('Digit2')) swapCrewIndexJustPressed = 1;
    else if (this.justPressed.has('Digit3')) swapCrewIndexJustPressed = 2;
    else if (this.justPressed.has('Digit4')) swapCrewIndexJustPressed = 3;

    const snap: InputSnapshot = {
      moveX: mx,
      moveZ: mz,
      sprint: this.held.has('ShiftLeft') || this.held.has('ShiftRight') || gpSprint,
      jumpJustPressed: this.justPressed.has('Space') || gpJump,
      jumpHeld: this.held.has('Space') || gpJump,
      interactJustPressed: this.justPressed.has('KeyF'),
      combatJustPressed: this.justPressed.has('KeyB'),
      dodgeJustPressed:
        this.justPressed.has('KeyU') || this.justPressed.has('ControlLeft') || gpDodge,
      attackJustPressed: this.justPressed.has('KeyJ') || gpAttack,
      power1JustPressed: this.justPressed.has('KeyK'),
      power2JustPressed: this.justPressed.has('KeyL'),
      teamComboJustPressed: this.justPressed.has('KeyI'),
      power1Held: this.held.has('KeyK'),
      power2Held: this.held.has('KeyL'),
      teamComboHeld: this.held.has('KeyI'),
      aimToggleJustPressed: this.justPressed.has('KeyR'),
      targetCyclePrevJustPressed: this.justPressed.has('KeyQ'),
      targetCycleNextJustPressed: this.justPressed.has('KeyE'),
      swapCrewIndexJustPressed,
      orbitDeltaX: this.orbitDeltaX,
      orbitDeltaY: this.orbitDeltaY,
      cameraRotateX,
      bracketRotateX,
      zoomDelta: this.zoomDelta,
      pointerNdcX: this.pointerNdcX,
      pointerNdcY: this.pointerNdcY,
      pointerOverCanvas: this.pointerOverCanvas,
      sailUpJustPressed: this.justPressed.has('KeyW') || this.justPressed.has('ArrowUp'),
      sailDownJustPressed: this.justPressed.has('KeyS') || this.justPressed.has('ArrowDown'),
      navalAimHeld: this.rightMouseHeld || this.held.has('KeyR'),
      navalFireJustPressed: this.canvasPrimaryClickPending || this.justPressed.has('KeyJ') || gpAttack,
      mortarToggleJustPressed: this.justPressed.has('KeyM'),
      swivelJustPressed: this.justPressed.has('ShiftLeft') || this.justPressed.has('ShiftRight'),
      cycleNavalWeaponJustPressed: this.justPressed.has('KeyK'),
      spyglassToggleJustPressed: this.justPressed.has('KeyT'),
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
