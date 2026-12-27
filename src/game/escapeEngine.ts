/**
 * ============================================================================
 * ESCAPE THE ISLAND — HYBRID TIME + TURN-BASED D&D PURSUIT ENGINE
 * ============================================================================
 * Pure, deterministic state machine for One Piece-style post-boss / Navy-pursuit
 * island evacuations. Zero React/DOM dependencies so every rule is unit-tested.
 *
 * Core Loop:
 *  - Triggers after a boss/garrison clash or when departing a non-allied island
 *    or when the Grand Navy patrol is within sighting range.
 *  - Tracks a live countdown clock (Remaining Time & Navy Encirclement) AND
 *    turn-based d20 path rolls charted along a top Route & Time Line Chart.
 *  - Crew Branch Logic:
 *      • Manual multi-member splitting (or roll-induced narrow-miss split) into
 *        Squad A (Vanguard) & Squad B (Branch Squad) with selectable branch roles:
 *          - flank_scout: charts shortcuts & drops Scout Beacon (-2 DC for Squad A)
 *          - rearguard_stall: intercepts Marines to buy +18s/+24s clock time
 *          - decoy_diversion: draws Navy heat to clear 1 Wrong Path (+10s clock)
 *      • Crew role affinity grants +2 specialist bonus on matching branch missions.
 *      • When one squad reaches 100% Ship Pier first, it provides Ship Covering
 *        Fire (+2 roll bonus) to the remaining squad until everyone boards.
 *  - Taking too many Wrong Paths (3) summons Vice Admiral Garrick's Mini-Boss
 *    Arena battle, eating heavily into remaining escape time.
 */

import { CrewMemberData, IslandData } from '../data/schema';

export function escapeStatModifier(score: number): number {
  return Math.floor((score - 10) / 2);
}

/** Place one world marker per current escape choice, ahead of the player toward the pier. */
export function placeEscapeForkMarkers(
  player: { x: number; y: number; z: number },
  pier: { x: number; z: number },
  choices: Array<{ id: string }>,
): Array<{ id: string; x: number; y: number; z: number }> {
  const dx = pier.x - player.x;
  const dz = pier.z - player.z;
  const dist = Math.hypot(dx, dz) || 1;
  const fx = dx / dist;
  const fz = dz / dist;
  const rx = -fz;
  const rz = fx;
  return choices.map((choice, idx) => {
    const side = idx - (choices.length - 1) / 2;
    return {
      id: choice.id,
      x: player.x + fx * 10 + rx * side * 4.5,
      y: player.y,
      z: player.z + fz * 10 + rz * side * 4.5,
    };
  });
}

export type EscapeTriggerReason =
  | 'non-allied-departure'
  | 'navy-in-sight'
  | 'post-boss-pursuit'
  | 'manual-drill';

export type EscapeStatKey = 'speed' | 'strength' | 'willpower' | 'powerMastery';

export type EscapeBranchRole =
  | 'vanguard'
  | 'flank_scout'
  | 'rearguard_stall'
  | 'decoy_diversion';

export type EscapeSelectableBranchRole = Exclude<EscapeBranchRole, 'vanguard'>;

export type EscapeActionKind =
  | 'route_dash'
  | 'shortcut_risk'
  | 'marine_intercept'
  | 'scout_beacon'
  | 'decoy_diversion'
  | 'barricade_breach'
  | 'regroup_push';

export interface EscapeBranchRoleMeta {
  id: EscapeSelectableBranchRole;
  label: string;
  shortLabel: string;
  statKey: EscapeStatKey;
  statLabel: string;
  color: string;
  summary: string;
  synergyTag: string;
  affinityRoles: string[];
}

export const ESCAPE_BRANCH_ROLES: Record<EscapeSelectableBranchRole, EscapeBranchRoleMeta> = {
  flank_scout: {
    id: 'flank_scout',
    label: 'Scout Ahead',
    shortLabel: 'Scout',
    statKey: 'speed',
    statLabel: 'SPD',
    color: '#4fd1c5',
    summary: 'Sprint alleys & signal safe lanes (-2 DC Beacon for Squad A next turn).',
    synergyTag: '-2 DC Beacon for Squad A',
    affinityRoles: ['navigator', 'archaeologist', 'musician', 'sniper'],
  },
  rearguard_stall: {
    id: 'rearguard_stall',
    label: 'Rearguard Stall',
    shortLabel: 'Rearguard',
    statKey: 'strength',
    statLabel: 'STR',
    color: '#f59e0b',
    summary: 'Intercept Marine squads to buy +18s clock time for the entire crew.',
    synergyTag: '+18s Clock on Marine Intercept',
    affinityRoles: ['swordsman', 'brawler', 'gunner', 'shipwright', 'captain'],
  },
  decoy_diversion: {
    id: 'decoy_diversion',
    label: 'Decoy Diversion',
    shortLabel: 'Decoy',
    statKey: 'willpower',
    statLabel: 'WIL',
    color: '#c084fc',
    summary: 'Draw Navy pursuit away to erase 1 Wrong Path & delay Vice Admiral.',
    synergyTag: '-1 Wrong Path & +10s Clock',
    affinityRoles: ['doctor', 'cook', 'musician', 'captain', 'sniper'],
  },
};

export interface EscapeCrewUnit {
  id: string;
  name: string;
  role: string;
  hp: number;
  maxHp: number;
  speed: number;
  strength: number;
  willpower: number;
  powerMastery: number;
  isVolunteerDeckhand?: boolean;
}

export interface EscapeChartPoint {
  turn: number;
  progress: number; // 0..100
  navyThreat: number; // 0..100
  timeRemainingSeconds: number;
  timeRemainingPct: number; // 0..100
  marker?:
    | 'start'
    | 'advance'
    | 'shortcut'
    | 'wrong_path'
    | 'split'
    | 'marine_fight'
    | 'scout_beacon'
    | 'decoy_clear'
    | 'vice_admiral'
    | 'regroup'
    | 'escaped';
  label: string;
  choiceKind?: EscapeActionKind;
  d20Total?: number;
  dc?: number;
  timeDeltaSeconds?: number;
}

export interface EscapeSquad {
  id: 'vanguard' | 'flank';
  name: string;
  branchRole: EscapeBranchRole;
  color: string;
  memberIds: string[];
  progress: number; // 0..100
  escaped: boolean;
  pinnedByMarines: boolean;
  chartPoints: EscapeChartPoint[];
}

export interface EscapeChoiceOption {
  id: string;
  title: string;
  subtitle: string;
  kind: EscapeActionKind;
  statKey: EscapeStatKey;
  statLabel: string;
  dc: number;
  baseDc?: number;
  specialistBonus?: number;
  progressOnSuccess: number;
  progressOnFail: number;
  timeCostSeconds: number;
  bonusTimeOnSuccess?: number;
  clearsWrongPathOnSuccess?: boolean;
  grantsScoutBeaconOnSuccess?: boolean;
  riskTag: string;
  synergyTag?: string;
  canSplitCrew?: boolean;
  arenaOnFail?: 'marine_squad' | 'none';
}

export interface EscapeChoiceProjection {
  choiceId: string;
  effectiveDc: number;
  totalModifier: number;
  passChancePct: number;
  passProgress: number;
  failProgress: number;
  passTimeRemainingSeconds: number;
  failTimeRemainingSeconds: number;
  passTimePct: number;
  failTimePct: number;
  passThreatPct: number;
  failThreatPct: number;
  passLabel: string;
  failLabel: string;
}

export interface EscapeDiceResult {
  turn: number;
  squadId: 'vanguard' | 'flank';
  squadName: string;
  choiceTitle: string;
  d20: number;
  modifier: number;
  total: number;
  dc: number;
  outcome: 'crit_success' | 'success' | 'partial_split' | 'fail_wrong_path' | 'fail_ambush';
  summary: string;
  timeDeltaSeconds: number;
  progressDelta: number;
}

