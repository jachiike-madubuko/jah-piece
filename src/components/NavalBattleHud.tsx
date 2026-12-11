import React from 'react';
import {
  Anchor,
  Crosshair,
  Flame,
  Hammer,
  Shield,
  Ship,
  Skull,
  Swords,
  Trophy,
  Wind,
} from 'lucide-react';
import { useGameStore } from '../game/store';
import { canBoardEnemyShip, getDistanceToEnemyShip } from '../game/navalEngine';

export function NavalBattleHud() {
  const phase = useGameStore((s) => s.phase);
  const naval = useGameStore((s) => s.navalBattle);
  const ship = useGameStore((s) => s.ship);

  const selectNavalTarget = useGameStore((s) => s.selectNavalTarget);
  const fireNavalBroadside = useGameStore((s) => s.fireNavalBroadside);
  const repairNavalHull = useGameStore((s) => s.repairNavalHull);
  const boardEnemyShip = useGameStore((s) => s.boardEnemyShip);
  const finishNavalBattleAndReturn = useGameStore((s) => s.finishNavalBattleAndReturn);
  const setActivePanel = useGameStore((s) => s.setActivePanel);

  if (phase !== 'naval' || !naval) return null;

  const p = naval.playerShip;
  const hullPct = Math.max(0, Math.min(100, Math.round((p.hull / Math.max(1, p.maxHull)) * 100)));
  const selectedShip =
    naval.enemyShips.find((s) => s.id === naval.selectedEnemyShipId) ??
    naval.enemyShips.find((s) => s.status === 'active') ??
    naval.enemyShips[0];
  const boardCheck = canBoardEnemyShip(naval, selectedShip?.id ?? null);
  const activeEnemiesCount = naval.enemyShips.filter((s) => s.status === 'active').length;
  const outgunned = naval.enemyFleetRating > naval.playerPowerRating * 1.12;

  return (
    <div
      data-testid="naval-battle-hud"
      className="fixed inset-0 z-30 pointer-events-none flex flex-col justify-between p-3 sm:p-4"
    >
      {/* TOP ROW: Player Warship Telemetry (Left) + Battle Banner (Center) + Enemy Fleet Roster (Right) */}
      <div className="flex items-start justify-between gap-3">
        {/* TOP-LEFT: Dawnbreaker Status & Ship Power */}
        <div className="pointer-events-auto nautical-panel rounded-lg px-3.5 py-2.5 w-72 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="font-display font-bold text-sm text-[#f7eed9] flex items-center gap-1.5">
              <Ship className="w-4 h-4 text-[#f4c96b]" />
              <span>{ship.name}</span>
            </div>
            <span className="font-mono-num text-[11px] font-bold text-[#4fd1c5]">
              PWR {naval.playerPowerRating}
            </span>
          </div>

          {/* Hull Integrity Bar */}
          <div>
            <div className="flex items-center justify-between text-[11px] font-mono-num">
              <span className="text-[#9ec7d8] uppercase">Hull Integrity</span>
              <span className={hullPct <= 35 ? 'text-[#ff7b72] font-bold' : 'text-[#f7eed9] font-bold'}>
                {p.hull}/{p.maxHull} ({hullPct}%)
              </span>
            </div>
            <div className="h-2 rounded-xs bg-[#091522] border border-[#d4a24c]/30 overflow-hidden mt-1">
              <div
                className={`h-full transition-all duration-200 ${
                  hullPct <= 35 ? 'bg-[#dc4539]' : hullPct <= 65 ? 'bg-[#d4a24c]' : 'bg-[#2aa89c]'
                }`}
                style={{ width: `${hullPct}%` }}
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-1.5 text-[10.5px] font-mono-num text-[#c7d8e6] pt-0.5">
            <div>
              <span className="text-[#8ba6bd]">Cannons</span>{' '}
              <span className="text-[#f4c96b] font-bold">{p.cannonPower}</span>
            </div>
            <div>
              <span className="text-[#8ba6bd]">Grapple</span>{' '}
              <span className="text-[#4fd1c5] font-bold">{p.grappleRange}m</span>
            </div>
            <div>
              <span className="text-[#8ba6bd]">Upgr</span>{' '}
              <span className="text-[#f7eed9] font-bold">{ship.upgradesInstalled.length}/6</span>
            </div>
          </div>

          {p.braceTimer > 0 && (
            <div className="text-[11px] font-mono-num font-bold text-[#4fd1c5] flex items-center gap-1">
              <Shield className="w-3.5 h-3.5" />
              BRACING (-50% DMG · {p.braceTimer.toFixed(1)}s)
            </div>
          )}
        </div>

        {/* TOP-CENTER: Naval Engagement Header */}
        <div className="pointer-events-auto nautical-panel rounded-lg px-4 py-2 text-center hidden md:block">
          <div className="font-display font-bold text-sm text-[#f4c96b] tracking-wide">
            {naval.title}
          </div>
          <div className="text-[11px] font-mono-num text-[#9ec7d8] mt-0.5">
            {activeEnemiesCount} Enemy {activeEnemiesCount === 1 ? 'Warship' : 'Warships'} Active ·
            Fleet Threat{' '}
            <span className={outgunned ? 'text-[#ff8a80] font-bold' : 'text-[#4fd1c5] font-bold'}>
              {naval.enemyFleetRating}
            </span>{' '}
            · Steer W/A/S/D
          </div>
        </div>

        {/* TOP-RIGHT: Enemy Fleet Roster (1-3 Warships) */}
        <div className="pointer-events-auto nautical-panel rounded-lg p-2.5 w-80 space-y-1.5">
          <div className="flex items-center justify-between text-[10px] font-mono-num uppercase tracking-wider text-[#9eb4c7] px-1">
            <span>Hostile Fleet ({naval.enemyShips.length})</span>
            <span>Click to Target</span>
          </div>
          {naval.enemyShips.map((es) => {
            const isSelected = es.id === selectedShip?.id && es.status === 'active';
            const dist = Math.round(getDistanceToEnemyShip(naval, es));
            const esHullPct = Math.round((es.hull / Math.max(1, es.maxHull)) * 100);
            const esSailPct = Math.round((es.sailsHp / Math.max(1, es.maxSailsHp)) * 100);
            const isDead = es.status !== 'active';

            return (
              <button
                key={es.id}
                type="button"
                disabled={isDead}
                data-testid={`naval-enemy-${es.id}`}
                onClick={() => selectNavalTarget(es.id)}
                className={`w-full text-left rounded-md px-2.5 py-2 border transition-colors cursor-pointer ${
                  isDead
                    ? 'bg-[#0c1824] border-[#3d4d5c]/30 opacity-60 cursor-default'
                    : isSelected
                      ? 'bg-[#2a1d24] border-[#ff6b57]'
                      : 'bg-[#102233] border-[#d4a24c]/25 hover:bg-[#162f46]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    {isSelected && <Crosshair className="w-3.5 h-3.5 text-[#ff6b57] shrink-0" />}
                    <span className="font-semibold text-xs text-[#f7eed9] truncate">{es.name}</span>
                  </div>
                  <span className="font-mono-num text-[10.5px] shrink-0">
                    {es.status === 'sunk' ? (
                      <span className="text-[#9eb4c7] font-bold">SUNK</span>
                    ) : es.status === 'captured' ? (
                      <span className="text-[#4fd1c5] font-bold">CAPTURED</span>
                    ) : (
                      <span className="text-[#f4c96b] font-bold">{dist}m</span>
                    )}
                  </span>
                </div>

                {!isDead && (
                  <div className="mt-1.5 space-y-1">
                    <div className="flex items-center gap-2 text-[10px] font-mono-num">
                      <span className="text-[#9eb4c7] w-8">Hull</span>
                      <div className="flex-1 h-1.5 bg-[#08121c] rounded-xs overflow-hidden">
                        <div className="h-full bg-[#dc4539]" style={{ width: `${esHullPct}%` }} />
                      </div>
                      <span className="text-[#f7eed9] w-8 text-right">{esHullPct}%</span>
                    </div>
                    <div className="flex items-center gap-2 text-[10px] font-mono-num">
                      <span className="text-[#9eb4c7] w-8">Sails</span>
                      <div className="flex-1 h-1.5 bg-[#08121c] rounded-xs overflow-hidden">
                        <div className="h-full bg-[#38bdf8]" style={{ width: `${esSailPct}%` }} />
                      </div>
                      <span className="text-[#9ec7d8] w-8 text-right">{esSailPct}%</span>
                    </div>
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* BOTTOM ACTION DECK + COMPACT LOG */}
      <div className="flex flex-col items-center gap-2">
        {/* Last 2 Naval Battle Log Lines */}
        <div className="pointer-events-auto nautical-panel rounded-md px-3 py-1.5 max-w-2xl w-full text-[11px] space-y-0.5">
          {naval.log.slice(-2).map((entry) => (
            <div
              key={entry.id}
              className={
                entry.tone === 'boarding'
                  ? 'text-[#4fd1c5] font-semibold'
                  : entry.tone === 'victory'
                    ? 'text-[#f4c96b] font-semibold'
                    : entry.tone === 'warning'
                      ? 'text-[#ff9c8a]'
                      : 'text-[#d9e5f0]'
              }
            >
              {entry.text}
            </div>
          ))}
        </div>

        {/* Tactical Naval Weapons & Ship Boarding Bar */}
        <div className="pointer-events-auto nautical-panel rounded-lg px-2.5 py-2 flex flex-wrap items-center justify-center gap-2 max-w-[96vw]">
          <button
            type="button"
            data-testid="naval-broadside-btn"
            disabled={naval.outcome !== 'ongoing' || p.cannonCooldown > 0.05}
            onClick={() => fireNavalBroadside('cannonball')}
            className="px-3.5 py-2 rounded-md text-xs font-bold bg-[#c84236] hover:bg-[#dd4f42] disabled:opacity-45 text-[#fff6e5] border border-[#f4c96b]/80 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Flame className="w-4 h-4" />
            <span>
              [J] Broadside{p.cannonCooldown > 0.05 ? ` (${p.cannonCooldown.toFixed(1)}s)` : ''}
            </span>
          </button>

          <button
            type="button"
            data-testid="naval-chainshot-btn"
            disabled={naval.outcome !== 'ongoing' || p.chainCooldown > 0.05}
            onClick={() => fireNavalBroadside('chain-shot')}
            className="px-3.5 py-2 rounded-md text-xs font-bold bg-[#19456b] hover:bg-[#235b8a] disabled:opacity-45 text-[#e6f5ff] border border-[#38bdf8]/60 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Wind className="w-4 h-4 text-[#38bdf8]" />
            <span>
              [K] Chain-Shot Sails{p.chainCooldown > 0.05 ? ` (${p.chainCooldown.toFixed(1)}s)` : ''}
            </span>
          </button>

          <button
            type="button"
            data-testid="naval-repair-btn"
            disabled={naval.outcome !== 'ongoing' || p.repairCooldown > 0.05}
            onClick={() => repairNavalHull()}
            className="px-3.5 py-2 rounded-md text-xs font-bold bg-[#1a4a44] hover:bg-[#23625a] disabled:opacity-45 text-[#d9fff8] border border-[#4fd1c5]/50 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Hammer className="w-4 h-4 text-[#4fd1c5]" />
            <span>
              [L] Brace &amp; Patch{p.repairCooldown > 0.05 ? ` (${p.repairCooldown.toFixed(1)}s)` : ''}
            </span>
          </button>

          <button
            type="button"
            data-testid="naval-board-ship-btn"
            disabled={!boardCheck.allowed}
            onClick={() => boardEnemyShip(selectedShip?.id)}
            title={boardCheck.reason}
            className={`px-4 py-2 rounded-md text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer border transition-colors ${
              boardCheck.allowed
                ? 'bg-[#d4a24c] hover:bg-[#e5b660] text-[#0c1a27] border-[#fff1c2]'
                : 'bg-[#1a2938] text-[#8ea5b8] border-[#52697d]/40 cursor-not-allowed'
            }`}
          >
            <Swords className="w-4 h-4" />
            <span>
              {boardCheck.allowed
                ? `[E] Grapple & Board ${selectedShip?.name.split(' ')[1] ?? 'Ship'}`
                : `Board (${boardCheck.distance}m / ${p.grappleRange}m)`}
            </span>
          </button>

          <button
            type="button"
            data-testid="naval-disengage-btn"
            onClick={() => finishNavalBattleAndReturn()}
            className="px-3 py-2 rounded-md text-xs font-semibold bg-[#1b2d3e] hover:bg-[#273f57] text-[#c7d8e6] border border-[#d4a24c]/30 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Anchor className="w-3.5 h-3.5" />
            <span>Disengage</span>
          </button>
        </div>
      </div>

      {/* VICTORY / DEFEAT MODAL */}
      {naval.outcome !== 'ongoing' && (
        <div className="fixed inset-0 z-40 bg-[#07111b]/80 flex items-center justify-center p-4 pointer-events-auto">
          <div
            data-testid="naval-outcome-modal"
            className="nautical-panel rounded-xl max-w-md w-full p-5 space-y-4 text-center"
          >
            <div className="flex flex-col items-center gap-2">
              {naval.outcome === 'victory' ? (
                <Trophy className="w-10 h-10 text-[#f4c96b]" />
              ) : (
                <Skull className="w-10 h-10 text-[#ff6b57]" />
              )}
              <h2 className="font-display font-bold text-xl text-[#f7eed9]">
                {naval.outcome === 'victory' ? 'Naval Victory on the High Seas!' : 'Dawnbreaker Forced to Retreat'}
              </h2>
              <p className="text-xs text-[#b4c8d8]">
                {naval.outcome === 'victory'
                  ? `You defeated the hostile fleet off ${naval.islandName} and secured the sea lane.`
                  : 'Enemy broadsides overwhelmed your hull. Visit a Harbor Crafting Bench to install hull armor, heavy mortars, and the Grappling Ram!'}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs font-mono-num bg-[#0c1b29] border border-[#d4a24c]/25 rounded-lg p-3">
              <div>
                <div className="text-[#8ba6bd]">Ships Sunk</div>
                <div className="text-base font-bold text-[#f7eed9]">{naval.summary.shipsSunk}</div>
              </div>
              <div>
                <div className="text-[#8ba6bd]">Ships Captured</div>
                <div className="text-base font-bold text-[#4fd1c5]">{naval.summary.shipsCaptured}</div>
              </div>
              <div>
                <div className="text-[#8ba6bd]">Plunder Gold</div>
                <div className="text-base font-bold text-[#f4c96b]">+{naval.summary.goldEarned}G</div>
              </div>
              <div>
                <div className="text-[#8ba6bd]">Bounty Raised</div>
                <div className="text-base font-bold text-[#ff8a80]">
                  +{naval.summary.bountyEarned.toLocaleString()} B
                </div>
              </div>
            </div>

            <div className="flex items-center justify-center gap-2 pt-1">
              <button
                type="button"
                data-testid="naval-return-sea-btn"
                onClick={() => finishNavalBattleAndReturn()}
                className="px-4 py-2 rounded-md text-xs font-bold uppercase tracking-wider bg-[#d4a24c] hover:bg-[#e5b660] text-[#0c1a27] cursor-pointer"
              >
                Return to Suncrest Sea
              </button>
              {naval.outcome === 'defeat' && (
                <button
                  type="button"
                  onClick={() => {
                    finishNavalBattleAndReturn();
                    setActivePanel('craft');
                  }}
                  className="px-4 py-2 rounded-md text-xs font-bold uppercase tracking-wider bg-[#1a4966] hover:bg-[#236085] text-[#f7eed9] border border-[#4fd1c5]/50 cursor-pointer"
                >
                  Open Ship Refit
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
