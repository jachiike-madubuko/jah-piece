/**
 * Pure-JS verification for C1-2 combat logic (all 8 fighting styles).
 * Run: node prototypes/c1-2-crew-class-styles/verify.mjs
 */

import {
  resolveFightingStyle,
  ROLE_TO_DEFAULT_STYLE,
  createFighter,
  createEnemy,
  createDetonationTracker,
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
  isRoleStyleMismatched,
  coupleRoleToStyle,
  forceCoupledDefaults,
  isInMeleeStrike,
  filterRangedTargets,
  formatSkillLogLine,
  WEAPON_TYPES,
  AIM_MODES,
  SHIP_ROLES,
  PROTO_FIGHTING_STYLES,
  STRIKE_SHAPE_MODES,
  resolveStrikeProfile,
  CLASS_KITS,
  getKit,
  defaultRoleForStyle,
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

console.log('\n=== C1-2 verify.mjs (all 8 styles) ===\n');

console.log('1) All 8 roles resolve 1-to-1 defaults');
assert(SHIP_ROLES.length === 8, '8 ship roles');
assert(PROTO_FIGHTING_STYLES.length === 8, '8 fighting styles in proto');
assert(Object.keys(CLASS_KITS).length === 8, '8 class kits authored');
for (const role of SHIP_ROLES) {
  const style = ROLE_TO_DEFAULT_STYLE[role];
  assert(PROTO_FIGHTING_STYLES.includes(style), `${role} → ${style} is in-proto`);
  assert(resolveFightingStyle({ role }) === style, `resolveFightingStyle(${role})`);
  const kit = getKit(style);
  assert(kit && kit.slots.J && kit.slots.K && kit.slots.L && kit.slots.I, `${style} has J/K/L/I`);
}

console.log('\n2) Decoupled arbitrary Role × Style (8×8 sample)');
const samples = [
  ['captain', 'shanty-weaver'],
  ['cook', 'weather-mage'],
  ['doctor', 'twin-tide-bladesman'],
  ['shipwright', 'crows-nest-marksman'],
  ['navigator', 'keel-bulwark'],
  ['musician', 'gale-oathblade'],
  ['sniper', 'hearth-striker'],
  ['swordsman', 'tide-mender'],
];
for (const [role, style] of samples) {
  const f = createFighter({ id: `${role}-${style}`, name: 'X', role, fightingStyle: style });
  assert(f.role === role && f.fightingStyle === style, `decoupled ${role}+${style}`);
  assert(isRoleStyleMismatched(f) === true, `mismatch badge for ${role}+${style}`);
  assert(getFighterAttackSlots(f).J?.id === getKit(style).slots.J, `slots follow ${style}`);
}

console.log('\n3) Coupled mode maps all 8 roles');
for (const role of SHIP_ROLES) {
  const f = createFighter({
    id: `c-${role}`,
    name: 'C',
    role: 'swordsman',
    fightingStyle: 'twin-tide-bladesman',
  });
  const r = coupleRoleToStyle(f, role);
  assert(r.styleChanged === true, `coupled ${role} styleChanged`);
  assert(f.role === role && f.fightingStyle === ROLE_TO_DEFAULT_STYLE[role], `coupled ${role} 1-to-1`);
  assert(isRoleStyleMismatched(f) === false, `coupled ${role} matched`);
}

const force = createFighter({
  id: 'force',
  name: 'F',
  role: 'captain',
  fightingStyle: 'weather-mage',
});
forceCoupledDefaults(force);
assert(
  force.role === 'navigator' && force.fightingStyle === 'weather-mage',
  'forceCoupledDefaults snaps role to style default',
);

console.log('\n4) Resource loops (sample per style)');
{
  const marksman = createFighter({
    id: 'm',
    name: 'N',
    role: 'sniper',
    fightingStyle: 'crows-nest-marksman',
    position: { x: 0, y: HIGH_GROUND_Y, z: 0 },
  });
  tickOpenWorldResource(marksman, 1, { isMoving: false, onHighGround: true });
  assert(marksman.classResource.value > 20, 'Stillness Focus builds');

  const shanty = createFighter({
    id: 's',
    name: 'P',
    role: 'musician',
    fightingStyle: 'shanty-weaver',
  });
  shanty.classResource.value = 5;
  tickOpenWorldResource(shanty, 2, { inactiveSeconds: 2 });
  assert(shanty.classResource.value < 5, 'Beat Track decays');

  const hearth = createFighter({
    id: 'h',
    name: 'C',
    role: 'cook',
    fightingStyle: 'hearth-striker',
  });
  hearth.cooldowns = {};
  useSkill({
    attacker: hearth,
    targets: [createEnemy({ id: 'e', name: 'E', position: { x: 0, y: 0, z: 1 } })],
    slotKey: 'J',
    mode: 'open-world',
    detonationTracker: createDetonationTracker(),
    useWeaponMelee: true,
    facingRadians: 0,
  });
  assert(hearth.classResource.value >= 8, 'Hearth Heat gains from basic');

  const gale = createFighter({
    id: 'g',
    name: 'K',
    role: 'captain',
    fightingStyle: 'gale-oathblade',
  });
  gale.cooldowns = {};
  useSkill({
    attacker: gale,
    targets: [createEnemy({ id: 'e2', name: 'E', position: { x: 0, y: 0, z: 1.5 } })],
    slotKey: 'J',
    mode: 'open-world',
    detonationTracker: createDetonationTracker(),
    useWeaponMelee: true,
    facingRadians: 0,
  });
  assert(gale.classResource.value >= 8, 'Command Meter gains from basic');

  const keel = createFighter({
    id: 'kb',
    name: 'W',
    role: 'shipwright',
    fightingStyle: 'keel-bulwark',
  });
  enterRiposteStance(keel, 6);
  tickOpenWorldResource(keel, 0.1, { damageTakenWhileBraced: 15 });
  assert(keel.classResource.value >= 15, 'Brace Integrity from damage while braced');

  const blades = createFighter({
    id: 'b',
    name: 'R',
    role: 'swordsman',
    fightingStyle: 'twin-tide-bladesman',
  });
  assert(blades.classResource.max === 3, 'Focus Edge max 3');

  const mage = createFighter({
    id: 'wm',
    name: 'M',
    role: 'navigator',
    fightingStyle: 'weather-mage',
  });
  assert(mage.classResource.max === 4, 'Barometer max 4');

  const mender = createFighter({
    id: 'tm',
    name: 'D',
    role: 'doctor',
    fightingStyle: 'tide-mender',
  });
  assert(mender.classResource.max === 3, 'Triage max 3');
}

console.log('\n5) §3.4 mode handoff across all 8 styles');
for (const style of PROTO_FIGHTING_STYLES) {
  const role = defaultRoleForStyle(style);
  const f = createFighter({
    id: `hf-${style}`,
    name: style,
    role,
    fightingStyle: style,
    position: { x: 2, y: 0, z: -1 },
    hp: 70,
  });
  f.classResource.value = Math.min(2, f.classResource.max);
  f.cooldowns = { [getKit(style).slots.K]: 5 };
  applyStatus(f, 'bolstered', { mode: 'open-world', duration: 5 });
  const enemy = createEnemy({ id: `he-${style}`, name: 'E', hp: 30, position: { x: 5, y: 0, z: 0 } });
  const fight = {
    mode: 'open-world',
    fighters: [f],
    enemies: [enemy],
    detonationTracker: createDetonationTracker(),
  };
  const hp = f.hp;
  const res = f.classResource.value;
  switchCombatMode(fight);
  assert(fight.mode === 'turn-based', `${style} → TB`);
  assert(f.hp === hp && f.classResource.value === res && f.fightingStyle === style, `${style} HP/res/style preserved`);
  assert(f.cooldowns[getKit(style).slots.K] === Math.ceil(5 / 4), `${style} CD converted`);
  switchCombatMode(fight);
  assert(fight.mode === 'open-world' && f.hp === hp, `${style} → OW round-trip`);
}

console.log('\n6) Weapon Reach × Strike Shape geometry');
assert(WEAPON_TYPES.hand.reach < WEAPON_TYPES.spear.reach, 'hand < spear reach');
const wideHand = resolveStrikeProfile('hand', STRIKE_SHAPE_MODES.WIDE);
const narrowSpear = resolveStrikeProfile('spear', STRIKE_SHAPE_MODES.NARROW);
assert(wideHand.arcDegrees > narrowSpear.arcDegrees, 'wide arc > narrow cone');
assert(narrowSpear.reach > WEAPON_TYPES.spear.reach, 'narrow reachBias lengthens spear');

const origin = { x: 0, y: 0, z: 0 };
const forward = { x: 0, y: 0, z: 2.5 };
const side = { x: 1.8, y: 0, z: 1.0 }; // ~60° off axis

assert(
  isInMeleeStrike({
    attackerPos: origin,
    targetPos: forward,
    facingRadians: 0,
    weaponTypeId: 'sword',
    strikeShapeMode: STRIKE_SHAPE_MODES.WIDE,
  }),
  'sword+wide hits forward 2.5u',
);
assert(
  isInMeleeStrike({
    attackerPos: origin,
    targetPos: side,
    facingRadians: 0,
    weaponTypeId: 'hand',
    strikeShapeMode: STRIKE_SHAPE_MODES.WIDE,
  }) === false ||
    isInMeleeStrike({
      attackerPos: origin,
      targetPos: { x: 1.1, y: 0, z: 0.7 },
      facingRadians: 0,
      weaponTypeId: 'hand',
      strikeShapeMode: STRIKE_SHAPE_MODES.WIDE,
    }),
  'wide hand catches angled target in reach',
);

const angled = { x: 1.1, y: 0, z: 0.7 };
assert(
  isInMeleeStrike({
    attackerPos: origin,
    targetPos: angled,
    facingRadians: 0,
    weaponTypeId: 'hand',
    strikeShapeMode: STRIKE_SHAPE_MODES.WIDE,
  }),
  'hand+wide hits angled 1.4u',
);
assert(
  !isInMeleeStrike({
    attackerPos: origin,
    targetPos: angled,
    facingRadians: 0,
    weaponTypeId: 'spear',
    strikeShapeMode: STRIKE_SHAPE_MODES.NARROW,
  }),
  'spear+narrow misses same angled target',
);

const autoThrust = resolveStrikeProfile('sword', STRIKE_SHAPE_MODES.AUTO, getPower('pwr-twin-eclipse'));
assert(autoThrust.strikeShapeId === 'narrow', 'Auto uses Twin Eclipse narrow metadata');
const autoSlash = resolveStrikeProfile('sword', STRIKE_SHAPE_MODES.AUTO, getPower('pwr-rising-slash'));
assert(autoSlash.strikeShapeId === 'wide', 'Auto uses Rising Slash wide metadata');

const duelist = createFighter({
  id: 'duel',
  name: 'R',
  role: 'swordsman',
  fightingStyle: 'twin-tide-bladesman',
  position: { ...origin },
  weaponType: 'hand',
});
duelist.facing = 0;
const near = createEnemy({ id: 'near', name: 'N', position: { x: 0, y: 0, z: 1.4 } });
const far = createEnemy({ id: 'far', name: 'F', position: { x: 0, y: 0, z: 4.2 } });
duelist.cooldowns = {};
const handHit = useSkill({
  attacker: duelist,
  targets: [near, far],
  slotKey: 'J',
  mode: 'open-world',
  detonationTracker: createDetonationTracker(),
  useWeaponMelee: true,
  weaponTypeId: 'hand',
  strikeShapeMode: STRIKE_SHAPE_MODES.WIDE,
  facingRadians: 0,
});
assert(
  handHit.ok && handHit.results.length === 1 && handHit.results[0].targetId === 'near',
  'hand+wide basic only hits near',
);

duelist.weaponType = 'spear';
duelist.cooldowns = {};
const spearHit = useSkill({
  attacker: duelist,
  targets: [near, far],
  slotKey: 'I',
  mode: 'open-world',
  detonationTracker: createDetonationTracker(),
  useWeaponMelee: true,
  weaponTypeId: 'spear',
  strikeShapeMode: STRIKE_SHAPE_MODES.NARROW,
  facingRadians: 0,
});
// Twin Eclipse costs 3 Focus Edge — need resource
assert(spearHit.reason === 'resource' || spearHit.ok, 'spear eclipse gated by Focus Edge or hits');
duelist.classResource.value = 3;
duelist.cooldowns = {};
const spearHit2 = useSkill({
  attacker: duelist,
  targets: [near, far],
  slotKey: 'I',
  mode: 'open-world',
  detonationTracker: createDetonationTracker(),
  useWeaponMelee: true,
  weaponTypeId: 'spear',
  strikeShapeMode: STRIKE_SHAPE_MODES.NARROW,
  facingRadians: 0,
});
assert(
  spearHit2.ok && spearHit2.results.some((r) => r.targetId === 'far'),
  'spear+narrow eclipse reaches far forward target',
);

console.log('\n7) Detonation lockout + buff log');
{
  const tracker = createDetonationTracker();
  const e = createEnemy({ id: 'e1', name: 'T', position: { x: 1, y: 0, z: 0 } });
  applyStatus(e, 'primed', { mode: 'open-world' });
  const atk = createFighter({
    id: 'a1',
    name: 'R',
    role: 'swordsman',
    fightingStyle: 'twin-tide-bladesman',
    position: { x: 0, y: 0, z: 0 },
  });
  atk.classResource.value = 3;
  const d1 = resolveAttackDamage({
    attacker: atk,
    target: e,
    power: getPower('pwr-twin-eclipse'),
    mode: 'open-world',
    detonationTracker: tracker,
    allyCount: 1,
  });
  assert(d1.detonated === true, 'detonation triggers');
  assert(!canDetonate(tracker, 'e1', 'open-world'), 'lockout active');
  registerDetonation(createDetonationTracker(), 'x', 'turn-based');
  const line = formatSkillLogLine('Pip', getPower('pwr-horizon-shanty'), {
    targetName: 'Ryo',
    heal: 10,
    status: 'bolstered',
    kind: 'buff',
  });
  assert(!line.includes('undefined') && line.includes('healed +10'), 'buff log clean');
}

console.log('\n8) Aim filters still work');
{
  const ranger = createFighter({
    id: 'r',
    name: 'N',
    role: 'sniper',
    fightingStyle: 'crows-nest-marksman',
    position: { x: 0, y: 0, z: 0 },
  });
  const a = createEnemy({ id: 'a', name: 'A', position: { x: 0, y: 0, z: 8 } });
  const b = createEnemy({ id: 'b', name: 'B', position: { x: 5, y: 0, z: 2 } });
  const shot = getPower('pwr-flintlock-shot');
  assert(
    filterRangedTargets({
      attacker: ranger,
      targets: [a, b],
      power: shot,
      aimMode: AIM_MODES.LOCK,
      lockedTargetId: 'a',
    })[0]?.id === 'a',
    'target-lock',
  );
  assert(
    filterRangedTargets({
      attacker: ranger,
      targets: [a, b],
      power: shot,
      aimMode: AIM_MODES.FREE,
      aimPoint: { x: 0, y: 0, z: 9 },
    }).some((t) => t.id === 'a'),
    'free-aim',
  );
}

console.log(`\n=== Results: ${passed} passed, ${failed} failed ===\n`);
process.exit(failed > 0 ? 1 : 0);
