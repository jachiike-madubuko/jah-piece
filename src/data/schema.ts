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
  | 'musician'
  | 'helmsman';

export type FightingStyleId =
  | 'gale-oathblade'
  | 'twin-tide-bladesman'
  | 'weather-mage'
  | 'hearth-striker'
  | 'keel-bulwark'
  | 'tide-mender'
  | 'crows-nest-marksman'
  | 'shanty-weaver';

export const ROLE_TO_DEFAULT_STYLE: Record<Exclude<CrewRole, 'helmsman'>, FightingStyleId> = {
  captain: 'gale-oathblade',
  swordsman: 'twin-tide-bladesman',
  navigator: 'weather-mage',
  cook: 'hearth-striker',
  shipwright: 'keel-bulwark',
  doctor: 'tide-mender',
  sniper: 'crows-nest-marksman',
  musician: 'shanty-weaver',
};

const VALID_FIGHTING_STYLE_SET = new Set<string>(Object.values(ROLE_TO_DEFAULT_STYLE));
const warnedFallbackRoles = new Set<string>();

export function resolveFightingStyle(
  member: { role?: CrewRole | string; fightingStyle?: FightingStyleId | string } | null | undefined,
): FightingStyleId {
  if (!member) return 'gale-oathblade';
  if (member.fightingStyle && VALID_FIGHTING_STYLE_SET.has(member.fightingStyle)) {
    return member.fightingStyle as FightingStyleId;
  }
  const roleKey = member.role as Exclude<CrewRole, 'helmsman'>;
  if (roleKey && roleKey in ROLE_TO_DEFAULT_STYLE) {
    return ROLE_TO_DEFAULT_STYLE[roleKey];
  }
  const rawRole = String(member.role ?? 'unknown');
  if (!warnedFallbackRoles.has(rawRole)) {
    warnedFallbackRoles.add(rawRole);
    if (typeof console !== 'undefined' && typeof console.warn === 'function') {
      console.warn(
        `[fightingStyle] Crew role "${rawRole}" has no coupled fightingStyle; defaulting to "gale-oathblade".`,
      );
    }
  }
  return 'gale-oathblade';
}

export type ComboTag = 'primer' | 'detonator' | 'enabler' | 'amplifier';
export type EngagementBand = 'melee' | 'mid' | 'long';
export type ClassResourceKind = 'meter' | 'charges' | 'beat-track';
export type WeaponReachClass = 'hand' | 'sword' | 'staff' | 'spear';
export type StrikeShape = 'wide' | 'narrow';
export type AimMode = 'free-aim' | 'target-lock';
export type OpenWorldHitShape =
  | 'melee-arc'
  | 'cone'
  | 'projectile'
  | 'beam'
  | 'zone'
  | 'aura'
  | 'self-buff';

export interface ClassResourceDef {
  id: string;
  label: string;
  kind: ClassResourceKind;
  max: number;
  start: number;
  decayPerSecond?: number;
  decayDelaySeconds?: number;
  turnRegen?: number;
  stillGainPerSecond?: number;
  highGroundGainPerSecond?: number;
  moveDrainPerSecond?: number;
  color: string;
}

export interface ClassResourceRuntime {
  id: string;
  label: string;
  kind: ClassResourceKind;
  value: number;
  max: number;
  color: string;
  lastBeatTime?: number;
  decaying?: boolean;
}

export interface MeleeProfile {
  reachClass: WeaponReachClass;
  strikeShape: StrikeShape;
  reach: number;
  arcDeg: number;
  halfArcRad: number;
}

export interface OpenWorldPowerProfile {
  hitShape: OpenWorldHitShape;
  strikeShape?: StrikeShape;
  aim?: {
    beamHalfWidth?: number;
    requiresLockInTargetLock?: boolean;
    minRange?: number;
  };
  cooldownSeconds: number;
  chargeSeconds?: number;
  cancelOnMove?: boolean;
  dashDistance?: number;
  radius?: number;
  coneArcDeg?: number;
  zoneDurationSeconds?: number;
  resourceCost?: number;
  resourceGain?: number;
  cleanseStatuses?: StatusEffectId[];
  requiresHeightAdvantage?: boolean;
  grantsRiposte?: boolean;
  tauntRadius?: number;
  spawnsCover?: boolean;
}

export interface TurnBasedPowerProfile {
  cooldownTurns: number;
  resourceCost?: number;
  resourceGain?: number;
  cleanseStatuses?: StatusEffectId[];
  movementBonus?: number;
  grantsRiposte?: boolean;
  spawnsCover?: boolean;
  autoCritIfMarkedAndHighGround?: boolean;
  allyHitBonus?: number;
  damageReductionPct?: number;
  uniqueMark?: boolean;
  scalesWithAllies?: boolean;
}

