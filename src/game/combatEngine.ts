import classKitsJson from '../data/classKits.json';
import {
  ClassKitData,
  ClassResourceRuntime,
  CrewMemberData,
  EncounterData,
  EnemyAIArchetype,
  EnemyData,
  FightingStyleId,
  ItemData,
  PowerData,
  StatusEffectId,
  WeaponData,
  resolveFightingStyle,
} from '../data/schema';
import {
  ARENA_POWERUP_SPECS,
  ActiveArenaBuff,
  ArenaPowerUp,
  BloodSplatterMark,
  computeKnockbackImpulse,
  createBuffFromPowerUp,
  evaluateAiPowerUpTarget,
  getBuffDamageMultiplier,
  getBuffDamageReduction,
  resolveTurnBasedKnockbackPosition,
  spawnArenaPowerUp,
  tickActiveArenaBuffsTurn,
  upsertArenaBuff,
} from './arenaMechanics';
import {
  CombatHitPopup,
  appendCombatHitPopup,
  createCombatHitPopup,
  pruneCombatHitPopups,
} from './combatHitFeedback';
import {
  BOSS_ARCHETYPES,
  type BossArchetypeId,
  type TelegraphStyleId,
} from './variations';
import {
  BOSS_STAGGER_GAINS,
  BOSS_ULTIMATE_STYLES,
  BossEncounterRuntime,
  BossEntrySource,
  BossPhaseIndex,
  addBossStagger,
  addBossUltimate,
  applyBossPhaseTransition,
  armBossTelegraph,
  createBossEncounterRuntime,
  getBossBreakDamageMultiplier,
  getBossEffectiveDefenseShred,
  inferBossArchetypeId,
  isInsideBossTelegraph,
  pickNextBossTelegraph,
} from './bossEncounter';

const DEFAULT_CLASS_KITS = classKitsJson as ClassKitData[];

export const TURN_BASED_STATUS_TURNS: Record<StatusEffectId, number> = {
  burning: 2,
  stunned: 1,
  bolstered: 2,
  guarded: 2,
  bleeding: 2,
  primed: 2,
  marked: 2,
  resonating: 2,
  braced: 2,
};

function findKitForStyle(styleId: FightingStyleId, kitsDb?: ClassKitData[]): ClassKitData {
  const list = kitsDb && kitsDb.length > 0 ? kitsDb : DEFAULT_CLASS_KITS;
  return list.find((k) => k.id === styleId) ?? list[0];
}

function makeInitialResource(kit: ClassKitData): ClassResourceRuntime {
  return {
    id: kit.resource.id,
    label: kit.resource.label,
    kind: kit.resource.kind,
    value: Math.max(0, Math.min(kit.resource.max, kit.resource.start)),
    max: kit.resource.max,
    color: kit.resource.color,
    lastBeatTime: 0,
    decaying: false,
  };
}

function adjustResource(res: ClassResourceRuntime | undefined, delta: number): ClassResourceRuntime | undefined {
  if (!res) return undefined;
  return {
    ...res,
    value: Math.max(0, Math.min(res.max, Math.round((res.value + delta) * 100) / 100)),
  };
}

export interface CombatCoverPoint {
  x: number;
  y: number;
  z: number;
  radius: number;
  label: string;
}

export interface CombatZone {
  id: string;
  kind: 'storm' | 'barricade';
  x: number;
  y: number;
  z: number;
  radius: number;
  turnsLeft: number;
  ownerId: string;
  label: string;
}

export interface Combatant {
  id: string;
  sourceId: string;
  name: string;
  team: 'party' | 'enemy';
  archetype?: EnemyAIArchetype;
  role?: string;
  fightingStyle?: FightingStyleId;
  classKitId?: FightingStyleId;
  classResource?: ClassResourceRuntime;
  powerCooldowns?: Record<string, number>;
  riposteArmed?: boolean;
  markedTargetId?: string | null;
  isBoss?: boolean;
  bossArchetype?: BossArchetypeId;
  bossPhase?: BossPhaseIndex;
  bossAuraColor?: string;
  telegraphStyle?: TelegraphStyleId;
  hp: number;
  maxHp: number;
  stamina: number;
  maxStamina: number;
  strength: number;
  speed: number;
  defense: number;
  willpower: number;
  powerMastery: number;
  initiative: number;
  position: { x: number; y: number; z: number };
  movementLeft: number;
  maxMovement: number;
  actionAvailable: boolean;
  bonusAvailable: boolean;
  reactionAvailable: boolean;
  weaponId?: string;
  attackDice: string;
  attackRange: number;
  skills: string[];
  statuses: Array<{ id: StatusEffectId; turnsLeft: number }>;
  coatColor: string;
  accentColor: string;
  inCover: boolean;
  xpReward?: number;
  goldDrop?: number;
  bountyIncrease?: number;
  lootTable?: Array<{ itemId: string; qty: number }>;
  activeBuffs?: ActiveArenaBuff[];
}

export interface DiceRollEntry {
  id: string;
  timestamp: number;
  actorName: string;
  label: string;
  d20?: number;
  modifier?: number;
  total: number;
  targetAc?: number;
  isCrit?: boolean;
  isMiss?: boolean;
  damage?: number;
  detail: string;
}

export interface ShipDeckHazard {
  id: string;
  kind: 'powder-keg' | 'swivel-gun';
  label: string;
  x: number;
  y: number;
  z: number;
  radius: number;
  damageDice: string;
  statusEffect?: StatusEffectId;
  used: boolean;
}

export interface BoardingDeckMeta {
  enemyShipName: string;
  enemyShipClass: string;
  enemyFaction: 'navy' | 'rival' | 'hunter' | 'legendary';
  barrageHits: number;
  barrageDamageRatio: number;
  enemyHpPenaltyPct: number;
  partyInitiativeBonus: number;
  inflictOpeningBurn: boolean;
  deckHazards: ShipDeckHazard[];
  remainingFleetShips: number;
  // Black Flag Boarding Routine enhancements
  openSeaVesselId?: string;
  isPirateHunter?: boolean;
  preBoardingSwivelShots?: number;
  enemyMorale?: number;
  maxEnemyMorale?: number;
  flagCutRequired?: boolean;
  flagCutDone?: boolean;
}

export interface PendingCombatAction {
  kind: 'direct' | 'aoe';
  powerId: string | null;
  label: string;
  range: number;
  aoeRadius: number;
}

export interface CombatState {
  encounterId: string;
  encounterName: string;
  islandId: string;
  arenaKind?: 'island' | 'ship-deck';
  boardingShipName?: string;
  boardingEnemyShipId?: string;
  boardingMeta?: BoardingDeckMeta;
  arenaCenter: { x: number; y: number; z: number };
  round: number;
  turnIndex: number;
  combatants: Combatant[];
  coverPoints: CombatCoverPoint[];
  selectedTargetId: string | null;
  selectedPowerId: string | null;
  pendingAction?: PendingCombatAction | null;
  aoeHoverPoint?: { x: number; z: number } | null;
  moveMode: boolean;
  diceFeed: DiceRollEntry[];
  detonatedThisRound?: Record<string, boolean>;
  activeZones?: CombatZone[];
  tauntActorId?: string | null;
  tauntTurnsLeft?: number;
  isPvp?: boolean;
  pvpOpponentControl?: 'ai' | 'local-2p';
  bloodSplatters?: BloodSplatterMark[];
  hitPopups?: CombatHitPopup[];
  powerUps?: ArenaPowerUp[];
  powerUpSpawnRound?: number;
  /** Boss Encounter Mode overlay runtime (no separate AppPhase; omitted on ship-deck boarding) */
  bossEncounter?: BossEncounterRuntime | null;
  outcome: 'ongoing' | 'victory' | 'defeat';
  victorySummary?: {
    xpGained: number;
    goldGained: number;
    bountyGained: number;
    loot: Array<{ itemId: string; qty: number }>;
  };
}

export type RngFn = () => number;

let rollSeq = 1;

export function rollD20(rng: RngFn = Math.random): number {
  return Math.floor(rng() * 20) + 1;
}

/** Parse and roll standard D&D dice expressions like "2d6+4" or "1d8+3" */
export function rollDiceExpression(expr: string, rng: RngFn = Math.random): { total: number; rolls: number[]; bonus: number } {
  const cleaned = expr.trim().toLowerCase();
  const match = cleaned.match(/^(\d+)d(\d+)([+-]\d+)?$/);
  if (!match) {
    return { total: 4, rolls: [4], bonus: 0 };
  }
  const count = Number(match[1]);
  const sides = Number(match[2]);
  const bonus = match[3] ? Number(match[3]) : 0;
  if (count <= 0 || sides <= 0) {
    return { total: Math.max(0, bonus), rolls: [], bonus };
  }
  const rolls: number[] = [];
  let sum = 0;
  for (let i = 0; i < count; i++) {
    const r = Math.floor(rng() * sides) + 1;
    rolls.push(r);
    sum += r;
  }
  return { total: Math.max(1, sum + bonus), rolls, bonus };
}

export function statToModifier(statValue: number): number {
  return Math.floor((statValue - 10) / 2);
}

export function hasStatus(c: Combatant, status: StatusEffectId): boolean {
  return c.statuses.some((s) => s.id === status && s.turnsLeft > 0);
}

export function isPositionInCover(pos: { x: number; z: number }, coverPoints: CombatCoverPoint[]): boolean {
  return coverPoints.some((cp) => Math.hypot(pos.x - cp.x, pos.z - cp.z) <= cp.radius + 1.6);
}

export function getEffectiveDefense(target: Combatant): number {
  let ac = target.defense;
  if (target.inCover) ac += 3;
  if (hasStatus(target, 'guarded')) ac += 3;
  if (hasStatus(target, 'stunned')) ac -= 2;
  return ac;
}

export function getHeightAdvantage(attacker: Combatant, defender: Combatant): {
  attackBonus: number;
  damageBonus: number;
  hasAdvantage: boolean;
} {
  const deltaY = attacker.position.y - defender.position.y;
  if (deltaY >= 0.9) {
    return { attackBonus: 2, damageBonus: 2, hasAdvantage: true };
  }
  return { attackBonus: 0, damageBonus: 0, hasAdvantage: false };
}

export type ShipDeckZone =
  | 'dawnbreaker'
  | 'gangplank'
  | 'enemy-main-deck'
  | 'enemy-quarterdeck';

/**
 * Clamps any world (x, z) point onto the valid walkable planks of the twin grappled warships
 * (Dawnbreaker south deck, twin timber gangplanks, enemy warship north main deck, or raised
 * enemy quarterdeck at y = 2.45 for genuine High Ground +2 tactical advantage).
 */
export function clampPointToShipDeck(
  wx: number,
  wz: number,
  center: { x: number; y: number; z: number },
): { x: number; y: number; z: number; zone: ShipDeckZone } {
  const lx = wx - center.x;
  const lz = wz - center.z;
  const mainDeckY = center.y;

  // North ship: Enemy Warship deck (z in [-6.8, -2.0], x in [-6.5, +7.6])
  if (lz <= -1.9) {
    const cx = Math.max(-6.4, Math.min(7.5, lx));
    const cz = Math.max(-6.7, Math.min(-2.1, lz));
    const onQuarterdeck = cx >= 4.9;
    return {
      x: center.x + cx,
      y: onQuarterdeck ? mainDeckY + 1.0 : mainDeckY,
      z: center.z + cz,
      zone: onQuarterdeck ? 'enemy-quarterdeck' : 'enemy-main-deck',
    };
  }

  // South ship: Dawnbreaker deck (z in [+2.0, +6.6], x in [-6.2, +5.8])
  if (lz >= 1.9) {
    const cx = Math.max(-6.1, Math.min(5.7, lx));
    const cz = Math.max(2.1, Math.min(6.4, lz));
    const onStern = cx <= -5.2;
    return {
      x: center.x + cx,
      y: onStern ? mainDeckY + 0.8 : mainDeckY,
      z: center.z + cz,
      zone: 'dawnbreaker',
    };
  }

  // Middle gap: Twin timber boarding gangplanks centered at x = -2.8 and x = +2.8 (width 2.2)
  const plankCenterX = lx < 0 ? -2.8 : 2.8;
  const cx = Math.max(plankCenterX - 0.95, Math.min(plankCenterX + 0.95, lx));
  const cz = Math.max(-2.1, Math.min(2.1, lz));
  return {
    x: center.x + cx,
    y: mainDeckY,
    z: center.z + cz,
    zone: 'gangplank',
  };
}

