import test from 'node:test';
import assert from 'node:assert/strict';
import { createSeedDatabase, exportGameDatabaseJson, importGameDatabaseJson } from '../data/database';
import {
  generateIslandPropPlacements,
  getIslandLandingWorldPos,
  getIslandSeasonAt,
  getIslandZoneAt,
  getWorldTerrainHeight,
  getWaveHeight,
} from './worldMath';
import {
  applyGeminiAgentUpdate,
  computeBreakoffDesire,
  createCrewAiFeedEntry,
  createInitialCrewAutonomyMap,
  evaluateAutonomousBreakoff,
  filterCrewAiFeed,
  issueCaptainOrder,
  stepAutonomousCrewMissions,
} from './crewAutonomy';
import {
  applyBoardingDefeatToNaval,
  applyBoardingVictoryToNaval,
  canBoardEnemyShip,
  computeBoardingCarryover,
  computePlayerNavalStats,
  createNavalBattleState,
  firePlayerBroadside,
  stepNavalBattleSim,
  usePlayerHullRepair,
} from './navalEngine';
import {
  advanceCombatTurn,
  clampPointToShipDeck,
  createCombatState,
  executeCombatAction,
  getActiveCombatant,
  getHeightAdvantage,
  moveCombatant,
  rollDiceExpression,
  runEnemyTurnAI,
  triggerShipDeckHazard,
} from './combatEngine';
import { useGameStore, type NearbyInteraction } from './store';
import { simWorld } from './simState';
import {
  computeDesiredCameraYaw,
  stepFollowCameraYawOffset,
  computeDodgeProfile,
  createBossTestFightState,
  createOpenWorldFightState,
  getAbilityCooldownDuration,
  getFighterAttackSlots,
  isPositionInsideBossTelegraph,
  normalizeAngle,
  resolveOpenWorldAllyAction,
  resolveOpenWorldEnemyAttack,
  resolveOpenWorldPlayerAction,
  resolveOpenWorldTeamCombo,
  tickOpenWorldTimers,
  triggerOpenWorldDodge,
} from './openWorldCombat';
import {
  advanceStoryBeat,
  computeRecruitmentReadiness,
  createInitialStorySaveState,
  decipherPoneglyphClue,
  evaluateRouteGate,
  handleCombatStoryWriteback,
  validateStoryReferences,
} from './storyEngine';
import {
  computeActiveStoryWaypoint,
  createSaga2PreviewIsland,
  STORY_TALK_RADIUS,
  getBeatWorldAnchor,
  getCardinalDirection,
  preferStoryTalkPrompt,
  getPoneglyphWorldPlacements,
  getSeaGateWorldBarriers,
  isIslandFeastActive,
  SAGA2_PREVIEW_ISLAND_ID,
} from './variations';
import {
  applyEscapeArenaOutcome,
  createEscapeState,
  enterEscapeArenaBattle,
  placeEscapeForkMarkers,
  evaluateBranchAffinity,
  evaluateEscapeTrigger,
  projectChoiceOnChart,
  regroupEscapeCrew,
  resolveEscapeAction,
  setEscapeBranchRole,
  splitEscapeCrew,
  tickEscapeClock,
  WRONG_PATHS_VICE_ADMIRAL_THRESHOLD,
} from './escapeEngine';

test('seed database loads 5 islands, 5 factions, 8 crew roles, and passes JSON export/import round-trip', () => {
  const db = createSeedDatabase();
  assert.equal(db.islands.length, 5);
  assert.equal(db.factions.length, 5);
  assert.equal(db.crew.length, 8);
  assert.ok(db.powers.some((p) => p.category === 'fruit'));
  assert.ok(db.powers.some((p) => p.category === 'willpower'));
  assert.ok(db.powers.some((p) => p.category === 'weapon-technique'));
  assert.ok(db.powers.some((p) => p.category === 'crew-combo'));

  const exported = exportGameDatabaseJson(db);
  const reimported = importGameDatabaseJson(exported);
  assert.equal(reimported.ok, true);
  if (reimported.ok) {
    assert.equal(reimported.data.islands.length, 5);
  }

  const invalid = importGameDatabaseJson('{"islands": []}');
  assert.equal(invalid.ok, false);
});

test('terrain heightfield creates clear dry landing zones and seeded prop placements', () => {
  const db = createSeedDatabase();
  for (const island of db.islands) {
    const land = getIslandLandingWorldPos(island);
    const { height, island: hit } = getWorldTerrainHeight(db.islands, land.x, land.z);
    assert.equal(hit?.id, island.id);
    assert.ok(height > 0.4, `Landing zone on ${island.name} should be above sea level (got ${height})`);

    const props = generateIslandPropPlacements(island);
    assert.ok(props.trees.length >= 10, `${island.name} should spawn trees`);
    assert.ok(props.rocks.length >= 10, `${island.name} should spawn rocks`);
  }
  const wave = getWaveHeight(10, 20, 1.5, 1);
  assert.ok(Number.isFinite(wave));
});

test('tactical combat engine handles dice, height advantage, cover, fused weapon effects, enemy AI, and victory', () => {
  const db = createSeedDatabase();
  const encounter = db.encounters.find((e) => e.id === 'enc-windward-skirmish')!;
  const captain = db.crew[0];
  const fixedHighRng = () => 0.96; // Rolls 20 on d20 (critical hit)

  const rolled = rollDiceExpression('2d6+4', () => 0.5);
  assert.equal(rolled.total, 12); // two 4s + 4

  let state = createCombatState({
    encounter,
    party: [captain],
    enemiesDb: db.enemies,
    weaponsDb: db.weapons,
    arenaCenter: { x: 0, y: 2, z: 0 },
    coverPoints: [{ x: 0, y: 2, z: 5.5, radius: 2, label: 'Test Cover' }],
    getGroundHeight: () => 2,
    rng: () => 0.5,
  });

  assert.equal(state.combatants.length, 3); // Captain + 2 Navy enemies
  const partyFighter = state.combatants.find((c) => c.team === 'party')!;
  assert.equal(partyFighter.inCover, true, 'Party fighter near cover point should gain cover');

  // Force height advantage test
  const elevatedAttacker = { ...partyFighter, position: { x: 0, y: 4.0, z: 0 } };
  const lowEnemy = state.combatants.find((c) => c.team === 'enemy')!;
  assert.equal(getHeightAdvantage(elevatedAttacker, lowEnemy).hasAdvantage, true);

  // Move active combatant closer
  state = moveCombatant(state, 0, 2, () => 2, () => 0.5);

  // Ensure party fighter attacks with a flame-fused weapon on a high roll
  const partyIdx = state.combatants.findIndex((c) => c.team === 'party');
  state = { ...state, turnIndex: partyIdx };
  const fusedCutlass = {
    ...db.weapons[0],
    range: 15,
    fusedBonusDamage: 4,
    fusedStatus: 'burning' as const,
  };
  const target = state.combatants.find((c) => c.team === 'enemy')!;
  const beforeHp = target.hp;

  state = executeCombatAction({
    state,
    encounter,
    targetId: target.id,
    weapon: fusedCutlass,
    rng: fixedHighRng,
  });

  const afterTarget = state.combatants.find((c) => c.id === target.id)!;
  assert.ok(afterTarget.hp < beforeHp, 'Weapon attack should deal damage');

  // Step turn to an enemy and verify AI executes and advances turn
  const enemyIdx = state.combatants.findIndex((c) => c.team === 'enemy' && c.hp > 0);
  if (enemyIdx >= 0) {
    state = { ...state, turnIndex: enemyIdx };
    const activeBefore = getActiveCombatant(state);
    assert.equal(activeBefore.team, 'enemy');
    state = runEnemyTurnAI({ state, encounter, getGroundHeight: () => 2, rng: () => 0.5 });
    assert.ok(state.diceFeed.length > 0);
  }

  // Advance turn smoothly
  state = advanceCombatTurn(state, encounter);
  assert.ok(state.round >= 1);
});

test('MVP core gameplay actions: gather, recruit, fuse weapon, cook meal, build structure, change island control', () => {
  const store = useGameStore.getState();
  store.resetNewVoyage();

  // 1. Gather resource node on Windward Cay
  const beforeWood = useGameStore.getState().inventory.driftwood ?? 0;
  useGameStore.getState().gatherResourceNode('windward-cay', 'res-wc-wood-1');
  assert.ok((useGameStore.getState().inventory.driftwood ?? 0) > beforeWood);

  // 2. Recruit Kaelen Voss
  const recruitedOk = useGameStore.getState().recruitCrewMember('kaelen-voss');
  assert.equal(recruitedOk, true);
  assert.equal(useGameStore.getState().db.crew.filter((c) => c.recruited).length, 2);

  // 3. Fuse Flame Stone onto Suncrest Cutlass
  const fusedOk = useGameStore.getState().fuseItemToWeapon('wpn-sea-cutlass', 'flame-stone');
  assert.equal(fusedOk, true);
  const cutlass = useGameStore.getState().db.weapons.find((w) => w.id === 'wpn-sea-cutlass')!;
  assert.equal(cutlass.fusedStatus, 'burning');

  // 4. Cook Herb-Grilled Sea Bass
  const cookedOk = useGameStore.getState().cookMeal('meal-grilled-bass');
  assert.equal(cookedOk, true);

  // 5. Place physics Ramp structure
  const builtOk = useGameStore.getState().placeBuildObject('ramp');
  assert.equal(builtOk, true);
  assert.equal(useGameStore.getState().placedBuilds.length, 1);

  // 6. Change Saltspire Outpost island control from contested -> pirate-held
  useGameStore.getState().changeIslandControl('saltspire-outpost', 'pirate-held', 'Unit Test');
  const saltspire = useGameStore.getState().db.islands.find((i) => i.id === 'saltspire-outpost')!;
  assert.equal(saltspire.factionControl, 'pirate-held');
});