export interface EscapeLogEntry {
  id: string;
  turn: number;
  tone: 'gold' | 'teal' | 'crimson' | 'navy';
  headline: string;
  detail: string;
}

export interface EscapePendingArena {
  kind: 'marine_squad' | 'vice_admiral';
  encounterId: 'enc-escape-marine-squad' | 'enc-escape-vice-admiral';
  title: string;
  description: string;
  squadId: 'vanguard' | 'flank';
  roundTimePenalty: number; // seconds eaten per combat round
  entryTimePenalty: number; // immediate ambush delay
  breakoutPenalty: number; // seconds lost if breaking out early
}

export interface EscapeOutcomeSummary {
  status: 'escaped' | 'captured';
  rank: 'S' | 'A' | 'B' | 'C' | 'F';
  timeRemainingSeconds: number;
  turnsTaken: number;
  wrongPaths: number;
  arenasFought: number;
  viceAdmiralFought: boolean;
  bountyReward: number;
  goldReward: number;
  headline: string;
}

export interface EscapeState {
  islandId: string;
  islandName: string;
  dangerLevel: number;
  triggerReason: EscapeTriggerReason;
  triggerHeadline: string;

  /** Live countdown clock (seconds) + starting duration */
  timeRemainingSeconds: number;
  totalTimeSeconds: number;

  /** Turn tracking */
  turn: number;
  activeSquadIndex: number;
  isSplit: boolean;

  /** Cross-squad branch synergies */
  scoutBeaconForSquadId: 'vanguard' | 'flank' | null;
  scoutBeaconBonusDc: number;
  shipCoveringFireActive: boolean;

  /** Escalation tracking */
  wrongPaths: number;
  maxWrongPathsBeforeBoss: number;
  viceAdmiralTriggered: boolean;
  viceAdmiralDefeated: boolean;
  arenasFought: number;
  marinesIntercepted: number;

  /** Roster & Squads */
  units: EscapeCrewUnit[];
  squads: EscapeSquad[];

  /** Current turn's choices & latest roll */
  currentChoices: EscapeChoiceOption[];
  lastRoll: EscapeDiceResult | null;
  log: EscapeLogEntry[];

  /** If set, crew is cornered and must fight a 3D Tactical Arena battle */
  pendingArena: EscapePendingArena | null;
  activeArena: EscapePendingArena | null;

  /** Terminal state */
  outcome: EscapeOutcomeSummary | null;
}

export const NAVY_SIGHT_RADIUS = 88;
export const WRONG_PATHS_VICE_ADMIRAL_THRESHOLD = 3;

export function computeTimeRemainingPct(
  timeRemainingSeconds: number,
  totalTimeSeconds: number,
): number {
  return Math.max(
    0,
    Math.min(100, Math.round((Math.max(0, timeRemainingSeconds) / Math.max(1, totalTimeSeconds)) * 100)),
  );
}

export function evaluateEscapeTrigger(params: {
  island: IslandData;
  playerPos: { x: number; z: number };
  patrolPos: { x: number; z: number };
  patrolChasing: boolean;
  afterBossVictory?: boolean;
}): { shouldTrigger: boolean; reason: EscapeTriggerReason | null; headline: string } {
  const { island, playerPos, patrolPos, patrolChasing, afterBossVictory } = params;
  const patrolDist = Math.hypot(playerPos.x - patrolPos.x, playerPos.z - patrolPos.z);
  const navyInSight = patrolChasing || patrolDist <= NAVY_SIGHT_RADIUS;
  const isAllied = island.factionControl === 'allied';

  if (afterBossVictory && (!isAllied || navyInSight)) {
    return {
      shouldTrigger: true,
      reason: 'post-boss-pursuit',
      headline: `Buster Alarm at ${island.name}! Navy reinforcements swarm the harbor after the boss clash!`,
    };
  }

  if (navyInSight) {
    return {
      shouldTrigger: true,
      reason: 'navy-in-sight',
      headline: `Grand Navy cutter sighted off ${island.name} (${Math.round(patrolDist)}m)! Break through to your ship!`,
    };
  }

  if (!isAllied) {
    return {
      shouldTrigger: true,
      reason: 'non-allied-departure',
      headline: `${island.name} is not allied (${island.factionControl.toUpperCase()})! Garrison whistles sound as you rush the pier!`,
    };
  }

  return {
    shouldTrigger: false,
    reason: null,
    headline: `${island.name} is allied and clear of Navy patrols.`,
  };
}

export function buildEscapeUnits(recruitedCrew: CrewMemberData[]): EscapeCrewUnit[] {
  const base: EscapeCrewUnit[] = recruitedCrew.slice(0, 4).map((c) => ({
    id: c.id,
    name: c.name,
    role: c.role,
    hp: Math.max(1, c.stats.hp),
    maxHp: c.stats.maxHp,
    speed: c.stats.speed,
    strength: c.stats.strength,
    willpower: c.stats.willpower,
    powerMastery: c.stats.powerMastery,
  }));

  // Ensure crew splitting always works even on a fresh voyage before recruiting companions
  if (base.length < 2) {
    base.push({
      id: 'deckhand-renn',
      name: 'Bosun Renn',
      role: 'navigator',
      hp: 34,
      maxHp: 34,
      speed: 15,
      strength: 12,
      willpower: 13,
      powerMastery: 10,
      isVolunteerDeckhand: true,
    });
  }
  if (base.length < 3) {
    base.push({
      id: 'deckhand-pip',
      name: 'Lookout Pip',
      role: 'sniper',
      hp: 30,
      maxHp: 30,
      speed: 16,
      strength: 11,
      willpower: 12,
      powerMastery: 10,
      isVolunteerDeckhand: true,
    });
  }

  return base;
}

export function computeNavyThreatPct(
  timeRemainingSeconds: number,
  totalTimeSeconds: number,
  wrongPaths: number,
): number {
  const elapsedRatio = 1 - Math.max(0, timeRemainingSeconds) / Math.max(1, totalTimeSeconds);
  const wrongBoost = wrongPaths * 9;
  return Math.max(0, Math.min(100, Math.round(elapsedRatio * 88 + wrongBoost)));
}

export function getSquadStatModifier(
  units: EscapeCrewUnit[],
  memberIds: string[],
  statKey: EscapeStatKey,
): number {
  const members = units.filter((u) => memberIds.includes(u.id));
  if (members.length === 0) return 1;
  // Best specialist leads the roll, plus +1 assist if 2+ members are together
  const bestStat = Math.max(...members.map((m) => m[statKey]));
  const assistBonus = members.length >= 2 ? 1 : 0;
  return escapeStatModifier(bestStat) + assistBonus;
}

/**
 * Evaluates a candidate set of crew members to recommend the optimal Branch Role
 * and report whether they receive a +2 role affinity bonus on a selected role.
 */
export function evaluateBranchAffinity(
  units: EscapeCrewUnit[],
  memberIds: string[],
  branchRole?: EscapeSelectableBranchRole,
): {
  recommendedRole: EscapeSelectableBranchRole;
  hasRoleAffinity: boolean;
  specialistBonus: number;
  affinityMemberName: string | null;
} {
  const members = units.filter((u) => memberIds.includes(u.id));
  const scores: Record<EscapeSelectableBranchRole, number> = {
    flank_scout: 0,
    rearguard_stall: 0,
    decoy_diversion: 0,
  };

  for (const roleKey of Object.keys(scores) as EscapeSelectableBranchRole[]) {
    const meta = ESCAPE_BRANCH_ROLES[roleKey];
    const statMod = getSquadStatModifier(units, memberIds, meta.statKey);
    const hasMatch = members.some((m) => meta.affinityRoles.includes(m.role));
    scores[roleKey] = statMod + (hasMatch ? 2.5 : 0);
  }

  const recommendedRole = (Object.keys(scores) as EscapeSelectableBranchRole[]).sort(
    (a, b) => scores[b] - scores[a],
  )[0];

  const evalRole = branchRole ?? recommendedRole;
  const meta = ESCAPE_BRANCH_ROLES[evalRole];
  const matcher = members.find((m) => meta.affinityRoles.includes(m.role)) ?? null;

  return {
    recommendedRole,
    hasRoleAffinity: Boolean(matcher),
    specialistBonus: matcher ? 2 : 0,
    affinityMemberName: matcher?.name ?? null,
  };
}

