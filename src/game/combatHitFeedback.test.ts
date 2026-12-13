import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  COMBAT_HIT_POPUP_LIFETIME_MS,
  DAMAGE_TYPE_PALETTES,
  DAMAGE_VISUALS_STORAGE_KEY,
  MAX_COMBAT_HIT_POPUPS,
  appendCombatHitPopup,
  computeBloodiedCoatTint,
  createCombatHitPopup,
  loadDamageVisualsPreference,
  pruneCombatHitPopups,
  resolveCombatDamageType,
  saveDamageVisualsPreference,
} from './combatHitFeedback';
import { useGameStore } from './store';
import type { PowerData, WeaponData } from '../data/schema';

describe('combatHitFeedback — typed hit popups, bloodied coat tint, and toggle persistence', () => {
  it('resolves distinct color palettes for every combat damage type', () => {
    const firePower = {
      id: 'p-fire',
      name: 'Hearth Flame Kick',
      category: 'fighting-style',
      requiredFightingStyle: 'hearth-striker',
      statusEffect: 'burning',
    } as unknown as PowerData;
    const stormPower = {
      id: 'p-storm',
      name: 'Charted Tempest',
      category: 'fighting-style',
      requiredFightingStyle: 'weather-mage',
    } as unknown as PowerData;
    const hakiPower = {
      id: 'p-haki',
      name: 'Conqueror Surge',
      category: 'willpower',
    } as unknown as PowerData;
    const heavyWeapon = {
      id: 'w-heavy',
      name: 'Keel Anchor Hammer',
      kind: 'heavy',
    } as unknown as WeaponData;
    const rangedWeapon = {
      id: 'w-ranged',
      name: 'Flintlock Musket',
      kind: 'ranged',
    } as unknown as WeaponData;
    const slashWeapon = {
      id: 'w-slash',
      name: 'Corsair Cutlass',
      kind: 'melee',
    } as unknown as WeaponData;

    assert.equal(resolveCombatDamageType({ power: firePower }).type, 'fire');
    assert.equal(resolveCombatDamageType({ power: stormPower }).type, 'storm');
    assert.equal(resolveCombatDamageType({ power: hakiPower }).type, 'haki');
    assert.equal(resolveCombatDamageType({ weapon: heavyWeapon }).type, 'heavy');
    assert.equal(resolveCombatDamageType({ weapon: rangedWeapon }).type, 'bleed');
    assert.equal(resolveCombatDamageType({ weapon: slashWeapon }).type, 'slash');
    assert.equal(resolveCombatDamageType({ isHeal: true }).type, 'heal');

    // Every palette must have unique primary hex color so damage types are visually distinct
    const colors = new Set(Object.values(DAMAGE_TYPE_PALETTES).map((p) => p.color));
    assert.equal(colors.size, Object.keys(DAMAGE_TYPE_PALETTES).length);
  });

  it('caps floating hit popups to ring-buffer limit and prunes expired entries', () => {
    let list = [] as ReturnType<typeof createCombatHitPopup>[];
    const t0 = 100_000;
    for (let i = 0; i < MAX_COMBAT_HIT_POPUPS + 8; i++) {
      const pop = createCombatHitPopup({
        pos: { x: i, y: 1, z: 0 },
        amount: 10 + i,
        isCrit: i % 5 === 0,
        nowMs: t0 + i * 25,
        rng: () => 0.5,
      });
      list = appendCombatHitPopup(list, pop);
    }

    assert.equal(list.length, MAX_COMBAT_HIT_POPUPS, 'Popup list must stay strictly bounded');
    assert.equal(list[0].amount, 18, 'Oldest popups should be evicted first');

    const prunedMid = pruneCombatHitPopups(list, t0 + COMBAT_HIT_POPUP_LIFETIME_MS + 260);
    assert.ok(prunedMid.length < list.length, 'Expired popups should prune cleanly');

    const prunedAll = pruneCombatHitPopups(list, t0 + COMBAT_HIT_POPUP_LIFETIME_MS + 10_000);
    assert.equal(prunedAll.length, 0, 'All popups expire after lifetime');
  });

  it('darkens character coat color progressively when bloodied/critical and respects toggle', () => {
    const base = '#3b82f6';
    // Healthy / lightly scuffed stays unchanged
    assert.equal(computeBloodiedCoatTint(base, 0.0, true), base);
    assert.equal(computeBloodiedCoatTint(base, 0.25, true), base);

    const bloodied = computeBloodiedCoatTint(base, 0.5, true);
    const critical = computeBloodiedCoatTint(base, 0.8, true);
    assert.notEqual(bloodied, base, 'Bloodied coat tint should shift from base color');
    assert.notEqual(critical, bloodied, 'Critical coat tint should deepen further');

    // Red channel stays relatively higher while blue drops toward dried crimson (#6e1218)
    const blueBase = parseInt(base.slice(5, 7), 16);
    const blueBloodied = parseInt(bloodied.slice(5, 7), 16);
    const blueCrit = parseInt(critical.slice(5, 7), 16);
    assert.ok(blueCrit < blueBloodied && blueBloodied < blueBase);

    // Disabled toggle restores original coat color immediately
    assert.equal(computeBloodiedCoatTint(base, 0.85, false), base);
  });

  it('persists showDamageVisuals preference via store and localStorage', () => {
    const mem = new Map<string, string>();
    const prevWindow = (globalThis as { window?: unknown }).window;
    (globalThis as { window?: unknown }).window = {
      localStorage: {
        getItem: (k: string) => mem.get(k) ?? null,
        setItem: (k: string, v: string) => {
          mem.set(k, v);
        },
      },
    };
    try {
      assert.equal(loadDamageVisualsPreference(), true, 'Defaults to enabled');
      useGameStore.getState().setShowDamageVisuals(false);
      assert.equal(useGameStore.getState().showDamageVisuals, false);
      assert.equal(mem.get(DAMAGE_VISUALS_STORAGE_KEY), '0');
      assert.equal(loadDamageVisualsPreference(), false);

      saveDamageVisualsPreference(true);
      assert.equal(loadDamageVisualsPreference(), true);
      useGameStore.getState().setShowDamageVisuals(true);
      assert.equal(useGameStore.getState().showDamageVisuals, true);
    } finally {
      (globalThis as { window?: unknown }).window = prevWindow;
    }
  });
});