test('camera follow aligns behind character when Lock-On is OFF, and faces locked enemy when Lock-On is ON', () => {
  // Character facing north (playerYaw = PI) -> camera sits south looking north (cameraYaw = 0)
  const camNorth = computeDesiredCameraYaw(Math.PI, { x: 0, z: 0 }, null);
  assert.ok(Math.abs(normalizeAngle(camNorth - 0)) < 0.001);

  // Character turns right 90 deg (playerYaw = PI/2, facing +X) -> camera sits at -X (cameraYaw = -PI/2)
  const camEast = computeDesiredCameraYaw(Math.PI / 2, { x: 0, z: 0 }, null);
  assert.ok(Math.abs(normalizeAngle(camEast - (-Math.PI / 2))) < 0.001);

  // With Lock-On ON targeting an enemy at (+10, 0), camera swings to face +X regardless of prior playerYaw
  const camLocked = computeDesiredCameraYaw(Math.PI, { x: 0, z: 0 }, { x: 10, z: 0 });
  assert.ok(Math.abs(normalizeAngle(camLocked - (-Math.PI / 2))) < 0.001);

  // Follow look turns the character, not a leftover camera offset. Idle peek returns to 0.
  const peeked = stepFollowCameraYawOffset(0, 1, 0.2);
  assert.ok(peeked < -0.3, 'Q/E peek should offset camera yaw');
  const returned = stepFollowCameraYawOffset(peeked, 0, 0.5);
  assert.ok(Math.abs(returned) < Math.abs(peeked), 'Idle camera offset should damp toward behind the character');
  assert.equal(stepFollowCameraYawOffset(0, 0, 0.016), 0);
});

test('faster characters receive more dodge charges and shorter dodge cooldowns in open-world fighting', () => {
  const slow = computeDodgeProfile(10);
  const medium = computeDodgeProfile(13);
  const fast = computeDodgeProfile(17);

  assert.ok(fast.maxCharges > medium.maxCharges, 'SPD 17 should have more dodge charges than SPD 13');
  assert.ok(medium.maxCharges > slow.maxCharges, 'SPD 13 should have more dodge charges than SPD 10');
  assert.ok(fast.cooldownSeconds < medium.cooldownSeconds, 'SPD 17 should recharge dodges faster than SPD 13');
  assert.ok(medium.cooldownSeconds < slow.cooldownSeconds, 'SPD 13 should recharge dodges faster than SPD 10');
});

test('open-world free-roam combat enforces ability cooldowns, executes d20 hit & damage rolls, supports perfect dodge i-frames, and toggles with turn-based mode', () => {
  const db = createSeedDatabase();
  const encounter = db.encounters.find((e) => e.id === 'enc-windward-skirmish')!;
  const captain = db.crew[0]; // SPD 13
  const weapon = db.weapons[0];

  let fight = createOpenWorldFightState({
    encounter,
    activeFighter: captain,
    enemiesDb: db.enemies,
    centerPos: { x: 0, y: 1, z: 0 },
    getGroundHeight: () => 1,
  });

  const target = fight.enemies[0];
  const beforeHp = target.hp;

  // 1. Execute weapon strike with deterministic high roll (crit) -> must roll d20 + deal damage + set cooldown
  const atk1 = resolveOpenWorldPlayerAction({
    fight,
    actor: captain,
    actorPos: { x: 0, y: 1, z: 4 },
    targetEnemyId: target.id,
    weapon,
    rng: () => 0.96,
  });
  assert.equal(atk1.executed, true);
  assert.equal(atk1.hitLanded, true);
  assert.ok((atk1.fight.cooldowns.weapon ?? 0) > 0, 'Weapon attack should start a cooldown');
  assert.ok(atk1.fight.enemies[0].hp < beforeHp, 'Hit roll should reduce enemy HP');
  const lastRoll = atk1.fight.diceFeed[atk1.fight.diceFeed.length - 1];
  assert.equal(lastRoll.d20, 20);
  assert.ok((lastRoll.damage ?? 0) > 0);

  // 2. Immediate repeat attack while on cooldown must be rejected
  const atk2 = resolveOpenWorldPlayerAction({
    fight: atk1.fight,
    actor: captain,
    actorPos: { x: 0, y: 1, z: 4 },
    targetEnemyId: target.id,
    weapon,
    rng: () => 0.96,
  });
  assert.equal(atk2.executed, false, 'Attack while on cooldown must not execute');

  // 3. Trigger Dodge -> consumes 1 charge & activates i-frames that evade enemy strike for 0 damage
  const dodged = triggerOpenWorldDodge(atk1.fight, captain, { x: 0, y: 1, z: 4 });
  assert.equal(dodged.dodged, true);
  assert.equal(dodged.fight.dodgeCharges, dodged.fight.maxDodgeCharges - 1);
  assert.ok(dodged.fight.dodgeIframeTimer > 0);

  const evaded = resolveOpenWorldEnemyAttack({
    fight: dodged.fight,
    enemy: dodged.fight.enemies[0],
    player: captain,
    rng: () => 0.96,
  });
  assert.equal(evaded.perfectDodged, true);
  assert.equal(evaded.damageToPlayer, 0);

  // 4. Ticking timers cools down weapon & recharges dodge charge
  const cooled = tickOpenWorldTimers(evaded.fight, 5.0);
  assert.equal(cooled.cooldowns.weapon ?? 0, 0);
  assert.equal(cooled.dodgeCharges, cooled.maxDodgeCharges);

  // 5. Store Combat Mode Toggle: Open-World vs Turn-Based
  useGameStore.getState().resetNewVoyage();
  assert.equal(useGameStore.getState().combatMode, 'open-world');
  useGameStore.getState().startCombatEncounter('enc-bastion-commander');
  assert.equal(useGameStore.getState().phase, 'playing');
  assert.ok(useGameStore.getState().openWorldFight !== null);

  // Switch to Turn-Based mid-fight seamlessly enters tactical combat phase
  useGameStore.getState().setCombatMode('turn-based');
  assert.equal(useGameStore.getState().combatMode, 'turn-based');
  assert.equal(useGameStore.getState().phase, 'combat');
  assert.ok(useGameStore.getState().combat !== null);
  assert.equal(useGameStore.getState().openWorldFight, null);
});

test('J/K/L/I attack slot mapping, Team Combo scaling, AI ally combat/healing, live companion spawn, instant crew swap & KO auto-handoff', () => {
  const db = createSeedDatabase();
  const rowan = db.crew.find((c) => c.id === 'capt-rowan')!;
  const kaelen = db.crew.find((c) => c.id === 'kaelen-voss')!;
  const sable = db.crew.find((c) => c.id === 'sable-lin')!;
  const encounter = db.encounters.find((e) => e.id === 'enc-windward-skirmish')!;

  // 1. Deterministic J/K/L/I mapping for Rowan and Kaelen
  const rowanSlots = getFighterAttackSlots(rowan, db.powers, db.weapons);
  assert.equal(rowanSlots.jWeapon.id, rowan.weaponId);
  assert.ok(rowanSlots.kPower !== null, 'Rowan should have K Power 1');
  assert.ok(rowanSlots.lPower !== null, 'Rowan should have L Power 2');
  assert.equal(rowanSlots.iCombo.category, 'crew-combo');

  const kaelenSlots = getFighterAttackSlots(kaelen, db.powers, db.weapons);
  assert.equal(kaelenSlots.jWeapon.id, kaelen.weaponId);
  assert.ok(kaelenSlots.kPower !== null, 'Kaelen should have K Power 1');
  assert.equal(kaelenSlots.iCombo.category, 'crew-combo');

  // 2. Team Combo scales damage with standing allies & converges allies into pincer positions
  const fight = createOpenWorldFightState({
    encounter,
    activeFighter: rowan,
    enemiesDb: db.enemies,
    centerPos: { x: 0, y: 1, z: 0 },
    getGroundHeight: () => 1,
  });

  const soloCombo = resolveOpenWorldTeamCombo({
    fight,
    actor: rowan,
    actorPos: { x: 0, y: 1, z: 4 },
    standingAllies: [],
    targetEnemyId: fight.enemies[0].id,
    comboPower: rowanSlots.iCombo,
    rng: () => 0.7,
  });
  const squadCombo = resolveOpenWorldTeamCombo({
    fight,
    actor: rowan,
    actorPos: { x: 0, y: 1, z: 4 },
    standingAllies: [kaelen, sable],
    targetEnemyId: fight.enemies[0].id,
    comboPower: rowanSlots.iCombo,
    rng: () => 0.7,
  });

  assert.equal(soloCombo.executed, true);
  assert.equal(squadCombo.executed, true);
  assert.ok(
    (squadCombo.fight.enemies[0].hp) < (soloCombo.fight.enemies[0].hp),
    'Team Combo with 2 standing allies should deal more damage than solo',
  );
  assert.ok(squadCombo.allyPincerPositions[kaelen.id], 'Standing ally should receive pincer position');
  assert.ok((squadCombo.fight.cooldowns['team-combo'] ?? 0) > 0, 'Team Combo should start cooldown');

  // 3. Autonomous AI ally attacks enemy & support doctor auto-heals wounded captain
  const allyAttack = resolveOpenWorldAllyAction({
    fight,
    ally: kaelen,
    allyPos: { x: 1, y: 1, z: 3 },
    squad: [rowan, kaelen],
    weaponsDb: db.weapons,
    powersDb: db.powers,
    preferredTargetId: fight.enemies[0].id,
    rng: () => 0.9,
  });
  assert.equal(allyAttack.acted, true);
  assert.ok(allyAttack.fight.enemies[0].hp < fight.enemies[0].hp, 'AI ally attack should damage enemy');

  const woundedRowan = { ...rowan, stats: { ...rowan.stats, hp: Math.floor(rowan.stats.maxHp * 0.4) } };
  const allyHeal = resolveOpenWorldAllyAction({
    fight,
    ally: sable,
    allyPos: { x: -1, y: 1, z: 3 },
    squad: [woundedRowan, sable],
    weaponsDb: db.weapons,
    powersDb: db.powers,
    preferredTargetId: null,
  });
  assert.equal(allyHeal.acted, true);
  assert.equal(allyHeal.healedCrewId, rowan.id);
  assert.ok((allyHeal.healAmount ?? 0) > 0);

  // 4. Recruiting spawns 3D companion, instant swap changes active fighter & speed-scaled dodge charges, and KO auto-hands off!
  useGameStore.getState().resetNewVoyage();
  assert.equal(useGameStore.getState().recruitCrewMember('kaelen-voss'), true);
  assert.ok(simWorld.companions['kaelen-voss'], 'Recruiting Kaelen should spawn him in simWorld.companions');

  useGameStore.getState().startIslandGruntFight('windward-cay', 'wc-g1');
  const rowanMaxDodges = useGameStore.getState().openWorldFight!.maxDodgeCharges;
  useGameStore.getState().setActiveCrewMember('kaelen-voss');
  assert.equal(useGameStore.getState().activeCrewId, 'kaelen-voss');
  assert.ok(simWorld.companions['capt-rowan'], 'Previous active fighter Rowan should move into simWorld.companions');
  assert.equal(simWorld.companions['kaelen-voss'], undefined);
  assert.ok(
    useGameStore.getState().openWorldFight!.maxDodgeCharges >= rowanMaxDodges,
    'Faster Kaelen (SPD 15) should have at least as many dodges as Rowan (SPD 14)',
  );

  // Force Kaelen to 1 HP and take a lethal blow -> must auto-handoff to standing Rowan instead of defeat!
  useGameStore.setState((s) => ({
    db: {
      ...s.db,
      crew: s.db.crew.map((c) => (c.id === 'kaelen-voss' ? { ...c, stats: { ...c.stats, hp: 1 } } : c)),
    },
  }));
  const liveFight = useGameStore.getState().openWorldFight!;
  const boss = { ...liveFight.enemies[0], strength: 30, attackDice: '4d8+12' };
  useGameStore.getState().openWorldStepSimulation(
    0.1,
    [boss, ...liveFight.enemies.slice(1)],
    [{ enemyId: boss.id, targetCrewId: 'kaelen-voss' }],
    [],
  );
  // If enemy rolled >= 2 (95% chance), verify auto-handoff kept fight alive!
  const afterKo = useGameStore.getState();
  const kaelenAfter = afterKo.db.crew.find((c) => c.id === 'kaelen-voss')!;
  if (kaelenAfter.stats.hp === 0) {
    assert.equal(afterKo.activeCrewId, 'capt-rowan', 'KO of active fighter should auto-handoff to standing ally');
    assert.ok(afterKo.openWorldFight !== null, 'Team battle should continue while an ally still stands');
  }
});

