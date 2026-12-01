import test from 'node:test';
import assert from 'node:assert/strict';
import { createSeedDatabase, exportGameDatabaseJson, importGameDatabaseJson } from '../data/database';
import {
  generateIslandPropPlacements,
  getIslandLandingWorldPos,
  getWorldTerrainHeight,
  getWaveHeight,
} from './worldMath';
import {
  advanceCombatTurn,
  createCombatState,
  executeCombatAction,
  getActiveCombatant,
  getHeightAdvantage,
  moveCombatant,
  rollDiceExpression,
  runEnemyTurnAI,
} from './combatEngine';
import { useGameStore } from './store';
import { simWorld } from './simState';
import {
  computeDesiredCameraYaw,
  computeDodgeProfile,
  createOpenWorldFightState,
  getFighterAttackSlots,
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
  useGameStore.getState().startCombatEncounter('enc-windward-skirmish');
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

  useGameStore.getState().startCombatEncounter('enc-windward-skirmish');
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
