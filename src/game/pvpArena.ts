/**
 * ============================================================================
 * PURE PVP BATTLE ARENA ENGINE (1v1 / 2v2 / 3v3 · Open-World & D&D Turn-Based)
 * ============================================================================
 * Standalone skirmish builder decoupled from campaign saves, progression,
 * gold, bounty, and story beats so players can freely test all 8 fighting
 * styles, team synergies, and combat feel presets.
 */

import {
  ClassKitData,
  CrewMemberData,
  EncounterData,
  EnemyAIArchetype,
  EnemyData,
  IslandData,
  WeaponData,
  resolveFightingStyle,
} from '../data/schema';
import {
  CombatCoverPoint,
  CombatState,
  Combatant,
  RngFn,
  isPositionInCover,
  rollD20,
  statToModifier,
} from './combatEngine';
import {
  OpenWorldEnemy,
  OpenWorldFightState,
  computeDodgeProfile,
  createInitialClassResource,
  getClassKitByStyle,
  getClassKitForFighter,
} from './openWorldCombat';
import { CombatFeelPresetId } from './variations';
import { WEAPON_REACH, resolveWeaponReachClass } from './meleeStrike';
import {
  ARENA_POWERUP_RESPAWN_SECONDS,
  PVP_ARENA_HP_MULTIPLIER,
  spawnInitialArenaPowerUps,
} from './arenaMechanics';

export { PVP_ARENA_HP_MULTIPLIER };

export type PvpFormat = '1v1' | '2v2' | '3v3';
export type PvpCombatMode = 'open-world' | 'turn-based';
export type PvpOpponentControl = 'ai' | 'local-2p';
export type PvpArenaStageId = 'windward-clearing' | 'saltspire-plaza' | 'cinderwake-ring';

export interface PvpArenaStage {
  id: PvpArenaStageId;
  name: string;
  islandId: string;
  subtitle: string;
  /** Offset from island center onto flat, unobstructed fighting ground */
  offsetX: number;
  offsetZ: number;
  coverOffsets: Array<{ dx: number; dz: number; label: string }>;
}

export interface PvpMatchConfig {
  format: PvpFormat;
  combatMode: PvpCombatMode;
  opponentControl: PvpOpponentControl;
  feelPreset: CombatFeelPresetId;
  stageId: PvpArenaStageId;
  teamACrewIds: string[];
  teamBCrewIds: string[];
}

export interface PvpMatchResult {
  winner: 'teamA' | 'teamB';
  format: PvpFormat;
  combatMode: PvpCombatMode;
  opponentControl: PvpOpponentControl;
  feelPreset: CombatFeelPresetId;
  stageName: string;
  roundsOrSeconds: number;
  teamASurvivors: number;
  teamBSurvivors: number;
  teamSize: number;
  teamALabels: string[];
  teamBLabels: string[];
}

export const PVP_FORMAT_SIZE: Record<PvpFormat, number> = {
  '1v1': 1,
  '2v2': 2,
  '3v3': 3,
};

export const PVP_ARENA_STAGES: PvpArenaStage[] = [
  {
    id: 'windward-clearing',
    name: 'Windward Harbor Clearing',
    islandId: 'windward-cay',
    subtitle: 'Open coastal meadow · clear sightlines',
    offsetX: 0,
    offsetZ: -8,
    coverOffsets: [
      { dx: -4.8, dz: 1.8, label: 'Harbor Crates' },
      { dx: 4.8, dz: -1.8, label: 'Driftwood Timber' },
    ],
  },
  {
    id: 'saltspire-plaza',
    name: 'Saltspire Bastion Plaza',
    islandId: 'saltspire-outpost',
    subtitle: 'Stone courtyard · flanking cover',
    offsetX: 0,
    offsetZ: -6,
    coverOffsets: [
      { dx: -5.2, dz: 0, label: 'Bastion Pillar' },
      { dx: 5.2, dz: 0, label: 'Cannon Bulkhead' },
      { dx: 0, dz: 4.2, label: 'Stone Parapet' },
    ],
  },
  {
    id: 'cinderwake-ring',
    name: 'Cinderwake Basalt Ring',
    islandId: 'cinderwake-reef',
    subtitle: 'Volcanic ridge · close-quarters brawl',
    offsetX: 0,
    offsetZ: -6,
    coverOffsets: [
      { dx: -4.4, dz: -2.2, label: 'Basalt Slab' },
      { dx: 4.4, dz: 2.2, label: 'Obsidian Spire' },
    ],
  },
];