export function createCombatState(params: {
  encounter: EncounterData;
  party: CrewMemberData[];
  enemiesDb: EnemyData[];
  weaponsDb: WeaponData[];
  classKitsDb?: ClassKitData[];
  arenaCenter: { x: number; y: number; z: number };
  coverPoints: CombatCoverPoint[];
  getGroundHeight: (x: number, z: number) => number;
  arenaKind?: 'island' | 'ship-deck';
  boardingShipName?: string;
  boardingEnemyShipId?: string;
  partyStrengthBonus?: number;
  boardingMeta?: Omit<BoardingDeckMeta, 'deckHazards'>;
  entrySource?: BossEntrySource;
  rivalCrewId?: string | null;
  allowFlee?: boolean;
  rng?: RngFn;
}): CombatState {
  const rng = params.rng ?? Math.random;
  const combatants: Combatant[] = [];
  const feed: DiceRollEntry[] = [];
  const isShipDeck = params.arenaKind === 'ship-deck';
  const partyStrBonus = params.partyStrengthBonus ?? 0;
  const partyInitBonus = isShipDeck ? (params.boardingMeta?.partyInitiativeBonus ?? 0) : 0;
  const enemyHpPenaltyPct = isShipDeck ? (params.boardingMeta?.enemyHpPenaltyPct ?? 0) : 0;
  const inflictOpeningBurn = isShipDeck ? Boolean(params.boardingMeta?.inflictOpeningBurn) : false;

  const deckHazards: ShipDeckHazard[] = isShipDeck
    ? [
        {
          id: 'hazard-powder-keg',
          kind: 'powder-keg',
          label: 'Ignite Enemy Powder Keg',
          x: params.arenaCenter.x - 2.4,
          y: params.arenaCenter.y,
          z: params.arenaCenter.z - 4.2,
          radius: 4.9,
          damageDice: '2d8+4',
          statusEffect: 'burning',
          used: false,
        },
        {
          id: 'hazard-swivel-gun',
          kind: 'swivel-gun',
          label: 'Fire Rail Swivel Grapeshot',
          x: params.arenaCenter.x + 2.8,
          y: params.arenaCenter.y,
          z: params.arenaCenter.z + 2.2,
          radius: 9.2,
          damageDice: '2d6+3',
          statusEffect: 'bleeding',
          used: false,
        },
      ]
    : [];

  if (isShipDeck && params.boardingMeta && enemyHpPenaltyPct > 0) {
    feed.push({
      id: `roll-${rollSeq++}`,
      timestamp: Date.now(),
      actorName: 'Dawnbreaker',
      label: 'Cannon Barrage Breach',
      total: enemyHpPenaltyPct,
      detail: `${params.boardingMeta.barrageHits} cannon barrage hit${params.boardingMeta.barrageHits === 1 ? '' : 's'} softened ${params.boardingMeta.enemyShipName}'s crew (-${enemyHpPenaltyPct}% HP, +${partyInitBonus} Party Init${inflictOpeningBurn ? ', deck ablaze!' : ''}).`,
    });
  }

  // Place party on south side of arena (or on Dawnbreaker's side of the lashed boarding deck)
  params.party.forEach((member, idx) => {
    const offsetX = (idx - (params.party.length - 1) / 2) * (isShipDeck ? 2.4 : 3.0);
    const rawPx = params.arenaCenter.x + offsetX;
    const rawPz = params.arenaCenter.z + (isShipDeck ? 3.8 : 5.5);
    const deckPos = isShipDeck ? clampPointToShipDeck(rawPx, rawPz, params.arenaCenter) : null;
    const px = deckPos ? deckPos.x : rawPx;
    const pz = deckPos ? deckPos.z : rawPz;
    const py = deckPos ? deckPos.y : Math.max(0.4, params.getGroundHeight(px, pz));
    const weapon = params.weaponsDb.find((w) => w.id === member.weaponId);
    const initRoll = rollD20(rng);
    const initMod = statToModifier(member.stats.speed) + partyInitBonus;
    const initTotal = initRoll + initMod;

    const styleId = resolveFightingStyle(member);
    const kit = findKitForStyle(styleId, params.classKitsDb);
    const kitSkills = [kit.basicPowerId, ...kit.signaturePowerIds, kit.burstPowerId];

    const c: Combatant = {
      id: `party-${member.id}`,
      sourceId: member.id,
      name: member.name,
      team: 'party',
      role: member.role,
      fightingStyle: styleId,
      classKitId: kit.id,
      classResource: makeInitialResource(kit),
      powerCooldowns: {},
      riposteArmed: false,
      markedTargetId: null,
      hp: Math.max(1, member.stats.hp),
      maxHp: member.stats.maxHp,
      stamina: member.stats.stamina,
      maxStamina: member.stats.maxStamina,
      strength: member.stats.strength + partyStrBonus,
      speed: member.stats.speed,
      defense: member.stats.defense,
      willpower: member.stats.willpower,
      powerMastery: member.stats.powerMastery,
      initiative: initTotal,
      position: { x: px, y: py, z: pz },
      movementLeft: Math.max(6, Math.round(member.stats.speed * 0.65)),
      maxMovement: Math.max(6, Math.round(member.stats.speed * 0.65)),
      actionAvailable: true,
      bonusAvailable: true,
      reactionAvailable: true,
      weaponId: member.weaponId,
      attackDice: weapon?.damageDice ?? '1d8+2',
      attackRange: weapon?.range ?? 3.2,
      skills: kitSkills,
      statuses: [],
      coatColor: member.appearance.coatColor,
      accentColor: member.appearance.accentColor,
      inCover: isPositionInCover({ x: px, z: pz }, params.coverPoints),
    };
    combatants.push(c);
    feed.push({
      id: `roll-${rollSeq++}`,
      timestamp: Date.now(),
      actorName: c.name,
      label: 'Initiative',
      d20: initRoll,
      modifier: initMod,
      total: initTotal,
      detail: `Rolled ${initRoll} ${initMod >= 0 ? '+' : ''}${initMod} = ${initTotal}${partyInitBonus > 0 ? ` (incl. +${partyInitBonus} Barrage Surprise)` : ''}`,
    });
  });

  // Place enemies on north side (or across the boarding planks on the enemy warship's deck)
  let quarterdeckClaimed = false;
  params.encounter.enemyIds.forEach((enemyId, idx) => {
    const template = params.enemiesDb.find((e) => e.id === enemyId) ?? params.enemiesDb[0];
    const placeOnQuarterdeck =
      isShipDeck &&
      !quarterdeckClaimed &&
      (template.archetype === 'ranged' || template.archetype === 'commander') &&
      params.encounter.enemyIds.length >= 2;
    if (placeOnQuarterdeck) quarterdeckClaimed = true;

    const offsetX = placeOnQuarterdeck
      ? 5.7
      : (idx - (params.encounter.enemyIds.length - 1) / 2) * (isShipDeck ? 2.5 : 3.5);
    const rawEx = params.arenaCenter.x + offsetX;
    const rawEz = params.arenaCenter.z - (isShipDeck ? (placeOnQuarterdeck ? 4.4 : 4.1) : template.archetype === 'ranged' ? 6.5 : 4.2);
    const deckPos = isShipDeck ? clampPointToShipDeck(rawEx, rawEz, params.arenaCenter) : null;
    const ex = deckPos ? deckPos.x : rawEx;
    const ez = deckPos ? deckPos.z : rawEz;
    const ey = deckPos
      ? deckPos.y
      : Math.max(0.4, params.getGroundHeight(ex, ez) + (template.archetype === 'ranged' ? 1.0 : 0));

    const initRoll = rollD20(rng);
    const initMod = statToModifier(template.stats.speed);
    const initTotal = initRoll + initMod;
    const startHp =
      enemyHpPenaltyPct > 0
        ? Math.max(6, Math.round(template.stats.maxHp * (1 - enemyHpPenaltyPct / 100)))
        : template.stats.maxHp;
    const openingStatuses: Array<{ id: StatusEffectId; turnsLeft: number }> =
      inflictOpeningBurn && idx === 0 ? [{ id: 'burning', turnsLeft: 2 }] : [];

    const inferredBossArchetype = !isShipDeck
      ? inferBossArchetypeId({
          encounterId: params.encounter.id,
          enemyId: template.id,
          enemyName: template.name,
          archetype: template.archetype,
        })
      : undefined;
    const bossSpec = inferredBossArchetype ? BOSS_ARCHETYPES[inferredBossArchetype] : undefined;

    const e: Combatant = {
      id: `enemy-${template.id}-${idx}`,
      sourceId: template.id,
      name: params.encounter.enemyIds.length > 2 ? `${template.name} #${idx + 1}` : template.name,
      team: 'enemy',
      archetype: template.archetype,
      isBoss: Boolean(bossSpec),
      bossArchetype: inferredBossArchetype,
      bossPhase: bossSpec ? 1 : undefined,
      bossAuraColor: bossSpec?.auraColor,
      telegraphStyle: bossSpec ? 'ring' : undefined,
      hp: startHp,
      maxHp: template.stats.maxHp,
      stamina: template.stats.maxStamina,
      maxStamina: template.stats.maxStamina,
      strength: template.stats.strength,
      speed: template.stats.speed,
      defense: template.stats.defense,
      willpower: template.stats.willpower,
      powerMastery: template.stats.powerMastery,
      initiative: initTotal,
      position: { x: ex, y: ey, z: ez },
      movementLeft: Math.max(5, Math.round(template.stats.speed * 0.6)),
      maxMovement: Math.max(5, Math.round(template.stats.speed * 0.6)),
      actionAvailable: true,
      bonusAvailable: true,
      reactionAvailable: true,
      attackDice: template.attackDice,
      attackRange: template.attackRange,
      skills: [],
      statuses: openingStatuses,
      coatColor: bossSpec?.coatColor ?? template.coatColor,
      accentColor: bossSpec?.accentColor ?? template.accentColor,
      inCover: isPositionInCover({ x: ex, z: ez }, params.coverPoints),
      xpReward: template.xpReward,
      goldDrop: template.goldDrop,
      bountyIncrease: template.bountyIncrease,
      lootTable: template.lootTable,
    };
    combatants.push(e);
    feed.push({
      id: `roll-${rollSeq++}`,
      timestamp: Date.now(),
      actorName: e.name,
      label: 'Initiative',
      d20: initRoll,
      modifier: initMod,
      total: initTotal,
      detail: `Rolled ${initRoll} ${initMod >= 0 ? '+' : ''}${initMod} = ${initTotal}${placeOnQuarterdeck ? ' (Enemy Quarterdeck)' : ''}`,
    });
  });

  // Sort highest initiative first; tie-break party before enemy
  combatants.sort((a, b) => {
    if (b.initiative !== a.initiative) return b.initiative - a.initiative;
    return a.team === 'party' ? -1 : 1;
  });

  const primaryBoss = !isShipDeck
    ? combatants.find((c) => c.team === 'enemy' && c.isBoss && c.bossArchetype)
    : undefined;
  const baseBossRt: BossEncounterRuntime | null = primaryBoss
    ? createBossEncounterRuntime({
        specId: primaryBoss.bossArchetype!,
        encounterId: params.encounter.id,
        entrySource: params.entrySource ?? 'exploration',
        arenaCenter: params.arenaCenter,
      })
    : null;
  const bossEncounter: BossEncounterRuntime | null = baseBossRt
    ? {
        ...baseBossRt,
        ...(params.rivalCrewId ? { rivalCrewId: params.rivalCrewId } : {}),
        ...(typeof params.allowFlee === 'boolean' ? { allowFlee: params.allowFlee } : {}),
      }
    : null;

  const firstEnemy = primaryBoss ?? combatants.find((c) => c.team === 'enemy');

  return {
    encounterId: params.encounter.id,
    encounterName: params.encounter.name,
    islandId: params.encounter.islandId,
    arenaKind: params.arenaKind ?? 'island',
    boardingShipName: params.boardingShipName,
    boardingEnemyShipId: params.boardingEnemyShipId,
    boardingMeta:
      isShipDeck && params.boardingMeta
        ? { ...params.boardingMeta, deckHazards }
        : isShipDeck
          ? {
              enemyShipName: params.boardingShipName ?? params.encounter.name,
              enemyShipClass: 'warship',
              enemyFaction: 'navy',
              barrageHits: 0,
              barrageDamageRatio: 0,
              enemyHpPenaltyPct: 0,
              partyInitiativeBonus: 0,
              inflictOpeningBurn: false,
              deckHazards,
              remainingFleetShips: 1,
            }
          : undefined,
    arenaCenter: params.arenaCenter,
    round: 1,
    turnIndex: 0,
    combatants,
    coverPoints: params.coverPoints,
    selectedTargetId: firstEnemy?.id ?? null,
    selectedPowerId: null,
    moveMode: false,
    diceFeed: feed.slice(-14),
    detonatedThisRound: {},
    activeZones: [],
    tauntActorId: null,
    tauntTurnsLeft: 0,
    bossEncounter,
    outcome: 'ongoing',
  };
}

export function getActiveCombatant(state: CombatState): Combatant {
  return state.combatants[state.turnIndex] ?? state.combatants[0];
}

export function evaluateOutcome(state: CombatState, encounter: EncounterData): CombatState {
  const livingParty = state.combatants.filter((c) => c.team === 'party' && c.hp > 0);
  const livingEnemies = state.combatants.filter((c) => c.team === 'enemy' && c.hp > 0);

  if (livingEnemies.length === 0) {
    const defeated = state.combatants.filter((c) => c.team === 'enemy');
    const xpGained = defeated.reduce((acc, e) => acc + (e.xpReward ?? 40), 0);
    const goldGained = defeated.reduce((acc, e) => acc + (e.goldDrop ?? 40), 0);
    const bountyGained = encounter.bountyReward + defeated.reduce((acc, e) => acc + (e.bountyIncrease ?? 150000), 0);
    const lootMap = new Map<string, number>();
    for (const e of defeated) {
      for (const l of e.lootTable ?? []) {
        lootMap.set(l.itemId, (lootMap.get(l.itemId) ?? 0) + l.qty);
      }
    }
    return {
      ...state,
      outcome: 'victory',
      victorySummary: {
        xpGained,
        goldGained,
        bountyGained,
        loot: Array.from(lootMap.entries()).map(([itemId, qty]) => ({ itemId, qty })),
      },
    };
  }

  if (livingParty.length === 0) {
    return { ...state, outcome: 'defeat' };
  }

  return state;
}