export interface ClassKitData {
  id: FightingStyleId;
  name: string;
  defaultShipRole: Exclude<CrewRole, 'helmsman'>;
  tagline: string;
  preferredWeaponReach: WeaponReachClass;
  engagementBand: EngagementBand;
  comboRole: ComboTag;
  resource: ClassResourceDef;
  basicPowerId: string;
  signaturePowerIds: [string, string];
  burstPowerId: string;
  passiveSummary: string;
  accentColor: string;
}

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
  | 'bleeding'
  | 'primed'
  | 'marked'
  | 'resonating'
  | 'braced';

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

export type SeasonId = 'spring' | 'summer' | 'autumn' | 'winter';

export type CrewMotiveTrait = 'greed' | 'honor' | 'curiosity' | 'vengeance' | 'mercy' | 'glory';

export type IslandTemptationTag = 'gold' | 'duel' | 'lore' | 'relic' | 'feast' | 'contraband';

export interface IslandSeasonProfile {
  mode: 'single' | 'split';
  primarySeason: SeasonId;
  secondarySeason?: SeasonId;
  /** Angle in radians defining the dividing line across the island for split-season climates */
  splitAxisAngle?: number;
  label: string;
}

export interface IslandZoneData {
  id: string;
  name: string;
  offsetX: number;
  offsetZ: number;
  radius: number;
  season: SeasonId;
  stealthRisk: 'low' | 'medium' | 'high';
  temptationTags: IslandTemptationTag[];
  description: string;
}

export interface CrewAutonomyProfile {
  motiveTrait: CrewMotiveTrait;
  personalQuestTitle: string;
  personalQuestGoal: string;
  personalQuestTargetIslandId: string;
  temptationTag: IslandTemptationTag;
  /** 0..100 baseline drive to act independently */
  baseIndependence: number;
  /** 0..100 discipline to preserve party stealth cover when splitting off */
  stealthDiscipline: number;
}

export interface IslandData {
  id: string;
  name: string;
  seaRegion: string;
  biome: BiomeType;
  seasonProfile?: IslandSeasonProfile;
  zones?: IslandZoneData[];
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
  fightingStyle?: FightingStyleId;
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
  autonomyProfile?: CrewAutonomyProfile;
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
  reachClass?: WeaponReachClass;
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
  requiredFightingStyle?: FightingStyleId;
  kitSlot?: 'basic' | 'sigA' | 'sigB' | 'burst';
  comboTag?: ComboTag;
  detonatesStatuses?: StatusEffectId[];
  openWorld?: OpenWorldPowerProfile;
  turnBased?: TurnBasedPowerProfile;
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
  slot: 'hull' | 'sails' | 'cannons' | 'boarding';
  bonusValue: number;
  description: string;
  cost: Array<{ itemId: string; qty: number }>;
}

export type OdaPhaseKind =
  | 'land'
  | 'explore'
  | 'meet_core_cast'
  | 'learn_wound'
  | 'bond'
  | 'villain_targets_crew'
  | 'crew_split'
  | 'first_loss'
  | 'flashback'
  | 'regroup'
  | 'parallel_fights'
  | 'captain_fight'
  | 'resolution'
  | 'feast'
  | 'world_reaction'
  | 'departure';

export type StoryTargetKind =
  | 'island'
  | 'faction'
  | 'character'
  | 'encounter'
  | 'quest'
  | 'power'
  | 'item'
  | 'sea_route'
  | 'poneglyph_clue'
  | 'arc'
  | 'beat'
  | 'flag'
  | 'rival_crew'
  | 'ship_upgrade';

export type StoryConditionKind =
  | 'beat_done'
  | 'flag_set'
  | 'crew_recruited'
  | 'encounter_cleared'
  | 'island_visited'
  | 'bounty_min'
  | 'clue_deciphered'
  | 'wound_resolved'
  | 'relationship_min'
  | 'arc_outcome';

export interface BeatCondition {
  id: string;
  kind: StoryConditionKind;
  targetKind: StoryTargetKind;
  targetId: string;
  minValue?: number;
  label: string;
}

export type StoryEffectKind =
  | 'set_flag'
  | 'relationship_delta'
  | 'reputation_delta'
  | 'bounty_delta'
  | 'gold_delta'
  | 'unlock_route'
  | 'unlock_island'
  | 'island_control'
  | 'start_quest'
  | 'start_questline'
  | 'spawn_encounter'
  | 'arc_outcome'
  | 'resolve_wound'
  | 'align_dream'
  | 'payoff_foreshadow'
  | 'grant_clue'
  | 'rivalry_delta';

export interface BeatEffect {
  id: string;
  kind: StoryEffectKind;
  targetKind: StoryTargetKind;
  targetId: string;
  value?: number;
  stringValue?: string;
  axis?: 'trust' | 'respect' | 'loyalty' | 'rivalry' | 'fear';
  label: string;
}

