import React, { useEffect, useRef, useState } from 'react';
import { Gamepad2, Keyboard } from 'lucide-react';
import { useGameStore } from '../game/store';
import { inputController } from '../game/input';
import { resolvePromptForDevice } from '../game/uiPreferences';
import { useMenuFocusNav } from '../hooks/useMenuFocusNav';
import { soundFx } from '../game/audio';
import { ControlsRemapperModal } from './ControlsRemapperModal';

export function TitleOverlay() {
  const phase = useGameStore((s) => s.phase);
  const hasSave = useGameStore((s) => s.hasSave);
  const pvpLobbyOpen = useGameStore((s) => s.pvpLobbyOpen);
  const startGame = useGameStore((s) => s.startGame);
  const loadGame = useGameStore((s) => s.loadGame);
  const openPvpLobby = useGameStore((s) => s.openPvpLobby);
  const startPracticeArena = useGameStore((s) => s.startPracticeArena);
  const [controlsOpen, setControlsOpen] = useState(false);
  const [controlSettings, setControlSettings] = useState(() =>
    inputController.getControlSettings(),
  );
  const [activeDevice, setActiveDevice] = useState<'keyboard' | 'gamepad'>(() =>
    inputController.getActiveInputDevice(),
  );
  const menuRef = useRef<HTMLDivElement | null>(null);

  const navActive = phase === 'title' && !pvpLobbyOpen && !controlsOpen;

  useMenuFocusNav({
    active: navActive,
    containerRef: menuRef,
    orientation: 'grid',
    autoFocus: true,
    trapFocus: true,
  });

  useEffect(() => {
    const sync = () => {
      setControlSettings(inputController.getControlSettings());
      setActiveDevice(inputController.getActiveInputDevice());
    };
    const unsub = inputController.subscribe(sync);
    window.addEventListener('jahpiece:controls-changed', sync);
    return () => {
      unsub();
      window.removeEventListener('jahpiece:controls-changed', sync);
    };
  }, []);

  // Preserve Space/Enter quick-start when focus is not on another title button
  useEffect(() => {
    if (!navActive) return;
    const onKey = (e: KeyboardEvent) => {
      if (inputController.isQaLogOpen()) return;
      if (e.code === 'Enter' || e.code === 'Space') {
        const activeEl = document.activeElement as HTMLElement | null;
        if (activeEl && menuRef.current?.contains(activeEl) && activeEl.tagName === 'BUTTON') {
          // Let native button activation handle the currently focused option
          return;
        }
        e.preventDefault();
        soundFx.playUiConfirm();
        startGame();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [navActive, startGame]);

  if (phase !== 'title') return null;

  const pAttack = resolvePromptForDevice('attack', controlSettings, activeDevice).primary;
  const pDodge = resolvePromptForDevice('dodge', controlSettings, activeDevice).primary;
  const pPower1 = resolvePromptForDevice('power1', controlSettings, activeDevice).primary;
  const pPower2 = resolvePromptForDevice('power2', controlSettings, activeDevice).primary;
  const pInteract = resolvePromptForDevice('interact', controlSettings, activeDevice).primary;

  return (
    <div
      ref={menuRef}
      className="fixed inset-0 z-30 flex flex-col justify-between p-6 sm:p-10 pointer-events-none"
      style={{
        background:
          'linear-gradient(90deg, rgba(8, 19, 31, 0.9) 0%, rgba(8, 19, 31, 0.56) 46%, rgba(8, 19, 31, 0.08) 78%)',
      }}
    >
      {/* Top safe spacer */}
      <div className="h-2" />

      {/* Left-Third Asymmetric Title Lockup over high-contrast scrim */}
      <div className="max-w-xl pointer-events-auto">
        <svg
          viewBox="0 0 560 180"
          className="w-full max-w-[540px] h-auto mb-5 drop-shadow-[0_6px_18px_rgba(0,0,0,0.75)]"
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
          <line x1="98" y1="36" x2="536" y2="36" stroke="#d4a24c" strokeWidth="1.5" opacity="0.85" />
          <text
            x="98"
            y="26"
            fill="#f2cf72"
            fontSize="12.5"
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
            fill="#f9f1de"
            stroke="#08121d"
            strokeWidth="5.5"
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
            fill="#ece0c7"
            stroke="#08121d"
            strokeWidth="3"
            paintOrder="stroke fill"
            fontSize="16"
            fontWeight="700"
            letterSpacing="3.4"
            fontFamily="Cinzel, Georgia, serif"
          >
            GANGSTA PIRATE TALES
          </text>
          <text
            x="98"
            y="154"
            fill="#c3e5f2"
            stroke="#08121d"
            strokeWidth="2.5"
            paintOrder="stroke fill"
            fontSize="13.5"
            fontWeight="600"
            fontFamily="Plus Jakarta Sans, sans-serif"
          >
            Open-Sea Sailing · Physics Crafting · Crew Combat
          </text>
        </svg>

        {/* Primary & Secondary CTAs (Full Keyboard & PS5 D-Pad Navigable) */}
        <div className="flex flex-wrap items-center gap-3 mt-2">
          <button
            type="button"
            data-start="true"
            data-autofocus="true"
            onClick={() => {
              soundFx.playUiConfirm();
              startGame();
            }}
            className="px-7 py-3.5 rounded-md font-display font-bold text-base tracking-wider uppercase bg-[#c84236] hover:bg-[#dc4e41] text-[#fdf6e6] border-2 border-[#e7be5d] shadow-[0_8px_24px_rgba(0,0,0,0.55)] cursor-pointer whitespace-nowrap"
          >
            Set Sail
          </button>

          <button
            type="button"
            data-testid="title-pvp-arena-btn"
            onClick={() => {
              soundFx.playUiConfirm();
              openPvpLobby();
            }}
            className="px-5 py-3.5 rounded-md font-display font-bold text-sm tracking-wider uppercase bg-[#153147] hover:bg-[#1e4665] text-[#f4e5c4] border-2 border-[#4fd1c5] shadow-[0_6px_18px_rgba(0,0,0,0.45)] cursor-pointer whitespace-nowrap"
          >
            Battle Arena
          </button>

          <button
            type="button"
            data-testid="title-practice-arena-btn"
            onClick={() => {
              soundFx.playUiConfirm();
              startPracticeArena();
            }}
            className="px-5 py-3.5 rounded-md font-display font-bold text-sm tracking-wider uppercase bg-[#153147] hover:bg-[#1e4665] text-[#f4e5c4] border-2 border-[#e7be5d] shadow-[0_6px_18px_rgba(0,0,0,0.45)] cursor-pointer whitespace-nowrap"
          >
            Practice Arena
          </button>

          {hasSave && (
            <button
              type="button"
              onClick={() => {
                soundFx.playUiConfirm();
                loadGame();
              }}
              className="px-5 py-3.5 rounded-md font-display font-semibold text-sm tracking-wider uppercase bg-[#15293e] hover:bg-[#1e3956] text-[#f4e5c4] border border-[#d4a24c] shadow-[0_6px_18px_rgba(0,0,0,0.45)] cursor-pointer whitespace-nowrap"
            >
              Continue Voyage
            </button>
          )}
        </div>

        <div className="mt-3">
          <button
            type="button"
            data-testid="title-controls-btn"
            onClick={() => {
              soundFx.playUiConfirm();
              setControlsOpen(true);
            }}
            className="px-4 py-2.5 rounded-md text-xs font-semibold tracking-wider uppercase bg-[#0e2234] hover:bg-[#16344f] text-[#d5f4f1] border border-[#4fd1c5]/55 inline-flex items-center gap-2 cursor-pointer whitespace-nowrap shadow-[0_6px_16px_rgba(0,0,0,0.4)]"
          >
            <Gamepad2 className="w-4 h-4 text-[#4fd1c5]" />
            <span>Controls</span>
          </button>
        </div>
      </div>

      {/* High-contrast bottom control hint bar — stays >= 4.5:1 legible over bright sunlit beaches */}
      <div className="pointer-events-none -mx-6 sm:-mx-10 -mb-6 sm:-mb-10 px-6 sm:px-10 py-3.5 bg-gradient-to-t from-[#07111c]/95 via-[#07111c]/82 to-transparent">
        <div
          data-testid="title-controls-hint"
          className="inline-flex flex-wrap items-center gap-x-3 gap-y-1 px-3.5 py-2 rounded-md bg-[#0b1826]/92 border border-[#d4a24c]/35 text-xs sm:text-sm text-[#f2e8d3] font-medium"
        >
          {activeDevice === 'gamepad' ? (
            <>
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#64e8dc]">
                <Gamepad2 className="w-4 h-4" />
                <span>PS5 DualSense</span>
              </span>
              <span aria-hidden="true" className="text-[#8ba6bd]">·</span>
              <span>D-Pad Navigate</span>
              <span aria-hidden="true" className="text-[#8ba6bd]">·</span>
              <span>✕ Select</span>
              <span aria-hidden="true" className="text-[#8ba6bd]">·</span>
              <span>{pAttack} Attack</span>
              <span aria-hidden="true" className="text-[#8ba6bd]">·</span>
              <span>{pDodge} Dodge</span>
              <span aria-hidden="true" className="text-[#8ba6bd]">·</span>
              <span>{pPower1}/{pPower2} Powers</span>
              <span aria-hidden="true" className="text-[#8ba6bd]">·</span>
              <span>{pInteract} Interact</span>
            </>
          ) : (
            <>
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#f4c96b]">
                <Keyboard className="w-4 h-4" />
                <span>Keyboard</span>
              </span>
              <span aria-hidden="true" className="text-[#8ba6bd]">·</span>
              <span>Arrows + Enter Navigate</span>
              <span aria-hidden="true" className="text-[#8ba6bd]">·</span>
              <span>WASD Move</span>
              <span aria-hidden="true" className="text-[#8ba6bd]">·</span>
              <span>{pAttack} Attack</span>
              <span aria-hidden="true" className="text-[#8ba6bd]">·</span>
              <span>{pDodge} Dodge</span>
              <span aria-hidden="true" className="text-[#8ba6bd]">·</span>
              <span>{pInteract} Interact</span>
              <span aria-hidden="true" className="text-[#8ba6bd]">·</span>
              <span>Esc Pause</span>
            </>
          )}
        </div>
      </div>

      <ControlsRemapperModal open={controlsOpen} onClose={() => setControlsOpen(false)} />
    </div>
  );
}
