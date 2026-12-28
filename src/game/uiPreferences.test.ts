import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_UI_PREFS,
  computeDynamicHudVisibility,
  computeWeaponDelta,
  filterAndSortInventory,
  getStealthReadout,
  parseDiceEstimate,
  resolvePromptForDevice,
  sanitizeUiPrefs,
} from './uiPreferences';
import { createDefaultControlSettings } from './controlBindings';
import type { ItemData, WeaponData } from '../data/schema';

test('sanitizeUiPrefs clamps invalid values back to safe defaults', () => {
  const clean = sanitizeUiPrefs({
    uiScale: 2.5 as never,
    hudOpacity: 0.2 as never,
    hudDensity: 'wild' as never,
    cameraShakeScale: 3 as never,
    reducedMotion: true,
    sprintMode: 'toggle',
  });
  assert.equal(clean.uiScale, DEFAULT_UI_PREFS.uiScale);
  assert.equal(clean.hudOpacity, DEFAULT_UI_PREFS.hudOpacity);
  assert.equal(clean.hudDensity, DEFAULT_UI_PREFS.hudDensity);
  assert.equal(clean.cameraShakeScale, DEFAULT_UI_PREFS.cameraShakeScale);
  assert.equal(clean.reducedMotion, true);
  assert.equal(clean.sprintMode, 'toggle');
});

test('computeDynamicHudVisibility hides exploration clutter on allied island and surfaces combat telemetry', () => {
  const calmIsland = computeDynamicHudVisibility({
    hudDensity: 'dynamic',
    inCombat: false,
    isSailing: false,
    hp: 100,
    maxHp: 100,
    stamina: 100,
    maxStamina: 100,
    hull: 100,
    maxHull: 100,
    factionControl: 'allied',
    stealthAlertLevel: 'hidden',
  });
  assert.equal(calmIsland.vitalsCalmFade, true);
  assert.equal(calmIsland.showHullStat, false);
  assert.equal(calmIsland.showStealthReadout, false);
  assert.equal(calmIsland.showCombatModeUtilityButtons, false);

  const activeFight = computeDynamicHudVisibility({
    hudDensity: 'dynamic',
    inCombat: true,
    isSailing: false,
    hp: 82,
    maxHp: 100,
    stamina: 65,
    maxStamina: 100,
    hull: 100,
    maxHull: 100,
    factionControl: 'contested',
    stealthAlertLevel: 'compromised',
  });
  assert.equal(activeFight.vitalsCalmFade, false);
  assert.equal(activeFight.showStealthReadout, true);
  assert.equal(activeFight.showCombatModeUtilityButtons, true);

  const sailing = computeDynamicHudVisibility({
    hudDensity: 'dynamic',
    inCombat: false,
    isSailing: true,
    hp: 100,
    maxHp: 100,
    stamina: 100,
    maxStamina: 100,
    hull: 100,
    maxHull: 100,
    factionControl: 'contested',
    stealthAlertLevel: 'hidden',
  });
  assert.equal(sailing.showHullStat, true);
  assert.equal(sailing.showStealthReadout, false);
});

test('getStealthReadout pairs color with non-color state label and icon kind', () => {
  const hidden = getStealthReadout('hidden', 88.4);
  assert.equal(hidden.stateLabel, 'HIDDEN');
  assert.equal(hidden.iconKind, 'hidden');
  assert.equal(hidden.formatted, 'HIDDEN 88%');

  const cautious = getStealthReadout('cautious', 41);
  assert.equal(cautious.stateLabel, 'CAUTIOUS');
  assert.equal(cautious.iconKind, 'cautious');

  const spotted = getStealthReadout('compromised', 12);
  assert.equal(spotted.stateLabel, 'SPOTTED');
  assert.equal(spotted.iconKind, 'spotted');
});

test('resolvePromptForDevice adapts primary glyph to active input device and custom remaps', () => {
  const settings = createDefaultControlSettings('ps5_action_brawler');
  const kbPrompt = resolvePromptForDevice('ultimateInteract', settings, 'keyboard');
  assert.equal(kbPrompt.primary, 'F');
  assert.equal(kbPrompt.secondary, 'L1+R1+△');

  const ps5Prompt = resolvePromptForDevice('ultimateInteract', settings, 'gamepad');
  assert.equal(ps5Prompt.primary, 'L1+R1+△');
  assert.equal(ps5Prompt.secondary, 'F');

  settings.bindings.ultimateInteract.keyboard = 'KeyG';
  const remapped = resolvePromptForDevice('ultimateInteract', settings, 'keyboard');
  assert.equal(remapped.primary, 'G');
});

test('filterAndSortInventory places owned items first and respects category/empty filters', () => {
  const items: ItemData[] = [
    { id: 'a', name: 'Aether Shard', category: 'fuse', description: 'Fuse', value: 40 },
    { id: 'b', name: 'Biscuit', category: 'food', description: 'Eat', value: 12 },
    { id: 'c', name: 'Cedar Plank', category: 'material', description: 'Wood', value: 15 },
    { id: 'd', name: 'Dried Mango', category: 'food', description: 'Eat', value: 18 },
  ];
  const inv = { c: 5, d: 2, a: 0, b: 0 };

  const ownedOnly = filterAndSortInventory(items, inv, 'all', false);
  assert.deepEqual(
    ownedOnly.map((r) => r.item.id),
    ['c', 'd'],
  );

  const allSorted = filterAndSortInventory(items, inv, 'all', true);
  assert.deepEqual(
    allSorted.map((r) => r.item.id),
    ['c', 'd', 'a', 'b'],
  );

  const foodOnly = filterAndSortInventory(items, inv, 'food', true);
  assert.deepEqual(
    foodOnly.map((r) => r.item.id),
    ['d', 'b'],
  );
});

test('parseDiceEstimate and computeWeaponDelta produce accurate comparison deltas', () => {
  const est = parseDiceEstimate('2d6+3', 2);
  assert.equal(est.min, 7);
  assert.equal(est.max, 17);
  assert.equal(est.avg, 12);

  const current: WeaponData = {
    id: 'w1',
    name: 'Rusty Cutlass',
    description: 'Starter blade',
    damageDice: '1d8+2',
    range: 2.5,
    kind: 'melee',
    attackBonus: 2,
    staminaCost: 8,
    fuseSlotItemId: null,
  };
  const better: WeaponData = {
    id: 'w2',
    name: 'Storm Sabre',
    description: 'Fused blade',
    damageDice: '2d6+4',
    range: 3.5,
    kind: 'melee',
    attackBonus: 4,
    staminaCost: 10,
    fuseSlotItemId: 'spark-stone',
    fusedBonusDamage: 2,
    fusedStatus: 'burning',
  };
  const delta = computeWeaponDelta(current, better);
  assert.equal(delta.currentAvg, 6.5);
  assert.equal(delta.candidateAvg, 13);
  assert.equal(delta.avgDelta, 6.5);
  assert.equal(delta.rangeDelta, 1);
  assert.ok(delta.summary.includes('+6.5 Avg DMG'));
  assert.ok(delta.summary.includes('+1m Range'));
  assert.ok(delta.summary.includes('Fused: burning'));
});
