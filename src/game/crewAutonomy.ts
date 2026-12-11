/**
 * ============================================================================
 * PURE CREW AUTONOMY, BACKSTORY RISK, STEALTH COVER & SPLIT-OFF MISSION ENGINE
 * ============================================================================
 * Decoupled from React/Three.js so all rules are deterministic and unit-testable.
 *
 * Core Mechanics:
 *  1. Unresolved Backstory Risk: Recruiting a crew member without completing
 *     their backstory side quest leaves `backstoryResolved = false`, elevating
 *     their `breakoffDesire` so they are prone to splitting off on islands.
 *  2. Temptation & Stealth Jeopardy: Greedy/thief-leaning crewmates spotting
 *     gold or contraband on an island can break off on their own, risking the
 *     party's `islandStealthCover` (raising alert from hidden -> cautious -> compromised).
 *  3. Captain Orders & Autonomous Completion: The Captain can assign crew to
 *     specific island districts (Scout, Gather Intel, Steal Loot, Personal Quest,
 *     Guard Ship, Hold Stealth). Split crew physically walk to the district in 3D,
 *     progress their objective with D&D rolls, complete personal quests (even
 *     resolving their backstory wound!), and return to rejoin the crew.
 *  4. Gemini Agent Integration: Structured payloads from `/api/crew-agent/*`
 *     dynamically update objectives, side-quest twists, desire deltas, and quotes.
 */

import {
  CrewMemberData,
  CrewMotiveTrait,
  GameDatabase,
  IslandData,
  IslandTemptationTag,
  IslandZoneData,
  StorySaveState,
} from '../data/schema';

export type CrewAssignmentKind =
  | 'with-crew'
  | 'captain-order'
  | 'autonomous-breakoff'
  | 'returning';

export type CrewOrderType =
  | 'follow'
  | 'scout-zone'
  | 'gather-intel'
  | 'steal-loot'
  | 'personal-quest'
  | 'guard-ship'
  | 'hold-stealth';

export type StealthAlertLevel = 'hidden' | 'cautious' | 'compromised';

export interface CrewPersonalQuestState {
  title: string;
  goal: string;
  targetIslandId: string;
  targetZoneId: string | null;
  progress: number; // 0..100
  status: 'idle' | 'active' | 'completed';
  rewardGold: number;
  rewardLoyalty: number;
}

export type CrewSplitTriggerCategory = 'greed' | 'personal-quest' | 'loyalty-rift' | 'steady';

export interface CrewAiEvaluationRecord {
  greedScore: number; // 0..100
  loyaltyTension: number; // 0..100
  personalQuestUrgency: number; // 0..100
  splitTriggerCategory: CrewSplitTriggerCategory;
  reasoning: string;
  stealthRiskNote: string;
  evaluatedAt: string;
}

export interface CrewAutonomyState {
  crewId: string;
  motiveTrait: CrewMotiveTrait;
  temptationTag: IslandTemptationTag;
  backstoryResolved: boolean;
  breakoffDesire: number; // 0..100
  stealthDiscipline: number; // 0..100
  currentObjective: string;
  personalQuest: CrewPersonalQuestState;
  assignment: CrewAssignmentKind;
  orderType: CrewOrderType;
  targetIslandId: string | null;
  targetZoneId: string | null;
  targetZoneName: string | null;
  targetWorldPos: { x: number; z: number } | null;
  missionProgress: number; // 0..100
  missionDurationSec: number;
  stealthPenaltyApplied: boolean;
  lastQuote: string;
  lastOutcomeSummary: string | null;
  lastAiSyncAt: string | null;
  lastAiEvaluation: CrewAiEvaluationRecord | null;
}

export interface GeminiCrewEvaluationPayload {
  updatedObjective: string;
  personalQuestTitle?: string;
  personalQuestGoal?: string;
  breakoffDesireDelta: number;
  wantsToBreakOff: boolean;
  preferredOrderType?: CrewOrderType;
  preferredZoneId?: string;
  stealthRiskNote: string;
  inCharacterQuote: string;
  greedScore?: number;
  loyaltyTension?: number;
  personalQuestUrgency?: number;
  splitTriggerCategory?: CrewSplitTriggerCategory;
  reasoning?: string;
}

