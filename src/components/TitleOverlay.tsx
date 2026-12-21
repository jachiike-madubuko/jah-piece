import React, { useEffect, useState } from 'react';
import { Gamepad2 } from 'lucide-react';
import { useGameStore } from '../game/store';
import { inputController } from '../game/input';
import { ControlsRemapperModal } from './ControlsRemapperModal';

export function TitleOverlay() {
  const phase = useGameStore((s) => s.phase);
  const hasSave = useGameStore((s) => s.hasSave);
  const pvpLobbyOpen = useGameStore((s) => s.pvpLobbyOpen);
  const startGame = useGameStore((s) => s.startGame);
  const loadGame = useGameStore((s) => s.loadGame);
  const openPvpLobby = useGameStore((s) => s.openPvpLobby);
  const [controlsOpen, setControlsOpen] = useState(false);

  useEffect(() => {
    if (phase !== 'title' || pvpLobbyOpen || controlsOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        startGame();
      }
    };
    window.addEventListener('keydown', onKey);

    let rafId = 0;
    const pollPad = () => {
      if (inputController.pollTitleStartEdge()) {
        startGame();
        return;
      }
      rafId = window.requestAnimationFrame(pollPad);
    };
    rafId = window.requestAnimationFrame(pollPad);

    return () => {
      window.removeEventListener('keydown', onKey);
      window.cancelAnimationFrame(rafId);
    };
  }, [phase, pvpLobbyOpen, controlsOpen, startGame]);

  if (phase !== 'title') return null;

  return (
    <div
      className="fixed inset-0 z-30 flex flex-col justify-between p-6 sm:p-12 pointer-events-none"
      style={{
        background:
          'linear-gradient(90deg, rgba(10, 22, 35, 0.84) 0%, rgba(10, 22, 35, 0.45) 44%, rgba(10, 22, 35, 0.05) 75%)',
      }}
    >
      {/* Top safe spacer */}
      <div className="h-2" />

      {/* Left-Third Asymmetric Title Lockup over calm negative space */}
      <div className="max-w-xl pointer-events-auto">
        {/* Bespoke inline SVG Nautical Crest & Display Title Lockup */}
        <svg
          viewBox="0 0 560 180"
          className="w-full max-w-[540px] h-auto mb-5 drop-shadow-[0_6px_18px_rgba(0,0,0,0.65)]"
          role="img"
          aria-label="JAH PIECE : GPT"
        >
          {/* Brass Compass Rose Emblem */}
          <g transform="translate(46, 56)">
            <circle cx="0" cy="0" r="36" fill="#13263a" stroke="#d4a24c" strokeWidth="3" />
            <circle cx="0" cy="0" r="28" fill="none" stroke="#c84236" strokeWidth="1.5" strokeDasharray="4 3" />
            <polygon points="0,-32 7,-6 32,0 7,6 0,32 -7,6 -32,0 -7,-6" fill="#e7be5d" />
            <polygon points="0,-20 4,-4 20,0 4,4 0,20 -4,4 -20,0 -4,-4" fill="#c84236" />
            <circle cx="0" cy="0" r="5" fill="#f5ebd6" />
          </g>

          {/* Horizontal Brass Rule */}
          <line x1="98" y1="36" x2="536" y2="36" stroke="#d4a24c" strokeWidth="1.5" opacity="0.8" />
          <text
            x="98"
            y="26"
            fill="#e7be5d"
            fontSize="12"
            fontWeight="700"
            letterSpacing="4.5"
            fontFamily="Cinzel, Georgia, serif"
          >
            SUNCREST SEA REGION
          </text>

          {/* Primary Display Wordmark */}
          <text
            x="96"
            y="84"
            fill="#f7eed9"
            stroke="#0b1724"
            strokeWidth="5"
            paintOrder="stroke fill"
            fontSize="43"
            fontWeight="800"
            letterSpacing="2"
            fontFamily="Cinzel, Georgia, serif"
          >
            JAH PIECE : GPT
          </text>

          {/* Subtitle Rule & Tagline */}
          <line x1="98" y1="100" x2="462" y2="100" stroke="#c84236" strokeWidth="2.5" />
          <text
            x="98"
            y="126"
            fill="#d9cbb0"
            fontSize="16"
            fontWeight="600"
            letterSpacing="3.6"
            fontFamily="Cinzel, Georgia, serif"
          >
            GANGSTA PIRATE TALES
          </text>
          <text
            x="98"
            y="154"
            fill="#9ec7d8"
            fontSize="12.5"
            fontWeight="500"
            fontFamily="Plus Jakarta Sans, sans-serif"
          >
            Open-Sea Sailing · Physics Crafting · Turn-Based Crew Tactics
          </text>
        </svg>

        {/* Primary & Secondary CTAs (<= 3 actions) */}
        <div className="flex flex-wrap items-center gap-3 mt-2">
          <button
            type="button"
            data-start="true"
            onClick={() => startGame()}
            className="px-7 py-3.5 rounded-md font-display font-bold text-base tracking-wider uppercase bg-[#c84236] hover:bg-[#dc4e41] active:translate-y-px text-[#fdf6e6] border-2 border-[#e7be5d] shadow-[0_8px_24px_rgba(0,0,0,0.5)] transition-colors cursor-pointer whitespace-nowrap"
          >
            Set Sail
          </button>

          <button
            type="button"
            data-testid="title-pvp-arena-btn"
            onClick={() => openPvpLobby()}
            className="px-5 py-3.5 rounded-md font-display font-bold text-sm tracking-wider uppercase bg-[#153147] hover:bg-[#1e4665] active:translate-y-px text-[#f4e5c4] border-2 border-[#4fd1c5] shadow-[0_6px_18px_rgba(0,0,0,0.45)] transition-colors cursor-pointer whitespace-nowrap"
          >
            Battle Arena
          </button>

          {hasSave && (
            <button
              type="button"
              onClick={() => loadGame()}
              className="px-5 py-3.5 rounded-md font-display font-semibold text-sm tracking-wider uppercase bg-[#15293e] hover:bg-[#1e3956] text-[#f4e5c4] border border-[#d4a24c] shadow-[0_6px_18px_rgba(0,0,0,0.45)] transition-colors cursor-pointer whitespace-nowrap"
            >
              Continue Voyage
            </button>
          )}
        </div>

        <div className="mt-3">
          <button
            type="button"
            data-testid="title-controls-btn"
            onClick={() => setControlsOpen(true)}
            className="px-3.5 py-2 rounded-md text-xs font-semibold tracking-wider uppercase bg-[#0e2234]/90 hover:bg-[#16344f] text-[#c7e9e6] border border-[#4fd1c5]/45 inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <Gamepad2 className="w-4 h-4 text-[#4fd1c5]" />
            <span>Controls &amp; PS5 Controller</span>
          </button>
        </div>
      </div>

      {/* Single flat borderless control-hint line in bottom safe margin */}
      <div className="text-xs sm:text-sm text-[#e8dcc2]/90 tracking-wide hud-text-shadow font-medium">
        PS5 DualSense (✕ Start · □ Attack · ○ Dodge · R1/R2 Powers) · Keyboard (WASD · Space · J/K/L/I · U Dodge · Esc Pause)
      </div>

      <ControlsRemapperModal open={controlsOpen} onClose={() => setControlsOpen(false)} />
    </div>
  );
}
