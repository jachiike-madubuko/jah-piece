/**
 * ============================================================================
 * PURE SHIP-TO-SHIP NAVAL BATTLE & BOARDING ENGINE
 * ============================================================================
 * Decoupled from React/Three.js so all ship combat rules, upgrade scaling,
 * multi-ship flotilla generation, cannon physics, and boarding transitions
 * are deterministic and unit-testable via `node:test`.
 */

import { IslandData } from '../data/schema';

export type EnemyShipClass =
  | 'cutter'
  | 'corvette'
  | 'frigate'
  | 'destroyer'
  | 'rival-flagship';

export type NavalEncounterKind = 'navy-patrol' | 'navy-flotilla' | 'rival-fleet';

export interface PlayerShipInput {
  hull: number;
  maxHull: number;
  speed: number;
  cannonPower: number;
  upgrades: string[];
}

export interface CrewShipBonusesInput {
  speedBonus: number;
  hullBonus: number;
  cannonBonus: number;
  healBonus: number;
  yieldBonus: number;
  moraleBonus: number;
}

export interface ComputedPlayerNavalStats {
  maxHull: number;
  cannonPower: number;
  maxSpeed: number;
  grappleRange: number;
  boardingStrengthBonus: number;
  broadsideCooldownSec: number;
  repairAmount: number;
  installedUpgradesCount: number;
  powerRating: number;
}

export interface NavalPlayerShipState {
  x: number;
  z: number;
  yaw: number;
  speed: number;
  maxSpeed: number;
  hull: number;
  maxHull: number;
  cannonPower: number;
  cannonCooldown: number;
  maxCannonCooldown: number;
  chainCooldown: number;
  maxChainCooldown: number;
  repairCooldown: number;
  maxRepairCooldown: number;
  braceTimer: number;
  grappleRange: number;
  boardingStrengthBonus: number;
  repairAmount: number;
  hitFlashTimer: number;
}

export interface NavalEnemyShip {
  id: string;
  name: string;
  shipClass: EnemyShipClass;
  faction: 'navy' | 'rival';
  x: number;
  z: number;
  yaw: number;
  speed: number;
  maxSpeed: number;
  hull: number;
  maxHull: number;
  sailsHp: number;
  maxSailsHp: number;
  cannonPower: number;
  cannonCooldown: number;
  maxCannonCooldown: number;
  preferredRange: number;
  orbitSign: 1 | -1;
  crewEnemyIds: string[];
  sinkRewardGold: number;
  captureRewardGold: number;
  bountyReward: number;
  xpReward: number;
  hullTint: string;
  scale: number;
  status: 'active' | 'sunk' | 'captured';
  hitFlashTimer: number;
  barrageHits: number;
}

export interface BoardingCarryoverStats {
  hullDamageRatio: number;
  sailDamageRatio: number;
  barrageDamageRatio: number;
  enemyHpPenaltyPct: number;
  partyInitiativeBonus: number;
  inflictOpeningBurn: boolean;
  partyStrengthBonus: number;
  barrageHits: number;
}

export interface NavalProjectile {
  id: string;
  fromTeam: 'player' | 'enemy';
  targetShipId: string | null;
  kind: 'cannonball' | 'chain-shot';
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  damage: number;
  ttl: number;
}

export interface NavalLogEntry {
  id: string;
  text: string;
  tone: 'info' | 'hit' | 'warning' | 'boarding' | 'victory';
}

export interface NavalBattleSummary {
  shipsSunk: number;
  shipsCaptured: number;
  goldEarned: number;
  bountyEarned: number;
  xpEarned: number;
  loot: Array<{ itemId: string; qty: number }>;
}

export interface NavalBattleState {
  id: string;
  title: string;
  islandId: string;
  islandName: string;
  dangerLevel: number;
  encounterKind: NavalEncounterKind;
  seaOrigin: { x: number; z: number };
  arenaRadius: number;
  elapsedSec: number;
  playerPowerRating: number;
  enemyFleetRating: number;
  playerShip: NavalPlayerShipState;
  enemyShips: NavalEnemyShip[];
  selectedEnemyShipId: string | null;
  projectiles: NavalProjectile[];
  log: NavalLogEntry[];
  outcome: 'ongoing' | 'victory' | 'defeat';
  activeBoardingShipId: string | null;
  summary: NavalBattleSummary;
}

export type NavalRngFn = () => number;

let projSeq = 1;
let logSeq = 1;

