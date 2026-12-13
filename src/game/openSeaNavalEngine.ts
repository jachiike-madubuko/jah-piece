/**
 * ============================================================================
 * BLACK FLAG SEAMLESS OPEN-WORLD NAVAL COMBAT & 6DOF HYDRODYNAMICS ENGINE
 * ============================================================================
 * Pure, decoupled simulation engine covering:
 *  - Module 1: 6DOF Hydrodynamics (Added Mass, Wave Encounter Frequency ω_e,
 *              Buoyancy Restoring Forces on Heave/Roll/Pitch, 4 Sail Gears,
 *              Travel-Sail Combat Lockout, Tactical Pivot U-Turn)
 *  - Module 2: Vessel Taxonomy (Schooner, Brig, Frigate, Man-o'-War, Legendary),
 *              Brace Mitigation on Orange Deck Glow, 1% Red Disabled State +
 *              Floating Anchor Icon vs. Overkill Sinking (-50% Plunder Penalty)
 *  - Module 3: Camera-Aimed Directional Weaponry (Port/Starboard Broadsides &
 *              Heavy Shot, Bow Chain-Shot/Double Shot, Stern Fire Barrels,
 *              Overhead Mortar, Precision Swivel Weak-Spot & Barrel Intercept)
 *  - Module 4: Grapple Validation, Boarding Carryover & Post-Capture Settlement
 *              (Repair Vessel, Send to Fleet, Lower Wanted Level + Captain's Lockbox)
 *  - Module 6: 4-Tier Wanted Level & Pirate Hunter Escalation State Machine
 */

import { CrewMemberData, IslandData, WeatherState } from '../data/schema';
import { ComputedShipyardProfile } from './harbourmasterTechTree';
import { SUNCREST_WORLD_BOUNDS } from './worldMath';

// ======================== MODULE 1: HYDRODYNAMICS ========================

export type SailGear = 'stopped' | 'half' | 'full' | 'travel';
export type WaveSeaRegime = 'head' | 'bow' | 'beam' | 'quartering' | 'following';
export type WeaponSector = 'bow' | 'port' | 'starboard' | 'stern';
export type NavalFiringOption = 'bow' | 'starboard' | 'port' | 'stern' | 'mortar';
export type BlackFlagShipClass = 'schooner' | 'brig' | 'frigate' | 'man-o-war' | 'legendary';
export type PostBoardingResolution = 'repair' | 'fleet' | 'lower-wanted';

export const NAVAL_FIRING_CYCLE: NavalFiringOption[] = ['bow', 'starboard', 'port', 'stern', 'mortar'];

export function cycleNavalFiringOption(current: NavalFiringOption): NavalFiringOption {
  const idx = NAVAL_FIRING_CYCLE.indexOf(current);
  return NAVAL_FIRING_CYCLE[(idx + 1) % NAVAL_FIRING_CYCLE.length];
}

export function getActiveNavalFiringOption(state: Pick<OpenSeaNavalState, 'activeSector' | 'mortarAimActive'>): NavalFiringOption {
  return state.mortarAimActive ? 'mortar' : state.activeSector;
}

export function applyNavalFiringOption(
  state: OpenSeaNavalState,
  option: NavalFiringOption,
): OpenSeaNavalState {
  const labels: Record<NavalFiringOption, string> = {
    bow: 'Bow Front Chasers (Chain / Double Shot)',
    starboard: 'Starboard Right Broadside Battery',
    port: 'Port Left Broadside Battery',
    stern: 'Stern Fire Barrels',
    mortar: 'Overhead Mortar Artillery',
  };
  if (option === 'mortar') {
    return {
      ...state,
      mortarAimActive: true,
      manualWeaponLock: true,
      log: appendSeaLog(state.log, `[K] Switched firing station → ${labels[option]}`, 'info'),
    };
  }
  return {
    ...state,
    activeSector: option,
    mortarAimActive: false,
    manualWeaponLock: true,
    log: appendSeaLog(state.log, `[K] Switched firing station → ${labels[option]}`, 'info'),
  };
}

// ======================== CAMPAIGN PACING & RESPAWN CONSTANTS ========================

/** Campaign-balanced open-sea timers so naval encounters feel meaningful rather than endless */
export const CAMPAIGN_HUNTER_INITIAL_DELAY_SEC = 95;
export const CAMPAIGN_HUNTER_RESPAWN_COOLDOWN_SEC = 180;
export const CAMPAIGN_HUNTER_RETRY_DELAY_SEC = 75;
export const CAMPAIGN_POST_BATTLE_GRACE_SEC = 120;
export const CAMPAIGN_PATROL_INTERCEPT_COOLDOWN_SEC = 180;

// ======================== CREW NAVAL BATTLE ASSISTS & WIND/CURRENTS ========================

export interface OceanCurrentLane {
  id: string;
  name: string;
  /** World XZ waypoints forming a directional sea current jetstream */
  points: Array<{ x: number; z: number }>;
  /** Normalized stream direction vector */
  dirX: number;
  dirZ: number;
  width: number;
  speedBonusKnots: number;
}

export const OCEAN_CURRENT_LANES: OceanCurrentLane[] = [
  {
    id: 'current-windward-east',
    name: 'Windward Tailwind Stream',
    points: [
      { x: 138, z: 62 },
      { x: 245, z: 2 },
      { x: 345, z: -75 },
    ],
    dirX: 0.87,
    dirZ: -0.49,
    width: 24,
    speedBonusKnots: 6,
  },
  {
    id: 'current-coral-west',
    name: 'Coral Drift Current',
    points: [
      { x: -138, z: 56 },
      { x: -248, z: -2 },
      { x: -345, z: -82 },
    ],
    dirX: -0.86,
    dirZ: -0.51,
    width: 24,
    speedBonusKnots: 6,
  },
  {
    id: 'current-northern-gale',
    name: 'Suncrest Northern Jetstream',
    points: [
      { x: -230, z: -385 },
      { x: -110, z: -455 },
      { x: 118, z: -460 },
      { x: 255, z: -395 },
    ],
    dirX: 0.96,
    dirZ: -0.26,
    width: 26,
    speedBonusKnots: 8,
  },
  {
    id: 'current-citadel-return',
    name: 'Ironwatch Southbound Race',
    points: [
      { x: 215, z: -535 },
      { x: 180, z: -390 },
      { x: 148, z: -235 },
    ],
    dirX: -0.23,
    dirZ: 0.97,
    width: 24,
    speedBonusKnots: 7,
  },
  {
    id: 'current-abyss-outer',
    name: 'Horizon Frontier Slipstream',
    points: [
      { x: -235, z: -310 },
      { x: -220, z: -445 },
      { x: -165, z: -555 },
    ],
    dirX: 0.21,
    dirZ: -0.98,
    width: 26,
    speedBonusKnots: 8,
  },
];

export interface WindAndCurrentSample {
  windDirRad: number;
  windSpeedKnots: number;
  windCardinal: string;
  activeCurrent: OceanCurrentLane | null;
  currentSpeedBonusKnots: number;
  currentSurgeBoost: number;
  currentDirX: number;
  currentDirZ: number;
}

function pointToSegmentDistanceSq(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number,
): number {
  const vx = bx - ax;
  const vz = bz - az;
  const lenSq = vx * vx + vz * vz;
  if (lenSq < 0.0001) return (px - ax) * (px - ax) + (pz - az) * (pz - az);
  const t = clamp(((px - ax) * vx + (pz - az) * vz) / lenSq, 0, 1);
  const projX = ax + vx * t;
  const projZ = az + vz * t;
  return (px - projX) * (px - projX) + (pz - projZ) * (pz - projZ);
}

/** Samples live Suncrest Sea prevailing wind direction and whether Dawnbreaker is inside a Sea Current Jetstream */
export function sampleWindAndSeaCurrent(
  x: number,
  z: number,
  elapsedSec: number,
  weather: WeatherState = 'clear',
): WindAndCurrentSample {
  // Slowly oscillating trade wind across Suncrest Sea
  const windDirRad = normalizeAngleRad(0.72 + Math.sin(elapsedSec * 0.018) * 0.28);
  const windSpeedKnots =
    weather === 'squall' ? 24 : weather === 'breezy' ? 16 : weather === 'fog' ? 7 : 12;
  const deg = (((windDirRad * 180) / Math.PI) + 360) % 360;
  const cardinals = ['S', 'SE', 'E', 'NE', 'N', 'NW', 'W', 'SW'];
  const windCardinal = cardinals[Math.round(deg / 45) % 8];

  let activeCurrent: OceanCurrentLane | null = null;
  for (const lane of OCEAN_CURRENT_LANES) {
    const halfW = lane.width * 0.55;
    const halfWSq = halfW * halfW;
    for (let i = 0; i < lane.points.length - 1; i++) {
      const a = lane.points[i];
      const b = lane.points[i + 1];
      if (pointToSegmentDistanceSq(x, z, a.x, a.z, b.x, b.z) <= halfWSq) {
        activeCurrent = lane;
        break;
      }
    }
    if (activeCurrent) break;
  }

  return {
    windDirRad,
    windSpeedKnots,
    windCardinal,
    activeCurrent,
    currentSpeedBonusKnots: activeCurrent ? activeCurrent.speedBonusKnots : 0,
    currentSurgeBoost: activeCurrent ? activeCurrent.speedBonusKnots * 0.72 : 0,
    currentDirX: activeCurrent ? activeCurrent.dirX : 0,
    currentDirZ: activeCurrent ? activeCurrent.dirZ : 0,
  };
}

export interface CrewNavalStationBadge {
  id: string;
  crewName: string;
  station: string;
  perk: string;
}

export interface CrewNavalAssists {
  reloadMultiplier: number; // < 1.0 = faster reload
  sniperActive: boolean;
  spreadMultiplier: number; // < 1.0 = tighter accuracy
  projectileSpeedMultiplier: number;
  projectileRangeMultiplier: number;
  longRangeDamageBonusPct: number;
  swivelRangeBonus: number;
  helmsmanActive: boolean;
  helmsmanName: string | null;
  turnAuthorityMultiplier: number;
  pivotBoostMultiplier: number;
  swayDampingMultiplier: number;
  navigatorActive: boolean;
  revealsWindAndCurrents: boolean;
  currentBoostMultiplier: number;
  tailwindSpeedMultiplier: number;
  shipwrightActive: boolean;
  ramRecoilReduction: number;
  braceMitigationBonus: number;
  stationBadges: CrewNavalStationBadge[];
}

/**
 * Computes active naval battle bonuses contributed by recruited crew members aboard Dawnbreaker:
 *  - Crew / Gunners (Swordsman, Musician, Captain, crew size): faster cannon & bow reload
 *  - Sniper (Flint Hawkeye): tighter volley spread, longer range, +28% long-range accuracy damage, longer Swivel lock
 *  - Helmsman (dedicated helmsman role OR crew assigned to the Helm): +32% rudder turning authority & sharper U-turn pivots
 *  - Navigator (Mira Solis): reveals Wind & Sea Currents on the World Map/Minimap & 3D ocean + amplifies current speed boost
 *  - Shipwright / Cook / Doctor: ram armor recoil reduction & stronger Brace mitigation
 */
export function computeCrewNavalAssists(
  crew: CrewMemberData[],
  assignedHelmsmanId?: string | null,
): CrewNavalAssists {
  const recruited = crew.filter((c) => c.recruited);
  const sniper = recruited.find((c) => c.role === 'sniper') ?? null;
  const navigator = recruited.find((c) => c.role === 'navigator') ?? null;
  const shipwright = recruited.find((c) => c.role === 'shipwright') ?? null;
  const swordsman = recruited.find((c) => c.role === 'swordsman') ?? null;
  const musician = recruited.find((c) => c.role === 'musician') ?? null;
  const cookOrDoctor = recruited.find((c) => c.role === 'cook' || c.role === 'doctor') ?? null;
  const dedicatedHelmsman = recruited.find((c) => c.role === 'helmsman') ?? null;
  const assignedHelmCrew = assignedHelmsmanId
    ? recruited.find((c) => c.id === assignedHelmsmanId) ?? null
    : null;
  // Auto-man the wheel if a dedicated helmsman is aboard, or if player assigned one, or if >= 3 crew are aboard
  const helmsmanCrew = dedicatedHelmsman ?? assignedHelmCrew ?? null;
  const helmsmanActive = Boolean(helmsmanCrew);

  // Crew reload assist: every extra recruited deckhand + gunnery/musician specialists speed reloads (capped at 38% faster)
  let reloadReduction = Math.min(0.18, Math.max(0, recruited.length - 1) * 0.045);
  if (swordsman) reloadReduction += 0.08;
  if (musician) reloadReduction += 0.09;
  const reloadMultiplier = Number(clamp(1 - reloadReduction, 0.62, 1.0).toFixed(2));

  const stationBadges: CrewNavalStationBadge[] = [];
  if (reloadReduction >= 0.04) {
    const loader = musician?.name ?? swordsman?.name ?? 'Deck Crew';
    stationBadges.push({
      id: 'reload',
      crewName: loader.split(' ')[0],
      station: 'Gunnery',
      perk: `-${Math.round((1 - reloadMultiplier) * 100)}% Reload`,
    });
  }
  if (sniper) {
    stationBadges.push({
      id: 'sniper',
      crewName: sniper.name.split(' ')[0],
      station: 'Sniper',
      perk: '+35% Range · Tight Aim',
    });
  }
  if (helmsmanCrew) {
    stationBadges.push({
      id: 'helm',
      crewName: helmsmanCrew.name.split(' ')[0],
      station: 'Helmsman',
      perk: '+32% Turn Agility',
    });
  }
  if (navigator) {
    stationBadges.push({
      id: 'navigator',
      crewName: navigator.name.split(' ')[0],
      station: 'Navigator',
      perk: 'Wind & Sea Currents',
    });
  }
  if (shipwright) {
    stationBadges.push({
      id: 'shipwright',
      crewName: shipwright.name.split(' ')[0],
      station: 'Shipwright',
      perk: '-25% Ram Recoil',
    });
  }
  if (cookOrDoctor) {
    stationBadges.push({
      id: 'brace',
      crewName: cookOrDoctor.name.split(' ')[0],
      station: cookOrDoctor.role === 'cook' ? 'Galley' : 'Surgeon',
      perk: '+7% Brace Guard',
    });
  }

  return {
    reloadMultiplier,
    sniperActive: Boolean(sniper),
    spreadMultiplier: sniper ? 0.48 : 1.0,
    projectileSpeedMultiplier: sniper ? 1.24 : 1.0,
    projectileRangeMultiplier: sniper ? 1.35 : 1.0,
    longRangeDamageBonusPct: sniper ? 28 : 0,
    swivelRangeBonus: sniper ? 24 : 0,
    helmsmanActive,
    helmsmanName: helmsmanCrew?.name ?? null,
    turnAuthorityMultiplier: helmsmanActive ? 1.32 : 1.0,
    pivotBoostMultiplier: helmsmanActive ? 1.22 : 1.0,
    swayDampingMultiplier: helmsmanActive ? 1.28 : 1.0,
    navigatorActive: Boolean(navigator),
    revealsWindAndCurrents: Boolean(navigator),
    currentBoostMultiplier: navigator ? 1.45 : 1.0,
    tailwindSpeedMultiplier: navigator ? 1.14 : 1.0,
    shipwrightActive: Boolean(shipwright),
    ramRecoilReduction: shipwright ? 0.25 : 0,
    braceMitigationBonus: cookOrDoctor ? 0.07 : 0,
    stationBadges,
  };
}

