/**
 * Pure Zelda: Breath of the Wild-inspired HUD & Unified Slate Menu logic.
 * Zero React/DOM/Three.js dependencies so every calculation is unit-tested.
 */

import type { ActivePanel } from './store';
import type { ItemData } from '../data/schema';

export type ZeldaTopSection = 'adventure' | 'inventory' | 'map' | 'system';

export type ZeldaInventorySubTab = 'weapons' | 'crew' | 'materials' | 'meals' | 'ship';

export type ZeldaAdventureSubTab =
  | 'campaign'
  | 'quests'
  | 'bonds'
  | 'world'
  | 'poneglyphs'
  | 'logbook';

export type ZeldaSystemSubTab = 'options' | 'saves' | 'lab';

export type InventorySortMode = 'owned' | 'name' | 'category';

export const ZELDA_TOP_SECTIONS: ReadonlyArray<{ id: ZeldaTopSection; label: string }> = [
  { id: 'adventure', label: 'Adventure Log' },
  { id: 'inventory', label: 'Inventory' },
  { id: 'map', label: 'World Map' },
  { id: 'system', label: 'System' },
];

export const ZELDA_INVENTORY_SUBTABS: ReadonlyArray<{ id: ZeldaInventorySubTab; label: string }> = [
  { id: 'weapons', label: 'Weapons' },
  { id: 'crew', label: 'Crew' },
  { id: 'materials', label: 'Materials' },
  { id: 'meals', label: 'Meals' },
  { id: 'ship', label: 'Ship & Build' },
];

export const ZELDA_ADVENTURE_SUBTABS: ReadonlyArray<{ id: ZeldaAdventureSubTab; label: string }> = [
  { id: 'campaign', label: 'Campaign' },
  { id: 'quests', label: 'Quests' },
  { id: 'bonds', label: 'Bonds' },
  { id: 'world', label: 'Rivals' },
  { id: 'poneglyphs', label: 'Poneglyphs' },
  { id: 'logbook', label: 'Logbook' },
];

export const ZELDA_SYSTEM_SUBTABS: ReadonlyArray<{ id: ZeldaSystemSubTab; label: string }> = [
  { id: 'options', label: 'Options' },
  { id: 'saves', label: 'Save & Load' },
  { id: 'lab', label: 'Debug & Lab' },
];

export interface HeartSegment {
  index: number;
  state: 'full' | 'three-quarter' | 'half' | 'quarter' | 'empty';
}

/**
 * Converts RPG HP / maxHp into Zelda-style discrete heart containers (default 10 HP per heart,
 * clamped to 5..14 hearts so the top-left row stays compact on MacBook screens).
 */
export function computeHeartContainers(
  hp: number,
  maxHp: number,
  maxHeartsCap = 12,
): { hearts: HeartSegment[]; hpPerHeart: number; lowHealth: boolean } {
  const safeMax = Math.max(1, maxHp);
  const safeHp = Math.max(0, Math.min(safeMax, hp));
  const rawHearts = Math.max(5, Math.min(maxHeartsCap, Math.ceil(safeMax / 10)));
  const hpPerHeart = safeMax / rawHearts;
  const filledFloat = safeHp / hpPerHeart;

  const hearts: HeartSegment[] = [];
  for (let i = 0; i < rawHearts; i++) {
    const rem = filledFloat - i;
    let state: HeartSegment['state'] = 'empty';
    if (rem >= 0.875) state = 'full';
    else if (rem >= 0.625) state = 'three-quarter';
    else if (rem >= 0.375) state = 'half';
    else if (rem > 0.02) state = 'quarter';
    hearts.push({ index: i, state });
  }

  return {
    hearts,
    hpPerHeart,
    lowHealth: safeHp / safeMax <= 0.28,
  };
}

/**
 * Maps legacy ActivePanel + pause state into the unified 4-page Zelda Slate Menu routing.
 */