export const NAVAL_ARENA_RADIUS = 64;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function normalizeAngle(rad: number): number {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function appendLog(
  log: NavalLogEntry[],
  text: string,
  tone: NavalLogEntry['tone'],
): NavalLogEntry[] {
  return [...log, { id: `nlog-${logSeq++}`, text, tone }].slice(-8);
}

/**
 * Computes effective Dawnbreaker naval stats from installed ship upgrades and recruited crew passives.
 * Directly scales hull survivability, broadside firepower, sailing speed, and grapple boarding capability.
 */
export function computePlayerNavalStats(
  ship: PlayerShipInput,
  crewBonuses: CrewShipBonusesInput,
): ComputedPlayerNavalStats {
  const upgrades = new Set(ship.upgrades);
  const hasGrapplingRam = upgrades.has('upg-grappling-ram');
  const hasHeavyMortar = upgrades.has('upg-heavy-mortar');

  const maxHull = Math.max(80, Math.round(ship.maxHull + crewBonuses.hullBonus));
  const cannonPower = Math.max(10, Math.round(ship.cannonPower + crewBonuses.cannonBonus));
  const maxSpeed = Math.max(12, Math.round(ship.speed + crewBonuses.speedBonus));
  const grappleRange = 28 + (hasGrapplingRam ? 12 : 0);
  const boardingStrengthBonus = hasGrapplingRam ? 3 : 0;
  const broadsideCooldownSec = hasHeavyMortar ? 2.0 : 2.5;
  const repairAmount = Math.round(maxHull * (0.24 + crewBonuses.healBonus * 0.008));

  const powerRating = Math.round(
    maxHull * 0.6 + cannonPower * 3.4 + maxSpeed * 1.8 + (hasGrapplingRam ? 22 : 0),
  );

  return {
    maxHull,
    cannonPower,
    maxSpeed,
    grappleRange,
    boardingStrengthBonus,
    broadsideCooldownSec,
    repairAmount,
    installedUpgradesCount: ship.upgrades.length,
    powerRating,
  };
}

interface ShipBlueprint {
  shipClass: EnemyShipClass;
  name: string;
  faction: 'navy' | 'rival';
  maxHull: number;
  maxSailsHp: number;
  maxSpeed: number;
  cannonPower: number;
  maxCannonCooldown: number;
  preferredRange: number;
  crewEnemyIds: string[];
  sinkRewardGold: number;
  captureRewardGold: number;
  bountyReward: number;
  xpReward: number;
  hullTint: string;
  scale: number;
}

const SHIP_BLUEPRINTS: Record<string, ShipBlueprint> = {
  cutter: {
    shipClass: 'cutter',
    name: 'GNS Seagull Cutter',
    faction: 'navy',
    maxHull: 78,
    maxSailsHp: 50,
    maxSpeed: 15,
    cannonPower: 11,
    maxCannonCooldown: 3.6,
    preferredRange: 24,
    crewEnemyIds: ['enemy-marine-grunt', 'enemy-navy-ensign'],
    sinkRewardGold: 95,
    captureRewardGold: 165,
    bountyReward: 450_000,
    xpReward: 85,
    hullTint: '#5c6b7c',
    scale: 0.92,
  },
  corvette: {
    shipClass: 'corvette',
    name: 'GNS Stormfinch Corvette',
    faction: 'navy',
    maxHull: 105,
    maxSailsHp: 65,
    maxSpeed: 14,
    cannonPower: 14,
    maxCannonCooldown: 3.3,
    preferredRange: 27,
    crewEnemyIds: ['enemy-navy-ensign', 'enemy-navy-marksman'],
    sinkRewardGold: 135,
    captureRewardGold: 225,
    bountyReward: 750_000,
    xpReward: 115,
    hullTint: '#485a6f',
    scale: 1.0,
  },
  frigate: {
    shipClass: 'frigate',
    name: 'GNS Ironwake Frigate',
    faction: 'navy',
    maxHull: 145,
    maxSailsHp: 82,
    maxSpeed: 12.5,
    cannonPower: 18,
    maxCannonCooldown: 3.1,
    preferredRange: 28,
    crewEnemyIds: ['enemy-navy-ensign', 'enemy-navy-marksman', 'enemy-navy-commander'],
    sinkRewardGold: 195,
    captureRewardGold: 320,
    bountyReward: 1_250_000,
    xpReward: 160,
    hullTint: '#364960',
    scale: 1.14,
  },
  destroyer: {
    shipClass: 'destroyer',
    name: 'GNS Leviathan Flagship',
    faction: 'navy',
    maxHull: 210,
    maxSailsHp: 110,
    maxSpeed: 11.5,
    cannonPower: 24,
    maxCannonCooldown: 2.8,
    preferredRange: 30,
    crewEnemyIds: ['enemy-navy-ensign', 'enemy-navy-marksman', 'enemy-vice-admiral'],
    sinkRewardGold: 310,
    captureRewardGold: 490,
    bountyReward: 2_200_000,
    xpReward: 240,
    hullTint: '#253549',
    scale: 1.28,
  },
  rivalFlagship: {
    shipClass: 'rival-flagship',
    name: 'Crimson Jaw Brigantine',
    faction: 'rival',
    maxHull: 155,
    maxSailsHp: 85,
    maxSpeed: 14.5,
    cannonPower: 20,
    maxCannonCooldown: 3.0,
    preferredRange: 25,
    crewEnemyIds: ['enemy-rival-marauder', 'enemy-sea-brute'],
    sinkRewardGold: 240,
    captureRewardGold: 380,
    bountyReward: 1_500_000,
    xpReward: 185,
    hullTint: '#5b2220',
    scale: 1.18,
  },
  rivalEscort: {
    shipClass: 'corvette',
    name: 'Red Fang Raider',
    faction: 'rival',
    maxHull: 92,
    maxSailsHp: 60,
    maxSpeed: 16,
    cannonPower: 13,
    maxCannonCooldown: 3.4,
    preferredRange: 22,
    crewEnemyIds: ['enemy-rival-marauder', 'enemy-rival-marauder'],
    sinkRewardGold: 130,
    captureRewardGold: 210,
    bountyReward: 650_000,
    xpReward: 105,
    hullTint: '#6c2924',
    scale: 0.96,
  },
};

function computeEnemyFleetRating(ships: NavalEnemyShip[]): number {
  return Math.round(
    ships.reduce((sum, s) => sum + s.maxHull * 0.55 + s.cannonPower * 3.0 + s.maxSpeed * 1.1, 0),
  );
}

/**
 * Generates a dedicated Ship-to-Ship Naval Battle scaled by island danger level and bounty.
 * Later islands (Danger 2-4) escalate from solo cutters to 2-ship squadrons and 3-ship Navy Buster Flotillas.
 */
export function createNavalBattleState(params: {
  island: IslandData;
  bounty: number;
  ship: PlayerShipInput;
  crewBonuses: CrewShipBonusesInput;
  seaOrigin: { x: number; z: number };
  encounterKind?: NavalEncounterKind;
  forcedFleetSize?: number;
}): NavalBattleState {
  const { island, bounty, ship, crewBonuses, seaOrigin } = params;
  const encounterKind: NavalEncounterKind =
    params.encounterKind ??
    (island.dangerLevel >= 3 ? 'navy-flotilla' : 'navy-patrol');

  const stats = computePlayerNavalStats(ship, crewBonuses);
  const startHull = clamp(
    Math.round(Math.min(stats.maxHull, Math.max(ship.hull, stats.maxHull * 0.65))),
    40,
    stats.maxHull,
  );

  // Determine enemy fleet composition by danger tier & bounty
  let blueprints: Array<{ bp: ShipBlueprint; suffix?: string }> = [];
  if (encounterKind === 'rival-fleet') {
    blueprints = [
      { bp: SHIP_BLUEPRINTS.rivalFlagship },
      { bp: SHIP_BLUEPRINTS.rivalEscort },
    ];
    if (island.dangerLevel >= 3 || (params.forcedFleetSize ?? 0) >= 3) {
      blueprints.push({ bp: SHIP_BLUEPRINTS.rivalEscort, suffix: ' II' });
    }
  } else {
    const targetCount = params.forcedFleetSize
      ? clamp(params.forcedFleetSize, 1, 3)
      : island.dangerLevel >= 3 || bounty >= 4_000_000 || encounterKind === 'navy-flotilla'
        ? 3
        : island.dangerLevel === 2 || bounty >= 1_500_000
          ? 2
          : 1;

    if (targetCount === 1) {
      blueprints = [{ bp: SHIP_BLUEPRINTS.cutter }];
    } else if (targetCount === 2) {
      blueprints = [
        { bp: SHIP_BLUEPRINTS.frigate },
        { bp: SHIP_BLUEPRINTS.corvette },
      ];
    } else {
      blueprints = [
        { bp: SHIP_BLUEPRINTS.destroyer },
        { bp: SHIP_BLUEPRINTS.frigate, suffix: ' Alpha' },
        { bp: SHIP_BLUEPRINTS.corvette, suffix: ' Beta' },
      ];
    }
  }

  const enemyShips: NavalEnemyShip[] = blueprints.map(({ bp, suffix }, idx) => {
    const spreadX =
      blueprints.length === 1
        ? 0
        : blueprints.length === 2
          ? idx === 0
            ? -15
            : 15
          : (idx - 1) * 20;
    const zOffset = idx === 0 ? -12 : -18 - idx * 3;

    return {
      id: `nship-${idx + 1}-${bp.shipClass}`,
      name: `${bp.name}${suffix ?? ''}`,
      shipClass: bp.shipClass,
      faction: bp.faction,
      x: spreadX,
      z: zOffset,
      yaw: 0, // facing south toward player initially
      speed: bp.maxSpeed * 0.55,
      maxSpeed: bp.maxSpeed,
      hull: bp.maxHull,
      maxHull: bp.maxHull,
      sailsHp: bp.maxSailsHp,
      maxSailsHp: bp.maxSailsHp,
      cannonPower: bp.cannonPower,
      cannonCooldown: 1.6 + idx * 0.9,
      maxCannonCooldown: bp.maxCannonCooldown,
      preferredRange: bp.preferredRange,
      orbitSign: idx % 2 === 0 ? 1 : -1,
      crewEnemyIds: [...bp.crewEnemyIds],
      sinkRewardGold: bp.sinkRewardGold,
      captureRewardGold: bp.captureRewardGold,
      bountyReward: bp.bountyReward,
      xpReward: bp.xpReward,
      hullTint: bp.hullTint,
      scale: bp.scale,
      status: 'active',
      hitFlashTimer: 0,
      barrageHits: 0,
    };
  });

  const enemyFleetRating = computeEnemyFleetRating(enemyShips);
  const title =
    enemyShips.length >= 3
      ? `${island.name} Buster Flotilla (${enemyShips.length} Warships)`
      : enemyShips.length === 2
        ? `${island.name} Sea Squadron (${enemyShips.length} Ships)`
        : `${island.name} Coastal Interception`;

  const introLog: NavalLogEntry[] = [
    {
      id: `nlog-${logSeq++}`,
      text: `${enemyShips.length} hostile ${enemyShips.length === 1 ? 'warship closes' : 'warships close'} in off ${island.name}! Fire broadsides or close to Grapple & Board.`,
      tone: 'warning',
    },
  ];
  if (enemyFleetRating > stats.powerRating * 1.15) {
    introLog.push({
      id: `nlog-${logSeq++}`,
      text: `Enemy fleet outguns Dawnbreaker (${enemyFleetRating} vs ${stats.powerRating}). Chain-shot sails and board ships, or upgrade ship hull & cannons!`,
      tone: 'info',
    });
  }

  return {
    id: `naval-${Date.now()}`,
    title,
    islandId: island.id,
    islandName: island.name,
    dangerLevel: island.dangerLevel,
    encounterKind,
    seaOrigin,
    arenaRadius: NAVAL_ARENA_RADIUS,
    elapsedSec: 0,
    playerPowerRating: stats.powerRating,
    enemyFleetRating,
    playerShip: {
      x: 0,
      z: 14,
      yaw: Math.PI, // facing north toward enemy ships
      speed: 5,
      maxSpeed: stats.maxSpeed,
      hull: startHull,
      maxHull: stats.maxHull,
      cannonPower: stats.cannonPower,
      cannonCooldown: 0,
      maxCannonCooldown: stats.broadsideCooldownSec,
      chainCooldown: 0,
      maxChainCooldown: 4.5,
      repairCooldown: 0,
      maxRepairCooldown: 9.0,
      braceTimer: 0,
      grappleRange: stats.grappleRange,
      boardingStrengthBonus: stats.boardingStrengthBonus,
      repairAmount: stats.repairAmount,
      hitFlashTimer: 0,
    },
    enemyShips,
    selectedEnemyShipId: enemyShips[0]?.id ?? null,
    projectiles: [],
    log: introLog,
    outcome: 'ongoing',
    activeBoardingShipId: null,
    summary: {
      shipsSunk: 0,
      shipsCaptured: 0,
      goldEarned: 0,
      bountyEarned: 0,
      xpEarned: 0,
      loot: [],
    },
  };
}

export function getDistanceToEnemyShip(
  state: NavalBattleState,
  ship: NavalEnemyShip,
): number {
  return Math.hypot(ship.x - state.playerShip.x, ship.z - state.playerShip.z);
}

/**
 * Computes tactical advantages carried over from successful cannon barrages into
 * the person-to-person enemy ship-deck boarding skirmish.
 */
export function computeBoardingCarryover(
  ship: NavalEnemyShip,
  boardingStrengthBonus: number,
): BoardingCarryoverStats {
  const hullDamageRatio = clamp(1 - ship.hull / Math.max(1, ship.maxHull), 0, 1);
  const sailDamageRatio = clamp(1 - ship.sailsHp / Math.max(1, ship.maxSailsHp), 0, 1);
  const barrageDamageRatio = clamp(hullDamageRatio * 0.65 + sailDamageRatio * 0.35, 0, 1);
  const softened = ship.barrageHits >= 1 || hullDamageRatio >= 0.15 || sailDamageRatio >= 0.15;
  const enemyHpPenaltyPct = softened
    ? clamp(Math.round(barrageDamageRatio * 42 + Math.min(3, ship.barrageHits) * 4), 10, 38)
    : 0;
  const partyInitiativeBonus = softened ? (barrageDamageRatio >= 0.35 ? 4 : 2) : 0;
  const inflictOpeningBurn = ship.barrageHits >= 2 || hullDamageRatio >= 0.38;

  return {
    hullDamageRatio,
    sailDamageRatio,
    barrageDamageRatio,
    enemyHpPenaltyPct,
    partyInitiativeBonus,
    inflictOpeningBurn,
    partyStrengthBonus: boardingStrengthBonus,
    barrageHits: ship.barrageHits,
  };
}

/**
 * Boarding eligibility check:
 * Requires at least one successful cannon barrage (Broadside or Chain-Shot) to breach
 * enemy defenses & open the grappling window, plus being within effective grapple range.
 */
export function canBoardEnemyShip(
  state: NavalBattleState,
  shipId: string | null,
): { allowed: boolean; reason: string; distance: number; barrageReady: boolean } {
  if (state.outcome !== 'ongoing') {
    return { allowed: false, reason: 'Naval battle already resolved.', distance: 999, barrageReady: false };
  }
  const target =
    state.enemyShips.find((s) => s.id === shipId && s.status === 'active') ??
    state.enemyShips.find((s) => s.status === 'active');
  if (!target) {
    return { allowed: false, reason: 'No active enemy ship to board.', distance: 999, barrageReady: false };
  }
  const dist = Math.round(getDistanceToEnemyShip(state, target));
  const grappleRange = state.playerShip.grappleRange;
  const barrageReady =
    target.barrageHits >= 1 ||
    target.sailsHp < target.maxSailsHp * 0.85 ||
    target.hull < target.maxHull * 0.85;

  if (!barrageReady) {
    return {
      allowed: false,
      reason: `Fire a Broadside [J] or Chain-Shot [K] barrage on ${target.name} first to breach its deck for boarding!`,
      distance: dist,
      barrageReady: false,
    };
  }

  const effectiveRange = grappleRange + 14;
  if (dist <= effectiveRange) {
    return {
      allowed: true,
      reason: `Barrage breached ${target.name} (${dist}m) — Grappling hooks locked!`,
      distance: dist,
      barrageReady: true,
    };
  }
  return {
    allowed: false,
    reason: `Barrage landed! Close within ${effectiveRange}m (currently ${dist}m) to grapple & board.`,
    distance: dist,
    barrageReady: true,
  };
}

function pickNextActiveShipId(ships: NavalEnemyShip[], preferredId: string | null): string | null {
  if (preferredId && ships.some((s) => s.id === preferredId && s.status === 'active')) {
    return preferredId;
  }
  return ships.find((s) => s.status === 'active')?.id ?? null;
}

function mergeLoot(
  existing: Array<{ itemId: string; qty: number }>,
  itemId: string,
  qty: number,
): Array<{ itemId: string; qty: number }> {
  const found = existing.find((l) => l.itemId === itemId);
  if (found) {
    return existing.map((l) => (l.itemId === itemId ? { ...l, qty: l.qty + qty } : l));
  }
  return [...existing, { itemId, qty }];
}

/**
 * Fires either a Heavy Broadside ('cannonball', high hull damage) or
 * Chain-Shot Rigging Volley ('chain-shot', shreds enemy sails so you can board easily).
 */
export function firePlayerBroadside(
  state: NavalBattleState,
  kind: 'cannonball' | 'chain-shot',
  rng: NavalRngFn = Math.random,
): NavalBattleState {
  if (state.outcome !== 'ongoing') return state;
  const p = state.playerShip;
  if (kind === 'cannonball' && p.cannonCooldown > 0.05) return state;
  if (kind === 'chain-shot' && p.chainCooldown > 0.05) return state;

  const target =
    state.enemyShips.find((s) => s.id === state.selectedEnemyShipId && s.status === 'active') ??
    state.enemyShips.find((s) => s.status === 'active');
  if (!target) return state;

  const dx = target.x - p.x;
  const dz = target.z - p.z;
  const dist = Math.max(4, Math.hypot(dx, dz));
  const rangeFactor = dist <= 34 ? 1.0 : dist <= 52 ? 0.85 : 0.7;

  const variance = 0.88 + rng() * 0.24;
  const baseDamage = Math.round(p.cannonPower * (kind === 'cannonball' ? 1.55 : 0.65) * rangeFactor * variance);
  const sailDamage = kind === 'chain-shot' ? Math.round((24 + p.cannonPower * 0.9) * variance) : Math.round(baseDamage * 0.2);

  // Spawn 3 visual arc projectiles from player ship toward enemy ship
  const flightTime = clamp(dist / 42, 0.35, 1.15);
  const newProjectiles: NavalProjectile[] = [-1, 0, 1].map((spread) => {
    const perpX = (-dz / dist) * spread * 1.6;
    const perpZ = (dx / dist) * spread * 1.6;
    const startX = p.x + perpX;
    const startZ = p.z + perpZ;
    return {
      id: `nproj-${projSeq++}`,
      fromTeam: 'player',
      targetShipId: target.id,
      kind,
      x: startX,
      y: 2.3,
      z: startZ,
      vx: (target.x - startX) / flightTime,
      vy: 6.5 + dist * 0.08,
      vz: (target.z - startZ) / flightTime,
      damage: 0, // damage resolved deterministically below so rapid boarding/tests stay crisp
      ttl: flightTime,
    };
  });

  let summary = { ...state.summary, loot: [...state.summary.loot] };
  let log = state.log;
  const updatedShips = state.enemyShips.map((ship) => {
    if (ship.id !== target.id) return ship;
    const nextHull = Math.max(0, ship.hull - baseDamage);
    const nextSails = Math.max(0, ship.sailsHp - sailDamage);
    const sunk = nextHull <= 0;

    if (sunk) {
      summary.shipsSunk += 1;
      summary.goldEarned += ship.sinkRewardGold;
      summary.bountyEarned += ship.bountyReward;
      summary.xpEarned += ship.xpReward;
      summary.loot = mergeLoot(summary.loot, 'iron-ore', 1);
      summary.loot = mergeLoot(summary.loot, 'driftwood', 2);
      log = appendLog(
        log,
        `Direct broadside! ${ship.name} shattered and sunk (+${ship.sinkRewardGold}G).`,
        'victory',
      );
    } else if (kind === 'chain-shot') {
      log = appendLog(
        log,
        `Chain-shot ripped ${ship.name}'s rigging (-${sailDamage} Sails, -${baseDamage} Hull)! Ready to Grapple & Board.`,
        'hit',
      );
    } else {
      log = appendLog(
        log,
        `Dawnbreaker broadside slammed ${ship.name} for ${baseDamage} hull damage! Deck breached — ready to Grapple & Board [E].`,
        'hit',
      );
    }

    return {
      ...ship,
      hull: nextHull,
      sailsHp: nextSails,
      status: sunk ? ('sunk' as const) : ship.status,
      hitFlashTimer: 0.45,
      barrageHits: ship.barrageHits + 1,
    };
  });

  const remainingActive = updatedShips.filter((s) => s.status === 'active');
  const outcome: NavalBattleState['outcome'] = remainingActive.length === 0 ? 'victory' : 'ongoing';
  if (outcome === 'victory') {
    log = appendLog(
      log,
      `Enemy fleet defeated! Dawnbreaker rules the waters of ${state.islandName}.`,
      'victory',
    );
  }

  return {
    ...state,
    playerShip: {
      ...p,
      cannonCooldown: kind === 'cannonball' ? p.maxCannonCooldown : p.cannonCooldown,
      chainCooldown: kind === 'chain-shot' ? p.maxChainCooldown : p.chainCooldown,
    },
    enemyShips: updatedShips,
    selectedEnemyShipId: pickNextActiveShipId(updatedShips, state.selectedEnemyShipId),
    projectiles: [...state.projectiles, ...newProjectiles].slice(-36),
    log,
    outcome,
    summary,
  };
}

/** Emergency deck repair + 4s Brace stance (-50% incoming cannon damage) */
export function usePlayerHullRepair(state: NavalBattleState): NavalBattleState {
  if (state.outcome !== 'ongoing') return state;
  const p = state.playerShip;
  if (p.repairCooldown > 0.05) return state;

  const healed = Math.min(p.maxHull - p.hull, p.repairAmount);
  const nextHull = Math.min(p.maxHull, p.hull + p.repairAmount);

  return {
    ...state,
    playerShip: {
      ...p,
      hull: nextHull,
      repairCooldown: p.maxRepairCooldown,
      braceTimer: 4.0,
    },
    log: appendLog(
      state.log,
      `Crew braced for impact & patched hull (+${healed} Hull HP, 50% damage reduction for 4s).`,
      'info',
    ),
  };
}

/**
 * Transitions a Naval Battle when the player wins a 3D Ship-Deck Boarding Battle.
 * Captures the boarded enemy ship for bonus plunder (+60% gold & extra shipwright parts).
 * If other enemy ships remain, combat returns seamlessly to the Naval Ship-to-Ship arena!
 */
export function applyBoardingVictoryToNaval(
  state: NavalBattleState,
  boardedShipId: string,
): NavalBattleState {
  const target = state.enemyShips.find((s) => s.id === boardedShipId);
  if (!target || target.status !== 'active') {
    return { ...state, activeBoardingShipId: null };
  }

  let summary = { ...state.summary, loot: [...state.summary.loot] };
  summary.shipsCaptured += 1;
  summary.goldEarned += target.captureRewardGold;
  summary.bountyEarned += Math.round(target.bountyReward * 1.2);
  summary.xpEarned += Math.round(target.xpReward * 1.2);
  summary.loot = mergeLoot(summary.loot, 'iron-ore', 2);
  summary.loot = mergeLoot(summary.loot, 'sailcloth', 1);

  const updatedShips = state.enemyShips.map((ship) =>
    ship.id === boardedShipId
      ? { ...ship, hull: 0, sailsHp: 0, status: 'captured' as const }
      : ship,
  );
  const remaining = updatedShips.filter((s) => s.status === 'active');
  const outcome: NavalBattleState['outcome'] = remaining.length === 0 ? 'victory' : 'ongoing';

  let log = appendLog(
    state.log,
    `BOARDING VICTORY! Captured ${target.name} (+${target.captureRewardGold}G plunder & ship materials)!`,
    'boarding',
  );
  if (outcome === 'victory') {
    log = appendLog(
      log,
      `All hostile vessels neutralized! Victory over the ${state.islandName} fleet!`,
      'victory',
    );
  } else {
    log = appendLog(
      log,
      `${remaining.length} enemy ${remaining.length === 1 ? 'ship remains' : 'ships remain'} — returning to the helm!`,
      'warning',
    );
  }

  return {
    ...state,
    enemyShips: updatedShips,
    selectedEnemyShipId: pickNextActiveShipId(updatedShips, null),
    activeBoardingShipId: null,
    outcome,
    log,
    summary,
  };
}

/**
 * Handles a failed boarding attempt: crew retreats to Dawnbreaker with a hull penalty
 * and naval battle resumes (unless Dawnbreaker's hull falls to 0).
 */
export function applyBoardingDefeatToNaval(state: NavalBattleState): NavalBattleState {
  const nextHull = Math.max(0, state.playerShip.hull - 22);
  const outcome: NavalBattleState['outcome'] = nextHull <= 0 ? 'defeat' : 'ongoing';
  return {
    ...state,
    playerShip: {
      ...state.playerShip,
      hull: nextHull,
      hitFlashTimer: 0.6,
    },
    activeBoardingShipId: null,
    outcome,
    log: appendLog(
      state.log,
      outcome === 'defeat'
        ? 'Boarding party repelled and Dawnbreaker sustained critical hull failure!'
        : 'Boarding party forced back to Dawnbreaker (-22 Hull). Regroup and fire broadsides!',
      'warning',
    ),
  };
}

/**
 * Advances the real-time Ship-to-Ship Naval Battle simulation by `dt` seconds.
 * Updates player ship steering, multi-ship enemy AI policies, cannonball arcs, and incoming fire.
 */
export function stepNavalBattleSim(
  state: NavalBattleState,
  input: { throttle: number; turn: number },
  dt: number,
  rng: NavalRngFn = Math.random,
): NavalBattleState {
  if (state.outcome !== 'ongoing') return state;
  const clampedDt = Math.min(dt, 0.12);

  // 1. Update player ship steering & cooldowns
  const p = { ...state.playerShip };
  p.cannonCooldown = Math.max(0, p.cannonCooldown - clampedDt);
  p.chainCooldown = Math.max(0, p.chainCooldown - clampedDt);
  p.repairCooldown = Math.max(0, p.repairCooldown - clampedDt);
  p.braceTimer = Math.max(0, p.braceTimer - clampedDt);
  p.hitFlashTimer = Math.max(0, p.hitFlashTimer - clampedDt);

  const turnRate = 1.45;
  p.yaw = normalizeAngle(p.yaw + input.turn * turnRate * clampedDt);
  const targetSpeed =
    input.throttle > 0
      ? p.maxSpeed * 0.72
      : input.throttle < 0
        ? -p.maxSpeed * 0.25
        : p.speed * Math.pow(0.45, clampedDt);
  p.speed += (targetSpeed - p.speed) * Math.min(1, clampedDt * 3.2);

  p.x += Math.sin(p.yaw) * p.speed * clampedDt;
  p.z += Math.cos(p.yaw) * p.speed * clampedDt;

  // Keep player ship smoothly inside naval engagement perimeter
  const pDistFromCenter = Math.hypot(p.x, p.z);
  const maxPlayerR = state.arenaRadius - 6;
  if (pDistFromCenter > maxPlayerR) {
    const scale = maxPlayerR / pDistFromCenter;
    p.x *= scale;
    p.z *= scale;
  }

  // 2. Step projectiles
  const nextProjectiles: NavalProjectile[] = [];
  for (const proj of state.projectiles) {
    const nextTtl = proj.ttl - clampedDt;
    if (nextTtl <= 0) continue;
    nextProjectiles.push({
      ...proj,
      x: proj.x + proj.vx * clampedDt,
      y: Math.max(0.2, proj.y + proj.vy * clampedDt),
      z: proj.z + proj.vz * clampedDt,
      vy: proj.vy - 18 * clampedDt,
      ttl: nextTtl,
    });
  }

  // 3. Step enemy ships & broadside AI
  let log = state.log;
  const nextEnemies = state.enemyShips.map((ship) => {
    if (ship.status !== 'active') return ship;
    const s = { ...ship };
    s.hitFlashTimer = Math.max(0, s.hitFlashTimer - clampedDt);
    s.cannonCooldown = Math.max(0, s.cannonCooldown - clampedDt);

    const dx = p.x - s.x;
    const dz = p.z - s.z;
    const dist = Math.max(1, Math.hypot(dx, dz));
    const angleToPlayer = Math.atan2(dx, dz);

    // Sails damage dramatically slows enemy ship speed (making Chain-Shot -> Boarding super rewarding!)
    const sailRatio = clamp(s.sailsHp / Math.max(1, s.maxSailsHp), 0.18, 1);
    const effectiveMaxSpeed = s.maxSpeed * (0.28 + 0.72 * sailRatio);

    // Distinct ship AI steering: close in if far, circle broadside at preferredRange, peel off if too close
    let desiredYaw = angleToPlayer;
    if (dist < s.preferredRange - 7) {
      desiredYaw = normalizeAngle(angleToPlayer + s.orbitSign * 1.95);
    } else if (dist <= s.preferredRange + 8) {
      desiredYaw = normalizeAngle(angleToPlayer + s.orbitSign * 1.35);
    }

    const yawDiff = normalizeAngle(desiredYaw - s.yaw);
    s.yaw = normalizeAngle(s.yaw + clamp(yawDiff, -1.1 * clampedDt, 1.1 * clampedDt));
    s.speed = effectiveMaxSpeed * 0.62;
    s.x += Math.sin(s.yaw) * s.speed * clampedDt;
    s.z += Math.cos(s.yaw) * s.speed * clampedDt;

    // Soft separation from center boundary
    const r = Math.hypot(s.x, s.z);
    if (r > state.arenaRadius - 8) {
      const k = (state.arenaRadius - 8) / r;
      s.x *= k;
      s.z *= k;
    }

    // Enemy broadside fire when in cannon range and cooldown ready
    if (s.cannonCooldown <= 0 && dist <= 48) {
      const accuracyPenalty = dist > 34 ? 0.78 : 1.0;
      const braceFactor = p.braceTimer > 0 ? 0.5 : 1.0;
      const rawDmg = Math.round(
        s.cannonPower * (0.8 + rng() * 0.35) * accuracyPenalty * braceFactor,
      );
      const finalDmg = Math.max(3, rawDmg);
      p.hull = Math.max(0, p.hull - finalDmg);
      p.hitFlashTimer = 0.42;
      s.cannonCooldown = s.maxCannonCooldown * (0.9 + rng() * 0.25);

      const flight = clamp(dist / 38, 0.4, 1.1);
      nextProjectiles.push({
        id: `nproj-${projSeq++}`,
        fromTeam: 'enemy',
        targetShipId: null,
        kind: 'cannonball',
        x: s.x,
        y: 2.3,
        z: s.z,
        vx: (p.x - s.x) / flight,
        vy: 6.2 + dist * 0.08,
        vz: (p.z - s.z) / flight,
        damage: finalDmg,
        ttl: flight,
      });

      log = appendLog(
        log,
        `${s.name} fired a broadside — Dawnbreaker took ${finalDmg} hull damage${p.braceTimer > 0 ? ' (Braced!)' : ''}!`,
        'warning',
      );
    }

    return s;
  });

  // 4. Soft collision avoidance between enemy ships
  for (let i = 0; i < nextEnemies.length; i++) {
    for (let j = i + 1; j < nextEnemies.length; j++) {
      const a = nextEnemies[i];
      const b = nextEnemies[j];
      if (a.status !== 'active' || b.status !== 'active') continue;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.01 && d < 12) {
        const push = (12 - d) * 0.5;
        const nx = dx / d;
        const nz = dz / d;
        a.x -= nx * push;
        a.z -= nz * push;
        b.x += nx * push;
        b.z += nz * push;
      }
    }
  }

  const outcome: NavalBattleState['outcome'] =
    p.hull <= 0
      ? 'defeat'
      : nextEnemies.every((s) => s.status !== 'active')
        ? 'victory'
        : 'ongoing';

  if (outcome === 'defeat') {
    log = appendLog(
      log,
      'Dawnbreaker hull breached! Crew forced to make emergency repairs and retreat to safe waters.',
      'warning',
    );
  }

  return {
    ...state,
    elapsedSec: state.elapsedSec + clampedDt,
    playerShip: p,
    enemyShips: nextEnemies,
    selectedEnemyShipId: pickNextActiveShipId(nextEnemies, state.selectedEnemyShipId),
    projectiles: nextProjectiles.slice(-40),
    log,
    outcome,
  };
}
