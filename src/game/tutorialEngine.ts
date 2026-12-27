import type { EncounterData, EnemyData, IslandData } from '../data/schema';
import type { ControlActionId } from './controlBindings';

export const TUTORIAL_ISLAND_ID = 'corsair-cove';
export const TUTORIAL_ENCOUNTER_ID = 'enc-corsair-cove-spar';
export const TUTORIAL_RESOURCE_ID = 'res-tut-supplies';
export const TUTORIAL_CHEST_ID = 'chest-tut-starter';
export const TUTORIAL_LANDMARK_ID = 'lm-corsair-cove-beacon';
export const TUTORIAL_STORAGE_KEY = 'jahpiece_tutorial_completed_v1';

export const TUTORIAL_ISLAND_POS = { x: 0, y: 0, z: 225 } as const;

export type TutorialMissionId =
  | 'movement_basics'
  | 'gather_interact'
  | 'combat_sparring'
  | 'board_and_sail';

export type TutorialObjectiveId =
  | 'move_around'
  | 'rotate_camera'
  | 'jump_or_sprint'
  | 'gather_supply'
  | 'start_spar'
  | 'land_strike'
  | 'use_power'
  | 'dodge_roll'
  | 'toggle_lock'
  | 'board_ship'
  | 'sail_north';

export type TutorialSignalType =
  | 'moved'
  | 'camera_rotated'
  | 'jumped_or_sprinted'
  | 'gathered_supply'
  | 'started_spar'
  | 'attacked_basic'
  | 'attacked_power'
  | 'dodged'
  | 'toggled_lock'
  | 'boarded_ship'
  | 'sailed_distance'
  | 'docked_windward';

export interface TutorialSignalEvent {
  type: TutorialSignalType;
  amount?: number;
}

export interface TutorialControlHint {
  actionId?: ControlActionId;
  label: string;
  keyboardFallback: string;
  ps5Fallback: string;
  note: string;
}

export interface TutorialObjectiveSpec {
  id: TutorialObjectiveId;
  label: string;
}

export interface TutorialMissionSpec {
  id: TutorialMissionId;
  order: number;
  kicker: string;
  title: string;
  brief: string;
  popupBody: string;
  rewardGold: number;
  controlHints: TutorialControlHint[];
  objectives: TutorialObjectiveSpec[];
}