export function mapPanelToZeldaRoute(
  phase: string,
  activePanel: ActivePanel,
): {
  open: boolean;
  section: ZeldaTopSection;
  invSubTab: ZeldaInventorySubTab;
  advSubTab: ZeldaAdventureSubTab;
  sysSubTab: ZeldaSystemSubTab;
} {
  if (phase === 'paused') {
    return {
      open: true,
      section: 'system',
      invSubTab: 'materials',
      advSubTab: 'campaign',
      sysSubTab: 'options',
    };
  }
  if (phase !== 'playing' || !activePanel) {
    return {
      open: false,
      section: 'inventory',
      invSubTab: 'materials',
      advSubTab: 'campaign',
      sysSubTab: 'options',
    };
  }

  switch (activePanel) {
    case 'story':
      return { open: true, section: 'adventure', invSubTab: 'materials', advSubTab: 'campaign', sysSubTab: 'options' };
    case 'quests':
      return { open: true, section: 'adventure', invSubTab: 'materials', advSubTab: 'quests', sysSubTab: 'options' };
    case 'log':
      return { open: true, section: 'adventure', invSubTab: 'materials', advSubTab: 'logbook', sysSubTab: 'options' };
    case 'crew':
      return { open: true, section: 'inventory', invSubTab: 'crew', advSubTab: 'campaign', sysSubTab: 'options' };
    case 'inventory':
      return { open: true, section: 'inventory', invSubTab: 'materials', advSubTab: 'campaign', sysSubTab: 'options' };
    case 'cook':
      return { open: true, section: 'inventory', invSubTab: 'meals', advSubTab: 'campaign', sysSubTab: 'options' };
    case 'craft':
    case 'build':
      return { open: true, section: 'inventory', invSubTab: 'ship', advSubTab: 'campaign', sysSubTab: 'options' };
    case 'map':
    case 'islands':
      return { open: true, section: 'map', invSubTab: 'materials', advSubTab: 'campaign', sysSubTab: 'options' };
    case 'data':
      return { open: true, section: 'system', invSubTab: 'materials', advSubTab: 'campaign', sysSubTab: 'saves' };
    case 'debug':
      return { open: true, section: 'system', invSubTab: 'materials', advSubTab: 'campaign', sysSubTab: 'lab' };
    default:
      return { open: true, section: 'inventory', invSubTab: 'materials', advSubTab: 'campaign', sysSubTab: 'options' };
  }
}

/** Cycles any ordered tab list forward (+1) or backward (-1) cleanly with wraparound. */
export function cycleTabId<T extends string>(
  list: ReadonlyArray<{ id: T }>,
  current: T,
  delta: 1 | -1,
): T {
  const idx = list.findIndex((entry) => entry.id === current);
  if (idx === -1) return list[0].id;
  return list[(idx + delta + list.length) % list.length].id;
}

/** Moves a 2D grid cursor (e.g. 5-column Breath of the Wild inventory grid) with clamping & wrap. */
export function moveGridIndex(
  currentIndex: number,
  totalCount: number,
  columns: number,
  dir: 'up' | 'down' | 'left' | 'right',
): number {
  if (totalCount <= 0) return 0;
  const clamped = Math.max(0, Math.min(totalCount - 1, currentIndex));
  const cols = Math.max(1, columns);

  switch (dir) {
    case 'left':
      return clamped > 0 ? clamped - 1 : totalCount - 1;
    case 'right':
      return clamped < totalCount - 1 ? clamped + 1 : 0;
    case 'up': {
      const target = clamped - cols;
      if (target >= 0) return target;
      const col = clamped % cols;
      const lastRowStart = Math.floor((totalCount - 1) / cols) * cols;
      return Math.min(totalCount - 1, lastRowStart + col);
    }
    case 'down': {
      const target = clamped + cols;
      if (target < totalCount) return target;
      return clamped % cols;
    }
  }
}

/** Sorts BOTW Materials grid tiles by Owned/Quantity, Name, or Category. */
export function sortZeldaMaterials(
  items: ItemData[],
  inventory: Record<string, number>,
  mode: InventorySortMode,
  includeEmpty: boolean,
): Array<{ item: ItemData; qty: number; owned: boolean }> {
  const rows = items
    .map((item) => {
      const qty = Math.max(0, Math.floor(inventory[item.id] ?? 0));
      return { item, qty, owned: qty > 0 };
    })
    .filter((r) => includeEmpty || r.owned);

  rows.sort((a, b) => {
    if (mode === 'name') {
      return a.item.name.localeCompare(b.item.name);
    }
    if (mode === 'category') {
      const catCmp = a.item.category.localeCompare(b.item.category);
      if (catCmp !== 0) return catCmp;
      if (a.qty !== b.qty) return b.qty - a.qty;
      return a.item.name.localeCompare(b.item.name);
    }
    // default 'owned': owned first, descending stack count, then alphabetical
    if (a.owned !== b.owned) return a.owned ? -1 : 1;
    if (a.qty !== b.qty) return b.qty - a.qty;
    return a.item.name.localeCompare(b.item.name);
  });

  return rows;
}

/** Computes whether the BOTW radial stamina wheel should be visible near the character. */
export function shouldShowStaminaWheel(params: {
  stamina: number;
  maxStamina: number;
  inCombat: boolean;
  isSailing: boolean;
  hudMode: string;
}): boolean {
  if (params.isSailing) return false;
  if (params.inCombat) return true;
  if (params.hudMode === 'sprint' || params.hudMode === 'glide' || params.hudMode === 'swim') {
    return true;
  }
  return params.stamina < params.maxStamina - 0.5;
}
