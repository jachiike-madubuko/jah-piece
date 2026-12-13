import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BLACK_FLAG_VESSEL_BLUEPRINTS,
  CAMPAIGN_HUNTER_INITIAL_DELAY_SEC,
  CAMPAIGN_HUNTER_RESPAWN_COOLDOWN_SEC,
  CAMPAIGN_PATROL_INTERCEPT_COOLDOWN_SEC,
  CAMPAIGN_POST_BATTLE_GRACE_SEC,
  OCEAN_CURRENT_LANES,
  applyDamageToOpenSeaVessel,
  applyNavalFiringOption,
  applyWantedHeatForAction,
  buildPostBoardingSettlement,
  classifyWaveRegime,
  computeBracedPlayerDamage,
  computeCrewNavalAssists,
  computeWaveEncounterFrequency,
  createInitialHydrodynamicsBody,
  createInitialOpenSeaNavalState,
  createOpenSeaEnemyVessel,
  cycleNavalFiringOption,
  firePlayerDirectionalWeapon,
  getActiveNavalFiringOption,
  getCameraYawForNavalFiringOption,
  getHarbourmasterBribeCost,
  resolveCameraWeaponSector,
  resolveShipHullCollisions,
  sampleWindAndSeaCurrent,
  spawnPirateHuntersForWantedTier,
  stepHydrodynamics6DOF,
  stepOpenSeaNavalSimulation,
  stepSailGear,
  stepSailingCameraYaw,
  validateGrappleBoarding,
} from './openSeaNavalEngine';
import {
  HARBOURMASTER_TECH_TREE,
  SHIPWRECK_DIVE_SITES,
  canPurchaseHarbourmasterUpgrade,
  computeShipyardNavalProfile,
} from './harbourmasterTechTree';
import {
  TINY_INTERMEDIATE_ISLETS,
  generateIslandPropPlacements,
  getIslandCoastRadiusAtAngle,
  getIslandGeologyProfile,
  getIslandLandingWorldPos,
  getIslandLocalHeight,
  getIslandLocalSlope,
  getIslandRiverGeometries,
  getWorldTerrainHeight,
  sampleIslandRiver,
} from './worldMath';
import { createSaga2PreviewIsland } from './variations';
import {
  createCombatState,
  cutEnemyMastFlag,
  executeAoeCombatAction,
  firePreBoardingSwivel,
} from './combatEngine';
import { createSeedDatabase } from '../data/database';
import { useGameStore } from './store';

// ============================================================================
// MODULE 1: 6DOF HYDRODYNAMICS, WAVE ENCOUNTER FREQUENCY & SAIL STATES
// ============================================================================

test('Module 1: Wave encounter frequency ω_e increases in head seas and decreases in following seas', () => {
  const omega = 1.2;
  const speed = 10;
  const headSea = computeWaveEncounterFrequency(omega, speed, Math.PI);
  const beamSea = computeWaveEncounterFrequency(omega, speed, Math.PI / 2);
  const followingSea = computeWaveEncounterFrequency(omega, speed, 0);

  assert.ok(headSea > beamSea, 'Head sea ω_e should exceed beam sea ω_e');
  assert.ok(beamSea > followingSea, 'Beam sea ω_e should exceed following sea ω_e');
  assert.equal(classifyWaveRegime(Math.PI), 'head');
  assert.equal(classifyWaveRegime(Math.PI * 0.72), 'bow');
  assert.equal(classifyWaveRegime(Math.PI / 2), 'beam');
  assert.equal(classifyWaveRegime(Math.PI / 4), 'quartering');
  assert.equal(classifyWaveRegime(0.1), 'following');
});

test('Module 1: Sail state machine locks Travel Speed during combat/storms and restores buoyancy on heave/roll/pitch', () => {
  assert.equal(stepSailGear('full', 1, false), 'travel');
  assert.equal(stepSailGear('full', 1, true), 'full', 'Travel speed must be locked out in combat/storm');
  assert.equal(stepSailGear('half', -1, false), 'stopped');

  // Verify hydrostatic restoring stiffness returns displaced heave/roll/pitch toward equilibrium
  const displaced = {
    ...createInitialHydrodynamicsBody(0, 0, 0),
    heave: 0.9,
    roll: 0.22,
    pitch: 0.14,
  };
  let body = displaced;
  for (let i = 0; i < 40; i++) {
    body = stepHydrodynamics6DOF(
      body,
      { rudder: 0, sailGear: 'stopped', maxCombatSpeed: 16, inCombatOrStorm: false },
      { elapsedSec: i * 0.04, waveFreqRad: 1.0, waveAmplitude: 0, waveDirectionRad: 0 },
      0.04,
    );
  }
  assert.ok(Math.abs(body.heave) < 0.25, `Heave should restore toward 0, got ${body.heave}`);
  assert.ok(Math.abs(body.roll) < 0.08, `Roll should restore toward 0, got ${body.roll}`);
  assert.ok(Math.abs(body.pitch) < 0.06, `Pitch should restore toward 0, got ${body.pitch}`);

  // Verify Tactical Pivot U-Turn yields faster yaw authority at Half-Sail than Full-Sail
  const halfTurn = stepHydrodynamics6DOF(
    createInitialHydrodynamicsBody(0, 0, 0),
    { rudder: 1, sailGear: 'half', maxCombatSpeed: 16, inCombatOrStorm: true },
    { elapsedSec: 1, waveFreqRad: 1.1, waveAmplitude: 0.3, waveDirectionRad: 0 },
    0.05,
  );
  const fullTurn = stepHydrodynamics6DOF(
    createInitialHydrodynamicsBody(0, 0, 0),
    { rudder: 1, sailGear: 'full', maxCombatSpeed: 16, inCombatOrStorm: true },
    { elapsedSec: 1, waveFreqRad: 1.1, waveAmplitude: 0.3, waveDirectionRad: 0 },
    0.05,
  );
  assert.equal(halfTurn.isPivoting, true);
  assert.equal(fullTurn.isPivoting, false);
  assert.ok(
    Math.abs(halfTurn.yawRate) > Math.abs(fullTurn.yawRate),
    'Half-sail Tactical Pivot must turn faster than Full-sail',
  );
});

// ============================================================================
// MODULE 2: VESSEL TAXONOMY, 1% RED DISABLED STATE, OVERKILL & BRACE
// ============================================================================

test('Module 2: 5 Black Flag vessel archetypes exist and enforce 1% Red Disabled clamping vs. Overkill Sinking (-50% plunder)', () => {
  const classes = Object.keys(BLACK_FLAG_VESSEL_BLUEPRINTS);
  assert.deepEqual(classes, ['schooner', 'brig', 'frigate', 'man-o-war', 'legendary']);

  const brig = createOpenSeaEnemyVessel({ shipClass: 'brig', x: 50, z: 0 });
  // Massive lethal strike should clamp to 1% Red Disabled state rather than instantly sinking
  const firstHit = applyDamageToOpenSeaVessel(brig, brig.maxHull * 2);
  assert.equal(firstHit.becameDisabled, true);
  assert.equal(firstHit.becameOverkillSunk, false);
  assert.equal(firstHit.vessel.status, 'disabled');
  assert.equal(firstHit.vessel.hull, Math.max(1, Math.round(brig.maxHull * 0.01)));
  assert.equal(firstHit.salvageCrate, null);

  // Shooting an ALREADY disabled ship triggers Overkill Sinking with -50% plunder penalty
  const overkill = applyDamageToOpenSeaVessel(firstHit.vessel, 15);
  assert.equal(overkill.becameOverkillSunk, true);
  assert.equal(overkill.vessel.status, 'sunk');
  assert.ok(overkill.salvageCrate !== null);
  assert.equal(overkill.salvageCrate.overkillPenaltyApplied, true);
  assert.equal(overkill.salvageCrate.gold, Math.round(brig.cargo.gold * 0.5));
});

