import React, { useEffect } from 'react';
import {
  Dices,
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
} from 'lucide-react';
import { useGameStore } from '../game/store';
import { getActiveCombatant, getEffectiveDefense, getHeightAdvantage } from '../game/combatEngine';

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
  const combatAttackTarget = useGameStore((s) => s.combatAttackTarget);
  const combatDash = useGameStore((s) => s.combatDash);
  const combatUseFood = useGameStore((s) => s.combatUseFood);
  const combatEndTurn = useGameStore((s) => s.combatEndTurn);
  const combatStepEnemy = useGameStore((s) => s.combatStepEnemy);
  const combatCloseAndApplyResult = useGameStore((s) => s.combatCloseAndApplyResult);
  const setCombatMode = useGameStore((s) => s.setCombatMode);
  const escapeState = useGameStore((s) => s.escapeState);
  const tickEscapeTimer = useGameStore((s) => s.tickEscapeTimer);
  const breakoutFromEscapeArena = useGameStore((s) => s.breakoutFromEscapeArena);

  const active = combat ? getActiveCombatant(combat) : null;
  const activeEscapeArena = escapeState?.activeArena ?? null;

  // Live escape clock keeps eating time during Escape Arena battles!
  useEffect(() => {
    if (phase !== 'combat' || !activeEscapeArena || !combat || combat.outcome !== 'ongoing') return;
    const id = window.setInterval(() => {
      tickEscapeTimer(1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [phase, activeEscapeArena, combat, tickEscapeTimer]);

  // Automatically execute Enemy AI turns after a readable 700ms beat
  useEffect(() => {
    if (phase !== 'combat' || !combat || combat.outcome !== 'ongoing') return;
    if (!active || active.team !== 'enemy') return;
    const timer = window.setTimeout(() => {
      combatStepEnemy();
    }, 700);
    return () => window.clearTimeout(timer);
  }, [phase, combat, active, combatStepEnemy]);

  if (phase !== 'combat' || !combat || !active) return null;

  const isPartyTurn = active.team === 'party' && combat.outcome === 'ongoing';
  const activeWeapon = active.weaponId ? db.weapons.find((w) => w.id === active.weaponId) : undefined;
  const activePowers = db.powers.filter((p) => active.skills.includes(p.id));
  const foodItems = db.items.filter((i) => i.category === 'food' && (inventory[i.id] ?? 0) > 0);
  const selectedTarget = combat.combatants.find((c) => c.id === combat.selectedTargetId);
  const heightInfo = selectedTarget ? getHeightAdvantage(active, selectedTarget) : null;

  return (
    <div className="fixed inset-0 z-30 pointer-events-none flex flex-col justify-between p-3 sm:p-4">
      {/* TOP-CENTER: Escape Clock Strip (if ambush) + BG3-Style Initiative & Turn Order Ribbon */}
      <div className="flex flex-col items-center gap-1.5">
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
            className="pointer-events-auto nautical-panel rounded-lg px-4 py-2 flex flex-wrap items-center justify-center gap-3 border-[#4fd1c5] max-w-[96vw]"
          >
            <div className="flex items-center gap-2 font-display font-bold text-xs uppercase tracking-wider text-[#4fd1c5]">
              <Swords className="w-4 h-4 text-[#f4c96b]" />
              <span>SHIP BOARDING DECK BATTLE: {combat.boardingShipName ?? combat.encounterName}</span>
            </div>
            <span aria-hidden="true" className="text-[#5e7488]">·</span>
            <span className="text-xs text-[#f7eed9]">
              Defeat the deck garrison to capture this warship &amp; claim bonus plunder
            </span>
          </div>
        )}

        <div className="pointer-events-auto nautical-panel rounded-lg px-3 py-2 flex flex-wrap items-center justify-center gap-2 max-w-[96vw]">
          <div className="pr-2 border-r border-[#d4a24c]/30 flex items-center gap-2">
            <div>
              <div className="font-display font-bold text-xs text-[#f4c96b] uppercase tracking-wider">
                {combat.encounterName}
              </div>
              <div className="text-[10px] font-mono-num text-[#9ec7d8]">
                Round {combat.round} · Turn: {active.name}
              </div>
            </div>
            {!activeEscapeArena && combat.arenaKind !== 'ship-deck' && (
              <button
                type="button"
                data-testid="switch-to-open-world-btn"
                onClick={() => setCombatMode('open-world')}
                className="px-2 py-1 rounded text-[10px] font-bold uppercase tracking-wider bg-[#1a344c] hover:bg-[#264c6e] text-[#f4c96b] border border-[#d4a24c]/50 cursor-pointer shrink-0"
              >
                Open-World
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto max-w-[70vw] nautical-scroll">
            {combat.combatants.map((c) => {
              const isCurrent = c.id === active.id;
              const isSelected = c.id === combat.selectedTargetId;
              const dead = c.hp <= 0;
              return (
                <button
                  key={c.id}
                  type="button"
                  disabled={dead}
                  onClick={() => c.team === 'enemy' && combatSelectTarget(c.id)}
                  className={`px-2.5 py-1 rounded-md text-left border transition-colors shrink-0 ${
                    dead
                      ? 'opacity-40 bg-[#101820] border-[#404b56]'
                      : isCurrent
                        ? 'bg-[#1c3d52] border-[#3be3cf] text-[#fff]'
                        : isSelected
                          ? 'bg-[#421e24] border-[#ff5f52] text-[#fff]'
                          : c.team === 'party'
                            ? 'bg-[#16283b] border-[#d4a24c]/40 text-[#f5ebd6]'
                            : 'bg-[#2a1c24] border-[#c84236]/50 text-[#f5ebd6] cursor-pointer hover:border-[#ff7c6e]'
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
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* MIDDLE-RIGHT: Live D&D Dice Roll Feed */}
      <div className="self-end w-[290px] sm:w-[330px] max-h-[38vh] pointer-events-auto nautical-panel rounded-lg p-2.5 flex flex-col">
        <div className="flex items-center justify-between pb-1.5 mb-1.5 border-b border-[#d4a24c]/25">
          <div className="flex items-center gap-1.5 text-xs font-display font-bold text-[#f4c96b] uppercase tracking-wider">
            <Dices className="w-4 h-4" /> Dice Roll Feed
          </div>
          <span className="text-[10px] font-mono-num text-[#9ec7d8]">d20 Tactical Rules</span>
        </div>
        <div className="overflow-y-auto space-y-1.5 pr-1 nautical-scroll text-[11px]">
          {[...combat.diceFeed].reverse().map((entry) => (
            <div
              key={entry.id}
              className="rounded px-2 py-1.5 bg-[#0f1f30] border border-[#d4a24c]/18"
            >
              <div className="flex items-center justify-between gap-1 font-semibold">
                <span className="text-[#f5ebd6]">{entry.actorName}</span>
                <span
                  className={`font-mono-num text-[10px] ${
                    entry.isCrit
                      ? 'text-[#f4c96b]'
                      : entry.isMiss
                        ? 'text-[#9eb4c7]'
                        : entry.damage
                          ? 'text-[#f2786d]'
                          : 'text-[#4fd1c5]'
                  }`}
                >
                  {entry.label}
                </span>
              </div>
              <div className="text-[#c9d7e3] font-mono-num text-[10px] mt-0.5">{entry.detail}</div>
            </div>
          ))}
        </div>
      </div>

      {/* BOTTOM-CENTER: BG3 Tactical Action Bar */}
      {combat.outcome === 'ongoing' && (
        <div className="self-center pointer-events-auto nautical-panel rounded-lg px-3.5 py-2.5 w-full max-w-[920px]">
          {/* Resource Pips Row: Movement, Action, Bonus Action, Reaction, Tactical Modifiers */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 mb-2 border-b border-[#d4a24c]/25 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-display font-bold text-[#f7eed9]">{active.name}</span>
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

          {/* Action Buttons Row */}
          {isPartyTurn ? (
            <div className="flex flex-wrap items-center gap-1.5">
              {/* Primary Weapon Attack */}
              <button
                type="button"
                disabled={!active.actionAvailable || !selectedTarget}
                onClick={() => combatAttackTarget(undefined)}
                className="px-3 py-2 rounded-md text-xs font-bold flex items-center gap-1.5 cursor-pointer bg-[#c84236] hover:bg-[#dc5144] disabled:opacity-40 text-[#fff6e5] border border-[#f2cf72]"
              >
                <Swords className="w-3.5 h-3.5" />
                <span>
                  {activeWeapon?.name ?? 'Weapon Strike'} ({activeWeapon?.damageDice ?? active.attackDice}
                  {activeWeapon?.fusedBonusDamage ? `+${activeWeapon.fusedBonusDamage}` : ''})
                </span>
              </button>

              {/* Powers (Fruit, Willpower, Weapon Technique, Crew Combo) */}
              {activePowers.map((pwr) => {
                const isBonus = pwr.actionType === 'bonus';
                const canUse =
                  (isBonus ? active.bonusAvailable : active.actionAvailable) &&
                  active.stamina >= pwr.staminaCost;
                return (
                  <button
                    key={pwr.id}
                    type="button"
                    disabled={!canUse}
                    onClick={() => combatAttackTarget(pwr.id)}
                    title={pwr.description}
                    className={`px-2.5 py-2 rounded-md text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-40 border ${
                      isBonus
                        ? 'bg-[#4f3918] hover:bg-[#694d21] border-[#e7be5d]/60 text-[#ffebc2]'
                        : 'bg-[#193b52] hover:bg-[#23506e] border-[#4fd1c5]/50 text-[#e1f9ff]'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{pwr.name}</span>
                    <span className="text-[10px] font-mono-num opacity-80">({pwr.staminaCost} STA)</span>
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
                <span>{combat.moveMode ? 'Click Arena Floor...' : 'Move'}</span>
              </button>

              <button
                type="button"
                disabled={!active.actionAvailable}
                onClick={() => combatDash()}
                className="px-2.5 py-2 rounded-md text-xs font-semibold cursor-pointer bg-[#152a3f] hover:bg-[#1f3b57] disabled:opacity-40 text-[#e5d8bc] border border-[#d4a24c]/40"
              >
                Dash
              </button>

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
            {combat.outcome === 'victory' ? (
              <>
                <Trophy className="w-11 h-11 text-[#f2cf72] mx-auto mb-2" />
                <h2 className="font-display font-extrabold text-2xl text-[#f7eed9] tracking-wide">
                  VICTORY AT SEA
                </h2>
                <p className="text-xs text-[#b8cde0] mt-1 mb-4">
                  You defeated {combat.encounterName} in {combat.round} rounds.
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
                  CREW DEFEATED
                </h2>
                <p className="text-xs text-[#b8cde0] mt-1 mb-5">
                  Your crew retreats to Windward Cay harbor to patch wounds and regroup.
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
                : combat.outcome === 'victory'
                  ? 'Claim Loot & Continue'
                  : 'Return to Windward Cay'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
