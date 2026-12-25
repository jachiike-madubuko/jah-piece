import React, { useEffect, useRef, useState } from 'react';
import {
  Anchor,
  CheckCircle2,
  Circle,
  Compass,
  Gamepad2,
  Keyboard,
  SkipForward,
  Swords,
} from 'lucide-react';
import { useGameStore } from '../game/store';
import { inputController } from '../game/input';
import {
  formatGamepadBinding,
  formatKeyboardCode,
} from '../game/controlBindings';
import {
  TUTORIAL_MISSIONS,
  getCurrentTutorialMission,
} from '../game/tutorialEngine';
import { useMenuFocusNav } from '../hooks/useMenuFocusNav';
import { soundFx } from '../game/audio';

/**
 * Compact Tutorial Mission Tracker card rendered inside GameHud's top-left flex column
 * so it stacks naturally below Vitality & Live Squad Strip with zero fixed-pixel overlap.
 */
export function TutorialMissionTrackerCard() {
  const phase = useGameStore((s) => s.phase);
  const activePanel = useGameStore((s) => s.activePanel);
  const pvpActive = useGameStore((s) => s.pvpActive);
  const isSailing = useGameStore((s) => s.isSailing);
  const openWorldFight = useGameStore((s) => s.openWorldFight);
  const tutorial = useGameStore((s) => s.tutorial);
  const reopenTutorialPopup = useGameStore((s) => s.reopenTutorialPopup);
  const skipTutorial = useGameStore((s) => s.skipTutorial);
  const launchTutorialSpar = useGameStore((s) => s.launchTutorialSpar);
  const sailTutorialToWindward = useGameStore((s) => s.sailTutorialToWindward);

  const mission = getCurrentTutorialMission(tutorial);

  if (
    phase !== 'playing' ||
    pvpActive ||
    !tutorial.active ||
    !mission ||
    tutorial.popupOpen ||
    activePanel
  ) {
    return null;
  }

  const completedCount = mission.objectives.filter(
    (obj) => tutorial.completedObjectives[obj.id],
  ).length;
  const totalCount = mission.objectives.length;

  return (
    <aside
      data-testid="tutorial-tracker"
      aria-label="Tutorial Mission Progress"
      className="pointer-events-auto min-w-[260px] max-w-[330px] w-full"
    >
      <div className="nautical-panel rounded-lg px-3.5 py-2.5 border border-[#e7be5d]/80 shadow-[0_10px_28px_rgba(0,0,0,0.58)]">
        <div className="pb-2 border-b border-[#d4a24c]/25">
          <div className="text-xs font-semibold uppercase tracking-[0.1em] text-[#f2cf72] flex items-center gap-1.5">
            <Compass className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{mission.kicker}</span>
          </div>
          <div className="font-display font-bold text-sm text-[#f7eed9] tracking-wide mt-0.5 leading-snug">
            {mission.title}
          </div>

          <div className="flex items-center gap-1.5 mt-2">
            <button
              type="button"
              tabIndex={-1}
              data-testid="tutorial-help-btn"
              onClick={(e) => {
                e.currentTarget.blur();
                soundFx.playUiConfirm();
                reopenTutorialPopup();
              }}
              className="flex-1 justify-center px-2.5 py-1.5 rounded text-xs font-semibold bg-[#16344f] hover:bg-[#1f476b] text-[#d5f4f1] border border-[#4fd1c5]/55 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Gamepad2 className="w-3.5 h-3.5 text-[#4fd1c5]" />
              <span>Controls</span>
            </button>
            <button
              type="button"
              tabIndex={-1}
              data-testid="tutorial-tracker-skip-btn"
              onClick={(e) => {
                e.currentTarget.blur();
                soundFx.playUiCancel();
                skipTutorial();
              }}
              className="flex-1 justify-center px-2.5 py-1.5 rounded text-xs font-semibold bg-[#132638] hover:bg-[#1d3952] text-[#ece0c7] border border-[#d4a24c]/45 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <SkipForward className="w-3.5 h-3.5 text-[#e7be5d]" />
              <span>Skip Tutorial</span>
            </button>
          </div>
        </div>

        {/* Live Objective Checklist */}
        <ul className="mt-2 space-y-1.5">
          {mission.objectives.map((obj) => {
            const done = tutorial.completedObjectives[obj.id];
            return (
              <li
                key={obj.id}
                data-testid={`tutorial-obj-${obj.id}`}
                data-completed={done ? 'true' : 'false'}
                className={`flex items-center gap-2 text-xs leading-snug ${
                  done ? 'text-[#7ef0e4] line-through opacity-85' : 'text-[#f2e8d3]'
                }`}
              >
                {done ? (
                  <CheckCircle2 className="w-4 h-4 text-[#4fd1c5] shrink-0" />
                ) : (
                  <Circle className="w-4 h-4 text-[#d4a24c] shrink-0" />
                )}
                <span>{obj.label}</span>
              </li>
            );
          })}
        </ul>

        {/* Contextual Quick Action Row for Sparring (Mission 3) or Departure (Mission 4) */}
        <div className="mt-2.5 pt-2 border-t border-[#d4a24c]/20 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-[#b4cadb] font-mono-num">
            {completedCount}/{totalCount} Done · +{mission.rewardGold}G
          </span>

          {mission.id === 'combat_sparring' && !openWorldFight && (
            <button
              type="button"
              tabIndex={-1}
              data-testid="tutorial-launch-spar-btn"
              onClick={(e) => {
                e.currentTarget.blur();
                soundFx.playUiConfirm();
                launchTutorialSpar();
              }}
              className="px-2.5 py-1.5 rounded font-bold uppercase tracking-wider text-xs bg-[#c84236] hover:bg-[#dc4e41] text-[#fff6e5] border border-[#f4c96b] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Swords className="w-3.5 h-3.5" />
              <span>Start Sparring</span>
            </button>
          )}

          {mission.id === 'board_and_sail' && (
            <button
              type="button"
              tabIndex={-1}
              data-testid="tutorial-sail-windward-btn"
              onClick={(e) => {
                e.currentTarget.blur();
                soundFx.playUiConfirm();
                sailTutorialToWindward();
              }}
              className="px-2.5 py-1.5 rounded font-bold uppercase tracking-wider text-xs bg-[#1f6a64] hover:bg-[#27827b] text-[#e6fffa] border border-[#4fd1c5] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Anchor className="w-3.5 h-3.5" />
              <span>{isSailing ? 'Dock at Windward Cay' : 'Sail to Windward Cay'}</span>
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}

export function TutorialOverlay() {
  const phase = useGameStore((s) => s.phase);
  const pvpActive = useGameStore((s) => s.pvpActive);
  const openWorldFight = useGameStore((s) => s.openWorldFight);
  const tutorial = useGameStore((s) => s.tutorial);
  const dismissTutorialPopup = useGameStore((s) => s.dismissTutorialPopup);
  const skipTutorial = useGameStore((s) => s.skipTutorial);
  const launchTutorialSpar = useGameStore((s) => s.launchTutorialSpar);

  const [controlSettings, setControlSettings] = useState(() =>
    inputController.getControlSettings(),
  );
  const [activeDevice, setActiveDevice] = useState<'keyboard' | 'gamepad'>(() =>
    inputController.getActiveInputDevice(),
  );
  const popupRef = useRef<HTMLDivElement | null>(null);

  const popupActive = phase === 'playing' && !pvpActive && tutorial.active && tutorial.popupOpen;

  useMenuFocusNav({
    active: popupActive,
    containerRef: popupRef,
    orientation: 'horizontal',
    onCancel: () => dismissTutorialPopup(),
  });

  // Sync live control bindings & active input device whenever remapped or toggled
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

  const mission = getCurrentTutorialMission(tutorial);

  if (!popupActive || !mission) {
    return null;
  }

  const resolveControlBadges = (
    actionId: (typeof mission.controlHints)[number]['actionId'],
    keyboardFallback: string,
    ps5Fallback: string,
  ) => {
    if (!actionId) {
      return { kb: keyboardFallback, ps5: ps5Fallback };
    }
    const entry = controlSettings.bindings[actionId];
    if (!entry) {
      return { kb: keyboardFallback, ps5: ps5Fallback };
    }
    return {
      kb: formatKeyboardCode(entry.keyboard),
      ps5: formatGamepadBinding(entry.gamepad),
    };
  };

  return (
    <div
      data-testid="tutorial-popup"
      role="dialog"
      aria-modal="true"
      aria-label={mission.title}
      className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-[#07111c]/74 pointer-events-auto"
    >
      <div
        ref={popupRef}
        className="nautical-panel rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto nautical-scroll border-2 border-[#e7be5d] shadow-[0_20px_54px_rgba(0,0,0,0.75)]"
      >
        {/* Editorial Header & 4-Mission Progress Track */}
        <div className="px-5 pt-4 pb-3.5 border-b border-[#d4a24c]/30 bg-[#0d1f30]">
          <div className="flex items-center justify-between gap-3 mb-2">
            <div className="text-xs font-bold uppercase tracking-[0.16em] text-[#f2cf72] flex items-center gap-1.5">
              <Compass className="w-4 h-4 shrink-0" />
              <span>{mission.kicker}</span>
            </div>
            <span className="font-mono-num text-xs font-bold text-[#64e8dc]">
              Corsair’s Cove · Training Atoll
            </span>
          </div>

          {/* 4-Step Mission Progress Bar */}
          <div className="grid grid-cols-4 gap-1.5 mb-2.5">
            {TUTORIAL_MISSIONS.map((m, idx) => (
              <div
                key={m.id}
                className={`h-1.5 rounded-sm ${
                  idx < tutorial.missionIndex
                    ? 'bg-[#4fd1c5]'
                    : idx === tutorial.missionIndex
                      ? 'bg-[#e7be5d]'
                      : 'bg-[#1c334a]'
                }`}
              />
            ))}
          </div>

          <h2 className="font-display font-extrabold text-2xl text-[#f7eed9] tracking-wide">
            {mission.title}
          </h2>
          <p className="text-sm text-[#e0d4bc] mt-1.5 leading-relaxed">
            {mission.popupBody}
          </p>
        </div>

        {/* Live Controls Teaching Grid (Highlights Active Device First + Shows Secondary) */}
        <div className="px-5 py-4 space-y-4 bg-[#0a1826]">
          <div className="flex items-center justify-between text-xs uppercase tracking-wider text-[#b4cadb] font-semibold">
            <span
              className={`inline-flex items-center gap-1.5 ${
                activeDevice === 'keyboard' ? 'text-[#f4c96b]' : 'text-[#9cb6ca]'
              }`}
            >
              <Keyboard className="w-4 h-4" />
              <span>Keyboard{activeDevice === 'keyboard' ? ' (Active)' : ''}</span>
            </span>
            <span
              className={`inline-flex items-center gap-1.5 ${
                activeDevice === 'gamepad' ? 'text-[#64e8dc]' : 'text-[#9cb6ca]'
              }`}
            >
              <Gamepad2 className="w-4 h-4" />
              <span>PS5 DualSense{activeDevice === 'gamepad' ? ' (Active)' : ''}</span>
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {mission.controlHints.map((hint) => {
              const badges = resolveControlBadges(
                hint.actionId,
                hint.keyboardFallback,
                hint.ps5Fallback,
              );
              const primaryBadge = activeDevice === 'gamepad' ? badges.ps5 : badges.kb;
              const secondaryBadge = activeDevice === 'gamepad' ? badges.kb : badges.ps5;
              return (
                <div
                  key={hint.label}
                  className="nautical-card rounded-lg p-3 border border-[#2c4a66] flex flex-col justify-between gap-1.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-sm font-bold text-[#f7eed9]">{hint.label}</span>
                    <div className="flex items-center gap-1.5 shrink-0 font-mono-num text-xs">
                      <kbd
                        className={`px-2 py-0.5 rounded font-bold border ${
                          activeDevice === 'gamepad'
                            ? 'bg-[#14373c] text-[#7ef0e4] border-[#4fd1c5]/75'
                            : 'bg-[#1d3952] text-[#f7d47c] border-[#e7be5d]/75'
                        }`}
                      >
                        {primaryBadge}
                      </kbd>
                      <span className="text-[#9cb6ca] text-xs">{secondaryBadge}</span>
                    </div>
                  </div>
                  <p className="text-xs text-[#bdd1e0] leading-relaxed">{hint.note}</p>
                </div>
              );
            })}
          </div>

          {/* Mission Objectives Box */}
          <div className="nautical-card rounded-lg px-4 py-3 border border-[#d4a24c]/35">
            <div className="flex items-center justify-between text-xs uppercase tracking-wider font-semibold text-[#f2cf72] mb-2">
              <span>Mission Objectives</span>
              <span className="font-mono-num text-[#f4c96b]">+{mission.rewardGold}G Bonus</span>
            </div>
            <ul className="space-y-1.5">
              {mission.objectives.map((obj) => {
                const done = tutorial.completedObjectives[obj.id];
                return (
                  <li
                    key={obj.id}
                    className={`flex items-center gap-2 text-sm ${
                      done ? 'text-[#7ef0e4] line-through opacity-85' : 'text-[#f2e8d3]'
                    }`}
                  >
                    {done ? (
                      <CheckCircle2 className="w-4 h-4 text-[#4fd1c5] shrink-0" />
                    ) : (
                      <Circle className="w-4 h-4 text-[#d4a24c] shrink-0" />
                    )}
                    <span>{obj.label}</span>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>

        {/* Action Footer: Secondary Exit Left, Primary Confirm Right (Consistent Modal Order) */}
        <div className="px-5 py-3.5 bg-[#0d1f30] border-t border-[#d4a24c]/30 flex flex-wrap items-center justify-between gap-2.5">
          <button
            type="button"
            data-testid="tutorial-skip-btn"
            onClick={() => {
              soundFx.playUiCancel();
              skipTutorial();
            }}
            className="px-4 py-2.5 rounded-md text-xs font-semibold uppercase tracking-wider bg-[#14273a] hover:bg-[#1e3852] text-[#ece0c7] border border-[#d4a24c]/45 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <SkipForward className="w-4 h-4 text-[#e7be5d]" />
            <span>Skip Tutorial</span>
          </button>

          <div className="flex items-center gap-2.5">
            {mission.id === 'combat_sparring' && !openWorldFight && (
              <button
                type="button"
                data-testid="tutorial-popup-spar-btn"
                onClick={() => {
                  soundFx.playUiConfirm();
                  launchTutorialSpar();
                }}
                className="px-4 py-2.5 rounded-md font-display font-bold text-xs uppercase tracking-wider bg-[#15344b] hover:bg-[#1e4969] text-[#d5f4f1] border border-[#4fd1c5] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Swords className="w-4 h-4 text-[#4fd1c5]" />
                <span>Start Sparring</span>
              </button>
            )}

            <button
              type="button"
              data-autofocus="true"
              data-testid="tutorial-continue-btn"
              onClick={() => {
                soundFx.playUiConfirm();
                dismissTutorialPopup();
              }}
              className="px-5 py-2.5 rounded-md font-display font-bold text-xs uppercase tracking-wider bg-[#c84236] hover:bg-[#dc4e41] text-[#fff6e5] border-2 border-[#e7be5d] shadow-[0_6px_18px_rgba(0,0,0,0.45)] cursor-pointer whitespace-nowrap shrink-0"
            >
              {tutorial.missionIndex === 0 ? 'Start Training' : 'Got It — Continue'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