export function generateEscapeChoices(state: {
  islandName: string;
  dangerLevel: number;
  turn: number;
  isSplit: boolean;
  wrongPaths: number;
  activeSquad: EscapeSquad;
  units: EscapeCrewUnit[];
  scoutBeaconForSquadId: 'vanguard' | 'flank' | null;
  scoutBeaconBonusDc: number;
  shipCoveringFireActive: boolean;
}): EscapeChoiceOption[] {
  const {
    islandName,
    dangerLevel,
    turn,
    isSplit,
    wrongPaths,
    activeSquad,
    units,
    scoutBeaconForSquadId,
    scoutBeaconBonusDc,
    shipCoveringFireActive,
  } = state;

  const dcBase = 10 + Math.min(3, Math.floor((dangerLevel - 1) * 0.8));
  const beaconDiscount =
    scoutBeaconForSquadId === activeSquad.id ? Math.max(0, scoutBeaconBonusDc) : 0;
  const nearPier = activeSquad.progress >= 72;
  const coverBonus = shipCoveringFireActive ? 2 : 0;

  const applyDc = (raw: number) => Math.max(6, raw - beaconDiscount);

  const dashChoice: EscapeChoiceOption = {
    id: `opt-dash-${turn}`,
    title: nearPier ? 'Sprint the Final Gangplank' : 'Chart Main Harbor Avenue',
    subtitle: nearPier
      ? `Cut straight across ${islandName}'s pier under cannon spray.`
      : `Steady sprint through ${islandName}'s waterfront lanes with clear sightlines.`,
    kind: 'route_dash',
    statKey: 'speed',
    statLabel: 'SPD',
    baseDc: dcBase,
    dc: applyDc(dcBase),
    specialistBonus: coverBonus,
    progressOnSuccess: nearPier ? 30 : 22,
    progressOnFail: 6,
    timeCostSeconds: 9,
    riskTag: 'Wrong turn on fail',
    synergyTag:
      beaconDiscount > 0
        ? `Scout Beacon (-${beaconDiscount} DC)`
        : coverBonus > 0
          ? 'Ship Covering Fire (+2)'
          : undefined,
    arenaOnFail: 'none',
  };

  // Branch-aware 2nd & 3rd choices for Squad B based on its assigned Branch Role!
  if (isSplit && activeSquad.branchRole === 'flank_scout') {
    const affinity = evaluateBranchAffinity(units, activeSquad.memberIds, 'flank_scout');
    const scoutChoice: EscapeChoiceOption = {
      id: `opt-scout-${turn}`,
      title: 'Signal Secret Roof Shortcut',
      subtitle:
        'Scout ahead along timber eaves and fire a flare beacon — lowers Squad A’s next DC by 2!',
      kind: 'scout_beacon',
      statKey: 'speed',
      statLabel: 'SPD',
      baseDc: dcBase + 1,
      dc: applyDc(dcBase + 1),
      specialistBonus: affinity.specialistBonus + coverBonus,
      progressOnSuccess: 28,
      progressOnFail: 6,
      timeCostSeconds: 7,
      grantsScoutBeaconOnSuccess: true,
      riskTag: 'Wrong path +8s on fail',
      synergyTag:
        affinity.specialistBonus > 0
          ? `Scout Affinity (+${affinity.specialistBonus}) · Marks -2 DC Beacon`
          : 'Marks -2 DC Beacon for Squad A',
      arenaOnFail: 'none',
    };

    const marineChoice: EscapeChoiceOption = {
      id: `opt-marines-${turn}`,
      title: 'Ambush Marine Spotters',
      subtitle:
        'Strike a Marine lookout squad to buy +14s clock — fail pins your scout in a 3D Arena!',
      kind: 'marine_intercept',
      statKey: 'strength',
      statLabel: 'STR',
      baseDc: dcBase + 1,
      dc: applyDc(dcBase + 1),
      specialistBonus: coverBonus,
      progressOnSuccess: 18,
      progressOnFail: 0,
      timeCostSeconds: 8,
      bonusTimeOnSuccess: 14,
      riskTag: 'Arena battle if failed!',
      arenaOnFail: 'marine_squad',
    };

    return [dashChoice, scoutChoice, marineChoice];
  }

  if (isSplit && activeSquad.branchRole === 'rearguard_stall') {
    const affinity = evaluateBranchAffinity(units, activeSquad.memberIds, 'rearguard_stall');
    const shortcutChoice: EscapeChoiceOption = {
      id: `opt-shortcut-${turn}`,
      title: 'Break Through Side Dock',
      subtitle: 'Force open cargo gates to keep pace with Vanguard while guarding the rear.',
      kind: 'shortcut_risk',
      statKey: 'willpower',
      statLabel: 'WIL',
      baseDc: dcBase + 2,
      dc: applyDc(dcBase + 2),
      specialistBonus: coverBonus,
      progressOnSuccess: 28,
      progressOnFail: 5,
      timeCostSeconds: 7,
      riskTag: 'Wrong path +8s on fail',
      arenaOnFail: 'none',
    };

    const rearguardIntercept: EscapeChoiceOption = {
      id: `opt-marines-${turn}`,
      title: 'Rearguard Marine Intercept',
      subtitle:
        'Hold the choke point and smash a Marine squad (+18s clock for whole crew; fail triggers Arena!).',
      kind: 'marine_intercept',
      statKey: 'strength',
      statLabel: 'STR',
      baseDc: dcBase + 1,
      dc: applyDc(dcBase + 1),
      specialistBonus: affinity.specialistBonus + coverBonus,
      progressOnSuccess: 18,
      progressOnFail: 0,
      timeCostSeconds: 8,
      bonusTimeOnSuccess: 18,
      riskTag: 'Arena battle if failed!',
      synergyTag:
        affinity.specialistBonus > 0
          ? `Rearguard Affinity (+${affinity.specialistBonus}) · +18s Clock`
          : 'Rearguard Stall · +18s Clock',
      arenaOnFail: 'marine_squad',
    };

    return [dashChoice, shortcutChoice, rearguardIntercept];
  }

  if (isSplit && activeSquad.branchRole === 'decoy_diversion') {
    const affinity = evaluateBranchAffinity(units, activeSquad.memberIds, 'decoy_diversion');
    const shortcutChoice: EscapeChoiceOption = {
      id: `opt-shortcut-${turn}`,
      title: 'Slip Through Alley Smoke',
      subtitle: 'Duck under cannon smoke to leap ahead while patrols chase false flares.',
      kind: 'shortcut_risk',
      statKey: 'speed',
      statLabel: 'SPD',
      baseDc: dcBase + 1,
      dc: applyDc(dcBase + 1),
      specialistBonus: coverBonus,
      progressOnSuccess: 26,
      progressOnFail: 5,
      timeCostSeconds: 7,
      riskTag: 'Wrong path +8s on fail',
      arenaOnFail: 'none',
    };

    const decoyChoice: EscapeChoiceOption = {
      id: `opt-decoy-${turn}`,
      title: wrongPaths > 0 ? 'Draw Navy Decoy (Clear Wrong Path)' : 'Draw Navy Decoy Diversion',
      subtitle:
        'Lure Navy officers down a false pier — clears 1 Wrong Path & buys +10s clock (fail triggers Arena!).',
      kind: 'decoy_diversion',
      statKey: 'willpower',
      statLabel: 'WIL',
      baseDc: dcBase + 1,
      dc: applyDc(dcBase + 1),
      specialistBonus: affinity.specialistBonus + coverBonus,
      progressOnSuccess: 16,
      progressOnFail: 0,
      timeCostSeconds: 7,
      bonusTimeOnSuccess: 10,
      clearsWrongPathOnSuccess: true,
      riskTag: 'Arena battle if failed!',
      synergyTag:
        affinity.specialistBonus > 0
          ? `Decoy Affinity (+${affinity.specialistBonus}) · -1 Wrong Path`
          : 'Erases 1 Wrong Path & +10s',
      arenaOnFail: 'marine_squad',
    };

    return [dashChoice, shortcutChoice, decoyChoice];
  }

  // Standard United Crew or Squad A (Vanguard) choices
  return [
    dashChoice,
    {
      id: `opt-shortcut-${turn}`,
      title: isSplit ? 'Rooftop Flank Shortcut' : 'Alleyway Shortcut (Risky)',
      subtitle: isSplit
        ? 'Leap across timber eaves to outpace the Navy pincer and gain huge ground.'
        : 'High-speed back-alley dash — huge progress on success, but a collapse can split the crew!',
      kind: 'shortcut_risk',
      statKey: 'willpower',
      statLabel: 'WIL',
      baseDc: dcBase + 2,
      dc: applyDc(dcBase + 2),
      specialistBonus: coverBonus,
      progressOnSuccess: 32,
      progressOnFail: 4,
      timeCostSeconds: 7,
      riskTag: isSplit ? 'Wrong path +8s on fail' : 'May split crew / wrong path',
      synergyTag:
        beaconDiscount > 0
          ? `Scout Beacon (-${beaconDiscount} DC)`
          : coverBonus > 0
            ? 'Ship Covering Fire (+2)'
            : undefined,
      canSplitCrew: !isSplit,
      arenaOnFail: 'none',
    },
    {
      id: `opt-marines-${turn}`,
      title: isSplit ? 'Intercept Low-Level Marine Squad' : 'Smash Marine Barricade',
      subtitle: isSplit
        ? 'Drive into a Marine patrol to stall the Navy encirclement (+16s clock) — fail drops you into an Arena!'
        : 'Drive straight through a Marine shield wall (+12s delay on success; fail triggers Arena battle!).',
      kind: 'marine_intercept',
      statKey: 'strength',
      statLabel: 'STR',
      baseDc: dcBase + 1,
      dc: applyDc(dcBase + 1),
      specialistBonus: coverBonus,
      progressOnSuccess: isSplit ? 18 : 24,
      progressOnFail: 0,
      timeCostSeconds: 8,
      bonusTimeOnSuccess: isSplit ? 16 : 12,
      riskTag: 'Arena battle if failed!',
      synergyTag:
        beaconDiscount > 0
          ? `Scout Beacon (-${beaconDiscount} DC)`
          : coverBonus > 0
            ? 'Ship Covering Fire (+2)'
            : undefined,
      arenaOnFail: 'marine_squad',
    },
  ];
}

