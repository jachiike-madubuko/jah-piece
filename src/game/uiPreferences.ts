/**
 * Pure, persisted UI, HUD & Accessibility preferences and helpers
 * calibrated for MacBook 13"–16" screens + Keyboard / PS5 DualSense play.
 */

import {
  ControlActionId,
  ControlSettings,
  formatGamepadBinding,
  formatKeyboardCode,
} from './controlBindings';
import type { ItemData, WeaponData } from '../data/schema';

export type UiScaleOption = 0.9 | 1 | 1.15 | 1.25;
export type HudOpacityOption = 0.78 | 0.9 | 1;
export type HudDensityMode = 'full' | 'dynamic' | 'minimal';
export type CameraShakeScale = 0 | 0.5 | 1;
export type InputHoldToggleMode = 'hold' | 'toggle';

export interface UiAccessibilityPrefs {
  uiScale: UiScaleOption;
  hudOpacity: HudOpacityOption;
  hudDensity: HudDensityMode;
  cameraShakeScale: CameraShakeScale;
  reducedMotion: boolean;
  sprintMode: InputHoldToggleMode;
}

export const UI_PREFS_STORAGE_KEY = 'jah_piece_ui_accessibility_prefs_v1';

export const DEFAULT_UI_PREFS: UiAccessibilityPrefs = {
  uiScale: 1,
  hudOpacity: 1,
  hudDensity: 'dynamic',
  cameraShakeScale: 1,
  reducedMotion: false,
  sprintMode: 'hold',
};

const VALID_SCALES: UiScaleOption[] = [0.9, 1, 1.15, 1.25];
const VALID_OPACITIES: HudOpacityOption[] = [0.78, 0.9, 1];
const VALID_DENSITIES: HudDensityMode[] = ['full', 'dynamic', 'minimal'];
const VALID_SHAKES: CameraShakeScale[] = [0, 0.5, 1];

export function sanitizeUiPrefs(raw: Partial<UiAccessibilityPrefs> | null | undefined): UiAccessibilityPrefs {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_UI_PREFS };
  return {
    uiScale: VALID_SCALES.includes(raw.uiScale as UiScaleOption)
      ? (raw.uiScale as UiScaleOption)
      : DEFAULT_UI_PREFS.uiScale,
    hudOpacity: VALID_OPACITIES.includes(raw.hudOpacity as HudOpacityOption)
      ? (raw.hudOpacity as HudOpacityOption)
      : DEFAULT_UI_PREFS.hudOpacity,
    hudDensity: VALID_DENSITIES.includes(raw.hudDensity as HudDensityMode)
      ? (raw.hudDensity as HudDensityMode)
      : DEFAULT_UI_PREFS.hudDensity,
    cameraShakeScale: VALID_SHAKES.includes(raw.cameraShakeScale as CameraShakeScale)
      ? (raw.cameraShakeScale as CameraShakeScale)
      : DEFAULT_UI_PREFS.cameraShakeScale,
    reducedMotion: Boolean(raw.reducedMotion),
    sprintMode: raw.sprintMode === 'toggle' ? 'toggle' : 'hold',
  };
}

export function loadUiPrefs(): UiAccessibilityPrefs {
  if (typeof window === 'undefined' || !window.localStorage) {
    return { ...DEFAULT_UI_PREFS };
  }
  try {
    const raw = window.localStorage.getItem(UI_PREFS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_UI_PREFS };
    return sanitizeUiPrefs(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_UI_PREFS };
  }
}

export function saveUiPrefs(prefs: UiAccessibilityPrefs): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(UI_PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage quota errors
  }
}

export interface DynamicHudVisibilityInput {
  hudDensity: HudDensityMode;
  inCombat: boolean;
  isSailing: boolean;
  hp: number;
  maxHp: number;
  stamina: number;
  maxStamina: number;
  hull: number;
  maxHull: number;
  factionControl: string;
  stealthAlertLevel: 'hidden' | 'cautious' | 'compromised';
}

