/**
 * C2-1 Loguetown — Smoker escape + Reverse Mountain gate teaser.
 * Spec: docs/aistudio-prompts/loguetown-aistudio.md ~102-145 + gate section.
 */

export const MODE_HANDOFF_SECONDS_PER_TURN = 4.0;
export const MAX_CONCURRENT_TELEGRAPHS = 2;

export const SMOKER = Object.freeze({
  kind: 'smoker_escape',
  encounterId: 'enc-lt-smoker-escape',
  objective: 'Escape Smoker. Reach the Merry.',
  smokePassText: 'Your attack passes through smoke!',
  killDisabled: true,
  hpFloorRatio: 0.5,
  coreMaxHp: 400,
  seastoneStunSec: 3,
  seastoneStunTurns: 3 / 4.0,
  escapeTimerSec: 150,
  checkpointCount: 3,
  smokerChaseDamage: 14,
  smokerChaseCooldownSec: 2.2,
  smokerChaseWindupSec: 0.7,
});

export const GATE = Object.freeze({
  beatId: 'beat-lt-rm-teaser',
  title: 'Reverse Mountain',
  minCrewLevel: 12,
  requiredUpgrades: Object.freeze(['upg-reinforced-hull', 'upg-storm-sails']),
  vesselKind: 'going_merry',
  storyFlag: 'rm_story_gate_satisfied',
});

export const SWAP = Object.freeze({
  globalCooldownSeconds: 0.75,
  tagInButton: 'K',
  tagInGamepad: 'R1',
  tagInIsSingleButton: true,
});

export const ARENA = Object.freeze({ hardRadius: 28, center: { x: 0, y: 0, z: 0 } });

export const PLAYER = Object.freeze({
  maxHp: 100,
  moveSpeed: 7.6,
  attackReach: 2.5,
  attackCooldown: 0.42,
  heavyAttackCooldown: 0.7,
  heavyDamageMul: 1.5,
  jumpImpulse: 9,
  gravity: 22,
  dodgeIframeSec: 0.28,
  dodgeCooldownSec: 0.55,
  dodgeSpeed: 16,
});

export const CREW = Object.freeze({
  jahffy: Object.freeze({ id: 'jahffy', name: 'Jahffy', color: '#e85d5d', attackDamage: 14, damageType: 'blunt' }),
  zoro: Object.freeze({ id: 'zoro', name: 'Zoro', color: '#3d9be8', attackDamage: 16, damageType: 'cut' }),
  nami: Object.freeze({ id: 'nami', name: 'Nami', color: '#f0a040', attackDamage: 12, damageType: 'blunt' }),
  usopp: Object.freeze({ id: 'usopp', name: 'Usopp', color: '#c9a227', attackDamage: 10, damageType: 'pierce' }),
  sanji: Object.freeze({ id: 'sanji', name: 'Sanji', color: '#e8d070', attackDamage: 15, damageType: 'blunt' }),
});

/** Escape route checkpoints (world XZ) toward the Merry at pier. */
export const CHECKPOINTS = Object.freeze([
  Object.freeze({ id: 'cp1', label: 'Market', position: { x: 0, y: 0, z: 2 } }),
  Object.freeze({ id: 'cp2', label: 'Alley', position: { x: 6, y: 0, z: -6 } }),
  Object.freeze({ id: 'cp3', label: 'Pier', position: { x: 12, y: 0, z: -14 } }),
]);

export const MERRY = Object.freeze({ position: { x: 14, y: 0, z: -18 } });

export const HINTS = Object.freeze({
  objective: 'Escape Smoker. Reach the Merry.',
  smoke: 'Your attack passes through smoke!',
  seastone: 'Seastone stun — buy time!',
  dragonWind: 'Dragon wind blows the crew to the Merry!',
  escapeOk: 'The crew escapes Loguetown!',
  firstSmoke: 'Smoker is Logia smoke — you cannot kill him. Run!',
});
