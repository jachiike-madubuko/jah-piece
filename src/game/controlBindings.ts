/**
 * Data-driven Keyboard & PS5 DualSense Control Mapping System.
 *
 * Pure TypeScript module (zero React / Three.js / Zustand imports) designed so:
 *  - Every gameplay verb binds to a named ControlActionId instead of hardcoded keys/buttons
 *  - New mechanics can be added as a single entry in CONTROL_ACTION_DEFS
 *  - Players can test PS5 DualSense presets, rebind buttons/chords on the fly,
 *    adjust stick deadzone / camera sensitivity, and export/import layouts as JSON
 *  - Standard W3C Gamepad API indices (0–17) map cleanly to PlayStation DualSense glyphs
 */

export type ControlCategory = 'combat' | 'movement' | 'naval';

export type ControlContext = 'on-foot' | 'naval' | 'global';

export type ControlActionId =
  // Combat
  | 'attack'
  | 'heavy'
  | 'power1'
  | 'power2'
  | 'teamCombo'
  | 'dodge'
  | 'block'
  | 'ultimateInteract'
  | 'interact'
  | 'aimToggle'
  | 'targetPrev'
  | 'targetNext'
  // Movement & Crew
  | 'jump'
  | 'sprint'
  | 'crewSlot1'
  | 'crewSlot2'
  | 'crewSlot3'
  | 'crewSlot4'
  | 'pause'
  // Naval / Sailing
  | 'sailUp'
  | 'sailDown'
  | 'navalAim'
  | 'navalFire'
  | 'navalSwivel'
  | 'navalCycleAmmo'
  | 'navalMortar'
  | 'navalSpyglass';

/** Standard W3C Gamepad button indices with PS5 DualSense names */
export type GamepadButtonIndex =
  | 0
  | 1
  | 2
  | 3
  | 4
  | 5
  | 6
  | 7
  | 8
  | 9
  | 10
  | 11
  | 12
  | 13
  | 14
  | 15
  | 16
  | 17;

export interface GamepadBinding {
  button: GamepadButtonIndex;
  /** Optional modifier button held while pressing `button` (e.g. L1 + Triangle). */
  modifier?: GamepadButtonIndex | null;
  /** Optional second modifier for three-button chords (e.g. L1 + R1 + Triangle). */
  modifier2?: GamepadButtonIndex | null;
}

export interface ActionBindingEntry {
  /** Primary keyboard KeyboardEvent.code (e.g. 'KeyJ', 'Space') */
  keyboard: string;
  /** Optional fallback keyboard codes (e.g. ControlLeft for dodge, ArrowUp for sailUp) */
  keyboardAlt?: string[];
  /** PS5 DualSense button or chord binding (null = unbound) */
  gamepad: GamepadBinding | null;
}

export type ControlPresetId =
  | 'ps5_action_brawler'
  | 'ps5_souls_tactical'
  | 'ps5_face_chord'
  | 'custom';

export type InputPromptMode = 'auto' | 'ps5' | 'keyboard';

export interface ControlSettings {
  presetId: ControlPresetId;
  promptMode: InputPromptMode;
  stickDeadzone: number; // 0.08 .. 0.35
  cameraSensitivity: number; // 0.5 .. 2.5
  invertLookY: boolean;
  bindings: Record<ControlActionId, ActionBindingEntry>;
}

export interface ControlActionDef {
  id: ControlActionId;
  label: string;
  description: string;
  category: ControlCategory;
  context: ControlContext;
  /** True when the action also behaves as continuous hold (sprint, jump/glide, naval aim) */
  supportsHold?: boolean;
}

export const CONTROLS_STORAGE_KEY = 'jahpiece_controls_v2';

export const DUALSENSE_BUTTON_META: Record<
  GamepadButtonIndex,
  { name: string; glyph: string; short: string; colorClass: string }