export const DEFAULT_PVP_CONFIG: PvpMatchConfig = {
  format: '1v1',
  combatMode: 'open-world',
  opponentControl: 'ai',
  feelPreset: 'balanced',
  stageId: 'windward-clearing',
  teamACrewIds: ['capt-rowan'],
  teamBCrewIds: ['kaelen-voss'],
};

export function getPvpArenaStage(stageId: PvpArenaStageId): PvpArenaStage {
  return PVP_ARENA_STAGES.find((s) => s.id === stageId) ?? PVP_ARENA_STAGES[0];
}

export function getPvpStageCenter(
  stage: PvpArenaStage,
  islands: IslandData[],
  getGroundHeight: (x: number, z: number) => number,
): { x: number; y: number; z: number } {
  const island = islands.find((i) => i.id === stage.islandId) ?? islands[0];
  const baseX = (island?.travelPosition.x ?? 0) + (island?.landingZoneOffset.x ?? 0);
  const baseZ = (island?.travelPosition.z ?? 0) + (island?.landingZoneOffset.z ?? 0);
  const x = baseX + stage.offsetX;
  const z = baseZ + stage.offsetZ;
  const y = Math.max(0.5, getGroundHeight(x, z));
  return { x, y, z };
}

/** Resize a team's crew ID list cleanly to match 1v1 (1), 2v2 (2), or 3v3 (3). */
export function resizeTeamSelection(
  currentIds: string[],
  targetSize: number,
  allCrewIds: string[],
  fallbackOffset = 0,
): string[] {
  const valid = currentIds.filter((id) => allCrewIds.includes(id)).slice(0, targetSize);
  const out = [...valid];
  let cursor = fallbackOffset;
  let guard = 0;
  while (out.length < targetSize && allCrewIds.length > 0 && guard < 32) {
    const candidate = allCrewIds[cursor % allCrewIds.length];
    if (!out.includes(candidate) || allCrewIds.length < targetSize) {
      out.push(candidate);
    }
    cursor += 1;
    guard += 1;
  }
  return out;
}

/** Generate a fresh randomized matchup of distinct fighting styles for rapid feel-testing. */
export function randomizePvpMatchup(
  format: PvpFormat,
  allCrewIds: string[],
  rng: RngFn = Math.random,
): { teamACrewIds: string[]; teamBCrewIds: string[] } {
  const size = PVP_FORMAT_SIZE[format];
  const pool = [...allCrewIds];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const teamACrewIds = pool.slice(0, size);
  const remaining = pool.slice(size);
  const teamBCrewIds =
    remaining.length >= size
      ? remaining.slice(0, size)
      : resizeTeamSelection(remaining, size, allCrewIds, size);
  return { teamACrewIds, teamBCrewIds };
}

/**
 * Clone chosen crew IDs into fresh full-HP arena combatants.
 * Preserves unique IDs even if the player selects duplicate styles on the same team.
 */
export function buildPvpTeamRoster(
  crewIds: string[],
  teamTag: 'a' | 'b',
  crewDb: CrewMemberData[],
): CrewMemberData[] {
  const seenCount: Record<string, number> = {};
  return crewIds.map((cid, idx) => {
    const base = crewDb.find((c) => c.id === cid) ?? crewDb[idx % crewDb.length];
    const occ = (seenCount[base.id] ?? 0) + 1;
    seenCount[base.id] = occ;
    const isTeamA = teamTag === 'a';
    const uniqueId = isTeamA
      ? occ === 1
        ? base.id
        : `${base.id}__a${occ}`
      : `pvp-b-${idx}-${base.id}`;
    const displayName = occ > 1 ? `${base.name} #${occ}` : base.name;
    const arenaMaxHp = Math.round(base.stats.maxHp * PVP_ARENA_HP_MULTIPLIER);
    return {
      ...base,
      id: uniqueId,
      name: displayName,
      recruited: isTeamA,
      stats: {
        ...base.stats,
        maxHp: arenaMaxHp,
        hp: arenaMaxHp,
        stamina: base.stats.maxStamina,
      },
      appearance: { ...base.appearance },
      skills: [...base.skills],
    };
  });
}

function mapKitToEnemyArchetype(kit?: ClassKitData): EnemyAIArchetype {
  if (!kit) return 'rusher';
  if (kit.engagementBand === 'long' || kit.engagementBand === 'mid') {
    return 'ranged';
  }
  if (kit.id === 'keel-bulwark' || kit.id === 'hearth-striker') {
    return 'bruiser';
  }
  if (kit.id === 'twin-tide-bladesman' || kit.id === 'shanty-weaver') {
    return 'flanker';
  }
  return 'rusher';
}