export interface GeminiCrewTalkPayload {
  reply: string;
  acceptedOrder: boolean;
  persuasionDc: number;
  breakoffDesireDelta: number;
  loyaltyDelta: number;
  updatedObjective: string;
  recommendedOrderType?: CrewOrderType;
  recommendedZoneId?: string;
}

export interface AutonomousMissionEvent {
  crewId: string;
  crewName: string;
  kind: 'mission-finished' | 'rejoined' | 'stealth-blown';
  headline: string;
  detail: string;
  goldEarned: number;
  xpEarned: number;
  loyaltyDelta: number;
  resolvedBackstory: boolean;
  orderType?: CrewOrderType;
  zoneName?: string | null;
}

export type CrewAiFeedCategory =
  | 'loot-theft'
  | 'personal-quest'
  | 'ai-breakoff'
  | 'quest-complete'
  | 'rejoined'
  | 'ai-scan'
  | 'captain-order';

export type CrewAiFeedFilter =
  | 'all'
  | 'breakoffs'
  | 'loot-theft'
  | 'personal-quest'
  | 'ai-scan';

export interface CrewAiFeedEntry {
  id: string;
  timestamp: string;
  crewId: string;
  crewName: string;
  category: CrewAiFeedCategory;
  source: 'gemini-ai' | 'autonomy' | 'captain';
  headline: string;
  detail: string;
  zoneName?: string;
  islandName?: string;
  goldDelta?: number;
  stealthDelta?: number;
  triggerCategory?: CrewSplitTriggerCategory;
}

export const CREW_AI_FEED_LABELS: Record<CrewAiFeedCategory, string> = {
  'loot-theft': 'Stole Loot',
  'personal-quest': 'Personal Quest',
  'ai-breakoff': 'AI Break-Off',
  'quest-complete': 'Quest Done',
  rejoined: 'Rejoined',
  'ai-scan': 'AI Scan',
  'captain-order': 'Field Order',
};

let crewFeedSeq = 1;

export function createCrewAiFeedEntry(
  input: Omit<CrewAiFeedEntry, 'id' | 'timestamp'> & { id?: string; timestamp?: string },
): CrewAiFeedEntry {
  return {
    id: input.id ?? `crew-feed-${Date.now()}-${crewFeedSeq++}`,
    timestamp: input.timestamp ?? new Date().toISOString(),
    crewId: input.crewId,
    crewName: input.crewName,
    category: input.category,
    source: input.source,
    headline: input.headline,
    detail: input.detail,
    zoneName: input.zoneName,
    islandName: input.islandName,
    goldDelta: input.goldDelta,
    stealthDelta: input.stealthDelta,
    triggerCategory: input.triggerCategory,
  };
}

export function filterCrewAiFeed(
  entries: CrewAiFeedEntry[],
  filter: CrewAiFeedFilter,
): CrewAiFeedEntry[] {
  if (filter === 'all') return entries;
  if (filter === 'breakoffs') {
    return entries.filter(
      (e) =>
        e.category === 'loot-theft' ||
        e.category === 'personal-quest' ||
        e.category === 'ai-breakoff',
    );
  }
  return entries.filter((e) => e.category === filter);
}

export const CREW_ORDER_LABELS: Record<CrewOrderType, string> = {
  follow: 'Stay With Crew',
  'scout-zone': 'Scout District',
  'gather-intel': 'Gather Intel',
  'steal-loot': 'Heist & Pilfer',
  'personal-quest': 'Pursue Personal Quest',
  'guard-ship': 'Guard Ship & Dock',
  'hold-stealth': 'Hold Tight Stealth',
};

export function clamp0100(n: number): number {
  return Math.max(0, Math.min(100, Math.round(n)));
}

export function getStealthAlertLevel(stealthCover: number): StealthAlertLevel {
  if (stealthCover >= 65) return 'hidden';
  if (stealthCover >= 30) return 'cautious';
  return 'compromised';
}