export interface StoryTargetKindEntry {
  kind: StoryTargetKind;
  tableName: string;
  description: string;
}

export interface StorySagaData {
  id: string;
  title: string;
  subtitle: string;
  goalKind: 'form_crew' | 'liberate_region' | 'find_poneglyph' | 'confront_emperor';
  primaryEnemyFactionId: string;
  primaryEnemyName: string;
  destinationIslandId: string;
  theme: string;
  summary: string;
}

export interface ArcPhaseData {
  id: string;
  arcId: string;
  phaseKind: OdaPhaseKind;
  order: number;
  title: string;
  summary: string;
  required: boolean;
}

export interface StorySkillCheck {
  stat: 'strength' | 'speed' | 'willpower' | 'powerMastery';
  dc: number;
  label: string;
}

export interface StoryChoiceData {
  id: string;
  label: string;
  tagline: string;
  consequenceSummary: string;
  tone: 'liberate' | 'ally' | 'occupy' | 'bold' | 'tactical';
  requiredCrewRole?: CrewRole;
  requiredPowerId?: string;
  requiredItemId?: string;
  skillCheck?: StorySkillCheck;
  effects: BeatEffect[];
}

export interface StoryBeatData {
  id: string;
  arcId: string;
  phaseId: string;
  phaseKind: OdaPhaseKind;
  order: number;
  title: string;
  speaker: string;
  speakerRole: string;
  locationIslandId: string;
  districtZoneId?: string;
  narrative: string;
  subtext?: string;
  encounterId?: string;
  allowFirstLossAdvance?: boolean;
  firstLossFlagId?: string;
  firstLossClueNote?: string;
  woundId?: string;
  crewSplitGroupIds?: string[];
  matchupIds?: string[];
  conditions: BeatCondition[];
  effects: BeatEffect[];
  choices: StoryChoiceData[];
}

export interface ArcAntagonistData {
  id: string;
  arcId: string;
  name: string;
  epithet: string;
  factionId: string;
  rank: 'arc_boss' | 'lieutenant' | 'enforcer' | 'rival_captain';
  ideology: string;
  weaknessHint: string;
  encounterId?: string;
}

export interface ArcFightMatchupData {
  id: string;
  arcId: string;
  crewCharacterId: string;
  crewRole: CrewRole;
  antagonistId: string;
  arenaLabel: string;
  themeNote: string;
  fightKind: 'parallel' | 'captain_duel';
}

export interface CrewSplitGroupData {
  id: string;
  arcId: string;
  name: string;
  objective: string;
  assignedCrewIds: string[];
  locationLabel: string;
}

export interface CharacterWoundData {
  id: string;
  characterId: string;
  arcId: string;
  title: string;
  originSummary: string;
  flashbackQuote: string;
  resolutionConditionLabel: string;
}

export interface DreamThreadData {
  id: string;
  characterId: string;
  title: string;
  dreamSummary: string;
  horizonMilestone: string;
}

export interface ForeshadowThreadData {
  id: string;
  sagaId: string;
  plantedInArcId: string;
  payoffInArcId: string;
  title: string;
  clueText: string;
  payoffText: string;
  payoffFlagId: string;
}

export interface WorldReactionEventData {
  id: string;
  arcId: string;
  characterId: string;
  headline: string;
  paperEdition: string;
  bountyAfter: number;
  reactionSummary: string;
}

export interface OffscreenEventData {
  id: string;
  sagaId: string;
  triggerAfterArcId?: string;
  triggerFlagId?: string;
  factionId: string;
  headline: string;
  summary: string;
}

export interface RecruitmentStepData {
  id: string;
  order: number;
  label: string;
  beatId?: string;
  flagId?: string;
}

export interface RecruitmentArcData {
  id: string;
  characterId: string;
  arcId: string;
  requiredTrust: number;
  requiredRespect: number;
  woundId: string;
  dreamId: string;
  captainHookQuote: string;
  steps: RecruitmentStepData[];
}

export interface RivalCrewData {
  id: string;
  name: string;
  captainName: string;
  factionId: string;
  homeIslandId: string;
  shipName: string;
  bounty: number;
  goal: string;
  encounterIds: string[];
  members: Array<{ name: string; role: string; epithet: string }>;
}

export interface SeaRouteData {
  id: string;
  name: string;
  fromIslandId: string;
  toIslandId: string;
  hazardLevel: number;
  defaultUnlocked: boolean;
  description: string;
}

export interface RouteGateData {
  id: string;
  routeId: string;
  label: string;
  requiredClueId?: string;
  requiredArcId?: string;
  requiredFlagId?: string;
  requiredCrewRole?: CrewRole;
  unlockHint: string;
}