export const TUTORIAL_MISSIONS: TutorialMissionSpec[] = [
  {
    id: 'movement_basics',
    order: 1,
    kicker: 'Mission 01 of 04 · First Steps',
    title: 'Explore Corsair’s Cove',
    brief: 'Stretch your sea legs around the training beach, look across the cove, and test your leap.',
    popupBody:
      'Welcome to Corsair’s Cove — your private training atoll just south of Windward Cay. Practice moving, looking around, and jumping before claiming your supplies. You can skip this tutorial anytime.',
    rewardGold: 40,
    controlHints: [
      {
        label: 'Move Character',
        keyboardFallback: 'W A S D',
        ps5Fallback: 'L-Stick',
        note: 'Walk around the sunlit beach & courtyard',
      },
      {
        label: 'Look / Orbit Camera',
        keyboardFallback: 'Mouse / Q E',
        ps5Fallback: 'R-Stick',
        note: 'Swing the camera to spot the tower & pier',
      },
      {
        actionId: 'jump',
        label: 'Jump / Glide',
        keyboardFallback: 'Space',
        ps5Fallback: '✕ Cross',
        note: 'Tap once to jump; hold Shift / L3 to sprint',
      },
      {
        actionId: 'sprint',
        label: 'Sprint',
        keyboardFallback: 'Shift',
        ps5Fallback: 'L3',
        note: 'Dash faster across open ground',
      },
    ],
    objectives: [
      { id: 'move_around', label: 'Walk around the training cove' },
      { id: 'rotate_camera', label: 'Pan or rotate the camera view' },
      { id: 'jump_or_sprint', label: 'Jump or sprint across the sand' },
    ],
  },
  {
    id: 'gather_interact',
    order: 2,
    kicker: 'Mission 02 of 04 · Field Supplies',
    title: 'Gather Training Supplies',
    brief: 'Approach the lantern-lit supply crate or quartermaster chest and press Interact.',
    popupBody:
      'Nearby crates, chests, crewmates, and your ship pier display a glowing prompt as you walk up. Approach the Harbor Supply Crate on the west side of the cove and press Interact to stock your hold.',
    rewardGold: 50,
    controlHints: [
      {
        actionId: 'ultimateInteract',
        label: 'Interact / Gather',
        keyboardFallback: 'F',
        ps5Fallback: '△ Triangle',
        note: 'Collect crates, open chests, talk & board ship',
      },
      {
        label: 'Open Menus / Map',
        keyboardFallback: 'M / Esc',
        ps5Fallback: 'Options',
        note: 'Inspect the Suncrest Sea map or remap controls',
      },
    ],
    objectives: [
      { id: 'gather_supply', label: 'Collect the Harbor Supply Crate (Interact)' },
    ],
  },
  {
    id: 'combat_sparring',
    order: 3,
    kicker: 'Mission 03 of 04 · Sparring Ring',
    title: 'Master Combat & Dodge',
    brief: 'Start a sparring drill at the east training ring and test strikes, powers, target lock, and dodge.',
    popupBody:
      'Walk up to the Quartermaster Sparring Ring (or press Launch Sparring Drill) to begin a safe live-action bout. Land a basic strike, trigger a signature power, lock on to your sparring partner, and dodge-roll.',
    rewardGold: 75,
    controlHints: [
      {
        actionId: 'attack',
        label: 'Weapon Strike',
        keyboardFallback: 'J / Click',
        ps5Fallback: '□ Square',
        note: 'Fast primary blade or melee combo',
      },
      {
        actionId: 'power1',
        label: 'Signature Power',
        keyboardFallback: 'K',
        ps5Fallback: 'R1',
        note: 'Unleash class or Fruit power (L / R2 for slot 2)',
      },
      {
        actionId: 'dodge',
        label: 'Dodge Dash',
        keyboardFallback: 'U',
        ps5Fallback: '○ Circle',
        note: 'High-speed evade with invulnerability frames',
      },
      {
        actionId: 'aimToggle',
        label: 'Target Lock / Aim',
        keyboardFallback: 'R / Tab',
        ps5Fallback: 'R3',
        note: 'Snap camera onto your target or toggle free-aim',
      },
    ],
    objectives: [
      { id: 'start_spar', label: 'Engage the Corsair Sparring Dummy' },
      { id: 'land_strike', label: 'Land a weapon strike' },
      { id: 'use_power', label: 'Unleash a signature power' },
      { id: 'dodge_roll', label: 'Execute a dodge dash' },
      { id: 'toggle_lock', label: 'Toggle Target Lock-On' },
    ],
  },
  {
    id: 'board_and_sail',
    order: 4,
    kicker: 'Mission 04 of 04 · Open Sea Graduation',
    title: 'Board Ship & Sail North',
    brief: 'Board the Dawnbreaker at the north pier and sail across the channel to Windward Cay.',
    popupBody:
      'You are ready for Suncrest Sea! Walk down to the northern pier and press Interact to board the Dawnbreaker, then raise sails and steer north toward Windward Cay — or use the Sail to Windward Cay helm shortcut once aboard.',
    rewardGold: 100,
    controlHints: [
      {
        actionId: 'ultimateInteract',
        label: 'Board / Disembark Ship',
        keyboardFallback: 'F',
        ps5Fallback: '△ Triangle',
        note: 'Step aboard the Dawnbreaker at the north pier',
      },
      {
        actionId: 'sailUp',
        label: 'Raise / Trim Sails',
        keyboardFallback: 'W / S',
        ps5Fallback: 'D-Pad ↑ / ↓',
        note: 'Shift sail gear from Stopped to Half or Full',
      },
      {
        label: 'Steer Rudder',
        keyboardFallback: 'A / D',
        ps5Fallback: 'L-Stick',
        note: 'Carve north toward Windward Cay Lighthouse',
      },
      {
        actionId: 'navalFire',
        label: 'Fire Cannons (At Sea)',
        keyboardFallback: 'J / Click',
        ps5Fallback: 'R2',
        note: 'Broadside enemy raiders once you reach open water',
      },
    ],
    objectives: [
      { id: 'board_ship', label: 'Board the Dawnbreaker at the north pier' },
      { id: 'sail_north', label: 'Raise sails & set course for Windward Cay' },
    ],
  },
];

export interface TutorialState {
  active: boolean;
  completed: boolean;
  skipped: boolean;
  missionIndex: number;
  popupOpen: boolean;
  completedObjectives: Record<TutorialObjectiveId, boolean>;
  distanceMoved: number;
  cameraDeltaAccum: number;
  sailedDistance: number;
  totalBonusGoldEarned: number;
}

