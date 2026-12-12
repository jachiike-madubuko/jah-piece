/**
 * Class kit definitions for the C1-2 prototype trio.
 * Kits are keyed by fightingStyle — never by ship role.
 */

export const ROLE_TO_DEFAULT_STYLE = Object.freeze({
  captain: 'gale-oathblade',
  swordsman: 'twin-tide-bladesman',
  navigator: 'weather-mage',
  cook: 'hearth-striker',
  shipwright: 'keel-bulwark',
  doctor: 'tide-mender',
  sniper: 'crows-nest-marksman',
  musician: 'shanty-weaver',
});

export const POWERS = Object.freeze({
  'pwr-twin-sabre': {
    id: 'pwr-twin-sabre',
    name: 'Twin Sabre String',
    kitSlot: 'basic',
    comboTag: null,
    range: 3.2,
    damage: 8,
    openWorld: { cooldownSeconds: 0.35, hitShape: 'meleeArc', resourceGain: 0, vfxKind: 'slash' },
    turnBased: { actionType: 'action', resourceGain: 0 },
  },
  'pwr-rising-slash': {
    id: 'pwr-rising-slash',
    name: 'Rising Slash',
    kitSlot: 'signatureA',
    comboTag: 'detonator',
    range: 3.4,
    damage: 14,
    statusEffect: 'bleeding',
    openWorld: { cooldownSeconds: 2.4, hitShape: 'meleeArc', dashDistance: 2.2, resourceGain: 0, vfxKind: 'slash' },
    turnBased: { actionType: 'action', resourceGain: 0 },
  },
  'pwr-riposte-stance': {
    id: 'pwr-riposte-stance',
    name: 'Riposte Stance',
    kitSlot: 'signatureB',
    comboTag: null,
    range: 0,
    damage: 0,
    statusEffect: 'braced',
    openWorld: { cooldownSeconds: 5.0, hitShape: 'aura', resourceGain: 0, vfxKind: 'guard' },
    turnBased: { actionType: 'bonus', resourceGain: 0 },
  },
  'pwr-twin-eclipse': {
    id: 'pwr-twin-eclipse',
    name: 'Twin Eclipse',
    kitSlot: 'burst',
    comboTag: 'detonator',
    range: 4.5,
    damage: 28,
    resourceCost: 3,
    openWorld: { cooldownSeconds: 10, hitShape: 'thrust', dashDistance: 4.0, resourceCost: 3, vfxKind: 'combo' },
    turnBased: { actionType: 'action', resourceCost: 3 },
  },
  'pwr-flintlock-shot': {
    id: 'pwr-flintlock-shot',
    name: 'Flintlock Shot',
    kitSlot: 'basic',
    comboTag: null,
    range: 9,
    damage: 7,
    openWorld: { cooldownSeconds: 0.55, hitShape: 'projectile', resourceGain: 0, vfxKind: 'energy' },
    turnBased: { actionType: 'action', resourceGain: 0 },
  },
  'pwr-pinpoint-shot': {
    id: 'pwr-pinpoint-shot',
    name: 'Pinpoint Shot',
    kitSlot: 'signatureA',
    comboTag: null,
    range: 10.5,
    damage: 16,
    openWorld: { cooldownSeconds: 2.8, hitShape: 'projectile', resourceGain: 0, vfxKind: 'energy' },
    turnBased: { actionType: 'action', resourceGain: 0 },
  },
  'pwr-hunters-mark': {
    id: 'pwr-hunters-mark',
    name: "Hunter's Mark",
    kitSlot: 'signatureB',
    comboTag: 'primer',
    range: 12,
    damage: 0,
    statusEffect: 'marked',
    openWorld: { cooldownSeconds: 4.5, hitShape: 'projectile', resourceGain: 0, vfxKind: 'energy' },
    turnBased: { actionType: 'bonus', resourceGain: 0 },
  },
  'pwr-gilded-execution': {
    id: 'pwr-gilded-execution',
    name: 'Gilded Execution',
    kitSlot: 'burst',
    comboTag: 'detonator',
    range: 12,
    damage: 32,
    resourceCost: 80,
    openWorld: {
      cooldownSeconds: 12,
      hitShape: 'beam',
      chargeSeconds: 1.2,
      resourceCost: 80,
      vfxKind: 'combo',
    },
    turnBased: { actionType: 'action', resourceCost: 80 },
  },
  'pwr-concertina-bash': {
    id: 'pwr-concertina-bash',
    name: 'Concertina Bash',
    kitSlot: 'basic',
    comboTag: null,
    range: 2.8,
    damage: 5,
    openWorld: { cooldownSeconds: 0.4, hitShape: 'meleeArc', resourceGain: 1, vfxKind: 'hit' },
    turnBased: { actionType: 'action', resourceGain: 1 },
  },
  'pwr-discordant-wave': {
    id: 'pwr-discordant-wave',
    name: 'Discordant Wave',
    kitSlot: 'signatureA',
    comboTag: 'primer',
    range: 6,
    damage: 9,
    statusEffect: 'primed',
    openWorld: { cooldownSeconds: 3.0, hitShape: 'cone', resourceGain: 2, vfxKind: 'energy' },
    turnBased: { actionType: 'action', resourceGain: 2 },
  },
  'pwr-horizon-shanty': {
    id: 'pwr-horizon-shanty',
    name: 'Horizon Shanty',
    kitSlot: 'signatureB',
    comboTag: 'amplifier',
    range: 8,
    damage: 0,
    healAmount: 10,
    statusEffect: 'bolstered',
    resourceCost: 3,
    openWorld: { cooldownSeconds: 5.5, hitShape: 'aura', resourceCost: 3, vfxKind: 'heal' },
    turnBased: { actionType: 'bonus', resourceCost: 3 },
  },
  'pwr-crescendo-chain': {
    id: 'pwr-crescendo-chain',
    name: 'Crescendo Chain',
    kitSlot: 'burst',
    comboTag: 'amplifier',
    range: 8,
    damage: 12,
    statusEffect: 'resonating',
    resourceCost: 6,
    openWorld: { cooldownSeconds: 11, hitShape: 'aoePulse', resourceCost: 6, vfxKind: 'combo' },
    turnBased: { actionType: 'action', resourceCost: 6 },
  },
});