/**
 * Pure projection helper used by EscapeHud's visual line chart when hovering or
 * focusing any D&D path choice card — shows exact Pass vs Fail trajectories on
 * BOTH Route Progress and Remaining Time.
 */
export function projectChoiceOnChart(
  state: EscapeState,
  choiceId: string,
): EscapeChoiceProjection | null {
  const choice = state.currentChoices.find((c) => c.id === choiceId);
  const activeSquad = state.squads[state.activeSquadIndex];
  if (!choice || !activeSquad) return null;

  const baseMod = getSquadStatModifier(state.units, activeSquad.memberIds, choice.statKey);
  const totalModifier = baseMod + (choice.specialistBonus ?? 0);

  // Exact d20 pass probability (nat 20 always passes, nat 1 always fails)
  let passingFaces = 0;
  for (let face = 1; face <= 20; face++) {
    if (face === 20 || (face !== 1 && face + totalModifier >= choice.dc)) {
      passingFaces += 1;
    }
  }
  const passChancePct = Math.round((passingFaces / 20) * 100);

  const passProgress = Math.min(100, activeSquad.progress + choice.progressOnSuccess);
  const failProgress = Math.min(100, activeSquad.progress + choice.progressOnFail);

  const passTimeDelta = -choice.timeCostSeconds + (choice.bonusTimeOnSuccess ?? 0);
  const failTimeDelta =
    -choice.timeCostSeconds - (choice.arenaOnFail === 'marine_squad' ? 6 : 8);

  const passTimeRemainingSeconds = Math.max(0, state.timeRemainingSeconds + passTimeDelta);
  const failTimeRemainingSeconds = Math.max(0, state.timeRemainingSeconds + failTimeDelta);

  const passWrongPaths =
    choice.clearsWrongPathOnSuccess && state.wrongPaths > 0
      ? state.wrongPaths - 1
      : state.wrongPaths;
  const failWrongPaths =
    choice.arenaOnFail === 'marine_squad' ? state.wrongPaths : state.wrongPaths + 1;

  const passLabel = choice.bonusTimeOnSuccess
    ? `PASS +${choice.progressOnSuccess}% (${passTimeDelta >= 0 ? `+${passTimeDelta}s` : `${passTimeDelta}s`})`
    : choice.grantsScoutBeaconOnSuccess
      ? `PASS +${choice.progressOnSuccess}% (-2 DC)`
      : `PASS +${choice.progressOnSuccess}%`;

  const failLabel =
    choice.arenaOnFail === 'marine_squad'
      ? 'FAIL · ARENA'
      : failWrongPaths >= state.maxWrongPathsBeforeBoss && !state.viceAdmiralTriggered
        ? 'FAIL · V. ADMIRAL'
        : choice.canSplitCrew
          ? 'FAIL · SPLIT / WRONG'
          : 'FAIL · WRONG PATH';

  return {
    choiceId: choice.id,
    effectiveDc: choice.dc,
    totalModifier,
    passChancePct,
    passProgress,
    failProgress,
    passTimeRemainingSeconds,
    failTimeRemainingSeconds,
    passTimePct: computeTimeRemainingPct(passTimeRemainingSeconds, state.totalTimeSeconds),
    failTimePct: computeTimeRemainingPct(failTimeRemainingSeconds, state.totalTimeSeconds),
    passThreatPct: computeNavyThreatPct(
      passTimeRemainingSeconds,
      state.totalTimeSeconds,
      passWrongPaths,
    ),
    failThreatPct: computeNavyThreatPct(
      failTimeRemainingSeconds,
      state.totalTimeSeconds,
      failWrongPaths,
    ),
    passLabel,
    failLabel,
  };
}

