import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ZELDA_INVENTORY_SUBTABS,
  ZELDA_TOP_SECTIONS,
  computeHeartContainers,
  cycleTabId,
  mapPanelToZeldaRoute,
  moveGridIndex,
  shouldShowStaminaWheel,
  sortZeldaMaterials,
} from './zeldaMenu';
import type { ItemData } from '../data/schema';

test('computeHeartContainers converts RPG HP cleanly into full, half, and empty hearts', () => {
  const full = computeHeartContainers(100, 100);
  assert.equal(full.hearts.length, 10);
  assert.equal(full.hearts.every((h) => h.state === 'full'), true);
  assert.equal(full.lowHealth, false);

  const half = computeHeartContainers(25, 100);
  assert.equal(half.hearts[0].state, 'full');
  assert.equal(half.hearts[1].state, 'full');
  assert.equal(half.hearts[2].state, 'half');
  assert.equal(half.hearts[3].state, 'empty');
  assert.equal(half.lowHealth, true);
});

test('mapPanelToZeldaRoute routes pause and legacy drawers into 4 unified Zelda top pages', () => {
  assert.deepEqual(mapPanelToZeldaRoute('paused', null), {
    open: true,
    section: 'system',
    invSubTab: 'materials',
    advSubTab: 'campaign',
    sysSubTab: 'options',
  });
  assert.equal(mapPanelToZeldaRoute('playing', 'inventory').section, 'inventory');
  assert.equal(mapPanelToZeldaRoute('playing', 'crew').invSubTab, 'crew');
  assert.equal(mapPanelToZeldaRoute('playing', 'cook').invSubTab, 'meals');
  assert.equal(mapPanelToZeldaRoute('playing', 'map').section, 'map');
  assert.equal(mapPanelToZeldaRoute('playing', 'story').section, 'adventure');
  assert.equal(mapPanelToZeldaRoute('playing', null).open, false);
});

test('cycleTabId wraps cleanly for L1/R1 pages and L2/R2 category tabs', () => {
  assert.equal(cycleTabId(ZELDA_TOP_SECTIONS, 'inventory', 1), 'map');
  assert.equal(cycleTabId(ZELDA_TOP_SECTIONS, 'adventure', -1), 'system');
  assert.equal(cycleTabId(ZELDA_INVENTORY_SUBTABS, 'ship', 1), 'weapons');
  assert.equal(cycleTabId(ZELDA_INVENTORY_SUBTABS, 'weapons', -1), 'ship');
});

test('moveGridIndex navigates 5-column BOTW item grid accurately in all 4 directions', () => {
  // 12 items in 5 columns (rows: 0..4, 5..9, 10..11)
  assert.equal(moveGridIndex(0, 12, 5, 'right'), 1);
  assert.equal(moveGridIndex(0, 12, 5, 'left'), 11);
  assert.equal(moveGridIndex(1, 12, 5, 'down'), 6);
  assert.equal(moveGridIndex(6, 12, 5, 'down'), 11);
  assert.equal(moveGridIndex(11, 12, 5, 'down'), 1);
  assert.equal(moveGridIndex(2, 12, 5, 'up'), 11); // clamped to last item in partial bottom row
});

test('sortZeldaMaterials supports owned, name, and category sort orders', () => {
  const items: ItemData[] = [
    { id: 'z', name: 'Zephyr Plank', category: 'material', description: 'Wood', value: 10 },
    { id: 'a', name: 'Amber Spice', category: 'food', description: 'Food', value: 12 },
    { id: 'm', name: 'Magma Core', category: 'fuse', description: 'Fuse', value: 40 },
  ];
  const inv = { z: 2, a: 10, m: 0 };

  const ownedSorted = sortZeldaMaterials(items, inv, 'owned', false);
  assert.deepEqual(ownedSorted.map((r) => r.item.id), ['a', 'z']);

  const nameSorted = sortZeldaMaterials(items, inv, 'name', true);
  assert.deepEqual(nameSorted.map((r) => r.item.id), ['a', 'm', 'z']);

  const catSorted = sortZeldaMaterials(items, inv, 'category', true);
  assert.deepEqual(catSorted.map((r) => r.item.id), ['a', 'm', 'z']);
});

test('shouldShowStaminaWheel hides at full calm exploration and reveals on drain or combat', () => {
  assert.equal(
    shouldShowStaminaWheel({
      stamina: 100,
      maxStamina: 100,
      inCombat: false,
      isSailing: false,
      hudMode: 'walk',
    }),
    false,
  );
  assert.equal(
    shouldShowStaminaWheel({
      stamina: 84,
      maxStamina: 100,
      inCombat: false,
      isSailing: false,
      hudMode: 'sprint',
    }),
    true,
  );
  assert.equal(
    shouldShowStaminaWheel({
      stamina: 100,
      maxStamina: 100,
      inCombat: true,
      isSailing: false,
      hudMode: 'combat',
    }),
    true,
  );
  assert.equal(
    shouldShowStaminaWheel({
      stamina: 50,
      maxStamina: 100,
      inCombat: false,
      isSailing: true,
      hudMode: 'sail',
    }),
    false,
  );
});