export function createInitialCrewAutonomyMap(
  db: GameDatabase,
  story: StorySaveState,
): Record<string, CrewAutonomyState> {
  const result: Record<string, CrewAutonomyState> = {};

  for (const member of db.crew) {
    const prof = member.autonomyProfile;
    const recState = story.recruitmentStates[member.id];
    const backstoryResolved = member.role === 'captain' ? true : Boolean(recState?.woundResolved);
    const targetIsland =
      db.islands.find((i) => i.id === (prof?.personalQuestTargetIslandId ?? member.homeIslandId)) ??
      db.islands[0];
    const targetZone =
      targetIsland?.zones?.find((z) =>
        prof ? z.temptationTags.includes(prof.temptationTag) : false,
      ) ?? targetIsland?.zones?.[0];

    const baseDesire =
      member.role === 'captain'
        ? 0
        : clamp0100((prof?.baseIndependence ?? 35) + (backstoryResolved ? 0 : 22));

    result[member.id] = {
      crewId: member.id,
      motiveTrait: prof?.motiveTrait ?? 'honor',
      temptationTag: prof?.temptationTag ?? 'lore',
      backstoryResolved,
      breakoffDesire: baseDesire,
      stealthDiscipline: prof?.stealthDiscipline ?? 65,
      currentObjective:
        member.role === 'captain'
          ? 'Lead the Dawnbreaker crew across Suncrest Sea.'
          : backstoryResolved
            ? 'Back the Captain and watch the crew flanks.'
            : `Unresolved business: ${prof?.personalQuestTitle ?? 'Personal debt'} pulls at their focus.`,
      personalQuest: {
        title: prof?.personalQuestTitle ?? `${member.name}'s Unfinished Business`,
        goal: prof?.personalQuestGoal ?? 'Settle an old score before committing fully to the voyage.',
        targetIslandId: prof?.personalQuestTargetIslandId ?? member.homeIslandId,
        targetZoneId: targetZone?.id ?? null,
        progress: backstoryResolved ? 100 : 0,
        status: backstoryResolved ? 'completed' : 'idle',
        rewardGold: 140,
        rewardLoyalty: 14,
      },
      assignment: 'with-crew',
      orderType: 'follow',
      targetIslandId: null,
      targetZoneId: null,
      targetZoneName: null,
      targetWorldPos: null,
      missionProgress: 0,
      missionDurationSec: 18,
      stealthPenaltyApplied: false,
      lastQuote:
        member.role === 'captain'
          ? 'Every horizon is ours if the crew pulls together.'
          : backstoryResolved
            ? 'Give the word, Captain—I have your flank.'
            : 'I will sail with you, Captain, but I still have unfinished business on these shores.',
      lastOutcomeSummary: null,
      lastAiSyncAt: null,
      lastAiEvaluation: null,
    };
  }

  return result;
}

/** Compute dynamic break-off desire (0..100) from backstory state, island temptations, loyalty, and orders */
export function computeBreakoffDesire(params: {
  member: CrewMemberData;
  autonomy: CrewAutonomyState;
  island: IslandData;
  currentZone?: IslandZoneData | null;
  loyalty?: number;
  fear?: number;
}): number {
  const { member, autonomy, island, currentZone } = params;
  if (member.role === 'captain') return 0;

  const loyalty = params.loyalty ?? member.loyalty ?? 70;
  const fear = params.fear ?? 0;
  let score = member.autonomyProfile?.baseIndependence ?? 34;

  // Recruiting without completing backstory side quest strongly elevates autonomous break-off drive
  if (!autonomy.backstoryResolved) {
    score += 28;
  }

  // Temptation match on current district or island (e.g., gold for a thief/greedy crewmate)
  const islandHasTemptation = (island.zones ?? []).some((z) =>
    z.temptationTags.includes(autonomy.temptationTag),
  );
  const zoneHasTemptation = Boolean(
    currentZone?.temptationTags.includes(autonomy.temptationTag),
  );
  if (zoneHasTemptation) {
    score += 22;
  } else if (islandHasTemptation) {
    score += 12;
  }

  // Personal quest target is right on this island!
  if (
    autonomy.personalQuest.status !== 'completed' &&
    autonomy.personalQuest.targetIslandId === island.id
  ) {
    score += 16;
  }

  // Loyalty tempers independence; low loyalty or resentment raises it
  score += Math.round((75 - loyalty) * 0.45);
  if (fear > 35) score += 8;

  // Active stealth discipline order suppresses impulse
  if (autonomy.orderType === 'hold-stealth') {
    score -= 22;
  }

  return clamp0100(score);
}