> = {
  0: { name: 'Cross', glyph: '✕', short: '✕', colorClass: 'text-[#7dd3fc]' },
  1: { name: 'Circle', glyph: '○', short: '○', colorClass: 'text-[#fda4af]' },
  2: { name: 'Square', glyph: '□', short: '□', colorClass: 'text-[#f0abfc]' },
  3: { name: 'Triangle', glyph: '△', short: '△', colorClass: 'text-[#6ee7b7]' },
  4: { name: 'L1', glyph: 'L1', short: 'L1', colorClass: 'text-[#e2e8f0]' },
  5: { name: 'R1', glyph: 'R1', short: 'R1', colorClass: 'text-[#e2e8f0]' },
  6: { name: 'L2', glyph: 'L2', short: 'L2', colorClass: 'text-[#fde68a]' },
  7: { name: 'R2', glyph: 'R2', short: 'R2', colorClass: 'text-[#fde68a]' },
  8: { name: 'Create', glyph: 'Create', short: 'CRT', colorClass: 'text-[#cbd5e1]' },
  9: { name: 'Options', glyph: 'Options', short: 'OPT', colorClass: 'text-[#cbd5e1]' },
  10: { name: 'L3', glyph: 'L3', short: 'L3', colorClass: 'text-[#cbd5e1]' },
  11: { name: 'R3', glyph: 'R3', short: 'R3', colorClass: 'text-[#cbd5e1]' },
  12: { name: 'D-Pad Up', glyph: 'D↑', short: 'D↑', colorClass: 'text-[#f8fafc]' },
  13: { name: 'D-Pad Down', glyph: 'D↓', short: 'D↓', colorClass: 'text-[#f8fafc]' },
  14: { name: 'D-Pad Left', glyph: 'D←', short: 'D←', colorClass: 'text-[#f8fafc]' },
  15: { name: 'D-Pad Right', glyph: 'D→', short: 'D→', colorClass: 'text-[#f8fafc]' },
  16: { name: 'PS', glyph: 'PS', short: 'PS', colorClass: 'text-[#93c5fd]' },
  17: { name: 'Touchpad', glyph: 'Pad', short: 'PAD', colorClass: 'text-[#cbd5e1]' },
};

/** Ordered registry of every rebindable action. Add future mechanics right here. */
export const CONTROL_ACTION_DEFS: ControlActionDef[] = [
  // Combat
  {
    id: 'attack',
    label: 'Weapon Strike',
    description: 'Primary melee or ranged weapon attack',
    category: 'combat',
    context: 'on-foot',
  },
  {
    id: 'heavy',
    label: 'Heavy Attack',
    description: 'Grounded heavy strike',
    category: 'combat',
    context: 'on-foot',
  },
  {
    id: 'power1',
    label: 'Power Slot 1',
    description: 'First signature skill (hold to preview range)',
    category: 'combat',
    context: 'on-foot',
    supportsHold: true,
  },
  {
    id: 'power2',
    label: 'Power Slot 2',
    description: 'Second signature skill (hold to preview range)',
    category: 'combat',
    context: 'on-foot',
    supportsHold: true,
  },
  {
    id: 'teamCombo',
    label: 'Team Combo Burst',
    description: 'Coordinated squad burst ability (hold to preview)',
    category: 'combat',
    context: 'on-foot',
    supportsHold: true,
  },
  {
    id: 'dodge',
    label: 'Dodge / Air Dash',
    description: 'Evade with i-frames on ground or dash mid-air in boss arenas',
    category: 'combat',
    context: 'on-foot',
  },
  {
    id: 'block',
    label: 'Block',
    description: 'Hold to block. A timed press can perfect-parry.',
    category: 'combat',
    context: 'on-foot',
    supportsHold: true,
  },
  {
    id: 'ultimateInteract',
    label: 'Boss Ultimate',
    description: 'Fire Boss Ultimate at 100% meter',
    category: 'combat',
    context: 'on-foot',
  },
  {
    id: 'interact',
    label: 'Interact',
    description: 'Interact with world prompts, crates, crew, and the ship',
    category: 'combat',
    context: 'on-foot',
  },
  {
    id: 'aimToggle',
    label: 'Target Lock / Free Aim',
    description: 'Toggle enemy lock-on or snap back to boss',
    category: 'combat',
    context: 'on-foot',
  },
  {
    id: 'targetPrev',
    label: 'Previous Lock Target',
    description: 'Cycle to previous enemy while Target Lock is active',
    category: 'combat',
    context: 'on-foot',
  },
  {
    id: 'targetNext',
    label: 'Next Lock Target',
    description: 'Cycle to next enemy while Target Lock is active',
    category: 'combat',
    context: 'on-foot',
  },

  // Movement & Crew
  {
    id: 'jump',
    label: 'Jump / Glide / Brace',
    description: 'Jump, double-jump in boss arenas, glide mid-air, or brace ship hull',
    category: 'movement',
    context: 'global',
    supportsHold: true,
  },
  {
    id: 'sprint',
    label: 'Sprint',
    description: 'Hold to run faster on foot',
    category: 'movement',
    context: 'on-foot',
    supportsHold: true,
  },
  {
    id: 'crewSlot1',
    label: 'Swap Crew Slot 1',
    description: 'Instant swap to active squad member 1',
    category: 'movement',
    context: 'on-foot',
  },
  {
    id: 'crewSlot2',
    label: 'Swap Crew Slot 2',
    description: 'Instant swap to active squad member 2',
    category: 'movement',
    context: 'on-foot',
  },
  {
    id: 'crewSlot3',
    label: 'Swap Crew Slot 3',
    description: 'Instant swap to active squad member 3',
    category: 'movement',
    context: 'on-foot',
  },
  {
    id: 'crewSlot4',
    label: 'Swap Crew Slot 4',
    description: 'Instant swap to active squad member 4',
    category: 'movement',
    context: 'on-foot',
  },
  {
    id: 'pause',
    label: 'Pause / Controls',
    description: 'Open or close the Pause menu',
    category: 'movement',
    context: 'global',
  },

  // Naval / Sailing
  {
    id: 'sailUp',
    label: 'Raise Sails',
    description: 'Increase sail gear speed while sailing',
    category: 'naval',
    context: 'naval',
  },
  {
    id: 'sailDown',
    label: 'Drop Sails',
    description: 'Reduce sail gear speed or anchor',
    category: 'naval',
    context: 'naval',
  },
  {
    id: 'navalAim',
    label: 'Broadside Aim',
    description: 'Hold to project cannon firing arcs',
    category: 'naval',
    context: 'naval',
    supportsHold: true,
  },
  {
    id: 'navalFire',
    label: 'Fire Broadside',
    description: 'Fire main cannons, chain-shot, or mortar salvo',
    category: 'naval',
    context: 'naval',
  },
  {
    id: 'navalSwivel',
    label: 'Swivel Weak-Point',
    description: 'Precision swivel shot at exposed enemy powder kegs',
    category: 'naval',
    context: 'naval',
  },
  {
    id: 'navalCycleAmmo',
    label: 'Cycle Naval Ammo',
    description: 'Switch between Round Shot, Heavy Shot, and Chain Shot',
    category: 'naval',
    context: 'naval',
  },
  {
    id: 'navalMortar',
    label: 'Mortar Aim Mode',
    description: 'Toggle long-range overhead mortar targeting',
    category: 'naval',
    context: 'naval',
  },
  {
    id: 'navalSpyglass',
    label: 'Spyglass Zoom',
    description: 'Toggle tactical spyglass scouting view',
    category: 'naval',
    context: 'naval',
  },
];