export function createEscapeState(params: {
  island: IslandData;
  recruitedCrew: CrewMemberData[];
  triggerReason: EscapeTriggerReason;
  triggerHeadline: string;
}): EscapeState {
  const { island, recruitedCrew, triggerReason, triggerHeadline } = params;
  const totalTimeSeconds = Math.max(135, 190 - (island.dangerLevel - 1) * 12);
  const units = buildEscapeUnits(recruitedCrew);

  const vanguard: EscapeSquad = {
    id: 'vanguard',
    name: 'Main Crew',
    branchRole: 'vanguard',
    color: '#f4c96b',
    memberIds: units.map((u) => u.id),
    progress: 0,
    escaped: false,
    pinnedByMarines: false,
    chartPoints: [
      {
        turn: 0,
        progress: 0,
        navyThreat: 0,
        timeRemainingSeconds: totalTimeSeconds,
        timeRemainingPct: 100,
        marker: 'start',
        label: 'Boss Arena',
      },
    ],
  };

  const currentChoices = generateEscapeChoices({
    islandName: island.name,
    dangerLevel: island.dangerLevel,
    turn: 1,
    isSplit: false,
    wrongPaths: 0,
    activeSquad: vanguard,
    units,
    scoutBeaconForSquadId: null,
    scoutBeaconBonusDc: 0,
    shipCoveringFireActive: false,
  });

  return {
    islandId: island.id,
    islandName: island.name,
    dangerLevel: island.dangerLevel,
    triggerReason,
    triggerHeadline,
    timeRemainingSeconds: totalTimeSeconds,
    totalTimeSeconds,
    turn: 1,
    activeSquadIndex: 0,
    isSplit: false,
    scoutBeaconForSquadId: null,
    scoutBeaconBonusDc: 0,
    shipCoveringFireActive: false,
    wrongPaths: 0,
    maxWrongPathsBeforeBoss: WRONG_PATHS_VICE_ADMIRAL_THRESHOLD,
    viceAdmiralTriggered: false,
    viceAdmiralDefeated: false,
    arenasFought: 0,
    marinesIntercepted: 0,
    units,
    squads: [vanguard],
    currentChoices,
    lastRoll: null,
    log: [
      {
        id: 'esc-init',
        turn: 0,
        tone: 'crimson',
        headline: 'ESCAPE THE ISLAND INITIATED',
        detail: triggerHeadline,
      },
    ],
    pendingArena: null,
    activeArena: null,
    outcome: null,
  };
}

function advanceActiveSquadIndex(squads: EscapeSquad[], currentIndex: number): number {
  for (let offset = 1; offset <= squads.length; offset++) {
    const candidate = (currentIndex + offset) % squads.length;
    if (!squads[candidate].escaped) {
      return candidate;
    }
  }
  return 0;
}

function buildOutcomeSummary(state: EscapeState, status: 'escaped' | 'captured'): EscapeOutcomeSummary {
  const timeLeft = Math.max(0, Math.round(state.timeRemainingSeconds));
  const timeRatio = timeLeft / Math.max(1, state.totalTimeSeconds);

  if (status === 'captured') {
    return {
      status: 'captured',
      rank: 'F',
      timeRemainingSeconds: 0,
      turnsTaken: state.turn,
      wrongPaths: state.wrongPaths,
      arenasFought: state.arenasFought,
      viceAdmiralFought: state.viceAdmiralTriggered,
      bountyReward: 150000,
      goldReward: 0,
      headline: `Navy blockade sealed ${state.islandName}'s harbor! Your crew barely broke free in the dinghy.`,
    };
  }

  const rank: 'S' | 'A' | 'B' | 'C' =
    timeRatio >= 0.55 && state.wrongPaths === 0
      ? 'S'
      : timeRatio >= 0.35
        ? 'A'
        : timeRatio >= 0.15
          ? 'B'
          : 'C';

  const bountyReward =
    450000 +
    state.dangerLevel * 250000 +
    state.marinesIntercepted * 150000 +
    (state.viceAdmiralDefeated ? 1200000 : 0);
  const goldReward = 120 + state.dangerLevel * 60 + Math.round(timeLeft * 1.5);

  return {
    status: 'escaped',
    rank,
    timeRemainingSeconds: timeLeft,
    turnsTaken: state.turn,
    wrongPaths: state.wrongPaths,
    arenasFought: state.arenasFought,
    viceAdmiralFought: state.viceAdmiralTriggered,
    bountyReward,
    goldReward,
    headline: `Clean Breakout! Your crew cleared ${state.islandName} with ${timeLeft}s to spare (Rank ${rank}).`,
  };
}

/**
 * Splits the crew into Squad A (Vanguard) and Squad B (Branch Squad) with a chosen
 * tactical Branch Role (Scout Ahead, Rearguard Stall, or Decoy Diversion).
 * Supports multi-member splits as long as at least 1 member stays in each squad.
 */
export function splitEscapeCrew(
  state: EscapeState,
  flankMemberIds: string[],
  requestedBranchRole?: EscapeSelectableBranchRole,
): EscapeState {
  if (state.isSplit || state.outcome || state.pendingArena || state.activeArena) return state;
  const mainSquad = state.squads[0];
  if (!mainSquad || mainSquad.memberIds.length < 2) return state;

  const validFlank = flankMemberIds.filter((id) => mainSquad.memberIds.includes(id));
  const chosenFlank =
    validFlank.length > 0 && validFlank.length < mainSquad.memberIds.length
      ? validFlank
      : [mainSquad.memberIds[mainSquad.memberIds.length - 1]];
  const remainingVanguard = mainSquad.memberIds.filter((id) => !chosenFlank.includes(id));
  if (remainingVanguard.length === 0) return state;

  const affinity = evaluateBranchAffinity(state.units, chosenFlank, requestedBranchRole);
  const branchRole: EscapeSelectableBranchRole = requestedBranchRole ?? affinity.recommendedRole;
  const roleMeta = ESCAPE_BRANCH_ROLES[branchRole];

  const threat = computeNavyThreatPct(
    state.timeRemainingSeconds,
    state.totalTimeSeconds,
    state.wrongPaths,
  );
  const timePct = computeTimeRemainingPct(state.timeRemainingSeconds, state.totalTimeSeconds);
  const flankNames = state.units
    .filter((u) => chosenFlank.includes(u.id))
    .map((u) => u.name.split(' ')[0])
    .join(' & ');

  const splitAnchorTurn = Math.max(0, state.turn - 1);

  const vanguardSquad: EscapeSquad = {
    ...mainSquad,
    name: 'Squad A · Vanguard',
    branchRole: 'vanguard',
    color: '#f4c96b',
    memberIds: remainingVanguard,
    chartPoints: [
      ...mainSquad.chartPoints,
      {
        turn: splitAnchorTurn,
        progress: mainSquad.progress,
        navyThreat: threat,
        timeRemainingSeconds: state.timeRemainingSeconds,
        timeRemainingPct: timePct,
        marker: 'split',
        label: 'Crew Split (Vanguard)',
      },
    ],
  };

  const flankSquad: EscapeSquad = {
    id: 'flank',
    name: `Squad B · ${flankNames} (${roleMeta.shortLabel})`,
    branchRole,
    color: roleMeta.color,
    memberIds: chosenFlank,
    progress: mainSquad.progress,
    escaped: false,
    pinnedByMarines: false,
    chartPoints: [
      ...mainSquad.chartPoints,
      {
        turn: splitAnchorTurn,
        progress: mainSquad.progress,
        navyThreat: threat,
        timeRemainingSeconds: state.timeRemainingSeconds,
        timeRemainingPct: timePct,
        marker: 'split',
        label: `Branched (${roleMeta.label}: ${flankNames})`,
      },
    ],
  };

  const nextSquads = [vanguardSquad, flankSquad];
  const nextChoices = generateEscapeChoices({
    islandName: state.islandName,
    dangerLevel: state.dangerLevel,
    turn: state.turn,
    isSplit: true,
    wrongPaths: state.wrongPaths,
    activeSquad: flankSquad, // Immediately give the newly branched squad the spotlight!
    units: state.units,
    scoutBeaconForSquadId: state.scoutBeaconForSquadId,
    scoutBeaconBonusDc: state.scoutBeaconBonusDc,
    shipCoveringFireActive: state.shipCoveringFireActive,
  });

  return {
    ...state,
    isSplit: true,
    squads: nextSquads,
    activeSquadIndex: 1,
    currentChoices: nextChoices,
    log: [
      ...state.log,
      {
        id: `esc-split-${state.turn}-${Date.now()}`,
        turn: state.turn,
        tone: 'teal',
        headline: `CREW BRANCHED! ${flankNames} → ${roleMeta.label}`,
        detail: `${roleMeta.summary}${affinity.hasRoleAffinity ? ` (+2 ${affinity.affinityMemberName} specialty bonus active!)` : ''}`,
      },
    ],
  };
}

