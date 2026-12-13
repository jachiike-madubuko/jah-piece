/**
 * ============================================================================
 * MODULE 5: HARBOURMASTER TECH TREE, SHIPWRECK PLANS & FLEET PROGRESSION
 * ============================================================================
 * Pure, deterministic progression tree inspired by Assassin's Creed IV: Black Flag.
 * Maps seamlessly onto Azure Horizon's economy:
 *   Reales <-> gold, Metal <-> iron-ore, Wood <-> driftwood, Cloth <-> sailcloth
 * Preserves full compatibility with the 6 legacy `upg-*` ship upgrade IDs.
 */

export type HarbourmasterCategory =
  | 'hull-armor'
  | 'weapons'
  | 'auxiliary'
  | 'storage-exploration';

export interface HarbourmasterUpgradeNode {
  id: string;
  name: string;
  tier: number;
  category: HarbourmasterCategory;
  description: string;
  goldCost: number;
  materialCost: Array<{ itemId: string; qty: number }>;
  requiresUpgradeId?: string;
  requiresPlanItemId?: string;
  legacyAliasId?: string;
  effects: {
    maxHullBonus?: number;
    hullNodesBonus?: number;
    broadsideDamageBonus?: number;
    heavyShotDamageBonus?: number;
    chainShotDamageBonus?: number;
    fireBarrelDamageBonus?: number;
    mortarDamageBonus?: number;
    swivelDamageBonus?: number;
    ramDamageBonus?: number;
    speedBonus?: number;
    grappleRangeBonus?: number;
    boardingAllyBonus?: number;
    maxHeavyAmmoBonus?: number;
    maxMortarAmmoBonus?: number;
    maxBarrelAmmoBonus?: number;
    unlocksDivingBell?: boolean;
    unlocksDoubleShot?: boolean;
    unlocksHeatedShot?: boolean;
    unlocksBarrelCluster?: boolean;
    unlocksMortar?: boolean;
  };
}

export interface ShipwreckDiveSite {
  id: string;
  name: string;
  regionLabel: string;
  x: number;
  z: number;
  depthMeters: number;
  planItemId: string;
  planName: string;
  goldReward: number;
  loot: Array<{ itemId: string; qty: number }>;
}

export interface ComputedShipyardProfile {
  maxHull: number;
  hullNodes: number;
  baseSpeed: number;
  broadsideDamage: number;
  heavyShotDamage: number;
  chainShotDamage: number;
  fireBarrelDamage: number;
  mortarDamage: number;
  swivelDamage: number;
  ramDamage: number;
  grappleRange: number;
  boardingStrengthBonus: number;
  boardingAllyBonus: number;
  maxHeavyAmmo: number;
  maxMortarAmmo: number;
  maxBarrelAmmo: number;
  hasDivingBell: boolean;
  hasDoubleShot: boolean;
  hasHeatedShot: boolean;
  hasBarrelCluster: boolean;
  hasMortar: boolean;
  powerRating: number;
}

