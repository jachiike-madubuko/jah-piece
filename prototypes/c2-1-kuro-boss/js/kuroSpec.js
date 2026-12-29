/**
 * C2-1 Captain Kuro boss — normative fork defaults + constants.
 * Spec: docs/aistudio-prompts/syrup-village-aistudio.md §MECHANICS "Captain Kuro boss"
 * DualSense / swap feel: C2-1 Buggy DualSense + C1-3 tag-in.
 */

/** Seconds per TB turn for OW↔TB timer conversion. */
export const MODE_HANDOFF_SECONDS_PER_TURN = 4.0;

/** Cap concurrent telegraphs so Shakushi stays readable (Buggy fix #4). */
export const MAX_CONCURRENT_TELEGRAPHS = 2;

export const KURO = Object.freeze({
  kind: 'shakushi',
  encounterId: 'enc-sv-kuro-boss',
  allowFlee: false,
  /** ~1.25× Buggy core (240) */
  coreMaxHp: 300,
  phase2HpRatio: 0.66,
  phase3HpRatio: 0.33,
  clawWindupSec: 0.85,
  clawActiveSec: 0.35,
  clawConeAngleDeg: 70,
  clawReach: 5.5,
  clawDamage: 14,
  /** Shakushi dash chain windup (spec: 0.45 s). */
  shakushiWindupSec: 0.45,
  shakushiActiveSec: 0.22,
  shakushiRecoverySec: 0.35,
  shakushiDashLength: 9.5,
  shakushiDamage: 18,
  /** Base dash count per cycle in phase 2; +1 if Usopp plan failed. */
  shakushiChainBase: 3,
  shakushiChainExtraOnPlanFail: 1,
  imageCount: 3,
  feintInvulnSec: 1.1,
  usoppAssistIntervalSuccessSec: 18,
  usoppAssistIntervalFailSec: 26,
  usoppAssistPinSec: 3,
  usoppAssistPinTurns: 3 / 4.0,
  coreAttackDamage: 12,
  coreAttackCooldownSec: 1.5,
});

export const SWAP = Object.freeze({
  globalCooldownSeconds: 0.75,
  tagInButton: 'K',
  tagInGamepad: 'R1',
  tagInIsSingleButton: true,
});

export const ARENA = Object.freeze({
  hardRadius: 22,
  softTetherRadius: 18,
  bossLeashRadius: 10,
  center: { x: 0, y: 0, z: 0 },
});

export const PLAYER = Object.freeze({
  maxHp: 100,
  moveSpeed: 7.4,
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
    attackLabel: 'Gomu Punch',
  }),
  zoro: Object.freeze({
    id: 'zoro',
    name: 'Zoro',
    style: 'Swords',
    damageType: 'cut',
    color: '#3d9be8',
    attackDamage: 16,
    attackLabel: 'Santoryu Slash',
  }),
  usopp: Object.freeze({
    id: 'usopp',
    name: 'Usopp',
    style: 'Sniper',
    damageType: 'pierce',
    color: '#c9a227',
    attackDamage: 10,
    attackLabel: 'Star Shot',
  }),
});

export const HINTS = Object.freeze({
  fakeImage: 'Fake image — no hitbox',
  realOnly: 'Only the real Kuro takes damage',
  glovesOff: 'Gloves off — multi-image feint',
  usoppAssist: 'Usopp pin! Punish window',
  shakushi: 'Shakushi! Short windup — dodge or jump',
  swapPrompt: 'K / R1 — Tag-in swap (0.75s CD)',
  planFail: 'Barricade plan failed — longer phase 2 + slower Usopp assist',
  firstFakeToast: 'That was a fake. Hit the real image only.',
});