/** Pick the most tempting or matching zone on an island for a crewmate */
export function selectZoneForCrewMission(
  island: IslandData,
  autonomy: CrewAutonomyState,
  requestedZoneId?: string | null,
): { zone: IslandZoneData | null; worldPos: { x: number; z: number }; zoneName: string } {
  const zones = island.zones ?? [];
  if (requestedZoneId) {
    const exact = zones.find((z) => z.id === requestedZoneId);
    if (exact) {
      return {
        zone: exact,
        worldPos: {
          x: island.travelPosition.x + exact.offsetX,
          z: island.travelPosition.z + exact.offsetZ,
        },
        zoneName: exact.name,
      };
    }
  }

  const matching =
    zones.find((z) => z.id === autonomy.personalQuest.targetZoneId) ??
    zones.find((z) => z.temptationTags.includes(autonomy.temptationTag)) ??
    zones[zones.length - 1] ??
    null;

  if (matching) {
    return {
      zone: matching,
      worldPos: {
        x: island.travelPosition.x + matching.offsetX,
        z: island.travelPosition.z + matching.offsetZ,
      },
      zoneName: matching.name,
    };
  }

  return {
    zone: null,
    worldPos: {
      x: island.travelPosition.x + (island.landmarks[0]?.offsetX ?? 0),
      z: island.travelPosition.z + (island.landmarks[0]?.offsetZ ?? -12),
    },
    zoneName: island.name,
  };
}

/**
 * Evaluates whether a crew member breaks off autonomously to chase gold, contraband, or personal quests.
 * Greedy/low-stealth-discipline crewmates breaking off into guarded zones jeopardize party stealth cover!
 */
export function evaluateAutonomousBreakoff(params: {
  member: CrewMemberData;
  autonomy: CrewAutonomyState;
  island: IslandData;
  currentZone?: IslandZoneData | null;
  stealthCover: number;
  roll01: number;
}): {
  brokeOff: boolean;
  nextAutonomy: CrewAutonomyState;
  stealthDelta: number;
  alertTriggered: boolean;
  reason: string;
} {
  const { member, autonomy, island, currentZone, stealthCover, roll01 } = params;
  const desire = computeBreakoffDesire({ member, autonomy, island, currentZone });

  if (member.role === 'captain' || autonomy.assignment !== 'with-crew') {
    return {
      brokeOff: false,
      nextAutonomy: { ...autonomy, breakoffDesire: desire },
      stealthDelta: 0,
      alertTriggered: false,
      reason: 'Already assigned or captain.',
    };
  }

  // Only risk autonomous break-off when desire crosses threshold
  const breakChance = desire >= 56 ? Math.min(0.85, (desire - 40) / 72) : 0;
  if (roll01 >= breakChance) {
    return {
      brokeOff: false,
      nextAutonomy: { ...autonomy, breakoffDesire: desire },
      stealthDelta: 0,
      alertTriggered: false,
      reason: 'Stayed in formation with the crew.',
    };
  }

  const target = selectZoneForCrewMission(island, autonomy);
  const isHeistMotive = autonomy.motiveTrait === 'greed' || autonomy.temptationTag === 'gold';
  const orderType: CrewOrderType = isHeistMotive ? 'steal-loot' : 'personal-quest';

  // Stealth cover jeopardy check: thieves or undisciplined crew jeopardize stealth in guarded districts!
  const zoneRisk = target.zone?.stealthRisk ?? 'medium';
  let stealthDelta = 0;
  if (isHeistMotive || autonomy.stealthDiscipline < 55) {
    stealthDelta = zoneRisk === 'high' ? -34 : zoneRisk === 'medium' ? -24 : -12;
  } else if (zoneRisk === 'high') {
    stealthDelta = -12;
  }

  const nextStealth = clamp0100(stealthCover + stealthDelta);
  const alertTriggered = nextStealth < 30 && stealthCover >= 30;
  const quote = isHeistMotive
    ? `Too much unguarded gold in ${target.zoneName}, Captain—I'll be right back with the loot!`
    : `I can't ignore ${autonomy.personalQuest.title} while we're right here in ${target.zoneName}. Meet you at the pier!`;

  return {
    brokeOff: true,
    nextAutonomy: {
      ...autonomy,
      breakoffDesire: desire,
      assignment: 'autonomous-breakoff',
      orderType,
      targetIslandId: island.id,
      targetZoneId: target.zone?.id ?? null,
      targetZoneName: target.zoneName,
      targetWorldPos: target.worldPos,
      missionProgress: 0,
      missionDurationSec: 18,
      stealthPenaltyApplied: stealthDelta < 0,
      currentObjective: isHeistMotive
        ? `Broke formation to pilfer valuables in ${target.zoneName}`
        : `Split off autonomously for "${autonomy.personalQuest.title}" in ${target.zoneName}`,
      personalQuest:
        orderType === 'personal-quest' && autonomy.personalQuest.status === 'idle'
          ? { ...autonomy.personalQuest, status: 'active' }
          : autonomy.personalQuest,
      lastQuote: quote,
    },
    stealthDelta,
    alertTriggered,
    reason:
      stealthDelta <= -20
        ? `${member.name} broke off into ${target.zoneName} and jeopardized party stealth (${stealthDelta} cover)!`
        : `${member.name} split off autonomously toward ${target.zoneName}.`,
  };
}

