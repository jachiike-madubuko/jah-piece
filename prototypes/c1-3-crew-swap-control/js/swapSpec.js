/**
 * C1-3 Crew Swap Control — normative constants and roster data.
 * Source: docs/product/specs/crew-swap-control.md
 */

export const SWAP = Object.freeze({
  globalCooldownSeconds: 0.75,
  slotDebounceSeconds: 0.15,
  cameraBlendMaxMeters: 6.0,
  cameraBlendSettleMs: 150,
  cameraSettleToleranceMeters: 0.35,
  benchHoldMs: 200,
  tagInWindowSeconds: 0.45,
  tagInDamageMult: 0.7,
  aiHandoffAttackCooldown: 0.35,
  aiEngageFailSeconds: 0.5,
  exploreFollowSoftLeash: 8,
  exploreFollowSprintCatch: 14,
  hitStunQueueSeconds: 0.35,
});

export const ARENA = Object.freeze({
  skirmishCenter: { x: -14, y: 0, z: 0 },
  bossRingCenter: { x: 16, y: 0, z: 0 },
  skirmishRadius: 10,
  bossRingRadius: 9,
  bossDummyScale: 2.4,
  walkBridgeZ: 0,
});

/** Engagement bands from C1-2 kits (meters). */
export const ENGAGEMENT_BAND = Object.freeze({
  'twin-tide-bladesman': { desiredDist: 2.35, kiteFloor: 1.2, band: 'melee' },
  'weather-mage': { desiredDist: 6.5, kiteFloor: 3.5, band: 'mid' },
  'keel-bulwark': { desiredDist: 2.35, kiteFloor: 1.0, band: 'melee' },
  'crows-nest-marksman': { desiredDist: 10, kiteFloor: 6, band: 'long' },
  'hearth-striker': { desiredDist: 2.35, kiteFloor: 1.2, band: 'melee' },
  'tide-mender': { desiredDist: 6.5, kiteFloor: 3.0, band: 'mid' },
});

export const STYLE_COLORS = Object.freeze({
  'twin-tide-bladesman': '#3d9be8',
  'weather-mage': '#9b6dff',
  'keel-bulwark': '#c4a35a',
  'crows-nest-marksman': '#5dcea2',
  'hearth-striker': '#e85d5d',
  'tide-mender': '#5ec8c8',
});

export const STYLE_LABELS = Object.freeze({
  'twin-tide-bladesman': 'Twin-Tide Bladesman',
  'weather-mage': 'Weather Mage',
  'keel-bulwark': 'Keel Bulwark',
  'crows-nest-marksman': "Crow's Nest Marksman",
  'hearth-striker': 'Hearth Striker',
  'tide-mender': 'Tide Mender',
});

/**
 * Tag-in verbs per §4.3 — existing C1-2 kit ids only.
 * slot: K or L; basicFallback used when resource insufficient.
 */
export const TAG_IN_VERBS = Object.freeze({
  'twin-tide-bladesman': {
    slot: 'K',
    powerId: 'pwr-rising-slash',
    name: 'Rising Slash',
    damage: 14,
    resourceCost: 0,
    basicFallback: { powerId: 'pwr-twin-sabre', name: 'Twin Sabre String', damage: 8 },
  },
  'weather-mage': {
    slot: 'K',
    powerId: 'pwr-squall-bolt',
    name: 'Squall Bolt',
    damage: 13,
    resourceCost: 1,
    basicFallback: { powerId: 'pwr-staff-arc', name: 'Staff Arc', damage: 7 },
  },
  'keel-bulwark': {
    slot: 'L',
    powerId: 'pwr-brace-plate',
    name: 'Brace Plate',
    damage: 0,
    resourceCost: 0,
    basicFallback: { powerId: 'pwr-keel-bash', name: 'Keel Bash', damage: 8 },
  },
  'crows-nest-marksman': {
    slot: 'L',
    powerId: 'pwr-hunters-mark',
    name: "Hunter's Mark",
    damage: 0,
    resourceCost: 0,
    basicFallback: { powerId: 'pwr-pinpoint', name: 'Pinpoint', damage: 9 },
  },
  'hearth-striker': {
    slot: 'K',
    powerId: 'pwr-ember-kick',
    name: 'Ember Kick',
    damage: 12,
    resourceCost: 0,
    basicFallback: { powerId: 'pwr-pan-iron-jab', name: 'Pan-Iron Jab', damage: 7 },
  },
  'tide-mender': {
    slot: 'K',
    powerId: 'pwr-triage-dart',
    name: 'Triage Dart',
    damage: 6,
    resourceCost: 1,
    basicFallback: { powerId: 'pwr-scalpel-shot', name: 'Scalpel Shot', damage: 7 },
  },
});