test('Module 2: Brace mitigates 62% base damage and 75% on enemy orange deck-glow timing cue', () => {
  const unbraced = computeBracedPlayerDamage(100, false, false);
  const bracedBase = computeBracedPlayerDamage(100, true, false);
  const bracedTimed = computeBracedPlayerDamage(100, true, true);

  assert.equal(unbraced.finalDamage, 100);
  assert.equal(bracedBase.finalDamage, 38);
  assert.equal(bracedBase.mitigatedPct, 62);
  assert.equal(bracedTimed.finalDamage, 25);
  assert.equal(bracedTimed.mitigatedPct, 75);
});

// ============================================================================
// MODULE 3: CAMERA-AIMED DIRECTIONAL WEAPONRY & WEAK SPOTS
// ============================================================================

test('Module 3: Camera orientation dynamically selects Bow, Port, Starboard, and Stern batteries', () => {
  assert.equal(resolveCameraWeaponSector(0, 0), 'bow');
  assert.equal(resolveCameraWeaponSector(Math.PI / 2, 0), 'port');
  assert.equal(resolveCameraWeaponSector(-Math.PI / 2, 0), 'starboard');
  assert.equal(resolveCameraWeaponSector(Math.PI, 0), 'stern');
});

test('Module 3: Directional weapons fire Heavy Shot, Chain-Shot, Fire Barrels, Mortar, and Swivel Weak-Spot/Barrel Intercept', () => {
  const profile = computeShipyardNavalProfile({
    installedUpgrades: ['hm-barrels-2', 'hm-bow-2'],
    crewBonuses: {},
  });
  const playerBody = createInitialHydrodynamicsBody(0, 0, 0);
  let state = createInitialOpenSeaNavalState();

  // Un-aimed starboard fires Heavy Shot and spends heavyAmmo
  state = { ...state, activeSector: 'starboard', isAiming: false };
  const heavyRes = firePlayerDirectionalWeapon({ state, playerBody, profile });
  assert.equal(heavyRes.firedKind, 'heavy-shot');
  assert.equal(heavyRes.state.heavyAmmo, state.heavyAmmo - 1);

  // Aimed port fires Round Shot without spending heavyAmmo
  const aimedState = { ...heavyRes.state, activeSector: 'port' as const, isAiming: true };
  const roundRes = firePlayerDirectionalWeapon({ state: aimedState, playerBody, profile });
  assert.equal(roundRes.firedKind, 'round-shot');
  assert.equal(roundRes.state.heavyAmmo, aimedState.heavyAmmo);

  // Bow with Double Shot enabled fires double-shot
  const bowState = { ...roundRes.state, activeSector: 'bow' as const, useDoubleShotBow: true };
  const bowRes = firePlayerDirectionalWeapon({ state: bowState, playerBody, profile });
  assert.equal(bowRes.firedKind, 'double-shot');

  // Stern with Cluster Barrels drops 3 proximity mines
  const sternState = { ...bowRes.state, activeSector: 'stern' as const };
  const sternRes = firePlayerDirectionalWeapon({ state: sternState, playerBody, profile });
  assert.equal(sternRes.firedKind, 'fire-barrels');
  assert.equal(sternRes.state.fireBarrels.length, 3);

  // Swivel Gun prioritizes intercepting nearby enemy Fire Barrels in water
  const barrelState = {
    ...sternRes.state,
    fireBarrels: [
      ...sternRes.state.fireBarrels,
      { id: 'enemy-b1', fromTeam: 'enemy' as const, x: 10, z: 10, damage: 25, radius: 4, ttl: 15 },
    ],
  };
  const interceptRes = firePlayerDirectionalWeapon({
    state: barrelState,
    playerBody,
    profile,
    explicitWeapon: 'swivel',
  });
  assert.equal(interceptRes.firedKind, 'swivel');
  assert.equal(
    interceptRes.state.fireBarrels.some((b) => b.id === 'enemy-b1'),
    false,
    'Enemy fire barrel must be destroyed by Swivel Gun',
  );

  // Swivel Gun detonates exposed Weak Spot when no enemy barrel is in water
  const targetShip = createOpenSeaEnemyVessel({ shipClass: 'frigate', x: 24, z: 0 });
  const damagedWithSpot = applyDamageToOpenSeaVessel(targetShip, 25, { createsWeakSpot: true }).vessel;
  assert.equal(damagedWithSpot.weakSpots.length, 1);
  const weakSpotState = {
    ...createInitialOpenSeaNavalState(),
    vessels: [damagedWithSpot],
  };
  const swivelHit = firePlayerDirectionalWeapon({
    state: weakSpotState,
    playerBody,
    profile,
    explicitWeapon: 'swivel',
  });
  assert.equal(swivelHit.firedKind, 'swivel');
  assert.ok(swivelHit.state.vessels[0].hull < damagedWithSpot.hull);
  assert.equal(swivelHit.state.vessels[0].weakSpots.length, 0);
});

// ============================================================================
// MODULE 4: GRAPPLE VALIDATION, BOARDING SWIVEL/FLAG & POST-CAPTURE SETTLEMENT
// ============================================================================

test('Module 4: Grapple validation enforces 1% disabled status, range, low sail gear, and clear reef water', () => {
  const db = createSeedDatabase();
  const activeShip = createOpenSeaEnemyVessel({ shipClass: 'frigate', x: 168, z: 30 });
  const disabledShip = applyDamageToOpenSeaVessel(activeShip, activeShip.maxHull * 2).vessel;

  // Rejects active ship
  assert.equal(
    validateGrappleBoarding({
      playerPos: { x: 156, z: 30 },
      playerSailGear: 'half',
      grappleRange: 28,
      vessel: activeShip,
      islands: db.islands,
    }).allowed,
    false,
  );

  // Rejects full sail
  assert.equal(
    validateGrappleBoarding({
      playerPos: { x: 156, z: 30 },
      playerSailGear: 'full',
      grappleRange: 28,
      vessel: disabledShip,
      islands: db.islands,
    }).allowed,
    false,
  );

  // Rejects obstructed reef/island landmass
  const reefShip = applyDamageToOpenSeaVessel(
    createOpenSeaEnemyVessel({ shipClass: 'frigate', x: 10, z: 0 }),
    999,
  ).vessel;
  assert.equal(
    validateGrappleBoarding({
      playerPos: { x: 0, z: 0 },
      playerSailGear: 'half',
      grappleRange: 28,
      vessel: reefShip,
      islands: db.islands,
    }).allowed,
    false,
  );

  // Approves disabled ship within range at half sail in clear open water
  assert.equal(
    validateGrappleBoarding({
      playerPos: { x: 156, z: 30 },
      playerSailGear: 'half',
      grappleRange: 28,
      vessel: disabledShip,
      islands: db.islands,
    }).allowed,
    true,
  );
});