/** Captain issues an explicit tactical order (can split a crew member off or recall them) */
export function issueCaptainOrder(params: {
  member: CrewMemberData;
  autonomy: CrewAutonomyState;
  island: IslandData;
  orderType: CrewOrderType;
  zoneId?: string | null;
}): {
  nextAutonomy: CrewAutonomyState;
  stealthDelta: number;
  toastText: string;
} {
  const { member, autonomy, island, orderType, zoneId } = params;

  if (orderType === 'follow') {
    const isCurrentlySplit =
      autonomy.assignment === 'captain-order' || autonomy.assignment === 'autonomous-breakoff';
    return {
      nextAutonomy: {
        ...autonomy,
        assignment: isCurrentlySplit ? 'returning' : 'with-crew',
        orderType: 'follow',
        currentObjective: isCurrentlySplit
          ? 'Recalled by Captain — heading back to rejoin the crew.'
          : 'Holding close formation with the Captain.',
        lastQuote: 'Understood, Captain! Falling back into formation.',
      },
      stealthDelta: 0,
      toastText: `${member.name} is returning to rejoin the crew.`,
    };
  }

  if (orderType === 'hold-stealth') {
    return {
      nextAutonomy: {
        ...autonomy,
        assignment: 'with-crew',
        orderType: 'hold-stealth',
        targetWorldPos: null,
        targetZoneId: null,
        targetZoneName: null,
        breakoffDesire: clamp0100(autonomy.breakoffDesire - 20),
        currentObjective: 'Holding strict stealth discipline beside the Captain.',
        lastQuote: 'Fine—hands off the loot until we clear the patrol.',
      },
      stealthDelta: 10,
      toastText: `${member.name} locked into Hold Stealth (+10 Stealth Cover, -20 Break-Off Desire).`,
    };
  }

  if (orderType === 'guard-ship') {
    const dockWorld = {
      x: island.travelPosition.x + island.dockOffset.x * 0.82,
      z: island.travelPosition.z + island.dockOffset.z * 0.82,
    };
    return {
      nextAutonomy: {
        ...autonomy,
        assignment: 'captain-order',
        orderType: 'guard-ship',
        targetIslandId: island.id,
        targetZoneId: island.zones?.[0]?.id ?? null,
        targetZoneName: 'Harbor Dock & Dawnbreaker',
        targetWorldPos: dockWorld,
        missionProgress: 0,
        missionDurationSec: 16,
        stealthPenaltyApplied: false,
        currentObjective: 'Guarding the Dawnbreaker and watching the dock approaches.',
        lastQuote: 'Nobody touches the Dawnbreaker on my watch.',
      },
      stealthDelta: 4,
      toastText: `${member.name} split off to guard the ship at the dock.`,
    };
  }

  const target = selectZoneForCrewMission(island, autonomy, zoneId);
  const stealthDelta =
    orderType === 'steal-loot'
      ? autonomy.stealthDiscipline < 55
        ? -18
        : -8
      : orderType === 'scout-zone'
        ? 5
        : 0;

  return {
    nextAutonomy: {
      ...autonomy,
      assignment: 'captain-order',
      orderType,
      targetIslandId: island.id,
      targetZoneId: target.zone?.id ?? null,
      targetZoneName: target.zoneName,
      targetWorldPos: target.worldPos,
      missionProgress: 0,
      missionDurationSec: orderType === 'personal-quest' ? 20 : 16,
      stealthPenaltyApplied: stealthDelta < 0,
      currentObjective: `${CREW_ORDER_LABELS[orderType]} in ${target.zoneName}`,
      personalQuest:
        orderType === 'personal-quest' && autonomy.personalQuest.status === 'idle'
          ? { ...autonomy.personalQuest, status: 'active' }
          : autonomy.personalQuest,
      lastQuote:
        orderType === 'personal-quest'
          ? `Appreciate the trust, Captain. I'll settle "${autonomy.personalQuest.title}" and rejoin you.`
          : `Moving out to ${target.zoneName}—I'll signal once the job is done.`,
    },
    stealthDelta,
    toastText: `${member.name} dispatched: ${CREW_ORDER_LABELS[orderType]} at ${target.zoneName}.`,
  };
}

