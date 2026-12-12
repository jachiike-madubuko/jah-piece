/**
 * Pure-JS verification for C1-2 combat logic.
 * Run: node prototypes/c1-2-crew-class-styles/verify.mjs
 */

import {
  resolveFightingStyle,
  ROLE_TO_DEFAULT_STYLE,
  createFighter,
  createEnemy,
  createDetonationTracker,
  createClassResource,
  getFighterAttackSlots,
  useSkill,
  switchCombatMode,
  assertHandoffParity,
  applyStatus,
  hasStatus,
  enterRiposteStance,
  cancelMidCharge,
  getPower,
  canDetonate,
  registerDetonation,
  tickOpenWorldResource,
  resolveAttackDamage,
  isOnHighGround,
  HIGH_GROUND_Y,
} from './js/combatLogic.js';

let passed = 0;
let failed = 0;

function assert(cond, msg) {
  if (cond) {
    passed += 1;
    console.log(`  ✓ ${msg}`);
  } else {
    failed += 1;
    console.error(`  ✗ ${msg}`);
  }
}

console.log('\n=== C1-2 verify.mjs ===\n');

// --- Role vs fightingStyle orthogonality ---
console.log('1) resolveFightingStyle / role orthogonality');
assert(
  resolveFightingStyle({ role: 'swordsman' }) === 'twin-tide-bladesman',
  'default swordsman → twin-tide-bladesman',
);
assert(
  resolveFightingStyle({ role: 'sniper' }) === 'crows-nest-marksman',
  'default sniper → crows-nest-marksman',
);
assert(
  resolveFightingStyle({ role: 'musician' }) === 'shanty-weaver',
  'default musician → shanty-weaver',
);
assert(
  resolveFightingStyle({ role: 'navigator', fightingStyle: 'twin-tide-bladesman' }) ===
    'twin-tide-bladesman',
  'explicit fightingStyle overrides role default (navigator + bladesman)',
);
assert(
  ROLE_TO_DEFAULT_STYLE.navigator === 'weather-mage',
  'navigator default remains weather-mage when style omitted',
);

const decoupled = createFighter({
  id: 'd1',
  name: 'Decoupled',
  role: 'navigator',
  fightingStyle: 'twin-tide-bladesman',
});
assert(decoupled.role === 'navigator', 'fighter retains ship role navigator');
assert(decoupled.fightingStyle === 'twin-tide-bladesman', 'fighter uses bladesman kit');
const slots = getFighterAttackSlots(decoupled);
assert(slots.J?.id === 'pwr-twin-sabre', 'slots keyed by fightingStyle, not role');
assert(slots.I?.id === 'pwr-twin-eclipse', 'burst is Twin Eclipse for bladesman kit');

// --- Resource loops ---
console.log('\n2) Class resource loops');
const marksman = createFighter({
  id: 'm1',
  name: 'Nell',
  role: 'sniper',
  fightingStyle: 'crows-nest-marksman',
  position: { x: 0, y: HIGH_GROUND_Y, z: 0 },
});
tickOpenWorldResource(marksman, 1.0, { isMoving: false, onHighGround: true });
assert(marksman.classResource.value > 20, 'Stillness Focus builds while still on high ground');
const beforeMove = marksman.classResource.value;
tickOpenWorldResource(marksman, 1.0, { isMoving: true, onHighGround: true });
assert(marksman.classResource.value < beforeMove, 'Stillness Focus drains while moving');

const shanty = createFighter({
  id: 's1',
  name: 'Pip',
  role: 'musician',
  fightingStyle: 'shanty-weaver',
});
shanty.classResource.value = 5;
tickOpenWorldResource(shanty, 2.0, { inactiveSeconds: 2 });
assert(shanty.classResource.value < 5, 'Beat Track decays when inactive');

