/**
 * ============================================================================
 * DATA-DRIVEN GAME DATABASE SCHEMA
 * ============================================================================
 * All gameplay content (islands, crew, factions, enemies, weapons, items,
 * powers, quests, bounties) is separated from 3D rendering code.
 *
 * EXPANSION GUIDE — Where to add new content:
 *  - More Islands:    /src/data/islands.json
 *  - More Crew:       /src/data/crew.json
 *  - More Powers:     /src/data/powers.json
 *  - More Weapons:    /src/data/weapons.json
 *  - More Items/Food: /src/data/items.json
 *  - More Quests:     /src/data/quests.json
 *  - More Factions:   /src/data/factions.json
 *  - More Enemies:    /src/data/enemies.json
 *  - Bounty Tiers:    /src/data/bounties.json
 *
 * You can also replace the entire dataset at runtime using the in-game
 * "Data / Save -> Import JSON Database" tool or `importGameDatabaseJson()`.
 */

export type IslandControlState =
  | 'neutral'
  | 'allied'
  | 'contested'
  | 'pirate-held'
  | 'navy-held';

export type BiomeType =
  | 'tropical-cove'
  | 'craggy-outpost'
  | 'coral-atoll'
  | 'volcanic-reef'
  | 'limestone-fortress';

export type WeatherState = 'clear' | 'breezy' | 'squall' | 'fog';

export type CrewRole =
  | 'captain'
  | 'swordsman'
  | 'navigator'
  | 'cook'
  | 'shipwright'
  | 'doctor'
  | 'sniper'
  | 'musician';

export type PowerCategory =
  | 'fruit'
  | 'willpower'
  | 'weapon-technique'
  | 'crew-combo';

export type EnemyAIArchetype =
  | 'rusher'
  | 'ranged'
  | 'commander'
  | 'bruiser'
  | 'flanker';

export type StatusEffectId =
  | 'burning'
  | 'stunned'
  | 'bolstered'
  | 'guarded'
  | 'bleeding';

export interface Vec3Tuple {
  x: number;
  y: number;
  z: number;
}

export interface IslandResourceSpawn {
  id: string;
  itemId: string;
  label: string;
  offsetX: number;
  offsetZ: number;
  yieldQty: number;
}

export interface IslandLandmark {
  id: string;
  name: string;
  type: 'lighthouse' | 'watchtower' | 'drydock' | 'obsidian-arch' | 'sea-gate';
  description: string;
  offsetX: number;
  offsetZ: number;
  xpReward: number;
}

export interface IslandBuilding {
  id: string;
  name: string;
  kind: 'tavern' | 'workshop' | 'house' | 'barracks' | 'market';
  offsetX: number;
  offsetZ: number;
  rotationY: number;
}

export interface IslandChest {
  id: string;
  name: string;
  offsetX: number;
  offsetZ: number;
  loot: Array<{ itemId: string; qty: number }>;
  goldReward: number;
}

export interface IslandData {
  id: string;
  name: string;
  seaRegion: string;
  biome: BiomeType;
  dangerLevel: number;
  factionControl: IslandControlState;
  controllingFactionId: string;
  reputation: number;
  taxRate: number;
  seed: number;
  radius: number;
  maxElevation: number;
  travelPosition: Vec3Tuple;
  dockOffset: { x: number; z: number; yaw: number };
  landingZoneOffset: { x: number; z: number };
  hasCraftingBench?: boolean;
  craftingOffset?: { x: number; z: number };
  hasCookingPot?: boolean;
  cookingOffset?: { x: number; z: number };
  hasBuildZone?: boolean;
  buildZoneOffset?: { x: number; z: number; radius: number };
  recruitableCrewId?: string;
  recruitOffset?: { x: number; z: number };
  encounterId?: string;
  enemySpawnOffset?: { x: number; z: number };
  resources: IslandResourceSpawn[];
  landmarks: IslandLandmark[];
  buildings: IslandBuilding[];
  chests: IslandChest[];
  questHooks: string[];
  description: string;
  palette: {
    sand: string;
    grass: string;
    rock: string;
    foliage: string;
    accent: string;
  };
}

export interface FactionData {
  id: string;
  name: string;
  type: 'pirates' | 'navy' | 'civilians' | 'merchants' | 'rival-crew';
  color: string;
  bannerSymbol: string;
  standing: number; // -100 hostile to +100 allied
  description: string;
  taxModifier: number;
}

export interface CharacterStats {
  hp: number;
  maxHp: number;
  stamina: number;
  maxStamina: number;
  strength: number;
  speed: number;
  defense: number;
  willpower: number;
  powerMastery: number;
  bounty: number;
}

export interface CrewMemberData {
  id: string;
  name: string;
  epithet: string;
  role: CrewRole;
  recruited: boolean;
  homeIslandId: string;
  recruitCostGold: number;
  level: number;
  xp: number;
  loyalty: number; // 0-100
  stats: CharacterStats;
  weaponId: string;
  skills: string[]; // Power IDs
  shipBonus: {
    label: string;
    stat: 'speed' | 'hull' | 'cannon' | 'yield' | 'heal' | 'morale';
    value: number;
  };
  appearance: {
    coatColor: string;
    accentColor: string;
    hatStyle: 'straw' | 'tricorn' | 'bandana' | 'goggles' | 'cap';
  };
  bio: string;
}