test('v2 story database passes full polymorphic target & FK validation with 0 broken references', () => {
  const db = createSeedDatabase();
  const res = validateStoryReferences(db);
  assert.equal(res.ok, true, `Expected 0 story validation errors, got: ${res.errors.join('; ')}`);
  assert.equal(res.summary.sagas, 1);
  assert.equal(res.summary.arcs, 3);
  assert.ok(res.summary.phases >= 30);
  assert.ok(res.summary.beats >= 15);
  assert.equal(res.summary.clues, 3);
  assert.equal(res.summary.routes, 4);

  // Backward compatibility: importing a legacy v1 JSON without `story` backfills default campaign
  const legacyPayload = JSON.stringify({ ...db, story: undefined });
  const imported = importGameDatabaseJson(legacyPayload);
  assert.equal(imported.ok, true);
  if (imported.ok) {
    assert.ok(imported.data.story && imported.data.story.arcs.length === 3);
  }
});

test('Arc I Oda walkthrough enforces Crew Split, First-Loss weakness clue, Flashback wound resolution, combat write-back, 3-way resolution & Departure rule', () => {
  const db = createSeedDatabase();
  let story = createInitialStorySaveState(db);
  const inv: Record<string, number> = {};
  let unlocked = ['windward-cay', 'coralhaven-atoll'];
  const cleared: string[] = [];

  // Kaelen starts not_ready before wound & trust/respect
  const beforeRec = computeRecruitmentReadiness('kaelen-voss', db, story);
  assert.equal(beforeRec.readiness, 'not_ready');
  assert.equal(beforeRec.woundResolved, false);

  // Beat 1: Landfall
  const b1 = advanceStoryBeat({
    db, story, beatId: 'beat-wc-land', choiceId: 'ch-wc-land-tavern',
    bounty: 1500000, unlockedIslands: unlocked, clearedEncounters: cleared, inventory: inv,
  });
  assert.equal(b1.ok, true);
  story = b1.story;

  // Beat 2: Learn Moral Wound & Align Dream
  const b2 = advanceStoryBeat({
    db, story, beatId: 'beat-wc-meet-wound', choiceId: 'ch-wc-vow',
    bounty: 1500000, unlockedIslands: unlocked, clearedEncounters: cleared, inventory: inv,
  });
  assert.equal(b2.ok, true);
  story = b2.story;
  assert.equal(story.recruitmentStates['kaelen-voss'].dreamAligned, true);

  // Beat 3: First-Loss Setback via combat defeat write-back unlocks weakness flag!
  const lossRes = handleCombatStoryWriteback({
    db, story, encounterId: 'enc-windward-skirmish', outcome: 'lost',
    bounty: 1500000, unlockedIslands: unlocked, clearedEncounters: cleared, inventory: inv,
  });
  assert.equal(lossRes.ok, true);
  story = lossRes.story;
  assert.equal(story.worldFlags.wc_marrow_weakness_known, true, 'First loss must expose villain weakness');
  assert.equal(story.beatStates['beat-wc-flashback'].status, 'available');

  // Beat 4: Flashback resolves Kaelen's Wound -> recruitment readiness becomes 'ready'!
  const b4 = advanceStoryBeat({
    db, story, beatId: 'beat-wc-flashback', choiceId: 'ch-wc-walk',
    bounty: 1500000, unlockedIslands: unlocked, clearedEncounters: cleared, inventory: inv,
  });
  assert.equal(b4.ok, true);
  story = b4.story;
  const afterRec = computeRecruitmentReadiness('kaelen-voss', db, story);
  assert.equal(afterRec.woundResolved, true);
  assert.equal(afterRec.readiness, 'ready', 'Resolving wound + trust/respect must flip Kaelen readiness to ready');

  // Beat 5: Captain Fight completes automatically via atomic combat victory write-back!
  const winRes = handleCombatStoryWriteback({
    db, story, encounterId: 'enc-windward-skirmish', outcome: 'won',
    bounty: 1500000, unlockedIslands: unlocked, clearedEncounters: ['enc-windward-skirmish'], inventory: inv,
  });
  assert.equal(winRes.ok, true);
  story = winRes.story;
  assert.equal(story.beatStates['beat-wc-captain-fight'].status, 'completed');
  assert.equal(story.beatStates['beat-wc-resolution'].status, 'available');

  // Compare branching Resolution choices: Liberate vs Occupy produce distinct control, bounty, and fear!
  const liberateBranch = advanceStoryBeat({
    db, story, beatId: 'beat-wc-resolution', choiceId: 'ch-wc-liberate',
    bounty: 1500000, unlockedIslands: unlocked, clearedEncounters: ['enc-windward-skirmish'], inventory: inv,
  });
  const occupyBranch = advanceStoryBeat({
    db, story, beatId: 'beat-wc-resolution', choiceId: 'ch-wc-occupy',
    bounty: 1500000, unlockedIslands: unlocked, clearedEncounters: ['enc-windward-skirmish'], inventory: inv,
  });
  assert.equal(liberateBranch.islandControlChanges[0]?.control, 'allied');
  assert.equal(occupyBranch.islandControlChanges[0]?.control, 'pirate-held');
  assert.ok(occupyBranch.bountyDelta > liberateBranch.bountyDelta);
  assert.ok(occupyBranch.story.relationships['kaelen-voss'].fear > liberateBranch.story.relationships['kaelen-voss'].fear);

  // Oda Departure Rule: after Resolution + Feast, arc is 'resolved' (NOT 'departed') until Departure completes
  story = liberateBranch.story;
  assert.equal(story.islandStoryStates['windward-cay'].status, 'resolved');
  const b7 = advanceStoryBeat({
    db, story, beatId: 'beat-wc-feast-react', choiceId: 'ch-wc-toast',
    bounty: 1900000, unlockedIslands: unlocked, clearedEncounters: ['enc-windward-skirmish'], inventory: inv,
  });
  story = b7.story;
  assert.equal(story.islandStoryStates['windward-cay'].status, 'resolved');
  assert.ok(story.discoveredClues.includes('clue-windward-rubbing'));
  assert.equal(evaluateRouteGate('route-windward-saltspire', db, story).canTraverse, false);

  // Beat 8: Departure marks Arc I 'departed', unlocks East Levy Strait & activates Arc II!
  const b8 = advanceStoryBeat({
    db, story, beatId: 'beat-wc-departure', choiceId: 'ch-wc-depart',
    bounty: 1900000, unlockedIslands: unlocked, clearedEncounters: ['enc-windward-skirmish'], inventory: inv,
  });
  story = b8.story;
  unlocked = [...unlocked, ...b8.unlockIslands];
  assert.equal(story.islandStoryStates['windward-cay'].status, 'departed');
  assert.equal(story.activeArcId, 'arc-saltspire-ashes');
  assert.equal(evaluateRouteGate('route-windward-saltspire', db, story).canTraverse, true);
  assert.equal(story.beatStates['beat-ss-land'].status, 'available');
});

test('Poneglyph clue deciphering enforces reader crew role/power and unlocks the gated Bastion Shoal Sea Route', () => {
  const db = createSeedDatabase();
  let story = createInitialStorySaveState(db);

  // Simulate having discovered the Saltspire Tide-Cipher Poneglyph
  story = {
    ...story,
    discoveredClues: ['clue-saltspire-cipher'],
  };

  // Bastion route is gated initially
  assert.equal(evaluateRouteGate('route-saltspire-bastion', db, story).canTraverse, false);

  // Without a Navigator or Horizon Sight recruited, deciphering must fail cleanly
  const failRes = decipherPoneglyphClue({
    clueId: 'clue-saltspire-cipher',
    db,
    story,
    bounty: 2500000,
    unlockedIslands: ['windward-cay', 'saltspire-outpost'],
    clearedEncounters: [],
  });
  assert.equal(failRes.ok, false);
  assert.equal(evaluateRouteGate('route-saltspire-bastion', db, failRes.story).canTraverse, false);

  // Recruit Mira Solis (navigator) -> deciphering succeeds and unlocks Hidden Tide-Cipher Channel!
  const dbWithMira = {
    ...db,
    crew: db.crew.map((c) => (c.id === 'mira-solis' ? { ...c, recruited: true } : c)),
  };
  const passRes = decipherPoneglyphClue({
    clueId: 'clue-saltspire-cipher',
    db: dbWithMira,
    story,
    bounty: 2500000,
    unlockedIslands: ['windward-cay', 'saltspire-outpost'],
    clearedEncounters: [],
  });
  assert.equal(passRes.ok, true);
  assert.equal(passRes.unlockedRouteId, 'route-saltspire-bastion');
  assert.equal(passRes.unlockedIslandId, 'bastion-shoal');
  assert.equal(evaluateRouteGate('route-saltspire-bastion', dbWithMira, passRes.story).canTraverse, true);
});

