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
  createTutorialAlvidaEnemies,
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
import { classifyIslandEncounter } from './islandGrunts';

function tutorialCopyBlob(): string {
  const island = createTutorialIsland();
  const encounter = createTutorialSparEncounter();
  return [
    island.name,
    island.description,
    ...(island.zones ?? []).map((z) => `${z.name} ${z.description}`),
    ...island.resources.map((r) => r.label),
    encounter.name,
    encounter.description,
    ...TUTORIAL_MISSIONS.flatMap((m) => [
      m.title,
      m.brief,
      m.popupBody,
      ...m.objectives.map((o) => o.label),
      ...m.controlHints.map((h) => `${h.label} ${h.note}`),
    ]),
  ].join('\n');
}

test('Alvida ship tutorial deck sits in open southern ocean with dry landing zone and zero overlap', () => {
  const db = createSeedDatabase();
  const tutorialIsland = createTutorialIsland();
  const allOthers = [
    ...db.islands,
    ...TINY_INTERMEDIATE_ISLETS,
    createSaga2PreviewIsland('volcanic_spire'),
  ];

  assert.equal(tutorialIsland.id, TUTORIAL_ISLAND_ID);
  assert.equal(tutorialIsland.id, 'corsair-cove');
  assert.equal(tutorialIsland.name, "Alvida's Ship");
  assert.equal(tutorialIsland.factionControl, 'allied');
  assert.ok(
    tutorialIsland.travelPosition.z + tutorialIsland.radius < SUNCREST_WORLD_BOUNDS.maxZ,
    'Tutorial deck must fit cleanly within SUNCREST_WORLD_BOUNDS.maxZ',
  );

  for (const other of allOthers) {
    const dist = Math.hypot(
      tutorialIsland.travelPosition.x - other.travelPosition.x,
      tutorialIsland.travelPosition.z - other.travelPosition.z,
    );
    const minClear = tutorialIsland.radius + other.radius + 25;
    assert.ok(
      dist >= minClear,
      `Tutorial deck must not overlap ${other.name} (dist=${dist.toFixed(1)}, min=${minClear})`,
    );
  }

  const land = getIslandLandingWorldPos(tutorialIsland);
  const { height, island: hit } = getWorldTerrainHeight([tutorialIsland], land.x, land.z);
  assert.equal(hit?.id, TUTORIAL_ISLAND_ID);
  assert.ok(height > 0.6, `Alvida ship landing should be dry above sea level (got ${height})`);

  const dock = getIslandDockWorldPos(tutorialIsland);
  assert.ok(dock.z < tutorialIsland.travelPosition.z, 'Tutorial dock should face north toward Windward Cay');

  const escapeCheck = evaluateEscapeTrigger({
    island: tutorialIsland,
    playerPos: { x: land.x, z: land.z },
    patrolPos: { x: 80, z: -120 },
    patrolChasing: false,
  });
  assert.equal(escapeCheck.shouldTrigger, false);
});

