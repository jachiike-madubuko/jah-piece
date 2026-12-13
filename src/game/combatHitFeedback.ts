/**
 * ============================================================================
 * PURE COMBAT HIT FEEDBACK, DAMAGE-TYPE PALETTE & BLOODIED VISUALS ENGINE
 * ============================================================================
 * Replaces laggy persistent floor blood splatters (500+ meshes) with:
 *  1. Deterministic damage-type color resolution (slash, heavy, fire, storm, haki, bleed, crit, heal)
 *  2. Tight ring-buffered ephemeral hit popups (floating damage numbers + brief typed hit bursts)
 *  3. Pure low-HP bloodied character coat tint calculation
 *  4. Persisted `showDamageVisuals` preference helpers
 */

import type { PowerData, StatusEffectId, WeaponData } from '../data/schema';

export type CombatDamageType =
  | 'slash'
  | 'heavy'
  | 'fire'
  | 'storm'
  | 'haki'
  | 'bleed'
  | 'crit'
  | 'heal';

export interface DamageTypePalette {
  type: CombatDamageType;
  label: string;
  color: string;
  coreColor: string;
  strokeColor: string;
}

export const DAMAGE_TYPE_PALETTES: Record<CombatDamageType, DamageTypePalette> = {
  slash: {
    type: 'slash',
    label: 'SLASH',
    color: '#f43f5e',
    coreColor: '#ffe4e6',
    strokeColor: '#4c0519',
  },
  heavy: {
    type: 'heavy',
    label: 'CRUSH',
    color: '#f97316',
    coreColor: '#ffedd5',
    strokeColor: '#431407',
  },
  fire: {
    type: 'fire',
    label: 'FIRE',
    color: '#ff4500',
    coreColor: '#fef08a',
    strokeColor: '#450a0a',
  },
  storm: {
    type: 'storm',
    label: 'STORM',
    color: '#06b6d4',
    coreColor: '#e0f2fe',
    strokeColor: '#083344',
  },
  haki: {
    type: 'haki',
    label: 'HAKI',
    color: '#a855f7',
    coreColor: '#f3e8ff',
    strokeColor: '#3b0764',
  },
  bleed: {
    type: 'bleed',
    label: 'BLEED',
    color: '#dc2626',
    coreColor: '#fecaca',
    strokeColor: '#450a0a',
  },
  crit: {
    type: 'crit',
    label: 'CRIT',
    color: '#facc15',
    coreColor: '#ffffff',
    strokeColor: '#422006',
  },
  heal: {
    type: 'heal',
    label: 'HEAL',
    color: '#22c55e',
    coreColor: '#dcfce7',
    strokeColor: '#052e16',
  },
};

export const MAX_COMBAT_HIT_POPUPS = 14;
export const COMBAT_HIT_POPUP_LIFETIME_MS = 920;
export const COMBAT_HIT_BURST_LIFETIME_MS = 420;
export const DAMAGE_VISUALS_STORAGE_KEY = 'azure_horizon_show_damage_visuals_v1';

export interface CombatHitPopup {
  id: string;
  x: number;
  y: number;
  z: number;
  amount: number;
  text: string;
  damageType: CombatDamageType;
  typeLabel: string;
  color: string;
  coreColor: string;
  strokeColor: string;
  isCrit: boolean;
  isHeavy: boolean;
  isHeal: boolean;
  createdAt: number;
  /** Deterministic horizontal drift offset [-1..1] so multi-hits fan cleanly */
  driftSeed: number;
}

/**
 * Deterministically classify an attack or heal into a semantic damage type
 * so both the hit burst and floating damage number use the matching color.
 */
export function resolveCombatDamageType(params: {
  power?: PowerData | null;
  weapon?: WeaponData | null;
  statusEffect?: StatusEffectId;
  isCrit?: boolean;
  isHeal?: boolean;
  isHeavy?: boolean;
  label?: string;
}): DamageTypePalette {
  const { power, weapon, statusEffect, isHeal = false, isHeavy = false, label = '' } = params;

  if (isHeal) return DAMAGE_TYPE_PALETTES.heal;

  const effStatus = statusEffect ?? power?.statusEffect ?? weapon?.fusedStatus;
  const combinedName = `${power?.name ?? ''} ${weapon?.name ?? ''} ${label}`.toLowerCase();
  const style = power?.requiredFightingStyle ?? '';

  // 1. Elemental Fire / Burn
  if (
    effStatus === 'burning' ||
    style === 'hearth-striker' ||
    /fire|flame|ember|burn|hearth|sear|blaz|keg|cannon|powder|magma/.test(combinedName)
  ) {
    return DAMAGE_TYPE_PALETTES.fire;
  }

  // 2. Willpower / Haki / Shanty / Crew Combo (explicit category/style before generic wave/surge keywords)
  if (
    power?.category === 'willpower' ||
    power?.category === 'crew-combo' ||
    effStatus === 'stunned' ||
    style === 'shanty-weaver' ||
    /haki|will|conquer|shanty|horizon|order|resonance|combo/.test(combinedName)
  ) {
    return DAMAGE_TYPE_PALETTES.haki;
  }

  // 3. Elemental Tempest / Storm / Gale / Tide
  if (
    style === 'weather-mage' ||
    style === 'gale-oathblade' ||
    /storm|gale|tempest|wind|thunder|lightning|squall|cyclone|tide|wave|surge/.test(combinedName)
  ) {
    return DAMAGE_TYPE_PALETTES.storm;
  }

  // 4. Bleed / Pierce / Marksman / Riposte
  if (
    effStatus === 'bleeding' ||
    style === 'crows-nest-marksman' ||
    weapon?.kind === 'ranged' ||
    /bleed|pierce|snipe|shot|bullet|musket|riposte|rend|fang/.test(combinedName)
  ) {
    return DAMAGE_TYPE_PALETTES.bleed;
  }

  // 5. Heavy / Crush / Anchor / Bulwark
  if (
    weapon?.kind === 'heavy' ||
    style === 'keel-bulwark' ||
    isHeavy ||
    /anchor|hammer|bulwark|crush|slam|quake|keel|heavy|broadsword/.test(combinedName)
  ) {
    return DAMAGE_TYPE_PALETTES.heavy;
  }

  return DAMAGE_TYPE_PALETTES.slash;
}

