import test from 'node:test';
import assert from 'node:assert/strict';
import { createSeedDatabase } from '../data/database';
import {
  CrewRole,
  FightingStyleId,
  ROLE_TO_DEFAULT_STYLE,
  resolveFightingStyle,
} from '../data/schema';
import {
  STRIKE_SHAPES,
  WEAPON_REACH,
  filterMeleeTargets,
  filterRangedTargets,
  isInMeleeStrike,
  resolveMeleeProfile,
  resolveMeleeStrikeProfile,
} from './meleeStrike';
import {
  CHARGE_CANCEL_COOLDOWN_SECONDS,
  DETONATION_LOCKOUT_SECONDS,
  PLAYER_PRIMER_PRIORITY_SECONDS,
  cancelOpenWorldCharge,
  createOpenWorldFightState,
  getFighterAttackSlots,
  resolveOpenWorldAllyAction,
  resolveOpenWorldEnemyAttack,
  resolveOpenWorldPlayerAction,
  resolveOpenWorldTeamCombo,
  tickOpenWorldTimers,
} from './openWorldCombat';
import {
  advanceCombatTurn,
  createCombatState,
  executeAoeCombatAction,
  executeCombatAction,
  hasStatus,
} from './combatEngine';
import {
  convertOpenWorldFightToTurnBased,
  convertTurnBasedToOpenWorldFight,
} from './modeHandoff';

const fixedRng = (v = 0.72) => () => v;

test('Schema & fallback: 8 coupled crew kits, unique signatures, helmsman/unknown fallback, legacy powers intact', () => {
  const db = createSeedDatabase();
  assert.ok(db.classKits && db.classKits.length === 8, '8 fighting-style class kits exist');
  assert.equal(db.crew.length, 8, '8 launch crew members preserved');

  const signatureSet = new Set<string>();
  const styleSet = new Set<FightingStyleId>();
  for (const kit of db.classKits!) {
    styleSet.add(kit.id);
    for (const sigId of kit.signaturePowerIds) {
      assert.ok(!signatureSet.has(sigId), `signature power ${sigId} must be unique across styles`);
      signatureSet.add(sigId);
    }
    const kitPowers = [kit.basicPowerId, ...kit.signaturePowerIds, kit.burstPowerId];
    for (const pid of kitPowers) {
      assert.ok(db.powers.some((p) => p.id === pid), `kit power ${pid} exists in powers.json`);
    }
  }
  assert.equal(styleSet.size, 8);

  // Every crew member is coupled 1-to-1 in Cycle 1
  for (const member of db.crew) {
    assert.equal(
      member.fightingStyle,
      ROLE_TO_DEFAULT_STYLE[member.role as Exclude<CrewRole, 'helmsman'>],
      `${member.name} has coupled fightingStyle`,
    );
    // Legacy save fallback (without fightingStyle field) resolves identically
    const withoutStyle = { role: member.role };
    assert.equal(resolveFightingStyle(withoutStyle), member.fightingStyle);
  }

  // Helmsman / unknown role falls back safely to gale-oathblade
  assert.equal(resolveFightingStyle({ role: 'helmsman' }), 'gale-oathblade');
  assert.equal(resolveFightingStyle({ role: 'unknown-role' }), 'gale-oathblade');

  // Legacy powers remain loadable
  assert.ok(db.powers.some((p) => p.id === 'pwr-iron-will'));
  assert.ok(db.powers.some((p) => p.id === 'pwr-broadside-sync'));

  // Story requiredCrewRole gates remain keyed on role (not fightingStyle)
  assert.ok(db.story, 'story database exists');
  const gatedClues = db.story!.poneglyphClues.filter((c) => c.requiredCrewRole);
  assert.ok(gatedClues.length >= 1);
  for (const c of gatedClues) {
    assert.ok(
      ['captain', 'swordsman', 'navigator', 'cook', 'shipwright', 'doctor', 'sniper', 'musician', 'helmsman'].includes(
        c.requiredCrewRole!,
      ),
    );
  }
});

