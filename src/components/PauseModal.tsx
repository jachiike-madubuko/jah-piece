import React from 'react';
import { Play, RotateCcw, Save, Home } from 'lucide-react';
import { useGameStore } from '../game/store';

export function PauseModal() {
  const phase = useGameStore((s) => s.phase);
  const setPhase = useGameStore((s) => s.setPhase);
  const saveGame = useGameStore((s) => s.saveGame);
  const resetNewVoyage = useGameStore((s) => s.resetNewVoyage);
  const bounty = useGameStore((s) => s.bounty);
  const gold = useGameStore((s) => s.gold);
  const crewCount = useGameStore((s) => s.db.crew.filter((c) => c.recruited).length);
  const combatMode = useGameStore((s) => s.combatMode);
  const setCombatMode = useGameStore((s) => s.setCombatMode);

  if (phase !== 'paused') return null;

  return (
    <div className="fixed inset-0 z-40 bg-[#07111c]/82 flex items-center justify-center p-4">
      <div className="nautical-panel rounded-xl p-6 max-w-sm w-full">
        <h2 className="font-display font-extrabold text-2xl text-[#f7eed9] tracking-wider text-center">
          VOYAGE PAUSED
        </h2>
        <p className="text-xs text-[#9ec7d8] text-center mt-1 mb-4">
          Suncrest Sea · Captain’s Log
        </p>

        <div className="grid grid-cols-3 gap-2 mb-4 font-mono-num text-center">
          <div className="nautical-card rounded-md p-2">
            <div className="text-[10px] text-[#9eb4c7] uppercase">Crew</div>
            <div className="text-sm font-bold text-[#f7eed9]">{crewCount}</div>
          </div>
          <div className="nautical-card rounded-md p-2">
            <div className="text-[10px] text-[#9eb4c7] uppercase">Gold</div>
            <div className="text-sm font-bold text-[#f2cf72]">{gold}G</div>
          </div>
          <div className="nautical-card rounded-md p-2">
            <div className="text-[10px] text-[#9eb4c7] uppercase">Bounty</div>
            <div className="text-[11px] font-bold text-[#f28479] mt-0.5">
              ฿{(bounty / 1000000).toFixed(1)}M
            </div>
          </div>
        </div>

        {/* Combat Style Setting Toggle */}
        <div className="nautical-card rounded-lg p-2.5 mb-4">
          <div className="text-[10px] uppercase tracking-wider text-[#9eb4c7] font-semibold mb-1.5 text-center">
            Combat Style Setting
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => setCombatMode('open-world')}
              className={`py-1.5 rounded text-xs font-bold cursor-pointer border transition-colors ${
                combatMode === 'open-world'
                  ? 'bg-[#c84236] text-[#fff6e5] border-[#f4c96b]'
                  : 'bg-[#112336] text-[#9eb4c7] border-[#2e4861]'
              }`}
            >
              Open-World
            </button>
            <button
              type="button"
              onClick={() => setCombatMode('turn-based')}
              className={`py-1.5 rounded text-xs font-bold cursor-pointer border transition-colors ${
                combatMode === 'turn-based'
                  ? 'bg-[#1f6a64] text-[#e0fffa] border-[#4fd1c5]'
                  : 'bg-[#112336] text-[#9eb4c7] border-[#2e4861]'
              }`}
            >
              Turn-Based
            </button>
          </div>
        </div>

        <div className="space-y-2.5">
          <button
            type="button"
            onClick={() => setPhase('playing')}
            className="w-full py-2.5 rounded-md font-display font-bold text-sm uppercase tracking-wider bg-[#c84236] hover:bg-[#dc4e41] text-[#fff6e5] border border-[#f2cf72] flex items-center justify-center gap-2 cursor-pointer"
          >
            <Play className="w-4 h-4" /> Resume Voyage
          </button>
          <button
            type="button"
            onClick={() => {
              saveGame();
              setPhase('playing');
            }}
            className="w-full py-2.5 rounded-md font-semibold text-xs uppercase tracking-wider bg-[#1a344c] hover:bg-[#234563] text-[#f5ebd6] border border-[#d4a24c]/50 flex items-center justify-center gap-2 cursor-pointer"
          >
            <Save className="w-4 h-4 text-[#4fd1c5]" /> Save to localStorage
          </button>
          <button
            type="button"
            onClick={() => resetNewVoyage()}
            className="w-full py-2.5 rounded-md font-semibold text-xs uppercase tracking-wider bg-[#15283b] hover:bg-[#1e3750] text-[#e5d8bc] border border-[#d4a24c]/30 flex items-center justify-center gap-2 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4 text-[#e7be5d]" /> Restart New Voyage
          </button>
          <button
            type="button"
            onClick={() => setPhase('title')}
            className="w-full py-2 rounded-md font-semibold text-xs uppercase tracking-wider bg-[#0f1f30] hover:bg-[#182d42] text-[#9eb4c7] border border-[#d4a24c]/20 flex items-center justify-center gap-2 cursor-pointer"
          >
            <Home className="w-4 h-4" /> Return to Title
          </button>
        </div>
      </div>
    </div>
  );
}