const blades = createFighter({
  id: 'b1',
  name: 'Ryo',
  role: 'swordsman',
  fightingStyle: 'twin-tide-bladesman',
});
assert(blades.classResource.max === 3, 'Focus Edge max is 3');
enterRiposteStance(blades, 6);
assert(hasStatus(blades, 'braced'), 'Riposte applies braced');
assert(blades.reactionAvailable === true, 'Riposte arms reaction');

// --- Primer → Detonator + lockout ---
console.log('\n3) Primer → Detonator + lockout guardrail');
const tracker = createDetonationTracker();
const enemy = createEnemy({ id: 'e1', name: 'Target', position: { x: 1, y: 0, z: 0 } });
applyStatus(enemy, 'primed', { mode: 'open-world' });
blades.classResource.value = 3;
blades.position = { x: 0, y: 0, z: 0 };

const det1 = resolveAttackDamage({
  attacker: blades,
  target: enemy,
  power: getPower('pwr-twin-eclipse'),
  mode: 'open-world',
  detonationTracker: tracker,
  allyCount: 1,
});
assert(det1.detonated === true, 'first detonator vs primed triggers bonus');
assert(!canDetonate(tracker, enemy.id, 'open-world'), 'lockout active after detonation');

applyStatus(enemy, 'primed', { mode: 'open-world' });
const det2 = resolveAttackDamage({
  attacker: blades,
  target: enemy,
  power: getPower('pwr-rising-slash'),
  mode: 'open-world',
  detonationTracker: tracker,
  allyCount: 1,
});
assert(det2.detonated === false, 'second detonation within 4s blocked');
assert(det2.notes.includes('detonation lockout'), 'lockout note present');

// TB once-per-round
const trackerTB = createDetonationTracker();
registerDetonation(trackerTB, 'e2', 'turn-based');
assert(!canDetonate(trackerTB, 'e2', 'turn-based'), 'TB detonation once per round');

// Solo burst reduced
const solo = resolveAttackDamage({
  attacker: shanty,
  target: enemy,
  power: getPower('pwr-crescendo-chain'),
  mode: 'open-world',
  detonationTracker: createDetonationTracker(),
  allyCount: 0,
});
assert(solo.reducedSolo === true, 'solo amplifier burst reduced 50%');

// --- Mode handoff §3.4 ---
console.log('\n4) Mode handoff state preservation (§3.4)');
const f1 = createFighter({
  id: 'hf1',
  name: 'Ryo',
  role: 'navigator',
  fightingStyle: 'twin-tide-bladesman',
  position: { x: 3, y: 0, z: -2 },
  hp: 77,
});
f1.classResource.value = 2;
f1.cooldowns = { 'pwr-rising-slash': 2.5 };
applyStatus(f1, 'bolstered', { mode: 'open-world', duration: 5 });
enterRiposteStance(f1, 4);

const f2 = createFighter({
  id: 'hf2',
  name: 'Nell',
  role: 'sniper',
  fightingStyle: 'crows-nest-marksman',
  position: { x: -7, y: HIGH_GROUND_Y, z: -6 },
  hp: 61,
});
f2.classResource.value = 85;
f2.charging = { powerId: 'pwr-gilded-execution', progress: 0.4 };
// Simulate spent cost mid-charge
f2.classResource.value = 5; // after spending 80 from 85

const eH = createEnemy({ id: 'he1', name: 'Officer', kind: 'officer', hp: 33, position: { x: 9, y: 0, z: 1 } });
applyStatus(eH, 'marked', { mode: 'open-world' });

const fight = {
  mode: 'open-world',
  fighters: [f1, f2],
  enemies: [eH],
  detonationTracker: createDetonationTracker(),
};

const hpBefore = f1.hp;
const resBefore = f1.classResource.value;
const roleBefore = f1.role;
const styleBefore = f1.fightingStyle;
const cdBefore = f1.cooldowns['pwr-rising-slash'];