/**
 * Steps active autonomous / captain-ordered field missions forward over dt seconds,
 * resolves D&D skill rolls upon completion, and transitions returning crew back into the party.
 */
export function stepAutonomousCrewMissions(params: {
  autonomyMap: Record<string, CrewAutonomyState>;
  crew: CrewMemberData[];
  island: IslandData;
  dt: number;
  playerPos: { x: number; z: number };
  companionPositions?: Record<string, { x: number; z: number }>;
  rng?: () => number;
}): {
  nextMap: Record<string, CrewAutonomyState>;
  events: AutonomousMissionEvent[];
  goldDelta: number;
  xpDelta: number;
  loyaltyDeltas: Record<string, number>;
  stealthDelta: number;
} {
  const { autonomyMap, crew, dt, playerPos, companionPositions } = params;
  const rng = params.rng ?? Math.random;
  const nextMap: Record<string, CrewAutonomyState> = { ...autonomyMap };
  const events: AutonomousMissionEvent[] = [];
  let goldDelta = 0;
  let xpDelta = 0;
  let stealthDelta = 0;
  const loyaltyDeltas: Record<string, number> = {};

  for (const member of crew) {
    if (!member.recruited || member.role === 'captain') continue;
    const state = nextMap[member.id];
    if (!state) continue;

    if (state.assignment === 'captain-order' || state.assignment === 'autonomous-breakoff') {
      const compPos = companionPositions?.[member.id];
      const nearTarget =
        !compPos ||
        !state.targetWorldPos ||
        Math.hypot(compPos.x - state.targetWorldPos.x, compPos.z - state.targetWorldPos.z) <= 8.5;
      // Progresses faster once on-site in 3D, and still advances smoothly while traveling
      const rateMult = nearTarget ? 1.25 : 0.65;
      const nextProgress = Math.min(
        100,
        state.missionProgress + (dt / Math.max(4, state.missionDurationSec)) * 100 * rateMult,
      );

      if (nextProgress < 100) {
        nextMap[member.id] = {
          ...state,
          missionProgress: Math.round(nextProgress),
        };
        continue;
      }

      // Mission completed! Resolve with a D&D d20 skill roll using the crewmate's best relevant stat
      const d20 = Math.floor(rng() * 20) + 1;
      const relevantStat =
        state.orderType === 'steal-loot' || state.orderType === 'scout-zone'
          ? member.stats.speed
          : state.orderType === 'gather-intel'
            ? member.stats.willpower
            : Math.max(member.stats.strength, member.stats.powerMastery);
      const mod = Math.floor((relevantStat - 10) / 2);
      const total = d20 + mod;
      const dc = state.assignment === 'autonomous-breakoff' ? 12 : 10;
      const succeeded = d20 === 20 || (d20 !== 1 && total >= dc);

      let earnedGold = 0;
      let earnedXp = succeeded ? 45 : 20;
      let loyDelta = succeeded ? 6 : 2;
      let resolvedBackstory = false;
      let nextPersonalQuest = state.personalQuest;

      if (state.orderType === 'steal-loot') {
        earnedGold = succeeded ? 135 : 45;
        if (!succeeded) stealthDelta -= 14;
      } else if (state.orderType === 'personal-quest') {
        if (succeeded) {
          earnedGold = state.personalQuest.rewardGold;
          loyDelta = state.personalQuest.rewardLoyalty;
          resolvedBackstory = !state.backstoryResolved;
          nextPersonalQuest = {
            ...state.personalQuest,
            progress: 100,
            status: 'completed',
          };
        } else {
          nextPersonalQuest = {
            ...state.personalQuest,
            progress: Math.min(80, state.personalQuest.progress + 45),
            status: 'active',
          };
        }
      } else if (state.orderType === 'scout-zone' || state.orderType === 'gather-intel') {
        earnedGold = succeeded ? 55 : 20;
        if (succeeded) stealthDelta += 12;
      } else if (state.orderType === 'guard-ship') {
        earnedXp = 35;
        if (succeeded) stealthDelta += 8;
      }

      goldDelta += earnedGold;
      xpDelta += earnedXp;
      loyaltyDeltas[member.id] = (loyaltyDeltas[member.id] ?? 0) + loyDelta;

      const summary = resolvedBackstory
        ? `Completed "${state.personalQuest.title}" (d20 ${d20}+${mod}=${total} vs DC ${dc})! Backstory resolved, +${earnedGold}G, +${loyDelta} Loyalty.`
        : succeeded
          ? `${CREW_ORDER_LABELS[state.orderType]} at ${state.targetZoneName ?? 'island'} succeeded (d20 ${d20}+${mod}=${total}). +${earnedGold}G, +${earnedXp} XP.`
          : `${CREW_ORDER_LABELS[state.orderType]} ran into trouble (d20 ${d20}+${mod}=${total} vs DC ${dc}), retreating with +${earnedGold}G.`;

      nextMap[member.id] = {
        ...state,
        backstoryResolved: state.backstoryResolved || resolvedBackstory,
        personalQuest: nextPersonalQuest,
        breakoffDesire: resolvedBackstory
          ? clamp0100(state.breakoffDesire - 32)
          : clamp0100(state.breakoffDesire - 10),
        assignment: 'returning',
        missionProgress: 100,
        currentObjective: 'Objective complete — heading back to rejoin the Captain.',
        lastOutcomeSummary: summary,
        lastQuote: resolvedBackstory
          ? 'That weight is finally off my shoulders, Captain. I am with you all the way now!'
          : succeeded
            ? 'Job done! Bringing the spoils back to the crew.'
            : 'Guards nearly spotted me—falling back to the Captain!',
      };

      events.push({
        crewId: member.id,
        crewName: member.name,
        kind: 'mission-finished',
        headline: `${member.name} finished ${CREW_ORDER_LABELS[state.orderType]}`,
        detail: summary,
        goldEarned: earnedGold,
        xpEarned: earnedXp,
        loyaltyDelta: loyDelta,
        resolvedBackstory,
        orderType: state.orderType,
        zoneName: state.targetZoneName,
      });
    } else if (state.assignment === 'returning') {
      const compPos = companionPositions?.[member.id];
      const distToCaptain = compPos
        ? Math.hypot(compPos.x - playerPos.x, compPos.z - playerPos.z)
        : 0;
      if (distToCaptain <= 8.5) {
        nextMap[member.id] = {
          ...state,
          assignment: 'with-crew',
          orderType: 'follow',
          targetWorldPos: null,
          targetZoneId: null,
          targetZoneName: null,
          missionProgress: 0,
          stealthPenaltyApplied: false,
          currentObjective: state.backstoryResolved
            ? 'Back in formation with the crew, fully committed.'
            : 'Rejoined the crew, though personal ambitions still linger.',
        };
        events.push({
          crewId: member.id,
          crewName: member.name,
          kind: 'rejoined',
          headline: `${member.name} rejoined the crew`,
          detail: state.lastOutcomeSummary ?? 'Returned safely to the Captain.',
          goldEarned: 0,
          xpEarned: 0,
          loyaltyDelta: 0,
          resolvedBackstory: false,
          orderType: state.orderType,
          zoneName: state.targetZoneName,
        });
      }
    }
  }

  return {
    nextMap,
    events,
    goldDelta,
    xpDelta,
    loyaltyDeltas,
    stealthDelta,
  };
}