test('Rival crew rivalry memory persists wins/losses and store completes campaign beats end-to-end', () => {
  const db = createSeedDatabase();
  const story = createInitialStorySaveState(db);
  const initialScore = story.rivalryStates['rival-crimson-wake'].rivalryScore;

  const afterWin = handleCombatStoryWriteback({
    db,
    story,
    encounterId: 'enc-cinderwake-raiders',
    outcome: 'won',
    bounty: 2000000,
    unlockedIslands: ['windward-cay', 'cinderwake-reef'],
    clearedEncounters: ['enc-cinderwake-raiders'],
    inventory: {},
  });
  assert.equal(afterWin.story.rivalryStates['rival-crimson-wake'].wins, 1);
  assert.ok(afterWin.story.rivalryStates['rival-crimson-wake'].rivalryScore > initialScore);

  // Store integration check
  useGameStore.getState().resetNewVoyage();
  const ok = useGameStore.getState().completeStoryBeat('beat-wc-land', 'ch-wc-land-tavern');
  assert.equal(ok, true);
  assert.equal(useGameStore.getState().story.beatStates['beat-wc-land'].status, 'completed');
  assert.equal(useGameStore.getState().story.beatStates['beat-wc-meet-wound'].status, 'available');
});

test('v3 Combat Feel Presets scale dodge charges, recharge times, and ability cooldowns across balanced/anime_brawl/heavy_tactical', () => {
  const balanced = computeDodgeProfile(14, 'balanced');
  const anime = computeDodgeProfile(14, 'anime_brawl');
  const tactical = computeDodgeProfile(14, 'heavy_tactical');

  assert.ok(anime.maxCharges > balanced.maxCharges, 'Anime brawl preset should grant extra dodge charges');
  assert.ok(anime.cooldownSeconds < balanced.cooldownSeconds, 'Anime brawl preset should reduce dodge recharge time');
  assert.ok(tactical.cooldownSeconds > balanced.cooldownSeconds, 'Heavy tactical preset should lengthen dodge cooldown');
  assert.ok(tactical.maxCharges <= balanced.maxCharges, 'Heavy tactical preset should tighten dodge economy');

  const db = createSeedDatabase();
  const power = db.powers.find((p) => p.category === 'fruit')!;
  const cdBal = getAbilityCooldownDuration(power, undefined, 'balanced');
  const cdAnime = getAbilityCooldownDuration(power, undefined, 'anime_brawl');
  const cdTact = getAbilityCooldownDuration(power, undefined, 'heavy_tactical');
  assert.ok(cdAnime < cdBal && cdBal < cdTact, 'Ability cooldowns must scale Anime < Balanced < Tactical');
});

test('v3 Boss archetypes stage multi-phase fights and accurately evaluate ring, cone, and wave telegraph hit zones', () => {
  const db = createSeedDatabase();
  const captain = db.crew[0];

  const ringFight = createBossTestFightState({
    archetypeId: 'vane_titan',
    telegraphStyle: 'ring',
    feelPreset: 'balanced',
    activeFighter: captain,
    islandId: 'windward-cay',
    centerPos: { x: 0, y: 1, z: 0 },
    facingYaw: 0,
    getGroundHeight: () => 1,
  });
  const boss = ringFight.enemies[0];
  assert.equal(boss.isBoss, true);
  assert.equal(boss.bossArchetype, 'vane_titan');
  assert.equal(boss.bossPhase, 1);

  // Ring: inside radius hits, outside misses
  assert.equal(isPositionInsideBossTelegraph(boss, { x: boss.x + 2, z: boss.z }), true);
  assert.equal(isPositionInsideBossTelegraph(boss, { x: boss.x + 12, z: boss.z }), false);

  // Cone facing +Z (angle 0): in front hits, directly behind misses
  const coneBoss = {
    ...boss,
    telegraphStyle: 'cone' as const,
    telegraphOriginX: 0,
    telegraphOriginZ: 0,
    telegraphAngle: 0,
    telegraphRadius: 6,
  };
  assert.equal(isPositionInsideBossTelegraph(coneBoss, { x: 0, z: 4 }), true, 'Target directly inside cone front should hit');
  assert.equal(isPositionInsideBossTelegraph(coneBoss, { x: 0, z: -4 }), false, 'Target behind cone should be safe');

  // Wave + Phase 2 expansion: slightly beyond Phase 1 radius is safe in P1, hits in P2
  const waveBossP1 = {
    ...boss,
    bossPhase: 1 as const,
    telegraphStyle: 'wave' as const,
    telegraphOriginX: 0,
    telegraphOriginZ: 0,
    telegraphRadius: 5,
  };
  const waveBossP2 = { ...waveBossP1, bossPhase: 2 as const };
  assert.equal(isPositionInsideBossTelegraph(waveBossP1, { x: 5.5, z: 0 }), false);
  assert.equal(isPositionInsideBossTelegraph(waveBossP2, { x: 5.5, z: 0 }), true);
});

test('v3 Saga II preview islands, 3D story anchors, Poneglyph placements, Sea-Gate barriers, and compass waypoints resolve deterministically', () => {
  const db = createSeedDatabase();
  const story = createInitialStorySaveState(db);

  // Saga II Preview biomes generate 3 distinct themed 6th islands
  const volcanic = createSaga2PreviewIsland('volcanic_spire');
  const glacial = createSaga2PreviewIsland('glacial_atoll');
  const abyssal = createSaga2PreviewIsland('abyssal_reef');
  assert.equal(volcanic.id, SAGA2_PREVIEW_ISLAND_ID);
  assert.notEqual(volcanic.name, glacial.name);
  assert.notEqual(glacial.palette.accent, abyssal.palette.accent);

  // Cardinal bearings in Three.js world space (-Z = North, +X = East, +Z = South, -X = West)
  assert.equal(getCardinalDirection(0, -10), 'N');
  assert.equal(getCardinalDirection(10, 0), 'E');
  assert.equal(getCardinalDirection(0, 10), 'S');
  assert.equal(getCardinalDirection(-10, 0), 'W');

  // Active story beat anchor & compass waypoint
  const firstBeat = db.story!.beats[0];
  const anchor = getBeatWorldAnchor(db, firstBeat);
  assert.ok(anchor !== null);
  assert.equal(anchor!.islandId, firstBeat.locationIslandId);

  const waypoint = computeActiveStoryWaypoint(db, story, { x: 0, z: 0 });
  assert.ok(waypoint !== null);
  assert.equal(waypoint!.beatId, 'beat-wc-land');
  assert.ok(waypoint!.distanceMeters >= 0);

  // Poneglyph placements & locked Sea-Gate barriers
  const poneglyphs = getPoneglyphWorldPlacements(db, story);
  assert.equal(poneglyphs.length, db.story!.poneglyphClues.length);
  const barriers = getSeaGateWorldBarriers(db, story);
  assert.ok(barriers.length >= 2, 'Should place physical Iron Sea-Gate barriers on gated straits');
  assert.ok(barriers.some((b) => !b.unlocked), 'Initial voyage should have locked sea-gate barriers');

  // Island feast state is false before resolution and true once resolved
  assert.equal(isIslandFeastActive(db, story, 'windward-cay'), false);
  const resolvedStory = {
    ...story,
    islandStoryStates: {
      ...story.islandStoryStates,
      'windward-cay': { ...story.islandStoryStates['windward-cay'], status: 'resolved' as const },
    },
  };
  assert.equal(isIslandFeastActive(db, resolvedStory, 'windward-cay'), true);
});

test('Escape the Island triggers on non-allied departure, Navy in sight, or post-boss pursuit, and skips allied clear harbors', () => {
  const db = createSeedDatabase();
  const neutralIsland = db.islands.find((i) => i.id === 'windward-cay')!; // neutral
  const alliedIsland = db.islands.find((i) => i.id === 'coralhaven-atoll')!; // allied

  const neutralDepart = evaluateEscapeTrigger({
    island: neutralIsland,
    playerPos: { x: 0, z: 0 },
    patrolPos: { x: 240, z: 240 },
    patrolChasing: false,
  });
  assert.equal(neutralDepart.shouldTrigger, true);
  assert.equal(neutralDepart.reason, 'non-allied-departure');

  const alliedClear = evaluateEscapeTrigger({
    island: alliedIsland,
    playerPos: { x: 0, z: 0 },
    patrolPos: { x: 240, z: 240 },
    patrolChasing: false,
  });
  assert.equal(alliedClear.shouldTrigger, false);
  assert.equal(alliedClear.reason, null);

  const alliedNavyNear = evaluateEscapeTrigger({
    island: alliedIsland,
    playerPos: { x: 0, z: 0 },
    patrolPos: { x: 40, z: 0 },
    patrolChasing: false,
  });
  assert.equal(alliedNavyNear.shouldTrigger, true);
  assert.equal(alliedNavyNear.reason, 'navy-in-sight');

  const postBoss = evaluateEscapeTrigger({
    island: neutralIsland,
    playerPos: { x: 0, z: 0 },
    patrolPos: { x: 240, z: 240 },
    patrolChasing: false,
    afterBossVictory: true,
  });
  assert.equal(postBoss.shouldTrigger, true);
  assert.equal(postBoss.reason, 'post-boss-pursuit');
});