/**
 * Allows changing Squad B's branch assignment mid-escape (e.g. pivoting from Scout to Rearguard)
 * without costing a turn.
 */
export function setEscapeBranchRole(
  state: EscapeState,
  branchRole: EscapeSelectableBranchRole,
): EscapeState {
  if (!state.isSplit || state.squads.length < 2 || state.outcome || state.pendingArena || state.activeArena) {
    return state;
  }
  const flank = state.squads[1];
  if (!flank || flank.escaped || flank.branchRole === branchRole) return state;

  const roleMeta = ESCAPE_BRANCH_ROLES[branchRole];
  const flankNames = state.units
    .filter((u) => flank.memberIds.includes(u.id))
    .map((u) => u.name.split(' ')[0])
    .join(' & ');

  const nextSquads: EscapeSquad[] = [
    state.squads[0],
    {
      ...flank,
      branchRole,
      color: roleMeta.color,
      name: `Squad B · ${flankNames} (${roleMeta.shortLabel})`,
    },
  ];

  const activeSquad = nextSquads[state.activeSquadIndex] ?? nextSquads[0];
  const nextChoices = generateEscapeChoices({
    islandName: state.islandName,
    dangerLevel: state.dangerLevel,
    turn: state.turn,
    isSplit: true,
    wrongPaths: state.wrongPaths,
    activeSquad,
    units: state.units,
    scoutBeaconForSquadId: state.scoutBeaconForSquadId,
    scoutBeaconBonusDc: state.scoutBeaconBonusDc,
    shipCoveringFireActive: state.shipCoveringFireActive,
  });

  return {
    ...state,
    squads: nextSquads,
    currentChoices: nextChoices,
    log: [
      ...state.log,
      {
        id: `esc-stance-${state.turn}-${branchRole}`,
        turn: state.turn,
        tone: 'navy',
        headline: `SQUAD B PIVOTED TO ${roleMeta.label.toUpperCase()}`,
        detail: roleMeta.summary,
      },
    ],
  };
}

/**
 * Regroups Squad A and Squad B back into one united crew if within 20% route distance.
 */
export function regroupEscapeCrew(state: EscapeState): EscapeState {
  if (!state.isSplit || state.squads.length < 2 || state.outcome || state.pendingArena) {
    return state;
  }
  const [sqA, sqB] = state.squads;
  if (Math.abs(sqA.progress - sqB.progress) > 20) return state;

  const mergedProgress = Math.min(sqA.progress, sqB.progress);
  const threat = computeNavyThreatPct(
    state.timeRemainingSeconds,
    state.totalTimeSeconds,
    state.wrongPaths,
  );
  const timePct = computeTimeRemainingPct(state.timeRemainingSeconds, state.totalTimeSeconds);

  const united: EscapeSquad = {
    id: 'vanguard',
    name: 'Main Crew (Reunited)',
    branchRole: 'vanguard',
    color: '#f4c96b',
    memberIds: [...sqA.memberIds, ...sqB.memberIds],
    progress: mergedProgress,
    escaped: mergedProgress >= 100,
    pinnedByMarines: false,
    chartPoints: [
      ...sqA.chartPoints,
      {
        turn: state.turn,
        progress: mergedProgress,
        navyThreat: threat,
        timeRemainingSeconds: state.timeRemainingSeconds,
        timeRemainingPct: timePct,
        marker: 'regroup',
        label: 'Crew Reunited',
      },
    ],
  };

  const nextChoices = generateEscapeChoices({
    islandName: state.islandName,
    dangerLevel: state.dangerLevel,
    turn: state.turn,
    isSplit: false,
    wrongPaths: state.wrongPaths,
    activeSquad: united,
    units: state.units,
    scoutBeaconForSquadId: null,
    scoutBeaconBonusDc: 0,
    shipCoveringFireActive: false,
  });

  return {
    ...state,
    isSplit: false,
    scoutBeaconForSquadId: null,
    scoutBeaconBonusDc: 0,
    shipCoveringFireActive: false,
    squads: [united],
    activeSquadIndex: 0,
    currentChoices: nextChoices,
    log: [
      ...state.log,
      {
        id: `esc-regroup-${state.turn}`,
        turn: state.turn,
        tone: 'gold',
        headline: 'CREW REUNITED ON THE HARBOR ROAD',
        detail: 'Both squads linked back up (+1 assist bonus on upcoming d20 checks).',
      },
    ],
  };
}

/**
 * Executes one turn-based D&D d20 path roll for the active squad.
 */