/** Move the active combatant toward a world point within remaining movement range */
export function moveCombatant(
  state: CombatState,
  targetX: number,
  targetZ: number,
  getGroundHeight: (x: number, z: number) => number,
  rng: RngFn = Math.random,
): CombatState {
  if (state.outcome !== 'ongoing') return state;
  const active = getActiveCombatant(state);
  if (!active || active.hp <= 0 || active.movementLeft <= 0.2) return state;

  const dx = targetX - active.position.x;
  const dz = targetZ - active.position.z;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.25) return state;

  const step = Math.min(dist, active.movementLeft);
  const rawNx = active.position.x + (dx / dist) * step;
  const rawNz = active.position.z + (dz / dist) * step;
  const clampedDeck =
    state.arenaKind === 'ship-deck'
      ? clampPointToShipDeck(rawNx, rawNz, state.arenaCenter)
      : null;
  const nx = clampedDeck ? clampedDeck.x : rawNx;
  const nz = clampedDeck ? clampedDeck.z : rawNz;
  const ny = clampedDeck ? clampedDeck.y : Math.max(0.4, getGroundHeight(nx, nz));

  const newFeed = [...state.diceFeed];
  let updatedCombatants = state.combatants.map((c) => ({ ...c, statuses: [...c.statuses] }));

  // Check Reaction Opportunity Strike if leaving melee reach of an opposing unit with reactionAvailable
  const actorIdx = updatedCombatants.findIndex((c) => c.id === active.id);
  for (let i = 0; i < updatedCombatants.length; i++) {
    const opp = updatedCombatants[i];
    if (opp.team === active.team || opp.hp <= 0 || !opp.reactionAvailable) continue;
    const prevDist = Math.hypot(active.position.x - opp.position.x, active.position.z - opp.position.z);
    const nextDist = Math.hypot(nx - opp.position.x, nz - opp.position.z);
    if (prevDist <= 3.1 && nextDist > 3.4) {
      opp.reactionAvailable = false;
      const d20 = rollD20(rng);
      const mod = statToModifier(opp.strength) + 1;
      const ac = getEffectiveDefense(updatedCombatants[actorIdx]);
      const hit = d20 === 20 || (d20 !== 1 && d20 + mod >= ac);
      let dmg = 0;
      if (hit) {
        dmg = Math.max(2, Math.floor(rollDiceExpression(opp.attackDice, rng).total * 0.7));
        updatedCombatants[actorIdx].hp = Math.max(0, updatedCombatants[actorIdx].hp - dmg);
      }
      newFeed.push({
        id: `roll-${rollSeq++}`,
        timestamp: Date.now(),
        actorName: opp.name,
        label: 'Reaction Strike',
        d20,
        modifier: mod,
        total: d20 + mod,
        targetAc: ac,
        isMiss: !hit,
        damage: dmg,
        detail: hit ? `Opportunity hit ${active.name} for ${dmg} DMG!` : `Opportunity strike missed ${active.name}.`,
      });
    }
  }

  let remainingPowerUps = [...(state.powerUps ?? [])];
  let nextMovePopups = pruneCombatHitPopups(state.hitPopups, Date.now());
  let updatedActor: Combatant = {
    ...updatedCombatants[actorIdx],
    position: { x: nx, y: ny, z: nz },
    movementLeft: Math.max(0, Number((active.movementLeft - step).toFixed(1))),
    inCover: isPositionInCover({ x: nx, z: nz }, state.coverPoints),
  };

  // Auto-collect any Arena Power-Up passed over or landed on during tactical movement!
  if (updatedActor.hp > 0 && remainingPowerUps.length > 0) {
    const startX = active.position.x;
    const startZ = active.position.z;
    const segDx = nx - startX;
    const segDz = nz - startZ;
    const segLenSq = segDx * segDx + segDz * segDz;

    const kept: ArenaPowerUp[] = [];
    for (const p of remainingPowerUps) {
      let t = 1;
      if (segLenSq > 0.001) {
        t = Math.max(0, Math.min(1, ((p.x - startX) * segDx + (p.z - startZ) * segDz) / segLenSq));
      }
      const closestX = startX + segDx * t;
      const closestZ = startZ + segDz * t;
      const distToPickup = Math.hypot(p.x - closestX, p.z - closestZ);

      if (distToPickup <= p.radius + 0.6) {
        const spec = ARENA_POWERUP_SPECS[p.kind];
        if (spec.healPct && spec.healPct > 0) {
          const healAmt = Math.max(12, Math.round(updatedActor.maxHp * spec.healPct));
          updatedActor.hp = Math.min(updatedActor.maxHp, updatedActor.hp + healAmt);
          updatedActor.statuses = updatedActor.statuses.filter(
            (s) => s.id !== 'burning' && s.id !== 'bleeding' && s.id !== 'stunned',
          );
          nextMovePopups = appendCombatHitPopup(
            nextMovePopups,
            createCombatHitPopup({
              pos: updatedActor.position,
              amount: healAmt,
              isHeal: true,
              rng,
            }),
          );
        }
        if (spec.resourceGainPct && updatedActor.classResource) {
          const gain = Math.max(1, Math.round(updatedActor.classResource.max * spec.resourceGainPct));
          updatedActor.classResource = adjustResource(updatedActor.classResource, gain);
        }
        if (spec.bonusTurnMove) {
          updatedActor.movementLeft = Number((updatedActor.movementLeft + spec.bonusTurnMove).toFixed(1));
        }
        const buff = createBuffFromPowerUp(p.kind);
        if (buff) {
          updatedActor.activeBuffs = upsertArenaBuff(updatedActor.activeBuffs, buff);
        }
        newFeed.push({
          id: `roll-${rollSeq++}`,
          timestamp: Date.now(),
          actorName: updatedActor.name,
          label: `POWER-UP · ${spec.shortLabel}`,
          total: spec.healPct ? Math.round(updatedActor.maxHp * spec.healPct) : spec.durationTurns,
          detail: `${updatedActor.name} claimed ${spec.name}! ${spec.description}`,
        });
      } else {
        kept.push(p);
      }
    }
    remainingPowerUps = kept;
  }

  updatedCombatants[actorIdx] = updatedActor;

  return {
    ...state,
    combatants: updatedCombatants,
    powerUps: remainingPowerUps,
    hitPopups: nextMovePopups,
    moveMode: false,
    diceFeed: newFeed.slice(-16),
  };
}

