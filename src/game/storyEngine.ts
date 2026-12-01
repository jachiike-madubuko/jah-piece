import {
  ArcOutcomeData,
  BeatCondition,
  BeatEffect,
  GameDatabase,
  IslandControlState,
  OdaPhaseKind,
  RouteGateData,
  SaveRelationshipState,
  StoryBeatData,
  StoryChoiceData,
  StoryDatabase,
  StoryEventLogEntry,
  StorySaveState,
} from '../data/schema';

export interface StoryValidationResult {
  ok: boolean;
  errors: string[];
  summary: {
    sagas: number;
    arcs: number;
    phases: number;
    beats: number;
    clues: number;
    routes: number;
    wounds: number;
  };
}

export interface StoryConditionContext {
  db: GameDatabase;
  story: StorySaveState;
  bounty: number;
  unlockedIslands: string[];
  clearedEncounters: string[];
}

export interface StoryAdvanceResult {
  ok: boolean;
  reason?: string;
  story: StorySaveState;
  goldDelta: number;
  bountyDelta: number;
  islandControlChanges: Array<{ islandId: string; control: IslandControlState; reason: string }>;
  factionRepDeltas: Array<{ factionId: string; delta: number }>;
  unlockIslands: string[];
  unlockedRoutes: string[];
  toastText: string;
}

export interface RecruitmentReadinessView {
  characterId: string;
  readiness: 'ready' | 'close' | 'not_ready';
  joinState: StorySaveState['recruitmentStates'][string]['joinState'];
  woundResolved: boolean;
  dreamAligned: boolean;
  trust: number;
  respect: number;
  loyalty: number;
  requiredTrust: number;
  requiredRespect: number;
  missingReasons: string[];
}

export interface RouteGateEvaluation {
  routeId: string;
  canTraverse: boolean;
  reasons: string[];
  gate?: RouteGateData;
}

export interface DecipherClueResult {
  ok: boolean;
  reason?: string;
  story: StorySaveState;
  unlockedRouteId?: string;
  unlockedIslandId?: string;
  toastText: string;
}

export const ODA_PHASE_LABELS: Record<OdaPhaseKind, string> = {
  land: 'Landfall',
  explore: 'Explore',
  meet_core_cast: 'Meet Cast',
  learn_wound: 'Moral Wound',
  bond: 'Bond',
  villain_targets_crew: 'Villain Strike',
  crew_split: 'Crew Split',
  first_loss: 'First Loss',
  flashback: 'Flashback',
  regroup: 'Regroup',
  parallel_fights: 'Parallel Fights',
  captain_fight: 'Captain Duel',
  resolution: 'Resolution',
  feast: 'Feast',
  world_reaction: 'World Reacts',
  departure: 'Departure',
};

let storyLogSeq = 1;

function nextLogId(): string {
  return `slog-${Date.now()}-${storyLogSeq++}`;
}

function clampStat(val: number): number {
  return Math.max(0, Math.min(100, Math.round(val)));
}

function appendLog(
  story: StorySaveState,
  entry: Omit<StoryEventLogEntry, 'id' | 'timestamp'>,
): StoryEventLogEntry[] {
  const created: StoryEventLogEntry = {
    id: nextLogId(),
    timestamp: new Date().toISOString(),
    ...entry,
  };
  return [created, ...story.eventLog].slice(0, 60);
}

/**
 * Validates all polymorphic target references against story_target_kinds
 * and verifies every FK across arcs, phases, beats, choices, clues, and route gates.
 */
