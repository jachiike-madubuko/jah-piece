/**
 * Class kit definitions for the C1-2 prototype — all 8 default fighting styles.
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

export const PROTO_FIGHTING_STYLES = Object.freeze([
  'gale-oathblade',
  'twin-tide-bladesman',
  'weather-mage',
  'hearth-striker',
  'keel-bulwark',
  'tide-mender',
  'crows-nest-marksman',
  'shanty-weaver',
]);

export const STYLE_LABELS = Object.freeze({
  'gale-oathblade': 'Gale Oathblade',
  'twin-tide-bladesman': 'Twin-Tide Bladesman',
  'weather-mage': 'Weather Mage',
  'hearth-striker': 'Hearth Striker',
  'keel-bulwark': 'Keel Bulwark',
  'tide-mender': 'Tide Mender',
  'crows-nest-marksman': "Crow's Nest Marksman",
  'shanty-weaver': 'Shanty Weaver',
});

/** Weapon reach profiles (radius). Arc angle comes from strike shape. */
export const WEAPON_TYPES = Object.freeze({
  hand: { id: 'hand', label: 'Hand / Unarmed', reach: 1.6, defaultShape: 'wide' },
  sword: { id: 'sword', label: 'Sword', reach: 2.8, defaultShape: 'wide' },
  staff: { id: 'staff', label: 'Staff', reach: 3.6, defaultShape: 'wide' },
  spear: { id: 'spear', label: 'Spear', reach: 4.6, defaultShape: 'narrow' },
});

/**
 * Strike shapes: wide arc (slash/swing/hook/haymaker) vs narrow cone (pierce/stab/jab).
 * Radius comes from weapon; angle + forward reach bias from shape.
 */
export const STRIKE_SHAPES = Object.freeze({
  wide: {
    id: 'wide',
    label: 'Wide Arc (Slash / Swing / Hook / Haymaker)',
    arcDegrees: 120,
    reachBias: 1.0,
  },
  narrow: {
    id: 'narrow',
    label: 'Narrow Cone (Pierce / Stab / Jab)',
    arcDegrees: 36,
    reachBias: 1.12,
  },
});

export const STRIKE_SHAPE_MODES = Object.freeze({
  AUTO: 'auto',
  WIDE: 'wide',
  NARROW: 'narrow',
});

export const AIM_MODES = Object.freeze({
  FREE: 'free-aim',
  LOCK: 'target-lock',
});

