import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, CheckCircle2, Compass, Dices, Lock, MapPin, ShieldAlert, Swords, Users, X } from 'lucide-react';
import { getActiveCrewMember, useGameStore } from '../game/store';
import { ODA_PHASE_LABELS, isChoiceAvailable } from '../game/storyEngine';
import { SEASON_PALETTES } from '../game/worldMath';
import { inputController } from '../game/input';

/** DualSense PlayStation glyph badge used in PS5-style dialog prompts. */
function Ps5ButtonBadge({
  glyph,
  tone = 'neutral',
}: {
  glyph: string;
  tone?: 'cross' | 'circle' | 'neutral';
}) {
  const colors =
    tone === 'cross'
      ? 'border-[#7dd3fc]/75 bg-[#0c2a42] text-[#7dd3fc]'
      : tone === 'circle'
        ? 'border-[#fda4af]/70 bg-[#3a1622] text-[#fda4af]'
        : 'border-white/25 bg-white/10 text-[#f1f5f9]';
  return (
    <span
      className={`inline-flex items-center justify-center min-w-[1.35rem] h-[1.35rem] px-1.5 rounded-full border text-[10px] font-bold leading-none shadow-sm ${colors}`}
    >
      {glyph}
    </span>
  );
}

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
  const [focusedIndex, setFocusedIndex] = useState(0);

  const beat = useMemo(
    () => (activeStoryBeatModalId && db.story ? db.story.beats.find((b) => b.id === activeStoryBeatModalId) ?? null : null),
    [activeStoryBeatModalId, db.story],
  );

  const isOpen = phase === 'playing' && Boolean(beat);
  const beatState = beat ? story.beatStates[beat.id] : undefined;
  const isCompleted = beatState?.status === 'completed';
  const encounterCleared = Boolean(beat?.encounterId && clearedEncounters.includes(beat.encounterId));

  // Build list of selectable action indices so D-Pad/Stick/Keyboard navigation works uniformly across all beat types
  const selectableActions = useMemo(() => {
    if (!beat) return [] as Array<{ id: string; enabled: boolean; run: () => void }>;
    if (isCompleted) {
      return [{ id: 'close', enabled: true, run: () => closeStoryBeatModal() }];
    }
    if (beat.encounterId) {
      const items = [
        {
          id: 'launch-encounter',
          enabled: true,
          run: () => launchStoryBeatEncounter(beat.id),
        },
      ];
      if (encounterCleared) {
        items.push({
          id: 'claim-cleared',
          enabled: true,
          run: () => completeStoryBeat(beat.id),
        });
      }
      return items;
    }
    if (beat.choices.length > 0) {
      return beat.choices.map((ch) => {
        const avail = isChoiceAvailable(ch, db, inventory);
        return {
          id: ch.id,
          enabled: avail.available,
          run: () => handleSelectChoiceRef.current(ch.id),
        };
      });
    }
    return [{ id: 'continue', enabled: true, run: () => completeStoryBeat(beat.id) }];
  }, [beat, isCompleted, encounterCleared, db, inventory, closeStoryBeatModal, launchStoryBeatEncounter, completeStoryBeat]);

  const activeFighter = getActiveCrewMember(db, activeCrewId);
  const getStatMod = (stat: 'strength' | 'speed' | 'willpower' | 'powerMastery') =>
    Math.floor(((activeFighter.stats[stat] ?? 10) - 10) / 2);

  const handleSelectChoice = (choiceId: string) => {
    if (!beat) return;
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

  const handleSelectChoiceRef = useRef(handleSelectChoice);
  handleSelectChoiceRef.current = handleSelectChoice;

  const actionsRef = useRef(selectableActions);
  actionsRef.current = selectableActions;

  const focusedRef = useRef(focusedIndex);
  focusedRef.current = focusedIndex;

  // Reset highlight to first enabled option whenever modal opens or beat/state changes
  useEffect(() => {
    if (!isOpen) return;
    const firstEnabled = selectableActions.findIndex((a) => a.enabled);
    setFocusedIndex(firstEnabled >= 0 ? firstEnabled : 0);
  }, [isOpen, beat?.id, isCompleted]);

  // Clear last dice result when switching to a different story beat
  useEffect(() => {
    setLastCheckResult(null);
  }, [beat?.id]);

  // Helper to move focus up/down wrapping across enabled options
  const moveFocus = (delta: 1 | -1) => {
    const list = actionsRef.current;
    if (list.length === 0) return;
    let next = focusedRef.current;
    for (let step = 0; step < list.length; step++) {
      next = (next + delta + list.length) % list.length;
      if (list[next]?.enabled) {
        setFocusedIndex(next);
        return;
      }
    }
  };

  // Keyboard + DualSense / Gamepad navigation while dialog is open
  useEffect(() => {
    if (!isOpen) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'ArrowUp' || e.code === 'KeyW') {
        e.preventDefault();
        moveFocus(-1);
      } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        e.preventDefault();
        moveFocus(1);
      } else if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        const act = actionsRef.current[focusedRef.current];
        if (act?.enabled) act.run();
      } else if (e.code === 'Escape') {
        e.preventDefault();
        closeStoryBeatModal();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    // Snapshot currently held buttons so opening with Triangle/Cross never triggers immediately
    const initialPad = inputController.readPrimaryGamepad();
    let prevCross = Boolean(initialPad?.buttons[0]?.pressed);
    let prevCircle = Boolean(initialPad?.buttons[1]?.pressed);
    let prevUp = Boolean(initialPad?.buttons[12]?.pressed);
    let prevDown = Boolean(initialPad?.buttons[13]?.pressed);
    let stickCooldown = 0.22;
    let lastTs = performance.now();
    let rafId = 0;

    const pollPad = (now: number) => {
      const dt = Math.min(0.1, (now - lastTs) / 1000);
      lastTs = now;
      stickCooldown = Math.max(0, stickCooldown - dt);

      const pad = inputController.readPrimaryGamepad();
      if (pad) {
        const cross = Boolean(pad.buttons[0]?.pressed);
        const circle = Boolean(pad.buttons[1]?.pressed);
        const dUp = Boolean(pad.buttons[12]?.pressed);
        const dDown = Boolean(pad.buttons[13]?.pressed);
        const stickY = pad.axes[1] ?? 0;

        if (dUp && !prevUp) {
          moveFocus(-1);
          stickCooldown = 0.2;
        } else if (dDown && !prevDown) {
          moveFocus(1);
          stickCooldown = 0.2;
        } else if (stickCooldown <= 0 && Math.abs(stickY) > 0.55) {
          moveFocus(stickY < 0 ? -1 : 1);
          stickCooldown = 0.22;
        }

        if (cross && !prevCross) {
          const act = actionsRef.current[focusedRef.current];
          if (act?.enabled) act.run();
        } else if (circle && !prevCircle) {
          closeStoryBeatModal();
        }

        prevCross = cross;
        prevCircle = circle;
        prevUp = dUp;
        prevDown = dDown;
      }

      rafId = requestAnimationFrame(pollPad);
    };
    rafId = requestAnimationFrame(pollPad);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      cancelAnimationFrame(rafId);
    };
  }, [isOpen, closeStoryBeatModal]);

  if (!isOpen || !beat) return null;

  const arc = db.story?.arcs.find((a) => a.id === beat.arcId);
  const island = db.islands.find((i) => i.id === beat.locationIslandId);
  const district = beat.districtZoneId
    ? island?.zones?.find((z) => z.id === beat.districtZoneId)
    : island?.zones?.[0];
  const wound = beat.woundId ? db.story?.wounds.find((w) => w.id === beat.woundId) : undefined;
  const splitGroups = (beat.crewSplitGroupIds ?? [])
    .map((id) => db.story?.crewSplitGroups.find((g) => g.id === id))
    .filter((g): g is NonNullable<typeof g> => Boolean(g));
  const matchups = (beat.matchupIds ?? [])
    .map((id) => db.story?.fightMatchups.find((m) => m.id === id))
    .filter((m): m is NonNullable<typeof m> => Boolean(m));

  return (
    <div className="fixed inset-0 z-40 bg-gradient-to-t from-[#03070e]/92 via-[#06101c]/52 to-transparent flex items-end justify-center p-3 sm:p-6">
      <div
        role="dialog"
        aria-label={beat.title}
        data-testid="story-beat-modal"
        className="w-full max-w-4xl max-h-[82vh] flex flex-col overflow-hidden rounded-2xl bg-[#07111d]/88 backdrop-blur-xl border border-[#7dd3fc]/30 shadow-[0_24px_80px_rgba(0,0,0,0.72),0_0_0_1px_rgba(244,201,107,0.16)]"
      >
        {/* Top Luminous PS5 Header Strip */}
        <div className="h-[2px] w-full bg-gradient-to-r from-transparent via-[#7dd3fc]/80 to-transparent" />
        <div className="flex items-start justify-between gap-3 px-5 sm:px-6 pt-3.5 pb-2.5 border-b border-white/10">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-[10px] sm:text-[11px] font-mono-num uppercase tracking-[0.18em] text-[#f4c96b]">
              <span>{arc ? `Arc ${arc.order}: ${arc.title}` : 'Campaign'}</span>
              <span className="text-white/30">•</span>
              <span className="text-[#7dd3fc]">{ODA_PHASE_LABELS[beat.phaseKind]}</span>
              <span className="text-white/30">•</span>
              <span className="text-white/75">{island?.name ?? beat.locationIslandId}</span>
            </div>
            <div className="flex flex-wrap items-baseline gap-2.5 mt-0.5">
              <h2 className="font-display font-bold text-lg sm:text-xl text-white tracking-wide">
                {beat.title}
              </h2>
              {district && (
                <span className="inline-flex items-center gap-1 text-[11px] text-[#7dd3fc]/90">
                  <MapPin className="w-3 h-3" /> {district.name}
                  <span className="text-white/35">·</span>
                  <span className="text-white/60">{SEASON_PALETTES[district.season].label}</span>
                </span>
              )}
            </div>
          </div>
          <button
            type="button"
            aria-label="Close Story Scene"
            onClick={() => closeStoryBeatModal()}
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-white flex items-center justify-center shrink-0 cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="px-5 sm:px-6 py-4 overflow-y-auto nautical-scroll space-y-3.5">
          {/* Speaker Nameplate & Dialogue Prose */}
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-gradient-to-r from-[#f4c96b]/20 to-[#7dd3fc]/10 border border-[#f4c96b]/35">
              <span className="font-display font-bold text-xs sm:text-sm tracking-wide text-[#f4c96b] uppercase">
                {beat.speaker}
              </span>
              <span className="text-[11px] text-[#9ec7d8]">{beat.speakerRole}</span>
            </div>
            <p className="text-sm sm:text-[15px] text-[#f4f7fb] leading-relaxed pt-1">
              {beat.narrative}
            </p>
            {beat.subtext && (
              <p className="text-xs text-[#9ec7d8]/85 italic">{beat.subtext}</p>
            )}
          </div>

          {lastCheckResult && (
            <div className="rounded-xl bg-[#0e2638]/90 border border-[#7dd3fc]/45 px-3.5 py-2 text-xs font-mono-num text-[#e0f7ff] flex items-center justify-between gap-2">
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
            <div className="rounded-xl bg-[#161a26]/85 border border-[#f4c96b]/30 p-3.5 space-y-1">
              <div className="flex items-center gap-2 text-xs font-display font-bold text-[#f4c96b]">
                <BookOpen className="w-3.5 h-3.5" />
                Character Wound: {wound.title}
              </div>
              <p className="text-xs text-[#d3dce6]">{wound.originSummary}</p>
              <blockquote className="text-xs italic text-[#f7eed9] pt-0.5">
                “{wound.flashbackQuote}”
              </blockquote>
            </div>
          )}

          {/* Crew Split Assignments */}
          {splitGroups.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {splitGroups.map((grp) => (
                <div key={grp.id} className="rounded-xl bg-[#0d1f30]/85 border border-[#7dd3fc]/25 p-3 space-y-1">
                  <div className="flex items-center gap-1.5 font-display font-bold text-xs text-white">
                    <Users className="w-3.5 h-3.5 text-[#7dd3fc]" /> {grp.name}
                  </div>
                  <div className="text-[11px] text-[#7dd3fc]">{grp.locationLabel}</div>
                  <p className="text-xs text-[#c7d6e3]">{grp.objective}</p>
                  <div className="text-[11px] text-[#f4c96b] pt-0.5">
                    Assigned: {grp.assignedCrewIds.map((cid) => db.crew.find((c) => c.id === cid)?.name ?? cid).join(', ')}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Role-Matched Fight Matchups */}
          {matchups.length > 0 && (
            <div className="space-y-2">
              {matchups.map((m) => {
                const crewChar = db.crew.find((c) => c.id === m.crewCharacterId);
                const ant = db.story?.antagonists.find((a) => a.id === m.antagonistId);
                return (
                  <div key={m.id} className="rounded-xl bg-[#181e2c]/90 border border-[#fda4af]/30 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-white flex items-center gap-1.5">
                        <Swords className="w-3.5 h-3.5 text-[#fda4af]" />
                        {crewChar?.name ?? m.crewCharacterId} vs. {ant?.name ?? m.antagonistId}
                      </span>
                      <span className="text-[10px] text-[#f4c96b] uppercase tracking-wider">
                        {m.fightKind === 'captain_duel' ? 'Captain Showdown' : 'Parallel Fight'} · {m.arenaLabel}
                      </span>
                    </div>
                    <p className="text-xs text-[#b9cad8] mt-1">{m.themeNote}</p>
                    {ant && story.worldFlags.wc_marrow_weakness_known && ant.id === 'ant-marrow' && (
                      <div className="text-[11px] text-[#4fd1c5] mt-1 flex items-center gap-1.5">
                        <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                        Exposed Weakness: {ant.weaknessHint}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Action / Choice Controls */}
          <div className="pt-1">
            {isCompleted ? (
              <div className="rounded-xl bg-[#0f2b2e]/90 border border-[#4fd1c5]/45 p-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs text-[#a5f3ea] font-semibold">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>
                    Beat Completed
                    {beatState?.chosenChoiceId
                      ? ` · ${beat.choices.find((c) => c.id === beatState.chosenChoiceId)?.label ?? beatState.chosenChoiceId}`
                      : ''}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => closeStoryBeatModal()}
                  className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-bold bg-white/15 hover:bg-white/25 border border-[#7dd3fc]/60 text-white whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Ps5ButtonBadge glyph="✕" tone="cross" />
                  Continue
                </button>
              </div>
            ) : beat.encounterId ? (
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  data-testid="story-launch-encounter-btn"
                  onMouseEnter={() => setFocusedIndex(0)}
                  onClick={() => launchStoryBeatEncounter(beat.id)}
                  className={`flex-1 min-w-[220px] py-3 px-4 rounded-xl text-xs sm:text-sm font-bold uppercase tracking-wider flex items-center justify-between gap-2 whitespace-nowrap cursor-pointer transition-all ${
                    focusedIndex === 0
                      ? 'bg-gradient-to-r from-[#c84236] to-[#e05749] text-white border border-[#f4c96b] shadow-[0_0_24px_rgba(200,66,54,0.45)] scale-[1.01]'
                      : 'bg-[#1a2230] text-white/85 border border-white/15 hover:bg-[#242e40]'
                  }`}
                >
                  <span className="inline-flex items-center gap-2">
                    <Swords className="w-4 h-4" />
                    {beat.encounterId === 'enc-bastion-commander'
                      ? 'Begin Showdown'
                      : beat.encounterId === 'enc-windward-skirmish' ||
                          beat.encounterId === 'enc-saltspire-garrison' ||
                          beat.encounterId === 'enc-cinderwake-raiders'
                        ? 'Find the Patrol'
                        : `Launch Showdown (${combatMode === 'open-world' ? 'Open-World' : 'Turn-Based'})`}
                  </span>
                  {focusedIndex === 0 && <Ps5ButtonBadge glyph="✕" tone="cross" />}
                </button>
                {encounterCleared && (
                  <button
                    type="button"
                    data-testid="story-claim-cleared-btn"
                    onMouseEnter={() => setFocusedIndex(1)}
                    onClick={() => completeStoryBeat(beat.id)}
                    className={`py-3 px-4 rounded-xl text-xs sm:text-sm font-bold uppercase tracking-wider flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition-all ${
                      focusedIndex === 1
                        ? 'bg-[#2aa89c] text-[#05151e] border border-white shadow-[0_0_20px_rgba(79,209,197,0.45)] scale-[1.01]'
                        : 'bg-[#113135] text-[#9ef7ea] border border-[#2aa89c]/40'
                    }`}
                  >
                    Record Victory
                    {focusedIndex === 1 && <Ps5ButtonBadge glyph="✕" tone="cross" />}
                  </button>
                )}
              </div>
            ) : beat.choices.length > 0 ? (
              <div className="space-y-2">
                {beat.choices.map((ch, idx) => {
                  const avail = isChoiceAvailable(ch, db, inventory);
                  const statMod = ch.skillCheck ? getStatMod(ch.skillCheck.stat) : 0;
                  const isFocused = focusedIndex === idx && avail.available;
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      data-testid={`story-choice-${ch.id}`}
                      aria-selected={isFocused}
                      disabled={!avail.available}
                      onMouseEnter={() => avail.available && setFocusedIndex(idx)}
                      onClick={() => handleSelectChoice(ch.id)}
                      className={`w-full text-left rounded-xl px-4 py-3 border transition-all duration-150 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer relative overflow-hidden ${
                        isFocused
                          ? 'bg-gradient-to-r from-[#14324d]/95 via-[#0f253a]/95 to-[#0b1929]/95 border-[#7dd3fc] shadow-[0_0_22px_rgba(125,211,252,0.28)] translate-x-1'
                          : 'bg-white/[0.04] hover:bg-white/[0.08] border-white/12'
                      }`}
                    >
                      {isFocused && (
                        <span className="absolute left-0 top-0 bottom-0 w-1 bg-gradient-to-b from-[#7dd3fc] to-[#f4c96b]" />
                      )}
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className={`font-display font-bold text-sm tracking-wide ${isFocused ? 'text-white' : 'text-[#dce6f0]'}`}>
                              {ch.label}
                            </span>
                            {ch.skillCheck && avail.available && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-mono-num text-[#7dd3fc] shrink-0">
                                <Dices className="w-3 h-3" />
                                {ch.skillCheck.label} DC {ch.skillCheck.dc} ({statMod >= 0 ? `+${statMod}` : statMod})
                              </span>
                            )}
                            {!avail.available && (
                              <span className="text-[11px] text-[#fda4af] flex items-center gap-1 shrink-0">
                                <Lock className="w-3 h-3" /> {avail.reason}
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-[#b8cad9] mt-0.5">{ch.tagline}</div>
                          <div className="text-[11px] font-mono-num text-[#f4c96b] mt-1">
                            {ch.consequenceSummary}
                          </div>
                        </div>
                        {isFocused && (
                          <div className="shrink-0 pl-1">
                            <Ps5ButtonBadge glyph="✕" tone="cross" />
                          </div>
                        )}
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
                className="w-full py-3 px-4 rounded-xl text-xs sm:text-sm font-bold uppercase tracking-wider bg-gradient-to-r from-[#d4a24c] to-[#f4c96b] text-[#081320] flex items-center justify-between gap-2 cursor-pointer shadow-[0_0_20px_rgba(244,201,107,0.3)]"
              >
                <span className="inline-flex items-center gap-2">
                  <Compass className="w-4 h-4" /> Continue Campaign Beat
                </span>
                <Ps5ButtonBadge glyph="✕" tone="cross" />
              </button>
            )}
          </div>
        </div>

        {/* Bottom PS5 Controller Glyph Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 sm:px-6 py-2.5 bg-[#040a12]/90 border-t border-white/10 text-[11px] text-white/80">
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <Ps5ButtonBadge glyph="D↑↓" />
              <span>Move</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Ps5ButtonBadge glyph="✕" tone="cross" />
              <span>Select</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Ps5ButtonBadge glyph="○" tone="circle" />
              <span>Close</span>
            </span>
          </div>
          <span className="hidden sm:inline text-[10px] font-mono-num uppercase tracking-wider text-white/45">
            ↑↓ / W S · Enter · Esc
          </span>
        </div>
      </div>
    </div>
  );
}