export function createPvpEncounterMeta(
  config: PvpMatchConfig,
  stage: PvpArenaStage,
): EncounterData {
  return {
    id: `pvp-${config.format}-${stage.id}`,
    name: `PvP Arena · ${config.format.toUpperCase()} (${stage.name})`,
    islandId: stage.islandId,
    description: 'Standalone PvP combat sandbox outside campaign progression.',
    enemyIds: config.teamBCrewIds,
    victoryReputationGain: 0,
    bountyReward: 0,
  };
}

/**
 * Compute symmetric Team A & Team B spawn coordinates facing each other across the arena clearing.
 */
export function computePvpSpawnLayout(params: {
  center: { x: number; y: number; z: number };
  teamASize: number;
  teamBSize: number;
  getGroundHeight: (x: number, z: number) => number;
}): {
  teamAPositions: Array<{ x: number; y: number; z: number }>;
  teamBPositions: Array<{ x: number; y: number; z: number }>;
  coverPoints: CombatCoverPoint[];
} {
  const { center, teamASize, teamBSize, getGroundHeight } = params;
  const spread = 3.2;

  const teamAPositions = Array.from({ length: teamASize }, (_, idx) => {
    const offset = (idx - (teamASize - 1) / 2) * spread;
    const x = center.x + offset;
    const z = center.z + 5.6;
    return { x, y: Math.max(0.45, getGroundHeight(x, z)), z };
  });

  const teamBPositions = Array.from({ length: teamBSize }, (_, idx) => {
    const offset = (idx - (teamBSize - 1) / 2) * spread;
    const x = center.x + offset;
    const z = center.z - 5.6;
    return { x, y: Math.max(0.45, getGroundHeight(x, z)), z };
  });

  const coverPoints: CombatCoverPoint[] = [
    {
      x: center.x - 4.8,
      y: Math.max(0.45, getGroundHeight(center.x - 4.8, center.z + 1.2)),
      z: center.z + 1.2,
      radius: 1.5,
      label: 'West Barricade',
    },
    {
      x: center.x + 4.8,
      y: Math.max(0.45, getGroundHeight(center.x + 4.8, center.z - 1.2)),
      z: center.z - 1.2,
      radius: 1.5,
      label: 'East Barricade',
    },
  ];

  return { teamAPositions, teamBPositions, coverPoints };
}

/**
 * Build a pure Open-World PvP fight where Team B rivals mirror the exact stats,
 * reach, weapon dice, and visual silhouettes of the selected Crew / Fighting Styles.
 */