export function resolveEscapeAction(params: {
  state: EscapeState;
  choiceId: string;
  rng?: () => number;
}): EscapeState {
  const { state, choiceId, rng = Math.random } = params;
  if (state.outcome || state.pendingArena || state.activeArena) return state;

  const choice = state.currentChoices.find((c) => c.id === choiceId);
  const activeSquad = state.squads[state.activeSquadIndex];
  if (!choice || !activeSquad || activeSquad.escaped) return state;

  const d20 = Math.floor(rng() * 20) + 1;
  const baseMod = getSquadStatModifier(state.units, activeSquad.memberIds, choice.statKey);
  const mod = baseMod + (choice.specialistBonus ?? 0);
  const total = d20 + mod;

  let timeDelta = -choice.timeCostSeconds;
  let progressDelta = 0;
  let wrongPaths = state.wrongPaths;
  let marinesIntercepted = state.marinesIntercepted;
  let pendingArena: EscapePendingArena | null = null;
  let triggerSplitFromRoll = false;
  let rollOutcome: EscapeDiceResult['outcome'] = 'success';
  let marker: EscapeChartPoint['marker'] = 'advance';
  let summary = '';

  // Consume Scout Beacon if it was active for this squad
  let nextScoutBeaconSquad =
    state.scoutBeaconForSquadId === activeSquad.id ? null : state.scoutBeaconForSquadId;
  let nextScoutBeaconBonus =
    state.scoutBeaconForSquadId === activeSquad.id ? 0 : state.scoutBeaconBonusDc;

  const isCrit = d20 === 20;
  const isFumble = d20 === 1;

  if (isCrit || (!isFumble && total >= choice.dc)) {
    // Success!
    rollOutcome = isCrit ? 'crit_success' : 'success';
    progressDelta = isCrit ? choice.progressOnSuccess + 8 : choice.progressOnSuccess;

    if (choice.clearsWrongPathOnSuccess) {
      const bonus = isCrit ? (choice.bonusTimeOnSuccess ?? 10) + 6 : (choice.bonusTimeOnSuccess ?? 10);
      timeDelta += bonus;
      const clearedPath = wrongPaths > 0;
      wrongPaths = Math.max(0, wrongPaths - 1);
      marker = 'decoy_clear';
      summary = `${isCrit ? 'NAT 20! ' : ''}Decoy fooled the Navy! +${progressDelta}% route, +${bonus}s clock${clearedPath ? ' & erased 1 Wrong Path!' : '.'}`;
    } else if (choice.grantsScoutBeaconOnSuccess) {
      const otherSquad = state.squads.find((s) => s.id !== activeSquad.id && !s.escaped);
      if (otherSquad) {
        nextScoutBeaconSquad = otherSquad.id;
        nextScoutBeaconBonus = isCrit ? 3 : 2;
      }
      marker = 'scout_beacon';
      summary = `${isCrit ? 'NAT 20! ' : ''}Scout flare lit! +${progressDelta}% route${otherSquad ? ` & lowered ${otherSquad.name}’s next DC by ${nextScoutBeaconBonus}!` : '.'}`;
    } else if (choice.bonusTimeOnSuccess) {
      const bonus = isCrit ? choice.bonusTimeOnSuccess + 6 : choice.bonusTimeOnSuccess;
      timeDelta += bonus;
      marinesIntercepted += 1;
      marker = 'marine_fight';
      summary = `${isCrit ? 'NAT 20! ' : ''}Smashed the Marine squad! +${progressDelta}% route, bought +${bonus}s escape time.`;
    } else {
      marker = choice.kind === 'shortcut_risk' ? 'shortcut' : 'advance';
      summary = `${isCrit ? 'NAT 20! ' : ''}Clean breakthrough along "${choice.title}" (+${progressDelta}% route).`;
    }
  } else {
    // Failed roll — branch by action type!
    if (choice.arenaOnFail === 'marine_squad') {
      rollOutcome = 'fail_ambush';
      progressDelta = choice.progressOnFail;
      timeDelta -= 6;
      marker = 'marine_fight';
      summary = `Failed DC ${choice.dc} (${total})! Marine pursuit squad boxes ${activeSquad.name} into an Arena battle!`;
      pendingArena = {
        kind: 'marine_squad',
        encounterId: 'enc-escape-marine-squad',
        title: 'Marine Squad Ambush!',
        description: `${activeSquad.name} mistimed the skirmish! Defeat the low-level Marines in the 3D Arena — every combat round eats 6s of escape time.`,
        squadId: activeSquad.id,
        roundTimePenalty: 6,
        entryTimePenalty: 5,
        breakoutPenalty: 14,
      };
    } else if (choice.canSplitCrew && !state.isSplit && activeSquad.memberIds.length >= 2 && total >= choice.dc - 3) {
      // Narrow miss on shortcut -> Cannon barrage splits the crew!
      rollOutcome = 'partial_split';
      progressDelta = 12;
      wrongPaths += 1;
      triggerSplitFromRoll = true;
      marker = 'split';
      summary = `Navy cannon blast collapsed the alley (rolled ${total} vs DC ${choice.dc})! Crew split into two squads!`;
    } else {
      // Wrong path taken!
      rollOutcome = 'fail_wrong_path';
      progressDelta = choice.progressOnFail;
      timeDelta -= 8; // Wrong path eats extra time
      wrongPaths += 1;
      marker = 'wrong_path';
      summary = `Wrong turn (${total} vs DC ${choice.dc})! Detour costs extra time (${wrongPaths}/${state.maxWrongPathsBeforeBoss} wrong paths).`;
    }
  }

  // Check Vice Admiral Escalation when wrong paths hit threshold!
  let viceAdmiralTriggered = state.viceAdmiralTriggered;
  if (
    !pendingArena &&
    !viceAdmiralTriggered &&
    wrongPaths >= state.maxWrongPathsBeforeBoss
  ) {
    viceAdmiralTriggered = true;
    marker = 'vice_admiral';
    summary = `TOO MANY WRONG PATHS (${wrongPaths}/${state.maxWrongPathsBeforeBoss})! Vice Admiral Garrick cuts off ${activeSquad.name}!`;
    pendingArena = {
      kind: 'vice_admiral',
      encounterId: 'enc-escape-vice-admiral',
      title: 'Vice Admiral Garrick — Mini-Boss Ambush!',
      description: `Wrong turns boxed your crew into Vice Admiral Garrick's vanguard! Defeating him costs heavy escape time (10s per round) — fight smart or break out!`,
      squadId: activeSquad.id,
      roundTimePenalty: 10,
      entryTimePenalty: 10,
      breakoutPenalty: 22,
    };
  }

  const nextTime = Math.max(0, state.timeRemainingSeconds + timeDelta);
  const nextTurn = state.turn + 1;
  const threat = computeNavyThreatPct(nextTime, state.totalTimeSeconds, wrongPaths);
  const timePct = computeTimeRemainingPct(nextTime, state.totalTimeSeconds);

  const nextProgress = Math.min(100, activeSquad.progress + progressDelta);
  const reachedShip = nextProgress >= 100 && !pendingArena;
  const finalMarker: EscapeChartPoint['marker'] = reachedShip ? 'escaped' : marker;

  const nextSquads: EscapeSquad[] = state.squads.map((sq, idx) => {
    if (idx !== state.activeSquadIndex) return sq;
    return {
      ...sq,
      progress: nextProgress,
      escaped: reachedShip,
      pinnedByMarines: Boolean(pendingArena),
      chartPoints: [
        ...sq.chartPoints,
        {
          turn: state.turn,
          progress: nextProgress,
          navyThreat: threat,
          timeRemainingSeconds: nextTime,
          timeRemainingPct: timePct,
          marker: finalMarker,
          label: reachedShip ? 'Reached Ship!' : choice.title,
          choiceKind: choice.kind,
          d20Total: total,
          dc: choice.dc,
          timeDeltaSeconds: timeDelta,
        },
      ],
    };
  });

  // Ship Covering Fire activates if one squad reaches 100% while another squad is still running!
  const anyEscaped = nextSquads.some((sq) => sq.escaped);
  const allEscaped = nextSquads.every((sq) => sq.escaped);
  const shipCoveringFireActive = state.isSplit && anyEscaped && !allEscaped;

  const lastRoll: EscapeDiceResult = {
    turn: state.turn,
    squadId: activeSquad.id,
    squadName: activeSquad.name,
    choiceTitle: choice.title,
    d20,
    modifier: mod,
    total,
    dc: choice.dc,
    outcome: rollOutcome,
    summary:
      reachedShip && shipCoveringFireActive
        ? `${summary} ${activeSquad.name} reached the ship and opened Covering Fire (+2 on all remaining rolls)!`
        : summary,
    timeDeltaSeconds: timeDelta,
    progressDelta,
  };

  const logTone: EscapeLogEntry['tone'] =
    rollOutcome === 'crit_success' || rollOutcome === 'success'
      ? 'teal'
      : rollOutcome === 'partial_split'
        ? 'gold'
        : 'crimson';

  let nextState: EscapeState = {
    ...state,
    timeRemainingSeconds: nextTime,
    turn: nextTurn,
    scoutBeaconForSquadId: nextScoutBeaconSquad,
    scoutBeaconBonusDc: nextScoutBeaconBonus,
    shipCoveringFireActive,
    wrongPaths,
    viceAdmiralTriggered,
    marinesIntercepted,
    squads: nextSquads,
    lastRoll,
    pendingArena,
    log: [
      ...state.log,
      {
        id: `esc-turn-${state.turn}-${d20}`,
        turn: state.turn,
        tone: logTone,
        headline: `${activeSquad.name}: d20(${d20}) ${mod >= 0 ? '+' : ''}${mod} = ${total} vs DC ${choice.dc}`,
        detail: lastRoll.summary,
      },
    ],
  };

  // Apply roll-induced crew split if triggered and no immediate arena/gameover
  if (triggerSplitFromRoll && !pendingArena && nextTime > 0 && !reachedShip) {
    const main = nextState.squads[0];
    const splitTarget = [main.memberIds[main.memberIds.length - 1]];
    nextState = splitEscapeCrew(nextState, splitTarget);
  }

  // Check terminal outcomes (timeout or all squads reached the ship!)
  if (nextState.timeRemainingSeconds <= 0) {
    return {
      ...nextState,
      pendingArena: null,
      outcome: buildOutcomeSummary(nextState, 'captured'),
    };
  }

  if (nextState.squads.every((sq) => sq.escaped)) {
    return {
      ...nextState,
      pendingArena: null,
      outcome: buildOutcomeSummary(nextState, 'escaped'),
    };
  }

  // Rotate to next active non-escaped squad and generate next turn's path cards
  const nextActiveIdx = triggerSplitFromRoll
    ? nextState.activeSquadIndex
    : advanceActiveSquadIndex(nextState.squads, nextState.activeSquadIndex);

  const nextChoices = generateEscapeChoices({
    islandName: nextState.islandName,
    dangerLevel: nextState.dangerLevel,
    turn: nextState.turn,
    isSplit: nextState.isSplit,
    wrongPaths: nextState.wrongPaths,
    activeSquad: nextState.squads[nextActiveIdx],
    units: nextState.units,
    scoutBeaconForSquadId: nextState.scoutBeaconForSquadId,
    scoutBeaconBonusDc: nextState.scoutBeaconBonusDc,
    shipCoveringFireActive: nextState.shipCoveringFireActive,
  });

  return {
    ...nextState,
    activeSquadIndex: nextActiveIdx,
    currentChoices: nextChoices,
  };
}

