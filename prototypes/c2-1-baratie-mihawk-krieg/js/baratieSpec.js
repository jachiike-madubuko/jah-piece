/**
 * C2-1 Baratie — Mihawk scripted loss → Don Krieg boss.
 * Spec: docs/aistudio-prompts/baratie-aistudio.md ~lines 106-155
 */

export const MODE_HANDOFF_SECONDS_PER_TURN = 4.0;
export const MAX_CONCURRENT_TELEGRAPHS = 2;

export const MIHAWK = Object.freeze({
  kind: 'scripted_loss',
  encounterId: 'enc-ba-mihawk-loss',
  allowFlee: false,
  coreMaxHp: 400,
  /** HP never drops below 90%. */
  hpFloorRatio: 0.9,
  patternsRequired: 4,
  patternWindupSec: 1.1,
  patternActiveSec: 0.45,
  patternDamage: 22,
  zoroReviveRatio: 0.3,
  objective: 'Survive. Prove your will.',
  suppressBossKillReward: true,
  patternKinds: Object.freeze(['slash_line', 'wide_cone', 'ring_shockwave', 'cross_slash']),
});

export const KRIEG = Object.freeze({
  kind: 'krieg_armada',
  encounterId: 'enc-ba-krieg-boss',
  allowFlee: false,
  /** ~1.3× Kuro (300) */
  coreMaxHp: 390,
  phase2HpRatio: 0.66,
  phase3HpRatio: 0.33,
  armorStart: 100,
  armorDamageFactor: 0.5,
  bluntArmorMul: 2,
  gasDpsRatio: 0.03,
  gasSafeWedgeAngle: 70,
  gasSafeWedgeBoosted: 110,
  gasWedgeYawSpeedDeg: 12,
  sanjiKickDurationSec: 8,
  galleonBarrageCooldownSec: 14,
  galleonBarrageCooldownTurns: 14 / 4.0,
  galleonRingRadius: 4.5,
  galleonDamage: 20,
  spearWindupSec: 0.7,
  spearActiveSec: 0.3,
  spearDamage: 16,
});

export const SWAP = Object.freeze({
  globalCooldownSeconds: 0.75,
  tagInButton: 'K',
  tagInGamepad: 'R1',
  tagInIsSingleButton: true,
});

export const ARENA = Object.freeze({
  hardRadius: 20,
  center: { x: 0, y: 0, z: 0 },
});

export const PLAYER = Object.freeze({
  maxHp: 100,
  moveSpeed: 7.2,
  attackReach: 2.6,
  attackCooldown: 0.42,
  heavyAttackCooldown: 0.72,
  heavyDamageMul: 1.55,
  jumpImpulse: 9.0,
  gravity: 22,
  dodgeIframeSec: 0.28,
  dodgeCooldownSec: 0.55,
  dodgeSpeed: 16,
});

export const CREW = Object.freeze({
  jahffy: Object.freeze({
    id: 'jahffy',
    name: 'Jahffy',
    style: 'Gomu',
    damageType: 'blunt',
    color: '#e85d5d',
    attackDamage: 14,
  }),
  zoro: Object.freeze({
    id: 'zoro',
    name: 'Zoro',
    style: 'Swords',
    damageType: 'cut',
    color: '#3d9be8',
    attackDamage: 16,
  }),
  usopp: Object.freeze({
    id: 'usopp',
    name: 'Usopp',
    style: 'Sniper',
    damageType: 'pierce',
    color: '#c9a227',
    attackDamage: 10,
  }),
});

export const HINTS = Object.freeze({
  mihawkObjective: 'Survive. Prove your will.',
  mihawkFloor: 'Mihawk will not fall — survive the patterns',
  scarVow: 'Scar cutscene — Zoro stands. Mihawk leaves.',
  armor: 'Armor absorbs — blunt/heavy shreds faster',
  gas: 'MH5 gas — stand in the safe wedge',
  sanjiKick: 'Sanji kicked a canister — wedge widened',
  firstInvalid: 'Damage clamped — Mihawk stays above 90%',
});
