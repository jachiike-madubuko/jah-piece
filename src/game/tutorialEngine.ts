import type { EncounterData, EnemyData, IslandData } from '../data/schema';
import type { ControlActionId } from './controlBindings';

export const TUTORIAL_ISLAND_ID = 'corsair-cove';
export const TUTORIAL_ENCOUNTER_ID = 'enc-rd-alvida';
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
    title: "Deck Legs on Alvida's Ship",
    brief: 'Jahffy wakes on Alvida\'s deck. Walk the planks, look around, and test a jump.',
    popupBody:
      "Jahffy starts alone on Alvida's ship. Practice moving, looking around, and jumping on the deck. You can skip this tutorial anytime.",
    rewardGold: 40,
    controlHints: [
      {
        label: 'Move Character',
        keyboardFallback: 'W A S D',
        ps5Fallback: 'L-Stick',
        note: 'Walk the deck planks',
      },
      {
        label: 'Look / Orbit Camera',
        keyboardFallback: 'Mouse / Q E',
        ps5Fallback: 'R-Stick',
        note: 'Swing the camera across the ship',
      },
      {
        actionId: 'jump',
        label: 'Jump',
        keyboardFallback: 'Space',
        ps5Fallback: '✕ Cross',
        note: 'Tap once to jump; hold Shift / L3 to sprint',
      },
      {
        actionId: 'sprint',
        label: 'Sprint',
        keyboardFallback: 'Shift',
        ps5Fallback: 'L3',
        note: 'Dash faster across the deck',
      },
    ],
    objectives: [
      { id: 'move_around', label: 'Walk around the ship deck' },
      { id: 'rotate_camera', label: 'Pan or rotate the camera view' },
      { id: 'jump_or_sprint', label: 'Jump or sprint across the deck' },
    ],
  },
  {
    id: 'gather_interact',
    order: 2,
    kicker: 'Mission 02 of 04 · Cabin Boy',
    title: 'Meet Koby',
    brief: 'Find Koby, held by Alvida, and press Interact.',
    popupBody:
      'Koby is held on this ship by Alvida. Walk up to him and press Interact to talk. Nearby crates still show a prompt, but Koby is the one who matters.',
    rewardGold: 50,
    controlHints: [
      {
        actionId: 'interact',
        label: 'Interact / Talk',
        keyboardFallback: 'F',
        ps5Fallback: 'Touchpad',
        note: 'Talk to Koby, open crates, and board a boat',
      },
      {
        label: 'Open Menus / Map',
        keyboardFallback: 'M / Esc',
        ps5Fallback: 'Options',
        note: 'Inspect the sea map or remap controls',
      },
    ],
    objectives: [
      { id: 'gather_supply', label: 'Talk to Koby (Interact)' },
    ],
  },
  {
    id: 'combat_sparring',
    order: 3,
    kicker: 'Mission 03 of 04 · Iron Mace',
    title: 'Fight Alvida',
    brief: 'Start the deck skirmish and test strikes, powers, target lock, and dodge. Flee is allowed.',
    popupBody:
      'Alvida and her pirates hold the deck. Land a basic strike, trigger a signature power, lock on, and dodge. This is an open-world fight, so you can flee and try again.',
    rewardGold: 75,
    controlHints: [
      {
        actionId: 'attack',
        label: 'Weapon Strike',
        keyboardFallback: 'J / Click',
        ps5Fallback: '□ Square',
        note: 'Fast primary strike',
      },
      {
        actionId: 'power1',
        label: 'Signature Power',
        keyboardFallback: 'K',
        ps5Fallback: 'R1',
        note: 'Unleash Gomu or another Fruit power',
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
        note: 'Snap camera onto Alvida or toggle free-aim',
      },
    ],
    objectives: [
      { id: 'start_spar', label: 'Engage Alvida and her pirates' },
      { id: 'land_strike', label: 'Land a weapon strike' },
      { id: 'use_power', label: 'Unleash a signature power' },
      { id: 'dodge_roll', label: 'Execute a dodge dash' },
      { id: 'toggle_lock', label: 'Toggle Target Lock-On' },
    ],
  },
  {
    id: 'board_and_sail',
    order: 4,
    kicker: 'Mission 04 of 04 · Found Boat',
    title: 'Leave on a Found Boat',
    brief: 'Take the Found Rowboat off Alvida\'s ship and sail toward Windward Cay.',
    popupBody:
      'Koby points Jahffy to a Found Rowboat. Board it, raise sails, and steer toward Windward Cay, or use the leave shortcut once you are ready.',
    rewardGold: 100,
    controlHints: [
      {
        actionId: 'interact',
        label: 'Board / Disembark',
        keyboardFallback: 'F',
        ps5Fallback: 'Touchpad',
        note: 'Step onto the Found Rowboat',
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
        note: 'Carve toward Windward Cay',
      },
      {
        actionId: 'navalFire',
        label: 'Fire Cannons (At Sea)',
        keyboardFallback: 'J / Click',
        ps5Fallback: 'R2',
        note: 'The Found Rowboat has weak guns; sail first',
      },
    ],
    objectives: [
      { id: 'board_ship', label: 'Board the Found Rowboat' },
      { id: 'sail_north', label: 'Raise sails and leave Alvida\'s ship' },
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

export function createFoundRowboatShip(): {
  name: string;
  hull: number;
  maxHull: number;
  baseSpeed: number;
  cannonPower: number;
  upgradesInstalled: string[];
} {
  return {
    name: 'Found Rowboat',
    hull: 60,
    maxHull: 60,
    baseSpeed: 12,
    cannonPower: 6,
    upgradesInstalled: [],
  };
}

/**
 * Walkable first-run deck for Alvida's ship.
 * Save id stays `corsair-cove` so terrain, dock, and Escape exemption keep working.
 * Kept separate from db.islands so existing seed/save tests stay intact.
 */
export function createTutorialIsland(): IslandData {
  return {
    id: TUTORIAL_ISLAND_ID,
    name: "Alvida's Ship",
    seaRegion: 'East Blue · Alvida Waters',
    biome: 'tropical-cove',
    seasonProfile: {
      mode: 'single',
      primarySeason: 'spring',
      label: "Alvida's Ship Deck",
    },
    zones: [
      {
        id: 'cc-harbor-beach',
        name: 'Stern Rail & Escape Skiff',
        offsetX: 0,
        offsetZ: -22,
        radius: 24,
        season: 'spring',
        stealthRisk: 'low',
        temptationTags: ['gold'],
        description:
          'The stern rail where a Found Rowboat waits after the fight with Alvida.',
      },
      {
        id: 'cc-sparring-courtyard',
        name: "Alvida's Main Deck",
        offsetX: 12,
        offsetZ: 4,
        radius: 22,
        season: 'spring',
        stealthRisk: 'low',
        temptationTags: ['duel', 'gold'],
        description:
          'Open deck planks where Alvida holds Koby and drills her pirate crew.',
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
    dockOffset: { x: 0, z: -40, yaw: Math.PI },
    landingZoneOffset: { x: 0, z: -18 },
    hasCraftingBench: false,
    hasCookingPot: false,
    hasBuildZone: false,
    encounterId: TUTORIAL_ENCOUNTER_ID,
    enemySpawnOffset: { x: 14, z: 4 },
    description:
      "Alvida's pirate ship, used as Jahffy's first-run tutorial deck. Koby is held here until the crew escapes on a Found Rowboat.",
    palette: {
      sand: '#c4a574',
      grass: '#8b5a2b',
      rock: '#6b4a32',
      foliage: '#5c4030',
      accent: '#c45c4a',
    },
    landmarks: [
      {
        id: TUTORIAL_LANDMARK_ID,
        name: "Alvida's Crow's Nest",
        type: 'lighthouse',
        description: "The lookout above Alvida's deck, facing the channel toward Windward Cay.",
        offsetX: 0,
        offsetZ: 22,
        xpReward: 40,
      },
    ],
    buildings: [
      {
        id: 'b-tut-boathouse',
        name: "Alvida's Cabin",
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
        label: 'Koby, held by Alvida',
        offsetX: -12,
        offsetZ: -6,
        yieldQty: 3,
      },
      {
        id: 'res-tut-herb',
        itemId: 'sea-herb',
        label: 'Deck Ration Crate',
        offsetX: -6,
        offsetZ: 14,
        yieldQty: 2,
      },
    ],
    chests: [
      {
        id: TUTORIAL_CHEST_ID,
        name: "Alvida's Deck Chest",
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

export function createTutorialAlvidaEnemies(): EnemyData[] {
  return [
    {
      id: 'enemy-alvida',
      name: 'Alvida',
      factionId: 'straw-corsairs',
      archetype: 'bruiser',
      dangerTier: 1,
      stats: {
        hp: 160,
        maxHp: 160,
        stamina: 60,
        maxStamina: 60,
        strength: 12,
        speed: 8,
        defense: 10,
        willpower: 8,
        powerMastery: 6,
        bounty: 5000000,
      },
      attackDice: '1d6+2',
      attackRange: 2.8,
      xpReward: 60,
      goldDrop: 50,
      bountyIncrease: 5000000,
      coatColor: '#c45c4a',
      accentColor: '#f0be59',
      lootTable: [{ itemId: 'driftwood', qty: 1 }],
    },
    {
      id: 'enemy-alvida-pirate-a',
      name: 'Alvida Pirate',
      factionId: 'straw-corsairs',
      archetype: 'rusher',
      dangerTier: 1,
      stats: {
        hp: 48,
        maxHp: 48,
        stamina: 50,
        maxStamina: 50,
        strength: 9,
        speed: 11,
        defense: 7,
        willpower: 5,
        powerMastery: 4,
        bounty: 10000,
      },
      attackDice: '1d4+1',
      attackRange: 2.5,
      xpReward: 20,
      goldDrop: 15,
      bountyIncrease: 10000,
      coatColor: '#8d5b32',
      accentColor: '#e7be5d',
      lootTable: [{ itemId: 'driftwood', qty: 1 }],
    },
    {
      id: 'enemy-alvida-pirate-b',
      name: 'Alvida Pirate',
      factionId: 'straw-corsairs',
      archetype: 'rusher',
      dangerTier: 1,
      stats: {
        hp: 48,
        maxHp: 48,
        stamina: 50,
        maxStamina: 50,
        strength: 9,
        speed: 11,
        defense: 7,
        willpower: 5,
        powerMastery: 4,
        bounty: 10000,
      },
      attackDice: '1d4+1',
      attackRange: 2.5,
      xpReward: 20,
      goldDrop: 15,
      bountyIncrease: 10000,
      coatColor: '#7a4a2a',
      accentColor: '#e7be5d',
      lootTable: [{ itemId: 'driftwood', qty: 1 }],
    },
  ];
}

export function createTutorialSparEncounter(): EncounterData {
  return {
    id: TUTORIAL_ENCOUNTER_ID,
    name: "Alvida's Deck Skirmish",
    islandId: TUTORIAL_ISLAND_ID,
    description:
      'Open-world fight against Alvida and her pirates. Jahffy can flee. Escape the Island does not start.',
    enemyIds: ['enemy-alvida', 'enemy-alvida-pirate-a', 'enemy-alvida-pirate-b'],
    victoryReputationGain: 5,
    bountyReward: 10000,
  };
}
