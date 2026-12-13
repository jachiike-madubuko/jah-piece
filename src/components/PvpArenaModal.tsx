import React, { useState } from 'react';
import {
  ArrowLeftRight,
  Dices,
  Play,
  RotateCcw,
  Shield,
  SlidersHorizontal,
  Swords,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { resolveFightingStyle } from '../data/schema';
import { getClassKitByStyle } from '../game/openWorldCombat';
import {
  PVP_ARENA_STAGES,
  PVP_FORMAT_SIZE,
  PvpFormat,
  PvpOpponentControl,
} from '../game/pvpArena';
import { PVP_ARENA_HP_MULTIPLIER } from '../game/arenaMechanics';
import { useGameStore } from '../game/store';
import { COMBAT_FEEL_PRESETS, CombatFeelPresetId } from '../game/variations';

const FORMAT_OPTIONS: Array<{ id: PvpFormat; label: string; sub: string }> = [
  { id: '1v1', label: '1v1', sub: 'Pure Duel' },
  { id: '2v2', label: '2v2', sub: 'Duo Synergy' },
  { id: '3v3', label: '3v3', sub: 'Full Squad' },
];

const FEEL_OPTIONS: Array<{ id: CombatFeelPresetId; label: string; hint: string }> = [
  { id: 'balanced', label: 'Balanced', hint: 'Standard tempo & dodge' },
  { id: 'anime_brawl', label: 'Anime Brawl', hint: 'Fast dodges & snappy flow' },
  { id: 'heavy_tactical', label: 'Heavy Tactical', hint: 'Deliberate, weighty swings' },
];

export function PvpArenaModal() {
  const pvpLobbyOpen = useGameStore((s) => s.pvpLobbyOpen);
  const pvpActive = useGameStore((s) => s.pvpActive);
  const pvpConfig = useGameStore((s) => s.pvpConfig);
  const pvpMatchResult = useGameStore((s) => s.pvpMatchResult);
  const pvpCampaignSnapshot = useGameStore((s) => s.pvpCampaignSnapshot);
  const db = useGameStore((s) => s.db);

  const closePvpLobby = useGameStore((s) => s.closePvpLobby);
  const updatePvpConfig = useGameStore((s) => s.updatePvpConfig);
  const randomizePvpTeams = useGameStore((s) => s.randomizePvpTeams);
  const swapPvpTeams = useGameStore((s) => s.swapPvpTeams);
  const startPvpMatch = useGameStore((s) => s.startPvpMatch);
  const rematchPvp = useGameStore((s) => s.rematchPvp);
  const exitPvpArena = useGameStore((s) => s.exitPvpArena);

  const [editingSlot, setEditingSlot] = useState<{ team: 'a' | 'b'; index: number }>({
    team: 'a',
    index: 0,
  });

  if (!pvpLobbyOpen && !pvpMatchResult) return null;

  // Always read the clean 8-fighter crew templates from campaign snapshot (or live db)
  const rosterTemplates = pvpCampaignSnapshot?.crew ?? db.crew;
  const teamSize = PVP_FORMAT_SIZE[pvpConfig.format];
  const safeSlotIndex = Math.min(editingSlot.index, teamSize - 1);

  const handleAssignFighter = (crewId: string) => {
    if (editingSlot.team === 'a') {
      const next = [...pvpConfig.teamACrewIds];
      next[safeSlotIndex] = crewId;
      updatePvpConfig({ teamACrewIds: next });
      if (safeSlotIndex + 1 < teamSize) {
        setEditingSlot({ team: 'a', index: safeSlotIndex + 1 });
      }
    } else {
      const next = [...pvpConfig.teamBCrewIds];
      next[safeSlotIndex] = crewId;
      updatePvpConfig({ teamBCrewIds: next });
      if (safeSlotIndex + 1 < teamSize) {
        setEditingSlot({ team: 'b', index: safeSlotIndex + 1 });
      }
    }
  };

  // Match Result Summary Overlay (outside campaign — zero campaign mutations)
  if (!pvpLobbyOpen && pvpMatchResult) {
    const teamAWon = pvpMatchResult.winner === 'teamA';
    return (
      <div
        data-testid="pvp-result-modal"
        className="fixed inset-0 z-50 bg-[#07111c]/86 flex items-center justify-center p-4"
      >
        <div className="nautical-panel rounded-xl p-6 max-w-lg w-full text-center border-2 border-[#d4a24c]">
          <div className="flex items-center justify-center gap-2 text-[11px] font-mono-num uppercase tracking-widest text-[#9ec7d8] mb-2">
            <span>Battle Arena · {pvpMatchResult.format.toUpperCase()}</span>
            <span>·</span>
            <span>{pvpMatchResult.combatMode === 'open-world' ? 'Open-World' : 'D&D Turn-Based'}</span>
            <span>·</span>
            <span>{COMBAT_FEEL_PRESETS[pvpMatchResult.feelPreset].label}</span>
          </div>

          <Trophy
            className={`w-12 h-12 mx-auto mb-2 ${teamAWon ? 'text-[#f4c96b]' : 'text-[#ff786b]'}`}
          />
          <h2 className="font-display font-extrabold text-2xl sm:text-3xl text-[#f7eed9] tracking-wide">
            {teamAWon ? 'TEAM A VICTORY' : 'TEAM B VICTORY'}
          </h2>
          <p className="text-xs text-[#b8cde0] mt-1 mb-5">
            {pvpMatchResult.stageName} ·{' '}
            {pvpMatchResult.combatMode === 'turn-based'
              ? `${pvpMatchResult.roundsOrSeconds} Round${pvpMatchResult.roundsOrSeconds === 1 ? '' : 's'}`
              : `${pvpMatchResult.roundsOrSeconds}s Skirmish`}
          </p>

          <div className="grid grid-cols-2 gap-3 mb-5 text-left">
            <div className="nautical-card rounded-lg p-3 border border-[#4fd1c5]/40">
              <div className="flex items-center justify-between text-[11px] font-mono-num uppercase text-[#4fd1c5] font-bold">
                <span>Team A</span>
                <span>
                  {pvpMatchResult.teamASurvivors}/{pvpMatchResult.teamSize} Standing
                </span>
              </div>
              <div className="mt-1.5 space-y-0.5 text-xs text-[#f7eed9]">
                {pvpMatchResult.teamALabels.map((lbl, i) => (
                  <div key={`a-${i}`} className="truncate">
                    {lbl}
                  </div>
                ))}
              </div>
            </div>

            <div className="nautical-card rounded-lg p-3 border border-[#e05246]/45">
              <div className="flex items-center justify-between text-[11px] font-mono-num uppercase text-[#ff8a80] font-bold">
                <span>Team B</span>
                <span>
                  {pvpMatchResult.teamBSurvivors}/{pvpMatchResult.teamSize} Standing
                </span>
              </div>
              <div className="mt-1.5 space-y-0.5 text-xs text-[#f7eed9]">
                {pvpMatchResult.teamBLabels.map((lbl, i) => (
                  <div key={`b-${i}`} className="truncate">
                    {lbl}
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <button
              type="button"
              data-testid="pvp-rematch-btn"
              onClick={() => rematchPvp()}
              className="py-2.5 px-3 rounded-md font-display font-bold text-xs uppercase tracking-wider bg-[#c84236] hover:bg-[#dc4e41] text-[#fff6e5] border border-[#f4c96b] flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Rematch</span>
            </button>
            <button
              type="button"
              data-testid="pvp-change-setup-btn"
              onClick={() => exitPvpArena(true)}
              className="py-2.5 px-3 rounded-md font-semibold text-xs uppercase tracking-wider bg-[#17324a] hover:bg-[#1f4463] text-[#f5ebd6] border border-[#4fd1c5]/50 flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#4fd1c5]" />
              <span>Change Setup</span>
            </button>
            <button
              type="button"
              data-testid="pvp-exit-btn"
              onClick={() => exitPvpArena(false)}
              className="py-2.5 px-3 rounded-md font-semibold text-xs uppercase tracking-wider bg-[#0f1f30] hover:bg-[#1a3147] text-[#b8cde0] border border-[#d4a24c]/30 flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <X className="w-3.5 h-3.5" />
              <span>Exit Arena</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Standalone PvP Battle Arena Setup Lobby
  const selectedSlotCrewId =
    editingSlot.team === 'a'
      ? pvpConfig.teamACrewIds[safeSlotIndex]
      : pvpConfig.teamBCrewIds[safeSlotIndex];

  return (
    <div
      data-testid="pvp-arena-lobby"
      className="fixed inset-0 z-50 bg-[#07111c]/88 flex items-center justify-center p-3 sm:p-5"
    >
      <div className="nautical-panel rounded-xl w-full max-w-5xl max-h-[92vh] flex flex-col border-2 border-[#d4a24c] overflow-hidden shadow-[0_24px_64px_rgba(0,0,0,0.75)]">
        {/* Header Bar */}
        <div className="px-4 sm:px-6 py-3.5 bg-[#0e1f30] border-b border-[#d4a24c]/35 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-md bg-[#2a171c] border border-[#e7be5d] flex items-center justify-center shrink-0">
              <Swords className="w-5 h-5 text-[#f4c96b]" />
            </div>
            <div>
              <h2 className="font-display font-extrabold text-lg sm:text-xl text-[#f7eed9] tracking-wider leading-tight">
                PVP BATTLE ARENA
              </h2>
              <p className="text-[11px] text-[#9ec7d8]">
                Pure Combat Sandbox · Arena HP ×{PVP_ARENA_HP_MULTIPLIER} · Smash Power-Ups &amp; Heavy Knockback ON
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              data-testid="pvp-randomize-btn"
              onClick={() => randomizePvpTeams()}
              className="px-2.5 py-1.5 rounded-md text-xs font-semibold bg-[#162d42] hover:bg-[#1f3d59] text-[#f4c96b] border border-[#d4a24c]/45 flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Dices className="w-3.5 h-3.5" />
              <span>Randomize</span>
            </button>
            <button
              type="button"
              data-testid="pvp-swap-teams-btn"
              onClick={() => swapPvpTeams()}
              className="px-2.5 py-1.5 rounded-md text-xs font-semibold bg-[#162d42] hover:bg-[#1f3d59] text-[#d6ecf8] border border-[#4fd1c5]/40 flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <ArrowLeftRight className="w-3.5 h-3.5 text-[#4fd1c5]" />
              <span>Swap</span>
            </button>
            <button
              type="button"
              data-testid="pvp-close-lobby-btn"
              onClick={() => (pvpActive ? exitPvpArena(false) : closePvpLobby())}
              aria-label="Close Battle Arena Lobby"
              className="w-8 h-8 rounded-md bg-[#112336] hover:bg-[#1b3550] text-[#b8cde0] border border-[#d4a24c]/30 flex items-center justify-center cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Config + Roster Body */}
        <div className="p-4 sm:p-5 overflow-y-auto nautical-scroll space-y-4 flex-1">
          {/* Row 1: Format, Mode, Opponent Control, Feel Preset */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
            {/* Format: 1v1 / 2v2 / 3v3 */}
            <div className="nautical-card rounded-lg p-3">
              <div className="text-[10px] font-mono-num uppercase tracking-wider text-[#d4a24c] font-bold mb-2 flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5" />
                <span>Match Format</span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {FORMAT_OPTIONS.map((opt) => {
                  const active = pvpConfig.format === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      data-testid={`pvp-format-${opt.id}`}
                      onClick={() => {
                        updatePvpConfig({ format: opt.id });
                        setEditingSlot((prev) => ({
                          ...prev,
                          index: Math.min(prev.index, PVP_FORMAT_SIZE[opt.id] - 1),
                        }));
                      }}
                      className={`py-2 px-1.5 rounded text-center border cursor-pointer transition-colors ${
                        active
                          ? 'bg-[#c84236] border-[#f4c96b] text-[#fff6e5]'
                          : 'bg-[#0f2133] border-[#29435c] text-[#b8cde0] hover:border-[#d4a24c]/60'
                      }`}
                    >
                      <div className="font-mono-num font-extrabold text-sm leading-none">
                        {opt.label}
                      </div>
                      <div className="text-[9.5px] opacity-85 mt-1">{opt.sub}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Battle System: Open-World vs D&D Turn-Based */}
            <div className="nautical-card rounded-lg p-3">
              <div className="text-[10px] font-mono-num uppercase tracking-wider text-[#d4a24c] font-bold mb-2 flex items-center gap-1.5">
                <Swords className="w-3.5 h-3.5" />
                <span>Battle System</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  data-testid="pvp-mode-open-world"
                  onClick={() => updatePvpConfig({ combatMode: 'open-world' })}
                  className={`py-2 px-2 rounded text-center border cursor-pointer transition-colors ${
                    pvpConfig.combatMode === 'open-world'
                      ? 'bg-[#c84236] border-[#f4c96b] text-[#fff6e5]'
                      : 'bg-[#0f2133] border-[#29435c] text-[#b8cde0] hover:border-[#d4a24c]/60'
                  }`}
                >
                  <div className="font-bold text-xs">Open-World</div>
                  <div className="text-[9.5px] opacity-85 mt-0.5">Live Action</div>
                </button>
                <button
                  type="button"
                  data-testid="pvp-mode-turn-based"
                  onClick={() => updatePvpConfig({ combatMode: 'turn-based' })}
                  className={`py-2 px-2 rounded text-center border cursor-pointer transition-colors ${
                    pvpConfig.combatMode === 'turn-based'
                      ? 'bg-[#1a625c] border-[#4fd1c5] text-[#e8fffb]'
                      : 'bg-[#0f2133] border-[#29435c] text-[#b8cde0] hover:border-[#4fd1c5]/60'
                  }`}
                >
                  <div className="font-bold text-xs">D&amp;D Tactical</div>
                  <div className="text-[9.5px] opacity-85 mt-0.5">Turn-Based</div>
                </button>
              </div>
            </div>

            {/* Opponent Control: Rival AI vs Local 2P PvP */}
            <div className="nautical-card rounded-lg p-3">
              <div className="text-[10px] font-mono-num uppercase tracking-wider text-[#d4a24c] font-bold mb-2 flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5" />
                <span>Team B Control</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { id: 'ai', label: 'Rival AI', sub: 'Auto Foes' },
                    { id: 'local-2p', label: 'Local 2P', sub: 'Play Both' },
                  ] as Array<{ id: PvpOpponentControl; label: string; sub: string }>
                ).map((opt) => {
                  const active = pvpConfig.opponentControl === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      data-testid={`pvp-opp-${opt.id}`}
                      onClick={() => updatePvpConfig({ opponentControl: opt.id })}
                      className={`py-2 px-2 rounded text-center border cursor-pointer transition-colors ${
                        active
                          ? 'bg-[#214e6b] border-[#4fd1c5] text-[#f0fbff]'
                          : 'bg-[#0f2133] border-[#29435c] text-[#b8cde0] hover:border-[#4fd1c5]/50'
                      }`}
                    >
                      <div className="font-bold text-xs">{opt.label}</div>
                      <div className="text-[9.5px] opacity-85 mt-0.5">{opt.sub}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Feel Preset Selector */}
            <div className="nautical-card rounded-lg p-3">
              <div className="text-[10px] font-mono-num uppercase tracking-wider text-[#d4a24c] font-bold mb-2 flex items-center gap-1.5">
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Combat Feel</span>
              </div>
              <div className="grid grid-cols-3 gap-1">
                {FEEL_OPTIONS.map((opt) => {
                  const active = pvpConfig.feelPreset === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      data-testid={`pvp-feel-${opt.id}`}
                      title={opt.hint}
                      onClick={() => updatePvpConfig({ feelPreset: opt.id })}
                      className={`py-2 px-1 rounded text-center border cursor-pointer transition-colors ${
                        active
                          ? 'bg-[#6b4616] border-[#f4c96b] text-[#fff4d4]'
                          : 'bg-[#0f2133] border-[#29435c] text-[#b8cde0] hover:border-[#d4a24c]/55'
                      }`}
                    >
                      <div className="font-bold text-[11px] leading-tight">
                        {opt.label.split(' ')[0]}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Row 2: Arena Stage Selector */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {PVP_ARENA_STAGES.map((stage) => {
              const active = pvpConfig.stageId === stage.id;
              return (
                <button
                  key={stage.id}
                  type="button"
                  data-testid={`pvp-stage-${stage.id}`}
                  onClick={() => updatePvpConfig({ stageId: stage.id })}
                  className={`px-3 py-2 rounded-lg border text-left cursor-pointer transition-colors ${
                    active
                      ? 'bg-[#17354c] border-[#f4c96b] text-[#fff6e5]'
                      : 'bg-[#0e1f30] border-[#274059] text-[#b8cde0] hover:border-[#d4a24c]/50'
                  }`}
                >
                  <div className="font-display font-bold text-xs tracking-wide">{stage.name}</div>
                  <div className="text-[10.5px] text-[#9ec7d8] mt-0.5">{stage.subtitle}</div>
                </button>
              );
            })}
          </div>

          {/* Row 3: Team A vs Team B Active Slots */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {/* Team A Slots */}
            <div className="nautical-card rounded-lg p-3 border border-[#4fd1c5]/40">
              <div className="flex items-center justify-between mb-2">
                <span className="font-display font-bold text-xs uppercase tracking-wider text-[#4fd1c5]">
                  Team A · Your Fighters ({teamSize})
                </span>
                <span className="text-[10px] font-mono-num text-[#9eb4c7]">
                  Click a slot, then pick style below
                </span>
              </div>
              <div className="space-y-1.5">
                {Array.from({ length: teamSize }, (_, idx) => {
                  const cid = pvpConfig.teamACrewIds[idx] ?? rosterTemplates[idx]?.id;
                  const member = rosterTemplates.find((c) => c.id === cid) ?? rosterTemplates[0];
                  const kit = getClassKitByStyle(resolveFightingStyle(member), db.classKits);
                  const isEditing = editingSlot.team === 'a' && safeSlotIndex === idx;
                  return (
                    <button
                      key={`team-a-${idx}`}
                      type="button"
                      data-testid={`pvp-slot-a-${idx}`}
                      onClick={() => setEditingSlot({ team: 'a', index: idx })}
                      className={`w-full px-3 py-2 rounded-md border text-left flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                        isEditing
                          ? 'bg-[#173b4f] border-[#4fd1c5] ring-1 ring-[#4fd1c5]/60'
                          : 'bg-[#0d1d2d] border-[#264159] hover:border-[#4fd1c5]/60'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="w-3 h-7 rounded-xs shrink-0 border border-white/25"
                          style={{ backgroundColor: member.appearance.coatColor }}
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[#f7eed9] truncate">
                            <span className="font-mono-num text-[#4fd1c5] mr-1.5">A{idx + 1}</span>
                            {member.name}
                          </div>
                          <div className="text-[10.5px] text-[#9ec7d8] truncate">
                            {kit.name} · {kit.resource.label}
                          </div>
                        </div>
                      </div>
                      <span className="font-mono-num text-[10px] text-[#e7be5d] shrink-0">
                        HP {Math.round(member.stats.maxHp * PVP_ARENA_HP_MULTIPLIER)} · SPD {member.stats.speed}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Team B Slots */}
            <div className="nautical-card rounded-lg p-3 border border-[#e05246]/45">
              <div className="flex items-center justify-between mb-2">
                <span className="font-display font-bold text-xs uppercase tracking-wider text-[#ff8a80]">
                  Team B · Opponents ({teamSize})
                </span>
                <span className="text-[10px] font-mono-num text-[#9eb4c7]">
                  {pvpConfig.opponentControl === 'local-2p'
                    ? 'Controlled by Player 2 in Turn-Based'
                    : 'Controlled by Rival Style AI'}
                </span>
              </div>
              <div className="space-y-1.5">
                {Array.from({ length: teamSize }, (_, idx) => {
                  const cid = pvpConfig.teamBCrewIds[idx] ?? rosterTemplates[(idx + teamSize) % rosterTemplates.length]?.id;
                  const member = rosterTemplates.find((c) => c.id === cid) ?? rosterTemplates[0];
                  const kit = getClassKitByStyle(resolveFightingStyle(member), db.classKits);
                  const isEditing = editingSlot.team === 'b' && safeSlotIndex === idx;
                  return (
                    <button
                      key={`team-b-${idx}`}
                      type="button"
                      data-testid={`pvp-slot-b-${idx}`}
                      onClick={() => setEditingSlot({ team: 'b', index: idx })}
                      className={`w-full px-3 py-2 rounded-md border text-left flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                        isEditing
                          ? 'bg-[#3d1c22] border-[#ff786b] ring-1 ring-[#ff786b]/60'
                          : 'bg-[#0d1d2d] border-[#264159] hover:border-[#ff786b]/60'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="w-3 h-7 rounded-xs shrink-0 border border-white/25"
                          style={{ backgroundColor: member.appearance.coatColor }}
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[#f7eed9] truncate">
                            <span className="font-mono-num text-[#ff8a80] mr-1.5">B{idx + 1}</span>
                            {member.name}
                          </div>
                          <div className="text-[10.5px] text-[#d6b7b2] truncate">
                            {kit.name} · {kit.resource.label}
                          </div>
                        </div>
                      </div>
                      <span className="font-mono-num text-[10px] text-[#e7be5d] shrink-0">
                        HP {Math.round(member.stats.maxHp * PVP_ARENA_HP_MULTIPLIER)} · SPD {member.stats.speed}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Row 4: All 8 Fighting Styles Picker Grid */}
          <div className="nautical-card rounded-lg p-3">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
              <div className="text-xs font-display font-bold uppercase tracking-wider text-[#f4c96b]">
                Assign Fighting Style to{' '}
                <span className={editingSlot.team === 'a' ? 'text-[#4fd1c5]' : 'text-[#ff8a80]'}>
                  {editingSlot.team === 'a' ? `Team A · Slot ${safeSlotIndex + 1}` : `Team B · Slot ${safeSlotIndex + 1}`}
                </span>
              </div>
              <div className="text-[10.5px] text-[#9ec7d8]">
                All 8 crew fighting styles unlocked · mirror matches supported
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
              {rosterTemplates.map((member) => {
                const styleId = resolveFightingStyle(member);
                const kit = getClassKitByStyle(styleId, db.classKits);
                const weapon = db.weapons.find((w) => w.id === member.weaponId);
                const isSelected = selectedSlotCrewId === member.id;
                return (
                  <button
                    key={member.id}
                    type="button"
                    data-testid={`pvp-pick-${member.id}`}
                    onClick={() => handleAssignFighter(member.id)}
                    className={`p-2.5 rounded-md border text-left cursor-pointer transition-colors ${
                      isSelected
                        ? editingSlot.team === 'a'
                          ? 'bg-[#183d52] border-[#4fd1c5]'
                          : 'bg-[#421f25] border-[#ff786b]'
                        : 'bg-[#0e1f30] border-[#264159] hover:border-[#d4a24c]/70'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-xs shrink-0"
                          style={{ backgroundColor: member.appearance.coatColor }}
                        />
                        <span className="text-xs font-bold text-[#f7eed9] truncate">
                          {member.name}
                        </span>
                      </div>
                      <span className="font-mono-num text-[9.5px] uppercase text-[#9ec7d8] shrink-0">
                        {kit.engagementBand.replace('-', ' ')}
                      </span>
                    </div>
                    <div className="text-[11px] font-semibold text-[#f4c96b] mt-1 truncate">
                      {kit.name}
                    </div>
                    <div className="text-[10px] text-[#9eb4c7] mt-0.5 truncate">
                      {weapon?.name ?? 'Weapon'} · {kit.resource.label}
                    </div>
                    <div className="flex items-center gap-2 mt-1.5 text-[10px] font-mono-num text-[#c7d8e6]">
                      <span className="text-[#f4c96b]">HP {Math.round(member.stats.maxHp * PVP_ARENA_HP_MULTIPLIER)}</span>
                      <span>STR {member.stats.strength}</span>
                      <span>SPD {member.stats.speed}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer CTA Bar */}
        <div className="px-4 sm:px-6 py-3 bg-[#0e1f30] border-t border-[#d4a24c]/35 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 shrink-0">
          <div className="text-xs text-[#b8cde0] font-mono-num truncate min-w-0">
            <strong className="text-[#f4c96b]">{pvpConfig.format.toUpperCase()}</strong>
            {' · '}
            {pvpConfig.combatMode === 'open-world' ? 'Open-World Action' : 'D&D Turn-Based'}
            {' · '}
            {pvpConfig.opponentControl === 'local-2p' ? 'Local 2P' : 'Rival AI'}
            {' · '}
            {COMBAT_FEEL_PRESETS[pvpConfig.feelPreset].label}
            <span className="hidden lg:inline text-[#7da3bc]">
              {' '}· Switch modes anytime mid-match
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => (pvpActive ? exitPvpArena(false) : closePvpLobby())}
              className="px-4 py-2.5 rounded-md text-xs font-semibold uppercase tracking-wider bg-[#122538] hover:bg-[#1a344d] text-[#c7d8e6] border border-[#d4a24c]/30 cursor-pointer whitespace-nowrap"
            >
              Back
            </button>
            <button
              type="button"
              data-testid="pvp-start-btn"
              onClick={() => startPvpMatch()}
              className="px-6 py-2.5 rounded-md font-display font-bold text-sm uppercase tracking-wider bg-[#c84236] hover:bg-[#dc4e41] text-[#fff6e5] border-2 border-[#f4c96b] shadow-[0_6px_18px_rgba(0,0,0,0.45)] flex items-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Start PvP Battle</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