/** Execute a standard weapon attack or a tactical power against a target */
export function executeCombatAction(params: {
  state: CombatState;
  encounter: EncounterData;
  targetId: string;
  weapon?: WeaponData;
  power?: PowerData;
  rng?: RngFn;
}): CombatState {
  const { state, encounter, targetId, weapon, power } = params;
  const rng = params.rng ?? Math.random;
  if (state.outcome !== 'ongoing') return state;

  const combatants = state.combatants.map((c) => ({
    ...c,
    statuses: [...c.statuses],
    powerCooldowns: { ...(c.powerCooldowns ?? {}) },
    classResource: c.classResource ? { ...c.classResource } : undefined,
  }));
  const actor = combatants[state.turnIndex];
  const target = combatants.find((c) => c.id === targetId);
  if (!actor || actor.hp <= 0 || !target) return state;

  const isBonus = power?.actionType === 'bonus';
  if (isBonus && !actor.bonusAvailable) return state;
  if (!isBonus && !actor.actionAvailable) return state;

  const feed = [...state.diceFeed];

  // Enforce per-power turn-based cooldowns
  if (power) {
    const cdLeft = actor.powerCooldowns?.[power.id] ?? 0;
    if (cdLeft > 0) {
      feed.push({
        id: `roll-${rollSeq++}`,
        timestamp: Date.now(),
        actorName: actor.name,
        label: power.name,
        total: cdLeft,
        detail: `${power.name} is on cooldown (${cdLeft} turn${cdLeft === 1 ? '' : 's'} left).`,
      });
      return { ...state, diceFeed: feed.slice(-16) };
    }
  }

  // Enforce class resource cost
  const resCost = power?.turnBased?.resourceCost ?? 0;
  if (power && resCost > 0 && actor.classResource && actor.classResource.value < resCost) {
    feed.push({
      id: `roll-${rollSeq++}`,
      timestamp: Date.now(),
      actorName: actor.name,
      label: power.name,
      total: Math.floor(actor.classResource.value),
      detail: `Needs ${resCost} ${actor.classResource.label} (have ${Math.floor(actor.classResource.value)}).`,
    });
    return { ...state, diceFeed: feed.slice(-16) };
  }

  const staminaCost = power ? power.staminaCost : weapon?.staminaCost ?? 0;
  if (actor.stamina < staminaCost) return state;

  let nextCoverPoints = [...state.coverPoints];
  let nextZones = [...(state.activeZones ?? [])];
  const nextDetonated = { ...(state.detonatedThisRound ?? {}) };
  let nextTauntActorId = state.tauntActorId ?? null;
  let nextTauntTurnsLeft = state.tauntTurnsLeft ?? 0;

  const spendPowerCosts = () => {
    actor.stamina = Math.max(0, actor.stamina - staminaCost);
    if (isBonus) actor.bonusAvailable = false;
    else actor.actionAvailable = false;
    if (power) {
      if (resCost > 0 && actor.classResource) {
        actor.classResource = adjustResource(actor.classResource, -resCost);
      }
      const cd = power.turnBased?.cooldownTurns ?? 0;
      if (cd > 0) {
        actor.powerCooldowns = { ...(actor.powerCooldowns ?? {}), [power.id]: cd };
      }
    }
  };

  // Self-buff, utility, heal, barricade deployable, or unique mark power
  if (
    power &&
    (power.damageDice === '0d0' ||
      power.id === 'pwr-drydock-barricade' ||
      power.id === 'pwr-hunters-mark')
  ) {
    spendPowerCosts();
    const resGain = power.turnBased?.resourceGain ?? 0;
    if (resGain > 0 && actor.classResource) {
      actor.classResource = adjustResource(actor.classResource, resGain);
    }

    const details: string[] = [];

    if (power.id === 'pwr-hunters-mark') {
      // Unique concentration: clear previous mark from this actor before marking new target
      if (actor.markedTargetId) {
        const prev = combatants.find((c) => c.id === actor.markedTargetId);
        if (prev) {
          prev.statuses = prev.statuses.filter((s) => s.id !== 'marked');
        }
      }
      const markTarget =
        target.team !== actor.team && target.hp > 0
          ? target
          : combatants.find((c) => c.team !== actor.team && c.hp > 0) ?? target;
      markTarget.statuses = markTarget.statuses.filter((s) => s.id !== 'marked');
      markTarget.statuses.push({ id: 'marked', turnsLeft: TURN_BASED_STATUS_TURNS.marked });
      actor.markedTargetId = markTarget.id;
      details.push(`Marked ${markTarget.name} (+2 ally hit, unique concentration)`);
    } else if (power.id === 'pwr-riposte-stance') {
      actor.riposteArmed = true;
      actor.statuses = actor.statuses.filter((s) => s.id !== 'braced');
      actor.statuses.push({ id: 'braced', turnsLeft: TURN_BASED_STATUS_TURNS.braced });
      details.push('Riposte Armed (negates next incoming hit & counters) · BRACED');
    } else if (power.id === 'pwr-foresight-step') {
      actor.movementLeft += 4;
      actor.statuses = actor.statuses.filter((s) => s.id !== 'bolstered');
      actor.statuses.push({ id: 'bolstered', turnsLeft: TURN_BASED_STATUS_TURNS.bolstered });
      details.push('+4m tactical movement · BOLSTERED');
    } else if (power.id === 'pwr-brace-plate') {
      actor.statuses = actor.statuses.filter((s) => s.id !== 'guarded' && s.id !== 'braced');
      actor.statuses.push({ id: 'guarded', turnsLeft: TURN_BASED_STATUS_TURNS.guarded });
      actor.statuses.push({ id: 'braced', turnsLeft: TURN_BASED_STATUS_TURNS.braced });
      details.push('GUARDED (+3 AC) · BRACED (-30% dmg)');
    } else if (power.id === 'pwr-drydock-barricade') {
      const coverPt: CombatCoverPoint = {
        x: actor.position.x,
        y: actor.position.y,
        z: actor.position.z,
        radius: 2.2,
        label: 'Drydock Barricade',
      };
      nextCoverPoints = [...nextCoverPoints, coverPt];
      nextZones = [
        ...nextZones,
        {
          id: `zone-barricade-${Date.now()}`,
          kind: 'barricade',
          x: coverPt.x,
          y: coverPt.y,
          z: coverPt.z,
          radius: 2.2,
          turnsLeft: 3,
          ownerId: actor.id,
          label: 'Drydock Barricade',
        },
      ];
      for (const c of combatants) {
        c.inCover = isPositionInCover(c.position, nextCoverPoints);
        if (c.team === actor.team && c.hp > 0 && Math.hypot(c.position.x - coverPt.x, c.position.z - coverPt.z) <= 3.2) {
          c.statuses = c.statuses.filter((s) => s.id !== 'braced' && s.id !== 'guarded');
          c.statuses.push({ id: 'braced', turnsLeft: TURN_BASED_STATUS_TURNS.braced });
          c.statuses.push({ id: 'guarded', turnsLeft: TURN_BASED_STATUS_TURNS.guarded });
        }
      }
      details.push('Deployed Drydock Barricade cover (+3 AC, BRACED allies)');
    } else if (power.id === 'pwr-field-surgery') {
      const livingParty = combatants.filter((c) => c.team === actor.team && c.hp > 0);
      const pool = power.healAmount ?? 36;
      const perAlly = Math.max(8, Math.round(pool / Math.max(1, livingParty.length)));
      for (const ally of livingParty) {
        ally.hp = Math.min(ally.maxHp, ally.hp + perAlly);
        ally.statuses = ally.statuses.filter(
          (s) => s.id !== 'burning' && s.id !== 'bleeding' && s.id !== 'stunned',
        );
        ally.statuses = ally.statuses.filter((s) => s.id !== 'bolstered');
        ally.statuses.push({ id: 'bolstered', turnsLeft: TURN_BASED_STATUS_TURNS.bolstered });
      }
      details.push(`Party healed (+${perAlly} HP each, pool ${pool}), cleansed Burning/Bleeding/Stunned · BOLSTERED`);
    } else if (power.id === 'pwr-horizon-shanty') {
      const livingParty = combatants.filter((c) => c.team === actor.team && c.hp > 0);
      for (const ally of livingParty) {
        if (power.healAmount) {
          ally.hp = Math.min(ally.maxHp, ally.hp + power.healAmount);
        }
        ally.statuses = ally.statuses.filter((s) => s.id !== 'guarded' && s.id !== 'bolstered');
        ally.statuses.push({ id: 'guarded', turnsLeft: TURN_BASED_STATUS_TURNS.guarded });
        ally.statuses.push({ id: 'bolstered', turnsLeft: TURN_BASED_STATUS_TURNS.bolstered });
      }
      details.push(`Party fortified: +${power.healAmount ?? 10} HP · GUARDED + BOLSTERED`);
    } else if (power.id === 'pwr-order-iron-horizon') {
      const livingParty = combatants.filter((c) => c.team === actor.team && c.hp > 0);
      for (const ally of livingParty) {
        if (power.healAmount) {
          ally.hp = Math.min(ally.maxHp, ally.hp + power.healAmount);
        }
        ally.statuses = ally.statuses.filter((s) => s.id !== 'bolstered');
        ally.statuses.push({ id: 'bolstered', turnsLeft: TURN_BASED_STATUS_TURNS.bolstered });
      }
      details.push(`Formation Hold: +${power.healAmount ?? 6} HP & BOLSTERED (+3 hit)`);
    } else {
      // Standard heal / triage / tonic / buff
      const livingAllies = combatants.filter((c) => c.team === actor.team && c.hp > 0);
      const lowestAlly = [...livingAllies].sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0] ?? actor;
      const recipient = target.team === actor.team && target.hp > 0 ? target : lowestAlly;
      let healPopups = pruneCombatHitPopups(state.hitPopups, Date.now());
      if (power.healAmount) {
        recipient.hp = Math.min(recipient.maxHp, recipient.hp + power.healAmount);
        details.push(`${recipient.name} +${power.healAmount} HP`);
        healPopups = appendCombatHitPopup(
          healPopups,
          createCombatHitPopup({
            pos: recipient.position,
            amount: power.healAmount,
            power,
            isHeal: true,
            rng,
          }),
        );
      }
      if (power.id === 'pwr-triage-dart' || power.turnBased?.cleanseStatuses?.length) {
        const toCleanse = power.turnBased?.cleanseStatuses ?? ['burning', 'bleeding'];
        const hadDebuff = recipient.statuses.some((s) => toCleanse.includes(s.id));
        recipient.statuses = recipient.statuses.filter((s) => !toCleanse.includes(s.id));
        details.push(hadDebuff ? `Cleansed ${toCleanse.join('/')}` : 'Cleanse ready');
      }
      if (power.statusEffect) {
        recipient.statuses = recipient.statuses.filter((s) => s.id !== power.statusEffect);
        recipient.statuses.push({
          id: power.statusEffect,
          turnsLeft: TURN_BASED_STATUS_TURNS[power.statusEffect] ?? 2,
        });
        details.push(`Applied ${power.statusEffect.toUpperCase()}`);
      }

      feed.push({
        id: `roll-${rollSeq++}`,
        timestamp: Date.now(),
        actorName: actor.name,
        label: power.name,
        total: power.healAmount ?? 0,
        detail: details.length > 0 ? details.join(' · ') : `${actor.name} used ${power.name}.`,
      });

      return evaluateOutcome(
        {
          ...state,
          combatants,
          coverPoints: nextCoverPoints,
          activeZones: nextZones,
          bloodSplatters: [],
          hitPopups: healPopups,
          detonatedThisRound: nextDetonated,
          diceFeed: feed.slice(-16),
          selectedPowerId: null,
          pendingAction: null,
          aoeHoverPoint: null,
        },
        encounter,
      );
    }

    feed.push({
      id: `roll-${rollSeq++}`,
      timestamp: Date.now(),
      actorName: actor.name,
      label: power.name,
      total: power.healAmount ?? 0,
      detail: details.length > 0 ? details.join(' · ') : `${actor.name} used ${power.name}.`,
    });

    return evaluateOutcome(
      {
        ...state,
        combatants,
        coverPoints: nextCoverPoints,
        activeZones: nextZones,
        bloodSplatters: [],
        detonatedThisRound: nextDetonated,
        diceFeed: feed.slice(-16),
        selectedPowerId: null,
        pendingAction: null,
        aoeHoverPoint: null,
      },
      encounter,
    );
  }

  // Offensive attack (Weapon or Offensive Power)
  if (target.hp <= 0) return state;
  const range = power ? power.range : weapon?.range ?? actor.attackRange;
  const dist = Math.hypot(actor.position.x - target.position.x, actor.position.z - target.position.z);

  // Auto-step into range if movement remains (smooth BG3 feel!)
  if (dist > range) {
    const needed = dist - (range - 0.3);
    if (needed <= actor.movementLeft) {
      const ratio = needed / dist;
      const stepX = actor.position.x + (target.position.x - actor.position.x) * ratio;
      const stepZ = actor.position.z + (target.position.z - actor.position.z) * ratio;
      const deckPos =
        state.arenaKind === 'ship-deck'
          ? clampPointToShipDeck(stepX, stepZ, state.arenaCenter)
          : null;
      actor.position = deckPos
        ? { x: deckPos.x, y: deckPos.y, z: deckPos.z }
        : {
            ...actor.position,
            x: stepX,
            z: stepZ,
          };
      actor.movementLeft = Math.max(0, Number((actor.movementLeft - needed).toFixed(1)));
      actor.inCover = isPositionInCover(actor.position, nextCoverPoints);
    } else {
      feed.push({
        id: `roll-${rollSeq++}`,
        timestamp: Date.now(),
        actorName: actor.name,
        label: 'Out of Range',
        total: Math.round(dist),
        detail: `${target.name} is ${dist.toFixed(1)}m away (max reach ${(range + actor.movementLeft).toFixed(1)}m). Move closer or Dash.`,
      });
      return { ...state, diceFeed: feed.slice(-16) };
    }
  }

  spendPowerCosts();

  // Defender Riposte Reaction: negates incoming hit, deals counter damage, +1 Focus Edge!
  if (target.team !== actor.team && target.riposteArmed && target.reactionAvailable) {
    target.riposteArmed = false;
    target.reactionAvailable = false;
    const counterRoll = rollDiceExpression(target.attackDice, rng);
    const counterDmg = Math.max(4, counterRoll.total + Math.max(1, statToModifier(target.speed)));
    actor.hp = Math.max(0, actor.hp - counterDmg);
    if (target.classResource) {
      target.classResource = adjustResource(target.classResource, 1);
    }

    feed.push({
      id: `roll-${rollSeq++}`,
      timestamp: Date.now(),
      actorName: target.name,
      label: 'Riposte Counter',
      total: counterDmg,
      damage: counterDmg,
      detail: `${target.name} negated ${actor.name}'s ${power ? power.name : weapon?.name ?? 'attack'} (0 DMG) and countered for ${counterDmg} DMG (+1 Focus Edge)!`,
    });

    let nextSelectedTarget = state.selectedTargetId;
    if (actor.hp <= 0) {
      const nextEnemy = combatants.find((c) => c.team === 'enemy' && c.hp > 0);
      nextSelectedTarget = nextEnemy?.id ?? null;
    }

    return evaluateOutcome(
      {
        ...state,
        combatants,
        coverPoints: nextCoverPoints,
        activeZones: nextZones,
        detonatedThisRound: nextDetonated,
        selectedTargetId: nextSelectedTarget,
        selectedPowerId: null,
        pendingAction: null,
        aoeHoverPoint: null,
        diceFeed: feed.slice(-16),
      },
      encounter,
    );
  }

  const scalingStatVal = power
    ? actor[power.scalingStat]
    : weapon?.kind === 'ranged'
      ? actor.speed
      : actor.strength;

  const heightAdv = getHeightAdvantage(actor, target);
  const bolsterBonus = hasStatus(actor, 'bolstered') ? 3 : 0;
  const markedBonus = hasStatus(target, 'marked') ? 2 : 0;
  const weaponBonus = weapon?.attackBonus ?? 2;
  const attackMod = statToModifier(scalingStatVal) + weaponBonus + heightAdv.attackBonus + bolsterBonus + markedBonus;

  let nextBossEncounter = state.bossEncounter ?? null;
  const isBossTarget = Boolean(nextBossEncounter && target.team === 'enemy' && target.isBoss);
  const bossDefShred = isBossTarget && nextBossEncounter ? getBossEffectiveDefenseShred(nextBossEncounter) : 0;

  const d20 = rollD20(rng);
  const totalRoll = d20 + attackMod;
  const targetAc = Math.max(6, getEffectiveDefense(target) - bossDefShred);

  // Twin Eclipse expanded crit (19-20) when consuming riposteArmed
  let consumedRiposteCrit = false;
  if (power?.id === 'pwr-twin-eclipse' && actor.riposteArmed) {
    actor.riposteArmed = false;
    consumedRiposteCrit = true;
  }

  // Gilded Execution auto-crits ONLY when target is marked AND actor has High Ground
  const gildedAutoCrit =
    power?.id === 'pwr-gilded-execution' && hasStatus(target, 'marked') && heightAdv.hasAdvantage;

  const isCrit = gildedAutoCrit || d20 === 20 || (consumedRiposteCrit && d20 >= 19);
  const isHit = isCrit || (d20 !== 1 && totalRoll >= targetAc);

  let totalDamage = 0;
  let statusApplied: StatusEffectId | undefined;
  let detonatedStatus: StatusEffectId | null = null;
  let bracedReduced = false;
  let knockbackMoved = 0;
  let knockbackHeavy = false;
  let bossBreakApplied = false;
  let bossStaggerTriggered = false;
  let nextHitPopups = pruneCombatHitPopups(state.hitPopups, Date.now());

  if (isHit) {
    const diceExpr = power ? power.damageDice : weapon?.damageDice ?? actor.attackDice;
    const dmgRoll = rollDiceExpression(diceExpr, rng);
    const fuseDmg = !power && weapon?.fusedBonusDamage ? weapon.fusedBonusDamage : 0;
    totalDamage = dmgRoll.total + heightAdv.damageBonus + fuseDmg;

    // Primer -> Detonator once-per-round per target (+1 die cap)
    if (power?.detonatesStatuses?.length && !nextDetonated[target.id]) {
      const matched = power.detonatesStatuses.find((st) => hasStatus(target, st));
      if (matched) {
        detonatedStatus = matched;
        nextDetonated[target.id] = true;
        target.statuses = target.statuses.filter((s) => s.id !== matched);
        const bonusDieExpr = power.kitSlot === 'burst' ? '1d8' : '1d6';
        totalDamage += rollDiceExpression(bonusDieExpr, rng).total;
      }
    }

    // Apply Arena Power-Up Surge & Aegis multipliers + Boss Break 1.75x multiplier
    const atkBuffMult = getBuffDamageMultiplier(actor.activeBuffs);
    const tgtAegisRed = getBuffDamageReduction(target.activeBuffs);
    const bossBreakMult =
      isBossTarget && nextBossEncounter ? getBossBreakDamageMultiplier(nextBossEncounter) : 1.0;
    bossBreakApplied = bossBreakMult > 1.01;
    totalDamage = Math.max(
      1,
      Math.round(totalDamage * atkBuffMult * (1 - tgtAegisRed) * bossBreakMult),
    );

    if (isCrit) totalDamage = Math.round(totalDamage * 1.6);

    // Braced mitigation (-30% damage; Keel-Bulwark gains +15 Brace Integrity)
    if (hasStatus(target, 'braced')) {
      bracedReduced = true;
      totalDamage = Math.max(1, Math.round(totalDamage * 0.7));
      if (target.fightingStyle === 'keel-bulwark' && target.classResource) {
        target.classResource = adjustResource(target.classResource, 15);
      }
    }

    target.hp = Math.max(0, target.hp - totalDamage);

    // Grant turn-based resource on hit (power gain or standard weapon attack gain)
    const resGain = power?.turnBased?.resourceGain ?? (actor.team === 'party' && !power ? 1 : 0);
    if (resGain > 0 && actor.classResource) {
      const gainAmount =
        !power && actor.classResource.kind === 'meter'
          ? actor.fightingStyle === 'hearth-striker'
            ? 14
            : actor.fightingStyle === 'keel-bulwark'
              ? 12
              : 10
          : resGain;
      actor.classResource = adjustResource(actor.classResource, gainAmount);
    }

    statusApplied = power?.statusEffect ?? (!power ? weapon?.fusedStatus : undefined);
    if (statusApplied && target.hp > 0) {
      target.statuses = target.statuses.filter((s) => s.id !== statusApplied);
      target.statuses.push({
        id: statusApplied,
        turnsLeft: TURN_BASED_STATUS_TURNS[statusApplied] ?? 2,
      });
    }

    // Boss Encounter Mode: Stagger/Break, shared Ultimate Meter, and 3-phase transitions in Turn-Based!
    if (isBossTarget && nextBossEncounter && actor.team === 'party') {
      const isBurst = power?.kitSlot === 'burst';
      const isSignature = power?.kitSlot === 'sigA' || power?.kitSlot === 'sigB';
      let staggerGain = isBurst
        ? 10
        : isSignature
          ? BOSS_STAGGER_GAINS.signatureHit
          : BOSS_STAGGER_GAINS.basicHit;
      let ultGain = isBurst ? 8 : isSignature ? 6 : 3;
      if (statusApplied === 'primed' || statusApplied === 'marked') {
        staggerGain += BOSS_STAGGER_GAINS.primerApply;
        ultGain += 4;
      }
      if (detonatedStatus) {
        staggerGain += BOSS_STAGGER_GAINS.detonatorPayoff;
        ultGain += 10;
      }
      const stagRes = addBossStagger(nextBossEncounter, staggerGain, 'turn-based');
      nextBossEncounter = addBossUltimate(stagRes.runtime, ultGain);
      if (stagRes.breakOpened) {
        bossStaggerTriggered = true;
        feed.push({
          id: `roll-${rollSeq++}`,
          timestamp: Date.now(),
          actorName: target.name,
          label: 'STAGGER BREAK',
          total: 1,
          isCrit: true,
          detail: `${target.name} staggered! Next boss turn skipped; 1.75× damage & -4 DEF!`,
        });
      }
      if (target.hp > 0) {
        const phaseRes = applyBossPhaseTransition({
          runtime: nextBossEncounter,
          hp: target.hp,
          maxHp: target.maxHp,
          mode: 'turn-based',
          bossPos: { x: target.position.x, z: target.position.z },
        });
        nextBossEncounter = phaseRes.runtime;
        if (phaseRes.transitioned && phaseRes.newPhase) {
          target.bossPhase = nextBossEncounter.phaseIndex;
          feed.push({
            id: `roll-${rollSeq++}`,
            timestamp: Date.now(),
            actorName: target.name,
            label: `PHASE ${nextBossEncounter.phaseIndex}: ${phaseRes.newPhase.name}`,
            total: target.hp,
            isCrit: true,
            detail: `${target.name} entered Phase ${nextBossEncounter.phaseIndex} (${phaseRes.newPhase.name})!`,
          });
        }
      }
    }

    // Taunt from Keel-Bulwark strikes
    if (power && (power.id === 'pwr-hull-breaker' || power.id === 'pwr-halberd-drive')) {
      nextTauntActorId = actor.id;
      nextTauntTurnsLeft = 2;
    }

    // Universal Knockback Physics (heavier moves & low-HP Smash scaling send targets flying!)
    const hitPosSnapshot = { ...target.position };
    const kb = computeKnockbackImpulse({
      power,
      weapon,
      damage: totalDamage,
      targetHpAfter: target.hp,
      targetMaxHp: target.maxHp,
      isCrit,
      isTeamCombo: power?.kitSlot === 'burst',
      attackerBuffs: actor.activeBuffs,
      targetBuffs: target.activeBuffs,
    });
    const extraPush =
      power?.id === 'pwr-gale-palm' ? 1.4 : power?.id === 'pwr-hull-breaker' ? 1.0 : 0;
    const tbPushDistance = Number(Math.min(7.5, kb.distance * 0.72 + extraPush).toFixed(2));
    knockbackHeavy = kb.heavy || tbPushDistance >= 2.6;

    if (tbPushDistance >= 1.1 && target.hp > 0) {
      const pushed = resolveTurnBasedKnockbackPosition({
        attackerPos: actor.position,
        targetPos: target.position,
        arenaCenter: state.arenaCenter,
        distance: tbPushDistance,
      });
      const deckPos =
        state.arenaKind === 'ship-deck'
          ? clampPointToShipDeck(pushed.x, pushed.z, state.arenaCenter)
          : null;
      target.position = deckPos
        ? { x: deckPos.x, y: deckPos.y, z: deckPos.z }
        : { x: pushed.x, y: pushed.y, z: pushed.z };
      target.inCover = isPositionInCover(target.position, nextCoverPoints);
      knockbackMoved = pushed.movedDistance;
    }

    // Ephemeral damage-type-colored floating number + brief hit-impact burst
    nextHitPopups = appendCombatHitPopup(
      nextHitPopups,
      createCombatHitPopup({
        pos: hitPosSnapshot,
        amount: totalDamage,
        power,
        weapon,
        statusEffect: statusApplied,
        isCrit,
        isHeavy: knockbackHeavy,
        rng,
      }),
    );
  }

  const tags: string[] = [];
  if (heightAdv.hasAdvantage) tags.push('High Ground +2');
  if (markedBonus > 0) tags.push('Marked +2');
  if (bossDefShred > 0) tags.push(`-${bossDefShred} DEF`);
  if (bossBreakApplied) tags.push('BREAK 1.75×');
  if (bossStaggerTriggered) tags.push('STAGGER BREAK!');
  if (target.inCover) tags.push('Target Cover +3 AC');
  if (gildedAutoCrit) tags.push('MARKED+HIGH GROUND AUTO-CRIT!');
  else if (isCrit) tags.push('CRIT!');
  if (detonatedStatus) tags.push(`DETONATED ${detonatedStatus.toUpperCase()} (+1 die)`);
  if (bracedReduced) tags.push('BRACED -30%');
  if (knockbackMoved >= 1.2) tags.push(`KB ${knockbackMoved.toFixed(1)}m${knockbackHeavy ? '!' : ''}`);
  if (statusApplied && isHit) tags.push(`+${statusApplied.toUpperCase()}`);

  feed.push({
    id: `roll-${rollSeq++}`,
    timestamp: Date.now(),
    actorName: actor.name,
    label: power ? power.name : weapon?.name ?? 'Weapon Strike',
    d20,
    modifier: attackMod,
    total: totalRoll,
    targetAc,
    isCrit,
    isMiss: !isHit,
    damage: totalDamage,
    detail: isHit
      ? `d20(${d20})+${attackMod}=${totalRoll} vs AC ${targetAc} → ${totalDamage} DMG${tags.length ? ` [${tags.join(', ')}]` : ''}`
      : `d20(${d20})+${attackMod}=${totalRoll} vs AC ${targetAc} → MISSED${tags.length ? ` [${tags.join(', ')}]` : ''}`,
  });

  // Auto-select next alive opposing combatant if current target fell
  let nextSelectedTarget = state.selectedTargetId;
  if (target.hp <= 0) {
    const nextOpp = combatants.find((c) => c.team !== actor.team && c.hp > 0);
    nextSelectedTarget = nextOpp?.id ?? null;
  }

  return evaluateOutcome(
    {
      ...state,
      combatants,
      bossEncounter: nextBossEncounter,
      coverPoints: nextCoverPoints,
      activeZones: nextZones,
      bloodSplatters: [],
      hitPopups: nextHitPopups,
      detonatedThisRound: nextDetonated,
      tauntActorId: nextTauntActorId,
      tauntTurnsLeft: nextTauntTurnsLeft,
      selectedTargetId: nextSelectedTarget,
      selectedPowerId: null,
      pendingAction: null,
      aoeHoverPoint: null,
      diceFeed: feed.slice(-16),
    },
    encounter,
  );
}