test('Escape the Island handles d20 rolls, Marine intercept pass/fail Arena, 3 Wrong Paths -> Vice Admiral ambush, Crew Splitting, and timeout', () => {
  const db = createSeedDatabase();
  const island = db.islands.find((i) => i.id === 'saltspire-outpost')!;
  const recruited = db.crew.filter((c) => c.recruited);

  // 1. Marine intercept success buys time; failure triggers Marine Squad 3D Arena
  let st = createEscapeState({
    island,
    recruitedCrew: recruited,
    triggerReason: 'post-boss-pursuit',
    triggerHeadline: 'Test Buster Call',
  });
  assert.equal(st.squads.length, 1);
  assert.ok(st.units.length >= 3, 'Volunteer deckhands should fill crew so splitting is always possible');

  const marineChoice = st.currentChoices.find((c) => c.kind === 'marine_intercept')!;
  const timeBefore = st.timeRemainingSeconds;
  const passedMarine = resolveEscapeAction({ state: st, choiceId: marineChoice.id, rng: () => 0.96 });
  assert.equal(passedMarine.lastRoll?.outcome, 'crit_success');
  assert.ok(passedMarine.timeRemainingSeconds > timeBefore, 'Successful Marine intercept should add net escape time');
  assert.equal(passedMarine.pendingArena, null);

  const failedMarine = resolveEscapeAction({ state: st, choiceId: marineChoice.id, rng: () => 0.01 });
  assert.equal(failedMarine.lastRoll?.outcome, 'fail_ambush');
  assert.equal(failedMarine.pendingArena?.kind, 'marine_squad');
  assert.equal(failedMarine.pendingArena?.encounterId, 'enc-escape-marine-squad');

  // Entering Arena deducts entry delay; winning advances progress and deducts round time
  const inArena = enterEscapeArenaBattle(failedMarine);
  assert.equal(inArena.pendingArena, null);
  assert.equal(inArena.activeArena?.kind, 'marine_squad');
  const afterArenaWin = applyEscapeArenaOutcome({ state: inArena, result: 'victory', combatRounds: 2 });
  assert.equal(afterArenaWin.activeArena, null);
  assert.equal(afterArenaWin.arenasFought, 1);
  assert.ok(afterArenaWin.squads[0].progress > failedMarine.squads[0].progress);
  assert.ok(afterArenaWin.timeRemainingSeconds < inArena.timeRemainingSeconds);

  // 2. Taking 3 Wrong Paths triggers Vice Admiral Garrick Mini-Boss Ambush
  let wrongState = createEscapeState({
    island,
    recruitedCrew: recruited,
    triggerReason: 'non-allied-departure',
    triggerHeadline: 'Wrong path escalation test',
  });
  for (let i = 0; i < WRONG_PATHS_VICE_ADMIRAL_THRESHOLD; i++) {
    const dash = wrongState.currentChoices.find((c) => c.kind === 'route_dash')!;
    wrongState = resolveEscapeAction({ state: wrongState, choiceId: dash.id, rng: () => 0.01 });
  }
  assert.equal(wrongState.wrongPaths, WRONG_PATHS_VICE_ADMIRAL_THRESHOLD);
  assert.equal(wrongState.viceAdmiralTriggered, true);
  assert.equal(wrongState.pendingArena?.kind, 'vice_admiral');
  assert.equal(wrongState.pendingArena?.encounterId, 'enc-escape-vice-admiral');

  // Breakout from Vice Admiral Arena deducts heavy breakout penalty but returns to escape loop
  const inBossArena = enterEscapeArenaBattle(wrongState);
  const afterBreakout = applyEscapeArenaOutcome({ state: inBossArena, result: 'breakout', combatRounds: 1 });
  assert.equal(afterBreakout.activeArena, null);
  assert.ok(afterBreakout.timeRemainingSeconds < inBossArena.timeRemainingSeconds);

  // 3. Manual Crew Split creates 2 squads on separate chart tracks, alternates turns, and supports Regroup
  let splitSt = splitEscapeCrew(st, [st.units[st.units.length - 1].id]);
  assert.equal(splitSt.isSplit, true);
  assert.equal(splitSt.squads.length, 2);
  assert.equal(splitSt.activeSquadIndex, 1, 'Newly branched Squad B acts first');

  // Advance Squad B by 1 turn -> rotates to Squad A
  const sqBChoice = splitSt.currentChoices[0];
  splitSt = resolveEscapeAction({ state: splitSt, choiceId: sqBChoice.id, rng: () => 0.9 });
  assert.equal(splitSt.activeSquadIndex, 0, 'Turn should alternate to Squad A after Squad B acts');
  assert.ok(splitSt.squads[1].chartPoints.length > splitSt.squads[0].chartPoints.length);

  // When gap > 20%, regroup is blocked; when Squad A catches up, regroup reunites them
  if (Math.abs(splitSt.squads[0].progress - splitSt.squads[1].progress) > 20) {
    assert.equal(regroupEscapeCrew(splitSt).isSplit, true);
  }
  const sqAChoice = splitSt.currentChoices[0];
  splitSt = resolveEscapeAction({ state: splitSt, choiceId: sqAChoice.id, rng: () => 0.9 });
  const reunited = regroupEscapeCrew(splitSt);
  assert.equal(reunited.isSplit, false);
  assert.equal(reunited.squads.length, 1);

  // 4. Clock reaching 0 triggers captured outcome
  const timedOut = tickEscapeClock(st, st.timeRemainingSeconds + 5);
  assert.equal(timedOut.timeRemainingSeconds, 0);
  assert.equal(timedOut.outcome?.status, 'captured');
});

test('Escape Mode store lifecycle: departing non-allied island enters Escape, launches Tactical Arena, breaks out, and returns to sailing', () => {
  const store = useGameStore.getState();
  store.resetNewVoyage();

  // Start on Windward Cay (neutral) on foot -> clicking Board/Escape Ship triggers Escape Mode
  assert.equal(useGameStore.getState().isSailing, false);
  useGameStore.getState().boardOrDisembarkShip();
  assert.equal(useGameStore.getState().phase, 'escape');
  assert.ok(useGameStore.getState().escapeState !== null);
  const forkMarkers = placeEscapeForkMarkers(
    { x: 0, y: 1, z: 0 },
    { x: 0, z: -20 },
    useGameStore.getState().escapeState!.currentChoices,
  );
  assert.deepEqual(
    forkMarkers.map((m) => m.id),
    useGameStore.getState().escapeState!.currentChoices.map((c) => c.id),
  );

  // Manual Crew Split via store action
  const units = useGameStore.getState().escapeState!.units;
  useGameStore.getState().splitEscapeCrewAction([units[units.length - 1].id]);
  assert.equal(useGameStore.getState().escapeState!.isSplit, true);
  assert.equal(useGameStore.getState().escapeState!.squads.length, 2);

  // Simulate a pending Marine Arena ambush, launch 3D Tactical Arena, then Break Out back to Escape Mode
  const esc = useGameStore.getState().escapeState!;
  const marineOpt = esc.currentChoices.find((c) => c.kind === 'marine_intercept')!;
  const forcedAmbush = resolveEscapeAction({ state: esc, choiceId: marineOpt.id, rng: () => 0.01 });
  useGameStore.setState({ escapeState: forcedAmbush });

  useGameStore.getState().launchEscapeArenaBattle();
  assert.equal(useGameStore.getState().phase, 'escape');
  assert.ok(useGameStore.getState().openWorldFight !== null);
  assert.ok(useGameStore.getState().escapeState?.activeArena !== null);

  useGameStore.getState().setCombatMode('turn-based');
  assert.equal(useGameStore.getState().phase, 'combat');
  assert.ok(useGameStore.getState().combat !== null);
  useGameStore.getState().setCombatMode('open-world');
  assert.equal(useGameStore.getState().phase, 'escape');
  assert.ok(useGameStore.getState().openWorldFight !== null);

  useGameStore.getState().breakoutFromEscapeArena();
  assert.equal(useGameStore.getState().phase, 'escape');
  assert.equal(useGameStore.getState().combat, null);
  assert.equal(useGameStore.getState().openWorldFight, null);
  assert.equal(useGameStore.getState().escapeState?.activeArena, null);

  // Complete escape with escaped outcome -> returns to 'playing' aboard ship
  const doneState = useGameStore.getState().escapeState!;
  useGameStore.setState({
    escapeState: {
      ...doneState,
      outcome: {
        status: 'escaped',
        rank: 'A',
        timeRemainingSeconds: 95,
        turnsTaken: 5,
        wrongPaths: 0,
        arenasFought: 1,
        viceAdmiralFought: false,
        bountyReward: 700000,
        goldReward: 250,
        headline: 'Escaped test!',
      },
    },
  });
  const bountyBefore = useGameStore.getState().bounty;
  useGameStore.getState().finishEscapeSequence();
  assert.equal(useGameStore.getState().phase, 'playing');
  assert.equal(useGameStore.getState().isSailing, true);
  assert.equal(useGameStore.getState().escapeState, null);
  assert.equal(useGameStore.getState().bounty, bountyBefore + 700000);
});

test('Crew branch logic supports multi-member splits, Scout Beacon (-2 DC), Decoy wrong-path clear, Ship Covering Fire, and chart trajectory projections', () => {
  const db = createSeedDatabase();
  const island = db.islands.find((i) => i.id === 'saltspire-outpost')!;
  const recruited = db.crew.filter((c) => c.recruited);

  let st = createEscapeState({
    island,
    recruitedCrew: recruited,
    triggerReason: 'post-boss-pursuit',
    triggerHeadline: 'Branch Synergy Test',
  });

  // 1. Chart projection computes pass/fail progress, remaining time, and pass %
  const dashProj = projectChoiceOnChart(st, st.currentChoices[0].id);
  assert.ok(dashProj !== null);
  assert.ok(dashProj!.passProgress > dashProj!.failProgress);
  assert.ok(dashProj!.passChancePct >= 5 && dashProj!.passChancePct <= 95);
  assert.ok(dashProj!.passTimeRemainingSeconds > dashProj!.failTimeRemainingSeconds);

  // 2. Multi-member branch split with Scout Ahead role grants Navigator affinity (+2) & drops Scout Beacon (-2 DC for Squad A!)
  const branchMemberIds = [st.units[1].id, st.units[2].id];
  const affinity = evaluateBranchAffinity(st.units, branchMemberIds, 'flank_scout');
  assert.equal(affinity.hasRoleAffinity, true);
  assert.equal(affinity.specialistBonus, 2);

  st = splitEscapeCrew(st, branchMemberIds, 'flank_scout');
  assert.equal(st.squads[0].memberIds.length, 1);
  assert.equal(st.squads[1].memberIds.length, 2);
  assert.equal(st.squads[1].branchRole, 'flank_scout');

  const scoutChoice = st.currentChoices.find((c) => c.kind === 'scout_beacon')!;
  assert.ok(scoutChoice, 'Scout branch squad must receive Signal Secret Roof Shortcut choice');
  st = resolveEscapeAction({ state: st, choiceId: scoutChoice.id, rng: () => 0.85 });
  assert.equal(st.scoutBeaconForSquadId, 'vanguard', 'Passing Scout Beacon must target Squad A');
  assert.equal(st.scoutBeaconBonusDc, 2);
  // Squad A's next choice DC should reflect the -2 Beacon discount!
  const squadADash = st.currentChoices[0];
  assert.equal(squadADash.dc, Math.max(6, (squadADash.baseDc ?? squadADash.dc) - 2));

  // Verify every plotted chart point records remaining time cleanly
  const latestFlankPt = st.squads[1].chartPoints[st.squads[1].chartPoints.length - 1];
  assert.equal(latestFlankPt.marker, 'scout_beacon');
  assert.ok(latestFlankPt.timeRemainingSeconds > 0);
  assert.ok(latestFlankPt.timeRemainingPct > 0 && latestFlankPt.timeRemainingPct <= 100);

  // 3. Pivot Squad B to Decoy Diversion mid-escape -> clears 1 Wrong Path & buys clock time
  st = { ...st, wrongPaths: 2 };
  // Squad A acts (consumes beacon), rotating turn back to Squad B
  st = resolveEscapeAction({ state: st, choiceId: st.currentChoices[0].id, rng: () => 0.85 });
  assert.equal(st.scoutBeaconForSquadId, null, 'Scout Beacon should be consumed after Squad A acts');

  st = setEscapeBranchRole(st, 'decoy_diversion');
  assert.equal(st.squads[1].branchRole, 'decoy_diversion');
  const decoyOpt = st.currentChoices.find((c) => c.kind === 'decoy_diversion')!;
  assert.ok(decoyOpt, 'Decoy branch squad must receive Draw Navy Decoy Diversion choice');
  const wrongBeforeDecoy = st.wrongPaths;
  st = resolveEscapeAction({ state: st, choiceId: decoyOpt.id, rng: () => 0.9 });
  assert.equal(st.wrongPaths, wrongBeforeDecoy - 1, 'Successful Decoy Diversion must clear 1 Wrong Path');

  // 4. Ship Covering Fire: push Squad A to 100% while Squad B is still running -> +2 roll bonus for Squad B!
  st = {
    ...st,
    activeSquadIndex: 0,
    squads: [
      { ...st.squads[0], progress: 90, escaped: false },
      { ...st.squads[1], progress: 45, escaped: false },
    ],
  };
  st = resolveEscapeAction({ state: st, choiceId: st.currentChoices[0].id, rng: () => 0.9 });
  assert.equal(st.squads[0].escaped, true);
  assert.equal(st.shipCoveringFireActive, true, 'Squad A reaching Ship first must activate Ship Covering Fire');
  assert.ok((st.currentChoices[0].specialistBonus ?? 0) >= 2, 'Remaining squad must receive +2 Covering Fire bonus');
});

