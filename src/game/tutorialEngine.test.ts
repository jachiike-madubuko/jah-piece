import test from 'node:test';
import assert from 'node:assert/strict';
import { createSeedDatabase } from '../data/database';
import {
  SUNCREST_WORLD_BOUNDS,
  TINY_INTERMEDIATE_ISLETS,
  getIslandDockWorldPos,
  getIslandLandingWorldPos,
  getWorldTerrainHeight,
} from './worldMath';
import {
  TUTORIAL_ENCOUNTER_ID,
  TUTORIAL_ISLAND_ID,
  TUTORIAL_MISSIONS,
  TUTORIAL_RESOURCE_ID,
  createInitialTutorialState,
  createTutorialIsland,
  createTutorialSparEncounter,
  createTutorialSparEnemy,
  dismissTutorialPopupState,
  getCurrentTutorialMission,
  recordTutorialEvent,
  reopenTutorialPopupState,
  skipTutorialState,
} from './tutorialEngine';
import { useGameStore } from './store';
import { createSaga2PreviewIsland } from './variations';
import { evaluateEscapeTrigger } from './escapeEngine';

test('Corsair Cove tutorial island sits in open southern ocean with dry landing zone and zero overlap', () => {
  const db = createSeedDatabase();
  const tutorialIsland = createTutorialIsland();
  const allOthers = [
    ...db.islands,
    ...TINY_INTERMEDIATE_ISLETS,
    createSaga2PreviewIsland('volcanic_spire'),
  ];

  assert.equal(tutorialIsland.id, TUTORIAL_ISLAND_ID);
  assert.equal(tutorialIsland.factionControl, 'allied');
  assert.ok(
    tutorialIsland.travelPosition.z + tutorialIsland.radius < SUNCREST_WORLD_BOUNDS.maxZ,
    'Tutorial island must fit cleanly within SUNCREST_WORLD_BOUNDS.maxZ',
  );

  for (const other of allOthers) {
    const dist = Math.hypot(
      tutorialIsland.travelPosition.x - other.travelPosition.x,
      tutorialIsland.travelPosition.z - other.travelPosition.z,
    );
    const minClear = tutorialIsland.radius + other.radius + 25;
    assert.ok(
      dist >= minClear,
      `Tutorial island must not overlap ${other.name} (dist=${dist.toFixed(1)}, min=${minClear})`,
    );
  }

  // Dry landing zone and north-facing pier pointing straight at Windward Cay
  const land = getIslandLandingWorldPos(tutorialIsland);
  const { height, island: hit } = getWorldTerrainHeight([tutorialIsland], land.x, land.z);
  assert.equal(hit?.id, TUTORIAL_ISLAND_ID);
  assert.ok(height > 0.6, `Corsair's Cove landing zone should be dry above sea level (got ${height})`);

  const dock = getIslandDockWorldPos(tutorialIsland);
  assert.ok(dock.z < tutorialIsland.travelPosition.z, 'Tutorial dock should face north toward Windward Cay');

  // Departing allied Corsair's Cove never triggers Escape the Island
  const escapeCheck = evaluateEscapeTrigger({
    island: tutorialIsland,
    playerPos: { x: land.x, z: land.z },
    patrolPos: { x: 80, z: -120 },
    patrolChasing: false,
  });
  assert.equal(escapeCheck.shouldTrigger, false);
});

