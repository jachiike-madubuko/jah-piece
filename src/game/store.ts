import { create } from 'zustand';
import {
  BuildableBlueprint,
  BountyTierData,
  CrewMemberData,
  EncounterData,
  GameDatabase,
  IslandControlState,
  IslandData,
  StorySaveState,
  WeatherState,
} from '../data/schema';
import { createSeedDatabase, exportGameDatabaseJson, importGameDatabaseJson } from '../data/database';
import {
  CombatCoverPoint,
  CombatState,
  advanceCombatTurn,
  createCombatState,
  executeCombatAction,
  executeCombatDash,
  getActiveCombatant,
  moveCombatant,
  runEnemyTurnAI,
  useCombatFood,
} from './combatEngine';
import {
  findNearestIsland,
  getIslandDockWorldPos,
  getIslandLandingWorldPos,
  getWorldTerrainHeight,
} from './worldMath';
import { CompanionBehavior, MovementMode, createInitialSimState, simWorld } from './simState';
import { soundFx } from './audio';
import {
  OpenWorldFightState,
  computeDodgeProfile,
  createOpenWorldFightState,
  getFighterAttackSlots,
  resolveOpenWorldAllyAction,
  resolveOpenWorldEnemyAttack,
  resolveOpenWorldPlayerAction,
  resolveOpenWorldTeamCombo,
  tickOpenWorldTimers,
  triggerOpenWorldDodge,
} from './openWorldCombat';
import {
  advanceStoryBeat,
  createInitialStorySaveState,
  decipherPoneglyphClue,
  handleCombatStoryWriteback,
  syncStoryAvailability,
} from './storyEngine';

export const SAVE_STORAGE_KEY = 'azure_horizon_pirate_rpg_save_v1';

export type AppPhase = 'title' | 'playing' | 'paused' | 'combat' | 'gameover';
export type CombatMode = 'open-world' | 'turn-based';

export type ActivePanel =
  | null
  | 'story'
  | 'crew'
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
    | 'landmark';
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
  hudStamina: number;
  hudMaxStamina: number;
  currentIslandId: string;
  nearbyPrompt: NearbyInteraction | null;
  lockOnEnabled: boolean;
  lockedTargetId: string | null;
  lockedTargetLabel: string | null;

  // Environment
  timeOfDay: number; // 0..24 hours
  weather: WeatherState;
  timePaused: boolean;

  // Combat Settings, Active Open-World Fighter & Fight States
  combatMode: CombatMode;
  activeCrewId: string;
  companionStatuses: Record<string, CompanionBehavior>;
  combat: CombatState | null;
  openWorldFight: OpenWorldFightState | null;
  lastOutcome: 'victory' | 'defeat' | null;

  // Version 2 Story & Oda Campaign Runtime Save State
  story: StorySaveState;
  activeStoryBeatModalId: string | null;

  // Notifications
  toasts: ToastMessage[];

  // Lifecycle Actions
  startGame: (silent?: boolean) => void;
  setPhase: (phase: AppPhase) => void;
  setActivePanel: (panel: ActivePanel) => void;
  toggleDockCollapsed: () => void;
  toggleMuted: () => void;
  pushToast: (text: string, tone?: ToastMessage['tone']) => void;
  dismissToast: (id: string) => void;

  // Exploration & Sim bridge
  syncHudFromSim: (payload: {
    mode: MovementMode;
    speedKnots: number;
    stamina: number;
    maxStamina: number;
    currentIslandId: string;
    nearbyPrompt: NearbyInteraction | null;
    timeOfDay: number;
    companionStatuses?: Record<string, CompanionBehavior>;
  }) => void;
  boardOrDisembarkShip: () => void;
  dockAtNearestIsland: () => void;
  toggleTargetLock: () => void;
  setLockOnEnabled: (enabled: boolean) => void;
  cycleLockOnTarget: () => void;
  setCombatMode: (mode: CombatMode) => void;
  toggleCombatMode: () => void;
  setActiveCrewMember: (crewId: string) => void;
  triggerNearbyInteraction: () => void;
  fastTravelToIsland: (islandId: string) => void;
  discoverLandmark: (landmarkId: string) => void;
  gatherResourceNode: (islandId: string, resourceId: string, gathererName?: string) => void;
  openChest: (islandId: string, chestId: string) => void;

  // Crew
  recruitCrewMember: (crewId: string) => boolean;
  feedCrewMember: (crewId: string, foodItemId: string) => boolean;
  equipWeapon: (crewId: string, weaponId: string) => void;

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
  startCombatEncounter: (encounterId: string) => void;
  openWorldAttack: (powerId?: string) => void;
  openWorldTeamCombo: () => void;
  openWorldDodge: (dirX?: number, dirZ?: number) => void;
  openWorldStepSimulation: (
    dt: number,
    updatedEnemies: OpenWorldFightState['enemies'],
    triggeredAttacks: Array<{ enemyId: string; targetCrewId: string }>,
    triggeredAllyIds?: string[],
  ) => void;
  openWorldFlee: () => void;
  combatSelectTarget: (combatantId: string) => void;
  combatSelectPower: (powerId: string | null) => void;
  combatToggleMoveMode: () => void;
  combatMoveTo: (x: number, z: number) => void;
  combatAttackTarget: (powerId?: string) => void;
  combatDash: () => void;
  combatUseFood: (foodItemId: string) => void;
  combatEndTurn: () => void;
  combatStepEnemy: () => void;
  combatCloseAndApplyResult: () => void;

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

