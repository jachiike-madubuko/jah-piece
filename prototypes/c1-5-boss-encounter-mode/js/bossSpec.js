/**
 * Vane Titan encounter data seeded from docs/product/specs/boss-encounter-mode.md.
 * Pure data — safe for Node verify.mjs and the browser.
 */

export const HALF_ANGLE = Math.PI * 0.34; // ~61.2° half → ~122.4° was wrong mesh; visual must match 2*half
export const CONE_FULL_ANGLE = HALF_ANGLE * 2;

export const ARENA = Object.freeze({
  softTetherRadius: 22,
  hardRadius: 28,
  bossLeashRadius: 14,
  center: { x: 0, y: 0, z: 0 },
});

export const DODGE = Object.freeze({
  perfectIframeCoreSeconds: 0.28,
  maxIframeSeconds: 0.42,
  recoverySeconds: 0.22,
  staminaCost: 12,
  midAirStaminaCost: 8,
  midAirIframeSeconds: 0.2,
  flipIframeSeconds: 0.32,
  flipRecoverySeconds: 0.28,
  dashDuration: 0.28,
  dashSpeed: 16,
  midAirDashSpeed: 14,
  perfectDodgeStagger: 5,
  perfectDodgeUltimate: 8,
  chargeRechargeMult: 1.15,
});

export const AERIAL = Object.freeze({
  jumpImpulse: 9.2,
  doubleJumpImpulseMult: 0.85,
  gravity: 22,
  ringClearHeight: 1.35, // relative to boss.y
  waveClearHeight: 1.15, // absolute Y above ground
  coneHighClearHeight: 2.4, // relative to boss.y
  midAirHoverGravityMult: 0.35,
  midAirHoverSeconds: 0.15,
});

export const STAGGER = Object.freeze({
  staggerMax: 100,
  breakDurationSeconds: 3.5,
  breakDamageMultiplier: 1.75,
  gains: Object.freeze({
    basicHit: 4,
    signatureHit: 6,
    primerApply: 8,
    detonatorPayoff: 18,
    perfectDodge: 5,
    riposte: 12,
    braceAbsorb: 4,
  }),
});

export const ULTIMATE = Object.freeze({
  max: 100,
  build: Object.freeze({
    perfectDodge: 8,
    basicHit: 3,
    signatureHit: 6,
    detonatorPayoff: 10,
    primerApply: 4,
    breakOpened: 15,
  }),
  cutsceneDurationMin: 2.8,
  cutsceneDurationMax: 4.2,
  inputBinding: 'F',
});

export const CADENCE = Object.freeze({
  minIdleBetweenTelegraphsSeconds: 0.35,
  maxChainedTelegraphs: 2,
  forcedIdleAfterChainSeconds: 0.9,
  punishRecoveryTurnRateMult: 0.4,
  hyperArmorDuringWindupAndActive: true,
});

export const PLAYER = Object.freeze({
  maxHp: 100,
  maxStamina: 100,
  staminaRegenPerSec: 18,
  moveSpeed: 7.2,
  attackReach: 2.4,
  attackDamage: 8,
  attackCooldown: 0.45,
  hitStunSeconds: 0.35,
});

/** Phase thresholds: enter phase when HP/maxHp <= threshold (Phase 1 uses 1.0). */
export const PHASES = Object.freeze([
  Object.freeze({
    index: 1,
    name: 'Iron Wall',
    hpThreshold: 1.0,
    shout: 'The Sea-Gate holds!',
    moveSpeedMult: 1.0,
    telegraphSpeedMult: 1.0,
    floorTint: '#2a4a5c',
    invulnOnEnterSeconds: 0,
    attackPattern: Object.freeze([
      { telegraphId: 'anchor_cleave', weight: 3 },
      { telegraphId: 'citadel_sweep', weight: 1 },
    ]),
  }),
  Object.freeze({
    index: 2,
    name: 'Sea-Gate Overdrive',
    hpThreshold: 0.7,
    shout: 'Iron coats the tide — OVERDRIVE!',
    moveSpeedMult: 1.24,
    telegraphSpeedMult: 0.85,
    floorTint: '#5a4520',
    invulnOnEnterSeconds: 1.2,
    attackPattern: Object.freeze([
      { telegraphId: 'citadel_sweep', weight: 3 },
      { telegraphId: 'shock_band', weight: 2 },
      { telegraphId: 'anchor_cleave', weight: 1 },
    ]),
  }),
  Object.freeze({
    index: 3,
    name: 'Citadel Collapse',
    hpThreshold: 0.35,
    shout: 'The citadel falls with you!',
    moveSpeedMult: 1.35,
    telegraphSpeedMult: 0.75,
    floorTint: '#4a2020',
    invulnOnEnterSeconds: 1.2,
    attackPattern: Object.freeze([
      { telegraphId: 'anchor_cleave', weight: 1 },
      { telegraphId: 'citadel_sweep', weight: 1 },
      { telegraphId: 'shock_band', weight: 1 },
    ]),
  }),
]);

