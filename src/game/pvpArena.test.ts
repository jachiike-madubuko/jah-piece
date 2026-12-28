import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createSeedDatabase } from '../data/database';
import {
  DEFAULT_PVP_CONFIG,
  PVP_ARENA_STAGES,
  PVP_FORMAT_SIZE,
  PvpFormat,
  buildPvpOpenWorldFight,
  buildPvpTeamRoster,
  buildPvpTurnBasedCombat,
  buildSyntheticEnemyTemplatesFromCrew,
  createPvpEncounterMeta,
  getPvpArenaStage,
  getPvpStageCenter,
  randomizePvpMatchup,
  resizeTeamSelection,
} from './pvpArena';
import {
  executeAoeCombatAction,
  executeCombatAction,
  getActiveCombatant,
  moveCombatant,
  runEnemyTurnAI,
} from './combatEngine';
import {
  PVP_ARENA_HP_MULTIPLIER,
  MAX_ARENA_BLOOD_SPLATTERS,
  appendBloodSplatter,
  computeKnockbackImpulse,
  createBloodSplatter,
  createBuffFromPowerUp,
  evaluateAiPowerUpTarget,
  getFighterWoundState,
} from './arenaMechanics';
import {
  resolveOpenWorldPlayerAction,
  resolveOpenWorldPowerUpPickup,
} from './openWorldCombat';
import {
  convertOpenWorldFightToTurnBased,
  convertTurnBasedToOpenWorldFight,
} from './modeHandoff';
import { useGameStore } from './store';