export const HARBOURMASTER_TECH_TREE: HarbourmasterUpgradeNode[] = [
  // ---- HULL ARMOR I-IV ----
  {
    id: 'hm-hull-1',
    name: 'Armored Hull I',
    tier: 1,
    category: 'hull-armor',
    legacyAliasId: 'upg-reinforced-hull',
    description: 'Iron-ribbed oak strakes adding +60 Max Hull HP and +1 Armor Node.',
    goldCost: 140,
    materialCost: [
      { itemId: 'driftwood', qty: 4 },
      { itemId: 'iron-ore', qty: 2 },
    ],
    effects: { maxHullBonus: 60, hullNodesBonus: 1 },
  },
  {
    id: 'hm-hull-2',
    name: 'Armored Hull II',
    tier: 2,
    category: 'hull-armor',
    legacyAliasId: 'upg-seastone-keel',
    description: 'Double-bolted timber bulwarks adding +90 Max Hull HP and +1 Armor Node.',
    goldCost: 320,
    materialCost: [
      { itemId: 'driftwood', qty: 6 },
      { itemId: 'iron-ore', qty: 4 },
    ],
    requiresUpgradeId: 'hm-hull-1',
    effects: { maxHullBonus: 90, hullNodesBonus: 1 },
  },
  {
    id: 'hm-hull-3',
    name: 'Armored Hull III',
    tier: 3,
    category: 'hull-armor',
    description: 'Riveted iron belt plating adding +120 Max Hull HP and +1 Armor Node.',
    goldCost: 620,
    materialCost: [
      { itemId: 'driftwood', qty: 8 },
      { itemId: 'iron-ore', qty: 7 },
    ],
    requiresUpgradeId: 'hm-hull-2',
    effects: { maxHullBonus: 120, hullNodesBonus: 1 },
  },
  {
    id: 'hm-hull-4',
    name: 'Elite Armored Hull IV',
    tier: 4,
    category: 'hull-armor',
    description: 'Shipwreck-forged frigate armor (+160 Max Hull HP, +2 Armor Nodes). Requires Ultimate Plan.',
    goldCost: 1100,
    materialCost: [
      { itemId: 'driftwood', qty: 12 },
      { itemId: 'iron-ore', qty: 10 },
    ],
    requiresUpgradeId: 'hm-hull-3',
    requiresPlanItemId: 'plan-armored-hull-iv',
    effects: { maxHullBonus: 160, hullNodesBonus: 2 },
  },

  // ---- BROADSIDE CANNONS I-VI ----
  {
    id: 'hm-broadside-1',
    name: 'Broadside Cannons I',
    tier: 1,
    category: 'weapons',
    legacyAliasId: 'upg-bronze-cannons',
    description: '10-gun brass battery adding +8 Broadside Power.',
    goldCost: 150,
    materialCost: [{ itemId: 'iron-ore', qty: 3 }],
    effects: { broadsideDamageBonus: 8 },
  },
  {
    id: 'hm-broadside-2',
    name: 'Broadside Cannons II',
    tier: 2,
    category: 'weapons',
    description: '14-gun culverin row adding +10 Broadside Power.',
    goldCost: 290,
    materialCost: [
      { itemId: 'iron-ore', qty: 5 },
      { itemId: 'driftwood', qty: 3 },
    ],
    requiresUpgradeId: 'hm-broadside-1',
    effects: { broadsideDamageBonus: 10 },
  },
  {
    id: 'hm-broadside-3',
    name: 'Heated Broadside III',
    tier: 3,
    category: 'weapons',
    description: '18-gun battery with furnace-heated round shot (+12 Power & Burning).',
    goldCost: 480,
    materialCost: [
      { itemId: 'iron-ore', qty: 6 },
      { itemId: 'flame-stone', qty: 1 },
    ],
    requiresUpgradeId: 'hm-broadside-2',
    effects: { broadsideDamageBonus: 12, unlocksHeatedShot: true },
  },
  {
    id: 'hm-broadside-4',
    name: 'Broadside Cannons IV',
    tier: 4,
    category: 'weapons',
    description: '20-gun reinforced gundeck adding +14 Broadside Power.',
    goldCost: 720,
    materialCost: [
      { itemId: 'iron-ore', qty: 8 },
      { itemId: 'driftwood', qty: 5 },
    ],
    requiresUpgradeId: 'hm-broadside-3',
    effects: { broadsideDamageBonus: 14 },
  },
  {
    id: 'hm-broadside-5',
    name: 'Broadside Cannons V',
    tier: 5,
    category: 'weapons',
    description: '22-gun heavy demi-cannons adding +16 Broadside Power.',
    goldCost: 980,
    materialCost: [
      { itemId: 'iron-ore', qty: 10 },
      { itemId: 'flame-stone', qty: 2 },
    ],
    requiresUpgradeId: 'hm-broadside-4',
    effects: { broadsideDamageBonus: 16 },
  },
  {
    id: 'hm-broadside-6',
    name: 'Elite Broadside Cannons VI',
    tier: 6,
    category: 'weapons',
    description: '24-gun gilded flagship battery (+22 Broadside Power). Requires Ultimate Plan.',
    goldCost: 1450,
    materialCost: [
      { itemId: 'iron-ore', qty: 14 },
      { itemId: 'driftwood', qty: 8 },
    ],
    requiresUpgradeId: 'hm-broadside-5',
    requiresPlanItemId: 'plan-broadside-vi',
    effects: { broadsideDamageBonus: 22 },
  },

  // ---- HEAVY SHOT I-II ----
  {
    id: 'hm-heavy-1',
    name: 'Heavy Shot I',
    tier: 1,
    category: 'weapons',
    description: 'Un-aimed molten close-range broadside volleys (+14 Heavy Shot Power, cracks Weak Spots).',
    goldCost: 220,
    materialCost: [
      { itemId: 'iron-ore', qty: 4 },
      { itemId: 'flame-stone', qty: 1 },
    ],
    effects: { heavyShotDamageBonus: 14, maxHeavyAmmoBonus: 6 },
  },
  {
    id: 'hm-heavy-2',
    name: 'Elite Heavy Shot II',
    tier: 2,
    category: 'weapons',
    description: 'Searing twin-ball salvo (+22 Heavy Shot Power, +8 Heavy Ammo). Requires Ultimate Plan.',
    goldCost: 820,
    materialCost: [
      { itemId: 'iron-ore', qty: 9 },
      { itemId: 'flame-stone', qty: 2 },
    ],
    requiresUpgradeId: 'hm-heavy-1',
    requiresPlanItemId: 'plan-heavy-shot-ii',
    effects: { heavyShotDamageBonus: 22, maxHeavyAmmoBonus: 8 },
  },

  // ---- BOW CHASERS & DOUBLE SHOT ----
  {
    id: 'hm-bow-1',
    name: 'Bow Chasers I',
    tier: 1,
    category: 'weapons',
    description: 'Reinforced twin forward cannons (+10 Chain-Shot rigging damage & longer slow).',
    goldCost: 180,
    materialCost: [
      { itemId: 'iron-ore', qty: 3 },
      { itemId: 'sailcloth', qty: 1 },
    ],
    effects: { chainShotDamageBonus: 10 },
  },
  {
    id: 'hm-bow-2',
    name: 'Bow Chasers II & Double Shot',
    tier: 2,
    category: 'weapons',
    description: 'Unlocks alternate Double Shot bow volleys (+14 Bow Power, two roundshot salvos).',
    goldCost: 520,
    materialCost: [
      { itemId: 'iron-ore', qty: 6 },
      { itemId: 'driftwood', qty: 4 },
    ],
    requiresUpgradeId: 'hm-bow-1',
    effects: { chainShotDamageBonus: 14, unlocksDoubleShot: true },
  },

  // ---- AUXILIARY: MORTAR I-III, FIRE BARRELS I-II, SWIVEL I-III, RAM I-III ----
  {
    id: 'hm-mortar-1',
    name: 'Deck Mortar I',
    tier: 1,
    category: 'auxiliary',
    legacyAliasId: 'upg-heavy-mortar',
    description: 'Installs parabolic high-arc Mortar artillery for long-range sea barrages (+18 Mortar Power).',
    goldCost: 260,
    materialCost: [
      { itemId: 'iron-ore', qty: 4 },
      { itemId: 'flame-stone', qty: 1 },
    ],
    effects: { mortarDamageBonus: 18, unlocksMortar: true, maxMortarAmmoBonus: 6 },
  },
  {
    id: 'hm-mortar-2',
    name: 'Siege Mortar II',
    tier: 2,
    category: 'auxiliary',
    description: 'Twin-bore siege tubes (+22 Mortar Power, +4 Mortar Shells).',
    goldCost: 580,
    materialCost: [
      { itemId: 'iron-ore', qty: 7 },
      { itemId: 'flame-stone', qty: 2 },
    ],
    requiresUpgradeId: 'hm-mortar-1',
    effects: { mortarDamageBonus: 22, maxMortarAmmoBonus: 4 },
  },
  {
    id: 'hm-mortar-3',
    name: 'Elite Siege Mortar III',
    tier: 3,
    category: 'auxiliary',
    description: 'Devastating triple-shell bombardment (+30 Mortar Power, +6 Mortar Shells). Requires Ultimate Plan.',
    goldCost: 1050,
    materialCost: [
      { itemId: 'iron-ore', qty: 11 },
      { itemId: 'flame-stone', qty: 3 },
    ],
    requiresUpgradeId: 'hm-mortar-2',
    requiresPlanItemId: 'plan-mortar-iii',
    effects: { mortarDamageBonus: 30, maxMortarAmmoBonus: 6 },
  },
  {
    id: 'hm-barrels-1',
    name: 'Barrel Launcher I',
    tier: 1,
    category: 'auxiliary',
    description: 'Stern powder-keg rack dropping floating proximity mines (+14 Barrel Power).',
    goldCost: 160,
    materialCost: [
      { itemId: 'driftwood', qty: 4 },
      { itemId: 'flame-stone', qty: 1 },
    ],
    effects: { fireBarrelDamageBonus: 14, maxBarrelAmmoBonus: 4 },
  },
  {
    id: 'hm-barrels-2',
    name: 'Cluster Barrel Launcher II',
    tier: 2,
    category: 'auxiliary',
    description: 'Drops 3-barrel spread across your wake (+18 Barrel Power, +6 Barrels).',
    goldCost: 460,
    materialCost: [
      { itemId: 'driftwood', qty: 7 },
      { itemId: 'flame-stone', qty: 2 },
    ],
    requiresUpgradeId: 'hm-barrels-1',
    effects: { fireBarrelDamageBonus: 18, maxBarrelAmmoBonus: 6, unlocksBarrelCluster: true },
  },
  {
    id: 'hm-swivel-1',
    name: 'Swivel Guns I',
    tier: 1,
    category: 'auxiliary',
    description: 'Rail-mounted precision swivels (+10 Weak-Spot damage & instant barrel intercept).',
    goldCost: 150,
    materialCost: [{ itemId: 'iron-ore', qty: 3 }],
    effects: { swivelDamageBonus: 10 },
  },
  {
    id: 'hm-swivel-2',
    name: 'Swivel Guns II',
    tier: 2,
    category: 'auxiliary',
    description: 'Rapid-lock twin swivels (+14 Weak-Spot damage).',
    goldCost: 420,
    materialCost: [{ itemId: 'iron-ore', qty: 6 }],
    requiresUpgradeId: 'hm-swivel-1',
    effects: { swivelDamageBonus: 14 },
  },
  {
    id: 'hm-swivel-3',
    name: 'Elite Swivel Guns III',
    tier: 3,
    category: 'auxiliary',
    description: 'Multi-target auto-locking brass swivels (+20 Weak-Spot damage). Requires Ultimate Plan.',
    goldCost: 840,
    materialCost: [{ itemId: 'iron-ore', qty: 9 }],
    requiresUpgradeId: 'hm-swivel-2',
    requiresPlanItemId: 'plan-swivel-iii',
    effects: { swivelDamageBonus: 20 },
  },
  {
    id: 'hm-ram-1',
    name: 'Ironclad Naval Ram I',
    tier: 1,
    category: 'auxiliary',
    legacyAliasId: 'upg-grappling-ram',
    description: 'Reinforced prow beak (+24 Ram Damage, +12m Grapple Range).',
    goldCost: 190,
    materialCost: [
      { itemId: 'iron-ore', qty: 3 },
      { itemId: 'driftwood', qty: 3 },
    ],
    effects: { ramDamageBonus: 24, grappleRangeBonus: 12 },
  },
  {
    id: 'hm-ram-2',
    name: 'Naval Ram II',
    tier: 2,
    category: 'auxiliary',
    description: 'Spiked steel prow (+32 Ram Damage, guarantees exposed Weak Spot on impact).',
    goldCost: 490,
    materialCost: [
      { itemId: 'iron-ore', qty: 6 },
      { itemId: 'driftwood', qty: 5 },
    ],
    requiresUpgradeId: 'hm-ram-1',
    effects: { ramDamageBonus: 32, grappleRangeBonus: 4 },
  },
  {
    id: 'hm-ram-3',
    name: 'Elite Naval Ram III',
    tier: 3,
    category: 'auxiliary',
    description: 'Gilded dreadnought prow (+45 Ram Damage). Requires Ultimate Plan.',
    goldCost: 920,
    materialCost: [
      { itemId: 'iron-ore', qty: 10 },
      { itemId: 'driftwood', qty: 7 },
    ],
    requiresUpgradeId: 'hm-ram-2',
    requiresPlanItemId: 'plan-ram-iii',
    effects: { ramDamageBonus: 45, grappleRangeBonus: 6 },
  },

  // ---- STORAGE, SAILS, CREW QUARTERS & DIVING BELL ----
  {
    id: 'hm-sails-1',
    name: 'Storm-Weave Canvas Sails',
    tier: 1,
    category: 'storage-exploration',
    legacyAliasId: 'upg-storm-sails',
    description: 'High-camber hemp sails (+5 knots speed & sharper Tactical Pivot recovery).',
    goldCost: 160,
    materialCost: [
      { itemId: 'sailcloth', qty: 2 },
      { itemId: 'driftwood', qty: 2 },
    ],
    effects: { speedBonus: 5 },
  },
  {
    id: 'hm-quarters-1',
    name: 'Crew Quarters I',
    tier: 1,
    category: 'storage-exploration',
    description: 'Expanded hammocks & arms locker (+1 Boarding Strength & Morale pressure).',
    goldCost: 240,
    materialCost: [
      { itemId: 'driftwood', qty: 5 },
      { itemId: 'sailcloth', qty: 2 },
    ],
    effects: { boardingAllyBonus: 1 },
  },
  {
    id: 'hm-quarters-2',
    name: 'Crew Quarters II',
    tier: 2,
    category: 'storage-exploration',
    description: 'Veteran pirate berths (+2 Boarding Strength & faster pre-boarding swivel reload).',
    goldCost: 580,
    materialCost: [
      { itemId: 'driftwood', qty: 8 },
      { itemId: 'sailcloth', qty: 4 },
    ],
    requiresUpgradeId: 'hm-quarters-1',
    effects: { boardingAllyBonus: 2 },
  },
  {
    id: 'hm-storage-1',
    name: 'Munitions Storage I',
    tier: 1,
    category: 'storage-exploration',
    description: 'Expanded powder magazine (+6 Heavy Shot, +4 Mortar, +4 Fire Barrels capacity).',
    goldCost: 220,
    materialCost: [
      { itemId: 'driftwood', qty: 4 },
      { itemId: 'sailcloth', qty: 2 },
    ],
    effects: { maxHeavyAmmoBonus: 6, maxMortarAmmoBonus: 4, maxBarrelAmmoBonus: 4 },
  },
  {
    id: 'hm-storage-2',
    name: 'Munitions Storage II',
    tier: 2,
    category: 'storage-exploration',
    description: 'Armored flagship magazine (+10 Heavy Shot, +6 Mortar, +6 Fire Barrels capacity).',
    goldCost: 540,
    materialCost: [
      { itemId: 'driftwood', qty: 6 },
      { itemId: 'iron-ore', qty: 4 },
    ],
    requiresUpgradeId: 'hm-storage-1',
    effects: { maxHeavyAmmoBonus: 10, maxMortarAmmoBonus: 6, maxBarrelAmmoBonus: 6 },
  },
  {
    id: 'hm-diving-bell',
    name: 'Brass Diving Bell',
    tier: 1,
    category: 'storage-exploration',
    description: 'Unlocks deep-sea Shipwreck Dive Sites across the Suncrest Sea to salvage Ultimate Plans & sunken Reales.',
    goldCost: 350,
    materialCost: [
      { itemId: 'iron-ore', qty: 4 },
      { itemId: 'sailcloth', qty: 2 },
    ],
    effects: { unlocksDivingBell: true },
  },
];