export interface DynamicHudVisibility {
  showVitalsBars: boolean;
  vitalsCalmFade: boolean;
  showHullStat: boolean;
  showStealthReadout: boolean;
  showCombatModeUtilityButtons: boolean;
  showMinimap: boolean;
}

/**
 * Computes Dynamic Disclosure visibility so calm exploration stays clean
 * while combat telemetry surfaces instantaneously (<100ms) when engaged.
 */
export function computeDynamicHudVisibility(
  input: DynamicHudVisibilityInput,
): DynamicHudVisibility {
  const fullHp = input.hp >= input.maxHp;
  const fullSta = input.stamina >= input.maxStamina;
  const hullDamaged = input.hull < input.maxHull;
  const isSafeHarbor = input.factionControl === 'allied' && input.stealthAlertLevel === 'hidden';

  if (input.hudDensity === 'full') {
    return {
      showVitalsBars: true,
      vitalsCalmFade: false,
      showHullStat: input.isSailing || hullDamaged,
      showStealthReadout: !isSafeHarbor || input.inCombat,
      showCombatModeUtilityButtons: true,
      showMinimap: true,
    };
  }

  if (input.hudDensity === 'minimal') {
    return {
      showVitalsBars: input.inCombat || !fullHp || !fullSta,
      vitalsCalmFade: !input.inCombat && fullHp && fullSta,
      showHullStat: input.isSailing || hullDamaged,
      showStealthReadout: input.stealthAlertLevel !== 'hidden',
      showCombatModeUtilityButtons: input.inCombat,
      showMinimap: input.isSailing || !input.inCombat,
    };
  }

  // 'dynamic' default: calm exploration hides non-essential clutter without over-reducing active telemetry
  return {
    showVitalsBars: true,
    vitalsCalmFade: !input.inCombat && fullHp && fullSta,
    showHullStat: input.isSailing || hullDamaged,
    showStealthReadout: !isSafeHarbor && !input.isSailing,
    showCombatModeUtilityButtons: input.inCombat,
    showMinimap: true,
  };
}

export interface StealthReadout {
  stateLabel: 'HIDDEN' | 'CAUTIOUS' | 'SPOTTED';
  iconKind: 'hidden' | 'cautious' | 'spotted';
  textClass: string;
  formatted: string;
}

/** Colorblind-safe stealth status: always pairs icon + explicit state word + percentage. */
export function getStealthReadout(
  alertLevel: 'hidden' | 'cautious' | 'compromised',
  coverPct: number,
): StealthReadout {
  const clamped = Math.max(0, Math.min(100, Math.round(coverPct)));
  if (alertLevel === 'compromised') {
    return {
      stateLabel: 'SPOTTED',
      iconKind: 'spotted',
      textClass: 'text-[#ff8a80]',
      formatted: `SPOTTED ${clamped}%`,
    };
  }
  if (alertLevel === 'cautious') {
    return {
      stateLabel: 'CAUTIOUS',
      iconKind: 'cautious',
      textClass: 'text-[#f6ad55]',
      formatted: `CAUTIOUS ${clamped}%`,
    };
  }
  return {
    stateLabel: 'HIDDEN',
    iconKind: 'hidden',
    textClass: 'text-[#64e8dc]',
    formatted: `HIDDEN ${clamped}%`,
  };
}

export interface DevicePromptGlyph {
  primary: string;
  secondary: string;
  device: 'keyboard' | 'gamepad';
}

/** Resolves a live control prompt for the player's currently active input device. */
export function resolvePromptForDevice(
  actionId: ControlActionId,
  settings: ControlSettings,
  activeDevice: 'keyboard' | 'gamepad',
): DevicePromptGlyph {
  const entry = settings.bindings[actionId];
  const kb = entry ? formatKeyboardCode(entry.keyboard) : '?';
  const ps5 = entry ? formatGamepadBinding(entry.gamepad) : '?';
  return activeDevice === 'gamepad'
    ? { primary: ps5, secondary: kb, device: 'gamepad' }
    : { primary: kb, secondary: ps5, device: 'keyboard' };
}