const BASE_KEYBOARD_BINDINGS: Record<ControlActionId, { keyboard: string; keyboardAlt?: string[] }> = {
  attack: { keyboard: 'KeyJ' },
  heavy: { keyboard: 'KeyH' },
  power1: { keyboard: 'KeyK' },
  power2: { keyboard: 'KeyL' },
  teamCombo: { keyboard: 'KeyI' },
  dodge: { keyboard: 'KeyU', keyboardAlt: ['ControlLeft'] },
  block: { keyboard: 'KeyC' },
  ultimateInteract: { keyboard: 'KeyF' },
  interact: { keyboard: 'KeyF' },
  aimToggle: { keyboard: 'KeyR' },
  targetPrev: { keyboard: 'KeyQ' },
  targetNext: { keyboard: 'KeyE' },
  jump: { keyboard: 'Space' },
  sprint: { keyboard: 'ShiftLeft', keyboardAlt: ['ShiftRight'] },
  crewSlot1: { keyboard: 'Digit1' },
  crewSlot2: { keyboard: 'Digit2' },
  crewSlot3: { keyboard: 'Digit3' },
  crewSlot4: { keyboard: 'Digit4' },
  pause: { keyboard: 'Escape' },
  sailUp: { keyboard: 'KeyW', keyboardAlt: ['ArrowUp'] },
  sailDown: { keyboard: 'KeyS', keyboardAlt: ['ArrowDown'] },
  navalAim: { keyboard: 'KeyR' },
  navalFire: { keyboard: 'KeyJ' },
  navalSwivel: { keyboard: 'ShiftLeft', keyboardAlt: ['ShiftRight'] },
  navalCycleAmmo: { keyboard: 'KeyK' },
  navalMortar: { keyboard: 'KeyM' },
  navalSpyglass: { keyboard: 'KeyT' },
};

function makeBindings(
  gpMap: Record<ControlActionId, GamepadBinding | null>,
): Record<ControlActionId, ActionBindingEntry> {
  const out = {} as Record<ControlActionId, ActionBindingEntry>;
  for (const def of CONTROL_ACTION_DEFS) {
    const kb = BASE_KEYBOARD_BINDINGS[def.id];
    out[def.id] = {
      keyboard: kb.keyboard,
      keyboardAlt: kb.keyboardAlt ? [...kb.keyboardAlt] : undefined,
      gamepad: gpMap[def.id] ? { ...gpMap[def.id]! } : null,
    };
  }
  return out;
}

export interface ControlPresetSpec {
  id: Exclude<ControlPresetId, 'custom'>;
  name: string;
  summary: string;
  bindings: Record<ControlActionId, ActionBindingEntry>;
}