test('Module 4: Boarding deck supports Pre-Boarding Swivel shots, Cut Enemy Flag objective, and Capital Lockbox +10% bonus', () => {
  const db = createSeedDatabase();
  const frigate = createOpenSeaEnemyVessel({ shipClass: 'frigate', x: 18, z: 0 });
  const settlement = buildPostBoardingSettlement(frigate);
  assert.equal(settlement.hasCaptainsLockbox, true);
  assert.equal(settlement.lockboxBonusGold, Math.round(frigate.cargo.gold * 0.1));

  const schooner = createOpenSeaEnemyVessel({ shipClass: 'schooner', x: 18, z: 0 });
  const smallSettlement = buildPostBoardingSettlement(schooner);
  assert.equal(smallSettlement.hasCaptainsLockbox, false);
  assert.equal(smallSettlement.lockboxBonusGold, 0);

  const combat = createCombatState({
    encounter: {
      ...db.encounters[0],
      id: 'enc-test-board',
      name: 'Board Frigate',
      islandId: 'open-sea',
      enemyIds: ['navy-ensign', 'navy-captain'],
      bountyReward: 500000,
    },
    party: db.crew.filter((c) => c.recruited),
    enemiesDb: db.enemies,
    weaponsDb: db.weapons,
    arenaCenter: { x: 0, y: 0, z: 0 },
    coverPoints: [],
    getGroundHeight: () => 0,
    arenaKind: 'ship-deck',
    boardingShipName: frigate.name,
    boardingMeta: {
      enemyShipName: frigate.name,
      enemyShipClass: 'frigate',
      enemyFaction: 'navy',
      barrageHits: 5,
      barrageDamageRatio: 0.99,
      enemyHpPenaltyPct: 24,
      partyInitiativeBonus: 3,
      inflictOpeningBurn: false,
      remainingFleetShips: 0,
      preBoardingSwivelShots: 5,
      enemyMorale: 100,
      maxEnemyMorale: 100,
      flagCutRequired: true,
      flagCutDone: false,
    },
  });

  const afterSwivel = firePreBoardingSwivel(combat, null, () => 0.5);
  assert.equal(afterSwivel.boardingMeta?.preBoardingSwivelShots, 4);
  assert.equal(afterSwivel.boardingMeta?.enemyMorale, 82);

  const afterFlag = cutEnemyMastFlag(afterSwivel);
  assert.equal(afterFlag.boardingMeta?.flagCutDone, true);
  assert.equal(afterFlag.boardingMeta?.enemyMorale, 37);
});

// ============================================================================
// MODULE 5: HARBOURMASTER TECH TREE & SHIPWRECK ULTIMATE PLANS
// ============================================================================

test('Module 5: Harbourmaster Tech Tree enforces tier prerequisites, Ultimate Plan gating, and legacy upgrade compatibility', () => {
  assert.equal(SHIPWRECK_DIVE_SITES.length, 6);
  assert.ok(HARBOURMASTER_TECH_TREE.length >= 25);

  // Elite Hull IV blocked without prerequisite tier III and without Ultimate Plan
  const blockedByPrereq = canPurchaseHarbourmasterUpgrade({
    upgradeId: 'hm-hull-4',
    installedIds: ['hm-hull-1'],
    gold: 5000,
    inventory: { driftwood: 50, 'iron-ore': 50, 'plan-armored-hull-iv': 1 },
  });
  assert.equal(blockedByPrereq.ok, false);

  const blockedByPlan = canPurchaseHarbourmasterUpgrade({
    upgradeId: 'hm-hull-4',
    installedIds: ['hm-hull-1', 'hm-hull-2', 'hm-hull-3'],
    gold: 5000,
    inventory: { driftwood: 50, 'iron-ore': 50 },
  });
  assert.equal(blockedByPlan.ok, false);

  const allowedElite = canPurchaseHarbourmasterUpgrade({
    upgradeId: 'hm-hull-4',
    installedIds: ['hm-hull-1', 'hm-hull-2', 'hm-hull-3'],
    gold: 5000,
    inventory: { driftwood: 50, 'iron-ore': 50, 'plan-armored-hull-iv': 1 },
  });
  assert.equal(allowedElite.ok, true);

  // Legacy upgrade ID 'upg-reinforced-hull' counts as 'hm-hull-1'
  const profileLegacy = computeShipyardNavalProfile({
    installedUpgrades: ['upg-reinforced-hull', 'hm-diving-bell'],
    crewBonuses: {},
  });
  assert.equal(profileLegacy.maxHull, 220);
  assert.equal(profileLegacy.hasDivingBell, true);
});

// ============================================================================
// MODULE 6: 4-TIER WANTED LEVEL & PIRATE HUNTER ESCALATION
// ============================================================================

test('Module 6: Wanted Level escalates T0->T4, spawns Frigates/Convoys, and Pirate Hunters NEVER lower Wanted Level', () => {
  let wanted = { tier: 0 as 0 | 1 | 2 | 3 | 4, heatProgress: 0, hunterSpawnTimer: 0 };

  // Capturing a non-hunter Frigate raises heat to Tier 1
  wanted = applyWantedHeatForAction(wanted, {
    kind: 'sink-or-board-vessel',
    shipClass: 'frigate',
    isPirateHunter: false,
  });
  assert.equal(wanted.tier, 1);

  // Tier 1 spawns a single Pirate Hunter Frigate
  const t1Hunters = spawnPirateHuntersForWantedTier(1, { x: 0, z: 0 }, []);
  assert.equal(t1Hunters.length, 1);
  assert.equal(t1Hunters[0].shipClass, 'frigate');
  assert.equal(t1Hunters[0].isPirateHunter, true);

  // Escalate to Tier 3 -> spawns Pirate Hunter Convoy (Man-o'-War + Frigate)
  wanted = applyWantedHeatForAction(wanted, {
    kind: 'sink-or-board-vessel',
    shipClass: 'man-o-war',
    isPirateHunter: false,
  });
  wanted = applyWantedHeatForAction(wanted, {
    kind: 'sink-or-board-vessel',
    shipClass: 'frigate',
    isPirateHunter: false,
  });
  assert.ok(wanted.tier >= 3);

  const t3Convoy = spawnPirateHuntersForWantedTier(wanted.tier, { x: 0, z: 0 }, []);
  assert.equal(t3Convoy.length, 2);
  assert.equal(t3Convoy[0].shipClass, 'man-o-war');
  assert.equal(t3Convoy[1].shipClass, 'frigate');

  // STRICT BLACK FLAG RULE: defeating or settling a Pirate Hunter NEVER lowers Wanted Level
  const afterHunterSink = applyWantedHeatForAction(wanted, {
    kind: 'sink-or-board-vessel',
    shipClass: 'man-o-war',
    isPirateHunter: true,
  });
  assert.equal(afterHunterSink.tier, wanted.tier);

  const afterHunterSettlement = applyWantedHeatForAction(wanted, {
    kind: 'settlement-lower-wanted',
    targetWasPirateHunter: true,
  });
  assert.equal(afterHunterSettlement.tier, wanted.tier);

  // Non-hunter Post-Boarding Lower Wanted choice DOES drop tier by 1
  const afterStandardSettlement = applyWantedHeatForAction(wanted, {
    kind: 'settlement-lower-wanted',
    targetWasPirateHunter: false,
  });
  assert.equal(afterStandardSettlement.tier, wanted.tier - 1);

  // Harbourmaster Bribe clears Wanted Level to 0
  assert.ok(getHarbourmasterBribeCost(afterStandardSettlement.tier) > 0);
  const afterBribe = applyWantedHeatForAction(afterStandardSettlement, {
    kind: 'harbourmaster-bribe',
  });
  assert.equal(afterBribe.tier, 0);
  assert.equal(afterBribe.heatProgress, 0);
});

test('Store Integration: Post-Boarding Settlement resolves fleet capture, repair, and Harbourmaster bribe cleanly', () => {
  useGameStore.getState().resetNewVoyage();
  const s0 = useGameStore.getState();
  const frigate = createOpenSeaEnemyVessel({ shipClass: 'frigate', x: 25, z: 0 });
  const settlement = buildPostBoardingSettlement(frigate);

  useGameStore.setState({
    gold: 1000,
    openSeaNaval: {
      ...s0.openSeaNaval,
      wanted: { tier: 2, heatProgress: 220, hunterSpawnTimer: 10 },
      pendingSettlement: settlement,
    },
  });

  // Send captured Frigate to Fleet
  useGameStore.getState().resolvePostBoardingSettlement('fleet');
  const s1 = useGameStore.getState();
  assert.equal(s1.openSeaNaval.pendingSettlement, null);
  assert.equal(s1.openSeaNaval.fleet.length, 1);
  assert.equal(s1.openSeaNaval.fleet[0].shipClass, 'frigate');
  assert.ok(s1.gold > 1000, 'Gold should include frigate plunder + Captain Lockbox bonus');

  // Pay Harbourmaster Bribe to wipe Wanted Tier 2 -> 0
  const bribeResult = useGameStore.getState().bribeHarbourmasterToClearWanted();
  assert.equal(bribeResult, true);
  assert.equal(useGameStore.getState().openSeaNaval.wanted.tier, 0);
});

