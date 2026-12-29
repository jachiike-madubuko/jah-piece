import React, { useEffect } from 'react';
import { OceanWorld } from './scene/OceanWorld';
import { TitleOverlay } from './components/TitleOverlay';
import { GameHud } from './components/GameHud';
import { OpenSeaNavalHud } from './components/OpenSeaNavalHud';
import { CombatHud } from './components/CombatHud';
import { NavalBattleHud } from './components/NavalBattleHud';
import { EscapeHud } from './components/EscapeHud';
import { ZeldaSlateMenu } from './components/ZeldaSlateMenu';
import { StoryBeatModal } from './components/StoryBeatModal';
import { PauseModal } from './components/PauseModal';
import { PvpArenaModal } from './components/PvpArenaModal';
import { TutorialOverlay } from './components/TutorialOverlay';
import { QaTestLog } from './components/QaTestLog';
import { useGameStore } from './game/store';
import { inputController } from './game/input';

export default function App() {
  const phase = useGameStore((s) => s.phase);
  const startGame = useGameStore((s) => s.startGame);

  // Attach unified input listeners + hydrate cloud saves & campaign overrides + handle ?autostart=1
  useEffect(() => {
    inputController.attach();
    void useGameStore.getState().hydrateCampaignOverrides();
    void useGameStore.getState().refreshCloudSlots();

    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      startGame(true);
    } else {
      document.body.dataset.state = 'title';
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (inputController.isQaLogOpen()) return;
      if (
        e.target instanceof HTMLElement &&
        (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT')
      ) {
        return;
      }

      const st = useGameStore.getState();
      const dialogueOnScreen = st.phase === 'playing' && Boolean(st.activeStoryBeatModalId);
      if (
        dialogueOnScreen &&
        (e.code === 'KeyM' || e.code === 'KeyI' || e.code === 'KeyB' || e.code === 'KeyC' || e.code === 'KeyL' || e.code === 'Tab')
      ) {
        if (e.code === 'Tab') e.preventDefault();
        return;
      }
      if (e.code === 'Escape') {
        if (st.pvpLobbyOpen) {
          st.closePvpLobby();
        } else if (st.activeStoryBeatModalId) {
          st.closeStoryBeatModal();
        } else if (st.tutorial.active && st.tutorial.popupOpen) {
          st.dismissTutorialPopup();
        } else if (st.activePanel) {
          st.setActivePanel(null);
        } else if (st.phase === 'combat' && st.combat?.pendingAction) {
          st.combatCancelTargeting();
        } else if (
          st.phase === 'playing' ||
          st.phase === 'combat' ||
          st.phase === 'naval' ||
          st.phase === 'escape'
        ) {
          st.pauseGame();
        } else if (st.phase === 'paused') {
          st.resumeGame();
        }
      } else if (e.code === 'KeyM' && st.phase === 'playing' && !st.pvpActive && !st.pvpLobbyOpen) {
        st.setActivePanel('map');
      } else if (
        e.code === 'KeyI' &&
        st.phase === 'playing' &&
        !st.openWorldFight &&
        !st.pvpActive &&
        !st.pvpLobbyOpen
      ) {
        st.setActivePanel('inventory');
      } else if (e.code === 'KeyB' && st.phase === 'playing' && !st.pvpActive && !st.pvpLobbyOpen) {
        st.setActivePanel('build');
      } else if (
        e.code === 'KeyC' &&
        st.phase === 'playing' &&
        !st.openWorldFight &&
        !st.pvpActive &&
        !st.pvpLobbyOpen
      ) {
        st.setActivePanel('story');
      } else if (
        e.code === 'KeyL' &&
        st.phase === 'playing' &&
        !st.openWorldFight &&
        !st.pvpActive &&
        !st.pvpLobbyOpen
      ) {
        st.setActivePanel('log');
      } else if (e.code === 'Tab' && st.phase === 'playing' && !st.pvpLobbyOpen) {
        e.preventDefault();
        st.toggleTargetLock();
      } else if (
        e.code === inputController.getControlSettings().bindings.aimToggle.keyboard &&
        !e.repeat &&
        st.phase === 'playing' &&
        !st.isSailing &&
        st.openWorldFight &&
        !st.activePanel &&
        !st.pvpLobbyOpen
      ) {
        st.toggleTargetLock();
      }
    };

    // Lightweight Gamepad Options poller when OceanWorld playing loop is not active (combat/naval/escape)
    // (When phase === 'paused', ZeldaSlateMenu's useMenuFocusNav owns Options/Circle directly.)
    let rafId = 0;
    const pollGamepadMenu = () => {
      const st = useGameStore.getState();
      if (st.phase === 'combat' || st.phase === 'naval' || st.phase === 'escape') {
        if (inputController.pollGamepadPauseEdge()) {
          st.pauseGame();
        }
      }
      rafId = window.requestAnimationFrame(pollGamepadMenu);
    };
    rafId = window.requestAnimationFrame(pollGamepadMenu);

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
      inputController.detach();
    };
  }, [startGame]);

  // Lets CSS keep the menu highlight visible while a controller is in use
  useEffect(() => {
    const sync = () => {
      document.documentElement.dataset.inputDevice = inputController.getActiveInputDevice();
    };
    sync();
    return inputController.subscribe(sync);
  }, []);

  const uiPrefs = useGameStore((s) => s.uiPrefs);

  // Mirror game phase onto document.body.dataset.state for crisp shell hygiene
  useEffect(() => {
    document.body.dataset.state =
      phase === 'combat' || phase === 'naval' || phase === 'escape' ? 'playing' : phase;
  }, [phase]);

  // Apply persisted MacBook UI scale, HUD opacity, reduced-motion, and sprint hold/toggle preferences
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--hud-scale', String(uiPrefs.uiScale));
    root.style.setProperty('--hud-opacity', String(uiPrefs.hudOpacity));
    root.dataset.reducedMotion = uiPrefs.reducedMotion ? 'true' : 'false';
    inputController.setSprintMode(uiPrefs.sprintMode);
  }, [uiPrefs]);

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#0c1a27]">
      {/* Isolated full-bleed 3D WebGL Ocean World */}
      <OceanWorld />

      {/* Title Screen -> Playing HUD -> Naval Battle HUD -> Tactical Combat HUD -> Escape Mode -> Drawers -> Story -> Pause -> PvP Arena */}
      <TitleOverlay />
      <GameHud />
      <OpenSeaNavalHud />
      <NavalBattleHud />
      <CombatHud />
      <EscapeHud />
      <ZeldaSlateMenu />
      <StoryBeatModal />
      <TutorialOverlay />
      <PauseModal />
      <PvpArenaModal />
      <QaTestLog />
    </main>
  );
}
