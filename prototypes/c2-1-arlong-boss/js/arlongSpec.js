/**
 * C2-1 Arlong Park boss — enc-ap-arlong-boss + split-duel swap prompts.
 * Spec: docs/aistudio-prompts/arlong-park-aistudio.md ~104-136
 */

export const MODE_HANDOFF_SECONDS_PER_TURN = 4.0;
export const MAX_CONCURRENT_TELEGRAPHS = 2;

export const ARLONG = Object.freeze({
  kind: 'fishman_park',
  encounterId: 'enc-ap-arlong-boss',
  allowFlee: false,
  /** ~1.3× Krieg (390) */
  coreMaxHp: 507,
  phase2HpRatio: 0.66,
  phase3HpRatio: 0.33,
  noseSwordUnbreakable: true,
  noseThrustWindupSec: 0.5,
  noseThrustActiveSec: 0.25,
  noseThrustDamage: 18,
  kiribachiWindupSec: 0.85,
  kiribachiActiveSec: 0.4,
  kiribachiDamage: 16,
  grabWindupSec: 0.9,
  grabDamage: 12,
  waterSlowFactor: 0.75,
  waterDpsRatio: 0.02,
  namiAssistIntervalSec: 20,
  namiAssistDurationSec: 4,
  namiAssistDurationTurns: 4 / 4.0,
  namiExposeDamageMul: 1.4,
  suggestedDamageBonus: 1.15,
});

export const SWAP = Object.freeze({
  globalCooldownSeconds: 0.75,
  tagInButton: 'K',
  tagInGamepad: 'R1',
  tagInIsSingleButton: true,
});

export const ARENA = Object.freeze({ hardRadius: 20, center: { x: 0, y: 0, z: 0 } });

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
  jahffy: Object.freeze({ id: 'jahffy', name: 'Jahffy', style: 'Gomu', damageType: 'blunt', color: '#e85d5d', attackDamage: 14 }),
  zoro: Object.freeze({ id: 'zoro', name: 'Zoro', style: 'Swords', damageType: 'cut', color: '#3d9be8', attackDamage: 16 }),
  nami: Object.freeze({ id: 'nami', name: 'Nami', style: 'Climate', damageType: 'blunt', color: '#f0a040', attackDamage: 12 }),
  usopp: Object.freeze({ id: 'usopp', name: 'Usopp', style: 'Sniper', damageType: 'pierce', color: '#c9a227', attackDamage: 10 }),
  sanji: Object.freeze({ id: 'sanji', name: 'Sanji', style: 'Black Leg', damageType: 'blunt', color: '#e8d070', attackDamage: 15 }),
});

/** Split-duel advice prompts (not locks). */
export const DUEL_PROMPTS = Object.freeze([
  Object.freeze({ id: 'hatchan', label: "Zoro's fight: Hatchan", suggested: 'zoro' }),
  Object.freeze({ id: 'kuroobi', label: "Sanji's fight: Kuroobi", suggested: 'sanji' }),
  Object.freeze({ id: 'chew', label: 'Usopp or Sanji: Chew', suggested: 'usopp' }),
]);

export const HINTS = Object.freeze({
  noseUnbreakable: 'Nose sword cannot be broken',
  water: 'Water slows you — stay shallow or jump',
  namiPin: 'Nami chart pin — +40% damage window',
  swapAdvice: 'Swap prompt is advice, not a lock',
  firstInvalid: 'Nose is unbreakable — hit the body',
});