export interface HydrodynamicsBody {
  x: number;
  z: number;
  yaw: number;
  surgeSpeed: number; // U (m/s scaled)
  swaySpeed: number; // lateral drift (zero static restoring c_22 = 0)
  yawRate: number; // rad/s (zero static restoring c_66 = 0)
  heave: number; // x_3 vertical displacement
  heaveVel: number;
  roll: number; // x_4 longitudinal axis rotation (rad)
  rollVel: number;
  pitch: number; // x_5 transverse axis rotation (rad)
  pitchVel: number;
  sailGear: SailGear;
  isPivoting: boolean;
  waveEncounterFreq: number;
  waveRegime: WaveSeaRegime;
}

export interface HydrodynamicsControls {
  rudder: number; // -1 (starboard/right) to +1 (port/left)
  sailGear: SailGear;
  maxCombatSpeed: number;
  inCombatOrStorm: boolean;
  riggingSlowFactor?: number; // 0.35..1.0 when hit by Chain-Shot
  /** Helmsman crew assist multipliers */
  turnAuthorityMultiplier?: number;
  pivotBoostMultiplier?: number;
  swayDampingMultiplier?: number;
  /** Navigator Wind & Sea Current speed boost */
  seaCurrentBoost?: number;
  tailwindMultiplier?: number;
}

export interface OceanWaveField {
  elapsedSec: number;
  waveFreqRad: number; // ω (rad/s)
  waveAmplitude: number; // meters
  waveDirectionRad: number; // propagation direction in world XZ
  gravity?: number;
}

export const SAIL_GEAR_ORDER: SailGear[] = ['stopped', 'half', 'full', 'travel'];

export function stepSailGear(
  current: SailGear,
  direction: 1 | -1,
  inCombatOrStorm: boolean,
): SailGear {
  const idx = SAIL_GEAR_ORDER.indexOf(current);
  const nextIdx = clamp(idx + direction, 0, SAIL_GEAR_ORDER.length - 1);
  const candidate = SAIL_GEAR_ORDER[nextIdx];
  if (candidate === 'travel' && inCombatOrStorm) {
    return 'full';
  }
  return candidate;
}