export const CONTROL_PRESETS: Record<Exclude<ControlPresetId, 'custom'>, ControlPresetSpec> = {
  ps5_action_brawler: {
    id: 'ps5_action_brawler',
    name: 'PS5 Action-Brawler',
    summary: '□ Light · △ Heavy · ○ Dodge · L1 Block · R1/R2 Skills · L1+R1+△ Ultimate · Pad Interact · ✕ Jump',
    bindings: makeBindings({
      attack: { button: 2 }, // Square
      heavy: { button: 3 }, // Triangle
      power1: { button: 5 }, // R1
      power2: { button: 7 }, // R2
      teamCombo: { button: 5, modifier: 4 }, // L1 + R1
      dodge: { button: 1 }, // Circle
      block: { button: 4 }, // L1
      ultimateInteract: { button: 3, modifier: 4, modifier2: 5 }, // L1 + R1 + Triangle
      interact: { button: 17 }, // Touchpad
      aimToggle: { button: 11 }, // R3
      targetPrev: { button: 14, modifier: 4 }, // L1 + D-Left
      targetNext: { button: 6 }, // L2
      jump: { button: 0 }, // Cross
      sprint: { button: 10 }, // L3
      crewSlot1: { button: 12 }, // D-Up
      crewSlot2: { button: 15 }, // D-Right
      crewSlot3: { button: 13 }, // D-Down
      crewSlot4: { button: 14 }, // D-Left
      pause: { button: 9 }, // Options
      sailUp: { button: 12 }, // D-Up
      sailDown: { button: 13 }, // D-Down
      navalAim: { button: 6 }, // L2
      navalFire: { button: 7 }, // R2
      navalSwivel: { button: 5 }, // R1
      navalCycleAmmo: { button: 3 }, // Triangle
      navalMortar: { button: 2 }, // Square
      navalSpyglass: { button: 1 }, // Circle
    }),
  },

  ps5_souls_tactical: {
    id: 'ps5_souls_tactical',
    name: 'PS5 Souls-Like',
    summary: 'R1 Attack · R2/L2 Powers · ○ Dodge · L1 Sprint · □ Ultimate/Interact · R3 Lock',
    bindings: makeBindings({
      attack: { button: 5 }, // R1
      heavy: null,
      power1: { button: 7 }, // R2
      power2: { button: 6 }, // L2
      teamCombo: { button: 7, modifier: 4 }, // L1 + R2
      dodge: { button: 1 }, // Circle
      block: null,
      ultimateInteract: { button: 2 }, // Square
      interact: { button: 17 }, // Touchpad
      aimToggle: { button: 11 }, // R3
      targetPrev: { button: 3, modifier: 4 }, // L1 + Triangle
      targetNext: { button: 3 }, // Triangle
      jump: { button: 0 }, // Cross
      sprint: { button: 4 }, // L1
      crewSlot1: { button: 12 }, // D-Up
      crewSlot2: { button: 15 }, // D-Right
      crewSlot3: { button: 13 }, // D-Down
      crewSlot4: { button: 14 }, // D-Left
      pause: { button: 9 }, // Options
      sailUp: { button: 12 }, // D-Up
      sailDown: { button: 13 }, // D-Down
      navalAim: { button: 6 }, // L2
      navalFire: { button: 7 }, // R2
      navalSwivel: { button: 5 }, // R1
      navalCycleAmmo: { button: 3 }, // Triangle
      navalMortar: { button: 2 }, // Square
      navalSpyglass: { button: 1 }, // Circle
    }),
  },

  ps5_face_chord: {
    id: 'ps5_face_chord',
    name: 'PS5 Face + L1 Chords',
    summary: '□ Attack · △ Power 1 · L1+□ Power 2 · L1+△ Combo · R1 Ultimate · R2 Sprint',
    bindings: makeBindings({
      attack: { button: 2 }, // Square
      heavy: null,
      power1: { button: 3 }, // Triangle
      power2: { button: 2, modifier: 4 }, // L1 + Square
      teamCombo: { button: 3, modifier: 4 }, // L1 + Triangle
      dodge: { button: 1 }, // Circle
      block: null,
      ultimateInteract: { button: 5 }, // R1
      interact: { button: 17 }, // Touchpad
      aimToggle: { button: 11 }, // R3
      targetPrev: { button: 8 }, // Create
      targetNext: { button: 6 }, // L2
      jump: { button: 0 }, // Cross
      sprint: { button: 7 }, // R2
      crewSlot1: { button: 12 }, // D-Up
      crewSlot2: { button: 15 }, // D-Right
      crewSlot3: { button: 13 }, // D-Down
      crewSlot4: { button: 14 }, // D-Left
      pause: { button: 9 }, // Options
      sailUp: { button: 12 }, // D-Up
      sailDown: { button: 13 }, // D-Down
      navalAim: { button: 6 }, // L2
      navalFire: { button: 7 }, // R2
      navalSwivel: { button: 5 }, // R1
      navalCycleAmmo: { button: 3 }, // Triangle
      navalMortar: { button: 2 }, // Square
      navalSpyglass: { button: 1 }, // Circle
    }),
  },
};

