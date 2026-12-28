import React, { useRef, useState } from 'react';
import {
  Play,
  RotateCcw,
  Save,
  Home,
  Swords,
  SlidersHorizontal,
  Gamepad2,
  Compass,
  SkipForward,
  AlertTriangle,
  Eye,
} from 'lucide-react';
import { useGameStore } from '../game/store';
import { COMBAT_FEEL_PRESETS } from '../game/variations';
import {
  CameraShakeScale,
  HudDensityMode,
  HudOpacityOption,
  UiScaleOption,
} from '../game/uiPreferences';
import { useMenuFocusNav } from '../hooks/useMenuFocusNav';
import { soundFx } from '../game/audio';
import { ControlsRemapperModal } from './ControlsRemapperModal';

export function PauseModal() {
  const phase = useGameStore((s) => s.phase);
  const resumeGame = useGameStore((s) => s.resumeGame);
  const quitToTitle = useGameStore((s) => s.quitToTitle);
  const saveGame = useGameStore((s) => s.saveGame);
  const resetNewVoyage = useGameStore((s) => s.resetNewVoyage);
  const bounty = useGameStore((s) => s.bounty);
  const gold = useGameStore((s) => s.gold);
  const crewCount = useGameStore((s) => s.db.crew.filter((c) => c.recruited).length);
  const combatMode = useGameStore((s) => s.combatMode);
  const setCombatMode = useGameStore((s) => s.setCombatMode);
  const showDamageVisuals = useGameStore((s) => s.showDamageVisuals);
  const setShowDamageVisuals = useGameStore((s) => s.setShowDamageVisuals);
  const uiPrefs = useGameStore((s) => s.uiPrefs);
  const updateUiPrefs = useGameStore((s) => s.updateUiPrefs);
  const pvpActive = useGameStore((s) => s.pvpActive);
  const pvpConfig = useGameStore((s) => s.pvpConfig);
  const openPvpLobby = useGameStore((s) => s.openPvpLobby);
  const rematchPvp = useGameStore((s) => s.rematchPvp);
  const exitPvpArena = useGameStore((s) => s.exitPvpArena);
  const startPracticeArena = useGameStore((s) => s.startPracticeArena);
  const practiceArenaActive = useGameStore((s) => s.practiceArenaActive);
  const exitPracticeArena = useGameStore((s) => s.exitPracticeArena);
  const tutorial = useGameStore((s) => s.tutorial);
  const startTutorial = useGameStore((s) => s.startTutorial);
  const skipTutorial = useGameStore((s) => s.skipTutorial);

  const [controlsOpen, setControlsOpen] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  const modalRef = useRef<HTMLDivElement | null>(null);
  const confirmRef = useRef<HTMLDivElement | null>(null);

  useMenuFocusNav({
    active: phase === 'paused' && pvpActive && !controlsOpen && !confirmResetOpen,
    containerRef: modalRef,
    orientation: 'grid',
    onCancel: () => resumeGame(),
  });

  useMenuFocusNav({
    active: phase === 'paused' && pvpActive && confirmResetOpen,
    containerRef: confirmRef,
    orientation: 'horizontal',
    onCancel: () => setConfirmResetOpen(false),
  });

  if (phase !== 'paused' || !pvpActive) return null;

  const accessibilityControls = (
    <div
      data-testid="pause-accessibility-panel"
      className="nautical-card rounded-lg p-3 mb-3 space-y-3"
    >
      <div className="flex items-center justify-between text-xs font-semibold text-[#e7be5d]">
        <span className="inline-flex items-center gap-1.5">
          <Eye className="w-4 h-4 text-[#4fd1c5]" />
          <span>Display &amp; Accessibility</span>
        </span>
        <span className="text-xs text-[#b4cadb]">MacBook / Controller</span>
      </div>

      {/* UI Scale */}
      <div>
        <div className="flex items-center justify-between text-xs text-[#d6e4f0] mb-1">
          <span>HUD Scale</span>
          <span className="font-mono-num text-[#f4c96b]">{Math.round(uiPrefs.uiScale * 100)}%</span>
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          {([0.9, 1, 1.15, 1.25] as UiScaleOption[]).map((scale) => (
            <button
              key={scale}
              type="button"
              data-testid={`pause-scale-${Math.round(scale * 100)}`}
              onClick={() => {
                soundFx.playUiConfirm();
                updateUiPrefs({ uiScale: scale });
              }}
              className={`py-1.5 rounded text-xs font-bold cursor-pointer border font-mono-num ${
                uiPrefs.uiScale === scale
                  ? 'bg-[#1f6a64] text-[#e6fffa] border-[#4fd1c5]'
                  : 'bg-[#112336] text-[#c2d6e6] border-[#2e4861] hover:border-[#64e8dc]'
              }`}
            >
              {Math.round(scale * 100)}%
            </button>
          ))}
        </div>
      </div>

      {/* HUD Density (Dynamic Disclosure) */}
      <div>
        <div className="flex items-center justify-between text-xs text-[#d6e4f0] mb-1">
          <span>HUD Density</span>
          <span className="text-xs text-[#b4cadb] capitalize">{uiPrefs.hudDensity}</span>
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {(
            [
              { id: 'dynamic', label: 'Dynamic' },
              { id: 'full', label: 'Full' },
              { id: 'minimal', label: 'Minimal' },
            ] as Array<{ id: HudDensityMode; label: string }>
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              data-testid={`pause-hud-density-${opt.id}`}
              onClick={() => {
                soundFx.playUiConfirm();
                updateUiPrefs({ hudDensity: opt.id });
              }}
              className={`py-1.5 rounded text-xs font-bold cursor-pointer border ${
                uiPrefs.hudDensity === opt.id
                  ? 'bg-[#1f6a64] text-[#e6fffa] border-[#4fd1c5]'
                  : 'bg-[#112336] text-[#c2d6e6] border-[#2e4861] hover:border-[#64e8dc]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* HUD Opacity & Camera Shake */}
      <div className="grid grid-cols-2 gap-2.5">
        <div>
          <div className="text-xs text-[#d6e4f0] mb-1">HUD Opacity</div>
          <div className="grid grid-cols-3 gap-1">
            {([0.78, 0.9, 1] as HudOpacityOption[]).map((op) => (
              <button
                key={op}
                type="button"
                data-testid={`pause-opacity-${Math.round(op * 100)}`}
                onClick={() => {
                  soundFx.playUiConfirm();
                  updateUiPrefs({ hudOpacity: op });
                }}
                className={`py-1.5 rounded text-xs font-bold cursor-pointer border font-mono-num ${
                  uiPrefs.hudOpacity === op
                    ? 'bg-[#1f6a64] text-[#e6fffa] border-[#4fd1c5]'
                    : 'bg-[#112336] text-[#c2d6e6] border-[#2e4861]'
                }`}
              >
                {Math.round(op * 100)}%
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="text-xs text-[#d6e4f0] mb-1">Camera Shake</div>
          <div className="grid grid-cols-3 gap-1">
            {(
              [
                { v: 0, l: 'Off' },
                { v: 0.5, l: '50%' },
                { v: 1, l: 'Full' },
              ] as Array<{ v: CameraShakeScale; l: string }>
            ).map((opt) => (
              <button
                key={opt.l}
                type="button"
                data-testid={`pause-shake-${opt.l.toLowerCase()}`}
                onClick={() => {
                  soundFx.playUiConfirm();
                  updateUiPrefs({ cameraShakeScale: opt.v });
                }}
                className={`py-1.5 rounded text-xs font-bold cursor-pointer border ${
                  uiPrefs.cameraShakeScale === opt.v
                    ? 'bg-[#1f6a64] text-[#e6fffa] border-[#4fd1c5]'
                    : 'bg-[#112336] text-[#c2d6e6] border-[#2e4861]'
                }`}
              >
                {opt.l}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Reduced Motion, Sprint Hold/Toggle & Combat FX */}
      <div className="grid grid-cols-3 gap-1.5 pt-1 border-t border-[#d4a24c]/20">
        <button
          type="button"
          data-testid="pause-reduced-motion-toggle"
          onClick={() => {
            soundFx.playUiConfirm();
            updateUiPrefs({ reducedMotion: !uiPrefs.reducedMotion });
          }}
          className={`py-1.5 px-2 rounded text-xs font-bold cursor-pointer border ${
            uiPrefs.reducedMotion
              ? 'bg-[#1f6a64] text-[#e6fffa] border-[#4fd1c5]'
              : 'bg-[#112336] text-[#c2d6e6] border-[#2e4861]'
          }`}
        >
          Motion: {uiPrefs.reducedMotion ? 'Reduced' : 'Normal'}
        </button>

        <button
          type="button"
          data-testid="pause-sprint-mode-toggle"
          onClick={() => {
            soundFx.playUiConfirm();
            updateUiPrefs({ sprintMode: uiPrefs.sprintMode === 'hold' ? 'toggle' : 'hold' });
          }}
          className={`py-1.5 px-2 rounded text-xs font-bold cursor-pointer border ${
            uiPrefs.sprintMode === 'toggle'
              ? 'bg-[#1f6a64] text-[#e6fffa] border-[#4fd1c5]'
              : 'bg-[#112336] text-[#c2d6e6] border-[#2e4861]'
          }`}
        >
          Sprint: {uiPrefs.sprintMode === 'toggle' ? 'Toggle' : 'Hold'}
        </button>

        <button
          type="button"
          data-testid={showDamageVisuals ? 'pause-damage-fx-on' : 'pause-damage-fx-off'}
          onClick={() => {
            soundFx.playUiConfirm();
            setShowDamageVisuals(!showDamageVisuals);
          }}
          className={`py-1.5 px-2 rounded text-xs font-bold cursor-pointer border ${
            showDamageVisuals
              ? 'bg-[#1f6a64] text-[#e6fffa] border-[#4fd1c5]'
              : 'bg-[#c84236] text-[#fff6e5] border-[#f4c96b]'
          }`}
        >
          Hit FX: {showDamageVisuals ? 'On' : 'Off'}
        </button>
      </div>
    </div>
  );

  if (pvpActive) {
    return (
      <div className="fixed inset-0 z-40 bg-[#07111c]/82 flex items-center justify-center p-4">
        <div
          ref={modalRef}
          role="dialog"
          aria-modal="true"
          aria-label="Arena Paused"
          className="nautical-panel rounded-xl p-5 max-w-md w-full max-h-[90vh] overflow-y-auto nautical-scroll"
        >
          <h2 className="font-display font-extrabold text-2xl text-[#f7eed9] tracking-wider text-center">
            ARENA PAUSED
          </h2>
          <p className="text-xs text-[#b4cadb] text-center mt-1 mb-4 font-mono-num">
            {pvpConfig.format.toUpperCase()} ·{' '}
            {pvpConfig.combatMode === 'open-world' ? 'Open-World' : 'Turn-Based'} ·{' '}
            {COMBAT_FEEL_PRESETS[pvpConfig.feelPreset].label}
          </p>

          {accessibilityControls}

          <div className="space-y-2.5">
            <button
              type="button"
              data-autofocus="true"
              onClick={() => {
                soundFx.playUiConfirm();
                resumeGame();
              }}
              className="w-full py-2.5 rounded-md font-display font-bold text-sm uppercase tracking-wider bg-[#c84236] hover:bg-[#dc4e41] text-[#fff6e5] border border-[#f2cf72] flex items-center justify-center gap-2 cursor-pointer"
            >
              <Play className="w-4 h-4" /> Resume Match
            </button>
            <button
              type="button"
              onClick={() => {
                soundFx.playUiConfirm();
                rematchPvp();
              }}
              className="w-full py-2.5 rounded-md font-semibold text-xs uppercase tracking-wider bg-[#1a344c] hover:bg-[#234563] text-[#f5ebd6] border border-[#d4a24c]/50 flex items-center justify-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4 text-[#f4c96b]" /> Instant Rematch
            </button>
            <button
              type="button"
              onClick={() => {
                soundFx.playUiConfirm();
                exitPvpArena(true);
              }}
              className="w-full py-2.5 rounded-md font-semibold text-xs uppercase tracking-wider bg-[#15283b] hover:bg-[#1e3750] text-[#e5d8bc] border border-[#4fd1c5]/40 flex items-center justify-center gap-2 cursor-pointer"
            >
              <SlidersHorizontal className="w-4 h-4 text-[#4fd1c5]" /> Change Arena Setup
            </button>
            <button
              type="button"
              data-testid="pause-controls-btn"
              onClick={() => {
                soundFx.playUiConfirm();
                setControlsOpen(true);
              }}
              className="w-full py-2.5 rounded-md font-semibold text-xs uppercase tracking-wider bg-[#15344b] hover:bg-[#1e4969] text-[#f5ebd6] border border-[#4fd1c5]/55 flex items-center justify-center gap-2 cursor-pointer"
            >
              <Gamepad2 className="w-4 h-4 text-[#4fd1c5]" /> Controls
            </button>
            <button
              type="button"
              onClick={() => {
                soundFx.playUiCancel();
                exitPvpArena(false);
              }}
              className="w-full py-2.5 rounded-md font-semibold text-xs uppercase tracking-wider bg-[#0f1f30] hover:bg-[#182d42] text-[#c2d6e6] border border-[#d4a24c]/25 flex items-center justify-center gap-2 cursor-pointer"
            >
              <Home className="w-4 h-4" /> Exit Battle Arena
            </button>
          </div>
        </div>
        <ControlsRemapperModal open={controlsOpen} onClose={() => setControlsOpen(false)} />
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-40 bg-[#07111c]/82 flex items-center justify-center p-4">
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-label="Voyage Paused"
        className="nautical-panel rounded-xl p-5 max-w-md w-full max-h-[90vh] overflow-y-auto nautical-scroll"
      >
        <h2 className="font-display font-extrabold text-2xl text-[#f7eed9] tracking-wider text-center">
          VOYAGE PAUSED
        </h2>
        <p className="text-xs text-[#b4cadb] text-center mt-1 mb-3">
          Suncrest Sea · Captain’s Log
        </p>

        <div className="grid grid-cols-3 gap-2 mb-3 font-mono-num text-center">
          <div className="nautical-card rounded-md p-2">
            <div className="text-xs text-[#b4cadb]">Crew</div>
            <div className="text-sm font-bold text-[#f7eed9]">{crewCount}</div>
          </div>
          <div className="nautical-card rounded-md p-2">
            <div className="text-xs text-[#b4cadb]">Gold</div>
            <div className="text-sm font-bold text-[#f2cf72]">{gold}G</div>
          </div>
          <div className="nautical-card rounded-md p-2">
            <div className="text-xs text-[#b4cadb]">Bounty</div>
            <div className="text-xs font-bold text-[#f28479] mt-0.5">
              ฿{(bounty / 1000000).toFixed(1)}M
            </div>
          </div>
        </div>

        {/* Combat Style Setting Toggle */}
        <div className="nautical-card rounded-lg p-2.5 mb-3">
          <div className="text-xs font-semibold text-[#d6e4f0] mb-1.5 text-center">
            Combat Style
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => {
                soundFx.playUiConfirm();
                setCombatMode('open-world');
              }}
              className={`py-1.5 rounded text-xs font-bold cursor-pointer border ${
                combatMode === 'open-world'
                  ? 'bg-[#c84236] text-[#fff6e5] border-[#f4c96b]'
                  : 'bg-[#112336] text-[#c2d6e6] border-[#2e4861]'
              }`}
            >
              Open-World
            </button>
            <button
              type="button"
              onClick={() => {
                soundFx.playUiConfirm();
                setCombatMode('turn-based');
              }}
              className={`py-1.5 rounded text-xs font-bold cursor-pointer border ${
                combatMode === 'turn-based'
                  ? 'bg-[#1f6a64] text-[#e0fffa] border-[#4fd1c5]'
                  : 'bg-[#112336] text-[#c2d6e6] border-[#2e4861]'
              }`}
            >
              Turn-Based
            </button>
          </div>
        </div>

        {accessibilityControls}

        <div className="space-y-2">
          <button
            type="button"
            data-autofocus="true"
            onClick={() => {
              soundFx.playUiConfirm();
              resumeGame();
            }}
            className="w-full py-2.5 rounded-md font-display font-bold text-sm uppercase tracking-wider bg-[#c84236] hover:bg-[#dc4e41] text-[#fff6e5] border border-[#f2cf72] flex items-center justify-center gap-2 cursor-pointer"
          >
            <Play className="w-4 h-4" /> Resume Voyage
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              data-testid="pause-controls-btn"
              onClick={() => {
                soundFx.playUiConfirm();
                setControlsOpen(true);
              }}
              className="py-2.5 rounded-md font-semibold text-xs uppercase tracking-wider bg-[#15344b] hover:bg-[#1e4969] text-[#f5ebd6] border border-[#4fd1c5]/60 flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Gamepad2 className="w-4 h-4 text-[#4fd1c5]" /> Controls
            </button>
            <button
              type="button"
              data-testid="pause-pvp-arena-btn"
              onClick={() => {
                soundFx.playUiConfirm();
                openPvpLobby();
              }}
              className="py-2.5 rounded-md font-semibold text-xs uppercase tracking-wider bg-[#15344b] hover:bg-[#1e4969] text-[#f5ebd6] border border-[#4fd1c5]/60 flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Swords className="w-4 h-4 text-[#4fd1c5]" /> Battle Arena
            </button>
          </div>

          <button
            type="button"
            data-testid="pause-practice-arena-btn"
            onClick={() => {
              soundFx.playUiConfirm();
              if (practiceArenaActive) exitPracticeArena();
              else startPracticeArena();
              resumeGame();
            }}
            className="w-full py-2.5 rounded-md font-semibold text-xs uppercase tracking-wider bg-[#15344b] hover:bg-[#1e4969] text-[#f5ebd6] border border-[#e7be5d]/60 flex items-center justify-center gap-1.5 cursor-pointer"
          >
            {practiceArenaActive ? 'Leave Practice Arena' : 'Practice Arena'}
          </button>

          <button
            type="button"
            onClick={() => {
              soundFx.playUiConfirm();
              saveGame();
              resumeGame();
            }}
            className="w-full py-2.5 rounded-md font-semibold text-xs uppercase tracking-wider bg-[#1a344c] hover:bg-[#234563] text-[#f5ebd6] border border-[#d4a24c]/50 flex items-center justify-center gap-2 cursor-pointer"
          >
            <Save className="w-4 h-4 text-[#4fd1c5]" /> Save Voyage
          </button>

          <button
            type="button"
            data-testid="pause-tutorial-btn"
            onClick={() => {
              soundFx.playUiConfirm();
              if (tutorial.active) {
                skipTutorial();
              } else {
                startTutorial();
              }
            }}
            className="w-full py-2.5 rounded-md font-semibold text-xs uppercase tracking-wider bg-[#15283b] hover:bg-[#1e3750] text-[#f5ebd6] border border-[#e7be5d]/45 flex items-center justify-center gap-2 cursor-pointer"
          >
            {tutorial.active ? (
              <>
                <SkipForward className="w-4 h-4 text-[#e7be5d]" /> Skip Tutorial to Windward Cay
              </>
            ) : (
              <>
                <Compass className="w-4 h-4 text-[#e7be5d]" /> Replay Tutorial Island
              </>
            )}
          </button>

          {/* Isolated Destructive & Exit Zone */}
          <div className="pt-2 mt-2 border-t border-[#d4a24c]/25 grid grid-cols-2 gap-2">
            <button
              type="button"
              data-testid="pause-reset-voyage-btn"
              onClick={() => {
                soundFx.playUiFocus();
                setConfirmResetOpen(true);
              }}
              className="py-2.5 rounded-md font-semibold text-xs uppercase tracking-wider bg-[#34161a] hover:bg-[#491e24] text-[#ffd7d2] border border-[#e05246]/55 flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4 text-[#ff8a80]" /> New Voyage
            </button>
            <button
              type="button"
              onClick={() => {
                soundFx.playUiCancel();
                quitToTitle();
              }}
              className="py-2.5 rounded-md font-semibold text-xs uppercase tracking-wider bg-[#0f1f30] hover:bg-[#182d42] text-[#c2d6e6] border border-[#d4a24c]/25 flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Home className="w-4 h-4" /> Title Screen
            </button>
          </div>
        </div>
      </div>

      {/* Destructive Reset 2-Step Confirmation Modal (Cancel left & auto-focused, Confirm right) */}
      {confirmResetOpen && (
        <div
          data-testid="confirm-reset-modal"
          role="dialog"
          aria-modal="true"
          aria-label="Confirm Restart New Voyage"
          className="fixed inset-0 z-50 bg-[#050d16]/85 flex items-center justify-center p-4"
        >
          <div
            ref={confirmRef}
            className="nautical-panel rounded-xl p-5 max-w-sm w-full border-2 border-[#e05246]"
          >
            <div className="flex items-center gap-2 text-[#ff8a80] font-display font-bold text-lg">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <span>Restart New Voyage?</span>
            </div>
            <p className="text-sm text-[#d6e4f0] mt-2 leading-relaxed">
              This will erase your current crew, ship upgrades, gold, and story progress in this slot.
            </p>
            <div className="flex items-center justify-between gap-3 mt-5">
              <button
                type="button"
                data-autofocus="true"
                data-testid="confirm-reset-cancel-btn"
                onClick={() => {
                  soundFx.playUiCancel();
                  setConfirmResetOpen(false);
                }}
                className="flex-1 py-2.5 rounded-md text-xs font-bold uppercase tracking-wider bg-[#152d44] hover:bg-[#1f4060] text-[#f5ebd6] border border-[#d4a24c]/50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                data-testid="confirm-reset-confirm-btn"
                onClick={() => {
                  soundFx.playUiConfirm();
                  setConfirmResetOpen(false);
                  resetNewVoyage();
                }}
                className="flex-1 py-2.5 rounded-md text-xs font-bold uppercase tracking-wider bg-[#c84236] hover:bg-[#dc4e41] text-[#fff6e5] border border-[#ff8a80] cursor-pointer"
              >
                Reset Voyage
              </button>
            </div>
          </div>
        </div>
      )}

      <ControlsRemapperModal open={controlsOpen} onClose={() => setControlsOpen(false)} />
    </div>
  );
}