describe('PvP Battle Arena Pure Engine (1v1 / 2v2 / 3v3 · Open-World & D&D Turn-Based)', () => {
  const db = createSeedDatabase();
  const allCrewIds = db.crew.map((c) => c.id);
  const flatGround = () => 1.2;

  it('resizes team selections cleanly across 1v1, 2v2, and 3v3 formats', () => {
    const t1 = resizeTeamSelection(['capt-rowan'], PVP_FORMAT_SIZE['1v1'], allCrewIds, 0);
    assert.equal(t1.length, 1);
    assert.equal(t1[0], 'capt-rowan');

    const t2 = resizeTeamSelection(t1, PVP_FORMAT_SIZE['2v2'], allCrewIds, 0);
    assert.equal(t2.length, 2);
    assert.equal(t2[0], 'capt-rowan');
    assert.notEqual(t2[0], t2[1]);

    const t3 = resizeTeamSelection(t2, PVP_FORMAT_SIZE['3v3'], allCrewIds, 0);
    assert.equal(t3.length, 3);
    assert.equal(new Set(t3).size, 3);

    const shrunk = resizeTeamSelection(t3, PVP_FORMAT_SIZE['1v1'], allCrewIds, 0);
    assert.deepEqual(shrunk, ['capt-rowan']);
  });

  it('randomizes distinct teams for 1v1, 2v2, and 3v3 matchups', () => {
    let seed = 0.13;
    const rng = () => {
      seed = (seed * 9301 + 49297) % 233280;
      return seed / 233280;
    };
    for (const format of ['1v1', '2v2', '3v3'] as PvpFormat[]) {
      const size = PVP_FORMAT_SIZE[format];
      const { teamACrewIds, teamBCrewIds } = randomizePvpMatchup(format, allCrewIds, rng);
      assert.equal(teamACrewIds.length, size);
      assert.equal(teamBCrewIds.length, size);
      assert.equal(new Set([...teamACrewIds, ...teamBCrewIds]).size, size * 2);
    }
  });

  it('builds mirror/duplicate rosters with unique IDs, full vitals, and Battle Arena HP scaling', () => {
    const baseRowan = db.crew.find((c) => c.id === 'capt-rowan')!;
    const expectedArenaHp = Math.round(baseRowan.stats.maxHp * PVP_ARENA_HP_MULTIPLIER);

    const mirrorA = buildPvpTeamRoster(['capt-rowan', 'capt-rowan'], 'a', db.crew);
    assert.equal(mirrorA.length, 2);
    assert.notEqual(mirrorA[0].id, mirrorA[1].id);
    assert.equal(mirrorA[0].recruited, true);
    assert.equal(mirrorA[1].recruited, true);
    assert.equal(mirrorA[1].name.includes('#2'), true);
    assert.equal(mirrorA[0].stats.maxHp, expectedArenaHp);
    assert.equal(mirrorA[0].stats.hp, mirrorA[0].stats.maxHp);
    // Campaign template remains completely unmodified!
    assert.notEqual(baseRowan.stats.maxHp, expectedArenaHp);

    const mirrorB = buildPvpTeamRoster(['kaelen-voss', 'kaelen-voss'], 'b', db.crew);
    assert.equal(mirrorB.length, 2);
    assert.notEqual(mirrorB[0].id, mirrorB[1].id);
    assert.equal(mirrorB[0].recruited, false);
  });

  it('builds 1v1, 2v2, and 3v3 Open-World PvP fights with zero campaign rewards, Arena Power-Ups, and fighting-style metadata', () => {
    const stage = getPvpArenaStage(PVP_ARENA_STAGES[0].id);
    const center = getPvpStageCenter(stage, db.islands, flatGround);

    for (const format of ['1v1', '2v2', '3v3'] as PvpFormat[]) {
      const size = PVP_FORMAT_SIZE[format];
      const config = {
        ...DEFAULT_PVP_CONFIG,
        format,
        teamACrewIds: allCrewIds.slice(0, size),
        teamBCrewIds: allCrewIds.slice(size, size * 2),
      };
      const teamA = buildPvpTeamRoster(config.teamACrewIds, 'a', db.crew);
      const teamB = buildPvpTeamRoster(config.teamBCrewIds, 'b', db.crew);

      const { fight, teamAPositions } = buildPvpOpenWorldFight({
        config,
        stage,
        center,
        teamA,
        teamB,
        weaponsDb: db.weapons,
        classKitsDb: db.classKits,
        getGroundHeight: flatGround,
      });

      assert.equal(teamAPositions.length, size);
      assert.equal(fight.enemies.length, size);
      assert.equal(fight.isPvpArena, true);
      assert.ok((fight.powerUps?.length ?? 0) >= 3, 'Battle Arena spawns initial Smash Power-Ups');
      for (const rival of fight.enemies) {
        assert.ok(rival.fightingStyle, 'PvP rival must carry its fightingStyle');
        assert.ok(rival.role, 'PvP rival must carry its crew role');
        assert.equal(rival.xpReward, 0);
        assert.equal(rival.goldDrop, 0);
        assert.equal(rival.bountyIncrease, 0);
      }
    }
  });

  it('builds D&D Turn-Based PvP with full fighting-style kits on both teams and supports Local 2P Team B direct & AoE attacks with knockback & blood splatters', () => {
    const stage = getPvpArenaStage('saltspire-plaza');
    const center = getPvpStageCenter(stage, db.islands, flatGround);
    const config = {
      ...DEFAULT_PVP_CONFIG,
      format: '2v2' as const,
      combatMode: 'turn-based' as const,
      opponentControl: 'local-2p' as const,
      teamACrewIds: ['capt-rowan', 'kaelen-voss'],
      teamBCrewIds: ['flint-hawk', 'mira-solis'],
    };
    const teamA = buildPvpTeamRoster(config.teamACrewIds, 'a', db.crew);
    const teamB = buildPvpTeamRoster(config.teamBCrewIds, 'b', db.crew);
    const combat = buildPvpTurnBasedCombat({
      config,
      stage,
      center,
      teamA,
      teamB,
      weaponsDb: db.weapons,
      classKitsDb: db.classKits,
      getGroundHeight: flatGround,
      rng: () => 0.5,
    });

    assert.equal(combat.isPvp, true);
    assert.equal(combat.pvpOpponentControl, 'local-2p');
    assert.equal(combat.combatants.length, 4);
    assert.ok((combat.powerUps?.length ?? 0) >= 3, 'Turn-Based Battle Arena spawns initial Smash Power-Ups');
    for (const c of combat.combatants) {
      assert.ok(c.fightingStyle, `${c.name} should have fightingStyle`);
      assert.ok(c.classKitId, `${c.name} should have classKitId`);
      assert.ok(c.classResource, `${c.name} should have classResource`);
    }

    // Force Team B fighter (Mira Solis — Tempest Navigator with AoE power) to act against Team A!
    const teamBIdx = combat.combatants.findIndex((c) => c.team === 'enemy' && c.role === 'navigator');
    assert.ok(teamBIdx >= 0, 'Team B navigator should exist');
    const teamAUnit = combat.combatants.find((c) => c.team === 'party')!;
    const aoePower = db.powers.find((p) => p.aoeRadius && p.aoeRadius > 0 && combat.combatants[teamBIdx].skills.includes(p.id))
      ?? db.powers.find((p) => p.aoeRadius && p.aoeRadius > 0)!;
    const encounter = createPvpEncounterMeta(config, stage);

    const stateOnB = {
      ...combat,
      turnIndex: teamBIdx,
      selectedTargetId: teamAUnit.id,
    };
    // Direct weapon strike from Team B -> Team A
    const afterDirect = executeCombatAction({
      state: stateOnB,
      encounter,
      targetId: teamAUnit.id,
      weapon: db.weapons.find((w) => w.id === getActiveCombatant(stateOnB).weaponId),
      rng: () => 0.95, // guaranteed hit
    });
    const damagedA = afterDirect.combatants.find((c) => c.id === teamAUnit.id)!;
    assert.ok(damagedA.hp < teamAUnit.hp, 'Team B direct hit should damage Team A fighter');
    assert.equal(afterDirect.bloodSplatters?.length ?? 0, 0, 'Direct hit should not leave persistent floor blood splatters');
    assert.ok((afterDirect.hitPopups?.length ?? 0) >= 1, 'Direct hit should emit a typed floating damage popup');
    assert.ok((afterDirect.hitPopups?.[0]?.amount ?? 0) > 0, 'Direct hit popup should record positive damage');
    const directDisp = Math.hypot(
      damagedA.position.x - teamAUnit.position.x,
      damagedA.position.z - teamAUnit.position.z,
    );
    assert.ok(directDisp > 0.3, 'Direct hit should physically knock back the target');

    // AoE power from Team B -> centered on Team A
    const freshOnB = {
      ...stateOnB,
      combatants: stateOnB.combatants.map((c) => ({ ...c, actionAvailable: true, stamina: 100 })),
    };
    const afterAoe = executeAoeCombatAction({
      state: freshOnB,
      encounter,
      targetPoint: { x: teamAUnit.position.x, z: teamAUnit.position.z },
      power: aoePower,
      rng: () => 0.95,
    });
    const aoeHitA = afterAoe.combatants.find((c) => c.id === teamAUnit.id)!;
    assert.ok(aoeHitA.hp < teamAUnit.hp, 'Team B AoE blast should damage Team A fighter');
    assert.equal(afterAoe.bloodSplatters?.length ?? 0, 0, 'AoE hit should not leave persistent floor blood splatters');
    assert.ok((afterAoe.hitPopups?.length ?? 0) >= 1, 'AoE hit should emit a typed floating damage popup');
  });

  it('computes heavier knockback for burst/AoE/heavy-weapon moves, scales with missing HP, and honors buffs', () => {
    const burstPower = db.powers.find((p) => p.kitSlot === 'burst')!;
    const basicPower = db.powers.find((p) =>
      p.kitSlot === 'basic' &&
      p.category !== 'fruit' &&
      p.category !== 'willpower' &&
      !(p.aoeRadius && p.aoeRadius > 0)
    )!;
    const heavyWeapon = db.weapons.find((w) => w.kind === 'heavy') ?? db.weapons[0];
    const lightWeapon = db.weapons.find((w) => w.kind === 'melee') ?? db.weapons[0];

    const basicKb = computeKnockbackImpulse({
      power: basicPower,
      damage: 14,
      targetHpAfter: 90,
      targetMaxHp: 110,
    });
    const burstKb = computeKnockbackImpulse({
      power: burstPower,
      damage: 26,
      targetHpAfter: 84,
      targetMaxHp: 110,
    });
    const lowHpBurstKb = computeKnockbackImpulse({
      power: burstPower,
      damage: 26,
      targetHpAfter: 12,
      targetMaxHp: 110,
    });
    const heavyWpnKb = computeKnockbackImpulse({
      weapon: heavyWeapon,
      damage: 18,
      targetHpAfter: 80,
      targetMaxHp: 110,
    });
    const lightWpnKb = computeKnockbackImpulse({
      weapon: lightWeapon,
      damage: 18,
      targetHpAfter: 80,
      targetMaxHp: 110,
    });

    assert.equal(burstKb.heavy, true, 'Burst moves must register as heavy knockback');
    assert.ok(burstKb.distance > basicKb.distance * 2, 'Burst knockback should launch much farther than basic');
    assert.ok(lowHpBurstKb.distance > burstKb.distance, 'Low-HP fighters take stronger Smash-style knockback');
    if (heavyWeapon.kind === 'heavy' && lightWeapon.kind === 'melee') {
      assert.ok(heavyWpnKb.distance > lightWpnKb.distance, 'Heavy weapons knock back farther than light melee');
    }

    const smashBuff = createBuffFromPowerUp('smash-core')!;
    const aegisBuff = createBuffFromPowerUp('iron-aegis')!;
    const boostedKb = computeKnockbackImpulse({
      power: basicPower,
      damage: 14,
      targetHpAfter: 90,
      targetMaxHp: 110,
      attackerBuffs: [smashBuff],
    });
    const resistedKb = computeKnockbackImpulse({
      power: burstPower,
      damage: 26,
      targetHpAfter: 84,
      targetMaxHp: 110,
      targetBuffs: [aegisBuff],
    });
    assert.ok(boostedKb.distance > basicKb.distance, 'Smash Core buff amplifies knockback');
    assert.ok(resistedKb.distance < burstKb.distance, 'Iron Aegis buff resists knockback');
  });

  it('tracks progressive fighter wound tiers and scales/caps arena blood splatters cleanly', () => {
    assert.equal(getFighterWoundState(100, 100).tier, 'fresh');
    assert.equal(getFighterWoundState(78, 100).tier, 'scuffed');
    assert.equal(getFighterWoundState(50, 100).tier, 'bloodied');
    assert.equal(getFighterWoundState(18, 100).tier, 'critical');

    const light = createBloodSplatter({
      pos: { x: 0, y: 1, z: 0 },
      damage: 6,
      targetMaxHp: 100,
      rng: () => 0.4,
    });
    const heavy = createBloodSplatter({
      pos: { x: 2, y: 1, z: 2 },
      damage: 32,
      targetMaxHp: 100,
      isHeavyKnockback: true,
      rng: () => 0.4,
    });
    assert.equal(light.intensity, 'light');
    assert.equal(heavy.intensity, 'heavy');
    assert.ok(heavy.radius > light.radius);
    assert.ok(heavy.droplets.length > light.droplets.length);

    let list = [light];
    for (let i = 0; i < MAX_ARENA_BLOOD_SPLATTERS + 15; i++) {
      list = appendBloodSplatter(
        list,
        createBloodSplatter({
          pos: { x: i, y: 1, z: 0 },
          damage: 15,
          targetMaxHp: 100,
          rng: () => 0.5,
        }),
      );
    }
    assert.equal(list.length, MAX_ARENA_BLOOD_SPLATTERS);
  });

  it('resolves Open-World knockback, blood splatters, Smash Power-Up pickups, and Strategic AI targeting', () => {
    const stage = getPvpArenaStage('windward-clearing');
    const center = getPvpStageCenter(stage, db.islands, flatGround);
    const config = {
      ...DEFAULT_PVP_CONFIG,
      format: '1v1' as const,
      teamACrewIds: ['capt-rowan'],
      teamBCrewIds: ['kaelen-voss'],
    };
    const teamA = buildPvpTeamRoster(config.teamACrewIds, 'a', db.crew);
    const teamB = buildPvpTeamRoster(config.teamBCrewIds, 'b', db.crew);
    const built = buildPvpOpenWorldFight({
      config,
      stage,
      center,
      teamA,
      teamB,
      weaponsDb: db.weapons,
      classKitsDb: db.classKits,
      getGroundHeight: flatGround,
    });

    // Place enemy right in melee range and land a heavy burst strike
    const enemy = built.fight.enemies[0];
    const playerPos = { x: enemy.x, y: enemy.y, z: enemy.z + 2.0 };
    const burstPower =
      db.powers.find((p) => p.kitSlot === 'burst' && teamA[0].skills.includes(p.id)) ??
      db.powers.find((p) => p.kitSlot === 'burst')!;
    // Ensure actor has full class resource so burst executes cleanly
    const fightWithResource = {
      ...built.fight,
      classResources: {
        ...built.fight.classResources,
        [teamA[0].id]: {
          ...built.fight.classResources[teamA[0].id],
          value: built.fight.classResources[teamA[0].id]?.max ?? 100,
        },
      },
    };
    const hitRes = resolveOpenWorldPlayerAction({
      fight: fightWithResource,
      actor: { ...teamA[0], stats: { ...teamA[0].stats, stamina: 100 } },
      weapon: db.weapons.find((w) => w.id === teamA[0].weaponId),
      power: burstPower,
      actorPos: playerPos,
      facingYaw: Math.PI,
      aimMode: 'target-lock',
      targetEnemyId: enemy.id,
      skipCharge: true,
      classKitsDb: db.classKits,
      rng: () => 0.95,
    });
    const hitEnemy = hitRes.fight.enemies[0];
    assert.ok(hitEnemy.hp < enemy.hp, 'Open-World hit should damage rival');
    assert.ok(Math.hypot(hitEnemy.kbVx ?? 0, hitEnemy.kbVz ?? 0) > 4, 'Heavy attack imparts Open-World knockback velocity');
    assert.equal(hitRes.fight.bloodSplatters?.length ?? 0, 0, 'Open-World hit does not accumulate floor blood splatters');
    assert.ok((hitRes.fight.hitPopups?.length ?? 0) >= 1, 'Open-World hit emits typed floating damage popup');

    // Collect an Arena Power-Up in Open-World
    const pu = hitRes.fight.powerUps![0];
    const pickupRes = resolveOpenWorldPowerUpPickup({
      fight: hitRes.fight,
      pickupId: pu.id,
      collectorId: teamA[0].id,
      collectorName: teamA[0].name,
      collectorTeam: 'teamA',
      collectorMaxHp: teamA[0].stats.maxHp,
    });
    assert.ok(pickupRes.collected, 'Power-Up should be collected');
    assert.equal(pickupRes.fight.powerUps?.length, hitRes.fight.powerUps!.length - 1);

    // Strategic AI: low-HP fighter prioritizes Sea-Meat Feast over Smash Core even when slightly farther
    const powerUps = [
      {
        id: 'pu-smash',
        kind: 'smash-core' as const,
        name: 'Grand Smash Core',
        shortLabel: 'SMASH CORE',
        color: '#facc15',
        accentColor: '#ffffff',
        x: 4,
        y: 1,
        z: 0,
        radius: 1.45,
        spawnedAt: 1,
      },
      {
        id: 'pu-meat',
        kind: 'sea-meat' as const,
        name: 'Sea-Meat Feast',
        shortLabel: 'FEAST HEAL',
        color: '#ef4444',
        accentColor: '#fde047',
        x: 6,
        y: 1,
        z: 0,
        radius: 1.45,
        spawnedAt: 1,
      },
    ];
    const lowHpPick = evaluateAiPowerUpTarget({
      fighterPos: { x: 0, z: 0 },
      hp: 24,
      maxHp: 120,
      enemyPos: { x: 10, z: 0 },
      powerUps,
    });
    assert.equal(lowHpPick?.pickup.kind, 'sea-meat', 'Wounded AI prioritizes Sea-Meat healing pickup');

    const healthyPick = evaluateAiPowerUpTarget({
      fighterPos: { x: 0, z: 0 },
      hp: 118,
      maxHp: 120,
      enemyPos: { x: 8, z: 0 },
      powerUps,
    });
    assert.equal(healthyPick?.pickup.kind, 'smash-core', 'Healthy AI contests high-value Smash Core');

    // Turn-Based Strategic AI diverts to collect an adjacent power-up on its turn!
    const tbCombat = buildPvpTurnBasedCombat({
      config: { ...config, combatMode: 'turn-based', opponentControl: 'ai' },
      stage,
      center,
      teamA,
      teamB,
      weaponsDb: db.weapons,
      classKitsDb: db.classKits,
      getGroundHeight: flatGround,
      rng: () => 0.5,
    });
    const enemyIdx = tbCombat.combatants.findIndex((c) => c.team === 'enemy');
    const enemyUnit = tbCombat.combatants[enemyIdx];
    const nearbySmash = {
      id: 'tb-pu-smash',
      kind: 'smash-core' as const,
      name: 'Grand Smash Core',
      shortLabel: 'SMASH CORE',
      color: '#facc15',
      accentColor: '#ffffff',
      x: enemyUnit.position.x + 2.5,
      y: enemyUnit.position.y,
      z: enemyUnit.position.z,
      radius: 1.45,
      spawnedAt: 1,
    };
    const tbWithNearbyPu = {
      ...tbCombat,
      turnIndex: enemyIdx,
      powerUps: [nearbySmash],
    };
    const afterAiTurn = runEnemyTurnAI({
      state: tbWithNearbyPu,
      encounter: createPvpEncounterMeta(config, stage),
      getGroundHeight: flatGround,
      rng: () => 0.9,
    });
    const updatedEnemy = afterAiTurn.combatants.find((c) => c.id === enemyUnit.id)!;
    assert.equal(
      (afterAiTurn.powerUps ?? []).some((p) => p.id === nearbySmash.id),
      false,
      'Turn-Based AI strategically moved to claim nearby Smash Core',
    );
    assert.ok(
      (updatedEnemy.activeBuffs ?? []).some((b) => b.kind === 'smash-core'),
      'Turn-Based AI receives the Smash Core buff after claiming it',
    );

    // Player moving over a power-up in Turn-Based mode also collects it automatically
    const partyIdx = tbCombat.combatants.findIndex((c) => c.team === 'party');
    const partyUnit = tbCombat.combatants[partyIdx];
    const tbPartyMove = moveCombatant(
      {
        ...tbCombat,
        turnIndex: partyIdx,
        powerUps: [
          {
            ...nearbySmash,
            id: 'tb-pu-party',
            x: partyUnit.position.x + 2.0,
            z: partyUnit.position.z,
          },
        ],
      },
      partyUnit.position.x + 2.0,
      partyUnit.position.z,
      flatGround,
    );
    assert.equal(tbPartyMove.powerUps?.length ?? 0, 0, 'Player movement collects Smash Power-Up on contact');
  });

  it('preserves Team B fighting styles, blood splatters, and power-ups across mid-match Open-World <-> D&D Turn-Based handoff', () => {
    const stage = getPvpArenaStage('windward-clearing');
    const center = getPvpStageCenter(stage, db.islands, flatGround);
    const config = {
      ...DEFAULT_PVP_CONFIG,
      format: '2v2' as const,
      opponentControl: 'local-2p' as const,
      teamACrewIds: ['capt-rowan', 'sable-lin'],
      teamBCrewIds: ['kaelen-voss', 'tomas-galley'],
    };
    const teamA = buildPvpTeamRoster(config.teamACrewIds, 'a', db.crew);
    const teamB = buildPvpTeamRoster(config.teamBCrewIds, 'b', db.crew);
    const built = buildPvpOpenWorldFight({
      config,
      stage,
      center,
      teamA,
      teamB,
      weaponsDb: db.weapons,
      classKitsDb: db.classKits,
      getGroundHeight: flatGround,
    });
    const encounter = createPvpEncounterMeta(config, stage);

    const toTb = convertOpenWorldFightToTurnBased({
      fight: built.fight,
      encounter,
      party: teamA,
      activeCrewId: teamA[0].id,
      playerPos: built.teamAPositions[0],
      companionPositions: { [teamA[1].id]: built.teamAPositions[1] },
      weaponsDb: db.weapons,
      classKitsDb: db.classKits,
      coverPoints: built.coverPoints,
      isPvp: true,
      pvpOpponentControl: 'local-2p',
    });

    assert.equal(toTb.combat.isPvp, true);
    assert.equal(toTb.combat.pvpOpponentControl, 'local-2p');
    assert.equal(toTb.combat.powerUps?.length, built.fight.powerUps?.length);
    const tbEnemies = toTb.combat.combatants.filter((c) => c.team === 'enemy');
    assert.equal(tbEnemies.length, 2);
    assert.ok(tbEnemies.every((e) => Boolean(e.fightingStyle && e.classKitId && e.classResource)));

    const backToOw = convertTurnBasedToOpenWorldFight({
      combat: toTb.combat,
      party: teamA,
      activeCrewId: teamA[0].id,
      enemiesDb: [...db.enemies, ...buildSyntheticEnemyTemplatesFromCrew(db.crew, db.weapons, db.classKits)],
      classKitsDb: db.classKits,
      feelPreset: 'anime_brawl',
    });

    assert.equal(backToOw.fight.enemies.length, 2);
    assert.equal(backToOw.fight.powerUps?.length, toTb.combat.powerUps?.length);
    assert.ok(backToOw.fight.enemies.every((e) => Boolean(e.fightingStyle)));
  });

  it('keeps campaign state 100% isolated when entering, playing, switching modes, and exiting PvP Battle Arena', () => {
    const store = useGameStore.getState();
    const initialGold = store.gold;
    const initialBounty = store.bounty;
    const initialCleared = [...store.clearedEncounters];
    const initialIsland = store.currentIslandId;
    const initialRecruitedIds = store.db.crew.filter((c) => c.recruited).map((c) => c.id);
    const initialPhase = store.phase;
    const initialRowanMaxHp = store.db.crew.find((c) => c.id === 'capt-rowan')!.stats.maxHp;

    // 1. Open Battle Arena lobby and launch 3v3 Open-World match
    store.openPvpLobby();
    useGameStore.getState().updatePvpConfig({
      format: '3v3',
      combatMode: 'open-world',
      feelPreset: 'anime_brawl',
      stageId: 'cinderwake-ring',
    });
    useGameStore.getState().startPvpMatch();

    const liveOw = useGameStore.getState();
    assert.equal(liveOw.pvpActive, true);
    assert.equal(liveOw.phase, 'playing');
    assert.equal(liveOw.db.crew.filter((c) => c.recruited).length, 3);
    assert.equal(liveOw.openWorldFight?.enemies.length, 3);
    assert.equal(liveOw.combatFeelPreset, 'anime_brawl');
    // Battle Arena boosted HP
    const arenaLead = liveOw.db.crew.find((c) => c.recruited)!;
    assert.ok(arenaLead.stats.maxHp >= Math.round(initialRowanMaxHp * 2), 'Battle Arena fighters have boosted HP');

    // 2. Switch mid-match to D&D Turn-Based
    liveOw.setCombatMode('turn-based');
    const liveTb = useGameStore.getState();
    assert.equal(liveTb.phase, 'combat');
    assert.equal(liveTb.combat?.isPvp, true);
    assert.equal(liveTb.combat?.combatants.length, 6);

    // 3. Exit PvP Arena -> campaign state & campaign HP must be restored verbatim!
    liveTb.exitPvpArena(false);
    const restored = useGameStore.getState();
    assert.equal(restored.pvpActive, false);
    assert.equal(restored.pvpLobbyOpen, false);
    assert.equal(restored.openWorldFight, null);
    assert.equal(restored.combat, null);
    assert.equal(restored.gold, initialGold);
    assert.equal(restored.bounty, initialBounty);
    assert.deepEqual(restored.clearedEncounters, initialCleared);
    assert.equal(restored.currentIslandId, initialIsland);
    assert.equal(restored.db.crew.find((c) => c.id === 'capt-rowan')!.stats.maxHp, initialRowanMaxHp);
    assert.deepEqual(
      restored.db.crew.filter((c) => c.recruited).map((c) => c.id),
      initialRecruitedIds,
    );
    assert.equal(restored.phase, initialPhase);
  });
});