// ============================================================================
// SHIP COLLISION, RAMMING & CLASHING + CAMERA SWIVEL & Q/E MANUAL ROTATION
// ============================================================================

test('Ship Collision: Player prow ramming deals heavy damage, exposes weak spot, and separates hulls physically', () => {
  const profile = computeShipyardNavalProfile({ installedUpgrades: ['hm-ram-1'], crewBonuses: {} });
  const playerBody = {
    ...createInitialHydrodynamicsBody(50, 50, 0), // Facing +Z
    surgeSpeed: 12.5,
  };
  const enemy = createOpenSeaEnemyVessel({
    shipClass: 'brig',
    x: 50,
    z: 56, // Overlapping directly in front of Dawnbreaker's prow
    yaw: Math.PI / 2, // Presenting broadside to Dawnbreaker
  });

  const res = resolveShipHullCollisions({
    playerBody,
    vessels: [enemy],
    profile,
    isBracing: false,
    ramCooldown: 0,
    wanted: { tier: 0, heatProgress: 0, hunterSpawnTimer: 0 },
    salvageCrates: [],
    log: [],
  });

  assert.equal(res.rammedVesselName, enemy.name);
  assert.ok(res.vessels[0].hull < enemy.maxHull, 'Rammed enemy must take heavy hull damage');
  assert.ok(res.vessels[0].weakSpots.length >= 1, 'Prow ram should expose a Weak Spot');
  assert.ok(res.playerDamageTaken > 0, 'Prow ram applies modest glancing recoil');
  assert.ok(res.playerPushZ < 0, 'Dawnbreaker must physically bounce back along -Z');
  assert.ok(res.vessels[0].body.z > enemy.body.z, 'Enemy vessel must physically push forward along +Z');
  assert.ok(res.playerSpeedFactor < 1, 'Ram impact dampens forward momentum');
});

test('Ship Collision: Enemy ramming Dawnbreaker & broadside hull clashing deal damage (Brace-mitigated) and separate AI fleets', () => {
  const profile = computeShipyardNavalProfile({ installedUpgrades: [], crewBonuses: {} });
  const playerBody = {
    ...createInitialHydrodynamicsBody(50, 50, Math.PI / 2), // Facing +X (presenting broadside to +Z)
    surgeSpeed: 2,
  };
  const rammingEnemy = {
    ...createOpenSeaEnemyVessel({
      shipClass: 'frigate',
      x: 50,
      z: 57, // Directly north (+Z) of player
      yaw: Math.PI, // Facing -Z straight into Dawnbreaker's flank
    }),
  };
  rammingEnemy.body.surgeSpeed = 12;

  const unbraced = resolveShipHullCollisions({
    playerBody,
    vessels: [rammingEnemy],
    profile,
    isBracing: false,
    ramCooldown: 0,
    wanted: { tier: 0, heatProgress: 0, hunterSpawnTimer: 0 },
    salvageCrates: [],
    log: [],
  });
  const braced = resolveShipHullCollisions({
    playerBody,
    vessels: [rammingEnemy],
    profile,
    isBracing: true,
    ramCooldown: 0,
    wanted: { tier: 0, heatProgress: 0, hunterSpawnTimer: 0 },
    salvageCrates: [],
    log: [],
  });

  assert.equal(unbraced.clashedVesselName, rammingEnemy.name);
  assert.ok(unbraced.playerDamageTaken > braced.playerDamageTaken, 'Bracing must mitigate enemy ram damage');
  assert.ok(unbraced.vessels[0].hull < rammingEnemy.maxHull, 'Ramming enemy also takes counter impact damage');

  // Verify AI-to-AI overlapping warships physically separate and clash at speed
  const aiA = createOpenSeaEnemyVessel({ shipClass: 'brig', x: 100, z: 100, yaw: 0 });
  const aiB = createOpenSeaEnemyVessel({ shipClass: 'brig', x: 100, z: 104, yaw: Math.PI });
  aiA.body.surgeSpeed = 8;
  aiB.body.surgeSpeed = 8;
  const aiRes = resolveShipHullCollisions({
    playerBody: createInitialHydrodynamicsBody(0, 0, 0),
    vessels: [aiA, aiB],
    profile,
    isBracing: false,
    ramCooldown: 0,
    wanted: { tier: 0, heatProgress: 0, hunterSpawnTimer: 0 },
    salvageCrates: [],
    log: [],
  });
  assert.ok(
    Math.hypot(
      aiRes.vessels[1].body.x - aiRes.vessels[0].body.x,
      aiRes.vessels[1].body.z - aiRes.vessels[0].body.z,
    ) > 4,
    'Overlapping enemy ships must physically push apart',
  );
  assert.ok(aiRes.vessels[0].hull < aiA.maxHull && aiRes.vessels[1].hull < aiB.maxHull);
});

test('Sailing Camera: Camera swivels with ship yaw changes and Q/E keys manually rotate camera around vessel', () => {
  // Initial ship facing yaw=0, camera behind stern at yaw=PI (looking forward -> 'bow')
  const shipYaw0 = 0;
  let camYaw = Math.PI;

  // Ship turns +0.6 rad (port turn); camera should swivel by +0.6 rad keeping sector locked on 'bow'
  const shipYaw1 = 0.6;
  camYaw = stepSailingCameraYaw({
    cameraYaw: camYaw,
    shipYawDelta: shipYaw1 - shipYaw0,
    manualOrbitDeltaX: 0,
    keyRotateX: 0,
    dt: 0.05,
  });
  assert.equal(resolveCameraWeaponSector(camYaw + Math.PI, shipYaw1), 'bow');

  // Hold Q (keyRotateX = -1) for 0.6s -> camera rotates left to aim Port broadside
  let qCam = Math.PI;
  for (let i = 0; i < 12; i++) {
    qCam = stepSailingCameraYaw({
      cameraYaw: qCam,
      shipYawDelta: 0,
      manualOrbitDeltaX: 0,
      keyRotateX: -1,
      dt: 0.05,
    });
  }
  assert.equal(resolveCameraWeaponSector(qCam + Math.PI, 0), 'port');

  // Hold E (keyRotateX = +1) for 0.6s -> camera rotates right to aim Starboard broadside
  let eCam = Math.PI;
  for (let i = 0; i < 12; i++) {
    eCam = stepSailingCameraYaw({
      cameraYaw: eCam,
      shipYawDelta: 0,
      manualOrbitDeltaX: 0,
      keyRotateX: 1,
      dt: 0.05,
    });
  }
  assert.equal(resolveCameraWeaponSector(eCam + Math.PI, 0), 'starboard');
});

