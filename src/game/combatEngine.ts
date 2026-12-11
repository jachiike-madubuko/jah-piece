import {
  CrewMemberData,
  EncounterData,
  EnemyAIArchetype,
  EnemyData,
  ItemData,
  PowerData,
  StatusEffectId,
  WeaponData,
} from '../data/schema';

export interface CombatCoverPoint {
  x: number;
  y: number;
  z: number;
  radius: number;
  label: string;
}

export interface Combatant {
  id: string;
  sourceId: string;
  name: string;
  team: 'party' | 'enemy';
  archetype?: EnemyAIArchetype;
  role?: string;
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
  arenaCenter: { x: number; y: number; z: number };
  coverPoints: CombatCoverPoint[];
  getGroundHeight: (x: number, z: number) => number;
  arenaKind?: 'island' | 'ship-deck';
  boardingShipName?: string;
  boardingEnemyShipId?: string;
  partyStrengthBonus?: number;
  boardingMeta?: Omit<BoardingDeckMeta, 'deckHazards'>;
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

    const c: Combatant = {
      id: `party-${member.id}`,
      sourceId: member.id,
      name: member.name,
      team: 'party',
      role: member.role,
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
      skills: [...member.skills],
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

    const e: Combatant = {
      id: `enemy-${template.id}-${idx}`,
      sourceId: template.id,
      name: params.encounter.enemyIds.length > 2 ? `${template.name} #${idx + 1}` : template.name,
      team: 'enemy',
      archetype: template.archetype,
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
      coatColor: template.coatColor,
      accentColor: template.accentColor,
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

  const firstEnemy = combatants.find((c) => c.team === 'enemy');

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

  updatedCombatants[actorIdx] = {
    ...updatedCombatants[actorIdx],
    position: { x: nx, y: ny, z: nz },
    movementLeft: Math.max(0, Number((active.movementLeft - step).toFixed(1))),
    inCover: isPositionInCover({ x: nx, z: nz }, state.coverPoints),
  };

  return {
    ...state,
    combatants: updatedCombatants,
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

  const combatants = state.combatants.map((c) => ({ ...c, statuses: [...c.statuses] }));
  const actor = combatants[state.turnIndex];
  const target = combatants.find((c) => c.id === targetId);
  if (!actor || actor.hp <= 0 || !target) return state;

  const isBonus = power?.actionType === 'bonus';
  if (isBonus && !actor.bonusAvailable) return state;
  if (!isBonus && !actor.actionAvailable) return state;

  const staminaCost = power ? power.staminaCost : weapon?.staminaCost ?? 0;
  if (actor.stamina < staminaCost) return state;

  const feed = [...state.diceFeed];

  // Self-buff or heal power
  if (power && (power.healAmount || power.damageDice === '0d0')) {
    actor.stamina = Math.max(0, actor.stamina - staminaCost);
    if (isBonus) actor.bonusAvailable = false;
    else actor.actionAvailable = false;

    const recipient = target.team === actor.team ? target : actor;
    const details: string[] = [];
    if (power.healAmount) {
      recipient.hp = Math.min(recipient.maxHp, recipient.hp + power.healAmount);
      details.push(`Healed +${power.healAmount} HP`);
    }
    if (power.statusEffect) {
      recipient.statuses = recipient.statuses.filter((s) => s.id !== power.statusEffect);
      recipient.statuses.push({ id: power.statusEffect, turnsLeft: 2 });
      details.push(`Applied ${power.statusEffect.toUpperCase()}`);
    }

    feed.push({
      id: `roll-${rollSeq++}`,
      timestamp: Date.now(),
      actorName: actor.name,
      label: power.name,
      total: power.healAmount ?? 0,
      detail: `${recipient.name}: ${details.join(' · ')}`,
    });

    return evaluateOutcome({ ...state, combatants, diceFeed: feed.slice(-16), selectedPowerId: null }, encounter);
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
      actor.inCover = isPositionInCover(actor.position, state.coverPoints);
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

  actor.stamina = Math.max(0, actor.stamina - staminaCost);
  if (isBonus) actor.bonusAvailable = false;
  else actor.actionAvailable = false;

  const scalingStatVal = power
    ? actor[power.scalingStat]
    : weapon?.kind === 'ranged'
      ? actor.speed
      : actor.strength;

  const heightAdv = getHeightAdvantage(actor, target);
  const bolsterBonus = hasStatus(actor, 'bolstered') ? 3 : 0;
  const weaponBonus = weapon?.attackBonus ?? 2;
  const attackMod = statToModifier(scalingStatVal) + weaponBonus + heightAdv.attackBonus + bolsterBonus;

  const d20 = rollD20(rng);
  const totalRoll = d20 + attackMod;
  const targetAc = getEffectiveDefense(target);
  const isCrit = d20 === 20;
  const isHit = isCrit || (d20 !== 1 && totalRoll >= targetAc);

  let totalDamage = 0;
  let statusApplied: StatusEffectId | undefined;

  if (isHit) {
    const diceExpr = power ? power.damageDice : weapon?.damageDice ?? actor.attackDice;
    const dmgRoll = rollDiceExpression(diceExpr, rng);
    const fuseDmg = !power && weapon?.fusedBonusDamage ? weapon.fusedBonusDamage : 0;
    totalDamage = dmgRoll.total + heightAdv.damageBonus + fuseDmg;
    if (isCrit) totalDamage = Math.round(totalDamage * 1.6);

    target.hp = Math.max(0, target.hp - totalDamage);

    statusApplied = power?.statusEffect ?? (!power ? weapon?.fusedStatus : undefined);
    if (statusApplied && target.hp > 0) {
      target.statuses = target.statuses.filter((s) => s.id !== statusApplied);
      target.statuses.push({ id: statusApplied, turnsLeft: 2 });
    }
  }

  const tags: string[] = [];
  if (heightAdv.hasAdvantage) tags.push('High Ground +2');
  if (target.inCover) tags.push('Target Cover +3 AC');
  if (isCrit) tags.push('CRIT!');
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

  // Auto-select next alive enemy if current target fell
  let nextSelectedTarget = state.selectedTargetId;
  if (target.hp <= 0) {
    const nextEnemy = combatants.find((c) => c.team === 'enemy' && c.hp > 0);
    nextSelectedTarget = nextEnemy?.id ?? null;
  }

  return evaluateOutcome(
    {
      ...state,
      combatants,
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

  const combatants = state.combatants.map((c) => ({ ...c, statuses: [...c.statuses] }));
  const actor = combatants[state.turnIndex];
  if (!actor || actor.hp <= 0) return state;

  const isBonus = power.actionType === 'bonus';
  if (isBonus && !actor.bonusAvailable) return state;
  if (!isBonus && !actor.actionAvailable) return state;
  if (actor.stamina < power.staminaCost) return state;

  const feed = [...state.diceFeed];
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

  const enemiesInZone = combatants.filter(
    (c) =>
      c.team === 'enemy' &&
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
      isMiss: true,
      detail: `Blast (${radius.toFixed(1)}m radius) detonated on empty ground — 0 foes caught.`,
    });
    return evaluateOutcome(
      {
        ...state,
        combatants,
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
  const perTargetNotes: string[] = [];

  for (const target of enemiesInZone) {
    const d20 = rollD20(rng);
    const totalRoll = d20 + attackMod;
    const targetAc = getEffectiveDefense(target);
    const isCrit = d20 === 20;
    const directHit = isCrit || (d20 !== 1 && totalRoll >= targetAc);
    // AoE deals full damage on hit, or half splash damage on graze/save!
    const dmg = isCrit
      ? Math.round(baseRoll.total * 1.5)
      : directHit
        ? baseRoll.total
        : Math.max(2, Math.floor(baseRoll.total * 0.5));
    target.hp = Math.max(0, target.hp - dmg);
    totalDealt += dmg;
    if (directHit) hitsCount += 1;

    if (directHit && power.statusEffect && target.hp > 0) {
      target.statuses = target.statuses.filter((s) => s.id !== power.statusEffect);
      target.statuses.push({ id: power.statusEffect, turnsLeft: 2 });
    }
    perTargetNotes.push(
      `${target.name.split(' ')[0]} ${dmg}${isCrit ? ' CRIT' : directHit ? '' : ' (glanced)'}`,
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
  if (!currentSelected || currentSelected.hp <= 0) {
    nextSelectedTarget = combatants.find((c) => c.team === 'enemy' && c.hp > 0)?.id ?? null;
  }

  return evaluateOutcome(
    {
      ...state,
      combatants,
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

/** Advance to the next living combatant, ticking status effects (burning/bleeding/stunned) */
export function advanceCombatTurn(state: CombatState, encounter: EncounterData): CombatState {
  if (state.outcome !== 'ongoing') return state;
  const combatants = state.combatants.map((c) => ({ ...c, statuses: [...c.statuses] }));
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

  const nextActor = combatants[nextIdx];
  nextActor.movementLeft = nextActor.maxMovement;
  nextActor.actionAvailable = true;
  nextActor.bonusAvailable = true;
  nextActor.reactionAvailable = true;
  nextActor.stamina = Math.min(nextActor.maxStamina, nextActor.stamina + 12);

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
      moveMode: false,
      selectedPowerId: null,
      diceFeed: feed.slice(-16),
    },
    encounter,
  );

  // If next actor died from burn/bleed, advance again
  if (nextState.outcome === 'ongoing' && nextState.combatants[nextState.turnIndex].hp <= 0) {
    nextState = advanceCombatTurn(nextState, encounter);
  }

  return nextState;
}

/**
 * Distinct Enemy AI decision policy based on archetype:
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

  // Archetype target selection
  let chosenTarget = partyTargets[0];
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

  const dist = Math.hypot(chosenTarget.position.x - actor.position.x, chosenTarget.position.z - actor.position.z);

  // Ranged AI kites away if a melee pirate is too close
  if (actor.archetype === 'ranged' && dist < 4.0 && actor.movementLeft > 1) {
    const awayX = actor.position.x + (actor.position.x - chosenTarget.position.x);
    const awayZ = actor.position.z + (actor.position.z - chosenTarget.position.z);
    s = moveCombatant(s, awayX, awayZ, getGroundHeight, rng);
  } else if (dist > actor.attackRange && actor.movementLeft > 0.5) {
    // Move toward target
    const moveTargetX = chosenTarget.position.x - ((chosenTarget.position.x - actor.position.x) / Math.max(0.1, dist)) * (actor.attackRange * 0.8);
    const moveTargetZ = chosenTarget.position.z - ((chosenTarget.position.z - actor.position.z) / Math.max(0.1, dist)) * (actor.attackRange * 0.8);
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