export const SHIPWRECK_DIVE_SITES: ShipwreckDiveSite[] = [
  {
    id: 'wreck-golden-marlin',
    name: 'Wreck of the Golden Marlin',
    regionLabel: 'Southwest of Windward Cay',
    x: -138,
    z: 112,
    depthMeters: 34,
    planItemId: 'plan-armored-hull-iv',
    planName: 'Ultimate Plan: Elite Armored Hull',
    goldReward: 240,
    loot: [
      { itemId: 'iron-ore', qty: 4 },
      { itemId: 'rum', qty: 2 },
    ],
  },
  {
    id: 'wreck-sovereign',
    name: 'Sunken Frigate Sovereign',
    regionLabel: 'East Channel off Saltspire',
    x: 315,
    z: -26,
    depthMeters: 48,
    planItemId: 'plan-broadside-vi',
    planName: 'Ultimate Plan: Elite Broadside Cannons',
    goldReward: 280,
    loot: [
      { itemId: 'iron-ore', qty: 5 },
      { itemId: 'sugar', qty: 2 },
    ],
  },
  {
    id: 'wreck-iron-gale',
    name: 'Reef of the Iron Gale',
    regionLabel: 'Central Suncrest Trench',
    x: -55,
    z: -188,
    depthMeters: 42,
    planItemId: 'plan-mortar-iii',
    planName: 'Ultimate Plan: Elite Siege Mortar',
    goldReward: 260,
    loot: [
      { itemId: 'flame-stone', qty: 2 },
      { itemId: 'iron-ore', qty: 3 },
    ],
  },
  {
    id: 'wreck-crimson-galleon',
    name: 'Crimson Galleon Grave',
    regionLabel: 'Western Coral Shallows',
    x: -298,
    z: -24,
    depthMeters: 38,
    planItemId: 'plan-heavy-shot-ii',
    planName: 'Ultimate Plan: Elite Heavy Shot',
    goldReward: 230,
    loot: [
      { itemId: 'driftwood', qty: 6 },
      { itemId: 'rum', qty: 3 },
    ],
  },
  {
    id: 'wreck-abyssal-ram',
    name: 'Abyssal Dreadnought Prow',
    regionLabel: 'North Sea-Gate Approach',
    x: 155,
    z: -515,
    depthMeters: 56,
    planItemId: 'plan-ram-iii',
    planName: 'Ultimate Plan: Elite Naval Ram',
    goldReward: 270,
    loot: [
      { itemId: 'iron-ore', qty: 5 },
      { itemId: 'sailcloth', qty: 3 },
    ],
  },
  {
    id: 'wreck-admirals-vault',
    name: "Admiral's Vault Wreck",
    regionLabel: 'Far Northern Bastion Shelf',
    x: -135,
    z: -255,
    depthMeters: 62,
    planItemId: 'plan-swivel-iii',
    planName: 'Ultimate Plan: Elite Swivel Guns',
    goldReward: 310,
    loot: [
      { itemId: 'iron-ore', qty: 6 },
      { itemId: 'sugar', qty: 3 },
    ],
  },
];