test('D&D Tactical Mode: Direct-hit attacks require explicit target selection and AoE powers hit enemies inside chosen ground radius', () => {
  const db = createSeedDatabase();
  const encounter = db.encounters[0];
  const galePalm = db.powers.find((p) => p.id === 'pwr-gale-palm');
  assert.ok(galePalm && (galePalm.aoeRadius ?? 0) >= 3.0, 'Gale Palm must define an AoE radius');

  // Build deterministic combat state with Captain Rowan acting first and 3 enemies
  const baseState = createCombatState({
    encounter: {
      ...encounter,
      enemyIds: ['navy-ensign', 'navy-ensign', 'navy-rifleman'],
    },
    party: [db.crew[0]],
    enemiesDb: db.enemies,
    weaponsDb: db.weapons,
    arenaCenter: { x: 0, y: 1, z: 0 },
    coverPoints: [],
    getGroundHeight: () => 1,
    rng: () => 0.75,
  });

  // Place actor at (0,0), two enemies clustered near (5,0) and one enemy far away at (14,0)
  const actorIdx = baseState.combatants.findIndex((c) => c.team === 'party');
  assert.ok(actorIdx >= 0);
  const enemies = baseState.combatants.filter((c) => c.team === 'enemy');
  assert.equal(enemies.length, 3);

  const positioned = baseState.combatants.map((c) => {
    if (c.team === 'party') return { ...c, position: { x: 0, y: 1, z: 0 }, stamina: 30, actionAvailable: true };
    if (c.id === enemies[0].id) return { ...c, position: { x: 4.8, y: 1, z: 0.4 }, hp: 40, maxHp: 40 };
    if (c.id === enemies[1].id) return { ...c, position: { x: 6.2, y: 1, z: -0.6 }, hp: 40, maxHp: 40 };
    return { ...c, position: { x: 14.0, y: 1, z: 5.0 }, hp: 40, maxHp: 40 };
  });

  const riggedState = { ...baseState, turnIndex: actorIdx, combatants: positioned };
  const afterAoe = executeAoeCombatAction({
    state: riggedState,
    encounter,
    targetPoint: { x: 5.5, z: 0 },
    power: galePalm,
    rng: () => 0.85,
  });

  const e0After = afterAoe.combatants.find((c) => c.id === enemies[0].id)!;
  const e1After = afterAoe.combatants.find((c) => c.id === enemies[1].id)!;
  const e2After = afterAoe.combatants.find((c) => c.id === enemies[2].id)!;

  assert.ok(e0After.hp < 40, 'First enemy inside 3.6m AoE radius must take damage');
  assert.ok(e1After.hp < 40, 'Second enemy inside 3.6m AoE radius must take damage');
  assert.equal(e2After.hp, 40, 'Distant enemy outside AoE blast radius must remain unharmed');

  // Verify store direct-hit & AoE pending targeting workflow
  useGameStore.setState({
    phase: 'combat',
    combat: riggedState,
  });
  useGameStore.getState().combatBeginTargeting(undefined);
  assert.equal(useGameStore.getState().combat?.pendingAction?.kind, 'direct');

  useGameStore.getState().combatBeginTargeting('pwr-gale-palm');
  assert.equal(useGameStore.getState().combat?.pendingAction?.kind, 'aoe');
  assert.equal(useGameStore.getState().combat?.pendingAction?.aoeRadius, galePalm.aoeRadius);

  useGameStore.getState().combatCancelTargeting();
  assert.equal(useGameStore.getState().combat?.pendingAction, null);
});

test('Naval Battle: K-key firing option cycles Starboard -> Port -> Stern -> Mortar -> Bow -> Starboard with manual lock', () => {
  const state0 = createInitialOpenSeaNavalState();
  assert.equal(getActiveNavalFiringOption(state0), 'starboard');

  const expectedOrder = ['port', 'stern', 'mortar', 'bow', 'starboard'] as const;
  let cur = state0;
  for (const expected of expectedOrder) {
    const nextOpt = cycleNavalFiringOption(getActiveNavalFiringOption(cur));
    assert.equal(nextOpt, expected);
    cur = applyNavalFiringOption(cur, nextOpt);
    assert.equal(getActiveNavalFiringOption(cur), expected);
    assert.equal(cur.manualWeaponLock, true);
    if (expected === 'mortar') {
      assert.equal(cur.mortarAimActive, true);
    } else {
      assert.equal(cur.mortarAimActive, false);
      assert.equal(cur.activeSector, expected);
    }
  }
});

test('Naval Battle: T-Bone ramming the side flank of an enemy ship deals +55% bonus damage vs stern/head-on ram', () => {
  const profile = computeShipyardNavalProfile({ installedUpgrades: [], crewBonuses: {} });
  const makePlayer = () => ({
    ...createInitialHydrodynamicsBody(0, 0, 0), // heading +Z
    surgeSpeed: 15,
  });

  // Case A: T-bone perpendicular broadside ram (enemy facing +X, yaw = PI/2)
  const sideEnemy = createOpenSeaEnemyVessel({ shipClass: 'frigate', x: 0, z: 6, yaw: Math.PI / 2 });
  const sideRes = resolveShipHullCollisions({
    vessels: [sideEnemy],
    playerBody: makePlayer(),
    profile,
    isBracing: false,
    ramCooldown: 0,
    wanted: { tier: 0, heatProgress: 0, hunterSpawnTimer: 0 },
    salvageCrates: [],
    log: [],
  });

  // Case B: Stern/inline ram (enemy facing +Z, yaw = 0)
  const inlineEnemy = createOpenSeaEnemyVessel({ shipClass: 'frigate', x: 0, z: 6, yaw: 0 });
  const inlineRes = resolveShipHullCollisions({
    vessels: [inlineEnemy],
    playerBody: makePlayer(),
    profile,
    isBracing: false,
    ramCooldown: 0,
    wanted: { tier: 0, heatProgress: 0, hunterSpawnTimer: 0 },
    salvageCrates: [],
    log: [],
  });

  const sideDamage = sideEnemy.maxHull - sideRes.vessels[0].hull;
  const inlineDamage = inlineEnemy.maxHull - inlineRes.vessels[0].hull;

  assert.equal(sideRes.wasBroadsideRam, true, 'Perpendicular flank collision must flag wasBroadsideRam');
  assert.equal(inlineRes.wasBroadsideRam, false, 'Inline stern/bow collision must not flag wasBroadsideRam');
  assert.ok(
    sideDamage >= Math.round(inlineDamage * 1.45),
    `Broadside T-bone ram damage (${sideDamage}) should exceed inline ram damage (${inlineDamage}) by ~55%`,
  );
  assert.ok(sideRes.vessels[0].weakSpots.length >= 1, 'T-bone broadside ram must expose a weak spot');
});