export function normalizeAngleRad(rad: number): number {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/**
 * Computes Wave Encounter Frequency ω_e = ω - (ω² * U / g) * cos(μ)
 * where μ is the heading angle relative to wave propagation.
 */
export function computeWaveEncounterFrequency(
  waveFreqRad: number,
  vesselSpeed: number,
  encounterAngleRad: number,
  gravity = 9.81,
): number {
  const mu = Math.abs(normalizeAngleRad(encounterAngleRad));
  return waveFreqRad - ((waveFreqRad * waveFreqRad * vesselSpeed) / gravity) * Math.cos(mu);
}

/** Classifies heading-to-wave angle μ into maritime seakeeping regimes */
export function classifyWaveRegime(encounterAngleRad: number): WaveSeaRegime {
  const deg = (Math.abs(normalizeAngleRad(encounterAngleRad)) * 180) / Math.PI;
  if (deg >= 150) return 'head';
  if (deg >= 115) return 'bow';
  if (deg >= 65) return 'beam';
  if (deg >= 30) return 'quartering';
  return 'following';
}

export function createInitialHydrodynamicsBody(
  x: number,
  z: number,
  yaw: number,
): HydrodynamicsBody {
  return {
    x,
    z,
    yaw,
    surgeSpeed: 0,
    swaySpeed: 0,
    yawRate: 0,
    heave: 0,
    heaveVel: 0,
    roll: 0,
    rollVel: 0,
    pitch: 0,
    pitchVel: 0,
    sailGear: 'stopped',
    isPivoting: false,
    waveEncounterFreq: 1.15,
    waveRegime: 'beam',
  };
}

/**
 * Steps rigid-body 6DOF-grounded ship hydrodynamics using forced spring-mass-damper EOM:
 *  - Buoyancy restoring stiffness acts exclusively on Heave (c_33), Roll (c_44), Pitch (c_55)
 *  - Sway (c_22 = 0) and Yaw (c_66 = 0) have zero static hydrostatic restoring force
 *  - Added inertia factors: a_3 ≈ m (2m), a_5 ≈ I_5 (2I_5), a_4 ≈ 0.25*I_4 (1.25I_4)
 *  - Discrete Sail States + Tactical Pivot U-Turn torque at low sail + Travel-Sail lockout
 */
export function stepHydrodynamics6DOF(
  body: HydrodynamicsBody,
  controls: HydrodynamicsControls,
  wave: OceanWaveField,
  dt: number,
): HydrodynamicsBody {
  const safeDt = clamp(dt, 0.001, 0.08);
  const effectiveGear: SailGear =
    controls.sailGear === 'travel' && controls.inCombatOrStorm ? 'full' : controls.sailGear;

  const gearSpeedRatio =
    effectiveGear === 'stopped'
      ? 0
      : effectiveGear === 'half'
        ? 0.48
        : effectiveGear === 'full'
          ? 1.0
          : 1.82;

  const slowMult = clamp(controls.riggingSlowFactor ?? 1, 0.35, 1.0);
  const tailwindMult = clamp(controls.tailwindMultiplier ?? 1, 0.9, 1.3);
  const currentBonus = effectiveGear === 'stopped' ? 0 : Math.max(0, controls.seaCurrentBoost ?? 0);
  const targetSurge = controls.maxCombatSpeed * gearSpeedRatio * slowMult * tailwindMult + currentBonus;

  // Weighty Black Flag acceleration & hydrodynamic hull drag
  const accelRate = effectiveGear === 'stopped' ? 1.55 : effectiveGear === 'travel' ? 1.35 : 1.1;
  const nextSurge = body.surgeSpeed + (targetSurge - body.surgeSpeed) * (1 - Math.exp(-accelRate * safeDt));

  // Tactical Pivot U-Turn: dropping sails to stopped/half while holding hard rudder boosts CG pivot yaw
  const hardRudder = Math.abs(controls.rudder) > 0.35;
  const isPivoting = hardRudder && (effectiveGear === 'stopped' || effectiveGear === 'half');

  // Half-Sail gives tightest tactical turn radius; Full-Sail widens turn arc; Helmsman amplifies rudder authority
  const turnMult = clamp(controls.turnAuthorityMultiplier ?? 1, 0.8, 1.65);
  const pivotMult = clamp(controls.pivotBoostMultiplier ?? 1, 0.9, 1.5);
  const baseYawAuthority =
    effectiveGear === 'stopped'
      ? 1.18
      : effectiveGear === 'half'
        ? 1.48
        : effectiveGear === 'full'
          ? 0.96
          : 0.62;
  const pivotBoost = isPivoting ? 1.32 * pivotMult : 1.0;
  const desiredYawRate = controls.rudder * baseYawAuthority * turnMult * pivotBoost * slowMult;

  // Yaw has c_66 = 0 (no static restoring force), damped purely by hydrodynamic rudder/keel drag
  const nextYawRate = body.yawRate + (desiredYawRate - body.yawRate) * (1 - Math.exp(-3.4 * safeDt));
  const nextYaw = normalizeAngleRad(body.yaw + nextYawRate * safeDt);

  // Sway drift (c_22 = 0): gentle lateral slip induced during turns, damped by keel lateral drag & Helmsman trim
  const swayDamp = clamp(controls.swayDampingMultiplier ?? 1, 0.8, 1.6);
  const inducedSway = (-nextYawRate * nextSurge * 0.14) / swayDamp;
  const nextSway = body.swaySpeed + (inducedSway - body.swaySpeed) * (1 - Math.exp(-2.8 * swayDamp * safeDt));

  // World-space surge + sway translation
  const fwdX = Math.sin(nextYaw);
  const fwdZ = Math.cos(nextYaw);
  const rightX = -fwdZ;
  const rightZ = fwdX;
  const nextX = body.x + (fwdX * nextSurge + rightX * nextSway) * safeDt;
  const nextZ = body.z + (fwdZ * nextSurge + rightZ * nextSway) * safeDt;

  // Wave encounter angle μ & encounter frequency ω_e
  const encounterAngle = normalizeAngleRad(nextYaw - wave.waveDirectionRad);
  const omegaE = computeWaveEncounterFrequency(
    wave.waveFreqRad,
    nextSurge * 0.45,
    encounterAngle,
    wave.gravity ?? 9.81,
  );
  const regime = classifyWaveRegime(encounterAngle);

  // Forced harmonic spring-mass-damper solver for Heave (x_3), Roll (x_4), Pitch (x_5)
  const phase = wave.elapsedSec * Math.max(0.45, Math.abs(omegaE)) + (nextX * 0.045 + nextZ * 0.035);
  const beamFactor = Math.abs(Math.sin(encounterAngle)); // strongest roll excitation in Beam Seas
  const headFactor = Math.abs(Math.cos(encounterAngle)); // strongest pitch excitation in Head/Bow Seas

  // Normalized vessel mass/inertia with Black Flag added-inertia factors
  const mHeaveEff = 2.0; // m + a_3 (a_3 ≈ m)
  const iRollEff = 1.25; // I_4 + a_4 (a_4 ≈ 0.25 I_4)
  const iPitchEff = 2.0; // I_5 + a_5 (a_5 ≈ I_5)

  // Hydrostatic restoring stiffness c_33, c_44, c_55 and damping b_33, b_44, b_55
  const heaveForce = wave.waveAmplitude * 1.45 * Math.sin(phase);
  const heaveAcc = (heaveForce - 3.6 * body.heaveVel - 7.8 * body.heave) / mHeaveEff;
  const nextHeaveVel = body.heaveVel + heaveAcc * safeDt;
  const nextHeave = clamp(body.heave + nextHeaveVel * safeDt, -1.2, 1.2);

  // Roll excitation: beam wave slope + rudder heel torque
  const rudderHeel = -controls.rudder * (0.14 + Math.min(0.12, nextSurge * 0.006));
  const rollTorque =
    wave.waveAmplitude * 0.28 * (0.35 + beamFactor * 0.9) * Math.cos(phase * 0.92) + rudderHeel * 2.1;
  const rollAcc = (rollTorque - 2.6 * body.rollVel - 5.2 * body.roll) / iRollEff;
  const nextRollVel = body.rollVel + rollAcc * safeDt;
  const nextRoll = clamp(body.roll + nextRollVel * safeDt, -0.26, 0.26);

  // Pitch excitation: head/bow wave cresting + sail thrust bow-lift
  const thrustPitch = (effectiveGear === 'full' ? -0.025 : effectiveGear === 'travel' ? -0.04 : 0);
  const pitchTorque =
    wave.waveAmplitude * 0.22 * (0.28 + headFactor * 0.85) * Math.sin(phase * 1.05 + 0.4) +
    thrustPitch * 3.4;
  const pitchAcc = (pitchTorque - 3.2 * body.pitchVel - 6.8 * body.pitch) / iPitchEff;
  const nextPitchVel = body.pitchVel + pitchAcc * safeDt;
  const nextPitch = clamp(body.pitch + nextPitchVel * safeDt, -0.18, 0.18);

  return {
    x: nextX,
    z: nextZ,
    yaw: nextYaw,
    surgeSpeed: nextSurge,
    swaySpeed: nextSway,
    yawRate: nextYawRate,
    heave: nextHeave,
    heaveVel: nextHeaveVel,
    roll: nextRoll,
    rollVel: nextRollVel,
    pitch: nextPitch,
    pitchVel: nextPitchVel,
    sailGear: effectiveGear,
    isPivoting,
    waveEncounterFreq: Number(omegaE.toFixed(2)),
    waveRegime: regime,
  };
}

// ======================== MODULE 3: CAMERA SECTOR RESOLUTION ========================

/**
 * Resolves active weapon battery from the angle between camera look yaw and Dawnbreaker's bow heading.
 *  - Looking ahead [-38°, +38°]   -> 'bow' (Chain-Shot / Double Shot)
 *  - Looking right [+38°, +142°]  -> 'starboard' (Broadside / Heavy Shot)
 *  - Looking left  [-142°, -38°]  -> 'port' (Broadside / Heavy Shot)
 *  - Looking aft                  -> 'stern' (Fire Barrels)
 */
export function resolveCameraWeaponSector(cameraLookYaw: number, shipYaw: number): WeaponSector {
  const rel = normalizeAngleRad(cameraLookYaw - shipYaw);
  const deg = (rel * 180) / Math.PI;
  if (Math.abs(deg) <= 38) return 'bow';
  if (deg > 38 && deg <= 142) return 'port';
  if (deg < -38 && deg >= -142) return 'starboard';
  return 'stern';
}

/**
 * Computes the ideal sailing camera orbit yaw (`cameraYaw`) so the player looks directly down
 * the active firing corridor without needing to manually rotate the camera:
 *  - 'bow'       -> behind stern looking forward over bow (`shipYaw + PI`)
 *  - 'starboard' -> port side looking right across starboard cannons (`shipYaw + PI/2`)
 *  - 'port'      -> starboard side looking left across port cannons (`shipYaw - PI/2`)
 *  - 'stern'     -> ahead of bow looking aft over stern fire barrels (`shipYaw`)
 *  - 'mortar'    -> elevated artillery view aligned toward target bearing or bow (`(targetBearing ?? shipYaw) + PI`)
 */
export function getCameraYawForNavalFiringOption(
  option: NavalFiringOption,
  shipYaw: number,
  targetBearingYaw?: number | null,
): number {
  if (option === 'bow') return normalizeAngleRad(shipYaw + Math.PI);
  if (option === 'starboard') return normalizeAngleRad(shipYaw + Math.PI / 2);
  if (option === 'port') return normalizeAngleRad(shipYaw - Math.PI / 2);
  if (option === 'stern') return normalizeAngleRad(shipYaw);
  const lookHeading = targetBearingYaw != null ? targetBearingYaw : shipYaw;
  return normalizeAngleRad(lookHeading + Math.PI);
}

/**
 * Steps the sailing camera yaw so it:
 *  1. Swivels naturally alongside the ship's rudder heading change (`shipYawDelta`).
 *  2. Rotates manually left/right when holding Q (`keyRotateX = -1`) or E (`keyRotateX = +1`),
 *     or when dragging with the pointer (`manualOrbitDeltaX`).
 *  3. Smoothly auto-swings to `autoAlignTargetYaw` when a firing option is switched (via K / M)
 *     and the player is not actively dragging or holding Q/E.
 */
export function stepSailingCameraYaw(params: {
  cameraYaw: number;
  shipYawDelta: number;
  manualOrbitDeltaX: number;
  keyRotateX: number; // -1 (Q = rotate left) to +1 (E = rotate right)
  dt: number;
  keyRotateSpeedRad?: number;
  autoAlignTargetYaw?: number | null;
  autoAlignSpeed?: number;
}): number {
  const safeDt = clamp(params.dt, 0, 0.12);
  const keySpeed = params.keyRotateSpeedRad ?? 2.15;
  const keyDelta = params.keyRotateX * keySpeed * safeDt;
  const manualActive = Math.abs(params.manualOrbitDeltaX) > 0.0001 || params.keyRotateX !== 0;
  // Adding shipYawDelta keeps the camera swiveling smoothly with the ship's bow/broadside
  // Subtracting keyDelta/manualOrbitDeltaX orbits clockwise on E (+1) and counter-clockwise on Q (-1)
  const swiveled = normalizeAngleRad(
    params.cameraYaw + params.shipYawDelta - params.manualOrbitDeltaX - keyDelta,
  );
  if (!manualActive && params.autoAlignTargetYaw != null) {
    const diff = normalizeAngleRad(params.autoAlignTargetYaw - swiveled);
    const lambda = params.autoAlignSpeed ?? 8.5;
    return normalizeAngleRad(swiveled + diff * (1 - Math.exp(-lambda * safeDt)));
  }
  return swiveled;
}

// ======================== MODULE 2 & 3: OPEN-SEA COMBAT ENTITIES ========================

export interface WeakSpotMarker {
  id: string;
  localOffsetX: number;
  localOffsetZ: number;
  ttl: number;
  bonusDamage: number;
}

export interface EnemyTelegraphCue {
  kind: 'broadside' | 'mortar';
  timer: number;
  maxTimer: number;
  orangeGlowActive: boolean; // Optimal Brace timing cue
  targetX: number;
  targetZ: number;
  radius: number;
  damage: number;
}

export interface OpenSeaCargoManifest {
  gold: number;
  materials: Array<{ itemId: string; qty: number }>;
}

export interface OpenSeaEnemyVessel {
  id: string;
  name: string;
  shipClass: BlackFlagShipClass;
  tierLevel: number;
  faction: 'navy' | 'rival' | 'hunter' | 'legendary';
  isPirateHunter: boolean;
  body: HydrodynamicsBody;
  hull: number;
  maxHull: number;
  hullNodes: number;
  maxHullNodes: number;
  maxSpeed: number;
  broadsideDamage: number;
  mortarDamage: number;
  preferredRange: number;
  orbitSign: 1 | -1;
  attackCooldown: number;
  barrelCooldown: number;
  riggingSlowTimer: number;
  burnTimer: number;
  hitFlashTimer: number;
  status: 'active' | 'disabled' | 'sunk' | 'captured';
  weakSpots: WeakSpotMarker[];
  telegraph: EnemyTelegraphCue | null;
  cargo: OpenSeaCargoManifest;
  bountyReward: number;
  xpReward: number;
  crewEnemyIds: string[];
  hullTint: string;
  scale: number;
  spyglassScanned: boolean;
  disabledElapsedSec: number;
}

export interface OpenSeaProjectile {
  id: string;
  fromTeam: 'player' | 'enemy';
  kind: 'round-shot' | 'heavy-shot' | 'chain-shot' | 'double-shot' | 'mortar' | 'swivel';
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  targetX?: number;
  targetZ?: number;
  aoeRadius?: number;
  damage: number;
  appliesBurn?: boolean;
  appliesRiggingSlow?: boolean;
  createsWeakSpotChance?: number;
  originX?: number;
  originZ?: number;
  sniperLongRangeBonusPct?: number;
  ttl: number;
}

export interface FloatingFireBarrel {
  id: string;
  fromTeam: 'player' | 'enemy';
  x: number;
  z: number;
  damage: number;
  radius: number;
  ttl: number;
}

export interface FloatingSalvageCrate {
  id: string;
  label: string;
  x: number;
  z: number;
  gold: number;
  materials: Array<{ itemId: string; qty: number }>;
  overkillPenaltyApplied: boolean;
  ttl: number;
}

export interface OpenSeaLogEntry {
  id: string;
  text: string;
  tone: 'info' | 'hit' | 'warning' | 'boarding' | 'victory';
}

export interface WantedLevelState {
  tier: 0 | 1 | 2 | 3 | 4;
  heatProgress: number; // 0..400 (100 per tier)
  hunterSpawnTimer: number;
}

export interface FleetShipRecord {
  id: string;
  name: string;
  shipClass: BlackFlagShipClass;
  tierLevel: number;
  capturedAt: string;
  dispatchStatus: 'idle' | 'voyage' | 'ready';
  dispatchSecondsLeft: number;
  dispatchRewardGold: number;
  dispatchCargo: Array<{ itemId: string; qty: number }>;
}

export interface PostBoardingSettlementData {
  vesselId: string;
  vesselName: string;
  shipClass: BlackFlagShipClass;
  tierLevel: number;
  isPirateHunter: boolean;
  goldPlunder: number;
  lockboxBonusGold: number;
  materials: Array<{ itemId: string; qty: number }>;
  bountyReward: number;
  hasCaptainsLockbox: boolean;
}

export interface OpenSeaNavalState {
  // Player open-sea combat telemetry
  inCombat: boolean;
  activeSector: WeaponSector;
  manualWeaponLock?: boolean;
  assignedHelmsmanId?: string | null;
  activeCurrentName?: string | null;
  activeCurrentBonusKnots?: number;
  isAiming: boolean;
  isBracing: boolean;
  braceTimingBonusActive: boolean;
  mortarAimActive: boolean;
  mortarTargetOffset: { x: number; z: number };
  spyglassActive: boolean;
  spyglassInspectedVesselId: string | null;
  selectedVesselId: string | null;

  // Cooldowns & Munitions
  portCooldown: number;
  starboardCooldown: number;
  bowCooldown: number;
  sternCooldown: number;
  mortarCooldown: number;
  swivelCooldown: number;
  ramCooldown: number;
  heavyAmmo: number;
  mortarAmmo: number;
  barrelAmmo: number;
  useDoubleShotBow: boolean;
  playerHitFlashTimer: number;

  // Live Open-Sea World Entities
  vessels: OpenSeaEnemyVessel[];
  projectiles: OpenSeaProjectile[];
  fireBarrels: FloatingFireBarrel[];
  salvageCrates: FloatingSalvageCrate[];

  // Wanted Level & Fleet Meta-Loop
  wanted: WantedLevelState;
  divedShipwreckIds: string[];
  fleet: FleetShipRecord[];
  pendingSettlement: PostBoardingSettlementData | null;

  // Concise Combat Log
  log: OpenSeaLogEntry[];
}

export interface VesselBlueprint {
  shipClass: BlackFlagShipClass;
  label: string;
  defaultNames: string[];
  tierLevel: number;
  maxHull: number;
  hullNodes: number;
  maxSpeed: number;
  broadsideDamage: number;
  mortarDamage: number;
  preferredRange: number;
  scale: number;
  hullTint: string;
  crewEnemyIds: string[];
  baseGold: number;
  bountyReward: number;
  xpReward: number;
  cargoPool: Array<{ itemId: string; qty: number }>;
}

export const BLACK_FLAG_VESSEL_BLUEPRINTS: Record<BlackFlagShipClass, VesselBlueprint> = {
  schooner: {
    shipClass: 'schooner',
    label: 'Schooner',
    defaultNames: ['HMS Swift Dart', 'Navy Skirmisher', 'Coastline Runner'],
    tierLevel: 4,
    maxHull: 85,
    hullNodes: 3,
    maxSpeed: 15.5,
    broadsideDamage: 10,
    mortarDamage: 0,
    preferredRange: 26,
    scale: 0.92,
    hullTint: '#365878',
    crewEnemyIds: ['navy-ensign', 'navy-rifleman'],
    baseGold: 95,
    bountyReward: 220000,
    xpReward: 70,
    cargoPool: [
      { itemId: 'driftwood', qty: 3 },
      { itemId: 'sailcloth', qty: 1 },
      { itemId: 'sugar', qty: 1 },
    ],
  },
  brig: {
    shipClass: 'brig',
    label: 'Brig',
    defaultNames: ['HMS Iron Convoy', 'Suncrest Brigantine', 'Garrison Runner'],
    tierLevel: 14,
    maxHull: 150,
    hullNodes: 4,
    maxSpeed: 13.4,
    broadsideDamage: 16,
    mortarDamage: 0,
    preferredRange: 30,
    scale: 1.08,
    hullTint: '#2b4969',
    crewEnemyIds: ['navy-ensign', 'navy-rifleman', 'navy-ensign'],
    baseGold: 165,
    bountyReward: 420000,
    xpReward: 115,
    cargoPool: [
      { itemId: 'iron-ore', qty: 3 },
      { itemId: 'driftwood', qty: 4 },
      { itemId: 'rum', qty: 2 },
    ],
  },
  frigate: {
    shipClass: 'frigate',
    label: 'Frigate',
    defaultNames: ['HMS Valiant Spear', 'Hunter Frigate Tempest', 'Royal Pursuer'],
    tierLevel: 28,
    maxHull: 245,
    hullNodes: 6,
    maxSpeed: 14.2,
    broadsideDamage: 24,
    mortarDamage: 20,
    preferredRange: 36,
    scale: 1.24,
    hullTint: '#233b59',
    crewEnemyIds: ['navy-ensign', 'navy-rifleman', 'navy-captain'],
    baseGold: 290,
    bountyReward: 780000,
    xpReward: 185,
    cargoPool: [
      { itemId: 'iron-ore', qty: 5 },
      { itemId: 'sailcloth', qty: 3 },
      { itemId: 'rum', qty: 2 },
      { itemId: 'sugar', qty: 2 },
    ],
  },
  'man-o-war': {
    shipClass: 'man-o-war',
    label: "Man-o'-War",
    defaultNames: ['HMS Sovereign Bastion', 'Grand Fleet Leviathan', 'Iron Admiral'],
    tierLevel: 49,
    maxHull: 390,
    hullNodes: 8,
    maxSpeed: 11.4,
    broadsideDamage: 34,
    mortarDamage: 32,
    preferredRange: 44,
    scale: 1.46,
    hullTint: '#1b2c44',
    crewEnemyIds: ['navy-captain', 'navy-rifleman', 'navy-ensign', 'navy-captain'],
    baseGold: 480,
    bountyReward: 1450000,
    xpReward: 310,
    cargoPool: [
      { itemId: 'iron-ore', qty: 8 },
      { itemId: 'driftwood', qty: 7 },
      { itemId: 'flame-stone', qty: 2 },
      { itemId: 'rum', qty: 4 },
    ],
  },
  legendary: {
    shipClass: 'legendary',
    label: 'Legendary Vessel',
    defaultNames: ['El Impoluto of Suncrest', 'HMS Stormcrown Sovereign'],
    tierLevel: 75,
    maxHull: 560,
    hullNodes: 10,
    maxSpeed: 13.8,
    broadsideDamage: 46,
    mortarDamage: 42,
    preferredRange: 46,
    scale: 1.62,
    hullTint: '#3e1920',
    crewEnemyIds: ['navy-captain', 'pirate-raider', 'navy-rifleman', 'navy-captain'],
    baseGold: 950,
    bountyReward: 2600000,
    xpReward: 520,
    cargoPool: [
      { itemId: 'iron-ore', qty: 12 },
      { itemId: 'flame-stone', qty: 3 },
      { itemId: 'sailcloth', qty: 5 },
      { itemId: 'rum', qty: 6 },
      { itemId: 'sugar', qty: 6 },
    ],
  },
};

let seaSeq = 1;

function appendSeaLog(
  log: OpenSeaLogEntry[],
  text: string,
  tone: OpenSeaLogEntry['tone'],
): OpenSeaLogEntry[] {
  return [...log, { id: `oslog-${seaSeq++}`, text, tone }].slice(-12);
}

export function createOpenSeaEnemyVessel(params: {
  shipClass: BlackFlagShipClass;
  x: number;
  z: number;
  yaw?: number;
  faction?: OpenSeaEnemyVessel['faction'];
  isPirateHunter?: boolean;
  name?: string;
}): OpenSeaEnemyVessel {
  const bp = BLACK_FLAG_VESSEL_BLUEPRINTS[params.shipClass];
  const idx = seaSeq++;
  const isHunter = Boolean(params.isPirateHunter || params.faction === 'hunter');
  const chosenName =
    params.name ??
    (isHunter
      ? `Pirate Hunter ${bp.label} #${idx % 9 + 1}`
      : bp.defaultNames[idx % bp.defaultNames.length]);

  return {
    id: `vessel-${params.shipClass}-${idx}`,
    name: chosenName,
    shipClass: params.shipClass,
    tierLevel: bp.tierLevel,
    faction: isHunter ? 'hunter' : params.faction ?? (params.shipClass === 'legendary' ? 'legendary' : 'navy'),
    isPirateHunter: isHunter,
    body: createInitialHydrodynamicsBody(params.x, params.z, params.yaw ?? 0),
    hull: bp.maxHull,
    maxHull: bp.maxHull,
    hullNodes: bp.hullNodes,
    maxHullNodes: bp.hullNodes,
    maxSpeed: bp.maxSpeed,
    broadsideDamage: bp.broadsideDamage,
    mortarDamage: bp.mortarDamage,
    preferredRange: bp.preferredRange,
    orbitSign: idx % 2 === 0 ? 1 : -1,
    attackCooldown: 2.2 + (idx % 3) * 0.6,
    barrelCooldown: 4.5,
    riggingSlowTimer: 0,
    burnTimer: 0,
    hitFlashTimer: 0,
    status: 'active',
    weakSpots: [],
    telegraph: null,
    cargo: {
      gold: bp.baseGold,
      materials: bp.cargoPool.map((m) => ({ ...m })),
    },
    bountyReward: bp.bountyReward,
    xpReward: bp.xpReward,
    crewEnemyIds: [...bp.crewEnemyIds],
    hullTint: isHunter ? '#451a24' : bp.hullTint,
    scale: bp.scale,
    spyglassScanned: false,
    disabledElapsedSec: 0,
  };
}

export function createInitialOpenSeaVessels(): OpenSeaEnemyVessel[] {
  return [
    // East sea lane between Windward Cay, Gullrock Spit, and Saltspire Outpost
    createOpenSeaEnemyVessel({
      shipClass: 'schooner',
      x: 132,
      z: 24,
      yaw: -0.9,
      name: 'HMS Windward Scout',
    }),
    createOpenSeaEnemyVessel({
      shipClass: 'brig',
      x: 205,
      z: -145,
      yaw: 0.7,
      name: 'HMS Saltspire Convoy',
    }),
    // West channel convoy between Windward Cay, Driftwood Sandbar, and Coralhaven
    createOpenSeaEnemyVessel({
      shipClass: 'frigate',
      x: -176,
      z: -16,
      yaw: 1.4,
      name: 'HMS Coral Interceptor',
    }),
    // Northern deep-sea capital patrol between Lantern Key and Bastion Shoal
    createOpenSeaEnemyVessel({
      shipClass: 'man-o-war',
      x: 118,
      z: -348,
      yaw: -1.1,
      name: 'HMS Sovereign Bastion',
    }),
    // Far outer sea Legendary Vessel cruising west of Lantern Key toward Cinderwake
    createOpenSeaEnemyVessel({
      shipClass: 'legendary',
      x: -115,
      z: -355,
      yaw: 0.5,
      faction: 'legendary',
      name: 'El Impoluto of Suncrest',
    }),
  ];
}

export function createInitialOpenSeaNavalState(): OpenSeaNavalState {
  return {
    inCombat: false,
    activeSector: 'starboard',
    manualWeaponLock: false,
    assignedHelmsmanId: null,
    activeCurrentName: null,
    activeCurrentBonusKnots: 0,
    isAiming: false,
    isBracing: false,
    braceTimingBonusActive: false,
    mortarAimActive: false,
    mortarTargetOffset: { x: 0, z: 54 },
    spyglassActive: false,
    spyglassInspectedVesselId: null,
    selectedVesselId: null,

    portCooldown: 0,
    starboardCooldown: 0,
    bowCooldown: 0,
    sternCooldown: 0,
    mortarCooldown: 0,
    swivelCooldown: 0,
    ramCooldown: 0,
    heavyAmmo: 10,
    mortarAmmo: 8,
    barrelAmmo: 8,
    useDoubleShotBow: false,
    playerHitFlashTimer: 0,

    vessels: createInitialOpenSeaVessels(),
    projectiles: [],
    fireBarrels: [],
    salvageCrates: [],

    wanted: {
      tier: 0,
      heatProgress: 0,
      hunterSpawnTimer: 0,
    },
    divedShipwreckIds: [],
    fleet: [],
    pendingSettlement: null,

    log: [
      {
        id: 'oslog-init',
        text: 'Suncrest Sea charts open. Step sails [W/S], orbit to aim batteries, [Space] to Brace, [T] Spyglass.',
        tone: 'info',
      },
    ],
  };
}

// ======================== MODULE 2: DAMAGE, 1% DISABLED & OVERKILL ========================

/**
 * Applies hull damage to an enemy warship enforcing Black Flag's 1% Red Disabled State:
 *  - Active ship taking lethal damage clamps at 1% HP (`status = 'disabled'`) for boarding (100% plunder).
 *  - Continuing to shoot a ship ALREADY in `'disabled'` status triggers Overkill Sinking (`status = 'sunk'`, -50% plunder penalty!).
 */
export function applyDamageToOpenSeaVessel(
  vessel: OpenSeaEnemyVessel,
  rawDamage: number,
  opts?: {
    createsWeakSpot?: boolean;
    appliesBurn?: boolean;
    appliesRiggingSlow?: boolean;
    hitLocalOffsetX?: number;
    hitLocalOffsetZ?: number;
  },
): {
  vessel: OpenSeaEnemyVessel;
  becameDisabled: boolean;
  becameOverkillSunk: boolean;
  salvageCrate: FloatingSalvageCrate | null;
} {
  if (vessel.status === 'sunk' || vessel.status === 'captured') {
    return { vessel, becameDisabled: false, becameOverkillSunk: false, salvageCrate: null };
  }

  const dmg = Math.max(1, Math.round(rawDamage));

  // If ALREADY disabled at 1% Red HP, any further cannon/mortar hit triggers Overkill Sinking (-50% plunder)!
  if (vessel.status === 'disabled') {
    const halfGold = Math.max(10, Math.round(vessel.cargo.gold * 0.5));
    const halfMats = vessel.cargo.materials
      .map((m) => ({ itemId: m.itemId, qty: Math.max(1, Math.floor(m.qty * 0.5)) }))
      .filter((m) => m.qty > 0);
    const salvageCrate: FloatingSalvageCrate = {
      id: `salvage-${seaSeq++}`,
      label: `${vessel.name} Salvage (-50% Overkill)`,
      x: vessel.body.x,
      z: vessel.body.z,
      gold: halfGold,
      materials: halfMats,
      overkillPenaltyApplied: true,
      ttl: 120,
    };
    return {
      vessel: {
        ...vessel,
        hull: 0,
        hullNodes: 0,
        status: 'sunk',
        telegraph: null,
        weakSpots: [],
        hitFlashTimer: 0.4,
      },
      becameDisabled: false,
      becameOverkillSunk: true,
      salvageCrate,
    };
  }

  const disabledFloor = Math.max(1, Math.round(vessel.maxHull * 0.01));
  const rawNextHull = vessel.hull - dmg;
  const becameDisabled = rawNextHull <= disabledFloor;
  const nextHull = becameDisabled ? disabledFloor : rawNextHull;
  const nextNodes = becameDisabled
    ? 0
    : Math.max(1, Math.ceil((nextHull / Math.max(1, vessel.maxHull)) * vessel.maxHullNodes));

  let nextWeakSpots = vessel.weakSpots;
  if (!becameDisabled && opts?.createsWeakSpot && nextWeakSpots.length < 3) {
    nextWeakSpots = [
      ...nextWeakSpots,
      {
        id: `ws-${seaSeq++}`,
        localOffsetX: opts.hitLocalOffsetX ?? (nextWeakSpots.length % 2 === 0 ? 1.8 : -1.8),
        localOffsetZ: opts.hitLocalOffsetZ ?? (nextWeakSpots.length === 1 ? -1.4 : 1.2),
        ttl: 12,
        bonusDamage: Math.round(vessel.maxHull * 0.14),
      },
    ];
  }

  return {
    vessel: {
      ...vessel,
      hull: nextHull,
      hullNodes: nextNodes,
      status: becameDisabled ? 'disabled' : 'active',
      body: becameDisabled
        ? { ...vessel.body, sailGear: 'stopped', surgeSpeed: 0, yawRate: 0 }
        : vessel.body,
      telegraph: becameDisabled ? null : vessel.telegraph,
      weakSpots: becameDisabled ? [] : nextWeakSpots,
      burnTimer: opts?.appliesBurn ? Math.max(vessel.burnTimer, 5.5) : vessel.burnTimer,
      riggingSlowTimer: opts?.appliesRiggingSlow
        ? Math.max(vessel.riggingSlowTimer, 7.0)
        : vessel.riggingSlowTimer,
      hitFlashTimer: 0.28,
    },
    becameDisabled,
    becameOverkillSunk: false,
    salvageCrate: null,
  };
}

/** Computes incoming hull damage to Dawnbreaker accounting for Brace mitigation, orange-glow timing & crew perks */
export function computeBracedPlayerDamage(
  rawDamage: number,
  isBracing: boolean,
  orangeGlowTimed: boolean,
  extraMitigationBonus = 0,
): { finalDamage: number; mitigatedPct: number } {
  if (!isBracing) {
    return { finalDamage: Math.max(1, Math.round(rawDamage)), mitigatedPct: 0 };
  }
  const mitigation = clamp((orangeGlowTimed ? 0.75 : 0.62) + extraMitigationBonus, 0.6, 0.88);
  const finalDamage = Math.max(1, Math.round(rawDamage * (1 - mitigation)));
  return { finalDamage, mitigatedPct: Math.round(mitigation * 100) };
}

// ======================== MODULE 6: 4-TIER WANTED LEVEL ========================

export function getHarbourmasterBribeCost(tier: WantedLevelState['tier']): number {
  if (tier === 0) return 0;
  return tier * 180;
}

/**
 * Updates the 4-Tier Wanted Level heat state machine.
 * Strict Black Flag Rule: sinking or boarding a Pirate Hunter NEVER lowers Wanted Level.
 */
export function applyWantedHeatForAction(
  wanted: WantedLevelState,
  action:
    | { kind: 'sink-or-board-vessel'; shipClass: BlackFlagShipClass; isPirateHunter: boolean }
    | { kind: 'settlement-lower-wanted'; targetWasPirateHunter: boolean }
    | { kind: 'harbourmaster-bribe' },
): WantedLevelState {
  if (action.kind === 'harbourmaster-bribe') {
    return { tier: 0, heatProgress: 0, hunterSpawnTimer: 0 };
  }

  if (action.kind === 'settlement-lower-wanted') {
    // Pirate Hunters cannot be used to reduce Wanted Level
    if (action.targetWasPirateHunter) {
      return wanted;
    }
    const nextTier = Math.max(0, wanted.tier - 1) as WantedLevelState['tier'];
    return {
      ...wanted,
      tier: nextTier,
      heatProgress: nextTier * 100,
    };
  }

  // Sinking/boarding Pirate Hunters grants loot & breathing room, keeping Wanted Level unchanged (never lowers)
  if (action.isPirateHunter) {
    return {
      ...wanted,
      hunterSpawnTimer:
        wanted.tier > 0
          ? Math.max(wanted.hunterSpawnTimer, CAMPAIGN_POST_BATTLE_GRACE_SEC)
          : 0,
    };
  }

  const heatGain =
    action.shipClass === 'schooner'
      ? 55
      : action.shipClass === 'brig'
        ? 85
        : action.shipClass === 'frigate'
          ? 110
          : 150;
  const nextProgress = clamp(wanted.heatProgress + heatGain, 0, 400);
  const nextTier = clamp(Math.floor(nextProgress / 100), 0, 4) as WantedLevelState['tier'];
  return {
    tier: nextTier,
    heatProgress: nextProgress,
    hunterSpawnTimer:
      nextTier > 0
        ? Math.max(wanted.hunterSpawnTimer, CAMPAIGN_HUNTER_INITIAL_DELAY_SEC)
        : 0,
  };
}

/** Spawns appropriate Pirate Hunter response based on active Wanted Tier (1–2 Frigate; 3–4 Convoy) */
export function spawnPirateHuntersForWantedTier(
  tier: WantedLevelState['tier'],
  playerPos: { x: number; z: number },
  existingVessels: OpenSeaEnemyVessel[],
): OpenSeaEnemyVessel[] {
  if (tier === 0) return [];
  const activeHunters = existingVessels.filter((v) => v.isPirateHunter && v.status === 'active').length;
  const maxHunters = tier <= 2 ? 1 : 2;
  if (activeHunters >= maxHunters) return [];

  const angle = Math.atan2(-playerPos.z, -playerPos.x) + 0.6;
  const dist = 68;
  const spawnX = clamp(playerPos.x + Math.cos(angle) * dist, SUNCREST_WORLD_BOUNDS.minX + 20, SUNCREST_WORLD_BOUNDS.maxX - 20);
  const spawnZ = clamp(playerPos.z + Math.sin(angle) * dist, SUNCREST_WORLD_BOUNDS.minZ + 20, SUNCREST_WORLD_BOUNDS.maxZ - 20);

  if (tier <= 2) {
    return [
      createOpenSeaEnemyVessel({
        shipClass: 'frigate',
        x: spawnX,
        z: spawnZ,
        faction: 'hunter',
        isPirateHunter: true,
        name: `Pirate Hunter Frigate (Heat ${tier})`,
      }),
    ];
  }

  // Tier 3-4: Relentless Pirate Hunter Convoy (Man-o'-War + Frigate escort)
  return [
    createOpenSeaEnemyVessel({
      shipClass: 'man-o-war',
      x: spawnX,
      z: spawnZ,
      faction: 'hunter',
      isPirateHunter: true,
      name: `Hunter Flagship Man-o'-War (Heat ${tier})`,
    }),
    createOpenSeaEnemyVessel({
      shipClass: 'frigate',
      x: clamp(spawnX + 18, -230, 230),
      z: clamp(spawnZ - 14, -255, 115),
      faction: 'hunter',
      isPirateHunter: true,
      name: `Hunter Escort Frigate (Heat ${tier})`,
    }),
  ];
}

// ======================== MODULE 4: GRAPPLE & POST-BOARDING ========================

export function validateGrappleBoarding(params: {
  playerPos: { x: number; z: number };
  playerSailGear: SailGear;
  grappleRange: number;
  vessel: OpenSeaEnemyVessel | null | undefined;
  islands: IslandData[];
}): { allowed: boolean; reason: string; distance: number } {
  const { playerPos, playerSailGear, grappleRange, vessel, islands } = params;
  if (!vessel) return { allowed: false, reason: 'No disabled ship nearby.', distance: 999 };
  const distance = Math.round(Math.hypot(vessel.body.x - playerPos.x, vessel.body.z - playerPos.z));
  if (vessel.status !== 'disabled') {
    return {
      allowed: false,
      reason: `Disable ${vessel.name} to 1% Red HP before grappling.`,
      distance,
    };
  }
  if (distance > grappleRange) {
    return {
      allowed: false,
      reason: `Pull alongside ${vessel.name} (${distance}m / ${grappleRange}m grapple range).`,
      distance,
    };
  }
  if (playerSailGear === 'full' || playerSailGear === 'travel') {
    return {
      allowed: false,
      reason: 'Drop to Half-Sail or Stopped [S] to throw grappling hooks.',
      distance,
    };
  }
  // Verify clear water between hulls (no reef/island landmass obstructing)
  const midX = (playerPos.x + vessel.body.x) * 0.5;
  const midZ = (playerPos.z + vessel.body.z) * 0.5;
  for (const isl of islands) {
    const dMid = Math.hypot(midX - isl.travelPosition.x, midZ - isl.travelPosition.z);
    if (dMid < isl.radius * 0.88) {
      return {
        allowed: false,
        reason: `Reef/shoreline off ${isl.name} obstructs grappling lines.`,
        distance,
      };
    }
  }
  return {
    allowed: true,
    reason: `Grapple & Board ${vessel.name} for 100% Plunder!`,
    distance,
  };
}

export function buildPostBoardingSettlement(vessel: OpenSeaEnemyVessel): PostBoardingSettlementData {
  const isCapital =
    vessel.shipClass === 'frigate' ||
    vessel.shipClass === 'man-o-war' ||
    vessel.shipClass === 'legendary';
  const lockboxBonusGold = isCapital ? Math.round(vessel.cargo.gold * 0.1) : 0;
  const materials = vessel.cargo.materials.map((m) => ({
    itemId: m.itemId,
    qty: isCapital ? m.qty + Math.max(1, Math.round(m.qty * 0.1)) : m.qty,
  }));
  return {
    vesselId: vessel.id,
    vesselName: vessel.name,
    shipClass: vessel.shipClass,
    tierLevel: vessel.tierLevel,
    isPirateHunter: vessel.isPirateHunter,
    goldPlunder: vessel.cargo.gold,
    lockboxBonusGold,
    materials,
    bountyReward: vessel.bountyReward,
    hasCaptainsLockbox: isCapital,
  };
}

// ======================== MODULE 3: DIRECTIONAL WEAPON FIRING ========================

export function firePlayerDirectionalWeapon(params: {
  state: OpenSeaNavalState;
  playerBody: HydrodynamicsBody;
  profile: ComputedShipyardProfile;
  crewAssists?: CrewNavalAssists;
  explicitWeapon?: 'sector' | 'mortar' | 'swivel' | 'fire-barrels' | 'chain-shot' | 'heavy-shot' | 'round-shot';
}): { state: OpenSeaNavalState; firedKind: string | null; hitFeedback: boolean } {
  const { state, playerBody, profile, crewAssists } = params;
  const reloadMult = crewAssists?.reloadMultiplier ?? 1.0;
  const spreadMult = crewAssists?.spreadMultiplier ?? 1.0;
  const projSpeedMult = crewAssists?.projectileSpeedMultiplier ?? 1.0;
  const projRangeMult = crewAssists?.projectileRangeMultiplier ?? 1.0;
  const sniperLongBonus = crewAssists?.sniperActive ? crewAssists.longRangeDamageBonusPct : 0;
  const swivelRange = 64 + (crewAssists?.swivelRangeBonus ?? 0);
  const sector = state.activeSector;
  const mode = params.explicitWeapon ?? 'sector';

  // ---- PRECISION SWIVEL GUN (Weak-Spot Lock OR Enemy Fire Barrel Intercept) ----
  if (mode === 'swivel') {
    if (state.swivelCooldown > 0.05) {
      return { state, firedKind: null, hitFeedback: false };
    }
    // Priority 1: Intercept nearby enemy Fire Barrels in water!
    const enemyBarrel = state.fireBarrels
      .filter((b) => b.fromTeam === 'enemy')
      .map((b) => ({ b, d: Math.hypot(b.x - playerBody.x, b.z - playerBody.z) }))
      .filter((x) => x.d <= swivelRange)
      .sort((a, b) => a.d - b.d)[0];

    if (enemyBarrel) {
      const nextBarrels = state.fireBarrels.filter((b) => b.id !== enemyBarrel.b.id);
      return {
        state: {
          ...state,
          swivelCooldown: Number((0.85 * reloadMult).toFixed(2)),
          fireBarrels: nextBarrels,
          log: appendSeaLog(
            state.log,
            crewAssists?.sniperActive
              ? 'Sniper Swivel Gun sniped an enemy Fire Barrel at long range!'
              : 'Swivel Gun intercepted an enemy Fire Barrel in the water!',
            'hit',
          ),
        },
        firedKind: 'swivel',
        hitFeedback: true,
      };
    }

    // Priority 2: Detonate an exposed glowing Weak-Spot Crosshair on a nearby ship!
    const targetWithWeakSpot = state.vessels
      .filter((v) => v.status === 'active' && v.weakSpots.length > 0)
      .map((v) => ({ v, d: Math.hypot(v.body.x - playerBody.x, v.body.z - playerBody.z) }))
      .filter((x) => x.d <= swivelRange)
      .sort((a, b) => a.d - b.d)[0];

    if (!targetWithWeakSpot) {
      return {
        state: {
          ...state,
          log: appendSeaLog(
            state.log,
            'Swivel Gun: no exposed Weak-Spot Crosshair or enemy Fire Barrel in range.',
            'info',
          ),
        },
        firedKind: null,
        hitFeedback: false,
      };
    }

    const spot = targetWithWeakSpot.v.weakSpots[0];
    const dmg = profile.swivelDamage + spot.bonusDamage;
    let nextWanted = state.wanted;
    let nextLog = state.log;
    let nextSalvage = state.salvageCrates;

    const nextVessels = state.vessels.map((v) => {
      if (v.id !== targetWithWeakSpot.v.id) return v;
      const trimmed = { ...v, weakSpots: v.weakSpots.slice(1) };
      const res = applyDamageToOpenSeaVessel(trimmed, dmg);
      if (res.becameDisabled) {
        nextLog = appendSeaLog(
          nextLog,
          `Swivel Weak-Spot hit! ${v.name} DISABLED at 1% Red HP — pull alongside [E] to board!`,
          'boarding',
        );
      } else {
        nextLog = appendSeaLog(
          nextLog,
          `Precision Swivel struck ${v.name}'s glowing Weak Spot for ${dmg} hull dmg!`,
          'hit',
        );
      }
      if (res.salvageCrate) nextSalvage = [...nextSalvage, res.salvageCrate];
      if (res.becameOverkillSunk) {
        nextWanted = applyWantedHeatForAction(nextWanted, {
          kind: 'sink-or-board-vessel',
          shipClass: v.shipClass,
          isPirateHunter: v.isPirateHunter,
        });
      }
      return res.vessel;
    });

    return {
      state: {
        ...state,
        swivelCooldown: Number((1.0 * reloadMult).toFixed(2)),
        vessels: nextVessels,
        salvageCrates: nextSalvage,
        wanted: nextWanted,
        log: nextLog,
      },
      firedKind: 'swivel',
      hitFeedback: true,
    };
  }

  // ---- OVERHEAD MORTAR ARTILLERY ----
  if (mode === 'mortar' || state.mortarAimActive) {
    if (state.mortarCooldown > 0.05 || state.mortarAmmo <= 0) {
      return { state, firedKind: null, hitFeedback: false };
    }
    const targetX = playerBody.x + state.mortarTargetOffset.x;
    const targetZ = playerBody.z + state.mortarTargetOffset.z;
    const flightSec = 1.65;
    const vx = (targetX - playerBody.x) / flightSec;
    const vz = (targetZ - playerBody.z) / flightSec;
    const vy = 0.5 * 22 * flightSec;

    const shells: OpenSeaProjectile[] = [0, 1, 2].map((i) => ({
      id: `osproj-${seaSeq++}`,
      fromTeam: 'player',
      kind: 'mortar',
      x: playerBody.x,
      y: 3.4,
      z: playerBody.z,
      vx: vx + (i - 1) * 1.4,
      vy: vy + i * 0.6,
      vz: vz + (i - 1) * 1.1,
      targetX: targetX + (i - 1) * 2.4,
      targetZ: targetZ + (i - 1) * 2.0,
      aoeRadius: 11.5,
      damage: Math.round(profile.mortarDamage * 0.58),
      createsWeakSpotChance: 0.45,
      ttl: flightSec + 0.15,
    }));

    return {
      state: {
        ...state,
        mortarCooldown: Number((4.8 * reloadMult).toFixed(2)),
        mortarAmmo: Math.max(0, state.mortarAmmo - 1),
        mortarAimActive: false,
        projectiles: [...state.projectiles, ...shells],
        log: appendSeaLog(state.log, 'Mortar battery fired! High-arc shells inbound.', 'hit'),
      },
      firedKind: 'mortar',
      hitFeedback: true,
    };
  }

  // ---- STERN FIRE BARRELS ----
  if (mode === 'fire-barrels' || (mode === 'sector' && sector === 'stern')) {
    if (state.sternCooldown > 0.05 || state.barrelAmmo <= 0) {
      return { state, firedKind: null, hitFeedback: false };
    }
    const backX = -Math.sin(playerBody.yaw);
    const backZ = -Math.cos(playerBody.yaw);
    const rightX = -Math.cos(playerBody.yaw);
    const rightZ = Math.sin(playerBody.yaw);
    const offsets = profile.hasBarrelCluster ? [-3.4, 0, 3.4] : [0];

    const dropped: FloatingFireBarrel[] = offsets.map((lat) => ({
      id: `barrel-${seaSeq++}`,
      fromTeam: 'player',
      x: playerBody.x + backX * 7.2 + rightX * lat,
      z: playerBody.z + backZ * 7.2 + rightZ * lat,
      damage: profile.fireBarrelDamage,
      radius: 4.8,
      ttl: 24,
    }));

    return {
      state: {
        ...state,
        sternCooldown: Number((3.2 * reloadMult).toFixed(2)),
        barrelAmmo: Math.max(0, state.barrelAmmo - 1),
        fireBarrels: [...state.fireBarrels, ...dropped],
        log: appendSeaLog(
          state.log,
          `Dropped ${dropped.length} Fire Barrel${dropped.length > 1 ? 's' : ''} into Dawnbreaker's wake!`,
          'info',
        ),
      },
      firedKind: 'fire-barrels',
      hitFeedback: true,
    };
  }

  // ---- BOW CHAIN-SHOT OR DOUBLE SHOT ----
  if (mode === 'chain-shot' || (mode === 'sector' && sector === 'bow')) {
    if (state.bowCooldown > 0.05) {
      return { state, firedKind: null, hitFeedback: false };
    }
    const isDouble = profile.hasDoubleShot && state.useDoubleShotBow;
    const fwdX = Math.sin(playerBody.yaw);
    const fwdZ = Math.cos(playerBody.yaw);
    const rightX = -fwdZ;
    const rightZ = fwdX;
    const speed = (isDouble ? 46 : 42) * projSpeedMult;
    const offsets = [-1.4 * spreadMult, 1.4 * spreadMult];

    const shots: OpenSeaProjectile[] = offsets.map((lat) => ({
      id: `osproj-${seaSeq++}`,
      fromTeam: 'player',
      kind: isDouble ? 'double-shot' : 'chain-shot',
      x: playerBody.x + fwdX * 5.2 + rightX * lat,
      y: 2.0,
      z: playerBody.z + fwdZ * 5.2 + rightZ * lat,
      originX: playerBody.x,
      originZ: playerBody.z,
      sniperLongRangeBonusPct: sniperLongBonus,
      vx: fwdX * speed,
      vy: 0.4,
      vz: fwdZ * speed,
      damage: isDouble ? Math.round(profile.chainShotDamage * 1.45) : profile.chainShotDamage,
      appliesRiggingSlow: !isDouble,
      ttl: Number((1.9 * projRangeMult).toFixed(2)),
    }));

    return {
      state: {
        ...state,
        bowCooldown: Number(((isDouble ? 2.4 : 2.8) * reloadMult).toFixed(2)),
        projectiles: [...state.projectiles, ...shots],
        log: appendSeaLog(
          state.log,
          isDouble
            ? 'Bow Chasers fired Double Shot volley ahead!'
            : 'Bow Chain-Shot launched to shred enemy rigging!',
          'hit',
        ),
      },
      firedKind: isDouble ? 'double-shot' : 'chain-shot',
      hitFeedback: true,
    };
  }

  // ---- PORT OR STARBOARD BROADSIDES (Aimed Round/Heated Shot vs. Un-aimed Heavy Shot) ----
  const isPort = sector === 'port';
  const sideCooldown = isPort ? state.portCooldown : state.starboardCooldown;
  if (sideCooldown > 0.05) {
    return { state, firedKind: null, hitFeedback: false };
  }

  const wantHeavy =
    mode === 'heavy-shot' || (mode === 'sector' && !state.isAiming && state.heavyAmmo > 0);
  const fireHeavy = wantHeavy && state.heavyAmmo > 0;

  // Starboard vector in Y-up RH where forward is (sin(yaw), cos(yaw)):
  // Port (+left) = (+cos(yaw), -sin(yaw)), Starboard (+right) = (-cos(yaw), +sin(yaw))
  const dirSign = isPort ? 1 : -1;
  const sideX = Math.cos(playerBody.yaw) * dirSign;
  const sideZ = -Math.sin(playerBody.yaw) * dirSign;
  const fwdX = Math.sin(playerBody.yaw);
  const fwdZ = Math.cos(playerBody.yaw);

  const count = fireHeavy ? 4 : 3;
  const spread = (fireHeavy ? 0.16 : state.isAiming ? 0.04 : 0.11) * spreadMult;
  const speed = (fireHeavy ? 36 : 44) * projSpeedMult;
  const perBallDamage = fireHeavy
    ? Math.round(profile.heavyShotDamage * 0.42)
    : Math.round(profile.broadsideDamage * 0.46);

  const volley: OpenSeaProjectile[] = [];
  for (let i = 0; i < count; i++) {
    const t = (i / (count - 1) - 0.5) * 2;
    const angleJitter = t * spread;
    const cosA = Math.cos(angleJitter);
    const sinA = Math.sin(angleJitter);
    const vx = (sideX * cosA - sideZ * sinA) * speed;
    const vz = (sideX * sinA + sideZ * cosA) * speed;
    volley.push({
      id: `osproj-${seaSeq++}`,
      fromTeam: 'player',
      kind: fireHeavy ? 'heavy-shot' : 'round-shot',
      x: playerBody.x + sideX * 3.1 + fwdX * (t * 2.8),
      y: 2.1,
      z: playerBody.z + sideZ * 3.1 + fwdZ * (t * 2.8),
      originX: playerBody.x,
      originZ: playerBody.z,
      sniperLongRangeBonusPct: sniperLongBonus,
      vx,
      vy: fireHeavy ? 0.9 : 1.1,
      vz,
      damage: perBallDamage,
      appliesBurn: fireHeavy || profile.hasHeatedShot,
      createsWeakSpotChance: fireHeavy ? 0.85 : 0.35,
      ttl: Number(((fireHeavy ? 1.15 : 1.85) * projRangeMult).toFixed(2)),
    });
  }

  return {
    state: {
      ...state,
      portCooldown: isPort ? Number(((fireHeavy ? 3.2 : 2.5) * reloadMult).toFixed(2)) : state.portCooldown,
      starboardCooldown: !isPort ? Number(((fireHeavy ? 3.2 : 2.5) * reloadMult).toFixed(2)) : state.starboardCooldown,
      heavyAmmo: fireHeavy ? Math.max(0, state.heavyAmmo - 1) : state.heavyAmmo,
      projectiles: [...state.projectiles, ...volley],
      log: appendSeaLog(
        state.log,
        `${isPort ? 'Port' : 'Starboard'} ${fireHeavy ? 'Heavy Shot' : profile.hasHeatedShot ? 'Heated Broadside' : 'Broadside'} fired${crewAssists?.sniperActive ? ' (Sniper Tight Aim)' : ''}!`,
        'hit',
      ),
    },
    firedKind: fireHeavy ? 'heavy-shot' : 'round-shot',
    hitFeedback: true,
  };
}

// ======================== OPEN-SEA SIMULATION STEP ========================

export interface ShipCollisionResolution {
  vessels: OpenSeaEnemyVessel[];
  salvageCrates: FloatingSalvageCrate[];
  wanted: WantedLevelState;
  log: OpenSeaLogEntry[];
  ramCooldown: number;
  playerPushX: number;
  playerPushZ: number;
  playerSpeedFactor: number;
  playerRollImpulse: number;
  playerDamageTaken: number;
  bracedMitigatedPct: number;
  playerHitFlashTimer: number;
  rammedVesselName: string | null;
  wasBroadsideRam: boolean;
  clashedVesselName: string | null;
}

/**
 * Resolves physical ship-to-ship hull collisions, ramming impacts, and broadside timber clashes:
 *  - Always separates overlapping hulls along the collision normal so ships never ghost through each other.
 *  - Player prow ramming deals heavy scaled Naval Ram damage, with a +55% BROADSIDE T-BONE RAM bonus when striking an enemy ship's side flank!
 *  - Enemy prow ramming deals substantial hull damage to Dawnbreaker (mitigated by Brace [Space]).
 *  - Side-to-side hull clashing deals mutual timber-scrape damage & physical roll/recoil on both vessels.
 *  - AI-to-AI overlapping hulls separate physically and take mutual clash damage on high-speed collisions.
 */
export function resolveShipHullCollisions(params: {
  playerBody: HydrodynamicsBody;
  vessels: OpenSeaEnemyVessel[];
  profile: ComputedShipyardProfile;
  crewAssists?: CrewNavalAssists;
  isBracing: boolean;
  ramCooldown: number;
  wanted: WantedLevelState;
  salvageCrates: FloatingSalvageCrate[];
  log: OpenSeaLogEntry[];
}): ShipCollisionResolution {
  const { playerBody, profile, crewAssists, isBracing } = params;
  let vessels = params.vessels.map((v) => ({ ...v, body: { ...v.body } }));
  let salvageCrates = [...params.salvageCrates];
  let wanted = { ...params.wanted };
  let log = params.log;
  let ramCooldown = params.ramCooldown;

  let playerPushX = 0;
  let playerPushZ = 0;
  let playerSpeedFactor = 1;
  let playerRollImpulse = 0;
  let playerDamageTaken = 0;
  let bracedMitigatedPct = 0;
  let playerHitFlashTimer = 0;
  let rammedVesselName: string | null = null;
  let wasBroadsideRam = false;
  let clashedVesselName: string | null = null;

  const playerRadius = 4.6;
  const pVx = Math.sin(playerBody.yaw) * playerBody.surgeSpeed;
  const pVz = Math.cos(playerBody.yaw) * playerBody.surgeSpeed;
  const pFwdX = Math.sin(playerBody.yaw);
  const pFwdZ = Math.cos(playerBody.yaw);

  // 1. Player vs. Enemy Hull Collisions & Ramming Clashes
  for (let i = 0; i < vessels.length; i++) {
    let v = vessels[i];
    if (v.status === 'sunk' || v.status === 'captured') continue;

    const enemyRadius = 4.35 * v.scale;
    const minDist = playerRadius + enemyRadius;
    const dx = v.body.x - playerBody.x;
    const dz = v.body.z - playerBody.z;
    const rawDist = Math.hypot(dx, dz);
    if (rawDist >= minDist) continue;

    const dist = Math.max(0.05, rawDist);
    // Normal pointing from Player -> Enemy
    const nx = dx / dist;
    const nz = dz / dist;
    const overlap = minDist - dist;

    // Mass ratio: larger capital ships resist push more than Dawnbreaker
    const enemyMass = Math.max(0.75, v.scale * v.scale);
    const playerShare = enemyMass / (1.1 + enemyMass);
    const enemyShare = 1 - playerShare;

    // Always separate colliding hulls so vessels never clip through one another
    playerPushX -= nx * (overlap * playerShare + 0.35);
    playerPushZ -= nz * (overlap * playerShare + 0.35);
    v.body.x = clamp(v.body.x + nx * (overlap * enemyShare + 0.35), SUNCREST_WORLD_BOUNDS.minX, SUNCREST_WORLD_BOUNDS.maxX);
    v.body.z = clamp(v.body.z + nz * (overlap * enemyShare + 0.35), SUNCREST_WORLD_BOUNDS.minZ, SUNCREST_WORLD_BOUNDS.maxZ);

    const eVx = Math.sin(v.body.yaw) * v.body.surgeSpeed;
    const eVz = Math.cos(v.body.yaw) * v.body.surgeSpeed;
    const closingSpeed = Math.max(0, (pVx - eVx) * nx + (pVz - eVz) * nz);

    const playerBowDot = pFwdX * nx + pFwdZ * nz; // +1 when Dawnbreaker's bow drives straight into enemy
    const enemyFwdX = Math.sin(v.body.yaw);
    const enemyFwdZ = Math.cos(v.body.yaw);
    const enemyBowDot = enemyFwdX * -nx + enemyFwdZ * -nz; // +1 when Enemy's bow drives straight into Dawnbreaker

    // Physical roll jolt & surge recoil from timber clash
    const sideCross = pFwdX * nz - pFwdZ * nx;
    playerRollImpulse += clamp((sideCross >= 0 ? 1 : -1) * (0.14 + closingSpeed * 0.014), -0.28, 0.28);
    playerSpeedFactor = Math.min(playerSpeedFactor, closingSpeed > 5 ? 0.42 : 0.68);
    v.body.rollVel += clamp((sideCross >= 0 ? -1 : 1) * (0.65 + closingSpeed * 0.08), -1.6, 1.6);
    v.body.surgeSpeed *= 0.55;

    // Apply Collision / Ramming Damage when cooldown allows
    if (ramCooldown <= 0) {
      const playerRamming = playerBowDot > 0.42 && (closingSpeed >= 3.4 || playerBody.surgeSpeed >= 6.5);
      const enemyRamming =
        v.status === 'active' &&
        enemyBowDot > 0.42 &&
        (closingSpeed >= 3.4 || v.body.surgeSpeed >= 6.5);

      if (playerRamming && !enemyRamming) {
        // PLAYER PROW RAM IMPACT! Check if we T-Boned the enemy ship's broadside flank for +55% bonus damage!
        ramCooldown = 2.0;
        rammedVesselName = v.name;
        const enemyAlignment = Math.abs(enemyFwdX * nx + enemyFwdZ * nz);
        const isBroadsideTBone = enemyAlignment < 0.55;
        if (isBroadsideTBone) {
          wasBroadsideRam = true;
          v.body.rollVel = clamp(v.body.rollVel * 1.45, -1.9, 1.9);
        }
        const sideBonusMult = isBroadsideTBone ? 1.55 : 1.0;
        const speedMult = clamp(0.75 + Math.max(closingSpeed, playerBody.surgeSpeed) / 14, 0.85, 1.75);
        const enemyDmg = Math.max(12, Math.round(profile.ramDamage * speedMult * sideBonusMult));
        const ramRes = applyDamageToOpenSeaVessel(v, enemyDmg, { createsWeakSpot: true });
        v = ramRes.vessel;

        // Glancing recoil on Dawnbreaker (significantly reduced by Naval Ram upgrades, Shipwright & Brace)
        const ramArmorReduction = Math.min(
          0.78,
          (profile.ramDamage - 26) * 0.008 + (crewAssists?.ramRecoilReduction ?? 0),
        );
        const rawRecoil = Math.max(3, Math.round(enemyDmg * (0.22 * (1 - ramArmorReduction))));
        const recoilRes = computeBracedPlayerDamage(
          rawRecoil,
          isBracing,
          false,
          crewAssists?.braceMitigationBonus ?? 0,
        );
        playerDamageTaken += recoilRes.finalDamage;
        bracedMitigatedPct = Math.max(bracedMitigatedPct, recoilRes.mitigatedPct);
        playerHitFlashTimer = 0.24;

        if (ramRes.becameDisabled) {
          log = appendSeaLog(
            log,
            isBroadsideTBone
              ? `BROADSIDE T-BONE RAM (+55%)! ${v.name} DISABLED at 1% Red HP — drop sails [S] & Board [F]!`
              : `RAM IMPACT! ${v.name} DISABLED at 1% Red HP — drop sails [S] and Board [F]!`,
            'boarding',
          );
        } else if (ramRes.becameOverkillSunk) {
          log = appendSeaLog(
            log,
            `RAM OVERKILL! ${v.name} smashed beneath the waves (-50% plunder salvage dropped).`,
            'warning',
          );
          wanted = applyWantedHeatForAction(wanted, {
            kind: 'sink-or-board-vessel',
            shipClass: v.shipClass,
            isPirateHunter: v.isPirateHunter,
          });
        } else {
          log = appendSeaLog(
            log,
            isBroadsideTBone
              ? `BROADSIDE T-BONE RAM! Crushed ${v.name}'s flank for ${enemyDmg} hull dmg (+55% side-ram bonus, took ${recoilRes.finalDamage} recoil)!`
              : `PROW RAM! Smashed ${v.name} for ${enemyDmg} hull dmg (took ${recoilRes.finalDamage} recoil) — Weak Spot exposed!`,
            'hit',
          );
        }
        if (ramRes.salvageCrate) salvageCrates.push(ramRes.salvageCrate);
      } else if (enemyRamming && !playerRamming) {
        // ENEMY WARSHIP RAMMED DAWNBREAKER!
        ramCooldown = 2.0;
        clashedVesselName = v.name;
        const speedMult = clamp(0.8 + Math.max(closingSpeed, v.body.surgeSpeed) / 14, 0.9, 1.65);
        const rawPlayerDmg = Math.max(10, Math.round((12 + v.broadsideDamage * 0.65) * speedMult));
        const dmgRes = computeBracedPlayerDamage(rawPlayerDmg, isBracing, true);
        playerDamageTaken += dmgRes.finalDamage;
        bracedMitigatedPct = Math.max(bracedMitigatedPct, dmgRes.mitigatedPct);
        playerHitFlashTimer = 0.38;

        // Enemy takes modest prow impact damage back
        const counterDmg = Math.max(6, Math.round(profile.ramDamage * 0.35));
        const res = applyDamageToOpenSeaVessel(v, counterDmg);
        v = res.vessel;
        if (res.salvageCrate) salvageCrates.push(res.salvageCrate);

        log = appendSeaLog(
          log,
          isBracing
            ? `BRACED ${v.name}'s ram! (-${dmgRes.mitigatedPct}% dmg, took ${dmgRes.finalDamage}; enemy took ${counterDmg})`
            : `${v.name} RAMMED Dawnbreaker's hull for ${dmgRes.finalDamage} dmg! (Enemy took ${counterDmg})`,
          'warning',
        );
      } else {
        // HEAD-ON CLASH OR SIDE-TO-SIDE HULL SCRAPING!
        ramCooldown = 1.6;
        clashedVesselName = v.name;
        const intensity = clamp(0.65 + closingSpeed / 12, 0.65, 1.5);
        const enemyClashDmg = Math.max(
          7,
          Math.round((profile.ramDamage * (playerBowDot > 0.35 ? 0.72 : 0.42)) * intensity),
        );
        const rawPlayerClashDmg = Math.max(
          5,
          Math.round((8 + v.broadsideDamage * 0.36) * intensity),
        );
        const dmgRes = computeBracedPlayerDamage(rawPlayerClashDmg, isBracing, false);
        playerDamageTaken += dmgRes.finalDamage;
        bracedMitigatedPct = Math.max(bracedMitigatedPct, dmgRes.mitigatedPct);
        playerHitFlashTimer = 0.28;

        const res = applyDamageToOpenSeaVessel(v, enemyClashDmg, {
          createsWeakSpot: closingSpeed >= 5.0,
        });
        v = res.vessel;
        if (res.salvageCrate) salvageCrates.push(res.salvageCrate);

        if (res.becameDisabled) {
          log = appendSeaLog(
            log,
            `HULL CLASH! ${v.name} splintered to 1% Red HP — pull clear & press [F] to Board!`,
            'boarding',
          );
        } else {
          log = appendSeaLog(
            log,
            `Hulls clashed with ${v.name}! Dealt ${enemyClashDmg} timber dmg (took ${dmgRes.finalDamage}${isBracing ? ' braced' : ''}).`,
            'hit',
          );
        }
      }
    }

    vessels[i] = v;
  }

  // 2. Enemy-to-Enemy Ship Collisions & Clashing (prevents fleet stacking)
  for (let i = 0; i < vessels.length; i++) {
    const a = vessels[i];
    if (a.status === 'sunk' || a.status === 'captured') continue;
    for (let j = i + 1; j < vessels.length; j++) {
      const b = vessels[j];
      if (b.status === 'sunk' || b.status === 'captured') continue;
      const minDist = 4.2 * (a.scale + b.scale);
      const dx = b.body.x - a.body.x;
      const dz = b.body.z - a.body.z;
      const rawDist = Math.hypot(dx, dz);
      if (rawDist >= minDist) continue;

      const dist = Math.max(0.05, rawDist);
      const nx = dx / dist;
      const nz = dz / dist;
      const push = (minDist - dist) * 0.5 + 0.25;

      a.body.x = clamp(a.body.x - nx * push, SUNCREST_WORLD_BOUNDS.minX, SUNCREST_WORLD_BOUNDS.maxX);
      a.body.z = clamp(a.body.z - nz * push, SUNCREST_WORLD_BOUNDS.minZ, SUNCREST_WORLD_BOUNDS.maxZ);
      b.body.x = clamp(b.body.x + nx * push, SUNCREST_WORLD_BOUNDS.minX, SUNCREST_WORLD_BOUNDS.maxX);
      b.body.z = clamp(b.body.z + nz * push, SUNCREST_WORLD_BOUNDS.minZ, SUNCREST_WORLD_BOUNDS.maxZ);

      const relVx = Math.sin(a.body.yaw) * a.body.surgeSpeed - Math.sin(b.body.yaw) * b.body.surgeSpeed;
      const relVz = Math.cos(a.body.yaw) * a.body.surgeSpeed - Math.cos(b.body.yaw) * b.body.surgeSpeed;
      const closing = Math.max(0, relVx * nx + relVz * nz);
      if (closing >= 4.5) {
        const clashDmg = Math.max(5, Math.round(closing * 1.4));
        const resA = applyDamageToOpenSeaVessel(a, clashDmg);
        const resB = applyDamageToOpenSeaVessel(b, clashDmg);
        vessels[i] = resA.vessel;
        vessels[j] = resB.vessel;
        if (resA.salvageCrate) salvageCrates.push(resA.salvageCrate);
        if (resB.salvageCrate) salvageCrates.push(resB.salvageCrate);
      }
    }
  }

  return {
    vessels,
    salvageCrates,
    wanted,
    log,
    ramCooldown,
    playerPushX,
    playerPushZ,
    playerSpeedFactor,
    playerRollImpulse,
    playerDamageTaken,
    bracedMitigatedPct,
    playerHitFlashTimer,
    rammedVesselName,
    wasBroadsideRam,
    clashedVesselName,
  };
}

export interface StepOpenSeaResult {
  state: OpenSeaNavalState;
  playerDamageTaken: number;
  bracedMitigatedPct: number;
  rammedVesselName: string | null;
  wasBroadsideRam: boolean;
  clashedVesselName: string | null;
  playerPushX: number;
  playerPushZ: number;
  playerSpeedFactor: number;
  playerRollImpulse: number;
  pickedUpSalvage: FloatingSalvageCrate[];
}

export function stepOpenSeaNavalSimulation(params: {
  state: OpenSeaNavalState;
  playerBody: HydrodynamicsBody;
  profile: ComputedShipyardProfile;
  crewAssists?: CrewNavalAssists;
  wave: OceanWaveField;
  islands: IslandData[];
  dt: number;
}): StepOpenSeaResult {
  const { playerBody, profile, crewAssists, wave, islands } = params;
  const dt = clamp(params.dt, 0.001, 0.12);
  let state = params.state;
  let log = state.log;
  let wanted = { ...state.wanted };
  let projectiles = [...state.projectiles];
  let fireBarrels = [...state.fireBarrels];
  let salvageCrates = [...state.salvageCrates];
  let playerDamageTaken = 0;
  let bracedMitigatedPct = 0;
  let rammedVesselName: string | null = null;
  let braceTimingBonusActive = false;

  // 1. Tick player cooldowns
  const portCooldown = Math.max(0, state.portCooldown - dt);
  const starboardCooldown = Math.max(0, state.starboardCooldown - dt);
  const bowCooldown = Math.max(0, state.bowCooldown - dt);
  const sternCooldown = Math.max(0, state.sternCooldown - dt);
  const mortarCooldown = Math.max(0, state.mortarCooldown - dt);
  const swivelCooldown = Math.max(0, state.swivelCooldown - dt);
  let ramCooldown = Math.max(0, state.ramCooldown - dt);
  let playerHitFlashTimer = Math.max(0, state.playerHitFlashTimer - dt);

  // 2. Step Enemy Vessels AI + 6DOF + Telegraphs + Ramming Collisions
  let vessels = state.vessels.map((v) => {
    if (v.status === 'sunk' || v.status === 'captured') return v;
    if (v.status === 'disabled') {
      const stillBody = stepHydrodynamics6DOF(
        v.body,
        { rudder: 0, sailGear: 'stopped', maxCombatSpeed: 0, inCombatOrStorm: true },
        wave,
        dt,
      );
      return {
        ...v,
        body: stillBody,
        hitFlashTimer: Math.max(0, v.hitFlashTimer - dt),
        disabledElapsedSec: v.disabledElapsedSec + dt,
      };
    }

    const dx = playerBody.x - v.body.x;
    const dz = playerBody.z - v.body.z;
    const dist = Math.max(0.1, Math.hypot(dx, dz));
    // Campaign-paced aggro distances so distant patrols do not drag the player into endless chases
    const aggroRange = v.isPirateHunter ? 112 : v.shipClass === 'legendary' ? 88 : 64;
    const engaged = dist <= aggroRange;

    let rudder = 0;
    let sailGear: SailGear = engaged ? 'full' : 'half';

    if (engaged) {
      const angleToPlayer = Math.atan2(dx, dz);
      // Schooners dart ahead to lay Fire Barrels; Frigates/Brigs/Man-o'-Wars orbit for broadsides
      const desiredHeading =
        v.shipClass === 'schooner' && dist < 34
          ? normalizeAngleRad(angleToPlayer + Math.PI * 0.85)
          : dist > v.preferredRange + 10
            ? angleToPlayer
            : dist < v.preferredRange - 8
              ? normalizeAngleRad(angleToPlayer + Math.PI * 0.72 * v.orbitSign)
              : normalizeAngleRad(angleToPlayer + (Math.PI / 2) * v.orbitSign);

      const diff = normalizeAngleRad(desiredHeading - v.body.yaw);
      rudder = clamp(diff * 1.4, -1, 1);
      sailGear = Math.abs(diff) > 1.2 ? 'half' : 'full';
    } else {
      // Gentle patrol loop around home waters
      rudder = 0.22 * v.orbitSign;
      sailGear = 'half';
    }

    // Keep AI ships clear of island shorelines
    for (const isl of islands) {
      const idx = v.body.x - isl.travelPosition.x;
      const idz = v.body.z - isl.travelPosition.z;
      const dIsl = Math.hypot(idx, idz);
      if (dIsl < isl.radius + 20) {
        const awayYaw = Math.atan2(idx, idz);
        const awayDiff = normalizeAngleRad(awayYaw - v.body.yaw);
        rudder = clamp(awayDiff * 2.2, -1, 1);
      }
    }

    const nextBody = stepHydrodynamics6DOF(
      v.body,
      {
        rudder,
        sailGear,
        maxCombatSpeed: v.maxSpeed,
        inCombatOrStorm: engaged,
        riggingSlowFactor: v.riggingSlowTimer > 0 ? 0.48 : 1.0,
      },
      wave,
      dt,
    );
    nextBody.x = clamp(nextBody.x, SUNCREST_WORLD_BOUNDS.minX, SUNCREST_WORLD_BOUNDS.maxX);
    nextBody.z = clamp(nextBody.z, SUNCREST_WORLD_BOUNDS.minZ, SUNCREST_WORLD_BOUNDS.maxZ);

    // Tick weak spots, burn DoT, and cooldowns
    const nextWeakSpots = v.weakSpots
      .map((ws) => ({ ...ws, ttl: ws.ttl - dt }))
      .filter((ws) => ws.ttl > 0);
    let burnTimer = Math.max(0, v.burnTimer - dt);
    let vesselCopy: OpenSeaEnemyVessel = {
      ...v,
      body: nextBody,
      weakSpots: nextWeakSpots,
      burnTimer,
      riggingSlowTimer: Math.max(0, v.riggingSlowTimer - dt),
      hitFlashTimer: Math.max(0, v.hitFlashTimer - dt),
      attackCooldown: Math.max(0, v.attackCooldown - dt),
      barrelCooldown: Math.max(0, v.barrelCooldown - dt),
    };

    // Schooner proximity Fire Barrel drop when crossing Dawnbreaker's bow
    if (engaged && v.shipClass === 'schooner' && dist < 38 && vesselCopy.barrelCooldown <= 0) {
      vesselCopy.barrelCooldown = 8.5;
      const bx = nextBody.x - Math.sin(nextBody.yaw) * 6.5;
      const bz = nextBody.z - Math.cos(nextBody.yaw) * 6.5;
      fireBarrels.push({
        id: `barrel-${seaSeq++}`,
        fromTeam: 'enemy',
        x: bx,
        z: bz,
        damage: 16,
        radius: 4.5,
        ttl: 20,
      });
      log = appendSeaLog(log, `${v.name} dropped a Fire Barrel! Lock Swivel [Shift] to detonate it!`, 'warning');
    }

    // Telegraph windup & Orange Deck-Glow Brace timing cue
    if (vesselCopy.telegraph) {
      const nextT = Math.max(0, vesselCopy.telegraph.timer - dt);
      const orangeGlow = nextT <= 0.85;
      if (orangeGlow) braceTimingBonusActive = true;

      if (nextT <= 0) {
        const tg = vesselCopy.telegraph;
        vesselCopy.telegraph = null;
        if (tg.kind === 'mortar') {
          const hitDist = Math.hypot(playerBody.x - tg.targetX, playerBody.z - tg.targetZ);
          if (hitDist <= tg.radius) {
            const dmgRes = computeBracedPlayerDamage(tg.damage, state.isBracing, true);
            playerDamageTaken += dmgRes.finalDamage;
            bracedMitigatedPct = Math.max(bracedMitigatedPct, dmgRes.mitigatedPct);
            playerHitFlashTimer = 0.35;
            log = appendSeaLog(
              log,
              state.isBracing
                ? `BRACED Mortar strike from ${v.name}! (-${dmgRes.mitigatedPct}% dmg, took ${dmgRes.finalDamage})`
                : `${v.name}'s Mortar barrage struck Dawnbreaker for ${dmgRes.finalDamage} hull dmg!`,
              state.isBracing ? 'info' : 'warning',
            );
          }
        } else {
          // Broadside volley
          const currDist = Math.hypot(playerBody.x - nextBody.x, playerBody.z - nextBody.z);
          if (currDist <= 58) {
            const dmgRes = computeBracedPlayerDamage(tg.damage, state.isBracing, true);
            playerDamageTaken += dmgRes.finalDamage;
            bracedMitigatedPct = Math.max(bracedMitigatedPct, dmgRes.mitigatedPct);
            playerHitFlashTimer = 0.3;
            log = appendSeaLog(
              log,
              state.isBracing
                ? `BRACED ${v.name}'s broadside! (-${dmgRes.mitigatedPct}% dmg, took ${dmgRes.finalDamage})`
                : `${v.name}'s broadside hit Dawnbreaker for ${dmgRes.finalDamage} hull dmg!`,
              state.isBracing ? 'info' : 'warning',
            );
          }
        }
      } else {
        vesselCopy.telegraph = {
          ...vesselCopy.telegraph,
          timer: nextT,
          orangeGlowActive: orangeGlow,
        };
      }
    } else if (engaged && vesselCopy.attackCooldown <= 0) {
      // Initiate readable telegraph cue (Man-o'-War / Legendary alternate Mortar + Broadside)
      const useMortar = vesselCopy.mortarDamage > 0 && dist > 38 && dist < 88;
      if (useMortar) {
        vesselCopy.attackCooldown = 6.2;
        vesselCopy.telegraph = {
          kind: 'mortar',
          timer: 2.1,
          maxTimer: 2.1,
          orangeGlowActive: false,
          targetX: playerBody.x + Math.sin(playerBody.yaw) * playerBody.surgeSpeed * 0.7,
          targetZ: playerBody.z + Math.cos(playerBody.yaw) * playerBody.surgeSpeed * 0.7,
          radius: 10.5,
          damage: vesselCopy.mortarDamage,
        };
      } else if (dist <= 52) {
        vesselCopy.attackCooldown = 4.6;
        vesselCopy.telegraph = {
          kind: 'broadside',
          timer: 1.55,
          maxTimer: 1.55,
          orangeGlowActive: false,
          targetX: playerBody.x,
          targetZ: playerBody.z,
          radius: 7.5,
          damage: vesselCopy.broadsideDamage,
        };
      }
    }

    return vesselCopy;
  });

  // 2.5 Resolve Physical Ship-to-Ship Collisions, Ramming & Broadside Hull Clashing
  const collisionRes = resolveShipHullCollisions({
    playerBody,
    vessels,
    profile,
    crewAssists,
    isBracing: state.isBracing,
    ramCooldown,
    wanted,
    salvageCrates,
    log,
  });
  vessels = collisionRes.vessels;
  salvageCrates = collisionRes.salvageCrates;
  wanted = collisionRes.wanted;
  log = collisionRes.log;
  ramCooldown = collisionRes.ramCooldown;
  playerDamageTaken += collisionRes.playerDamageTaken;
  bracedMitigatedPct = Math.max(bracedMitigatedPct, collisionRes.bracedMitigatedPct);
  playerHitFlashTimer = Math.max(playerHitFlashTimer, collisionRes.playerHitFlashTimer);
  if (collisionRes.rammedVesselName) rammedVesselName = collisionRes.rammedVesselName;
  const wasBroadsideRam = collisionRes.wasBroadsideRam;
  const clashedVesselName = collisionRes.clashedVesselName;

  // 3. Step Projectiles & Resolve Impacts
  const survivingProjectiles: OpenSeaProjectile[] = [];
  for (const proj of projectiles) {
    const nextTtl = proj.ttl - dt;
    if (nextTtl <= 0) {
      // Mortar splash on expiry/impact
      if (proj.kind === 'mortar' && proj.fromTeam === 'player') {
        const mx = proj.targetX ?? proj.x;
        const mz = proj.targetZ ?? proj.z;
        const rad = proj.aoeRadius ?? 11.5;
        vessels = vessels.map((v) => {
          if (v.status === 'sunk' || v.status === 'captured') return v;
          if (Math.hypot(v.body.x - mx, v.body.z - mz) <= rad) {
            const res = applyDamageToOpenSeaVessel(v, proj.damage, {
              createsWeakSpot: true,
            });
            if (res.becameDisabled) {
              log = appendSeaLog(
                log,
                `Mortar blast disabled ${v.name} at 1% Red HP! Anchor icon active for boarding.`,
                'boarding',
              );
            } else if (res.becameOverkillSunk) {
              log = appendSeaLog(
                log,
                `Overkill! ${v.name} sunk (-50% plunder salvage dropped).`,
                'warning',
              );
              wanted = applyWantedHeatForAction(wanted, {
                kind: 'sink-or-board-vessel',
                shipClass: v.shipClass,
                isPirateHunter: v.isPirateHunter,
              });
            }
            if (res.salvageCrate) salvageCrates.push(res.salvageCrate);
            return res.vessel;
          }
          return v;
        });
      }
      continue;
    }

    const nx = proj.x + proj.vx * dt;
    const nz = proj.z + proj.vz * dt;
    const gravity = proj.kind === 'mortar' ? 22 : 3.2;
    const ny = Math.max(0.2, proj.y + proj.vy * dt);
    const nvy = proj.vy - gravity * dt;

    let hitSomething = false;
    if (proj.fromTeam === 'player' && proj.kind !== 'mortar') {
      vessels = vessels.map((v) => {
        if (hitSomething || v.status === 'sunk' || v.status === 'captured') return v;
        const hitRadius = 4.6 * v.scale;
        if (Math.hypot(nx - v.body.x, nz - v.body.z) <= hitRadius) {
          hitSomething = true;
          const openSpot = (proj.createsWeakSpotChance ?? 0) > 0.5;
          const flightDist =
            proj.originX !== undefined && proj.originZ !== undefined
              ? Math.hypot(nx - proj.originX, nz - proj.originZ)
              : 0;
          const longRangeMult =
            flightDist >= 28 && (proj.sniperLongRangeBonusPct ?? 0) > 0
              ? 1 + (proj.sniperLongRangeBonusPct ?? 0) / 100
              : 1;
          const finalProjDmg = Math.round(proj.damage * longRangeMult);
          const res = applyDamageToOpenSeaVessel(v, finalProjDmg, {
            createsWeakSpot: openSpot,
            appliesBurn: proj.appliesBurn,
            appliesRiggingSlow: proj.appliesRiggingSlow,
          });
          if (res.becameDisabled) {
            log = appendSeaLog(
              log,
              `${v.name} DISABLED (1% Red HP)! Pull alongside & press [E] to board for 100% plunder.`,
              'boarding',
            );
          } else if (res.becameOverkillSunk) {
            log = appendSeaLog(
              log,
              `OVERKILL SINK: ${v.name} sank (-50% plunder penalty)! Scoop salvage or board next ship at 1%.`,
              'warning',
            );
            wanted = applyWantedHeatForAction(wanted, {
              kind: 'sink-or-board-vessel',
              shipClass: v.shipClass,
              isPirateHunter: v.isPirateHunter,
            });
          }
          if (res.salvageCrate) salvageCrates.push(res.salvageCrate);
          return res.vessel;
        }
        return v;
      });
    }

    if (!hitSomething) {
      survivingProjectiles.push({
        ...proj,
        x: nx,
        y: ny,
        z: nz,
        vy: nvy,
        ttl: nextTtl,
      });
    }
  }

  // 4. Step Floating Fire Barrels (proximity mine detonation)
  const survivingBarrels: FloatingFireBarrel[] = [];
  for (const barrel of fireBarrels) {
    const nextTtl = barrel.ttl - dt;
    if (nextTtl <= 0) continue;
    let detonated = false;

    if (barrel.fromTeam === 'player') {
      vessels = vessels.map((v) => {
        if (detonated || v.status !== 'active') return v;
        if (Math.hypot(v.body.x - barrel.x, v.body.z - barrel.z) <= barrel.radius + 2.4) {
          detonated = true;
          const res = applyDamageToOpenSeaVessel(v, barrel.damage, {
            appliesBurn: true,
            createsWeakSpot: true,
          });
          log = appendSeaLog(
            log,
            `${v.name} hit your Fire Barrel for ${barrel.damage} fire damage!`,
            'hit',
          );
          if (res.salvageCrate) salvageCrates.push(res.salvageCrate);
          return res.vessel;
        }
        return v;
      });
    } else {
      if (Math.hypot(playerBody.x - barrel.x, playerBody.z - barrel.z) <= barrel.radius + 2.2) {
        detonated = true;
        const dmgRes = computeBracedPlayerDamage(barrel.damage, state.isBracing, false);
        playerDamageTaken += dmgRes.finalDamage;
        bracedMitigatedPct = Math.max(bracedMitigatedPct, dmgRes.mitigatedPct);
        playerHitFlashTimer = 0.35;
        log = appendSeaLog(
          log,
          `Dawnbreaker struck an enemy Fire Barrel for ${dmgRes.finalDamage} hull damage!`,
          'warning',
        );
      }
    }

    if (!detonated) {
      survivingBarrels.push({ ...barrel, ttl: nextTtl });
    }
  }

  // 5. Auto-scoop nearby Floating Salvage Crates
  const pickedUpSalvage: FloatingSalvageCrate[] = [];
  const remainingSalvage: FloatingSalvageCrate[] = [];
  for (const crate of salvageCrates) {
    const nextTtl = crate.ttl - dt;
    if (nextTtl <= 0) continue;
    if (Math.hypot(playerBody.x - crate.x, playerBody.z - crate.z) <= 13.5) {
      pickedUpSalvage.push(crate);
      log = appendSeaLog(
        log,
        `Salvaged ${crate.label}: +${crate.gold}G Reales & cargo.`,
        'victory',
      );
    } else {
      remainingSalvage.push({ ...crate, ttl: nextTtl });
    }
  }

  // 6. Wanted Level Pirate Hunter Spawner (heavily paced for campaign breathing room)
  if (wanted.tier > 0) {
    wanted.hunterSpawnTimer = Math.max(0, wanted.hunterSpawnTimer - dt);
    if (wanted.hunterSpawnTimer <= 0) {
      const nearbyActiveCount = vessels.filter(
        (v) =>
          v.status === 'active' &&
          Math.hypot(v.body.x - playerBody.x, v.body.z - playerBody.z) <= 130,
      ).length;
      if (nearbyActiveCount >= 2) {
        wanted.hunterSpawnTimer = CAMPAIGN_HUNTER_RETRY_DELAY_SEC;
      } else {
        const spawned = spawnPirateHuntersForWantedTier(wanted.tier, playerBody, vessels);
        if (spawned.length > 0) {
          vessels = [...vessels, ...spawned];
          wanted.hunterSpawnTimer = CAMPAIGN_HUNTER_RESPAWN_COOLDOWN_SEC;
          log = appendSeaLog(
            log,
            `WANTED TIER ${wanted.tier}: ${spawned.map((s) => s.name).join(' & ')} spotted on the horizon!`,
            'warning',
          );
        } else {
          wanted.hunterSpawnTimer = CAMPAIGN_HUNTER_RETRY_DELAY_SEC;
        }
      }
    }
  }

  // 7. Determine active Open-Sea Combat status (auto-disables Travel-Sail when threats are close)
  const closestThreatDist = vessels
    .filter((v) => v.status === 'active')
    .reduce(
      (min, v) => Math.min(min, Math.hypot(v.body.x - playerBody.x, v.body.z - playerBody.z)),
      999,
    );
  const inCombat = closestThreatDist <= 72;

  // Keep selected vessel synced to nearest active/disabled ship if unset
  let selectedVesselId = state.selectedVesselId;
  const currentSelected = vessels.find(
    (v) => v.id === selectedVesselId && (v.status === 'active' || v.status === 'disabled'),
  );
  if (!currentSelected) {
    const nearest = vessels
      .filter((v) => v.status === 'active' || v.status === 'disabled')
      .sort(
        (a, b) =>
          Math.hypot(a.body.x - playerBody.x, a.body.z - playerBody.z) -
          Math.hypot(b.body.x - playerBody.x, b.body.z - playerBody.z),
      )[0];
    selectedVesselId = nearest?.id ?? null;
  }

  // Tick Fleet trade dispatch timers
  const nextFleet = state.fleet.map((f) => {
    if (f.dispatchStatus !== 'voyage') return f;
    const left = Math.max(0, f.dispatchSecondsLeft - dt);
    return {
      ...f,
      dispatchSecondsLeft: left,
      dispatchStatus: left <= 0 ? ('ready' as const) : ('voyage' as const),
    };
  });

  return {
    state: {
      ...state,
      inCombat,
      braceTimingBonusActive,
      portCooldown,
      starboardCooldown,
      bowCooldown,
      sternCooldown,
      mortarCooldown,
      swivelCooldown,
      ramCooldown,
      playerHitFlashTimer,
      vessels,
      projectiles: survivingProjectiles,
      fireBarrels: survivingBarrels,
      salvageCrates: remainingSalvage,
      wanted,
      selectedVesselId,
      fleet: nextFleet,
      log,
    },
    playerDamageTaken,
    bracedMitigatedPct,
    rammedVesselName,
    wasBroadsideRam,
    clashedVesselName,
    playerPushX: collisionRes.playerPushX,
    playerPushZ: collisionRes.playerPushZ,
    playerSpeedFactor: collisionRes.playerSpeedFactor,
    playerRollImpulse: collisionRes.playerRollImpulse,
    pickedUpSalvage,
  };
}