test('tutorial missions teach deck controls, Koby, Alvida, and found-boat leave', () => {
  const copy = tutorialCopyBlob();
  assert.match(copy, /Alvida/);
  assert.match(copy, /Koby/);
  assert.match(copy, /Jahffy/);
  assert.match(copy, /Found Rowboat/);
  assert.doesNotMatch(copy, /Dawnbreaker/);
  assert.doesNotMatch(copy, /Luffy/);
  assert.doesNotMatch(copy, /Corsair/);

  const objectiveIds = TUTORIAL_MISSIONS.flatMap((m) => m.objectives.map((o) => o.id));
  for (const id of [
    'move_around',
    'rotate_camera',
    'jump_or_sprint',
    'gather_supply',
    'land_strike',
    'use_power',
    'dodge_roll',
    'toggle_lock',
    'board_ship',
    'sail_north',
  ]) {
    assert.ok(objectiveIds.includes(id as (typeof objectiveIds)[number]), `missing objective ${id}`);
  }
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

  let res = recordTutorialEvent(state, { type: 'moved', amount: 6.5 });
  assert.equal(res.state.completedObjectives.move_around, true);
  res = recordTutorialEvent(res.state, { type: 'camera_rotated', amount: 0.6 });
  assert.equal(res.state.completedObjectives.rotate_camera, true);
  res = recordTutorialEvent(res.state, { type: 'jumped_or_sprinted' });
  assert.equal(res.missionCompleted?.id, 'movement_basics');
  assert.equal(res.rewardGold, TUTORIAL_MISSIONS[0].rewardGold);
  assert.equal(res.state.missionIndex, 1);
  assert.equal(res.state.popupOpen, true, 'Next mission pop-up should open automatically');

  state = dismissTutorialPopupState(res.state);
  res = recordTutorialEvent(state, { type: 'gathered_supply' });
  assert.equal(res.missionCompleted?.id, 'gather_interact');
  assert.equal(res.state.missionIndex, 2);
  assert.equal(res.state.popupOpen, true);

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

test('Alvida skirmish is an open-world leave-alone encounter with flee-ready enemies', () => {
  const encounter = createTutorialSparEncounter();
  const enemies = createTutorialAlvidaEnemies();
  const dummy = createTutorialSparEnemy();

  assert.equal(TUTORIAL_ENCOUNTER_ID, 'enc-rd-alvida');
  assert.equal(encounter.id, 'enc-rd-alvida');
  assert.equal(encounter.islandId, TUTORIAL_ISLAND_ID);
  assert.ok(encounter.enemyIds.includes('enemy-alvida'));
  assert.ok(enemies.some((e) => e.id === 'enemy-alvida' && e.name === 'Alvida'));
  assert.ok(enemies.length >= 3);
  assert.equal(dummy.id, 'enemy-tutorial-dummy', 'Practice arena still uses the spar dummy');
  assert.equal(classifyIslandEncounter('enc-rd-alvida', createSeedDatabase()), 'leave-alone');
});

test('store starts the Alvida ship tutorial, allows flee, and leaves on a found boat', () => {
  const store = useGameStore.getState();
  store.resetNewVoyage();

  useGameStore.getState().startTutorial();
  let st = useGameStore.getState();
  assert.equal(st.phase, 'playing');
  assert.equal(st.currentIslandId, TUTORIAL_ISLAND_ID);
  assert.equal(st.tutorial.active, true);
  assert.equal(st.tutorial.popupOpen, true);
  assert.equal(st.ship.name, 'Found Rowboat');
  assert.equal(st.ship.maxHull, 60);

  st.gatherResourceNode(TUTORIAL_ISLAND_ID, TUTORIAL_RESOURCE_ID);
  st = useGameStore.getState();
  assert.equal(st.tutorial.completedObjectives.gather_supply, true);

  st.launchTutorialSpar();
  st = useGameStore.getState();
  assert.equal(st.openWorldFight?.encounterId, TUTORIAL_ENCOUNTER_ID);
  assert.equal(st.openWorldFight?.bossEncounter ?? null, null);
  assert.equal(st.tutorial.completedObjectives.start_spar, true);
  assert.ok(st.openWorldFight?.enemies.some((e) => e.sourceId === 'enemy-alvida'));

  st.openWorldFlee();
  st = useGameStore.getState();
  assert.equal(st.openWorldFight, null);
  assert.equal(st.escapeState, null);
  assert.equal(st.currentIslandId, TUTORIAL_ISLAND_ID);
  assert.equal(st.tutorial.active, true);

  st.sailTutorialToWindward();
  st = useGameStore.getState();
  assert.equal(st.tutorial.active, false);
  assert.equal(st.tutorial.completed, true);
  assert.equal(st.currentIslandId, 'windward-cay');
  assert.equal(st.ship.name, 'Found Rowboat');
  assert.equal(st.escapeState, null);
  assert.equal(st.phase, 'playing');

  useGameStore.getState().resetNewVoyage();
  useGameStore.getState().startTutorial();
  useGameStore.getState().skipTutorial();
  st = useGameStore.getState();
  assert.equal(st.tutorial.active, false);
  assert.equal(st.tutorial.skipped, true);
  assert.equal(st.currentIslandId, 'windward-cay');
  assert.equal(st.ship.name, 'Found Rowboat');
  assert.equal(st.openWorldFight, null);

  useGameStore.getState().resetNewVoyage();
  useGameStore.getState().quitToTitle();
  useGameStore.getState().startGame(true);
  st = useGameStore.getState();
  assert.equal(st.phase, 'playing');
  assert.equal(st.currentIslandId, 'windward-cay');
  assert.equal(st.tutorial.active, false);
});