test('Naval Crew Assists: Gunners speed reload, Sniper boosts long-range precision, Helmsman improves turn rate, Navigator unlocks Wind & Sea Currents', () => {
  const db = createSeedDatabase();
  const profile = computeShipyardNavalProfile({ installedUpgrades: [], crewBonuses: {} });
  const soloCrew = db.crew.map((c, idx) => ({ ...c, recruited: idx === 0 }));
  const fullCrew = db.crew.map((c) => ({ ...c, recruited: true }));

  const soloAssists = computeCrewNavalAssists(soloCrew, null);
  const fullAssists = computeCrewNavalAssists(fullCrew, 'capt-rowan');

  // 1. Faster reload with larger recruited crew / gunners
  assert.ok(
    fullAssists.reloadMultiplier < soloAssists.reloadMultiplier,
    'Recruited combat crew must reduce cannon reload cooldowns',
  );
  const starboardState = { ...createInitialOpenSeaNavalState(), activeSector: 'starboard' as const };
  const baseFire = firePlayerDirectionalWeapon({
    state: starboardState,
    playerBody: createInitialHydrodynamicsBody(0, 0, 0),
    profile,
    crewAssists: soloAssists,
  });
  const crewFire = firePlayerDirectionalWeapon({
    state: starboardState,
    playerBody: createInitialHydrodynamicsBody(0, 0, 0),
    profile,
    crewAssists: fullAssists,
  });
  assert.ok(
    crewFire.state.starboardCooldown < baseFire.state.starboardCooldown,
    'Crew gunners must shorten actual fired broadside reload timer',
  );

  // 2. Sniper (Flint Hawkeye) tightens spread, extends range/TTL & Swivel reach, adds long-range bonus
  assert.equal(soloAssists.sniperActive, false);
  assert.equal(fullAssists.sniperActive, true);
  assert.ok(fullAssists.spreadMultiplier < 0.6, 'Sniper must substantially tighten shot spread');
  assert.ok(fullAssists.longRangeDamageBonusPct >= 25, 'Sniper must grant long-range damage bonus');
  assert.ok(
    crewFire.state.projectiles[0].ttl > baseFire.state.projectiles[0].ttl,
    'Sniper projectiles must travel farther / live longer',
  );

  // 3. Helmsman improves rudder turning authority in 6DOF hydrodynamics
  assert.equal(soloAssists.helmsmanActive, false);
  assert.equal(fullAssists.helmsmanActive, true);
  const wave = { elapsedSec: 0, waveFreqRad: 1.2, waveAmplitude: 0.25, waveDirectionRad: 0 };
  const bodyA = { ...createInitialHydrodynamicsBody(0, 0, 0), surgeSpeed: 10 };
  const bodyB = { ...createInitialHydrodynamicsBody(0, 0, 0), surgeSpeed: 10 };
  const steppedNoHelm = stepHydrodynamics6DOF(
    bodyA,
    { rudder: 1, sailGear: 'full', maxCombatSpeed: 16, inCombatOrStorm: true, turnAuthorityMultiplier: soloAssists.turnAuthorityMultiplier },
    wave,
    0.1,
  );
  const steppedWithHelm = stepHydrodynamics6DOF(
    bodyB,
    { rudder: 1, sailGear: 'full', maxCombatSpeed: 16, inCombatOrStorm: true, turnAuthorityMultiplier: fullAssists.turnAuthorityMultiplier },
    wave,
    0.1,
  );
  assert.ok(
    Math.abs(steppedWithHelm.yawRate) > Math.abs(steppedNoHelm.yawRate) * 1.15,
    'Helmsman must noticeably increase yaw turning rate',
  );

  // 4. Navigator unlocks Wind & Sea Currents on map and accelerates Dawnbreaker inside a current lane
  assert.equal(soloAssists.revealsWindAndCurrents, false);
  assert.equal(fullAssists.revealsWindAndCurrents, true);
  const lane0 = OCEAN_CURRENT_LANES[0];
  const sampleInLane = sampleWindAndSeaCurrent(lane0.points[1].x, lane0.points[1].z, 10, 'breezy');
  assert.equal(sampleInLane.activeCurrent?.id, lane0.id, 'Sampling midpoint of current lane must detect active jetstream');
  assert.ok(sampleInLane.currentSurgeBoost > 0, 'Active sea current must provide positive surge boost');

  const noCurrentStep = stepHydrodynamics6DOF(
    { ...createInitialHydrodynamicsBody(0, 0, 0), surgeSpeed: 10 },
    { rudder: 0, sailGear: 'full', maxCombatSpeed: 16, inCombatOrStorm: false, seaCurrentBoost: 0 },
    wave,
    0.1,
  );
  const withNavCurrentStep = stepHydrodynamics6DOF(
    { ...createInitialHydrodynamicsBody(0, 0, 0), surgeSpeed: 10 },
    {
      rudder: 0,
      sailGear: 'full',
      maxCombatSpeed: 16,
      inCombatOrStorm: false,
      seaCurrentBoost: sampleInLane.currentSurgeBoost * fullAssists.currentBoostMultiplier,
    },
    wave,
    0.1,
  );
  assert.ok(
    withNavCurrentStep.surgeSpeed > noCurrentStep.surgeSpeed,
    'Riding a Navigator-charted sea current must accelerate ship surge speed',
  );
});

test('Campaign Pacing: Enemy hunter & patrol respawn timers are heavily nerfed with post-battle grace periods', () => {
  assert.ok(CAMPAIGN_HUNTER_INITIAL_DELAY_SEC >= 90, 'Initial Pirate Hunter delay should be >= 90s for campaign pacing');
  assert.ok(CAMPAIGN_HUNTER_RESPAWN_COOLDOWN_SEC >= 180, 'Pirate Hunter respawn cooldown should be >= 180s');
  assert.ok(CAMPAIGN_PATROL_INTERCEPT_COOLDOWN_SEC >= 180, 'Navy patrol auto-intercept cooldown should be >= 180s');
  assert.ok(CAMPAIGN_POST_BATTLE_GRACE_SEC >= 120, 'Post-battle calm grace period should be >= 120s');

  // Escalating to Wanted Tier 1 sets the long initial delay rather than 14s
  const w1 = applyWantedHeatForAction(
    { tier: 0, heatProgress: 0, hunterSpawnTimer: 0 },
    { kind: 'sink-or-board-vessel', shipClass: 'frigate', isPirateHunter: false },
  );
  assert.equal(w1.tier, 1);
  assert.ok(w1.hunterSpawnTimer >= CAMPAIGN_HUNTER_INITIAL_DELAY_SEC);

  // Sinking a Pirate Hunter preserves tier AND grants post-battle calm grace
  const wAfterHunter = applyWantedHeatForAction(
    { tier: 1, heatProgress: 110, hunterSpawnTimer: 5 },
    { kind: 'sink-or-board-vessel', shipClass: 'frigate', isPirateHunter: true },
  );
  assert.equal(wAfterHunter.tier, 1);
  assert.ok(wAfterHunter.hunterSpawnTimer >= CAMPAIGN_POST_BATTLE_GRACE_SEC);

  // Stepping open-sea simulation when hunter timer expires sets 180s respawn cooldown and defers if >=2 active foes nearby
  const db = createSeedDatabase();
  const profile = computeShipyardNavalProfile({ installedUpgrades: [], crewBonuses: {} });
  const wave = { elapsedSec: 0, waveFreqRad: 1.1, waveAmplitude: 0.25, waveDirectionRad: 0 };
  const playerBody = createInitialHydrodynamicsBody(0, 0, 0);

  const crowdedState = {
    ...createInitialOpenSeaNavalState(),
    vessels: [
      createOpenSeaEnemyVessel({ shipClass: 'schooner', x: 35, z: 10 }),
      createOpenSeaEnemyVessel({ shipClass: 'brig', x: -35, z: 15 }),
    ],
    wanted: { tier: 1 as const, heatProgress: 120, hunterSpawnTimer: 0.01 },
  };
  const crowdedStep = stepOpenSeaNavalSimulation({
    state: crowdedState,
    playerBody,
    profile,
    wave,
    islands: db.islands,
    dt: 0.05,
  });
  assert.equal(
    crowdedStep.state.vessels.length,
    2,
    'Should not stack additional Pirate Hunters when 2+ active hostiles are already nearby',
  );
  assert.ok(crowdedStep.state.wanted.hunterSpawnTimer >= 60);

  const clearSeaState = {
    ...createInitialOpenSeaNavalState(),
    vessels: [],
    wanted: { tier: 1 as const, heatProgress: 120, hunterSpawnTimer: 0.01 },
  };
  const clearStep = stepOpenSeaNavalSimulation({
    state: clearSeaState,
    playerBody,
    profile,
    wave,
    islands: db.islands,
    dt: 0.05,
  });
  assert.equal(clearStep.state.vessels.length, 1);
  assert.ok(
    clearStep.state.wanted.hunterSpawnTimer >= CAMPAIGN_HUNTER_RESPAWN_COOLDOWN_SEC,
    'After spawning a Pirate Hunter, next respawn timer must wait full 180s campaign cooldown',
  );
});

