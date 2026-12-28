import test from 'node:test';
import assert from 'node:assert/strict';
import { createSeedDatabase } from '../data/database';
import { useGameStore } from './store';
import { simWorld } from './simState';
import { getIslandLocalHeight, sampleIslandRiver } from './worldMath';
import {
  GRUNT_AGGRO_RADIUS,
  GRUNT_ISLAND_ENCOUNTER_IDS,
  LEAVE_ALONE_ENCOUNTER_IDS,
  buildingBlocksWalk,
  classifyIslandEncounter,
  clusterHasWalkableGap,
  createIslandGruntRuntime,
  evaluateGruntGroupAggro,
  getBuildingFootprint,
  getIslandGruntGroups,
  hasClearBuildingLos,
  isInsideBuildingFootprint,
  livingMembers,
  resolveBuildingCollision,
  strikeStartsGruntFight,
} from './islandGrunts';

const db = createSeedDatabase();

function islandById(id: string) {
  const island = db.islands.find((i) => i.id === id);
  assert.ok(island, `missing island ${id}`);
  return island;
}

function encounterById(id: string) {
  const encounter = db.encounters.find((e) => e.id === id);
  assert.ok(encounter, `missing encounter ${id}`);
  return encounter;
}

function reservedSpots(island: ReturnType<typeof islandById>) {
  const spots: Array<{ x: number; z: number; r: number; label: string }> = [
    { x: island.dockOffset.x, z: island.dockOffset.z, r: 10, label: 'dock' },
    { x: island.landingZoneOffset.x, z: island.landingZoneOffset.z, r: 10, label: 'landing' },
  ];
  if (island.recruitOffset) spots.push({ ...island.recruitOffset, r: 6, label: 'recruit' });
  if (island.craftingOffset) spots.push({ ...island.craftingOffset, r: 6, label: 'craft' });
  if (island.cookingOffset) spots.push({ ...island.cookingOffset, r: 6, label: 'cook' });
  for (const lm of island.landmarks) {
    spots.push({ x: lm.offsetX, z: lm.offsetZ, r: 8, label: lm.id });
  }
  return spots;
}

function assertDryAndClear(
  island: ReturnType<typeof islandById>,
  x: number,
  z: number,
  label: string,
) {
  const height = getIslandLocalHeight(island, x, z);
  assert.ok(height > 0.85, `${label} must sit on dry ground, height=${height}`);
  assert.equal(sampleIslandRiver(island, x, z).inRiver, false, `${label} must stay out of rivers`);
  assert.ok(Math.hypot(x, z) < island.radius * 0.92, `${label} must sit inside the island radius`);
  for (const spot of reservedSpots(island)) {
    const d = Math.hypot(x - spot.x, z - spot.z);
    assert.ok(d >= spot.r, `${label} overlaps ${spot.label} (${d.toFixed(1)}m)`);
  }
}

test('classify grunt, boss, and leave-alone island encounters', () => {
  assert.equal(classifyIslandEncounter('enc-windward-skirmish', db), 'grunt');
  assert.equal(classifyIslandEncounter('enc-saltspire-garrison', db), 'grunt');
  assert.equal(classifyIslandEncounter('enc-cinderwake-raiders', db), 'grunt');
  assert.equal(classifyIslandEncounter('enc-bastion-commander', db), 'boss');
  for (const id of LEAVE_ALONE_ENCOUNTER_IDS) {
    assert.equal(classifyIslandEncounter(id, db), 'leave-alone', id);
  }
  assert.equal(classifyIslandEncounter('enc-corsair-cove-spar', db), 'leave-alone');
  assert.equal(classifyIslandEncounter('enc-rd-alvida', db), 'leave-alone');
  const coralhaven = islandById('coralhaven-atoll');
  assert.equal(coralhaven.encounterId, undefined);
  assert.equal(getIslandGruntGroups(coralhaven, db).length, 0);
});

test('each grunt island has two groups using the encounter enemy list', () => {
  for (const encounterId of GRUNT_ISLAND_ENCOUNTER_IDS) {
    const encounter = encounterById(encounterId);
    const island = islandById(encounter.islandId);
    const groups = getIslandGruntGroups(island, db);
    assert.equal(groups.length, 2, `${island.id} needs two groups`);
    for (const group of groups) {
      assert.deepEqual(
        group.members.map((m) => m.enemyId),
        encounter.enemyIds,
        `${group.id} must use ${encounter.id} enemyIds`,
      );
      assertDryAndClear(island, group.anchorX, group.anchorZ, group.id);
      for (const member of group.members) {
        assertDryAndClear(island, member.localX, member.localZ, member.id);
      }
    }
  }

  const bastion = islandById('bastion-shoal');
  assert.equal(bastion.encounterId, 'enc-bastion-commander');
  assert.ok(bastion.enemySpawnOffset);
  assert.equal(getIslandGruntGroups(bastion, db).length, 0);
});