export function createEmptyObjectivesMap(): Record<TutorialObjectiveId, boolean> {
  return {
    move_around: false,
    rotate_camera: false,
    jump_or_sprint: false,
    gather_supply: false,
    start_spar: false,
    land_strike: false,
    use_power: false,
    dodge_roll: false,
    toggle_lock: false,
    board_ship: false,
    sail_north: false,
  };
}

export function createInitialTutorialState(active: boolean, completed = false): TutorialState {
  return {
    active,
    completed,
    skipped: false,
    missionIndex: 0,
    popupOpen: active,
    completedObjectives: createEmptyObjectivesMap(),
    distanceMoved: 0,
    cameraDeltaAccum: 0,
    sailedDistance: 0,
    totalBonusGoldEarned: 0,
  };
}

export function getCurrentTutorialMission(state: TutorialState): TutorialMissionSpec | null {
  if (!state.active) return null;
  return TUTORIAL_MISSIONS[state.missionIndex] ?? null;
}

export function isMissionComplete(
  state: TutorialState,
  mission: TutorialMissionSpec,
): boolean {
  return mission.objectives.every((obj) => state.completedObjectives[obj.id]);
}

export interface TutorialAdvanceResult {
  state: TutorialState;
  changed: boolean;
  missionCompleted: TutorialMissionSpec | null;
  tutorialFinished: boolean;
  rewardGold: number;
}

/**
 * Pure state machine reducer for live tutorial gameplay signals.
 * Advances objectives, auto-transitions missions, opens the next mission's control pop-up,
 * and signals graduation once Mission 4 completes.
 */
export function recordTutorialEvent(
  prev: TutorialState,
  event: TutorialSignalEvent,
): TutorialAdvanceResult {
  if (!prev.active) {
    return {
      state: prev,
      changed: false,
      missionCompleted: null,
      tutorialFinished: false,
      rewardGold: 0,
    };
  }

  const mission = getCurrentTutorialMission(prev);
  if (!mission) {
    return {
      state: prev,
      changed: false,
      missionCompleted: null,
      tutorialFinished: false,
      rewardGold: 0,
    };
  }

  const nextObjectives = { ...prev.completedObjectives };
  let distanceMoved = prev.distanceMoved;
  let cameraDeltaAccum = prev.cameraDeltaAccum;
  let sailedDistance = prev.sailedDistance;
  let changed = false;

  switch (event.type) {
    case 'moved': {
      const add = Math.max(0, event.amount ?? 1);
      distanceMoved += add;
      if (distanceMoved >= 1.2 && !nextObjectives.move_around) {
        nextObjectives.move_around = true;
        changed = true;
      }
      break;
    }
    case 'camera_rotated': {
      const add = Math.abs(event.amount ?? 0.4);
      cameraDeltaAccum += add;
      if (cameraDeltaAccum >= 0.14 && !nextObjectives.rotate_camera) {
        nextObjectives.rotate_camera = true;
        changed = true;
      }
      break;
    }
    case 'jumped_or_sprinted': {
      if (!nextObjectives.jump_or_sprint) {
        nextObjectives.jump_or_sprint = true;
        changed = true;
      }
      break;
    }
    case 'gathered_supply': {
      if (!nextObjectives.gather_supply) {
        nextObjectives.gather_supply = true;
        changed = true;
      }
      break;
    }
    case 'started_spar': {
      if (!nextObjectives.start_spar) {
        nextObjectives.start_spar = true;
        changed = true;
      }
      break;
    }
    case 'attacked_basic': {
      if (!nextObjectives.start_spar) {
        nextObjectives.start_spar = true;
        changed = true;
      }
      if (!nextObjectives.land_strike) {
        nextObjectives.land_strike = true;
        changed = true;
      }
      break;
    }
    case 'attacked_power': {
      if (!nextObjectives.start_spar) {
        nextObjectives.start_spar = true;
        changed = true;
      }
      if (!nextObjectives.use_power) {
        nextObjectives.use_power = true;
        changed = true;
      }
      break;
    }
    case 'dodged': {
      if (!nextObjectives.dodge_roll) {
        nextObjectives.dodge_roll = true;
        changed = true;
      }
      break;
    }
    case 'toggled_lock': {
      if (!nextObjectives.toggle_lock) {
        nextObjectives.toggle_lock = true;
        changed = true;
      }
      break;
    }
    case 'boarded_ship': {
      if (!nextObjectives.board_ship) {
        nextObjectives.board_ship = true;
        changed = true;
      }
      break;
    }
    case 'sailed_distance': {
      const add = Math.max(0, event.amount ?? 1);
      sailedDistance += add;
      if (sailedDistance >= 18 && !nextObjectives.sail_north) {
        nextObjectives.board_ship = true;
        nextObjectives.sail_north = true;
        changed = true;
      }
      break;
    }
    case 'docked_windward': {
      if (!nextObjectives.board_ship || !nextObjectives.sail_north) {
        nextObjectives.board_ship = true;
        nextObjectives.sail_north = true;
        changed = true;
      }
      break;
    }
  }

  let nextState: TutorialState = {
    ...prev,
    completedObjectives: nextObjectives,
    distanceMoved,
    cameraDeltaAccum,
    sailedDistance,
  };

  // Check whether the current active mission is now complete (and advance sequentially if subsequent ones are already satisfied)
  let completedMission: TutorialMissionSpec | null = null;
  let rewardGold = 0;
  let tutorialFinished = false;

  while (nextState.active) {
    const activeMission = getCurrentTutorialMission(nextState);
    if (!activeMission || !isMissionComplete(nextState, activeMission)) break;

    completedMission = activeMission;
    rewardGold += activeMission.rewardGold;
    changed = true;

    const nextIdx = nextState.missionIndex + 1;
    if (nextIdx >= TUTORIAL_MISSIONS.length) {
      tutorialFinished = true;
      nextState = {
        ...nextState,
        active: false,
        completed: true,
        popupOpen: false,
        totalBonusGoldEarned: nextState.totalBonusGoldEarned + activeMission.rewardGold,
      };
      break;
    } else {
      nextState = {
        ...nextState,
        missionIndex: nextIdx,
        popupOpen: true,
        totalBonusGoldEarned: nextState.totalBonusGoldEarned + activeMission.rewardGold,
      };
    }
  }

  // Only report state mutation when either an objective/mission changed or numeric accumulators meaningfully moved
  const accumChanged =
    distanceMoved !== prev.distanceMoved ||
    cameraDeltaAccum !== prev.cameraDeltaAccum ||
    sailedDistance !== prev.sailedDistance;

  return {
    state: changed || accumChanged ? nextState : prev,
    changed,
    missionCompleted: completedMission,
    tutorialFinished,
    rewardGold,
  };
}