let toastSeq = 1;
const INITIAL_SEED_DB = createSeedDatabase();

export const useGameStore = create<GameStoreState>((set, get) => ({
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
  hudStamina: 100,
  hudMaxStamina: 100,
  currentIslandId: 'windward-cay',
  nearbyPrompt: null,
  lockOnEnabled: false,
  lockedTargetId: null,
  lockedTargetLabel: null,

  timeOfDay: 10.5,
  weather: 'clear',
  timePaused: false,

  combatMode: 'open-world',
  activeCrewId: 'capt-rowan',
  companionStatuses: {},
  combat: null,
  openWorldFight: null,
  lastOutcome: null,
  story: createInitialStorySaveState(INITIAL_SEED_DB),
  activeStoryBeatModalId: null,
  toasts: [],

  startGame: (silent = false) => {
    if (typeof document !== 'undefined') {
      document.body.dataset.state = 'playing';
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
    }
    set({ phase: 'playing', activePanel: null });
    if (!silent) soundFx.playSailHorn();
  },

  setPhase: (phase) => {
    if (typeof document !== 'undefined') {
      document.body.dataset.state = phase === 'combat' ? 'playing' : phase;
    }
    set({ phase });
  },

  setActivePanel: (panel) => {
    set((s) => ({ activePanel: s.activePanel === panel ? null : panel }));
  },

  toggleDockCollapsed: () => set((s) => ({ dockCollapsed: !s.dockCollapsed })),

  toggleMuted: () =>
    set((s) => {
      const next = !s.muted;
      soundFx.setMuted(next);
      return { muted: next };
    }),

  pushToast: (text, tone = 'gold') => {
    const id = `toast-${toastSeq++}`;
    set((s) => ({ toasts: [...s.toasts.slice(-3), { id, text, tone }] }));
    if (typeof window !== 'undefined') {
      window.setTimeout(() => {
        get().dismissToast(id);
      }, 4200);
    }
  },

  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

  syncHudFromSim: (payload) => {
    set((s) => ({
      hudMode: payload.mode,
      hudSpeedKnots: payload.speedKnots,
      hudStamina: Math.round(payload.stamina),
      hudMaxStamina: Math.round(payload.maxStamina),
      currentIslandId: payload.currentIslandId,
      nearbyPrompt: payload.nearbyPrompt,
      timeOfDay: payload.timeOfDay,
      companionStatuses: payload.companionStatuses ?? s.companionStatuses,
    }));
  },

  boardOrDisembarkShip: () => {
    const state = get();
    if (state.phase !== 'playing') return;

    if (!state.isSailing) {
      // Board ship
      simWorld.playerMode = 'sail';
      simWorld.sailOpen = true;
      simWorld.playerPos.x = simWorld.shipPos.x;
      simWorld.playerPos.y = simWorld.shipPos.y + 1.4;
      simWorld.playerPos.z = simWorld.shipPos.z;
      set({ isSailing: true, hudMode: 'sail', activePanel: null });
      soundFx.playSailHorn();
      state.pushToast(`Boarded ${state.ship.name} — Set sail across Suncrest Sea!`, 'teal');
    } else {
      // Disembark to nearest island landing zone if close enough, otherwise swim beside ship
      const { island, distance } = findNearestIsland(state.db.islands, simWorld.shipPos.x, simWorld.shipPos.z);
      if (distance <= island.radius + 26) {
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
        state.pushToast(`Docked at ${island.name} — Fast travel unlocked!`, 'gold');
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
    const { island } = findNearestIsland(state.db.islands, simWorld.shipPos.x, simWorld.shipPos.z);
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
        return;
      }
    }

    const island = state.db.islands.find((i) => i.id === state.currentIslandId) ?? state.db.islands[0];
    if (island.encounterId && !state.clearedEncounters.includes(island.encounterId)) {
      const enc = state.db.encounters.find((e) => e.id === island.encounterId);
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
  },

  toggleTargetLock: () => {
    const state = get();
    state.setLockOnEnabled(!state.lockOnEnabled);
  },

  cycleLockOnTarget: () => {
    const state = get();
    if (!state.openWorldFight) return;
    const living = state.openWorldFight.enemies.filter((e) => e.hp > 0);
    if (living.length === 0) return;
    const idx = living.findIndex((e) => e.id === state.lockedTargetId);
    const next = living[(idx + 1) % living.length];
    set({
      lockOnEnabled: true,
      lockedTargetId: next.id,
      lockedTargetLabel: next.name,
    });
    state.pushToast(`Locked Target: ${next.name}`, 'crimson');
  },

  setCombatMode: (mode) => {
    const state = get();
    if (state.combatMode === mode) return;
    // If switching to turn-based mid-open-world fight, seamlessly transition that encounter!
    if (mode === 'turn-based' && state.openWorldFight) {
      const encId = state.openWorldFight.encounterId;
      set({ combatMode: mode, openWorldFight: null });
      state.startCombatEncounter(encId);
      return;
    }
    // If switching to open-world mid-turn-based fight, transition that encounter into free-roam!
    if (mode === 'open-world' && state.phase === 'combat' && state.combat) {
      const encId = state.combat.encounterId;
      set({ combatMode: mode, combat: null, phase: 'playing' });
      state.startCombatEncounter(encId);
      return;
    }
    set({ combatMode: mode });
    state.pushToast(
      mode === 'open-world'
        ? 'Combat Mode: OPEN-WORLD FREE-ROAM (DBZ Cooldowns + Dice Rolls + Dodge)'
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

    const profile = computeDodgeProfile(member.stats.speed);
    const nextFight = state.openWorldFight
      ? {
          ...state.openWorldFight,
          maxDodgeCharges: profile.maxCharges,
          dodgeCharges: Math.min(profile.maxCharges, Math.max(1, profile.maxCharges)),
          dodgeCooldownDuration: profile.cooldownSeconds,
        }
      : null;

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
          state.startCombatEncounter(prompt.targetId);
        }
        break;
      case 'landmark':
        if (prompt.targetId) {
          state.discoverLandmark(prompt.targetId);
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

    for (const isl of state.db.islands) {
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
    const island = state.db.islands.find((i) => i.id === islandId);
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
  },

  openChest: (islandId, chestId) => {
    const state = get();
    if (state.openedChests.includes(chestId)) return;
    const island = state.db.islands.find((i) => i.id === islandId);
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

    set({
      gold: state.gold - member.recruitCostGold,
      db: nextDb,
      story: nextStory,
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
      `Recruited ${member.name} (${member.role.toUpperCase()})! Walking & fighting with your squad!`,
      'gold',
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
    state.pushToast(`Installed ship upgrade: ${upg.name}!`, 'gold');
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

  startCombatEncounter: (encounterId) => {
    const state = get();
    const encounter: EncounterData | undefined = state.db.encounters.find((e) => e.id === encounterId);
    if (!encounter) return;

    const island = state.db.islands.find((i) => i.id === encounter.islandId) ?? state.db.islands[0];
    const spawnOffset = island.enemySpawnOffset ?? { x: 0, z: 0 };
    const arenaX = island.travelPosition.x + spawnOffset.x;
    const arenaZ = island.travelPosition.z + spawnOffset.z;
    const arenaY = Math.max(0.5, getWorldTerrainHeight(state.db.islands, arenaX, arenaZ).height);

    // OPEN-WORLD FREE-ROAM FIGHTING MODE (DBZ-style real-time + cooldowns + dice rolls + speed-scaled dodge)
    if (state.combatMode === 'open-world') {
      const activeFighter = getActiveCrewMember(state.db, state.activeCrewId);
      // If engaged from Map/far away or while sailing, position player cleanly facing the skirmish clearing
      const distToArena = Math.hypot(simWorld.playerPos.x - arenaX, simWorld.playerPos.z - arenaZ);
      if (state.isSailing || distToArena > 22) {
        const px = arenaX;
        const pz = arenaZ + 8.5;
        const py = Math.max(0.5, getWorldTerrainHeight(state.db.islands, px, pz).height);
        simWorld.playerPos.x = px;
        simWorld.playerPos.y = py + 0.1;
        simWorld.playerPos.z = pz;
        simWorld.playerVel = { x: 0, y: 0, z: 0 };
        simWorld.playerYaw = Math.PI; // face north toward enemies
        simWorld.cameraYaw = 0; // camera right behind character
        simWorld.playerMode = 'walk';
      }
      // Pull recruited companions into skirmish flanking positions near the active fighter
      placeCompanionsNearPlayer(state.db, activeFighter.id);

      const owFight = createOpenWorldFightState({
        encounter,
        activeFighter,
        enemiesDb: state.db.enemies,
        centerPos: { x: arenaX, y: arenaY, z: arenaZ },
        getGroundHeight: (x, z) => getWorldTerrainHeight(state.db.islands, x, z).height,
      });

      const firstEnemy = owFight.enemies[0];
      set({
        phase: 'playing',
        activePanel: null,
        isSailing: false,
        hudMode: 'walk',
        currentIslandId: island.id,
        openWorldFight: owFight,
        combat: null,
        lockedTargetId: state.lockOnEnabled && firstEnemy ? firstEnemy.id : state.lockedTargetId,
        lockedTargetLabel: state.lockOnEnabled && firstEnemy ? firstEnemy.name : state.lockedTargetLabel,
      });
      soundFx.playDiceRoll();
      state.pushToast(
        `Team Clash: ${encounter.name}! [J] Strike · [K/L] Powers · [I] Team Combo · [U] Dodge · [1-4] Swap`,
        'crimson',
      );
      return;
    }

    // TURN-BASED TACTICAL COMBAT MODE (BG3 / D&D)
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
      arenaCenter: { x: arenaX, y: arenaY, z: arenaZ },
      coverPoints,
      getGroundHeight: (x, z) => getWorldTerrainHeight(state.db.islands, x, z).height,
    });

    set({
      phase: 'combat',
      activePanel: null,
      combat: combatState,
      openWorldFight: null,
      isSailing: false,
    });
    soundFx.playDiceRoll();
    state.pushToast(`Tactical Combat: ${encounter.name} — Roll for Initiative!`, 'crimson');
  },

  openWorldAttack: (powerId) => {
    const state = get();
    if (!state.openWorldFight || state.phase !== 'playing') return;
    const actor = getActiveCrewMember(state.db, state.activeCrewId);
    const weapon = state.db.weapons.find((w) => w.id === actor.weaponId) ?? state.db.weapons[0];
    const power = powerId ? state.db.powers.find((p) => p.id === powerId) : undefined;

    if (power && simWorld.staminaLive < power.staminaCost) {
      state.pushToast(`Not enough Stamina for ${power.name} (need ${power.staminaCost})!`, 'crimson');
      return;
    }

    const res = resolveOpenWorldPlayerAction({
      fight: state.openWorldFight,
      actor,
      actorPos: simWorld.playerPos,
      targetEnemyId: state.lockOnEnabled ? state.lockedTargetId : null,
      weapon,
      power,
    });

    if (!res.executed) {
      set({ openWorldFight: res.fight });
      return;
    }

    // Consume stamina & execute DBZ Z-Burst lunge toward target
    simWorld.staminaLive = Math.max(0, simWorld.staminaLive - res.staminaSpent);
    if (res.dashToPos) {
      const groundH = getWorldTerrainHeight(state.db.islands, res.dashToPos.x, res.dashToPos.z).height;
      simWorld.playerPos.x = res.dashToPos.x;
      simWorld.playerPos.z = res.dashToPos.z;
      simWorld.playerPos.y = Math.max(0.4, groundH);
    }

    // Apply self heal if healing power was used
    let nextDb = state.db;
    if (res.healSelf > 0) {
      nextDb = {
        ...state.db,
        crew: state.db.crew.map((c) =>
          c.id === actor.id
            ? { ...c, stats: { ...c.stats, hp: Math.min(c.stats.maxHp, c.stats.hp + res.healSelf) } }
            : c,
        ),
      };
    }

    soundFx.playDiceRoll();
    if (res.hitLanded) {
      soundFx.playSlash();
      simWorld.cameraShake = 0.28;
    }

    // Check if all enemies are defeated!
    const living = res.fight.enemies.filter((e) => e.hp > 0);
    if (living.length === 0 && !res.fight.victoryRewardClaimed) {
      const encounter = state.db.encounters.find((e) => e.id === res.fight.encounterId);
      const totalXp = res.fight.enemies.reduce((sum, e) => sum + e.xpReward, 0);
      const totalGold = res.fight.enemies.reduce((sum, e) => sum + e.goldDrop, 0);
      const totalBounty = res.fight.enemies.reduce((sum, e) => sum + e.bountyIncrease, 0);
      const nextInv = { ...state.inventory };
      for (const e of res.fight.enemies) {
        for (const l of e.lootTable) {
          nextInv[l.itemId] = (nextInv[l.itemId] ?? 0) + l.qty;
        }
      }

      const nextCrew = nextDb.crew.map((member) => {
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

      const cleared = state.clearedEncounters.includes(res.fight.encounterId)
        ? state.clearedEncounters
        : [...state.clearedEncounters, res.fight.encounterId];

      if (res.fight.encounterId === 'enc-navy-patrol-sea') {
        simWorld.patrolPos.x = 75;
        simWorld.patrolPos.z = -110;
        simWorld.patrolChasing = false;
      }

      set({
        openWorldFight: null,
        lockedTargetId: null,
        lockedTargetLabel: null,
        lastOutcome: 'victory',
        gold: state.gold + totalGold,
        bounty: state.bounty + totalBounty,
        inventory: nextInv,
        clearedEncounters: cleared,
        db: { ...nextDb, crew: nextCrew },
      });
      soundFx.playVictory();
      state.pushToast(
        `Team Victory! +${totalGold}G, +${totalXp} XP, Bounty +${totalBounty.toLocaleString()}!`,
        'gold',
      );
      if (encounter) {
        state.progressQuestObjective('combat', encounter.id, 1);
        if (encounter.victoryControlShift) {
          state.changeIslandControl(encounter.islandId, encounter.victoryControlShift, 'Garrison Defeated');
        }
        get().applyStoryCombatOutcome(encounter.id, 'won');
      }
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

  openWorldTeamCombo: () => {
    const state = get();
    if (!state.openWorldFight || state.phase !== 'playing') return;
    const actor = getActiveCrewMember(state.db, state.activeCrewId);
    const slots = getFighterAttackSlots(actor, state.db.powers, state.db.weapons);
    const comboPower = slots.iCombo;

    if (simWorld.staminaLive < comboPower.staminaCost) {
      state.pushToast(
        `Not enough Stamina for Team Combo ${comboPower.name} (need ${comboPower.staminaCost})!`,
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
      standingAllies,
      targetEnemyId: state.lockOnEnabled ? state.lockedTargetId : null,
      comboPower,
    });

    if (!res.executed) {
      set({ openWorldFight: res.fight });
      return;
    }

    simWorld.staminaLive = Math.max(0, simWorld.staminaLive - res.staminaSpent);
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
      simWorld.cameraShake = 0.42;
    }

    const living = res.fight.enemies.filter((e) => e.hp > 0);
    if (living.length === 0 && !res.fight.victoryRewardClaimed) {
      const encounter = state.db.encounters.find((e) => e.id === res.fight.encounterId);
      const totalXp = res.fight.enemies.reduce((sum, e) => sum + e.xpReward, 0);
      const totalGold = res.fight.enemies.reduce((sum, e) => sum + e.goldDrop, 0);
      const totalBounty = res.fight.enemies.reduce((sum, e) => sum + e.bountyIncrease, 0);
      const nextInv = { ...state.inventory };
      for (const e of res.fight.enemies) {
        for (const l of e.lootTable) {
          nextInv[l.itemId] = (nextInv[l.itemId] ?? 0) + l.qty;
        }
      }
      const nextCrew = nextDb.crew.map((member) => {
        if (!member.recruited) return member;
        const newXp = member.xp + totalXp;
        const newLevel = Math.max(member.level, Math.floor(newXp / 150) + 1);
        const maxHp = member.stats.maxHp + (newLevel > member.level ? 6 : 0);
        return {
          ...member,
          xp: newXp,
          level: newLevel,
          loyalty: Math.min(100, member.loyalty + 6),
          stats: {
            ...member.stats,
            maxHp,
            hp: Math.max(Math.round(maxHp * 0.35), member.stats.hp),
            stamina: member.stats.maxStamina,
          },
        };
      });
      const cleared = state.clearedEncounters.includes(res.fight.encounterId)
        ? state.clearedEncounters
        : [...state.clearedEncounters, res.fight.encounterId];

      set({
        openWorldFight: null,
        lockedTargetId: null,
        lockedTargetLabel: null,
        lastOutcome: 'victory',
        gold: state.gold + totalGold,
        bounty: state.bounty + totalBounty,
        inventory: nextInv,
        clearedEncounters: cleared,
        db: { ...nextDb, crew: nextCrew },
      });
      state.pushToast(
        `TEAM COMBO FINISH! +${totalGold}G, +${totalXp} XP, Bounty +${totalBounty.toLocaleString()}!`,
        'gold',
      );
      if (encounter) {
        state.progressQuestObjective('combat', encounter.id, 1);
        if (encounter.victoryControlShift) {
          state.changeIslandControl(encounter.islandId, encounter.victoryControlShift, 'Garrison Defeated');
        }
        get().applyStoryCombatOutcome(encounter.id, 'won');
      }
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

  openWorldDodge: (dirX, dirZ) => {
    const state = get();
    if (!state.openWorldFight || state.phase !== 'playing') return;
    const actor = getActiveCrewMember(state.db, state.activeCrewId);
    const res = triggerOpenWorldDodge(state.openWorldFight, actor, simWorld.playerPos);
    if (!res.dodged) {
      state.pushToast(
        `Dodge recharging (${state.openWorldFight.dodgeCooldownTimer.toFixed(1)}s)...`,
        'navy',
      );
      return;
    }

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
    simWorld.dodgeDashTimer = dashDuration;
    simWorld.dodgeDirX = dx;
    simWorld.dodgeDirZ = dz;
    simWorld.dodgeDashSpeed = res.profile.dashDistance / dashDuration;
    simWorld.cameraShake = 0.14;
    soundFx.playJump();

    set({ openWorldFight: res.fight });
  },

  openWorldStepSimulation: (dt, updatedEnemies, triggeredAttacks, triggeredAllyIds = []) => {
    const state = get();
    if (!state.openWorldFight || state.phase !== 'playing') return;

    let fight: OpenWorldFightState = {
      ...state.openWorldFight,
      enemies: updatedEnemies,
    };
    fight = tickOpenWorldTimers(fight, dt);

    let nextCrew = [...state.db.crew];
    let crewMutated = false;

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

    // 2. Resolve Enemy attacks against active player OR targeted AI companion
    let dodgedAny = false;
    let activePlayerHit = false;

    for (const atkReq of triggeredAttacks) {
      const enemy = fight.enemies.find((e) => e.id === atkReq.enemyId && e.hp > 0);
      if (!enemy) continue;
      const targetMember = nextCrew.find(
        (c) => c.id === atkReq.targetCrewId && c.recruited && c.stats.hp > 0,
      );
      if (!targetMember) continue;
      const isPlayerTarget = targetMember.id === state.activeCrewId;

      const atk = resolveOpenWorldEnemyAttack({
        fight,
        enemy,
        player: targetMember,
        isActivePlayerTarget: isPlayerTarget,
      });
      fight = atk.fight;
      if (atk.perfectDodged) dodgedAny = true;

      if (atk.damageToPlayer > 0) {
        crewMutated = true;
        if (isPlayerTarget) {
          activePlayerHit = true;
        } else if (simWorld.companions[targetMember.id]) {
          simWorld.companions[targetMember.id].hitFlashTimer = 0.28;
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
      simWorld.cameraShake = 0.25;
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
        set({
          openWorldFight: null,
          lockedTargetId: null,
          lockedTargetLabel: null,
          lastOutcome: 'defeat',
          currentIslandId: starter.id,
          activeCrewId: captain.id,
          db: nextDb,
        });
        state.pushToast('Entire squad defeated! Crew regrouped at Windward Cay harbor.', 'crimson');
        get().applyStoryCombatOutcome(failedEncounterId, 'lost');
        return;
      }
    }

    // 4. Check if AI allies or DoTs defeated the final enemy!
    const living = fight.enemies.filter((e) => e.hp > 0);
    if (living.length === 0 && !fight.victoryRewardClaimed) {
      const encounter = state.db.encounters.find((e) => e.id === fight.encounterId);
      const totalXp = fight.enemies.reduce((s, e) => s + e.xpReward, 0);
      const totalGold = fight.enemies.reduce((s, e) => s + e.goldDrop, 0);
      const totalBounty = fight.enemies.reduce((s, e) => s + e.bountyIncrease, 0);
      const nextInv = { ...state.inventory };
      for (const e of fight.enemies) {
        for (const l of e.lootTable) {
          nextInv[l.itemId] = (nextInv[l.itemId] ?? 0) + l.qty;
        }
      }
      const rewardedCrew = nextCrew.map((member) => {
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
      const cleared = state.clearedEncounters.includes(fight.encounterId)
        ? state.clearedEncounters
        : [...state.clearedEncounters, fight.encounterId];
      set({
        openWorldFight: null,
        lockedTargetId: null,
        lockedTargetLabel: null,
        activeCrewId: nextActiveCrewId,
        gold: state.gold + totalGold,
        bounty: state.bounty + totalBounty,
        inventory: nextInv,
        clearedEncounters: cleared,
        lastOutcome: 'victory',
        db: { ...state.db, crew: rewardedCrew },
      });
      soundFx.playVictory();
      state.pushToast(
        `Team Victory! +${totalGold}G, +${totalXp} XP, Bounty +${totalBounty.toLocaleString()}!`,
        'gold',
      );
      if (encounter) {
        state.progressQuestObjective('combat', encounter.id, 1);
        if (encounter.victoryControlShift) {
          state.changeIslandControl(encounter.islandId, encounter.victoryControlShift, 'Garrison Defeated');
        }
        get().applyStoryCombatOutcome(encounter.id, 'won');
      }
      return;
    }

    set({
      openWorldFight: fight,
      activeCrewId: nextActiveCrewId,
      ...(crewMutated ? { db: { ...state.db, crew: nextCrew } } : {}),
    });
  },

  openWorldFlee: () => {
    set({ openWorldFight: null, lockedTargetId: null, lockedTargetLabel: null });
    get().pushToast('Disengaged from open-world skirmish.', 'navy');
  },

  combatSelectTarget: (combatantId) =>
    set((s) => (s.combat ? { combat: { ...s.combat, selectedTargetId: combatantId } } : {})),

  combatSelectPower: (powerId) =>
    set((s) => (s.combat ? { combat: { ...s.combat, selectedPowerId: powerId, moveMode: false } } : {})),

  combatToggleMoveMode: () =>
    set((s) => (s.combat ? { combat: { ...s.combat, moveMode: !s.combat.moveMode } } : {})),

  combatMoveTo: (x, z) => {
    const state = get();
    if (!state.combat) return;
    const next = moveCombatant(state.combat, x, z, (wx, wz) =>
      getWorldTerrainHeight(state.db.islands, wx, wz).height,
    );
    set({ combat: next });
    soundFx.playJump();
  },

  combatAttackTarget: (powerId) => {
    const state = get();
    if (!state.combat) return;
    const encounter = state.db.encounters.find((e) => e.id === state.combat!.encounterId);
    if (!encounter) return;

    const actor = getActiveCombatant(state.combat);
    const power = powerId ? state.db.powers.find((p) => p.id === powerId) : undefined;
    const weapon = actor.weaponId ? state.db.weapons.find((w) => w.id === actor.weaponId) : undefined;

    const targetId =
      power && (power.healAmount || power.damageDice === '0d0')
        ? actor.id
        : state.combat.selectedTargetId ??
          state.combat.combatants.find((c) => c.team === 'enemy' && c.hp > 0)?.id;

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
    set({ combat: next });
  },

  combatDash: () => {
    const state = get();
    if (!state.combat) return;
    set({ combat: executeCombatDash(state.combat) });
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

  combatEndTurn: () => {
    const state = get();
    if (!state.combat) return;
    const encounter = state.db.encounters.find((e) => e.id === state.combat!.encounterId);
    if (!encounter) return;
    const next = advanceCombatTurn(state.combat, encounter);
    set({ combat: next });
  },

  combatStepEnemy: () => {
    const state = get();
    if (!state.combat || state.combat.outcome !== 'ongoing') return;
    const active = getActiveCombatant(state.combat);
    if (active.team !== 'enemy') return;
    const encounter = state.db.encounters.find((e) => e.id === state.combat!.encounterId);
    if (!encounter) return;

    const next = runEnemyTurnAI({
      state: state.combat,
      encounter,
      getGroundHeight: (wx, wz) => getWorldTerrainHeight(state.db.islands, wx, wz).height,
    });
    soundFx.playDiceRoll();
    set({ combat: next });
  },

  combatCloseAndApplyResult: () => {
    const state = get();
    const combat = state.combat;
    if (!combat) return;
    const encounter = state.db.encounters.find((e) => e.id === combat.encounterId);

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

      // Reposition navy patrol away if it was a sea interception
      if (encounter.id === 'enc-navy-patrol-sea') {
        simWorld.patrolPos.x = 75;
        simWorld.patrolPos.z = -110;
        simWorld.patrolChasing = false;
      }

      set({
        phase: 'playing',
        combat: null,
        lastOutcome: 'victory',
        gold: state.gold + combat.victorySummary.goldGained,
        bounty: state.bounty + combat.victorySummary.bountyGained,
        inventory: nextInv,
        clearedEncounters: cleared,
        db: { ...state.db, crew: nextCrew },
      });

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
    } else {
      // Defeat -> recover at Windward Cay dock with partial hull & HP recovery
      const starter = state.db.islands[0];
      const land = getIslandLandingWorldPos(starter);
      simWorld.playerPos.x = land.x;
      simWorld.playerPos.y = land.y + 0.1;
      simWorld.playerPos.z = land.z;
      const nextCrew = state.db.crew.map((c) =>
        c.recruited
          ? { ...c, stats: { ...c.stats, hp: Math.round(c.stats.maxHp * 0.75), stamina: c.stats.maxStamina } }
          : c,
      );
      const lostEncounterId = combat.encounterId;
      set({
        phase: 'playing',
        combat: null,
        lastOutcome: 'defeat',
        currentIslandId: starter.id,
        db: { ...state.db, crew: nextCrew },
      });
      state.pushToast('Crew regrouped at Windward Cay harbor to recover.', 'crimson');
      get().applyStoryCombatOutcome(lostEncounterId, 'lost');
    }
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

  closeStoryBeatModal: () => set({ activeStoryBeatModalId: null }),

  setActiveCampaignArc: (arcId) =>
    set((s) => ({
      story: { ...s.story, activeArcId: arcId },
    })),

  completeStoryBeat: (beatId, choiceId) => {
    const state = get();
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

    soundFx.playVictory();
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
    soundFx.playVictory();
    state.pushToast(res.toastText, 'teal');
    return true;
  },

  launchStoryBeatEncounter: (beatId) => {
    const state = get();
    const beat = state.db.story?.beats.find((b) => b.id === beatId);
    if (!beat || !beat.encounterId) return;
    set({ activeStoryBeatModalId: null, activePanel: null });
    state.startCombatEncounter(beat.encounterId);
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
      if (!parsed || !parsed.db || !Array.isArray(parsed.db.islands)) return false;

      const seed = createSeedDatabase();
      const hydratedDb: GameDatabase = {
        ...seed,
        ...parsed.db,
        story: parsed.db.story ?? seed.story,
      };
      const restoredStory = parsed.story ?? createInitialStorySaveState(hydratedDb);

      simWorld.playerPos = { ...parsed.playerPos };
      simWorld.shipPos = { ...parsed.shipPos };
      simWorld.shipYaw = parsed.shipYaw ?? 0;
      simWorld.playerMode = parsed.isSailing ? 'sail' : 'walk';
      const restoredActiveCrewId = parsed.activeCrewId ?? 'capt-rowan';
      placeCompanionsNearPlayer(hydratedDb, restoredActiveCrewId);

      set({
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
        isSailing: Boolean(parsed.isSailing),
        hudMode: parsed.isSailing ? 'sail' : 'walk',
        combatMode: parsed.combatMode ?? 'open-world',
        activeCrewId: restoredActiveCrewId,
        companionStatuses: {},
        openWorldFight: null,
        phase: 'playing',
        activePanel: null,
        hasSave: true,
      });
      if (typeof document !== 'undefined') {
        document.body.dataset.state = 'playing';
      }
      get().pushToast('Loaded saved voyage & campaign from localStorage!', 'gold');
      return true;
    } catch {
      get().pushToast('Saved voyage could not be parsed.', 'crimson');
      return false;
    }
  },

  resetNewVoyage: () => {
    const freshSim = createInitialSimState();
    const freshDb = createSeedDatabase();
    Object.assign(simWorld, freshSim);
    set({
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
      openWorldFight: null,
      phase: 'playing',
      activePanel: null,
    });
    if (typeof document !== 'undefined') {
      document.body.dataset.state = 'playing';
    }
    get().pushToast('Started a fresh Suncrest Sea campaign voyage.', 'gold');
  },

  importDatabaseJson: (jsonText) => {
    const res = importGameDatabaseJson(jsonText);
    if (!res.ok) {
      get().pushToast(res.error, 'crimson');
      return { ok: false, error: res.error };
    }
    set({
      db: res.data,
      story: createInitialStorySaveState(res.data),
      activeStoryBeatModalId: null,
    });
    get().pushToast(
      `Imported custom JSON database (${res.data.islands.length} islands, ${res.data.story?.arcs.length ?? 0} arcs)!`,
      'teal',
    );
    return { ok: true };
  },

  exportDatabaseJson: () => exportGameDatabaseJson(get().db),
}));
