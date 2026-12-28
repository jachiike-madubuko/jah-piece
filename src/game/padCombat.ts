/**
 * First combo-slice pad rules: hold-L1 block, a small perfect-parry check,
 * and Ultimate vs Interact routing after those verbs leave Triangle.
 */

export const BLOCK_DAMAGE_MULT = 0.35;
export const PERFECT_PARRY_CHANCE = 0.35;
export const PERFECT_PARRY_WINDOW_SEC = 0.18;

export function resolveHoldBlockHit(params: {
  blocking: boolean;
  blockHeldSeconds: number;
  incomingDamage: number;
  parryRoll: number;
}): { damage: number; perfectParry: boolean } {
  if (!params.blocking || params.incomingDamage <= 0) {
    return { damage: params.incomingDamage, perfectParry: false };
  }
  const inWindow = params.blockHeldSeconds <= PERFECT_PARRY_WINDOW_SEC;
  if (inWindow && params.parryRoll < PERFECT_PARRY_CHANCE) {
    return { damage: 0, perfectParry: true };
  }
  return {
    damage: Math.max(1, Math.round(params.incomingDamage * BLOCK_DAMAGE_MULT)),
    perfectParry: false,
  };
}

export const COMBO_KNOCKUP_LIFT = 2.4;
export const COMBO_KNOCKUP_RANGE_M = 4.2;

export function selectComboKnockUpTarget<T extends { id: string; hp: number; x: number; z: number }>(params: {
  lockOnEnabled: boolean;
  lockedTargetId: string | null;
  living: T[];
  playerPos: { x: number; z: number };
}): T | null {
  const living = params.living.filter((e) => e.hp > 0);
  if (living.length === 0) return null;
  if (params.lockOnEnabled && params.lockedTargetId) {
    const locked = living.find((e) => e.id === params.lockedTargetId);
    if (locked) return locked;
  }
  return living.reduce((best, cur) => {
    const dbest = Math.hypot(best.x - params.playerPos.x, best.z - params.playerPos.z);
    const dcur = Math.hypot(cur.x - params.playerPos.x, cur.z - params.playerPos.z);
    return dcur < dbest ? cur : best;
  }, living[0]);
}

export function canLandComboKnockUp(params: {
  inFight: boolean;
  isGomu: boolean;
  nearestLivingDist: number | null;
}): boolean {
  if (!params.inFight || !params.isGomu) return false;
  if (params.nearestLivingDist === null) return false;
  return params.nearestLivingDist <= COMBO_KNOCKUP_RANGE_M;
}

export function resolveCrossAction(params: {
  grabbing: boolean;
  comboLastHitTime: number;
  now: number;
  comboWindowSec: number;
  canKnockUp?: boolean;
}): 'knockup' | 'sling-launch' | 'jump' {
  if (params.grabbing) return 'sling-launch';
  const inCombo =
    params.comboLastHitTime >= 0 &&
    params.now - params.comboLastHitTime <= params.comboWindowSec;
  if (inCombo && params.canKnockUp) return 'knockup';
  return 'jump';
}

export function routePadUltimateOrInteract(params: {
  ultimatePressed: boolean;
  interactPressed: boolean;
  ultimateReady: boolean;
  keyboardCombined: boolean;
}): { fireUltimate: boolean; fireInteract: boolean } {
  if (params.ultimatePressed && params.ultimateReady) {
    return { fireUltimate: true, fireInteract: false };
  }
  if (params.ultimatePressed && !params.keyboardCombined) {
    return { fireUltimate: false, fireInteract: false };
  }
  if (params.interactPressed || (params.ultimatePressed && params.keyboardCombined)) {
    return { fireUltimate: false, fireInteract: true };
  }
  return { fireUltimate: false, fireInteract: false };
}