export function dismissTutorialPopupState(prev: TutorialState): TutorialState {
  if (!prev.popupOpen) return prev;
  return { ...prev, popupOpen: false };
}

export function reopenTutorialPopupState(prev: TutorialState): TutorialState {
  if (!prev.active || prev.popupOpen) return prev;
  return { ...prev, popupOpen: true };
}

export function skipTutorialState(prev: TutorialState): TutorialState {
  return {
    ...prev,
    active: false,
    completed: true,
    skipped: true,
    popupOpen: false,
  };
}

export function loadTutorialCompleted(): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    return window.localStorage.getItem(TUTORIAL_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function saveTutorialCompleted(completed: boolean): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    if (completed) {
      window.localStorage.setItem(TUTORIAL_STORAGE_KEY, '1');
    } else {
      window.localStorage.removeItem(TUTORIAL_STORAGE_KEY);
    }
  } catch {
    // Ignore storage failures in sandboxed browsers
  }
}

/**
 * Generates the dedicated Tutorial Island ("Corsair's Cove — Training Atoll")
 * located cleanly in the open southern strait directly south of Windward Cay (0, 0, 225).
 * Kept separate from db.islands[0..4] so the 5-island Suncrest Sea campaign schema and
 * all existing seed/save tests remain 100% intact.
 */