/** Phase-1 baseline timings; phase mult applies to windup. */
export const TELEGRAPHS = Object.freeze({
  anchor_cleave: Object.freeze({
    id: 'anchor_cleave',
    name: 'Anchor Cleave',
    style: 'ring',
    radius: 5.8,
    windupSeconds: 1.1,
    activeSeconds: 0.2,
    recoverySeconds: 0.7,
    damage: 18,
    damageMult: 1.0,
    counterplayHint: 'Dodge through slam or jump clear (Y > boss + 1.35)',
  }),
  citadel_sweep: Object.freeze({
    id: 'citadel_sweep',
    name: 'Citadel Sweep',
    style: 'cone',
    radius: 7.2,
    halfAngle: HALF_ANGLE,
    windupSeconds: 0.95,
    activeSeconds: 0.25,
    recoverySeconds: 0.65,
    damage: 16,
    damageMult: 1.0,
    counterplayHint: 'Sidestep out of sector or high double-jump',
  }),
  shock_band: Object.freeze({
    id: 'shock_band',
    name: 'Shock Band',
    style: 'wave',
    radius: 12,
    bandWidth: 0.9,
    windupSeconds: 1.25,
    activeSeconds: 0.35,
    recoverySeconds: 0.75,
    damage: 14,
    damageMult: 1.0,
    counterplayHint: 'Step inward, i-frame through rim, or jump (Y > 1.15)',
  }),
});

export const VANE = Object.freeze({
  id: 'vane_titan',
  displayName: 'Vane Titan',
  title: 'Iron-Coat Sea-Gate Titan',
  maxHp: 145,
  defense: 6,
  strength: 14,
  speed: 4,
  bodyScale: 1.48,
  coatColor: '#3a4a5c',
  accentColor: '#c9a227',
  auraColor: '#5b8def',
  hurtboxRadius: 0.85,
});

/** Eight style ultimate cutscenes (§4.6). Proto proves the pipeline with all selectable. */
export const ULTIMATE_STYLES = Object.freeze({
  'gale-oathblade': Object.freeze({
    id: 'gale-oathblade',
    label: 'Gale Oathblade',
    fantasy: 'Crew forms a wind-cross; captain oath-smite from above',
    damage: 28,
    stagger: 12,
    duration: 3.2,
    color: 0x6db3ff,
  }),
  'twin-tide-bladesman': Object.freeze({
    id: 'twin-tide-bladesman',
    label: 'Twin-Tide Bladesman',
    fantasy: 'Dual-saber orbit → crest thrust',
    damage: 32,
    stagger: 20,
    duration: 3.4,
    color: 0x5dcea2,
  }),
  'weather-mage': Object.freeze({
    id: 'weather-mage',
    label: 'Weather Mage',
    fantasy: 'Sky opens; lightning pillar on boss',
    damage: 26,
    stagger: 10,
    duration: 3.6,
    color: 0xa78bfa,
  }),
  'hearth-striker': Object.freeze({
    id: 'hearth-striker',
    label: 'Hearth Striker',
    fantasy: 'Flip-kick banquet slam',
    damage: 27,
    stagger: 10,
    duration: 3.0,
    color: 0xe8a838,
  }),
  'keel-bulwark': Object.freeze({
    id: 'keel-bulwark',
    label: 'Keel Bulwark',
    fantasy: 'Barricade catapult / hull-breaker shoulder',
    damage: 24,
    stagger: 15,
    duration: 3.1,
    color: 0x8fa3b8,
  }),
  'tide-mender': Object.freeze({
    id: 'tide-mender',
    label: 'Tide Mender',
    fantasy: 'Surgical flash-step; pressure-point cascade',
    damage: 18,
    stagger: 8,
    duration: 2.9,
    color: 0x5dcea2,
    partyHeal: 14,
  }),
  'crows-nest-marksman': Object.freeze({
    id: 'crows-nest-marksman',
    label: "Crow's Nest Marksman",
    fantasy: "Crow's-nest freeze-frame; gilded piercer",
    damage: 30,
    stagger: 10,
    duration: 3.5,
    color: 0xe8d48a,
  }),
  'shanty-weaver': Object.freeze({
    id: 'shanty-weaver',
    label: 'Shanty Weaver',
    fantasy: 'Crescendo stage lights; sonic chorus',
    damage: 22,
    stagger: 8,
    duration: 3.8,
    color: 0xe85d9a,
  }),
});

export const STYLE_IDS = Object.freeze(Object.keys(ULTIMATE_STYLES));

export function getPhaseForHpRatio(hpRatio) {
  if (hpRatio <= 0.35) return PHASES[2];
  if (hpRatio <= 0.7) return PHASES[1];
  return PHASES[0];
}

export function pickTelegraphId(phase, chainIndex = 0) {
  const pattern = phase.attackPattern;
  if (!pattern?.length) return 'anchor_cleave';
  // Phase 3: alternate strictly ring/cone/wave script
  if (phase.index === 3) {
    const ids = ['anchor_cleave', 'citadel_sweep', 'shock_band'];
    return ids[chainIndex % ids.length];
  }
  let total = 0;
  for (const entry of pattern) total += entry.weight;
  let roll = (chainIndex * 7 + phase.index * 3) % total; // deterministic for verify; game may randomize
  for (const entry of pattern) {
    roll -= entry.weight;
    if (roll < 0) return entry.telegraphId;
  }
  return pattern[0].telegraphId;
}
