import React, { useState } from 'react';
import { BookOpen, CheckCircle2, Compass, Dices, Lock, MapPin, ShieldAlert, Swords, Users, X } from 'lucide-react';
import { getActiveCrewMember, useGameStore } from '../game/store';
import { ODA_PHASE_LABELS, isChoiceAvailable } from '../game/storyEngine';
import { SEASON_PALETTES } from '../game/worldMath';

export function StoryBeatModal() {
  const phase = useGameStore((s) => s.phase);
  const db = useGameStore((s) => s.db);
  const story = useGameStore((s) => s.story);
  const inventory = useGameStore((s) => s.inventory);
  const clearedEncounters = useGameStore((s) => s.clearedEncounters);
  const combatMode = useGameStore((s) => s.combatMode);
  const activeCrewId = useGameStore((s) => s.activeCrewId);
  const activeStoryBeatModalId = useGameStore((s) => s.activeStoryBeatModalId);

  const closeStoryBeatModal = useGameStore((s) => s.closeStoryBeatModal);
  const completeStoryBeat = useGameStore((s) => s.completeStoryBeat);
  const launchStoryBeatEncounter = useGameStore((s) => s.launchStoryBeatEncounter);
  const pushToast = useGameStore((s) => s.pushToast);

  const [lastCheckResult, setLastCheckResult] = useState<{
    choiceLabel: string;
    d20: number;
    mod: number;
    total: number;
    dc: number;
    passed: boolean;
  } | null>(null);

  if (phase !== 'playing' || !activeStoryBeatModalId || !db.story) return null;

  const beat = db.story.beats.find((b) => b.id === activeStoryBeatModalId);
  if (!beat) return null;

  const arc = db.story.arcs.find((a) => a.id === beat.arcId);
  const island = db.islands.find((i) => i.id === beat.locationIslandId);
  const district = beat.districtZoneId
    ? island?.zones?.find((z) => z.id === beat.districtZoneId)
    : island?.zones?.[0];
  const activeFighter = getActiveCrewMember(db, activeCrewId);
  const wound = beat.woundId ? db.story.wounds.find((w) => w.id === beat.woundId) : undefined;
  const splitGroups = (beat.crewSplitGroupIds ?? [])
    .map((id) => db.story!.crewSplitGroups.find((g) => g.id === id))
    .filter((g): g is NonNullable<typeof g> => Boolean(g));
  const matchups = (beat.matchupIds ?? [])
    .map((id) => db.story!.fightMatchups.find((m) => m.id === id))
    .filter((m): m is NonNullable<typeof m> => Boolean(m));
  const beatState = story.beatStates[beat.id];
  const isCompleted = beatState?.status === 'completed';
  const encounterCleared = Boolean(beat.encounterId && clearedEncounters.includes(beat.encounterId));

  const getStatMod = (stat: 'strength' | 'speed' | 'willpower' | 'powerMastery') =>
    Math.floor(((activeFighter.stats[stat] ?? 10) - 10) / 2);

  const handleSelectChoice = (choiceId: string) => {
    const ch = beat.choices.find((c) => c.id === choiceId);
    if (ch?.skillCheck) {
      const mod = getStatMod(ch.skillCheck.stat);
      const d20 = Math.floor(Math.random() * 20) + 1;
      const total = d20 + mod;
      const passed = d20 === 20 || (d20 !== 1 && total >= ch.skillCheck.dc);
      setLastCheckResult({
        choiceLabel: ch.skillCheck.label,
        d20,
        mod,
        total,
        dc: ch.skillCheck.dc,
        passed,
      });
      pushToast(
        `${ch.skillCheck.label}: d20(${d20}) ${mod >= 0 ? `+${mod}` : mod} = ${total} vs DC ${ch.skillCheck.dc} (${passed ? 'SUCCESS' : 'STRAINED PASS'})`,
        passed ? 'teal' : 'gold',
      );
    }
    completeStoryBeat(beat.id, choiceId);
  };

  return (
    <div className="fixed inset-0 z-40 bg-[#050d16]/78 flex items-center justify-center p-3 sm:p-5">
      <div
        role="dialog"
        aria-label={beat.title}
        data-testid="story-beat-modal"
        className="nautical-panel rounded-xl w-full max-w-2xl max-h-[86vh] flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-5 py-3.5 border-b border-[#d4a24c]/30 bg-[#0d1a29]">
          <div className="min-w-0">
            <div className="text-[11px] font-mono-num uppercase tracking-widest text-[#d4a24c]">
              {arc ? `Arc ${arc.order}: ${arc.title}` : 'Campaign'} · {ODA_PHASE_LABELS[beat.phaseKind]} ·{' '}
              {island?.name ?? beat.locationIslandId}
            </div>
            <h2 className="font-display font-bold text-lg sm:text-xl text-[#f7eed9] mt-0.5 leading-snug">
              {beat.title}
            </h2>
            {district && (
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#9ec7d8] mt-1">
                <span className="inline-flex items-center gap-1 text-[#4fd1c5] font-semibold">
                  <MapPin className="w-3 h-3" /> {district.name}
                </span>
                <span>·</span>
                <span>{SEASON_PALETTES[district.season].label}</span>
                {island?.seasonProfile?.mode === 'split' && (
                  <>
                    <span>·</span>
                    <span className="text-[#f4c96b]">{island.seasonProfile.label}</span>
                  </>
                )}
              </div>
            )}
          </div>
          <button
            type="button"
            aria-label="Close Story Scene"
            onClick={() => closeStoryBeatModal()}
            className="w-8 h-8 rounded-md bg-[#172c42] hover:bg-[#23415f] text-[#f5ebd6] flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto nautical-scroll space-y-4">
          {/* Speaker & Narrative Prose */}
          <div className="rounded-lg bg-[#0d1b2a] border border-[#d4a24c]/25 p-4 space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-display font-bold text-[#f4c96b]">{beat.speaker}</span>
              <span className="text-[#9ec7d8]">{beat.speakerRole}</span>
            </div>
            <p className="text-sm text-[#f3ead6] leading-relaxed">{beat.narrative}</p>
            {beat.subtext && (
              <p className="text-xs text-[#9ec7d8] pt-1 border-t border-[#d4a24c]/15">{beat.subtext}</p>
            )}
          </div>

          {lastCheckResult && (
            <div className="rounded-lg bg-[#112638] border border-[#4fd1c5]/40 px-3.5 py-2 text-xs font-mono-num text-[#d7faf5] flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5">
                <Dices className="w-3.5 h-3.5 text-[#f4c96b]" />
                {lastCheckResult.choiceLabel}: d20({lastCheckResult.d20}) {lastCheckResult.mod >= 0 ? `+${lastCheckResult.mod}` : lastCheckResult.mod} = {lastCheckResult.total} vs DC {lastCheckResult.dc}
              </span>
              <span className={lastCheckResult.passed ? 'text-[#4fd1c5] font-bold' : 'text-[#f4c96b] font-bold'}>
                {lastCheckResult.passed ? 'PASSED' : 'COMPLICATED'}
              </span>
            </div>
          )}

          {/* Character Wound / Flashback Panel */}
          {wound && (
            <div className="rounded-lg bg-[#191b24] border border-[#d4a24c]/30 p-3.5 space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-display font-bold text-[#f2cf72]">
                <BookOpen className="w-3.5 h-3.5" />
                Character Wound: {wound.title}
              </div>
              <p className="text-xs text-[#d3dce6]">{wound.originSummary}</p>
              <blockquote className="text-xs italic text-[#f7eed9] pt-1">
                “{wound.flashbackQuote}”
              </blockquote>
            </div>
          )}

          {/* Crew Split Assignments */}
          {splitGroups.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-display font-bold uppercase tracking-wider text-[#4fd1c5]">
                <Users className="w-3.5 h-3.5" /> Oda Crew Split Assignments
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {splitGroups.map((grp) => (
                  <div key={grp.id} className="rounded-lg bg-[#0f2032] border border-[#2aa89c]/30 p-3 space-y-1">
                    <div className="font-display font-bold text-xs text-[#f7eed9]">{grp.name}</div>
                    <div className="text-[11px] text-[#4fd1c5]">{grp.locationLabel}</div>
                    <p className="text-xs text-[#c7d6e3]">{grp.objective}</p>
                    <div className="text-[11px] text-[#d4a24c] pt-1">
                      Assigned:{' '}
                      {grp.assignedCrewIds
                        .map((cid) => db.crew.find((c) => c.id === cid)?.name ?? cid)
                        .join(', ')}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Role-Matched Fight Matchups */}
          {matchups.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-display font-bold uppercase tracking-wider text-[#f28479]">
                <Swords className="w-3.5 h-3.5" /> Arc Showdown Matchups
              </div>
              <div className="space-y-2">
                {matchups.map((m) => {
                  const crewChar = db.crew.find((c) => c.id === m.crewCharacterId);
                  const ant = db.story!.antagonists.find((a) => a.id === m.antagonistId);
                  return (
                    <div key={m.id} className="rounded-lg bg-[#161e2b] border border-[#c84236]/35 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-[#f7eed9]">
                          {crewChar?.name ?? m.crewCharacterId} vs. {ant?.name ?? m.antagonistId}
                        </span>
                        <span className="text-[11px] text-[#f4c96b] uppercase tracking-wider">
                          {m.fightKind === 'captain_duel' ? 'Captain Showdown' : 'Parallel Fight'} · {m.arenaLabel}
                        </span>
                      </div>
                      <p className="text-xs text-[#b9cad8] mt-1">{m.themeNote}</p>
                      {ant && story.worldFlags.wc_marrow_weakness_known && ant.id === 'ant-marrow' && (
                        <div className="text-[11px] text-[#4fd1c5] mt-1.5 flex items-center gap-1.5">
                          <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                          Exposed Weakness: {ant.weaknessHint}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Action / Choice Controls */}
          {isCompleted ? (
            <div className="rounded-lg bg-[#132f2e] border border-[#2aa89c]/45 p-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs text-[#9ef7ea] font-semibold">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>
                  Beat Completed
                  {beatState?.chosenChoiceId
                    ? ` · Chosen: ${beat.choices.find((c) => c.id === beatState.chosenChoiceId)?.label ?? beatState.chosenChoiceId}`
                    : ''}
                </span>
              </div>
              <button
                type="button"
                onClick={() => closeStoryBeatModal()}
                className="px-3 py-1.5 rounded text-xs font-bold bg-[#1f4c48] hover:bg-[#29635e] text-[#f5ebd6] whitespace-nowrap shrink-0 cursor-pointer"
              >
                Close
              </button>
            </div>
          ) : beat.encounterId ? (
            <div className="space-y-2.5 pt-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  data-testid="story-launch-encounter-btn"
                  onClick={() => launchStoryBeatEncounter(beat.id)}
                  className="flex-1 min-w-[200px] py-2.5 px-4 rounded-lg text-xs sm:text-sm font-bold uppercase tracking-wider bg-[#c84236] hover:bg-[#dc5144] text-[#fff6e5] border border-[#f4c96b] flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
                >
                  <Swords className="w-4 h-4" />
                  Launch Showdown ({combatMode === 'open-world' ? 'Open-World' : 'Turn-Based'})
                </button>
                {encounterCleared && (
                  <button
                    type="button"
                    data-testid="story-claim-cleared-btn"
                    onClick={() => completeStoryBeat(beat.id)}
                    className="py-2.5 px-4 rounded-lg text-xs sm:text-sm font-bold uppercase tracking-wider bg-[#2aa89c] hover:bg-[#35bfb2] text-[#091926] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Record Victory & Continue
                  </button>
                )}
              </div>
              <p className="text-[11px] text-[#9ec7d8]">
                Winning this encounter automatically writes back to your Campaign Arc and unlocks the next Oda phase.
              </p>
            </div>
          ) : beat.choices.length > 0 ? (
            <div className="space-y-2 pt-1">
              <div className="text-[11px] font-mono-num uppercase tracking-widest text-[#d4a24c]">
                Choose Your Captain’s Path (D&D Dialogue & Skill Checks)
              </div>
              {beat.choices.map((ch) => {
                const avail = isChoiceAvailable(ch, db, inventory);
                const statMod = ch.skillCheck ? getStatMod(ch.skillCheck.stat) : 0;
                const toneBorder =
                  ch.tone === 'liberate'
                    ? 'border-[#2aa89c]/55 hover:border-[#4fd1c5]'
                    : ch.tone === 'occupy'
                      ? 'border-[#c84236]/55 hover:border-[#f2786d]'
                      : 'border-[#d4a24c]/45 hover:border-[#f4c96b]';
                return (
                  <button
                    key={ch.id}
                    type="button"
                    data-testid={`story-choice-${ch.id}`}
                    disabled={!avail.available}
                    onClick={() => handleSelectChoice(ch.id)}
                    className={`w-full text-left rounded-lg p-3.5 border transition-colors bg-[#112235] hover:bg-[#173049] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer ${toneBorder}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display font-bold text-sm text-[#f7eed9]">{ch.label}</span>
                      {ch.skillCheck && avail.available && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-mono-num text-[#4fd1c5] shrink-0">
                          <Dices className="w-3 h-3" />
                          {ch.skillCheck.label} DC {ch.skillCheck.dc} ({statMod >= 0 ? `+${statMod}` : statMod})
                        </span>
                      )}
                      {!avail.available && (
                        <span className="text-[11px] text-[#f28479] flex items-center gap-1 shrink-0">
                          <Lock className="w-3 h-3" /> {avail.reason}
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-[#b8cad9] mt-0.5">{ch.tagline}</div>
                    <div className="text-[11px] font-mono-num text-[#f4c96b] mt-1.5">
                      {ch.consequenceSummary}
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <button
              type="button"
              data-testid="story-continue-btn"
              onClick={() => completeStoryBeat(beat.id)}
              className="w-full py-2.5 px-4 rounded-lg text-xs sm:text-sm font-bold uppercase tracking-wider bg-[#d4a24c] hover:bg-[#e5b660] text-[#0c1a27] flex items-center justify-center gap-2 cursor-pointer"
            >
              <Compass className="w-4 h-4" /> Continue Campaign Beat
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