test('Naval Camera Auto-Switch: Switching firing stations automatically rotates camera to face the exact shot corridor', () => {
  const shipYaw = 0.72;
  const sectors = ['bow', 'starboard', 'port', 'stern'] as const;

  for (const sector of sectors) {
    const targetCamYaw = getCameraYawForNavalFiringOption(sector, shipYaw);
    // Verify the look direction (camYaw + PI) resolves cleanly to the exact matching firing sector
    assert.equal(
      resolveCameraWeaponSector(targetCamYaw + Math.PI, shipYaw),
      sector,
      `Auto-aligned camera for ${sector} must face directly down the ${sector} firing corridor`,
    );

    // Verify stepSailingCameraYaw smoothly converges from an arbitrary starting yaw with zero manual input
    let camYaw = 0;
    for (let i = 0; i < 18; i++) {
      camYaw = stepSailingCameraYaw({
        cameraYaw: camYaw,
        shipYawDelta: 0,
        manualOrbitDeltaX: 0,
        keyRotateX: 0,
        dt: 0.05,
        autoAlignTargetYaw: targetCamYaw,
        autoAlignSpeed: 9.0,
      });
    }
    assert.equal(
      resolveCameraWeaponSector(camYaw + Math.PI, shipYaw),
      sector,
      `Camera should auto-swing into ${sector} view without manual rotation`,
    );
  }

  // Mortar option aligns toward target bearing when a target ship bearing is supplied
  const targetBearing = -1.1;
  const mortarCamYaw = getCameraYawForNavalFiringOption('mortar', shipYaw, targetBearing);
  const mortarLookYaw = Math.atan2(Math.sin(mortarCamYaw + Math.PI), Math.cos(mortarCamYaw + Math.PI));
  assert.ok(Math.abs(mortarLookYaw - targetBearing) < 0.01, 'Mortar auto-camera should face the target bearing');

  // Manual Q/E rotation immediately overrides auto-alignment so player keeps full control
  const manualStepped = stepSailingCameraYaw({
    cameraYaw: Math.PI,
    shipYawDelta: 0,
    manualOrbitDeltaX: 0,
    keyRotateX: 1,
    dt: 0.1,
    autoAlignTargetYaw: Math.PI, // trying to hold bow, but E is pressed
  });
  assert.ok(Math.abs(manualStepped - Math.PI) > 0.1, 'Manual Q/E rotation must override auto-alignment immediately');
});

test('Archipelago Expansion: Enlarged spread-out main islands, 6 walkable tiny intermediate islets, and open-water lanes', () => {
  const db = createSeedDatabase();
  const saga2 = createSaga2PreviewIsland('volcanic_spire');
  const majorIslands = [...db.islands, saga2];
  const allLandmasses = [...majorIslands, ...TINY_INTERMEDIATE_ISLETS];

  // 1. All 5 campaign islands are substantially enlarged (>= 74 radius) with dry landing zones
  assert.equal(db.islands.length, 5);
  for (const isl of db.islands) {
    assert.ok(isl.radius >= 74, `${isl.name} radius (${isl.radius}) must be enlarged to >= 74`);
    const land = getIslandLandingWorldPos(isl);
    assert.ok(land.y > 0.4, `${isl.name} landing zone must stay dry above sea level`);
  }

  // 2. All 5 major islands are spread far apart (>= 140m clear open sea between coastlines)
  for (let i = 0; i < db.islands.length; i++) {
    for (let j = i + 1; j < db.islands.length; j++) {
      const a = db.islands[i];
      const b = db.islands[j];
      const dist = Math.hypot(
        a.travelPosition.x - b.travelPosition.x,
        a.travelPosition.z - b.travelPosition.z,
      );
      const seaGap = dist - a.radius - b.radius;
      assert.ok(
        seaGap >= 140,
        `${a.name} and ${b.name} must have >= 140m open sea gap (actual ${seaGap.toFixed(1)}m)`,
      );
    }
  }

  // 3. Six tiny intermediate islets sit between the major islands with clean water clearance and walkable terrain
  assert.ok(TINY_INTERMEDIATE_ISLETS.length >= 6, 'Should include at least 6 tiny intermediate islets');
  for (const islet of TINY_INTERMEDIATE_ISLETS) {
    assert.ok(
      islet.radius >= 15 && islet.radius <= 24,
      `${islet.name} radius (${islet.radius}) should be a compact tiny islet (15..24)`,
    );
    const centerH = getWorldTerrainHeight(allLandmasses, islet.travelPosition.x, islet.travelPosition.z).height;
    assert.ok(centerH > 2.0, `${islet.name} center must rise cleanly above ocean waves`);
    const land = getIslandLandingWorldPos(islet);
    assert.ok(land.y > 0.4, `${islet.name} beach landing must be walkable above water`);

    // Must not overlap any major island (at least 45m clear sea channel)
    for (const major of majorIslands) {
      const dist = Math.hypot(
        islet.travelPosition.x - major.travelPosition.x,
        islet.travelPosition.z - major.travelPosition.z,
      );
      const gap = dist - islet.radius - major.radius;
      assert.ok(
        gap >= 45,
        `Tiny islet ${islet.name} must stay >= 45m clear of ${major.name} (actual ${gap.toFixed(1)}m)`,
      );
    }
  }

  // Tiny islets must also not overlap one another
  for (let i = 0; i < TINY_INTERMEDIATE_ISLETS.length; i++) {
    for (let j = i + 1; j < TINY_INTERMEDIATE_ISLETS.length; j++) {
      const a = TINY_INTERMEDIATE_ISLETS[i];
      const b = TINY_INTERMEDIATE_ISLETS[j];
      const dist = Math.hypot(
        a.travelPosition.x - b.travelPosition.x,
        a.travelPosition.z - b.travelPosition.z,
      );
      assert.ok(dist > a.radius + b.radius + 80, `${a.name} and ${b.name} should be well spaced`);
    }
  }

  // 4. All Shipwreck Dive Sites and Sea Current waypoints sit in open water (not buried inside land)
  for (const wreck of SHIPWRECK_DIVE_SITES) {
    for (const land of allLandmasses) {
      const dist = Math.hypot(wreck.x - land.travelPosition.x, wreck.z - land.travelPosition.z);
      assert.ok(
        dist > land.radius + 14,
        `Shipwreck ${wreck.name} must sit in open water outside ${land.name} (dist ${dist.toFixed(1)} vs r=${land.radius})`,
      );
    }
  }
  for (const lane of OCEAN_CURRENT_LANES) {
    for (const pt of lane.points) {
      for (const land of allLandmasses) {
        const dist = Math.hypot(pt.x - land.travelPosition.x, pt.z - land.travelPosition.z);
        assert.ok(
          dist > land.radius + 10,
          `Current ${lane.name} waypoint (${pt.x},${pt.z}) must stay outside ${land.name}`,
        );
      }
    }
  }
});

test('Sail Speed Controls (W/S): Stepping sail gears up and down persists and drives ship surgeSpeed smoothly', () => {
  const wave = { elapsedSec: 0, waveFreqRad: 1.1, waveAmplitude: 0.2, waveDirectionRad: 0 };
  let body = createInitialHydrodynamicsBody(80, 80, 0);
  assert.equal(body.sailGear, 'stopped');

  // Press W -> Half-Sail
  body.sailGear = stepSailGear(body.sailGear, 1, false);
  assert.equal(body.sailGear, 'half');
  for (let i = 0; i < 20; i++) {
    body = stepHydrodynamics6DOF(body, { rudder: 0, sailGear: body.sailGear, maxCombatSpeed: 16, inCombatOrStorm: false }, wave, 0.05);
  }
  const halfSpeed = body.surgeSpeed;
  assert.ok(halfSpeed > 4.5, `Half-sail should accelerate above 4.5 m/s (got ${halfSpeed.toFixed(2)})`);

  // Press W -> Full-Sail
  body.sailGear = stepSailGear(body.sailGear, 1, false);
  assert.equal(body.sailGear, 'full');
  for (let i = 0; i < 25; i++) {
    body = stepHydrodynamics6DOF(body, { rudder: 0, sailGear: body.sailGear, maxCombatSpeed: 16, inCombatOrStorm: false }, wave, 0.05);
  }
  const fullSpeed = body.surgeSpeed;
  assert.ok(fullSpeed > halfSpeed + 3.0, `Full-sail (${fullSpeed.toFixed(2)}) must be substantially faster than half-sail (${halfSpeed.toFixed(2)})`);

  // Press W -> Travel-Sail (when out of combat)
  body.sailGear = stepSailGear(body.sailGear, 1, false);
  assert.equal(body.sailGear, 'travel');
  for (let i = 0; i < 25; i++) {
    body = stepHydrodynamics6DOF(body, { rudder: 0, sailGear: body.sailGear, maxCombatSpeed: 16, inCombatOrStorm: false }, wave, 0.05);
  }
  const travelSpeed = body.surgeSpeed;
  assert.ok(travelSpeed > fullSpeed + 5.0, `Travel-sail (${travelSpeed.toFixed(2)}) must exceed full-sail (${fullSpeed.toFixed(2)})`);

  // Press S x3 -> Full -> Half -> Stopped
  body.sailGear = stepSailGear(body.sailGear, -1, false);
  assert.equal(body.sailGear, 'full');
  body.sailGear = stepSailGear(body.sailGear, -1, false);
  assert.equal(body.sailGear, 'half');
  body.sailGear = stepSailGear(body.sailGear, -1, false);
  assert.equal(body.sailGear, 'stopped');
  for (let i = 0; i < 60; i++) {
    body = stepHydrodynamics6DOF(body, { rudder: 0, sailGear: body.sailGear, maxCombatSpeed: 16, inCombatOrStorm: false }, wave, 0.05);
  }
  assert.ok(body.surgeSpeed < 1.5, `Stopped sails should decelerate near rest (got ${body.surgeSpeed.toFixed(2)})`);
});