export function createDefaultControlSettings(
  presetId: Exclude<ControlPresetId, 'custom'> = 'ps5_action_brawler',
): ControlSettings {
  const preset = CONTROL_PRESETS[presetId] ?? CONTROL_PRESETS.ps5_action_brawler;
  const cloned = {} as Record<ControlActionId, ActionBindingEntry>;
  for (const def of CONTROL_ACTION_DEFS) {
    const src = preset.bindings[def.id];
    cloned[def.id] = {
      keyboard: src.keyboard,
      keyboardAlt: src.keyboardAlt ? [...src.keyboardAlt] : undefined,
      gamepad: src.gamepad ? { ...src.gamepad } : null,
    };
  }
  return {
    presetId: preset.id,
    promptMode: 'auto',
    stickDeadzone: 0.16,
    cameraSensitivity: 1.0,
    invertLookY: false,
    bindings: cloned,
  };
}

export function applyControlPreset(
  current: ControlSettings,
  presetId: Exclude<ControlPresetId, 'custom'>,
): ControlSettings {
  const fresh = createDefaultControlSettings(presetId);
  return {
    ...fresh,
    promptMode: current.promptMode,
    stickDeadzone: current.stickDeadzone,
    cameraSensitivity: current.cameraSensitivity,
    invertLookY: current.invertLookY,
  };
}

function gamepadModifierList(binding: GamepadBinding): GamepadButtonIndex[] {
  const mods: GamepadButtonIndex[] = [];
  if (binding.modifier !== undefined && binding.modifier !== null) mods.push(binding.modifier);
  if (
    binding.modifier2 !== undefined &&
    binding.modifier2 !== null &&
    binding.modifier2 !== binding.modifier &&
    binding.modifier2 !== binding.button
  ) {
    mods.push(binding.modifier2);
  }
  return mods;
}

export function formatGamepadBinding(binding: GamepadBinding | null, compact = false): string {
  if (!binding) return 'Unbound';
  const primary = DUALSENSE_BUTTON_META[binding.button];
  const btnText = compact ? primary?.short ?? `B${binding.button}` : primary?.glyph ?? `B${binding.button}`;
  const mods = gamepadModifierList(binding);
  if (mods.length === 0) return btnText;
  const modText = mods
    .map((idx) => {
      const mod = DUALSENSE_BUTTON_META[idx];
      return compact ? mod?.short ?? `B${idx}` : mod?.glyph ?? `B${idx}`;
    })
    .join('+');
  return `${modText}+${btnText}`;
}

export function formatKeyboardCode(code: string): string {
  if (!code) return 'Unbound';
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  switch (code) {
    case 'Space':
      return 'Space';
    case 'ShiftLeft':
    case 'ShiftRight':
      return 'Shift';
    case 'ControlLeft':
    case 'ControlRight':
      return 'Ctrl';
    case 'Escape':
      return 'Esc';
    case 'ArrowUp':
      return '↑';
    case 'ArrowDown':
      return '↓';
    case 'ArrowLeft':
      return '←';
    case 'ArrowRight':
      return '→';
    case 'Tab':
      return 'Tab';
    default:
      return code;
  }
}

export function getActionPromptBadge(
  settings: ControlSettings,
  actionId: ControlActionId,
  activeDevice: 'keyboard' | 'gamepad',
): string {
  const useGamepad =
    settings.promptMode === 'ps5' || (settings.promptMode === 'auto' && activeDevice === 'gamepad');
  const entry = settings.bindings[actionId];
  if (!entry) return '';
  if (useGamepad) {
    return entry.gamepad ? formatGamepadBinding(entry.gamepad, true) : formatKeyboardCode(entry.keyboard);
  }
  return formatKeyboardCode(entry.keyboard);
}

export function gamepadBindingsEqual(
  a: GamepadBinding | null | undefined,
  b: GamepadBinding | null | undefined,
): boolean {
  if (!a && !b) return true;
  if (!a || !b) return false;
  return (
    a.button === b.button &&
    (a.modifier ?? null) === (b.modifier ?? null) &&
    (a.modifier2 ?? null) === (b.modifier2 ?? null)
  );
}

/**
 * Rebinds a PS5 DualSense button/chord on `actionId`.
 * Automatically clears conflicting identical bindings within the same context
 * (global conflicts with everything; on-foot & naval may safely share buttons).
 */
