import React, { useEffect, useRef } from 'react';
import { useMenuFocusNav } from '../hooks/useMenuFocusNav';
import {
  Footprints,
  Mountain,
  Shield,
  Sparkles,
  Swords,
  Utensils,
  SkipForward,
  Trophy,
  Skull,
  Clock,
  Wind,
  Flame,
  Anchor,
  Crosshair,
  Target,
  X,
} from 'lucide-react';
import { CrewRole, PowerData, resolveFightingStyle } from '../data/schema';
import { useGameStore } from '../game/store';
import { getActiveCombatant, getEffectiveDefense, getHeightAdvantage } from '../game/combatEngine';
import { BOSS_ENCOUNTER_SPECS, BOSS_ULTIMATE_STYLES } from '../game/bossEncounter';
import { createInitialClassResource, getClassKitByStyle } from '../game/openWorldCombat';
import { getFighterWoundState } from '../game/arenaMechanics';
import { CompactFoldableLog } from './CompactFoldableLog';
import {
  ClassResourceWidget,
  ClassStyleIdentityRow,
  STATUS_BADGE_STYLES,
} from './ClassStyleWidgets';

function formatEscapeClock(totalSeconds: number): string {
  const clamped = Math.max(0, Math.ceil(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function CombatHud() {
  const phase = useGameStore((s) => s.phase);
  const combat = useGameStore((s) => s.combat);
  const db = useGameStore((s) => s.db);
  const inventory = useGameStore((s) => s.inventory);

  const combatSelectTarget = useGameStore((s) => s.combatSelectTarget);
  const combatToggleMoveMode = useGameStore((s) => s.combatToggleMoveMode);
  const combatBeginTargeting = useGameStore((s) => s.combatBeginTargeting);
  const combatCancelTargeting = useGameStore((s) => s.combatCancelTargeting);
  const combatConfirmTarget = useGameStore((s) => s.combatConfirmTarget);
  const combatConfirmAoePoint = useGameStore((s) => s.combatConfirmAoePoint);
  const combatSetAoeHoverPoint = useGameStore((s) => s.combatSetAoeHoverPoint);
  const combatDash = useGameStore((s) => s.combatDash);
  const combatUseFood = useGameStore((s) => s.combatUseFood);
  const combatTriggerDeckHazard = useGameStore((s) => s.combatTriggerDeckHazard);
  const combatFirePreBoardingSwivel = useGameStore((s) => s.combatFirePreBoardingSwivel);
  const combatCutEnemyMastFlag = useGameStore((s) => s.combatCutEnemyMastFlag);
  const retreatFromBoarding = useGameStore((s) => s.retreatFromBoarding);
  const combatEndTurn = useGameStore((s) => s.combatEndTurn);
  const combatStepEnemy = useGameStore((s) => s.combatStepEnemy);
  const combatUseBossUltimate = useGameStore((s) => s.combatUseBossUltimate);
  const combatCloseAndApplyResult = useGameStore((s) => s.combatCloseAndApplyResult);
  const setCombatMode = useGameStore((s) => s.setCombatMode);
  const escapeState = useGameStore((s) => s.escapeState);
  const tickEscapeTimer = useGameStore((s) => s.tickEscapeTimer);
  const breakoutFromEscapeArena = useGameStore((s) => s.breakoutFromEscapeArena);
  const pvpActive = useGameStore((s) => s.pvpActive);
  const pvpConfig = useGameStore((s) => s.pvpConfig);
  const rematchPvp = useGameStore((s) => s.rematchPvp);
  const exitPvpArena = useGameStore((s) => s.exitPvpArena);

  const active = combat ? getActiveCombatant(combat) : null;
  const activeEscapeArena = escapeState?.activeArena ?? null;
  const hudRef = useRef<HTMLDivElement | null>(null);

  useMenuFocusNav({
    active: phase === 'combat' && Boolean(combat),
    containerRef: hudRef,
    orientation: 'grid',
    onCancel: () => {
      if (combat?.pendingAction) combatCancelTargeting();
    },
  });

  // Live escape clock keeps eating time during Escape Arena battles!
  useEffect(() => {
    if (phase !== 'combat' || !activeEscapeArena || !combat || combat.outcome !== 'ongoing') return;
    const id = window.setInterval(() => {
      tickEscapeTimer(1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [phase, activeEscapeArena, combat, tickEscapeTimer]);

  // Automatically execute Enemy AI turns after a readable 700ms beat (disabled in Local 2P PvP!)
  useEffect(() => {
    if (phase !== 'combat' || !combat || combat.outcome !== 'ongoing') return;
    if (combat.pvpOpponentControl === 'local-2p') return;
    if (!active || active.team !== 'enemy') return;
    const timer = window.setTimeout(() => {
      combatStepEnemy();
    }, 700);
    return () => window.clearTimeout(timer);
  }, [phase, combat, active, combatStepEnemy]);

  if (phase !== 'combat' || !combat || !active) return null;

  const isLocal2P = combat.pvpOpponentControl === 'local-2p';
  const isPartyTurn = (active.team === 'party' || isLocal2P) && combat.outcome === 'ongoing';
  const activeWeapon = active.weaponId ? db.weapons.find((w) => w.id === active.weaponId) : undefined;
  const activeStyle =
    active.fightingStyle ??
    (active.team === 'party'
      ? resolveFightingStyle({ role: (active.role as CrewRole) ?? 'captain' })
      : null);
  const activeKit = activeStyle ? getClassKitByStyle(activeStyle, db.classKits) : null;
  // Resolve powers strictly from the combatant's fighting-style kit order (signatures + burst)
  const activePowers: PowerData[] = activeKit
    ? [...activeKit.signaturePowerIds, activeKit.burstPowerId]
        .map((id) => db.powers.find((p) => p.id === id))
        .filter((p): p is PowerData => Boolean(p))
    : db.powers.filter((p) => active.skills.includes(p.id));
  const foodItems = pvpActive
    ? []
    : db.items.filter((i) => i.category === 'food' && (inventory[i.id] ?? 0) > 0);
  const selectedTarget = combat.combatants.find((c) => c.id === combat.selectedTargetId);
  const livingEnemies = combat.combatants.filter((c) => c.team !== active.team && c.hp > 0);
  const pendingAction = combat.pendingAction ?? null;
  const heightInfo = selectedTarget ? getHeightAdvantage(active, selectedTarget) : null;

  const bossRt = combat.bossEncounter ?? null;
  const bossCombatant = bossRt
    ? combat.combatants.find((c) => c.team === 'enemy' && c.isBoss)
    : null;
  const activeUltStyle = activeStyle ?? 'gomu';
  const activeUltSpec = BOSS_ULTIMATE_STYLES[activeUltStyle];

  return (
    <div
      ref={hudRef}
      className="fixed inset-0 z-30 pointer-events-none flex flex-col justify-between p-3 sm:p-4"
    >
      {/* TOP-CENTER: Boss Encounter Banner + Escape Clock Strip + BG3-Style Initiative & Turn Order Ribbon */}
      <div className="flex flex-col items-center gap-1.5">
        {bossRt && bossCombatant && bossCombatant.hp > 0 && (() => {
          const spec = BOSS_ENCOUNTER_SPECS[bossRt.specId];
          const phaseSpec = spec?.phases[bossRt.phaseIndex - 1];
          const hpPct = Math.max(0, Math.min(100, Math.round((bossCombatant.hp / bossCombatant.maxHp) * 100)));
          const staggerPct = Math.max(
            0,
            Math.min(100, Math.round((bossRt.staggerGauge / Math.max(1, bossRt.staggerMax)) * 100)),
          );
          const isBroken = bossRt.breakWindowRemaining > 0;
          return (
            <div
              data-testid="tb-boss-banner"
              className="pointer-events-auto nautical-panel rounded-lg px-3.5 py-2 flex flex-col gap-1.5 border border-[#f4c96b]/70 w-[94vw] sm:w-[460px] max-w-[96vw]"
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <span
                    data-testid="tb-boss-phase-badge"
                    className={`px-1.5 py-0.5 rounded-xs font-mono-num text-[10px] font-bold uppercase ${
                      bossRt.phaseIndex === 3
                        ? 'bg-[#7f1d1d] text-[#fef08a] border border-[#facc15]'
                        : bossRt.phaseIndex === 2
                          ? 'bg-[#78350f] text-[#fde68a] border border-[#f59e0b]'
                          : 'bg-[#451a1a] text-[#fecaca] border border-[#ef4444]'
                    }`}
                  >
                    [P{bossRt.phaseIndex}]
                  </span>
                  <span className="font-display font-bold text-[#fff5dd]">
                    {bossCombatant.name}
                  </span>
                </div>
                <span className="font-mono-num text-[10px] text-[#f4c96b]">
                  {phaseSpec?.name ?? `Phase ${bossRt.phaseIndex}`} · AC {getEffectiveDefense(bossCombatant)}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 items-center">
                <div>
                  <div className="h-2 rounded-sm bg-[#09131e] overflow-hidden border border-[#d4a24c]/30">
                    <div
                      className={`h-full transition-all duration-150 ${
                        bossRt.phaseIndex === 3
                          ? 'bg-[#facc15]'
                          : bossRt.phaseIndex === 2
                            ? 'bg-[#f59e0b]'
                            : 'bg-[#e05246]'
                      }`}
                      style={{ width: `${hpPct}%` }}
                    />
                  </div>
                  <div className="text-[10px] font-mono-num text-[#d8cbb0] mt-0.5">
                    HP {Math.ceil(bossCombatant.hp)}/{bossCombatant.maxHp}
                  </div>
                </div>
                <div>
                  <div className="h-2 rounded-sm bg-[#09131e] overflow-hidden border border-[#38bdf8]/35">
                    <div
                      className="h-full bg-[#38bdf8] transition-all duration-150"
                      style={{ width: `${staggerPct}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[10px] font-mono-num text-[#9ec7d8] mt-0.5">
                    <span>
                      {isBroken ? 'BREAK! (Turn Skipped)' : `Poise ${Math.round(bossRt.staggerGauge)}/${bossRt.staggerMax}`}
                    </span>
                    <span className="text-[#fde047]">Ult {Math.round(bossRt.ultimateMeter)}%</span>
                  </div>
                </div>
              </div>

              {bossRt.activeTelegraph && (
                <div
                  data-testid="tb-boss-telegraph-banner"
                  className="px-2 py-1 rounded bg-[#5c1614] border border-[#ff5b49] text-[#ffe4e6] text-[10.5px] font-mono-num font-bold"
                >
                  INCOMING: {bossRt.activeTelegraph.name} — Move crew out of marked floor zone!
                </div>
              )}
            </div>
          );
        })()}
        {activeEscapeArena && escapeState && (
          <div
            data-testid="combat-escape-banner"
            className="pointer-events-auto nautical-panel rounded-lg px-3.5 py-2 flex flex-wrap items-center justify-center gap-3 border-[#e05246] max-w-[96vw]"
          >
            <div className="flex items-center gap-2 font-mono-num text-xs font-bold text-[#ff8a80]">
              <Clock className="w-4 h-4 text-[#f4c96b]" />
              <span>ESCAPE CLOCK {formatEscapeClock(escapeState.timeRemainingSeconds)}</span>
            </div>
            <span aria-hidden="true" className="text-[#5e7488]">·</span>
            <span className="text-xs font-mono-num text-[#f7eed9]">
              -{activeEscapeArena.roundTimePenalty}s / round
            </span>
            <button
              type="button"
              data-testid="escape-arena-breakout-btn"
              onClick={() => breakoutFromEscapeArena()}
              className="px-3 py-1 rounded-md text-xs font-bold flex items-center gap-1.5 bg-[#2a1920] hover:bg-[#3f222e] text-[#ffd4ce] border border-[#e05246]/70 cursor-pointer whitespace-nowrap"
            >
              <Wind className="w-3.5 h-3.5 text-[#4fd1c5]" />
              <span>Break Out &amp; Run (-{activeEscapeArena.breakoutPenalty}s)</span>
            </button>
          </div>
        )}

        {combat.arenaKind === 'ship-deck' && (
          <div
            data-testid="combat-boarding-banner"
            className="pointer-events-auto nautical-panel rounded-lg px-3.5 py-1.5 flex flex-wrap items-center justify-center gap-2.5 border-[#4fd1c5] max-w-[96vw]"
          >
            <div className="flex items-center gap-1.5">
              <Swords className="w-3.5 h-3.5 text-[#f4c96b] shrink-0" />
              <span className="font-display font-bold text-xs uppercase tracking-wider text-[#4fd1c5]">
                Enemy Deck Skirmish · {combat.boardingShipName ?? combat.encounterName}
              </span>
            </div>
            {combat.boardingMeta && combat.boardingMeta.enemyHpPenaltyPct > 0 && (
              <>
                <span aria-hidden="true" className="text-[#5e7488]">·</span>
                <span className="font-mono-num text-[11px] font-semibold text-[#f4c96b]">
                  Barrage Softened (-{combat.boardingMeta.enemyHpPenaltyPct}% Enemy HP · +{combat.boardingMeta.partyInitiativeBonus} Init)
                </span>
              </>
            )}
            <span aria-hidden="true" className="text-[#5e7488]">·</span>
            <span className="font-mono-num text-[11px] text-[#f7eed9]">
              Defenders {combat.combatants.filter((c) => c.team === 'enemy' && c.hp > 0).length}/
              {combat.combatants.filter((c) => c.team === 'enemy').length}
            </span>
            {typeof combat.boardingMeta?.enemyMorale === 'number' && (
              <>
                <span aria-hidden="true" className="text-[#5e7488]">·</span>
                <span className="font-mono-num text-[11px] text-[#ffbe3b]">
                  Morale {combat.boardingMeta.enemyMorale}%
                </span>
              </>
            )}
            {combat.outcome === 'ongoing' && (combat.boardingMeta?.preBoardingSwivelShots ?? 0) > 0 && (
              <button
                type="button"
                data-testid="boarding-pre-swivel-btn"
                onClick={() => combatFirePreBoardingSwivel()}
                className="px-2.5 py-0.5 rounded text-[11px] font-bold bg-[#8c4314] hover:bg-[#ad5419] text-[#fff6e5] border border-[#ffbe3b]/70 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <Flame className="w-3 h-3" />
                <span>Swivel Shot ({combat.boardingMeta?.preBoardingSwivelShots})</span>
              </button>
            )}
            {combat.outcome === 'ongoing' &&
              combat.boardingMeta?.flagCutRequired &&
              !combat.boardingMeta?.flagCutDone && (
                <button
                  type="button"
                  data-testid="boarding-cut-flag-btn"
                  onClick={() => combatCutEnemyMastFlag()}
                  className="px-2.5 py-0.5 rounded text-[11px] font-bold bg-[#d4a24c] hover:bg-[#e5b660] text-[#0c1a27] border border-[#fff1c2] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <Swords className="w-3 h-3" />
                  <span>Cut Enemy Flag</span>
                </button>
              )}
            {combat.outcome === 'ongoing' && (
              <button
                type="button"
                data-testid="boarding-retreat-btn"
                onClick={() => retreatFromBoarding()}
                className="px-2.5 py-0.5 rounded text-[11px] font-semibold bg-[#2a1920] hover:bg-[#3f222e] text-[#ffd4ce] border border-[#e05246]/60 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <Anchor className="w-3 h-3" />
                <span>Cut Lines &amp; Retreat</span>
              </button>
            )}
          </div>
        )}

        <div className="pointer-events-auto nautical-panel rounded-lg px-3 py-2 flex flex-wrap items-center justify-center gap-2 max-w-[96vw]">
          <div className="pr-2 border-r border-[#d4a24c]/30 flex flex-wrap items-center gap-2">
            <div>
              <div className="font-display font-bold text-xs text-[#f4c96b] uppercase tracking-wider">
                {combat.encounterName}
              </div>
              <div className="text-[10px] font-mono-num text-[#9ec7d8]">
                Round {combat.round} ·{' '}
                {combat.isPvp ? (
                  <span className={active.team === 'party' ? 'text-[#4fd1c5] font-bold' : 'text-[#ff8a80] font-bold'}>
                    {active.team === 'party'
                      ? 'TEAM A'
                      : isLocal2P
                        ? 'TEAM B (P2)'
                        : 'TEAM B (AI)'}
                  </span>
                ) : (
                  'Turn'
                )}
                : {active.name}
              </div>
            </div>
            {!activeEscapeArena && combat.arenaKind !== 'ship-deck' && (
              <button
                type="button"
                data-testid="switch-to-open-world-btn"
                onClick={() => setCombatMode('open-world')}
                className="px-2 py-1 rounded text-[10px] font-bold uppercase tracking-wider bg-[#1a344c] hover:bg-[#264c6e] text-[#f4c96b] border border-[#d4a24c]/50 cursor-pointer shrink-0 whitespace-nowrap"
              >
                Open-World
              </button>
            )}
            {pvpActive && (
              <div className="flex items-center gap-1">
                {(combat.powerUps?.length ?? 0) > 0 && (
                  <span
                    data-testid="tb-arena-powerups-badge"
                    className="px-2 py-1 rounded text-[10px] font-mono-num font-bold uppercase bg-[#1b2d42] text-[#fef08a] border border-[#facc15]/60 inline-flex items-center gap-1 shrink-0 whitespace-nowrap"
                  >
                    <Sparkles className="w-3 h-3 text-[#facc15]" />
                    <span>
                      {combat.powerUps?.length} Power-Up
                      {combat.powerUps?.length === 1 ? '' : 's'}
                    </span>
                  </span>
                )}
                <button
                  type="button"
                  data-testid="pvp-tb-rematch-btn"
                  onClick={() => rematchPvp()}
                  className="px-2 py-1 rounded text-[10px] font-bold uppercase tracking-wider bg-[#142a40] hover:bg-[#1e3d5c] text-[#f4c96b] border border-[#d4a24c]/40 cursor-pointer shrink-0 whitespace-nowrap"
                >
                  Rematch
                </button>
                <button
                  type="button"
                  data-testid="pvp-tb-setup-btn"
                  onClick={() => exitPvpArena(true)}
                  className="px-2 py-1 rounded text-[10px] font-bold uppercase tracking-wider bg-[#142a40] hover:bg-[#1e3d5c] text-[#4fd1c5] border border-[#4fd1c5]/40 cursor-pointer shrink-0 whitespace-nowrap"
                >
                  Setup
                </button>
                <button
                  type="button"
                  data-testid="pvp-tb-exit-btn"
                  onClick={() => exitPvpArena(false)}
                  className="px-2 py-1 rounded text-[10px] font-bold uppercase tracking-wider bg-[#2a1920] hover:bg-[#3f222e] text-[#ff8a80] border border-[#e05246]/50 cursor-pointer shrink-0 whitespace-nowrap"
                >
                  Exit
                </button>
              </div>
            )}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto max-w-[70vw] nautical-scroll">
            {combat.combatants.map((c) => {
              const isCurrent = c.id === active.id;
              const isSelected = c.id === combat.selectedTargetId;
              const isOpposing = c.team !== active.team;
              const dead = c.hp <= 0;
              return (
                <button
                  key={c.id}
                  type="button"
                  disabled={dead}
                  onClick={() => {
                    if (!isOpposing) return;
                    if (pendingAction?.kind === 'direct') {
                      combatConfirmTarget(c.id);
                    } else if (pendingAction?.kind === 'aoe') {
                      combatConfirmAoePoint(c.position.x, c.position.z);
                    } else {
                      combatSelectTarget(c.id);
                    }
                  }}
                  className={`px-2.5 py-1 rounded-md text-left border transition-colors shrink-0 ${
                    dead
                      ? 'opacity-40 bg-[#101820] border-[#404b56]'
                      : isCurrent
                        ? 'bg-[#1c3d52] border-[#3be3cf] text-[#fff]'
                        : isSelected
                          ? 'bg-[#421e24] border-[#ff5f52] text-[#fff]'
                          : c.team === 'party'
                            ? `bg-[#16283b] border-[#d4a24c]/40 text-[#f5ebd6] ${isOpposing ? 'cursor-pointer hover:border-[#4fd1c5]' : ''}`
                            : `bg-[#2a1c24] border-[#c84236]/50 text-[#f5ebd6] ${isOpposing ? 'cursor-pointer hover:border-[#ff7c6e]' : ''}`
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
                    <span className="truncate max-w-[100px]">{c.name}</span>
                    <span className="font-mono-num text-[10px] text-[#e7be5d]">Init {c.initiative}</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-[10px] font-mono-num mt-0.5">
                    <span className={c.team === 'party' ? 'text-[#4fd1c5]' : 'text-[#f28479]'}>
                      HP {c.hp}/{c.maxHp}
                    </span>
                    <span className="text-[#9eb4c7]">AC {getEffectiveDefense(c)}</span>
                    {c.inCover && <Shield className="w-3 h-3 text-[#e7be5d]" />}
                    {(() => {
                      if (dead) return null;
                      const w = getFighterWoundState(c.hp, c.maxHp);
                      if (w.tier !== 'bloodied' && w.tier !== 'critical') return null;
                      return (
                        <span
                          className="px-1 rounded-xs text-[8px] font-bold uppercase text-white"
                          style={{ backgroundColor: w.badgeColor }}
                        >
                          {w.label}
                        </span>
                      );
                    })()}
                  </div>
                  {(c.statuses.length > 0 || (c.activeBuffs?.length ?? 0) > 0) && (
                    <div className="flex flex-wrap gap-0.5 mt-0.5">
                      {c.statuses.slice(0, 3).map((st) => {
                        const meta = STATUS_BADGE_STYLES[st.id];
                        return (
                          <span
                            key={st.id}
                            className={`px-1 rounded-xs border text-[8px] font-mono-num font-bold ${meta.cls}`}
                          >
                            {meta.label} {st.turnsLeft}t
                          </span>
                        );
                      })}
                      {(c.activeBuffs ?? []).map((buff) => (
                        <span
                          key={buff.kind}
                          className="px-1 rounded-xs border text-[8px] font-mono-num font-bold text-[#09131e]"
                          style={{ backgroundColor: buff.color, borderColor: '#ffffffaa' }}
                        >
                          {buff.label} {buff.turnsLeft}t
                        </span>
                      ))}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* MIDDLE-RIGHT: Foldable Tactical Dice Log (keeps 3D combat / ship-deck arena open) */}
      <div className="self-end">
        <CompactFoldableLog
          title="Tactical Dice Log"
          testId="combat-dice-log"
          maxWidthClass="w-[290px] sm:w-[340px]"
          items={[...combat.diceFeed].reverse().map((entry) => ({
            id: entry.id,
            tag: `${entry.actorName.split(' ')[0]} · ${entry.label}`,
            text: entry.detail,
            tone: entry.isCrit
              ? 'gold'
              : entry.isMiss
                ? 'muted'
                : entry.damage
                  ? 'crimson'
                  : 'teal',
          }))}
        />
      </div>

      {/* BOTTOM-CENTER: BG3 Tactical Action Bar */}
      {combat.outcome === 'ongoing' && (
        <div className="self-center pointer-events-auto nautical-panel rounded-lg px-3.5 py-2.5 w-full max-w-[920px]">
          {/* Resource Pips Row: Fighter Identity, Class Resource, Movement, Action, Bonus, Reaction */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 mb-2 border-b border-[#d4a24c]/25 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-display font-bold text-[#f7eed9]">{active.name}</span>
              {activeKit && (
                <ClassStyleIdentityRow role={active.role ?? activeKit.defaultShipRole} kit={activeKit} compact />
              )}
              {activeKit && (
                <ClassResourceWidget
                  resource={active.classResource ?? createInitialClassResource(activeKit)}
                  compact
                />
              )}
              <span className="px-2 py-0.5 rounded bg-[#142c40] font-mono-num text-[11px] text-[#4fd1c5]">
                Move: {active.movementLeft}m
              </span>
              <span
                className={`px-2 py-0.5 rounded font-mono-num text-[11px] ${
                  active.actionAvailable
                    ? 'bg-[#21574e] text-[#b4fff2]'
                    : 'bg-[#1a222b] text-[#708090] line-through'
                }`}
              >
                Action
              </span>
              <span
                className={`px-2 py-0.5 rounded font-mono-num text-[11px] ${
                  active.bonusAvailable
                    ? 'bg-[#69481c] text-[#ffe1a6]'
                    : 'bg-[#1a222b] text-[#708090] line-through'
                }`}
              >
                Bonus
              </span>
              <span
                className={`px-2 py-0.5 rounded font-mono-num text-[11px] ${
                  active.reactionAvailable
                    ? 'bg-[#3c2a54] text-[#dec4ff]'
                    : 'bg-[#1a222b] text-[#708090] line-through'
                }`}
              >
                Reaction
              </span>
              {active.riposteArmed && (
                <span className="px-2 py-0.5 rounded font-mono-num text-[10.5px] font-bold bg-[#3b1c54] border border-[#c084fc] text-[#f3e8ff]">
                  RIPOSTE ARMED
                </span>
              )}
              {(active.activeBuffs ?? []).map((buff) => (
                <span
                  key={buff.kind}
                  data-testid={`tb-active-buff-${buff.kind}`}
                  className="px-2 py-0.5 rounded font-mono-num text-[10.5px] font-bold uppercase text-[#09131e] border border-white/60"
                  style={{ backgroundColor: buff.color }}
                >
                  {buff.label} {buff.turnsLeft}t
                </span>
              ))}
            </div>

            <div className="flex items-center gap-2 text-[11px] font-mono-num">
              {selectedTarget && (
                <span className="text-[#f28479]">
                  Target: <strong>{selectedTarget.name}</strong> (AC {getEffectiveDefense(selectedTarget)})
                </span>
              )}
              {heightInfo?.hasAdvantage && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#21574e] text-[#b4fff2]">
                  <Mountain className="w-3 h-3" /> High Ground +2
                </span>
              )}
              {active.inCover && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#364d2e] text-[#d6f5c9]">
                  <Shield className="w-3 h-3" /> Cover +3 AC
                </span>
              )}
            </div>
          </div>

          {/* Explicit D&D Targeting Prompt (Direct-Hit Enemy Selection OR AoE Area Landing Placement) */}
          {isPartyTurn && pendingAction && (
            <div
              data-testid="combat-targeting-banner"
              className="mb-2.5 rounded-md px-3 py-2 bg-[#1a2232] border border-[#f4c96b] flex flex-wrap items-center justify-between gap-2"
            >
              <div className="flex items-center gap-2 text-xs">
                {pendingAction.kind === 'aoe' ? (
                  <Target className="w-4 h-4 text-[#ff8b3d] shrink-0" />
                ) : (
                  <Crosshair className="w-4 h-4 text-[#ff5f52] shrink-0" />
                )}
                <div>
                  <div className="font-bold text-[#fff3d6]">
                    {pendingAction.kind === 'aoe'
                      ? `Place ${pendingAction.label} Area (${pendingAction.aoeRadius.toFixed(1)}m Blast)`
                      : `Select Target for ${pendingAction.label}`}
                  </div>
                  <div className="text-[10.5px] text-[#b4c8d8]">
                    {pendingAction.kind === 'aoe'
                      ? 'Click anywhere on the 3D battlefield floor to drop the AoE blast, or quick-aim on a foe:'
                      : 'Click an enemy in the 3D arena, top ribbon, or choose a target below:'}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {livingEnemies.map((enemy) => {
                  const dist = Math.hypot(
                    active.position.x - enemy.position.x,
                    active.position.z - enemy.position.z,
                  );
                  const inReach = dist <= pendingAction.range + active.movementLeft;
                  const enemiesCaughtIfCentered =
                    pendingAction.kind === 'aoe'
                      ? livingEnemies.filter(
                          (other) =>
                            Math.hypot(
                              other.position.x - enemy.position.x,
                              other.position.z - enemy.position.z,
                            ) <=
                            pendingAction.aoeRadius + 0.35,
                        ).length
                      : 1;
                  return (
                    <button
                      key={enemy.id}
                      type="button"
                      data-testid={`combat-target-pick-${enemy.id}`}
                      onMouseEnter={() => {
                        if (pendingAction.kind === 'aoe') {
                          combatSetAoeHoverPoint({ x: enemy.position.x, z: enemy.position.z });
                        }
                      }}
                      onClick={() =>
                        pendingAction.kind === 'aoe'
                          ? combatConfirmAoePoint(enemy.position.x, enemy.position.z)
                          : combatConfirmTarget(enemy.id)
                      }
                      className={`px-2.5 py-1 rounded text-[11px] font-bold font-mono-num cursor-pointer border transition-colors ${
                        inReach
                          ? pendingAction.kind === 'aoe'
                            ? 'bg-[#6e2f14] hover:bg-[#8a3c1a] text-[#fff2d6] border-[#ffae42]'
                            : 'bg-[#7d2320] hover:bg-[#9c2c28] text-[#fff2e6] border-[#f4c96b]'
                          : 'bg-[#1a2430] text-[#8fa4b8] border-[#425569]'
                      }`}
                    >
                      {enemy.name} · {dist.toFixed(1)}m
                      {pendingAction.kind === 'aoe'
                        ? ` (${enemiesCaughtIfCentered} hit)`
                        : ` · AC ${getEffectiveDefense(enemy)}`}
                    </button>
                  );
                })}
                <button
                  type="button"
                  data-testid="combat-cancel-target-btn"
                  onClick={() => combatCancelTargeting()}
                  className="px-2 py-1 rounded text-[11px] font-semibold bg-[#132130] hover:bg-[#1e3247] text-[#c7d8e6] border border-[#d4a24c]/35 inline-flex items-center gap-1 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                  Cancel
                </button>
              </div>
            </div>
          )}

          {/* Action Buttons Row */}
          {isPartyTurn ? (
            <div className="flex flex-wrap items-center gap-1.5">
              {/* Primary Weapon Attack (Direct-Hit -> enters Target Selection) */}
              <button
                type="button"
                data-testid="combat-weapon-attack-btn"
                disabled={!active.actionAvailable || livingEnemies.length === 0}
                onClick={() =>
                  pendingAction && pendingAction.powerId === null
                    ? combatCancelTargeting()
                    : combatBeginTargeting(undefined)
                }
                className={`px-3 py-2 rounded-md text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-40 text-[#fff6e5] border ${
                  pendingAction && pendingAction.powerId === null
                    ? 'bg-[#e35a4b] border-[#ffffff] ring-1 ring-[#f4c96b]'
                    : 'bg-[#c84236] hover:bg-[#dc5144] border-[#f2cf72]'
                }`}
              >
                <Swords className="w-3.5 h-3.5" />
                <span>
                  {activeWeapon?.name ?? 'Weapon Strike'} ({activeWeapon?.damageDice ?? active.attackDice}
                  {activeWeapon?.fusedBonusDamage ? `+${activeWeapon.fusedBonusDamage}` : ''})
                </span>
              </button>

              {/* Powers (Kit-Authored Signatures & Burst with Resource Cost & Cooldown Turns) */}
              {activePowers.map((pwr) => {
                const isBonus = pwr.actionType === 'bonus';
                const isAoe = Boolean(pwr.aoeRadius && pwr.aoeRadius > 0);
                const isPendingThis = pendingAction?.powerId === pwr.id;
                const cdTurns = active.powerCooldowns?.[pwr.id] ?? 0;
                const resCost = pwr.turnBased?.resourceCost ?? 0;
                const lackRes =
                  resCost > 0 &&
                  active.classResource !== undefined &&
                  active.classResource.value < resCost;
                const canUse =
                  cdTurns <= 0 &&
                  !lackRes &&
                  (isBonus ? active.bonusAvailable : active.actionAvailable) &&
                  active.stamina >= pwr.staminaCost;
                return (
                  <button
                    key={pwr.id}
                    type="button"
                    data-testid={`combat-power-${pwr.id}`}
                    disabled={!canUse}
                    onClick={() =>
                      isPendingThis ? combatCancelTargeting() : combatBeginTargeting(pwr.id)
                    }
                    title={`${pwr.description}${resCost > 0 && activeKit ? ` · Cost: ${resCost} ${activeKit.resource.label}` : ''}`}
                    className={`px-2.5 py-2 rounded-md text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-40 border ${
                      isPendingThis
                        ? 'bg-[#7d3816] border-[#ffd166] text-[#fff6e5] ring-1 ring-[#ffd166]'
                        : pwr.kitSlot === 'burst'
                          ? 'bg-[#5c3012] hover:bg-[#753e18] border-[#f4c96b]/70 text-[#fff0cc]'
                          : isBonus
                            ? 'bg-[#4f3918] hover:bg-[#694d21] border-[#e7be5d]/60 text-[#ffebc2]'
                            : 'bg-[#193b52] hover:bg-[#23506e] border-[#4fd1c5]/50 text-[#e1f9ff]'
                    }`}
                  >
                    {isAoe ? (
                      <Target className="w-3.5 h-3.5 text-[#ffae42]" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5" />
                    )}
                    <span>{pwr.name}</span>
                    {isAoe && (
                      <span className="text-[9.5px] font-mono-num px-1 py-0.2 rounded bg-[#5c250e] text-[#ffd166]">
                        AoE {pwr.aoeRadius}m
                      </span>
                    )}
                    {resCost > 0 && (
                      <span className="text-[9.5px] font-mono-num px-1 rounded bg-[#0c1a27] text-[#f4c96b]">
                        {resCost} {activeKit?.resource.label.split(' ')[0]}
                      </span>
                    )}
                    <span className="text-[10px] font-mono-num opacity-80">
                      {cdTurns > 0 ? `CD ${cdTurns}t` : `(${pwr.staminaCost} STA)`}
                    </span>
                  </button>
                );
              })}

              {/* Move Mode & Dash */}
              <button
                type="button"
                disabled={active.movementLeft < 0.5}
                onClick={() => combatToggleMoveMode()}
                className={`px-2.5 py-2 rounded-md text-xs font-semibold flex items-center gap-1.5 cursor-pointer border disabled:opacity-40 ${
                  combat.moveMode
                    ? 'bg-[#2aa89c] text-[#091926] border-[#ffffff]'
                    : 'bg-[#152a3f] hover:bg-[#1f3b57] text-[#e5d8bc] border-[#d4a24c]/40'
                }`}
              >
                <Footprints className="w-3.5 h-3.5" />
                <span>
                  {combat.moveMode
                    ? (combat.powerUps?.length ?? 0) > 0
                      ? 'Click Floor or Power-Up...'
                      : 'Click Arena Floor...'
                    : 'Move'}
                </span>
              </button>

              <button
                type="button"
                disabled={!active.actionAvailable}
                onClick={() => combatDash()}
                className="px-2.5 py-2 rounded-md text-xs font-semibold cursor-pointer bg-[#152a3f] hover:bg-[#1f3b57] disabled:opacity-40 text-[#e5d8bc] border border-[#d4a24c]/40"
              >
                Dash
              </button>

              {/* Interactive Ship-Deck Boarding Hazards (Powder Kegs & Rail Swivel Grapeshot) */}
              {combat.arenaKind === 'ship-deck' &&
                (combat.boardingMeta?.deckHazards ?? [])
                  .filter((h) => !h.used)
                  .map((hz) => (
                    <button
                      key={hz.id}
                      type="button"
                      data-testid={`deck-hazard-${hz.id}`}
                      disabled={!active.bonusAvailable && !active.actionAvailable}
                      onClick={() => combatTriggerDeckHazard(hz.id)}
                      title={`${hz.label} (${hz.damageDice} AoE damage on enemy deck)`}
                      className={`px-2.5 py-2 rounded-md text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-40 border whitespace-nowrap ${
                        hz.kind === 'powder-keg'
                          ? 'bg-[#6e241b] hover:bg-[#8a2e22] border-[#ff7a45]/75 text-[#fff0e5]'
                          : 'bg-[#1a495c] hover:bg-[#236078] border-[#4fd1c5]/70 text-[#e0fbff]'
                      }`}
                    >
                      <Flame className="w-3.5 h-3.5 text-[#f4c96b]" />
                      <span>
                        {hz.kind === 'powder-keg' ? 'Powder Keg' : 'Swivel Shot'} ({hz.damageDice})
                      </span>
                    </button>
                  ))}

              {/* Eat Cooked Meal (Bonus Action) */}
              {foodItems[0] && (
                <button
                  type="button"
                  disabled={!active.bonusAvailable}
                  onClick={() => combatUseFood(foodItems[0].id)}
                  className="px-2.5 py-2 rounded-md text-xs font-semibold flex items-center gap-1.5 cursor-pointer bg-[#234737] hover:bg-[#2d5e48] disabled:opacity-40 text-[#d4ffea] border border-[#4fd1c5]/40"
                >
                  <Utensils className="w-3.5 h-3.5" />
                  <span>
                    Eat {foodItems[0].name} ({inventory[foodItems[0].id]})
                  </span>
                </button>
              )}

              {/* Boss Ultimate Action (Shared Party Ultimate Meter 100/100) */}
              {bossRt && active.team === 'party' && (
                <button
                  type="button"
                  data-testid="tb-boss-ultimate-btn"
                  disabled={!bossRt.ultimateReady || !active.actionAvailable}
                  onClick={() => combatUseBossUltimate()}
                  title={`${activeUltSpec.name} (${activeUltSpec.damageDice}) — Requires 100/100 Shared Party Ultimate Meter`}
                  className={`px-3 py-2 rounded-md text-xs font-display font-bold uppercase tracking-wider flex items-center gap-1.5 border transition-colors ${
                    bossRt.ultimateReady && active.actionAvailable
                      ? 'bg-[#7c2d12] hover:bg-[#9a3412] text-[#fef9c3] border-[#facc15] cursor-pointer'
                      : 'bg-[#10202e] text-[#8da7bc] border-[#324c63] opacity-55'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#fde047]" />
                  <span>
                    {bossRt.ultimateReady
                      ? `Ultimate: ${activeUltSpec.name}`
                      : `Ultimate (${Math.round(bossRt.ultimateMeter)}%)`}
                  </span>
                </button>
              )}

              {/* End Turn */}
              <button
                type="button"
                onClick={() => combatEndTurn()}
                className="ml-auto px-3.5 py-2 rounded-md text-xs font-display font-bold uppercase tracking-wider flex items-center gap-1.5 cursor-pointer bg-[#d4a24c] hover:bg-[#e5b660] text-[#0c1a27]"
              >
                <SkipForward className="w-3.5 h-3.5" />
                End Turn
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-between text-xs text-[#e7be5d]">
              <span>Enemy Turn: {active.name} is making a tactical decision...</span>
              <button
                type="button"
                onClick={() => combatStepEnemy()}
                className="px-3 py-1.5 rounded bg-[#1d354d] hover:bg-[#274868] text-[#f5ebd6] border border-[#d4a24c]/40 cursor-pointer"
              >
                Resolve Enemy Action
              </button>
            </div>
          )}
        </div>
      )}

      {/* VICTORY / DEFEAT OUTCOME MODAL */}
      {combat.outcome !== 'ongoing' && (
        <div className="fixed inset-0 z-40 bg-[#07111c]/80 flex items-center justify-center p-4 pointer-events-auto">
          <div className="nautical-panel rounded-xl p-6 max-w-md w-full text-center">
            {pvpActive ? (
              <>
                <Trophy
                  className={`w-11 h-11 mx-auto mb-2 ${
                    combat.outcome === 'victory' ? 'text-[#f2cf72]' : 'text-[#ff786b]'
                  }`}
                />
                <h2 className="font-display font-extrabold text-2xl text-[#f7eed9] tracking-wide">
                  {combat.outcome === 'victory' ? 'TEAM A VICTORY' : 'TEAM B VICTORY'}
                </h2>
                <p className="text-xs text-[#b8cde0] mt-1 mb-5">
                  PvP {pvpConfig.format.toUpperCase()} D&amp;D Tactical match settled in {combat.round}{' '}
                  round{combat.round === 1 ? '' : 's'}. Campaign progress untouched.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    data-testid="combat-pvp-rematch-btn"
                    onClick={() => rematchPvp()}
                    className="py-2.5 px-3 rounded-md font-display font-bold text-xs uppercase tracking-wider bg-[#c84236] hover:bg-[#dc4e41] text-[#fff6e5] border border-[#f2cf72] cursor-pointer whitespace-nowrap"
                  >
                    Rematch
                  </button>
                  <button
                    type="button"
                    data-testid="combat-continue-btn"
                    onClick={() => combatCloseAndApplyResult()}
                    className="py-2.5 px-3 rounded-md font-semibold text-xs uppercase tracking-wider bg-[#183852] hover:bg-[#224c6e] text-[#f5ebd6] border border-[#4fd1c5]/50 cursor-pointer whitespace-nowrap"
                  >
                    Summary
                  </button>
                  <button
                    type="button"
                    data-testid="combat-pvp-exit-btn"
                    onClick={() => exitPvpArena(false)}
                    className="py-2.5 px-3 rounded-md font-semibold text-xs uppercase tracking-wider bg-[#0f1f30] hover:bg-[#1a3147] text-[#b8cde0] border border-[#d4a24c]/30 cursor-pointer whitespace-nowrap"
                  >
                    Exit Arena
                  </button>
                </div>
              </>
            ) : (
              <>
                {combat.outcome === 'victory' ? (
                  <>
                    <Trophy className="w-11 h-11 text-[#f2cf72] mx-auto mb-2" />
                    <h2 className="font-display font-extrabold text-2xl text-[#f7eed9] tracking-wide">
                      {combat.arenaKind === 'ship-deck' ? 'ENEMY SHIP CAPTURED!' : 'VICTORY AT SEA'}
                    </h2>
                    <p className="text-xs text-[#b8cde0] mt-1 mb-4">
                      {combat.arenaKind === 'ship-deck'
                        ? `You cleared the deck of ${combat.boardingShipName ?? combat.encounterName} in ${combat.round} round${combat.round === 1 ? '' : 's'} and seized its plunder.`
                        : `You defeated ${combat.encounterName} in ${combat.round} rounds.`}
                    </p>
                    {combat.victorySummary && (
                      <div className="grid grid-cols-3 gap-2 mb-5 font-mono-num">
                        <div className="nautical-card rounded-md p-2.5">
                          <div className="text-[10px] text-[#9eb4c7] uppercase">Gold</div>
                          <div className="text-base font-bold text-[#f2cf72]">
                            +{combat.victorySummary.goldGained}G
                          </div>
                        </div>
                        <div className="nautical-card rounded-md p-2.5">
                          <div className="text-[10px] text-[#9eb4c7] uppercase">Crew XP</div>
                          <div className="text-base font-bold text-[#4fd1c5]">
                            +{combat.victorySummary.xpGained}
                          </div>
                        </div>
                        <div className="nautical-card rounded-md p-2.5">
                          <div className="text-[10px] text-[#9eb4c7] uppercase">Bounty</div>
                          <div className="text-xs font-bold text-[#f28479] mt-1">
                            +฿{combat.victorySummary.bountyGained.toLocaleString()}
                          </div>
                        </div>
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    <Skull className="w-11 h-11 text-[#e05246] mx-auto mb-2" />
                    <h2 className="font-display font-extrabold text-2xl text-[#f7eed9] tracking-wide">
                      {combat.arenaKind === 'ship-deck' ? 'BOARDING REPELLED' : 'CREW DEFEATED'}
                    </h2>
                    <p className="text-xs text-[#b8cde0] mt-1 mb-5">
                      {combat.arenaKind === 'ship-deck'
                        ? 'Enemy deck defenders forced your boarding party back across the gangplanks to Dawnbreaker.'
                        : 'Your crew retreats to Windward Cay harbor to patch wounds and regroup.'}
                    </p>
                  </>
                )}

                <button
                  type="button"
                  data-testid="combat-continue-btn"
                  onClick={() => combatCloseAndApplyResult()}
                  className="w-full py-3 rounded-md font-display font-bold text-sm uppercase tracking-wider bg-[#c84236] hover:bg-[#dc4e41] text-[#fff6e5] border border-[#f2cf72] cursor-pointer"
                >
                  {activeEscapeArena
                    ? combat.outcome === 'victory'
                      ? 'Resume Island Escape'
                      : 'Return to Escape Summary'
                    : combat.arenaKind === 'ship-deck'
                      ? combat.outcome === 'victory'
                        ? (combat.boardingMeta?.remainingFleetShips ?? 1) <= 1
                          ? 'Claim Ship & Fleet Victory'
                          : 'Return to Naval Helm'
                        : 'Fall Back to Dawnbreaker'
                      : combat.outcome === 'victory'
                        ? 'Claim Loot & Continue'
                        : 'Return to Windward Cay'}
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