export function buildPvpOpenWorldFight(params: {
  config: PvpMatchConfig;
  stage: PvpArenaStage;
  center: { x: number; y: number; z: number };
  teamA: CrewMemberData[];
  teamB: CrewMemberData[];
  weaponsDb: WeaponData[];
  classKitsDb?: ClassKitData[];
  getGroundHeight: (x: number, z: number) => number;
}): {
  fight: OpenWorldFightState;
  teamAPositions: Array<{ x: number; y: number; z: number }>;
  coverPoints: CombatCoverPoint[];
} {
  const { config, stage, center, teamA, teamB, weaponsDb, classKitsDb, getGroundHeight } = params;
  const activeFighter = teamA[0];
  const layout = computePvpSpawnLayout({
    center,
    teamASize: teamA.length,
    teamBSize: teamB.length,
    getGroundHeight,
  });

  const dodgeProfile = computeDodgeProfile(activeFighter.stats.speed, config.feelPreset);
  const classResources: OpenWorldFightState['classResources'] = {};
  for (const m of teamA) {
    const kit = getClassKitForFighter(m, classKitsDb);
    classResources[m.id] = createInitialClassResource(kit);
  }

  const enemies: OpenWorldEnemy[] = teamB.map((rival, idx) => {
    const pos = layout.teamBPositions[idx] ?? layout.teamBPositions[0];
    const styleId = resolveFightingStyle(rival);
    const kit = getClassKitByStyle(styleId, classKitsDb);
    const weapon = weaponsDb.find((w) => w.id === rival.weaponId);
    const reachClass = resolveWeaponReachClass(weapon, kit);
    const meleeReach = WEAPON_REACH[reachClass] ?? 2.8;
    const isRangedStyle = kit.engagementBand === 'long' || kit.engagementBand === 'mid';
    const attackRange = isRangedStyle
      ? Math.max(7.5, Math.min(13, weapon?.range ?? 9))
      : Math.max(2.6, meleeReach + 0.35);

    return {
      id: rival.id,
      sourceId: rival.id,
      name: `${rival.name} (${kit.name})`,
      archetype: mapKitToEnemyArchetype(kit),
      hp: rival.stats.maxHp,
      maxHp: rival.stats.maxHp,
      defense: rival.stats.defense,
      strength: rival.stats.strength,
      speed: rival.stats.speed,
      attackDice: weapon?.damageDice ?? '1d8+2',
      attackRange,
      x: pos.x,
      y: pos.y,
      z: pos.z,
      yaw: 0, // facing south (+Z) toward Team A
      attackCooldown: 1.4 + idx * 0.45,
      telegraphTimer: 0,
      hitFlashTimer: 0,
      statuses: [],
      coatColor: rival.appearance.coatColor,
      accentColor: rival.appearance.accentColor,
      xpReward: 0,
      goldDrop: 0,
      bountyIncrease: 0,
      lootTable: [],
      fightingStyle: styleId,
      role: rival.role,
      weaponId: rival.weaponId,
    };
  });

  const encounter = createPvpEncounterMeta(config, stage);
  const activeKit = getClassKitForFighter(activeFighter, classKitsDb);

  const fight: OpenWorldFightState = {
    encounterId: encounter.id,
    encounterName: encounter.name,
    islandId: stage.islandId,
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
        id: `pvp-ow-start-${Date.now()}`,
        timestamp: Date.now(),
        actorName: 'PvP Arena',
        label: `${config.format.toUpperCase()} · ${activeKit.name}`,
        total: enemies.length,
        detail: `Pure PvP ${config.format.toUpperCase()} on ${stage.name} (HP ×${PVP_ARENA_HP_MULTIPLIER} · Smash Power-Ups Active!).`,
      },
    ],
    vfxPulses: [],
    victoryRewardClaimed: false,
    isPvpArena: true,
    arenaCenter: { ...center },
    bloodSplatters: [],
    hitPopups: [],
    powerUps: spawnInitialArenaPowerUps({ center, count: 3, getGroundHeight }),
    powerUpSpawnTimer: ARENA_POWERUP_RESPAWN_SECONDS,
    fighterBuffs: {},
  };

  return { fight, teamAPositions: layout.teamAPositions, coverPoints: layout.coverPoints };
}

/**
 * Build a pure D&D Turn-Based PvP CombatState where BOTH Team A (party) and
 * Team B (enemy) are full fighting-style combatants with their own kits,
 * class resources, weapon dice, and tactical positions.
 */