test('cover clusters sit beside each grunt group and block a hide-line', () => {
  const coverKinds = new Set(['house', 'barracks', 'workshop', 'tavern', 'market']);
  for (const encounterId of GRUNT_ISLAND_ENCOUNTER_IDS) {
    const encounter = encounterById(encounterId);
    const island = islandById(encounter.islandId);
    const groups = getIslandGruntGroups(island, db);
    const originalIds = new Set(
      island.buildings.filter((b) => !b.id.includes('-cover-')).map((b) => b.id),
    );
    assert.ok(originalIds.size >= 3, `${island.id} must keep existing buildings`);

    for (const group of groups) {
      assert.equal(group.coverBuildingIds.length, 3, `${group.id} needs three cover buildings`);
      for (const buildingId of group.coverBuildingIds) {
        const building = island.buildings.find((b) => b.id === buildingId);
        assert.ok(building, `missing cover ${buildingId}`);
        assert.ok(coverKinds.has(building.kind), `${buildingId} kind ${building.kind}`);
        assertDryAndClear(island, building.offsetX, building.offsetZ, buildingId);
      }

      const hide = group.hideStand;
      const hideWorld = {
        x: island.travelPosition.x + hide.x,
        z: island.travelPosition.z + hide.z,
      };
      for (const member of group.members) {
        const dist = Math.hypot(hide.x - member.localX, hide.z - member.localZ);
        assert.ok(dist <= GRUNT_AGGRO_RADIUS, `${group.id} hide stand must sit inside 8.5m`);
        const memberWorld = {
          x: island.travelPosition.x + member.localX,
          z: island.travelPosition.z + member.localZ,
        };
        assert.equal(
          hasClearBuildingLos(hideWorld, memberWorld, island),
          false,
          `${group.id} hide stand must be blocked from ${member.id}`,
        );
      }

      const open = group.openStand;
      const openWorld = {
        x: island.travelPosition.x + open.x,
        z: island.travelPosition.z + open.z,
      };
      const anyClear = group.members.some((member) =>
        hasClearBuildingLos(openWorld, {
          x: island.travelPosition.x + member.localX,
          z: island.travelPosition.z + member.localZ,
        }, island),
      );
      assert.equal(anyClear, true, `${group.id} open stand needs a clear sight line`);
      assert.equal(clusterHasWalkableGap(island, group), true, `${group.id} cluster must leave a walk gap`);
    }
  }

  const coralhaven = islandById('coralhaven-atoll');
  const bastion = islandById('bastion-shoal');
  assert.equal(coralhaven.buildings.some((b) => b.id.includes('-cover-')), false);
  assert.equal(bastion.buildings.some((b) => b.id.includes('-cover-')), false);
});

test('buildings are solid and push walkers out of footprints', () => {
  const island = islandById('windward-cay');
  const building = island.buildings[0];
  const footprint = getBuildingFootprint(building);
  assert.ok(footprint.halfW > 1 && footprint.halfD > 1);
  const inside = {
    x: island.travelPosition.x + building.offsetX,
    z: island.travelPosition.z + building.offsetZ,
  };
  assert.equal(isInsideBuildingFootprint(inside.x, inside.z, island, building), true);
  assert.equal(buildingBlocksWalk(inside.x, inside.z, [island]), true);
  const resolved = resolveBuildingCollision(inside.x, inside.z, [island]);
  assert.equal(buildingBlocksWalk(resolved.x, resolved.z, [island]), false);
});