export function rebindGamepadAction(
  settings: ControlSettings,
  actionId: ControlActionId,
  newBinding: GamepadBinding | null,
): { settings: ControlSettings; clearedConflicts: ControlActionId[] } {
  const targetDef = CONTROL_ACTION_DEFS.find((d) => d.id === actionId);
  const targetCtx = targetDef?.context ?? 'global';
  const nextBindings = { ...settings.bindings };
  const clearedConflicts: ControlActionId[] = [];

  if (newBinding) {
    for (const def of CONTROL_ACTION_DEFS) {
      if (def.id === actionId) continue;
      const sameContext =
        def.context === targetCtx || def.context === 'global' || targetCtx === 'global';
      if (!sameContext) continue;
      if (gamepadBindingsEqual(nextBindings[def.id]?.gamepad, newBinding)) {
        nextBindings[def.id] = { ...nextBindings[def.id], gamepad: null };
        clearedConflicts.push(def.id);
      }
    }
  }

  nextBindings[actionId] = {
    ...nextBindings[actionId],
    gamepad: newBinding
      ? {
          button: newBinding.button,
          modifier: newBinding.modifier ?? null,
          modifier2: newBinding.modifier2 ?? null,
        }
      : null,
  };

  return {
    settings: {
      ...settings,
      presetId: 'custom',
      bindings: nextBindings,
    },
    clearedConflicts,
  };
}

/** Rebinds a keyboard key on `actionId`, clearing same-context duplicates cleanly. */
export function rebindKeyboardAction(
  settings: ControlSettings,
  actionId: ControlActionId,
  newCode: string,
): { settings: ControlSettings; clearedConflicts: ControlActionId[] } {
  const targetDef = CONTROL_ACTION_DEFS.find((d) => d.id === actionId);
  const targetCtx = targetDef?.context ?? 'global';
  const nextBindings = { ...settings.bindings };
  const clearedConflicts: ControlActionId[] = [];

  for (const def of CONTROL_ACTION_DEFS) {
    if (def.id === actionId) continue;
    const sameContext =
      def.context === targetCtx || def.context === 'global' || targetCtx === 'global';
    if (!sameContext) continue;
    if (nextBindings[def.id]?.keyboard === newCode) {
      clearedConflicts.push(def.id);
    }
  }

  nextBindings[actionId] = {
    ...nextBindings[actionId],
    keyboard: newCode,
    keyboardAlt: undefined,
  };

  return {
    settings: {
      ...settings,
      presetId: 'custom',
      bindings: nextBindings,
    },
    clearedConflicts,
  };
}

/**
 * Evaluates a single frame of raw gamepad button booleans against `settings`.
 *
 * Key guarantees:
 *  - True rising-edge (`justPressed`) detection: holding a button does NOT fire every frame.
 *  - Chord priority: if a chord (`modifier + button`) fires in a context, single-button
 *    bindings on that same `button` (within that context) are suppressed for that frame.
 */
export function evaluateGamepadFrame(params: {
  pressed: boolean[];
  prevPressed: boolean[];
  settings: ControlSettings;
}): {
  justPressed: Record<ControlActionId, boolean>;
  held: Record<ControlActionId, boolean>;
  anyActive: boolean;
} {
  const { pressed, prevPressed, settings } = params;
  const justPressed = {} as Record<ControlActionId, boolean>;
  const held = {} as Record<ControlActionId, boolean>;

  // Track buttons consumed by a chord so shorter chords and singles do not also fire.
  const chordConsumed = new Set<string>();
  const chordHeldConsumed = new Set<string>();

  const chordDefs = CONTROL_ACTION_DEFS.filter((def) => {
    const gp = settings.bindings[def.id]?.gamepad;
    return Boolean(gp && gamepadModifierList(gp).length > 0);
  }).sort((a, b) => {
    const aMods = gamepadModifierList(settings.bindings[a.id]!.gamepad!).length;
    const bMods = gamepadModifierList(settings.bindings[b.id]!.gamepad!).length;
    return bMods - aMods;
  });

  const chordButtons = (gp: GamepadBinding): GamepadButtonIndex[] => [
    gp.button,
    ...gamepadModifierList(gp),
  ];

  const markConsumed = (set: Set<string>, context: string, buttons: GamepadButtonIndex[]) => {
    for (const btn of buttons) {
      set.add(`${context}:${btn}`);
      set.add(`global:${btn}`);
    }
  };

  const isConsumed = (set: Set<string>, context: string, buttons: GamepadButtonIndex[]) =>
    buttons.some(
      (btn) => set.has(`${context}:${btn}`) || (context === 'global' && set.has(`global:${btn}`)),
    );

  // Pass 1: longer chords first so L1+R1+Triangle wins over L1+R1 and Triangle.
  for (const def of chordDefs) {
    const gp = settings.bindings[def.id]!.gamepad!;
    const mods = gamepadModifierList(gp);
    const buttons = chordButtons(gp);
    const isDown = Boolean(pressed[gp.button]) && mods.every((mod) => Boolean(pressed[mod]));
    const wasComboDown =
      Boolean(prevPressed[gp.button]) && mods.every((mod) => Boolean(prevPressed[mod]));
    const blockedByLonger = isConsumed(chordHeldConsumed, def.context, buttons);
    const isEdge = isDown && !wasComboDown && !blockedByLonger;
    held[def.id] = isDown && !blockedByLonger;
    justPressed[def.id] = isEdge;
    if (held[def.id]) {
      markConsumed(chordHeldConsumed, def.context, buttons);
    }
    if (isEdge) {
      markConsumed(chordConsumed, def.context, buttons);
    }
  }

  // Pass 2: evaluate single-button bindings (skipping if consumed by a chord in same context)
  for (const def of CONTROL_ACTION_DEFS) {
    const gp = settings.bindings[def.id]?.gamepad;
    if (gp && gamepadModifierList(gp).length > 0) continue;
    if (!gp) {
      held[def.id] = false;
      justPressed[def.id] = false;
      continue;
    }
    const btnDown = Boolean(pressed[gp.button]);
    const wasDown = Boolean(prevPressed[gp.button]);
    const suppressedHeld =
      chordHeldConsumed.has(`${def.context}:${gp.button}`) ||
      (def.context === 'global' && chordHeldConsumed.has(`global:${gp.button}`));
    const suppressedEdge =
      chordConsumed.has(`${def.context}:${gp.button}`) ||
      (def.context === 'global' && chordConsumed.has(`global:${gp.button}`));
    held[def.id] = btnDown && !suppressedHeld;
    justPressed[def.id] = btnDown && !wasDown && !suppressedEdge;
  }

  const anyActive = pressed.some(Boolean);
  return { justPressed, held, anyActive };
}