/**
 * Execute an Area-of-Effect (AoE) tactical power centered at a player-chosen battlefield coordinate.
 * Strikes every living enemy inside `power.aoeRadius`, auto-stepping within movement if needed.
 */
export function executeAoeCombatAction(params: {
  state: CombatState;
  encounter: EncounterData;
  targetPoint: { x: number; z: number };
  power: PowerData;
  rng?: RngFn;
}): CombatState {
  const { state, encounter, targetPoint, power } = params;
  const rng = params.rng ?? Math.random;
  if (state.outcome !== 'ongoing') return state;

  const combatants = state.combatants.map((c) => ({
    ...c,
    statuses: [...c.statuses],
    powerCooldowns: { ...(c.powerCooldowns ?? {}) },
    classResource: c.classResource ? { ...c.classResource } : undefined,
  }));
  const actor = combatants[state.turnIndex];
  if (!actor || actor.hp <= 0) return state;

  const isBonus = power.actionType === 'bonus';
  if (isBonus && !actor.bonusAvailable) return state;
  if (!isBonus && !actor.actionAvailable) return state;

  const feed = [...state.diceFeed];

  const cdLeft = actor.powerCooldowns?.[power.id] ?? 0;
  if (cdLeft > 0) {
    feed.push({
      id: `roll-${rollSeq++}`,
      timestamp: Date.now(),
      actorName: actor.name,
      label: power.name,
      total: cdLeft,
      detail: `${power.name} is on cooldown (${cdLeft} turn${cdLeft === 1 ? '' : 's'} left).`,
    });
    return { ...state, diceFeed: feed.slice(-16) };
  }

  const resCost = power.turnBased?.resourceCost ?? 0;
  if (resCost > 0 && actor.classResource && actor.classResource.value < resCost) {
    feed.push({
      id: `roll-${rollSeq++}`,
      timestamp: Date.now(),
      actorName: actor.name,
      label: power.name,
      total: Math.floor(actor.classResource.value),
      detail: `Needs ${resCost} ${actor.classResource.label} (have ${Math.floor(actor.classResource.value)}).`,
    });
    return { ...state, diceFeed: feed.slice(-16) };
  }

  if (actor.stamina < power.staminaCost) return state;

  const radius = Math.max(1.5, power.aoeRadius ?? 3.2);
  const clampedCenter =
    state.arenaKind === 'ship-deck'
      ? clampPointToShipDeck(targetPoint.x, targetPoint.z, state.arenaCenter)
      : { x: targetPoint.x, y: state.arenaCenter.y, z: targetPoint.z };

  const dist = Math.hypot(actor.position.x - clampedCenter.x, actor.position.z - clampedCenter.z);
  if (dist > power.range) {
    const needed = dist - (power.range - 0.3);
    if (needed <= actor.movementLeft && dist > 0.01) {
      const ratio = needed / dist;
      const stepX = actor.position.x + (clampedCenter.x - actor.position.x) * ratio;
      const stepZ = actor.position.z + (clampedCenter.z - actor.position.z) * ratio;
      const deckPos =
        state.arenaKind === 'ship-deck'
          ? clampPointToShipDeck(stepX, stepZ, state.arenaCenter)
          : null;
      actor.position = deckPos
        ? { x: deckPos.x, y: deckPos.y, z: deckPos.z }
        : { ...actor.position, x: stepX, z: stepZ };
      actor.movementLeft = Math.max(0, Number((actor.movementLeft - needed).toFixed(1)));
      actor.inCover = isPositionInCover(actor.position, state.coverPoints);
    } else {
      feed.push({
        id: `roll-${rollSeq++}`,
        timestamp: Date.now(),
        actorName: actor.name,
        label: 'AoE Out of Range',
        total: Math.round(dist),
        detail: `Target zone is ${dist.toFixed(1)}m away (max reach ${(power.range + actor.movementLeft).toFixed(1)}m). Choose a closer spot or move.`,
      });
      return { ...state, diceFeed: feed.slice(-16) };
    }
  }

  actor.stamina = Math.max(0, actor.stamina - power.staminaCost);
  if (isBonus) actor.bonusAvailable = false;
  else actor.actionAvailable = false;
  if (resCost > 0 && actor.classResource) {
    actor.classResource = adjustResource(actor.classResource, -resCost);
  }
  const cd = power.turnBased?.cooldownTurns ?? 0;
  if (cd > 0) {
    actor.powerCooldowns = { ...(actor.powerCooldowns ?? {}), [power.id]: cd };
  }
  const resGain = power.turnBased?.resourceGain ?? 0;
  if (resGain > 0 && actor.classResource) {
    actor.classResource = adjustResource(actor.classResource, resGain);
  }

  let nextCoverPoints = [...state.coverPoints];
  let nextZones = [...(state.activeZones ?? [])];
  const nextDetonated = { ...(state.detonatedThisRound ?? {}) };

  // Drydock Barricade deployed via AoE targeting
  if (power.id === 'pwr-drydock-barricade') {
    const coverPt: CombatCoverPoint = {
      x: clampedCenter.x,
      y: clampedCenter.y,
      z: clampedCenter.z,
      radius: 2.2,
      label: 'Drydock Barricade',
    };
    nextCoverPoints = [...nextCoverPoints, coverPt];
    nextZones = [
      ...nextZones,
      {
        id: `zone-barricade-${Date.now()}`,
        kind: 'barricade',
        x: coverPt.x,
        y: coverPt.y,
        z: coverPt.z,
        radius: 2.2,
        turnsLeft: 3,
        ownerId: actor.id,
        label: 'Drydock Barricade',
      },
    ];
    for (const c of combatants) {
      c.inCover = isPositionInCover(c.position, nextCoverPoints);
      if (c.team === actor.team && c.hp > 0 && Math.hypot(c.position.x - coverPt.x, c.position.z - coverPt.z) <= 3.2) {
        c.statuses = c.statuses.filter((s) => s.id !== 'braced' && s.id !== 'guarded');
        c.statuses.push({ id: 'braced', turnsLeft: TURN_BASED_STATUS_TURNS.braced });
        c.statuses.push({ id: 'guarded', turnsLeft: TURN_BASED_STATUS_TURNS.guarded });
      }
    }
    feed.push({
      id: `roll-${rollSeq++}`,
      timestamp: Date.now(),
      actorName: actor.name,
      label: power.name,
      total: 3,
      detail: `Deployed Drydock Barricade cover (+3 AC, BRACED allies within 3.2m).`,
    });
    return evaluateOutcome(
      {
        ...state,
        combatants,
        coverPoints: nextCoverPoints,
        activeZones: nextZones,
        detonatedThisRound: nextDetonated,
        selectedPowerId: null,
        pendingAction: null,
        aoeHoverPoint: null,
        diceFeed: feed.slice(-16),
      },
      encounter,
    );
  }

  // Charted Tempest spawns a persistent storm zone
  if (power.id === 'pwr-charted-tempest') {
    nextZones = [
      ...nextZones,
      {
        id: `zone-storm-${Date.now()}`,
        kind: 'storm',
        x: clampedCenter.x,
        y: clampedCenter.y,
        z: clampedCenter.z,
        radius,
        turnsLeft: 2,
        ownerId: actor.id,
        label: 'Charted Tempest',
      },
    ];
  }

  const enemiesInZone = combatants.filter(
    (c) =>
      c.team !== actor.team &&
      c.hp > 0 &&
      Math.hypot(c.position.x - clampedCenter.x, c.position.z - clampedCenter.z) <= radius + 0.35,
  );

  if (enemiesInZone.length === 0) {
    feed.push({
      id: `roll-${rollSeq++}`,
      timestamp: Date.now(),
      actorName: actor.name,
      label: `${power.name} (AoE)`,
      total: 0,
      isMiss: power.id !== 'pwr-charted-tempest',
      detail:
        power.id === 'pwr-charted-tempest'
          ? `Charted Tempest storm zone (${radius.toFixed(1)}m) conjured for 2 rounds.`
          : `Blast (${radius.toFixed(1)}m radius) detonated on empty ground — 0 foes caught.`,
    });
    return evaluateOutcome(
      {
        ...state,
        combatants,
        coverPoints: nextCoverPoints,
        activeZones: nextZones,
        detonatedThisRound: nextDetonated,
        selectedPowerId: null,
        pendingAction: null,
        aoeHoverPoint: null,
        diceFeed: feed.slice(-16),
      },
      encounter,
    );
  }

  const scalingStatVal = actor[power.scalingStat];
  const bolsterBonus = hasStatus(actor, 'bolstered') ? 3 : 0;
  const attackMod = statToModifier(scalingStatVal) + 2 + bolsterBonus;
  const baseRoll = rollDiceExpression(power.damageDice, rng);

  let hitsCount = 0;
  let totalDealt = 0;
  let nextHitPopups = pruneCombatHitPopups(state.hitPopups, Date.now());
  const perTargetNotes: string[] = [];
  const atkBuffMult = getBuffDamageMultiplier(actor.activeBuffs);

  for (const target of enemiesInZone) {
    const markedBonus = hasStatus(target, 'marked') ? 2 : 0;
    const d20 = rollD20(rng);
    const totalRoll = d20 + attackMod + markedBonus;
    const targetAc = getEffectiveDefense(target);
    const isCrit = d20 === 20;
    const directHit = isCrit || (d20 !== 1 && totalRoll >= targetAc);
    let dmg = isCrit
      ? Math.round(baseRoll.total * 1.5)
      : directHit
        ? baseRoll.total
        : Math.max(2, Math.floor(baseRoll.total * 0.5));

    // Primer -> Detonator once-per-round per target (+1 die cap)
    let detonatedTag = '';
    if (power.detonatesStatuses?.length && !nextDetonated[target.id]) {
      const matched = power.detonatesStatuses.find((st) => hasStatus(target, st));
      if (matched) {
        nextDetonated[target.id] = true;
        target.statuses = target.statuses.filter((s) => s.id !== matched);
        const bonusDie = rollDiceExpression(power.kitSlot === 'burst' ? '1d8' : '1d6', rng).total;
        dmg += bonusDie;
        detonatedTag = ' DETONATED';
      }
    }

    const tgtAegisRed = getBuffDamageReduction(target.activeBuffs);
    dmg = Math.max(1, Math.round(dmg * atkBuffMult * (1 - tgtAegisRed)));

    const hitPosSnapshot = { ...target.position };
    target.hp = Math.max(0, target.hp - dmg);
    totalDealt += dmg;
    if (directHit) hitsCount += 1;

    // AoE radial blast knockback outward from blast center (or actor if centered directly on target)
    const kb = computeKnockbackImpulse({
      power,
      damage: dmg,
      targetHpAfter: target.hp,
      targetMaxHp: target.maxHp,
      isCrit,
      isTeamCombo: power.kitSlot === 'burst',
      attackerBuffs: actor.activeBuffs,
      targetBuffs: target.activeBuffs,
    });
    const radialOrigin =
      Math.hypot(target.position.x - clampedCenter.x, target.position.z - clampedCenter.z) > 0.3
        ? clampedCenter
        : actor.position;
    let kbTag = '';
    const tbAoeDist = Number(Math.min(7.5, kb.distance * 0.78).toFixed(2));
    if (tbAoeDist >= 1.2 && target.hp > 0) {
      const pushed = resolveTurnBasedKnockbackPosition({
        attackerPos: radialOrigin,
        targetPos: target.position,
        arenaCenter: state.arenaCenter,
        distance: tbAoeDist,
      });
      const deckPos =
        state.arenaKind === 'ship-deck'
          ? clampPointToShipDeck(pushed.x, pushed.z, state.arenaCenter)
          : null;
      target.position = deckPos
        ? { x: deckPos.x, y: deckPos.y, z: deckPos.z }
        : { x: pushed.x, y: pushed.y, z: pushed.z };
      target.inCover = isPositionInCover(target.position, nextCoverPoints);
      if (pushed.movedDistance >= 1.2) kbTag = ` KB ${pushed.movedDistance.toFixed(1)}m`;
    }

    nextHitPopups = appendCombatHitPopup(
      nextHitPopups,
      createCombatHitPopup({
        pos: hitPosSnapshot,
        amount: dmg,
        power,
        statusEffect: directHit ? power.statusEffect : undefined,
        isCrit,
        isHeavy: kb.heavy,
        rng,
      }),
    );

    if (directHit && power.statusEffect && target.hp > 0) {
      target.statuses = target.statuses.filter((s) => s.id !== power.statusEffect);
      target.statuses.push({
        id: power.statusEffect,
        turnsLeft: TURN_BASED_STATUS_TURNS[power.statusEffect] ?? 2,
      });
    }
    perTargetNotes.push(
      `${target.name.split(' ')[0]} ${dmg}${isCrit ? ' CRIT' : directHit ? '' : ' (glanced)'}${detonatedTag}${kbTag}`,
    );
  }

  feed.push({
    id: `roll-${rollSeq++}`,
    timestamp: Date.now(),
    actorName: actor.name,
    label: `${power.name} (${radius.toFixed(1)}m AoE)`,
    total: totalDealt,
    damage: totalDealt,
    isCrit: hitsCount === enemiesInZone.length && enemiesInZone.length >= 2,
    detail: `Caught ${enemiesInZone.length} foe${enemiesInZone.length > 1 ? 's' : ''}: ${perTargetNotes.join(', ')}`,
  });

  let nextSelectedTarget = state.selectedTargetId;
  const currentSelected = combatants.find((c) => c.id === nextSelectedTarget);
  if (!currentSelected || currentSelected.hp <= 0 || currentSelected.team === actor.team) {
    nextSelectedTarget = combatants.find((c) => c.team !== actor.team && c.hp > 0)?.id ?? null;
  }

  return evaluateOutcome(
    {
      ...state,
      combatants,
      coverPoints: nextCoverPoints,
      activeZones: nextZones,
      bloodSplatters: [],
      hitPopups: nextHitPopups,
      detonatedThisRound: nextDetonated,
      selectedTargetId: nextSelectedTarget,
      selectedPowerId: null,
      pendingAction: null,
      aoeHoverPoint: null,
      diceFeed: feed.slice(-16),
    },
    encounter,
  );
}