test('open sight within 8.5m starts a group fight; blocked sight does not; strike still starts', () => {
  const island = islandById('windward-cay');
  const runtime = createIslandGruntRuntime(db);
  const group = runtime['windward-cay'][0];
  const living = livingMembers(group);

  const openPlayer = {
    x: island.travelPosition.x + group.openStand.x,
    z: island.travelPosition.z + group.openStand.z,
  };
  const hidePlayer = {
    x: island.travelPosition.x + group.hideStand.x,
    z: island.travelPosition.z + group.hideStand.z,
  };

  const openAggro = evaluateGruntGroupAggro({
    player: openPlayer,
    group,
    island,
  });
  assert.equal(openAggro.shouldStart, true);
  assert.equal(openAggro.reason, 'open-sight');

  const hideAggro = evaluateGruntGroupAggro({
    player: hidePlayer,
    group,
    island,
  });
  assert.equal(hideAggro.shouldStart, false);
  assert.equal(hideAggro.reason, 'blocked-sight');

  const farPlayer = {
    x: island.travelPosition.x + group.anchorX + 40,
    z: island.travelPosition.z + group.anchorZ + 40,
  };
  const farAggro = evaluateGruntGroupAggro({
    player: farPlayer,
    group,
    island,
  });
  assert.equal(farAggro.shouldStart, false);

  const strike = strikeStartsGruntFight({
    player: hidePlayer,
    group,
    island,
    strikeTargetId: living[0].id,
  });
  assert.equal(strike, true);
});

test('store starts a grunt group without teleport, pays one group, and clears after both groups die', () => {
  useGameStore.getState().resetNewVoyage();
  const island = islandById('windward-cay');
  const group = useGameStore.getState().islandGruntRuntime['windward-cay'][0];
  simWorld.playerPos.x = island.travelPosition.x + group.openStand.x;
  simWorld.playerPos.z = island.travelPosition.z + group.openStand.z;
  const before = { x: simWorld.playerPos.x, z: simWorld.playerPos.z };

  useGameStore.getState().startIslandGruntFight('windward-cay', 'wc-g1');
  const fight = useGameStore.getState().openWorldFight;
  assert.ok(fight);
  assert.equal(fight!.gruntGroupId, 'wc-g1');
  assert.equal(fight!.enemies.length, 2);
  assert.equal(simWorld.playerPos.x, before.x);
  assert.equal(simWorld.playerPos.z, before.z);

  useGameStore.setState((s) => ({
    openWorldFight: s.openWorldFight
      ? { ...s.openWorldFight, enemies: s.openWorldFight.enemies.map((e) => ({ ...e, hp: 0 })) }
      : null,
  }));
  useGameStore.getState().openWorldStepSimulation(0.05, useGameStore.getState().openWorldFight!.enemies, []);
  assert.equal(useGameStore.getState().openWorldFight, null);
  assert.equal(useGameStore.getState().clearedEncounters.includes('enc-windward-skirmish'), false);
  assert.equal(
    useGameStore.getState().islandGruntRuntime['windward-cay'][0].members.every((m) => m.hp <= 0),
    true,
  );

  useGameStore.getState().startIslandGruntFight('windward-cay', 'wc-g2');
  useGameStore.setState((s) => ({
    openWorldFight: s.openWorldFight
      ? { ...s.openWorldFight, enemies: s.openWorldFight.enemies.map((e) => ({ ...e, hp: 0 })) }
      : null,
  }));
  useGameStore.getState().openWorldStepSimulation(0.05, useGameStore.getState().openWorldFight!.enemies, []);
  assert.equal(useGameStore.getState().clearedEncounters.includes('enc-windward-skirmish'), true);
});

test('grunt startCombatEncounter doors stay closed; bastion still starts', () => {
  useGameStore.getState().resetNewVoyage();
  useGameStore.getState().startCombatEncounter('enc-windward-skirmish');
  assert.equal(useGameStore.getState().openWorldFight, null);
  useGameStore.getState().startCombatEncounter('enc-bastion-commander');
  assert.ok(useGameStore.getState().openWorldFight?.bossEncounter);
});

test('boss dialogue opens first and close without confirm does not start the fight', () => {
  useGameStore.getState().resetNewVoyage();
  useGameStore.getState().openBossEncounterDialogue('enc-bastion-commander');
  assert.equal(useGameStore.getState().activeStoryBeatModalId, 'beat-bs-captain-fight');
  assert.equal(useGameStore.getState().openWorldFight, null);
  useGameStore.getState().closeStoryBeatModal();
  assert.equal(useGameStore.getState().openWorldFight, null);
  useGameStore.getState().openBossEncounterDialogue('enc-bastion-commander');
  useGameStore.getState().launchStoryBeatEncounter('beat-bs-captain-fight');
  assert.ok(useGameStore.getState().openWorldFight?.bossEncounter);
});