test('Two-axis melee strike geometry matches exact specification table & boundary rules', () => {
  const expected: Array<[keyof typeof WEAPON_REACH, keyof typeof STRIKE_SHAPES, number, number]> = [
    ['hand', 'wide', 1.6, 120],
    ['hand', 'narrow', 1.79, 36],
    ['sword', 'wide', 2.8, 120],
    ['sword', 'narrow', 3.14, 36],
    ['staff', 'wide', 3.6, 120],
    ['staff', 'narrow', 4.03, 36],
    ['spear', 'wide', 4.6, 120],
    ['spear', 'narrow', 5.15, 36],
  ];

  for (const [reachClass, shape, expReach, expArcDeg] of expected) {
    const p = resolveMeleeProfile(reachClass, shape);
    assert.equal(p.reach, expReach, `${reachClass}/${shape} reach`);
    assert.equal(p.arcDeg, expArcDeg, `${reachClass}/${shape} arcDeg`);
  }

  // Boundary & angle tests along +Z facing (yaw = 0 -> sin(0)=0, cos(0)=1)
  const swordWide = resolveMeleeProfile('sword', 'wide'); // 2.80m, 120 deg (+/-60 deg)
  const swordNarrow = resolveMeleeProfile('sword', 'narrow'); // 3.14m, 36 deg (+/-18 deg)

  // Target straight ahead at 3.0m: misses wide (2.80m), hits narrow (3.14m)
  const ahead3m = { x: 0, z: 3.0 };
  assert.equal(isInMeleeStrike({ x: 0, z: 0 }, 0, ahead3m, swordWide), false);
  assert.equal(isInMeleeStrike({ x: 0, z: 0 }, 0, ahead3m, swordNarrow), true);

  // Target 45 deg off-axis at 2.2m: hits wide (+/-60 deg), misses narrow (+/-18 deg)
  const angle45 = { x: Math.sin(Math.PI / 4) * 2.2, z: Math.cos(Math.PI / 4) * 2.2 };
  assert.equal(isInMeleeStrike({ x: 0, z: 0 }, 0, angle45, swordWide), true);
  assert.equal(isInMeleeStrike({ x: 0, z: 0 }, 0, angle45, swordNarrow), false);

  // Overlapping target (dist ~ 0) always hits
  assert.equal(isInMeleeStrike({ x: 5, z: 5 }, 1.2, { x: 5.01, z: 5.01 }, swordNarrow), true);

  // Preview & hit resolution share resolveMeleeStrikeProfile
  const db = createSeedDatabase();
  const spear = db.weapons.find((w) => w.id === 'wpn-rivet-halberd')!;
  const narrowPower = db.powers.find((p) => p.id === 'pwr-halberd-drive')!;
  const kit = db.classKits!.find((k) => k.id === 'keel-bulwark')!;
  const resolved = resolveMeleeStrikeProfile(spear, narrowPower, kit);
  assert.equal(resolved.reachClass, 'spear');
  assert.equal(resolved.strikeShape, 'narrow');
  assert.equal(resolved.reach, 5.15);
  assert.equal(resolved.arcDeg, 36);

  // filterMeleeTargets matches isInMeleeStrike
  const hits = filterMeleeTargets(
    { x: 0, z: 0 },
    0,
    [
      { id: 'in', x: 0, z: 4.9, hp: 20 },
      { id: 'out-dist', x: 0, z: 5.5, hp: 20 },
      { id: 'out-angle', x: 2.5, z: 2.5, hp: 20 },
    ],
    resolved,
  );
  assert.deepEqual(
    hits.map((h) => h.id),
    ['in'],
  );
});