/**
 * Transitions a `pendingArena` into `activeArena` (deducting ambush entry delay)
 * right before launching the 3D Tactical Arena battle.
 */
export function enterEscapeArenaBattle(state: EscapeState): EscapeState {
  if (!state.pendingArena || state.outcome) return state;
  const arena = state.pendingArena;
  const nextTime = Math.max(5, state.timeRemainingSeconds - arena.entryTimePenalty);
  return {
    ...state,
    timeRemainingSeconds: nextTime,
    pendingArena: null,
    activeArena: arena,
    log: [
      ...state.log,
      {
        id: `esc-arena-enter-${state.turn}`,
        turn: state.turn,
        tone: 'crimson',
        headline: `ARENA CLASH: ${arena.title}`,
        detail: `Entered 3D Arena (-${arena.entryTimePenalty}s setup, -${arena.roundTimePenalty}s per combat round).`,
      },
    ],
  };
}

/**
 * Applies the result of a 3D Tactical Arena battle (victory, breakout, or defeat)
 * back onto the Escape State, deducting round-based escape time and updating the line chart.
 */
export function applyEscapeArenaOutcome(params: {
  state: EscapeState;
  result: 'victory' | 'breakout' | 'defeat';
  combatRounds: number;
}): EscapeState {
  const { state, result, combatRounds } = params;
  const arena = state.activeArena ?? state.pendingArena;
  if (!arena) return state;

  const rounds = Math.max(1, Math.floor(combatRounds));
  const timePenalty =
    result === 'breakout'
      ? arena.breakoutPenalty + Math.max(0, rounds - 1) * Math.round(arena.roundTimePenalty * 0.5)
      : rounds * arena.roundTimePenalty;

  const nextTime = Math.max(0, state.timeRemainingSeconds - timePenalty);
  const progressGain = result === 'victory' ? (arena.kind === 'vice_admiral' ? 24 : 18) : result === 'breakout' ? 8 : 0;
  const threat = computeNavyThreatPct(nextTime, state.totalTimeSeconds, state.wrongPaths);
  const timePct = computeTimeRemainingPct(nextTime, state.totalTimeSeconds);

  const squadIdx = Math.max(
    0,
    state.squads.findIndex((s) => s.id === arena.squadId),
  );

  const nextSquads: EscapeSquad[] = state.squads.map((sq, idx) => {
    if (idx !== squadIdx) return sq;
    const nextProgress = Math.min(100, sq.progress + progressGain);
    const escaped = nextProgress >= 100 && nextTime > 0 && result !== 'defeat';
    const arenaMarker: EscapeChartPoint['marker'] = escaped
      ? 'escaped'
      : arena.kind === 'vice_admiral'
        ? 'vice_admiral'
        : 'marine_fight';
    return {
      ...sq,
      progress: nextProgress,
      escaped,
      pinnedByMarines: false,
      chartPoints: [
        ...sq.chartPoints,
        {
          turn: state.turn,
          progress: nextProgress,
          navyThreat: threat,
          timeRemainingSeconds: nextTime,
          timeRemainingPct: timePct,
          marker: arenaMarker,
          label:
            result === 'victory'
              ? `Cleared ${arena.kind === 'vice_admiral' ? 'Vice Admiral' : 'Marines'}`
              : result === 'breakout'
                ? 'Broke Out & Sprinted'
                : 'Pinned by Navy',
          timeDeltaSeconds: -timePenalty,
        },
      ],
    };
  });

  const anyEscaped = nextSquads.some((sq) => sq.escaped);
  const allEscaped = nextSquads.every((sq) => sq.escaped);
  const shipCoveringFireActive = state.isSplit && anyEscaped && !allEscaped;

  const nextState: EscapeState = {
    ...state,
    timeRemainingSeconds: nextTime,
    turn: state.turn + 1,
    shipCoveringFireActive,
    arenasFought: state.arenasFought + 1,
    marinesIntercepted:
      result === 'victory' && arena.kind === 'marine_squad'
        ? state.marinesIntercepted + 1
        : state.marinesIntercepted,
    viceAdmiralDefeated:
      state.viceAdmiralDefeated || (result === 'victory' && arena.kind === 'vice_admiral'),
    squads: nextSquads,
    pendingArena: null,
    activeArena: null,
    log: [
      ...state.log,
      {
        id: `esc-arena-done-${state.turn}`,
        turn: state.turn,
        tone: result === 'victory' ? 'gold' : result === 'breakout' ? 'navy' : 'crimson',
        headline:
          result === 'victory'
            ? `${arena.title} CLEARED (-${timePenalty}s)`
            : result === 'breakout'
              ? `BROKE OUT OF ${arena.title} (-${timePenalty}s)`
              : `OVERWHELMED IN ${arena.title}`,
        detail:
          result === 'victory'
            ? `Won in ${rounds} round(s), advancing +${progressGain}% along the escape route.`
            : result === 'breakout'
              ? `Sprinted past the blockade (+${progressGain}% route) at the cost of ${timePenalty}s.`
              : `The Navy Vanguard closed the harbor before your crew could recover.`,
      },
    ],
  };

  if (result === 'defeat' || nextTime <= 0) {
    return {
      ...nextState,
      timeRemainingSeconds: result === 'defeat' ? 0 : nextTime,
      outcome: buildOutcomeSummary(nextState, 'captured'),
    };
  }

  if (allEscaped) {
    return {
      ...nextState,
      outcome: buildOutcomeSummary(nextState, 'escaped'),
    };
  }

  const nextIdx = advanceActiveSquadIndex(nextState.squads, squadIdx);
  return {
    ...nextState,
    activeSquadIndex: nextIdx,
    currentChoices: generateEscapeChoices({
      islandName: nextState.islandName,
      dangerLevel: nextState.dangerLevel,
      turn: nextState.turn,
      isSplit: nextState.isSplit,
      wrongPaths: nextState.wrongPaths,
      activeSquad: nextState.squads[nextIdx],
      units: nextState.units,
      scoutBeaconForSquadId: nextState.scoutBeaconForSquadId,
      scoutBeaconBonusDc: nextState.scoutBeaconBonusDc,
      shipCoveringFireActive: nextState.shipCoveringFireActive,
    }),
  };
}

/**
 * Ticks the live escape countdown timer (called once per second while in Escape or Escape-Arena).
 */
export function tickEscapeClock(state: EscapeState, deltaSeconds: number): EscapeState {
  if (state.outcome || deltaSeconds <= 0) return state;
  const nextTime = Math.max(0, state.timeRemainingSeconds - deltaSeconds);
  if (nextTime <= 0) {
    return {
      ...state,
      timeRemainingSeconds: 0,
      pendingArena: null,
      activeArena: null,
      outcome: buildOutcomeSummary({ ...state, timeRemainingSeconds: 0 }, 'captured'),
    };
  }
  return {
    ...state,
    timeRemainingSeconds: nextTime,
  };
}