export interface PoneglyphClueData {
  id: string;
  title: string;
  islandId: string;
  arcId: string;
  inscription: string;
  decipheredMeaning: string;
  requiredCrewRole?: CrewRole;
  requiredPowerId?: string;
  requiredFlagId?: string;
  unlocksRouteId?: string;
}

export interface ArcOutcomeData {
  id: string;
  arcId: string;
  kind: 'liberated' | 'allied' | 'occupied' | 'escaped';
  title: string;
  summary: string;
  islandId: string;
  resultingControl: IslandControlState;
  bountyCharacterId: string;
  bountyDelta: number;
}

export interface QuestlineData {
  id: string;
  arcId: string;
  title: string;
  summary: string;
  questIds: string[];
}

export interface StoryArcData {
  id: string;
  sagaId: string;
  order: number;
  title: string;
  subtitle: string;
  primaryIslandId: string;
  islandIds: string[];
  resolutionKind: 'liberation' | 'rescue' | 'alliance' | 'escape';
  moralWound: string;
  villainIdeology: string;
  startsOnLanding: boolean;
  endsOnDeparture: boolean;
  requiresCrewSplit: boolean;
  requiresFirstLoss: boolean;
  requiresFeast: boolean;
  unlockRequiresArcId?: string;
  unlockRequiresRouteId?: string;
}

export interface StoryDatabase {
  schemaVersion: string;
  targetKinds: StoryTargetKindEntry[];
  sagas: StorySagaData[];
  arcs: StoryArcData[];
  phases: ArcPhaseData[];
  beats: StoryBeatData[];
  questlines: QuestlineData[];
  antagonists: ArcAntagonistData[];
  fightMatchups: ArcFightMatchupData[];
  crewSplitGroups: CrewSplitGroupData[];
  wounds: CharacterWoundData[];
  dreams: DreamThreadData[];
  foreshadowThreads: ForeshadowThreadData[];
  worldReactions: WorldReactionEventData[];
  offscreenEvents: OffscreenEventData[];
  recruitmentArcs: RecruitmentArcData[];
  rivalCrews: RivalCrewData[];
  seaRoutes: SeaRouteData[];
  routeGates: RouteGateData[];
  poneglyphClues: PoneglyphClueData[];
  arcOutcomes: ArcOutcomeData[];
}

// ---------- SAVE / RUNTIME STORY STATE (Separated from static StoryDatabase) ----------

export type BeatRuntimeStatus = 'locked' | 'available' | 'completed';
export type RecruitmentJoinState = 'met' | 'traveling' | 'unofficial' | 'official' | 'refused' | 'departed';

export interface SaveBeatState {
  status: BeatRuntimeStatus;
  chosenChoiceId?: string;
  completedAt?: string;
}

export interface SaveIslandStoryState {
  arcId: string;
  currentPhaseId: string;
  status: 'locked' | 'active' | 'resolved' | 'departed';
  outcomeId?: string;
}

export interface SaveRelationshipState {
  characterId: string;
  trust: number; // 0..100
  respect: number; // 0..100
  loyalty: number; // 0..100
  rivalry: number; // 0..100
  fear: number; // 0..100
}

export interface SaveRecruitmentState {
  characterId: string;
  joinState: RecruitmentJoinState;
  woundResolved: boolean;
  dreamAligned: boolean;
  captainChoiceMade: boolean;
}

export interface SaveRivalryState {
  rivalCrewId: string;
  rivalryScore: number; // 0..100
  wins: number;
  losses: number;
  status: 'unmet' | 'skirmished' | 'bitter_rivals' | 'truce' | 'defeated';
}

export interface StoryEventLogEntry {
  id: string;
  timestamp: string;
  kind: 'beat' | 'choice' | 'combat' | 'wound' | 'recruitment' | 'poneglyph' | 'world_news' | 'route';
  title: string;
  detail: string;
  arcId?: string;
}

export interface StorySaveState {
  activeSagaId: string;
  activeArcId: string;
  beatStates: Record<string, SaveBeatState>;
  questlineStates: Record<string, 'locked' | 'active' | 'completed'>;
  islandStoryStates: Record<string, SaveIslandStoryState>;
  relationships: Record<string, SaveRelationshipState>;
  recruitmentStates: Record<string, SaveRecruitmentState>;
  rivalryStates: Record<string, SaveRivalryState>;
  arcOutcomes: Record<string, string>; // arcId -> outcomeId
  worldFlags: Record<string, boolean | string | number>;
  discoveredClues: string[];
  decipheredClues: string[];
  unlockedRoutes: string[];
  eventLog: StoryEventLogEntry[];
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
  classKits?: ClassKitData[];
  story?: StoryDatabase;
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
