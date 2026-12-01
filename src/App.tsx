import React, { useEffect } from 'react';
import { OceanWorld } from './scene/OceanWorld';
import { TitleOverlay } from './components/TitleOverlay';
import { GameHud } from './components/GameHud';
import { CombatHud } from './components/CombatHud';
import { ManagementDrawers } from './components/ManagementDrawers';
import { CampaignDrawer } from './components/CampaignDrawer';
import { StoryBeatModal } from './components/StoryBeatModal';
import { PauseModal } from './components/PauseModal';
import { useGameStore } from './game/store';
import { inputController } from './game/input';

export default function App() {
  const phase = useGameStore((s) => s.phase);
  const startGame = useGameStore((s) => s.startGame);

  // Attach unified input listeners + handle ?autostart=1 query param + global Esc/M/B/C/Tab shortcuts
  useEffect(() => {
    inputController.attach();

    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      startGame(true);
    } else {
      document.body.dataset.state = 'title';
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLElement &&
        (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT')
      ) {
        return;
      }

      const st = useGameStore.getState();
      if (e.code === 'Escape') {
        if (st.activeStoryBeatModalId) {
          st.closeStoryBeatModal();
        } else if (st.activePanel) {
          st.setActivePanel(null);
        } else if (st.phase === 'playing') {
          st.setPhase('paused');
        } else if (st.phase === 'paused') {
          st.setPhase('playing');
        }
      } else if (e.code === 'KeyM' && st.phase === 'playing') {
        st.setActivePanel('map');
      } else if (e.code === 'KeyB' && st.phase === 'playing') {
        st.setActivePanel('build');
      } else if (e.code === 'KeyC' && st.phase === 'playing' && !st.openWorldFight) {
        st.setActivePanel('story');
      } else if (e.code === 'Tab' && st.phase === 'playing') {
        e.preventDefault();
        st.toggleTargetLock();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      inputController.detach();
    };
  }, [startGame]);

  // Mirror game phase onto document.body.dataset.state for crisp shell hygiene
  useEffect(() => {
    document.body.dataset.state = phase === 'combat' ? 'playing' : phase;
  }, [phase]);

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#0c1a27]">
      {/* Isolated full-bleed 3D WebGL Ocean World */}
      <OceanWorld />

      {/* Title Screen -> Playing HUD -> Tactical Combat HUD -> Campaign & Management Drawers -> Story Scene -> Pause */}
      <TitleOverlay />
      <GameHud />
      <CombatHud />
      <ManagementDrawers />
      <CampaignDrawer />
      <StoryBeatModal />
      <PauseModal />
    </main>
  );
}