test('v5 Enlarged seasonal & split-season islands have non-overlapping radii, dual-season terrain zones, and named districts', () => {
  const db = createSeedDatabase();
  const validation = validateStoryReferences(db);
  assert.equal(validation.ok, true, `Story references must remain valid: ${validation.errors.join(', ')}`);

  for (const isl of db.islands) {
    assert.ok(isl.radius >= 54, `${isl.name} should be enlarged to radius >= 54 (got ${isl.radius})`);
    assert.ok((isl.zones?.length ?? 0) >= 4, `${isl.name} should define at least 4 named districts`);
    assert.ok(isl.seasonProfile, `${isl.name} should define a seasonProfile`);
  }

  for (let i = 0; i < db.islands.length; i++) {
    for (let j = i + 1; j < db.islands.length; j++) {
      const a = db.islands[i];
      const b = db.islands[j];
      const dist = Math.hypot(
        a.travelPosition.x - b.travelPosition.x,
        a.travelPosition.z - b.travelPosition.z,
      );
      assert.ok(
        dist > a.radius + b.radius + 25,
        `${a.name} and ${b.name} must keep clear ocean channel spacing (dist=${dist.toFixed(1)})`,
      );
    }
  }

  const windward = db.islands.find((i) => i.id === 'windward-cay')!;
  assert.equal(windward.seasonProfile?.mode, 'split');
  // Windward splits South (Spring, Z > 0) vs North (Autumn, Z < 0)
  assert.equal(getIslandSeasonAt(windward, 0, 32), 'spring');
  assert.equal(getIslandSeasonAt(windward, 0, -32), 'autumn');
  const props = generateIslandPropPlacements(windward);
  assert.ok(props.seamMarkers.length >= 4, 'Split-season islands should generate visible seam landmarks');

  const saltspire = db.islands.find((i) => i.id === 'saltspire-outpost')!;
  assert.equal(saltspire.seasonProfile?.mode, 'split');
  // Saltspire splits West (Winter, X < 0) vs East (Summer, X > 0)
  assert.equal(getIslandSeasonAt(saltspire, -32, 0), 'winter');
  assert.equal(getIslandSeasonAt(saltspire, 32, 0), 'summer');

  for (const z of windward.zones ?? []) {
    const resolved = getIslandZoneAt(
      windward,
      windward.travelPosition.x + z.offsetX,
      windward.travelPosition.z + z.offsetZ,
    );
    assert.equal(resolved?.id, z.id, `Zone lookup should resolve ${z.name}`);
  }
});

test('v5 Crew autonomy: unresolved backstory & gold temptation drive thief break-off that jeopardizes stealth cover', () => {
  const db = createSeedDatabase();
  const story = createInitialStorySaveState(db);
  const windward = db.islands.find((i) => i.id === 'windward-cay')!;
  const goldDistrict = windward.zones!.find((z) => z.temptationTags.includes('gold'))!;
  const flint = { ...db.crew.find((c) => c.id === 'flint-hawk')!, recruited: true };
  const initialMap = createInitialCrewAutonomyMap(db, story);

  const unresolvedState = { ...initialMap[flint.id], backstoryResolved: false };
  const resolvedState = { ...initialMap[flint.id], backstoryResolved: true };
  const desireUnresolved = computeBreakoffDesire({
    member: flint,
    autonomy: unresolvedState,
    island: windward,
    currentZone: null,
    loyalty: 85,
  });
  const desireResolved = computeBreakoffDesire({
    member: flint,
    autonomy: resolvedState,
    island: windward,
    currentZone: null,
    loyalty: 85,
  });
  assert.ok(
    desireUnresolved >= desireResolved + 20,
    `Unresolved backstory should raise desire by >=20 (got ${desireUnresolved} vs ${desireResolved})`,
  );
  const desireInGoldDistrict = computeBreakoffDesire({
    member: flint,
    autonomy: resolvedState,
    island: windward,
    currentZone: goldDistrict,
    loyalty: 85,
  });
  assert.ok(
    desireInGoldDistrict > desireResolved,
    `Spotting a gold district should elevate greedy crew break-off desire (${desireInGoldDistrict} vs ${desireResolved})`,
  );

  const saltspire = db.islands.find((i) => i.id === 'saltspire-outpost')!;
  const guardedGoldDistrict = saltspire.zones!.find(
    (z) => z.temptationTags.includes('gold') && z.stealthRisk === 'high',
  )!;
  const check = evaluateAutonomousBreakoff({
    member: flint,
    autonomy: unresolvedState,
    island: saltspire,
    currentZone: guardedGoldDistrict,
    stealthCover: 100,
    roll01: 0.05,
  });
  assert.equal(check.brokeOff, true, 'Greedy/thief crewmate with unresolved backstory should break off on low roll');
  assert.equal(check.nextAutonomy.assignment, 'autonomous-breakoff');
  assert.equal(check.nextAutonomy.stealthPenaltyApplied, true);
  assert.ok(check.stealthDelta <= -20, `Thief break-off in guarded zone should heavily drop stealth cover (got ${check.stealthDelta})`);
});

test('v5 Captain field orders split crew off to district, resolve personal backstory quest, and physically rejoin crew', () => {
  const db = createSeedDatabase();
  const story = createInitialStorySaveState(db);
  const windward = db.islands.find((i) => i.id === 'windward-cay')!;
  const targetZone = windward.zones![2];
  const kaelen = { ...db.crew.find((c) => c.id === 'kaelen-voss')!, recruited: true };
  const crewList = db.crew.map((c) => (c.id === kaelen.id ? kaelen : c));
  const autMap = createInitialCrewAutonomyMap(db, story);

  const orderRes = issueCaptainOrder({
    member: kaelen,
    autonomy: autMap[kaelen.id],
    island: windward,
    orderType: 'personal-quest',
    zoneId: targetZone.id,
  });
  assert.equal(orderRes.nextAutonomy.assignment, 'captain-order');
  assert.equal(orderRes.nextAutonomy.targetZoneId, targetZone.id);
  assert.ok(orderRes.nextAutonomy.targetWorldPos !== null);

  let curMap = { ...autMap, [kaelen.id]: orderRes.nextAutonomy };
  const compAtTarget = {
    [kaelen.id]: {
      x: orderRes.nextAutonomy.targetWorldPos!.x,
      z: orderRes.nextAutonomy.targetWorldPos!.z,
    },
  };
  let completedEvent = false;
  for (let i = 0; i < 12; i++) {
    const step = stepAutonomousCrewMissions({
      crew: crewList,
      autonomyMap: curMap,
      island: windward,
      companionPositions: compAtTarget,
      playerPos: { x: 0, z: 38 },
      dt: 2.0,
      rng: () => 0.85,
    });
    curMap = step.nextMap;
    if (step.events.some((e) => e.kind === 'mission-finished')) {
      completedEvent = true;
      break;
    }
  }
  assert.equal(completedEvent, true, 'Personal quest should resolve once progress hits 100%');
  assert.equal(curMap[kaelen.id].backstoryResolved, true, 'Successful personal quest should resolve crew backstory');
  assert.equal(curMap[kaelen.id].assignment, 'returning', 'Completed crewmate should switch to returning');

  const rejoinStep = stepAutonomousCrewMissions({
    crew: crewList,
    autonomyMap: curMap,
    island: windward,
    companionPositions: { [kaelen.id]: { x: 1.2, z: 38.5 } },
    playerPos: { x: 0, z: 38 },
    dt: 1.0,
    rng: () => 0.5,
  });
  assert.equal(rejoinStep.nextMap[kaelen.id].assignment, 'with-crew');
  assert.ok(rejoinStep.events.some((e) => e.kind === 'rejoined'));

  const aiApplied = applyGeminiAgentUpdate(
    rejoinStep.nextMap[kaelen.id],
    {
      updatedObjective: 'Inspect the Autumn Dockyard manifest',
      personalQuestTitle: 'The Saltspire Ash Ledger',
      personalQuestGoal: 'Recover the torn pages proving the arson was a Navy inside job.',
      breakoffDesireDelta: 18,
      wantsToBreakOff: true,
      preferredOrderType: 'gather-intel',
      preferredZoneId: windward.zones![1].id,
      stealthRiskNote: 'Dock patrols are thin before twilight.',
      inCharacterQuote: 'Those dock ledgers will not wait for sunset.',
    },
    windward,
    100,
  );
  assert.equal(aiApplied.brokeOff, true);
  assert.equal(aiApplied.nextAutonomy.assignment, 'autonomous-breakoff');
  assert.equal(aiApplied.nextAutonomy.targetZoneId, windward.zones![1].id);
  assert.equal(aiApplied.nextAutonomy.personalQuest.title, 'The Saltspire Ash Ledger');
  assert.ok(aiApplied.nextAutonomy.lastAiSyncAt !== null);
});