let hitPopupSeq = 1;

export function createCombatHitPopup(params: {
  pos: { x: number; y: number; z: number };
  amount: number;
  power?: PowerData | null;
  weapon?: WeaponData | null;
  statusEffect?: StatusEffectId;
  isCrit?: boolean;
  isHeavy?: boolean;
  isHeal?: boolean;
  label?: string;
  nowMs?: number;
  rng?: () => number;
}): CombatHitPopup {
  const {
    pos,
    amount,
    power,
    weapon,
    statusEffect,
    isCrit = false,
    isHeavy = false,
    isHeal = false,
    label,
    nowMs = Date.now(),
    rng = Math.random,
  } = params;

  const palette = resolveCombatDamageType({
    power,
    weapon,
    statusEffect,
    isCrit,
    isHeal,
    isHeavy,
    label,
  });

  const rounded = Math.max(0, Math.round(amount));
  const text = isHeal
    ? `+${rounded}`
    : isCrit
      ? `${rounded}!`
      : `${rounded}`;

  return {
    id: `hitpop-${nowMs}-${hitPopupSeq++}`,
    x: Number(pos.x.toFixed(2)),
    y: Number((pos.y + 1.45).toFixed(2)),
    z: Number(pos.z.toFixed(2)),
    amount: rounded,
    text,
    damageType: palette.type,
    typeLabel: isCrit && !isHeal ? `${palette.label} CRIT` : palette.label,
    color: palette.color,
    coreColor: isCrit && !isHeal ? DAMAGE_TYPE_PALETTES.crit.color : palette.coreColor,
    strokeColor: palette.strokeColor,
    isCrit: isCrit && !isHeal,
    isHeavy,
    isHeal,
    createdAt: nowMs,
    driftSeed: Number(((rng() - 0.5) * 2).toFixed(3)),
  };
}

export function appendCombatHitPopup(
  existing: CombatHitPopup[] | undefined,
  popup: CombatHitPopup,
  maxPopups = MAX_COMBAT_HIT_POPUPS,
): CombatHitPopup[] {
  const prev = existing ?? [];
  const next = [...prev, popup];
  return next.length > maxPopups ? next.slice(next.length - maxPopups) : next;
}

export function pruneCombatHitPopups(
  existing: CombatHitPopup[] | undefined,
  nowMs: number,
  maxAgeMs = COMBAT_HIT_POPUP_LIFETIME_MS,
): CombatHitPopup[] {
  if (!existing || existing.length === 0) return [];
  return existing.filter((p) => nowMs - p.createdAt < maxAgeMs);
}

/**
 * Blend a character's base coat color toward a battered crimson-bloodied hue
 * as `woundRatio` rises (`>= 0.38` bloodied, `>= 0.68` critical).
 * Pure, zero-allocation hex calculation; returns `baseCoatHex` unchanged if disabled.
 */
export function computeBloodiedCoatTint(
  baseCoatHex: string,
  woundRatio: number,
  showDamageVisuals = true,
): string {
  if (!showDamageVisuals || woundRatio < 0.38) return baseCoatHex;
  const clean = baseCoatHex.replace('#', '');
  if (clean.length !== 6) return baseCoatHex;

  const n = parseInt(clean, 16);
  if (Number.isNaN(n)) return baseCoatHex;

  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;

  // Deep dried-crimson target (#6e1218)
  const tr = 110;
  const tg = 18;
  const tb = 24;

  const blend = woundRatio >= 0.68 ? 0.44 : 0.24;
  const nr = Math.round(r + (tr - r) * blend);
  const ng = Math.round(g + (tg - g) * blend);
  const nb = Math.round(b + (tb - b) * blend);

  return (
    '#' +
    ((1 << 24) | (nr << 16) | (ng << 8) | nb).toString(16).slice(1)
  );
}

export function loadDamageVisualsPreference(): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return true;
    const raw = window.localStorage.getItem(DAMAGE_VISUALS_STORAGE_KEY);
    if (raw === '0' || raw === 'false') return false;
    return true;
  } catch {
    return true;
  }
}

export function saveDamageVisualsPreference(enabled: boolean): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(DAMAGE_VISUALS_STORAGE_KEY, enabled ? '1' : '0');
  } catch {
    // Ignore storage quota or sandbox restrictions
  }
}