test('Geological Terrain Overhaul: Bigger islands with warped coastlines, mountains, plateaus, valleys, caldera, lagoon, rivers & dry POIs', () => {
  const db = createSeedDatabase();
  const saga2 = createSaga2PreviewIsland('volcanic_spire');
  const majorIslands = [...db.islands, saga2];

  // 1. All 5 campaign islands are significantly bigger (radius >= 108, maxElevation >= 26) with organic non-circular coastlines
  for (const isl of db.islands) {
    assert.ok(isl.radius >= 108, `${isl.name} radius (${isl.radius}) must be enlarged to >= 108`);
    assert.ok(isl.maxElevation >= 26, `${isl.name} maxElevation (${isl.maxElevation}) must support dramatic mountains`);

    let minR = Infinity;
    let maxR = -Infinity;
    for (let k = 0; k < 24; k++) {
      const cr = getIslandCoastRadiusAtAngle(isl, (k / 24) * Math.PI * 2);
      minR = Math.min(minR, cr);
      maxR = Math.max(maxR, cr);
    }
    assert.ok(
      maxR - minR >= isl.radius * 0.14,
      `${isl.name} coastline should have organic lobes & coves (spread ${(maxR - minR).toFixed(1)}m)`,
    );

    const geo = getIslandGeologyProfile(isl);
    assert.ok(geo.mountains.length >= 2, `${isl.name} should define at least 2 mountain peaks`);
    assert.ok(geo.plateaus.length >= 2, `${isl.name} should define at least 2 stepped plateaus`);
    assert.ok(geo.valleys.length >= 1, `${isl.name} should define at least 1 carved valley/gorge`);
    assert.ok(geo.rivers.length >= 1, `${isl.name} should define at least 1 river`);

    // Mountain peak reaches substantial elevation
    const tallestPeak = geo.mountains.reduce((a, b) => (b.height > a.height ? b : a));
    const peakH = getIslandLocalHeight(isl, tallestPeak.x, tallestPeak.z);
    assert.ok(
      peakH >= tallestPeak.height * 0.65,
      `${isl.name} peak ${tallestPeak.name} should rise dramatically (got ${peakH.toFixed(1)}m)`,
    );

    // Plateau tabletop stays reasonably flat across its center
    const plateau = geo.plateaus[0];
    const platSlope = getIslandLocalSlope(isl, plateau.x, plateau.z);
    assert.ok(
      platSlope < 0.65,
      `${isl.name} plateau ${plateau.name} tabletop should remain walkable & relatively flat (slope ${platSlope.toFixed(2)})`,
    );

    // Rivers flow monotonically downhill from headwaters to sea & carve beds
    const ribbons = getIslandRiverGeometries(isl);
    assert.ok(ribbons.length >= 1, `${isl.name} should generate 3D river ribbon geometry`);
    for (const r of ribbons) {
      assert.ok(r.samples.length >= 20, `${r.name} should be smoothly sampled`);
      for (let i = 1; i < r.samples.length; i++) {
        assert.ok(
          r.samples[i].waterY <= r.samples[i - 1].waterY + 1e-4,
          `${r.name} water surface must flow monotonically downhill`,
        );
      }
      assert.ok(r.bridge, `${r.name} should generate a scenic footbridge crossing`);
    }

    // All buildings, landmarks, and landing zone stay safely dry above sea level
    const land = getIslandLandingWorldPos(isl);
    assert.ok(land.y > 0.5, `${isl.name} landing zone must be dry (y=${land.y.toFixed(2)})`);
    for (const b of isl.buildings) {
      const by = getIslandLocalHeight(isl, b.offsetX, b.offsetZ);
      assert.ok(by > 0.35, `${isl.name} building ${b.name} must sit on dry ground (y=${by.toFixed(2)})`);
    }
    for (const lm of isl.landmarks) {
      const ly = getIslandLocalHeight(isl, lm.offsetX, lm.offsetZ);
      assert.ok(ly > 0.5, `${isl.name} landmark ${lm.name} must sit on dry ground (y=${ly.toFixed(2)})`);
    }

    // Props include geological cliff outcrops and never place trees inside river channels
    const props = generateIslandPropPlacements(isl);
    assert.ok(props.cliffOutcrops.length >= 12, `${isl.name} should generate geological cliff outcrops`);
    for (const t of props.trees) {
      assert.equal(
        sampleIslandRiver(isl, t.x, t.z).inRiver,
        false,
        `${isl.name} trees must never spawn inside a river channel`,
      );
    }
  }

  // 2. Coralhaven Atoll has a true submerged turquoise interior lagoon
  const coralhaven = db.islands.find((i) => i.id === 'coralhaven-atoll')!;
  const coralGeo = getIslandGeologyProfile(coralhaven);
  assert.ok(coralGeo.lagoon, 'Coralhaven Atoll must define an interior lagoon');
  const lagoonH = getIslandLocalHeight(coralhaven, coralGeo.lagoon!.x, coralGeo.lagoon!.z);
  assert.ok(lagoonH < -0.5, `Coralhaven interior lagoon must carve below sea level (got ${lagoonH.toFixed(2)}m)`);

  // 3. Cinderwake Reef has a volcanic caldera (crater rim taller than sunken floor) + glowing lava river
  const cinderwake = db.islands.find((i) => i.id === 'cinderwake-reef')!;
  const cinderGeo = getIslandGeologyProfile(cinderwake);
  assert.ok(cinderGeo.caldera, 'Cinderwake Reef must define a volcanic caldera');
  const floorH = getIslandLocalHeight(cinderwake, cinderGeo.caldera!.x, cinderGeo.caldera!.z);
  const rimH = getIslandLocalHeight(
    cinderwake,
    cinderGeo.caldera!.x - cinderGeo.caldera!.rimRadius * 0.92,
    cinderGeo.caldera!.z,
  );
  assert.ok(
    rimH > floorH + 10,
    `Cinderwake caldera rim (${rimH.toFixed(1)}m) must tower well above sunken crater floor (${floorH.toFixed(1)}m)`,
  );
  assert.equal(cinderGeo.rivers[0]?.isLava, true, 'Cinderwake caldera river should be molten lava');

  // 4. Saga II frontier island also scales up cleanly with rich geology
  assert.ok(saga2.radius >= 100 && saga2.maxElevation >= 34);
  assert.ok(majorIslands.length === 6);
});