export type InventoryFilterCategory = 'all' | 'food' | 'material' | 'fuse' | 'ship-part' | 'treasure';

export interface InventoryRow {
  item: ItemData;
  qty: number;
  owned: boolean;
}

/** Sorts owned items first (descending quantity, then alpha) and filters by category/empty toggle. */
export function filterAndSortInventory(
  items: ItemData[],
  inventory: Record<string, number>,
  category: InventoryFilterCategory,
  showEmpty: boolean,
): InventoryRow[] {
  const rows: InventoryRow[] = [];
  for (const item of items) {
    if (category !== 'all' && item.category !== category) continue;
    const qty = Math.max(0, Math.floor(inventory[item.id] ?? 0));
    const owned = qty > 0;
    if (!showEmpty && !owned) continue;
    rows.push({ item, qty, owned });
  }
  rows.sort((a, b) => {
    if (a.owned !== b.owned) return a.owned ? -1 : 1;
    if (a.qty !== b.qty) return b.qty - a.qty;
    return a.item.name.localeCompare(b.item.name);
  });
  return rows;
}

export interface WeaponDamageEstimate {
  min: number;
  max: number;
  avg: number;
}

/** Parses standard RPG dice strings like "2d6+4" or "1d8" into numeric damage estimates. */
export function parseDiceEstimate(dice: string, fusedBonus = 0): WeaponDamageEstimate {
  const match = dice.trim().match(/^(\d+)d(\d+)(?:\s*([+-])\s*(\d+))?$/i);
  if (!match) {
    const flat = Number.parseFloat(dice) || 0;
    const total = flat + fusedBonus;
    return { min: total, max: total, avg: total };
  }
  const count = Number.parseInt(match[1], 10);
  const sides = Number.parseInt(match[2], 10);
  const sign = match[3] === '-' ? -1 : 1;
  const mod = match[4] ? sign * Number.parseInt(match[4], 10) : 0;
  const min = count + mod + fusedBonus;
  const max = count * sides + mod + fusedBonus;
  const avg = Number((((min + max) / 2)).toFixed(1));
  return { min, max, avg };
}

export interface WeaponComparisonDelta {
  currentAvg: number;
  candidateAvg: number;
  avgDelta: number;
  rangeDelta: number;
  fusedBonusDelta: number;
  summary: string;
}

/** Computes clear before/after stat deltas when comparing two weapons in Crew/Gear UI. */
export function computeWeaponDelta(
  current: WeaponData | undefined,
  candidate: WeaponData,
): WeaponComparisonDelta {
  const curEst = current
    ? parseDiceEstimate(current.damageDice, current.fusedBonusDamage ?? 0)
    : { min: 0, max: 0, avg: 0 };
  const candEst = parseDiceEstimate(candidate.damageDice, candidate.fusedBonusDamage ?? 0);
  const avgDelta = Number((candEst.avg - curEst.avg).toFixed(1));
  const rangeDelta = Number(((candidate.range ?? 0) - (current?.range ?? 0)).toFixed(1));
  const fusedBonusDelta = (candidate.fusedBonusDamage ?? 0) - (current?.fusedBonusDamage ?? 0);

  const parts: string[] = [];
  if (avgDelta !== 0) {
    parts.push(`${avgDelta > 0 ? '+' : ''}${avgDelta} Avg DMG`);
  } else {
    parts.push('Same Avg DMG');
  }
  if (rangeDelta !== 0) {
    parts.push(`${rangeDelta > 0 ? '+' : ''}${rangeDelta}m Range`);
  }
  if (candidate.fusedStatus) {
    parts.push(`Fused: ${candidate.fusedStatus}`);
  }
  return {
    currentAvg: curEst.avg,
    candidateAvg: candEst.avg,
    avgDelta,
    rangeDelta,
    fusedBonusDelta,
    summary: parts.join(' · '),
  };
}