export interface EnemyData {
  id: string;
  name: string;
  factionId: string;
  archetype: EnemyAIArchetype;
  dangerTier: number;
  stats: CharacterStats;
  attackDice: string; // e.g. "1d8+3"
  attackRange: number;
  bountyIncrease: number;
  xpReward: number;
  goldDrop: number;
  lootTable: Array<{ itemId: string; qty: number }>;
  coatColor: string;
  accentColor: string;
}

export interface EncounterData {
  id: string;
  name: string;
  islandId: string;
  description: string;
  enemyIds: string[];
  victoryControlShift?: IslandControlState;
  victoryReputationGain: number;
  bountyReward: number;
}

export interface WeaponData {
  id: string;
  name: string;
  kind: 'melee' | 'ranged' | 'heavy';
  damageDice: string;
  range: number;
  attackBonus: number;
  staminaCost: number;
  fuseSlotItemId: string | null;
  fusedBonusDamage?: number;
  fusedStatus?: StatusEffectId;
  craftRecipe?: Array<{ itemId: string; qty: number }>;
  description: string;
}

export interface ItemData {
  id: string;
  name: string;
  category: 'material' | 'food' | 'fuse' | 'ship-part' | 'treasure';
  description: string;
  value: number;
  healHp?: number;
  restoreStamina?: number;
  loyaltyBonus?: number;
  fuseDamageBonus?: number;
  fuseStatus?: StatusEffectId;
  cookRecipe?: Array<{ itemId: string; qty: number }>;
}

export interface PowerData {
  id: string;
  name: string;
  category: PowerCategory;
  actionType: 'action' | 'bonus' | 'reaction';
  range: number;
  staminaCost: number;
  damageDice: string;
  scalingStat: 'strength' | 'willpower' | 'powerMastery' | 'speed';
  statusEffect?: StatusEffectId;
  healAmount?: number;
  aoeRadius?: number;
  requiredRole?: CrewRole;
  description: string;
}

export interface QuestObjective {
  id: string;
  label: string;
  type: 'gather' | 'recruit' | 'craft' | 'cook' | 'build' | 'combat' | 'control' | 'discover';
  targetId?: string;
  requiredCount: number;
  currentCount: number;
}

export interface QuestData {
  id: string;
  title: string;
  islandId: string;
  giver: string;
  status: 'available' | 'active' | 'completed';
  description: string;
  objectives: QuestObjective[];
  rewards: {
    gold: number;
    xp: number;
    bounty: number;
    reputation: number;
  };
}

export interface BountyTierData {
  id: string;
  title: string;
  minBounty: number;
  patrolAggroRadius: number;
  patrolSpeedMultiplier: number;
  navyReinforcements: number;
  description: string;
}

export interface BuildableBlueprint {
  id: 'ramp' | 'bridge' | 'raft' | 'trap' | 'barricade' | 'tower';
  name: string;
  description: string;
  size: { x: number; y: number; z: number };
  floatsOnWater: boolean;
  grantsCover: boolean;
  cost: Array<{ itemId: string; qty: number }>;
  color: string;
}

export interface ShipUpgradeData {
  id: string;
  name: string;
  slot: 'hull' | 'sails' | 'cannons';
  bonusValue: number;
  description: string;
  cost: Array<{ itemId: string; qty: number }>;
}

export interface GameDatabase {
  version: string;
  seaRegionName: string;
  islands: IslandData[];
  factions: FactionData[];
  crew: CrewMemberData[];
  enemies: EnemyData[];
  encounters: EncounterData[];
  weapons: WeaponData[];
  items: ItemData[];
  powers: PowerData[];
  quests: QuestData[];
  bounties: BountyTierData[];
  buildables: BuildableBlueprint[];
  shipUpgrades: ShipUpgradeData[];
}

export function validateGameDatabase(raw: unknown): { ok: true; data: GameDatabase } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Database JSON must be an object.' };
  }
  const obj = raw as Partial<GameDatabase>;
  const requiredArrays: Array<keyof GameDatabase> = [
    'islands',
    'factions',
    'crew',
    'enemies',
    'encounters',
    'weapons',
    'items',
    'powers',
    'quests',
    'bounties',
  ];
  for (const key of requiredArrays) {
    if (!Array.isArray(obj[key])) {
      return { ok: false, error: `Missing or invalid array field "${String(key)}" in database JSON.` };
    }
  }
  if ((obj.islands?.length ?? 0) < 1) {
    return { ok: false, error: 'Database must define at least 1 island.' };
  }
  if ((obj.crew?.length ?? 0) < 1) {
    return { ok: false, error: 'Database must define at least 1 captain/crew entry.' };
  }
  return { ok: true, data: obj as GameDatabase };
}
