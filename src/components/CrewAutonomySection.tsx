import React, { useState } from 'react';
import {
  AlertTriangle,
  Brain,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Compass,
  Eye,
  EyeOff,
  Loader2,
  MapPin,
  MessageSquare,
  RotateCcw,
  Send,
  Shield,
  Sparkles,
} from 'lucide-react';
import { useGameStore } from '../game/store';
import { CREW_ORDER_LABELS, CrewOrderType } from '../game/crewAutonomy';
import { SEASON_PALETTES } from '../game/worldMath';
import { CrewAiFeedPanel } from './CrewAiFeedPanel';

export function CrewAutonomySection() {
  const db = useGameStore((s) => s.db);
  const currentIslandId = useGameStore((s) => s.currentIslandId);
  const crewAutonomy = useGameStore((s) => s.crewAutonomy);
  const islandStealthCover = useGameStore((s) => s.islandStealthCover);
  const stealthAlertLevel = useGameStore((s) => s.stealthAlertLevel);
  const crewAgentBusyId = useGameStore((s) => s.crewAgentBusyId);
  const crewRosterAiBusy = useGameStore((s) => s.crewRosterAiBusy);
  const crewAgentError = useGameStore((s) => s.crewAgentError);
  const activeTalkCrewId = useGameStore((s) => s.activeTalkCrewId);
  const crewDialogueHistory = useGameStore((s) => s.crewDialogueHistory);

  const issueCrewOrder = useGameStore((s) => s.issueCrewOrder);
  const recallCrewMember = useGameStore((s) => s.recallCrewMember);
  const triggerAutonomousBreakoffCheck = useGameStore((s) => s.triggerAutonomousBreakoffCheck);
  const evaluateCrewWithGemini = useGameStore((s) => s.evaluateCrewWithGemini);
  const evaluateFullCrewWithGemini = useGameStore((s) => s.evaluateFullCrewWithGemini);
  const talkToCrewWithGemini = useGameStore((s) => s.talkToCrewWithGemini);
  const openCrewTalk = useGameStore((s) => s.openCrewTalk);

  const [selectedZones, setSelectedZones] = useState<Record<string, string>>({});
  const [selectedOrders, setSelectedOrders] = useState<Record<string, CrewOrderType>>({});
  const [chatDraft, setChatDraft] = useState('');
  const [zonesExpanded, setZonesExpanded] = useState(false);

  const island = db.islands.find((i) => i.id === currentIslandId) ?? db.islands[0];
  const zones = island?.zones ?? [];
  const recruitedCompanions = db.crew.filter((c) => c.recruited && c.role !== 'captain');

  const stealthTone =
    stealthAlertLevel === 'hidden'
      ? 'text-[#4fd1c5]'
      : stealthAlertLevel === 'cautious'
        ? 'text-[#f4c96b]'
        : 'text-[#ff7b72]';

  const stealthBarColor =
    stealthAlertLevel === 'hidden'
      ? 'bg-[#2aa89c]'
      : stealthAlertLevel === 'cautious'
        ? 'bg-[#d4a24c]'
        : 'bg-[#dc4539]';

  const talkMember = recruitedCompanions.find((c) => c.id === activeTalkCrewId) ?? recruitedCompanions[0] ?? null;

  return (
    <div className="space-y-3" data-testid="crew-autonomy-section">
      {/* Island Stealth Cover & Seasonal District Overview */}
      <div className="nautical-card rounded-lg p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="font-display font-bold text-sm text-[#f7eed9] flex items-center gap-2">
              {stealthAlertLevel === 'compromised' ? (
                <Eye className="w-4 h-4 text-[#ff7b72]" />
              ) : (
                <EyeOff className="w-4 h-4 text-[#4fd1c5]" />
              )}
              Crew Autonomy, Field Orders & Stealth Cover
            </div>
            <div className="text-[11px] text-[#9ec7d8] mt-0.5">
              {island.name} ·{' '}
              <span className="text-[#f4c96b] font-semibold">
                {island.seasonProfile?.label ?? 'Grand Sea Climate'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {recruitedCompanions.length > 0 && (
              <button
                type="button"
                data-testid="ai-evaluate-roster-btn"
                disabled={crewRosterAiBusy || Boolean(crewAgentBusyId)}
                onClick={() => void evaluateFullCrewWithGemini()}
                className="px-3 py-1.5 rounded-md text-xs font-bold bg-[#4c2863] hover:bg-[#61337e] disabled:opacity-50 text-[#f5e6ff] border border-[#c084fc]/60 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                {crewRosterAiBusy ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Brain className="w-3.5 h-3.5" />
                )}
                <span>Evaluate Full Crew (AI)</span>
              </button>
            )}

            <div className="text-right font-mono-num">
              <div className="text-[10px] uppercase tracking-wider text-[#9eb4c7]">Party Stealth Cover</div>
              <div className={`text-sm font-bold ${stealthTone}`}>
                {islandStealthCover}% · {stealthAlertLevel.toUpperCase()}
              </div>
            </div>
          </div>
        </div>

        <div className="h-2 rounded-sm bg-[#09131e] overflow-hidden border border-[#d4a24c]/25">
          <div
            className={`h-full transition-all duration-300 ${stealthBarColor}`}
            style={{ width: `${islandStealthCover}%` }}
          />
        </div>

        {zones.length > 0 && (
          <div className="pt-0.5">
            <button
              type="button"
              onClick={() => setZonesExpanded((v) => !v)}
              aria-expanded={zonesExpanded}
              className="text-[11px] font-mono-num text-[#9ec7d8] hover:text-[#f7eed9] inline-flex items-center gap-1 cursor-pointer"
            >
              <MapPin className="w-3 h-3 text-[#4fd1c5]" />
              <span>
                {zonesExpanded ? 'Hide' : 'Show'} {zones.length} Island Districts &amp; Lures
              </span>
              {zonesExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
            {zonesExpanded && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-2">
                {zones.map((z) => (
                  <div
                    key={z.id}
                    className="rounded bg-[#0d1c2b] border border-[#d4a24c]/20 px-2.5 py-1.5 text-[11px]"
                  >
                    <div className="font-semibold text-[#f7eed9] truncate flex items-center gap-1">
                      <MapPin className="w-3 h-3 text-[#4fd1c5] shrink-0" />
                      <span className="truncate">{z.name}</span>
                    </div>
                    <div className="text-[10px] text-[#9ec7d8] flex items-center justify-between mt-0.5">
                      <span>{SEASON_PALETTES[z.season].label.split(' ')[0]}</span>
                      <span className="uppercase font-mono-num text-[#f4c96b]">Risk: {z.stealthRisk}</span>
                    </div>
                    <div className="text-[10px] text-[#b4c8d8] truncate mt-0.5">
                      Lures: {z.temptationTags.join(', ')}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {crewAgentError && (
          <div className="rounded bg-[#3b1518] border border-[#dc4539]/60 px-3 py-2 text-xs text-[#ffd2ce] flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 text-[#ff7b72]" />
            <span>{crewAgentError}</span>
          </div>
        )}
      </div>

      {/* Dedicated Live Crew AI Updates Feed (Break-offs, Loot Heists, Personal Quests, AI Scans) */}
      <CrewAiFeedPanel />

      {/* Autonomous Companion Command Cards */}
      {recruitedCompanions.length === 0 ? (
        <div className="nautical-card rounded-lg p-3.5 text-xs text-[#b4c8d8]">
          Recruit a crew member (like Kaelen Voss or Lyra Chord on Windward Cay) to issue split-off field orders, test break-off autonomy, and talk with Gemini Crew Agents.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {recruitedCompanions.map((member) => {
            const aut = crewAutonomy[member.id];
            if (!aut) return null;
            const zoneVal = selectedZones[member.id] ?? aut.targetZoneId ?? zones[0]?.id ?? '';
            const orderVal = selectedOrders[member.id] ?? 'scout-zone';
            const isBusy = crewAgentBusyId === member.id;
            const isSplit =
              aut.assignment === 'captain-order' || aut.assignment === 'autonomous-breakoff';
            const desireColor =
              aut.breakoffDesire >= 65
                ? 'text-[#ff8a80]'
                : aut.breakoffDesire >= 40
                  ? 'text-[#f4c96b]'
                  : 'text-[#4fd1c5]';

            return (
              <div
                key={member.id}
                data-testid={`autonomy-card-${member.id}`}
                className="nautical-card rounded-lg p-3 space-y-2.5 flex flex-col justify-between"
              >
                <div className="space-y-2">
                  {/* Name, Motive & Backstory Status */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-display font-bold text-sm text-[#f7eed9] truncate">
                        {member.name}{' '}
                        <span className="text-[11px] font-sans text-[#9ec7d8] uppercase">
                          · {aut.motiveTrait}
                        </span>
                      </div>
                      <div className="text-[11px] mt-0.5 flex items-center gap-1.5">
                        {aut.backstoryResolved ? (
                          <span className="text-[#4fd1c5] inline-flex items-center gap-1 font-semibold">
                            <CheckCircle2 className="w-3 h-3" /> Backstory Resolved
                          </span>
                        ) : (
                          <span className="text-[#ff9c7a] inline-flex items-center gap-1 font-semibold">
                            <AlertTriangle className="w-3 h-3" /> Unresolved Backstory (+Break-Off Risk)
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="text-right font-mono-num shrink-0">
                      <div className="text-[10px] uppercase text-[#9eb4c7]">Break-Off</div>
                      <div className={`text-sm font-bold ${desireColor}`}>{aut.breakoffDesire}%</div>
                    </div>
                  </div>

                  {/* Current Objective & Assignment Status */}
                  <div className="rounded bg-[#0d1c2b] border border-[#d4a24c]/20 p-2 space-y-1 text-[11px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="uppercase font-mono-num text-[10px] font-bold text-[#f4c96b]">
                        {aut.assignment === 'autonomous-breakoff'
                          ? 'SPLIT OFF (AUTONOMOUS)'
                          : aut.assignment === 'captain-order'
                            ? `CAPTAIN ORDER · ${CREW_ORDER_LABELS[aut.orderType]}`
                            : aut.assignment === 'returning'
                              ? 'RETURNING TO CREW'
                              : 'WITH CREW'}
                      </span>
                      {isSplit && (
                        <span className="font-mono-num text-[#4fd1c5] font-bold">
                          {aut.missionProgress}%
                        </span>
                      )}
                    </div>
                    <div className="text-[#e7dec8]">{aut.currentObjective}</div>
                    {isSplit && (
                      <div className="h-1.5 rounded-xs bg-[#08121c] overflow-hidden mt-1">
                        <div
                          className={`h-full transition-all duration-300 ${
                            aut.assignment === 'autonomous-breakoff' ? 'bg-[#f59e0b]' : 'bg-[#38bdf8]'
                          }`}
                          style={{ width: `${aut.missionProgress}%` }}
                        />
                      </div>
                    )}
                    <div className="text-[10px] italic text-[#9ec7d8] pt-0.5">“{aut.lastQuote}”</div>
                  </div>

                  {/* Personal Side Quest Box */}
                  <div className="rounded bg-[#122234] border border-[#2aa89c]/25 px-2.5 py-2 text-[11px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#9ef7ea] flex items-center gap-1 truncate">
                        <Compass className="w-3 h-3 shrink-0" />
                        {aut.personalQuest.title}
                      </span>
                      <span className="font-mono-num text-[10px] uppercase text-[#f4c96b] shrink-0">
                        {aut.personalQuest.status === 'completed'
                          ? 'DONE'
                          : `${aut.personalQuest.progress}%`}
                      </span>
                    </div>
                    <div className="text-[10.5px] text-[#bfd0de] mt-0.5">{aut.personalQuest.goal}</div>
                  </div>

                  {/* Google AI Studio Agent Greed / Loyalty / Side-Quest Trigger Breakdown */}
                  <div
                    data-testid={`ai-eval-panel-${member.id}`}
                    className="rounded bg-[#13192b] border border-[#c084fc]/30 px-2.5 py-2 space-y-1.5 text-[11px]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono-num text-[10px] uppercase tracking-wider text-[#d8b4fe] font-bold flex items-center gap-1">
                        <Brain className="w-3 h-3" />
                        AI Split-Off Assessment
                      </span>
                      <span
                        className={`font-mono-num text-[10px] font-bold uppercase ${
                          aut.lastAiEvaluation?.splitTriggerCategory === 'greed'
                            ? 'text-[#f4c96b]'
                            : aut.lastAiEvaluation?.splitTriggerCategory === 'loyalty-rift'
                              ? 'text-[#ff7b72]'
                              : aut.lastAiEvaluation?.splitTriggerCategory === 'personal-quest'
                                ? 'text-[#38bdf8]'
                                : 'text-[#4fd1c5]'
                        }`}
                      >
                        {aut.lastAiEvaluation
                          ? `TRIGGER: ${aut.lastAiEvaluation.splitTriggerCategory.replace('-', ' ')}`
                          : 'AWAITING AI SYNC'}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 font-mono-num text-[10px]">
                      <div>
                        <div className="flex justify-between text-[#b4c8d8]">
                          <span>Greed</span>
                          <span className="text-[#f4c96b] font-bold">
                            {aut.lastAiEvaluation?.greedScore ?? (aut.motiveTrait === 'greed' ? 72 : 30)}%
                          </span>
                        </div>
                        <div className="h-1 bg-[#0a1220] rounded-xs overflow-hidden mt-0.5">
                          <div
                            className="h-full bg-[#f4c96b]"
                            style={{
                              width: `${aut.lastAiEvaluation?.greedScore ?? (aut.motiveTrait === 'greed' ? 72 : 30)}%`,
                            }}
                          />
                        </div>
                      </div>
                      <div>
                        <div className="flex justify-between text-[#b4c8d8]">
                          <span>Loyalty Rift</span>
                          <span className="text-[#ff8a80] font-bold">
                            {aut.lastAiEvaluation?.loyaltyTension ?? Math.max(5, 100 - member.loyalty)}%
                          </span>
                        </div>
                        <div className="h-1 bg-[#0a1220] rounded-xs overflow-hidden mt-0.5">
                          <div
                            className="h-full bg-[#dc4539]"
                            style={{
                              width: `${aut.lastAiEvaluation?.loyaltyTension ?? Math.max(5, 100 - member.loyalty)}%`,
                            }}
                          />
                        </div>
                      </div>
                      <div>
                        <div className="flex justify-between text-[#b4c8d8]">
                          <span>Side Quest</span>
                          <span className="text-[#38bdf8] font-bold">
                            {aut.lastAiEvaluation?.personalQuestUrgency ??
                              (aut.personalQuest.status === 'completed' ? 8 : aut.backstoryResolved ? 32 : 76)}%
                          </span>
                        </div>
                        <div className="h-1 bg-[#0a1220] rounded-xs overflow-hidden mt-0.5">
                          <div
                            className="h-full bg-[#38bdf8]"
                            style={{
                              width: `${
                                aut.lastAiEvaluation?.personalQuestUrgency ??
                                (aut.personalQuest.status === 'completed' ? 8 : aut.backstoryResolved ? 32 : 76)
                              }%`,
                            }}
                          />
                        </div>
                      </div>
                    </div>

                    {aut.lastAiEvaluation && (
                      <div className="text-[10.5px] text-[#d5cae8] leading-snug">
                        {aut.lastAiEvaluation.reasoning}
                      </div>
                    )}
                  </div>
                </div>

                {/* Captain Field Order & Gemini AI Agent Controls */}
                <div className="space-y-2 pt-2 border-t border-[#d4a24c]/20">
                  <div className="grid grid-cols-2 gap-1.5">
                    <select
                      aria-label={`Target District for ${member.name}`}
                      value={zoneVal}
                      onChange={(e) =>
                        setSelectedZones((prev) => ({ ...prev, [member.id]: e.target.value }))
                      }
                      className="bg-[#0d1b29] border border-[#d4a24c]/35 rounded px-2 py-1 text-[11px] text-[#f5ebd6]"
                    >
                      {zones.map((z) => (
                        <option key={z.id} value={z.id}>
                          {z.name} ({z.season})
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label={`Order Type for ${member.name}`}
                      value={orderVal}
                      onChange={(e) =>
                        setSelectedOrders((prev) => ({
                          ...prev,
                          [member.id]: e.target.value as CrewOrderType,
                        }))
                      }
                      className="bg-[#0d1b29] border border-[#d4a24c]/35 rounded px-2 py-1 text-[11px] text-[#f5ebd6]"
                    >
                      <option value="scout-zone">Scout District</option>
                      <option value="gather-intel">Gather Intel</option>
                      <option value="steal-loot">Heist & Pilfer</option>
                      <option value="personal-quest">Personal Side Quest</option>
                      <option value="guard-ship">Guard Ship</option>
                      <option value="hold-stealth">Hold Stealth</option>
                    </select>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      data-testid={`dispatch-order-${member.id}`}
                      onClick={() => issueCrewOrder(member.id, orderVal, zoneVal)}
                      className="px-2.5 py-1.5 rounded text-[11px] font-bold bg-[#1a4966] hover:bg-[#236085] text-[#f5ebd6] border border-[#4fd1c5]/40 whitespace-nowrap cursor-pointer"
                    >
                      Dispatch Order
                    </button>

                    {(isSplit || aut.assignment === 'returning') && (
                      <button
                        type="button"
                        onClick={() => recallCrewMember(member.id)}
                        className="px-2.5 py-1.5 rounded text-[11px] font-bold bg-[#283645] hover:bg-[#35495e] text-[#f4c96b] inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" /> Recall
                      </button>
                    )}

                    <button
                      type="button"
                      data-testid={`ai-sync-${member.id}`}
                      disabled={isBusy}
                      onClick={() => void evaluateCrewWithGemini(member.id)}
                      className="px-2.5 py-1.5 rounded text-[11px] font-bold bg-[#4c2863] hover:bg-[#61337e] disabled:opacity-50 text-[#f5e6ff] border border-[#c084fc]/50 inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                    >
                      {isBusy ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Brain className="w-3 h-3" />
                      )}
                      AI Evaluate
                    </button>

                    <button
                      type="button"
                      data-testid={`talk-crew-${member.id}`}
                      onClick={() => openCrewTalk(member.id)}
                      className="px-2.5 py-1.5 rounded text-[11px] font-bold bg-[#1d4d47] hover:bg-[#26635b] text-[#d9fff9] inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                    >
                      <MessageSquare className="w-3 h-3" /> Talk
                    </button>

                    {!isSplit && aut.breakoffDesire >= 56 && (
                      <button
                        type="button"
                        data-testid={`test-temptation-${member.id}`}
                        onClick={() => triggerAutonomousBreakoffCheck(member.id, 0.05)}
                        title="Simulate temptation impulse check on this island"
                        className="px-2 py-1.5 rounded text-[11px] font-semibold bg-[#4d261a] hover:bg-[#693322] text-[#ffd4c2] inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                      >
                        <Sparkles className="w-3 h-3" /> Impulse Check
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Interactive Captain-to-Crew Gemini Dialogue & Order Negotiation */}
      {talkMember && (
        <div
          data-testid="crew-talk-console"
          className="nautical-card rounded-lg p-3.5 space-y-2.5 border border-[#4fd1c5]/40"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-display font-bold text-sm text-[#f7eed9] flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-[#4fd1c5]" />
              Captain’s Parley with {talkMember.name}
              <span className="text-[11px] font-sans text-[#9ec7d8]">
                ({talkMember.role} · Gemini Crew Agent)
              </span>
            </div>
            <div className="flex items-center gap-1.5 text-[11px]">
              <Shield className="w-3.5 h-3.5 text-[#f4c96b]" />
              <span className="text-[#c7d6e3]">Select Crewmate:</span>
              <select
                aria-label="Select crewmate to talk with"
                value={talkMember.id}
                onChange={(e) => openCrewTalk(e.target.value)}
                className="bg-[#0d1b29] border border-[#d4a24c]/40 rounded px-2 py-0.5 text-xs text-[#f5ebd6]"
              >
                {recruitedCompanions.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Dialogue Transcript */}
          <div className="rounded bg-[#0a1623] border border-[#d4a24c]/20 p-2.5 max-h-40 overflow-y-auto nautical-scroll space-y-2 text-xs">
            {(crewDialogueHistory[talkMember.id] ?? []).length === 0 ? (
              <div className="text-[#9ec7d8] italic">
                “{crewAutonomy[talkMember.id]?.lastQuote ?? 'What are your orders, Captain?'}” — Speak freely or propose a split-off assignment below.
              </div>
            ) : (
              (crewDialogueHistory[talkMember.id] ?? []).map((entry) => (
                <div
                  key={entry.id}
                  className={`rounded px-2.5 py-1.5 ${
                    entry.speaker === 'captain'
                      ? 'bg-[#1a2e42] text-[#f7eed9] ml-6'
                      : 'bg-[#122a2e] text-[#d8faf5] mr-6 border border-[#2aa89c]/30'
                  }`}
                >
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#f4c96b]">
                    {entry.speaker === 'captain' ? 'Captain Rowan' : talkMember.name}
                  </div>
                  <div className="mt-0.5">{entry.text}</div>
                  {entry.note && (
                    <div className="text-[10px] font-mono-num text-[#4fd1c5] mt-1">{entry.note}</div>
                  )}
                </div>
              ))
            )}
          </div>

          {/* Quick Prompt Starters */}
          <div className="flex flex-wrap gap-1.5">
            {[
              {
                label: 'Split off & scout high ground',
                text: `Split off and scout ${zones[zones.length - 1]?.name ?? 'the ridge'}, then rejoin us at the harbor.`,
                order: 'scout-zone' as CrewOrderType,
              },
              {
                label: 'Go settle your personal quest',
                text: `I trust you—go handle "${crewAutonomy[talkMember.id]?.personalQuest.title ?? 'your personal quest'}" and meet us back here.`,
                order: 'personal-quest' as CrewOrderType,
              },
              {
                label: 'Hands off the gold — hold stealth!',
                text: 'Keep your hands off the treasure chests for now and hold tight stealth with the crew.',
                order: 'hold-stealth' as CrewOrderType,
              },
            ].map((preset) => (
              <button
                key={preset.label}
                type="button"
                disabled={crewAgentBusyId === talkMember.id}
                onClick={() =>
                  void talkToCrewWithGemini(
                    talkMember.id,
                    preset.text,
                    preset.order,
                    selectedZones[talkMember.id] ?? zones[zones.length - 1]?.id,
                  )
                }
                className="px-2.5 py-1 rounded text-[11px] font-semibold bg-[#13283d] hover:bg-[#1c3a57] text-[#d6e8f5] border border-[#d4a24c]/30 whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                {preset.label}
              </button>
            ))}
          </div>

          {/* Custom Message Input */}
          <form
            className="flex items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (!chatDraft.trim() || crewAgentBusyId === talkMember.id) return;
              const msg = chatDraft.trim();
              setChatDraft('');
              void talkToCrewWithGemini(
                talkMember.id,
                msg,
                selectedOrders[talkMember.id],
                selectedZones[talkMember.id] ?? zones[0]?.id,
              );
            }}
          >
            <input
              type="text"
              value={chatDraft}
              onChange={(e) => setChatDraft(e.target.value)}
              placeholder={`Speak to ${talkMember.name} or negotiate an objective...`}
              className="flex-1 bg-[#0b1826] border border-[#d4a24c]/40 rounded px-3 py-1.5 text-xs text-[#f5ebd6] placeholder-[#7e98ad]"
            />
            <button
              type="submit"
              disabled={!chatDraft.trim() || crewAgentBusyId === talkMember.id}
              className="px-3 py-1.5 rounded text-xs font-bold bg-[#c84236] hover:bg-[#dc5043] disabled:opacity-40 text-[#fff6e5] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              {crewAgentBusyId === talkMember.id ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Send className="w-3.5 h-3.5" />
              )}
              Send
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