/** Bonus Action: Eat a cooked meal in combat */
export function useCombatFood(state: CombatState, item: ItemData): CombatState {
  if (state.outcome !== 'ongoing') return state;
  const combatants = state.combatants.map((c) => ({ ...c, statuses: [...c.statuses] }));
  const actor = combatants[state.turnIndex];
  if (!actor || !actor.bonusAvailable || actor.hp <= 0) return state;

  const heal = item.healHp ?? 15;
  const stam = item.restoreStamina ?? 30;
  actor.hp = Math.min(actor.maxHp, actor.hp + heal);
  actor.stamina = Math.min(actor.maxStamina, actor.stamina + stam);
  actor.bonusAvailable = false;

  const feed = [
    ...state.diceFeed,
    {
      id: `roll-${rollSeq++}`,
      timestamp: Date.now(),
      actorName: actor.name,
      label: `Ate ${item.name}`,
      total: heal,
      detail: `Restored +${heal} HP and +${stam} Stamina (Bonus Action).`,
    },
  ];

  return { ...state, combatants, diceFeed: feed.slice(-16) };
}

/** Action: Dash to double remaining movement this turn */
export function executeCombatDash(state: CombatState): CombatState {
  if (state.outcome !== 'ongoing') return state;
  const combatants = state.combatants.map((c) => ({ ...c }));
  const actor = combatants[state.turnIndex];
  if (!actor || !actor.actionAvailable || actor.hp <= 0) return state;

  actor.actionAvailable = false;
  actor.movementLeft += actor.maxMovement;
  return {
    ...state,
    combatants,
    diceFeed: [
      ...state.diceFeed,
      {
        id: `roll-${rollSeq++}`,
        timestamp: Date.now(),
        actorName: actor.name,
        label: 'Dash',
        total: actor.movementLeft,
        detail: `Gained +${actor.maxMovement}m tactical movement.`,
      },
    ].slice(-16),
  };
}

/**
 * Ship-Deck Boarding Tactical Action:
 * Detonates an enemy deck Powder Keg or sweeps the enemy warship with Rail Swivel Grapeshot.
 * Consumes Bonus Action (or Action if Bonus was already spent) and blasts enemies in the hazard zone.
 */
export function triggerShipDeckHazard(params: {
  state: CombatState;
  encounter: EncounterData;
  hazardId: string;
  rng?: RngFn;
}): CombatState {
  const { state, encounter, hazardId } = params;
  const rng = params.rng ?? Math.random;
  if (state.outcome !== 'ongoing' || state.arenaKind !== 'ship-deck' || !state.boardingMeta) {
    return state;
  }

  const hazard = state.boardingMeta.deckHazards.find((h) => h.id === hazardId && !h.used);
  if (!hazard) return state;

  const combatants = state.combatants.map((c) => ({ ...c, statuses: [...c.statuses] }));
  const actor = combatants[state.turnIndex];
  if (!actor || actor.team !== 'party' || actor.hp <= 0) return state;
  if (!actor.bonusAvailable && !actor.actionAvailable) return state;

  if (actor.bonusAvailable) actor.bonusAvailable = false;
  else actor.actionAvailable = false;

  const affected = combatants.filter(
    (c) =>
      c.team === 'enemy' &&
      c.hp > 0 &&
      Math.hypot(c.position.x - hazard.x, c.position.z - hazard.z) <= hazard.radius,
  );
  // If enemies stepped just outside radius, still catch the nearest living enemy on the deck so it never fizzles emptily
  const targets =
    affected.length > 0
      ? affected
      : combatants
          .filter((c) => c.team === 'enemy' && c.hp > 0)
          .sort(
            (a, b) =>
              Math.hypot(a.position.x - hazard.x, a.position.z - hazard.z) -
              Math.hypot(b.position.x - hazard.x, b.position.z - hazard.z),
          )
          .slice(0, 1);

  let totalDmg = 0;
  const hitNames: string[] = [];
  for (const t of targets) {
    const roll = rollDiceExpression(hazard.damageDice, rng);
    t.hp = Math.max(0, t.hp - roll.total);
    totalDmg += roll.total;
    hitNames.push(`${t.name} (-${roll.total})`);
    if (hazard.statusEffect && t.hp > 0) {
      t.statuses = t.statuses.filter((s) => s.id !== hazard.statusEffect);
      t.statuses.push({ id: hazard.statusEffect, turnsLeft: 2 });
    }
  }

  const nextHazards = state.boardingMeta.deckHazards.map((h) =>
    h.id === hazardId ? { ...h, used: true } : h,
  );

  const feed = [
    ...state.diceFeed,
    {
      id: `roll-${rollSeq++}`,
      timestamp: Date.now(),
      actorName: actor.name,
      label: hazard.label,
      total: totalDmg,
      damage: totalDmg,
      detail:
        hitNames.length > 0
          ? `Blasted ${hitNames.join(', ')}${hazard.statusEffect ? ` [+${hazard.statusEffect.toUpperCase()}]` : ''}!`
          : 'Cleared enemy deck debris!',
    },
  ].slice(-16);

  const nextSelectedTarget =
    state.selectedTargetId &&
    combatants.some((c) => c.id === state.selectedTargetId && c.hp > 0)
      ? state.selectedTargetId
      : combatants.find((c) => c.team === 'enemy' && c.hp > 0)?.id ?? null;

  return evaluateOutcome(
    {
      ...state,
      combatants,
      selectedTargetId: nextSelectedTarget,
      boardingMeta: {
        ...state.boardingMeta,
        deckHazards: nextHazards,
      },
      diceFeed: feed,
    },
    encounter,
  );
}