test('Open-world Free Aim vs Target Lock: no auto-pull in Free Aim, corridor beam width, No lock cue, Marksman <3m soft-fail, Weather-Mage <2m interrupt', () => {
  const db = createSeedDatabase();
  const rowan = db.crew.find((c) => c.id === 'capt-rowan')!;
  const flint = db.crew.find((c) => c.id === 'flint-hawk')!;
  const mira = db.crew.find((c) => c.id === 'mira-solis')!;
  const encounter = db.encounters[0];

  // 1. Free Aim melee swings at facing without auto-pulling toward distant enemies
  const fight1 = createOpenWorldFightState({
    encounter,
    activeFighter: rowan,
    squad: [rowan],
    enemiesDb: db.enemies,
    classKitsDb: db.classKits,
    centerPos: { x: 0, y: 1, z: 10 },
    getGroundHeight: () => 1,
  });
  fight1.enemies[0].x = 0;
  fight1.enemies[0].z = 8.0; // outside sword reach (2.80m)

  const freeSwing = resolveOpenWorldPlayerAction({
    fight: fight1,
    actor: rowan,
    actorPos: { x: 0, y: 1, z: 0 },
    facingYaw: 0,
    aimMode: 'free-aim',
    targetEnemyId: null,
    weapon: db.weapons.find((w) => w.id === rowan.weaponId)!,
    powersDb: db.powers,
    classKitsDb: db.classKits,
    rng: fixedRng(0.8),
  });
  assert.equal(freeSwing.executed, true);
  assert.equal(freeSwing.dashToPos, undefined, 'Free Aim basic swing must NOT auto-pull');
  assert.equal(freeSwing.hitLanded, false, 'Distant enemy beyond 2.8m not hit in Free Aim');

  // Target Lock Z-Burst lunge closes toward locked target
  const lockSwing = resolveOpenWorldPlayerAction({
    fight: fight1,
    actor: rowan,
    actorPos: { x: 0, y: 1, z: 0 },
    facingYaw: 0,
    aimMode: 'target-lock',
    targetEnemyId: fight1.enemies[0].id,
    weapon: db.weapons.find((w) => w.id === rowan.weaponId)!,
    powersDb: db.powers,
    classKitsDb: db.classKits,
    rng: fixedRng(0.8),
  });
  assert.ok(lockSwing.dashToPos, 'Target Lock melee triggers Z-Burst lunge');
  assert.equal(lockSwing.hitLanded, true);

  // 2. Per-power beamHalfWidth corridor filtering (0.35 Pinpoint vs 0.6 Staff Arc)
  const rangedTargets = [
    { id: 'center', x: 0.2, z: 6, hp: 30 },
    { id: 'edge', x: 0.85, z: 6, hp: 30 }, // within 0.6+0.35=0.95, outside 0.35+0.35=0.70
  ];
  const pinpointRes = filterRangedTargets({
    origin: { x: 0, z: 0 },
    facingYaw: 0,
    aimMode: 'free-aim',
    aimPoint: { x: 0, z: 10 },
    lockedTargetId: null,
    targets: rangedTargets,
    range: 14,
    beamHalfWidth: 0.35,
    pierce: true,
  });
  const arcRes = filterRangedTargets({
    origin: { x: 0, z: 0 },
    facingYaw: 0,
    aimMode: 'free-aim',
    aimPoint: { x: 0, z: 10 },
    lockedTargetId: null,
    targets: rangedTargets,
    range: 14,
    beamHalfWidth: 0.6,
    pierce: true,
  });
  assert.deepEqual(
    pinpointRes.hits.map((t) => t.id),
    ['center'],
  );
  assert.deepEqual(
    arcRes.hits.map((t) => t.id),
    ['center', 'edge'],
  );

  // 3. Target Lock ranged power with NO locked target emits "No lock" cue
  const pinpointPower = db.powers.find((p) => p.id === 'pwr-pinpoint-shot')!;
  const noLockRes = resolveOpenWorldPlayerAction({
    fight: fight1,
    actor: flint,
    actorPos: { x: 0, y: 1, z: 0 },
    facingYaw: 0,
    aimMode: 'target-lock',
    targetEnemyId: null,
    power: pinpointPower,
    weapon: db.weapons.find((w) => w.id === flint.weaponId)!,
    powersDb: db.powers,
    classKitsDb: db.classKits,
    rng: fixedRng(0.8),
  });
  assert.equal(noLockRes.noLockCue, true);
  assert.match(noLockRes.fight.aimFeedbackCue ?? '', /No lock/i);

  // 4. Marksman <3m soft-fail when enemy is point-blank
  const closeFight = createOpenWorldFightState({
    encounter,
    activeFighter: flint,
    squad: [flint],
    enemiesDb: db.enemies,
    classKitsDb: db.classKits,
    centerPos: { x: 0, y: 1, z: 1.5 },
    getGroundHeight: () => 1,
  });
  closeFight.enemies[0].x = 0;
  closeFight.enemies[0].z = 1.8;
  const closeShot = resolveOpenWorldPlayerAction({
    fight: closeFight,
    actor: flint,
    actorPos: { x: 0, y: 1, z: 0 },
    facingYaw: 0,
    aimMode: 'target-lock',
    targetEnemyId: closeFight.enemies[0].id,
    power: pinpointPower,
    weapon: db.weapons.find((w) => w.id === flint.weaponId)!,
    powersDb: db.powers,
    classKitsDb: db.classKits,
    rng: fixedRng(0.8),
  });
  assert.equal(closeShot.softFailed, true, 'Marksman ranged soft-fails under 3m');

  // 5. Weather-Mage Squall Bolt <2m interrupt
  const squallPower = db.powers.find((p) => p.id === 'pwr-squall-bolt')!;
  const miraFight = createOpenWorldFightState({
    encounter,
    activeFighter: mira,
    squad: [mira],
    enemiesDb: db.enemies,
    classKitsDb: db.classKits,
    centerPos: { x: 0, y: 1, z: 1.2 },
    getGroundHeight: () => 1,
  });
  miraFight.enemies[0].x = 0;
  miraFight.enemies[0].z = 1.1;
  const interrupted = resolveOpenWorldPlayerAction({
    fight: miraFight,
    actor: mira,
    actorPos: { x: 0, y: 1, z: 0 },
    facingYaw: 0,
    aimMode: 'target-lock',
    targetEnemyId: miraFight.enemies[0].id,
    power: squallPower,
    weapon: db.weapons.find((w) => w.id === mira.weaponId)!,
    powersDb: db.powers,
    classKitsDb: db.classKits,
    rng: fixedRng(0.8),
  });
  assert.equal(interrupted.interrupted, true, 'Weather-Mage Squall Bolt interrupts when enemy <2m');
});

