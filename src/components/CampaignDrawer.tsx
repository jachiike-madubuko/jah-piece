import React, { useState } from 'react';
import {
  Anchor,
  BookOpen,
  CheckCircle2,
  Compass,
  Heart,
  KeyRound,
  Lock,
  Newspaper,
  Play,
  ScrollText,
  Skull,
  Sparkles,
  Swords,
  X,
} from 'lucide-react';
import { useGameStore } from '../game/store';
import { simWorld } from '../game/simState';
import {
  ODA_PHASE_LABELS,
  computeRecruitmentReadiness,
  evaluateRouteGate,
  getForeshadowStatuses,
  getUnlockedOffscreenEvents,
} from '../game/storyEngine';
import { getBeatWorldAnchor, getCardinalDirection } from '../game/variations';

type CampaignTab = 'arcs' | 'bonds' | 'world' | 'poneglyphs';

export function CampaignDrawer({ embeddedTab }: { embeddedTab?: CampaignTab } = {}) {
  const phase = useGameStore((s) => s.phase);
  const activePanel = useGameStore((s) => s.activePanel);
  const setActivePanel = useGameStore((s) => s.setActivePanel);

  const db = useGameStore((s) => s.db);
  const story = useGameStore((s) => s.story);
  const bounty = useGameStore((s) => s.bounty);
  const unlockedIslands = useGameStore((s) => s.unlockedIslands);

  const setActiveCampaignArc = useGameStore((s) => s.setActiveCampaignArc);
  const openStoryBeatModal = useGameStore((s) => s.openStoryBeatModal);
  const decipherPoneglyph = useGameStore((s) => s.decipherPoneglyph);
  const recruitCrewMember = useGameStore((s) => s.recruitCrewMember);
  const fastTravelToIsland = useGameStore((s) => s.fastTravelToIsland);

  const [localTab, setTab] = useState<CampaignTab>('arcs');
  const tab = embeddedTab ?? localTab;

  if (!db.story) return null;
  if (!embeddedTab && (phase !== 'playing' || activePanel !== 'story')) return null;

  const storyDef = db.story;
  const saga = storyDef.sagas.find((s) => s.id === story.activeSagaId) ?? storyDef.sagas[0];
  const sortedArcs = [...storyDef.arcs].sort((a, b) => a.order - b.order);
  const selectedArc = sortedArcs.find((a) => a.id === story.activeArcId) ?? sortedArcs[0];
  const selectedArcPhases = storyDef.phases
    .filter((p) => p.arcId === selectedArc.id)
    .sort((a, b) => a.order - b.order);
  const selectedArcBeats = storyDef.beats
    .filter((b) => b.arcId === selectedArc.id)
    .sort((a, b) => a.order - b.order);
  const selectedIslandState = story.islandStoryStates[selectedArc.primaryIslandId];
  const selectedOutcome = story.arcOutcomes[selectedArc.id]
    ? storyDef.arcOutcomes.find((o) => o.id === story.arcOutcomes[selectedArc.id])
    : undefined;

  const currentPhaseOrder =
    selectedArcPhases.find((p) => p.id === selectedIslandState?.currentPhaseId)?.order ?? 1;

  const offscreenEvents = getUnlockedOffscreenEvents(db, story);
  const foreshadowStatuses = getForeshadowStatuses(db, story);

  const tabs: Array<{ id: CampaignTab; label: string; icon: React.ReactNode }> = [
    { id: 'arcs', label: 'Arc & Phases', icon: <BookOpen className="w-3.5 h-3.5" /> },
    { id: 'bonds', label: 'Bonds & Wounds', icon: <Heart className="w-3.5 h-3.5" /> },
    { id: 'world', label: 'Rivals & World', icon: <Newspaper className="w-3.5 h-3.5" /> },
    { id: 'poneglyphs', label: 'Poneglyphs & Routes', icon: <KeyRound className="w-3.5 h-3.5" /> },
  ];

  const contentBody = (
        <div className={embeddedTab ? 'space-y-4 text-xs sm:text-sm' : 'p-4 overflow-y-auto nautical-scroll space-y-4 text-xs sm:text-sm'}>
          {/* =================== TAB 1: ARCS & ODA PHASES =================== */}
          {tab === 'arcs' && (
            <>
              {/* 3 Arc Selector Cards */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                {sortedArcs.map((arc) => {
                  const st = story.islandStoryStates[arc.primaryIslandId];
                  const status = st?.status ?? 'locked';
                  const isSelected = arc.id === selectedArc.id;
                  const outId = story.arcOutcomes[arc.id];
                  const outObj = outId ? storyDef.arcOutcomes.find((o) => o.id === outId) : undefined;
                  const statusTone =
                    status === 'departed'
                      ? 'text-[#4fd1c5]'
                      : status === 'resolved'
                        ? 'text-[#f4c96b]'
                        : status === 'active'
                          ? 'text-[#ff9c7d]'
                          : 'text-[#849cb0]';
                  return (
                    <button
                      key={arc.id}
                      type="button"
                      data-testid={`arc-card-${arc.id}`}
                      onClick={() => setActiveCampaignArc(arc.id)}
                      className={`text-left rounded-lg p-3 border transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-[#162d42] border-[#f4c96b]'
                          : 'bg-[#0f1f30] border-[#d4a24c]/25 hover:border-[#d4a24c]/60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-[10px] font-mono-num uppercase tracking-wider">
                        <span className="text-[#d4a24c]">Arc 0{arc.order}</span>
                        <span className={`font-bold ${statusTone}`}>{status}</span>
                      </div>
                      <div className="font-display font-bold text-sm text-[#f7eed9] mt-0.5">{arc.title}</div>
                      <div className="text-[11px] text-[#9ec7d8] mt-0.5">{arc.subtitle}</div>
                      {outObj && (
                        <div className="text-[11px] text-[#4fd1c5] mt-1.5 font-semibold">
                          Outcome: {outObj.title}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Pinned Next Active Beat Waypoint Banner (Physical 3D travel required to trigger) */}
              {(() => {
                const nextAvailBeat = selectedArcBeats.find(
                  (b) => story.beatStates[b.id]?.status === 'available',
                );
                if (!nextAvailBeat) return null;
                const anchor = getBeatWorldAnchor(db, nextAvailBeat);
                const dx = anchor ? anchor.x - simWorld.playerPos.x : 0;
                const dz = anchor ? anchor.z - simWorld.playerPos.z : 0;
                const distM = Math.round(Math.hypot(dx, dz));
                const cardinal = getCardinalDirection(dx, dz);
                const nearAnchor = distM <= 18;
                const targetIsland = db.islands.find((i) => i.id === nextAvailBeat.locationIslandId);
                const targetUnlocked = unlockedIslands.includes(nextAvailBeat.locationIslandId);

                return (
                  <div
                    data-testid="campaign-next-beat-banner"
                    className="rounded-lg bg-[#1a2838] border border-[#f4c96b]/70 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-[10px] font-mono-num uppercase tracking-widest text-[#4fd1c5]">
                        Next Active Beat · {ODA_PHASE_LABELS[nextAvailBeat.phaseKind]} ·{' '}
                        {targetIsland?.name ?? nextAvailBeat.locationIslandId} ({distM}m {cardinal})
                      </div>
                      <div className="font-display font-bold text-sm sm:text-base text-[#f7eed9] mt-0.5">
                        {nextAvailBeat.title}
                      </div>
                      <p className="text-xs text-[#c7d6e3] mt-0.5 line-clamp-1">
                        {nearAnchor
                          ? 'At 3D story beacon — ready to play scene.'
                          : `Walk or sail to the golden story beacon on ${targetIsland?.name ?? 'this island'} to auto-trigger.`}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {nearAnchor ? (
                        <button
                          type="button"
                          data-testid="campaign-play-next-beat-btn"
                          onClick={() => openStoryBeatModal(nextAvailBeat.id)}
                          className="px-4 py-2 rounded-md text-xs font-bold uppercase tracking-wider bg-[#c84236] hover:bg-[#dc5144] text-[#fff6e5] border border-[#f4c96b] flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                        >
                          {nextAvailBeat.encounterId ? (
                            <Swords className="w-3.5 h-3.5" />
                          ) : (
                            <Play className="w-3.5 h-3.5" />
                          )}
                          {nextAvailBeat.encounterId ? 'Open Showdown' : 'Open Scene (Here)'}
                        </button>
                      ) : targetUnlocked ? (
                        <button
                          type="button"
                          data-testid="campaign-travel-next-beat-btn"
                          onClick={() => fastTravelToIsland(nextAvailBeat.locationIslandId)}
                          className="px-4 py-2 rounded-md text-xs font-bold uppercase tracking-wider bg-[#2aa89c] hover:bg-[#35bfb2] text-[#091926] flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                        >
                          <Compass className="w-3.5 h-3.5" /> Fast Travel to Harbor
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setActivePanel('map')}
                          className="px-4 py-2 rounded-md text-xs font-bold uppercase tracking-wider bg-[#1d3f5e] hover:bg-[#27557d] text-[#f5ebd6] border border-[#4fd1c5]/45 flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                        >
                          <Compass className="w-3.5 h-3.5" /> Chart on Map
                        </button>
                      )}
                    </div>
                  </div>
                );
              })()}

              {/* Selected Arc Moral Wound & Villain Ideology */}
              <div className="nautical-card rounded-lg p-3.5 grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <div className="text-[10px] font-mono-num uppercase tracking-widest text-[#f4c96b]">
                    Island Moral Wound
                  </div>
                  <p className="text-xs text-[#e8dfd0] mt-1 leading-relaxed">{selectedArc.moralWound}</p>
                </div>
                <div>
                  <div className="text-[10px] font-mono-num uppercase tracking-widest text-[#f28479]">
                    Antagonist Ideology
                  </div>
                  <p className="text-xs text-[#d6c9c2] mt-1 leading-relaxed">“{selectedArc.villainIdeology}”</p>
                </div>
              </div>

              {/* Oda Arc Phase Rhythm Tracker */}
              <div className="nautical-card rounded-lg p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-display font-bold text-sm text-[#f7eed9]">
                    Oda Arc Phase Progression
                  </div>
                  <div className="text-[11px] font-mono-num text-[#9ec7d8]">
                    {selectedArc.endsOnDeparture ? 'Completes on Departure' : 'Open Arc'} ·{' '}
                    {selectedOutcome ? `Resolved: ${selectedOutcome.title}` : `Status: ${selectedIslandState?.status ?? 'locked'}`}
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  {selectedArcPhases.map((p) => {
                    const reached =
                      selectedIslandState?.status === 'departed' ||
                      (selectedIslandState?.status !== 'locked' && p.order <= currentPhaseOrder);
                    const isCurrent =
                      selectedIslandState?.status !== 'departed' &&
                      selectedIslandState?.status !== 'locked' &&
                      p.id === selectedIslandState?.currentPhaseId;
                    return (
                      <div
                        key={p.id}
                        className={`rounded px-2 py-1.5 border text-[11px] ${
                          isCurrent
                            ? 'bg-[#2a2318] border-[#f4c96b] text-[#fff2d2]'
                            : reached
                              ? 'bg-[#123035] border-[#2aa89c]/45 text-[#aef3eb]'
                              : 'bg-[#0c1926] border-[#253b50] text-[#7c94a8]'
                        }`}
                      >
                        <div className="font-mono-num text-[9.5px] uppercase tracking-wider opacity-85">
                          {String(p.order).padStart(2, '0')} · {ODA_PHASE_LABELS[p.phaseKind]}
                        </div>
                        <div className="font-semibold truncate">{p.title}</div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Playable Story Beats for Selected Arc */}
              <div className="space-y-2">
                <div className="font-display font-bold text-sm text-[#f4c96b]">
                  Arc Story Beats
                </div>
                {selectedArcBeats.map((beat) => {
                  const st = story.beatStates[beat.id]?.status ?? 'locked';
                  const chosen = story.beatStates[beat.id]?.chosenChoiceId
                    ? beat.choices.find((c) => c.id === story.beatStates[beat.id]?.chosenChoiceId)
                    : undefined;
                  return (
                    <div
                      key={beat.id}
                      className={`nautical-card rounded-lg p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border ${
                        st === 'available'
                          ? 'border-[#f4c96b]/70'
                          : st === 'completed'
                            ? 'border-[#2aa89c]/40'
                            : 'border-[#273c50]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-[10px] font-mono-num uppercase tracking-wider text-[#9ec7d8]">
                          {ODA_PHASE_LABELS[beat.phaseKind]} ·{' '}
                          {db.islands.find((i) => i.id === beat.locationIslandId)?.name} ·{' '}
                          <span
                            className={
                              st === 'available'
                                ? 'text-[#f4c96b] font-bold'
                                : st === 'completed'
                                  ? 'text-[#4fd1c5] font-bold'
                                  : 'text-[#7e95a8]'
                            }
                          >
                            {st}
                          </span>
                        </div>
                        <div className="font-display font-bold text-sm text-[#f7eed9] mt-0.5">
                          {beat.title}
                        </div>
                        <p className="text-xs text-[#b4c8d8] mt-0.5 line-clamp-2">{beat.narrative}</p>
                        {chosen && (
                          <div className="text-[11px] text-[#4fd1c5] mt-1">
                            Choice Made: {chosen.label}
                          </div>
                        )}
                        {st === 'locked' && beat.conditions.length > 0 && (
                          <div className="text-[11px] text-[#8fa5b8] mt-1">
                            Requires: {beat.conditions.map((c) => c.label).join(' · ')}
                          </div>
                        )}
                      </div>

                      <div className="shrink-0">
                        {st === 'available' ? (() => {
                          const bAnchor = getBeatWorldAnchor(db, beat);
                          const bDist = bAnchor
                            ? Math.round(Math.hypot(bAnchor.x - simWorld.playerPos.x, bAnchor.z - simWorld.playerPos.z))
                            : 999;
                          const canOpenHere = bDist <= 18;
                          if (canOpenHere) {
                            return (
                              <button
                                type="button"
                                data-testid={`play-beat-${beat.id}`}
                                onClick={() => openStoryBeatModal(beat.id)}
                                className="px-3.5 py-2 rounded-md text-xs font-bold uppercase tracking-wider bg-[#c84236] hover:bg-[#dc5144] text-[#fff6e5] border border-[#f4c96b] flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                              >
                                {beat.encounterId ? <Swords className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                                {beat.encounterId ? 'Open Showdown' : 'Open Scene'}
                              </button>
                            );
                          }
                          return (
                            <button
                              type="button"
                              onClick={() =>
                                unlockedIslands.includes(beat.locationIslandId)
                                  ? fastTravelToIsland(beat.locationIslandId)
                                  : setActivePanel('map')
                              }
                              className="px-3 py-1.5 rounded-md text-xs font-semibold bg-[#18344d] hover:bg-[#234a6e] text-[#9ef7ea] border border-[#4fd1c5]/40 flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                            >
                              <Compass className="w-3.5 h-3.5" /> {bDist}m · Travel
                            </button>
                          );
                        })() : st === 'completed' ? (
                          <button
                            type="button"
                            onClick={() => openStoryBeatModal(beat.id)}
                            className="px-3 py-1.5 rounded-md text-xs font-semibold bg-[#133534] hover:bg-[#194745] text-[#9ef7ea] flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> Review
                          </button>
                        ) : (
                          <span className="px-3 py-1.5 rounded-md text-xs font-semibold bg-[#101e2c] text-[#7890a3] flex items-center gap-1.5 whitespace-nowrap">
                            <Lock className="w-3.5 h-3.5" /> Locked
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {/* =================== TAB 2: BONDS, WOUNDS & RECRUITMENT READINESS =================== */}
          {tab === 'bonds' && (
            <div className="space-y-4">
              <p className="text-xs text-[#b4c8d8]">
                Track every crewmate’s 5-axis relationship standing (Trust, Respect, Loyalty, Rivalry, Fear), Character Wound resolution, Dream Thread, and live Recruitment Readiness.
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {db.crew
                  .filter((c) => c.role !== 'captain')
                  .map((member) => {
                    const readiness = computeRecruitmentReadiness(member.id, db, story);
                    const rel = story.relationships[member.id];
                    const wound = storyDef.wounds.find((w) => w.characterId === member.id);
                    const dream = storyDef.dreams.find((d) => d.characterId === member.id);
                    const homeUnlocked = unlockedIslands.includes(member.homeIslandId);

                    const readyColor =
                      readiness.readiness === 'ready'
                        ? 'text-[#4fd1c5]'
                        : readiness.readiness === 'close'
                          ? 'text-[#f4c96b]'
                          : 'text-[#9eb4c7]';

                    return (
                      <div key={member.id} className="nautical-card rounded-lg p-3.5 space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="font-display font-bold text-sm text-[#f7eed9]">
                              {member.name}
                            </div>
                            <div className="text-[11px] text-[#9ec7d8] uppercase tracking-wider">
                              {member.role} · State: {readiness.joinState}
                            </div>
                          </div>
                          <div className={`text-[11px] font-mono-num font-bold uppercase ${readyColor}`}>
                            {member.recruited ? 'Official Crew' : readiness.readiness.replace('_', ' ')}
                          </div>
                        </div>

                        {/* 5-Axis Relationship Bars */}
                        <div className="grid grid-cols-5 gap-1.5 font-mono-num text-[10px]">
                          {(
                            [
                              ['Trust', rel?.trust ?? 22, '#4fd1c5'],
                              ['Respect', rel?.respect ?? 20, '#f4c96b'],
                              ['Loyalty', rel?.loyalty ?? member.loyalty, '#76d99a'],
                              ['Rivalry', rel?.rivalry ?? 5, '#e69b4e'],
                              ['Fear', rel?.fear ?? 0, '#e86f64'],
                            ] as const
                          ).map(([label, val, col]) => (
                            <div key={label} className="bg-[#0c1926] rounded p-1.5">
                              <div className="text-[#9eb4c7]">{label}</div>
                              <div className="font-bold text-[#f7eed9]">{val}</div>
                              <div className="h-1 bg-[#1b2e42] rounded-xs mt-1 overflow-hidden">
                                <div className="h-full" style={{ width: `${val}%`, backgroundColor: col }} />
                              </div>
                            </div>
                          ))}
                        </div>

                        {wound && (
                          <div className="rounded bg-[#0d1c2b] border border-[#d4a24c]/20 p-2 text-[11px] space-y-0.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-[#f2cf72]">Wound: {wound.title}</span>
                              <span className={readiness.woundResolved ? 'text-[#4fd1c5] font-bold' : 'text-[#f28479]'}>
                                {readiness.woundResolved ? 'Resolved' : 'Unresolved'}
                              </span>
                            </div>
                            <div className="text-[#b4c8d8]">{wound.resolutionConditionLabel}</div>
                          </div>
                        )}

                        {dream && (
                          <div className="text-[11px] text-[#c7d6e3]">
                            <span className="text-[#4fd1c5] font-semibold">Dream:</span> {dream.title} —{' '}
                            {dream.horizonMilestone}{' '}
                            {readiness.dreamAligned ? '· Aligned' : ''}
                          </div>
                        )}

                        {!member.recruited && (
                          <div className="pt-1.5 border-t border-[#d4a24c]/15 flex items-center justify-between gap-2">
                            <div className="text-[10px] text-[#9eb4c7]">
                              {readiness.missingReasons.length > 0
                                ? `Story Ideal: ${readiness.missingReasons.join(' · ')}`
                                : 'Story Bond Ready for Official Oath!'}
                            </div>
                            <button
                              type="button"
                              disabled={!homeUnlocked}
                              onClick={() => recruitCrewMember(member.id)}
                              className="px-3 py-1 rounded text-xs font-bold bg-[#c84236] hover:bg-[#dc5144] disabled:opacity-40 text-[#fff6e5] whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              {homeUnlocked
                                ? `Recruit (${member.recruitCostGold > 0 ? `${member.recruitCostGold}G` : 'Free'})`
                                : 'Island Locked'}
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
              </div>
            </div>
          )}

          {/* =================== TAB 3: RIVALS, NEWS & WORLD LOG =================== */}
          {tab === 'world' && (
            <div className="space-y-4">
              {/* Persistent Rival Crews */}
              <div className="space-y-2">
                <div className="font-display font-bold text-sm text-[#f28479] flex items-center gap-1.5">
                  <Skull className="w-4 h-4" /> Rival Pirate Crews
                </div>
                {storyDef.rivalCrews.map((rival) => {
                  const rs = story.rivalryStates[rival.id];
                  return (
                    <div key={rival.id} className="nautical-card rounded-lg p-3.5 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="font-display font-bold text-sm text-[#f7eed9]">
                            {rival.name} — {rival.captainName}
                          </div>
                          <div className="text-[11px] text-[#9ec7d8]">
                            Flagship: {rival.shipName} · Bounty ฿{rival.bounty.toLocaleString()}
                          </div>
                        </div>
                        <div className="text-xs font-mono-num text-[#f4c96b]">
                          Rivalry {rs?.rivalryScore ?? 25}/100 · {rs?.wins ?? 0}W - {rs?.losses ?? 0}L ·{' '}
                          <span className="uppercase">{(rs?.status ?? 'unmet').replace('_', ' ')}</span>
                        </div>
                      </div>
                      <p className="text-xs text-[#c7d6e3]">Goal: {rival.goal}</p>
                      <div className="text-[11px] text-[#9eb4c7]">
                        Officers: {rival.members.map((m) => `${m.name} (${m.role})`).join(' · ')}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* News Coo World Reactions & Offscreen Faction Moves */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="nautical-card rounded-lg p-3.5 space-y-2">
                  <div className="font-display font-bold text-sm text-[#f4c96b] flex items-center gap-1.5">
                    <Newspaper className="w-4 h-4" /> News Coo Editions
                  </div>
                  {storyDef.worldReactions.map((wr) => {
                    const arcDone = Boolean(story.arcOutcomes[wr.arcId]);
                    return (
                      <div
                        key={wr.id}
                        className={`rounded p-2.5 border ${
                          arcDone
                            ? 'bg-[#172533] border-[#d4a24c]/40'
                            : 'bg-[#0c1722] border-[#223548] opacity-60'
                        }`}
                      >
                        <div className="text-[10px] font-mono-num text-[#d4a24c] uppercase">
                          {wr.paperEdition} · {arcDone ? 'Published' : 'Pending Arc Resolution'}
                        </div>
                        <div className="font-display font-bold text-xs text-[#f7eed9] mt-0.5">
                          {arcDone ? wr.headline : 'Unprinted Headline'}
                        </div>
                        {arcDone && (
                          <p className="text-[11px] text-[#b4c8d8] mt-1">{wr.reactionSummary}</p>
                        )}
                      </div>
                    );
                  })}
                  <div className="text-[11px] font-mono-num text-[#4fd1c5] pt-1">
                    Current Captain Bounty: ฿{bounty.toLocaleString()}
                  </div>
                </div>

                <div className="nautical-card rounded-lg p-3.5 space-y-2">
                  <div className="font-display font-bold text-sm text-[#4fd1c5] flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4" /> Foreshadow & Offscreen Moves
                  </div>
                  {foreshadowStatuses.map((fs) => (
                    <div key={fs.id} className="rounded bg-[#0d1c2b] border border-[#2aa89c]/25 p-2.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-semibold text-[#f7eed9]">{fs.title}</span>
                        <span className={fs.status === 'paid' ? 'text-[#4fd1c5] font-bold uppercase' : 'text-[#f4c96b] uppercase'}>
                          {fs.status === 'paid' ? 'Paid Off' : 'Planted'}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#b4c8d8] mt-1">
                        {fs.status === 'paid' ? fs.payoffText : fs.clueText}
                      </p>
                    </div>
                  ))}
                  {offscreenEvents.map((ev) => (
                    <div key={ev.id} className="rounded bg-[#132234] p-2.5 text-[11px]">
                      <div className="font-semibold text-[#f2cf72]">{ev.headline}</div>
                      <p className="text-[#b4c8d8] mt-0.5">{ev.summary}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Story Event Log */}
              <div className="nautical-card rounded-lg p-3.5 space-y-2">
                <div className="font-display font-bold text-sm text-[#f7eed9] flex items-center gap-1.5">
                  <ScrollText className="w-4 h-4 text-[#d4a24c]" /> Campaign Event Log
                </div>
                <div className="space-y-1.5 max-h-52 overflow-y-auto nautical-scroll">
                  {story.eventLog.slice(0, 14).map((ev) => (
                    <div key={ev.id} className="rounded bg-[#0c1926] px-3 py-2 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#f4c96b]">{ev.title}</span>
                        <span className="text-[10px] font-mono-num uppercase text-[#7fa2bc]">{ev.kind}</span>
                      </div>
                      <div className="text-[11px] text-[#c7d6e3] mt-0.5">{ev.detail}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* =================== TAB 4: PONEGLYPHS & SEA ROUTE GATES =================== */}
          {tab === 'poneglyphs' && (
            <div className="space-y-4">
              {/* Road Poneglyph Clues */}
              <div className="space-y-2">
                <div className="font-display font-bold text-sm text-[#f4c96b] flex items-center gap-1.5">
                  <KeyRound className="w-4 h-4" /> Road Poneglyph Clues
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                  {storyDef.poneglyphClues.map((clue) => {
                    const discovered = story.discoveredClues.includes(clue.id);
                    const deciphered = story.decipheredClues.includes(clue.id);
                    const islandName = db.islands.find((i) => i.id === clue.islandId)?.name ?? clue.islandId;
                    return (
                      <div key={clue.id} className="nautical-card rounded-lg p-3 flex flex-col justify-between gap-2.5">
                        <div>
                          <div className="text-[10px] font-mono-num uppercase tracking-wider text-[#9ec7d8]">
                            {islandName} ·{' '}
                            <span className={deciphered ? 'text-[#4fd1c5] font-bold' : discovered ? 'text-[#f4c96b] font-bold' : 'text-[#7e95a8]'}>
                              {deciphered ? 'Deciphered' : discovered ? 'Discovered' : 'Undiscovered'}
                            </span>
                          </div>
                          <div className="font-display font-bold text-sm text-[#f7eed9] mt-0.5">{clue.title}</div>
                          <p className="text-xs text-[#b4c8d8] mt-1">
                            {deciphered
                              ? clue.decipheredMeaning
                              : discovered
                                ? clue.inscription
                                : 'Advance the island campaign arc to locate this stone rubbing.'}
                          </p>
                          {clue.requiredCrewRole && (
                            <div className="text-[11px] text-[#d4a24c] mt-1.5">
                              Reader Check: {clue.requiredCrewRole}
                              {clue.requiredPowerId
                                ? ` or ${db.powers.find((p) => p.id === clue.requiredPowerId)?.name ?? clue.requiredPowerId}`
                                : ''}
                            </div>
                          )}
                        </div>
                        {discovered && !deciphered && (
                          <button
                            type="button"
                            data-testid={`decipher-clue-${clue.id}`}
                            onClick={() => decipherPoneglyph(clue.id)}
                            className="w-full py-1.5 rounded text-xs font-bold uppercase tracking-wider bg-[#2aa89c] hover:bg-[#35bfb2] text-[#091926] cursor-pointer"
                          >
                            Decipher Clue
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Sea Routes & Route Gates */}
              <div className="space-y-2">
                <div className="font-display font-bold text-sm text-[#4fd1c5] flex items-center gap-1.5">
                  <Anchor className="w-4 h-4" /> Sea Routes & Navigation Gates
                </div>
                <div className="space-y-2">
                  {storyDef.seaRoutes.map((route) => {
                    const evalRes = evaluateRouteGate(route.id, db, story);
                    const fromName = db.islands.find((i) => i.id === route.fromIslandId)?.name ?? route.fromIslandId;
                    const toName = db.islands.find((i) => i.id === route.toIslandId)?.name ?? route.toIslandId;
                    return (
                      <div
                        key={route.id}
                        className="nautical-card rounded-lg p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                      >
                        <div>
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="font-display font-bold text-sm text-[#f7eed9]">{route.name}</span>
                            <span className="text-[#9ec7d8]">
                              {fromName} → {toName} · Hazard {route.hazardLevel}
                            </span>
                            <span className={`font-mono-num font-bold uppercase text-[11px] ${evalRes.canTraverse ? 'text-[#4fd1c5]' : 'text-[#f28479]'}`}>
                              {evalRes.canTraverse ? 'Open' : 'Gated'}
                            </span>
                          </div>
                          <p className="text-xs text-[#b4c8d8] mt-1">{route.description}</p>
                          {!evalRes.canTraverse && evalRes.reasons.length > 0 && (
                            <div className="text-[11px] text-[#f4c96b] mt-1">
                              Gate Requirement: {evalRes.reasons.join(' · ')}
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          disabled={!evalRes.canTraverse || !unlockedIslands.includes(route.toIslandId)}
                          onClick={() => fastTravelToIsland(route.toIslandId)}
                          className="px-3 py-1.5 rounded text-xs font-bold bg-[#1c4663] hover:bg-[#255b80] disabled:opacity-40 text-[#f5ebd6] flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Compass className="w-3.5 h-3.5" /> Sail to {toName}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
  );

  if (embeddedTab) {
    return (
      <div data-testid="campaign-drawer" className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2 pb-2 border-b border-white/15">
          <h3 className="font-display font-bold text-base text-[#fff9eb] tracking-wide">
            {saga.title}
          </h3>
          <span className="text-xs text-[#9ec7d8]">
            Theme: {saga.theme} · Destination:{' '}
            {db.islands.find((i) => i.id === saga.destinationIslandId)?.name ?? saga.destinationIslandId}
          </span>
        </div>
        {contentBody}
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-30 bg-[#06101a]/70 flex items-center justify-center p-3 sm:p-5">
      <div
        role="dialog"
        aria-label="Campaign Chronicle"
        data-testid="campaign-drawer"
        className="nautical-panel rounded-xl w-full max-w-4xl max-h-[84vh] flex flex-col overflow-hidden"
      >
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-[#d4a24c]/35 bg-[#0e1c2b]">
          <div className="min-w-0">
            <h2 className="font-display font-bold text-base sm:text-lg text-[#f7eed9] tracking-wide truncate">
              {saga.title}
            </h2>
            <p className="text-[11px] text-[#9ec7d8] truncate">
              Theme: {saga.theme} · Destination:{' '}
              {db.islands.find((i) => i.id === saga.destinationIslandId)?.name ?? saga.destinationIslandId}
            </p>
          </div>
          <button
            type="button"
            aria-label="Close Campaign Chronicle"
            onClick={() => setActivePanel(null)}
            className="w-8 h-8 rounded-md bg-[#182e45] hover:bg-[#244363] text-[#f5ebd6] flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-1.5 px-4 py-2 bg-[#0b1623] border-b border-[#d4a24c]/20 overflow-x-auto nautical-scroll">
          {tabs.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                data-testid={`campaign-tab-${t.id}`}
                onClick={() => setTab(t.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors border ${
                  active
                    ? 'bg-[#c84236] text-[#fff6e5] border-[#f4c96b]'
                    : 'bg-[#122437] text-[#d8cbb0] border-transparent hover:bg-[#1a334c]'
                }`}
              >
                {t.icon}
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {contentBody}
      </div>
    </div>
  );
}