test('tutorial engine progresses through all 4 missions with pop-up transitions and gold rewards', () => {
  let state = createInitialTutorialState(true, false);
  assert.equal(state.active, true);
  assert.equal(state.popupOpen, true);
  assert.equal(getCurrentTutorialMission(state)?.id, 'movement_basics');

  state = dismissTutorialPopupState(state);
  assert.equal(state.popupOpen, false);

  state = reopenTutorialPopupState(state);
  assert.equal(state.popupOpen, true);
  state = dismissTutorialPopupState(state);

  // Mission 1: Movement, Camera, Jump/Sprint
  let res = recordTutorialEvent(state, { type: 'moved', amount: 6.5 });
  assert.equal(res.state.completedObjectives.move_around, true);
  res = recordTutorialEvent(res.state, { type: 'camera_rotated', amount: 0.6 });
  assert.equal(res.state.completedObjectives.rotate_camera, true);
  res = recordTutorialEvent(res.state, { type: 'jumped_or_sprinted' });
  assert.equal(res.missionCompleted?.id, 'movement_basics');
  assert.equal(res.rewardGold, TUTORIAL_MISSIONS[0].rewardGold);
  assert.equal(res.state.missionIndex, 1);
  assert.equal(res.state.popupOpen, true, 'Next mission pop-up should open automatically');

  // Mission 2: Gather Training Supplies
  state = dismissTutorialPopupState(res.state);
  res = recordTutorialEvent(state, { type: 'gathered_supply' });
  assert.equal(res.missionCompleted?.id, 'gather_interact');
  assert.equal(res.state.missionIndex, 2);
  assert.equal(res.state.popupOpen, true);

  // Mission 3: Sparring Combat (Engage, Strike, Power, Dodge, Target Lock)
  state = dismissTutorialPopupState(res.state);
  res = recordTutorialEvent(state, { type: 'started_spar' });
  res = recordTutorialEvent(res.state, { type: 'attacked_basic' });
  res = recordTutorialEvent(res.state, { type: 'attacked_power' });
  res = recordTutorialEvent(res.state, { type: 'dodged' });
  assert.equal(res.state.missionIndex, 2, 'Still waiting for target lock toggle');
  res = recordTutorialEvent(res.state, { type: 'toggled_lock' });
  assert.equal(res.missionCompleted?.id, 'combat_sparring');
  assert.equal(res.state.missionIndex, 3);
  assert.equal(res.state.popupOpen, true);

  // Mission 4: Board Ship & Sail North
  state = dismissTutorialPopupState(res.state);
  res = recordTutorialEvent(state, { type: 'boarded_ship' });
  assert.equal(res.state.active, true);
  res = recordTutorialEvent(res.state, { type: 'sailed_distance', amount: 24 });
  assert.equal(res.missionCompleted?.id, 'board_and_sail');
  assert.equal(res.tutorialFinished, true);
  assert.equal(res.state.active, false);
  assert.equal(res.state.completed, true);
  assert.equal(res.state.popupOpen, false);
});

test('skipTutorialState cleanly exits tutorial at any mission', () => {
  const initial = createInitialTutorialState(true, false);
  const skipped = skipTutorialState(initial);
  assert.equal(skipped.active, false);
  assert.equal(skipped.completed, true);
  assert.equal(skipped.skipped, true);
  assert.equal(skipped.popupOpen, false);
});

test('store integrates tutorial island start, sparring encounter, gathering, and skip handoff to Windward Cay', () => {
  const store = useGameStore.getState();
  store.resetNewVoyage();

  // Start Tutorial explicitly
  useGameStore.getState().startTutorial();
  let st = useGameStore.getState();
  assert.equal(st.phase, 'playing');
  assert.equal(st.currentIslandId, TUTORIAL_ISLAND_ID);
  assert.equal(st.tutorial.active, true);
  assert.equal(st.tutorial.popupOpen, true);

  // Gather supply node on Corsair's Cove completes Mission 2 objective cleanly
  st.gatherResourceNode(TUTORIAL_ISLAND_ID, TUTORIAL_RESOURCE_ID);
  st = useGameStore.getState();
  assert.equal(st.tutorial.completedObjectives.gather_supply, true);

  // Launch Tutorial Sparring Drill starts open-world sparring against Quartermaster Dummy
  const sparEnc = createTutorialSparEncounter();
  const sparDummy = createTutorialSparEnemy();
  assert.equal(sparEnc.id, TUTORIAL_ENCOUNTER_ID);
  assert.equal(sparDummy.id, 'enemy-tutorial-dummy');

  st.launchTutorialSpar();
  st = useGameStore.getState();
  assert.equal(st.openWorldFight?.encounterId, TUTORIAL_ENCOUNTER_ID);
  assert.equal(st.tutorial.completedObjectives.start_spar, true);

  // Skipping tutorial cleanly hands off to Windward Cay and clears sparring fight
  st.skipTutorial();
  st = useGameStore.getState();
  assert.equal(st.tutorial.active, false);
  assert.equal(st.tutorial.skipped, true);
  assert.equal(st.currentIslandId, 'windward-cay');
  assert.equal(st.openWorldFight, null);
  assert.equal(st.phase, 'playing');

  // Regression check: silent startGame(true) keeps Windward Cay without forcing tutorial
  useGameStore.getState().resetNewVoyage();
  useGameStore.getState().quitToTitle();
  useGameStore.getState().startGame(true);
  st = useGameStore.getState();
  assert.equal(st.phase, 'playing');
  assert.equal(st.currentIslandId, 'windward-cay');
  assert.equal(st.tutorial.active, false);
});