/** Checks whether an upgrade (or its legacy alias) is installed on the player's ship */
export function isHarbourmasterUpgradeInstalled(
  installedIds: string[],
  node: HarbourmasterUpgradeNode,
): boolean {
  if (installedIds.includes(node.id)) return true;
  if (node.legacyAliasId && installedIds.includes(node.legacyAliasId)) return true;
  return false;
}

/** Validates prerequisites, Ultimate Plans, Gold, and material costs for a Harbourmaster upgrade */
export function canPurchaseHarbourmasterUpgrade(params: {
  upgradeId: string;
  installedIds: string[];
  gold: number;
  inventory: Record<string, number>;
}): { ok: boolean; reason: string; node?: HarbourmasterUpgradeNode } {
  const node = HARBOURMASTER_TECH_TREE.find((n) => n.id === params.upgradeId);
  if (!node) return { ok: false, reason: 'Unknown Harbourmaster upgrade.' };
  if (isHarbourmasterUpgradeInstalled(params.installedIds, node)) {
    return { ok: false, reason: `${node.name} is already installed.`, node };
  }
  if (node.requiresUpgradeId) {
    const reqNode = HARBOURMASTER_TECH_TREE.find((n) => n.id === node.requiresUpgradeId);
    if (reqNode && !isHarbourmasterUpgradeInstalled(params.installedIds, reqNode)) {
      return { ok: false, reason: `Requires ${reqNode.name} first.`, node };
    }
  }
  if (node.requiresPlanItemId && (params.inventory[node.requiresPlanItemId] ?? 0) < 1) {
    return {
      ok: false,
      reason: `Requires shipwreck Ultimate Plan (${node.requiresPlanItemId.replace('plan-', '').replace(/-/g, ' ')}).`,
      node,
    };
  }
  if (params.gold < node.goldCost) {
    return { ok: false, reason: `Need ${node.goldCost}G Reales (have ${params.gold}G).`, node };
  }
  for (const mat of node.materialCost) {
    const have = params.inventory[mat.itemId] ?? 0;
    if (have < mat.qty) {
      return { ok: false, reason: `Need ${mat.qty}x ${mat.itemId} (have ${have}).`, node };
    }
  }
  return { ok: true, reason: 'Ready to install.', node };
}