/** Apply structured Gemini Crew Agent evaluation updates safely onto CrewAutonomyState */
export function applyGeminiAgentUpdate(
  current: CrewAutonomyState,
  aiPayload: GeminiCrewEvaluationPayload,
  island: IslandData,
  stealthCover: number,
): {
  nextAutonomy: CrewAutonomyState;
  stealthDelta: number;
  brokeOff: boolean;
} {
  const delta = Math.max(-35, Math.min(35, Math.round(aiPayload.breakoffDesireDelta || 0)));
  const nextDesire = clamp0100(current.breakoffDesire + delta);
  const updatedQuest: CrewPersonalQuestState = {
    ...current.personalQuest,
    title: aiPayload.personalQuestTitle?.trim() || current.personalQuest.title,
    goal: aiPayload.personalQuestGoal?.trim() || current.personalQuest.goal,
  };

  const nowIso = new Date().toISOString();
  const safeTrigger: CrewSplitTriggerCategory =
    aiPayload.splitTriggerCategory === 'greed' ||
    aiPayload.splitTriggerCategory === 'personal-quest' ||
    aiPayload.splitTriggerCategory === 'loyalty-rift' ||
    aiPayload.splitTriggerCategory === 'steady'
      ? aiPayload.splitTriggerCategory
      : aiPayload.wantsToBreakOff
        ? current.motiveTrait === 'greed'
          ? 'greed'
          : 'personal-quest'
        : 'steady';

  const evalRecord: CrewAiEvaluationRecord = {
    greedScore: clamp0100(
      typeof aiPayload.greedScore === 'number'
        ? aiPayload.greedScore
        : current.motiveTrait === 'greed'
          ? 74
          : 28,
    ),
    loyaltyTension: clamp0100(
      typeof aiPayload.loyaltyTension === 'number'
        ? aiPayload.loyaltyTension
        : current.backstoryResolved
          ? 18
          : 62,
    ),
    personalQuestUrgency: clamp0100(
      typeof aiPayload.personalQuestUrgency === 'number'
        ? aiPayload.personalQuestUrgency
        : current.personalQuest.status === 'completed'
          ? 8
          : 72,
    ),
    splitTriggerCategory: safeTrigger,
    reasoning:
      aiPayload.reasoning?.trim() ||
      aiPayload.stealthRiskNote?.trim() ||
      'Evaluated greed, loyalty, and active personal quest priorities against this island.',
    stealthRiskNote: aiPayload.stealthRiskNote?.trim() || 'No immediate stealth threat.',
    evaluatedAt: nowIso,
  };

  let nextAutonomy: CrewAutonomyState = {
    ...current,
    breakoffDesire: nextDesire,
    currentObjective: aiPayload.updatedObjective?.trim() || current.currentObjective,
    personalQuest: updatedQuest,
    lastQuote: aiPayload.inCharacterQuote?.trim() || current.lastQuote,
    lastAiSyncAt: nowIso,
    lastAiEvaluation: evalRecord,
  };

  let stealthDelta = 0;
  let brokeOff = false;

  if (aiPayload.wantsToBreakOff && current.assignment === 'with-crew') {
    const target = selectZoneForCrewMission(island, nextAutonomy, aiPayload.preferredZoneId);
    const orderType: CrewOrderType =
      aiPayload.preferredOrderType && aiPayload.preferredOrderType !== 'follow'
        ? aiPayload.preferredOrderType
        : safeTrigger === 'greed' || current.motiveTrait === 'greed'
          ? 'steal-loot'
          : 'personal-quest';

    const risk = target.zone?.stealthRisk ?? 'medium';
    if (orderType === 'steal-loot' || safeTrigger === 'greed' || current.stealthDiscipline < 55) {
      stealthDelta = risk === 'high' ? -30 : -20;
    } else if (safeTrigger === 'loyalty-rift') {
      stealthDelta = -12;
    }
    void stealthCover;
    brokeOff = true;
    nextAutonomy = {
      ...nextAutonomy,
      assignment: 'autonomous-breakoff',
      orderType,
      targetIslandId: island.id,
      targetZoneId: target.zone?.id ?? null,
      targetZoneName: target.zoneName,
      targetWorldPos: target.worldPos,
      missionProgress: 0,
      missionDurationSec: 18,
      stealthPenaltyApplied: stealthDelta < 0,
      personalQuest:
        orderType === 'personal-quest' && nextAutonomy.personalQuest.status === 'idle'
          ? { ...nextAutonomy.personalQuest, status: 'active' }
          : nextAutonomy.personalQuest,
    };
  }

  return { nextAutonomy, stealthDelta, brokeOff };
}