test('Class mechanics: Stillness Focus, Gilded Execution charge cancel-on-move 50% refund + 1.5s CD, Beat Track decay, Riposte counter, Primer->Detonator lockout & 2.5s player priority', () => {
  const db = createSeedDatabase();
  const flint = db.crew.find((c) => c.id === 'flint-hawk')!;
  const lyra = db.crew.find((c) => c.id === 'lyra-chord')!;
  const kaelen = db.crew.find((c) => c.id === 'kaelen-voss')!;
  const rowan = db.crew.find((c) => c.id === 'capt-rowan')!;
  const encounter = db.encounters[0];

  // 1. Stillness Focus: +18/s still, +12/s high ground bonus (total +30/s), -28/s moving
  let f = createOpenWorldFightState({
    encounter,
    activeFighter: flint,
    squad: [flint, kaelen, rowan, lyra],
    enemiesDb: db.enemies,
    classKitsDb: db.classKits,
    centerPos: { x: 0, y: 3, z: 12 },
    getGroundHeight: () => 3,
  });
  const startStillness = f.classResources[flint.id].value;
  f = tickOpenWorldTimers(f, 1.0, {
    activeFighter: flint,
    activePos: { x: 0, y: 3.0, z: 0 }, // >= 2.25 high ground!
    isPlayerMoving: false,
    classKitsDb: db.classKits,
  });
  assert.equal(f.classResources[flint.id].value, Math.min(100, startStillness + 30));

  const afterHighGround = f.classResources[flint.id].value;
  f = tickOpenWorldTimers(f, 1.0, {
    activeFighter: flint,
    activePos: { x: 0, y: 1.0, z: 0 },
    isPlayerMoving: true,
    classKitsDb: db.classKits,
  });
  assert.equal(f.classResources[flint.id].value, Math.max(0, afterHighGround - 28));

  // 2. Gilded Execution 1.2s charge -> moving cancels with 50% resource refund (rounded down) + 1.5s short CD
  f.classResources[flint.id].value = 100;
  const gilded = db.powers.find((p) => p.id === 'pwr-gilded-execution')!;
  const startCharge = resolveOpenWorldPlayerAction({
    fight: f,
    actor: flint,
    actorPos: { x: 0, y: 3.0, z: 0 },
    facingYaw: 0,
    aimMode: 'target-lock',
    targetEnemyId: f.enemies[0].id,
    power: gilded,
    weapon: db.weapons.find((w) => w.id === flint.weaponId)!,
    powersDb: db.powers,
    classKitsDb: db.classKits,
  });
  assert.equal(startCharge.startedCharge, true);
  assert.ok(startCharge.fight.activeCharge);
  const spent = startCharge.fight.activeCharge!.resourceSpent;
  const afterSpend = startCharge.fight.classResources[flint.id].value;

  const moveDt = 0.25;
  const afterMoveCancel = tickOpenWorldTimers(startCharge.fight, moveDt, {
    activeFighter: flint,
    activePos: { x: 0, y: 3.0, z: 0 },
    isPlayerMoving: true,
    classKitsDb: db.classKits,
  });
  assert.equal(afterMoveCancel.activeCharge, null, 'Moving cancels Gilded Execution');
  // 50% rounded-down refund minus Stillness moving drain (-28/s * dt) on that movement tick
  assert.equal(
    afterMoveCancel.classResources[flint.id].value,
    afterSpend + Math.floor(spent * 0.5) - 28 * moveDt,
    '50% rounded down resource refunded (net of moving Stillness drain)',
  );
  assert.equal(afterMoveCancel.cooldowns[gilded.id], CHARGE_CANCEL_COOLDOWN_SECONDS);

  // 3. Beat Track decays after 0.6s silence at 0.35 beats/s
  let fBeat = createOpenWorldFightState({
    encounter,
    activeFighter: lyra,
    squad: [lyra],
    enemiesDb: db.enemies,
    classKitsDb: db.classKits,
    centerPos: { x: 0, y: 1, z: 8 },
    getGroundHeight: () => 1,
  });
  fBeat.classResources[lyra.id].value = 5;
  fBeat.lastSkillTimestamp[lyra.id] = 0;
  fBeat.elapsedFightTime = 1.0; // > 0.6s since last skill
  fBeat = tickOpenWorldTimers(fBeat, 1.0, {
    activeFighter: lyra,
    activePos: { x: 0, y: 1, z: 0 },
    isPlayerMoving: false,
    classKitsDb: db.classKits,
  });
  assert.ok(fBeat.classResources[lyra.id].value < 5, 'Beat Track decays after 0.6s');
  assert.equal(fBeat.classResources[lyra.id].decaying, true);

  // 4. Open-World Riposte Stance negates enemy hit, deals counter damage, and grants +1 Focus Edge
  const ripostePwr = db.powers.find((p) => p.id === 'pwr-riposte-stance')!;
  let fRip = createOpenWorldFightState({
    encounter,
    activeFighter: kaelen,
    squad: [kaelen],
    enemiesDb: db.enemies,
    classKitsDb: db.classKits,
    centerPos: { x: 0, y: 1, z: 2.5 },
    getGroundHeight: () => 1,
  });
  const focusBefore = fRip.classResources[kaelen.id].value;
  const armed = resolveOpenWorldPlayerAction({
    fight: fRip,
    actor: kaelen,
    actorPos: { x: 0, y: 1, z: 0 },
    facingYaw: 0,
    aimMode: 'free-aim',
    targetEnemyId: null,
    power: ripostePwr,
    weapon: db.weapons.find((w) => w.id === kaelen.weaponId)!,
    powersDb: db.powers,
    classKitsDb: db.classKits,
  });
  assert.equal(armed.fight.riposteArmed[kaelen.id], true);
  const enemyHpBefore = armed.fight.enemies[0].hp;
  const enemyAtk = resolveOpenWorldEnemyAttack({
    fight: armed.fight,
    enemy: armed.fight.enemies[0],
    player: kaelen,
    isActivePlayerTarget: true,
    rng: fixedRng(0.95),
  });
  assert.equal(enemyAtk.damageToPlayer, 0, 'Riposte negates incoming hit');
  assert.ok(enemyAtk.fight.enemies[0].hp < enemyHpBefore, 'Riposte deals counter damage');
  assert.ok(
    enemyAtk.fight.classResources[kaelen.id].value >= focusBefore + 1,
    'Riposte grants +1 Focus Edge',
  );

  // 5. 4.0s Detonation Lockout & 2.5s Player-Priority Window prevents companion AI from stealing player primers
  let fDet = createOpenWorldFightState({
    encounter,
    activeFighter: rowan,
    squad: [rowan, kaelen],
    enemiesDb: db.enemies,
    classKitsDb: db.classKits,
    centerPos: { x: 0, y: 1, z: 2.0 },
    getGroundHeight: () => 1,
  });
  const enemy = fDet.enemies[0];
  enemy.x = 0;
  enemy.z = 2.0;
  enemy.statuses = [{ id: 'primed', timeLeft: 8.0 }];
  fDet.playerPrimerWindows[enemy.id] = PLAYER_PRIMER_PRIORITY_SECONDS;

  // Companion AI detonator (Kaelen) must NOT detonate while player-priority window is active
  const allyTry = resolveOpenWorldAllyAction({
    fight: fDet,
    ally: kaelen,
    allyPos: { x: 0, y: 1, z: 0.5 },
    squad: [rowan, kaelen],
    weaponsDb: db.weapons,
    powersDb: db.powers,
    classKitsDb: db.classKits,
    preferredTargetId: enemy.id,
    rng: fixedRng(0.8),
  });
  assert.ok(
    allyTry.fight.enemies[0].statuses.some((s) => s.id === 'primed'),
    'Companion AI respects 2.5s player-priority primer window',
  );

  // Player detonator (Rising Tide Slash) detonates primer and triggers 4.0s lockout
  const risingSlash = db.powers.find((p) => p.id === 'pwr-rising-slash')!;
  const detRes = resolveOpenWorldPlayerAction({
    fight: allyTry.fight,
    actor: kaelen,
    actorPos: { x: 0, y: 1, z: 0 },
    facingYaw: 0,
    aimMode: 'target-lock',
    targetEnemyId: enemy.id,
    power: risingSlash,
    weapon: db.weapons.find((w) => w.id === kaelen.weaponId)!,
    powersDb: db.powers,
    classKitsDb: db.classKits,
    rng: fixedRng(0.8),
  });
  assert.equal(detRes.detonatedCount, 1);
  assert.equal(detRes.fight.detonationLockouts[enemy.id], DETONATION_LOCKOUT_SECONDS);

  // Verify zero "undefined" in dice feed across all operations
  for (const entry of detRes.fight.diceFeed) {
    assert.ok(!entry.detail.includes('undefined'), `No undefined in log: ${entry.detail}`);
    assert.ok(!entry.label.includes('undefined'), `No undefined in label: ${entry.label}`);
  }
});