export function createTutorialIsland(): IslandData {
  return {
    id: TUTORIAL_ISLAND_ID,
    name: "Corsair's Cove",
    seaRegion: 'Suncrest Strait · Training Atoll',
    biome: 'tropical-cove',
    seasonProfile: {
      mode: 'single',
      primarySeason: 'spring',
      label: 'Sunlit Training Atoll',
    },
    zones: [
      {
        id: 'cc-harbor-beach',
        name: 'Training Pier & Sandy Quay',
        offsetX: 0,
        offsetZ: -22,
        radius: 24,
        season: 'spring',
        stealthRisk: 'low',
        temptationTags: ['gold'],
        description:
          'Calm northern beach facing straight across the strait toward Windward Cay’s lighthouse.',
      },
      {
        id: 'cc-sparring-courtyard',
        name: 'Quartermaster Sparring Ring',
        offsetX: 12,
        offsetZ: 4,
        radius: 22,
        season: 'spring',
        stealthRisk: 'low',
        temptationTags: ['duel', 'gold'],
        description:
          'Open flat training courtyard ringed with lantern posts, supply crates, and sparring dummies.',
      },
    ],
    dangerLevel: 1,
    factionControl: 'allied',
    controllingFactionId: 'straw-corsairs',
    reputation: 60,
    taxRate: 0,
    seed: 2026,
    radius: 44,
    maxElevation: 9.5,
    travelPosition: { ...TUTORIAL_ISLAND_POS },
    // North-facing dock pointing straight at Windward Cay across the 80m channel
    dockOffset: { x: 0, z: -40, yaw: Math.PI },
    landingZoneOffset: { x: 0, z: -18 },
    hasCraftingBench: false,
    hasCookingPot: false,
    hasBuildZone: false,
    encounterId: TUTORIAL_ENCOUNTER_ID,
    enemySpawnOffset: { x: 14, z: 4 },
    description:
      'A peaceful sunlit pirate training atoll south of Windward Cay with a north launch pier, supply beach, and sparring ring.',
    palette: {
      sand: '#edd7a1',
      grass: '#58a85e',
      rock: '#827c72',
      foliage: '#2f8a52',
      accent: '#f0be59',
    },
    landmarks: [
      {
        id: TUTORIAL_LANDMARK_ID,
        name: "Corsair's Watchtower Beacon",
        type: 'lighthouse',
        description: 'A weathered timber watchtower overlooking the southern strait toward Windward Cay.',
        offsetX: 0,
        offsetZ: 22,
        xpReward: 40,
      },
    ],
    buildings: [
      {
        id: 'b-tut-boathouse',
        name: 'Quartermaster Boathouse',
        kind: 'workshop',
        offsetX: -18,
        offsetZ: 10,
        rotationY: 0.45,
      },
    ],
    resources: [
      {
        id: TUTORIAL_RESOURCE_ID,
        itemId: 'driftwood',
        label: 'Harbor Supply Crate',
        offsetX: -12,
        offsetZ: -6,
        yieldQty: 3,
      },
      {
        id: 'res-tut-herb',
        itemId: 'sea-herb',
        label: 'Cove Training Herbs',
        offsetX: -6,
        offsetZ: 14,
        yieldQty: 2,
      },
    ],
    chests: [
      {
        id: TUTORIAL_CHEST_ID,
        name: 'Quartermaster Starter Chest',
        offsetX: -14,
        offsetZ: 2,
        goldReward: 45,
        loot: [
          { itemId: 'sea-herb', qty: 2 },
          { itemId: 'driftwood', qty: 2 },
        ],
      },
    ],
    questHooks: [],
  };
}

export function createTutorialSparEnemy(): EnemyData {
  return {
    id: 'enemy-tutorial-dummy',
    name: 'Quartermaster Sparring Dummy',
    factionId: 'straw-corsairs',
    archetype: 'bruiser',
    dangerTier: 1,
    stats: {
      hp: 190,
      maxHp: 190,
      stamina: 60,
      maxStamina: 60,
      strength: 8,
      speed: 7,
      defense: 8,
      willpower: 6,
      powerMastery: 5,
      bounty: 10000,
    },
    attackDice: '1d4+1',
    attackRange: 2.6,
    xpReward: 45,
    goldDrop: 40,
    bountyIncrease: 10000,
    coatColor: '#8d5b32',
    accentColor: '#e7be5d',
    lootTable: [{ itemId: 'driftwood', qty: 1 }],
  };
}

export function createTutorialSparEncounter(): EncounterData {
  return {
    id: TUTORIAL_ENCOUNTER_ID,
    name: "Corsair's Cove Sparring Drill",
    islandId: TUTORIAL_ISLAND_ID,
    description:
      'A safe open-world sparring drill against the wooden Quartermaster Dummy to practice strikes, powers, target lock, and dodging.',
    enemyIds: ['enemy-tutorial-dummy'],
    victoryReputationGain: 5,
    bountyReward: 10000,
  };
}
