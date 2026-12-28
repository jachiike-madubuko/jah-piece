/**
 * C2-1 Buggy Chop-Chop Boss — normative fork defaults + constants.
 * Spec: docs/product/arcs/romance-dawn-orange-town.md §8.4 / §8.4.1 / §11.6
 * Swap feel: C1-3 patterns (0.75s cooldown, single-button tag-in).
 */

/** Seconds per TB turn for OW↔TB timer conversion (C1-5 §4.5 / §8.4.1). */
export const MODE_HANDOFF_SECONDS_PER_TURN = 4.0;

export const CHOP = Object.freeze({
  kind: 'bara_bara',
  cutImmune: true,
  cutBuildsStagger: false,
  allowFlee: false,
  /** Fork default: 4 detachable parts (2 hands, 2 feet). Head stays with core. */
  detachablePartCount: 4,
  reassemblyDurationSec: 12,
  reassemblyDurationTurns: 3, // 12 / 4.0
  /** Nami bind — player button (fork default). */
  bindDurationSec: 6,
  bindCooldownSec: 15,
  bindDurationTurns: 1.5, // 6 / 4.0
  coreMaxHp: 240,
  partMaxHp: 40,
  phase2HpRatio: 0.7,
  buggyBallWindupSec: 1.35,
  buggyBallActiveSec: 0.55,
  buggyBallRecoverySec: 0.9,
  buggyBallRadius: 7.5,
  partAttackCooldownSec: 2.4,
  partTelegraphWindupSec: 0.7,
  partTelegraphActiveSec: 0.35,
  partAttackReach: 2.2,
  partAttackDamage: 8,
  coreAttackDamage: 12,
  coreAttackCooldownSec: 1.6,
});

/** C1-3-aligned swap: 0.75s global cooldown; tag-in is ONE button (K / R1). */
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
  jumpImpulse: 9.0,
  gravity: 22,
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
    cutHint: "Blades won't finish him",
  }),
});

/** Detachable parts for fork default (head stays on core). */
export const PART_DEFS = Object.freeze([
  Object.freeze({ id: 'part-left-hand', kind: 'hand', label: 'L Hand', offset: [-1.4, 1.1, 0.2] }),
  Object.freeze({ id: 'part-right-hand', kind: 'hand', label: 'R Hand', offset: [1.4, 1.1, 0.2] }),
  Object.freeze({ id: 'part-left-foot', kind: 'foot', label: 'L Foot', offset: [-0.55, 0.2, 0.15] }),
  Object.freeze({ id: 'part-right-foot', kind: 'foot', label: 'R Foot', offset: [0.55, 0.2, 0.15] }),
]);

export const CORE_PART_ID = 'part-core';

export const HINTS = Object.freeze({
  cutImmune: "Blades won't finish him",
  swapPrompt: 'K / R1 — Tag-in swap (0.75s CD)',
  bindPrompt: 'N — Nami Bind (6s / 15s CD)',
  bluntPrompt: 'Jahffy Gomu deals full blunt damage',
});
