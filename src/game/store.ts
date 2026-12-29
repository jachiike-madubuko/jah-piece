import { create } from 'zustand';
import {
  GEAR_PROFILES,
  GOMU_GATLING_TICK_SEC,
  GOMU_GATLING_TOTAL_HITS,
  advanceGomuComboStep,
  isGomuUser,
  resolveGomuNeutralHeavy,
} from './gomuCombat';
import { COMBO_KNOCKUP_LIFT, COMBO_KNOCKUP_RANGE_M, selectComboKnockUpTarget } from './padCombat';
import {
  BuildableBlueprint,
  BountyTierData,
  CrewMemberData,
  EncounterData,
  GameDatabase,
  IslandControlState,
  IslandData,
  SeasonId,
  StorySaveState,
  WeatherState,
  resolveFightingStyle,
} from '../data/schema';
import { createSeedDatabase, exportGameDatabaseJson, importGameDatabaseJson } from '../data/database';
import {
  BoardingDeckMeta,
  CombatCoverPoint,
  CombatState,
  advanceCombatTurn,
  clampPointToShipDeck,
  createCombatState,
  cutEnemyMastFlag,
  executeAoeCombatAction,
  executeCombatAction,
  executeCombatBossUltimate,
  executeCombatDash,
  firePreBoardingSwivel,
  getActiveCombatant,
  moveCombatant,
  runEnemyTurnAI,
  triggerShipDeckHazard,
  useCombatFood,
} from './combatEngine';
import {
  SUNCREST_WORLD_BOUNDS,
  TINY_INTERMEDIATE_ISLETS,
  findNearestIsland,
  getIslandDockWorldPos,
  getIslandLandingWorldPos,
  getWorldTerrainHeight,
  isTinyIntermediateIslet,
} from './worldMath';
import {
  CHARACTER_HIT_Y,
  CompanionBehavior,
  MovementMode,
  createInitialSimState,
  resetTransientCombatSim,
  simWorld,
} from './simState';
import { inputController } from './input';
import {
  GameMode,
  ModeExitCleanup,
  ModeSnapshot,
  PreservedPayloadSnapshot,
  TransitionReason,
  assertModeInvariants,
  checkTransitionAllowed,
  deriveLogicalMode,
  deriveUnderlyingMode,
  planExitCleanup,
  snapshotPreservedPayload,
} from './modeTransition';
import { soundFx } from './audio';
import { loadDamageVisualsPreference, saveDamageVisualsPreference } from './combatHitFeedback';
import {
  UiAccessibilityPrefs,
  loadUiPrefs,
  sanitizeUiPrefs,
  saveUiPrefs,
} from './uiPreferences';
import {
  OpenWorldFightState,
  cancelOpenWorldCharge,
  computeDodgeProfile,
  createBossTestFightState,
  createOpenWorldFightState,
  ensureCrewClassResource,
  getFighterAttackSlots,
  resolveOpenWorldAllyAction,
  resolveOpenWorldBossUltimateImpact,
  resolveOpenWorldEnemyAttack,
  resolveOpenWorldPlayerAction,
  resolveOpenWorldPowerUpPickup,
  resolveOpenWorldTeamCombo,
  tickOpenWorldTimers,
  triggerOpenWorldDodge,
} from './openWorldCombat';
import {
  BOSS_ONBOARDING_TOAST,
  BOSS_ULTIMATE_STYLES,
  BossEncounterRuntime,
  BossEntrySource,
  RivalBossOutcomeEvent,
  beginBossUltimateCutscene,
  canTriggerBossUltimate,
  clampToBossArena,
  computeBossDodgeProfile,
  createDeferredRivalOutcome,
  endBossUltimateCutscene,
} from './bossEncounter';
import {
  IslandGruntRuntime,
  bossDialogueBeatId,
  createIslandGruntRuntime,
  findAggroGruntGroup,
  findStrikeGruntTarget,
  groupIsAlive,
  isBossIslandEncounter,
  isGruntIslandEncounter,
  livingMembers,
} from './islandGrunts';
import {
  convertOpenWorldFightToTurnBased,
  convertTurnBasedToOpenWorldFight,
} from './modeHandoff';
import {
  advanceStoryBeat,
  createInitialStorySaveState,
  decipherPoneglyphClue,
  handleCombatStoryWriteback,
  syncStoryAvailability,
} from './storyEngine';
import {
  AudioSoundscapeId,
  BOSS_ARCHETYPES,
  BossArchetypeId,
  COMBAT_FEEL_PRESETS,
  CombatFeelPresetId,
  SAGA2_BIOMES,
  SAGA2_PREVIEW_ISLAND_ID,
  Saga2BiomeId,
  TelegraphStyleId,
  createSaga2PreviewIsland,
} from './variations';
import {
  CampaignTableKey,
  CloudSaveSlotSummary,
  deleteSlotApi,
  fetchCampaignOverridesApi,
  fetchSaveSlotsApi,
  loadSlotApi,
  resetCampaignOverridesApi,
  saveCampaignOverrideApi,
  saveSlotApi,
} from './cloudSync';

import {
  EscapeSelectableBranchRole,
  EscapeState,
  EscapeTriggerReason,
  applyEscapeArenaOutcome,
  createEscapeState,
  enterEscapeArenaBattle,
  evaluateEscapeTrigger,
  regroupEscapeCrew,
  resolveEscapeAction,
  setEscapeBranchRole,
  splitEscapeCrew,
  tickEscapeClock,
} from './escapeEngine';
import {
  CREW_ORDER_LABELS,
  CrewAiFeedCategory,
  CrewAiFeedEntry,
  CrewAutonomyState,
  CrewOrderType,
  GeminiCrewEvaluationPayload,
  GeminiCrewTalkPayload,
  StealthAlertLevel,
  applyGeminiAgentUpdate,
  clamp0100,
  computeBreakoffDesire,
  createCrewAiFeedEntry,
  createInitialCrewAutonomyMap,
  evaluateAutonomousBreakoff,
  getStealthAlertLevel,
  issueCaptainOrder,
  stepAutonomousCrewMissions,
} from './crewAutonomy';
import { getIslandSeasonAt, getIslandZoneAt } from './worldMath';
import {
  NavalBattleState,
  NavalEncounterKind,
  applyBoardingDefeatToNaval,
  applyBoardingVictoryToNaval,
  canBoardEnemyShip,
  computeBoardingCarryover,
  createNavalBattleState,
  firePlayerBroadside,
  stepNavalBattleSim,
  usePlayerHullRepair,
} from './navalEngine';
import {
  HARBOURMASTER_TECH_TREE,
  SHIPWRECK_DIVE_SITES,
  canPurchaseHarbourmasterUpgrade,
  computeShipyardNavalProfile,
} from './harbourmasterTechTree';
import {
  CAMPAIGN_PATROL_INTERCEPT_COOLDOWN_SEC,
  CAMPAIGN_POST_BATTLE_GRACE_SEC,
  OpenSeaNavalState,
  PostBoardingResolution,
  SailGear,
  WaveSeaRegime,
  WeaponSector,
  applyNavalFiringOption,
  applyWantedHeatForAction,
  buildPostBoardingSettlement,
  computeCrewNavalAssists,
  createInitialHydrodynamicsBody,
  createInitialOpenSeaNavalState,
  createOpenSeaEnemyVessel,
  cycleNavalFiringOption,
  firePlayerDirectionalWeapon,
  getActiveNavalFiringOption,
  getHarbourmasterBribeCost,
  stepOpenSeaNavalSimulation,
  stepSailGear,
  validateGrappleBoarding,
} from './openSeaNavalEngine';
import {
  DEFAULT_PVP_CONFIG,
  PVP_FORMAT_SIZE,
  PvpMatchConfig,
  PvpMatchResult,
  buildPvpOpenWorldFight,
  buildPvpTeamRoster,
  buildPvpTurnBasedCombat,
  buildSyntheticEnemyTemplatesFromCrew,
  getPvpArenaStage,
  getPvpStageCenter,
  randomizePvpMatchup,
  resizeTeamSelection,
} from './pvpArena';
import { buildPracticeOpenWorldFight, stepPracticeDummies } from './practiceArena';
import {
  applyComboLearnerPress,
  createComboLearnerSession,
  nextComboLearnerSession,
  retryComboLearnerSession,
  tickComboLearner,
  type ComboLearnerPress,
  type ComboLearnerSession,
} from './comboLearner';
import {
  TUTORIAL_ENCOUNTER_ID,
  TUTORIAL_ISLAND_ID,
  TutorialSignalEvent,
  TutorialState,
  createInitialTutorialState,
  createTutorialIsland,
  createTutorialSparEncounter,
  createTutorialSparEnemy,
  dismissTutorialPopupState,
  loadTutorialCompleted,
  recordTutorialEvent,
  reopenTutorialPopupState,
  saveTutorialCompleted,
  skipTutorialState,
} from './tutorialEngine';

export interface PvpCampaignSnapshot {
  phase: AppPhase;
  crew: CrewMemberData[];
  activeCrewId: string;
  playerPos: { x: number; y: number; z: number };
  playerYaw: number;
  cameraYaw: number;
  currentIslandId: string;
  combatMode: CombatMode;
  combatFeelPreset: CombatFeelPresetId;
  isSailing: boolean;
  lockedTargetId: string | null;
  lockedTargetLabel: string | null;
  lockOnEnabled: boolean;
}

export interface CrewDialogueEntry {
  id: string;
  speaker: 'captain' | 'crew';
  text: string;
  note?: string;
}

export const SAVE_STORAGE_KEY = 'azure_horizon_pirate_rpg_save_v1';

export type AppPhase = 'title' | 'playing' | 'paused' | 'combat' | 'naval' | 'escape' | 'gameover';
export type CombatMode = 'open-world' | 'turn-based';

export interface ActivityLogEntry {
  id: string;
  timestamp: string;
  category: 'crew-ai' | 'combat' | 'naval' | 'escape' | 'voyage';
  tone: 'gold' | 'teal' | 'crimson' | 'navy';
  text: string;
}

export type ActivePanel =
  | null
  | 'story'
  | 'crew'
  | 'log'
  | 'inventory'
  | 'craft'
  | 'cook'
  | 'map'
  | 'quests'
  | 'islands'
  | 'build'
  | 'data'
  | 'debug';

export interface PlacedBuildObject {
  id: string;
  blueprintId: BuildableBlueprint['id'];
  name: string;
  islandId: string;
  x: number;
  y: number;
  z: number;
  rotY: number;
  vy: number;
  size: { x: number; y: number; z: number };
  floatsOnWater: boolean;
  grantsCover: boolean;
  color: string;
}

export interface NearbyInteraction {
  id: string;
  kind:
    | 'ship'
    | 'dock'
    | 'recruit'
    | 'craft'
    | 'cook'
    | 'build'
    | 'resource'
    | 'chest'
    | 'encounter'
    | 'landmark'
    | 'story_anchor'
    | 'poneglyph'
    | 'rival_ship'
    | 'talk_crew';
  label: string;
  sublabel: string;
  targetId?: string;
  islandId: string;
  x: number;
  y: number;
  z: number;
}

export interface ShipState {
  name: string;
  hull: number;
  maxHull: number;
  baseSpeed: number;
  cannonPower: number;
  upgradesInstalled: string[];
}

export interface ToastMessage {
  id: string;
  text: string;
  tone: 'gold' | 'teal' | 'crimson' | 'navy';
}

export interface PersistedSaveData {
  version: string;
  savedAt: string;
  db: GameDatabase;
  gold: number;
  bounty: number;
  inventory: Record<string, number>;
  unlockedIslands: string[];
  discoveredLandmarks: string[];
  openedChests: string[];
  gatheredNodes: string[];
  clearedEncounters: string[];
  placedBuilds: PlacedBuildObject[];
  ship: ShipState;
  timeOfDay: number;
  weather: WeatherState;
  playerPos: { x: number; y: number; z: number };
  shipPos: { x: number; y: number; z: number };
  shipYaw: number;
  isSailing: boolean;
  combatMode?: CombatMode;
  activeCrewId?: string;
  story?: StorySaveState;
}

export interface GameStoreState {
  phase: AppPhase;
  activePanel: ActivePanel;
  dockCollapsed: boolean;
  muted: boolean;
  hasSave: boolean;

  // Data-driven core DB
  db: GameDatabase;

  // Progression & World state
  gold: number;
  bounty: number;
  inventory: Record<string, number>;
  unlockedIslands: string[];
  discoveredLandmarks: string[];
  openedChests: string[];
  gatheredNodes: string[];
  clearedEncounters: string[];
  placedBuilds: PlacedBuildObject[];
  selectedBuildBlueprintId: BuildableBlueprint['id'];

  // Ship & Exploration HUD snapshot (throttled from 3D sim)
  ship: ShipState;
  isSailing: boolean;
  hudMode: MovementMode;
  hudSpeedKnots: number;
  hudSailGear: SailGear;
  hudWaveRegime: WaveSeaRegime;
  hudIsPivoting: boolean;
  hudStamina: number;
  hudMaxStamina: number;
  currentIslandId: string;
  currentZoneName: string;
  currentSeason: SeasonId;
  nearbyPrompt: NearbyInteraction | null;
  lockOnEnabled: boolean;
  lockedTargetId: string | null;
  lockedTargetLabel: string | null;

  // Crew Autonomy, Stealth Cover & Gemini Agent State
  crewAutonomy: Record<string, CrewAutonomyState>;
  islandStealthCover: number; // 0..100
  stealthAlertLevel: StealthAlertLevel;
  crewAgentBusyId: string | null;
  crewRosterAiBusy: boolean;
  crewAgentError: string | null;
  activeTalkCrewId: string | null;
  crewDialogueHistory: Record<string, CrewDialogueEntry[]>;
  crewAiFeed: CrewAiFeedEntry[];
  unreadCrewAiCount: number;

  // Environment
  timeOfDay: number; // 0..24 hours
  weather: WeatherState;
  timePaused: boolean;

  // Combat Settings, Active Open-World Fighter & Fight States
  combatMode: CombatMode;
  showDamageVisuals: boolean;
  uiPrefs: UiAccessibilityPrefs;
  activeCrewId: string;
  companionStatuses: Record<string, CompanionBehavior>;
  combat: CombatState | null;
  navalBattle: NavalBattleState | null;
  openSeaNaval: OpenSeaNavalState;
  openWorldFight: OpenWorldFightState | null;
  islandGruntRuntime: IslandGruntRuntime;
  escapeState: EscapeState | null;
  pausedFromPhase: AppPhase | null;
  lastOutcome: 'victory' | 'defeat' | null;

  // Version 2 Story & Oda Campaign Runtime Save State
  story: StorySaveState;
  activeStoryBeatModalId: string | null;

  // C1-5 Boss Encounter Mode Transient Handoff & Deferred Rival State
  deferredRivalOutcomes: RivalBossOutcomeEvent[];
  pendingPostBossEscapeIslandId: string | null;
  bossRetryPrompt: { encounterId: string; bossName: string; islandId: string } | null;

  // Version 3 Live Variations Switcher & Cloud Persistence State
  combatFeelPreset: CombatFeelPresetId;
  audioSoundscape: AudioSoundscapeId;
  bossArchetype: BossArchetypeId;
  telegraphStyle: TelegraphStyleId;
  saga2Biome: Saga2BiomeId;
  variationsBarOpen: boolean;
  cloudSaveSlots: CloudSaveSlotSummary[];
  cloudBackendKind: 'neon-postgres' | 'local-server' | 'browser';
  cloudSyncBusy: boolean;

  // Standalone PvP Battle Arena (outside campaign progression)
  pvpLobbyOpen: boolean;
  pvpActive: boolean;
  pvpConfig: PvpMatchConfig;
  pvpReturnPhase: 'title' | 'playing';
  pvpMatchResult: PvpMatchResult | null;
  pvpCampaignSnapshot: PvpCampaignSnapshot | null;

  // Standalone practice arena (passive dummies, live pad)
  practiceArenaActive: boolean;
  practiceReturnPhase: 'title' | 'playing';
  practiceCampaignSnapshot: PvpCampaignSnapshot | null;
  comboLearnerActive: boolean;
  comboLearnerSession: ComboLearnerSession | null;

  // Notifications & Centralized Activity Logbook
  toasts: ToastMessage[];
  activityLog: ActivityLogEntry[];

  // Tutorial Island & Onboarding Phase
  tutorial: TutorialState;

  // Lifecycle Actions
  startGame: (silent?: boolean) => void;
  pauseGame: () => void;
  resumeGame: () => void;
  quitToTitle: () => void;
  setPhase: (phase: AppPhase) => void;
  applyLoadedVoyageSnapshot: (
    parsed: PersistedSaveData,
    source?: 'load_local' | 'load_cloud',
    extraPatch?: Partial<GameStoreState>,
  ) => boolean;
  setActivePanel: (panel: ActivePanel) => void;
  toggleDockCollapsed: () => void;
  toggleMuted: () => void;
  pushToast: (text: string, tone?: ToastMessage['tone'], category?: ActivityLogEntry['category']) => void;
  dismissToast: (id: string) => void;
  pushCrewAiFeedEntry: (
    entry: Omit<CrewAiFeedEntry, 'id' | 'timestamp'>,
  ) => void;
  markCrewAiFeedRead: () => void;
  clearActivityLog: () => void;

  // Exploration & Sim bridge
  syncHudFromSim: (payload: {
    mode: MovementMode;
    speedKnots: number;
    sailGear?: SailGear;
    waveRegime?: WaveSeaRegime;
    isPivoting?: boolean;
    stamina: number;
    maxStamina: number;
    currentIslandId: string;
    currentZoneName?: string;
    currentSeason?: SeasonId;
    nearbyPrompt: NearbyInteraction | null;
    timeOfDay: number;
    companionStatuses?: Record<string, CompanionBehavior>;
  }) => void;
  boardOrDisembarkShip: () => void;
  dockAtNearestIsland: () => void;
  toggleTargetLock: () => void;
  setLockOnEnabled: (enabled: boolean) => void;
  cycleLockOnTarget: (dir?: 1 | -1) => void;
  setCombatMode: (mode: CombatMode) => void;
  toggleCombatMode: () => void;
  setShowDamageVisuals: (enabled: boolean) => void;
  updateUiPrefs: (patch: Partial<UiAccessibilityPrefs>) => void;
  setActiveCrewMember: (crewId: string) => void;
  triggerNearbyInteraction: () => void;
  fastTravelToIsland: (islandId: string) => void;
  discoverLandmark: (landmarkId: string) => void;
  gatherResourceNode: (islandId: string, resourceId: string, gathererName?: string) => void;
  openChest: (islandId: string, chestId: string) => void;

  // Crew & Autonomy / Gemini Agents
  recruitCrewMember: (crewId: string) => boolean;
  feedCrewMember: (crewId: string, foodItemId: string) => boolean;
  equipWeapon: (crewId: string, weaponId: string) => void;
  openCrewTalk: (crewId: string) => void;
  issueCrewOrder: (crewId: string, orderType: CrewOrderType, zoneId?: string) => void;
  recallCrewMember: (crewId: string) => void;
  triggerAutonomousBreakoffCheck: (crewId: string, forceRoll01?: number) => boolean;
  stepCrewAutonomySim: (dt: number) => void;
  evaluateCrewWithGemini: (crewId: string) => Promise<boolean>;
  evaluateFullCrewWithGemini: () => Promise<boolean>;
  talkToCrewWithGemini: (
    crewId: string,
    captainMessage: string,
    proposedOrderType?: CrewOrderType,
    targetZoneId?: string,
  ) => Promise<boolean>;
  resetStealthCover: (value?: number) => void;

  // Crafting, Fusing, Cooking, Ship Upgrades & Building
  craftWeapon: (weaponId: string) => boolean;
  fuseItemToWeapon: (weaponId: string, fuseItemId: string) => boolean;
  cookMeal: (foodItemId: string) => boolean;
  repairShipHull: () => boolean;
  installShipUpgrade: (upgradeId: string) => boolean;
  selectBuildBlueprint: (id: BuildableBlueprint['id']) => void;
  placeBuildObject: (blueprintId?: BuildableBlueprint['id']) => boolean;
  clearBuiltObjects: () => void;

  // Island Control & Quests
  changeIslandControl: (islandId: string, newControl: IslandControlState, reason?: string) => void;
  acceptQuest: (questId: string) => void;
  progressQuestObjective: (
    type: 'gather' | 'recruit' | 'craft' | 'cook' | 'build' | 'combat' | 'control' | 'discover',
    targetId?: string,
    delta?: number,
  ) => void;

  // Turn-Based Tactical & Open-World Free-Roam Combat
  startCombatEncounter: (
    encounterId: string,
    opts?: { entrySource?: BossEntrySource; rivalCrewId?: string | null },
  ) => void;
  startIslandGruntFight: (islandId: string, groupId: string) => void;
  tickIslandGruntAggro: () => void;
  tryStrikeIdleGrunt: () => boolean;
  openBossEncounterDialogue: (encounterId: string) => void;
  openWorldAttack: (powerId?: string, opts?: { heavy?: boolean }) => void;
  openWorldComboKnockUp: () => void;
  openWorldTeamCombo: () => void;
  openWorldDodge: (
    dirX?: number,
    dirZ?: number,
    options?: { overrideIframeSeconds?: number; dashDistanceScale?: number },
  ) => void;
  openWorldStepSimulation: (
    dt: number,
    updatedEnemies: OpenWorldFightState['enemies'],
    triggeredAttacks: Array<{ enemyId: string; targetCrewId: string }>,
    triggeredAllyIds?: string[],
    collectedPowerUps?: Array<{
      pickupId: string;
      collectorTeam: 'teamA' | 'teamB';
      collectorId: string;
    }>,
    updatedBossEncounter?: BossEncounterRuntime | null,
  ) => void;
  openWorldFlee: () => void;
  triggerBossUltimate: () => void;
  applyBossUltimateImpact: () => void;
  finishBossUltimateCutscene: () => void;
  combatUseBossUltimate: () => void;
  retryBossEncounter: () => void;
  dismissBossRetryModal: () => void;
  combatSelectTarget: (combatantId: string) => void;
  combatSelectPower: (powerId: string | null) => void;
  combatToggleMoveMode: () => void;
  combatMoveTo: (x: number, z: number) => void;
  combatAttackTarget: (powerId?: string) => void;
  combatBeginTargeting: (powerId?: string) => void;
  combatCancelTargeting: () => void;
  combatConfirmTarget: (targetId: string) => void;
  combatConfirmAoePoint: (x: number, z: number) => void;
  combatSetAoeHoverPoint: (pt: { x: number; z: number } | null) => void;
  combatDash: () => void;
  combatUseFood: (foodItemId: string) => void;
  combatTriggerDeckHazard: (hazardId: string) => void;
  combatFirePreBoardingSwivel: () => void;
  combatCutEnemyMastFlag: () => void;
  retreatFromBoarding: () => void;
  combatEndTurn: () => void;
  combatStepEnemy: () => void;
  combatCloseAndApplyResult: () => void;
  finishBoardingOpenWorld: (won: boolean) => void;
  finishEscapeOpenWorldArena: (won: boolean) => void;

  // Dedicated Ship-to-Ship Naval Battle & Ship Boarding Deck Actions (Legacy + Seamless Open-Sea)
  startNavalBattle: (opts?: {
    islandId?: string;
    encounterKind?: NavalEncounterKind;
    forcedFleetSize?: number;
  }) => void;
  selectNavalTarget: (shipId: string) => void;
  fireNavalBroadside: (kind: 'cannonball' | 'chain-shot') => void;
  repairNavalHull: () => void;
  stepNavalBattle: (dt: number, throttle: number, turn: number) => void;
  boardEnemyShip: (shipId?: string) => void;
  finishNavalBattleAndReturn: () => void;

  // Seamless Open-World Black Flag Naval Combat, Shipyard Tech Tree & Fleet Actions
  stepOpenSeaSailGear: (direction: 1 | -1) => void;
  setOpenSeaSailGear: (gear: SailGear) => void;
  setOpenSeaAiming: (aiming: boolean) => void;
  setOpenSeaBracing: (bracing: boolean) => void;
  toggleOpenSeaMortarAim: () => void;
  setOpenSeaMortarOffset: (x: number, z: number) => void;
  toggleOpenSeaSpyglass: () => void;
  setOpenSeaSpyglassTarget: (vesselId: string | null) => void;
  toggleOpenSeaBowDoubleShot: () => void;
  setOpenSeaActiveSector: (sector: WeaponSector, releaseManualLock?: boolean) => void;
  cycleOpenSeaWeaponOption: () => void;
  assignOpenSeaHelmsman: (crewId: string | null) => void;
  setOpenSeaCurrentTelemetry: (currentName: string | null, bonusKnots: number) => void;
  selectOpenSeaVessel: (vesselId: string | null) => void;
  fireOpenSeaWeapon: (
    explicitWeapon?: 'sector' | 'mortar' | 'swivel' | 'fire-barrels' | 'chain-shot' | 'heavy-shot' | 'round-shot',
  ) => void;
  stepOpenSeaNaval: (dt: number, weatherFactor: number) => void;
  spawnNearbyOpenSeaSquadron: (opts?: { kind?: 'patrol' | 'convoy' | 'legendary'; maxShips?: number }) => void;
  boardOpenSeaVessel: (vesselId?: string) => boolean;
  resolvePostBoardingSettlement: (choice: PostBoardingResolution) => void;
  diveShipwreckSite: (siteId: string) => boolean;
  purchaseHarbourmasterUpgrade: (upgradeId: string) => boolean;
  restockNavalMunitions: () => boolean;
  bribeHarbourmasterToClearWanted: () => boolean;
  dispatchFleetShip: (fleetShipId: string) => boolean;
  claimFleetDispatch: (fleetShipId: string) => boolean;

  // Escape the Island (Hybrid Time + Turn-Based D&D Pursuit Mode)
  startIslandEscape: (opts?: {
    islandId?: string;
    reason?: EscapeTriggerReason;
    headline?: string;
  }) => void;
  chooseEscapeAction: (choiceId: string) => void;
  splitEscapeCrewAction: (flankMemberIds: string[], branchRole?: EscapeSelectableBranchRole) => void;
  setEscapeBranchRoleAction: (branchRole: EscapeSelectableBranchRole) => void;
  regroupEscapeCrewAction: () => void;
  launchEscapeArenaBattle: () => void;
  breakoutFromEscapeArena: () => void;
  tickEscapeTimer: (deltaSeconds: number) => void;
  finishEscapeSequence: () => void;
  retryIslandEscape: () => void;

  // Environment & Debug
  setTimeOfDay: (hour: number) => void;
  setWeather: (weather: WeatherState) => void;
  toggleTimePaused: () => void;
  debugAdjustBounty: (delta: number) => void;
  debugGrantMaterials: () => void;

  // Version 2 Story & Campaign Actions
  openStoryBeatModal: (beatId: string) => void;
  closeStoryBeatModal: () => void;
  setActiveCampaignArc: (arcId: string) => void;
  completeStoryBeat: (beatId: string, choiceId?: string) => boolean;
  decipherPoneglyph: (clueId: string) => boolean;
  launchStoryBeatEncounter: (beatId: string) => void;
  applyStoryCombatOutcome: (encounterId: string, outcome: 'won' | 'lost') => void;

  // Version 3 Live Variations & Boss/Saga II Test Actions
  setCombatFeelPreset: (preset: CombatFeelPresetId) => void;
  setAudioSoundscape: (profile: AudioSoundscapeId) => void;
  setBossArchetype: (archetype: BossArchetypeId) => void;
  setTelegraphStyle: (style: TelegraphStyleId) => void;
  setSaga2Biome: (biome: Saga2BiomeId) => void;
  toggleVariationsBar: () => void;
  spawnBossVariationTest: () => void;
  teleportToSaga2Preview: () => void;

  // Cloud Multi-Slot Saves & Editable Campaign Table Persistence
  refreshCloudSlots: () => Promise<void>;
  saveToCloudSlot: (slot: number, label?: string) => Promise<boolean>;
  loadFromCloudSlot: (slot: number) => Promise<boolean>;
  deleteCloudSlot: (slot: number) => Promise<void>;
  hydrateCampaignOverrides: () => Promise<void>;
  updateCampaignTableRecord: (
    tableKey: CampaignTableKey,
    recordId: string,
    patch: Record<string, unknown>,
  ) => Promise<boolean>;
  resetCampaignTableOverrides: () => Promise<boolean>;

  // Standalone PvP Battle Arena Actions
  openPvpLobby: () => void;
  closePvpLobby: () => void;
  updatePvpConfig: (patch: Partial<PvpMatchConfig>) => void;
  randomizePvpTeams: () => void;
  swapPvpTeams: () => void;
  startPvpMatch: (overrideConfig?: PvpMatchConfig) => void;
  rematchPvp: () => void;
  exitPvpArena: (reopenLobby?: boolean) => void;

  // Practice Arena Actions
  startPracticeArena: () => void;
  exitPracticeArena: () => void;
  startComboLearner: () => void;
  stopComboLearner: () => void;
  nextComboLearner: () => void;
  retryComboLearner: () => void;
  noteComboLearnerPress: (press: ComboLearnerPress) => void;

  // Tutorial Island Actions
  startTutorial: () => void;
  skipTutorial: () => void;
  dismissTutorialPopup: () => void;
  reopenTutorialPopup: () => void;
  recordTutorialSignal: (event: TutorialSignalEvent) => void;
  launchTutorialSpar: () => void;
  sailTutorialToWindward: () => void;

  // Save / Load / JSON Database Import-Export
  saveGame: () => boolean;
  loadGame: () => boolean;
  resetNewVoyage: () => void;
  importDatabaseJson: (jsonText: string) => { ok: boolean; error?: string };
  exportDatabaseJson: () => string;
}

function getCaptain(db: GameDatabase): CrewMemberData {
  return db.crew.find((c) => c.role === 'captain') ?? db.crew[0];
}

export function getActiveCrewMember(db: GameDatabase, activeCrewId: string): CrewMemberData {
  const chosen = db.crew.find((c) => c.id === activeCrewId && c.recruited);
  return chosen ?? getCaptain(db);
}

export function getCurrentBountyTier(db: GameDatabase, bounty: number): BountyTierData {
  const sorted = [...db.bounties].sort((a, b) => b.minBounty - a.minBounty);
  return sorted.find((t) => bounty >= t.minBounty) ?? db.bounties[0];
}

export function computeCrewShipBonuses(db: GameDatabase) {
  const recruited = db.crew.filter((c) => c.recruited);
  let speedPct = 0;
  let extraHull = 0;
  let cannonBonus = 0;
  let yieldPct = 0;
  let healPct = 0;
  let moralePct = 0;
  for (const m of recruited) {
    if (m.shipBonus.stat === 'speed') speedPct += m.shipBonus.value;
    if (m.shipBonus.stat === 'hull') extraHull += m.shipBonus.value;
    if (m.shipBonus.stat === 'cannon') cannonBonus += m.shipBonus.value;
    if (m.shipBonus.stat === 'yield') yieldPct += m.shipBonus.value;
    if (m.shipBonus.stat === 'heal') healPct += m.shipBonus.value;
    if (m.shipBonus.stat === 'morale') moralePct += m.shipBonus.value;
  }
  return { speedPct, extraHull, cannonBonus, yieldPct, healPct, moralePct };
}

function hasSavedStorage(): boolean {
  try {
    return typeof window !== 'undefined' && Boolean(window.localStorage.getItem(SAVE_STORAGE_KEY));
  } catch {
    return false;
  }
}

function createDefaultInventory(): Record<string, number> {
  return {
    driftwood: 5,
    'iron-ore': 3,
    'sea-herb': 3,
    'sea-bass': 2,
    sailcloth: 2,
    'flame-stone': 1,
    'shock-coil': 1,
    'meal-grilled-bass': 1,
  };
}

function createDefaultShip(): ShipState {
  return {
    name: 'Dawnbreaker',
    hull: 100,
    maxHull: 100,
    baseSpeed: 15,
    cannonPower: 14,
    upgradesInstalled: [],
  };
}

function placeCompanionsNearPlayer(db: GameDatabase, activeCrewId: string) {
  const recruitedAllies = db.crew.filter((c) => c.recruited && c.id !== activeCrewId);
  const nextCompanions: typeof simWorld.companions = {};
  recruitedAllies.forEach((ally, idx) => {
    const angle = simWorld.playerYaw + Math.PI + (idx % 2 === 0 ? 1 : -1) * (0.7 + Math.floor(idx / 2) * 0.45);
    const dist = 3.2 + Math.floor(idx / 2) * 1.4;
    const cx = simWorld.playerPos.x + Math.sin(angle) * dist;
    const cz = simWorld.playerPos.z + Math.cos(angle) * dist;
    const cy = Math.max(0.35, getWorldTerrainHeight(db.islands, cx, cz).height);
    nextCompanions[ally.id] = {
      crewId: ally.id,
      x: cx,
      y: cy,
      z: cz,
      yaw: simWorld.playerYaw,
      walkDistance: 0,
      behavior: ally.stats.hp <= 0 ? 'ko' : 'roam',
      wanderAngle: angle,
      wanderTimer: 2.5 + idx * 0.7,
      gatherTargetNodeId: null,
      gatherTimer: 0,
      attackCooldown: 0.9 + idx * 0.35,
      hitFlashTimer: 0,
      lungeTimer: 0,
    };
  });
  simWorld.companions = nextCompanions;
}

function buildPvpMatchSummary(params: {
  config: PvpMatchConfig;
  winner: 'teamA' | 'teamB';
  combatMode: CombatMode;
  roundsOrSeconds: number;
  teamASurvivors: number;
  teamBSurvivors: number;
  baseCrew: CrewMemberData[];
}): PvpMatchResult {
  const stage = getPvpArenaStage(params.config.stageId);
  const labelFor = (id: string) => params.baseCrew.find((c) => c.id === id)?.name ?? id;
  return {
    winner: params.winner,
    format: params.config.format,
    combatMode: params.combatMode,
    opponentControl: params.config.opponentControl,
    feelPreset: params.config.feelPreset,
    stageName: stage.name,
    roundsOrSeconds: params.roundsOrSeconds,
    teamASurvivors: params.teamASurvivors,
    teamBSurvivors: params.teamBSurvivors,
    teamSize: PVP_FORMAT_SIZE[params.config.format],
    teamALabels: params.config.teamACrewIds.map(labelFor),
    teamBLabels: params.config.teamBCrewIds.map(labelFor),
  };
}

let toastSeq = 1;
let transitionInProgress = false;
const INITIAL_SEED_DB = createSeedDatabase();
const INITIAL_STORY_STATE = createInitialStorySaveState(INITIAL_SEED_DB);
const INITIAL_CREW_AUTONOMY = createInitialCrewAutonomyMap(INITIAL_SEED_DB, INITIAL_STORY_STATE);

function markClearedGruntGroupsDead(
  runtime: IslandGruntRuntime,
  clearedEncounters: string[],
): IslandGruntRuntime {
  const next: IslandGruntRuntime = {};
  for (const [islandId, groups] of Object.entries(runtime)) {
    next[islandId] = groups.map((group) => {
      if (!clearedEncounters.includes(group.encounterId)) return group;
      return {
        ...group,
        members: group.members.map((member) => ({ ...member, hp: 0 })),
      };
    });
  }
  return next;
}

function syncGruntGroupFromFight(
  runtime: IslandGruntRuntime,
  fight: OpenWorldFightState,
): IslandGruntRuntime {
  if (!fight.gruntGroupId) return runtime;
  const next: IslandGruntRuntime = {};
  for (const [islandId, groups] of Object.entries(runtime)) {
    next[islandId] = groups.map((group) => {
      if (group.id !== fight.gruntGroupId) return group;
      return {
        ...group,
        members: group.members.map((member) => {
          const foe = fight.enemies.find((e) => e.gruntMemberId === member.id);
          if (!foe) return member;
          return {
            ...member,
            hp: Math.max(0, foe.hp),
          };
        }),
      };
    });
  }
  return next;
}

function syncDocumentPhaseState(phase: AppPhase): void {
  if (typeof document !== 'undefined') {
    document.body.dataset.state =
      phase === 'combat' || phase === 'naval' || phase === 'escape' ? 'playing' : phase;
  }
}

function buildModeSnapshotFromStore(state: GameStoreState): ModeSnapshot {
  return {
    phase: state.phase,
    isSailing: state.isSailing,
    playerMode: simWorld.playerMode,
    openWorldFight: state.openWorldFight,
    combat: state.combat,
    navalBattle: state.navalBattle,
    escapeState: state.escapeState,
    openSeaInCombat: state.openSeaNaval.inCombat,
  };
}

function buildCleanupPatchFromPlan(
  state: GameStoreState,
  cleanup: ModeExitCleanup,
): Partial<GameStoreState> {
  const patch: Partial<GameStoreState> = {};
  if (cleanup.clearOpenWorldFight) patch.openWorldFight = null;
  if (cleanup.clearCombat) patch.combat = null;
  if (cleanup.clearNavalBattle) patch.navalBattle = null;
  if (cleanup.clearEscapeState) patch.escapeState = null;
  if (cleanup.clearOpenSeaCombat && state.openSeaNaval.inCombat) {
    patch.openSeaNaval = { ...state.openSeaNaval, inCombat: false };
  }
  if (cleanup.clearLockOn) {
    patch.lockOnEnabled = false;
    patch.lockedTargetId = null;
    patch.lockedTargetLabel = null;
  }
  if (cleanup.closePanels) patch.activePanel = null;
  if (cleanup.closeStoryModal) patch.activeStoryBeatModalId = null;
  return patch;
}

function createBoardingDeckHazards(center: { x: number; y: number; z: number }): BoardingDeckMeta['deckHazards'] {
  return [
    {
      id: 'hazard-powder-keg',
      kind: 'powder-keg',
      label: 'Ignite Enemy Powder Keg',
      x: center.x - 2.4,
      y: center.y,
      z: center.z - 4.2,
      radius: 4.9,
      damageDice: '2d8+4',
      statusEffect: 'burning',
      used: false,
    },
    {
      id: 'hazard-swivel-gun',
      kind: 'swivel-gun',
      label: 'Fire Rail Swivel Grapeshot',
      x: center.x + 2.8,
      y: center.y,
      z: center.z + 2.2,
      radius: 9.2,
      damageDice: '2d6+3',
      statusEffect: 'bleeding',
      used: false,
    },
  ];
}

function createBoardingOpenWorldFight(params: {
  encounter: EncounterData;
  party: CrewMemberData[];
  activeCrewId: string;
  enemiesDb: GameDatabase['enemies'];
  classKitsDb: GameDatabase['classKits'];
  deckCenter: { x: number; y: number; z: number };
  boardingShipName: string;
  boardingEnemyShipId: string;
  boardingMeta: Omit<BoardingDeckMeta, 'deckHazards'>;
}): OpenWorldFightState {
  const activeFighter = params.party.find((c) => c.id === params.activeCrewId) ?? params.party[0];
  const fight = createOpenWorldFightState({
    encounter: params.encounter,
    activeFighter,
    squad: params.party,
    enemiesDb: params.enemiesDb,
    classKitsDb: params.classKitsDb,
    centerPos: params.deckCenter,
    getGroundHeight: (x, z) => clampPointToShipDeck(x, z, params.deckCenter).y,
  });
  const penalty = params.boardingMeta.enemyHpPenaltyPct ?? 0;
  return {
    ...fight,
    enemies: fight.enemies.map((e) => {
      const clamped = clampPointToShipDeck(e.x, e.z, params.deckCenter);
      const hp = penalty > 0 ? Math.max(6, Math.round(e.maxHp * (1 - penalty / 100))) : e.hp;
      return { ...e, x: clamped.x, y: clamped.y, z: clamped.z, hp };
    }),
    arenaKind: 'ship-deck',
    arenaCenter: params.deckCenter,
    boardingShipName: params.boardingShipName,
    boardingEnemyShipId: params.boardingEnemyShipId,
    boardingMeta: {
      ...params.boardingMeta,
      deckHazards: createBoardingDeckHazards(params.deckCenter),
    },
  };
}

export const useGameStore = create<GameStoreState>((set, get) => {
  /**
   * Centralized Mode-Transition Coordinator (Cycle 2, C1-1).
   * Enforces re-entrancy locking, guard matrix legality, payload snapshotting,
   * exit cleanup (input flush, sim transient reset, exclusive blob teardown),
   * and post-transition invariant checks.
   */
  const transitionToMode = (
    to: GameMode,
    reason: TransitionReason,
    apply: (ctx: {
      from: GameMode;
      cleanup: ModeExitCleanup;
      cleanupPatch: Partial<GameStoreState>;
      payload: PreservedPayloadSnapshot;
    }) => void,
    opts?: { silentOnBlock?: boolean },
  ): boolean => {
    if (transitionInProgress) {
      return false;
    }

    const preState = get();
    const from = deriveLogicalMode(buildModeSnapshotFromStore(preState));
    const guard = checkTransitionAllowed(from, to, reason);
    if (!guard.ok) {
      if (!opts?.silentOnBlock && guard.message) {
        preState.pushToast(guard.message, 'navy');
      }
      return false;
    }

    transitionInProgress = true;
    try {
      const payload = snapshotPreservedPayload({
        playerPos: simWorld.playerPos,
        playerVel: simWorld.playerVel,
        playerYaw: simWorld.playerYaw,
        playerMode: simWorld.playerMode,
        shipPos: simWorld.shipPos,
        shipYaw: simWorld.shipYaw,
        shipHull: preState.ship.hull,
        shipMaxHull: preState.ship.maxHull,
        isSailing: preState.isSailing,
        crew: preState.db.crew,
        activeCrewId: preState.activeCrewId,
        currentIslandId: preState.currentIslandId,
        clearedEncounters: preState.clearedEncounters,
        completedStoryBeats: Object.entries(preState.story.beatStates ?? {})
          .filter(([, b]) => b.status === 'completed')
          .map(([id]) => id),
        bounty: preState.bounty,
        openSeaWantedTier: preState.openSeaNaval.wanted.tier,
        combatMode: preState.combatMode,
        cameraYaw: simWorld.cameraYaw,
        cameraPitch: simWorld.cameraPitch,
        cameraZoom: simWorld.cameraZoom,
      });

      const cleanup = planExitCleanup(from, to, reason);
      if (cleanup.flushInput) {
        inputController.flushForTransition();
      }
      if (cleanup.resetSimTransients) {
        resetTransientCombatSim(simWorld);
      }

      const cleanupPatch = buildCleanupPatchFromPlan(preState, cleanup);
      apply({ from, cleanup, cleanupPatch, payload });

      const postState = get();
      syncDocumentPhaseState(postState.phase);

      const inv = assertModeInvariants(buildModeSnapshotFromStore(postState));
      if (!inv.ok) {
        console.warn(
          `[modeTransition] Invariant violation on ${from} -> ${to} (${reason}):`,
          inv.violations,
        );
      }
      return true;
    } finally {
      transitionInProgress = false;
    }
  };

  /**
   * Shared load teardown & hydration helper used by both loadGame and loadFromCloudSlot (F2).
   * Always lands in clean 'playing' exploration or sailing with Option A sea-state reset.
   */
  const applyLoadedVoyage = (
    parsed: PersistedSaveData,
    source: 'load_local' | 'load_cloud',
    extraPatch?: Partial<GameStoreState>,
  ): boolean => {
    if (!parsed || !parsed.db || !Array.isArray(parsed.db.islands)) return false;

    const seed = createSeedDatabase();
    const hydratedCrew = (parsed.db.crew ?? seed.crew).map((c) => ({
      ...c,
      fightingStyle: resolveFightingStyle(c),
    }));
    const hydratedDb: GameDatabase = {
      ...seed,
      ...parsed.db,
      crew: hydratedCrew,
      classKits:
        Array.isArray(parsed.db.classKits) && parsed.db.classKits.length > 0
          ? parsed.db.classKits
          : seed.classKits,
      story: parsed.db.story ?? seed.story,
    };
    const restoredStory = parsed.story ?? createInitialStorySaveState(hydratedDb);
    const restoredIsSailing = Boolean(parsed.isSailing);
    const targetMode: GameMode = restoredIsSailing ? 'sailing' : 'exploration';

    return transitionToMode(targetMode, source, ({ cleanupPatch }) => {
      simWorld.playerPos = { ...parsed.playerPos };
      simWorld.playerVel = { x: 0, y: 0, z: 0 };
      simWorld.shipPos = { ...parsed.shipPos };
      simWorld.shipYaw = parsed.shipYaw ?? 0;
      simWorld.shipHydro = createInitialHydrodynamicsBody(
        parsed.shipPos.x,
        parsed.shipPos.z,
        parsed.shipYaw ?? 0,
      );
      simWorld.playerMode = restoredIsSailing ? 'sail' : 'walk';
      simWorld.sailOpen = restoredIsSailing;
      const restoredActiveCrewId = parsed.activeCrewId ?? 'capt-rowan';
      placeCompanionsNearPlayer(hydratedDb, restoredActiveCrewId);

      set({
        ...cleanupPatch,
        db: hydratedDb,
        story: restoredStory,
        activeStoryBeatModalId: null,
        gold: parsed.gold,
        bounty: parsed.bounty,
        inventory: parsed.inventory,
        unlockedIslands: parsed.unlockedIslands,
        discoveredLandmarks: parsed.discoveredLandmarks,
        openedChests: parsed.openedChests,
        gatheredNodes: parsed.gatheredNodes,
        clearedEncounters: parsed.clearedEncounters,
        placedBuilds: parsed.placedBuilds ?? [],
        ship: parsed.ship,
        timeOfDay: parsed.timeOfDay ?? 10.5,
        weather: parsed.weather ?? 'clear',
        isSailing: restoredIsSailing,
        hudMode: restoredIsSailing ? 'sail' : 'walk',
        hudSailGear: simWorld.shipHydro.sailGear,
        combatMode: parsed.combatMode ?? 'open-world',
        activeCrewId: restoredActiveCrewId,
        companionStatuses: {},
        combat: null,
        navalBattle: null,
        escapeState: null,
        openWorldFight: null,
        islandGruntRuntime: markClearedGruntGroupsDead(
          createIslandGruntRuntime(hydratedDb),
          parsed.clearedEncounters,
        ),
        openSeaNaval: createInitialOpenSeaNavalState(),
        lockOnEnabled: false,
        lockedTargetId: null,
        lockedTargetLabel: null,
        pausedFromPhase: null,
        pvpActive: false,
        pvpLobbyOpen: false,
        pvpMatchResult: null,
        pvpCampaignSnapshot: null,
        practiceArenaActive: false,
        practiceReturnPhase: 'title',
        practiceCampaignSnapshot: null,
        comboLearnerActive: false,
        comboLearnerSession: null,
        phase: 'playing',
        activePanel: null,
        pendingPostBossEscapeIslandId: null,
        bossRetryPrompt: null,
        ...(extraPatch ?? {}),
      });
    });
  };

  const recordDeferredRivalBossOutcome = (
    bossRt: BossEncounterRuntime | null | undefined,
    outcome: 'won' | 'lost',
  ): void => {
    if (!bossRt?.rivalCrewId) return;
    const evt = createDeferredRivalOutcome(bossRt, outcome);
    if (!evt) return;
    set((s) => ({ deferredRivalOutcomes: [...s.deferredRivalOutcomes, evt] }));
  };

  const triggerPostBossEscapeOrDefer = (
    islandId: string,
    bossRt?: BossEncounterRuntime | null,
  ): void => {
    // Lab / Variations staged boss encounters NEVER trigger Escape the Island
    if (bossRt?.entrySource === 'lab') return;
    const postState = get();
    const battleIsland =
      postState.db.islands.find((i) => i.id === islandId) ?? postState.db.islands[0];
    if (!battleIsland) return;

    // If a story aftermath modal is open, defer Escape until the story modal closes
    if (postState.activeStoryBeatModalId) {
      set({ pendingPostBossEscapeIslandId: battleIsland.id });
      return;
    }

    const postBossCheck = evaluateEscapeTrigger({
      island: battleIsland,
      playerPos: { x: simWorld.playerPos.x, z: simWorld.playerPos.z },
      patrolPos: { x: simWorld.patrolPos.x, z: simWorld.patrolPos.z },
      patrolChasing: simWorld.patrolChasing,
      afterBossVictory: true,
    });
    if (postBossCheck.shouldTrigger && postBossCheck.reason) {
      postState.startIslandEscape({
        islandId: battleIsland.id,
        reason: postBossCheck.reason,
        headline: postBossCheck.headline,
      });
    }
  };

  const finalizeOpenWorldVictory = (
    fight: OpenWorldFightState,
    nextDb: GameDatabase,
    nextActiveCrewId?: string,
    bannerPrefix = 'Team Victory!',
  ): void => {
    const state = get();
    if (state.pvpActive) {
      const teamASurvivors = nextDb.crew.filter((c) => c.recruited && c.stats.hp > 0).length;
      const result = buildPvpMatchSummary({
        config: state.pvpConfig,
        winner: 'teamA',
        combatMode: 'open-world',
        roundsOrSeconds: Math.max(1, Math.round(fight.elapsedFightTime)),
        teamASurvivors,
        teamBSurvivors: 0,
        baseCrew: state.pvpCampaignSnapshot?.crew ?? state.db.crew,
      });
      set({
        openWorldFight: null,
        lockedTargetId: null,
        lockedTargetLabel: null,
        ...(nextActiveCrewId ? { activeCrewId: nextActiveCrewId } : {}),
        lastOutcome: 'victory',
        pvpMatchResult: result,
        db: nextDb,
      });
      soundFx.playVictory();
      state.pushToast(`PvP Arena: Team A Victory (${state.pvpConfig.format.toUpperCase()})!`, 'gold');
      return;
    }

    const encounter = state.db.encounters.find((e) => e.id === fight.encounterId);
    const totalXp = fight.enemies.reduce((sum, e) => sum + e.xpReward, 0);
    const totalGold = fight.enemies.reduce((sum, e) => sum + e.goldDrop, 0);
    const totalBounty = fight.enemies.reduce((sum, e) => sum + e.bountyIncrease, 0);
    const nextInv = { ...state.inventory };
    for (const e of fight.enemies) {
      for (const l of e.lootTable) {
        nextInv[l.itemId] = (nextInv[l.itemId] ?? 0) + l.qty;
      }
    }
    const rewardedCrew = nextDb.crew.map((member) => {
      if (!member.recruited) return member;
      const newXp = member.xp + totalXp;
      const newLevel = Math.max(member.level, Math.floor(newXp / 150) + 1);
      const maxHp = member.stats.maxHp + (newLevel > member.level ? 6 : 0);
      return {
        ...member,
        xp: newXp,
        level: newLevel,
        loyalty: Math.min(100, member.loyalty + 4),
        stats: {
          ...member.stats,
          maxHp,
          hp: Math.max(Math.round(maxHp * 0.35), member.stats.hp),
          stamina: member.stats.maxStamina,
        },
      };
    });
    const gruntRuntime = fight.gruntGroupId
      ? syncGruntGroupFromFight(state.islandGruntRuntime, {
          ...fight,
          enemies: fight.enemies.map((e) => ({ ...e, hp: 0 })),
        })
      : state.islandGruntRuntime;
    const gruntGroups = fight.gruntGroupId
      ? Object.values(gruntRuntime).flat().filter((g) => g.encounterId === fight.encounterId)
      : [];
    const gruntIslandCleared =
      !fight.gruntGroupId || gruntGroups.every((g) => !groupIsAlive(g));
    const cleared =
      gruntIslandCleared && !state.clearedEncounters.includes(fight.encounterId)
        ? [...state.clearedEncounters, fight.encounterId]
        : state.clearedEncounters;

    if (fight.encounterId === 'enc-navy-patrol-sea') {
      simWorld.patrolPos.x = 75;
      simWorld.patrolPos.z = -110;
      simWorld.patrolChasing = false;
    }

    set({
      openWorldFight: null,
      lockedTargetId: null,
      lockedTargetLabel: null,
      ...(nextActiveCrewId ? { activeCrewId: nextActiveCrewId } : {}),
      lastOutcome: 'victory',
      gold: state.gold + totalGold,
      bounty: state.bounty + totalBounty,
      inventory: nextInv,
      clearedEncounters: cleared,
      islandGruntRuntime: gruntRuntime,
      db: { ...nextDb, crew: rewardedCrew },
    });
    soundFx.playVictory();
    state.pushToast(
      `${bannerPrefix} +${totalGold}G, +${totalXp} XP, Bounty +${totalBounty.toLocaleString()}!`,
      'gold',
    );
    recordDeferredRivalBossOutcome(fight.bossEncounter, 'won');
    if (encounter && gruntIslandCleared) {
      state.progressQuestObjective('combat', encounter.id, 1);
      if (encounter.victoryControlShift) {
        state.changeIslandControl(encounter.islandId, encounter.victoryControlShift, 'Garrison Defeated');
      }
      get().applyStoryCombatOutcome(encounter.id, 'won');
    }
    const wasBossClash =
      Boolean(fight.bossEncounter) ||
      fight.enemies.some((e) => e.isBoss) ||
      encounter?.id === 'enc-bastion-commander' ||
      encounter?.id === 'enc-saltspire-garrison' ||
      encounter?.id === 'enc-cinderwake-raiders';
    if (wasBossClash && gruntIslandCleared) {
      triggerPostBossEscapeOrDefer(encounter?.islandId ?? fight.islandId, fight.bossEncounter);
    }
  };

  return {
    phase: 'title',
    activePanel: null,
    dockCollapsed: false,
    muted: false,
    hasSave: hasSavedStorage(),

    db: INITIAL_SEED_DB,

    gold: 180,
    bounty: 1500000,
    inventory: createDefaultInventory(),
    unlockedIslands: ['windward-cay', 'coralhaven-atoll'],
    discoveredLandmarks: ['lm-windward-beacon'],
    openedChests: [],
    gatheredNodes: [],
    clearedEncounters: [],
    placedBuilds: [],
    selectedBuildBlueprintId: 'ramp',

    ship: createDefaultShip(),
    isSailing: false,
    hudMode: 'walk',
    hudSpeedKnots: 0,
    hudSailGear: 'stopped',
    hudWaveRegime: 'beam',
    hudIsPivoting: false,
    hudStamina: 100,
    hudMaxStamina: 100,
    currentIslandId: 'windward-cay',
    currentZoneName: INITIAL_SEED_DB.islands[0]?.zones?.[0]?.name ?? 'Blossom Harbor Quay',
    currentSeason: INITIAL_SEED_DB.islands[0]?.seasonProfile?.primarySeason ?? 'spring',
    nearbyPrompt: null,
    lockOnEnabled: false,
    lockedTargetId: null,
    lockedTargetLabel: null,

    crewAutonomy: INITIAL_CREW_AUTONOMY,
    islandStealthCover: 88,
    stealthAlertLevel: 'hidden',
    crewAgentBusyId: null,
    crewRosterAiBusy: false,
    crewAgentError: null,
    activeTalkCrewId: null,
    crewDialogueHistory: {},
    crewAiFeed: [],
    unreadCrewAiCount: 0,

    timeOfDay: 10.5,
    weather: 'clear',
    timePaused: false,

    combatMode: 'open-world',
    showDamageVisuals: loadDamageVisualsPreference(),
    uiPrefs: loadUiPrefs(),
    activeCrewId: 'capt-rowan',
    companionStatuses: {},
    combat: null,
    navalBattle: null,
    openSeaNaval: createInitialOpenSeaNavalState(),
    openWorldFight: null,
    islandGruntRuntime: createIslandGruntRuntime(INITIAL_SEED_DB),
    escapeState: null,
    pausedFromPhase: null,
    lastOutcome: null,
    story: INITIAL_STORY_STATE,
    activeStoryBeatModalId: null,
    deferredRivalOutcomes: [],
    pendingPostBossEscapeIslandId: null,
    bossRetryPrompt: null,

    combatFeelPreset: 'balanced',
    audioSoundscape: 'brass',
    bossArchetype: 'vane_titan',
    telegraphStyle: 'ring',
    saga2Biome: 'volcanic_spire',
    variationsBarOpen: false,
    cloudSaveSlots: [1, 2, 3].map((slot) => ({
      slot,
      label: `Log Pose Slot ${slot}`,
      islandName: 'Empty Slot',
      activeArcTitle: 'Not Started',
      bounty: 0,
      gold: 0,
      updatedAt: null,
      hasData: false,
    })),
    cloudBackendKind: 'local-server',
    cloudSyncBusy: false,
    pvpLobbyOpen: false,
    pvpActive: false,
    pvpConfig: DEFAULT_PVP_CONFIG,
    pvpReturnPhase: 'title',
    pvpMatchResult: null,
    pvpCampaignSnapshot: null,
    practiceArenaActive: false,
    practiceReturnPhase: 'title',
    practiceCampaignSnapshot: null,
    comboLearnerActive: false,
    comboLearnerSession: null,
    toasts: [],
    activityLog: [],
    tutorial: createInitialTutorialState(false, loadTutorialCompleted()),

    startGame: (silent = false) => {
      if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      const state = get();
      // First-time interactive players start on Corsair's Cove (skippable Tutorial Island)
      if (
        !silent &&
        !state.hasSave &&
        !state.tutorial.completed &&
        !state.tutorial.skipped &&
        !loadTutorialCompleted()
      ) {
        state.startTutorial();
        return;
      }

      const targetMode: GameMode = state.isSailing ? 'sailing' : 'exploration';
      const ok = transitionToMode(targetMode, 'start_game', ({ cleanupPatch }) => {
        set({
          ...cleanupPatch,
          phase: 'playing',
          pausedFromPhase: null,
          activePanel: null,
          activeStoryBeatModalId: null,
          openWorldFight: null,
          combat: null,
          navalBattle: null,
          escapeState: null,
        });
      });
      if (ok && !silent) soundFx.playSailHorn();
    },

    startTutorial: () => {
      if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      const state = get();
      const tutIsland = createTutorialIsland();
      const land = getIslandLandingWorldPos(tutIsland);
      const dock = getIslandDockWorldPos(tutIsland);
      const ok = transitionToMode('exploration', 'start_game', ({ cleanupPatch }) => {
        simWorld.playerPos.x = land.x;
        simWorld.playerPos.y = Math.max(0.4, land.y + 0.12);
        simWorld.playerPos.z = land.z;
        simWorld.playerVel = { x: 0, y: 0, z: 0 };
        simWorld.playerGrounded = true;
        // Face south-inland toward the sunlit courtyard, supply crate, sparring ring & watchtower
        simWorld.playerYaw = 0;
        simWorld.cameraYaw = Math.PI;
        simWorld.cameraPitch = 0.34;
        simWorld.playerMode = 'walk';
        simWorld.shipPos.x = dock.x + Math.sin(dock.yaw) * 4.5;
        simWorld.shipPos.y = 0.25;
        simWorld.shipPos.z = dock.z + Math.cos(dock.yaw) * 4.5;
        simWorld.shipYaw = dock.yaw;
        simWorld.shipSpeed = 0;
        simWorld.sailOpen = false;
        simWorld.shipHydro.x = simWorld.shipPos.x;
        simWorld.shipHydro.z = simWorld.shipPos.z;
        simWorld.shipHydro.yaw = simWorld.shipYaw;
        simWorld.shipHydro.sailGear = 'stopped';
        simWorld.shipHydro.surgeSpeed = 0;
        resetTransientCombatSim(simWorld);
        placeCompanionsNearPlayer(state.db, state.activeCrewId);

        set({
          ...cleanupPatch,
          phase: 'playing',
          pausedFromPhase: null,
          activePanel: null,
          activeStoryBeatModalId: null,
          openWorldFight: null,
          combat: null,
          navalBattle: null,
          escapeState: null,
          isSailing: false,
          hudMode: 'walk',
          hudSailGear: 'stopped',
          currentIslandId: TUTORIAL_ISLAND_ID,
          currentZoneName: tutIsland.zones?.[0]?.name ?? 'Training Pier & Sandy Quay',
          currentSeason: 'spring',
          clearedEncounters: state.clearedEncounters.filter((id) => id !== TUTORIAL_ENCOUNTER_ID),
          gatheredNodes: state.gatheredNodes.filter((id) => !id.startsWith('res-tut-')),
          openedChests: state.openedChests.filter((id) => !id.startsWith('chest-tut-')),
          tutorial: createInitialTutorialState(true, false),
        });
      });
      if (ok) {
        soundFx.playSailHorn();
        get().pushToast(
          "Welcome to Corsair's Cove! Complete the training missions or Skip Tutorial anytime.",
          'gold',
        );
      }
    },

    skipTutorial: () => {
      const state = get();
      saveTutorialCompleted(true);
      const windward =
        state.db.islands.find((i) => i.id === 'windward-cay') ?? state.db.islands[0];
      const land = getIslandLandingWorldPos(windward);
      const dock = getIslandDockWorldPos(windward);

      const moveToWindward = () => {
        simWorld.playerPos.x = land.x;
        simWorld.playerPos.y = Math.max(0.4, land.y + 0.12);
        simWorld.playerPos.z = land.z;
        simWorld.playerVel = { x: 0, y: 0, z: 0 };
        simWorld.playerGrounded = true;
        simWorld.playerYaw = Math.PI;
        simWorld.cameraYaw = 0;
        simWorld.playerMode = 'walk';
        simWorld.shipPos.x = dock.x + Math.sin(dock.yaw) * 4.5;
        simWorld.shipPos.y = 0.25;
        simWorld.shipPos.z = dock.z + Math.cos(dock.yaw) * 4.5;
        simWorld.shipYaw = dock.yaw;
        simWorld.shipSpeed = 0;
        simWorld.sailOpen = false;
        simWorld.shipHydro.x = simWorld.shipPos.x;
        simWorld.shipHydro.z = simWorld.shipPos.z;
        simWorld.shipHydro.yaw = simWorld.shipYaw;
        simWorld.shipHydro.sailGear = 'stopped';
        simWorld.shipHydro.surgeSpeed = 0;
        resetTransientCombatSim(simWorld);
        placeCompanionsNearPlayer(state.db, state.activeCrewId);
      };

      const onTutorialIsland =
        state.currentIslandId === TUTORIAL_ISLAND_ID ||
        state.openWorldFight?.encounterId === TUTORIAL_ENCOUNTER_ID;

      const nextTut = skipTutorialState(state.tutorial);
      if (onTutorialIsland) {
        transitionToMode('exploration', 'start_game', ({ cleanupPatch }) => {
          moveToWindward();
          set({
            ...cleanupPatch,
            phase: 'playing',
            pausedFromPhase: null,
            activePanel: null,
            openWorldFight: null,
            combat: null,
            navalBattle: null,
            escapeState: null,
            isSailing: false,
            hudMode: 'walk',
            hudSailGear: 'stopped',
            currentIslandId: windward.id,
            currentZoneName: windward.zones?.[0]?.name ?? 'Blossom Harbor Quay',
            currentSeason: windward.seasonProfile?.primarySeason ?? 'spring',
            tutorial: nextTut,
          });
        });
      } else {
        set({
          tutorial: nextTut,
          phase: state.phase === 'paused' ? 'playing' : state.phase,
          pausedFromPhase: null,
        });
      }
      soundFx.playSailHorn();
      get().pushToast('Tutorial skipped — Welcome to Windward Cay! Set your own course.', 'teal');
    },

    dismissTutorialPopup: () => {
      if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      set((s) => ({ tutorial: dismissTutorialPopupState(s.tutorial) }));
    },

    reopenTutorialPopup: () => {
      set((s) => ({ tutorial: reopenTutorialPopupState(s.tutorial) }));
    },

    recordTutorialSignal: (event) => {
      const state = get();
      if (!state.tutorial.active) return;
      const res = recordTutorialEvent(state.tutorial, event);
      if (res.state === state.tutorial) return;

      set({
        tutorial: res.state,
        ...(res.rewardGold > 0 ? { gold: state.gold + res.rewardGold } : {}),
      });

      if (res.missionCompleted) {
        soundFx.playVictory();
        if (res.tutorialFinished) {
          saveTutorialCompleted(true);
          get().pushToast(
            `Training Complete! +${res.rewardGold}G — Suncrest Sea awaits!`,
            'gold',
          );
        } else {
          get().pushToast(
            `Tutorial Mission Complete: ${res.missionCompleted.title} (+${res.rewardGold}G)!`,
            'gold',
          );
        }
      }
    },

    launchTutorialSpar: () => {
      const state = get();
      if (state.tutorial.popupOpen) {
        set((s) => ({ tutorial: dismissTutorialPopupState(s.tutorial) }));
      }
      state.startCombatEncounter(TUTORIAL_ENCOUNTER_ID);
    },

    sailTutorialToWindward: () => {
      const state = get();
      saveTutorialCompleted(true);
      const windward =
        state.db.islands.find((i) => i.id === 'windward-cay') ?? state.db.islands[0];
      const land = getIslandLandingWorldPos(windward);
      const dock = getIslandDockWorldPos(windward);

      const finalRes = recordTutorialEvent(state.tutorial, { type: 'docked_windward' });
      const bonusGold = finalRes.rewardGold;
      transitionToMode('exploration', 'start_game', ({ cleanupPatch }) => {
        simWorld.playerPos.x = land.x;
        simWorld.playerPos.y = Math.max(0.4, land.y + 0.12);
        simWorld.playerPos.z = land.z;
        simWorld.playerVel = { x: 0, y: 0, z: 0 };
        simWorld.playerGrounded = true;
        simWorld.playerYaw = Math.PI;
        simWorld.cameraYaw = 0;
        simWorld.playerMode = 'walk';
        simWorld.shipPos.x = dock.x + Math.sin(dock.yaw) * 4.5;
        simWorld.shipPos.y = 0.25;
        simWorld.shipPos.z = dock.z + Math.cos(dock.yaw) * 4.5;
        simWorld.shipYaw = dock.yaw;
        simWorld.shipSpeed = 0;
        simWorld.sailOpen = false;
        simWorld.shipHydro.x = simWorld.shipPos.x;
        simWorld.shipHydro.z = simWorld.shipPos.z;
        simWorld.shipHydro.yaw = simWorld.shipYaw;
        simWorld.shipHydro.sailGear = 'stopped';
        simWorld.shipHydro.surgeSpeed = 0;
        resetTransientCombatSim(simWorld);
        placeCompanionsNearPlayer(state.db, state.activeCrewId);

        set({
          ...cleanupPatch,
          phase: 'playing',
          activePanel: null,
          openWorldFight: null,
          isSailing: false,
          hudMode: 'walk',
          hudSailGear: 'stopped',
          currentIslandId: windward.id,
          currentZoneName: windward.zones?.[0]?.name ?? 'Blossom Harbor Quay',
          currentSeason: windward.seasonProfile?.primarySeason ?? 'spring',
          gold: state.gold + bonusGold,
          tutorial: {
            ...finalRes.state,
            active: false,
            completed: true,
            popupOpen: false,
          },
        });
      });
      soundFx.playVictory();
      get().pushToast(
        bonusGold > 0
          ? `Arrived at Windward Cay! Tutorial Graduated (+${bonusGold}G)!`
          : 'Arrived at Windward Cay — Your Suncrest Sea adventure begins!',
        'gold',
      );
    },

    pauseGame: () => {
      const state = get();
      if (state.phase === 'title' || state.phase === 'paused') return;
      if (
        state.openWorldFight?.bossEncounter?.ultimateCutsceneActive ||
        state.combat?.bossEncounter?.ultimateCutsceneActive
      ) {
        return;
      }
      transitionToMode(
        'paused',
        'pause',
        ({ cleanupPatch }) => {
          set({
            ...cleanupPatch,
            phase: 'paused',
            pausedFromPhase: state.phase,
          });
        },
        { silentOnBlock: true },
      );
    },

    resumeGame: () => {
      const state = get();
      if (state.phase !== 'paused') return;
      const inferredPhase: AppPhase =
        state.pausedFromPhase &&
        state.pausedFromPhase !== 'paused' &&
        state.pausedFromPhase !== 'title' &&
        state.pausedFromPhase !== 'gameover'
          ? state.pausedFromPhase
          : state.combat
            ? 'combat'
            : state.navalBattle
              ? 'naval'
              : state.escapeState
                ? 'escape'
                : 'playing';
      const targetMode = deriveUnderlyingMode({
        ...buildModeSnapshotFromStore(state),
        phase: inferredPhase,
      });
      if (targetMode === 'title') return;
      transitionToMode(
        targetMode,
        'resume',
        ({ cleanupPatch }) => {
          set({
            ...cleanupPatch,
            phase: inferredPhase,
            pausedFromPhase: null,
          });
        },
        { silentOnBlock: true },
      );
    },

    quitToTitle: () => {
      transitionToMode(
        'title',
        'quit_to_title',
        ({ cleanupPatch }) => {
          set({
            ...cleanupPatch,
            phase: 'title',
            pausedFromPhase: null,
            openWorldFight: null,
            combat: null,
            navalBattle: null,
            escapeState: null,
            openSeaNaval: { ...get().openSeaNaval, inCombat: false },
            lockOnEnabled: false,
            lockedTargetId: null,
            lockedTargetLabel: null,
            activePanel: null,
            activeStoryBeatModalId: null,
            pvpActive: false,
            pvpLobbyOpen: false,
            pvpMatchResult: null,
            pvpCampaignSnapshot: null,
            practiceArenaActive: false,
            practiceReturnPhase: 'title',
            practiceCampaignSnapshot: null,
            comboLearnerActive: false,
            comboLearnerSession: null,
          });
        },
        { silentOnBlock: true },
      );
    },

    setPhase: (phase) => {
      const state = get();
      if (phase === 'paused') {
        state.pauseGame();
        return;
      }
      if (phase === 'title') {
        state.quitToTitle();
        return;
      }
      if (phase === 'playing') {
        if (state.phase === 'paused') {
          state.resumeGame();
          return;
        }
        if (state.phase === 'title') {
          state.startGame(true);
          return;
        }
        if (state.phase === 'playing') {
          return;
        }
        const targetMode: GameMode = state.isSailing ? 'sailing' : 'exploration';
        transitionToMode(
          targetMode,
          'set_phase',
          ({ cleanupPatch }) => {
            set({
              ...cleanupPatch,
              phase: 'playing',
              pausedFromPhase: null,
            });
          },
          { silentOnBlock: true },
        );
        return;
      }
      console.warn(
        `[modeTransition] Ignored direct setPhase('${phase}'); use the dedicated mode transition action.`,
      );
    },

    applyLoadedVoyageSnapshot: (parsed, source = 'load_cloud', extraPatch) =>
      applyLoadedVoyage(parsed, source, extraPatch),

  setActivePanel: (panel) => {
    set((s) => {
      const nextPanel = s.activePanel === panel ? null : panel;
      return {
        activePanel: nextPanel,
        unreadCrewAiCount: nextPanel === 'crew' || nextPanel === 'log' ? 0 : s.unreadCrewAiCount,
      };
    });
  },

  toggleDockCollapsed: () => set((s) => ({ dockCollapsed: !s.dockCollapsed })),

  toggleMuted: () =>
    set((s) => {
      const next = !s.muted;
      soundFx.setMuted(next);
      return { muted: next };
    }),

  pushToast: (text, tone = 'gold', explicitCategory) => {
    const id = `toast-${toastSeq++}`;
    const state = get();
    const inferredCategory: ActivityLogEntry['category'] =
      explicitCategory ??
      (state.phase === 'naval' || /naval|broadside|chain-shot|warship|boarding/i.test(text)
        ? 'naval'
        : state.phase === 'escape' || /escape|vice admiral|wrong path/i.test(text)
          ? 'escape'
          : state.phase === 'combat' || state.openWorldFight || /combat|dodge|dmg|crit|defeated/i.test(text)
            ? 'combat'
            : /ai mind|ai crew|broke off|personal quest|stealth|rejoined|dispatched|pilfer|loot/i.test(text)
              ? 'crew-ai'
              : 'voyage');
    const logEntry: ActivityLogEntry = {
      id: `log-${id}`,
      timestamp: new Date().toISOString(),
      category: inferredCategory,
      tone,
      text,
    };
    set((s) => ({
      // Keep floating HUD crisp: at most 2 concurrent toast banners
      toasts: [...s.toasts.slice(-1), { id, text, tone }],
      activityLog: [logEntry, ...s.activityLog].slice(0, 60),
    }));
    if (typeof window !== 'undefined') {
      window.setTimeout(() => {
        get().dismissToast(id);
      }, 3400);
    }
  },

  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

  pushCrewAiFeedEntry: (entryInput) => {
    const entry = createCrewAiFeedEntry(entryInput);
    const viewingFeed = get().activePanel === 'crew' || get().activePanel === 'log';
    const isUrgent =
      entry.category === 'loot-theft' ||
      entry.category === 'personal-quest' ||
      entry.category === 'ai-breakoff' ||
      entry.category === 'quest-complete';
    set((s) => ({
      crewAiFeed: [entry, ...s.crewAiFeed].slice(0, 40),
      unreadCrewAiCount: viewingFeed ? 0 : s.unreadCrewAiCount + (isUrgent ? 1 : 0),
    }));
  },

  markCrewAiFeedRead: () => set({ unreadCrewAiCount: 0 }),

  clearActivityLog: () => set({ activityLog: [] }),

  syncHudFromSim: (payload) => {
    set((s) => ({
      hudMode: payload.mode,
      hudSpeedKnots: payload.speedKnots,
      hudSailGear: payload.sailGear ?? s.hudSailGear,
      hudWaveRegime: payload.waveRegime ?? s.hudWaveRegime,
      hudIsPivoting: payload.isPivoting ?? s.hudIsPivoting,
      hudStamina: Math.round(payload.stamina),
      hudMaxStamina: Math.round(payload.maxStamina),
      currentIslandId: payload.currentIslandId,
      currentZoneName: payload.currentZoneName ?? s.currentZoneName,
      currentSeason: payload.currentSeason ?? s.currentSeason,
      nearbyPrompt: payload.nearbyPrompt,
      timeOfDay: payload.timeOfDay,
      companionStatuses: payload.companionStatuses ?? s.companionStatuses,
    }));
  },

  boardOrDisembarkShip: () => {
    const state = get();
    if (state.phase !== 'playing') return;

    if (!state.isSailing) {
      const onTinyIslet = isTinyIntermediateIslet(state.currentIslandId);
      const onTutorialIsland = state.currentIslandId === TUTORIAL_ISLAND_ID;
      // Check if departing this island triggers Escape the Island (not allied OR Navy patrol in sight!)
      if (!onTinyIslet && !onTutorialIsland) {
        const currentIsland =
          state.db.islands.find((i) => i.id === state.currentIslandId) ??
          findNearestIsland(state.db.islands, simWorld.playerPos.x, simWorld.playerPos.z).island;
        const escapeCheck = evaluateEscapeTrigger({
          island: currentIsland,
          playerPos: { x: simWorld.playerPos.x, z: simWorld.playerPos.z },
          patrolPos: { x: simWorld.patrolPos.x, z: simWorld.patrolPos.z },
          patrolChasing: simWorld.patrolChasing,
        });
        if (escapeCheck.shouldTrigger && escapeCheck.reason) {
          state.startIslandEscape({
            islandId: currentIsland.id,
            reason: escapeCheck.reason,
            headline: escapeCheck.headline,
          });
          return;
        }
      }

      // Safe departure from allied harbor, tutorial atoll, or uncharted tiny islet -> board ship normally
      simWorld.playerMode = 'sail';
      simWorld.sailOpen = true;
      simWorld.shipHydro.x = simWorld.shipPos.x;
      simWorld.shipHydro.z = simWorld.shipPos.z;
      simWorld.shipHydro.yaw = simWorld.shipYaw;
      simWorld.shipHydro.sailGear = 'half';
      simWorld.shipHydro.surgeSpeed = 0;
      simWorld.playerPos.x = simWorld.shipPos.x;
      simWorld.playerPos.y = simWorld.shipPos.y + 1.4;
      simWorld.playerPos.z = simWorld.shipPos.z;
      set({ isSailing: true, hudMode: 'sail', hudSailGear: 'half', activePanel: null });
      soundFx.playSailHorn();
      state.pushToast(`Boarded ${state.ship.name} — Set sail across Suncrest Sea!`, 'teal');
      state.recordTutorialSignal({ type: 'boarded_ship' });
    } else {
      // Disembark to nearest major island, tutorial island, or tiny intermediate islet if close enough
      const dockableIslands = [
        ...state.db.islands,
        ...TINY_INTERMEDIATE_ISLETS,
        createTutorialIsland(),
        createSaga2PreviewIsland(state.saga2Biome),
      ];
      const { island, distance } = findNearestIsland(dockableIslands, simWorld.shipPos.x, simWorld.shipPos.z);
      if (distance <= island.radius + 26) {
        const land = getIslandLandingWorldPos(island);
        const dock = getIslandDockWorldPos(island);
        simWorld.shipPos.x = dock.x + Math.sin(dock.yaw) * 4.5;
        simWorld.shipPos.z = dock.z + Math.cos(dock.yaw) * 4.5;
        simWorld.shipYaw = dock.yaw;
        simWorld.shipSpeed = 0;
        simWorld.sailOpen = false;
        simWorld.shipHydro.x = simWorld.shipPos.x;
        simWorld.shipHydro.z = simWorld.shipPos.z;
        simWorld.shipHydro.yaw = simWorld.shipYaw;
        simWorld.shipHydro.sailGear = 'stopped';
        simWorld.shipHydro.surgeSpeed = 0;
        simWorld.playerPos.x = land.x;
        simWorld.playerPos.y = land.y + 0.1;
        simWorld.playerPos.z = land.z;
        simWorld.playerMode = 'walk';
        placeCompanionsNearPlayer(state.db, state.activeCrewId);
        const unlocked = state.unlockedIslands.includes(island.id)
          ? state.unlockedIslands
          : [...state.unlockedIslands, island.id];
        set({
          isSailing: false,
          hudMode: 'walk',
          hudSailGear: 'stopped',
          currentIslandId: island.id,
          unlockedIslands: unlocked,
        });
        state.pushToast(`Docked at ${island.name} — Fast travel unlocked!`, 'gold');
        if (island.id === 'windward-cay') {
          state.recordTutorialSignal({ type: 'docked_windward' });
        }
      } else {
        simWorld.shipSpeed = 0;
        simWorld.sailOpen = false;
        simWorld.playerPos.x = simWorld.shipPos.x + 3.2;
        simWorld.playerPos.y = 0.2;
        simWorld.playerPos.z = simWorld.shipPos.z;
        simWorld.playerMode = 'swim';
        set({ isSailing: false, hudMode: 'swim' });
        state.pushToast('Leapt overboard into open sea!', 'teal');
      }
    }
  },

  dockAtNearestIsland: () => {
    const state = get();
    const allDockables = [...state.db.islands, createTutorialIsland()];
    const { island } = findNearestIsland(allDockables, simWorld.shipPos.x, simWorld.shipPos.z);
    const land = getIslandLandingWorldPos(island);
    const dock = getIslandDockWorldPos(island);
    simWorld.shipPos.x = dock.x + Math.sin(dock.yaw) * 4.5;
    simWorld.shipPos.z = dock.z + Math.cos(dock.yaw) * 4.5;
    simWorld.shipYaw = dock.yaw;
    simWorld.shipSpeed = 0;
    simWorld.sailOpen = false;
    simWorld.playerPos.x = land.x;
    simWorld.playerPos.y = land.y + 0.1;
    simWorld.playerPos.z = land.z;
    simWorld.playerMode = 'walk';
    placeCompanionsNearPlayer(state.db, state.activeCrewId);
    const unlocked = state.unlockedIslands.includes(island.id)
      ? state.unlockedIslands
      : [...state.unlockedIslands, island.id];
    set({
      isSailing: false,
      hudMode: 'walk',
      currentIslandId: island.id,
      unlockedIslands: unlocked,
    });
    soundFx.playSailHorn();
    state.pushToast(`Docked safely at ${island.name}.`, 'gold');
    if (island.id === 'windward-cay') {
      state.recordTutorialSignal({ type: 'docked_windward' });
    }
  },

  setLockOnEnabled: (enabled) => {
    const state = get();
    if (!enabled) {
      set({ lockOnEnabled: false, lockedTargetId: null, lockedTargetLabel: null });
      state.pushToast('Lock-On OFF — Camera locked behind character heading.', 'teal');
      return;
    }

    // Prioritize living enemies in an active open-world fight
    if (state.openWorldFight) {
      const living = state.openWorldFight.enemies.filter((e) => e.hp > 0);
      if (living.length > 0) {
        const nearest = [...living].sort(
          (a, b) =>
            Math.hypot(a.x - simWorld.playerPos.x, a.z - simWorld.playerPos.z) -
            Math.hypot(b.x - simWorld.playerPos.x, b.z - simWorld.playerPos.z),
        )[0];
        set({
          lockOnEnabled: true,
          lockedTargetId: nearest.id,
          lockedTargetLabel: nearest.name,
        });
        state.pushToast(`Lock-On ON: ${nearest.name}`, 'crimson');
        state.recordTutorialSignal({ type: 'toggled_lock' });
        return;
      }
    }

    const allIslands = [...state.db.islands, createTutorialIsland()];
    const island = allIslands.find((i) => i.id === state.currentIslandId) ?? state.db.islands[0];
    if (island.encounterId && !state.clearedEncounters.includes(island.encounterId)) {
      const enc =
        island.encounterId === TUTORIAL_ENCOUNTER_ID
          ? createTutorialSparEncounter()
          : state.db.encounters.find((e) => e.id === island.encounterId);
      set({
        lockOnEnabled: true,
        lockedTargetId: island.encounterId,
        lockedTargetLabel: enc?.name ?? 'Enemy Garrison',
      });
      state.pushToast(`Lock-On ON: ${enc?.name ?? 'Enemy Garrison'}`, 'crimson');
    } else {
      set({
        lockOnEnabled: true,
        lockedTargetId: 'navy-patrol',
        lockedTargetLabel: 'Grand Navy Patrol Cutter',
      });
      state.pushToast('Lock-On ON: Grand Navy Patrol Cutter', 'navy');
    }
    state.recordTutorialSignal({ type: 'toggled_lock' });
  },

  toggleTargetLock: () => {
    const state = get();
    state.setLockOnEnabled(!state.lockOnEnabled);
  },

  cycleLockOnTarget: (dir: 1 | -1 = 1) => {
    const state = get();
    if (!state.openWorldFight) return;
    const living = state.openWorldFight.enemies.filter((e) => e.hp > 0);
    if (living.length === 0) return;
    const idx = living.findIndex((e) => e.id === state.lockedTargetId);
    const baseIdx = idx < 0 ? 0 : idx;
    const nextIdx = (baseIdx + dir + living.length) % living.length;
    const next = living[nextIdx];
    set({
      lockOnEnabled: true,
      lockedTargetId: next.id,
      lockedTargetLabel: next.name,
    });
    state.pushToast(`Locked Target: ${next.name}`, 'crimson');
  },

  setShowDamageVisuals: (enabled) => {
    saveDamageVisualsPreference(enabled);
    set({ showDamageVisuals: enabled });
  },

  updateUiPrefs: (patch) => {
    const next = sanitizeUiPrefs({ ...get().uiPrefs, ...patch });
    saveUiPrefs(next);
    inputController.setSprintMode(next.sprintMode);
    set({ uiPrefs: next });
  },

  setCombatMode: (mode) => {
    const state = get();
    if (state.combatMode === mode) return;
    if (
      state.openWorldFight?.bossEncounter?.ultimateCutsceneActive ||
      state.combat?.bossEncounter?.ultimateCutsceneActive
    ) {
      state.pushToast('Cannot switch combat modes during an Ultimate!', 'crimson');
      return;
    }
    // Bidirectional Handoff: Open-World -> Turn-Based preserving HP, positions, resources, statuses & cooldowns
    if (mode === 'turn-based' && state.openWorldFight) {
      if (state.openWorldFight.boardingMeta) {
        state.pushToast('Ship-deck boarding stays real-time.', 'navy');
        return;
      }
      const fight = state.openWorldFight;
      if (fight.bossEncounter) {
        const groundH = getWorldTerrainHeight(state.db.islands, simWorld.playerPos.x, simWorld.playerPos.z).height;
        simWorld.playerPos.y = Math.max(0.4, groundH);
        simWorld.playerVel.y = 0;
        simWorld.playerGrounded = true;
      }
      const encounter: EncounterData =
        state.db.encounters.find((e) => e.id === fight.encounterId) ?? {
          id: fight.encounterId,
          name: fight.encounterName,
          islandId: fight.islandId,
          description: 'Island skirmish',
          enemyIds: fight.enemies.map((e) => e.sourceId),
          victoryReputationGain: 6,
          bountyReward: 200000,
        };
      const arenaX = fight.bossEncounter ? fight.bossEncounter.arena.center.x : simWorld.playerPos.x;
      const arenaY = fight.bossEncounter ? fight.bossEncounter.arena.center.y : simWorld.playerPos.y;
      const arenaZ = fight.bossEncounter ? fight.bossEncounter.arena.center.z : simWorld.playerPos.z;
      const coverPoints: CombatCoverPoint[] = [
        { x: arenaX - 4.2, y: arenaY, z: arenaZ + 1.5, radius: 1.4, label: 'Basalt Cover' },
        { x: arenaX + 4.4, y: arenaY, z: arenaZ - 1.2, radius: 1.4, label: 'Timber Crates' },
      ];
      for (const b of state.placedBuilds) {
        if (b.grantsCover && Math.hypot(b.x - arenaX, b.z - arenaZ) < 35) {
          coverPoints.push({ x: b.x, y: b.y, z: b.z, radius: 1.8, label: b.name });
        }
      }
      const companionPositions: Record<string, { x: number; y: number; z: number }> = {};
      for (const [cid, comp] of Object.entries(simWorld.companions)) {
        companionPositions[cid] = { x: comp.x, y: comp.y, z: comp.z };
      }
      const activeParty = state.db.crew.filter((c) => c.recruited).slice(0, 4);
      const handoff = convertOpenWorldFightToTurnBased({
        fight,
        encounter,
        party: activeParty,
        activeCrewId: state.activeCrewId,
        playerPos: { ...simWorld.playerPos },
        companionPositions,
        weaponsDb: state.db.weapons,
        classKitsDb: state.db.classKits,
        coverPoints,
        isPvp: state.pvpActive,
        pvpOpponentControl: state.pvpActive ? state.pvpConfig.opponentControl : undefined,
      });

      const ok = transitionToMode(state.escapeState ? 'escape_arena' : 'turn_based_combat', 'combat_mode_handoff', ({ cleanupPatch }) => {
        set({
          ...cleanupPatch,
          combatMode: mode,
          phase: 'combat',
          pausedFromPhase: null,
          activePanel: null,
          combat: handoff.combat,
          openWorldFight: null,
          escapeState: state.escapeState,
          isSailing: false,
          ...(state.pvpActive ? { pvpConfig: { ...state.pvpConfig, combatMode: mode } } : {}),
        });
      });
      if (!ok) return;
      soundFx.playDiceRoll();
      state.pushToast(
        handoff.cancelledCharge
          ? `Turn-Based Handoff (charge cancelled, +${handoff.refundedResource} refunded)`
          : 'Turn-Based Handoff — HP, positions, resources & statuses preserved!',
        'gold',
      );
      return;
    }
    // Bidirectional Handoff: Turn-Based -> Open-World preserving HP, positions, resources, statuses & cooldowns
    if (mode === 'open-world' && state.phase === 'combat' && state.combat) {
      if (state.combat.arenaKind === 'ship-deck') {
        // Routed through guard matrix to enforce Invariant 6 (boarding stays Turn-Based)
        transitionToMode('open_world_combat', 'combat_mode_handoff', () => {});
        return;
      }
      const activeParty = state.db.crew.filter((c) => c.recruited).slice(0, 4);
      const baseCrew = state.pvpCampaignSnapshot?.crew ?? state.db.crew;
      const enemiesDbForHandoff = state.pvpActive
        ? [
            ...state.db.enemies,
            ...buildSyntheticEnemyTemplatesFromCrew(baseCrew, state.db.weapons, state.db.classKits),
          ]
        : state.db.enemies;
      const handoff = convertTurnBasedToOpenWorldFight({
        combat: state.combat,
        party: activeParty,
        activeCrewId: state.activeCrewId,
        enemiesDb: enemiesDbForHandoff,
        classKitsDb: state.db.classKits,
        feelPreset: state.combatFeelPreset,
      });

      const ok = transitionToMode('open_world_combat', 'combat_mode_handoff', ({ cleanupPatch }) => {
        simWorld.playerPos = { ...handoff.playerPos };
        simWorld.playerVel = { x: 0, y: 0, z: 0 };
        simWorld.playerMode = 'walk';
        for (const [cid, pos] of Object.entries(handoff.companionPositions)) {
          const existing = simWorld.companions[cid];
          simWorld.companions[cid] = {
            crewId: cid,
            x: pos.x,
            y: pos.y,
            z: pos.z,
            yaw: existing?.yaw ?? simWorld.playerYaw,
            walkDistance: 0,
            behavior: (handoff.updatedPartyVitals[cid]?.hp ?? 1) <= 0 ? 'ko' : 'combat',
            wanderAngle: 0,
            wanderTimer: 2,
            gatherTargetNodeId: null,
            gatherTimer: 0,
            attackCooldown: 1.0,
            hitFlashTimer: 0,
            lungeTimer: 0,
          };
        }
        delete simWorld.companions[handoff.nextActiveCrewId];

        const nextCrew = state.db.crew.map((m) => {
          const vitals = handoff.updatedPartyVitals[m.id];
          if (!vitals) return m;
          return {
            ...m,
            stats: { ...m.stats, hp: vitals.hp, stamina: vitals.stamina },
          };
        });
        const firstLiving =
          handoff.fight.enemies.find((e) => e.isBoss && e.hp > 0) ??
          handoff.fight.enemies.find((e) => e.hp > 0);
        const bossAutoLock = Boolean(handoff.fight.bossEncounter && firstLiving);
        const effectiveLockOn = bossAutoLock || state.lockOnEnabled;
        set({
          ...cleanupPatch,
          combatMode: mode,
          phase: state.escapeState ? 'escape' : 'playing',
          pausedFromPhase: null,
          combat: null,
          openWorldFight: handoff.fight,
          escapeState: state.escapeState,
          activeCrewId: handoff.nextActiveCrewId,
          db: { ...state.db, crew: nextCrew },
          lockOnEnabled: effectiveLockOn,
          lockedTargetId: effectiveLockOn && firstLiving ? firstLiving.id : null,
          lockedTargetLabel: effectiveLockOn && firstLiving ? firstLiving.name : null,
          ...(state.pvpActive ? { pvpConfig: { ...state.pvpConfig, combatMode: mode } } : {}),
        });
      });
      if (!ok) return;
      soundFx.playDiceRoll();
      state.pushToast('Open-World Handoff — HP, positions, resources & statuses preserved!', 'gold');
      return;
    }
    set({
      combatMode: mode,
      ...(state.pvpActive ? { pvpConfig: { ...state.pvpConfig, combatMode: mode } } : {}),
    });
    state.pushToast(
      mode === 'open-world'
        ? 'Combat Mode: OPEN-WORLD FREE-ROAM (Style Kits + Live Geometry + Dodge)'
        : 'Combat Mode: TURN-BASED TACTICAL (BG3 / D&D Party Grid)',
      'gold',
    );
  },

  toggleCombatMode: () => {
    const state = get();
    state.setCombatMode(state.combatMode === 'open-world' ? 'turn-based' : 'open-world');
  },

  setActiveCrewMember: (crewId) => {
    const state = get();
    if (crewId === state.activeCrewId) return;
    const member = state.db.crew.find((c) => c.id === crewId && c.recruited);
    if (!member) return;
    if (member.stats.hp <= 0) {
      state.pushToast(`${member.name} is knocked out! Heal them or finish the fight.`, 'crimson');
      return;
    }

    // Seamless 3D position handoff between previous active fighter and newly selected crewmate
    const prevId = state.activeCrewId;
    const prevMember = state.db.crew.find((c) => c.id === prevId);
    const targetComp = simWorld.companions[member.id];
    if (!state.isSailing) {
      const oldPos = { ...simWorld.playerPos };
      const oldYaw = simWorld.playerYaw;
      if (targetComp) {
        simWorld.playerPos.x = targetComp.x;
        simWorld.playerPos.y = targetComp.y;
        simWorld.playerPos.z = targetComp.z;
        simWorld.playerYaw = targetComp.yaw;
        delete simWorld.companions[member.id];
      }
      if (prevId && prevMember?.recruited) {
        simWorld.companions[prevId] = {
          crewId: prevId,
          x: oldPos.x,
          y: oldPos.y,
          z: oldPos.z,
          yaw: oldYaw,
          walkDistance: 0,
          behavior: prevMember.stats.hp <= 0 ? 'ko' : state.openWorldFight ? 'combat' : 'roam',
          wanderAngle: oldYaw + 1.1,
          wanderTimer: 2.2,
          gatherTargetNodeId: null,
          gatherTimer: 0,
          attackCooldown: 1.1,
          hitFlashTimer: 0,
          lungeTimer: 0,
        };
      }
    } else {
      delete simWorld.companions[member.id];
    }

    if (state.openWorldFight?.bossEncounter && !simWorld.playerGrounded) {
      // Force-land cleanly without refunding bossJumpsUsed / bossAirDashesUsed
      const groundH = getWorldTerrainHeight(state.db.islands, simWorld.playerPos.x, simWorld.playerPos.z).height;
      simWorld.playerPos.y = Math.max(0.4, groundH);
      simWorld.playerVel.y = 0;
      simWorld.playerGrounded = true;
    }

    const isBossFight = Boolean(state.openWorldFight?.bossEncounter);
    const baseProfile = computeDodgeProfile(member.stats.speed, state.combatFeelPreset);
    const profile = isBossFight ? computeBossDodgeProfile(baseProfile) : baseProfile;
    let nextFight: OpenWorldFightState | null = null;
    if (state.openWorldFight) {
      const cancelled = cancelOpenWorldCharge(state.openWorldFight, 'crew swap', state.db.classKits);
      const ensured = ensureCrewClassResource(cancelled.fight, member, state.db.classKits);
      nextFight = {
        ...cancelled.fight,
        classResources: {
          ...cancelled.fight.classResources,
          [member.id]: ensured.resource,
        },
        maxDodgeCharges: profile.maxCharges,
        dodgeCharges: Math.min(profile.maxCharges, Math.max(1, state.openWorldFight.dodgeCharges)),
        dodgeCooldownDuration: profile.cooldownSeconds,
      };
    }

    set({ activeCrewId: member.id, openWorldFight: nextFight });
    soundFx.playJump();
    state.pushToast(
      `Swapped to ${member.name} (SPD ${member.stats.speed} → ${profile.maxCharges} Dodges · ${profile.cooldownSeconds}s CD)`,
      'teal',
    );
  },

  triggerNearbyInteraction: () => {
    const state = get();
    const prompt = state.nearbyPrompt;
    if (!prompt) return;

    switch (prompt.kind) {
      case 'ship':
      case 'dock':
        state.boardOrDisembarkShip();
        break;
      case 'recruit':
        if (prompt.targetId) {
          state.recruitCrewMember(prompt.targetId);
        }
        break;
      case 'craft':
        set({ activePanel: 'craft' });
        break;
      case 'cook':
        set({ activePanel: 'cook' });
        break;
      case 'build':
        set({ activePanel: 'build' });
        break;
      case 'resource':
        if (prompt.targetId) {
          state.gatherResourceNode(prompt.islandId, prompt.targetId);
        }
        break;
      case 'chest':
        if (prompt.targetId) {
          state.openChest(prompt.islandId, prompt.targetId);
        }
        break;
      case 'encounter':
        if (prompt.targetId) {
          if (isGruntIslandEncounter(prompt.targetId)) break;
          if (isBossIslandEncounter(prompt.targetId)) {
            state.openBossEncounterDialogue(prompt.targetId);
            break;
          }
          state.startCombatEncounter(prompt.targetId);
        }
        break;
      case 'landmark':
        if (prompt.targetId) {
          state.discoverLandmark(prompt.targetId);
        }
        break;
      case 'story_anchor':
        if (prompt.targetId && !state.openWorldFight && state.phase === 'playing') {
          state.openStoryBeatModal(prompt.targetId);
        }
        break;
      case 'poneglyph':
        if (prompt.targetId) {
          const ok = state.decipherPoneglyph(prompt.targetId);
          if (!ok) {
            set({ activePanel: 'story' });
          }
        }
        break;
      case 'rival_ship':
        state.spawnBossVariationTest();
        break;
      case 'talk_crew':
        if (prompt.targetId) {
          state.openCrewTalk(prompt.targetId);
        }
        break;
    }
  },

  fastTravelToIsland: (islandId) => {
    const state = get();
    const island = state.db.islands.find((i) => i.id === islandId);
    if (!island) return;
    if (!state.unlockedIslands.includes(islandId)) {
      state.pushToast(`${island.name} dock is locked — sail there first to unlock fast travel!`, 'crimson');
      return;
    }

    const land = getIslandLandingWorldPos(island);
    const dock = getIslandDockWorldPos(island);
    simWorld.playerPos.x = land.x;
    simWorld.playerPos.y = land.y + 0.15;
    simWorld.playerPos.z = land.z;
    simWorld.playerVel = { x: 0, y: 0, z: 0 };
    simWorld.playerMode = 'walk';
    simWorld.shipPos.x = dock.x + Math.sin(dock.yaw) * 4.5;
    simWorld.shipPos.y = 0.25;
    simWorld.shipPos.z = dock.z + Math.cos(dock.yaw) * 4.5;
    simWorld.shipYaw = dock.yaw;
    simWorld.shipSpeed = 0;
    simWorld.sailOpen = false;
    placeCompanionsNearPlayer(state.db, state.activeCrewId);

    set({
      isSailing: false,
      hudMode: 'walk',
      currentIslandId: island.id,
      activePanel: null,
    });
    soundFx.playSailHorn();
    state.pushToast(`Fast traveled to ${island.name} (${island.seaRegion}).`, 'teal');
  },

  discoverLandmark: (landmarkId) => {
    const state = get();
    if (state.discoveredLandmarks.includes(landmarkId)) return;
    let foundName = 'Landmark';
    let xpReward = 60;
    let foundIslandId = state.currentIslandId;

    for (const isl of [...state.db.islands, createTutorialIsland()]) {
      const lm = isl.landmarks.find((l) => l.id === landmarkId);
      if (lm) {
        foundName = lm.name;
        xpReward = lm.xpReward;
        foundIslandId = isl.id;
        break;
      }
    }

    const nextCrew = state.db.crew.map((c) =>
      c.recruited ? { ...c, xp: c.xp + xpReward } : c,
    );
    const unlocked = state.unlockedIslands.includes(foundIslandId)
      ? state.unlockedIslands
      : [...state.unlockedIslands, foundIslandId];

    set({
      discoveredLandmarks: [...state.discoveredLandmarks, landmarkId],
      unlockedIslands: unlocked,
      db: { ...state.db, crew: nextCrew },
    });
    soundFx.playGather();
    state.pushToast(`Discovered ${foundName}! (+${xpReward} Crew XP)`, 'gold');
    state.progressQuestObjective('discover', landmarkId, 1);
  },

  gatherResourceNode: (islandId, resourceId, gathererName) => {
    const state = get();
    if (state.gatheredNodes.includes(resourceId)) {
      if (!gathererName) {
        state.pushToast('This resource node is already depleted.', 'navy');
      }
      return;
    }
    const allIslands = [
      ...state.db.islands,
      ...TINY_INTERMEDIATE_ISLETS,
      createTutorialIsland(),
      createSaga2PreviewIsland(state.saga2Biome),
    ];
    const island = allIslands.find((i) => i.id === islandId);
    const node = island?.resources.find((r) => r.id === resourceId);
    if (!island || !node) return;

    const bonuses = computeCrewShipBonuses(state.db);
    const controlYieldBonus =
      island.factionControl === 'allied' || island.factionControl === 'pirate-held' ? 1 : 0;
    const totalQty = node.yieldQty + controlYieldBonus + (bonuses.yieldPct >= 15 ? 1 : 0);

    const nextInv = {
      ...state.inventory,
      [node.itemId]: (state.inventory[node.itemId] ?? 0) + totalQty,
    };
    const itemDef = state.db.items.find((it) => it.id === node.itemId);

    set({
      inventory: nextInv,
      gatheredNodes: [...state.gatheredNodes, resourceId],
    });
    soundFx.playGather();
    state.pushToast(
      gathererName
        ? `${gathererName} gathered +${totalQty} ${itemDef?.name ?? node.itemId}`
        : `Gathered +${totalQty} ${itemDef?.name ?? node.itemId}`,
      'teal',
    );
    state.progressQuestObjective('gather', node.itemId, 1);
    if (!gathererName) {
      state.recordTutorialSignal({ type: 'gathered_supply' });
    }
  },

  openChest: (islandId, chestId) => {
    const state = get();
    if (state.openedChests.includes(chestId)) return;
    const allIslands = [
      ...state.db.islands,
      ...TINY_INTERMEDIATE_ISLETS,
      createTutorialIsland(),
      createSaga2PreviewIsland(state.saga2Biome),
    ];
    const island = allIslands.find((i) => i.id === islandId);
    const chest = island?.chests.find((c) => c.id === chestId);
    if (!chest) return;

    const nextInv = { ...state.inventory };
    const summary: string[] = [];
    for (const entry of chest.loot) {
      nextInv[entry.itemId] = (nextInv[entry.itemId] ?? 0) + entry.qty;
      const def = state.db.items.find((it) => it.id === entry.itemId);
      summary.push(`+${entry.qty} ${def?.name ?? entry.itemId}`);
    }

    set({
      inventory: nextInv,
      gold: state.gold + chest.goldReward,
      openedChests: [...state.openedChests, chestId],
    });
    soundFx.playVictory();
    state.pushToast(`Opened ${chest.name}: +${chest.goldReward}G, ${summary.join(', ')}`, 'gold');
    if (islandId === TUTORIAL_ISLAND_ID) {
      state.recordTutorialSignal({ type: 'gathered_supply' });
    }
  },

  recruitCrewMember: (crewId) => {
    const state = get();
    const member = state.db.crew.find((c) => c.id === crewId);
    if (!member) return false;
    if (member.recruited) {
      state.pushToast(`${member.name} is already part of your crew.`, 'teal');
      return false;
    }
    if (state.gold < member.recruitCostGold) {
      state.pushToast(`Need ${member.recruitCostGold} Gold to recruit ${member.name}.`, 'crimson');
      return false;
    }

    const nextCrew = state.db.crew.map((c) =>
      c.id === crewId ? { ...c, recruited: true, loyalty: Math.min(100, c.loyalty + 8) } : c,
    );
    const nextDb = { ...state.db, crew: nextCrew };
    const bonuses = computeCrewShipBonuses(nextDb);

    // Spawn the newly recruited crewmate directly in the 3D world right beside the player!
    const existingCount = Object.keys(simWorld.companions).length;
    const spawnAngle = simWorld.playerYaw + Math.PI + (existingCount % 2 === 0 ? 0.85 : -0.85);
    const spawnX = simWorld.playerPos.x + Math.sin(spawnAngle) * 3.4;
    const spawnZ = simWorld.playerPos.z + Math.cos(spawnAngle) * 3.4;
    const spawnY = Math.max(0.35, getWorldTerrainHeight(nextDb.islands, spawnX, spawnZ).height);
    simWorld.companions[crewId] = {
      crewId,
      x: spawnX,
      y: spawnY,
      z: spawnZ,
      yaw: simWorld.playerYaw,
      walkDistance: 0,
      behavior: state.isSailing ? 'deck' : 'roam',
      wanderAngle: spawnAngle,
      wanderTimer: 2.0,
      gatherTargetNodeId: null,
      gatherTimer: 0,
      attackCooldown: 1.0,
      hitFlashTimer: 0,
      lungeTimer: 0,
    };

    const curRel = state.story.relationships[crewId] ?? {
      characterId: crewId,
      trust: 25,
      respect: 25,
      loyalty: member.loyalty,
      rivalry: 5,
      fear: 0,
    };
    const curRec = state.story.recruitmentStates[crewId] ?? {
      characterId: crewId,
      joinState: 'met' as const,
      woundResolved: false,
      dreamAligned: false,
      captainChoiceMade: false,
    };
    const nextStory = syncStoryAvailability({
      db: nextDb,
      bounty: state.bounty,
      unlockedIslands: state.unlockedIslands,
      clearedEncounters: state.clearedEncounters,
      story: {
        ...state.story,
        relationships: {
          ...state.story.relationships,
          [crewId]: {
            ...curRel,
            trust: Math.min(100, curRel.trust + 12),
            respect: Math.min(100, curRel.respect + 10),
            loyalty: Math.min(100, curRel.loyalty + 8),
          },
        },
        recruitmentStates: {
          ...state.story.recruitmentStates,
          [crewId]: {
            ...curRec,
            joinState: 'official',
            captainChoiceMade: true,
          },
        },
        eventLog: [
          {
            id: `slog-rec-${Date.now()}`,
            timestamp: new Date().toISOString(),
            kind: 'recruitment' as const,
            title: `Crew Joined: ${member.name}`,
            detail: `${member.name} (${member.role}) officially joined the Dawnbreaker crew.`,
          },
          ...state.story.eventLog,
        ].slice(0, 60),
      },
    });

    const backstoryResolved = Boolean(curRec.woundResolved);
    const currentIslandNow =
      nextDb.islands.find((isl) => isl.id === state.currentIslandId) ?? nextDb.islands[0];
    const currentZoneNow = currentIslandNow?.zones?.[0] ?? null;
    const baseAut =
      state.crewAutonomy[crewId] ?? createInitialCrewAutonomyMap(nextDb, nextStory)[crewId];
    const nextDesire = computeBreakoffDesire({
      member,
      autonomy: { ...baseAut, backstoryResolved },
      island: currentIslandNow,
      currentZone: currentZoneNow,
      loyalty: curRel.loyalty,
    });
    const nextCrewAutonomy = {
      ...state.crewAutonomy,
      [crewId]: {
        ...baseAut,
        backstoryResolved,
        breakoffDesire: nextDesire,
        lastQuote: backstoryResolved
          ? 'My past is settled — I stand fully with this crew.'
          : `Unfinished business (${baseAut.personalQuest.title}) still pulls at me...`,
      },
    };

    set({
      gold: state.gold - member.recruitCostGold,
      db: nextDb,
      story: nextStory,
      crewAutonomy: nextCrewAutonomy,
      companionStatuses: {
        ...state.companionStatuses,
        [crewId]: state.isSailing ? 'deck' : 'roam',
      },
      ship: {
        ...state.ship,
        maxHull: 100 + bonuses.extraHull + (state.ship.upgradesInstalled.includes('upg-reinforced-hull') ? 50 : 0),
      },
    });
    soundFx.playVictory();
    state.pushToast(
      backstoryResolved
        ? `Recruited ${member.name} (${member.role.toUpperCase()})! Backstory resolved — fiercely loyal to your squad.`
        : `Recruited ${member.name} (${member.role.toUpperCase()}) without finishing their backstory! Break-Off Desire ${nextDesire}% — talk or assign their personal quest.`,
      backstoryResolved ? 'gold' : 'teal',
    );
    state.progressQuestObjective('recruit', crewId, 1);
    return true;
  },

  feedCrewMember: (crewId, foodItemId) => {
    const state = get();
    const qty = state.inventory[foodItemId] ?? 0;
    const item = state.db.items.find((i) => i.id === foodItemId && i.category === 'food');
    if (qty <= 0 || !item) return false;

    const bonuses = computeCrewShipBonuses(state.db);
    const healMult = 1 + bonuses.healPct / 100;
    const loyaltyGain = Math.round((item.loyaltyBonus ?? 5) * (1 + bonuses.moralePct / 100));
    const healAmt = Math.round((item.healHp ?? 18) * healMult);

    const nextCrew = state.db.crew.map((c) => {
      if (c.id !== crewId) return c;
      return {
        ...c,
        loyalty: Math.min(100, c.loyalty + loyaltyGain),
        stats: {
          ...c.stats,
          hp: Math.min(c.stats.maxHp, c.stats.hp + healAmt),
          stamina: Math.min(c.stats.maxStamina, c.stats.stamina + (item.restoreStamina ?? 30)),
        },
      };
    });

    const curRel = state.story.relationships[crewId];
    const nextStory = curRel
      ? {
          ...state.story,
          relationships: {
            ...state.story.relationships,
            [crewId]: {
              ...curRel,
              trust: Math.min(100, curRel.trust + 4),
              loyalty: Math.min(100, curRel.loyalty + loyaltyGain),
            },
          },
        }
      : state.story;

    set({
      inventory: { ...state.inventory, [foodItemId]: qty - 1 },
      db: { ...state.db, crew: nextCrew },
      story: nextStory,
    });
    soundFx.playCook();
    state.pushToast(`Shared ${item.name}: +${healAmt} HP & +${loyaltyGain} Loyalty!`, 'teal');
    return true;
  },

  equipWeapon: (crewId, weaponId) => {
    const state = get();
    const nextCrew = state.db.crew.map((c) => (c.id === crewId ? { ...c, weaponId } : c));
    set({ db: { ...state.db, crew: nextCrew } });
    soundFx.playCraft();
    const wpn = state.db.weapons.find((w) => w.id === weaponId);
    state.pushToast(`Equipped ${wpn?.name ?? weaponId}.`, 'gold');
  },

  craftWeapon: (weaponId) => {
    const state = get();
    const weapon = state.db.weapons.find((w) => w.id === weaponId);
    if (!weapon || !weapon.craftRecipe) return false;

    for (const req of weapon.craftRecipe) {
      if ((state.inventory[req.itemId] ?? 0) < req.qty) {
        state.pushToast(`Not enough materials to craft ${weapon.name}.`, 'crimson');
        return false;
      }
    }

    const nextInv = { ...state.inventory };
    for (const req of weapon.craftRecipe) {
      nextInv[req.itemId] = (nextInv[req.itemId] ?? 0) - req.qty;
    }

    // Equip newly crafted weapon to Captain immediately for smooth feedback
    const captain = getCaptain(state.db);
    const nextCrew = state.db.crew.map((c) =>
      c.id === captain.id ? { ...c, weaponId: weapon.id } : c,
    );

    set({
      inventory: nextInv,
      db: { ...state.db, crew: nextCrew },
    });
    soundFx.playCraft();
    state.pushToast(`Crafted & equipped ${weapon.name}!`, 'gold');
    state.progressQuestObjective('craft', weaponId, 1);
    return true;
  },

  fuseItemToWeapon: (weaponId, fuseItemId) => {
    const state = get();
    const qty = state.inventory[fuseItemId] ?? 0;
    const fuseItem = state.db.items.find((i) => i.id === fuseItemId && i.category === 'fuse');
    const weapon = state.db.weapons.find((w) => w.id === weaponId);
    if (!fuseItem || !weapon || qty <= 0) {
      state.pushToast('Missing weapon or fuse attachment.', 'crimson');
      return false;
    }

    const cleanBaseName = weapon.name.replace(/^(Ember|Storm|Barbed)-Fused\s+/i, '');
    const prefix =
      fuseItem.fuseStatus === 'burning'
        ? 'Ember-Fused'
        : fuseItem.fuseStatus === 'stunned'
          ? 'Storm-Fused'
          : 'Barbed-Fused';

    const nextWeapons = state.db.weapons.map((w) =>
      w.id === weaponId
        ? {
            ...w,
            name: `${prefix} ${cleanBaseName}`,
            fuseSlotItemId: fuseItemId,
            fusedBonusDamage: fuseItem.fuseDamageBonus ?? 3,
            fusedStatus: fuseItem.fuseStatus,
          }
        : w,
    );

    set({
      inventory: { ...state.inventory, [fuseItemId]: qty - 1 },
      db: { ...state.db, weapons: nextWeapons },
    });
    soundFx.playCraft();
    state.pushToast(
      `Fused ${fuseItem.name} → ${prefix} ${cleanBaseName} (+${fuseItem.fuseDamageBonus ?? 3} DMG & ${fuseItem.fuseStatus?.toUpperCase()})!`,
      'gold',
    );
    state.progressQuestObjective('craft', weaponId, 1);
    return true;
  },

  cookMeal: (foodItemId) => {
    const state = get();
    const food = state.db.items.find((i) => i.id === foodItemId && i.category === 'food');
    if (!food || !food.cookRecipe) return false;

    for (const req of food.cookRecipe) {
      if ((state.inventory[req.itemId] ?? 0) < req.qty) {
        state.pushToast(`Missing ingredients for ${food.name}.`, 'crimson');
        return false;
      }
    }

    const nextInv = { ...state.inventory };
    for (const req of food.cookRecipe) {
      nextInv[req.itemId] = (nextInv[req.itemId] ?? 0) - req.qty;
    }
    nextInv[food.id] = (nextInv[food.id] ?? 0) + 1;

    set({ inventory: nextInv });
    soundFx.playCook();
    state.pushToast(`Cooked ${food.name}! Ready for combat or crew feasts.`, 'teal');
    state.progressQuestObjective('cook', foodItemId, 1);
    return true;
  },

  repairShipHull: () => {
    const state = get();
    if (state.ship.hull >= state.ship.maxHull) {
      state.pushToast(`${state.ship.name} hull is already at full integrity.`, 'teal');
      return false;
    }
    if ((state.inventory.driftwood ?? 0) < 2) {
      state.pushToast('Need 2 Seasoned Driftwood to repair ship hull.', 'crimson');
      return false;
    }
    set({
      inventory: { ...state.inventory, driftwood: (state.inventory.driftwood ?? 0) - 2 },
      ship: { ...state.ship, hull: Math.min(state.ship.maxHull, state.ship.hull + 45) },
    });
    soundFx.playCraft();
    state.pushToast(`Repaired ${state.ship.name} (+45 Hull HP).`, 'teal');
    return true;
  },

  installShipUpgrade: (upgradeId) => {
    const state = get();
    const upg = state.db.shipUpgrades.find((u) => u.id === upgradeId);
    if (!upg) return false;
    if (state.ship.upgradesInstalled.includes(upgradeId)) {
      state.pushToast(`${upg.name} is already installed.`, 'navy');
      return false;
    }
    for (const req of upg.cost) {
      if ((state.inventory[req.itemId] ?? 0) < req.qty) {
        state.pushToast(`Missing materials for ${upg.name}.`, 'crimson');
        return false;
      }
    }
    const nextInv = { ...state.inventory };
    for (const req of upg.cost) {
      nextInv[req.itemId] = (nextInv[req.itemId] ?? 0) - req.qty;
    }
    const nextShip = {
      ...state.ship,
      upgradesInstalled: [...state.ship.upgradesInstalled, upgradeId],
      maxHull: upg.slot === 'hull' ? state.ship.maxHull + upg.bonusValue : state.ship.maxHull,
      hull: upg.slot === 'hull' ? state.ship.hull + upg.bonusValue : state.ship.hull,
      baseSpeed: upg.slot === 'sails' ? state.ship.baseSpeed + upg.bonusValue : state.ship.baseSpeed,
      cannonPower: upg.slot === 'cannons' ? state.ship.cannonPower + upg.bonusValue : state.ship.cannonPower,
    };
    set({ inventory: nextInv, ship: nextShip });
    soundFx.playVictory();
    state.pushToast(
      upg.slot === 'boarding'
        ? `Installed ${upg.name}: +${upg.bonusValue}m Grapple Range & +3 Boarding Attack!`
        : `Installed ship upgrade: ${upg.name}!`,
      'gold',
    );
    return true;
  },

  selectBuildBlueprint: (id) => set({ selectedBuildBlueprintId: id }),

  placeBuildObject: (blueprintId) => {
    const state = get();
    const bpId = blueprintId ?? state.selectedBuildBlueprintId;
    const bp = state.db.buildables.find((b) => b.id === bpId);
    if (!bp) return false;

    for (const req of bp.cost) {
      if ((state.inventory[req.itemId] ?? 0) < req.qty) {
        state.pushToast(`Need more materials to build ${bp.name}.`, 'crimson');
        return false;
      }
    }

    const nextInv = { ...state.inventory };
    for (const req of bp.cost) {
      nextInv[req.itemId] = (nextInv[req.itemId] ?? 0) - req.qty;
    }

    // Place 4.5m in front of player (drop from +2.5m above so simple gravity physics settles it!)
    const forwardX = Math.sin(simWorld.playerYaw);
    const forwardZ = Math.cos(simWorld.playerYaw);
    const px = simWorld.playerPos.x + forwardX * 4.5;
    const pz = simWorld.playerPos.z + forwardZ * 4.5;
    const groundY = Math.max(0.1, getWorldTerrainHeight(state.db.islands, px, pz).height);

    const obj: PlacedBuildObject = {
      id: `build-${Date.now()}-${Math.floor(Math.random() * 999)}`,
      blueprintId: bp.id,
      name: bp.name,
      islandId: state.currentIslandId,
      x: Number(px.toFixed(2)),
      y: Number((groundY + 2.4).toFixed(2)),
      z: Number(pz.toFixed(2)),
      rotY: simWorld.playerYaw,
      vy: 0,
      size: bp.size,
      floatsOnWater: bp.floatsOnWater,
      grantsCover: bp.grantsCover,
      color: bp.color,
    };

    set({
      inventory: nextInv,
      placedBuilds: [...state.placedBuilds, obj],
    });
    soundFx.playCraft();
    state.pushToast(`Built ${bp.name} (physics settling active)!`, 'gold');
    state.progressQuestObjective('build', bp.id, 1);
    return true;
  },

  clearBuiltObjects: () => {
    set({ placedBuilds: [] });
    get().pushToast('Cleared all placed structures.', 'navy');
  },

  changeIslandControl: (islandId, newControl, reason) => {
    const state = get();
    const island = state.db.islands.find((i) => i.id === islandId);
    if (!island) return;

    const factionMap: Record<IslandControlState, string> = {
      neutral: 'island-civilians',
      allied: 'free-merchants',
      contested: 'grand-navy',
      'pirate-held': 'dawn-crew',
      'navy-held': 'grand-navy',
    };
    const taxMap: Record<IslandControlState, number> = {
      neutral: 6,
      allied: 2,
      contested: 16,
      'pirate-held': 0,
      'navy-held': 24,
    };
    const repDelta = newControl === 'allied' || newControl === 'pirate-held' ? 25 : -15;

    const nextIslands: IslandData[] = state.db.islands.map((i) =>
      i.id === islandId
        ? {
            ...i,
            factionControl: newControl,
            controllingFactionId: factionMap[newControl],
            taxRate: taxMap[newControl],
            reputation: Math.max(-100, Math.min(100, i.reputation + repDelta)),
          }
        : i,
    );

    // Also shift Grand Navy faction standing if pirates claim a Navy island
    const nextFactions = state.db.factions.map((f) => {
      if (f.id === 'grand-navy' && (newControl === 'pirate-held' || newControl === 'allied')) {
        return { ...f, standing: Math.max(-100, f.standing - 12) };
      }
      if (f.id === 'island-civilians' && newControl === 'allied') {
        return { ...f, standing: Math.min(100, f.standing + 15) };
      }
      return f;
    });

    set({
      db: { ...state.db, islands: nextIslands, factions: nextFactions },
    });
    soundFx.playSailHorn();
    state.pushToast(
      `${island.name} is now ${newControl.toUpperCase()}${reason ? ` (${reason})` : ''}!`,
      newControl === 'navy-held' ? 'navy' : 'gold',
    );
    state.progressQuestObjective('control', islandId, 1);
  },

  acceptQuest: (questId) => {
    const state = get();
    const nextQuests = state.db.quests.map((q) =>
      q.id === questId && q.status === 'available' ? { ...q, status: 'active' as const } : q,
    );
    set({ db: { ...state.db, quests: nextQuests } });
    state.pushToast('Quest accepted and added to Captain’s Log.', 'gold');
  },

  progressQuestObjective: (type, targetId, delta = 1) => {
    const state = get();
    let goldEarned = 0;
    let xpEarned = 0;
    let bountyEarned = 0;
    const completedTitles: string[] = [];

    const nextQuests = state.db.quests.map((q) => {
      if (q.status === 'completed') return q;
      let touched = false;
      const nextObjectives = q.objectives.map((obj) => {
        if (obj.type !== type) return obj;
        if (obj.targetId && targetId && obj.targetId !== targetId) return obj;
        if (obj.currentCount >= obj.requiredCount) return obj;
        touched = true;
        return {
          ...obj,
          currentCount: Math.min(obj.requiredCount, obj.currentCount + delta),
        };
      });

      if (!touched) return q;
      const allDone = nextObjectives.every((o) => o.currentCount >= o.requiredCount);
      if (allDone) {
        goldEarned += q.rewards.gold;
        xpEarned += q.rewards.xp;
        bountyEarned += q.rewards.bounty;
        completedTitles.push(q.title);
      }
      return {
        ...q,
        status: allDone ? ('completed' as const) : ('active' as const),
        objectives: nextObjectives,
      };
    });

    if (goldEarned > 0 || xpEarned > 0 || bountyEarned > 0 || nextQuests !== state.db.quests) {
      const nextCrew =
        xpEarned > 0
          ? state.db.crew.map((c) => {
              if (!c.recruited) return c;
              const newXp = c.xp + xpEarned;
              const lvlUp = Math.floor(newXp / 150) + 1;
              return {
                ...c,
                xp: newXp,
                level: Math.max(c.level, lvlUp),
                stats:
                  lvlUp > c.level
                    ? {
                        ...c.stats,
                        maxHp: c.stats.maxHp + 6,
                        hp: c.stats.maxHp + 6,
                        strength: c.stats.strength + 1,
                        willpower: c.stats.willpower + 1,
                      }
                    : c.stats,
              };
            })
          : state.db.crew;

      set({
        gold: state.gold + goldEarned,
        bounty: state.bounty + bountyEarned,
        db: { ...state.db, quests: nextQuests, crew: nextCrew },
      });

      for (const title of completedTitles) {
        soundFx.playVictory();
        state.pushToast(`Quest Completed: ${title}! (+${goldEarned}G, +${bountyEarned.toLocaleString()} Bounty)`, 'gold');
      }
    }
  },

  startCombatEncounter: (encounterId, opts) => {
    const state = get();
    if (isGruntIslandEncounter(encounterId)) return;
    const isTutorialSpar = encounterId === TUTORIAL_ENCOUNTER_ID;
    const encounter: EncounterData | undefined = isTutorialSpar
      ? createTutorialSparEncounter()
      : state.db.encounters.find((e) => e.id === encounterId);
    if (!encounter) return;

    const isStoryBeatEncounter = Boolean(
      state.db.story?.beats.some((b) => b.encounterId === encounter.id),
    );
    const entrySource: BossEntrySource =
      opts?.entrySource ?? (isStoryBeatEncounter ? 'story' : 'exploration');
    const rivalCrewId = opts?.rivalCrewId ?? null;

    const combatIslands = [...state.db.islands, createTutorialIsland()];
    const island = combatIslands.find((i) => i.id === encounter.islandId) ?? state.db.islands[0];
    const spawnOffset = island.enemySpawnOffset ?? { x: 0, z: 0 };
    const arenaX = island.travelPosition.x + spawnOffset.x;
    const arenaZ = island.travelPosition.z + spawnOffset.z;
    const arenaY = Math.max(0.5, getWorldTerrainHeight(combatIslands, arenaX, arenaZ).height);
    const combatEnemiesDb = isTutorialSpar
      ? [...state.db.enemies, createTutorialSparEnemy()]
      : state.db.enemies;

    // OPEN-WORLD FREE-ROAM FIGHTING MODE (DBZ-style real-time + cooldowns + dice rolls + speed-scaled dodge)
    if (state.combatMode === 'open-world' || isTutorialSpar) {
      let launchedBoss = false;
      const ok = transitionToMode('open_world_combat', 'start_encounter', ({ cleanupPatch }) => {
        const activeFighter = getActiveCrewMember(state.db, state.activeCrewId);
        // If engaged from Map/far away or while sailing, position player cleanly facing the skirmish clearing
        const distToArena = Math.hypot(simWorld.playerPos.x - arenaX, simWorld.playerPos.z - arenaZ);
        if (state.isSailing || distToArena > 22 || isTutorialSpar) {
          const px = arenaX - (isTutorialSpar ? 6.5 : 0);
          const pz = arenaZ + (isTutorialSpar ? 0 : 8.5);
          const py = Math.max(0.5, getWorldTerrainHeight(combatIslands, px, pz).height);
          simWorld.playerPos.x = px;
          simWorld.playerPos.y = py + 0.1;
          simWorld.playerPos.z = pz;
          simWorld.playerVel = { x: 0, y: 0, z: 0 };
          simWorld.playerYaw = isTutorialSpar ? Math.PI * 0.5 : Math.PI;
          simWorld.cameraYaw = isTutorialSpar ? -Math.PI * 0.5 : 0;
          simWorld.playerMode = 'walk';
        }
        // Pull recruited companions into skirmish flanking positions near the active fighter
        placeCompanionsNearPlayer(state.db, activeFighter.id);

        const owFight = createOpenWorldFightState({
          encounter,
          activeFighter,
          squad: state.db.crew.filter((c) => c.recruited),
          enemiesDb: combatEnemiesDb,
          classKitsDb: state.db.classKits,
          centerPos: { x: arenaX, y: arenaY, z: arenaZ },
          getGroundHeight: (x, z) => getWorldTerrainHeight(combatIslands, x, z).height,
          entrySource,
          rivalCrewId,
        });

        launchedBoss = Boolean(owFight.bossEncounter);
        const bossTarget = owFight.enemies.find((e) => e.isBoss) ?? owFight.enemies[0];
        const autoLock = launchedBoss || state.lockOnEnabled;
        set({
          ...cleanupPatch,
          phase: 'playing',
          activePanel: null,
          activeStoryBeatModalId: null,
          bossRetryPrompt: null,
          isSailing: false,
          hudMode: 'walk',
          currentIslandId: island.id,
          openWorldFight: owFight,
          combat: null,
          navalBattle: null,
          escapeState: null,
          lockOnEnabled: autoLock,
          lockedTargetId: autoLock && bossTarget ? bossTarget.id : null,
          lockedTargetLabel: autoLock && bossTarget ? bossTarget.name : null,
        });
      });
      if (!ok) return;
      if (isTutorialSpar) {
        get().recordTutorialSignal({ type: 'started_spar' });
      }
      if (launchedBoss) {
        soundFx.playBossTelegraph();
        state.pushToast(BOSS_ONBOARDING_TOAST, 'gold');
      } else {
        soundFx.playDiceRoll();
        state.pushToast(
          `Team Clash: ${encounter.name}! [J] Strike · [K/L] Powers · [I] Burst · [R] Aim Mode · [U] Dodge`,
          'crimson',
        );
      }
      return;
    }

    // TURN-BASED TACTICAL COMBAT MODE (BG3 / D&D)
    let launchedTbBoss = false;
    const ok = transitionToMode('turn_based_combat', 'start_encounter', ({ cleanupPatch }) => {
      const coverPoints: CombatCoverPoint[] = [
        { x: arenaX - 4.2, y: arenaY, z: arenaZ + 1.5, radius: 1.4, label: 'Basalt Cover' },
        { x: arenaX + 4.4, y: arenaY, z: arenaZ - 1.2, radius: 1.4, label: 'Timber Crates' },
      ];
      for (const b of state.placedBuilds) {
        if (b.grantsCover && Math.hypot(b.x - arenaX, b.z - arenaZ) < 35) {
          coverPoints.push({ x: b.x, y: b.y, z: b.z, radius: 1.8, label: b.name });
        }
      }

      const activeParty = state.db.crew.filter((c) => c.recruited).slice(0, 4);
      const combatState = createCombatState({
        encounter,
        party: activeParty,
        enemiesDb: state.db.enemies,
        weaponsDb: state.db.weapons,
        classKitsDb: state.db.classKits,
        arenaCenter: { x: arenaX, y: arenaY, z: arenaZ },
        coverPoints,
        getGroundHeight: (x, z) => getWorldTerrainHeight(state.db.islands, x, z).height,
        entrySource,
        rivalCrewId,
      });

      launchedTbBoss = Boolean(combatState.bossEncounter);
      set({
        ...cleanupPatch,
        phase: 'combat',
        activePanel: null,
        activeStoryBeatModalId: null,
        bossRetryPrompt: null,
        combat: combatState,
        openWorldFight: null,
        navalBattle: null,
        escapeState: null,
        isSailing: false,
      });
    });
    if (!ok) return;
    if (launchedTbBoss) {
      soundFx.playBossTelegraph();
      state.pushToast(BOSS_ONBOARDING_TOAST, 'gold');
    } else {
      soundFx.playDiceRoll();
      state.pushToast(`Tactical Combat: ${encounter.name} — Roll for Initiative!`, 'crimson');
    }
  },

  startIslandGruntFight: (islandId, groupId) => {
    const state = get();
    if (state.openWorldFight || state.phase !== 'playing' || state.activePanel) return;
    const island = state.db.islands.find((i) => i.id === islandId);
    const group = (state.islandGruntRuntime[islandId] ?? []).find((g) => g.id === groupId);
    if (!island || !group || !groupIsAlive(group)) return;
    if (state.clearedEncounters.includes(group.encounterId)) return;
    const encounter = state.db.encounters.find((e) => e.id === group.encounterId);
    if (!encounter) return;
    const living = livingMembers(group);
    const fightEncounter = { ...encounter, enemyIds: living.map((m) => m.enemyId) };
    const activeFighter = getActiveCrewMember(state.db, state.activeCrewId);
    const ok = transitionToMode('open_world_combat', 'start_encounter', ({ cleanupPatch }) => {
      const owFight = createOpenWorldFightState({
        encounter: fightEncounter,
        activeFighter,
        squad: state.db.crew.filter((c) => c.recruited),
        enemiesDb: state.db.enemies,
        classKitsDb: state.db.classKits,
        centerPos: {
          x: island.travelPosition.x + group.anchorX,
          y: Math.max(0.5, getWorldTerrainHeight(state.db.islands, island.travelPosition.x + group.anchorX, island.travelPosition.z + group.anchorZ).height),
          z: island.travelPosition.z + group.anchorZ,
        },
        getGroundHeight: (x, z) => getWorldTerrainHeight(state.db.islands, x, z).height,
        gruntGroupId: group.id,
        spawnPositions: living.map((m) => ({
          x: island.travelPosition.x + m.localX,
          z: island.travelPosition.z + m.localZ,
          hp: m.hp,
          gruntMemberId: m.id,
        })),
      });
      set({
        ...cleanupPatch,
        phase: 'playing',
        activePanel: null,
        activeStoryBeatModalId: null,
        isSailing: false,
        hudMode: 'walk',
        currentIslandId: island.id,
        openWorldFight: owFight,
        combat: null,
        navalBattle: null,
        escapeState: null,
      });
    });
    if (!ok) return;
    soundFx.playDiceRoll();
    state.pushToast(
      `Team Clash: ${encounter.name}! [J] Strike · [K/L] Powers · [I] Burst · [R] Aim Mode · [U] Dodge`,
      'crimson',
    );
  },

  tickIslandGruntAggro: () => {
    const state = get();
    if (state.openWorldFight || state.phase !== 'playing' || state.isSailing || state.activePanel) return;
    if (state.activeStoryBeatModalId) return;
    const hit = findAggroGruntGroup({
      player: { x: simWorld.playerPos.x, z: simWorld.playerPos.z },
      runtime: state.islandGruntRuntime,
      islands: state.db.islands,
      clearedEncounters: state.clearedEncounters,
    });
    if (hit) get().startIslandGruntFight(hit.island.id, hit.group.id);
  },

  tryStrikeIdleGrunt: () => {
    const state = get();
    if (state.openWorldFight || state.phase !== 'playing' || state.isSailing) return false;
    const hit = findStrikeGruntTarget({
      player: { x: simWorld.playerPos.x, z: simWorld.playerPos.z },
      runtime: state.islandGruntRuntime,
      islands: state.db.islands,
      clearedEncounters: state.clearedEncounters,
    });
    if (!hit) return false;
    get().startIslandGruntFight(hit.island.id, hit.group.id);
    return true;
  },

  openBossEncounterDialogue: (encounterId) => {
    const beatId = bossDialogueBeatId(encounterId);
    if (!beatId) return;
    get().openStoryBeatModal(beatId);
  },

  openWorldAttack: (powerId, opts) => {
    const state = get();
    if (!state.openWorldFight || state.phase !== 'playing') {
      if (state.phase === 'playing' && !state.openWorldFight) get().tryStrikeIdleGrunt();
      return;
    }
    const actor = getActiveCrewMember(state.db, state.activeCrewId);
    const weapon = state.db.weapons.find((w) => w.id === actor.weaponId) ?? state.db.weapons[0];
    const power = powerId ? state.db.powers.find((p) => p.id === powerId) : undefined;
    const heavy = Boolean(opts?.heavy);
    if (!powerId && state.practiceArenaActive && state.comboLearnerActive) {
      get().noteComboLearnerPress(heavy ? 'Triangle' : 'Square');
    }
    let gomuHeavySpec: ReturnType<typeof resolveGomuNeutralHeavy>['spec'] = null;
    if (heavy) {
      if (!isGomuUser(actor)) return;
      const resolved = resolveGomuNeutralHeavy({
        gear: simWorld.gomuGear,
        grounded: simWorld.playerGrounded,
        comboStep: simWorld.gomuComboStep,
        timeSinceLastHit: simWorld.elapsedTime - simWorld.gomuComboLastHitTime,
      });
      if (!resolved.fired || !resolved.spec) return;
      gomuHeavySpec = resolved.spec;
    }

    if (power && simWorld.staminaLive < power.staminaCost) {
      state.pushToast(`Not enough Stamina for ${power.name} (need ${power.staminaCost})!`, 'crimson');
      return;
    }

    const standingAllies = state.db.crew.filter(
      (c) => c.recruited && c.id !== actor.id && c.stats.hp > 0,
    );
    const res = resolveOpenWorldPlayerAction({
      fight: state.openWorldFight,
      actor,
      actorPos: simWorld.playerPos,
      facingYaw: simWorld.playerYaw,
      aimMode: state.lockOnEnabled ? 'target-lock' : 'free-aim',
      aimPoint: simWorld.freeAimWorldPos,
      targetEnemyId: state.lockOnEnabled ? state.lockedTargetId : null,
      weapon,
      power,
      powersDb: state.db.powers,
      classKitsDb: state.db.classKits,
      standingAllies,
      feelPreset: state.combatFeelPreset,
    });

    if (!res.executed) {
      set({ openWorldFight: res.fight });
      return;
    }

    // Consume stamina & execute Z-Burst lunge ONLY when returned (Target Lock or authored dashDistance)
    simWorld.staminaLive = Math.max(0, simWorld.staminaLive - res.staminaSpent);
    if (res.startedCharge) {
      set({ openWorldFight: res.fight });
      soundFx.playGather();
      return;
    }
    if (res.dashToPos) {
      const groundH = getWorldTerrainHeight(
        [...state.db.islands, createTutorialIsland()],
        res.dashToPos.x,
        res.dashToPos.z,
      ).height;
      simWorld.playerPos.x = res.dashToPos.x;
      simWorld.playerPos.z = res.dashToPos.z;
      simWorld.playerPos.y = Math.max(0.4, groundH);
    }

    // Apply self or squad heal if healing power was used
    let nextDb = state.db;
    if (res.healSelf > 0 || res.healAllies > 0) {
      nextDb = {
        ...state.db,
        crew: state.db.crew.map((c) => {
          if (!c.recruited || c.stats.hp <= 0) return c;
          const addHp = c.id === actor.id ? Math.max(res.healSelf, res.healAllies) : res.healAllies;
          if (addHp <= 0) return c;
          return {
            ...c,
            stats: { ...c.stats, hp: Math.min(c.stats.maxHp, c.stats.hp + addHp) },
          };
        }),
      };
    }

    soundFx.playDiceRoll();
    if (isGomuUser(actor)) {
      const profile = GEAR_PROFILES[simWorld.gomuGear];
      const locked = state.lockOnEnabled
        ? res.fight.enemies.find((e) => e.id === state.lockedTargetId && e.hp > 0)
        : res.fight.enemies.find((e) => e.hp > 0);
      const isBasic = !heavy && (!power || power.id === 'pwr-cutlass-gale-cut');
      const isGatling = power?.id === 'pwr-gale-palm';
      const isBazooka = power?.id === 'pwr-twin-tide-volley';

      let comboDamageMult = 1.0;
      let comboReachMult = 1.0;
      let comboHeavy = Boolean(res.heavyKnockback);
      let armMode: 'pistol' | 'gatling' | 'bazooka' = isGatling
        ? 'gatling'
        : isBazooka
          ? 'bazooka'
          : 'pistol';

      if (isBasic) {
        const elapsed = simWorld.elapsedTime - simWorld.gomuComboLastHitTime;
        const { step, spec } = advanceGomuComboStep(simWorld.gomuComboStep, elapsed);
        simWorld.gomuComboStep = step;
        simWorld.gomuComboLastHitTime = simWorld.elapsedTime;
        comboDamageMult = spec.damageMult;
        comboReachMult = spec.reachMult;
        comboHeavy = comboHeavy || spec.heavyKnockback;
        armMode = spec.armMode;
        if (step >= 2) {
          state.pushToast(`${spec.label}! (Combo x${step + 1})`, step === 3 ? 'gold' : 'teal');
        }
      } else if (gomuHeavySpec) {
        comboDamageMult = gomuHeavySpec.damageMult;
        comboReachMult = gomuHeavySpec.reachMult;
        comboHeavy = true;
        armMode = 'bazooka';
        // Do not stamp the Square combo window. That window is what kept a second Triangle from firing.
        state.pushToast(`${gomuHeavySpec.label}!`, 'gold');
      } else if (isGatling) {
        // Multi-hit flurry: queue remaining rapid rubber-fist hits in OceanWorld useFrame
        simWorld.gomuGatlingHitsLeft = GOMU_GATLING_TOTAL_HITS - 1;
        simWorld.gomuGatlingTickTimer = GOMU_GATLING_TICK_SEC;
        simWorld.gomuGatlingTargetId = locked?.id ?? null;
        state.pushToast(`Gomu Gomu no Gatling! (${GOMU_GATLING_TOTAL_HITS}x Hits)`, 'gold');
      }

      const reach = (power?.range ?? 5.5) * profile.reachMult * comboReachMult;
      const endX = locked
        ? locked.x
        : simWorld.playerPos.x + Math.sin(simWorld.playerYaw) * reach;
      const endY = locked ? locked.y + CHARACTER_HIT_Y : simWorld.playerPos.y + CHARACTER_HIT_Y;
      const endZ = locked
        ? locked.z
        : simWorld.playerPos.z + Math.cos(simWorld.playerYaw) * reach;
      simWorld.gomuArmEndPos = { x: endX, y: endY, z: endZ };
      simWorld.gomuArmVisualTimer = isGatling ? 0.52 : armMode === 'bazooka' ? 0.34 : 0.24;
      simWorld.gomuArmMode = armMode;

      const totalMult = profile.damageMult * comboDamageMult;
      if (res.hitLanded && totalMult > 1.0 && locked) {
        const bonusDmg = Math.max(1, Math.round(4 * (totalMult - 1)));
        res.fight = {
          ...res.fight,
          enemies: res.fight.enemies.map((e) =>
            e.id === locked.id ? { ...e, hp: Math.max(0, e.hp - bonusDmg) } : e,
          ),
        };
      }
      if (res.hitLanded) {
        soundFx.playSlash();
        simWorld.cameraShake = Math.min(0.85, (comboHeavy ? 0.48 : 0.28) * profile.impactRadius * 0.65);
      }
    } else if (res.hitLanded) {
      soundFx.playSlash();
      simWorld.cameraShake = res.heavyKnockback ? 0.44 : 0.28;
    }
    state.recordTutorialSignal({ type: power ? 'attacked_power' : 'attacked_basic' });

    // Check if all enemies are defeated!
    const living = res.fight.enemies.filter((e) => e.hp > 0);
    if (living.length === 0 && !res.fight.victoryRewardClaimed) {
      if (res.fight.boardingMeta) {
        get().finishBoardingOpenWorld(true);
        return;
      }
      if (state.escapeState?.activeArena) {
        get().finishEscapeOpenWorldArena(true);
        return;
      }
      if (state.pvpActive) {
        const teamASurvivors = nextDb.crew.filter((c) => c.recruited && c.stats.hp > 0).length;
        const result = buildPvpMatchSummary({
          config: state.pvpConfig,
          winner: 'teamA',
          combatMode: 'open-world',
          roundsOrSeconds: Math.max(1, Math.round(res.fight.elapsedFightTime)),
          teamASurvivors,
          teamBSurvivors: 0,
          baseCrew: state.pvpCampaignSnapshot?.crew ?? state.db.crew,
        });
        set({
          openWorldFight: null,
          lockedTargetId: null,
          lockedTargetLabel: null,
          lastOutcome: 'victory',
          pvpMatchResult: result,
          db: nextDb,
        });
        soundFx.playVictory();
        state.pushToast(`PvP Arena: Team A Victory (${state.pvpConfig.format.toUpperCase()})!`, 'gold');
        return;
      }
      finalizeOpenWorldVictory(res.fight, nextDb);
      return;
    }

    // Auto-retarget next living enemy if locked target died
    let nextLockId = state.lockedTargetId;
    let nextLockLabel = state.lockedTargetLabel;
    if (state.lockOnEnabled && !living.some((e) => e.id === nextLockId)) {
      nextLockId = living[0]?.id ?? null;
      nextLockLabel = living[0]?.name ?? null;
    }

    set({
      db: nextDb,
      openWorldFight: res.fight,
      lockedTargetId: nextLockId,
      lockedTargetLabel: nextLockLabel,
    });
  },

  openWorldComboKnockUp: () => {
    const state = get();
    if (!state.openWorldFight || state.phase !== 'playing') return;
    const actor = getActiveCrewMember(state.db, state.activeCrewId);
    if (!isGomuUser(actor)) return;
    const target = selectComboKnockUpTarget({
      lockOnEnabled: state.lockOnEnabled,
      lockedTargetId: state.lockedTargetId,
      living: state.openWorldFight.enemies,
      playerPos: simWorld.playerPos,
    });
    if (!target) return;
    const dist = Math.hypot(target.x - simWorld.playerPos.x, target.z - simWorld.playerPos.z);
    if (dist > COMBO_KNOCKUP_RANGE_M) return;
    set({
      openWorldFight: {
        ...state.openWorldFight,
        enemies: state.openWorldFight.enemies.map((e) =>
          e.id === target.id ? { ...e, kbLift: Math.max(e.kbLift ?? 0, COMBO_KNOCKUP_LIFT) } : e,
        ),
      },
    });
    state.pushToast('Knock-up!', 'gold');
  },

  openWorldTeamCombo: () => {
    const state = get();
    if (!state.openWorldFight || state.phase !== 'playing') return;
    const actor = getActiveCrewMember(state.db, state.activeCrewId);
    const slots = getFighterAttackSlots(actor, state.db.powers, state.db.weapons, state.db.classKits);
    const comboPower = slots.iCombo;

    if (simWorld.staminaLive < comboPower.staminaCost) {
      state.pushToast(
        `Not enough Stamina for ${comboPower.name} (need ${comboPower.staminaCost})!`,
        'crimson',
      );
      return;
    }

    const standingAllies = state.db.crew.filter(
      (c) => c.recruited && c.id !== actor.id && c.stats.hp > 0,
    );

    const res = resolveOpenWorldTeamCombo({
      fight: state.openWorldFight,
      actor,
      actorPos: simWorld.playerPos,
      facingYaw: simWorld.playerYaw,
      aimMode: state.lockOnEnabled ? 'target-lock' : 'free-aim',
      aimPoint: simWorld.freeAimWorldPos,
      standingAllies,
      targetEnemyId: state.lockOnEnabled ? state.lockedTargetId : null,
      comboPower,
      weapon: slots.jWeapon,
      classKitsDb: state.db.classKits,
      powersDb: state.db.powers,
    });

    if (!res.executed) {
      set({ openWorldFight: res.fight });
      return;
    }

    simWorld.staminaLive = Math.max(0, simWorld.staminaLive - res.staminaSpent);
    if (res.startedCharge) {
      set({ openWorldFight: res.fight });
      soundFx.playGather();
      state.pushToast(`Charging ${comboPower.name}...`, 'gold');
      return;
    }
    if (res.dashToPos) {
      const groundH = getWorldTerrainHeight(state.db.islands, res.dashToPos.x, res.dashToPos.z).height;
      simWorld.playerPos.x = res.dashToPos.x;
      simWorld.playerPos.z = res.dashToPos.z;
      simWorld.playerPos.y = Math.max(0.4, groundH);
    }

    // Converge participating allies into dramatic pincer strike positions!
    for (const [allyId, pos] of Object.entries(res.allyPincerPositions)) {
      const comp = simWorld.companions[allyId];
      if (!comp) continue;
      const groundH = getWorldTerrainHeight(state.db.islands, pos.x, pos.z).height;
      comp.x = pos.x;
      comp.z = pos.z;
      comp.y = Math.max(0.35, groundH);
      comp.lungeTimer = 0.35;
    }

    let nextDb = state.db;
    if (res.healAllies > 0) {
      nextDb = {
        ...state.db,
        crew: state.db.crew.map((c) =>
          c.recruited && c.stats.hp > 0
            ? { ...c, stats: { ...c.stats, hp: Math.min(c.stats.maxHp, c.stats.hp + res.healAllies) } }
            : c,
        ),
      };
    }

    soundFx.playDiceRoll();
    if (res.hitLanded) {
      soundFx.playVictory();
      simWorld.cameraShake = res.heavyKnockback ? 0.56 : 0.42;
    }

    const living = res.fight.enemies.filter((e) => e.hp > 0);
    if (living.length === 0 && !res.fight.victoryRewardClaimed) {
      if (state.pvpActive) {
        const teamASurvivors = nextDb.crew.filter((c) => c.recruited && c.stats.hp > 0).length;
        const result = buildPvpMatchSummary({
          config: state.pvpConfig,
          winner: 'teamA',
          combatMode: 'open-world',
          roundsOrSeconds: Math.max(1, Math.round(res.fight.elapsedFightTime)),
          teamASurvivors,
          teamBSurvivors: 0,
          baseCrew: state.pvpCampaignSnapshot?.crew ?? state.db.crew,
        });
        set({
          openWorldFight: null,
          lockedTargetId: null,
          lockedTargetLabel: null,
          lastOutcome: 'victory',
          pvpMatchResult: result,
          db: nextDb,
        });
        soundFx.playVictory();
        state.pushToast(`PvP Arena: Team A Combo Finish (${state.pvpConfig.format.toUpperCase()})!`, 'gold');
        return;
      }
      finalizeOpenWorldVictory(res.fight, nextDb, undefined, 'TEAM COMBO FINISH!');
      return;
    }

    let nextLockId = state.lockedTargetId;
    let nextLockLabel = state.lockedTargetLabel;
    if (state.lockOnEnabled && !living.some((e) => e.id === nextLockId)) {
      nextLockId = living[0]?.id ?? null;
      nextLockLabel = living[0]?.name ?? null;
    }

    set({
      db: nextDb,
      openWorldFight: res.fight,
      lockedTargetId: nextLockId,
      lockedTargetLabel: nextLockLabel,
    });
    state.pushToast(
      `TEAM COMBO (${standingAllies.length + 1}x Squad): ${comboPower.name}!`,
      'gold',
    );
  },

  openWorldDodge: (dirX, dirZ, options) => {
    const state = get();
    if (!state.openWorldFight || state.phase !== 'playing') return;
    const actor = getActiveCrewMember(state.db, state.activeCrewId);
    const res = triggerOpenWorldDodge(
      state.openWorldFight,
      actor,
      simWorld.playerPos,
      state.combatFeelPreset,
      options?.overrideIframeSeconds !== undefined
        ? { overrideIframeSeconds: options.overrideIframeSeconds }
        : undefined,
    );
    if (!res.dodged) {
      state.pushToast(
        `Dodge recharging (${state.openWorldFight.dodgeCooldownTimer.toFixed(1)}s)...`,
        'navy',
      );
      return;
    }
    soundFx.playDodge();

    // High-speed DBZ dash burst in movement or sideways direction
    let dx = dirX ?? 0;
    let dz = dirZ ?? 0;
    if (Math.hypot(dx, dz) < 0.05) {
      // Default evade sideways-right relative to character facing
      dx = Math.cos(simWorld.playerYaw);
      dz = -Math.sin(simWorld.playerYaw);
    } else {
      const len = Math.hypot(dx, dz);
      dx /= len;
      dz /= len;
    }

    const dashDuration = 0.22;
    const dashScale = options?.dashDistanceScale ?? 1;
    simWorld.dodgeDashTimer = dashDuration;
    simWorld.dodgeDirX = dx;
    simWorld.dodgeDirZ = dz;
    simWorld.dodgeDashSpeed = (res.profile.dashDistance * dashScale) / dashDuration;
    simWorld.cameraShake = 0.14;
    soundFx.playJump();

    set({ openWorldFight: res.fight });
    state.recordTutorialSignal({ type: 'dodged' });
  },

  openWorldStepSimulation: (
    dt,
    updatedEnemies,
    triggeredAttacks,
    triggeredAllyIds = [],
    collectedPowerUps = [],
    updatedBossEncounter,
  ) => {
    const state = get();
    if (!state.openWorldFight || state.phase !== 'playing') return;

    const activeFighter = getActiveCrewMember(state.db, state.activeCrewId);
    let fight: OpenWorldFightState = {
      ...state.openWorldFight,
      enemies: updatedEnemies,
      ...(updatedBossEncounter !== undefined ? { bossEncounter: updatedBossEncounter } : {}),
    };
    fight = tickOpenWorldTimers(fight, dt, {
      activeFighter,
      activePos: simWorld.playerPos,
      isPlayerMoving: simWorld.isPlayerMoving,
      classKitsDb: state.db.classKits,
      getGroundHeight: (x, z) => getWorldTerrainHeight(state.db.islands, x, z).height,
    });
    if (fight.isPracticeArena || state.practiceArenaActive) {
      fight = { ...fight, enemies: stepPracticeDummies(fight.enemies, dt) };
      triggeredAttacks = [];
    }
    if (state.comboLearnerActive && state.comboLearnerSession) {
      const ticked = tickComboLearner(state.comboLearnerSession, simWorld.elapsedTime);
      if (ticked !== state.comboLearnerSession) {
        set({ comboLearnerSession: ticked });
      }
    }

    let nextCrew = [...state.db.crew];
    let crewMutated = false;

    // 0. Fire completed charged skills (Gilded Execution / Field Surgery Protocol)
    if (fight.activeCharge && fight.activeCharge.elapsed >= fight.activeCharge.duration) {
      const completed = fight.activeCharge;
      const charger = nextCrew.find((c) => c.id === completed.crewId && c.stats.hp > 0) ?? activeFighter;
      const chargedPower = state.db.powers.find((p) => p.id === completed.powerId);
      const chargerWeapon = state.db.weapons.find((w) => w.id === charger.weaponId) ?? state.db.weapons[0];
      fight = { ...fight, activeCharge: null };
      if (chargedPower) {
        const standingAllies = nextCrew.filter((c) => c.recruited && c.id !== charger.id && c.stats.hp > 0);
        const chargeRes = resolveOpenWorldPlayerAction({
          fight,
          actor: charger,
          actorPos: simWorld.playerPos,
          facingYaw: simWorld.playerYaw,
          aimMode: completed.aimMode,
          aimPoint: simWorld.freeAimWorldPos ?? completed.aimPoint,
          targetEnemyId: completed.aimMode === 'target-lock' ? (state.lockedTargetId ?? completed.targetEnemyId) : null,
          weapon: chargerWeapon,
          power: chargedPower,
          powersDb: state.db.powers,
          classKitsDb: state.db.classKits,
          standingAllies,
          feelPreset: state.combatFeelPreset,
          skipCharge: true,
        });
        fight = chargeRes.fight;
        if (chargeRes.hitLanded) {
          soundFx.playVictory();
          simWorld.cameraShake = 0.36;
        }
        if (chargeRes.healAllies > 0 || chargeRes.healSelf > 0) {
          crewMutated = true;
          nextCrew = nextCrew.map((c) => {
            if (!c.recruited || c.stats.hp <= 0) return c;
            const addHp = c.id === charger.id ? Math.max(chargeRes.healSelf, chargeRes.healAllies) : chargeRes.healAllies;
            if (addHp <= 0) return c;
            return { ...c, stats: { ...c.stats, hp: Math.min(c.stats.maxHp, c.stats.hp + addHp) } };
          });
          soundFx.playVictory();
        }
      }
    }

    // 1. Resolve autonomous AI Crew Companion actions (real d20 attacks or support heals!)
    for (const allyId of triggeredAllyIds) {
      if (allyId === state.activeCrewId) continue;
      const ally = nextCrew.find((c) => c.id === allyId && c.recruited && c.stats.hp > 0);
      if (!ally) continue;
      const comp = simWorld.companions[allyId];
      const allyPos = comp
        ? { x: comp.x, y: comp.y, z: comp.z }
        : { x: simWorld.playerPos.x + 2, y: simWorld.playerPos.y, z: simWorld.playerPos.z };
      const allyRes = resolveOpenWorldAllyAction({
        fight,
        ally,
        allyPos,
        squad: nextCrew,
        weaponsDb: state.db.weapons,
        powersDb: state.db.powers,
        classKitsDb: state.db.classKits,
        preferredTargetId: state.lockOnEnabled ? state.lockedTargetId : null,
      });
      fight = allyRes.fight;
      if (allyRes.acted && comp) {
        comp.lungeTimer = 0.25;
      }
      if (allyRes.healedCrewId && allyRes.healAmount) {
        crewMutated = true;
        nextCrew = nextCrew.map((c) =>
          c.id === allyRes.healedCrewId
            ? {
                ...c,
                stats: { ...c.stats, hp: Math.min(c.stats.maxHp, c.stats.hp + allyRes.healAmount!) },
              }
            : c,
        );
      }
    }

    // 1.5 Resolve Smash-style Arena Power-Up pickups (Player, AI companions, or strategic Team B rivals)
    for (const pReq of collectedPowerUps) {
      if (pReq.collectorTeam === 'teamA') {
        const collector = nextCrew.find(
          (c) => c.id === pReq.collectorId && c.recruited && c.stats.hp > 0,
        );
        if (!collector) continue;
        const pRes = resolveOpenWorldPowerUpPickup({
          fight,
          pickupId: pReq.pickupId,
          collectorTeam: 'teamA',
          collectorId: collector.id,
          collectorName: collector.name,
          collectorMaxHp: collector.stats.maxHp,
          collectorFighter: collector,
          classKitsDb: state.db.classKits,
        });
        fight = pRes.fight;
        if (pRes.collected) {
          soundFx.playVictory();
          state.pushToast(`${collector.name} grabbed ${pRes.collected.name}!`, 'gold');
          if (pRes.healTeamACrewId && pRes.healAmount) {
            crewMutated = true;
            nextCrew = nextCrew.map((c) =>
              c.id === pRes.healTeamACrewId
                ? {
                    ...c,
                    stats: {
                      ...c.stats,
                      hp: Math.min(c.stats.maxHp, c.stats.hp + pRes.healAmount!),
                    },
                  }
                : c,
            );
          }
        }
      } else {
        const rival = fight.enemies.find((e) => e.id === pReq.collectorId && e.hp > 0);
        if (!rival) continue;
        const pRes = resolveOpenWorldPowerUpPickup({
          fight,
          pickupId: pReq.pickupId,
          collectorTeam: 'teamB',
          collectorId: rival.id,
          collectorName: rival.name,
          collectorMaxHp: rival.maxHp,
          classKitsDb: state.db.classKits,
        });
        fight = pRes.fight;
        if (pRes.collected) {
          soundFx.playGather();
          state.pushToast(`${rival.name} snatched ${pRes.collected.name}!`, 'crimson');
        }
      }
    }

    // 2. Resolve Enemy attacks against active player OR targeted AI companion
    let dodgedAny = false;
    let activePlayerHit = false;
    let activePlayerHeavyKb = false;

    for (const atkReq of triggeredAttacks) {
      const enemy = fight.enemies.find((e) => e.id === atkReq.enemyId && e.hp > 0);
      if (!enemy) continue;
      const targetMember = nextCrew.find(
        (c) => c.id === atkReq.targetCrewId && c.recruited && c.stats.hp > 0,
      );
      if (!targetMember) continue;
      const isPlayerTarget = targetMember.id === state.activeCrewId;
      const compTarget = !isPlayerTarget ? simWorld.companions[targetMember.id] : undefined;
      const targetPos = isPlayerTarget
        ? { ...simWorld.playerPos }
        : compTarget
          ? { x: compTarget.x, y: compTarget.y, z: compTarget.z }
          : { ...simWorld.playerPos };

      const atk = resolveOpenWorldEnemyAttack({
        fight,
        enemy,
        player: targetMember,
        playerPos: targetPos,
        isActivePlayerTarget: isPlayerTarget,
        classKitsDb: state.db.classKits,
        blockHeld: isPlayerTarget && simWorld.blockHeld,
        blockHeldSeconds: isPlayerTarget
          ? Math.max(0, simWorld.elapsedTime - simWorld.blockPressedAt)
          : 0,
      });
      fight = atk.fight;
      if (atk.perfectDodged) dodgedAny = true;
      if (atk.perfectParried) {
        state.pushToast('PERFECT PARRY!', 'gold');
      }

      if (atk.damageToPlayer > 0) {
        crewMutated = true;
        if (isPlayerTarget) {
          activePlayerHit = true;
          if (atk.knockbackVel) {
            simWorld.playerKnockbackVel.x += atk.knockbackVel.vx;
            simWorld.playerKnockbackVel.z += atk.knockbackVel.vz;
            if (atk.knockbackVel.heavy) activePlayerHeavyKb = true;
          }
        } else if (simWorld.companions[targetMember.id]) {
          simWorld.companions[targetMember.id].hitFlashTimer = 0.28;
          if (atk.knockbackVel) {
            simWorld.companions[targetMember.id].kbVx =
              (simWorld.companions[targetMember.id].kbVx ?? 0) + atk.knockbackVel.vx;
            simWorld.companions[targetMember.id].kbVz =
              (simWorld.companions[targetMember.id].kbVz ?? 0) + atk.knockbackVel.vz;
          }
        }
        nextCrew = nextCrew.map((c) =>
          c.id === targetMember.id
            ? { ...c, stats: { ...c.stats, hp: Math.max(0, c.stats.hp - atk.damageToPlayer) } }
            : c,
        );
      }
    }

    if (dodgedAny) {
      soundFx.playGather();
      state.pushToast('PERFECT DODGE! Zero damage taken!', 'teal');
    }
    if (activePlayerHit) {
      soundFx.playDiceRoll();
      simWorld.cameraShake = activePlayerHeavyKb ? 0.42 : 0.25;
    }

    // 3. Check Active Fighter KO -> Auto-handoff to next standing crewmate (defeat only if whole squad falls!)
    let nextActiveCrewId = state.activeCrewId;
    const currentActive = nextCrew.find((c) => c.id === nextActiveCrewId);
    if (currentActive && currentActive.stats.hp <= 0) {
      const nextAlive = nextCrew.find((c) => c.recruited && c.id !== nextActiveCrewId && c.stats.hp > 0);
      if (nextAlive) {
        // Swap control to standing teammate smoothly!
        const fallenPos = { ...simWorld.playerPos };
        const fallenYaw = simWorld.playerYaw;
        const aliveComp = simWorld.companions[nextAlive.id];
        if (aliveComp) {
          simWorld.playerPos.x = aliveComp.x;
          simWorld.playerPos.y = aliveComp.y;
          simWorld.playerPos.z = aliveComp.z;
          simWorld.playerYaw = aliveComp.yaw;
          delete simWorld.companions[nextAlive.id];
        }
        simWorld.companions[currentActive.id] = {
          crewId: currentActive.id,
          x: fallenPos.x,
          y: fallenPos.y,
          z: fallenPos.z,
          yaw: fallenYaw,
          walkDistance: 0,
          behavior: 'ko',
          wanderAngle: 0,
          wanderTimer: 1,
          gatherTargetNodeId: null,
          gatherTimer: 0,
          attackCooldown: 1,
          hitFlashTimer: 0,
          lungeTimer: 0,
        };
        const profile = computeDodgeProfile(nextAlive.stats.speed);
        fight = {
          ...fight,
          maxDodgeCharges: profile.maxCharges,
          dodgeCharges: profile.maxCharges,
          dodgeCooldownDuration: profile.cooldownSeconds,
          dodgeCooldownTimer: 0,
        };
        nextActiveCrewId = nextAlive.id;
        state.pushToast(
          `${currentActive.name} knocked out! Auto-switched to ${nextAlive.name}!`,
          'crimson',
        );
      } else {
        if (state.pvpActive) {
          const teamBSurvivors = fight.enemies.filter((e) => e.hp > 0).length;
          const result = buildPvpMatchSummary({
            config: state.pvpConfig,
            winner: 'teamB',
            combatMode: 'open-world',
            roundsOrSeconds: Math.max(1, Math.round(fight.elapsedFightTime)),
            teamASurvivors: 0,
            teamBSurvivors,
            baseCrew: state.pvpCampaignSnapshot?.crew ?? state.db.crew,
          });
          set({
            openWorldFight: null,
            lockedTargetId: null,
            lockedTargetLabel: null,
            lastOutcome: 'defeat',
            pvpMatchResult: result,
            db: { ...state.db, crew: nextCrew },
          });
          soundFx.playAlarmBell();
          state.pushToast(`PvP Arena: Team B Victory (${state.pvpConfig.format.toUpperCase()})!`, 'crimson');
          return;
        }
        if (fight.boardingMeta) {
          get().finishBoardingOpenWorld(false);
          return;
        }
        if (state.escapeState?.activeArena) {
          get().finishEscapeOpenWorldArena(false);
          return;
        }
        // Entire squad defeated -> regroup at Windward Cay harbor
        const starter = state.db.islands[0];
        const land = getIslandLandingWorldPos(starter);
        simWorld.playerPos.x = land.x;
        simWorld.playerPos.y = land.y + 0.1;
        simWorld.playerPos.z = land.z;
        const recoveredCrew = nextCrew.map((c) =>
          c.recruited
            ? { ...c, stats: { ...c.stats, hp: Math.round(c.stats.maxHp * 0.75), stamina: c.stats.maxStamina } }
            : c,
        );
        const captain = recoveredCrew.find((c) => c.role === 'captain') ?? recoveredCrew[0];
        const nextDb = { ...state.db, crew: recoveredCrew };
        placeCompanionsNearPlayer(nextDb, captain.id);
        const failedEncounterId = fight.encounterId;
        const bossRt = fight.bossEncounter;
        const bossName =
          fight.enemies.find((e) => e.isBoss)?.name ?? fight.encounterName;
        recordDeferredRivalBossOutcome(bossRt, 'lost');
        set({
          openWorldFight: null,
          lockedTargetId: null,
          lockedTargetLabel: null,
          lastOutcome: 'defeat',
          currentIslandId: starter.id,
          activeCrewId: captain.id,
          db: nextDb,
          ...(bossRt?.entrySource === 'story'
            ? {
                bossRetryPrompt: {
                  encounterId: failedEncounterId,
                  bossName,
                  islandId: fight.islandId,
                },
              }
            : {}),
        });
        state.pushToast('Entire squad defeated! Crew regrouped at Windward Cay harbor.', 'crimson');
        get().applyStoryCombatOutcome(failedEncounterId, 'lost');
        return;
      }
    }

    // 4. Check if AI allies or DoTs defeated the final enemy!
    const living = fight.enemies.filter((e) => e.hp > 0);
    if (living.length === 0 && !fight.victoryRewardClaimed) {
      if (state.pvpActive) {
        const teamASurvivors = nextCrew.filter((c) => c.recruited && c.stats.hp > 0).length;
        const result = buildPvpMatchSummary({
          config: state.pvpConfig,
          winner: 'teamA',
          combatMode: 'open-world',
          roundsOrSeconds: Math.max(1, Math.round(fight.elapsedFightTime)),
          teamASurvivors,
          teamBSurvivors: 0,
          baseCrew: state.pvpCampaignSnapshot?.crew ?? state.db.crew,
        });
        set({
          openWorldFight: null,
          lockedTargetId: null,
          lockedTargetLabel: null,
          activeCrewId: nextActiveCrewId,
          lastOutcome: 'victory',
          pvpMatchResult: result,
          db: { ...state.db, crew: nextCrew },
        });
        soundFx.playVictory();
        state.pushToast(`PvP Arena: Team A Victory (${state.pvpConfig.format.toUpperCase()})!`, 'gold');
        return;
      }
      finalizeOpenWorldVictory(fight, { ...state.db, crew: nextCrew }, nextActiveCrewId);
      return;
    }

    set({
      openWorldFight: fight,
      activeCrewId: nextActiveCrewId,
      ...(crewMutated ? { db: { ...state.db, crew: nextCrew } } : {}),
    });
  },

  openWorldFlee: () => {
    // F7 Policy: Fleeing clears the active open-world skirmish and target lock, preserves party HP,
    // flushes input, resets combat sim transients, and leaves the encounter re-triggerable
    // (no story writeback and no encounter clearing).
    const state = get();
    if (state.practiceArenaActive) {
      get().exitPracticeArena();
      return;
    }
    if (state.openWorldFight?.bossEncounter?.ultimateCutsceneActive) {
      return;
    }
    if (state.openWorldFight?.bossEncounter && !state.openWorldFight.bossEncounter.allowFlee) {
      state.pushToast('Cannot flee this Boss Encounter!', 'crimson');
      return;
    }
    if (state.openWorldFight?.boardingMeta) {
      get().retreatFromBoarding();
      return;
    }
    if (state.pvpActive) {
      transitionToMode('exploration', 'open_world_flee', ({ cleanupPatch }) => {
        set({
          ...cleanupPatch,
          openWorldFight: null,
          lockOnEnabled: false,
          lockedTargetId: null,
          lockedTargetLabel: null,
          pvpLobbyOpen: true,
          pvpMatchResult: null,
        });
      });
      state.pushToast('Returned to Battle Arena Lobby.', 'navy');
      return;
    }
    const targetMode: GameMode = state.isSailing ? 'sailing' : 'exploration';
    const fledFight = state.openWorldFight;
    const ok = transitionToMode(targetMode, 'open_world_flee', ({ cleanupPatch }) => {
      set({
        ...cleanupPatch,
        openWorldFight: null,
        islandGruntRuntime: fledFight
          ? syncGruntGroupFromFight(state.islandGruntRuntime, fledFight)
          : state.islandGruntRuntime,
        lockOnEnabled: false,
        lockedTargetId: null,
        lockedTargetLabel: null,
      });
    });
    if (ok) {
      state.pushToast('Disengaged from open-world skirmish.', 'navy');
    }
  },

  triggerBossUltimate: () => {
    const state = get();
    const fight = state.openWorldFight;
    const rt = fight?.bossEncounter;
    if (!fight || !rt) return;
    if (state.phase !== 'playing' || state.isSailing || state.activePanel) return;
    const bossAlive = fight.enemies.some((e) => e.isBoss && e.hp > 0);
    const check = canTriggerBossUltimate({
      runtime: rt,
      playerHitStunTimer: simWorld.bossHitStunTimer,
      bossAlive,
    });
    if (!check.ok) {
      if (check.reason) state.pushToast(check.reason, 'navy');
      return;
    }
    const actor = getActiveCrewMember(state.db, state.activeCrewId);
    const styleId = resolveFightingStyle(actor);
    const bossEnemy = fight.enemies.find((e) => e.isBoss && e.hp > 0);
    const nextRt = beginBossUltimateCutscene({
      runtime: rt,
      styleId,
      actorId: actor.id,
      preUltCamera: {
        cameraYaw: simWorld.cameraYaw,
        cameraPitch: simWorld.cameraPitch,
        cameraZoom: simWorld.cameraZoom,
        lockOnEnabled: state.lockOnEnabled,
        lockedTargetId: state.lockedTargetId,
      },
      preUltSnapshot: {
        playerPos: { ...simWorld.playerPos },
        bossInvulnRemaining: rt.invulnRemaining,
        attackCooldown: bossEnemy?.attackCooldown ?? 0,
        breakWindowRemaining: rt.breakWindowRemaining,
      },
    });
    // Ground player cleanly for dramatic cinematic execution
    const groundH = getWorldTerrainHeight(state.db.islands, simWorld.playerPos.x, simWorld.playerPos.z).height;
    simWorld.playerPos.y = Math.max(0.4, groundH);
    simWorld.playerVel = { x: 0, y: 0, z: 0 };
    simWorld.playerGrounded = true;

    set({
      openWorldFight: {
        ...fight,
        activeCharge: null,
        bossEncounter: nextRt,
      },
    });
    soundFx.playBossTelegraph();
    const spec = BOSS_ULTIMATE_STYLES[styleId];
    state.pushToast(`ULTIMATE UNLEASHED: ${spec.name}!`, 'gold');
  },

  applyBossUltimateImpact: () => {
    const state = get();
    const fight = state.openWorldFight;
    const rt = fight?.bossEncounter;
    if (!fight || !rt || !rt.ultimateCutsceneActive) return;
    const actor = getActiveCrewMember(state.db, state.activeCrewId);
    const styleId = rt.ultimateCutsceneStyleId ?? resolveFightingStyle(actor);
    const res = resolveOpenWorldBossUltimateImpact({
      fight,
      actor,
      styleId,
      classKitsDb: state.db.classKits,
    });
    let nextDb = state.db;
    if (res.healAllies > 0) {
      nextDb = {
        ...state.db,
        crew: state.db.crew.map((c) =>
          c.recruited && c.stats.hp > 0
            ? { ...c, stats: { ...c.stats, hp: Math.min(c.stats.maxHp, c.stats.hp + res.healAllies) } }
            : c,
        ),
      };
    }
    soundFx.playSlash();
    soundFx.playVictory();
    simWorld.cameraShake = 0.65;
    set({
      db: nextDb,
      openWorldFight: res.fight,
    });
  },

  finishBossUltimateCutscene: () => {
    const state = get();
    const fight = state.openWorldFight;
    const rt = fight?.bossEncounter;
    if (!fight || !rt) return;

    const ended = endBossUltimateCutscene(rt);
    const preCam = ended.preUltCamera;
    const preSnap = ended.preUltSnapshot;
    const cleanedRt = ended.runtime;

    if (preCam) {
      simWorld.cameraYaw = preCam.cameraYaw;
      simWorld.cameraPitch = preCam.cameraPitch;
      simWorld.cameraZoom = preCam.cameraZoom;
    }
    if (preSnap) {
      const drift = Math.hypot(
        simWorld.playerPos.x - preSnap.playerPos.x,
        simWorld.playerPos.z - preSnap.playerPos.z,
      );
      if (drift > 3.5) {
        const snapped = clampToBossArena(
          { x: preSnap.playerPos.x, z: preSnap.playerPos.z },
          cleanedRt.arena,
        );
        const groundH = getWorldTerrainHeight(state.db.islands, snapped.x, snapped.z).height;
        simWorld.playerPos.x = snapped.x;
        simWorld.playerPos.z = snapped.z;
        simWorld.playerPos.y = Math.max(0.4, groundH);
      }
    }
    simWorld.playerVel = { x: 0, y: 0, z: 0 };
    inputController.flush();

    const nextFight: OpenWorldFightState = {
      ...fight,
      bossEncounter: cleanedRt,
    };
    const living = nextFight.enemies.filter((e) => e.hp > 0);
    if (living.length === 0 && !nextFight.victoryRewardClaimed) {
      finalizeOpenWorldVictory(nextFight, state.db, state.activeCrewId, 'ULTIMATE FINISH!');
      return;
    }

    const bossTarget = living.find((e) => e.isBoss) ?? living[0] ?? null;
    const restoreLockOn = preCam ? preCam.lockOnEnabled : state.lockOnEnabled;
    const restoreLockId =
      restoreLockOn && preCam?.lockedTargetId && living.some((e) => e.id === preCam.lockedTargetId)
        ? preCam.lockedTargetId
        : restoreLockOn
          ? bossTarget?.id ?? null
          : null;
    const restoreLockLabel =
      restoreLockId ? living.find((e) => e.id === restoreLockId)?.name ?? null : null;

    set({
      openWorldFight: nextFight,
      lockOnEnabled: restoreLockOn,
      lockedTargetId: restoreLockId,
      lockedTargetLabel: restoreLockLabel,
    });
  },

  combatUseBossUltimate: () => {
    const state = get();
    if (!state.combat || state.phase !== 'combat') return;
    if (!state.combat.bossEncounter?.ultimateReady) {
      state.pushToast('Ultimate Meter is not full yet (100/100 required).', 'navy');
      return;
    }
    const encounter =
      state.db.encounters.find((e) => e.id === state.combat!.encounterId) ?? {
        id: state.combat.encounterId,
        name: state.combat.encounterName,
        islandId: state.combat.islandId,
        description: 'Boss clash',
        enemyIds: [],
        victoryReputationGain: 6,
        bountyReward: 250000,
      };
    const nextCombat = executeCombatBossUltimate({
      state: state.combat,
      encounter,
    });
    soundFx.playSlash();
    soundFx.playVictory();
    set({ combat: nextCombat });
  },

  retryBossEncounter: () => {
    const state = get();
    const prompt = state.bossRetryPrompt;
    if (!prompt) return;
    const revivedCrew = state.db.crew.map((c) =>
      c.recruited
        ? { ...c, stats: { ...c.stats, hp: c.stats.maxHp, stamina: c.stats.maxStamina } }
        : c,
    );
    resetTransientCombatSim(simWorld);
    inputController.flush();
    set({
      bossRetryPrompt: null,
      db: { ...state.db, crew: revivedCrew },
    });
    get().startCombatEncounter(prompt.encounterId, { entrySource: 'story' });
  },

  dismissBossRetryModal: () => {
    set({ bossRetryPrompt: null });
  },

  combatSelectTarget: (combatantId) =>
    set((s) => (s.combat ? { combat: { ...s.combat, selectedTargetId: combatantId } } : {})),

  combatSelectPower: (powerId) =>
    set((s) => (s.combat ? { combat: { ...s.combat, selectedPowerId: powerId, moveMode: false } } : {})),

  combatToggleMoveMode: () =>
    set((s) =>
      s.combat
        ? {
            combat: {
              ...s.combat,
              moveMode: !s.combat.moveMode,
              pendingAction: null,
              aoeHoverPoint: null,
            },
          }
        : {},
    ),

  combatMoveTo: (x, z) => {
    const state = get();
    if (!state.combat) return;
    const isDeck = state.combat.arenaKind === 'ship-deck';
    const deckCenter = state.combat.arenaCenter;
    const next = moveCombatant(state.combat, x, z, (wx, wz) =>
      isDeck
        ? clampPointToShipDeck(wx, wz, deckCenter).y
        : getWorldTerrainHeight(state.db.islands, wx, wz).height,
    );
    set({ combat: { ...next, pendingAction: null, aoeHoverPoint: null } });
    soundFx.playJump();
  },

  combatBeginTargeting: (powerId) => {
    const state = get();
    if (!state.combat || state.combat.outcome !== 'ongoing') return;
    const actor = getActiveCombatant(state.combat);
    const canControl = actor.team === 'party' || state.combat.pvpOpponentControl === 'local-2p';
    if (!actor || !canControl || actor.hp <= 0) return;

    const power = powerId ? state.db.powers.find((p) => p.id === powerId) : undefined;
    const weapon = actor.weaponId ? state.db.weapons.find((w) => w.id === actor.weaponId) : undefined;

    // Self-buffs and heals resolve immediately without forcing target/ground aim
    // (Hunter's Mark stays direct-targeted so the player picks which enemy to mark!)
    if (
      power &&
      power.id !== 'pwr-hunters-mark' &&
      (power.healAmount || power.damageDice === '0d0')
    ) {
      get().combatAttackTarget(powerId);
      return;
    }

    const isAoe = Boolean(power && power.aoeRadius && power.aoeRadius > 0);
    const label = power ? power.name : weapon?.name ?? 'Weapon Strike';
    const range = power ? power.range : weapon?.range ?? actor.attackRange;
    const aoeRadius = power?.aoeRadius ?? 0;

    // Default initial AoE hover onto currently selected or first living opposing combatant
    const defaultEnemy =
      state.combat.combatants.find(
        (c) => c.id === state.combat!.selectedTargetId && c.team !== actor.team && c.hp > 0,
      ) ?? state.combat.combatants.find((c) => c.team !== actor.team && c.hp > 0);

    set({
      combat: {
        ...state.combat,
        moveMode: false,
        selectedPowerId: powerId ?? null,
        pendingAction: {
          kind: isAoe ? 'aoe' : 'direct',
          powerId: powerId ?? null,
          label,
          range,
          aoeRadius,
        },
        aoeHoverPoint:
          isAoe && defaultEnemy
            ? { x: defaultEnemy.position.x, z: defaultEnemy.position.z }
            : null,
      },
    });
  },

  combatCancelTargeting: () =>
    set((s) =>
      s.combat
        ? {
            combat: {
              ...s.combat,
              pendingAction: null,
              aoeHoverPoint: null,
              selectedPowerId: null,
            },
          }
        : {},
    ),

  combatSetAoeHoverPoint: (pt) =>
    set((s) => (s.combat ? { combat: { ...s.combat, aoeHoverPoint: pt } } : {})),

  combatConfirmTarget: (targetId) => {
    const state = get();
    if (!state.combat) return;
    const pending = state.combat.pendingAction;
    if (!pending || pending.kind !== 'direct') {
      get().combatSelectTarget(targetId);
      return;
    }
    const encounter: EncounterData =
      state.db.encounters.find((e) => e.id === state.combat!.encounterId) ?? {
        id: state.combat.encounterId,
        name: state.combat.encounterName,
        islandId: state.combat.islandId,
        description: 'Ship deck boarding action',
        enemyIds: [],
        victoryReputationGain: 8,
        bountyReward: 350000,
      };
    const actor = getActiveCombatant(state.combat);
    const power = pending.powerId
      ? state.db.powers.find((p) => p.id === pending.powerId)
      : undefined;
    const weapon = actor.weaponId ? state.db.weapons.find((w) => w.id === actor.weaponId) : undefined;

    const next = executeCombatAction({
      state: { ...state.combat, selectedTargetId: targetId },
      encounter,
      targetId,
      weapon,
      power,
    });
    soundFx.playDiceRoll();
    soundFx.playSlash();
    simWorld.cameraShake = 0.35;
    set({ combat: { ...next, pendingAction: null, aoeHoverPoint: null } });
  },

  combatConfirmAoePoint: (x, z) => {
    const state = get();
    if (!state.combat) return;
    const pending = state.combat.pendingAction;
    if (!pending || pending.kind !== 'aoe' || !pending.powerId) return;
    const power = state.db.powers.find((p) => p.id === pending.powerId);
    if (!power) return;

    const encounter: EncounterData =
      state.db.encounters.find((e) => e.id === state.combat!.encounterId) ?? {
        id: state.combat.encounterId,
        name: state.combat.encounterName,
        islandId: state.combat.islandId,
        description: 'Ship deck boarding action',
        enemyIds: [],
        victoryReputationGain: 8,
        bountyReward: 350000,
      };

    const next = executeAoeCombatAction({
      state: state.combat,
      encounter,
      targetPoint: { x, z },
      power,
    });
    soundFx.playDiceRoll();
    soundFx.playSlash();
    simWorld.cameraShake = 0.45;
    set({ combat: next });
  },

  combatAttackTarget: (powerId) => {
    const state = get();
    if (!state.combat) return;
    const encounter: EncounterData =
      state.db.encounters.find((e) => e.id === state.combat!.encounterId) ?? {
        id: state.combat.encounterId,
        name: state.combat.encounterName,
        islandId: state.combat.islandId,
        description: 'Ship deck boarding action',
        enemyIds: [],
        victoryReputationGain: 8,
        bountyReward: 350000,
      };

    const actor = getActiveCombatant(state.combat);
    const power = powerId ? state.db.powers.find((p) => p.id === powerId) : undefined;
    const weapon = actor.weaponId ? state.db.weapons.find((w) => w.id === actor.weaponId) : undefined;

    const validSelected = state.combat.combatants.find(
      (c) => c.id === state.combat!.selectedTargetId && c.team !== actor.team && c.hp > 0,
    );
    const targetId =
      power && power.id !== 'pwr-hunters-mark' && (power.healAmount || power.damageDice === '0d0')
        ? actor.id
        : validSelected?.id ??
          state.combat.combatants.find((c) => c.team !== actor.team && c.hp > 0)?.id;

    if (!targetId) return;

    const next = executeCombatAction({
      state: state.combat,
      encounter,
      targetId,
      weapon,
      power,
    });

    soundFx.playDiceRoll();
    soundFx.playSlash();
    simWorld.cameraShake = 0.35;
    set({ combat: { ...next, pendingAction: null, aoeHoverPoint: null } });
  },

  combatDash: () => {
    const state = get();
    if (!state.combat) return;
    set({
      combat: {
        ...executeCombatDash(state.combat),
        pendingAction: null,
        aoeHoverPoint: null,
      },
    });
    soundFx.playJump();
  },

  combatUseFood: (foodItemId) => {
    const state = get();
    if (!state.combat) return;
    const qty = state.inventory[foodItemId] ?? 0;
    const item = state.db.items.find((i) => i.id === foodItemId && i.category === 'food');
    if (qty <= 0 || !item) return;

    const nextCombat = useCombatFood(state.combat, item);
    set({
      combat: nextCombat,
      inventory: { ...state.inventory, [foodItemId]: qty - 1 },
    });
    soundFx.playCook();
  },

  combatTriggerDeckHazard: (hazardId) => {
    const state = get();
    if (state.openWorldFight?.boardingMeta) {
      const hazard = state.openWorldFight.boardingMeta.deckHazards.find((h) => h.id === hazardId && !h.used);
      if (!hazard) return;
      const nextFight = {
        ...state.openWorldFight,
        enemies: state.openWorldFight.enemies.map((e) =>
          e.hp > 0 ? { ...e, hp: Math.max(0, e.hp - 12), hitFlashTimer: 0.16 } : e,
        ),
        boardingMeta: {
          ...state.openWorldFight.boardingMeta,
          deckHazards: state.openWorldFight.boardingMeta.deckHazards.map((h) =>
            h.id === hazardId ? { ...h, used: true } : h,
          ),
        },
      };
      soundFx.playCannon();
      simWorld.cameraShake = 0.55;
      set({ openWorldFight: nextFight });
      if (nextFight.enemies.every((e) => e.hp <= 0)) get().finishBoardingOpenWorld(true);
      return;
    }
    if (!state.combat || state.combat.arenaKind !== 'ship-deck') return;
    const encounter: EncounterData =
      state.db.encounters.find((e) => e.id === state.combat!.encounterId) ?? {
        id: state.combat.encounterId,
        name: state.combat.encounterName,
        islandId: state.combat.islandId,
        description: 'Ship deck boarding action',
        enemyIds: [],
        victoryReputationGain: 8,
        bountyReward: 350000,
      };
    const next = triggerShipDeckHazard({
      state: state.combat,
      encounter,
      hazardId,
    });
    soundFx.playCannon();
    simWorld.cameraShake = 0.55;
    set({ combat: next });
  },

  combatFirePreBoardingSwivel: () => {
    const state = get();
    if (state.openWorldFight?.boardingMeta) {
      const shots = state.openWorldFight.boardingMeta.preBoardingSwivelShots ?? 0;
      if (shots <= 0) return;
      const nextFight = {
        ...state.openWorldFight,
        enemies: state.openWorldFight.enemies.map((e) =>
          e.hp > 0 ? { ...e, hp: Math.max(0, e.hp - 8), hitFlashTimer: 0.16 } : e,
        ),
        boardingMeta: {
          ...state.openWorldFight.boardingMeta,
          preBoardingSwivelShots: shots - 1,
          enemyMorale: Math.max(0, (state.openWorldFight.boardingMeta.enemyMorale ?? 100) - 18),
        },
      };
      soundFx.playCannon();
      simWorld.cameraShake = 0.35;
      set({ openWorldFight: nextFight });
      if (nextFight.enemies.every((e) => e.hp <= 0)) get().finishBoardingOpenWorld(true);
      return;
    }
    if (!state.combat || state.combat.arenaKind !== 'ship-deck') return;
    const next = firePreBoardingSwivel(state.combat, state.combat.selectedTargetId);
    if (next !== state.combat) {
      soundFx.playCannon();
      simWorld.cameraShake = 0.35;
      set({ combat: next });
    }
  },

  combatCutEnemyMastFlag: () => {
    const state = get();
    if (state.openWorldFight?.boardingMeta) {
      if (!state.openWorldFight.boardingMeta.flagCutRequired || state.openWorldFight.boardingMeta.flagCutDone) return;
      set({
        openWorldFight: {
          ...state.openWorldFight,
          boardingMeta: {
            ...state.openWorldFight.boardingMeta,
            flagCutDone: true,
            enemyMorale: Math.max(0, (state.openWorldFight.boardingMeta.enemyMorale ?? 100) - 45),
          },
        },
      });
      soundFx.playSlash();
      state.pushToast('Severed enemy masthead flag! Enemy deck morale shattered!', 'gold', 'naval');
      return;
    }
    if (!state.combat || state.combat.arenaKind !== 'ship-deck') return;
    const next = cutEnemyMastFlag(state.combat);
    if (next !== state.combat) {
      soundFx.playSlash();
      simWorld.cameraShake = 0.4;
      set({ combat: next });
      state.pushToast('Severed enemy masthead flag! Enemy deck morale shattered!', 'gold', 'naval');
    }
  },

  retreatFromBoarding: () => {
    const state = get();
    const boardingMeta = state.openWorldFight?.boardingMeta ?? state.combat?.boardingMeta;
    if (!boardingMeta) return;
    const openSeaVesselId = boardingMeta.openSeaVesselId;
    const nextCrew = state.db.crew.map((member) => {
      if (!member.recruited) return member;
      const fighter = state.combat?.combatants.find((c) => c.sourceId === member.id && c.team === 'party');
      return {
        ...member,
        stats: {
          ...member.stats,
          hp: Math.max(Math.round(member.stats.maxHp * 0.45), fighter ? fighter.hp : member.stats.hp),
          stamina: member.stats.maxStamina,
        },
      };
    });

    if (openSeaVesselId) {
      const targetMode: GameMode = state.openSeaNaval.inCombat ? 'open_sea_naval' : 'sailing';
      const ok = transitionToMode(targetMode, 'boarding_retreat', ({ cleanupPatch }) => {
        simWorld.playerMode = 'sail';
        set({
          ...cleanupPatch,
          phase: 'playing',
          isSailing: true,
          hudMode: 'sail',
          combat: null,
          openWorldFight: null,
          navalBattle: null,
          db: { ...state.db, crew: nextCrew },
          ship: {
            ...state.ship,
            hull: Math.max(15, state.ship.hull - 22),
          },
        });
      });
      if (!ok) return;
      soundFx.playAlarmBell();
      state.pushToast('Cut grappling lines! Boarding party fell back to Dawnbreaker (-22 Hull).', 'crimson', 'naval');
      return;
    }

    if (!state.navalBattle) return;
    const nextNaval = applyBoardingDefeatToNaval(state.navalBattle);
    const ok = transitionToMode('dedicated_naval', 'boarding_retreat', ({ cleanupPatch }) => {
      set({
        ...cleanupPatch,
        phase: 'naval',
        combat: null,
        openWorldFight: null,
        navalBattle: nextNaval,
        db: { ...state.db, crew: nextCrew },
      });
    });
    if (!ok) return;
    soundFx.playAlarmBell();
    state.pushToast('Cut grappling lines! Boarding party fell back to Dawnbreaker (-22 Hull).', 'crimson');
  },

  combatEndTurn: () => {
    const state = get();
    if (!state.combat) return;
    const encounter: EncounterData =
      state.db.encounters.find((e) => e.id === state.combat!.encounterId) ?? {
        id: state.combat.encounterId,
        name: state.combat.encounterName,
        islandId: state.combat.islandId,
        description: 'Ship deck boarding action',
        enemyIds: [],
        victoryReputationGain: 8,
        bountyReward: 350000,
      };
    const next = advanceCombatTurn(state.combat, encounter);
    set({ combat: next });
  },

  combatStepEnemy: () => {
    const state = get();
    if (!state.combat || state.combat.outcome !== 'ongoing') return;
    if (state.combat.pvpOpponentControl === 'local-2p') return;
    const active = getActiveCombatant(state.combat);
    if (active.team !== 'enemy') return;
    const isDeck = state.combat.arenaKind === 'ship-deck';
    const deckCenter = state.combat.arenaCenter;
    const encounter: EncounterData =
      state.db.encounters.find((e) => e.id === state.combat!.encounterId) ?? {
        id: state.combat.encounterId,
        name: state.combat.encounterName,
        islandId: state.combat.islandId,
        description: 'Ship deck boarding action',
        enemyIds: [],
        victoryReputationGain: 8,
        bountyReward: 350000,
      };

    const next = runEnemyTurnAI({
      state: state.combat,
      encounter,
      getGroundHeight: (wx, wz) =>
        isDeck
          ? clampPointToShipDeck(wx, wz, deckCenter).y
          : getWorldTerrainHeight(state.db.islands, wx, wz).height,
    });
    soundFx.playDiceRoll();
    set({ combat: next });
  },

  finishEscapeOpenWorldArena: (won) => {
    const state = get();
    if (!state.escapeState?.activeArena || !state.openWorldFight) return;
    const updatedEscape = applyEscapeArenaOutcome({
      state: state.escapeState,
      result: won ? 'victory' : 'defeat',
      combatRounds: Math.max(1, Math.round(state.openWorldFight.elapsedFightTime)),
    });
    const nextCrew = state.db.crew.map((member) => {
      if (!member.recruited) return member;
      return {
        ...member,
        stats: {
          ...member.stats,
          hp: Math.max(Math.round(member.stats.maxHp * 0.35), member.stats.hp),
          stamina: member.stats.maxStamina,
        },
      };
    });
    const ok = transitionToMode('escape', 'escape_arena_end', ({ cleanupPatch }) => {
      set({
        ...cleanupPatch,
        phase: 'escape',
        combat: null,
        openWorldFight: null,
        escapeState: updatedEscape,
        db: { ...state.db, crew: nextCrew },
      });
    });
    if (!ok) return;
    if (won) soundFx.playVictory();
    else soundFx.playAlarmBell();
  },

  finishBoardingOpenWorld: (won) => {
    const state = get();
    const fight = state.openWorldFight;
    if (!fight?.boardingMeta) return;
    const nextCrew = state.db.crew.map((member) => {
      if (!member.recruited) return member;
      return {
        ...member,
        stats: {
          ...member.stats,
          hp: Math.max(Math.round(member.stats.maxHp * 0.4), member.stats.hp),
          stamina: member.stats.maxStamina,
        },
      };
    });

    if (fight.boardingMeta.openSeaVesselId) {
      const targetVesselId = fight.boardingMeta.openSeaVesselId;
      const capturedVessel = state.openSeaNaval.vessels.find((v) => v.id === targetVesselId);
      const targetMode: GameMode = state.openSeaNaval.inCombat ? 'open_sea_naval' : 'sailing';
      if (won && capturedVessel) {
        const settlement = buildPostBoardingSettlement(capturedVessel);
        const nextWanted = applyWantedHeatForAction(state.openSeaNaval.wanted, {
          kind: 'sink-or-board-vessel',
          shipClass: capturedVessel.shipClass,
          isPirateHunter: capturedVessel.isPirateHunter,
        });
        const nextVessels = state.openSeaNaval.vessels.map((v) =>
          v.id === targetVesselId ? { ...v, status: 'captured' as const, hull: 0 } : v,
        );
        const ok = transitionToMode(targetMode, 'boarding_end', ({ cleanupPatch }) => {
          simWorld.playerMode = 'sail';
          set({
            ...cleanupPatch,
            phase: 'playing',
            isSailing: true,
            hudMode: 'sail',
            openWorldFight: null,
            combat: null,
            navalBattle: null,
            db: { ...state.db, crew: nextCrew },
            openSeaNaval: {
              ...state.openSeaNaval,
              vessels: nextVessels,
              wanted: nextWanted,
              pendingSettlement: settlement,
            },
          });
        });
        if (!ok) return;
        soundFx.playVictory();
        state.pushToast(`Captured ${capturedVessel.name}! Choose Post-Boarding Settlement.`, 'gold', 'naval');
        return;
      }
      const ok = transitionToMode(targetMode, 'boarding_end', ({ cleanupPatch }) => {
        simWorld.playerMode = 'sail';
        set({
          ...cleanupPatch,
          phase: 'playing',
          isSailing: true,
          hudMode: 'sail',
          openWorldFight: null,
          combat: null,
          navalBattle: null,
          db: { ...state.db, crew: nextCrew },
          ship: { ...state.ship, hull: Math.max(15, state.ship.hull - 24) },
        });
      });
      if (!ok) return;
      soundFx.playAlarmBell();
      state.pushToast('Boarding assault repelled — returning to Dawnbreaker helm!', 'crimson', 'naval');
      return;
    }

    if (state.navalBattle) {
      const nextNaval =
        won && fight.boardingEnemyShipId
          ? applyBoardingVictoryToNaval(state.navalBattle, fight.boardingEnemyShipId)
          : applyBoardingDefeatToNaval(state.navalBattle);
      const ok = transitionToMode('dedicated_naval', 'boarding_end', ({ cleanupPatch }) => {
        set({
          ...cleanupPatch,
          phase: 'naval',
          openWorldFight: null,
          combat: null,
          navalBattle: nextNaval,
          db: { ...state.db, crew: nextCrew },
        });
      });
      if (!ok) return;
      if (won) {
        soundFx.playVictory();
        state.pushToast(`Captured ${fight.boardingShipName ?? 'enemy ship'}! Returning to Naval Battle.`, 'gold');
      } else {
        soundFx.playAlarmBell();
        state.pushToast('Boarding party repelled — back to the helm!', 'crimson');
      }
    }
  },

  combatCloseAndApplyResult: () => {
    const state = get();
    const combat = state.combat;
    if (!combat) return;
    if (state.pvpActive) {
      const won = combat.outcome === 'victory';
      const teamASurvivors = combat.combatants.filter((c) => c.team === 'party' && c.hp > 0).length;
      const teamBSurvivors = combat.combatants.filter((c) => c.team === 'enemy' && c.hp > 0).length;
      const result = buildPvpMatchSummary({
        config: state.pvpConfig,
        winner: won ? 'teamA' : 'teamB',
        combatMode: 'turn-based',
        roundsOrSeconds: combat.round,
        teamASurvivors,
        teamBSurvivors,
        baseCrew: state.pvpCampaignSnapshot?.crew ?? state.db.crew,
      });
      const ok = transitionToMode('exploration', 'combat_end', ({ cleanupPatch }) => {
        set({
          ...cleanupPatch,
          phase: 'playing',
          combat: null,
          pvpMatchResult: result,
          lastOutcome: won ? 'victory' : 'defeat',
        });
      });
      if (!ok) return;
      if (won) soundFx.playVictory();
      else soundFx.playAlarmBell();
      return;
    }
    const encounter = state.db.encounters.find((e) => e.id === combat.encounterId);

    // If this person-to-person battle was a Seamless Open-Sea Boarding Action, return to exact sea coordinates & open Post-Boarding Settlement!
    if (combat.arenaKind === 'ship-deck' && combat.boardingMeta?.openSeaVesselId) {
      const won = combat.outcome === 'victory';
      const targetVesselId = combat.boardingMeta.openSeaVesselId;
      const capturedVessel = state.openSeaNaval.vessels.find((v) => v.id === targetVesselId);
      const nextCrew = state.db.crew.map((member) => {
        if (!member.recruited) return member;
        const fighter = combat.combatants.find((c) => c.sourceId === member.id && c.team === 'party');
        return {
          ...member,
          stats: {
            ...member.stats,
            hp: Math.max(Math.round(member.stats.maxHp * 0.45), fighter ? fighter.hp : member.stats.hp),
            stamina: member.stats.maxStamina,
          },
        };
      });

      const targetMode: GameMode = state.openSeaNaval.inCombat ? 'open_sea_naval' : 'sailing';
      if (won && capturedVessel) {
        const settlement = buildPostBoardingSettlement(capturedVessel);
        const nextWanted = applyWantedHeatForAction(state.openSeaNaval.wanted, {
          kind: 'sink-or-board-vessel',
          shipClass: capturedVessel.shipClass,
          isPirateHunter: capturedVessel.isPirateHunter,
        });
        const nextVessels = state.openSeaNaval.vessels.map((v) =>
          v.id === targetVesselId ? { ...v, status: 'captured' as const, hull: 0 } : v,
        );
        const ok = transitionToMode(targetMode, 'boarding_end', ({ cleanupPatch }) => {
          simWorld.playerMode = 'sail';
          set({
            ...cleanupPatch,
            phase: 'playing',
            isSailing: true,
            hudMode: 'sail',
            combat: null,
            navalBattle: null,
            db: { ...state.db, crew: nextCrew },
            openSeaNaval: {
              ...state.openSeaNaval,
              vessels: nextVessels,
              wanted: nextWanted,
              pendingSettlement: settlement,
            },
          });
        });
        if (!ok) return;
        soundFx.playVictory();
        state.pushToast(
          `Captured ${capturedVessel.name}! Choose Post-Boarding Settlement.`,
          'gold',
          'naval',
        );
      } else {
        const ok = transitionToMode(targetMode, 'boarding_end', ({ cleanupPatch }) => {
          simWorld.playerMode = 'sail';
          set({
            ...cleanupPatch,
            phase: 'playing',
            isSailing: true,
            hudMode: 'sail',
            combat: null,
            navalBattle: null,
            db: { ...state.db, crew: nextCrew },
            ship: { ...state.ship, hull: Math.max(15, state.ship.hull - 24) },
          });
        });
        if (!ok) return;
        soundFx.playAlarmBell();
        state.pushToast('Boarding assault repelled — returning to Dawnbreaker helm!', 'crimson', 'naval');
      }
      return;
    }

    // If this person-to-person battle was a legacy Naval Battle Boarding Action, return cleanly to the Naval Battle!
    if (combat.arenaKind === 'ship-deck' && state.navalBattle) {
      const won = combat.outcome === 'victory';
      const nextNaval =
        won && combat.boardingEnemyShipId
          ? applyBoardingVictoryToNaval(state.navalBattle, combat.boardingEnemyShipId)
          : applyBoardingDefeatToNaval(state.navalBattle);

      const nextCrew = state.db.crew.map((member) => {
        if (!member.recruited) return member;
        const fighter = combat.combatants.find((c) => c.sourceId === member.id && c.team === 'party');
        return {
          ...member,
          stats: {
            ...member.stats,
            hp: Math.max(Math.round(member.stats.maxHp * 0.4), fighter ? fighter.hp : member.stats.hp),
            stamina: member.stats.maxStamina,
          },
        };
      });

      const ok = transitionToMode('dedicated_naval', 'boarding_end', ({ cleanupPatch }) => {
        set({
          ...cleanupPatch,
          phase: 'naval',
          combat: null,
          navalBattle: nextNaval,
          db: { ...state.db, crew: nextCrew },
        });
      });
      if (!ok) return;

      if (won) {
        soundFx.playVictory();
        state.pushToast(
          `Captured ${combat.boardingShipName ?? 'enemy ship'}! Returning to Naval Battle.`,
          'gold',
        );
      } else {
        soundFx.playAlarmBell();
        state.pushToast('Boarding party repelled — back to the helm!', 'crimson');
      }
      return;
    }

    // If this 3D Tactical Arena battle was triggered inside Escape the Island mode, return cleanly to Escape!
    if (state.escapeState && state.escapeState.activeArena) {
      const won = combat.outcome === 'victory';
      const updatedEscape = applyEscapeArenaOutcome({
        state: state.escapeState,
        result: won ? 'victory' : 'defeat',
        combatRounds: combat.round,
      });

      const nextCrew = state.db.crew.map((member) => {
        if (!member.recruited) return member;
        const fighter = combat.combatants.find((c) => c.sourceId === member.id && c.team === 'party');
        return {
          ...member,
          stats: {
            ...member.stats,
            hp: Math.max(Math.round(member.stats.maxHp * 0.35), fighter ? fighter.hp : member.stats.hp),
            stamina: member.stats.maxStamina,
          },
        };
      });

      const goldGain = won && combat.victorySummary ? combat.victorySummary.goldGained : 0;
      const bountyGain = won && combat.victorySummary ? combat.victorySummary.bountyGained : 0;

      const ok = transitionToMode('escape', 'escape_arena_end', ({ cleanupPatch }) => {
        set({
          ...cleanupPatch,
          phase: 'escape',
          combat: null,
          escapeState: updatedEscape,
          gold: state.gold + goldGain,
          bounty: state.bounty + bountyGain,
          db: { ...state.db, crew: nextCrew },
        });
      });
      if (!ok) return;
      if (won) {
        soundFx.playVictory();
      } else {
        soundFx.playAlarmBell();
      }
      return;
    }

    if (combat.outcome === 'victory' && combat.victorySummary && encounter) {
      const nextInv = { ...state.inventory };
      for (const l of combat.victorySummary.loot) {
        nextInv[l.itemId] = (nextInv[l.itemId] ?? 0) + l.qty;
      }

      // Sync surviving HP & grant XP to recruited crew
      const xpEach = combat.victorySummary.xpGained;
      const nextCrew = state.db.crew.map((member) => {
        const fighter = combat.combatants.find((c) => c.sourceId === member.id && c.team === 'party');
        if (!member.recruited) return member;
        const newXp = member.xp + xpEach;
        const newLevel = Math.max(member.level, Math.floor(newXp / 150) + 1);
        const maxHp = member.stats.maxHp + (newLevel > member.level ? 6 : 0);
        return {
          ...member,
          xp: newXp,
          level: newLevel,
          loyalty: Math.min(100, member.loyalty + 4),
          stats: {
            ...member.stats,
            maxHp,
            hp: Math.max(Math.round(maxHp * 0.45), fighter ? fighter.hp : member.stats.hp),
            stamina: member.stats.maxStamina,
          },
        };
      });

      const cleared = state.clearedEncounters.includes(encounter.id)
        ? state.clearedEncounters
        : [...state.clearedEncounters, encounter.id];

      const ok = transitionToMode('exploration', 'combat_end', ({ cleanupPatch }) => {
        // Reposition navy patrol away if it was a sea interception
        if (encounter.id === 'enc-navy-patrol-sea') {
          simWorld.patrolPos.x = 75;
          simWorld.patrolPos.z = -110;
          simWorld.patrolChasing = false;
        }
        set({
          ...cleanupPatch,
          phase: 'playing',
          combat: null,
          lastOutcome: 'victory',
          gold: state.gold + combat.victorySummary!.goldGained,
          bounty: state.bounty + combat.victorySummary!.bountyGained,
          inventory: nextInv,
          clearedEncounters: cleared,
          db: { ...state.db, crew: nextCrew },
        });
      });
      if (!ok) return;

      soundFx.playVictory();
      state.pushToast(
        `Victory! +${combat.victorySummary.goldGained}G, +${combat.victorySummary.xpGained} XP, Bounty +${combat.victorySummary.bountyGained.toLocaleString()}!`,
        'gold',
      );
      state.progressQuestObjective('combat', encounter.id, 1);

      if (encounter.victoryControlShift) {
        state.changeIslandControl(encounter.islandId, encounter.victoryControlShift, 'Garrison Defeated');
      }
      get().applyStoryCombatOutcome(encounter.id, 'won');

      // Post-Boss Pursuit check after Turn-Based Boss/Garrison victory (runs as a clean second transition)
      recordDeferredRivalBossOutcome(combat.bossEncounter, 'won');
      const isMajorIslandBoss =
        Boolean(combat.bossEncounter) ||
        encounter.id === 'enc-bastion-commander' ||
        encounter.id === 'enc-saltspire-garrison' ||
        encounter.id === 'enc-cinderwake-raiders';
      if (isMajorIslandBoss) {
        triggerPostBossEscapeOrDefer(encounter.islandId, combat.bossEncounter);
      }
    } else {
      // Defeat -> recover at Windward Cay dock with partial hull & HP recovery
      const starter = state.db.islands[0];
      const land = getIslandLandingWorldPos(starter);
      const nextCrew = state.db.crew.map((c) =>
        c.recruited
          ? { ...c, stats: { ...c.stats, hp: Math.round(c.stats.maxHp * 0.75), stamina: c.stats.maxStamina } }
          : c,
      );
      const lostEncounterId = combat.encounterId;
      const bossRt = combat.bossEncounter;
      const bossName =
        combat.combatants.find((c) => c.team === 'enemy' && c.isBoss)?.name ?? combat.encounterName;
      recordDeferredRivalBossOutcome(bossRt, 'lost');
      const ok = transitionToMode('exploration', 'combat_end', ({ cleanupPatch }) => {
        simWorld.playerPos.x = land.x;
        simWorld.playerPos.y = land.y + 0.1;
        simWorld.playerPos.z = land.z;
        simWorld.playerMode = 'walk';
        set({
          ...cleanupPatch,
          phase: 'playing',
          combat: null,
          isSailing: false,
          hudMode: 'walk',
          lastOutcome: 'defeat',
          currentIslandId: starter.id,
          db: { ...state.db, crew: nextCrew },
          ...(bossRt?.entrySource === 'story'
            ? {
                bossRetryPrompt: {
                  encounterId: lostEncounterId,
                  bossName,
                  islandId: combat.islandId,
                },
              }
            : {}),
        });
      });
      if (!ok) return;
      state.pushToast('Crew regrouped at Windward Cay harbor to recover.', 'crimson');
      get().applyStoryCombatOutcome(lostEncounterId, 'lost');
    }
  },

  // =========================================================================
  // Escape the Island (Hybrid Time + Turn-Based D&D Pursuit Mode)
  // =========================================================================

  startIslandEscape: (opts) => {
    const state = get();
    const island =
      state.db.islands.find((i) => i.id === (opts?.islandId ?? state.currentIslandId)) ??
      state.db.islands[0];
    const recruited = state.db.crew.filter((c) => c.recruited);
    const reason: EscapeTriggerReason = opts?.reason ?? 'manual-drill';
    const headline =
      opts?.headline ??
      `Navy encirclement sirens blare across ${island.name}! Chart your route to the pier before the blockade seals!`;
    const transitionReason: TransitionReason = state.escapeState ? 'retry_escape' : 'start_escape';

    const ok = transitionToMode('escape', transitionReason, ({ cleanupPatch }) => {
      const escapeState = createEscapeState({
        island,
        recruitedCrew: recruited,
        triggerReason: reason,
        triggerHeadline: headline,
      });

      // F9: Ensure consistent on-foot locomotion on escape entry
      simWorld.playerMode = 'walk';
      simWorld.sailOpen = false;
      simWorld.shipSpeed = 0;
      const land = getIslandLandingWorldPos(island);
      simWorld.playerPos.x = land.x;
      simWorld.playerPos.y = land.y + 0.1;
      simWorld.playerPos.z = land.z;
      simWorld.escapeForkKey = '';
      simWorld.escapeForks = [];
      simWorld.escapeForkLock = false;

      set({
        ...cleanupPatch,
        phase: 'escape',
        pausedFromPhase: null,
        activePanel: null,
        activeStoryBeatModalId: null,
        isSailing: false,
        hudMode: 'walk',
        currentIslandId: island.id,
        openWorldFight: null,
        combat: null,
        navalBattle: null,
        escapeState,
      });
    });
    if (ok) {
      soundFx.playAlarmBell();
    }
  },

  chooseEscapeAction: (choiceId) => {
    const state = get();
    if (!state.escapeState || state.phase !== 'escape') return;
    const prevWrong = state.escapeState.wrongPaths;
    const nextEscape = resolveEscapeAction({
      state: state.escapeState,
      choiceId,
    });
    set({ escapeState: nextEscape });
    if (nextEscape.pendingArena) {
      soundFx.playAlarmBell();
    } else if (nextEscape.outcome?.status === 'escaped') {
      soundFx.playVictory();
    } else if (nextEscape.wrongPaths > prevWrong) {
      soundFx.playBossTelegraph();
    } else {
      soundFx.playDiceRoll();
    }
  },

  splitEscapeCrewAction: (flankMemberIds, branchRole) => {
    const state = get();
    if (!state.escapeState || state.phase !== 'escape') return;
    const nextEscape = splitEscapeCrew(state.escapeState, flankMemberIds, branchRole);
    set({ escapeState: nextEscape });
    soundFx.playSailHorn();
  },

  setEscapeBranchRoleAction: (branchRole) => {
    const state = get();
    if (!state.escapeState || state.phase !== 'escape') return;
    const nextEscape = setEscapeBranchRole(state.escapeState, branchRole);
    set({ escapeState: nextEscape });
    soundFx.playDiceRoll();
  },

  regroupEscapeCrewAction: () => {
    const state = get();
    if (!state.escapeState || state.phase !== 'escape') return;
    const nextEscape = regroupEscapeCrew(state.escapeState);
    set({ escapeState: nextEscape });
    soundFx.playGather();
  },

  launchEscapeArenaBattle: () => {
    const state = get();
    if (!state.escapeState || !state.escapeState.pendingArena) return;

    const entered = enterEscapeArenaBattle(state.escapeState);
    const arena = entered.activeArena;
    if (!arena) return;

    const encounter =
      state.db.encounters.find((e) => e.id === arena.encounterId) ??
      state.db.encounters[0];
    const island =
      state.db.islands.find((i) => i.id === entered.islandId) ??
      state.db.islands[0];

    const spawnOffset = island.enemySpawnOffset ?? { x: 0, z: 0 };
    const arenaX = island.travelPosition.x + spawnOffset.x;
    const arenaZ = island.travelPosition.z + spawnOffset.z;
    const arenaY = Math.max(0.5, getWorldTerrainHeight(state.db.islands, arenaX, arenaZ).height);

    const coverPoints: CombatCoverPoint[] = [
      { x: arenaX - 4.0, y: arenaY, z: arenaZ + 1.4, radius: 1.4, label: 'Harbor Crates' },
      { x: arenaX + 4.2, y: arenaY, z: arenaZ - 1.2, radius: 1.4, label: 'Stone Bollard' },
    ];

    const activeSquad = entered.squads.find((s) => s.id === arena.squadId) ?? entered.squads[0];
    const squadParty = state.db.crew.filter(
      (c) => c.recruited && activeSquad.memberIds.includes(c.id),
    );
    const partyForArena =
      squadParty.length > 0
        ? squadParty
        : state.db.crew.filter((c) => c.recruited).slice(0, 2);

    const activeFighter = partyForArena[0] ?? getActiveCrewMember(state.db, state.activeCrewId);
    const fight = createOpenWorldFightState({
      encounter: {
        ...encounter,
        islandId: island.id,
        name: arena.title,
      },
      activeFighter,
      squad: partyForArena,
      enemiesDb: state.db.enemies,
      classKitsDb: state.db.classKits,
      centerPos: { x: arenaX, y: arenaY, z: arenaZ },
      getGroundHeight: (x, z) => getWorldTerrainHeight(state.db.islands, x, z).height,
    });
    simWorld.playerPos.x = arenaX;
    simWorld.playerPos.y = arenaY + 0.1;
    simWorld.playerPos.z = arenaZ + 6;
    simWorld.playerMode = 'walk';

    const ok = transitionToMode('escape_arena', 'start_escape_arena', ({ cleanupPatch }) => {
      set({
        ...cleanupPatch,
        phase: 'escape',
        escapeState: entered,
        combat: null,
        openWorldFight: fight,
        navalBattle: null,
        activePanel: null,
        isSailing: false,
        hudMode: 'walk',
      });
    });
    if (ok) {
      soundFx.playAlarmBell();
    }
  },

  breakoutFromEscapeArena: () => {
    const state = get();
    if (!state.escapeState || !state.escapeState.activeArena) return;
    if (!state.combat && !state.openWorldFight) return;
    const updated = applyEscapeArenaOutcome({
      state: state.escapeState,
      result: 'breakout',
      combatRounds: state.combat?.round ?? Math.max(1, Math.round(state.openWorldFight?.elapsedFightTime ?? 1)),
    });
    const ok = transitionToMode('escape', 'escape_arena_breakout', ({ cleanupPatch }) => {
      set({
        ...cleanupPatch,
        phase: 'escape',
        combat: null,
        openWorldFight: null,
        escapeState: updated,
      });
    });
    if (ok) {
      soundFx.playDodge();
    }
  },

  tickEscapeTimer: (deltaSeconds) => {
    const state = get();
    if (!state.escapeState || state.escapeState.outcome) return;
    if (state.phase !== 'escape' && state.phase !== 'combat') return;
    const nextEscape = tickEscapeClock(state.escapeState, deltaSeconds);
    if (nextEscape.outcome?.status === 'captured') {
      // If time ran out mid-arena battle, pull back to Escape outcome screen cleanly via coordinator
      if (state.phase === 'combat') {
        transitionToMode('escape', 'escape_arena_end', ({ cleanupPatch }) => {
          set({
            ...cleanupPatch,
            escapeState: nextEscape,
            phase: 'escape',
            combat: null,
          });
        });
      } else {
        set({
          escapeState: nextEscape,
          phase: 'escape',
          combat: null,
        });
      }
      soundFx.playAlarmBell();
      return;
    }
    set({ escapeState: nextEscape });
  },

  finishEscapeSequence: () => {
    const state = get();
    const esc = state.escapeState;
    if (!esc || !esc.outcome) return;

    const island =
      state.db.islands.find((i) => i.id === esc.islandId) ?? state.db.islands[0];

    if (esc.outcome.status === 'escaped') {
      const ok = transitionToMode('sailing', 'escape_end', ({ cleanupPatch }) => {
        // Launch ship cleanly out into open water beyond the island dock!
        const dock = getIslandDockWorldPos(island);
        const outX = dock.x + Math.sin(dock.yaw) * 18;
        const outZ = dock.z + Math.cos(dock.yaw) * 18;
        simWorld.shipPos.x = outX;
        simWorld.shipPos.y = 0.25;
        simWorld.shipPos.z = outZ;
        simWorld.shipYaw = dock.yaw;
        simWorld.shipSpeed = 7.5;
        simWorld.sailOpen = true;
        simWorld.playerMode = 'sail';
        simWorld.playerPos.x = outX;
        simWorld.playerPos.y = 1.65;
        simWorld.playerPos.z = outZ;
        simWorld.patrolChasing = false;
        // Push patrol back so player isn't immediately re-caught
        simWorld.patrolPos.x = island.travelPosition.x + 115;
        simWorld.patrolPos.z = island.travelPosition.z - 95;

        set({
          ...cleanupPatch,
          phase: 'playing',
          escapeState: null,
          combat: null,
          isSailing: true,
          hudMode: 'sail',
          gold: state.gold + esc.outcome!.goldReward,
          bounty: state.bounty + esc.outcome!.bountyReward,
        });
      });
      if (!ok) return;
      soundFx.playSailHorn();
      state.pushToast(
        `Escaped ${island.name} (Rank ${esc.outcome.rank})! +${esc.outcome.goldReward}G, +฿${esc.outcome.bountyReward.toLocaleString()} Bounty!`,
        'gold',
      );
    } else {
      const ok = transitionToMode('exploration', 'escape_end', ({ cleanupPatch }) => {
        // Captured / Blockaded -> regroup at Windward Cay harbor
        const starter = state.db.islands[0];
        const land = getIslandLandingWorldPos(starter);
        const dock = getIslandDockWorldPos(starter);
        simWorld.playerPos.x = land.x;
        simWorld.playerPos.y = land.y + 0.15;
        simWorld.playerPos.z = land.z;
        simWorld.playerMode = 'walk';
        simWorld.shipPos.x = dock.x + Math.sin(dock.yaw) * 4.5;
        simWorld.shipPos.z = dock.z + Math.cos(dock.yaw) * 4.5;
        simWorld.shipSpeed = 0;
        simWorld.sailOpen = false;
        simWorld.patrolChasing = false;

        set({
          ...cleanupPatch,
          phase: 'playing',
          escapeState: null,
          combat: null,
          isSailing: false,
          hudMode: 'walk',
          currentIslandId: starter.id,
          bounty: state.bounty + esc.outcome!.bountyReward,
        });
      });
      if (!ok) return;
      state.pushToast('Broke out of the Navy blockade and regrouped at Windward Cay.', 'crimson');
    }
  },

  retryIslandEscape: () => {
    const state = get();
    const prev = state.escapeState;
    if (!prev) return;
    state.startIslandEscape({
      islandId: prev.islandId,
      reason: prev.triggerReason,
      headline: prev.triggerHeadline,
    });
  },

  setTimeOfDay: (hour) => set({ timeOfDay: ((hour % 24) + 24) % 24 }),
  setWeather: (weather) => set({ weather }),
  toggleTimePaused: () => set((s) => ({ timePaused: !s.timePaused })),

  debugAdjustBounty: (delta) =>
    set((s) => {
      const nextBounty = Math.max(0, s.bounty + delta);
      return { bounty: nextBounty };
    }),

  debugGrantMaterials: () =>
    set((s) => ({
      gold: s.gold + 300,
      inventory: {
        ...s.inventory,
        driftwood: (s.inventory.driftwood ?? 0) + 10,
        'iron-ore': (s.inventory['iron-ore'] ?? 0) + 6,
        'sea-herb': (s.inventory['sea-herb'] ?? 0) + 6,
        'sea-bass': (s.inventory['sea-bass'] ?? 0) + 4,
        sailcloth: (s.inventory.sailcloth ?? 0) + 4,
        'flame-stone': (s.inventory['flame-stone'] ?? 0) + 2,
        'shock-coil': (s.inventory['shock-coil'] ?? 0) + 2,
      },
    })),

  openStoryBeatModal: (beatId) => set({ activeStoryBeatModalId: beatId }),

  closeStoryBeatModal: () => {
    const state = get();
    const pendingEscapeIsland = state.pendingPostBossEscapeIslandId;
    set({ activeStoryBeatModalId: null, pendingPostBossEscapeIslandId: null });
    if (pendingEscapeIsland) {
      triggerPostBossEscapeOrDefer(pendingEscapeIsland, null);
    }
  },

  setActiveCampaignArc: (arcId) =>
    set((s) => ({
      story: { ...s.story, activeArcId: arcId },
    })),

  completeStoryBeat: (beatId, choiceId) => {
    const state = get();
    const beatObj = state.db.story?.beats.find((b) => b.id === beatId);
    const res = advanceStoryBeat({
      db: state.db,
      story: state.story,
      beatId,
      choiceId,
      bounty: state.bounty,
      unlockedIslands: state.unlockedIslands,
      clearedEncounters: state.clearedEncounters,
      inventory: state.inventory,
    });

    if (!res.ok) {
      state.pushToast(res.toastText, 'crimson');
      return false;
    }

    let nextFactions = state.db.factions;
    if (res.factionRepDeltas.length > 0) {
      nextFactions = state.db.factions.map((f) => {
        const delta = res.factionRepDeltas
          .filter((d) => d.factionId === f.id)
          .reduce((sum, d) => sum + d.delta, 0);
        if (delta === 0) return f;
        return { ...f, standing: Math.max(-100, Math.min(100, f.standing + delta)) };
      });
    }

    const nextUnlockedIslands = Array.from(
      new Set([...state.unlockedIslands, ...res.unlockIslands]),
    );

    set({
      story: res.story,
      gold: state.gold + res.goldDelta,
      bounty: Math.max(0, state.bounty + res.bountyDelta),
      unlockedIslands: nextUnlockedIslands,
      db: { ...state.db, factions: nextFactions },
      activeStoryBeatModalId: null,
    });

    for (const change of res.islandControlChanges) {
      get().changeIslandControl(change.islandId, change.control, change.reason);
    }

    if (beatObj?.phaseKind === 'feast') {
      soundFx.playFeastFanfare();
    } else if (beatObj?.phaseKind === 'world_reaction') {
      soundFx.playNewsCoo();
    } else if (beatObj?.phaseKind === 'departure') {
      soundFx.playSeaGateUnlock();
    } else {
      soundFx.playVictory();
    }
    const pendingEscapeIsland = get().pendingPostBossEscapeIslandId;
    if (pendingEscapeIsland) {
      set({ pendingPostBossEscapeIslandId: null });
      triggerPostBossEscapeOrDefer(pendingEscapeIsland, null);
    }
    state.pushToast(res.toastText, 'gold');
    return true;
  },

  decipherPoneglyph: (clueId) => {
    const state = get();
    const res = decipherPoneglyphClue({
      clueId,
      db: state.db,
      story: state.story,
      bounty: state.bounty,
      unlockedIslands: state.unlockedIslands,
      clearedEncounters: state.clearedEncounters,
    });
    if (!res.ok) {
      state.pushToast(res.toastText, 'crimson');
      return false;
    }

    const nextUnlocked =
      res.unlockedIslandId && !state.unlockedIslands.includes(res.unlockedIslandId)
        ? [...state.unlockedIslands, res.unlockedIslandId]
        : state.unlockedIslands;

    set({
      story: res.story,
      unlockedIslands: nextUnlocked,
    });
    soundFx.playSeaGateUnlock();
    state.pushToast(res.toastText, 'teal');
    return true;
  },

  launchStoryBeatEncounter: (beatId) => {
    const state = get();
    const beat = state.db.story?.beats.find((b) => b.id === beatId);
    if (!beat || !beat.encounterId) return;
    if (isGruntIslandEncounter(beat.encounterId)) {
      state.pushToast('Find the patrol on the island. No battle gate.', 'navy');
      return;
    }
    // Routed through startCombatEncounter's coordinator guard so active naval/escape
    // cannot be clobbered and story modal/panel close atomically on entry.
    state.startCombatEncounter(beat.encounterId, { entrySource: 'story' });
  },

  applyStoryCombatOutcome: (encounterId, outcome) => {
    const state = get();
    const res = handleCombatStoryWriteback({
      db: state.db,
      story: state.story,
      encounterId,
      outcome,
      bounty: state.bounty,
      unlockedIslands: state.unlockedIslands,
      clearedEncounters: state.clearedEncounters,
      inventory: state.inventory,
    });

    if (!res.ok) return;

    const nextUnlockedIslands = Array.from(
      new Set([...state.unlockedIslands, ...res.unlockIslands]),
    );
    set({
      story: res.story,
      gold: state.gold + res.goldDelta,
      bounty: Math.max(0, state.bounty + res.bountyDelta),
      unlockedIslands: nextUnlockedIslands,
    });
    if (res.toastText) {
      state.pushToast(res.toastText, outcome === 'won' ? 'gold' : 'teal');
    }
  },

  saveGame: () => {
    const state = get();
    const payload: PersistedSaveData = {
      version: state.db.version,
      savedAt: new Date().toISOString(),
      db: state.db,
      gold: state.gold,
      bounty: state.bounty,
      inventory: state.inventory,
      unlockedIslands: state.unlockedIslands,
      discoveredLandmarks: state.discoveredLandmarks,
      openedChests: state.openedChests,
      gatheredNodes: state.gatheredNodes,
      clearedEncounters: state.clearedEncounters,
      placedBuilds: state.placedBuilds,
      ship: state.ship,
      timeOfDay: state.timeOfDay,
      weather: state.weather,
      playerPos: { ...simWorld.playerPos },
      shipPos: { ...simWorld.shipPos },
      shipYaw: simWorld.shipYaw,
      isSailing: state.isSailing,
      combatMode: state.combatMode,
      activeCrewId: state.activeCrewId,
      story: state.story,
    };
    try {
      window.localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(payload));
      set({ hasSave: true });
      soundFx.playGather();
      state.pushToast('Voyage & Campaign saved to localStorage!', 'teal');
      return true;
    } catch {
      state.pushToast('Unable to write save to localStorage.', 'crimson');
      return false;
    }
  },

  loadGame: () => {
    try {
      const raw = window.localStorage.getItem(SAVE_STORAGE_KEY);
      if (!raw) return false;
      const parsed = JSON.parse(raw) as PersistedSaveData;
      const ok = applyLoadedVoyage(parsed, 'load_local', { hasSave: true });
      if (!ok) return false;
      get().pushToast('Loaded saved voyage & campaign from localStorage!', 'gold');
      return true;
    } catch {
      get().pushToast('Saved voyage could not be parsed.', 'crimson');
      return false;
    }
  },

  resetNewVoyage: () => {
    transitionToMode('exploration', 'new_voyage', ({ cleanupPatch }) => {
      const freshSim = createInitialSimState();
      const freshDb = createSeedDatabase();
      Object.assign(simWorld, freshSim);
      resetTransientCombatSim(simWorld);
      set({
        ...cleanupPatch,
        db: freshDb,
        story: createInitialStorySaveState(freshDb),
        activeStoryBeatModalId: null,
        gold: 180,
        bounty: 1500000,
        inventory: createDefaultInventory(),
        unlockedIslands: ['windward-cay', 'coralhaven-atoll'],
        discoveredLandmarks: ['lm-windward-beacon'],
        openedChests: [],
        gatheredNodes: [],
        clearedEncounters: [],
        placedBuilds: [],
        ship: createDefaultShip(),
        isSailing: false,
        hudMode: 'walk',
        hudSailGear: 'stopped',
        currentIslandId: 'windward-cay',
        timeOfDay: 10.5,
        weather: 'clear',
        combatMode: 'open-world',
        activeCrewId: 'capt-rowan',
        companionStatuses: {},
        lockOnEnabled: false,
        lockedTargetId: null,
        lockedTargetLabel: null,
        combat: null,
        navalBattle: null,
        openSeaNaval: createInitialOpenSeaNavalState(),
        openWorldFight: null,
        islandGruntRuntime: createIslandGruntRuntime(freshDb),
        escapeState: null,
        pausedFromPhase: null,
        pvpActive: false,
        pvpLobbyOpen: false,
        pvpMatchResult: null,
        pvpCampaignSnapshot: null,
        practiceArenaActive: false,
        practiceReturnPhase: 'title',
        practiceCampaignSnapshot: null,
        comboLearnerActive: false,
        comboLearnerSession: null,
        crewAiFeed: [],
        unreadCrewAiCount: 0,
        activityLog: [],
        phase: 'playing',
        activePanel: null,
      });
    });
    get().pushToast('Started a fresh Suncrest Sea campaign voyage.', 'gold');
  },

  // =========================================================================
  // Version 3 Live Variations Switcher, Multi-Phase Bosses & Saga II Preview
  // =========================================================================

  setCombatFeelPreset: (preset) => {
    const state = get();
    const actor = getActiveCrewMember(state.db, state.activeCrewId);
    const baseDodge = computeDodgeProfile(actor.stats.speed, preset);
    const dodge = state.openWorldFight?.bossEncounter
      ? computeBossDodgeProfile(baseDodge)
      : baseDodge;
    const nextFight = state.openWorldFight
      ? {
          ...state.openWorldFight,
          maxDodgeCharges: dodge.maxCharges,
          dodgeCharges: Math.min(dodge.maxCharges, Math.max(1, state.openWorldFight.dodgeCharges)),
          dodgeCooldownDuration: dodge.cooldownSeconds,
        }
      : null;
    set({
      combatFeelPreset: preset,
      openWorldFight: nextFight,
      ...(state.pvpActive ? { pvpConfig: { ...state.pvpConfig, feelPreset: preset } } : {}),
    });
    state.pushToast(`Combat Feel: ${COMBAT_FEEL_PRESETS[preset].label}`, 'teal');
  },

  setAudioSoundscape: (profile) => {
    soundFx.setProfile(profile);
    set({ audioSoundscape: profile, muted: profile === 'muted' });
    const labels: Record<AudioSoundscapeId, string> = {
      brass: 'Grand Line Brass',
      synth: 'Shonen Synth',
      ocean: 'Ocean Foley',
      muted: 'Audio Muted',
    };
    get().pushToast(`Soundscape: ${labels[profile]}`, 'gold');
  },

  setBossArchetype: (archetype) => {
    set({ bossArchetype: archetype });
    get().pushToast(`Boss Archetype ready: ${BOSS_ARCHETYPES[archetype].name} (${BOSS_ARCHETYPES[archetype].title})`, 'crimson');
  },

  setTelegraphStyle: (style) => {
    const state = get();
    const nextFight = state.openWorldFight
      ? {
          ...state.openWorldFight,
          enemies: state.openWorldFight.enemies.map((e) =>
            e.isBoss ? { ...e, telegraphStyle: style } : e,
          ),
        }
      : null;
    set({ telegraphStyle: style, openWorldFight: nextFight });
    state.pushToast(`Boss Telegraph Style: ${style.toUpperCase()}`, 'crimson');
  },

  setSaga2Biome: (biome) => {
    set({ saga2Biome: biome });
    get().pushToast(`Saga II Preview Biome: ${SAGA2_BIOMES[biome].islandName}`, 'teal');
  },

  toggleVariationsBar: () => set((s) => ({ variationsBarOpen: !s.variationsBarOpen })),

  spawnBossVariationTest: () => {
    const state = get();
    const actor = getActiveCrewMember(state.db, state.activeCrewId);
    const allIslands = [...state.db.islands, createSaga2PreviewIsland(state.saga2Biome)];

    const ok = transitionToMode('open_world_combat', 'boss_variation_test', ({ cleanupPatch }) => {
      // If sailing, disembark cleanly on nearest island landing zone so boss fight has solid terrain
      if (state.isSailing) {
        const nearest = findNearestIsland(allIslands, simWorld.shipPos.x, simWorld.shipPos.z).island;
        const land = getIslandLandingWorldPos(nearest);
        simWorld.playerPos.x = land.x;
        simWorld.playerPos.y = land.y;
        simWorld.playerPos.z = land.z;
        simWorld.playerMode = 'walk';
      }

      const fight = createBossTestFightState({
        archetypeId: state.bossArchetype,
        telegraphStyle: state.telegraphStyle,
        feelPreset: state.combatFeelPreset,
        activeFighter: actor,
        islandId: state.currentIslandId,
        centerPos: { ...simWorld.playerPos },
        facingYaw: simWorld.playerYaw,
        getGroundHeight: (x, z) => getWorldTerrainHeight(allIslands, x, z).height,
      });

      const boss = fight.enemies[0];
      set({
        ...cleanupPatch,
        phase: 'playing',
        activePanel: null,
        activeStoryBeatModalId: null,
        isSailing: false,
        hudMode: 'walk',
        combatMode: 'open-world',
        openWorldFight: fight,
        combat: null,
        navalBattle: null,
        escapeState: null,
        lockOnEnabled: true,
        lockedTargetId: boss?.id ?? null,
        lockedTargetLabel: boss?.name ?? null,
      });
    });
    if (!ok) return;
    soundFx.playBossTelegraph();
    state.pushToast(
      `Staged Boss: ${BOSS_ARCHETYPES[state.bossArchetype].name} — ${BOSS_ONBOARDING_TOAST}`,
      'gold',
    );
  },

  teleportToSaga2Preview: () => {
    const state = get();
    const previewIsland = createSaga2PreviewIsland(state.saga2Biome);
    const land = getIslandLandingWorldPos(previewIsland);
    const dock = getIslandDockWorldPos(previewIsland);
    simWorld.playerPos.x = land.x;
    simWorld.playerPos.y = land.y;
    simWorld.playerPos.z = land.z;
    simWorld.playerVel = { x: 0, y: 0, z: 0 };
    simWorld.playerYaw = Math.PI * 0.25;
    simWorld.shipPos.x = dock.x + 6;
    simWorld.shipPos.z = dock.z + 6;
    simWorld.shipSpeed = 0;
    simWorld.playerMode = 'walk';
    placeCompanionsNearPlayer(state.db, state.activeCrewId);

    set({
      isSailing: false,
      hudMode: 'walk',
      currentIslandId: SAGA2_PREVIEW_ISLAND_ID,
      activePanel: null,
      openWorldFight: null,
    });
    soundFx.playSailHorn();
    state.pushToast(
      `Arrived at Saga II Preview: ${SAGA2_BIOMES[state.saga2Biome].islandName} — toggle biomes live on the Lab bar!`,
      'teal',
    );
  },

  // =========================================================================
  // Multi-Slot Cloud Saves & Editable Campaign Table Persistence (/api/*)
  // =========================================================================

  refreshCloudSlots: async () => {
    set({ cloudSyncBusy: true });
    try {
      const res = await fetchSaveSlotsApi();
      set({
        cloudSaveSlots: res.slots,
        cloudBackendKind: res.backend,
        cloudSyncBusy: false,
      });
    } catch {
      set({ cloudSyncBusy: false });
    }
  },

  saveToCloudSlot: async (slot, customLabel) => {
    const state = get();
    set({ cloudSyncBusy: true });
    const island =
      state.db.islands.find((i) => i.id === state.currentIslandId) ??
      (state.currentIslandId === SAGA2_PREVIEW_ISLAND_ID
        ? createSaga2PreviewIsland(state.saga2Biome)
        : state.db.islands[0]);
    const activeArc = state.db.story?.arcs.find((a) => a.id === state.story.activeArcId);

    const payload: PersistedSaveData = {
      version: state.db.version,
      savedAt: new Date().toISOString(),
      db: state.db,
      gold: state.gold,
      bounty: state.bounty,
      inventory: state.inventory,
      unlockedIslands: state.unlockedIslands,
      discoveredLandmarks: state.discoveredLandmarks,
      openedChests: state.openedChests,
      gatheredNodes: state.gatheredNodes,
      clearedEncounters: state.clearedEncounters,
      placedBuilds: state.placedBuilds,
      ship: state.ship,
      timeOfDay: state.timeOfDay,
      weather: state.weather,
      playerPos: { ...simWorld.playerPos },
      shipPos: { ...simWorld.shipPos },
      shipYaw: simWorld.shipYaw,
      isSailing: state.isSailing,
      combatMode: state.combatMode,
      activeCrewId: state.activeCrewId,
      story: state.story,
    };

    try {
      const saved = await saveSlotApi({
        slot,
        label: customLabel?.trim() || `Slot ${slot} · ${island?.name ?? 'Suncrest Sea'}`,
        islandName: island?.name ?? 'Windward Cay',
        activeArcTitle: activeArc?.title ?? "The Taxman's Tide",
        bounty: state.bounty,
        gold: state.gold,
        payload,
      });
      const nextSlots = state.cloudSaveSlots.map((s) => (s.slot === slot ? saved : s));
      set({ cloudSaveSlots: nextSlots, cloudSyncBusy: false });
      soundFx.playGather();
      state.pushToast(`Saved voyage to Slot ${slot} (${saved.islandName})!`, 'teal');
      return true;
    } catch {
      set({ cloudSyncBusy: false });
      state.pushToast(`Failed to save Slot ${slot}.`, 'crimson');
      return false;
    }
  },

  loadFromCloudSlot: async (slot) => {
    set({ cloudSyncBusy: true });
    try {
      const raw = (await loadSlotApi(slot)) as PersistedSaveData | null;
      if (!raw || !raw.db || !Array.isArray(raw.db.islands)) {
        set({ cloudSyncBusy: false });
        get().pushToast(`Slot ${slot} is empty.`, 'crimson');
        return false;
      }

      const ok = applyLoadedVoyage(raw, 'load_cloud', { cloudSyncBusy: false });
      if (!ok) {
        set({ cloudSyncBusy: false });
        return false;
      }
      soundFx.playVictory();
      get().pushToast(`Loaded Slot ${slot} voyage!`, 'gold');
      return true;
    } catch {
      set({ cloudSyncBusy: false });
      get().pushToast(`Could not load Slot ${slot}.`, 'crimson');
      return false;
    }
  },

  deleteCloudSlot: async (slot) => {
    set({ cloudSyncBusy: true });
    await deleteSlotApi(slot);
    set((s) => ({
      cloudSyncBusy: false,
      cloudSaveSlots: s.cloudSaveSlots.map((item) =>
        item.slot === slot
          ? {
              slot,
              label: `Log Pose Slot ${slot}`,
              islandName: 'Empty Slot',
              activeArcTitle: 'Not Started',
              bounty: 0,
              gold: 0,
              updatedAt: null,
              hasData: false,
            }
          : item,
      ),
    }));
    get().pushToast(`Cleared Slot ${slot}.`, 'navy');
  },

  hydrateCampaignOverrides: async () => {
    const res = await fetchCampaignOverridesApi();
    const state = get();
    const ov = res.overrides;
    const hasAny = Object.values(ov).some((bucket) => Object.keys(bucket).length > 0);
    if (!hasAny) {
      set({ cloudBackendKind: res.backend });
      return;
    }

    const nextIslands = state.db.islands.map((isl) =>
      ov.islands[isl.id] ? { ...isl, ...(ov.islands[isl.id] as Partial<IslandData>) } : isl,
    );
    const storyDb = state.db.story;
    const nextStoryDb = storyDb
      ? {
          ...storyDb,
          arcs: storyDb.arcs.map((a) => (ov.arcs[a.id] ? { ...a, ...ov.arcs[a.id] } : a)),
          beats: storyDb.beats.map((b) => (ov.beats[b.id] ? { ...b, ...ov.beats[b.id] } : b)),
          poneglyphClues: storyDb.poneglyphClues.map((p) =>
            ov.poneglyphs[p.id] ? { ...p, ...ov.poneglyphs[p.id] } : p,
          ),
          rivalCrews: storyDb.rivalCrews.map((r) =>
            ov.rivals[r.id] ? { ...r, ...ov.rivals[r.id] } : r,
          ),
        }
      : undefined;

    set({
      cloudBackendKind: res.backend,
      db: {
        ...state.db,
        islands: nextIslands,
        story: nextStoryDb,
      },
    });
  },

  updateCampaignTableRecord: async (tableKey, recordId, patch) => {
    const state = get();
    const nextDb: GameDatabase = { ...state.db };

    if (tableKey === 'islands') {
      nextDb.islands = state.db.islands.map((isl) =>
        isl.id === recordId ? { ...isl, ...(patch as Partial<IslandData>) } : isl,
      );
    } else if (state.db.story) {
      const s = { ...state.db.story };
      if (tableKey === 'arcs') {
        s.arcs = s.arcs.map((a) => (a.id === recordId ? { ...a, ...patch } : a));
      } else if (tableKey === 'beats') {
        s.beats = s.beats.map((b) => (b.id === recordId ? { ...b, ...patch } : b));
      } else if (tableKey === 'poneglyphs') {
        s.poneglyphClues = s.poneglyphClues.map((p) => (p.id === recordId ? { ...p, ...patch } : p));
      } else if (tableKey === 'rivals') {
        s.rivalCrews = s.rivalCrews.map((r) => (r.id === recordId ? { ...r, ...patch } : r));
      }
      nextDb.story = s;
    }

    set({ db: nextDb });
    const persisted = await saveCampaignOverrideApi(tableKey, recordId, patch);
    soundFx.playGather();
    state.pushToast(
      persisted
        ? `Saved ${tableKey} record "${recordId}" to database.`
        : `Updated ${tableKey} record "${recordId}" locally.`,
      'teal',
    );
    return true;
  },

  resetCampaignTableOverrides: async () => {
    await resetCampaignOverridesApi();
    const fresh = createSeedDatabase();
    set((s) => ({
      db: {
        ...s.db,
        islands: fresh.islands,
        story: fresh.story,
      },
    }));
    get().pushToast('Reset campaign tables back to canonical Saga I seed data.', 'gold');
    return true;
  },

  openCrewTalk: (crewId) => {
    set({ activePanel: 'crew', activeTalkCrewId: crewId, crewAgentError: null });
  },

  issueCrewOrder: (crewId, orderType, zoneId) => {
    const state = get();
    const member = state.db.crew.find((c) => c.id === crewId && c.recruited);
    const autonomy = state.crewAutonomy[crewId];
    if (!member || !autonomy) return;
    const island =
      state.db.islands.find((i) => i.id === state.currentIslandId) ?? state.db.islands[0];
    const res = issueCaptainOrder({
      member,
      autonomy,
      island,
      orderType,
      zoneId,
    });
    const nextStealth = clamp0100(state.islandStealthCover + res.stealthDelta);
    set({
      crewAutonomy: { ...state.crewAutonomy, [crewId]: res.nextAutonomy },
      islandStealthCover: nextStealth,
      stealthAlertLevel: getStealthAlertLevel(nextStealth),
    });
    soundFx.playGather();
    const orderCategory: CrewAiFeedCategory =
      orderType === 'steal-loot'
        ? 'loot-theft'
        : orderType === 'personal-quest'
          ? 'personal-quest'
          : 'captain-order';
    if (orderType !== 'follow') {
      get().pushCrewAiFeedEntry({
        crewId: member.id,
        crewName: member.name,
        category: orderCategory,
        source: 'captain',
        headline: `${member.name} · ${CREW_ORDER_LABELS[orderType]}`,
        detail: res.nextAutonomy.currentObjective,
        zoneName: res.nextAutonomy.targetZoneName ?? undefined,
        islandName: island.name,
        stealthDelta: res.stealthDelta !== 0 ? res.stealthDelta : undefined,
      });
    }
    state.pushToast(res.toastText, res.stealthDelta < 0 ? 'crimson' : 'teal', 'crew-ai');
  },

  recallCrewMember: (crewId) => {
    get().issueCrewOrder(crewId, 'follow');
  },

  triggerAutonomousBreakoffCheck: (crewId, forceRoll01) => {
    const state = get();
    const member = state.db.crew.find((c) => c.id === crewId && c.recruited);
    const autonomy = state.crewAutonomy[crewId];
    if (!member || !autonomy || member.role === 'captain') return false;
    const island =
      state.db.islands.find((i) => i.id === state.currentIslandId) ?? state.db.islands[0];
    const currentZone = getIslandZoneAt(island, simWorld.playerPos.x, simWorld.playerPos.z);
    const res = evaluateAutonomousBreakoff({
      member,
      autonomy,
      island,
      currentZone,
      stealthCover: state.islandStealthCover,
      roll01: forceRoll01 ?? Math.random(),
    });
    const nextStealth = clamp0100(state.islandStealthCover + res.stealthDelta);
    set({
      crewAutonomy: { ...state.crewAutonomy, [crewId]: res.nextAutonomy },
      islandStealthCover: nextStealth,
      stealthAlertLevel: getStealthAlertLevel(nextStealth),
    });
    if (res.brokeOff) {
      soundFx.playCannon();
      const isLoot = res.nextAutonomy.orderType === 'steal-loot';
      get().pushCrewAiFeedEntry({
        crewId: member.id,
        crewName: member.name,
        category: isLoot ? 'loot-theft' : 'personal-quest',
        source: 'autonomy',
        headline: isLoot
          ? `${member.name} broke off to steal loot`
          : `${member.name} broke off on personal quest`,
        detail: res.reason,
        zoneName: res.nextAutonomy.targetZoneName ?? undefined,
        islandName: island.name,
        stealthDelta: res.stealthDelta !== 0 ? res.stealthDelta : undefined,
        triggerCategory: isLoot ? 'greed' : 'personal-quest',
      });
      state.pushToast(res.reason, res.stealthDelta < 0 ? 'crimson' : 'gold', 'crew-ai');
    } else if (forceRoll01 !== undefined) {
      state.pushToast(`${member.name} resisted temptation and stayed with the crew.`, 'teal', 'crew-ai');
    }
    return res.brokeOff;
  },

  stepCrewAutonomySim: (dt) => {
    const state = get();
    if (state.phase !== 'playing' || state.isSailing || state.openWorldFight) return;
    const island =
      state.db.islands.find((i) => i.id === state.currentIslandId) ?? state.db.islands[0];
    if (!island) return;

    const compPositions: Record<string, { x: number; z: number }> = {};
    for (const [cid, c] of Object.entries(simWorld.companions)) {
      compPositions[cid] = { x: c.x, z: c.z };
    }

    const res = stepAutonomousCrewMissions({
      autonomyMap: state.crewAutonomy,
      crew: state.db.crew,
      island,
      dt,
      playerPos: { x: simWorld.playerPos.x, z: simWorld.playerPos.z },
      companionPositions: compPositions,
    });

    // Also refresh breakoffDesire dynamically for recruited crew on this island/zone
    const currentZone = getIslandZoneAt(island, simWorld.playerPos.x, simWorld.playerPos.z);
    let changed = res.events.length > 0 || res.goldDelta !== 0 || res.xpDelta !== 0;
    const finalMap: Record<string, CrewAutonomyState> = { ...res.nextMap };
    for (const m of state.db.crew) {
      if (!m.recruited || m.role === 'captain') continue;
      const cur = finalMap[m.id];
      if (!cur) continue;
      const woundResolved = Boolean(state.story.recruitmentStates[m.id]?.woundResolved);
      const nextBackstory = cur.backstoryResolved || woundResolved;
      const nextDesire = computeBreakoffDesire({
        member: m,
        autonomy: { ...cur, backstoryResolved: nextBackstory },
        island,
        currentZone,
      });
      if (
        cur.missionProgress !== state.crewAutonomy[m.id]?.missionProgress ||
        cur.assignment !== state.crewAutonomy[m.id]?.assignment ||
        nextDesire !== cur.breakoffDesire ||
        nextBackstory !== cur.backstoryResolved
      ) {
        changed = true;
        finalMap[m.id] = {
          ...cur,
          backstoryResolved: nextBackstory,
          breakoffDesire: nextDesire,
        };
      }
    }

    if (!changed) return;

    const nextCrew =
      res.xpDelta > 0 || Object.keys(res.loyaltyDeltas).length > 0
        ? state.db.crew.map((c) => {
            if (!c.recruited) return c;
            const lDelta = res.loyaltyDeltas[c.id] ?? 0;
            return {
              ...c,
              xp: c.xp + (res.loyaltyDeltas[c.id] ? res.xpDelta : 0),
              loyalty: clamp0100(c.loyalty + lDelta),
            };
          })
        : state.db.crew;

    // Sync any backstory resolution back into story.recruitmentStates
    let nextStory = state.story;
    for (const ev of res.events) {
      if (ev.resolvedBackstory && nextStory.recruitmentStates[ev.crewId]) {
        nextStory = {
          ...nextStory,
          recruitmentStates: {
            ...nextStory.recruitmentStates,
            [ev.crewId]: {
              ...nextStory.recruitmentStates[ev.crewId],
              woundResolved: true,
            },
          },
        };
      }
    }

    const nextStealth = clamp0100(state.islandStealthCover + res.stealthDelta);
    set({
      crewAutonomy: finalMap,
      db: nextCrew === state.db.crew ? state.db : { ...state.db, crew: nextCrew },
      story: nextStory,
      gold: state.gold + res.goldDelta,
      islandStealthCover: nextStealth,
      stealthAlertLevel: getStealthAlertLevel(nextStealth),
    });

    for (const ev of res.events) {
      if (ev.kind === 'mission-finished') {
        soundFx.playGather();
        const cat: CrewAiFeedCategory =
          ev.orderType === 'steal-loot'
            ? 'loot-theft'
            : ev.resolvedBackstory || ev.orderType === 'personal-quest'
              ? 'quest-complete'
              : 'captain-order';
        get().pushCrewAiFeedEntry({
          crewId: ev.crewId,
          crewName: ev.crewName,
          category: cat,
          source: 'autonomy',
          headline:
            ev.orderType === 'steal-loot'
              ? `${ev.crewName} returned from heist (+${ev.goldEarned}G)`
              : ev.headline,
          detail: ev.detail,
          zoneName: ev.zoneName ?? undefined,
          islandName: island.name,
          goldDelta: ev.goldEarned || undefined,
          stealthDelta: res.stealthDelta !== 0 ? res.stealthDelta : undefined,
        });
        state.pushToast(`${ev.headline}: ${ev.detail}`, ev.resolvedBackstory ? 'gold' : 'teal', 'crew-ai');
      } else if (ev.kind === 'rejoined') {
        get().pushCrewAiFeedEntry({
          crewId: ev.crewId,
          crewName: ev.crewName,
          category: 'rejoined',
          source: 'autonomy',
          headline: `${ev.crewName} rejoined the crew`,
          detail: ev.detail,
          islandName: island.name,
        });
        state.pushToast(`${ev.crewName} rejoined the crew!`, 'teal', 'crew-ai');
      }
    }
  },

  evaluateCrewWithGemini: async (crewId) => {
    const state = get();
    const member = state.db.crew.find((c) => c.id === crewId && c.recruited);
    const autonomy = state.crewAutonomy[crewId];
    if (!member || !autonomy) return false;
    const island =
      state.db.islands.find((i) => i.id === state.currentIslandId) ?? state.db.islands[0];
    const activeArc = state.db.story?.arcs.find((a) => a.id === state.story.activeArcId);

    set({ crewAgentBusyId: crewId, crewAgentError: null });
    try {
      const resp = await fetch('/api/crew-agent/evaluate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          crewMember: {
            id: member.id,
            name: member.name,
            epithet: member.epithet,
            role: member.role,
            bio: member.bio,
            loyalty: member.loyalty,
          },
          autonomy: {
            motiveTrait: autonomy.motiveTrait,
            temptationTag: autonomy.temptationTag,
            backstoryResolved: autonomy.backstoryResolved,
            breakoffDesire: autonomy.breakoffDesire,
            stealthDiscipline: autonomy.stealthDiscipline,
            currentObjective: autonomy.currentObjective,
            personalQuestTitle: autonomy.personalQuest.title,
            personalQuestGoal: autonomy.personalQuest.goal,
          },
          island: {
            id: island.id,
            name: island.name,
            seasonLabel: island.seasonProfile?.label ?? getIslandSeasonAt(island, 0, 0),
            factionControl: island.factionControl,
            zones: (island.zones ?? []).map((z) => ({
              id: z.id,
              name: z.name,
              season: z.season,
              stealthRisk: z.stealthRisk,
              temptationTags: z.temptationTags,
            })),
          },
          stealthCover: state.islandStealthCover,
          crewMainObjective: activeArc?.title ?? `Explore ${island.name}`,
        }),
      });
      const data = (await resp.json()) as {
        ok?: boolean;
        agent?: GeminiCrewEvaluationPayload;
        error?: string;
      };
      if (!resp.ok || !data.agent) {
        const msg = data.error || `Crew AI Agent request failed (HTTP ${resp.status}).`;
        set({ crewAgentBusyId: null, crewAgentError: msg });
        get().pushToast(msg, 'crimson');
        return false;
      }

      const latest = get();
      const curAut = latest.crewAutonomy[crewId] ?? autonomy;
      const applied = applyGeminiAgentUpdate(curAut, data.agent, island, latest.islandStealthCover);
      const nextStealth = clamp0100(latest.islandStealthCover + applied.stealthDelta);
      set({
        crewAgentBusyId: null,
        crewAgentError: null,
        crewAutonomy: { ...latest.crewAutonomy, [crewId]: applied.nextAutonomy },
        islandStealthCover: nextStealth,
        stealthAlertLevel: getStealthAlertLevel(nextStealth),
      });
      const evalInfo = applied.nextAutonomy.lastAiEvaluation;
      const isLootTrigger =
        applied.nextAutonomy.orderType === 'steal-loot' ||
        evalInfo?.splitTriggerCategory === 'greed';
      get().pushCrewAiFeedEntry({
        crewId: member.id,
        crewName: member.name,
        category: applied.brokeOff
          ? isLootTrigger
            ? 'loot-theft'
            : evalInfo?.splitTriggerCategory === 'personal-quest' ||
                applied.nextAutonomy.orderType === 'personal-quest'
              ? 'personal-quest'
              : 'ai-breakoff'
          : 'ai-scan',
        source: 'gemini-ai',
        headline: applied.brokeOff
          ? isLootTrigger
            ? `AI: ${member.name} broke off to steal loot`
            : `AI: ${member.name} broke off on personal quest`
          : `AI Scan: ${member.name} holds formation`,
        detail: evalInfo?.reasoning ?? applied.nextAutonomy.currentObjective,
        zoneName: applied.nextAutonomy.targetZoneName ?? undefined,
        islandName: island.name,
        stealthDelta: applied.stealthDelta !== 0 ? applied.stealthDelta : undefined,
        triggerCategory: evalInfo?.splitTriggerCategory,
      });

      if (applied.brokeOff) {
        soundFx.playCannon();
        get().pushToast(
          `AI Mind: ${member.name} broke off toward ${applied.nextAutonomy.targetZoneName}!`,
          applied.stealthDelta < 0 ? 'crimson' : 'gold',
          'crew-ai',
        );
      } else {
        soundFx.playGather();
        get().pushToast(
          `AI Mind updated ${member.name}'s objective & personal quest!`,
          'teal',
          'crew-ai',
        );
      }
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Network error calling Gemini Crew Agent.';
      set({ crewAgentBusyId: null, crewAgentError: msg });
      get().pushToast(msg, 'crimson');
      return false;
    }
  },

  evaluateFullCrewWithGemini: async () => {
    const state = get();
    const recruitedCompanions = state.db.crew.filter((c) => c.recruited && c.role !== 'captain');
    if (recruitedCompanions.length === 0) {
      state.pushToast('Recruit at least one companion before evaluating the crew roster.', 'navy');
      return false;
    }
    const island =
      state.db.islands.find((i) => i.id === state.currentIslandId) ?? state.db.islands[0];
    const activeArc = state.db.story?.arcs.find((a) => a.id === state.story.activeArcId);

    const membersPayload = recruitedCompanions
      .map((member) => {
        const aut = state.crewAutonomy[member.id];
        if (!aut) return null;
        return {
          crewMember: {
            id: member.id,
            name: member.name,
            epithet: member.epithet,
            role: member.role,
            bio: member.bio,
            loyalty: member.loyalty,
          },
          autonomy: {
            motiveTrait: aut.motiveTrait,
            temptationTag: aut.temptationTag,
            backstoryResolved: aut.backstoryResolved,
            breakoffDesire: aut.breakoffDesire,
            stealthDiscipline: aut.stealthDiscipline,
            currentObjective: aut.currentObjective,
            personalQuestTitle: aut.personalQuest.title,
            personalQuestGoal: aut.personalQuest.goal,
          },
          island: {
            id: island.id,
            name: island.name,
            seasonLabel: island.seasonProfile?.label ?? getIslandSeasonAt(island, 0, 0),
            factionControl: island.factionControl,
            zones: (island.zones ?? []).map((z) => ({
              id: z.id,
              name: z.name,
              season: z.season,
              stealthRisk: z.stealthRisk,
              temptationTags: z.temptationTags,
            })),
          },
          stealthCover: state.islandStealthCover,
          crewMainObjective: activeArc?.title ?? `Explore ${island.name}`,
        };
      })
      .filter((m): m is NonNullable<typeof m> => m !== null);

    set({ crewRosterAiBusy: true, crewAgentError: null });
    try {
      const resp = await fetch('/api/crew-agent/evaluate-roster', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ members: membersPayload }),
      });
      const data = (await resp.json()) as {
        ok?: boolean;
        evaluations?: Array<{ crewId: string } & GeminiCrewEvaluationPayload>;
        error?: string;
      };
      if (!resp.ok || !Array.isArray(data.evaluations)) {
        const msg = data.error || `Crew Roster AI evaluation failed (HTTP ${resp.status}).`;
        set({ crewRosterAiBusy: false, crewAgentError: msg });
        get().pushToast(msg, 'crimson');
        return false;
      }

      const latest = get();
      const nextAutonomyMap = { ...latest.crewAutonomy };
      let totalStealthDelta = 0;
      const splitNames: string[] = [];

      const feedQueue: Array<Omit<CrewAiFeedEntry, 'id' | 'timestamp'>> = [];

      for (const ev of data.evaluations) {
        const curAut = nextAutonomyMap[ev.crewId];
        if (!curAut) continue;
        const applied = applyGeminiAgentUpdate(
          curAut,
          ev,
          island,
          clamp0100(latest.islandStealthCover + totalStealthDelta),
        );
        nextAutonomyMap[ev.crewId] = applied.nextAutonomy;
        totalStealthDelta += applied.stealthDelta;
        const m = latest.db.crew.find((c) => c.id === ev.crewId);
        if (m) {
          if (applied.brokeOff) splitNames.push(m.name);
          const evalInfo = applied.nextAutonomy.lastAiEvaluation;
          const isLootTrigger =
            applied.nextAutonomy.orderType === 'steal-loot' ||
            evalInfo?.splitTriggerCategory === 'greed';
          feedQueue.push({
            crewId: m.id,
            crewName: m.name,
            category: applied.brokeOff
              ? isLootTrigger
                ? 'loot-theft'
                : evalInfo?.splitTriggerCategory === 'personal-quest' ||
                    applied.nextAutonomy.orderType === 'personal-quest'
                  ? 'personal-quest'
                  : 'ai-breakoff'
              : 'ai-scan',
            source: 'gemini-ai',
            headline: applied.brokeOff
              ? isLootTrigger
                ? `AI: ${m.name} broke off to steal loot`
                : `AI: ${m.name} broke off on personal quest`
              : `AI Scan: ${m.name} stays with crew`,
            detail: evalInfo?.reasoning ?? applied.nextAutonomy.currentObjective,
            zoneName: applied.nextAutonomy.targetZoneName ?? undefined,
            islandName: island.name,
            stealthDelta: applied.stealthDelta !== 0 ? applied.stealthDelta : undefined,
            triggerCategory: evalInfo?.splitTriggerCategory,
          });
        }
      }

      const nextStealth = clamp0100(latest.islandStealthCover + totalStealthDelta);
      set({
        crewRosterAiBusy: false,
        crewAgentError: null,
        crewAutonomy: nextAutonomyMap,
        islandStealthCover: nextStealth,
        stealthAlertLevel: getStealthAlertLevel(nextStealth),
      });

      for (const item of feedQueue) {
        get().pushCrewAiFeedEntry(item);
      }

      if (splitNames.length > 0) {
        soundFx.playCannon();
        get().pushToast(
          `AI Crew Evaluation: ${splitNames.join(', ')} broke off on autonomous missions!`,
          totalStealthDelta < 0 ? 'crimson' : 'gold',
          'crew-ai',
        );
      } else {
        soundFx.playGather();
        get().pushToast(
          `AI evaluated ${data.evaluations.length} crew members — formation holds steady.`,
          'teal',
          'crew-ai',
        );
      }
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Network error calling Gemini Roster Agent.';
      set({ crewRosterAiBusy: false, crewAgentError: msg });
      get().pushToast(msg, 'crimson');
      return false;
    }
  },

  startNavalBattle: (opts) => {
    const state = get();
    const targetIsland =
      state.db.islands.find((i) => i.id === (opts?.islandId ?? state.currentIslandId)) ??
      state.db.islands[0];
    const bonuses = computeCrewShipBonuses(state.db);

    // Choose open-ocean coordinates guaranteed clear of every island's coastline
    const openSeaOrigin = { x: -120, z: 75 };
    const shipCandidate = { x: simWorld.shipPos.x, z: simWorld.shipPos.z };
    const shipClearOfIslands = state.db.islands.every(
      (isl) =>
        Math.hypot(shipCandidate.x - isl.travelPosition.x, shipCandidate.z - isl.travelPosition.z) >
        isl.radius + 52,
    );
    const seaOrigin = shipClearOfIslands ? shipCandidate : openSeaOrigin;

    let createdNaval: NavalBattleState | null = null;
    const ok = transitionToMode('dedicated_naval', 'start_naval', ({ cleanupPatch }) => {
      const naval = createNavalBattleState({
        island: targetIsland,
        bounty: state.bounty,
        ship: {
          hull: state.ship.hull,
          maxHull: state.ship.maxHull,
          speed: state.ship.baseSpeed,
          cannonPower: state.ship.cannonPower,
          upgrades: state.ship.upgradesInstalled,
        },
        crewBonuses: {
          speedBonus: Math.round((state.ship.baseSpeed * bonuses.speedPct) / 100),
          hullBonus: bonuses.extraHull,
          cannonBonus: bonuses.cannonBonus,
          healBonus: bonuses.healPct,
          yieldBonus: bonuses.yieldPct,
          moraleBonus: bonuses.moralePct,
        },
        seaOrigin,
        encounterKind: opts?.encounterKind,
        forcedFleetSize: opts?.forcedFleetSize,
      });
      createdNaval = naval;
      simWorld.playerMode = 'sail';
      set({
        ...cleanupPatch,
        phase: 'naval',
        pausedFromPhase: null,
        activePanel: null,
        activeStoryBeatModalId: null,
        openWorldFight: null,
        combat: null,
        escapeState: null,
        navalBattle: naval,
        openSeaNaval: { ...state.openSeaNaval, inCombat: false },
        isSailing: true,
        hudMode: 'sail',
      });
    });
    if (!ok || !createdNaval) return;

    const naval = createdNaval as NavalBattleState;
    soundFx.playAlarmBell();
    state.pushToast(
      `All hands to cannons! ${naval.enemyShips.length} hostile ${naval.enemyShips.length === 1 ? 'warship' : 'warships'} spotted off ${targetIsland.name}!`,
      'crimson',
    );
  },

  selectNavalTarget: (shipId) => {
    const state = get();
    if (!state.navalBattle) return;
    set({
      navalBattle: { ...state.navalBattle, selectedEnemyShipId: shipId },
    });
  },

  fireNavalBroadside: (kind) => {
    const state = get();
    if (!state.navalBattle || state.navalBattle.outcome !== 'ongoing') return;
    const prevSunk = state.navalBattle.summary.shipsSunk;
    const next = firePlayerBroadside(state.navalBattle, kind);
    if (next !== state.navalBattle) {
      soundFx.playCannon();
      if (next.summary.shipsSunk > prevSunk) {
        soundFx.playVictory();
      }
      set({ navalBattle: next });
    }
  },

  repairNavalHull: () => {
    const state = get();
    if (!state.navalBattle || state.navalBattle.outcome !== 'ongoing') return;
    const next = usePlayerHullRepair(state.navalBattle);
    if (next !== state.navalBattle) {
      soundFx.playGather();
      set({ navalBattle: next });
    }
  },

  stepNavalBattle: (dt, throttle, turn) => {
    const state = get();
    if (!state.navalBattle || state.navalBattle.outcome !== 'ongoing') return;
    const prevHull = state.navalBattle.playerShip.hull;
    const next = stepNavalBattleSim(state.navalBattle, { throttle, turn }, dt);
    if (next.playerShip.hull < prevHull) {
      soundFx.playCannon();
    }
    set({ navalBattle: next });
  },

  boardEnemyShip: (shipId) => {
    const state = get();
    const naval = state.navalBattle;
    if (!naval || naval.outcome !== 'ongoing') return;
    const targetId = shipId ?? naval.selectedEnemyShipId;
    const check = canBoardEnemyShip(naval, targetId);
    if (!check.allowed) {
      state.pushToast(check.reason, 'navy');
      return;
    }
    const targetShip =
      naval.enemyShips.find((s) => s.id === targetId && s.status === 'active') ??
      naval.enemyShips.find((s) => s.status === 'active');
    if (!targetShip) return;

    const party = state.db.crew.filter((c) => c.recruited);
    const deckCenter = {
      x: naval.seaOrigin.x,
      y: 1.45,
      z: naval.seaOrigin.z,
    };

    // Ship-deck cargo crates & cannon carriages provide tactical cover right on the wooden decks!
    const deckCover: CombatCoverPoint[] = [
      { x: deckCenter.x - 3.6, y: 1.45, z: deckCenter.z + 2.6, radius: 1.3, label: 'Ammo Crates' },
      { x: deckCenter.x + 3.6, y: 1.45, z: deckCenter.z - 2.6, radius: 1.3, label: 'Warship Mast' },
      { x: deckCenter.x, y: 1.45, z: deckCenter.z - 2.2, radius: 1.2, label: 'Deck Cannon' },
    ];

    const syntheticEncounter: EncounterData = {
      id: `enc-board-${targetShip.id}`,
      name: `Board ${targetShip.name}`,
      islandId: naval.islandId,
      description: `Person-to-person ship boarding battle aboard ${targetShip.name}.`,
      enemyIds: targetShip.crewEnemyIds,
      victoryReputationGain: 8,
      bountyReward: Math.round(targetShip.bountyReward * 0.4),
    };

    const carryover = computeBoardingCarryover(targetShip, naval.playerShip.boardingStrengthBonus);
    const remainingFleetShips = naval.enemyShips.filter((s) => s.status === 'active').length;

    const fight = createBoardingOpenWorldFight({
      encounter: syntheticEncounter,
      party,
      activeCrewId: state.activeCrewId,
      enemiesDb: state.db.enemies,
      classKitsDb: state.db.classKits,
      deckCenter,
      boardingShipName: targetShip.name,
      boardingEnemyShipId: targetShip.id,
      boardingMeta: {
        enemyShipName: targetShip.name,
        enemyShipClass: targetShip.shipClass,
        enemyFaction: targetShip.faction,
        barrageHits: carryover.barrageHits,
        barrageDamageRatio: carryover.barrageDamageRatio,
        enemyHpPenaltyPct: carryover.enemyHpPenaltyPct,
        partyInitiativeBonus: carryover.partyInitiativeBonus,
        inflictOpeningBurn: carryover.inflictOpeningBurn,
        remainingFleetShips,
      },
    });
    const spawn = clampPointToShipDeck(deckCenter.x, deckCenter.z + 4.2, deckCenter);
    simWorld.playerPos.x = spawn.x;
    simWorld.playerPos.y = spawn.y;
    simWorld.playerPos.z = spawn.z;
    simWorld.playerMode = 'walk';

    const ok = transitionToMode('boarding', 'board_dedicated_naval', ({ cleanupPatch }) => {
      set({
        ...cleanupPatch,
        phase: 'playing',
        combat: null,
        navalBattle: { ...naval, activeBoardingShipId: targetShip.id },
        openWorldFight: fight,
        escapeState: null,
        isSailing: false,
        hudMode: 'walk',
        openSeaNaval: { ...state.openSeaNaval, inCombat: false },
      });
    });
    if (!ok) return;
    soundFx.playSlash();
    state.pushToast(
      carryover.enemyHpPenaltyPct > 0
        ? `Grappling hooks latched onto ${targetShip.name}! Cannon barrage softened defenders (-${carryover.enemyHpPenaltyPct}% HP)!`
        : `Grappling hooks latched! Boarding ${targetShip.name} for deck-to-deck combat!`,
      'gold',
    );
  },

  finishNavalBattleAndReturn: () => {
    const state = get();
    const naval = state.navalBattle;
    if (!naval) {
      transitionToMode(state.isSailing ? 'sailing' : 'exploration', 'naval_end', ({ cleanupPatch }) => {
        set({ ...cleanupPatch, phase: 'playing', navalBattle: null, combat: null });
      });
      return;
    }

    const nextInv = { ...state.inventory };
    for (const l of naval.summary.loot) {
      nextInv[l.itemId] = (nextInv[l.itemId] ?? 0) + l.qty;
    }

    const syncedHull = Math.max(
      Math.round(state.ship.maxHull * 0.25),
      Math.min(state.ship.maxHull, naval.playerShip.hull),
    );

    const ok = transitionToMode('sailing', 'naval_end', ({ cleanupPatch }) => {
      // Push open-world Navy patrol safely away so it does not immediately re-trigger
      simWorld.patrolPos.x = 125;
      simWorld.patrolPos.z = -115;
      simWorld.patrolChasing = false;
      simWorld.playerMode = 'sail';

      set({
        ...cleanupPatch,
        phase: 'playing',
        navalBattle: null,
        combat: null,
        isSailing: true,
        hudMode: 'sail',
        gold: state.gold + naval.summary.goldEarned,
        bounty: state.bounty + naval.summary.bountyEarned,
        inventory: nextInv,
        ship: { ...state.ship, hull: syncedHull },
        lastOutcome:
          naval.outcome === 'victory'
            ? 'victory'
            : naval.outcome === 'defeat'
              ? 'defeat'
              : state.lastOutcome,
      });
    });
    if (!ok) return;

    if (naval.outcome === 'victory') {
      soundFx.playVictory();
      state.pushToast(
        `Naval Victory! +${naval.summary.goldEarned}G, +${naval.summary.bountyEarned.toLocaleString()} Bounty!`,
        'gold',
      );
    } else if (naval.outcome === 'defeat') {
      state.pushToast(
        'Dawnbreaker limped clear of the blockade. Repair and upgrade your ship at harbor!',
        'crimson',
      );
    } else {
      state.pushToast('Disengaged from enemy fleet and resumed open-sea sailing.', 'navy');
    }
  },

  // ======================== BLACK FLAG SEAMLESS OPEN-SEA ACTIONS ========================

  stepOpenSeaSailGear: (direction) => {
    const state = get();
    const inCombatOrStorm = state.openSeaNaval.inCombat || state.weather === 'squall';
    const nextGear = stepSailGear(simWorld.shipHydro.sailGear, direction, inCombatOrStorm);
    simWorld.shipHydro.sailGear = nextGear;
    simWorld.sailOpen = nextGear !== 'stopped';
    set({ hudSailGear: nextGear });
  },

  setOpenSeaSailGear: (gear) => {
    const state = get();
    const inCombatOrStorm = state.openSeaNaval.inCombat || state.weather === 'squall';
    const nextGear = gear === 'travel' && inCombatOrStorm ? 'full' : gear;
    simWorld.shipHydro.sailGear = nextGear;
    simWorld.sailOpen = nextGear !== 'stopped';
    set({ hudSailGear: nextGear });
  },

  setOpenSeaAiming: (aiming) => {
    if (get().openSeaNaval.isAiming === aiming) return;
    set((s) => ({ openSeaNaval: { ...s.openSeaNaval, isAiming: aiming } }));
  },

  setOpenSeaBracing: (bracing) => {
    if (get().openSeaNaval.isBracing === bracing) return;
    set((s) => ({ openSeaNaval: { ...s.openSeaNaval, isBracing: bracing } }));
  },

  toggleOpenSeaMortarAim: () => {
    set((s) => {
      const nextMortar = !s.openSeaNaval.mortarAimActive;
      return {
        openSeaNaval: {
          ...s.openSeaNaval,
          mortarAimActive: nextMortar,
          manualWeaponLock: nextMortar ? true : s.openSeaNaval.manualWeaponLock,
          spyglassActive: false,
        },
      };
    });
  },

  setOpenSeaMortarOffset: (x, z) => {
    set((s) => ({
      openSeaNaval: {
        ...s.openSeaNaval,
        mortarTargetOffset: { x, z },
      },
    }));
  },

  toggleOpenSeaSpyglass: () => {
    set((s) => ({
      openSeaNaval: {
        ...s.openSeaNaval,
        spyglassActive: !s.openSeaNaval.spyglassActive,
        mortarAimActive: false,
      },
    }));
  },

  setOpenSeaSpyglassTarget: (vesselId) => {
    const state = get();
    if (state.openSeaNaval.spyglassInspectedVesselId === vesselId) return;
    const nextVessels = vesselId
      ? state.openSeaNaval.vessels.map((v) =>
          v.id === vesselId ? { ...v, spyglassScanned: true } : v,
        )
      : state.openSeaNaval.vessels;
    set((s) => ({
      openSeaNaval: {
        ...s.openSeaNaval,
        spyglassInspectedVesselId: vesselId,
        vessels: nextVessels,
      },
    }));
  },

  toggleOpenSeaBowDoubleShot: () => {
    set((s) => ({
      openSeaNaval: {
        ...s.openSeaNaval,
        useDoubleShotBow: !s.openSeaNaval.useDoubleShotBow,
      },
    }));
  },

  setOpenSeaActiveSector: (sector, releaseManualLock = false) => {
    const cur = get().openSeaNaval;
    if (cur.activeSector === sector && (!releaseManualLock || !cur.manualWeaponLock)) return;
    set((s) => ({
      openSeaNaval: {
        ...s.openSeaNaval,
        activeSector: sector,
        manualWeaponLock: releaseManualLock ? false : s.openSeaNaval.manualWeaponLock,
      },
    }));
  },

  cycleOpenSeaWeaponOption: () => {
    const state = get();
    if (state.phase !== 'playing' || !state.isSailing) return;
    const currentOpt = getActiveNavalFiringOption(state.openSeaNaval);
    const nextOpt = cycleNavalFiringOption(currentOpt);
    const nextState = applyNavalFiringOption(state.openSeaNaval, nextOpt);
    soundFx.playJump();
    set({ openSeaNaval: nextState });
  },

  assignOpenSeaHelmsman: (crewId) => {
    const state = get();
    const member = crewId ? state.db.crew.find((c) => c.id === crewId && c.recruited) : null;
    set((s) => ({
      openSeaNaval: {
        ...s.openSeaNaval,
        assignedHelmsmanId: member?.id ?? null,
      },
    }));
    if (member) {
      state.pushToast(`${member.name} took the Helmsman wheel (+32% rudder agility & tighter pivots)!`, 'teal');
    }
  },

  setOpenSeaCurrentTelemetry: (currentName, bonusKnots) => {
    const cur = get().openSeaNaval;
    if (cur.activeCurrentName === currentName && cur.activeCurrentBonusKnots === bonusKnots) return;
    set((s) => ({
      openSeaNaval: {
        ...s.openSeaNaval,
        activeCurrentName: currentName,
        activeCurrentBonusKnots: bonusKnots,
      },
    }));
  },

  selectOpenSeaVessel: (vesselId) => {
    set((s) => ({ openSeaNaval: { ...s.openSeaNaval, selectedVesselId: vesselId } }));
  },

  fireOpenSeaWeapon: (explicitWeapon) => {
    const state = get();
    if (state.phase !== 'playing' || !state.isSailing) return;
    const bonuses = computeCrewShipBonuses(state.db);
    const profile = computeShipyardNavalProfile({
      installedUpgrades: state.ship.upgradesInstalled,
      crewBonuses: bonuses,
    });
    const crewAssists = computeCrewNavalAssists(
      state.db.crew,
      state.openSeaNaval.assignedHelmsmanId,
    );
    const res = firePlayerDirectionalWeapon({
      state: state.openSeaNaval,
      playerBody: simWorld.shipHydro,
      profile,
      crewAssists,
      explicitWeapon,
    });
    if (res.firedKind) {
      soundFx.playCannon();
      simWorld.cameraShake = res.firedKind === 'heavy-shot' || res.firedKind === 'mortar' ? 0.55 : 0.28;
    }
    if (res.state !== state.openSeaNaval) {
      set({ openSeaNaval: res.state });
    }
  },

  stepOpenSeaNaval: (dt, weatherFactor) => {
    const state = get();
    if (state.phase !== 'playing') return;
    const bonuses = computeCrewShipBonuses(state.db);
    const profile = computeShipyardNavalProfile({
      installedUpgrades: state.ship.upgradesInstalled,
      crewBonuses: bonuses,
    });
    const crewAssists = computeCrewNavalAssists(
      state.db.crew,
      state.openSeaNaval.assignedHelmsmanId,
    );
    const stepRes = stepOpenSeaNavalSimulation({
      state: state.openSeaNaval,
      playerBody: simWorld.shipHydro,
      profile,
      crewAssists,
      wave: {
        elapsedSec: simWorld.elapsedTime,
        waveFreqRad: 1.15 * Math.sqrt(weatherFactor),
        waveAmplitude: 0.48 * weatherFactor,
        waveDirectionRad: 0.65,
      },
      islands: [...state.db.islands, ...TINY_INTERMEDIATE_ISLETS],
      dt,
    });

    let nextShipHull = state.ship.hull;
    if (stepRes.playerDamageTaken > 0) {
      nextShipHull = Math.max(12, state.ship.hull - stepRes.playerDamageTaken);
      soundFx.playCannon();
      simWorld.cameraShake = stepRes.bracedMitigatedPct > 0 ? 0.25 : 0.62;
    }

    let nextGold = state.gold;
    let nextInv = state.inventory;
    if (stepRes.pickedUpSalvage.length > 0) {
      nextInv = { ...state.inventory };
      for (const crate of stepRes.pickedUpSalvage) {
        nextGold += crate.gold;
        for (const m of crate.materials) {
          nextInv[m.itemId] = (nextInv[m.itemId] ?? 0) + m.qty;
        }
      }
      soundFx.playGather();
    }

    if (Math.abs(stepRes.playerPushX) > 0.001 || Math.abs(stepRes.playerPushZ) > 0.001) {
      const pushedX = Math.max(
        SUNCREST_WORLD_BOUNDS.minX,
        Math.min(SUNCREST_WORLD_BOUNDS.maxX, simWorld.shipHydro.x + stepRes.playerPushX),
      );
      const pushedZ = Math.max(
        SUNCREST_WORLD_BOUNDS.minZ,
        Math.min(SUNCREST_WORLD_BOUNDS.maxZ, simWorld.shipHydro.z + stepRes.playerPushZ),
      );
      const terrainAtPush = getWorldTerrainHeight(
        [...state.db.islands, ...TINY_INTERMEDIATE_ISLETS],
        pushedX,
        pushedZ,
      ).height;
      if (terrainAtPush < 0.25) {
        simWorld.shipHydro.x = pushedX;
        simWorld.shipHydro.z = pushedZ;
        simWorld.shipPos.x = pushedX;
        simWorld.shipPos.z = pushedZ;
        simWorld.playerPos.x = pushedX;
        simWorld.playerPos.z = pushedZ;
      }
      simWorld.shipHydro.surgeSpeed *= stepRes.playerSpeedFactor;
      simWorld.shipHydro.rollVel = Math.max(
        -1.8,
        Math.min(1.8, simWorld.shipHydro.rollVel + stepRes.playerRollImpulse * 4.2),
      );
    }

    if (stepRes.rammedVesselName) {
      soundFx.playSlash();
      soundFx.playCannon();
      simWorld.cameraShake = stepRes.wasBroadsideRam ? 0.85 : 0.72;
      if (stepRes.wasBroadsideRam) {
        state.pushToast(`BROADSIDE T-BONE RAM (+55% flank breach) on ${stepRes.rammedVesselName}!`, 'gold');
      }
    } else if (stepRes.clashedVesselName) {
      soundFx.playSlash();
      simWorld.cameraShake = Math.max(simWorld.cameraShake, 0.48);
    }

    // Auto-step down from Travel-Sail when entering combat or squall
    if (
      simWorld.shipHydro.sailGear === 'travel' &&
      (stepRes.state.inCombat || state.weather === 'squall')
    ) {
      simWorld.shipHydro.sailGear = 'full';
    }

    set({
      openSeaNaval: stepRes.state,
      gold: nextGold,
      inventory: nextInv,
      ship: nextShipHull !== state.ship.hull ? { ...state.ship, hull: nextShipHull } : state.ship,
      hudSailGear: simWorld.shipHydro.sailGear,
    });
  },

  spawnNearbyOpenSeaSquadron: (opts) => {
    const state = get();
    // F3 & F8: Never spawn open-sea squadron while dedicated naval, escape, or non-boarding combat is active
    if (
      state.navalBattle != null ||
      state.escapeState != null ||
      (state.combat != null && state.combat.arenaKind !== 'ship-deck')
    ) {
      state.pushToast(
        'Finish the active battle or island escape before engaging an open-sea squadron.',
        'navy',
        'naval',
      );
      return;
    }

    let spawnedCount = 0;
    const ok = transitionToMode('open_sea_naval', 'start_open_sea_naval', ({ cleanupPatch }) => {
      // Place Dawnbreaker at open sea if currently on foot on an island
      if (!state.isSailing) {
        simWorld.shipHydro.x = simWorld.shipPos.x;
        simWorld.shipHydro.z = simWorld.shipPos.z;
        simWorld.shipHydro.yaw = simWorld.shipYaw;
        simWorld.shipHydro.sailGear = 'half';
        simWorld.sailOpen = true;
      }
      simWorld.playerMode = 'sail';

      // If Dawnbreaker is moored right beside an island pier, launch cleanly into open sea water first
      let px = simWorld.shipHydro.x;
      let pz = simWorld.shipHydro.z;
      let pyaw = simWorld.shipHydro.yaw;
      const allCollidableIslands = [...state.db.islands, ...TINY_INTERMEDIATE_ISLETS];
      const nearAnyIsland = allCollidableIslands.some(
        (isl) => Math.hypot(px - isl.travelPosition.x, pz - isl.travelPosition.z) < isl.radius + 26,
      );
      if (nearAnyIsland) {
        px = 148;
        pz = 92;
        pyaw = 0.85; // Facing open Suncrest Sea lane (NE-E)
        simWorld.shipPos.x = px;
        simWorld.shipPos.y = 0.3;
        simWorld.shipPos.z = pz;
        simWorld.playerPos.x = px;
        simWorld.playerPos.y = 1.8;
        simWorld.playerPos.z = pz;
        simWorld.shipYaw = pyaw;
        simWorld.shipHydro.x = px;
        simWorld.shipHydro.z = pz;
        simWorld.shipHydro.yaw = pyaw;
        simWorld.shipHydro.sailGear = 'half';
      }
      // Swing sailing camera behind Dawnbreaker's stern looking forward over the bow at the approaching fleet
      simWorld.cameraYaw = Math.atan2(Math.sin(pyaw + Math.PI), Math.cos(pyaw + Math.PI));
      const fwdX = Math.sin(pyaw);
      const fwdZ = Math.cos(pyaw);
      const rightX = -fwdZ;
      const rightZ = fwdX;

      const kind = opts?.kind ?? 'patrol';
      const rawSpawned =
        kind === 'legendary'
          ? [
              createOpenSeaEnemyVessel({
                shipClass: 'legendary',
                x: px + fwdX * 48,
                z: pz + fwdZ * 48,
                yaw: pyaw + Math.PI,
                faction: 'legendary',
                name: 'HMS Stormcrown Sovereign',
              }),
            ]
          : kind === 'convoy'
            ? [
                createOpenSeaEnemyVessel({
                  shipClass: 'frigate',
                  x: px + fwdX * 36 + rightX * 14,
                  z: pz + fwdZ * 36 + rightZ * 14,
                  yaw: pyaw + Math.PI * 0.5,
                }),
                createOpenSeaEnemyVessel({
                  shipClass: 'brig',
                  x: px + fwdX * 42 - rightX * 16,
                  z: pz + fwdZ * 42 - rightZ * 16,
                  yaw: pyaw - Math.PI * 0.5,
                }),
              ]
            : [
                createOpenSeaEnemyVessel({
                  shipClass: 'schooner',
                  x: px + fwdX * 32 + rightX * 11,
                  z: pz + fwdZ * 32 + rightZ * 11,
                  yaw: pyaw + Math.PI * 0.65,
                }),
                createOpenSeaEnemyVessel({
                  shipClass: 'brig',
                  x: px + fwdX * 40 - rightX * 13,
                  z: pz + fwdZ * 40 - rightZ * 13,
                  yaw: pyaw - Math.PI * 0.65,
                }),
              ];
      const spawned = opts?.maxShips ? rawSpawned.slice(0, Math.max(1, opts.maxShips)) : rawSpawned;
      spawnedCount = spawned.length;

      set({
        ...cleanupPatch,
        phase: 'playing',
        isSailing: true,
        hudMode: 'sail',
        activePanel: null,
        activeStoryBeatModalId: null,
        openWorldFight: null,
        combat: null,
        navalBattle: null,
        escapeState: null,
        hudSailGear: simWorld.shipHydro.sailGear,
        openSeaNaval: {
          ...state.openSeaNaval,
          inCombat: true,
          activeSector: 'bow',
          selectedVesselId: spawned[0]?.id ?? state.openSeaNaval.selectedVesselId,
          vessels: [...state.openSeaNaval.vessels, ...spawned],
          log: [
            ...state.openSeaNaval.log,
            {
              id: `oslog-sp-${Date.now()}`,
              text: `All hands! ${spawned.map((s) => s.name).join(' & ')} closed in on the open Suncrest Sea!`,
              tone: 'warning' as const,
            },
          ].slice(-12),
        },
      });
    });
    if (!ok) return;

    soundFx.playAlarmBell();
    state.pushToast(
      `Open-Sea Squadron Engaged! ${spawnedCount} hostile vessel${spawnedCount > 1 ? 's' : ''} off the bow!`,
      'crimson',
      'naval',
    );
  },

  boardOpenSeaVessel: (vesselId) => {
    const state = get();
    const bonuses = computeCrewShipBonuses(state.db);
    const profile = computeShipyardNavalProfile({
      installedUpgrades: state.ship.upgradesInstalled,
      crewBonuses: bonuses,
    });
    const target =
      state.openSeaNaval.vessels.find(
        (v) => v.id === (vesselId ?? state.openSeaNaval.selectedVesselId) && v.status === 'disabled',
      ) ??
      state.openSeaNaval.vessels
        .filter((v) => v.status === 'disabled')
        .sort(
          (a, b) =>
            Math.hypot(a.body.x - simWorld.shipHydro.x, a.body.z - simWorld.shipHydro.z) -
            Math.hypot(b.body.x - simWorld.shipHydro.x, b.body.z - simWorld.shipHydro.z),
        )[0];

    const check = validateGrappleBoarding({
      playerPos: simWorld.shipHydro,
      playerSailGear: simWorld.shipHydro.sailGear,
      grappleRange: profile.grappleRange,
      vessel: target,
      islands: state.db.islands,
    });
    if (!check.allowed || !target) {
      state.pushToast(check.reason, 'navy', 'naval');
      return false;
    }

    const party = state.db.crew.filter((c) => c.recruited);
    const deckCenter = {
      x: simWorld.shipHydro.x,
      y: 1.45,
      z: simWorld.shipHydro.z,
    };
    const deckCover: CombatCoverPoint[] = [
      { x: deckCenter.x - 3.6, y: 1.45, z: deckCenter.z + 2.6, radius: 1.3, label: 'Ammo Crates' },
      { x: deckCenter.x + 3.6, y: 1.45, z: deckCenter.z - 2.6, radius: 1.3, label: 'Warship Mast' },
      { x: deckCenter.x, y: 1.45, z: deckCenter.z - 2.2, radius: 1.2, label: 'Deck Cannon' },
    ];
    const syntheticEncounter: EncounterData = {
      id: `enc-board-open-${target.id}`,
      name: `Board ${target.name}`,
      islandId: state.currentIslandId,
      description: `Twin-ship boarding skirmish aboard ${target.name} (${target.shipClass}).`,
      enemyIds: target.crewEnemyIds,
      victoryReputationGain: 8,
      bountyReward: Math.round(target.bountyReward * 0.4),
    };
    const isCapital =
      target.shipClass === 'frigate' ||
      target.shipClass === 'man-o-war' ||
      target.shipClass === 'legendary';

    const fight = createBoardingOpenWorldFight({
      encounter: syntheticEncounter,
      party,
      activeCrewId: state.activeCrewId,
      enemiesDb: state.db.enemies,
      classKitsDb: state.db.classKits,
      deckCenter,
      boardingShipName: target.name,
      boardingEnemyShipId: target.id,
      boardingMeta: {
        enemyShipName: target.name,
        enemyShipClass: target.shipClass,
        enemyFaction: target.faction,
        barrageHits: 3,
        barrageDamageRatio: 0.99,
        enemyHpPenaltyPct: 28,
        partyInitiativeBonus: 3 + profile.boardingAllyBonus,
        inflictOpeningBurn: profile.hasHeatedShot,
        remainingFleetShips: state.openSeaNaval.vessels.filter((v) => v.status === 'active').length,
        openSeaVesselId: target.id,
        isPirateHunter: target.isPirateHunter,
        preBoardingSwivelShots: 5,
        enemyMorale: 100,
        maxEnemyMorale: 100,
        flagCutRequired: isCapital,
        flagCutDone: false,
      },
    });
    const spawn = clampPointToShipDeck(deckCenter.x, deckCenter.z + 4.2, deckCenter);
    simWorld.playerPos.x = spawn.x;
    simWorld.playerPos.y = spawn.y;
    simWorld.playerPos.z = spawn.z;
    simWorld.playerMode = 'walk';

    const ok = transitionToMode('boarding', 'board_open_sea', ({ cleanupPatch }) => {
      set({
        ...cleanupPatch,
        phase: 'playing',
        combat: null,
        navalBattle: null, // F3: clear any stale legacy navalBattle on open-sea boarding
        openWorldFight: fight,
        escapeState: null,
        isSailing: false,
        hudMode: 'walk',
        activePanel: null,
        activeStoryBeatModalId: null,
      });
    });
    if (!ok) return false;
    soundFx.playSlash();
    state.pushToast(
      `Grappled ${target.name}! Fire Pre-Boarding Swivels (5 shots) & seize the enemy deck!`,
      'gold',
      'naval',
    );
    return true;
  },

  resolvePostBoardingSettlement: (choice) => {
    const state = get();
    const settlement = state.openSeaNaval.pendingSettlement;
    if (!settlement) return;

    const totalGold = settlement.goldPlunder + settlement.lockboxBonusGold;
    const nextInv = { ...state.inventory };
    for (const m of settlement.materials) {
      nextInv[m.itemId] = (nextInv[m.itemId] ?? 0) + m.qty;
    }

    let nextShip = state.ship;
    let nextFleet = state.openSeaNaval.fleet;
    let nextWanted = state.openSeaNaval.wanted;
    let choiceSummary = '';

    if (choice === 'repair') {
      const healAmt = Math.round(state.ship.maxHull * 0.55);
      nextShip = {
        ...state.ship,
        hull: Math.min(state.ship.maxHull, state.ship.hull + healAmt),
      };
      choiceSummary = `Salvaged timbers to repair Dawnbreaker (+${healAmt} Hull HP).`;
    } else if (choice === 'fleet') {
      const fleetId = `fleet-${Date.now()}-${state.openSeaNaval.fleet.length + 1}`;
      nextFleet = [
        ...state.openSeaNaval.fleet,
        {
          id: fleetId,
          name: settlement.vesselName,
          shipClass: settlement.shipClass,
          tierLevel: settlement.tierLevel,
          capturedAt: new Date().toISOString(),
          dispatchStatus: 'idle',
          dispatchSecondsLeft: 0,
          dispatchRewardGold: Math.round(settlement.goldPlunder * 0.85),
          dispatchCargo: settlement.materials.slice(0, 2).map((m) => ({
            itemId: m.itemId,
            qty: Math.max(1, Math.round(m.qty * 0.6)),
          })),
        },
      ];
      choiceSummary = `Inducted ${settlement.vesselName} into your Naval Fleet for trade dispatches!`;
    } else if (choice === 'lower-wanted') {
      if (settlement.isPirateHunter) {
        choiceSummary = 'Pirate Hunter vessels cannot lower Wanted Level (loot still claimed).';
      } else {
        nextWanted = applyWantedHeatForAction(state.openSeaNaval.wanted, {
          kind: 'settlement-lower-wanted',
          targetWasPirateHunter: false,
        });
        choiceSummary = `Witnesses silenced — Wanted Level reduced to Tier ${nextWanted.tier}!`;
      }
    }

    // Grant generous campaign breathing room after capturing a ship so waves never feel endless
    simWorld.patrolInterceptCooldown = Math.max(
      simWorld.patrolInterceptCooldown,
      CAMPAIGN_PATROL_INTERCEPT_COOLDOWN_SEC,
    );
    const calmedWanted =
      nextWanted.tier > 0
        ? {
            ...nextWanted,
            hunterSpawnTimer: Math.max(nextWanted.hunterSpawnTimer, CAMPAIGN_POST_BATTLE_GRACE_SEC),
          }
        : nextWanted;

    soundFx.playVictory();
    set({
      gold: state.gold + totalGold,
      bounty: state.bounty + settlement.bountyReward,
      inventory: nextInv,
      ship: nextShip,
      openSeaNaval: {
        ...state.openSeaNaval,
        fleet: nextFleet,
        wanted: calmedWanted,
        pendingSettlement: null,
        log: [
          ...state.openSeaNaval.log,
          {
            id: `oslog-settle-${Date.now()}`,
            text: `Captured ${settlement.vesselName}: +${totalGold}G${settlement.hasCaptainsLockbox ? ' (incl. +10% Captain Lockbox)' : ''}. ${choiceSummary}`,
            tone: 'victory' as const,
          },
        ].slice(-12),
      },
    });
    state.pushToast(
      `+${totalGold}G Plunder! ${choiceSummary}`,
      'gold',
      'naval',
    );
  },

  diveShipwreckSite: (siteId) => {
    const state = get();
    const bonuses = computeCrewShipBonuses(state.db);
    const profile = computeShipyardNavalProfile({
      installedUpgrades: state.ship.upgradesInstalled,
      crewBonuses: bonuses,
    });
    if (!profile.hasDivingBell) {
      state.pushToast('Purchase the Brass Diving Bell at the Harbourmaster Shipyard to dive shipwrecks!', 'crimson', 'naval');
      return false;
    }
    const site = SHIPWRECK_DIVE_SITES.find((s) => s.id === siteId);
    if (!site) return false;
    if (state.openSeaNaval.divedShipwreckIds.includes(siteId)) {
      state.pushToast(`${site.name} has already been salvaged.`, 'navy', 'naval');
      return false;
    }
    const nextInv = {
      ...state.inventory,
      [site.planItemId]: (state.inventory[site.planItemId] ?? 0) + 1,
    };
    for (const l of site.loot) {
      nextInv[l.itemId] = (nextInv[l.itemId] ?? 0) + l.qty;
    }
    soundFx.playVictory();
    set({
      gold: state.gold + site.goldReward,
      inventory: nextInv,
      openSeaNaval: {
        ...state.openSeaNaval,
        divedShipwreckIds: [...state.openSeaNaval.divedShipwreckIds, siteId],
        log: [
          ...state.openSeaNaval.log,
          {
            id: `oslog-dive-${Date.now()}`,
            text: `Diving Bell Salvage at ${site.name}: recovered ${site.planName} & +${site.goldReward}G!`,
            tone: 'victory' as const,
          },
        ].slice(-12),
      },
    });
    state.pushToast(`Recovered ${site.planName} & +${site.goldReward}G from ${site.name}!`, 'gold', 'naval');
    return true;
  },

  purchaseHarbourmasterUpgrade: (upgradeId) => {
    const state = get();
    const check = canPurchaseHarbourmasterUpgrade({
      upgradeId,
      installedIds: state.ship.upgradesInstalled,
      gold: state.gold,
      inventory: state.inventory,
    });
    if (!check.ok || !check.node) {
      state.pushToast(check.reason, 'crimson', 'naval');
      return false;
    }
    const node = check.node;
    const nextInv = { ...state.inventory };
    for (const mat of node.materialCost) {
      nextInv[mat.itemId] = (nextInv[mat.itemId] ?? 0) - mat.qty;
    }
    const nextInstalled = [...state.ship.upgradesInstalled, node.id];
    const bonuses = computeCrewShipBonuses(state.db);
    const newProfile = computeShipyardNavalProfile({
      installedUpgrades: nextInstalled,
      crewBonuses: bonuses,
    });

    const hullDelta = Math.max(0, newProfile.maxHull - state.ship.maxHull);
    set({
      gold: state.gold - node.goldCost,
      inventory: nextInv,
      ship: {
        ...state.ship,
        upgradesInstalled: nextInstalled,
        maxHull: newProfile.maxHull,
        hull: Math.min(newProfile.maxHull, state.ship.hull + hullDelta),
        baseSpeed: newProfile.baseSpeed,
        cannonPower: newProfile.broadsideDamage,
      },
      openSeaNaval: {
        ...state.openSeaNaval,
        heavyAmmo: Math.min(newProfile.maxHeavyAmmo, state.openSeaNaval.heavyAmmo + (node.effects.maxHeavyAmmoBonus ?? 0)),
        mortarAmmo: Math.min(newProfile.maxMortarAmmo, state.openSeaNaval.mortarAmmo + (node.effects.maxMortarAmmoBonus ?? 0)),
        barrelAmmo: Math.min(newProfile.maxBarrelAmmo, state.openSeaNaval.barrelAmmo + (node.effects.maxBarrelAmmoBonus ?? 0)),
      },
    });
    soundFx.playVictory();
    state.pushToast(`Harbourmaster installed ${node.name}!`, 'gold', 'naval');
    return true;
  },

  restockNavalMunitions: () => {
    const state = get();
    const bonuses = computeCrewShipBonuses(state.db);
    const profile = computeShipyardNavalProfile({
      installedUpgrades: state.ship.upgradesInstalled,
      crewBonuses: bonuses,
    });
    const missingHeavy = Math.max(0, profile.maxHeavyAmmo - state.openSeaNaval.heavyAmmo);
    const missingMortar = Math.max(0, profile.maxMortarAmmo - state.openSeaNaval.mortarAmmo);
    const missingBarrel = Math.max(0, profile.maxBarrelAmmo - state.openSeaNaval.barrelAmmo);
    const totalMissing = missingHeavy + missingMortar + missingBarrel;
    if (totalMissing === 0) {
      state.pushToast('Ship powder magazine is already full.', 'teal', 'naval');
      return false;
    }
    const cost = Math.max(25, totalMissing * 6);
    if (state.gold < cost) {
      state.pushToast(`Need ${cost}G to restock Heavy Shot, Mortars & Fire Barrels.`, 'crimson', 'naval');
      return false;
    }
    set({
      gold: state.gold - cost,
      openSeaNaval: {
        ...state.openSeaNaval,
        heavyAmmo: profile.maxHeavyAmmo,
        mortarAmmo: profile.maxMortarAmmo,
        barrelAmmo: profile.maxBarrelAmmo,
      },
    });
    soundFx.playCraft();
    state.pushToast(`Restocked full naval munitions (-${cost}G).`, 'teal', 'naval');
    return true;
  },

  bribeHarbourmasterToClearWanted: () => {
    const state = get();
    const tier = state.openSeaNaval.wanted.tier;
    if (tier === 0) {
      state.pushToast('No active Wanted Level to clear.', 'navy', 'naval');
      return false;
    }
    const cost = getHarbourmasterBribeCost(tier);
    if (state.gold < cost) {
      state.pushToast(`Harbourmaster Bribe requires ${cost}G (have ${state.gold}G).`, 'crimson', 'naval');
      return false;
    }
    const clearedWanted = applyWantedHeatForAction(state.openSeaNaval.wanted, {
      kind: 'harbourmaster-bribe',
    });
    soundFx.playGather();
    set({
      gold: state.gold - cost,
      openSeaNaval: {
        ...state.openSeaNaval,
        wanted: clearedWanted,
        log: [
          ...state.openSeaNaval.log,
          {
            id: `oslog-bribe-${Date.now()}`,
            text: `Paid Harbourmaster Bribe (-${cost}G). Wanted Level cleared to Tier 0.`,
            tone: 'info' as const,
          },
        ].slice(-12),
      },
    });
    state.pushToast(`Paid Harbourmaster Bribe (-${cost}G). Pirate Hunters called off!`, 'teal', 'naval');
    return true;
  },

  dispatchFleetShip: (fleetShipId) => {
    const state = get();
    const shipRec = state.openSeaNaval.fleet.find((f) => f.id === fleetShipId);
    if (!shipRec || shipRec.dispatchStatus !== 'idle') return false;
    const nextFleet = state.openSeaNaval.fleet.map((f) =>
      f.id === fleetShipId
        ? { ...f, dispatchStatus: 'voyage' as const, dispatchSecondsLeft: 30 }
        : f,
    );
    soundFx.playGather();
    set({ openSeaNaval: { ...state.openSeaNaval, fleet: nextFleet } });
    state.pushToast(`Dispatched ${shipRec.name} on Suncrest Trade Run (30s).`, 'teal', 'naval');
    return true;
  },

  claimFleetDispatch: (fleetShipId) => {
    const state = get();
    const shipRec = state.openSeaNaval.fleet.find((f) => f.id === fleetShipId);
    if (!shipRec || shipRec.dispatchStatus !== 'ready') return false;
    const nextInv = { ...state.inventory };
    for (const c of shipRec.dispatchCargo) {
      nextInv[c.itemId] = (nextInv[c.itemId] ?? 0) + c.qty;
    }
    const nextFleet = state.openSeaNaval.fleet.map((f) =>
      f.id === fleetShipId
        ? { ...f, dispatchStatus: 'idle' as const, dispatchSecondsLeft: 0 }
        : f,
    );
    soundFx.playVictory();
    set({
      gold: state.gold + shipRec.dispatchRewardGold,
      inventory: nextInv,
      openSeaNaval: { ...state.openSeaNaval, fleet: nextFleet },
    });
    state.pushToast(
      `Fleet Return: ${shipRec.name} delivered +${shipRec.dispatchRewardGold}G & trade cargo!`,
      'gold',
      'naval',
    );
    return true;
  },

  talkToCrewWithGemini: async (crewId, captainMessage, proposedOrderType, targetZoneId) => {
    const state = get();
    const member = state.db.crew.find((c) => c.id === crewId && c.recruited);
    const autonomy = state.crewAutonomy[crewId];
    if (!member || !autonomy || !captainMessage.trim()) return false;
    const island =
      state.db.islands.find((i) => i.id === state.currentIslandId) ?? state.db.islands[0];
    const activeArc = state.db.story?.arcs.find((a) => a.id === state.story.activeArcId);
    const prevHistory = state.crewDialogueHistory[crewId] ?? [];
    const captainEntry: CrewDialogueEntry = {
      id: `dlg-${Date.now()}-c`,
      speaker: 'captain',
      text: captainMessage.trim(),
      note: proposedOrderType ? `Proposed Order: ${CREW_ORDER_LABELS[proposedOrderType]}` : undefined,
    };

    set({
      crewAgentBusyId: crewId,
      crewAgentError: null,
      crewDialogueHistory: {
        ...state.crewDialogueHistory,
        [crewId]: [...prevHistory.slice(-8), captainEntry],
      },
    });

    try {
      const resp = await fetch('/api/crew-agent/talk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          crewMember: {
            id: member.id,
            name: member.name,
            epithet: member.epithet,
            role: member.role,
            bio: member.bio,
            loyalty: member.loyalty,
          },
          autonomy: {
            motiveTrait: autonomy.motiveTrait,
            temptationTag: autonomy.temptationTag,
            backstoryResolved: autonomy.backstoryResolved,
            breakoffDesire: autonomy.breakoffDesire,
            stealthDiscipline: autonomy.stealthDiscipline,
            currentObjective: autonomy.currentObjective,
            personalQuestTitle: autonomy.personalQuest.title,
            personalQuestGoal: autonomy.personalQuest.goal,
          },
          island: {
            id: island.id,
            name: island.name,
            seasonLabel: island.seasonProfile?.label ?? getIslandSeasonAt(island, 0, 0),
            factionControl: island.factionControl,
            zones: (island.zones ?? []).map((z) => ({
              id: z.id,
              name: z.name,
              season: z.season,
              stealthRisk: z.stealthRisk,
              temptationTags: z.temptationTags,
            })),
          },
          stealthCover: state.islandStealthCover,
          crewMainObjective: activeArc?.title ?? `Explore ${island.name}`,
          captainMessage: captainMessage.trim(),
          proposedOrderType,
          targetZoneId,
          recentHistory: prevHistory.slice(-4).map((h) => ({ speaker: h.speaker, text: h.text })),
        }),
      });
      const data = (await resp.json()) as {
        ok?: boolean;
        dialogue?: GeminiCrewTalkPayload;
        error?: string;
      };
      if (!resp.ok || !data.dialogue) {
        const msg = data.error || `Crew Dialogue Agent request failed (HTTP ${resp.status}).`;
        set({ crewAgentBusyId: null, crewAgentError: msg });
        get().pushToast(msg, 'crimson');
        return false;
      }

      const dlg = data.dialogue;
      const latest = get();
      const captain = getCaptain(latest.db);
      const willMod = Math.floor((captain.stats.willpower - 10) / 2);
      let orderNote = '';
      let orderApplied = false;
      const desiredOrder = proposedOrderType ?? dlg.recommendedOrderType;
      const desiredZone = targetZoneId ?? dlg.recommendedZoneId;

      if (desiredOrder && desiredOrder !== 'follow') {
        if (dlg.acceptedOrder) {
          orderApplied = true;
          orderNote = `Accepted Order: ${CREW_ORDER_LABELS[desiredOrder]}`;
        } else {
          // D&D Persuasion Roll when crewmate resists!
          const d20 = Math.floor(Math.random() * 20) + 1;
          const total = d20 + willMod;
          const passed = d20 === 20 || (d20 !== 1 && total >= dlg.persuasionDc);
          orderApplied = passed;
          orderNote = `Persuasion Roll: d20(${d20})+${willMod}=${total} vs DC ${dlg.persuasionDc} → ${passed ? 'CONVINCED' : 'RESISTED'}`;
        }
      }

      let nextAutonomy: CrewAutonomyState = {
        ...(latest.crewAutonomy[crewId] ?? autonomy),
        breakoffDesire: clamp0100((latest.crewAutonomy[crewId]?.breakoffDesire ?? autonomy.breakoffDesire) + dlg.breakoffDesireDelta),
        currentObjective: dlg.updatedObjective || autonomy.currentObjective,
        lastQuote: dlg.reply,
        lastAiSyncAt: new Date().toISOString(),
      };
      let stealthDelta = 0;

      if (orderApplied && desiredOrder) {
        const ordered = issueCaptainOrder({
          member,
          autonomy: nextAutonomy,
          island,
          orderType: desiredOrder,
          zoneId: desiredZone,
        });
        nextAutonomy = { ...ordered.nextAutonomy, lastQuote: dlg.reply };
        stealthDelta = ordered.stealthDelta;
      }

      const nextCrew = latest.db.crew.map((c) =>
        c.id === crewId ? { ...c, loyalty: clamp0100(c.loyalty + dlg.loyaltyDelta) } : c,
      );
      const nextStealth = clamp0100(latest.islandStealthCover + stealthDelta);
      const crewEntry: CrewDialogueEntry = {
        id: `dlg-${Date.now()}-m`,
        speaker: 'crew',
        text: dlg.reply,
        note: orderNote || undefined,
      };

      set({
        crewAgentBusyId: null,
        crewAgentError: null,
        db: { ...latest.db, crew: nextCrew },
        crewAutonomy: { ...latest.crewAutonomy, [crewId]: nextAutonomy },
        islandStealthCover: nextStealth,
        stealthAlertLevel: getStealthAlertLevel(nextStealth),
        crewDialogueHistory: {
          ...latest.crewDialogueHistory,
          [crewId]: [...(latest.crewDialogueHistory[crewId] ?? []).slice(-9), crewEntry],
        },
      });
      soundFx.playGather();
      if (orderNote) {
        get().pushCrewAiFeedEntry({
          crewId: member.id,
          crewName: member.name,
          category:
            orderApplied && desiredOrder === 'steal-loot'
              ? 'loot-theft'
              : orderApplied && desiredOrder === 'personal-quest'
                ? 'personal-quest'
                : 'ai-scan',
          source: 'gemini-ai',
          headline: `Parley · ${member.name}: ${orderNote}`,
          detail: dlg.reply,
          zoneName: nextAutonomy.targetZoneName ?? undefined,
          islandName: island.name,
          stealthDelta: stealthDelta !== 0 ? stealthDelta : undefined,
        });
        get().pushToast(`${member.name} · ${orderNote}`, orderApplied ? 'teal' : 'gold', 'crew-ai');
      }
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Network error calling Gemini Crew Dialogue.';
      set({ crewAgentBusyId: null, crewAgentError: msg });
      get().pushToast(msg, 'crimson');
      return false;
    }
  },

  resetStealthCover: (value = 90) => {
    const clamped = clamp0100(value);
    set({
      islandStealthCover: clamped,
      stealthAlertLevel: getStealthAlertLevel(clamped),
    });
  },

  importDatabaseJson: (jsonText) => {
    const res = importGameDatabaseJson(jsonText);
    if (!res.ok) {
      get().pushToast(res.error, 'crimson');
      return { ok: false, error: res.error };
    }
    const nextStory = createInitialStorySaveState(res.data);
    set({
      db: res.data,
      story: nextStory,
      crewAutonomy: createInitialCrewAutonomyMap(res.data, nextStory),
      activeStoryBeatModalId: null,
    });
    get().pushToast(
      `Imported custom JSON database (${res.data.islands.length} islands, ${res.data.story?.arcs.length ?? 0} arcs)!`,
      'teal',
    );
    return { ok: true };
  },

  // =========================================================================
  // Standalone PvP Battle Arena (1v1 / 2v2 / 3v3 · Open-World & D&D Turn-Based)
  // =========================================================================

  openPvpLobby: () => {
    const state = get();
    const snapshot: PvpCampaignSnapshot =
      state.pvpCampaignSnapshot ?? {
        phase: state.phase === 'paused' ? 'playing' : state.phase,
        crew: state.db.crew.map((c) => ({
          ...c,
          stats: { ...c.stats },
          appearance: { ...c.appearance },
          skills: [...c.skills],
        })),
        activeCrewId: state.activeCrewId,
        playerPos: { ...simWorld.playerPos },
        playerYaw: simWorld.playerYaw,
        cameraYaw: simWorld.cameraYaw,
        currentIslandId: state.currentIslandId,
        combatMode: state.combatMode,
        combatFeelPreset: state.combatFeelPreset,
        isSailing: state.isSailing,
        lockedTargetId: state.lockedTargetId,
        lockedTargetLabel: state.lockedTargetLabel,
        lockOnEnabled: state.lockOnEnabled,
      };
    const returnPhase: 'title' | 'playing' = state.pvpActive
      ? state.pvpReturnPhase
      : state.phase === 'title'
        ? 'title'
        : 'playing';
    set({
      pvpLobbyOpen: true,
      pvpMatchResult: null,
      pvpReturnPhase: returnPhase,
      pvpCampaignSnapshot: snapshot,
      activePanel: null,
    });
  },

  closePvpLobby: () => {
    const state = get();
    if (!state.pvpActive) {
      set({
        pvpLobbyOpen: false,
        pvpMatchResult: null,
        pvpCampaignSnapshot: null,
        phase: state.pvpReturnPhase,
      });
      return;
    }
    set({ pvpLobbyOpen: false });
  },

  updatePvpConfig: (patch) => {
    const state = get();
    const baseCrewIds = (state.pvpCampaignSnapshot?.crew ?? state.db.crew).map((c) => c.id);
    const nextConfig: PvpMatchConfig = {
      ...state.pvpConfig,
      ...patch,
    };
    if (patch.format && patch.format !== state.pvpConfig.format) {
      const targetSize = PVP_FORMAT_SIZE[patch.format];
      nextConfig.teamACrewIds = resizeTeamSelection(nextConfig.teamACrewIds, targetSize, baseCrewIds, 0);
      nextConfig.teamBCrewIds = resizeTeamSelection(
        nextConfig.teamBCrewIds,
        targetSize,
        baseCrewIds,
        targetSize,
      );
    }
    set({ pvpConfig: nextConfig });
  },

  randomizePvpTeams: () => {
    const state = get();
    const baseCrewIds = (state.pvpCampaignSnapshot?.crew ?? state.db.crew).map((c) => c.id);
    const picked = randomizePvpMatchup(state.pvpConfig.format, baseCrewIds);
    set({
      pvpConfig: {
        ...state.pvpConfig,
        teamACrewIds: picked.teamACrewIds,
        teamBCrewIds: picked.teamBCrewIds,
      },
    });
    soundFx.playDiceRoll();
  },

  swapPvpTeams: () => {
    const state = get();
    set({
      pvpConfig: {
        ...state.pvpConfig,
        teamACrewIds: [...state.pvpConfig.teamBCrewIds],
        teamBCrewIds: [...state.pvpConfig.teamACrewIds],
      },
    });
  },

  startPvpMatch: (overrideConfig) => {
    if (get().practiceArenaActive) {
      get().exitPracticeArena();
    }
    const state = get();
    const snapshot: PvpCampaignSnapshot =
      state.pvpCampaignSnapshot ?? {
        phase: state.phase === 'paused' ? 'playing' : state.phase,
        crew: state.db.crew.map((c) => ({
          ...c,
          stats: { ...c.stats },
          appearance: { ...c.appearance },
          skills: [...c.skills],
        })),
        activeCrewId: state.activeCrewId,
        playerPos: { ...simWorld.playerPos },
        playerYaw: simWorld.playerYaw,
        cameraYaw: simWorld.cameraYaw,
        currentIslandId: state.currentIslandId,
        combatMode: state.combatMode,
        combatFeelPreset: state.combatFeelPreset,
        isSailing: state.isSailing,
        lockedTargetId: state.lockedTargetId,
        lockedTargetLabel: state.lockedTargetLabel,
        lockOnEnabled: state.lockOnEnabled,
      };
    const returnPhase: 'title' | 'playing' = state.pvpActive
      ? state.pvpReturnPhase
      : state.phase === 'title'
        ? 'title'
        : 'playing';

    const baseCrew = snapshot.crew;
    const baseCrewIds = baseCrew.map((c) => c.id);
    const rawConfig = overrideConfig ?? state.pvpConfig;
    const teamSize = PVP_FORMAT_SIZE[rawConfig.format];
    const config: PvpMatchConfig = {
      ...rawConfig,
      teamACrewIds: resizeTeamSelection(rawConfig.teamACrewIds, teamSize, baseCrewIds, 0),
      teamBCrewIds: resizeTeamSelection(rawConfig.teamBCrewIds, teamSize, baseCrewIds, teamSize),
    };

    const stage = getPvpArenaStage(config.stageId);
    const getGroundHeight = (x: number, z: number) =>
      getWorldTerrainHeight(state.db.islands, x, z).height;
    const center = getPvpStageCenter(stage, state.db.islands, getGroundHeight);

    const teamA = buildPvpTeamRoster(config.teamACrewIds, 'a', baseCrew);
    const teamB = buildPvpTeamRoster(config.teamBCrewIds, 'b', baseCrew);
    const teamAIdSet = new Set(teamA.map((m) => m.id));
    const pvpCrewList: CrewMemberData[] = [
      ...teamA,
      ...baseCrew
        .filter((c) => !teamAIdSet.has(c.id))
        .map((c) => ({
          ...c,
          recruited: false,
          stats: { ...c.stats },
          appearance: { ...c.appearance },
          skills: [...c.skills],
        })),
    ];

    if (typeof document !== 'undefined') {
      document.body.dataset.state = 'playing';
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
    }

    if (config.combatMode === 'open-world') {
      const built = buildPvpOpenWorldFight({
        config,
        stage,
        center,
        teamA,
        teamB,
        weaponsDb: state.db.weapons,
        classKitsDb: state.db.classKits,
        getGroundHeight,
      });

      const leadPos = built.teamAPositions[0] ?? center;
      simWorld.playerPos = { x: leadPos.x, y: leadPos.y, z: leadPos.z };
      simWorld.playerVel = { x: 0, y: 0, z: 0 };
      simWorld.playerKnockbackVel = { x: 0, z: 0 };
      simWorld.playerYaw = Math.PI; // Facing north (-Z) toward Team B
      simWorld.cameraYaw = Math.PI;
      simWorld.playerMode = 'walk';
      simWorld.staminaLive = teamA[0].stats.maxStamina;
      simWorld.maxStaminaLive = teamA[0].stats.maxStamina;

      const nextCompanions: typeof simWorld.companions = {};
      teamA.slice(1).forEach((member, idx) => {
        const pos = built.teamAPositions[idx + 1] ?? {
          x: leadPos.x + (idx + 1) * 2.4,
          y: leadPos.y,
          z: leadPos.z + 1.2,
        };
        nextCompanions[member.id] = {
          crewId: member.id,
          x: pos.x,
          y: pos.y,
          z: pos.z,
          yaw: Math.PI,
          walkDistance: 0,
          behavior: 'combat',
          wanderAngle: Math.PI,
          wanderTimer: 2,
          gatherTargetNodeId: null,
          gatherTimer: 0,
          attackCooldown: 1.0,
          hitFlashTimer: 0,
          lungeTimer: 0,
        };
      });
      simWorld.companions = nextCompanions;

      const firstEnemy = built.fight.enemies[0];
      set({
        phase: 'playing',
        activePanel: null,
        isSailing: false,
        pvpActive: true,
        pvpLobbyOpen: false,
        pvpMatchResult: null,
        pvpReturnPhase: returnPhase,
        pvpCampaignSnapshot: snapshot,
        pvpConfig: config,
        combatMode: 'open-world',
        combatFeelPreset: config.feelPreset,
        currentIslandId: stage.islandId,
        activeCrewId: teamA[0].id,
        db: { ...state.db, crew: pvpCrewList },
        openWorldFight: built.fight,
        combat: null,
        lockOnEnabled: true,
        lockedTargetId: firstEnemy?.id ?? null,
        lockedTargetLabel: firstEnemy?.name ?? null,
      });
      soundFx.playSailHorn();
      get().pushToast(
        `PvP Arena · ${config.format.toUpperCase()} Open-World live (${COMBAT_FEEL_PRESETS[config.feelPreset].label})!`,
        'gold',
      );
      return;
    }

    // D&D Turn-Based PvP Arena
    const combat = buildPvpTurnBasedCombat({
      config,
      stage,
      center,
      teamA,
      teamB,
      weaponsDb: state.db.weapons,
      classKitsDb: state.db.classKits,
      getGroundHeight,
    });
    simWorld.playerPos = { x: center.x, y: center.y, z: center.z + 5.6 };
    simWorld.playerVel = { x: 0, y: 0, z: 0 };
    simWorld.playerKnockbackVel = { x: 0, z: 0 };
    simWorld.playerYaw = Math.PI;
    simWorld.cameraYaw = Math.PI;
    simWorld.companions = {};

    set({
      phase: 'combat',
      activePanel: null,
      isSailing: false,
      pvpActive: true,
      pvpLobbyOpen: false,
      pvpMatchResult: null,
      pvpReturnPhase: returnPhase,
      pvpCampaignSnapshot: snapshot,
      pvpConfig: config,
      combatMode: 'turn-based',
      combatFeelPreset: config.feelPreset,
      currentIslandId: stage.islandId,
      activeCrewId: teamA[0].id,
      db: { ...state.db, crew: pvpCrewList },
      openWorldFight: null,
      combat,
      lockedTargetId: null,
      lockedTargetLabel: null,
    });
    soundFx.playDiceRoll();
    get().pushToast(
      `PvP Arena · ${config.format.toUpperCase()} D&D Turn-Based (${config.opponentControl === 'local-2p' ? 'Local 2P PvP' : 'Rival AI'})!`,
      'gold',
    );
  },

  rematchPvp: () => {
    const state = get();
    state.startPvpMatch(state.pvpConfig);
  },

  exitPvpArena: (reopenLobby = false) => {
    const state = get();
    if (reopenLobby) {
      set({
        openWorldFight: null,
        combat: null,
        pvpMatchResult: null,
        pvpLobbyOpen: true,
        phase: 'playing',
        lockedTargetId: null,
        lockedTargetLabel: null,
      });
      return;
    }

    const snap = state.pvpCampaignSnapshot;
    const nextPhase: AppPhase = snap?.phase ?? state.pvpReturnPhase;
    if (typeof document !== 'undefined') {
      document.body.dataset.state = nextPhase === 'title' ? 'title' : 'playing';
    }

    if (snap) {
      simWorld.playerPos = { ...snap.playerPos };
      simWorld.playerVel = { x: 0, y: 0, z: 0 };
      simWorld.playerYaw = snap.playerYaw;
      simWorld.cameraYaw = snap.cameraYaw;
      simWorld.playerMode = snap.isSailing ? 'sail' : 'walk';
      const restoredDb = { ...state.db, crew: snap.crew };
      placeCompanionsNearPlayer(restoredDb, snap.activeCrewId);
      set({
        phase: nextPhase,
        pvpActive: false,
        pvpLobbyOpen: false,
        pvpMatchResult: null,
        pvpCampaignSnapshot: null,
        openWorldFight: null,
        combat: null,
        activePanel: null,
        db: restoredDb,
        activeCrewId: snap.activeCrewId,
        currentIslandId: snap.currentIslandId,
        combatMode: snap.combatMode,
        combatFeelPreset: snap.combatFeelPreset,
        isSailing: snap.isSailing,
        lockedTargetId: snap.lockedTargetId,
        lockedTargetLabel: snap.lockedTargetLabel,
        lockOnEnabled: snap.lockOnEnabled,
      });
    } else {
      set({
        phase: state.pvpReturnPhase,
        pvpActive: false,
        pvpLobbyOpen: false,
        pvpMatchResult: null,
        pvpCampaignSnapshot: null,
        openWorldFight: null,
        combat: null,
        activePanel: null,
      });
    }
  },

  startPracticeArena: () => {
    const state = get();
    if (state.pvpActive || state.pvpLobbyOpen) return;
    if (state.practiceArenaActive) {
      get().exitPracticeArena();
    }
    const live = get();
    const snapshot: PvpCampaignSnapshot =
      live.practiceCampaignSnapshot ?? {
        phase: live.phase === 'paused' ? 'playing' : live.phase,
        crew: live.db.crew.map((c) => ({
          ...c,
          stats: { ...c.stats },
          appearance: { ...c.appearance },
          skills: [...c.skills],
        })),
        activeCrewId: live.activeCrewId,
        playerPos: { ...simWorld.playerPos },
        playerYaw: simWorld.playerYaw,
        cameraYaw: simWorld.cameraYaw,
        currentIslandId: live.currentIslandId,
        combatMode: live.combatMode,
        combatFeelPreset: live.combatFeelPreset,
        isSailing: live.isSailing,
        lockedTargetId: live.lockedTargetId,
        lockedTargetLabel: live.lockedTargetLabel,
        lockOnEnabled: live.lockOnEnabled,
      };
    const returnPhase: 'title' | 'playing' = live.phase === 'title' ? 'title' : 'playing';
    const activeFighter =
      snapshot.crew.find((c) => c.id === snapshot.activeCrewId) ??
      snapshot.crew.find((c) => c.recruited) ??
      snapshot.crew[0];
    const built = buildPracticeOpenWorldFight({
      activeFighter,
      squad: snapshot.crew.filter((c) => c.recruited),
      classKitsDb: live.db.classKits,
      islands: live.db.islands,
      getGroundHeight: (x, z) => getWorldTerrainHeight(live.db.islands, x, z).height,
      feelPreset: live.combatFeelPreset,
    });

    simWorld.playerPos = { ...built.playerPos };
    simWorld.playerVel = { x: 0, y: 0, z: 0 };
    simWorld.playerKnockbackVel = { x: 0, z: 0 };
    simWorld.playerYaw = built.playerYaw;
    simWorld.cameraYaw = built.playerYaw;
    simWorld.playerMode = 'walk';
    simWorld.staminaLive = activeFighter.stats.maxStamina;
    simWorld.maxStaminaLive = activeFighter.stats.maxStamina;
    placeCompanionsNearPlayer(live.db, activeFighter.id);

    const firstDummy = built.fight.enemies[0];
    set({
      phase: 'playing',
      activePanel: null,
      isSailing: false,
      practiceArenaActive: true,
      practiceReturnPhase: returnPhase,
      practiceCampaignSnapshot: snapshot,
      comboLearnerActive: false,
      comboLearnerSession: null,
      combatMode: 'open-world',
      currentIslandId: built.fight.islandId,
      activeCrewId: activeFighter.id,
      openWorldFight: built.fight,
      combat: null,
      lockOnEnabled: true,
      lockedTargetId: firstDummy?.id ?? null,
      lockedTargetLabel: firstDummy?.name ?? null,
    });
    get().pushToast('Practice Arena · Hit the dummies with the live pad. They do not fight back.', 'gold');
  },

  exitPracticeArena: () => {
    const state = get();
    if (!state.practiceArenaActive && !state.practiceCampaignSnapshot) return;
    const snap = state.practiceCampaignSnapshot;
    const nextPhase: AppPhase = snap?.phase ?? state.practiceReturnPhase;
    if (snap) {
      simWorld.playerPos = { ...snap.playerPos };
      simWorld.playerVel = { x: 0, y: 0, z: 0 };
      simWorld.playerYaw = snap.playerYaw;
      simWorld.cameraYaw = snap.cameraYaw;
      simWorld.playerMode = snap.isSailing ? 'sail' : 'walk';
      const restoredDb = { ...state.db, crew: snap.crew };
      placeCompanionsNearPlayer(restoredDb, snap.activeCrewId);
      set({
        phase: nextPhase,
        practiceArenaActive: false,
        practiceReturnPhase: 'title',
        practiceCampaignSnapshot: null,
        comboLearnerActive: false,
        comboLearnerSession: null,
        openWorldFight: null,
        combat: null,
        activePanel: null,
        db: restoredDb,
        activeCrewId: snap.activeCrewId,
        currentIslandId: snap.currentIslandId,
        combatMode: snap.combatMode,
        combatFeelPreset: snap.combatFeelPreset,
        isSailing: snap.isSailing,
        lockedTargetId: snap.lockedTargetId,
        lockedTargetLabel: snap.lockedTargetLabel,
        lockOnEnabled: snap.lockOnEnabled,
      });
      return;
    }
    set({
      phase: state.practiceReturnPhase,
      practiceArenaActive: false,
      practiceCampaignSnapshot: null,
      comboLearnerActive: false,
      comboLearnerSession: null,
      openWorldFight: null,
      combat: null,
      activePanel: null,
    });
  },

  startComboLearner: () => {
    const state = get();
    if (!state.practiceArenaActive) return;
    set({
      comboLearnerActive: true,
      comboLearnerSession: createComboLearnerSession(0),
    });
  },

  stopComboLearner: () => {
    set({
      comboLearnerActive: false,
      comboLearnerSession: null,
    });
  },

  nextComboLearner: () => {
    const session = get().comboLearnerSession;
    if (!get().comboLearnerActive || !session) return;
    set({ comboLearnerSession: nextComboLearnerSession(session) });
  },

  retryComboLearner: () => {
    const session = get().comboLearnerSession;
    if (!get().comboLearnerActive || !session) return;
    set({ comboLearnerSession: retryComboLearnerSession(session) });
  },

  noteComboLearnerPress: (press) => {
    const state = get();
    if (!state.practiceArenaActive || !state.comboLearnerActive || !state.comboLearnerSession) {
      return;
    }
    set({
      comboLearnerSession: applyComboLearnerPress(
        state.comboLearnerSession,
        press,
        simWorld.elapsedTime,
      ),
    });
  },

  exportDatabaseJson: () => exportGameDatabaseJson(get().db),
  };
});