export function validateStoryReferences(db: GameDatabase): StoryValidationResult {
  const story = db.story;
  if (!story) {
    return {
      ok: false,
      errors: ['Database is missing the v2 story campaign payload.'],
      summary: { sagas: 0, arcs: 0, phases: 0, beats: 0, clues: 0, routes: 0, wounds: 0 },
    };
  }

  const errors: string[] = [];
  const registeredKinds = new Set(story.targetKinds.map((t) => t.kind));

  const idSets: Record<string, Set<string>> = {
    island: new Set(db.islands.map((i) => i.id)),
    faction: new Set(db.factions.map((f) => f.id)),
    character: new Set(db.crew.map((c) => c.id)),
    encounter: new Set(db.encounters.map((e) => e.id)),
    quest: new Set(db.quests.map((q) => q.id)),
    power: new Set(db.powers.map((p) => p.id)),
    item: new Set(db.items.map((it) => it.id)),
    ship_upgrade: new Set(db.shipUpgrades.map((u) => u.id)),
    sea_route: new Set(story.seaRoutes.map((r) => r.id)),
    poneglyph_clue: new Set(story.poneglyphClues.map((c) => c.id)),
    arc: new Set([
      ...story.arcs.map((a) => a.id),
      ...story.arcOutcomes.map((o) => o.id),
      ...story.questlines.map((q) => q.id),
    ]),
    beat: new Set(story.beats.map((b) => b.id)),
    rival_crew: new Set(story.rivalCrews.map((r) => r.id)),
  };

  const phaseIds = new Set(story.phases.map((p) => p.id));
  const woundIds = new Set(story.wounds.map((w) => w.id));
  const splitIds = new Set(story.crewSplitGroups.map((g) => g.id));
  const matchupIds = new Set(story.fightMatchups.map((m) => m.id));
  const sagaIds = new Set(story.sagas.map((s) => s.id));
  const pureArcIds = new Set(story.arcs.map((a) => a.id));

  const checkPolyTarget = (sourceLabel: string, targetKind: string, targetId: string) => {
    if (!registeredKinds.has(targetKind as StoryDatabase['targetKinds'][number]['kind'])) {
      errors.push(`${sourceLabel}: unregistered targetKind "${targetKind}"`);
      return;
    }
    if (targetKind === 'flag') return; // dynamic world_flags keys
    const set = idSets[targetKind];
    if (set && !set.has(targetId)) {
      errors.push(`${sourceLabel}: broken ${targetKind} target "${targetId}"`);
    }
  };

  for (const arc of story.arcs) {
    if (!sagaIds.has(arc.sagaId)) errors.push(`Arc ${arc.id}: unknown sagaId "${arc.sagaId}"`);
    if (!idSets.island.has(arc.primaryIslandId)) {
      errors.push(`Arc ${arc.id}: unknown primaryIslandId "${arc.primaryIslandId}"`);
    }
    for (const islId of arc.islandIds) {
      if (!idSets.island.has(islId)) errors.push(`Arc ${arc.id}: unknown islandId "${islId}"`);
    }
  }

  for (const beat of story.beats) {
    if (!pureArcIds.has(beat.arcId)) errors.push(`Beat ${beat.id}: unknown arcId "${beat.arcId}"`);
    if (!phaseIds.has(beat.phaseId)) errors.push(`Beat ${beat.id}: unknown phaseId "${beat.phaseId}"`);
    if (!idSets.island.has(beat.locationIslandId)) {
      errors.push(`Beat ${beat.id}: unknown locationIslandId "${beat.locationIslandId}"`);
    }
    if (beat.encounterId && !idSets.encounter.has(beat.encounterId)) {
      errors.push(`Beat ${beat.id}: unknown encounterId "${beat.encounterId}"`);
    }
    if (beat.woundId && !woundIds.has(beat.woundId)) {
      errors.push(`Beat ${beat.id}: unknown woundId "${beat.woundId}"`);
    }
    for (const gId of beat.crewSplitGroupIds ?? []) {
      if (!splitIds.has(gId)) errors.push(`Beat ${beat.id}: unknown crewSplitGroupId "${gId}"`);
    }
    for (const mId of beat.matchupIds ?? []) {
      if (!matchupIds.has(mId)) errors.push(`Beat ${beat.id}: unknown matchupId "${mId}"`);
    }
    for (const cond of beat.conditions) {
      checkPolyTarget(`Beat ${beat.id} condition ${cond.id}`, cond.targetKind, cond.targetId);
    }
    for (const eff of beat.effects) {
      checkPolyTarget(`Beat ${beat.id} effect ${eff.id}`, eff.targetKind, eff.targetId);
    }
    for (const ch of beat.choices) {
      if (ch.requiredPowerId && !idSets.power.has(ch.requiredPowerId)) {
        errors.push(`Choice ${ch.id}: unknown requiredPowerId "${ch.requiredPowerId}"`);
      }
      if (ch.requiredItemId && !idSets.item.has(ch.requiredItemId)) {
        errors.push(`Choice ${ch.id}: unknown requiredItemId "${ch.requiredItemId}"`);
      }
      for (const eff of ch.effects) {
        checkPolyTarget(`Choice ${ch.id} effect ${eff.id}`, eff.targetKind, eff.targetId);
      }
    }
  }

  for (const gate of story.routeGates) {
    if (!idSets.sea_route.has(gate.routeId)) {
      errors.push(`RouteGate ${gate.id}: unknown routeId "${gate.routeId}"`);
    }
    if (gate.requiredClueId && !idSets.poneglyph_clue.has(gate.requiredClueId)) {
      errors.push(`RouteGate ${gate.id}: unknown requiredClueId "${gate.requiredClueId}"`);
    }
    if (gate.requiredArcId && !pureArcIds.has(gate.requiredArcId)) {
      errors.push(`RouteGate ${gate.id}: unknown requiredArcId "${gate.requiredArcId}"`);
    }
  }

  for (const clue of story.poneglyphClues) {
    if (!idSets.island.has(clue.islandId)) errors.push(`Clue ${clue.id}: unknown islandId "${clue.islandId}"`);
    if (!pureArcIds.has(clue.arcId)) errors.push(`Clue ${clue.id}: unknown arcId "${clue.arcId}"`);
    if (clue.unlocksRouteId && !idSets.sea_route.has(clue.unlocksRouteId)) {
      errors.push(`Clue ${clue.id}: unknown unlocksRouteId "${clue.unlocksRouteId}"`);
    }
  }

  for (const out of story.arcOutcomes) {
    if (!pureArcIds.has(out.arcId)) errors.push(`Outcome ${out.id}: unknown arcId "${out.arcId}"`);
    if (!idSets.island.has(out.islandId)) errors.push(`Outcome ${out.id}: unknown islandId "${out.islandId}"`);
    if (!idSets.character.has(out.bountyCharacterId)) {
      errors.push(`Outcome ${out.id}: unknown bountyCharacterId "${out.bountyCharacterId}"`);
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    summary: {
      sagas: story.sagas.length,
      arcs: story.arcs.length,
      phases: story.phases.length,
      beats: story.beats.length,
      clues: story.poneglyphClues.length,
      routes: story.seaRoutes.length,
      wounds: story.wounds.length,
    },
  };
}

/**
 * Creates a clean runtime StorySaveState from static seed content.
 * Keeps Save Layer completely decoupled from static StoryDatabase.
 */
export function createInitialStorySaveState(db: GameDatabase): StorySaveState {
  const story = db.story;
  const activeSagaId = story?.sagas[0]?.id ?? 'saga-suncrest-horizon';
  const sortedArcs = [...(story?.arcs ?? [])].sort((a, b) => a.order - b.order);
  const firstArc = sortedArcs[0];
  const activeArcId = firstArc?.id ?? 'arc-windward-tide';

  const beatStates: StorySaveState['beatStates'] = {};
  for (const beat of story?.beats ?? []) {
    const isInitial = beat.conditions.length === 0;
    beatStates[beat.id] = {
      status: isInitial ? 'available' : 'locked',
    };
  }

  const questlineStates: StorySaveState['questlineStates'] = {};
  for (const ql of story?.questlines ?? []) {
    questlineStates[ql.id] = ql.arcId === activeArcId ? 'active' : 'locked';
  }

  const islandStoryStates: StorySaveState['islandStoryStates'] = {};
  for (const arc of sortedArcs) {
    const firstPhase = story?.phases
      .filter((p) => p.arcId === arc.id)
      .sort((a, b) => a.order - b.order)[0];
    islandStoryStates[arc.primaryIslandId] = {
      arcId: arc.id,
      currentPhaseId: firstPhase?.id ?? '',
      status: arc.id === activeArcId ? 'active' : 'locked',
    };
  }

  const relationships: Record<string, SaveRelationshipState> = {};
  for (const member of db.crew) {
    relationships[member.id] = {
      characterId: member.id,
      trust: member.recruited ? 85 : 22,
      respect: member.recruited ? 85 : 20,
      loyalty: member.loyalty,
      rivalry: 5,
      fear: 0,
    };
  }

  const recruitmentStates: StorySaveState['recruitmentStates'] = {};
  for (const member of db.crew) {
    recruitmentStates[member.id] = {
      characterId: member.id,
      joinState: member.recruited ? 'official' : 'met',
      woundResolved: member.recruited,
      dreamAligned: member.recruited,
      captainChoiceMade: member.recruited,
    };
  }

  const rivalryStates: StorySaveState['rivalryStates'] = {};
  for (const rival of story?.rivalCrews ?? []) {
    rivalryStates[rival.id] = {
      rivalCrewId: rival.id,
      rivalryScore: 25,
      wins: 0,
      losses: 0,
      status: 'unmet',
    };
  }

  const unlockedRoutes = (story?.seaRoutes ?? [])
    .filter((r) => r.defaultUnlocked)
    .map((r) => r.id);

  return {
    activeSagaId,
    activeArcId,
    beatStates,
    questlineStates,
    islandStoryStates,
    relationships,
    recruitmentStates,
    rivalryStates,
    arcOutcomes: {},
    worldFlags: {},
    discoveredClues: [],
    decipheredClues: [],
    unlockedRoutes,
    eventLog: [
      {
        id: nextLogId(),
        timestamp: new Date().toISOString(),
        kind: 'beat',
        title: 'Saga I Begins: The Suncrest Horizon',
        detail: 'Dropped anchor at Windward Cay. Open the Campaign Log or active beat tracker to start Arc I.',
        arcId: activeArcId,
      },
    ],
  };
}

export function evaluateCondition(cond: BeatCondition, ctx: StoryConditionContext): boolean {
  const { story, db, bounty, unlockedIslands, clearedEncounters } = ctx;
  switch (cond.kind) {
    case 'beat_done':
      return story.beatStates[cond.targetId]?.status === 'completed';
    case 'flag_set':
      return Boolean(story.worldFlags[cond.targetId]);
    case 'crew_recruited':
      return db.crew.some((c) => c.id === cond.targetId && c.recruited);
    case 'encounter_cleared':
      return clearedEncounters.includes(cond.targetId);
    case 'island_visited':
      return unlockedIslands.includes(cond.targetId);
    case 'bounty_min':
      return bounty >= (cond.minValue ?? 0);
    case 'clue_deciphered':
      return story.decipheredClues.includes(cond.targetId);
    case 'wound_resolved':
      return Boolean(story.recruitmentStates[cond.targetId]?.woundResolved);
    case 'relationship_min': {
      const rel = story.relationships[cond.targetId];
      return Boolean(rel && rel.trust >= (cond.minValue ?? 40));
    }
    case 'arc_outcome':
      return Object.values(story.arcOutcomes).includes(cond.targetId);
    default:
      return false;
  }
}

export function isBeatUnlocked(beat: StoryBeatData, ctx: StoryConditionContext): boolean {
  return beat.conditions.every((cond) => evaluateCondition(cond, ctx));
}

export function isChoiceAvailable(
  choice: StoryChoiceData,
  db: GameDatabase,
  inventory: Record<string, number>,
): { available: boolean; reason?: string } {
  const recruited = db.crew.filter((c) => c.recruited);
  if (choice.requiredCrewRole && !recruited.some((c) => c.role === choice.requiredCrewRole)) {
    return { available: false, reason: `Requires ${choice.requiredCrewRole} in crew` };
  }
  if (choice.requiredPowerId && !recruited.some((c) => c.skills.includes(choice.requiredPowerId!))) {
    const pwr = db.powers.find((p) => p.id === choice.requiredPowerId);
    return { available: false, reason: `Requires power: ${pwr?.name ?? choice.requiredPowerId}` };
  }
  if (choice.requiredItemId && (inventory[choice.requiredItemId] ?? 0) <= 0) {
    const it = db.items.find((i) => i.id === choice.requiredItemId);
    return { available: false, reason: `Requires item: ${it?.name ?? choice.requiredItemId}` };
  }
  return { available: true };
}

/**
 * Recomputes beat availability and active arc state after any world/story mutation.
 */
export function syncStoryAvailability(ctx: StoryConditionContext): StorySaveState {
  const storyDef = ctx.db.story;
  if (!storyDef) return ctx.story;

  const nextBeatStates = { ...ctx.story.beatStates };
  for (const beat of storyDef.beats) {
    const cur = nextBeatStates[beat.id] ?? { status: 'locked' };
    if (cur.status === 'completed') continue;
    nextBeatStates[beat.id] = {
      ...cur,
      status: isBeatUnlocked(beat, { ...ctx, story: { ...ctx.story, beatStates: nextBeatStates } })
        ? 'available'
        : 'locked',
    };
  }

  // Promote activeArcId if current arc is departed and the next arc has an available beat
  const sortedArcs = [...storyDef.arcs].sort((a, b) => a.order - b.order);
  const nextIslandStates = { ...ctx.story.islandStoryStates };
  let nextActiveArcId = ctx.story.activeArcId;

  for (const arc of sortedArcs) {
    const arcBeats = storyDef.beats.filter((b) => b.arcId === arc.id);
    const hasAvail = arcBeats.some((b) => nextBeatStates[b.id]?.status === 'available');
    const st = nextIslandStates[arc.primaryIslandId];
    if (st && st.status === 'locked' && hasAvail) {
      nextIslandStates[arc.primaryIslandId] = { ...st, status: 'active' };
    }
  }

  const currentArcDef = storyDef.arcs.find((a) => a.id === nextActiveArcId);
  const currentIslandState = currentArcDef ? nextIslandStates[currentArcDef.primaryIslandId] : undefined;
  if (currentIslandState?.status === 'departed') {
    const nextArc = sortedArcs.find((a) => {
      const st = nextIslandStates[a.primaryIslandId];
      return st && st.status !== 'departed';
    });
    if (nextArc) {
      nextActiveArcId = nextArc.id;
    }
  }

  return {
    ...ctx.story,
    activeArcId: nextActiveArcId,
    beatStates: nextBeatStates,
    islandStoryStates: nextIslandStates,
  };
}

export function getActiveStoryBeat(db: GameDatabase, story: StorySaveState): StoryBeatData | null {
  const storyDef = db.story;
  if (!storyDef) return null;

  const activeArcBeats = storyDef.beats
    .filter((b) => b.arcId === story.activeArcId)
    .sort((a, b) => a.order - b.order);

  const availInArc = activeArcBeats.find((b) => story.beatStates[b.id]?.status === 'available');
  if (availInArc) return availInArc;

  const anyAvail = [...storyDef.beats]
    .sort((a, b) => a.order - b.order)
    .find((b) => story.beatStates[b.id]?.status === 'available');
  return anyAvail ?? null;
}

/**
 * Pure transition: completes a Story Beat, applies beat + choice effects,
 * advances Oda arc phases, and enforces Departure completion rules.
 */
export function advanceStoryBeat(params: {
  db: GameDatabase;
  story: StorySaveState;
  beatId: string;
  choiceId?: string;
  bounty: number;
  unlockedIslands: string[];
  clearedEncounters: string[];
  inventory: Record<string, number>;
}): StoryAdvanceResult {
  const { db, story, beatId, choiceId, bounty, unlockedIslands, clearedEncounters, inventory } = params;
  const storyDef = db.story;
  const beat = storyDef?.beats.find((b) => b.id === beatId);
  if (!storyDef || !beat) {
    return {
      ok: false,
      reason: 'Story beat not found.',
      story,
      goldDelta: 0,
      bountyDelta: 0,
      islandControlChanges: [],
      factionRepDeltas: [],
      unlockIslands: [],
      unlockedRoutes: [],
      toastText: 'Story beat not found.',
    };
  }

  const curStatus = story.beatStates[beatId]?.status ?? 'locked';
  if (curStatus === 'completed') {
    return {
      ok: false,
      reason: 'Beat already completed.',
      story,
      goldDelta: 0,
      bountyDelta: 0,
      islandControlChanges: [],
      factionRepDeltas: [],
      unlockIslands: [],
      unlockedRoutes: [],
      toastText: `${beat.title} is already completed.`,
    };
  }

  const ctx: StoryConditionContext = { db, story, bounty, unlockedIslands, clearedEncounters };
  if (curStatus !== 'available' && !isBeatUnlocked(beat, ctx)) {
    return {
      ok: false,
      reason: 'Beat prerequisites are not met yet.',
      story,
      goldDelta: 0,
      bountyDelta: 0,
      islandControlChanges: [],
      factionRepDeltas: [],
      unlockIslands: [],
      unlockedRoutes: [],
      toastText: 'Complete earlier arc beats first.',
    };
  }

  let selectedChoice: StoryChoiceData | undefined;
  if (beat.choices.length > 0) {
    selectedChoice = choiceId
      ? beat.choices.find((c) => c.id === choiceId)
      : beat.choices[0];
    if (!selectedChoice) {
      return {
        ok: false,
        reason: 'Invalid story choice.',
        story,
        goldDelta: 0,
        bountyDelta: 0,
        islandControlChanges: [],
        factionRepDeltas: [],
        unlockIslands: [],
        unlockedRoutes: [],
        toastText: 'Invalid story choice.',
      };
    }
    const avail = isChoiceAvailable(selectedChoice, db, inventory);
    if (!avail.available) {
      return {
        ok: false,
        reason: avail.reason,
        story,
        goldDelta: 0,
        bountyDelta: 0,
        islandControlChanges: [],
        factionRepDeltas: [],
        unlockIslands: [],
        unlockedRoutes: [],
        toastText: avail.reason ?? 'Choice locked.',
      };
    }
  }

  // Deep clone mutable save collections
  let nextStory: StorySaveState = {
    ...story,
    beatStates: {
      ...story.beatStates,
      [beatId]: {
        status: 'completed',
        chosenChoiceId: selectedChoice?.id,
        completedAt: new Date().toISOString(),
      },
    },
    questlineStates: { ...story.questlineStates },
    islandStoryStates: { ...story.islandStoryStates },
    relationships: { ...story.relationships },
    recruitmentStates: { ...story.recruitmentStates },
    rivalryStates: { ...story.rivalryStates },
    arcOutcomes: { ...story.arcOutcomes },
    worldFlags: { ...story.worldFlags },
    discoveredClues: [...story.discoveredClues],
    decipheredClues: [...story.decipheredClues],
    unlockedRoutes: [...story.unlockedRoutes],
    eventLog: [...story.eventLog],
  };

  let goldDelta = 0;
  let bountyDelta = 0;
  const islandControlChanges: StoryAdvanceResult['islandControlChanges'] = [];
  const factionRepDeltas: StoryAdvanceResult['factionRepDeltas'] = [];
  const unlockIslands: string[] = [];
  const unlockedRoutes: string[] = [];

  const allEffects: BeatEffect[] = [...beat.effects, ...(selectedChoice?.effects ?? [])];
  for (const eff of allEffects) {
    switch (eff.kind) {
      case 'set_flag':
      case 'payoff_foreshadow':
        nextStory.worldFlags[eff.targetId] = true;
        break;
      case 'relationship_delta': {
        const cur = nextStory.relationships[eff.targetId] ?? {
          characterId: eff.targetId,
          trust: 20,
          respect: 20,
          loyalty: 50,
          rivalry: 5,
          fear: 0,
        };
        const axis = eff.axis ?? 'trust';
        nextStory.relationships[eff.targetId] = {
          ...cur,
          [axis]: clampStat(cur[axis] + (eff.value ?? 5)),
        };
        break;
      }
      case 'reputation_delta':
        factionRepDeltas.push({ factionId: eff.targetId, delta: eff.value ?? 10 });
        break;
      case 'bounty_delta':
        bountyDelta += eff.value ?? 0;
        break;
      case 'gold_delta':
        goldDelta += eff.value ?? 0;
        break;
      case 'unlock_route':
        if (!nextStory.unlockedRoutes.includes(eff.targetId)) {
          nextStory.unlockedRoutes.push(eff.targetId);
          unlockedRoutes.push(eff.targetId);
        }
        break;
      case 'unlock_island':
        if (!unlockIslands.includes(eff.targetId)) {
          unlockIslands.push(eff.targetId);
        }
        break;
      case 'island_control':
        if (eff.stringValue) {
          islandControlChanges.push({
            islandId: eff.targetId,
            control: eff.stringValue as IslandControlState,
            reason: selectedChoice?.label ?? beat.title,
          });
        }
        break;
      case 'start_questline':
        nextStory.questlineStates[eff.targetId] = 'active';
        break;
      case 'arc_outcome': {
        const outcome: ArcOutcomeData | undefined = storyDef.arcOutcomes.find((o) => o.id === eff.targetId);
        if (outcome) {
          nextStory.arcOutcomes[outcome.arcId] = outcome.id;
        }
        break;
      }
      case 'resolve_wound': {
        const curRec = nextStory.recruitmentStates[eff.targetId] ?? {
          characterId: eff.targetId,
          joinState: 'met',
          woundResolved: false,
          dreamAligned: false,
          captainChoiceMade: false,
        };
        nextStory.recruitmentStates[eff.targetId] = {
          ...curRec,
          woundResolved: true,
        };
        nextStory.eventLog = appendLog(nextStory, {
          kind: 'wound',
          title: `Wound Resolved: ${db.crew.find((c) => c.id === eff.targetId)?.name ?? eff.targetId}`,
          detail: eff.label,
          arcId: beat.arcId,
        });
        break;
      }
      case 'align_dream': {
        const curRec = nextStory.recruitmentStates[eff.targetId] ?? {
          characterId: eff.targetId,
          joinState: 'met',
          woundResolved: false,
          dreamAligned: false,
          captainChoiceMade: false,
        };
        nextStory.recruitmentStates[eff.targetId] = {
          ...curRec,
          dreamAligned: true,
        };
        break;
      }
      case 'grant_clue':
        if (!nextStory.discoveredClues.includes(eff.targetId)) {
          nextStory.discoveredClues.push(eff.targetId);
          const clue = storyDef.poneglyphClues.find((c) => c.id === eff.targetId);
          nextStory.eventLog = appendLog(nextStory, {
            kind: 'poneglyph',
            title: `Poneglyph Clue Found: ${clue?.title ?? eff.targetId}`,
            detail: clue?.inscription ?? eff.label,
            arcId: beat.arcId,
          });
        }
        break;
      case 'rivalry_delta': {
        const curRival = nextStory.rivalryStates[eff.targetId];
        if (curRival) {
          const nextScore = clampStat(curRival.rivalryScore + (eff.value ?? 10));
          nextStory.rivalryStates[eff.targetId] = {
            ...curRival,
            rivalryScore: nextScore,
            status: nextScore >= 60 ? 'bitter_rivals' : 'skirmished',
          };
        }
        break;
      }
      default:
        break;
    }
  }

  // Update Island Story Phase & enforce Oda Departure Rule
  const arc = storyDef.arcs.find((a) => a.id === beat.arcId);
  if (arc) {
    const curIslandState = nextStory.islandStoryStates[arc.primaryIslandId] ?? {
      arcId: arc.id,
      currentPhaseId: beat.phaseId,
      status: 'active' as const,
    };
    let nextStatus = curIslandState.status === 'locked' ? 'active' : curIslandState.status;
    if (beat.phaseKind === 'resolution' && nextStatus !== 'departed') {
      nextStatus = 'resolved';
    }
    // Oda Rule: An island arc only marks 'departed' (complete) when its Departure beat completes
    if (beat.phaseKind === 'departure') {
      nextStatus = 'departed';
      for (const ql of storyDef.questlines.filter((q) => q.arcId === arc.id)) {
        nextStory.questlineStates[ql.id] = 'completed';
      }
    }
    nextStory.islandStoryStates[arc.primaryIslandId] = {
      ...curIslandState,
      currentPhaseId: beat.phaseId,
      status: nextStatus,
      outcomeId: nextStory.arcOutcomes[arc.id] ?? curIslandState.outcomeId,
    };
  }

  // Log the completed beat & choice
  nextStory.eventLog = appendLog(nextStory, {
    kind: selectedChoice ? 'choice' : 'beat',
    title: `${ODA_PHASE_LABELS[beat.phaseKind]}: ${beat.title}`,
    detail: selectedChoice ? `${selectedChoice.label} — ${selectedChoice.consequenceSummary}` : beat.narrative.slice(0, 120),
    arcId: beat.arcId,
  });

  // Sync next available beats & active arc progression
  const nextUnlockedIslands = Array.from(new Set([...unlockedIslands, ...unlockIslands]));
  nextStory = syncStoryAvailability({
    db,
    story: nextStory,
    bounty: bounty + bountyDelta,
    unlockedIslands: nextUnlockedIslands,
    clearedEncounters,
  });

  return {
    ok: true,
    story: nextStory,
    goldDelta,
    bountyDelta,
    islandControlChanges,
    factionRepDeltas,
    unlockIslands,
    unlockedRoutes,
    toastText: selectedChoice
      ? `Story Beat Complete: ${beat.title} (${selectedChoice.label})`
      : `Story Beat Complete: ${beat.title}`,
  };
}

/**
 * Atomic Combat Write-Back (Cross-Check Fix):
 * Writes combat win/loss cleanly into save_beat_states, save_rivalry_states, and story_event_log.
 * Supports Oda First-Loss setback progression on defeat!
 */
export function handleCombatStoryWriteback(params: {
  db: GameDatabase;
  story: StorySaveState;
  encounterId: string;
  outcome: 'won' | 'lost';
  bounty: number;
  unlockedIslands: string[];
  clearedEncounters: string[];
  inventory: Record<string, number>;
}): StoryAdvanceResult {
  const { db, story, encounterId, outcome, bounty, unlockedIslands, clearedEncounters, inventory } = params;
  const storyDef = db.story;
  if (!storyDef) {
    return {
      ok: false,
      story,
      goldDelta: 0,
      bountyDelta: 0,
      islandControlChanges: [],
      factionRepDeltas: [],
      unlockIslands: [],
      unlockedRoutes: [],
      toastText: '',
    };
  }

  let nextStory: StorySaveState = {
    ...story,
    rivalryStates: { ...story.rivalryStates },
    worldFlags: { ...story.worldFlags },
    eventLog: [...story.eventLog],
  };

  // 1. Update persistent Rival Crew rivalry memory if encounter belongs to a rival crew
  for (const rival of storyDef.rivalCrews) {
    if (rival.encounterIds.includes(encounterId)) {
      const cur = nextStory.rivalryStates[rival.id] ?? {
        rivalCrewId: rival.id,
        rivalryScore: 25,
        wins: 0,
        losses: 0,
        status: 'unmet' as const,
      };
      const wins = cur.wins + (outcome === 'won' ? 1 : 0);
      const losses = cur.losses + (outcome === 'lost' ? 1 : 0);
      const score = clampStat(cur.rivalryScore + (outcome === 'won' ? 18 : 25));
      nextStory.rivalryStates[rival.id] = {
        ...cur,
        wins,
        losses,
        rivalryScore: score,
        status: score >= 60 ? 'bitter_rivals' : 'skirmished',
      };
      nextStory.eventLog = appendLog(nextStory, {
        kind: 'combat',
        title: `Rival Clash: ${rival.name} (${outcome === 'won' ? 'Victory' : 'Setback'})`,
        detail: `${rival.captainName} remembers this battle (${wins}W - ${losses}L · Rivalry ${score}/100).`,
      });
    }
  }

  const encounter = db.encounters.find((e) => e.id === encounterId);

  // 2. If victory, automatically advance any available Story Beat bound to this encounterId
  if (outcome === 'won') {
    const matchingBeat = storyDef.beats.find(
      (b) => b.encounterId === encounterId && nextStory.beatStates[b.id]?.status === 'available',
    );
    if (matchingBeat) {
      return advanceStoryBeat({
        db,
        story: nextStory,
        beatId: matchingBeat.id,
        bounty,
        unlockedIslands,
        clearedEncounters: clearedEncounters.includes(encounterId)
          ? clearedEncounters
          : [...clearedEncounters, encounterId],
        inventory,
      });
    }
    nextStory.eventLog = appendLog(nextStory, {
      kind: 'combat',
      title: `Combat Victory: ${encounter?.name ?? encounterId}`,
      detail: 'Encounter cleared and logged in campaign history.',
    });
    return {
      ok: true,
      story: nextStory,
      goldDelta: 0,
      bountyDelta: 0,
      islandControlChanges: [],
      factionRepDeltas: [],
      unlockIslands: [],
      unlockedRoutes: [],
      toastText: '',
    };
  }

  // 3. If defeat, check if an Oda First-Loss setback beat is available on this island -> turn loss into story fuel!
  const firstLossBeat = storyDef.beats.find(
    (b) =>
      b.allowFirstLossAdvance &&
      nextStory.beatStates[b.id]?.status === 'available' &&
      (!encounter || b.locationIslandId === encounter.islandId),
  );
  if (firstLossBeat) {
    if (firstLossBeat.firstLossFlagId) {
      nextStory.worldFlags[firstLossBeat.firstLossFlagId] = true;
    }
    const res = advanceStoryBeat({
      db,
      story: nextStory,
      beatId: firstLossBeat.id,
      bounty,
      unlockedIslands,
      clearedEncounters,
      inventory,
    });
    return {
      ...res,
      toastText: `First-Loss Setback: ${firstLossBeat.firstLossClueNote ?? 'Enemy weakness uncovered!'}`,
    };
  }

  nextStory.eventLog = appendLog(nextStory, {
    kind: 'combat',
    title: `Tactical Setback: ${encounter?.name ?? encounterId}`,
    detail: 'Crew regrouped at Windward Cay to plan their counterattack.',
  });
  return {
    ok: true,
    story: nextStory,
    goldDelta: 0,
    bountyDelta: 0,
    islandControlChanges: [],
    factionRepDeltas: [],
    unlockIslands: [],
    unlockedRoutes: [],
    toastText: '',
  };
}

/**
 * Save-scoped v_recruitment_readiness view (Merge Fix #10):
 * Evaluates Wound Resolved + Trust + Respect thresholds per character.
 */
export function computeRecruitmentReadiness(
  characterId: string,
  db: GameDatabase,
  story: StorySaveState,
): RecruitmentReadinessView {
  const recArc = db.story?.recruitmentArcs.find((r) => r.characterId === characterId);
  const member = db.crew.find((c) => c.id === characterId);
  const rel = story.relationships[characterId] ?? {
    characterId,
    trust: member?.recruited ? 85 : 22,
    respect: member?.recruited ? 85 : 20,
    loyalty: member?.loyalty ?? 50,
    rivalry: 5,
    fear: 0,
  };
  const recState = story.recruitmentStates[characterId] ?? {
    characterId,
    joinState: member?.recruited ? 'official' : 'met',
    woundResolved: Boolean(member?.recruited),
    dreamAligned: Boolean(member?.recruited),
    captainChoiceMade: Boolean(member?.recruited),
  };

  const requiredTrust = recArc?.requiredTrust ?? 35;
  const requiredRespect = recArc?.requiredRespect ?? 35;

  const missingReasons: string[] = [];
  if (!recState.woundResolved && recArc) {
    missingReasons.push('Resolve Character Wound');
  }
  if (rel.trust < requiredTrust) {
    missingReasons.push(`Trust ${rel.trust}/${requiredTrust}`);
  }
  if (rel.respect < requiredRespect) {
    missingReasons.push(`Respect ${rel.respect}/${requiredRespect}`);
  }

  let readiness: RecruitmentReadinessView['readiness'] = 'not_ready';
  if (member?.recruited || (missingReasons.length === 0)) {
    readiness = 'ready';
  } else if (recState.woundResolved || rel.trust >= requiredTrust - 15 || rel.respect >= requiredRespect - 15) {
    readiness = 'close';
  }

  return {
    characterId,
    readiness,
    joinState: member?.recruited ? 'official' : recState.joinState,
    woundResolved: recState.woundResolved,
    dreamAligned: recState.dreamAligned,
    trust: rel.trust,
    respect: rel.respect,
    loyalty: rel.loyalty,
    requiredTrust,
    requiredRespect,
    missingReasons,
  };
}

/**
 * Evaluates whether a Sea Route is traversable, checking Route Gates
 * (Arc Departure, Deciphered Poneglyph Clue, World Flags, and Crew Roles).
 */
export function evaluateRouteGate(
  routeId: string,
  db: GameDatabase,
  story: StorySaveState,
): RouteGateEvaluation {
  const storyDef = db.story;
  if (!storyDef) return { routeId, canTraverse: true, reasons: [] };

  const route = storyDef.seaRoutes.find((r) => r.id === routeId);
  const gate = storyDef.routeGates.find((g) => g.routeId === routeId);
  if (!route) return { routeId, canTraverse: false, reasons: ['Unknown sea route'] };

  if (route.defaultUnlocked || story.unlockedRoutes.includes(routeId)) {
    return { routeId, canTraverse: true, reasons: [], gate };
  }

  const reasons: string[] = [];
  if (gate) {
    if (gate.requiredArcId) {
      const arc = storyDef.arcs.find((a) => a.id === gate.requiredArcId);
      const st = arc ? story.islandStoryStates[arc.primaryIslandId] : undefined;
      if (st?.status !== 'departed') {
        reasons.push(`Complete ${arc?.title ?? gate.requiredArcId} (through Departure)`);
      }
    }
    if (gate.requiredClueId && !story.decipheredClues.includes(gate.requiredClueId)) {
      const clue = storyDef.poneglyphClues.find((c) => c.id === gate.requiredClueId);
      reasons.push(`Decipher Poneglyph: ${clue?.title ?? gate.requiredClueId}`);
    }
    if (gate.requiredFlagId && !story.worldFlags[gate.requiredFlagId]) {
      reasons.push(`Requires story progress (${gate.label})`);
    }
    if (gate.requiredCrewRole && !db.crew.some((c) => c.recruited && c.role === gate.requiredCrewRole)) {
      reasons.push(`Requires recruited ${gate.requiredCrewRole}`);
    }
  } else {
    reasons.push('Chart this sea lane through Campaign progression or sailing');
  }

  return {
    routeId,
    canTraverse: reasons.length === 0,
    reasons,
    gate,
  };
}

/**
 * Deciphers a discovered Poneglyph Clue if the crew has the required role OR power,
 * unlocking gated Sea Routes (like the Hidden Tide-Cipher Channel to Bastion Shoal).
 */
export function decipherPoneglyphClue(params: {
  clueId: string;
  db: GameDatabase;
  story: StorySaveState;
  bounty: number;
  unlockedIslands: string[];
  clearedEncounters: string[];
}): DecipherClueResult {
  const { clueId, db, story, bounty, unlockedIslands, clearedEncounters } = params;
  const storyDef = db.story;
  const clue = storyDef?.poneglyphClues.find((c) => c.id === clueId);
  if (!storyDef || !clue) {
    return { ok: false, reason: 'Poneglyph clue not found.', story, toastText: 'Poneglyph clue not found.' };
  }
  if (!story.discoveredClues.includes(clueId)) {
    return {
      ok: false,
      reason: 'Discover this Poneglyph clue in the campaign first.',
      story,
      toastText: 'You have not discovered this Poneglyph clue yet.',
    };
  }
  if (story.decipheredClues.includes(clueId)) {
    return {
      ok: true,
      story,
      unlockedRouteId: clue.unlocksRouteId,
      toastText: `${clue.title} is already deciphered.`,
    };
  }

  const recruited = db.crew.filter((c) => c.recruited);
  const hasRole = !clue.requiredCrewRole || recruited.some((c) => c.role === clue.requiredCrewRole);
  const hasPower = Boolean(clue.requiredPowerId && recruited.some((c) => c.skills.includes(clue.requiredPowerId!)));

  // Pass if crew meets role requirement OR has the alternative foresight power
  const passesReaderCheck = hasRole || hasPower;
  if (!passesReaderCheck) {
    const pwrName = clue.requiredPowerId
      ? db.powers.find((p) => p.id === clue.requiredPowerId)?.name
      : undefined;
    const reqText = pwrName
      ? `Recruit a ${clue.requiredCrewRole} (e.g. Mira Solis) or a crewmate with ${pwrName}`
      : `Recruit a ${clue.requiredCrewRole}`;
    return {
      ok: false,
      reason: reqText,
      story,
      toastText: `Cannot decipher ${clue.title}: ${reqText}.`,
    };
  }

  const nextUnlockedRoutes = [...story.unlockedRoutes];
  let unlockedIslandId: string | undefined;
  if (clue.unlocksRouteId && !nextUnlockedRoutes.includes(clue.unlocksRouteId)) {
    nextUnlockedRoutes.push(clue.unlocksRouteId);
    const route = storyDef.seaRoutes.find((r) => r.id === clue.unlocksRouteId);
    if (route) unlockedIslandId = route.toIslandId;
  }

  let nextStory: StorySaveState = {
    ...story,
    decipheredClues: [...story.decipheredClues, clueId],
    unlockedRoutes: nextUnlockedRoutes,
    eventLog: appendLog(story, {
      kind: 'poneglyph',
      title: `Deciphered: ${clue.title}`,
      detail: clue.decipheredMeaning,
      arcId: clue.arcId,
    }),
  };

  nextStory = syncStoryAvailability({
    db,
    story: nextStory,
    bounty,
    unlockedIslands: unlockedIslandId && !unlockedIslands.includes(unlockedIslandId)
      ? [...unlockedIslands, unlockedIslandId]
      : unlockedIslands,
    clearedEncounters,
  });

  return {
    ok: true,
    story: nextStory,
    unlockedRouteId: clue.unlocksRouteId,
    unlockedIslandId,
    toastText: clue.unlocksRouteId
      ? `Deciphered ${clue.title}! Hidden Sea Route unlocked!`
      : `Deciphered ${clue.title}!`,
  };
}

/**
 * Returns active Offscreen World Events triggered by completed arcs or world flags.
 */
export function getUnlockedOffscreenEvents(db: GameDatabase, story: StorySaveState) {
  const storyDef = db.story;
  if (!storyDef) return [];
  return storyDef.offscreenEvents.filter((ev) => {
    if (ev.triggerFlagId && story.worldFlags[ev.triggerFlagId]) return true;
    if (ev.triggerAfterArcId) {
      const arc = storyDef.arcs.find((a) => a.id === ev.triggerAfterArcId);
      const st = arc ? story.islandStoryStates[arc.primaryIslandId] : undefined;
      return st?.status === 'departed';
    }
    return false;
  });
}

/**
 * Returns Foreshadow Threads with live 'open' | 'paid' status.
 */
export function getForeshadowStatuses(db: GameDatabase, story: StorySaveState) {
  const storyDef = db.story;
  if (!storyDef) return [];
  return storyDef.foreshadowThreads.map((t) => ({
    ...t,
    status: story.worldFlags[t.payoffFlagId] ? ('paid' as const) : ('open' as const),
  }));
}