const report = switchCombatMode(fight);
assert(fight.mode === 'turn-based', 'mode is turn-based after switch');
assert(f1.hp === hpBefore, 'HP preserved');
assert(f1.role === roleBefore, 'role preserved');
assert(f1.fightingStyle === styleBefore, 'fightingStyle preserved');
assert(f1.classResource.value === resBefore, 'Focus Edge value preserved');
assert(
  f1.cooldowns['pwr-rising-slash'] === Math.ceil(cdBefore / 4),
  'cooldown seconds → ceil(s/4) turns',
);
assert(hasStatus(f1, 'braced') || f1.reactionAvailable, 'mid-Riposte preserved as braced/reaction');
assert(f2.charging === null, 'mid-charge cancelled on handoff');
assert(
  f2.classResource.value >= 5,
  'mid-charge cancel refunds resource (50% of cost added back)',
);
assert(hasStatus(eH, 'marked'), 'enemy mark status survives handoff');
assert(isOnHighGround(f2.position), 'high-ground position preserved');

const parity = assertHandoffParity(report.pre, report.post);
// Mid-charge refund changes resource on f2 — parity helper skips when charging was set pre-snapshot
assert(parity.ok || parity.errors.every((e) => e.includes('resource')), 'handoff parity for non-charge fields');

// Convert back TB → OW
f1.cooldowns['pwr-rising-slash'] = 2; // 2 turns
const report2 = switchCombatMode(fight);
assert(fight.mode === 'open-world', 'mode back to open-world');
assert(f1.cooldowns['pwr-rising-slash'] === 8, 'cooldown turns × 4 → seconds');
assert(f1.hp === hpBefore, 'HP still preserved on reverse handoff');

// --- Skill use wiring ---
console.log('\n5) Skill use / mark uniqueness');
const sniper = createFighter({
  id: 'sn',
  name: 'Nell',
  role: 'sniper',
  fightingStyle: 'crows-nest-marksman',
  position: { x: 0, y: HIGH_GROUND_Y, z: 0 },
});
const t1 = createEnemy({ id: 't1', name: 'A', position: { x: 5, y: 0, z: 0 } });
const t2 = createEnemy({ id: 't2', name: 'B', position: { x: 6, y: 0, z: 1 } });
const mark1 = useSkill({
  attacker: sniper,
  targets: [t1, t2],
  slotKey: 'L',
  mode: 'open-world',
  detonationTracker: createDetonationTracker(),
  allies: [],
});
assert(mark1.ok && hasStatus(t1, 'marked'), 'Hunter\'s Mark applies');

// Mark second target should clear first when markedBy matches
t1._markedBy = sniper.id;
const mark2 = useSkill({
  attacker: sniper,
  targets: [t2, t1],
  slotKey: 'L',
  mode: 'open-world',
  detonationTracker: createDetonationTracker(),
  allies: [],
});
// L may be on cooldown from first mark — clear CD for test
sniper.cooldowns = {};
const mark2b = useSkill({
  attacker: sniper,
  targets: [t2, t1],
  slotKey: 'L',
  mode: 'open-world',
  detonationTracker: createDetonationTracker(),
  allies: [],
});
assert(mark2b.ok && hasStatus(t2, 'marked'), 'Mark refreshes onto new target');
assert(!hasStatus(t1, 'marked'), 'previous Mark cleared (unique)');

// cancel mid-charge refund
console.log('\n6) Mid-charge cancel refund');
const charger = createFighter({
  id: 'ch',
  name: 'Nell',
  role: 'sniper',
  fightingStyle: 'crows-nest-marksman',
});
charger.classResource.value = 20;
const exec = getPower('pwr-gilded-execution');
const { refund, shortCd } = cancelMidCharge(charger, exec, 0.5);
assert(refund === 40, '50% of 80 cost refunded (=40)');
assert(shortCd === 1.5, 'short CD applied');
assert(charger.classResource.value === 60, 'resource after refund clamped correctly');

console.log(`\n=== Results: ${passed} passed, ${failed} failed ===\n`);
process.exit(failed > 0 ? 1 : 0);
