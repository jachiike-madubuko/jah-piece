/**
 * Practice arena: passive dummies for live-pad combat testing.
 * Reuses PvP stage spawn helpers and the tutorial dummy template.
 * Dummies stand still, take hits, flash on hit, and recover so a string can repeat.
 */

import type { ClassKitData, CrewMemberData, EncounterData, EnemyData, IslandData } from '../data/schema';
import {
  OpenWorldEnemy,
  OpenWorldFightState,
  computeDodgeProfile,
  createInitialClassResource,
  getClassKitForFighter,
} from './openWorldCombat';
import { createTutorialSparEnemy } from './tutorialEngine';
import { getPvpArenaStage, getPvpStageCenter } from './pvpArena';
import type { CombatFeelPresetId } from './variations';

export const PRACTICE_ARENA_ENCOUNTER_ID = 'practice-arena-dummies';
export const PRACTICE_DUMMY_COUNT = 3;
export const PRACTICE_DUMMY_RECOVER_SEC = 1.25;
export const PRACTICE_DUMMY_SOURCE_ID = 'enemy-practice-dummy';

export function isPracticeDummy(enemy: Pick<OpenWorldEnemy, 'isPracticeDummy' | 'sourceId'>): boolean {
  return Boolean(enemy.isPracticeDummy) || enemy.sourceId === PRACTICE_DUMMY_SOURCE_ID;
}

export function practiceDummyFightsBack(
  enemy: Pick<OpenWorldEnemy, 'isPracticeDummy' | 'sourceId'>,
): boolean {
  return !isPracticeDummy(enemy);
}

export function createPracticeDummyTemplate(): EnemyData {
  const spar = createTutorialSparEnemy();
  return {
    ...spar,
    id: PRACTICE_DUMMY_SOURCE_ID,
    name: 'Practice Dummy',
    stats: {
      ...spar.stats,
      hp: 240,
      maxHp: 240,
      bounty: 0,
    },
    xpReward: 0,
    goldDrop: 0,
    bountyIncrease: 0,
    lootTable: [],
  };
}

export function createPracticeEncounter(islandId: string): EncounterData {
  return {
    id: PRACTICE_ARENA_ENCOUNTER_ID,
    name: 'Practice Arena',
    islandId,
    description: 'Passive practice dummies for live-pad combat testing.',
    enemyIds: Array.from({ length: PRACTICE_DUMMY_COUNT }, () => PRACTICE_DUMMY_SOURCE_ID),
    victoryReputationGain: 0,
    bountyReward: 0,
  };
}

export function stepPracticeDummies(enemies: OpenWorldEnemy[], dt: number): OpenWorldEnemy[] {
  return enemies.map((enemy) => {
    if (!isPracticeDummy(enemy)) return enemy;
    if (enemy.hp > 0) {
      return {
        ...enemy,
        recoverTimer: 0,
        telegraphTimer: 0,
      };
    }
    const recoverTimer = (enemy.recoverTimer ?? 0) + dt;
    if (recoverTimer < PRACTICE_DUMMY_RECOVER_SEC) {
      return {
        ...enemy,
        hp: 0,
        recoverTimer,
        telegraphTimer: 0,
        kbVx: 0,
        kbVz: 0,
      };
    }
    return {
      ...enemy,
      hp: enemy.maxHp,
      recoverTimer: 0,
      hitFlashTimer: 0,
      statuses: [],
      x: enemy.homeX ?? enemy.x,
      z: enemy.homeZ ?? enemy.z,
      kbVx: 0,
      kbVz: 0,
      kbLift: 0,
      telegraphTimer: 0,
    };
  });
}