/** Display verbs for HUD (K / L labels). */
export const STYLE_VERBS = Object.freeze({
  'twin-tide-bladesman': { K: 'Rising Slash', L: 'Riposte Stance', classLabel: 'Blades' },
  'weather-mage': { K: 'Squall Bolt', L: 'Foresight Step', classLabel: 'Mage' },
  'keel-bulwark': { K: 'Keel Bash', L: 'Brace Plate', classLabel: 'Bulwark' },
  'crows-nest-marksman': { K: 'Pinpoint', L: "Hunter's Mark", classLabel: 'Marksman' },
  'hearth-striker': { K: 'Ember Kick', L: 'Hot Plate', classLabel: 'Striker' },
  'tide-mender': { K: 'Triage Dart', L: 'Surge Mend', classLabel: 'Mender' },
});

/** Silhouette hints for distinct 3D meshes. */
export const STYLE_SILHOUETTE = Object.freeze({
  'twin-tide-bladesman': 'dual-blade',
  'weather-mage': 'staff-cape',
  'keel-bulwark': 'wide-shield',
  'crows-nest-marksman': 'tall-rifle',
  'hearth-striker': 'pan-compact',
  'tide-mender': 'healer-satchel',
});

/**
 * Proto Active Squad (slots 1–4) + Bench stubs (2).
 * Positions: Active Squad clustered near skirmish; one intentionally ≥6 m for cut tests.
 */
export const PROTO_ROSTER = Object.freeze([
  {
    id: 'crew-twin',
    name: 'Rin',
    styleId: 'twin-tide-bladesman',
    squadSlot: 0,
    bench: false,
    hp: 100,
    maxHp: 100,
    dodgeCharges: 2,
    maxDodgeCharges: 2,
    classResource: 2,
    maxClassResource: 3,
    position: { x: -16, y: 0, z: -2 },
  },
  {
    id: 'crew-mage',
    name: 'Vela',
    styleId: 'weather-mage',
    squadSlot: 1,
    bench: false,
    hp: 90,
    maxHp: 90,
    dodgeCharges: 2,
    maxDodgeCharges: 2,
    classResource: 2,
    maxClassResource: 3,
    position: { x: -12, y: 0, z: 1 },
  },
  {
    id: 'crew-keel',
    name: 'Bram',
    styleId: 'keel-bulwark',
    squadSlot: 2,
    bench: false,
    hp: 140,
    maxHp: 140,
    dodgeCharges: 1,
    maxDodgeCharges: 1,
    classResource: 1,
    maxClassResource: 2,
    position: { x: -14, y: 0, z: 3 },
  },
  {
    id: 'crew-marks',
    name: 'Nest',
    styleId: 'crows-nest-marksman',
    squadSlot: 3,
    bench: false,
    hp: 85,
    maxHp: 85,
    dodgeCharges: 2,
    maxDodgeCharges: 2,
    classResource: 1,
    maxClassResource: 3,
    // Far pad position for ≥6 m hard-cut tests vs slot 0
    position: { x: -8, y: 0, z: -8 },
  },
  {
    id: 'crew-hearth',
    name: 'Cinder',
    styleId: 'hearth-striker',
    squadSlot: null,
    bench: true,
    hp: 95,
    maxHp: 95,
    dodgeCharges: 2,
    maxDodgeCharges: 2,
    classResource: 2,
    maxClassResource: 3,
    position: { x: -18, y: 0, z: 6 },
  },
  {
    id: 'crew-mender',
    name: 'Sal',
    styleId: 'tide-mender',
    squadSlot: null,
    bench: true,
    hp: 100,
    maxHp: 100,
    dodgeCharges: 2,
    maxDodgeCharges: 2,
    classResource: 2,
    maxClassResource: 3,
    position: { x: -20, y: 0, z: 4 },
  },
]);

export const INPUT_BINDINGS = Object.freeze({
  slotKeys: ['Digit1', 'Digit2', 'Digit3', 'Digit4'],
  cycleNext: 'Tab',
  cyclePrev: 'Shift+Tab',
  benchHold: 'Tab',
  lockToggle: 'KeyR',
  jump: 'Space',
  dodge: 'ShiftLeft',
  attackK: 'KeyK',
  attackL: 'KeyL',
  attackJ: 'KeyJ',
  testKo: 'KeyX',
  areaToggle: 'KeyG',
  gamepad: {
    slots: ['dpadUp', 'dpadRight', 'dpadDown', 'dpadLeft'],
    cycleNext: 'RB',
    cyclePrev: 'LB',
    benchHold: 'Back',
  },
});