test('Turn-Based combat: Barometer +1/turn, Drydock Barricade CoverPoint, Triage cleanse vs Galley Tonic no-cleanse, Hunter Mark unique, Gilded Execution marked+high-ground auto-crit, TB Riposte counter', () => {
  const db = createSeedDatabase();
  const encounter = db.encounters[0];
  const party = [
    db.crew.find((c) => c.id === 'orrin-keel')!,
    db.crew.find((c) => c.id === 'sable-lin')!,
    db.crew.find((c) => c.id === 'tomas-galley')!,
    db.crew.find((c) => c.id === 'flint-hawk')!,
  ];

  let tb = createCombatState({
    encounter,
    party,
    enemiesDb: db.enemies,
    weaponsDb: db.weapons,
    classKitsDb: db.classKits,
    arenaCenter: { x: 0, y: 1, z: 0 },
    coverPoints: [],
    getGroundHeight: () => 1,
    rng: fixedRng(0.5),
  });

  // 1. Drydock Barricade spawns a real CombatCoverPoint & puts Orrin inCover
  const orrinIdx = tb.combatants.findIndex((c) => c.sourceId === 'orrin-keel');
  tb.turnIndex = orrinIdx;
  tb.combatants[orrinIdx].classResource!.value = 80;
  const barricadePwr = db.powers.find((p) => p.id === 'pwr-drydock-barricade')!;
  tb = executeCombatAction({
    state: tb,
    encounter,
    targetId: tb.combatants[orrinIdx].id,
    power: barricadePwr,
    rng: fixedRng(0.5),
  });
  assert.ok(
    tb.coverPoints.some((cp) => cp.label === 'Drydock Barricade'),
    'Drydock Barricade spawns real CombatCoverPoint',
  );
  assert.equal(tb.combatants[orrinIdx].inCover, true, 'Actor standing in barricade gains inCover');

  // 2. Galley Tonic heals 18 HP WITHOUT cleansing burning; Triage Dart heals & CLEANSES burning/bleeding
  const tomasIdx = tb.combatants.findIndex((c) => c.sourceId === 'tomas-galley');
  const sableIdx = tb.combatants.findIndex((c) => c.sourceId === 'sable-lin');
  tb.combatants[orrinIdx].hp = 20;
  tb.combatants[orrinIdx].statuses.push({ id: 'burning', turnsLeft: 2 });

  tb.turnIndex = tomasIdx;
  tb.combatants[tomasIdx].bonusAvailable = true;
  tb.combatants[tomasIdx].classResource!.value = 60;
  const tonicPwr = db.powers.find((p) => p.id === 'pwr-galley-tonic')!;
  tb = executeCombatAction({
    state: tb,
    encounter,
    targetId: tb.combatants[orrinIdx].id,
    power: tonicPwr,
    rng: fixedRng(0.5),
  });
  assert.equal(tb.combatants[orrinIdx].hp, 38, 'Galley Tonic heals 18 HP');
  assert.equal(hasStatus(tb.combatants[orrinIdx], 'burning'), true, 'Galley Tonic does NOT cleanse');

  tb.turnIndex = sableIdx;
  tb.combatants[sableIdx].bonusAvailable = true;
  tb.combatants[sableIdx].classResource!.value = 3;
  const triagePwr = db.powers.find((p) => p.id === 'pwr-triage-dart')!;
  tb = executeCombatAction({
    state: tb,
    encounter,
    targetId: tb.combatants[orrinIdx].id,
    power: triagePwr,
    rng: fixedRng(0.5),
  });
  assert.equal(hasStatus(tb.combatants[orrinIdx], 'burning'), false, 'Triage Dart cleanses Burning');

  // 3. Hunter's Mark unique concentration & Gilded Execution auto-crit ONLY with marked + high ground
  const flintIdx = tb.combatants.findIndex((c) => c.sourceId === 'flint-hawk');
  const enemies = tb.combatants.filter((c) => c.team === 'enemy');
  assert.ok(enemies.length >= 2);
  tb.turnIndex = flintIdx;
  tb.combatants[flintIdx].bonusAvailable = true;
  const markPwr = db.powers.find((p) => p.id === 'pwr-hunters-mark')!;
  tb = executeCombatAction({
    state: tb,
    encounter,
    targetId: enemies[0].id,
    power: markPwr,
    rng: fixedRng(0.5),
  });
  assert.equal(hasStatus(tb.combatants.find((c) => c.id === enemies[0].id)!, 'marked'), true);

  // Marking enemy #2 clears mark on enemy #1
  tb.combatants[flintIdx].bonusAvailable = true;
  tb.combatants[flintIdx].powerCooldowns = {};
  tb = executeCombatAction({
    state: tb,
    encounter,
    targetId: enemies[1].id,
    power: markPwr,
    rng: fixedRng(0.5),
  });
  assert.equal(hasStatus(tb.combatants.find((c) => c.id === enemies[0].id)!, 'marked'), false);
  assert.equal(hasStatus(tb.combatants.find((c) => c.id === enemies[1].id)!, 'marked'), true);

  // Gilded Execution with marked + high ground auto-crits even on low d20 roll
  tb.combatants[flintIdx].position = { x: enemies[1].position.x, y: enemies[1].position.y + 1.5, z: enemies[1].position.z + 6 };
  tb.combatants[flintIdx].actionAvailable = true;
  tb.combatants[flintIdx].classResource!.value = 100;
  const gildedPwr = db.powers.find((p) => p.id === 'pwr-gilded-execution')!;
  tb = executeCombatAction({
    state: tb,
    encounter,
    targetId: enemies[1].id,
    power: gildedPwr,
    rng: fixedRng(0.1), // would normally miss on d20=3, but Marked + High Ground auto-crits!
  });
  const lastRoll = tb.diceFeed[tb.diceFeed.length - 1];
  assert.equal(lastRoll.isCrit, true, 'Gilded Execution auto-crits with Marked + High Ground');

  // 4. Weather-Mage Barometer passive +1/turn regen & Charted Tempest AoE storm zone
  const mira = db.crew.find((c) => c.id === 'mira-solis')!;
  let tbMira = createCombatState({
    encounter,
    party: [mira],
    enemiesDb: db.enemies,
    weaponsDb: db.weapons,
    classKitsDb: db.classKits,
    arenaCenter: { x: 0, y: 1, z: 0 },
    coverPoints: [],
    getGroundHeight: () => 1,
    rng: fixedRng(0.5),
  });
  const mIdx = tbMira.combatants.findIndex((c) => c.sourceId === 'mira-solis');
  tbMira.combatants[mIdx].classResource!.value = 2;
  // Advance until it's Mira's turn again
  for (let i = 0; i < tbMira.combatants.length; i++) {
    tbMira = advanceCombatTurn(tbMira, encounter);
    if (tbMira.combatants[tbMira.turnIndex].sourceId === 'mira-solis') break;
  }
  assert.equal(
    tbMira.combatants[tbMira.turnIndex].classResource!.value,
    3,
    'Weather-Mage gains +1 Barometer at start of turn',
  );

  // Charted Tempest spawns storm zone
  tbMira.combatants[tbMira.turnIndex].classResource!.value = 4;
  const tempestPwr = db.powers.find((p) => p.id === 'pwr-charted-tempest')!;
  const enemyPos = tbMira.combatants.find((c) => c.team === 'enemy')!.position;
  tbMira = executeAoeCombatAction({
    state: tbMira,
    encounter,
    targetPoint: { x: enemyPos.x, z: enemyPos.z },
    power: tempestPwr,
    rng: fixedRng(0.75),
  });
  assert.ok(tbMira.activeZones?.some((z) => z.kind === 'storm'), 'Charted Tempest spawns storm zone');

  for (const entry of [...tb.diceFeed, ...tbMira.diceFeed]) {
    assert.ok(!entry.detail.includes('undefined'), `No undefined in TB log: ${entry.detail}`);
  }
});