/**
 * Pure helper to detect a new button press (with optional held modifier chord)
 * when the player is rebinding a control in the live Controls modal.
 */
export function captureGamepadRebindInput(
  pressed: boolean[],
  prevPressed: boolean[],
): GamepadBinding | null {
  // Find the first newly pressed button index (0..17)
  let newlyPressed: GamepadButtonIndex | null = null;
  for (let i = 0; i < Math.min(18, pressed.length); i++) {
    if (pressed[i] && !prevPressed[i]) {
      newlyPressed = i as GamepadButtonIndex;
      break;
    }
  }
  if (newlyPressed === null) return null;

  // Check if a shoulder/trigger modifier (L1=4, R1=5, L2=6, R2=7) was ALREADY held before this press
  const modifierCandidates: GamepadButtonIndex[] = [4, 6, 5, 7];
  const heldModifiers: GamepadButtonIndex[] = [];
  for (const modIdx of modifierCandidates) {
    if (modIdx !== newlyPressed && pressed[modIdx] && prevPressed[modIdx]) {
      heldModifiers.push(modIdx);
    }
  }

  return {
    button: newlyPressed,
    modifier: heldModifiers[0] ?? null,
    ...(heldModifiers[1] !== undefined ? { modifier2: heldModifiers[1] } : {}),
  };
}