/** Advance to the next living combatant, ticking status effects, cooldowns, Barometer regen & storm zones */
export function advanceCombatTurn(state: CombatState, encounter: EncounterData): CombatState {
  if (state.outcome !== 'ongoing') return state;
  const combatants = state.combatants.map((c) => ({
    ...c,
    statuses: [...c.statuses],
    powerCooldowns: { ...(c.powerCooldowns ?? {}) },
    classResource: c.classResource ? { ...c.classResource } : undefined,
  }));
  const feed = [...state.diceFeed];

  let nextIdx = state.turnIndex;
  let nextRound = state.round;
  let safety = 0;

  do {
    nextIdx++;
    if (nextIdx >= combatants.length) {
      nextIdx = 0;
      nextRound++;
    }
    safety++;
  } while (combatants[nextIdx].hp <= 0 && safety <= combatants.length + 1);

  const roundWrapped = nextRound > state.round;
  const nextDetonated = roundWrapped ? {} : { ...(state.detonatedThisRound ?? {}) };
  let nextCoverPoints = [...state.coverPoints];
  let nextZones = [...(state.activeZones ?? [])];
  let nextTauntActorId = state.tauntActorId ?? null;
  let nextTauntTurnsLeft = state.tauntTurnsLeft ?? 0;

  let nextPowerUps = [...(state.powerUps ?? [])];
  let nextPowerUpSpawnRound = state.powerUpSpawnRound ?? 2;

  if (roundWrapped) {
    const expiredBarricades = nextZones.filter((z) => z.kind === 'barricade' && z.turnsLeft <= 1);
    nextZones = nextZones
      .map((z) => ({ ...z, turnsLeft: z.turnsLeft - 1 }))
      .filter((z) => z.turnsLeft > 0);
    if (expiredBarricades.length > 0) {
      nextCoverPoints = nextCoverPoints.filter(
        (cp) =>
          !expiredBarricades.some(
            (eb) =>
              cp.label === 'Drydock Barricade' &&
              Math.hypot(cp.x - eb.x, cp.z - eb.z) < 0.25,
          ),
      );
      for (const c of combatants) {
        c.inCover = isPositionInCover(c.position, nextCoverPoints);
      }
    }
    if (nextTauntTurnsLeft > 0) {
      nextTauntTurnsLeft = Math.max(0, nextTauntTurnsLeft - 1);
      if (nextTauntTurnsLeft === 0) nextTauntActorId = null;
    }

    // Spawn a fresh Super Smash Bros.-style Arena Power-Up every 2 rounds in PvP Battle Arena
    if (state.isPvp && nextRound >= nextPowerUpSpawnRound) {
      const spawned = spawnArenaPowerUp({
        center: state.arenaCenter,
        existing: nextPowerUps,
        nowSec: nextRound,
      });
      if (spawned) {
        nextPowerUps = [...nextPowerUps, spawned];
        feed.push({
          id: `roll-${rollSeq++}`,
          timestamp: Date.now(),
          actorName: 'Arena Drop',
          label: `${spawned.shortLabel} Spawned!`,
          total: nextRound,
          detail: `${spawned.name} dropped onto the arena — race to claim it!`,
        });
      }
      nextPowerUpSpawnRound = nextRound + 2;
    }
  }

  const nextActor = combatants[nextIdx];
  nextActor.activeBuffs = tickActiveArenaBuffsTurn(nextActor.activeBuffs);
  const hasGaleBuff = (nextActor.activeBuffs ?? []).some((b) => b.kind === 'gale-boots');
  nextActor.movementLeft = nextActor.maxMovement + (hasGaleBuff ? 3 : 0);
  nextActor.actionAvailable = true;
  nextActor.bonusAvailable = true;
  nextActor.reactionAvailable = true;
  nextActor.stamina = Math.min(nextActor.maxStamina, nextActor.stamina + 12);

  // Decrement per-power cooldowns for the starting actor
  const updatedCds: Record<string, number> = {};
  for (const [pid, turns] of Object.entries(nextActor.powerCooldowns ?? {})) {
    if (turns > 1) updatedCds[pid] = turns - 1;
  }
  nextActor.powerCooldowns = updatedCds;

  // Weather-Mage Barometer passive +1/turn regen
  if (nextActor.fightingStyle === 'weather-mage' && nextActor.classResource) {
    nextActor.classResource = adjustResource(nextActor.classResource, 1);
  }

  // Storm zone tick on enemy start-of-turn
  if (nextActor.team === 'enemy' && nextActor.hp > 0) {
    for (const zone of nextZones) {
      if (
        zone.kind === 'storm' &&
        Math.hypot(nextActor.position.x - zone.x, nextActor.position.z - zone.z) <= zone.radius + 0.35
      ) {
        nextActor.hp = Math.max(0, nextActor.hp - 5);
        nextActor.statuses = nextActor.statuses.filter((s) => s.id !== 'primed');
        nextActor.statuses.push({ id: 'primed', turnsLeft: TURN_BASED_STATUS_TURNS.primed });
        feed.push({
          id: `roll-${rollSeq++}`,
          timestamp: Date.now(),
          actorName: nextActor.name,
          label: zone.label,
          total: 5,
          damage: 5,
          detail: `${nextActor.name} takes 5 storm damage inside ${zone.label} (+PRIMED).`,
        });
      }
    }
  }

  // Process ongoing status effects at start of turn
  let stunnedSkip = false;
  nextActor.statuses = nextActor.statuses
    .map((st) => {
      if (st.id === 'burning') {
        nextActor.hp = Math.max(0, nextActor.hp - 4);
        feed.push({
          id: `roll-${rollSeq++}`,
          timestamp: Date.now(),
          actorName: nextActor.name,
          label: 'Burning',
          total: 4,
          damage: 4,
          detail: `${nextActor.name} suffers 4 fire damage from Burning.`,
        });
      } else if (st.id === 'bleeding') {
        nextActor.hp = Math.max(0, nextActor.hp - 3);
        feed.push({
          id: `roll-${rollSeq++}`,
          timestamp: Date.now(),
          actorName: nextActor.name,
          label: 'Bleeding',
          total: 3,
          damage: 3,
          detail: `${nextActor.name} loses 3 HP from Bleeding.`,
        });
      } else if (st.id === 'stunned') {
        stunnedSkip = true;
      }
      return { ...st, turnsLeft: st.turnsLeft - 1 };
    })
    .filter((st) => st.turnsLeft > 0);

  if (stunnedSkip && nextActor.hp > 0) {
    nextActor.actionAvailable = false;
    nextActor.movementLeft = 0;
    feed.push({
      id: `roll-${rollSeq++}`,
      timestamp: Date.now(),
      actorName: nextActor.name,
      label: 'Stunned',
      total: 0,
      detail: `${nextActor.name} is Stunned and loses their action!`,
    });
  }

  let nextState: CombatState = evaluateOutcome(
    {
      ...state,
      round: nextRound,
      turnIndex: nextIdx,
      combatants,
      coverPoints: nextCoverPoints,
      activeZones: nextZones,
      powerUps: nextPowerUps,
      powerUpSpawnRound: nextPowerUpSpawnRound,
      detonatedThisRound: nextDetonated,
      tauntActorId: nextTauntActorId,
      tauntTurnsLeft: nextTauntTurnsLeft,
      moveMode: false,
      selectedPowerId: null,
      diceFeed: feed.slice(-16),
    },
    encounter,
  );

  // If next actor died from burn/bleed/storm, advance again
  if (nextState.outcome === 'ongoing' && nextState.combatants[nextState.turnIndex].hp <= 0) {
    nextState = advanceCombatTurn(nextState, encounter);
  }

  return nextState;
}

/**
 * Distinct Enemy AI decision policy based on archetype + Strategic Arena Power-Up Hunting:
 *  - Evaluates high-value Smash power-ups (low HP -> Sea-Meat Heal, healthy -> Smash Core / Haki Surge / Iron Aegis)
 *  - ranged: holds distance/cover, kites back if target too close, shoots from afar
 *  - commander: bolsters self/allies with Guarded before striking
 *  - rusher / bruiser / flanker: closes distance toward nearest or lowest-HP party member
 */
export function runEnemyTurnAI(params: {
  state: CombatState;
  encounter: EncounterData;
  getGroundHeight: (x: number, z: number) => number;
  rng?: RngFn;
}): CombatState {
  const { encounter, getGroundHeight } = params;
  const rng = params.rng ?? Math.random;
  let s = params.state;
  if (s.outcome !== 'ongoing') return s;

  const actor = getActiveCombatant(s);
  if (!actor || actor.team !== 'enemy' || actor.hp <= 0) return s;

  const partyTargets = s.combatants.filter((c) => c.team === 'party' && c.hp > 0);
  if (partyTargets.length === 0) return evaluateOutcome(s, encounter);

  // Archetype target selection (taunted target takes priority)
  const taunter =
    s.tauntActorId && (s.tauntTurnsLeft ?? 0) > 0
      ? partyTargets.find((p) => p.id === s.tauntActorId)
      : undefined;
  let chosenTarget = taunter ?? partyTargets[0];
  if (!taunter) {
    if (actor.archetype === 'flanker' || actor.archetype === 'ranged') {
      // Target lowest HP party member
      chosenTarget = [...partyTargets].sort((a, b) => a.hp - b.hp)[0];
    } else {
      // Target nearest party member
      chosenTarget = [...partyTargets].sort(
        (a, b) =>
          Math.hypot(a.position.x - actor.position.x, a.position.z - actor.position.z) -
          Math.hypot(b.position.x - actor.position.x, b.position.z - actor.position.z),
      )[0];
    }
  }

  // Boss Encounter Mode Turn-Based Expression: Break turn skip, telegraph preview & resolve!
  if (actor.isBoss && s.bossEncounter) {
    let bossRt: BossEncounterRuntime = {
      ...s.bossEncounter,
      invulnRemaining: 0,
      defenseShredRemaining: Math.max(0, s.bossEncounter.defenseShredRemaining - 4.0),
      defenseShred:
        s.bossEncounter.defenseShredRemaining - 4.0 > 0 ? s.bossEncounter.defenseShred : 0,
    };

    // 1. Stagger Break skips the boss's turn!
    if (bossRt.breakWindowRemaining > 0) {
      bossRt = {
        ...bossRt,
        breakWindowRemaining: Math.max(0, bossRt.breakWindowRemaining - 4.0),
        activeTelegraph: null,
      };
      s = {
        ...s,
        bossEncounter: bossRt,
        diceFeed: [
          ...s.diceFeed,
          {
            id: `roll-${rollSeq++}`,
            timestamp: Date.now(),
            actorName: actor.name,
            label: 'STAGGERED',
            total: 0,
            detail: `${actor.name} is staggered by BREAK and loses their turn!`,
          },
        ].slice(-16),
      };
      return advanceCombatTurn(s, encounter);
    }

    // 2. If a telegraph was armed on the previous turn, resolve it against party members still inside the zone!
    if (bossRt.activeTelegraph) {
      const tel = bossRt.activeTelegraph;
      const combatants = s.combatants.map((c) => ({ ...c, statuses: [...c.statuses] }));
      const feed = [...s.diceFeed];
      let nextHitPopups = pruneCombatHitPopups(s.hitPopups, Date.now());
      let hitCount = 0;
      let dodgedCount = 0;

      for (const pm of combatants) {
        if (pm.team !== 'party' || pm.hp <= 0) continue;
        const inside = isInsideBossTelegraph({
          style: tel.style,
          origin: { x: tel.originX, y: tel.originY, z: tel.originZ },
          pos: pm.position,
          radius: tel.radius,
          yaw: tel.yaw,
          halfAngle: tel.halfAngle,
          bandWidth: tel.bandWidth,
          waveProgress: 1.0,
        });
        if (!inside) {
          dodgedCount += 1;
          continue;
        }
        hitCount += 1;
        let dmg = Math.max(4, rollDiceExpression(actor.attackDice, rng).total);
        let note = '';
        if (hasStatus(pm, 'braced')) {
          dmg = Math.max(1, Math.round(dmg * 0.7));
          note = ' [BRACED -30%]';
          if (pm.fightingStyle === 'keel-bulwark') {
            if (pm.classResource) {
              pm.classResource = adjustResource(pm.classResource, 15);
            }
            const stagRes = addBossStagger(bossRt, BOSS_STAGGER_GAINS.braceAbsorb, 'turn-based');
            bossRt = addBossUltimate(stagRes.runtime, 4);
          }
        }
        pm.hp = Math.max(0, pm.hp - dmg);
        nextHitPopups = appendCombatHitPopup(
          nextHitPopups,
          createCombatHitPopup({
            pos: pm.position,
            amount: dmg,
            label: tel.name,
            isHeavy: true,
            rng,
          }),
        );
        feed.push({
          id: `roll-${rollSeq++}`,
          timestamp: Date.now(),
          actorName: actor.name,
          label: tel.name,
          total: dmg,
          damage: dmg,
          detail: `${tel.name} struck ${pm.name} for ${dmg} DMG!${note}`,
        });
      }

      if (hitCount === 0 && dodgedCount > 0) {
        const stagRes = addBossStagger(bossRt, BOSS_STAGGER_GAINS.perfectDodge, 'turn-based');
        bossRt = addBossUltimate(stagRes.runtime, 8);
        feed.push({
          id: `roll-${rollSeq++}`,
          timestamp: Date.now(),
          actorName: actor.name,
          label: `${tel.name} EVADED`,
          total: 0,
          isMiss: true,
          detail: `Crew repositioned clear of ${tel.name}! (+5 Poise · +8 Ultimate)`,
        });
      }

      bossRt = { ...bossRt, activeTelegraph: null };
      s = evaluateOutcome(
        {
          ...s,
          combatants,
          bossEncounter: bossRt,
          hitPopups: nextHitPopups,
          diceFeed: feed.slice(-16),
        },
        encounter,
      );
      if (s.outcome === 'ongoing') {
        s = advanceCombatTurn(s, encounter);
      }
      return s;
    }

    // 3. No active telegraph yet: close distance if needed, then arm a ground telegraph for the party to reposition around!
    const distToTarget = Math.hypot(
      chosenTarget.position.x - actor.position.x,
      chosenTarget.position.z - actor.position.z,
    );
    if (distToTarget > 5.0 && actor.movementLeft > 0.5) {
      const moveTargetX =
        chosenTarget.position.x -
        ((chosenTarget.position.x - actor.position.x) / Math.max(0.1, distToTarget)) * 3.8;
      const moveTargetZ =
        chosenTarget.position.z -
        ((chosenTarget.position.z - actor.position.z) / Math.max(0.1, distToTarget)) * 3.8;
      s = moveCombatant(s, moveTargetX, moveTargetZ, getGroundHeight, rng);
    }
    const movedBoss = getActiveCombatant(s);
    const dx = chosenTarget.position.x - movedBoss.position.x;
    const dz = chosenTarget.position.z - movedBoss.position.z;
    const yaw = Math.atan2(dx, dz);
    const picked = pickNextBossTelegraph({ runtime: bossRt, rng });
    bossRt = armBossTelegraph({
      runtime: bossRt,
      telegraphSpec: picked.spec,
      origin: { x: movedBoss.position.x, y: movedBoss.position.y, z: movedBoss.position.z },
      yaw,
      nextScriptCursor: picked.nextScriptCursor,
    });

    s = {
      ...s,
      bossEncounter: bossRt,
      diceFeed: [
        ...s.diceFeed,
        {
          id: `roll-${rollSeq++}`,
          timestamp: Date.now(),
          actorName: movedBoss.name,
          label: `TELEGRAPH · ${picked.spec.name}`,
          total: Math.round(picked.spec.radius),
          detail: `${movedBoss.name} winds up ${picked.spec.name} (${picked.spec.style}, ${picked.spec.radius}m) — ${picked.spec.counterplayHint}`,
        },
      ].slice(-16),
    };
    return advanceCombatTurn(s, encounter);
  }

  // Commander bonus action: fortify self if low or opening turn
  if (actor.archetype === 'commander' && actor.bonusAvailable && !hasStatus(actor, 'guarded')) {
    const combatants = s.combatants.map((c) => ({ ...c, statuses: [...c.statuses] }));
    combatants[s.turnIndex].bonusAvailable = false;
    combatants[s.turnIndex].statuses.push({ id: 'guarded', turnsLeft: 2 });
    s = {
      ...s,
      combatants,
      diceFeed: [
        ...s.diceFeed,
        {
          id: `roll-${rollSeq++}`,
          timestamp: Date.now(),
          actorName: actor.name,
          label: 'Commanding Guard',
          total: 3,
          detail: `${actor.name} raises an Iron Will guard (+3 AC).`,
        },
      ].slice(-16),
    };
  }

  // Strategic Smash-style Power-Up Contest: divert to grab high-value Heal / Surge / Smash Core!
  let chasedPowerUp = false;
  const aiActorNow = getActiveCombatant(s);
  if (aiActorNow && aiActorNow.hp > 0 && aiActorNow.movementLeft > 0.5 && (s.powerUps?.length ?? 0) > 0) {
    const decision = evaluateAiPowerUpTarget({
      fighterPos: aiActorNow.position,
      hp: aiActorNow.hp,
      maxHp: aiActorNow.maxHp,
      archetype: aiActorNow.archetype,
      role: aiActorNow.role,
      enemyPos: chosenTarget.position,
      powerUps: s.powerUps,
      activeBuffs: aiActorNow.activeBuffs,
      maxChaseDistance: aiActorNow.movementLeft + 3.5,
    });
    if (decision) {
      chasedPowerUp = true;
      s = moveCombatant(s, decision.pickup.x, decision.pickup.z, getGroundHeight, rng);
    }
  }

  const afterPickupActor = getActiveCombatant(s);
  const dist = Math.hypot(
    chosenTarget.position.x - afterPickupActor.position.x,
    chosenTarget.position.z - afterPickupActor.position.z,
  );

  // Ranged AI kites away if a melee pirate is too close (or closes in if it didn't spend all move on power-up)
  if (!chasedPowerUp && afterPickupActor.archetype === 'ranged' && dist < 4.0 && afterPickupActor.movementLeft > 1) {
    const awayX = afterPickupActor.position.x + (afterPickupActor.position.x - chosenTarget.position.x);
    const awayZ = afterPickupActor.position.z + (afterPickupActor.position.z - chosenTarget.position.z);
    s = moveCombatant(s, awayX, awayZ, getGroundHeight, rng);
  } else if (dist > afterPickupActor.attackRange && afterPickupActor.movementLeft > 0.5) {
    // Move toward target
    const moveTargetX =
      chosenTarget.position.x -
      ((chosenTarget.position.x - afterPickupActor.position.x) / Math.max(0.1, dist)) *
        (afterPickupActor.attackRange * 0.8);
    const moveTargetZ =
      chosenTarget.position.z -
      ((chosenTarget.position.z - afterPickupActor.position.z) / Math.max(0.1, dist)) *
        (afterPickupActor.attackRange * 0.8);
    s = moveCombatant(s, moveTargetX, moveTargetZ, getGroundHeight, rng);
  }

  // Attack if action still available
  const refreshedActor = getActiveCombatant(s);
  if (s.outcome === 'ongoing' && refreshedActor.actionAvailable && refreshedActor.hp > 0) {
    const newDist = Math.hypot(
      chosenTarget.position.x - refreshedActor.position.x,
      chosenTarget.position.z - refreshedActor.position.z,
    );
    if (newDist <= refreshedActor.attackRange + refreshedActor.movementLeft) {
      s = executeCombatAction({
        state: s,
        encounter,
        targetId: chosenTarget.id,
        rng,
      });
    }
  }

  if (s.outcome === 'ongoing') {
    s = advanceCombatTurn(s, encounter);
  }
  return s;
}