export function buildPracticeOpenWorldFight(params: {
  activeFighter: CrewMemberData;
  squad?: CrewMemberData[];
  classKitsDb?: ClassKitData[];
  islands: IslandData[];
  getGroundHeight: (x: number, z: number) => number;
  feelPreset?: CombatFeelPresetId;
}): {
  fight: OpenWorldFightState;
  playerPos: { x: number; y: number; z: number };
  playerYaw: number;
} {
  const stage = getPvpArenaStage('windward-clearing');
  const center = getPvpStageCenter(stage, params.islands, params.getGroundHeight);
  const dummyTpl = createPracticeDummyTemplate();
  const encounter = createPracticeEncounter(stage.islandId);
  const feelPreset = params.feelPreset ?? 'balanced';
  const dodgeProfile = computeDodgeProfile(params.activeFighter.stats.speed, feelPreset);
  const squad = params.squad && params.squad.length > 0 ? params.squad : [params.activeFighter];
  const classResources: OpenWorldFightState['classResources'] = {};
  for (const member of squad) {
    const kit = getClassKitForFighter(member, params.classKitsDb);
    classResources[member.id] = createInitialClassResource(kit);
  }

  const enemies: OpenWorldEnemy[] = Array.from({ length: PRACTICE_DUMMY_COUNT }, (_, idx) => {
    const offset = (idx - (PRACTICE_DUMMY_COUNT - 1) / 2) * 3.2;
    const x = center.x + offset;
    const z = center.z - 4.4;
    const y = Math.max(0.45, params.getGroundHeight(x, z));
    return {
      id: `practice-dummy-${idx}`,
      sourceId: dummyTpl.id,
      name: PRACTICE_DUMMY_COUNT > 1 ? `${dummyTpl.name} #${idx + 1}` : dummyTpl.name,
      archetype: dummyTpl.archetype,
      hp: dummyTpl.stats.maxHp,
      maxHp: dummyTpl.stats.maxHp,
      defense: dummyTpl.stats.defense,
      strength: dummyTpl.stats.strength,
      speed: 0,
      attackDice: '0d0',
      attackRange: 0,
      x,
      y,
      z,
      yaw: 0,
      attackCooldown: 999,
      telegraphTimer: 0,
      hitFlashTimer: 0,
      statuses: [],
      coatColor: dummyTpl.coatColor,
      accentColor: dummyTpl.accentColor,
      xpReward: 0,
      goldDrop: 0,
      bountyIncrease: 0,
      lootTable: [],
      isPracticeDummy: true,
      homeX: x,
      homeZ: z,
      recoverTimer: 0,
    };
  });

  const lead = enemies[0];
  const playerPos = {
    x: lead.x,
    y: Math.max(0.45, params.getGroundHeight(lead.x, lead.z + 1.8)),
    z: lead.z + 1.8,
  };

  const fight: OpenWorldFightState = {
    encounterId: encounter.id,
    encounterName: encounter.name,
    islandId: encounter.islandId,
    enemies,
    cooldowns: {},
    maxCooldowns: {},
    dodgeCharges: dodgeProfile.maxCharges,
    maxDodgeCharges: dodgeProfile.maxCharges,
    dodgeCooldownTimer: 0,
    dodgeCooldownDuration: dodgeProfile.cooldownSeconds,
    dodgeIframeTimer: 0,
    guardBuffTimer: 0,
    bolsterBuffTimer: 0,
    bracedBuffTimer: 0,
    classResources,
    playerStatuses: {},
    riposteArmed: {},
    detonationLockouts: {},
    playerPrimerWindows: {},
    activeCharge: null,
    activeZones: [],
    tauntCrewId: null,
    tauntTimer: 0,
    markedBy: {},
    elapsedFightTime: 0,
    lastSkillTimestamp: {},
    aimFeedbackCue: null,
    aimFeedbackTimer: 0,
    diceFeed: [
      {
        id: `practice-ow-start-${Date.now()}`,
        timestamp: Date.now(),
        actorName: 'Practice Arena',
        label: 'Passive dummies',
        total: enemies.length,
        detail: 'Dummies stand still, take hits, and recover so a string can be repeated.',
      },
    ],
    vfxPulses: [],
    victoryRewardClaimed: true,
    isPracticeArena: true,
    arenaCenter: { ...center },
    hitPopups: [],
  };

  return { fight, playerPos, playerYaw: Math.PI };
}