export function sanitizeControlSettings(raw: unknown): ControlSettings {
  const base = createDefaultControlSettings('ps5_action_brawler');
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Record<string, unknown>;

  const presetId: ControlPresetId =
    obj.presetId === 'ps5_action_brawler' ||
    obj.presetId === 'ps5_souls_tactical' ||
    obj.presetId === 'ps5_face_chord' ||
    obj.presetId === 'custom'
      ? obj.presetId
      : base.presetId;

  const promptMode: InputPromptMode =
    obj.promptMode === 'auto' || obj.promptMode === 'ps5' || obj.promptMode === 'keyboard'
      ? obj.promptMode
      : base.promptMode;

  const stickDeadzone =
    typeof obj.stickDeadzone === 'number' && Number.isFinite(obj.stickDeadzone)
      ? Math.max(0.06, Math.min(0.4, Number(obj.stickDeadzone.toFixed(2))))
      : base.stickDeadzone;

  const cameraSensitivity =
    typeof obj.cameraSensitivity === 'number' && Number.isFinite(obj.cameraSensitivity)
      ? Math.max(0.4, Math.min(3.0, Number(obj.cameraSensitivity.toFixed(2))))
      : base.cameraSensitivity;

  const invertLookY = typeof obj.invertLookY === 'boolean' ? obj.invertLookY : base.invertLookY;

  const rawBindings =
    obj.bindings && typeof obj.bindings === 'object'
      ? (obj.bindings as Record<string, unknown>)
      : {};
  const bindings = { ...base.bindings };

  for (const def of CONTROL_ACTION_DEFS) {
    const entry = rawBindings[def.id];
    if (!entry || typeof entry !== 'object') continue;
    const eObj = entry as Record<string, unknown>;
    const keyboard =
      typeof eObj.keyboard === 'string' && eObj.keyboard.length > 0
        ? eObj.keyboard
        : bindings[def.id].keyboard;
    const keyboardAlt = Array.isArray(eObj.keyboardAlt)
      ? eObj.keyboardAlt.filter((k): k is string => typeof k === 'string')
      : bindings[def.id].keyboardAlt;

    let gamepad: GamepadBinding | null = bindings[def.id].gamepad;
    if (eObj.gamepad === null) {
      gamepad = null;
    } else if (eObj.gamepad && typeof eObj.gamepad === 'object') {
      const gObj = eObj.gamepad as Record<string, unknown>;
      if (
        typeof gObj.button === 'number' &&
        Number.isInteger(gObj.button) &&
        gObj.button >= 0 &&
        gObj.button <= 17
      ) {
        const mod =
          typeof gObj.modifier === 'number' &&
          Number.isInteger(gObj.modifier) &&
          gObj.modifier >= 0 &&
          gObj.modifier <= 17 &&
          gObj.modifier !== gObj.button
            ? (gObj.modifier as GamepadButtonIndex)
            : null;
        const mod2 =
          typeof gObj.modifier2 === 'number' &&
          Number.isInteger(gObj.modifier2) &&
          gObj.modifier2 >= 0 &&
          gObj.modifier2 <= 17 &&
          gObj.modifier2 !== gObj.button &&
          gObj.modifier2 !== mod
            ? (gObj.modifier2 as GamepadButtonIndex)
            : null;
        gamepad = { button: gObj.button as GamepadButtonIndex, modifier: mod, modifier2: mod2 };
      }
    }

    bindings[def.id] = { keyboard, keyboardAlt, gamepad };
  }

  const migrated = migrateLoneTriangleUltimate(presetId, bindings);

  return {
    presetId,
    promptMode,
    stickDeadzone,
    cameraSensitivity,
    invertLookY,
    bindings: migrated,
  };
}

function isLoneTriangle(binding: GamepadBinding | null | undefined): boolean {
  return Boolean(
    binding &&
      binding.button === 3 &&
      (binding.modifier ?? null) === null &&
      (binding.modifier2 ?? null) === null,
  );
}

/** Old Action-Brawler saves keep Ultimate on Triangle after heavy takes that button. */
function migrateLoneTriangleUltimate(
  presetId: ControlPresetId,
  bindings: Record<ControlActionId, ActionBindingEntry>,
): Record<ControlActionId, ActionBindingEntry> {
  if (presetId !== 'ps5_action_brawler' && presetId !== 'custom') return bindings;
  if (!isLoneTriangle(bindings.ultimateInteract.gamepad)) return bindings;
  const next = { ...bindings };
  next.ultimateInteract = {
    ...next.ultimateInteract,
    gamepad: { button: 3, modifier: 4, modifier2: 5 },
  };
  if (!next.heavy.gamepad) {
    next.heavy = { ...next.heavy, gamepad: { button: 3, modifier: null } };
  }
  if (!next.interact.gamepad || isLoneTriangle(next.interact.gamepad)) {
    next.interact = { ...next.interact, gamepad: { button: 17, modifier: null } };
  }
  return next;
}

export function loadControlSettings(): ControlSettings {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return createDefaultControlSettings('ps5_action_brawler');
    }
    const raw = window.localStorage.getItem(CONTROLS_STORAGE_KEY);
    if (!raw) return createDefaultControlSettings('ps5_action_brawler');
    return sanitizeControlSettings(JSON.parse(raw));
  } catch {
    return createDefaultControlSettings('ps5_action_brawler');
  }
}

export function saveControlSettings(settings: ControlSettings): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(CONTROLS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota or restricted-iframe errors
  }
}

export function exportControlSettingsJson(settings: ControlSettings): string {
  return JSON.stringify(settings, null, 2);
}

export function importControlSettingsJson(
  jsonText: string,
): { ok: true; settings: ControlSettings } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(jsonText);
    if (!parsed || typeof parsed !== 'object' || !('bindings' in parsed)) {
      return { ok: false, error: 'JSON must include a "bindings" object.' };
    }
    return { ok: true, settings: sanitizeControlSettings(parsed) };
  } catch {
    return { ok: false, error: 'Invalid JSON syntax.' };
  }
}

export function isDualSenseGamepadId(id: string): boolean {
  const lower = id.toLowerCase();
  if (lower.includes('xbox') || lower.includes('045e') || lower.includes('nintendo')) {
    return false;
  }
  return (
    lower.includes('dualsense') ||
    lower.includes('054c') ||
    lower.includes('0ce6') ||
    lower.includes('0df2') ||
    lower.includes('playstation') ||
    lower.startsWith('wireless controller')
  );
}