/** Computes complete Dawnbreaker open-sea combat capabilities from installed upgrades + crew passives */
export function computeShipyardNavalProfile(params: {
  baseHull?: number;
  baseSpeed?: number;
  baseCannonPower?: number;
  installedUpgrades: string[];
  crewBonuses: {
    speedPct?: number;
    extraHull?: number;
    cannonBonus?: number;
    moralePct?: number;
  };
}): ComputedShipyardProfile {
  let maxHull = (params.baseHull ?? 160) + (params.crewBonuses.extraHull ?? 0);
  let hullNodes = 4;
  let baseSpeed = params.baseSpeed ?? 16;
  let broadsideDamage = (params.baseCannonPower ?? 18) + (params.crewBonuses.cannonBonus ?? 0);
  let heavyShotDamage = 28;
  let chainShotDamage = 14;
  let fireBarrelDamage = 22;
  let mortarDamage = 34;
  let swivelDamage = 18;
  let ramDamage = 26;
  let grappleRange = 28;
  let boardingAllyBonus = 0;
  let maxHeavyAmmo = 10;
  let maxMortarAmmo = 8;
  let maxBarrelAmmo = 8;
  let hasDivingBell = false;
  let hasDoubleShot = false;
  let hasHeatedShot = false;
  let hasBarrelCluster = false;
  let hasMortar = true; // Base swivel mortar available on Dawnbreaker; upgrades supercharge it

  for (const node of HARBOURMASTER_TECH_TREE) {
    if (!isHarbourmasterUpgradeInstalled(params.installedUpgrades, node)) continue;
    const fx = node.effects;
    maxHull += fx.maxHullBonus ?? 0;
    hullNodes += fx.hullNodesBonus ?? 0;
    baseSpeed += fx.speedBonus ?? 0;
    broadsideDamage += fx.broadsideDamageBonus ?? 0;
    heavyShotDamage += fx.heavyShotDamageBonus ?? 0;
    chainShotDamage += fx.chainShotDamageBonus ?? 0;
    fireBarrelDamage += fx.fireBarrelDamageBonus ?? 0;
    mortarDamage += fx.mortarDamageBonus ?? 0;
    swivelDamage += fx.swivelDamageBonus ?? 0;
    ramDamage += fx.ramDamageBonus ?? 0;
    grappleRange += fx.grappleRangeBonus ?? 0;
    boardingAllyBonus += fx.boardingAllyBonus ?? 0;
    maxHeavyAmmo += fx.maxHeavyAmmoBonus ?? 0;
    maxMortarAmmo += fx.maxMortarAmmoBonus ?? 0;
    maxBarrelAmmo += fx.maxBarrelAmmoBonus ?? 0;
    if (fx.unlocksDivingBell) hasDivingBell = true;
    if (fx.unlocksDoubleShot) hasDoubleShot = true;
    if (fx.unlocksHeatedShot) hasHeatedShot = true;
    if (fx.unlocksBarrelCluster) hasBarrelCluster = true;
    if (fx.unlocksMortar) hasMortar = true;
  }

  const speedWithCrew = Math.round(baseSpeed * (1 + (params.crewBonuses.speedPct ?? 0) / 100));
  const boardingStrengthBonus = Math.min(8, Math.floor((grappleRange - 28) / 4) + boardingAllyBonus * 2);
  const powerRating = Math.round(
    maxHull * 0.55 +
      broadsideDamage * 3.1 +
      heavyShotDamage * 1.4 +
      mortarDamage * 1.3 +
      swivelDamage * 1.1 +
      speedWithCrew * 1.8,
  );

  return {
    maxHull,
    hullNodes: Math.min(10, hullNodes),
    baseSpeed: speedWithCrew,
    broadsideDamage,
    heavyShotDamage,
    chainShotDamage,
    fireBarrelDamage,
    mortarDamage,
    swivelDamage,
    ramDamage,
    grappleRange,
    boardingStrengthBonus,
    boardingAllyBonus,
    maxHeavyAmmo,
    maxMortarAmmo,
    maxBarrelAmmo,
    hasDivingBell,
    hasDoubleShot,
    hasHeatedShot,
    hasBarrelCluster,
    hasMortar,
    powerRating,
  };
}