test('Bidirectional mode handoff OW -> TB -> OW preserves HP, positions, statuses (1t=4s), resources, Riposte, and cancels active OW charge safely', () => {
  const db = createSeedDatabase();
  const flint = { ...db.crew.find((c) => c.id === 'flint-hawk')! };
  const kaelen = { ...db.crew.find((c) => c.id === 'kaelen-voss')! };
  flint.stats = { ...flint.stats, hp: 26, stamina: 31 };
  kaelen.stats = { ...kaelen.stats, hp: 42, stamina: 29 };
  const encounter = db.encounters[0];

  let ow = createOpenWorldFightState({
    encounter,
    activeFighter: flint,
    squad: [flint, kaelen],
    enemiesDb: db.enemies,
    classKitsDb: db.classKits,
    centerPos: { x: 10, y: 2, z: -8 },
    getGroundHeight: () => 2,
  });
  ow.enemies[0].hp = 37;
  ow.enemies[0].x = 12.5;
  ow.enemies[0].z = -6.5;
  ow.enemies[0].statuses = [{ id: 'marked', timeLeft: 7.2 }];
  ow.riposteArmed[kaelen.id] = true;
  ow.classResources[kaelen.id].value = 3;

  // Start a Gilded Execution charge before switching mode
  ow.classResources[flint.id].value = 80;
  const gilded = db.powers.find((p) => p.id === 'pwr-gilded-execution')!;
  const charging = resolveOpenWorldPlayerAction({
    fight: ow,
    actor: flint,
    actorPos: { x: 4.5, y: 2.5, z: -2.0 },
    facingYaw: 0,
    aimMode: 'target-lock',
    targetEnemyId: ow.enemies[0].id,
    power: gilded,
    weapon: db.weapons.find((w) => w.id === flint.weaponId)!,
    powersDb: db.powers,
    classKitsDb: db.classKits,
  });
  assert.ok(charging.fight.activeCharge);
  const spent = charging.fight.activeCharge!.resourceSpent;
  const preRefundVal = charging.fight.classResources[flint.id].value;

  // OW -> TB
  const toTb = convertOpenWorldFightToTurnBased({
    fight: charging.fight,
    encounter,
    party: [flint, kaelen],
    activeCrewId: flint.id,
    playerPos: { x: 4.5, y: 2.5, z: -2.0 },
    companionPositions: { [kaelen.id]: { x: 6.0, y: 2.0, z: -3.5 } },
    weaponsDb: db.weapons,
    classKitsDb: db.classKits,
    coverPoints: [],
    rng: fixedRng(0.5),
  });

  assert.equal(toTb.cancelledCharge, true, 'Active charge cancelled before TB handoff');
  assert.equal(toTb.refundedResource, Math.floor(spent * 0.5));

  const tbFlint = toTb.combat.combatants.find((c) => c.sourceId === flint.id)!;
  const tbKaelen = toTb.combat.combatants.find((c) => c.sourceId === kaelen.id)!;
  const tbEnemy0 = toTb.combat.combatants.find((c) => c.id === ow.enemies[0].id)!;

  assert.equal(tbFlint.hp, 26);
  assert.equal(tbFlint.position.x, 4.5);
  assert.equal(tbFlint.fightingStyle, 'crows-nest-marksman');
  assert.equal(tbFlint.classResource!.value, preRefundVal + Math.floor(spent * 0.5));
  assert.equal(tbKaelen.riposteArmed, true);
  assert.equal(tbKaelen.classResource!.value, 3);
  assert.equal(tbEnemy0.hp, 37);
  assert.equal(tbEnemy0.position.x, 12.5);
  assert.equal(tbEnemy0.statuses.find((s) => s.id === 'marked')?.turnsLeft, 2, '7.2s -> ceil(7.2/4)=2 turns');

  // TB -> OW
  const backOw = convertTurnBasedToOpenWorldFight({
    combat: toTb.combat,
    party: [flint, kaelen],
    activeCrewId: flint.id,
    enemiesDb: db.enemies,
    classKitsDb: db.classKits,
  });

  assert.equal(backOw.updatedPartyVitals[flint.id].hp, 26);
  assert.equal(backOw.playerPos.x, 4.5);
  assert.equal(backOw.fight.riposteArmed[kaelen.id], true);
  assert.equal(backOw.fight.classResources[kaelen.id].value, 3);
  const owEnemy0 = backOw.fight.enemies.find((e) => e.id === ow.enemies[0].id)!;
  assert.equal(owEnemy0.hp, 37);
  assert.equal(owEnemy0.x, 12.5);
  assert.equal(owEnemy0.statuses.find((s) => s.id === 'marked')?.timeLeft, 8.0, '2 turns -> 8.0s');
});