export const POWERS = Object.freeze({
  // --- Gale Oathblade ---
  'pwr-cutlass-gale': {
    id: 'pwr-cutlass-gale',
    name: 'Cutlass Gale-Cut',
    kitSlot: 'basic',
    comboTag: null,
    range: 3.2,
    damage: 9,
    strikeShape: 'wide',
    openWorld: { cooldownSeconds: 0.35, hitShape: 'meleeArc', resourceGain: 8, vfxKind: 'slash' },
    turnBased: { actionType: 'action', resourceGain: 8 },
  },
  'pwr-gale-palm': {
    id: 'pwr-gale-palm',
    name: 'Gale Palm',
    kitSlot: 'signatureA',
    comboTag: 'enabler',
    range: 6.5,
    damage: 14,
    statusEffect: 'stunned',
    aoeRadius: 3.6,
    openWorld: { cooldownSeconds: 2.8, hitShape: 'aoePulse', resourceGain: 12, vfxKind: 'energy' },
    turnBased: { actionType: 'action', resourceGain: 12 },
  },
  'pwr-order-iron-horizon': {
    id: 'pwr-order-iron-horizon',
    name: 'Order: Iron Horizon',
    kitSlot: 'signatureB',
    comboTag: 'amplifier',
    range: 6,
    damage: 0,
    resourceCost: 25,
    statusEffect: 'bolstered',
    openWorld: { cooldownSeconds: 5.0, hitShape: 'aura', resourceCost: 25, vfxKind: 'guard' },
    turnBased: { actionType: 'bonus', resourceCost: 25 },
  },
  'pwr-twin-tide-volley': {
    id: 'pwr-twin-tide-volley',
    name: 'Twin Tide Volley',
    kitSlot: 'burst',
    comboTag: 'amplifier',
    range: 5,
    damage: 22,
    resourceCost: 100,
    statusEffect: 'burning',
    aoeRadius: 4.2,
    openWorld: { cooldownSeconds: 11, hitShape: 'aoePulse', resourceCost: 100, vfxKind: 'combo' },
    turnBased: { actionType: 'action', resourceCost: 100 },
  },

  // --- Twin-Tide Bladesman ---
  'pwr-twin-sabre': {
    id: 'pwr-twin-sabre',
    name: 'Twin Sabre String',
    kitSlot: 'basic',
    comboTag: null,
    range: 3.2,
    damage: 8,
    strikeShape: 'wide',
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
    strikeShape: 'wide',
    openWorld: {
      cooldownSeconds: 2.4,
      hitShape: 'meleeArc',
      dashDistance: 2.2,
      resourceGain: 0,
      vfxKind: 'slash',
    },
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
    strikeShape: 'narrow',
    openWorld: {
      cooldownSeconds: 10,
      hitShape: 'thrust',
      dashDistance: 4.0,
      resourceCost: 3,
      vfxKind: 'combo',
    },
    turnBased: { actionType: 'action', resourceCost: 3 },
  },

  // --- Weather Mage ---
  'pwr-staff-arc': {
    id: 'pwr-staff-arc',
    name: 'Staff Arc',
    kitSlot: 'basic',
    comboTag: null,
    range: 8,
    damage: 7,
    openWorld: { cooldownSeconds: 0.5, hitShape: 'projectile', resourceGain: 0, vfxKind: 'energy' },
    turnBased: { actionType: 'action', resourceGain: 0 },
  },
  'pwr-squall-bolt': {
    id: 'pwr-squall-bolt',
    name: 'Squall Bolt',
    kitSlot: 'signatureA',
    comboTag: 'primer',
    range: 8.5,
    damage: 13,
    resourceCost: 1,
    statusEffect: 'stunned',
    aoeRadius: 3.4,
    openWorld: {
      cooldownSeconds: 2.6,
      hitShape: 'aoePulse',
      resourceCost: 1,
      vfxKind: 'energy',
    },
    turnBased: { actionType: 'action', resourceCost: 1 },
  },
  'pwr-foresight-step': {
    id: 'pwr-foresight-step',
    name: 'Foresight Step',
    kitSlot: 'signatureB',
    comboTag: 'enabler',
    range: 0,
    damage: 0,
    statusEffect: 'bolstered',
    openWorld: {
      cooldownSeconds: 4.0,
      hitShape: 'aura',
      dashDistance: 4.0,
      resourceGain: 0,
      vfxKind: 'dodge',
    },
    turnBased: { actionType: 'bonus', movementGranted: 4 },
  },
  'pwr-charted-tempest': {
    id: 'pwr-charted-tempest',
    name: 'Charted Tempest',
    kitSlot: 'burst',
    comboTag: 'primer',
    range: 9,
    damage: 10,
    resourceCost: 3,
    statusEffect: 'primed',
    aoeRadius: 5,
    openWorld: {
      cooldownSeconds: 12,
      hitShape: 'aoePulse',
      resourceCost: 3,
      vfxKind: 'combo',
    },
    turnBased: { actionType: 'action', resourceCost: 3, placesZoneRadius: 5, placesZoneTurns: 2 },
  },

  // --- Hearth Striker ---
  'pwr-pan-iron-jab': {
    id: 'pwr-pan-iron-jab',
    name: 'Pan-Iron Jab',
    kitSlot: 'basic',
    comboTag: null,
    range: 2.8,
    damage: 7,
    strikeShape: 'narrow',
    openWorld: { cooldownSeconds: 0.32, hitShape: 'thrust', resourceGain: 8, vfxKind: 'hit' },
    turnBased: { actionType: 'action', resourceGain: 8 },
  },
  'pwr-ember-kick': {
    id: 'pwr-ember-kick',
    name: 'Ember Kick',
    kitSlot: 'signatureA',
    comboTag: 'primer',
    range: 3.0,
    damage: 14,
    statusEffect: 'burning',
    strikeShape: 'wide',
    openWorld: {
      cooldownSeconds: 2.5,
      hitShape: 'meleeArc',
      resourceGain: 15,
      vfxKind: 'slash',
    },
    turnBased: { actionType: 'action', resourceGain: 15 },
  },
  'pwr-galley-tonic': {
    id: 'pwr-galley-tonic',
    name: 'Galley Tonic',
    kitSlot: 'signatureB',
    comboTag: null,
    range: 5,
    damage: 0,
    healAmount: 18,
    resourceCost: 20,
    openWorld: { cooldownSeconds: 5.0, hitShape: 'projectile', resourceCost: 20, vfxKind: 'heal' },
    turnBased: { actionType: 'bonus', resourceCost: 20 },
  },
  'pwr-banquet-break': {
    id: 'pwr-banquet-break',
    name: 'Banquet Break',
    kitSlot: 'burst',
    comboTag: 'amplifier',
    range: 3.5,
    damage: 12,
    resourceCost: 60,
    healAmount: 8,
    aoeRadius: 3.5,
    strikeShape: 'wide',
    openWorld: {
      cooldownSeconds: 10,
      hitShape: 'aoePulse',
      resourceCost: 60,
      vfxKind: 'combo',
    },
    turnBased: { actionType: 'action', resourceCost: 60 },
  },

  // --- Keel Bulwark ---
  'pwr-halberd-drive': {
    id: 'pwr-halberd-drive',
    name: 'Halberd Drive',
    kitSlot: 'basic',
    comboTag: null,
    range: 3.6,
    damage: 11,
    strikeShape: 'narrow',
    openWorld: { cooldownSeconds: 0.55, hitShape: 'thrust', resourceGain: 0, vfxKind: 'slash' },
    turnBased: { actionType: 'action', resourceGain: 0 },
  },
  'pwr-hull-breaker': {
    id: 'pwr-hull-breaker',
    name: 'Hull Breaker',
    kitSlot: 'signatureA',
    comboTag: 'enabler',
    range: 3.0,
    damage: 18,
    statusEffect: 'stunned',
    aoeRadius: 3.0,
    strikeShape: 'wide',
    openWorld: { cooldownSeconds: 3.2, hitShape: 'aoePulse', resourceGain: 0, vfxKind: 'hit' },
    turnBased: { actionType: 'action', resourceGain: 0 },
  },
  'pwr-brace-plate': {
    id: 'pwr-brace-plate',
    name: 'Brace Plate',
    kitSlot: 'signatureB',
    comboTag: 'enabler',
    range: 0,
    damage: 0,
    statusEffect: 'braced',
    openWorld: { cooldownSeconds: 5.5, hitShape: 'aura', resourceGain: 0, vfxKind: 'guard' },
    turnBased: { actionType: 'bonus', resourceGain: 0 },
  },
  'pwr-drydock-barricade': {
    id: 'pwr-drydock-barricade',
    name: 'Drydock Barricade',
    kitSlot: 'burst',
    comboTag: 'amplifier',
    range: 4,
    damage: 0,
    resourceCost: 80,
    statusEffect: 'guarded',
    openWorld: {
      cooldownSeconds: 12,
      hitShape: 'aoePulse',
      resourceCost: 80,
      vfxKind: 'guard',
    },
    turnBased: { actionType: 'action', resourceCost: 80, spawnsCover: true },
  },

  // --- Tide Mender ---
  'pwr-scalpel-shot': {
    id: 'pwr-scalpel-shot',
    name: 'Scalpel Shot',
    kitSlot: 'basic',
    comboTag: null,
    range: 6.5,
    damage: 6,
    openWorld: { cooldownSeconds: 0.45, hitShape: 'projectile', resourceGain: 0, vfxKind: 'energy' },
    turnBased: { actionType: 'action', resourceGain: 0 },
  },
  'pwr-triage-dart': {
    id: 'pwr-triage-dart',
    name: 'Triage Dart',
    kitSlot: 'signatureA',
    comboTag: 'enabler',
    range: 7,
    damage: 0,
    healAmount: 12,
    resourceCost: 1,
    openWorld: { cooldownSeconds: 3.5, hitShape: 'projectile', resourceCost: 1, vfxKind: 'heal' },
    turnBased: { actionType: 'bonus', resourceCost: 1 },
  },
  'pwr-nerve-pinch': {
    id: 'pwr-nerve-pinch',
    name: 'Nerve Pinch',
    kitSlot: 'signatureB',
    comboTag: null,
    range: 2.5,
    damage: 8,
    statusEffect: 'stunned',
    strikeShape: 'narrow',
    openWorld: { cooldownSeconds: 3.0, hitShape: 'thrust', resourceGain: 0, vfxKind: 'hit' },
    turnBased: { actionType: 'action', resourceGain: 0 },
  },
  'pwr-field-surgery': {
    id: 'pwr-field-surgery',
    name: 'Field Surgery Protocol',
    kitSlot: 'burst',
    comboTag: 'amplifier',
    range: 8,
    damage: 0,
    healAmount: 36,
    resourceCost: 3,
    openWorld: {
      cooldownSeconds: 14,
      hitShape: 'aura',
      chargeSeconds: 1.4,
      resourceCost: 3,
      vfxKind: 'heal',
    },
    turnBased: { actionType: 'action', resourceCost: 3 },
  },

  // --- Crow's Nest Marksman ---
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

  // --- Shanty Weaver ---
  'pwr-concertina-bash': {
    id: 'pwr-concertina-bash',
    name: 'Concertina Bash',
    kitSlot: 'basic',
    comboTag: null,
    range: 2.8,
    damage: 5,
    strikeShape: 'wide',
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
  'gale-oathblade': {
    id: 'kit-gale-oathblade',
    fightingStyle: 'gale-oathblade',
    displayName: 'Gale Oathblade',
    bg3Inspiration: 'BG3 Paladin (Oath of Vengeance)',
    engagementBand: 'mid',
    defaultComboTag: 'amplifier',
    defaultShipRole: 'captain',
    preferredWeapon: 'sword',
    color: '#5ec8ff',
    resource: { id: 'command-meter', label: 'Command Meter', kind: 'meter', max: 100 },
    slots: {
      J: 'pwr-cutlass-gale',
      K: 'pwr-gale-palm',
      L: 'pwr-order-iron-horizon',
      I: 'pwr-twin-tide-volley',
    },
  },
  'twin-tide-bladesman': {
    id: 'kit-twin-tide-bladesman',
    fightingStyle: 'twin-tide-bladesman',
    displayName: 'Twin-Tide Bladesman',
    bg3Inspiration: 'BG3 Fighter (Battle Master)',
    engagementBand: 'melee',
    defaultComboTag: 'detonator',
    defaultShipRole: 'swordsman',
    preferredWeapon: 'sword',
    color: '#3d8bfd',
    resource: { id: 'focus-edge', label: 'Focus Edge', kind: 'charges', max: 3 },
    slots: {
      J: 'pwr-twin-sabre',
      K: 'pwr-rising-slash',
      L: 'pwr-riposte-stance',
      I: 'pwr-twin-eclipse',
    },
  },
  'weather-mage': {
    id: 'kit-weather-mage',
    fightingStyle: 'weather-mage',
    displayName: 'Weather Mage',
    bg3Inspiration: 'BG3 Sorcerer (Storm Sorcery)',
    engagementBand: 'skirmish',
    defaultComboTag: 'primer',
    defaultShipRole: 'navigator',
    preferredWeapon: 'staff',
    color: '#7ad0ff',
    resource: {
      id: 'barometer',
      label: 'Barometer',
      kind: 'charges',
      max: 4,
      regenPerTurn: 1,
    },
    slots: {
      J: 'pwr-staff-arc',
      K: 'pwr-squall-bolt',
      L: 'pwr-foresight-step',
      I: 'pwr-charted-tempest',
    },
  },
  'hearth-striker': {
    id: 'kit-hearth-striker',
    fightingStyle: 'hearth-striker',
    displayName: 'Hearth Striker',
    bg3Inspiration: 'BG3 Monk (Open Hand)',
    engagementBand: 'melee',
    defaultComboTag: 'primer',
    defaultShipRole: 'cook',
    preferredWeapon: 'hand',
    color: '#ff8a4c',
    resource: { id: 'heat', label: 'Heat', kind: 'meter', max: 100 },
    slots: {
      J: 'pwr-pan-iron-jab',
      K: 'pwr-ember-kick',
      L: 'pwr-galley-tonic',
      I: 'pwr-banquet-break',
    },
  },
  'keel-bulwark': {
    id: 'kit-keel-bulwark',
    fightingStyle: 'keel-bulwark',
    displayName: 'Keel Bulwark',
    bg3Inspiration: 'BG3 Barbarian (Wildheart)',
    engagementBand: 'melee',
    defaultComboTag: 'enabler',
    defaultShipRole: 'shipwright',
    preferredWeapon: 'spear',
    color: '#c4a574',
    resource: { id: 'brace-integrity', label: 'Brace Integrity', kind: 'meter', max: 100 },
    slots: {
      J: 'pwr-halberd-drive',
      K: 'pwr-hull-breaker',
      L: 'pwr-brace-plate',
      I: 'pwr-drydock-barricade',
    },
  },
  'tide-mender': {
    id: 'kit-tide-mender',
    fightingStyle: 'tide-mender',
    displayName: 'Tide Mender',
    bg3Inspiration: 'BG3 Cleric (Life Domain)',
    engagementBand: 'mid',
    defaultComboTag: 'enabler',
    defaultShipRole: 'doctor',
    preferredWeapon: 'hand',
    color: '#6fd3b0',
    resource: { id: 'triage', label: 'Triage Charges', kind: 'charges', max: 3 },
    slots: {
      J: 'pwr-scalpel-shot',
      K: 'pwr-triage-dart',
      L: 'pwr-nerve-pinch',
      I: 'pwr-field-surgery',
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
    preferredWeapon: 'hand',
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
    bg3Inspiration: 'BG3 Bard (College of Lore/Valor)',
    engagementBand: 'aura',
    defaultComboTag: 'amplifier',
    defaultShipRole: 'musician',
    preferredWeapon: 'staff',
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

export function resolvePowerStrikeShape(power) {
  if (power?.strikeShape === 'wide' || power?.strikeShape === 'narrow') return power.strikeShape;
  if (power?.openWorld?.hitShape === 'thrust') return 'narrow';
  if (power?.openWorld?.hitShape === 'meleeArc') return 'wide';
  return 'wide';
}

/**
 * Combine weapon reach with strike shape (or HUD override).
 * mode: 'auto' | 'wide' | 'narrow'
 */
export function resolveStrikeProfile(weaponTypeId, strikeShapeMode, power = null) {
  const weapon = WEAPON_TYPES[weaponTypeId] || WEAPON_TYPES.sword;
  let shapeId = STRIKE_SHAPE_MODES.WIDE;
  if (strikeShapeMode === STRIKE_SHAPE_MODES.WIDE || strikeShapeMode === 'wide') {
    shapeId = 'wide';
  } else if (strikeShapeMode === STRIKE_SHAPE_MODES.NARROW || strikeShapeMode === 'narrow') {
    shapeId = 'narrow';
  } else if (power) {
    shapeId = resolvePowerStrikeShape(power);
  } else {
    shapeId = weapon.defaultShape || 'wide';
  }
  const shape = STRIKE_SHAPES[shapeId] || STRIKE_SHAPES.wide;
  return {
    weaponTypeId: weapon.id,
    strikeShapeId: shape.id,
    reach: weapon.reach * shape.reachBias,
    arcDegrees: shape.arcDegrees,
    weaponReach: weapon.reach,
    reachBias: shape.reachBias,
    label: `${weapon.label} · ${shape.id === 'wide' ? 'Wide Arc' : 'Narrow Cone'}`,
  };
}