/**
 * Execute the shared-meter Boss Ultimate Action in Turn-Based mode:
 *  - Auto-targets the Boss (no miss roll), spends 100 Ultimate meter + actor's Action
 *  - Applies production dice expression scaled by stat + Break 1.75x + style extra effects + stagger
 */
export function executeCombatBossUltimate(params: {
  state: CombatState;
  encounter: EncounterData;
  rng?: RngFn;
}): CombatState {
  const { state, encounter } = params;
  const rng = params.rng ?? Math.random;
  if (state.outcome !== 'ongoing' || !state.bossEncounter || !state.bossEncounter.ultimateReady) {
    return state;
  }

  const combatants = state.combatants.map((c) => ({
    ...c,
    statuses: [...c.statuses],
    classResource: c.classResource ? { ...c.classResource } : undefined,
  }));
  const actor = combatants[state.turnIndex];
  const boss = combatants.find((c) => c.team === 'enemy' && c.isBoss && c.hp > 0);
  if (!actor || actor.team !== 'party' || actor.hp <= 0 || !actor.actionAvailable || !boss) {
    return state;
  }

  const styleId: FightingStyleId = actor.fightingStyle ?? 'gale-oathblade';
  const ultSpec = BOSS_ULTIMATE_STYLES[styleId];
  const rolled = rollDiceExpression(ultSpec.damageDice, rng);
  const statVal =
    ultSpec.scalingStat === 'speed'
      ? actor.speed
      : ultSpec.scalingStat === 'powerMastery'
        ? actor.powerMastery
        : ultSpec.scalingStat === 'willpower'
          ? actor.willpower
          : actor.strength;
  const statBonus = Math.max(0, statToModifier(statVal));
  const breakMult = getBossBreakDamageMultiplier(state.bossEncounter);
  const dmg = Math.max(12, Math.round((rolled.total + statBonus) * breakMult));

  actor.actionAvailable = false;
  boss.hp = Math.max(0, boss.hp - dmg);

  let nextBossRt: BossEncounterRuntime = {
    ...state.bossEncounter,
    ultimateMeter: 0,
    ultimateReady: false,
  };
  if (ultSpec.defenseShred && ultSpec.defenseShredSeconds) {
    nextBossRt = {
      ...nextBossRt,
      defenseShred: Math.max(nextBossRt.defenseShred, ultSpec.defenseShred),
      defenseShredRemaining: Math.max(nextBossRt.defenseShredRemaining, ultSpec.defenseShredSeconds),
    };
  }
  const stagRes = addBossStagger(nextBossRt, ultSpec.staggerGain, 'turn-based');
  nextBossRt = stagRes.runtime;

  const feed = [...state.diceFeed];
  if (ultSpec.applyStatus && boss.hp > 0) {
    boss.statuses = boss.statuses.filter((s) => s.id !== ultSpec.applyStatus);
    boss.statuses.push({
      id: ultSpec.applyStatus,
      turnsLeft: TURN_BASED_STATUS_TURNS[ultSpec.applyStatus] ?? 2,
    });
  }
  if (ultSpec.partyHealPool && ultSpec.partyHealPool > 0) {
    for (const pm of combatants) {
      if (pm.team === 'party' && pm.hp > 0) {
        pm.hp = Math.min(pm.maxHp, pm.hp + ultSpec.partyHealPool);
      }
    }
  }

  let nextZones = [...(state.activeZones ?? [])];
  if (ultSpec.spawnStormZoneSeconds) {
    nextZones = [
      ...nextZones,
      {
        id: `zone-ult-storm-${Date.now()}`,
        kind: 'storm',
        x: boss.position.x,
        y: boss.position.y,
        z: boss.position.z,
        radius: 4.5,
        turnsLeft: Math.max(1, Math.ceil(ultSpec.spawnStormZoneSeconds / 4)),
        ownerId: actor.id,
        label: ultSpec.name,
      },
    ];
  }

  const tags: string[] = ['GUARANTEED HIT'];
  if (breakMult > 1.01) tags.push(`BREAK ${breakMult.toFixed(2)}×`);
  if (ultSpec.applyStatus) tags.push(`+${ultSpec.applyStatus.toUpperCase()}`);
  if (ultSpec.defenseShred) tags.push(`-${ultSpec.defenseShred} DEF`);
  if (ultSpec.partyHealPool) tags.push(`+${ultSpec.partyHealPool} PARTY HP`);

  feed.push({
    id: `roll-${rollSeq++}`,
    timestamp: Date.now(),
    actorName: actor.name,
    label: `ULTIMATE · ${ultSpec.name}`,
    total: dmg,
    isCrit: true,
    damage: dmg,
    detail: `${ultSpec.damageDice} (+${statBonus}) → ${dmg} DMG to ${boss.name} [${tags.join(', ')}]`,
  });

  if (boss.hp > 0) {
    const phaseRes = applyBossPhaseTransition({
      runtime: nextBossRt,
      hp: boss.hp,
      maxHp: boss.maxHp,
      mode: 'turn-based',
      bossPos: { x: boss.position.x, z: boss.position.z },
    });
    nextBossRt = phaseRes.runtime;
    if (phaseRes.transitioned && phaseRes.newPhase) {
      boss.bossPhase = nextBossRt.phaseIndex;
      feed.push({
        id: `roll-${rollSeq++}`,
        timestamp: Date.now(),
        actorName: boss.name,
        label: `PHASE ${nextBossRt.phaseIndex}: ${phaseRes.newPhase.name}`,
        total: boss.hp,
        isCrit: true,
        detail: `${boss.name} entered Phase ${nextBossRt.phaseIndex} (${phaseRes.newPhase.name})!`,
      });
    }
  }

  const nextHitPopups = appendCombatHitPopup(
    pruneCombatHitPopups(state.hitPopups, Date.now()),
    createCombatHitPopup({
      pos: boss.position,
      amount: dmg,
      label: ultSpec.name,
      isCrit: true,
      isHeavy: true,
      rng,
    }),
  );

  return evaluateOutcome(
    {
      ...state,
      combatants,
      bossEncounter: nextBossRt,
      activeZones: nextZones,
      hitPopups: nextHitPopups,
      selectedPowerId: null,
      pendingAction: null,
      aoeHoverPoint: null,
      diceFeed: feed.slice(-16),
    },
    encounter,
  );
}

/**
 * Fires a Black Flag Pre-Boarding Swivel Gun shot before swinging across the gangplank.
 * Softens a deck defender (or wounds the nearest defender) and reduces enemy crew morale.
 */
export function firePreBoardingSwivel(
  state: CombatState,
  targetId?: string | null,
  rng: RngFn = Math.random,
): CombatState {
  if (state.outcome !== 'ongoing' || state.arenaKind !== 'ship-deck' || !state.boardingMeta) {
    return state;
  }
  const shotsLeft = state.boardingMeta.preBoardingSwivelShots ?? 0;
  if (shotsLeft <= 0) return state;

  const enemies = state.combatants.filter((c) => c.team === 'enemy' && c.hp > 0);
  if (enemies.length === 0) return state;

  const target =
    enemies.find((e) => e.id === (targetId ?? state.selectedTargetId)) ?? enemies[0];
  const dmg = rollDiceExpression('1d8+5', rng).total;

  const nextCombatants = state.combatants.map((c) =>
    c.id === target.id ? { ...c, hp: Math.max(0, c.hp - dmg) } : c,
  );
  const nextMorale = Math.max(0, (state.boardingMeta.enemyMorale ?? 100) - 18);
  const remainingEnemies = nextCombatants.filter((c) => c.team === 'enemy' && c.hp > 0);

  const nextMeta: BoardingDeckMeta = {
    ...state.boardingMeta,
    preBoardingSwivelShots: shotsLeft - 1,
    enemyMorale: nextMorale,
  };

  const flagReady = !nextMeta.flagCutRequired || Boolean(nextMeta.flagCutDone);
  const won = remainingEnemies.length === 0 && flagReady;

  return {
    ...state,
    combatants: nextCombatants,
    boardingMeta: nextMeta,
    outcome: won ? 'victory' : state.outcome,
    diceFeed: [
      ...state.diceFeed,
      {
        id: `roll-${rollSeq++}`,
        timestamp: Date.now(),
        actorName: 'Rail Swivel',
        label: 'Pre-Boarding Swivel',
        total: dmg,
        damage: dmg,
        detail: `Pre-boarding swivel struck ${target.name} for ${dmg} dmg! (${shotsLeft - 1} shots left · Morale ${nextMorale}%)`,
      },
    ].slice(-16),
  };
}

/**
 * Cuts down the enemy warship's masthead flag (capital ship boarding objective on Frigates,
 * Man-o'-Wars, and Legendary Vessels), shattering enemy crew morale.
 */
export function cutEnemyMastFlag(state: CombatState): CombatState {
  if (state.outcome !== 'ongoing' || state.arenaKind !== 'ship-deck' || !state.boardingMeta) {
    return state;
  }
  if (!state.boardingMeta.flagCutRequired || state.boardingMeta.flagCutDone) {
    return state;
  }

  const nextMorale = Math.max(0, (state.boardingMeta.enemyMorale ?? 100) - 45);
  const nextMeta: BoardingDeckMeta = {
    ...state.boardingMeta,
    flagCutDone: true,
    enemyMorale: nextMorale,
  };

  // Cutting the masthead flag shakes remaining defenders (removes guarded & deals morale shock)
  const nextCombatants = state.combatants.map((c) =>
    c.team === 'enemy' && c.hp > 0
      ? {
          ...c,
          hp: Math.max(1, c.hp - 6),
          statuses: c.statuses.filter((st) => st.id !== 'guarded'),
        }
      : c,
  );
  const remainingEnemies = nextCombatants.filter((c) => c.team === 'enemy' && c.hp > 0);

  return {
    ...state,
    combatants: nextCombatants,
    boardingMeta: nextMeta,
    outcome: remainingEnemies.length === 0 ? 'victory' : state.outcome,
    diceFeed: [
      ...state.diceFeed,
      {
        id: `roll-${rollSeq++}`,
        timestamp: Date.now(),
        actorName: 'Boarding Party',
        label: 'Cut Enemy Flag',
        total: 45,
        detail: `Severed ${state.boardingMeta.enemyShipName}'s masthead colors! Enemy morale plunged to ${nextMorale}%!`,
      },
    ].slice(-16),
  };
}