test('Cancel charge helper handles missing charge safely', () => {
  const db = createSeedDatabase();
  const rowan = db.crew[0];
  const fight = createOpenWorldFightState({
    encounter: db.encounters[0],
    activeFighter: rowan,
    squad: [rowan],
    enemiesDb: db.enemies,
    classKitsDb: db.classKits,
    centerPos: { x: 0, y: 1, z: 4 },
    getGroundHeight: () => 1,
  });
  const res = cancelOpenWorldCharge(fight, 'noop');
  assert.equal(res.cancelled, false);
  assert.equal(res.refundedResource, 0);

  // Also ensure getFighterAttackSlots returns each style's unique burst (no universal Twin Tide fallback)
  const burstIds = new Set(
    db.crew.map((m) => getFighterAttackSlots(m, db.powers, db.weapons, db.classKits).iCombo.id),
  );
  assert.equal(burstIds.size, 8, 'All 8 crew styles resolve distinct burst powers on I slot');

  // And Twin Tide Volley executes cleanly via resolveOpenWorldTeamCombo
  const tc = resolveOpenWorldTeamCombo({
    fight,
    actor: rowan,
    actorPos: { x: 0, y: 1, z: 0 },
    standingAllies: [],
    targetEnemyId: fight.enemies[0].id,
    comboPower: getFighterAttackSlots(rowan, db.powers, db.weapons, db.classKits).iCombo,
    powersDb: db.powers,
    classKitsDb: db.classKits,
    rng: fixedRng(0.8),
  });
  assert.equal(tc.executed, true);
});