export function buildPvpTurnBasedCombat(params: {
  config: PvpMatchConfig;
  stage: PvpArenaStage;
  center: { x: number; y: number; z: number };
  teamA: CrewMemberData[];
  teamB: CrewMemberData[];
  weaponsDb: WeaponData[];
  classKitsDb?: ClassKitData[];
  getGroundHeight: (x: number, z: number) => number;
  rng?: RngFn;
}): CombatState {
  const { config, stage, center, teamA, teamB, weaponsDb, classKitsDb, getGroundHeight } = params;
  const rng = params.rng ?? Math.random;
  const layout = computePvpSpawnLayout({
    center,
    teamASize: teamA.length,
    teamBSize: teamB.length,
    getGroundHeight,
  });

  const stageCoverPoints: CombatCoverPoint[] =
    stage.coverOffsets.length > 0
      ? stage.coverOffsets.map((c) => ({
          x: center.x + c.dx,
          y: Math.max(0.45, getGroundHeight(center.x + c.dx, center.z + c.dz)),
          z: center.z + c.dz,
          radius: 1.5,
          label: c.label,
        }))
      : layout.coverPoints;

  const combatants: Combatant[] = [];
  const feed: CombatState['diceFeed'] = [];

  const mapCrewToCombatant = (
    member: CrewMemberData,
    team: 'party' | 'enemy',
    pos: { x: number; y: number; z: number },
    idx: number,
  ) => {
    const styleId = resolveFightingStyle(member);
    const kit = getClassKitByStyle(styleId, classKitsDb);
    const weapon = weaponsDb.find((w) => w.id === member.weaponId);
    const initD20 = rollD20(rng);
    const initMod = statToModifier(member.stats.speed);
    const kitPowerIds = [kit.basicPowerId, ...kit.signaturePowerIds, kit.burstPowerId];

    const combatant: Combatant = {
      id: team === 'party' ? `party-${member.id}` : `rival-${idx}-${member.id}`,
      sourceId: member.id,
      name: team === 'party' ? member.name : `${member.name} [B]`,
      team,
      role: member.role,
      archetype: team === 'enemy' ? mapKitToEnemyArchetype(kit) : undefined,
      fightingStyle: styleId,
      classKitId: kit.id,
      classResource: createInitialClassResource(kit),
      powerCooldowns: {},
      riposteArmed: false,
      markedTargetId: null,
      hp: member.stats.maxHp,
      maxHp: member.stats.maxHp,
      stamina: member.stats.maxStamina,
      maxStamina: member.stats.maxStamina,
      strength: member.stats.strength,
      speed: member.stats.speed,
      defense: member.stats.defense,
      willpower: member.stats.willpower,
      powerMastery: member.stats.powerMastery,
      initiative: initD20 + initMod,
      position: pos,
      movementLeft: Math.max(6, Math.round(member.stats.speed * 0.65)),
      maxMovement: Math.max(6, Math.round(member.stats.speed * 0.65)),
      actionAvailable: true,
      bonusAvailable: true,
      reactionAvailable: true,
      weaponId: member.weaponId,
      attackDice: weapon?.damageDice ?? '1d8+2',
      attackRange: weapon?.range ?? 3.2,
      skills: kitPowerIds,
      statuses: [],
      coatColor: member.appearance.coatColor,
      accentColor: member.appearance.accentColor,
      inCover: isPositionInCover(pos, stageCoverPoints),
      xpReward: 0,
      goldDrop: 0,
      bountyIncrease: 0,
      lootTable: [],
    };
    combatants.push(combatant);
    feed.push({
      id: `pvp-init-${team}-${idx}-${Date.now()}`,
      timestamp: Date.now(),
      actorName: combatant.name,
      label: `Initiative (${kit.name})`,
      d20: initD20,
      modifier: initMod,
      total: combatant.initiative,
      detail: `${team === 'party' ? 'Team A' : 'Team B'} rolled d20(${initD20}) + ${initMod} = ${combatant.initiative}`,
    });
  };

  teamA.forEach((m, idx) =>
    mapCrewToCombatant(m, 'party', layout.teamAPositions[idx] ?? layout.teamAPositions[0], idx),
  );
  teamB.forEach((m, idx) =>
    mapCrewToCombatant(m, 'enemy', layout.teamBPositions[idx] ?? layout.teamBPositions[0], idx),
  );

  combatants.sort((a, b) => {
    if (b.initiative !== a.initiative) return b.initiative - a.initiative;
    return a.team === 'party' ? -1 : 1;
  });

  const firstActor = combatants[0];
  const firstOpposing = combatants.find((c) => c.team !== firstActor.team && c.hp > 0);
  const encounter = createPvpEncounterMeta(config, stage);

  return {
    encounterId: encounter.id,
    encounterName: encounter.name,
    islandId: stage.islandId,
    arenaKind: 'island',
    arenaCenter: { ...center },
    round: 1,
    turnIndex: 0,
    combatants,
    coverPoints: stageCoverPoints,
    selectedTargetId: firstOpposing?.id ?? null,
    selectedPowerId: null,
    moveMode: false,
    diceFeed: feed.slice(-14),
    detonatedThisRound: {},
    activeZones: [],
    tauntActorId: null,
    tauntTurnsLeft: 0,
    isPvp: true,
    pvpOpponentControl: config.opponentControl,
    bloodSplatters: [],
    hitPopups: [],
    powerUps: spawnInitialArenaPowerUps({ center, count: 3, getGroundHeight, rng }),
    powerUpSpawnRound: 2,
    outcome: 'ongoing',
  };
}

/** Helper to look up synthetic EnemyData fallback for a PvP Team B crew fighter during mode handoff */
export function buildSyntheticEnemyTemplatesFromCrew(
  crewDb: CrewMemberData[],
  weaponsDb: WeaponData[],
  classKitsDb?: ClassKitData[],
): EnemyData[] {
  return crewDb.map((m) => {
    const styleId = resolveFightingStyle(m);
    const kit = getClassKitByStyle(styleId, classKitsDb);
    const weapon = weaponsDb.find((w) => w.id === m.weaponId);
    return {
      id: m.id,
      name: m.name,
      factionId: 'rival-pirates',
      archetype: mapKitToEnemyArchetype(kit),
      dangerTier: 2,
      stats: { ...m.stats },
      attackDice: weapon?.damageDice ?? '1d8+2',
      attackRange: weapon?.range ?? 3.2,
      xpReward: 0,
      goldDrop: 0,
      bountyIncrease: 0,
      coatColor: m.appearance.coatColor,
      accentColor: m.appearance.accentColor,
      lootTable: [],
    };
  });
}