export const CLASS_KITS = Object.freeze({
  'twin-tide-bladesman': {
    id: 'kit-twin-tide-bladesman',
    fightingStyle: 'twin-tide-bladesman',
    displayName: 'Twin-Tide Bladesman',
    bg3Inspiration: 'BG3 Fighter (Battle Master) — Superiority Dice + Riposte',
    engagementBand: 'melee',
    defaultComboTag: 'detonator',
    defaultShipRole: 'swordsman',
    color: '#3d8bfd',
    resource: {
      id: 'focus-edge',
      label: 'Focus Edge',
      kind: 'charges',
      max: 3,
    },
    slots: {
      J: 'pwr-twin-sabre',
      K: 'pwr-rising-slash',
      L: 'pwr-riposte-stance',
      I: 'pwr-twin-eclipse',
    },
  },
  'crows-nest-marksman': {
    id: 'kit-crows-nest-marksman',
    fightingStyle: 'crows-nest-marksman',
    displayName: "Crow's Nest Marksman",
    bg3Inspiration: "BG3 Ranger (Hunter) + Hunter's Mark",
    engagementBand: 'long',
    defaultComboTag: 'primer',
    defaultShipRole: 'sniper',
    color: '#e8a838',
    resource: {
      id: 'stillness-focus',
      label: 'Stillness Focus',
      kind: 'meter',
      max: 100,
      stillnessGainPerSecond: 18,
      highGroundBonusPerSecond: 12,
      moveDrainPerSecond: 28,
    },
    slots: {
      J: 'pwr-flintlock-shot',
      K: 'pwr-pinpoint-shot',
      L: 'pwr-hunters-mark',
      I: 'pwr-gilded-execution',
    },
  },
  'shanty-weaver': {
    id: 'kit-shanty-weaver',
    fightingStyle: 'shanty-weaver',
    displayName: 'Shanty Weaver',
    bg3Inspiration: 'BG3 Bard (College of Lore/Valor) — Inspiration amplify',
    engagementBand: 'aura',
    defaultComboTag: 'amplifier',
    defaultShipRole: 'musician',
    color: '#c45cff',
    resource: {
      id: 'beat-track',
      label: 'Beat Track',
      kind: 'meter',
      max: 8,
      decayPerSecond: 0.35,
    },
    slots: {
      J: 'pwr-concertina-bash',
      K: 'pwr-discordant-wave',
      L: 'pwr-horizon-shanty',
      I: 'pwr-crescendo-chain',
    },
  },
});

export const SLOT_KEYS = ['J', 'K', 'L', 'I'];

/** All eight ship/crew roles from the C1-2 spec. */
export const SHIP_ROLES = Object.freeze([
  'captain',
  'swordsman',
  'navigator',
  'cook',
  'shipwright',
  'doctor',
  'sniper',
  'musician',
]);

/** Fighting styles implemented in this prototype slice. */
export const PROTO_FIGHTING_STYLES = Object.freeze([
  'twin-tide-bladesman',
  'crows-nest-marksman',
  'shanty-weaver',
]);

/**
 * Open-world melee weapon reach profiles for feel-testing.
 * reach = radius units; arcDegrees = forward sweep (thrust uses a narrow cone).
 */
export const WEAPON_TYPES = Object.freeze({
  hand: {
    id: 'hand',
    label: 'Hand / Unarmed',
    reach: 1.6,
    arcDegrees: 140,
    shape: 'arc',
  },
  sword: {
    id: 'sword',
    label: 'Sword',
    reach: 2.8,
    arcDegrees: 100,
    shape: 'arc',
  },
  staff: {
    id: 'staff',
    label: 'Staff',
    reach: 3.6,
    arcDegrees: 120,
    shape: 'arc',
  },
  spear: {
    id: 'spear',
    label: 'Spear',
    reach: 4.6,
    arcDegrees: 40,
    shape: 'thrust',
  },
});

export const AIM_MODES = Object.freeze({
  FREE: 'free-aim',
  LOCK: 'target-lock',
});

export function getKit(fightingStyle) {
  return CLASS_KITS[fightingStyle] ?? null;
}

export function getPower(powerId) {
  return POWERS[powerId] ?? null;
}

export function getSlotPower(fightingStyle, slotKey) {
  const kit = getKit(fightingStyle);
  if (!kit) return null;
  const powerId = kit.slots[slotKey];
  return powerId ? getPower(powerId) : null;
}

export function defaultRoleForStyle(fightingStyle) {
  return getKit(fightingStyle)?.defaultShipRole ?? null;
}

export function isProtoStyle(fightingStyle) {
  return PROTO_FIGHTING_STYLES.includes(fightingStyle);
}

export function isRangedPower(power) {
  if (!power) return false;
  const shape = power.openWorld?.hitShape;
  return shape === 'projectile' || shape === 'beam' || shape === 'cone';
}

export function isMeleePower(power) {
  if (!power) return false;
  const shape = power.openWorld?.hitShape;
  return shape === 'meleeArc' || shape === 'thrust';
}