test('Naval Battle scales enemy fleets across island danger levels (1 -> 2 -> 3 warships) and ship upgrades boost power & grapple range', () => {
  const db = createSeedDatabase();
  const windward = db.islands.find((i) => i.id === 'windward-cay')!;
  const saltspire = db.islands.find((i) => i.id === 'saltspire-outpost')!;
  const bastion = db.islands.find((i) => i.id === 'bastion-shoal')!;
  const baseCrewBonuses = { speedBonus: 1, hullBonus: 10, cannonBonus: 2, healBonus: 10, yieldBonus: 0, moraleBonus: 0 };

  const baseStats = computePlayerNavalStats(
    { hull: 100, maxHull: 100, speed: 15, cannonPower: 14, upgrades: [] },
    baseCrewBonuses,
  );
  const upgradedStats = computePlayerNavalStats(
    {
      hull: 235,
      maxHull: 235,
      speed: 20,
      cannonPower: 38,
      upgrades: ['upg-reinforced-hull', 'upg-seastone-keel', 'upg-bronze-cannons', 'upg-heavy-mortar', 'upg-grappling-ram'],
    },
    baseCrewBonuses,
  );

  assert.ok(upgradedStats.maxHull > baseStats.maxHull + 100);
  assert.ok(upgradedStats.cannonPower > baseStats.cannonPower + 18);
  assert.ok(upgradedStats.grappleRange > baseStats.grappleRange);
  assert.equal(upgradedStats.boardingStrengthBonus, 3);
  assert.ok(upgradedStats.powerRating > baseStats.powerRating * 1.5);

  const fleet1 = createNavalBattleState({
    island: windward,
    bounty: 300_000,
    ship: { hull: 100, maxHull: 100, speed: 15, cannonPower: 14, upgrades: [] },
    crewBonuses: baseCrewBonuses,
    seaOrigin: { x: -120, z: 75 },
  });
  assert.equal(fleet1.enemyShips.length, 1, 'Danger 1 island spawns a 1-ship Navy patrol cutter');

  const fleet2 = createNavalBattleState({
    island: saltspire,
    bounty: 1_200_000,
    ship: { hull: 100, maxHull: 100, speed: 15, cannonPower: 14, upgrades: [] },
    crewBonuses: baseCrewBonuses,
    seaOrigin: { x: -120, z: 75 },
  });
  assert.equal(fleet2.enemyShips.length, 2, 'Danger 2 island spawns a 2-ship Navy squadron');

  const fleet3 = createNavalBattleState({
    island: bastion,
    bounty: 5_000_000,
    ship: { hull: 100, maxHull: 100, speed: 15, cannonPower: 14, upgrades: [] },
    crewBonuses: baseCrewBonuses,
    seaOrigin: { x: -120, z: 75 },
  });
  assert.equal(fleet3.enemyShips.length, 3, 'Danger 4 island spawns a 3-ship Navy Buster Flotilla');
  assert.ok(fleet3.enemyFleetRating > fleet3.playerPowerRating, 'Multi-ship flotilla outguns an un-upgraded Dawnbreaker');
});

test('Naval ship-to-ship broadsides, chain-shot rigging slow, hull repair/brace, and multi-ship boarding capture loop work end-to-end', () => {
  const db = createSeedDatabase();
  const saltspire = db.islands.find((i) => i.id === 'saltspire-outpost')!;
  let naval = createNavalBattleState({
    island: saltspire,
    bounty: 1_500_000,
    ship: { hull: 150, maxHull: 150, speed: 18, cannonPower: 22, upgrades: ['upg-grappling-ram'] },
    crewBonuses: { speedBonus: 2, hullBonus: 20, cannonBonus: 4, healBonus: 12, yieldBonus: 0, moraleBonus: 0 },
    seaOrigin: { x: -120, z: 75 },
    forcedFleetSize: 2,
  });

  const targetId = naval.selectedEnemyShipId!;
  const initialTarget = naval.enemyShips.find((s) => s.id === targetId)!;

  // Chain-shot damages enemy sails and enables extended grappling range
  naval = firePlayerBroadside(naval, 'chain-shot', () => 0.5);
  const afterChain = naval.enemyShips.find((s) => s.id === targetId)!;
  assert.ok(afterChain.sailsHp < initialTarget.sailsHp, 'Chain-shot must shred enemy sails');
  assert.ok(naval.projectiles.length >= 3, 'Firing broadside spawns visual projectiles');

  const boardEligibility = canBoardEnemyShip(naval, targetId);
  assert.equal(boardEligibility.allowed, true, 'Weakened ship within Grappling Ram range is eligible for boarding');

  // Capturing ship 1 of 2 returns to ongoing naval battle with ship 2 selected
  naval = applyBoardingVictoryToNaval(naval, targetId);
  assert.equal(naval.outcome, 'ongoing', '1 ship still remains after capturing the first vessel');
  assert.equal(naval.summary.shipsCaptured, 1);
  assert.ok(naval.summary.goldEarned > 0);
  assert.notEqual(naval.selectedEnemyShipId, targetId);

  // Damage hull slightly, test Brace & Repair
  naval = { ...naval, playerShip: { ...naval.playerShip, hull: naval.playerShip.hull - 40 } };
  const hullBeforeRepair = naval.playerShip.hull;
  naval = usePlayerHullRepair(naval);
  assert.ok(naval.playerShip.hull > hullBeforeRepair);
  assert.ok(naval.playerShip.braceTimer > 0);

  // Step simulation forward
  naval = stepNavalBattleSim(naval, { throttle: 1, turn: 0.4 }, 0.1, () => 0.5);
  assert.ok(naval.elapsedSec > 0);

  // Boarding defeat applies hull penalty without immediately crashing state
  const afterRepel = applyBoardingDefeatToNaval(naval);
  assert.equal(afterRepel.playerShip.hull, Math.max(0, naval.playerShip.hull - 22));

  // Capturing the final ship achieves Naval Victory
  const lastShipId = naval.selectedEnemyShipId!;
  const victoryState = applyBoardingVictoryToNaval(naval, lastShipId);
  assert.equal(victoryState.outcome, 'victory');
  assert.equal(victoryState.summary.shipsCaptured, 2);
});

test('Store launches Ship-to-Ship Naval Battle, transitions into floating 3D Ship-Deck Boarding combat, and captures vessel cleanly', () => {
  useGameStore.getState().resetNewVoyage();
  useGameStore.getState().startNavalBattle({ islandId: 'windward-cay', forcedFleetSize: 1 });

  let st = useGameStore.getState();
  assert.equal(st.phase, 'naval');
  assert.ok(st.navalBattle !== null);
  assert.equal(st.navalBattle!.enemyShips.length, 1);

  // Fire chain-shot so ship is weakened & ready to grapple
  st.fireNavalBroadside('chain-shot');
  st.boardEnemyShip();

  st = useGameStore.getState();
  assert.equal(st.phase, 'playing', 'Boarding transitions into real-time ship-deck combat');
  assert.equal(st.openWorldFight?.arenaKind, 'ship-deck', 'Boarding combat must use floating ship-deck arena, NOT land');
  assert.equal(st.openWorldFight?.arenaCenter?.y, 1.45);
  assert.equal(st.combat, null);

  useGameStore.getState().finishBoardingOpenWorld(true);

  st = useGameStore.getState();
  assert.equal(st.phase, 'naval', 'Winning boarding returns cleanly to Naval Battle');
  assert.equal(st.navalBattle?.outcome, 'victory', 'Capturing the sole enemy ship wins the Naval Battle');
  assert.equal(st.navalBattle?.summary.shipsCaptured, 1);

  // Return to sea
  const goldBefore = st.gold;
  st.finishNavalBattleAndReturn();
  st = useGameStore.getState();
  assert.equal(st.phase, 'playing');
  assert.equal(st.isSailing, true);
  assert.ok(st.gold > goldBefore);
});

test('Gemini Crew Agent greed, loyalty tension, and personal side-quest scores persist onto CrewAutonomyState and trigger greed split-off', () => {
  const db = createSeedDatabase();
  const story = createInitialStorySaveState(db);
  const windward = db.islands.find((i) => i.id === 'windward-cay')!;
  const autMap = createInitialCrewAutonomyMap(db, story);
  const miraAut = autMap['mira-solis'];

  const applied = applyGeminiAgentUpdate(
    miraAut,
    {
      updatedObjective: 'Slip into the Customs Vault for unmarked ledger chests',
      personalQuestTitle: 'Stolen Chart Ledger',
      personalQuestGoal: 'Reclaim the chart ledger and skim the Navy payroll chest.',
      breakoffDesireDelta: 22,
      wantsToBreakOff: true,
      preferredOrderType: 'steal-loot',
      preferredZoneId: windward.zones![1].id,
      stealthRiskNote: 'Vault guards will spot a hasty heist.',
      inCharacterQuote: 'That gold has my family crest on it—cover me!',
      greedScore: 88,
      loyaltyTension: 64,
      personalQuestUrgency: 79,
      splitTriggerCategory: 'greed',
      reasoning: 'High gold temptation in Autumn Customs paired with unresolved backstory triggered a solo heist.',
    },
    windward,
    90,
  );

  assert.equal(applied.brokeOff, true);
  assert.ok(applied.stealthDelta < 0, 'Greed-triggered heist must jeopardize party stealth cover');
  assert.equal(applied.nextAutonomy.lastAiEvaluation?.greedScore, 88);
  assert.equal(applied.nextAutonomy.lastAiEvaluation?.loyaltyTension, 64);
  assert.equal(applied.nextAutonomy.lastAiEvaluation?.personalQuestUrgency, 79);
  assert.equal(applied.nextAutonomy.lastAiEvaluation?.splitTriggerCategory, 'greed');
  assert.ok(applied.nextAutonomy.lastAiEvaluation?.reasoning.includes('gold temptation'));
});

test('Live Crew AI Feed records break-offs, loot heists, filters cleanly, and manages unread badges', () => {
  const heistEntry = createCrewAiFeedEntry({
    crewId: 'kaelen-voss',
    crewName: 'Kaelen Voss',
    category: 'loot-theft',
    source: 'gemini-ai',
    headline: 'Kaelen slipped away for a heist',
    detail: 'Skimmed the Customs Vault lockbox.',
    zoneName: 'Autumn Customs',
    stealthDelta: -18,
    goldDelta: 65,
    timestamp: '10:01 AM',
  });
  const questEntry = createCrewAiFeedEntry({
    crewId: 'mira-solis',
    crewName: 'Mira Solis',
    category: 'personal-quest',
    source: 'autonomy',
    headline: 'Mira broke off on a personal quest',
    detail: 'Pursued the Stolen Chart Ledger lead.',
    zoneName: 'Spring Harbor',
    stealthDelta: -8,
    timestamp: '10:02 AM',
  });
  const scanEntry = createCrewAiFeedEntry({
    crewId: 'mira-solis',
    crewName: 'Mira Solis',
    category: 'ai-scan',
    source: 'gemini-ai',
    headline: 'AI Scan: Mira holds formation',
    detail: 'Loyalty steady for now.',
    timestamp: '10:03 AM',
  });

  const sampleFeed = [scanEntry, questEntry, heistEntry];
  assert.equal(filterCrewAiFeed(sampleFeed, 'all').length, 3);
  assert.equal(filterCrewAiFeed(sampleFeed, 'breakoffs').length, 2);
  assert.equal(filterCrewAiFeed(sampleFeed, 'loot-theft').length, 1);
  assert.equal(filterCrewAiFeed(sampleFeed, 'personal-quest').length, 1);
  assert.equal(filterCrewAiFeed(sampleFeed, 'ai-scan').length, 1);

  // Store-level live feed + unread badge lifecycle
  useGameStore.getState().resetNewVoyage();
  useGameStore.getState().setActivePanel(null);
  useGameStore.getState().pushCrewAiFeedEntry({
    crewId: 'kaelen-voss',
    crewName: 'Kaelen Voss',
    category: 'loot-theft',
    source: 'autonomy',
    headline: 'Kaelen lifted Navy payroll chest',
    detail: 'Stealth cover took a hit during the grab.',
    zoneName: 'Autumn Customs',
    stealthDelta: -14,
    goldDelta: 45,
  });
  useGameStore.getState().pushCrewAiFeedEntry({
    crewId: 'mira-solis',
    crewName: 'Mira Solis',
    category: 'personal-quest',
    source: 'captain',
    headline: 'Mira dispatched on personal lead',
    detail: 'Investigating lighthouse ruins.',
    zoneName: 'Spring Harbor',
  });

  let st = useGameStore.getState();
  assert.equal(st.crewAiFeed.length, 2);
  assert.equal(st.unreadCrewAiCount, 2, 'Unread AI counter increments when crew/log drawer is closed');
  assert.equal(st.crewAiFeed[0].category, 'personal-quest');
  assert.equal(st.crewAiFeed[1].stealthDelta, -14);

  // Opening centralized logbook clears unread badge
  st.setActivePanel('log');
  st = useGameStore.getState();
  assert.equal(st.unreadCrewAiCount, 0, 'Opening logbook clears unread AI counter');
});

test('Centralized pushToast caps floating HUD toasts to 2 while preserving categorized activityLog history', () => {
  useGameStore.getState().resetNewVoyage();
  useGameStore.getState().clearActivityLog();
  const st = useGameStore.getState();
  st.pushToast('First naval broadside hit enemy flagship!', 'teal');
  st.pushToast('Crew AI: Kaelen slipped away for loot', 'gold');
  st.pushToast('Escape pursuit countdown accelerated!', 'crimson');
  st.pushToast('Docked safely at Windward Cay.', 'navy');

  let updated = useGameStore.getState();
  assert.equal(updated.toasts.length, 2, 'Floating HUD toasts must be capped at 2 to prevent screen clutter');
  assert.equal(updated.activityLog.length, 4, 'Centralized activityLog must retain all notifications');
  assert.equal(updated.activityLog[0].category, 'voyage');
  assert.equal(updated.activityLog[1].category, 'escape');
  assert.equal(updated.activityLog[2].category, 'crew-ai');
  assert.equal(updated.activityLog[3].category, 'naval');

  updated.clearActivityLog();
  updated = useGameStore.getState();
  assert.equal(updated.activityLog.length, 0);
});

test('Cannon barrage gates boarding, carries softened enemy HP/initiative/burn onto enemy deck, and clamps quarterdeck elevation', () => {
  const db = createSeedDatabase();
  const windward = db.islands.find((i) => i.id === 'windward-cay')!;
  let naval = createNavalBattleState({
    island: windward,
    bounty: 2_000_000,
    ship: { hull: 130, maxHull: 130, speed: 17, cannonPower: 20, upgrades: ['upg-grappling-ram'] },
    crewBonuses: { speedBonus: 1, hullBonus: 15, cannonBonus: 3, healBonus: 8, yieldBonus: 0, moraleBonus: 0 },
    seaOrigin: { x: -110, z: 70 },
    forcedFleetSize: 2,
  });

  const targetId = naval.selectedEnemyShipId!;
  // Before any cannon barrage, boarding is blocked
  const preBarrage = canBoardEnemyShip(naval, targetId);
  assert.equal(preBarrage.allowed, false, 'Must land a cannon barrage before boarding an intact warship');
  assert.equal(preBarrage.barrageReady, false);

  // Land a broadside + chain-shot barrage
  naval = firePlayerBroadside(naval, 'cannonball', () => 0.5);
  naval = firePlayerBroadside(naval, 'chain-shot', () => 0.5);
  const softenedShip = naval.enemyShips.find((s) => s.id === targetId)!;
  assert.equal(softenedShip.barrageHits, 2);

  const postBarrage = canBoardEnemyShip(naval, targetId);
  assert.equal(postBarrage.barrageReady, true);
  assert.equal(postBarrage.allowed, true);

  const carryover = computeBoardingCarryover(softenedShip, naval.playerShip.boardingStrengthBonus);
  assert.ok(carryover.enemyHpPenaltyPct >= 10, 'Successful cannon barrage softens enemy deck defenders');
  assert.ok(carryover.partyInitiativeBonus >= 2, 'Cannon barrage grants boarding surprise initiative');
  assert.equal(carryover.inflictOpeningBurn, true, '2+ barrage hits ignite opening deck fire');

  // Verify deck bounds & quarterdeck High Ground elevation
  const center = { x: -110, y: 1.45, z: 70 };
  const mainDeck = clampPointToShipDeck(center.x, center.z - 4.2, center);
  assert.equal(mainDeck.y, 1.45);
  assert.equal(mainDeck.zone, 'enemy-main-deck');

  const quarterdeck = clampPointToShipDeck(center.x + 6.2, center.z - 4.4, center);
  assert.equal(quarterdeck.y, 2.45, 'Enemy raised quarterdeck elevates combatants by +1.0m for High Ground +2');
  assert.equal(quarterdeck.zone, 'enemy-quarterdeck');

  const gangplank = clampPointToShipDeck(center.x - 15, center.z + 0.2, center);
  assert.equal(gangplank.zone, 'gangplank');
  assert.ok(Math.abs(gangplank.x - (center.x - 2.8)) <= 1.0, 'Gangplank clamping keeps fighters on wooden planks');
});

test('Ship-Deck Boarding skirmish detonates Powder Keg / Swivel Shot hazards and supports tactical Retreat to Dawnbreaker', () => {
  useGameStore.getState().resetNewVoyage();
  useGameStore.getState().startNavalBattle({ islandId: 'windward-cay', forcedFleetSize: 2 });

  // Land a cannon barrage then board the enemy ship
  useGameStore.getState().fireNavalBroadside('cannonball');
  useGameStore.getState().boardEnemyShip();

  let st = useGameStore.getState();
  assert.equal(st.phase, 'playing');
  assert.equal(st.openWorldFight?.arenaKind, 'ship-deck');
  assert.ok((st.openWorldFight?.boardingMeta?.enemyHpPenaltyPct ?? 0) > 0, 'Store wires cannon barrage HP softening');
  assert.equal(st.openWorldFight?.boardingMeta?.deckHazards.length, 2);

  const enemiesBefore = st.openWorldFight!.enemies;
  assert.ok(enemiesBefore.some((e) => e.hp < e.maxHp), 'Enemy defenders start softened from prior cannon barrage');

  const enemyTotalHpBefore = enemiesBefore.reduce((sum, e) => sum + e.hp, 0);
  useGameStore.getState().combatTriggerDeckHazard('hazard-powder-keg');
  st = useGameStore.getState();
  const enemyTotalHpAfter = st.openWorldFight!.enemies.reduce((sum, e) => sum + e.hp, 0);
  assert.ok(enemyTotalHpAfter < enemyTotalHpBefore, 'Detonating Enemy Powder Keg damages enemy defenders');
  assert.equal(
    st.openWorldFight!.boardingMeta!.deckHazards.find((h) => h.id === 'hazard-powder-keg')?.used,
    true,
  );

  const hullBeforeRetreat = st.navalBattle!.playerShip.hull;
  useGameStore.getState().retreatFromBoarding();
  st = useGameStore.getState();
  assert.equal(st.phase, 'naval');
  assert.equal(st.combat, null);
  assert.equal(st.openWorldFight, null);
  assert.equal(st.navalBattle!.playerShip.hull, Math.max(0, hullBeforeRetreat - 22));
});

test('story talk prompt wins over a closer crewmate, and only within 4 m', () => {
  assert.equal(STORY_TALK_RADIUS, 4);
  const crew: NearbyInteraction = {
    id: 'talk-crew-kaelen-voss',
    kind: 'talk_crew',
    label: 'Talk / Order Kaelen Voss',
    sublabel: 'Captain Parley',
    targetId: 'kaelen-voss',
    islandId: 'windward-cay',
    x: 0,
    y: 1,
    z: 0,
  };
  const story: NearbyInteraction = {
    id: 'story-beat-wc-land',
    kind: 'story_anchor',
    label: 'Harbor Keeper Eldon',
    sublabel: 'Triangle to talk',
    targetId: 'beat-wc-land',
    islandId: 'windward-cay',
    x: 1,
    y: 1,
    z: 1,
  };
  const near = preferStoryTalkPrompt(crew, story, 3.5);
  assert.equal(near?.kind, 'story_anchor');
  assert.equal(near?.label, 'Harbor Keeper Eldon');
  const far = preferStoryTalkPrompt(crew, story, 4.5);
  assert.equal(far?.kind, 'talk_crew');
});

test('Triangle does not open a story scene during a fight', () => {
  useGameStore.getState().resetNewVoyage();
  useGameStore.getState().startIslandGruntFight('windward-cay', 'wc-g1');
  useGameStore.setState({
    nearbyPrompt: {
      id: 'story-beat-wc-land',
      kind: 'story_anchor',
      label: 'Harbor Keeper Eldon',
      sublabel: 'Triangle to talk',
      targetId: 'beat-wc-land',
      islandId: 'windward-cay',
      x: 0,
      y: 1,
      z: 0,
    },
  });
  useGameStore.getState().triggerNearbyInteraction();
  assert.equal(useGameStore.getState().activeStoryBeatModalId, null);
  assert.ok(useGameStore.getState().openWorldFight);
});






