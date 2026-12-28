import classKitsJson from '../data/classKits.json';
import powersJson from '../data/powers.json';
import {
  AimMode,
  ClassKitData,
  ClassResourceRuntime,
  CrewMemberData,
  EncounterData,
  EnemyAIArchetype,
  EnemyData,
  FightingStyleId,
  PowerData,
  StatusEffectId,
  WeaponData,
  resolveFightingStyle,
} from '../data/schema';
import {
  BoardingDeckMeta,
  DiceRollEntry,
  RngFn,
  rollD20,
  rollDiceExpression,
  statToModifier,
} from './combatEngine';
import {
  DEFAULT_BEAM_HALF_WIDTH,
  filterMeleeTargets,
  filterRangedTargets,
  resolveMeleeStrikeProfile,
} from './meleeStrike';
import {
  BOSS_ARCHETYPES,
  BossArchetypeId,
  COMBAT_FEEL_PRESETS,
  CombatFeelPresetId,
  TelegraphStyleId,
} from './variations';
import {
  ARENA_POWERUP_RESPAWN_SECONDS,
  ARENA_POWERUP_SPECS,
  ActiveArenaBuff,
  ArenaPowerUp,
  BloodSplatterMark,
  computeKnockbackImpulse,
  computeKnockbackVector,
  createBuffFromPowerUp,
  getBuffDamageMultiplier,
  getBuffDamageReduction,
  spawnArenaPowerUp,
  tickActiveArenaBuffs,
  upsertArenaBuff,
} from './arenaMechanics';
import {
  CombatHitPopup,
  appendCombatHitPopup,
  createCombatHitPopup,
  pruneCombatHitPopups,
} from './combatHitFeedback';
import {
  BOSS_STAGGER_GAINS,
  BOSS_ULTIMATE_STYLES,
  BossEncounterRuntime,
  BossEntrySource,
  BossPhaseIndex,
  addBossStagger,
  addBossUltimate,
  applyBossPhaseTransition,
  computeBossDodgeProfile,
  createBossEncounterRuntime,
  getBossBreakDamageMultiplier,
  getBossEffectiveDefenseShred,
  getBossHurtboxRadius,
  getBossRangedCapsuleRadius,
  inferBossArchetypeId,
  isInsideBossTelegraph,
} from './bossEncounter';
import { resolveHoldBlockHit } from './padCombat';

const DEFAULT_CLASS_KITS = classKitsJson as ClassKitData[];
const DEFAULT_POWERS = powersJson as PowerData[];

export const DETONATION_LOCKOUT_SECONDS = 4.0;
export const PLAYER_PRIMER_PRIORITY_SECONDS = 2.5;
export const CHARGE_CANCEL_COOLDOWN_SECONDS = 1.5;
export const HIGH_GROUND_WORLD_Y_THRESHOLD = 2.25;

export const OPEN_WORLD_STATUS_SECONDS: Record<StatusEffectId, number> = {
  burning: 8.0,
  stunned: 2.0,
  bolstered: 8.0,
  guarded: 6.0,
  bleeding: 8.0,
  primed: 8.0,
  marked: 8.0,
  resonating: 8.0,
  braced: 6.0,
};

export interface DodgeProfile {
  maxCharges: number;
  cooldownSeconds: number;
  dashDistance: number;
  iframeSeconds: number;
}

/**
 * Pure speed-scaled dodge formula with Combat Feel Preset modifiers:
 * Faster characters receive MORE dodge charges AND shorter per-dodge recharge cooldowns.
 */
export function computeDodgeProfile(
  speedStat: number,
  feelPreset: CombatFeelPresetId = 'balanced',
): DodgeProfile {
  const cfg = COMBAT_FEEL_PRESETS[feelPreset];
  const clamped = Math.max(6, Math.min(30, speedStat));
  const baseCharges = Math.max(1, Math.min(5, Math.floor((clamped - 6) / 3)));
  const maxCharges = Math.max(1, Math.min(6, baseCharges + cfg.dodgeBonusCharges));
  const baseCd = Math.max(0.95, 3.6 - (clamped - 10) * 0.16);
  const cooldownSeconds = Math.max(0.55, Number((baseCd * cfg.dodgeCooldownMult).toFixed(2)));
  const dashDistance = Number(
    ((5.2 + Math.max(0, clamped - 10) * 0.28) * (feelPreset === 'anime_brawl' ? 1.2 : 1.0)).toFixed(2),
  );
  const iframeSeconds = Number(
    ((0.36 + Math.max(0, clamped - 10) * 0.015) * (feelPreset === 'heavy_tactical' ? 1.15 : 1.0)).toFixed(2),
  );
  return { maxCharges, cooldownSeconds, dashDistance, iframeSeconds };
}

/** Normalize angle to [-PI, PI] */
export function normalizeAngle(angle: number): number {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/** Smoothly step `current` angle toward `target` angle along shortest arc */
export function dampAngle(current: number, target: number, lambda: number, dt: number): number {
  const diff = normalizeAngle(target - current);
  return normalizeAngle(current + diff * (1 - Math.exp(-lambda * dt)));
}

/**
 * Compute desired camera yaw:
 *  - Normal follow mode (lockOnTarget == null): camera sits directly behind character
 *    looking in the exact direction the character faces (`playerYaw + PI`).
 *  - Lock-On mode (lockOnTarget != null): camera aligns behind the player pointing
 *    directly at the locked-on enemy so player can strafe/orbit around the target.
 */
export function computeDesiredCameraYaw(
  playerYaw: number,
  playerPos: { x: number; z: number },
  lockOnTarget: { x: number; z: number } | null,
): number {
  if (lockOnTarget) {
    const dx = lockOnTarget.x - playerPos.x;
    const dz = lockOnTarget.z - playerPos.z;
    if (dx * dx + dz * dz > 0.04) {
      const toEnemyYaw = Math.atan2(dx, dz);
      return normalizeAngle(toEnemyYaw + Math.PI);
    }
  }
  return normalizeAngle(playerYaw + Math.PI);
}

/** Follow-mode peek: Q/E offsets yaw; idle damps the offset back behind the character. Mouse look must not write this offset. */
export function stepFollowCameraYawOffset(offset: number, cameraRotateX: number, dt: number): number {
  if (Math.abs(cameraRotateX) > 0.001) {
    return normalizeAngle(offset - cameraRotateX * 2.15 * dt);
  }
  return dampAngle(offset, 0, 3.8, dt);
}

export function getClassKitByStyle(
  styleId: FightingStyleId,
  classKitsDb?: ClassKitData[],
): ClassKitData {
  const list = classKitsDb && classKitsDb.length > 0 ? classKitsDb : DEFAULT_CLASS_KITS;
  return list.find((k) => k.id === styleId) ?? list[0];
}

export function getClassKitForFighter(
  fighter: Pick<CrewMemberData, 'role' | 'fightingStyle'>,
  classKitsDb?: ClassKitData[],
): ClassKitData {
  const styleId = resolveFightingStyle(fighter);
  return getClassKitByStyle(styleId, classKitsDb);
}

export function createInitialClassResource(kit: ClassKitData): ClassResourceRuntime {
  return {
    id: kit.resource.id,
    label: kit.resource.label,
    kind: kit.resource.kind,
    value: Math.max(0, Math.min(kit.resource.max, kit.resource.start)),
    max: kit.resource.max,
    color: kit.resource.color,
    lastBeatTime: 0,
    decaying: false,
  };
}

export function clampClassResource(
  res: ClassResourceRuntime,
  kit: ClassKitData,
): ClassResourceRuntime {
  const clamped = Math.max(0, Math.min(kit.resource.max, res.value));
  return {
    ...res,
    id: kit.resource.id,
    label: kit.resource.label,
    kind: kit.resource.kind,
    max: kit.resource.max,
    color: kit.resource.color,
    value: kit.resource.kind === 'beat-track' ? Number(clamped.toFixed(2)) : Math.round(clamped),
  };
}

export interface OpenWorldEnemy {
  id: string;
  sourceId: string;
  name: string;
  archetype: EnemyAIArchetype;
  hp: number;
  maxHp: number;
  defense: number;
  strength: number;
  speed: number;
  attackDice: string;
  attackRange: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  attackCooldown: number;
  telegraphTimer: number;
  hitFlashTimer: number;
  statuses: Array<{ id: StatusEffectId; timeLeft: number }>;
  coatColor: string;
  accentColor: string;
  xpReward: number;
  goldDrop: number;
  bountyIncrease: number;
  lootTable: Array<{ itemId: string; qty: number }>;
  gruntMemberId?: string;

  // Multi-phase 3D Boss Silhouette & Ground Telegraph fields
  isBoss?: boolean;
  bossArchetype?: BossArchetypeId;
  bossPhase?: BossPhaseIndex;
  bossAuraColor?: string;
  telegraphStyle?: TelegraphStyleId;
  telegraphRadius?: number;
  telegraphMaxDuration?: number;
  telegraphOriginX?: number;
  telegraphOriginZ?: number;
  telegraphAngle?: number;
  telegraphAttackName?: string;

  // Optional PvP Arena Rival Crew identity fields
  fightingStyle?: FightingStyleId;
  role?: CrewMemberData['role'];
  weaponId?: string;

  // Physical knockback impulse velocity & Smash power-up buffs
  kbVx?: number;
  kbVz?: number;
  kbLift?: number;
  activeBuffs?: ActiveArenaBuff[];

  /** Practice arena dummy: stands still, never attacks, recovers after KO. */
  isPracticeDummy?: boolean;
  homeX?: number;
  homeZ?: number;
  recoverTimer?: number;
}

export interface OpenWorldVfxPulse {
  id: string;
  kind:
    | 'slash'
    | 'energy'
    | 'dodge'
    | 'hit'
    | 'guard'
    | 'combo'
    | 'heal'
    | 'beam'
    | 'zone'
    | 'blood'
    | 'knockback'
    | 'powerup';
  x: number;
  y: number;
  z: number;
  color: string;
  createdAt: number;
  endX?: number;
  endZ?: number;
  radius?: number;
}

export interface OpenWorldActiveCharge {
  crewId: string;
  powerId: string;
  powerName: string;
  elapsed: number;
  duration: number;
  cancelOnMove: boolean;
  resourceSpent: number;
  staminaSpent: number;
  aimMode: AimMode;
  aimPoint?: { x: number; z: number } | null;
  facingYaw: number;
  targetEnemyId: string | null;
}

export interface OpenWorldCombatZone {
  id: string;
  kind: 'storm' | 'barricade';
  ownerCrewId: string;
  x: number;
  y: number;
  z: number;
  radius: number;
  timeLeft: number;
  tickAccum: number;
  color: string;
  label: string;
}

export interface FighterAttackSlots {
  jWeapon: WeaponData;
  jPower: PowerData | null;
  kPower: PowerData | null;
  lPower: PowerData | null;
  iCombo: PowerData;
  kit: ClassKitData;
  fightingStyle: FightingStyleId;
}

/**
 * Deterministic J / K / L / I attack slot mapping resolved from the fighter's
 * fighting-style kit (`resolveFightingStyle(fighter)`), never flattening skills
 * by array index or falling back to a universal Twin Tide Volley across styles.
 */
export function getFighterAttackSlots(
  fighter: CrewMemberData,
  powersDb: PowerData[],
  weaponsDb: WeaponData[],
  classKitsDb?: ClassKitData[],
): FighterAttackSlots {
  const jWeapon = weaponsDb.find((w) => w.id === fighter.weaponId) ?? weaponsDb[0];
  const fightingStyle = resolveFightingStyle(fighter);
  const kit = getClassKitByStyle(fightingStyle, classKitsDb);
  const lookupPower = (id: string) =>
    powersDb.find((p) => p.id === id) ?? DEFAULT_POWERS.find((p) => p.id === id) ?? null;

  const jPower = lookupPower(kit.basicPowerId);
  const kPower = lookupPower(kit.signaturePowerIds[0]);
  const lPower = lookupPower(kit.signaturePowerIds[1]);
  const iCombo =
    lookupPower(kit.burstPowerId) ??
    powersDb.find((p) => p.requiredFightingStyle === fightingStyle && p.kitSlot === 'burst') ??
    DEFAULT_POWERS.find((p) => p.id === kit.burstPowerId) ??
    powersDb[0];

  return {
    jWeapon,
    jPower,
    kPower,
    lPower,
    iCombo,
    kit,
    fightingStyle,
  };
}

export interface OpenWorldFightState {
  encounterId: string;
  encounterName: string;
  islandId: string;
  enemies: OpenWorldEnemy[];
  cooldowns: Record<string, number>;
  maxCooldowns: Record<string, number>;
  dodgeCharges: number;
  maxDodgeCharges: number;
  dodgeCooldownTimer: number;
  dodgeCooldownDuration: number;
  dodgeIframeTimer: number;
  guardBuffTimer: number;
  bolsterBuffTimer: number;
  bracedBuffTimer: number;
  classResources: Record<string, ClassResourceRuntime>;
  playerStatuses: Record<string, Array<{ id: StatusEffectId; timeLeft: number }>>;
  riposteArmed: Record<string, boolean>;
  detonationLockouts: Record<string, number>;
  playerPrimerWindows: Record<string, number>;
  activeCharge: OpenWorldActiveCharge | null;
  activeZones: OpenWorldCombatZone[];
  tauntCrewId: string | null;
  tauntTimer: number;
  markedBy: Record<string, string>;
  elapsedFightTime: number;
  lastSkillTimestamp: Record<string, number>;
  aimFeedbackCue: string | null;
  aimFeedbackTimer: number;
  diceFeed: DiceRollEntry[];
  vfxPulses: OpenWorldVfxPulse[];
  victoryRewardClaimed: boolean;
  /** Legacy field kept empty (floor splatters replaced by fast pooled hit bursts & typed numbers) */
  bloodSplatters?: BloodSplatterMark[];
  /** Ephemeral damage-type-colored floating numbers & pooled hit bursts */
  hitPopups?: CombatHitPopup[];
  /** Practice arena overlay: passive dummies, campaign stays intact. */
  isPracticeArena?: boolean;
  /** Battle Arena Super Smash Bros.-style pickups & active buffs */
  isPvpArena?: boolean;
  arenaCenter?: { x: number; y: number; z: number };
  powerUps?: ArenaPowerUp[];
  powerUpSpawnTimer?: number;
  fighterBuffs?: Record<string, ActiveArenaBuff[]>;
  /** Boss Encounter Mode overlay runtime (no separate AppPhase) */
  bossEncounter?: BossEncounterRuntime | null;
  arenaKind?: 'island' | 'ship-deck';
  boardingShipName?: string;
  boardingEnemyShipId?: string;
  boardingMeta?: BoardingDeckMeta;
  gruntGroupId?: string;
}

let owSeq = 1;

export function getAbilityCooldownDuration(
  power?: PowerData | null,
  weapon?: WeaponData | null,
  feelPreset: CombatFeelPresetId = 'balanced',
): number {
  const mult = COMBAT_FEEL_PRESETS[feelPreset].cooldownMult;
  let base: number;
  if (power?.openWorld?.cooldownSeconds !== undefined) {
    base = power.openWorld.cooldownSeconds;
  } else if (!power) {
    base = weapon?.kind === 'heavy' ? 1.35 : weapon?.kind === 'ranged' ? 1.05 : 0.85;
  } else if (power.category === 'crew-combo') {
    base = 9.0;
  } else if (power.category === 'fruit') {
    base = 5.0;
  } else if (power.category === 'weapon-technique') {
    base = 4.5;
  } else {
    base = 6.0;
  }
  return Number(Math.max(0.45, base * mult).toFixed(2));
}

export function ensureCrewClassResource(
  fight: OpenWorldFightState,
  fighter: Pick<CrewMemberData, 'id' | 'role' | 'fightingStyle'>,
  classKitsDb?: ClassKitData[],
): { resource: ClassResourceRuntime; kit: ClassKitData } {
  const kit = getClassKitForFighter(fighter, classKitsDb);
  const existing = fight.classResources[fighter.id];
  if (existing && existing.id === kit.resource.id) {
    return { resource: clampClassResource(existing, kit), kit };
  }
  return { resource: createInitialClassResource(kit), kit };
}

function withCrewResource(
  fight: OpenWorldFightState,
  crewId: string,
  resource: ClassResourceRuntime,
): Record<string, ClassResourceRuntime> {
  return {
    ...fight.classResources,
    [crewId]: resource,
  };
}

function addCrewStatus(
  map: Record<string, Array<{ id: StatusEffectId; timeLeft: number }>>,
  crewId: string,
  statusId: StatusEffectId,
  duration?: number,
): Record<string, Array<{ id: StatusEffectId; timeLeft: number }>> {
  const current = map[crewId] ?? [];
  const next = current.filter((s) => s.id !== statusId);
  next.push({ id: statusId, timeLeft: duration ?? OPEN_WORLD_STATUS_SECONDS[statusId] ?? 6.0 });
  return { ...map, [crewId]: next };
}

function cleanseCrewStatuses(
  map: Record<string, Array<{ id: StatusEffectId; timeLeft: number }>>,
  crewId: string,
  statusesToRemove: StatusEffectId[],
): { nextMap: Record<string, Array<{ id: StatusEffectId; timeLeft: number }>>; removed: StatusEffectId[] } {
  const current = map[crewId] ?? [];
  const removeSet = new Set(statusesToRemove);
  const removed = current.filter((s) => removeSet.has(s.id)).map((s) => s.id);
  const remaining = current.filter((s) => !removeSet.has(s.id));
  return {
    nextMap: { ...map, [crewId]: remaining },
    removed,
  };
}

export function createOpenWorldFightState(params: {
  encounter: EncounterData;
  activeFighter: CrewMemberData;
  squad?: CrewMemberData[];
  enemiesDb: EnemyData[];
  classKitsDb?: ClassKitData[];
  centerPos: { x: number; y: number; z: number };
  getGroundHeight: (x: number, z: number) => number;
  entrySource?: BossEntrySource;
  rivalCrewId?: string | null;
  allowFlee?: boolean;
  gruntGroupId?: string;
  spawnPositions?: Array<{ x: number; z: number; hp?: number; gruntMemberId?: string }>;
}): OpenWorldFightState {
  const enemies: OpenWorldEnemy[] = params.encounter.enemyIds.map((enemyId, idx) => {
    const tpl = params.enemiesDb.find((e) => e.id === enemyId) ?? params.enemiesDb[0];
    const spawned = params.spawnPositions?.[idx];
    const angle = (idx / Math.max(1, params.encounter.enemyIds.length)) * Math.PI * 1.4 - 0.7;
    const dist = tpl.archetype === 'ranged' ? 9.5 : 7.0;
    const ex = spawned ? spawned.x : params.centerPos.x + Math.sin(angle) * dist;
    const ez = spawned ? spawned.z : params.centerPos.z - Math.cos(angle) * dist;
    const ey = Math.max(0.35, params.getGroundHeight(ex, ez));
    const inferredBossArchetype: BossArchetypeId | undefined = inferBossArchetypeId({
      encounterId: params.encounter.id,
      enemyId: tpl.id,
      enemyName: tpl.name,
      archetype: tpl.archetype,
    });
    const bossSpec = inferredBossArchetype ? BOSS_ARCHETYPES[inferredBossArchetype] : undefined;

    return {
      id: `ow-enemy-${tpl.id}-${idx}-${owSeq++}`,
      sourceId: tpl.id,
      name: params.encounter.enemyIds.length > 2 ? `${tpl.name} #${idx + 1}` : tpl.name,
      archetype: tpl.archetype,
      hp: spawned?.hp ?? tpl.stats.maxHp,
      maxHp: tpl.stats.maxHp,
      defense: tpl.stats.defense,
      strength: tpl.stats.strength,
      speed: tpl.stats.speed,
      attackDice: tpl.attackDice,
      attackRange: tpl.attackRange,
      x: ex,
      y: ey,
      z: ez,
      yaw: 0,
      attackCooldown: bossSpec ? 1.8 : 1.4 + idx * 0.55,
      telegraphTimer: 0,
      hitFlashTimer: 0,
      statuses: [],
      coatColor: bossSpec?.coatColor ?? tpl.coatColor,
      accentColor: bossSpec?.accentColor ?? tpl.accentColor,
      xpReward: tpl.xpReward,
      goldDrop: tpl.goldDrop,
      bountyIncrease: tpl.bountyIncrease,
      lootTable: tpl.lootTable,
      gruntMemberId: spawned?.gruntMemberId,
      isBoss: Boolean(bossSpec),
      bossArchetype: inferredBossArchetype,
      bossPhase: bossSpec ? 1 : undefined,
      bossAuraColor: bossSpec?.auraColor,
      telegraphStyle: bossSpec ? 'ring' : undefined,
      telegraphRadius: bossSpec?.telegraphRadius,
      telegraphMaxDuration: bossSpec?.telegraphDuration,
      telegraphAttackName: bossSpec?.primaryTelegraphName,
    };
  });

  const primaryBoss = enemies.find((e) => e.isBoss && e.bossArchetype);
  const baseBossRt: BossEncounterRuntime | null = primaryBoss
    ? createBossEncounterRuntime({
        specId: primaryBoss.bossArchetype!,
        encounterId: params.encounter.id,
        entrySource: params.entrySource ?? 'exploration',
        arenaCenter: params.centerPos,
      })
    : null;
  const bossEncounter: BossEncounterRuntime | null = baseBossRt
    ? {
        ...baseBossRt,
        ...(params.rivalCrewId ? { rivalCrewId: params.rivalCrewId } : {}),
        ...(typeof params.allowFlee === 'boolean' ? { allowFlee: params.allowFlee } : {}),
      }
    : null;

  const baseDodgeProfile = computeDodgeProfile(params.activeFighter.stats.speed);
  const dodgeProfile = bossEncounter
    ? computeBossDodgeProfile(baseDodgeProfile)
    : baseDodgeProfile;

  const classResources: Record<string, ClassResourceRuntime> = {};
  const initRoster = params.squad && params.squad.length > 0 ? params.squad : [params.activeFighter];
  for (const member of initRoster) {
    const kit = getClassKitForFighter(member, params.classKitsDb);
    classResources[member.id] = createInitialClassResource(kit);
  }
  if (!classResources[params.activeFighter.id]) {
    const activeKit = getClassKitForFighter(params.activeFighter, params.classKitsDb);
    classResources[params.activeFighter.id] = createInitialClassResource(activeKit);
  }

  const activeKit = getClassKitForFighter(params.activeFighter, params.classKitsDb);

  return {
    encounterId: params.encounter.id,
    encounterName: params.encounter.name,
    islandId: params.encounter.islandId,
    enemies,
    cooldowns: {},
    maxCooldowns: {},
    dodgeCharges: dodgeProfile.maxCharges,
    maxDodgeCharges: dodgeProfile.maxCharges,
    dodgeCooldownTimer: 0,
    dodgeCooldownDuration: dodgeProfile.cooldownSeconds,
    dodgeIframeTimer: 0,
    guardBuffTimer: 0,
    bolsterBuffTimer: 0,
    bracedBuffTimer: 0,
    classResources,
    playerStatuses: {},
    riposteArmed: {},
    detonationLockouts: {},
    playerPrimerWindows: {},
    activeCharge: null,
    activeZones: [],
    tauntCrewId: null,
    tauntTimer: 0,
    markedBy: {},
    elapsedFightTime: 0,
    lastSkillTimestamp: {},
    aimFeedbackCue: null,
    aimFeedbackTimer: 0,
    diceFeed: [
      {
        id: `ow-roll-${owSeq++}`,
        timestamp: Date.now(),
        actorName: params.activeFighter.name,
        label: bossEncounter ? `${primaryBoss?.name ?? params.encounter.name} · Boss` : `${activeKit.name} · Clash`,
        total: enemies.length,
        detail: bossEncounter
          ? `Boss Encounter engaged! Watch ground telegraphs, break poise, and charge [F] Ultimate.`
          : `Engaged ${params.encounter.name}! (${dodgeProfile.maxCharges} Dodges · ${dodgeProfile.cooldownSeconds}s CD)`,
      },
    ],
    vfxPulses: [],
    victoryRewardClaimed: false,
    bossEncounter,
    gruntGroupId: params.gruntGroupId,
  };
}

/** Stage an instant live 3D Multi-Phase Boss Variation Fight directly in front of the player */
export function createBossTestFightState(params: {
  archetypeId: BossArchetypeId;
  telegraphStyle: TelegraphStyleId;
  feelPreset: CombatFeelPresetId;
  activeFighter: CrewMemberData;
  squad?: CrewMemberData[];
  classKitsDb?: ClassKitData[];
  islandId: string;
  centerPos: { x: number; y: number; z: number };
  facingYaw: number;
  getGroundHeight: (x: number, z: number) => number;
}): OpenWorldFightState {
  const spec = BOSS_ARCHETYPES[params.archetypeId];
  const dodgeProfile = computeBossDodgeProfile(
    computeDodgeProfile(params.activeFighter.stats.speed, params.feelPreset),
  );
  const bx = params.centerPos.x + Math.sin(params.facingYaw) * 8.5;
  const bz = params.centerPos.z + Math.cos(params.facingYaw) * 8.5;
  const by = Math.max(0.35, params.getGroundHeight(bx, bz));

  const boss: OpenWorldEnemy = {
    id: `ow-boss-${spec.id}-${owSeq++}`,
    sourceId: `boss-${spec.id}`,
    name: `${spec.name} · ${spec.title}`,
    archetype: 'commander',
    hp: spec.maxHp,
    maxHp: spec.maxHp,
    defense: spec.defense,
    strength: spec.strength,
    speed: spec.speed,
    attackDice: spec.attackDice,
    attackRange: spec.attackRange,
    x: bx,
    y: by,
    z: bz,
    yaw: normalizeAngle(params.facingYaw + Math.PI),
    attackCooldown: 1.6,
    telegraphTimer: 0,
    hitFlashTimer: 0,
    statuses: [],
    coatColor: spec.coatColor,
    accentColor: spec.accentColor,
    xpReward: spec.xpReward,
    goldDrop: spec.goldDrop,
    bountyIncrease: spec.bountyIncrease,
    lootTable: [
      { itemId: 'flame-stone', qty: 1 },
      { itemId: 'shock-coil', qty: 1 },
    ],
    isBoss: true,
    bossArchetype: spec.id,
    bossPhase: 1,
    bossAuraColor: spec.auraColor,
    telegraphStyle: params.telegraphStyle,
    telegraphRadius: spec.telegraphRadius,
    telegraphMaxDuration: spec.telegraphDuration,
    telegraphOriginX: bx,
    telegraphOriginZ: bz,
    telegraphAngle: normalizeAngle(params.facingYaw + Math.PI),
    telegraphAttackName: spec.primaryTelegraphName,
  };

  const bossEncounter = createBossEncounterRuntime({
    specId: spec.id,
    encounterId: `boss-test-${spec.id}`,
    entrySource: 'lab',
    arenaCenter: params.centerPos,
  });

  const classResources: Record<string, ClassResourceRuntime> = {};
  const initRoster = params.squad && params.squad.length > 0 ? params.squad : [params.activeFighter];
  for (const member of initRoster) {
    const kit = getClassKitForFighter(member, params.classKitsDb);
    classResources[member.id] = createInitialClassResource(kit);
  }
  if (!classResources[params.activeFighter.id]) {
    const activeKit = getClassKitForFighter(params.activeFighter, params.classKitsDb);
    classResources[params.activeFighter.id] = createInitialClassResource(activeKit);
  }

  return {
    encounterId: `boss-test-${spec.id}`,
    encounterName: `${spec.name} (${params.telegraphStyle.toUpperCase()} Telegraphs)`,
    islandId: params.islandId,
    enemies: [boss],
    cooldowns: {},
    maxCooldowns: {},
    dodgeCharges: dodgeProfile.maxCharges,
    maxDodgeCharges: dodgeProfile.maxCharges,
    dodgeCooldownTimer: 0,
    dodgeCooldownDuration: dodgeProfile.cooldownSeconds,
    dodgeIframeTimer: 0,
    guardBuffTimer: 0,
    bolsterBuffTimer: 0,
    bracedBuffTimer: 0,
    classResources,
    playerStatuses: {},
    riposteArmed: {},
    detonationLockouts: {},
    playerPrimerWindows: {},
    activeCharge: null,
    activeZones: [],
    tauntCrewId: null,
    tauntTimer: 0,
    markedBy: {},
    elapsedFightTime: 0,
    lastSkillTimestamp: {},
    aimFeedbackCue: null,
    aimFeedbackTimer: 0,
    diceFeed: [
      {
        id: `ow-roll-${owSeq++}`,
        timestamp: Date.now(),
        actorName: spec.name,
        label: 'Boss Showdown',
        total: spec.maxHp,
        detail: `Phase 1 active · Watch ${params.telegraphStyle} ground telegraphs & dodge [U/Ctrl]!`,
      },
    ],
    vfxPulses: [
      {
        id: `vfx-${owSeq++}`,
        kind: 'energy',
        x: bx,
        y: by + 1.4,
        z: bz,
        color: spec.auraColor,
        createdAt: Date.now(),
      },
    ],
    victoryRewardClaimed: false,
    bossEncounter,
  };
}

/** Check if a player position falls inside a boss's active Ring / Cone / Wave telegraph zone */
export function isPositionInsideBossTelegraph(
  boss: OpenWorldEnemy,
  pos: { x: number; y?: number; z: number },
  options?: {
    halfAngle?: number;
    bandWidth?: number;
    waveProgress?: number;
    groundY?: number;
  },
): boolean {
  const ox = boss.telegraphOriginX ?? boss.x;
  const oz = boss.telegraphOriginZ ?? boss.z;
  const phaseMult = boss.bossPhase === 3 ? 1.25 : boss.bossPhase === 2 ? 1.2 : 1.0;
  const radius = (boss.telegraphRadius ?? 5.5) * phaseMult;
  return isInsideBossTelegraph({
    style: boss.telegraphStyle ?? 'ring',
    origin: { x: ox, y: options?.groundY ?? boss.y, z: oz },
    pos,
    radius,
    yaw: boss.telegraphAngle ?? boss.yaw,
    halfAngle: options?.halfAngle,
    bandWidth: options?.bandWidth,
    waveProgress: options?.waveProgress,
  });
}

/**
 * Cancel an active charged burst skill (e.g. Gilded Execution on move/dodge/swap/mode switch):
 * refunds 50% of spent resource rounded down and sets a 1.5s short cooldown.
 */
export function cancelOpenWorldCharge(
  fight: OpenWorldFightState,
  reason: string,
  classKitsDb?: ClassKitData[],
): { fight: OpenWorldFightState; cancelled: boolean; refundedResource: number } {
  const charge = fight.activeCharge;
  if (!charge) return { fight, cancelled: false, refundedResource: 0 };

  const refund = Math.floor(charge.resourceSpent * 0.5);
  const nextResources = { ...fight.classResources };
  const curRes = nextResources[charge.crewId];
  if (curRes && refund > 0) {
    const maxVal = curRes.max;
    nextResources[charge.crewId] = {
      ...curRes,
      value: Math.min(maxVal, curRes.value + refund),
    };
  }
  void classKitsDb;

  const cdKey = charge.powerId;
  const nextCooldowns = {
    ...fight.cooldowns,
    [cdKey]: CHARGE_CANCEL_COOLDOWN_SECONDS,
    'team-combo': CHARGE_CANCEL_COOLDOWN_SECONDS,
  };
  const nextMaxCooldowns = {
    ...fight.maxCooldowns,
    [cdKey]: CHARGE_CANCEL_COOLDOWN_SECONDS,
    'team-combo': CHARGE_CANCEL_COOLDOWN_SECONDS,
  };

  return {
    cancelled: true,
    refundedResource: refund,
    fight: {
      ...fight,
      activeCharge: null,
      classResources: nextResources,
      cooldowns: nextCooldowns,
      maxCooldowns: nextMaxCooldowns,
      aimFeedbackCue: `${charge.powerName} cancelled (${reason}) · +${refund} refunded`,
      aimFeedbackTimer: 2.0,
      diceFeed: [
        ...fight.diceFeed,
        {
          id: `ow-roll-${owSeq++}`,
          timestamp: Date.now(),
          actorName: charge.powerName,
          label: 'Charge Cancelled',
          total: refund,
          detail: `Cancelled (${reason}) — refunded ${refund} resource (${CHARGE_CANCEL_COOLDOWN_SECONDS}s short CD)`,
        },
      ].slice(-14),
    },
  };
}

/**
 * Execute a real-time fighting-style strike/power with:
 *  - Two-axis melee strike geometry (`meleeStrike.ts`) — Z-Burst lunge ONLY in Target Lock or authored dashDistance
 *  - Free Aim vs Target Lock ranged targeting with per-power `beamHalfWidth` & "No lock" cue
 *  - Class resources, charged skills (Gilded Execution / Field Surgery), Riposte, Hunter's Mark,
 *    Triage cleanse, Galley Tonic, Weather-Mage interrupt (<2m), Marksman soft-fail (<3m),
 *    4.0s per-target detonation lockout, and 2.5s player-priority primer window.
 */
export function resolveOpenWorldPlayerAction(params: {
  fight: OpenWorldFightState;
  actor: CrewMemberData;
  actorPos: { x: number; y: number; z: number };
  facingYaw?: number;
  aimMode?: AimMode;
  aimPoint?: { x: number; z: number } | null;
  targetEnemyId: string | null;
  weapon?: WeaponData;
  power?: PowerData;
  powersDb?: PowerData[];
  classKitsDb?: ClassKitData[];
  standingAllies?: CrewMemberData[];
  feelPreset?: CombatFeelPresetId;
  skipCharge?: boolean;
  allowUnderResourcedFallback?: boolean;
  rng?: RngFn;
}): {
  fight: OpenWorldFightState;
  executed: boolean;
  startedCharge?: boolean;
  staminaSpent: number;
  healSelf: number;
  healAllies: number;
  cleanseAllies?: StatusEffectId[];
  dashToPos?: { x: number; z: number };
  hitLanded: boolean;
  heavyKnockback?: boolean;
  noLockCue?: boolean;
  softFailed?: boolean;
  interrupted?: boolean;
  detonatedCount?: number;
} {
  const rng = params.rng ?? Math.random;
  const feelPreset = params.feelPreset ?? 'balanced';
  const feelCfg = COMBAT_FEEL_PRESETS[feelPreset];
  const { fight, actor, actorPos, weapon, power, classKitsDb } = params;
  const powersDb = params.powersDb && params.powersDb.length > 0 ? params.powersDb : DEFAULT_POWERS;
  const { resource: initialResource, kit } = ensureCrewClassResource(fight, actor, classKitsDb);
  const effectivePower =
    power ?? powersDb.find((p) => p.id === kit.basicPowerId) ?? DEFAULT_POWERS.find((p) => p.id === kit.basicPowerId);

  const slotKey = power ? (power.kitSlot === 'burst' ? 'team-combo' : power.id) : 'weapon';
  const secondaryCdKey = power ? power.id : 'weapon';
  // Square / Triangle basics share the weapon slot. A cooldown there discards the next press.
  const isBasicStrike = !power;

  // Reject if currently charging another skill
  if (fight.activeCharge && !params.skipCharge) {
    return {
      fight,
      executed: false,
      staminaSpent: 0,
      healSelf: 0,
      healAllies: 0,
      hitLanded: false,
    };
  }

  // Cooldown check for powers, team combo, and other slotted skills only
  if (
    !isBasicStrike &&
    ((fight.cooldowns[slotKey] ?? 0) > 0.02 || (fight.cooldowns[secondaryCdKey] ?? 0) > 0.02)
  ) {
    return {
      fight,
      executed: false,
      staminaSpent: 0,
      healSelf: 0,
      healAllies: 0,
      hitLanded: false,
    };
  }

  const cdDuration = getAbilityCooldownDuration(effectivePower, weapon, feelPreset);
  const allyBonusStamina =
    power?.kitSlot === 'burst' && (params.standingAllies?.length ?? 0) > 2
      ? ((params.standingAllies?.length ?? 0) - 2) * 4
      : 0;
  const staminaCost = power
    ? power.staminaCost + allyBonusStamina
    : Math.max(4, Math.floor((weapon?.staminaCost ?? 8) * 0.5));

  // Resource cost check
  const reqCost = power?.openWorld?.resourceCost ?? 0;
  let resourcePenaltyMult = 1.0;
  let resourceSpent = 0;
  if (reqCost > 0) {
    if (initialResource.value < reqCost) {
      if (params.allowUnderResourcedFallback && power?.kitSlot === 'burst' && !power.openWorld?.chargeSeconds) {
        resourcePenaltyMult = 0.7;
        resourceSpent = Math.floor(initialResource.value);
      } else {
        const cue = `Need ${reqCost} ${initialResource.label} (have ${Math.floor(initialResource.value)})`;
        return {
          fight: {
            ...fight,
            aimFeedbackCue: cue,
            aimFeedbackTimer: 1.8,
            diceFeed: [
              ...fight.diceFeed,
              {
                id: `ow-roll-${owSeq++}`,
                timestamp: Date.now(),
                actorName: actor.name,
                label: power?.name ?? 'Skill',
                total: Math.floor(initialResource.value),
                detail: cue,
              },
            ].slice(-14),
          },
          executed: false,
          staminaSpent: 0,
          healSelf: 0,
          healAllies: 0,
          hitLanded: false,
        };
      }
    } else {
      resourceSpent = reqCost;
    }
  }

  const aimMode: AimMode = params.aimMode ?? (params.targetEnemyId ? 'target-lock' : 'free-aim');
  const facingYaw = params.facingYaw ?? 0;

  // Charged skill startup (Gilded Execution 1.2s, Field Surgery 1.4s)
  if (power?.openWorld?.chargeSeconds && power.openWorld.chargeSeconds > 0 && !params.skipCharge) {
    // Check Target Lock before committing to a charged beam
    if (power.openWorld.hitShape === 'beam' && aimMode === 'target-lock') {
      const hasLocked = fight.enemies.some((e) => e.hp > 0 && e.id === params.targetEnemyId);
      if (!hasLocked) {
        return {
          fight: {
            ...fight,
            aimFeedbackCue: 'No lock — select a target [Q/E] or switch to Free Aim [R]',
            aimFeedbackTimer: 1.8,
          },
          executed: false,
          staminaSpent: 0,
          healSelf: 0,
          healAllies: 0,
          hitLanded: false,
          noLockCue: true,
        };
      }
    }

    const updatedRes = clampClassResource(
      {
        ...initialResource,
        value: Math.max(0, initialResource.value - resourceSpent),
        lastBeatTime: fight.elapsedFightTime,
      },
      kit,
    );
    const charge: OpenWorldActiveCharge = {
      crewId: actor.id,
      powerId: power.id,
      powerName: power.name,
      elapsed: 0,
      duration: power.openWorld.chargeSeconds,
      cancelOnMove: Boolean(power.openWorld.cancelOnMove),
      resourceSpent,
      staminaSpent: staminaCost,
      aimMode,
      aimPoint: params.aimPoint ?? null,
      facingYaw,
      targetEnemyId: params.targetEnemyId,
    };
    return {
      fight: {
        ...fight,
        classResources: withCrewResource(fight, actor.id, updatedRes),
        activeCharge: charge,
        lastSkillTimestamp: { ...fight.lastSkillTimestamp, [actor.id]: fight.elapsedFightTime },
        diceFeed: [
          ...fight.diceFeed,
          {
            id: `ow-roll-${owSeq++}`,
            timestamp: Date.now(),
            actorName: actor.name,
            label: `Charging · ${power.name}`,
            total: Math.round(power.openWorld.chargeSeconds * 10) / 10,
            detail: `Channeling ${power.name} (${power.openWorld.chargeSeconds.toFixed(1)}s${power.openWorld.cancelOnMove ? ' · hold still!' : ''})`,
          },
        ].slice(-14),
      },
      executed: true,
      startedCharge: true,
      staminaSpent: staminaCost,
      healSelf: 0,
      healAllies: 0,
      hitLanded: false,
    };
  }

  // Helper to apply resource spend + gain
  const gainAmt = effectivePower?.openWorld?.resourceGain ?? 0;
  const applyResourceDelta = (
    baseRes: ClassResourceRuntime,
    spent: number,
    gained: number,
  ): ClassResourceRuntime => {
    const net = baseRes.value - spent + gained;
    return clampClassResource(
      {
        ...baseRes,
        value: net,
        lastBeatTime: gained > 0 || spent > 0 ? fight.elapsedFightTime : baseRes.lastBeatTime,
        decaying: false,
      },
      kit,
    );
  };

  const nextCooldowns = isBasicStrike
    ? { ...fight.cooldowns }
    : {
        ...fight.cooldowns,
        [slotKey]: cdDuration,
        ...(power ? { [power.id]: cdDuration } : {}),
      };
  const nextMaxCooldowns = isBasicStrike
    ? { ...fight.maxCooldowns }
    : {
        ...fight.maxCooldowns,
        [slotKey]: cdDuration,
        ...(power ? { [power.id]: cdDuration } : {}),
      };

  // =========================================================================
  // 1. SELF-BUFF / AURA / SUPPORT HEAL / BARRICADE COVER SKILLS
  // =========================================================================
  const hitShape = effectivePower?.openWorld?.hitShape ?? (weapon?.kind === 'ranged' ? 'projectile' : 'melee-arc');
  const isPureSupport = Boolean(
    power &&
      (power.damageDice === '0d0' ||
        hitShape === 'self-buff' ||
        (hitShape === 'aura' && (power.healAmount ?? 0) > 0 && power.damageDice === '0d0')),
  );

  if (power && isPureSupport) {
    const nextRes = applyResourceDelta(initialResource, params.skipCharge ? 0 : resourceSpent, gainAmt);
    let nextPlayerStatuses = { ...fight.playerStatuses };
    let nextRiposte = { ...fight.riposteArmed };
    let guardBuffTimer = fight.guardBuffTimer;
    let bolsterBuffTimer = fight.bolsterBuffTimer;
    let bracedBuffTimer = fight.bracedBuffTimer;
    let tauntCrewId = fight.tauntCrewId;
    let tauntTimer = fight.tauntTimer;
    let dashToPos: { x: number; z: number } | undefined;

    if (power.statusEffect === 'guarded') {
      guardBuffTimer = OPEN_WORLD_STATUS_SECONDS.guarded;
      nextPlayerStatuses = addCrewStatus(nextPlayerStatuses, actor.id, 'guarded');
    }
    if (power.statusEffect === 'bolstered') {
      bolsterBuffTimer = OPEN_WORLD_STATUS_SECONDS.bolstered;
      nextPlayerStatuses = addCrewStatus(nextPlayerStatuses, actor.id, 'bolstered');
    }
    if (power.statusEffect === 'braced') {
      bracedBuffTimer = OPEN_WORLD_STATUS_SECONDS.braced;
      nextPlayerStatuses = addCrewStatus(nextPlayerStatuses, actor.id, 'braced');
    }
    if (power.id === 'pwr-brace-plate') {
      guardBuffTimer = OPEN_WORLD_STATUS_SECONDS.guarded;
      bracedBuffTimer = OPEN_WORLD_STATUS_SECONDS.braced;
      nextPlayerStatuses = addCrewStatus(nextPlayerStatuses, actor.id, 'guarded');
      nextPlayerStatuses = addCrewStatus(nextPlayerStatuses, actor.id, 'braced');
      tauntCrewId = actor.id;
      tauntTimer = 6.0;
    }
    if (power.openWorld?.grantsRiposte) {
      nextRiposte = { ...nextRiposte, [actor.id]: true };
      bracedBuffTimer = OPEN_WORLD_STATUS_SECONDS.braced;
      nextPlayerStatuses = addCrewStatus(nextPlayerStatuses, actor.id, 'braced');
    }
    if (power.openWorld?.dashDistance && power.openWorld.dashDistance > 0) {
      // Sidestep / Foresight Step dash perpendicular-back or along facing
      const stepYaw = power.id === 'pwr-foresight-step' ? facingYaw + Math.PI * 0.5 : facingYaw;
      dashToPos = {
        x: actorPos.x + Math.sin(stepYaw) * power.openWorld.dashDistance,
        z: actorPos.z + Math.cos(stepYaw) * power.openWorld.dashDistance,
      };
    }

    const cleanseList = power.openWorld?.cleanseStatuses ?? [];
    let cleansedNames: StatusEffectId[] = [];
    if (cleanseList.length > 0) {
      const cleaned = cleanseCrewStatuses(nextPlayerStatuses, actor.id, cleanseList);
      nextPlayerStatuses = cleaned.nextMap;
      cleansedNames = cleaned.removed;
      for (const ally of params.standingAllies ?? []) {
        const ac = cleanseCrewStatuses(nextPlayerStatuses, ally.id, cleanseList);
        nextPlayerStatuses = ac.nextMap;
      }
    }

    const rawHeal = power.healAmount ?? 0;
    const isPartyPool = power.id === 'pwr-field-surgery';
    const partySize = Math.max(1, 1 + (params.standingAllies?.length ?? 0));
    const perMemberHeal = isPartyPool ? Math.max(12, Math.round(rawHeal / Math.min(3, partySize))) : rawHeal;
    const isAllyAura = hitShape === 'aura';

    const detailParts: string[] = [];
    if (rawHeal > 0) {
      detailParts.push(
        isPartyPool
          ? `Party Surgery pool +${rawHeal} HP (+${perMemberHeal} each)`
          : `Restored +${rawHeal} HP`,
      );
    }
    if (cleansedNames.length > 0) detailParts.push(`Cleansed ${cleansedNames.join(', ')}`);
    else if (cleanseList.length > 0) detailParts.push('Cleansed debuffs');
    if (power.openWorld?.grantsRiposte) detailParts.push('Riposte Armed (negates 1 hit + counter)');
    if (power.id === 'pwr-brace-plate') detailParts.push('Guarded + Braced + Taunt 7.5m');
    if (power.statusEffect) detailParts.push(`+${power.statusEffect.toUpperCase()}`);
    if (dashToPos) detailParts.push(`Sidestep ${power.openWorld?.dashDistance}m`);
    detailParts.push(`${cdDuration}s CD`);

    const nextFight: OpenWorldFightState = {
      ...fight,
      cooldowns: nextCooldowns,
      maxCooldowns: nextMaxCooldowns,
      guardBuffTimer,
      bolsterBuffTimer,
      bracedBuffTimer,
      tauntCrewId,
      tauntTimer,
      classResources: withCrewResource(fight, actor.id, nextRes),
      playerStatuses: nextPlayerStatuses,
      riposteArmed: nextRiposte,
      lastSkillTimestamp: { ...fight.lastSkillTimestamp, [actor.id]: fight.elapsedFightTime },
      diceFeed: [
        ...fight.diceFeed,
        {
          id: `ow-roll-${owSeq++}`,
          timestamp: Date.now(),
          actorName: actor.name,
          label: power.name,
          total: rawHeal > 0 ? rawHeal : 1,
          detail: detailParts.join(' · '),
        },
      ].slice(-14),
      vfxPulses: [
        ...fight.vfxPulses.slice(-6),
        {
          id: `vfx-${owSeq++}`,
          kind: rawHeal > 0 ? 'heal' : 'guard',
          x: actorPos.x,
          y: actorPos.y + 1.1,
          z: actorPos.z,
          color: kit.accentColor,
          createdAt: Date.now(),
        },
      ],
    };

    return {
      fight: nextFight,
      executed: true,
      staminaSpent: params.skipCharge ? 0 : staminaCost,
      healSelf: perMemberHeal,
      healAllies: isAllyAura ? perMemberHeal : 0,
      cleanseAllies: cleanseList.length > 0 ? cleanseList : undefined,
      dashToPos,
      hitLanded: true,
    };
  }

  // =========================================================================
  // 2. OFFENSIVE & HYBRID SKILLS (Melee Geometry, Ranged Aim, Zone, Aura)
  // =========================================================================
  const living = fight.enemies.filter((e) => e.hp > 0);
  if (living.length === 0) {
    return {
      fight,
      executed: false,
      staminaSpent: 0,
      healSelf: 0,
      healAllies: 0,
      hitLanded: false,
    };
  }

  // Weather-Mage Squall Bolt close-quarters interrupt (< 2m enemy crowds caster)
  if (power?.id === 'pwr-squall-bolt') {
    const crowding = living.find((e) => Math.hypot(e.x - actorPos.x, e.z - actorPos.z) < 2.0);
    if (crowding) {
      const shortCd = 1.5;
      return {
        fight: {
          ...fight,
          cooldowns: { ...fight.cooldowns, [slotKey]: shortCd, [power.id]: shortCd },
          maxCooldowns: { ...fight.maxCooldowns, [slotKey]: shortCd, [power.id]: shortCd },
          aimFeedbackCue: `Squall Bolt interrupted — ${crowding.name} inside 2m!`,
          aimFeedbackTimer: 2.0,
          diceFeed: [
            ...fight.diceFeed,
            {
              id: `ow-roll-${owSeq++}`,
              timestamp: Date.now(),
              actorName: actor.name,
              label: `${power.name} Interrupted`,
              total: 0,
              isMiss: true,
              detail: `${crowding.name} crowded within 2m — cast interrupted (${shortCd}s CD)`,
            },
          ].slice(-14),
        },
        executed: true,
        staminaSpent: Math.floor(staminaCost * 0.5),
        healSelf: 0,
        healAllies: 0,
        hitLanded: false,
        interrupted: true,
      };
    }
  }

  let effectiveActorPos = { ...actorPos };
  let dashToPos: { x: number; z: number } | undefined;
  let strikeYaw = facingYaw;
  let hitTargets: OpenWorldEnemy[] = [];
  let beamEnd: { x: number; z: number } | undefined;
  let softFailed = false;
  let spawnedZone: OpenWorldCombatZone | null = null;

  const isMeleeShape = hitShape === 'melee-arc' || hitShape === 'cone';
  const isRangedShape = hitShape === 'projectile' || hitShape === 'beam';
  const isZoneShape = hitShape === 'zone';
  const isAuraOffensive = hitShape === 'aura';

  if (isMeleeShape) {
    const profile = resolveMeleeStrikeProfile(weapon, effectivePower, kit);
    const authoredDash = effectivePower?.openWorld?.dashDistance ?? 0;

    if (aimMode === 'target-lock' && params.targetEnemyId) {
      const locked = living.find((e) => e.id === params.targetEnemyId);
      if (locked) {
        const dx = locked.x - actorPos.x;
        const dz = locked.z - actorPos.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.05) strikeYaw = Math.atan2(dx, dz);

        const maxLunge = 15.5 + feelCfg.lungeRangeBonus;
        if (dist > profile.reach && dist <= maxLunge) {
          const stopDist = Math.max(1.2, profile.reach * 0.65);
          const ratio = Math.max(0, (dist - stopDist) / dist);
          dashToPos = {
            x: actorPos.x + dx * ratio,
            z: actorPos.z + dz * ratio,
          };
          effectiveActorPos = { x: dashToPos.x, y: actorPos.y, z: dashToPos.z };
        } else if (dist > maxLunge) {
          return {
            fight: {
              ...fight,
              aimFeedbackCue: `${locked.name} is ${dist.toFixed(1)}m away — close in!`,
              aimFeedbackTimer: 1.6,
              diceFeed: [
                ...fight.diceFeed,
                {
                  id: `ow-roll-${owSeq++}`,
                  timestamp: Date.now(),
                  actorName: actor.name,
                  label: 'Out of Reach',
                  total: Math.round(dist),
                  detail: `${locked.name} is ${dist.toFixed(1)}m away — close in or lock on!`,
                },
              ].slice(-14),
            },
            executed: false,
            staminaSpent: 0,
            healSelf: 0,
            healAllies: 0,
            hitLanded: false,
          };
        }
      }
    } else if (authoredDash > 0) {
      // Free Aim with an explicit dash power (e.g. Rising Slash 2.2m, Twin Eclipse 4.0m)
      dashToPos = {
        x: actorPos.x + Math.sin(strikeYaw) * authoredDash,
        z: actorPos.z + Math.cos(strikeYaw) * authoredDash,
      };
      effectiveActorPos = { x: dashToPos.x, y: actorPos.y, z: dashToPos.z };
    }

    const meleeCandidates = living.map((e) => ({
      ...e,
      hurtboxRadius: e.isBoss && e.bossArchetype ? getBossHurtboxRadius(e.bossArchetype) : 0,
    }));
    hitTargets = filterMeleeTargets(effectiveActorPos, strikeYaw, meleeCandidates, profile);
    // Single-target narrow strikes hit the closest target inside the wedge; wide arcs/cones cleave all inside!
    if (profile.strikeShape === 'narrow' && hitTargets.length > 1) {
      hitTargets = [hitTargets[0]];
    }
  } else if (isRangedShape) {
    const range = effectivePower?.range ?? weapon?.range ?? 14;
    const beamHalfWidth = effectivePower?.openWorld?.aim?.beamHalfWidth ?? DEFAULT_BEAM_HALF_WIDTH;
    const rangedCandidates = living.map((e) => ({
      ...e,
      capsuleRadius: e.isBoss && e.bossArchetype ? getBossRangedCapsuleRadius(e.bossArchetype) : 0,
    }));
    const rangedRes = filterRangedTargets({
      origin: actorPos,
      aimMode,
      aimPoint: params.aimPoint,
      facingYaw,
      range,
      beamHalfWidth,
      lockedTargetId: params.targetEnemyId,
      targets: rangedCandidates,
      pierce: hitShape === 'beam',
    });

    if (rangedRes.noLockCue) {
      return {
        fight: {
          ...fight,
          aimFeedbackCue: 'No lock — lock a target [Q/E] or press [R] for Free Aim',
          aimFeedbackTimer: 1.8,
          diceFeed: [
            ...fight.diceFeed,
            {
              id: `ow-roll-${owSeq++}`,
              timestamp: Date.now(),
              actorName: actor.name,
              label: 'No Lock',
              total: 0,
              isMiss: true,
              detail: 'Target Lock active with no locked target — press [Q/E] or toggle Free Aim [R].',
            },
          ].slice(-14),
        },
        executed: false,
        staminaSpent: 0,
        healSelf: 0,
        healAllies: 0,
        hitLanded: false,
        noLockCue: true,
      };
    }

    strikeYaw = rangedRes.aimYaw;
    beamEnd = rangedRes.beamEnd;
    hitTargets = rangedRes.hits;

    // Crow's-Nest Marksman <3m melee soft-fail
    const minRange = effectivePower?.openWorld?.aim?.minRange ?? 0;
    if (minRange >= 3.0 && hitTargets.length > 0) {
      const closestDist = Math.hypot(hitTargets[0].x - actorPos.x, hitTargets[0].z - actorPos.z);
      if (closestDist < minRange) {
        softFailed = true;
      }
    }
  } else if (isZoneShape && power) {
    const radius = power.openWorld?.radius ?? power.aoeRadius ?? 4.2;
    const locked = params.targetEnemyId ? living.find((e) => e.id === params.targetEnemyId) : undefined;
    const zoneCenter =
      power.id === 'pwr-drydock-barricade'
        ? { x: actorPos.x + Math.sin(facingYaw) * 1.8, y: actorPos.y, z: actorPos.z + Math.cos(facingYaw) * 1.8 }
        : locked
          ? { x: locked.x, y: locked.y, z: locked.z }
          : params.aimPoint
            ? { x: params.aimPoint.x, y: actorPos.y, z: params.aimPoint.z }
            : { x: actorPos.x + Math.sin(facingYaw) * 5.0, y: actorPos.y, z: actorPos.z + Math.cos(facingYaw) * 5.0 };

    spawnedZone = {
      id: `ow-zone-${owSeq++}`,
      kind: power.id === 'pwr-drydock-barricade' ? 'barricade' : 'storm',
      ownerCrewId: actor.id,
      x: zoneCenter.x,
      y: zoneCenter.y,
      z: zoneCenter.z,
      radius,
      timeLeft: power.openWorld?.zoneDurationSeconds ?? 6.0,
      tickAccum: 0,
      color: power.id === 'pwr-drydock-barricade' ? '#a3e635' : '#4fd1c5',
      label: power.name,
    };

    hitTargets = living.filter((e) => Math.hypot(e.x - zoneCenter.x, e.z - zoneCenter.z) <= radius + 0.35);
  } else if (isAuraOffensive && power) {
    const radius = power.openWorld?.radius ?? power.aoeRadius ?? 6.0;
    hitTargets = living.filter((e) => Math.hypot(e.x - actorPos.x, e.z - actorPos.z) <= radius + 0.35);
  }

  // Whiffed swing/shot (still executes cooldown, zero auto-pull in Free Aim!)
  if (hitTargets.length === 0 && !spawnedZone) {
    const nextRes = applyResourceDelta(initialResource, params.skipCharge ? 0 : resourceSpent, 0);
    return {
      fight: {
        ...fight,
        cooldowns: nextCooldowns,
        maxCooldowns: nextMaxCooldowns,
        classResources: withCrewResource(fight, actor.id, nextRes),
        lastSkillTimestamp: { ...fight.lastSkillTimestamp, [actor.id]: fight.elapsedFightTime },
        diceFeed: [
          ...fight.diceFeed,
          {
            id: `ow-roll-${owSeq++}`,
            timestamp: Date.now(),
            actorName: actor.name,
            label: power ? power.name : weapon?.name ?? 'Strike',
            total: 0,
            isMiss: true,
            detail: isMeleeShape
              ? `Swung ${power ? power.name : weapon?.name ?? 'weapon'} — no targets inside strike arc`
              : `Fired ${power ? power.name : weapon?.name ?? 'shot'} — missed target line`,
          },
        ].slice(-14),
        vfxPulses: [
          ...fight.vfxPulses.slice(-5),
          {
            id: `vfx-${owSeq++}`,
            kind: isRangedShape ? 'beam' : 'slash',
            x: effectiveActorPos.x + Math.sin(strikeYaw) * 1.4,
            y: effectiveActorPos.y + 1.1,
            z: effectiveActorPos.z + Math.cos(strikeYaw) * 1.4,
            endX: beamEnd?.x,
            endZ: beamEnd?.z,
            color: kit.accentColor,
            createdAt: Date.now(),
          },
        ],
      },
      executed: true,
      staminaSpent: params.skipCharge ? 0 : staminaCost,
      healSelf: 0,
      healAllies: 0,
      dashToPos,
      hitLanded: false,
    };
  }

  // Roll D&D d20 To-Hit & Dice Damage across every hit target!
  const scalingStatVal = effectivePower
    ? actor.stats[effectivePower.scalingStat]
    : weapon?.kind === 'ranged'
      ? actor.stats.speed
      : actor.stats.strength;

  const nextDetonationLockouts = { ...fight.detonationLockouts };
  const nextPrimerWindows = { ...fight.playerPrimerWindows };
  const nextMarkedBy = { ...fight.markedBy };
  let nextPlayerStatuses = { ...fight.playerStatuses };
  let nextRiposte = { ...fight.riposteArmed };
  let guardBuffTimer = fight.guardBuffTimer;
  let bracedBuffTimer = fight.bracedBuffTimer;

  if (spawnedZone?.kind === 'barricade') {
    guardBuffTimer = Math.max(guardBuffTimer, OPEN_WORLD_STATUS_SECONDS.guarded);
    bracedBuffTimer = Math.max(bracedBuffTimer, OPEN_WORLD_STATUS_SECONDS.braced);
    nextPlayerStatuses = addCrewStatus(nextPlayerStatuses, actor.id, 'guarded');
    nextPlayerStatuses = addCrewStatus(nextPlayerStatuses, actor.id, 'braced');
  }

  // Hunter's Mark unique concentration: remove previous mark from this actor first
  const prevMarkedEnemyId = power?.id === 'pwr-hunters-mark' ? nextMarkedBy[actor.id] : undefined;

  let anyHitLanded = false;
  let anyHeavyKnockback = false;
  let totalDamageDealt = 0;
  let detonatedCount = 0;
  let primaryRollSummary: DiceRollEntry | null = null;
  const newVfx: OpenWorldVfxPulse[] = [];
  let nextHitPopups = pruneCombatHitPopups(fight.hitPopups, Date.now());
  const attackerBuffs = fight.fighterBuffs?.[actor.id];
  const attackerDmgBuffMult = getBuffDamageMultiplier(attackerBuffs);

  if (spawnedZone) {
    newVfx.push({
      id: `vfx-${owSeq++}`,
      kind: 'zone',
      x: spawnedZone.x,
      y: spawnedZone.y + 0.18,
      z: spawnedZone.z,
      radius: spawnedZone.radius,
      color: spawnedZone.color,
      createdAt: Date.now(),
    });
  }

  const hitTargetIds = new Set(hitTargets.map((t) => t.id));
  const standingAllyCount = params.standingAllies?.length ?? 0;
  let nextBossEncounter = fight.bossEncounter ?? null;
  const bossTransitionEntries: DiceRollEntry[] = [];

  const nextEnemies = fight.enemies.map((e) => {
    let statuses = [...e.statuses];
    if (prevMarkedEnemyId && e.id === prevMarkedEnemyId && !hitTargetIds.has(e.id)) {
      statuses = statuses.filter((s) => s.id !== 'marked');
    }
    if (!hitTargetIds.has(e.id) || e.hp <= 0) {
      return statuses.length !== e.statuses.length ? { ...e, statuses } : e;
    }

    const isBossTarget = Boolean(nextBossEncounter && e.isBoss);
    if (isBossTarget && nextBossEncounter && nextBossEncounter.invulnRemaining > 0) {
      if (!primaryRollSummary) {
        primaryRollSummary = {
          id: `ow-roll-${owSeq++}`,
          timestamp: Date.now(),
          actorName: actor.name,
          label: power ? power.name : weapon?.name ?? 'Strike',
          total: 0,
          isMiss: true,
          detail: `${e.name} is invulnerable during transition!`,
        };
      }
      return e;
    }

    const highGround = effectiveActorPos.y - e.y >= 0.9 || effectiveActorPos.y >= HIGH_GROUND_WORLD_Y_THRESHOLD;
    const highGroundBonus = highGround ? 2 : 0;
    const bolsterBonus = fight.bolsterBuffTimer > 0 ? 3 : 0;
    const markedBonus = statuses.some((s) => s.id === 'marked') ? 2 : 0;
    const softFailPen = softFailed ? -6 : 0;
    const allyHitScale = power?.turnBased?.scalesWithAllies ? standingAllyCount : 0;

    const attackMod =
      statToModifier(scalingStatVal) +
      (weapon?.attackBonus ?? 2) +
      highGroundBonus +
      bolsterBonus +
      markedBonus +
      allyHitScale +
      softFailPen;

    const d20 = rollD20(rng);
    const totalRoll = d20 + attackMod;

    // Auto-crit & expanded crit checks
    const isMarkedTarget = statuses.some((s) => s.id === 'marked');
    const gildedAutoCrit =
      power?.id === 'pwr-gilded-execution' && isMarkedTarget && highGround;
    const riposteCritBoost =
      power?.id === 'pwr-twin-eclipse' && Boolean(nextRiposte[actor.id]);
    const isCrit =
      gildedAutoCrit || d20 === 20 || (riposteCritBoost && d20 >= 19);

    const bossDefShred = isBossTarget && nextBossEncounter ? getBossEffectiveDefenseShred(nextBossEncounter) : 0;
    const targetAc = Math.max(
      6,
      e.defense - (statuses.some((s) => s.id === 'stunned') ? 2 : 0) - bossDefShred,
    );
    const isHit = isCrit || (d20 !== 1 && totalRoll >= targetAc);

    let dmg = 0;
    let nextKbVx = e.kbVx ?? 0;
    let nextKbVz = e.kbVz ?? 0;
    let nextKbLift = e.kbLift ?? 0;
    let nextBossPhase = e.bossPhase;
    const tags: string[] = [];
    if (softFailed) tags.push('Too Close <3m');
    if (highGroundBonus > 0) tags.push('High Ground +2');
    if (markedBonus > 0) tags.push('Marked +2');
    if (bossDefShred > 0) tags.push(`-${bossDefShred} DEF`);

    if (isHit) {
      anyHitLanded = true;
      if (riposteCritBoost) {
        nextRiposte = { ...nextRiposte, [actor.id]: false };
      }

      const diceExpr = power ? power.damageDice : weapon?.damageDice ?? effectivePower?.damageDice ?? '1d8+2';
      const rolled = rollDiceExpression(diceExpr, rng);
      const fuseDmg = !power && weapon?.fusedBonusDamage ? weapon.fusedBonusDamage : 0;
      const allyDmgBonus =
        power?.turnBased?.scalesWithAllies && standingAllyCount > 0
          ? rollDiceExpression(`${standingAllyCount}d6+${standingAllyCount * 2}`, rng).total
          : 0;
      const pinpointHighGroundDmg =
        power?.id === 'pwr-pinpoint-shot' && highGround ? 4 : 0;

      // Primer -> Detonator combo check (capped at +1 die, 4.0s lockout per target)
      let detonationBonus = 0;
      const canDetonate =
        (power?.comboTag === 'detonator' || (power?.detonatesStatuses?.length ?? 0) > 0) &&
        (nextDetonationLockouts[e.id] ?? 0) <= 0;
      if (canDetonate) {
        const detonatable = power?.detonatesStatuses ?? ['primed', 'marked'];
        const matchStatus = statuses.find((s) => detonatable.includes(s.id));
        if (matchStatus) {
          const detDie = power?.kitSlot === 'burst' ? '1d8' : '1d6';
          detonationBonus = rollDiceExpression(detDie, rng).total;
          detonatedCount += 1;
          nextDetonationLockouts[e.id] = DETONATION_LOCKOUT_SECONDS;
          delete nextPrimerWindows[e.id];
          if (matchStatus.id === 'primed') {
            statuses = statuses.filter((s) => s.id !== 'primed');
          }
          tags.push(`DETONATE +${detonationBonus}`);
        }
      }

      const softMult = softFailed ? 0.5 : 1.0;
      const targetDmgReduction = getBuffDamageReduction(e.activeBuffs);
      const bossBreakMult =
        isBossTarget && nextBossEncounter ? getBossBreakDamageMultiplier(nextBossEncounter) : 1.0;
      dmg = Math.max(
        1,
        Math.round(
          (rolled.total + highGroundBonus + fuseDmg + allyDmgBonus + pinpointHighGroundDmg + detonationBonus) *
            feelCfg.damageMult *
            resourcePenaltyMult *
            softMult *
            attackerDmgBuffMult *
            (1 - targetDmgReduction) *
            bossBreakMult,
        ),
      );
      if (bossBreakMult > 1.01) {
        tags.push(`BREAK ${bossBreakMult.toFixed(2)}×`);
      }
      if (isCrit) {
        dmg = Math.round(dmg * 1.6);
        tags.push(gildedAutoCrit ? 'AUTO-CRIT!' : 'CRIT!');
      }
      if (attackerDmgBuffMult > 1.05) tags.push('SURGE');
      if (targetDmgReduction > 0.05) tags.push('AEGIS');
      totalDamageDealt += dmg;

      // Knockback impulse scaling with attack weight, crits, power-ups, and Smash-style low HP!
      const nextHpAfter = Math.max(0, e.hp - dmg);
      const kb = computeKnockbackImpulse({
        power: power ?? effectivePower,
        weapon,
        damage: dmg,
        targetHpAfter: nextHpAfter,
        targetMaxHp: e.maxHp,
        isCrit,
        isTeamCombo: power?.kitSlot === 'burst',
        attackerBuffs,
        targetBuffs: e.activeBuffs,
        feelPreset,
      });
      if (kb.distance > 0.1) {
        const kbVec = computeKnockbackVector(effectiveActorPos, e, kb.launchSpeed, strikeYaw);
        nextKbVx += kbVec.vx;
        nextKbVz += kbVec.vz;
        nextKbLift = Math.max(nextKbLift, kb.lift);
        if (kb.heavy) {
          anyHeavyKnockback = true;
          tags.push(`KB ${kb.distance.toFixed(1)}m!`);
          newVfx.push({
            id: `vfx-${owSeq++}`,
            kind: 'knockback',
            x: e.x,
            y: e.y + 0.45,
            z: e.z,
            radius: Math.min(3.4, 1.4 + kb.distance * 0.25),
            color: '#fbbf24',
            createdAt: Date.now(),
          });
        }
      }

      // Damage-type-colored floating number + brief pooled hit-impact burst (zero floor mesh buildup)
      nextHitPopups = appendCombatHitPopup(
        nextHitPopups,
        createCombatHitPopup({
          pos: { x: e.x, y: e.y, z: e.z },
          amount: dmg,
          power: power ?? effectivePower,
          weapon,
          isCrit,
          isHeavy: kb.heavy,
          rng,
        }),
      );

      // Status application
      const statusToApply = power?.statusEffect ?? (!power ? weapon?.fusedStatus : undefined);
      let appliedPrimer = false;
      if (statusToApply) {
        statuses = statuses.filter((s) => s.id !== statusToApply);
        statuses.push({
          id: statusToApply,
          timeLeft: OPEN_WORLD_STATUS_SECONDS[statusToApply] ?? 6.0,
        });
        tags.push(`+${statusToApply.toUpperCase()}`);
        if (statusToApply === 'primed' || statusToApply === 'marked') {
          nextPrimerWindows[e.id] = PLAYER_PRIMER_PRIORITY_SECONDS;
          appliedPrimer = true;
        }
        if (statusToApply === 'marked' && power?.id === 'pwr-hunters-mark') {
          nextMarkedBy[actor.id] = e.id;
        }
      }

      // Hearth-Striker Ember Kick primes in addition to burning
      if (power?.id === 'pwr-ember-kick') {
        statuses = statuses.filter((s) => s.id !== 'primed');
        statuses.push({ id: 'primed', timeLeft: OPEN_WORLD_STATUS_SECONDS.primed });
        nextPrimerWindows[e.id] = PLAYER_PRIMER_PRIORITY_SECONDS;
        appliedPrimer = true;
        tags.push('+PRIMED');
      }

      // Boss Encounter Mode: Stagger/Break, shared Ultimate Meter, and 3-Phase Transitions
      if (isBossTarget && nextBossEncounter) {
        const isBurst = power?.kitSlot === 'burst';
        const isSignature = power?.kitSlot === 'sigA' || power?.kitSlot === 'sigB';
        let staggerGain = isBurst
          ? 10
          : isSignature
            ? BOSS_STAGGER_GAINS.signatureHit
            : BOSS_STAGGER_GAINS.basicHit;
        let ultGain = isBurst ? 8 : isSignature ? 6 : 3;
        if (appliedPrimer) {
          staggerGain += BOSS_STAGGER_GAINS.primerApply;
          ultGain += 4;
        }
        if (detonationBonus > 0) {
          staggerGain += BOSS_STAGGER_GAINS.detonatorPayoff;
          ultGain += 10;
        }

        const staggerRes = addBossStagger(nextBossEncounter, staggerGain, 'open-world');
        nextBossEncounter = addBossUltimate(staggerRes.runtime, ultGain);
        if (staggerRes.breakOpened) {
          tags.push('STAGGER BREAK!');
          bossTransitionEntries.push({
            id: `ow-roll-${owSeq++}`,
            timestamp: Date.now(),
            actorName: e.name,
            label: 'STAGGER BREAK',
            total: Math.round(nextBossEncounter.breakWindowRemaining),
            isCrit: true,
            detail: `${e.name} staggered! 1.75× damage & -4 DEF for ${nextBossEncounter.breakWindowRemaining.toFixed(1)}s!`,
          });
        }

        if (nextHpAfter > 0) {
          const phaseRes = applyBossPhaseTransition({
            runtime: nextBossEncounter,
            hp: nextHpAfter,
            maxHp: e.maxHp,
            mode: 'open-world',
            bossPos: { x: e.x, z: e.z },
          });
          nextBossEncounter = phaseRes.runtime;
          if (phaseRes.transitioned && phaseRes.newPhase) {
            nextBossPhase = nextBossEncounter.phaseIndex;
            bossTransitionEntries.push({
              id: `ow-roll-${owSeq++}`,
              timestamp: Date.now(),
              actorName: e.name,
              label: `PHASE ${nextBossEncounter.phaseIndex}: ${phaseRes.newPhase.name}`,
              total: nextHpAfter,
              isCrit: true,
              detail: `${e.name} entered Phase ${nextBossEncounter.phaseIndex} (${phaseRes.newPhase.name})!`,
            });
            newVfx.push({
              id: `vfx-${owSeq++}`,
              kind: 'energy',
              x: e.x,
              y: e.y + 1.4,
              z: e.z,
              color: nextBossEncounter.phaseIndex === 3 ? '#ff3b30' : e.bossAuraColor ?? '#f59e0b',
              createdAt: Date.now(),
            });
          }
        }
      }
    }

    if (!primaryRollSummary) {
      primaryRollSummary = {
        id: `ow-roll-${owSeq++}`,
        timestamp: Date.now(),
        actorName: actor.name,
        label: power ? power.name : weapon?.name ?? 'Strike',
        d20,
        modifier: attackMod,
        total: totalRoll,
        targetAc,
        isCrit,
        isMiss: !isHit,
        damage: dmg,
        detail: isHit
          ? `d20(${d20})+${attackMod}=${totalRoll} vs AC ${targetAc} → ${dmg} DMG${hitTargets.length > 1 ? ` (${hitTargets.length} targets)` : ''}${tags.length ? ` [${tags.join(', ')}]` : ''}`
          : `d20(${d20})+${attackMod}=${totalRoll} vs AC ${targetAc} → MISSED${tags.length ? ` [${tags.join(', ')}]` : ''}`,
      };
    }

    newVfx.push({
      id: `vfx-${owSeq++}`,
      kind: hitShape === 'beam' ? 'beam' : power ? 'energy' : 'slash',
      x: e.x,
      y: e.y + 1.1,
      z: e.z,
      endX: beamEnd?.x,
      endZ: beamEnd?.z,
      color: isCrit ? '#f4c96b' : kit.accentColor,
      createdAt: Date.now(),
    });

    return {
      ...e,
      hp: isHit ? Math.max(0, e.hp - dmg) : e.hp,
      bossPhase: nextBossPhase,
      hitFlashTimer: isHit ? 0.24 : e.hitFlashTimer,
      kbVx: nextKbVx,
      kbVz: nextKbVz,
      kbLift: nextKbLift,
      statuses,
    };
  });

  // Only grant resource on hit (or on zone spawn / buff)
  const effectiveGain = anyHitLanded || Boolean(spawnedZone) ? gainAmt : 0;
  const nextRes = applyResourceDelta(
    initialResource,
    params.skipCharge ? 0 : resourceSpent,
    effectiveGain,
  );

  // Hybrid burst heals (e.g. Banquet Break heals allies for 8 HP)
  const hybridHeal = power?.healAmount && power.damageDice !== '0d0' ? power.healAmount : 0;

  const nextZones = spawnedZone
    ? [...fight.activeZones.filter((z) => z.ownerCrewId !== actor.id || z.kind !== spawnedZone!.kind), spawnedZone]
    : fight.activeZones;

  const fallbackFeedEntry: DiceRollEntry = primaryRollSummary ?? {
    id: `ow-roll-${owSeq++}`,
    timestamp: Date.now(),
    actorName: actor.name,
    label: power ? power.name : weapon?.name ?? 'Strike',
    total: totalDamageDealt,
    detail: spawnedZone
      ? `Deployed ${spawnedZone.label} (${spawnedZone.radius}m zone for ${spawnedZone.timeLeft}s)`
      : `Executed ${power ? power.name : weapon?.name ?? 'Strike'}`,
  };

  if (hybridHeal > 0) {
    nextHitPopups = appendCombatHitPopup(
      nextHitPopups,
      createCombatHitPopup({
        pos: effectiveActorPos,
        amount: hybridHeal,
        power: power ?? effectivePower,
        isHeal: true,
        rng,
      }),
    );
  }

  const nextFight: OpenWorldFightState = {
    ...fight,
    enemies: nextEnemies,
    bossEncounter: nextBossEncounter,
    bloodSplatters: [],
    hitPopups: nextHitPopups,
    cooldowns: nextCooldowns,
    maxCooldowns: nextMaxCooldowns,
    guardBuffTimer,
    bracedBuffTimer,
    classResources: withCrewResource(fight, actor.id, nextRes),
    playerStatuses: nextPlayerStatuses,
    riposteArmed: nextRiposte,
    detonationLockouts: nextDetonationLockouts,
    playerPrimerWindows: nextPrimerWindows,
    markedBy: nextMarkedBy,
    activeZones: nextZones,
    lastSkillTimestamp: { ...fight.lastSkillTimestamp, [actor.id]: fight.elapsedFightTime },
    aimFeedbackCue: softFailed
      ? 'Too close (<3m) — Marksman shot soft-failed!'
      : detonatedCount > 0
        ? `COMBO DETONATION! (+1 die bonus)`
        : fight.aimFeedbackCue,
    aimFeedbackTimer: softFailed || detonatedCount > 0 ? 1.8 : fight.aimFeedbackTimer,
    diceFeed: [...fight.diceFeed, fallbackFeedEntry, ...bossTransitionEntries].slice(-14),
    vfxPulses: [...fight.vfxPulses.slice(-5), ...newVfx],
  };

  return {
    fight: nextFight,
    executed: true,
    staminaSpent: params.skipCharge ? 0 : staminaCost,
    healSelf: hybridHeal,
    healAllies: hybridHeal,
    dashToPos,
    hitLanded: anyHitLanded || Boolean(spawnedZone),
    heavyKnockback: anyHeavyKnockback,
    softFailed,
    detonatedCount,
  };
}

/** Consume 1 speed-scaled dodge charge and grant invulnerability frames (cancels active charge with 50% refund) */
export function triggerOpenWorldDodge(
  fight: OpenWorldFightState,
  actor: CrewMemberData,
  actorPos: { x: number; y: number; z: number },
  feelPreset: CombatFeelPresetId = 'balanced',
  options?: { overrideIframeSeconds?: number },
): { fight: OpenWorldFightState; dodged: boolean; profile: DodgeProfile } {
  const baseProfile = computeDodgeProfile(actor.stats.speed, feelPreset);
  const profile = fight.bossEncounter ? computeBossDodgeProfile(baseProfile) : baseProfile;
  if (fight.dodgeCharges <= 0) {
    return { fight, dodged: false, profile };
  }

  let baseFight = fight;
  if (baseFight.activeCharge) {
    baseFight = cancelOpenWorldCharge(baseFight, 'dodged').fight;
  }

  const nextCharges = baseFight.dodgeCharges - 1;
  const nextTimer = baseFight.dodgeCooldownTimer > 0 ? baseFight.dodgeCooldownTimer : profile.cooldownSeconds;
  const iframeSeconds = options?.overrideIframeSeconds ?? profile.iframeSeconds;

  return {
    dodged: true,
    profile,
    fight: {
      ...baseFight,
      dodgeCharges: nextCharges,
      maxDodgeCharges: profile.maxCharges,
      dodgeCooldownDuration: profile.cooldownSeconds,
      dodgeCooldownTimer: nextTimer,
      dodgeIframeTimer: iframeSeconds,
      vfxPulses: [
        ...baseFight.vfxPulses.slice(-6),
        {
          id: `vfx-${owSeq++}`,
          kind: 'dodge',
          x: actorPos.x,
          y: actorPos.y + 0.9,
          z: actorPos.z,
          color: '#3be3cf',
          createdAt: Date.now(),
        },
      ],
    },
  };
}

/**
 * Execute the [I] Style Burst / Team Combo:
 *  - Routes directly through the actor's fighting-style burst power (`kit.burstPowerId`)
 *  - Scales cleanly with standing allies (and +4 stamina per ally beyond 2)
 *  - Supports charged bursts (Gilded Execution, Field Surgery Protocol), zones (Charted Tempest,
 *    Drydock Barricade), and synchronized squad bursts (Twin Tide Volley, Twin Eclipse, Banquet Break, Crescendo Chain).
 */
export function resolveOpenWorldTeamCombo(params: {
  fight: OpenWorldFightState;
  actor: CrewMemberData;
  actorPos: { x: number; y: number; z: number };
  facingYaw?: number;
  aimMode?: AimMode;
  aimPoint?: { x: number; z: number } | null;
  standingAllies: CrewMemberData[];
  targetEnemyId: string | null;
  comboPower: PowerData;
  weapon?: WeaponData;
  classKitsDb?: ClassKitData[];
  powersDb?: PowerData[];
  rng?: RngFn;
}): {
  fight: OpenWorldFightState;
  executed: boolean;
  startedCharge?: boolean;
  staminaSpent: number;
  healAllies: number;
  cleanseAllies?: StatusEffectId[];
  dashToPos?: { x: number; z: number };
  allyPincerPositions: Record<string, { x: number; z: number }>;
  hitLanded: boolean;
  heavyKnockback?: boolean;
} {
  const { fight, actor, actorPos, standingAllies, comboPower } = params;

  // Build pincer positions for standing allies around the target when an offensive combo lands
  const living = fight.enemies.filter((e) => e.hp > 0);
  const target =
    living.find((e) => e.id === params.targetEnemyId) ??
    [...living].sort(
      (a, b) =>
        Math.hypot(a.x - actorPos.x, a.z - actorPos.z) -
        Math.hypot(b.x - actorPos.x, b.z - actorPos.z),
    )[0];

  const facingYaw =
    params.facingYaw ??
    (target ? Math.atan2(target.x - actorPos.x, target.z - actorPos.z) : 0);

  const actionRes = resolveOpenWorldPlayerAction({
    fight,
    actor,
    actorPos,
    facingYaw,
    aimMode: params.aimMode ?? (params.targetEnemyId ? 'target-lock' : 'free-aim'),
    aimPoint: params.aimPoint,
    targetEnemyId: params.targetEnemyId ?? target?.id ?? null,
    weapon: params.weapon,
    power: comboPower,
    powersDb: params.powersDb,
    classKitsDb: params.classKitsDb,
    standingAllies,
    allowUnderResourcedFallback: comboPower.id === 'pwr-twin-tide-volley',
    rng: params.rng,
  });

  if (!actionRes.executed || actionRes.startedCharge) {
    return {
      fight: actionRes.fight,
      executed: actionRes.executed,
      startedCharge: actionRes.startedCharge,
      staminaSpent: actionRes.staminaSpent,
      healAllies: 0,
      allyPincerPositions: {},
      hitLanded: false,
    };
  }

  const allyPincerPositions: Record<string, { x: number; z: number }> = {};
  if (target && comboPower.damageDice !== '0d0') {
    standingAllies.forEach((ally, idx) => {
      const angle = ((idx + 1) / (standingAllies.length + 1)) * Math.PI * 2 + 0.6;
      allyPincerPositions[ally.id] = {
        x: target.x + Math.sin(angle) * 2.6,
        z: target.z + Math.cos(angle) * 2.6,
      };
    });
  }

  return {
    fight: actionRes.fight,
    executed: true,
    staminaSpent: actionRes.staminaSpent,
    healAllies: actionRes.healAllies,
    cleanseAllies: actionRes.cleanseAllies,
    dashToPos: actionRes.dashToPos,
    allyPincerPositions,
    hitLanded: actionRes.hitLanded,
    heavyKnockback: actionRes.heavyKnockback,
  };
}

/**
 * Autonomous AI Crew Companion combat action resolved strictly by fightingStyle comboRole:
 *  - Enablers/healers prioritize injured allies (and Tide-Mender cleanses burning/bleeding)
 *  - Primers apply primed/marked/burning
 *  - Detonators respect the 2.5s player-priority detonation window before detonating player primers
 */
export function resolveOpenWorldAllyAction(params: {
  fight: OpenWorldFightState;
  ally: CrewMemberData;
  allyPos: { x: number; y: number; z: number };
  squad: CrewMemberData[];
  weaponsDb: WeaponData[];
  powersDb: PowerData[];
  classKitsDb?: ClassKitData[];
  preferredTargetId: string | null;
  rng?: RngFn;
}): {
  fight: OpenWorldFightState;
  healedCrewId?: string;
  healAmount?: number;
  cleansedStatuses?: StatusEffectId[];
  acted: boolean;
} {
  const rng = params.rng ?? Math.random;
  const { fight, ally, allyPos, squad, weaponsDb, powersDb, classKitsDb } = params;
  if (ally.stats.hp <= 0) return { fight, acted: false };

  const slots = getFighterAttackSlots(ally, powersDb, weaponsDb, classKitsDb);
  const kit = slots.kit;
  const kitPowers = [slots.kPower, slots.lPower].filter((p): p is PowerData => Boolean(p));

  // Support/heal check based on kit powers (never ship role!)
  const healPower = kitPowers.find((p) => (p.healAmount ?? 0) > 0);
  if (healPower) {
    const injured = squad
      .filter((m) => m.recruited && m.stats.hp > 0 && m.stats.hp < m.stats.maxHp * 0.72)
      .sort((a, b) => a.stats.hp / a.stats.maxHp - b.stats.hp / b.stats.maxHp)[0];
    if (injured) {
      const healAmt = Math.max(8, Math.round((healPower.healAmount ?? 12) * 0.8));
      const cleanseList = healPower.openWorld?.cleanseStatuses ?? [];
      let nextPlayerStatuses = fight.playerStatuses;
      if (cleanseList.length > 0) {
        nextPlayerStatuses = cleanseCrewStatuses(nextPlayerStatuses, injured.id, cleanseList).nextMap;
      }
      return {
        acted: true,
        healedCrewId: injured.id,
        healAmount: healAmt,
        cleansedStatuses: cleanseList.length > 0 ? cleanseList : undefined,
        fight: {
          ...fight,
          playerStatuses: nextPlayerStatuses,
          diceFeed: [
            ...fight.diceFeed,
            {
              id: `ow-roll-${owSeq++}`,
              timestamp: Date.now(),
              actorName: `${ally.name} (${kit.name})`,
              label: healPower.name,
              total: healAmt,
              detail: `Healed ${injured.name} for +${healAmt} HP${cleanseList.length ? ' + cleansed' : ''}!`,
            },
          ].slice(-14),
          vfxPulses: [
            ...fight.vfxPulses.slice(-5),
            {
              id: `vfx-${owSeq++}`,
              kind: 'heal',
              x: allyPos.x,
              y: allyPos.y + 1.1,
              z: allyPos.z,
              color: kit.accentColor,
              createdAt: Date.now(),
            },
          ],
        },
      };
    }
  }

  const living = fight.enemies.filter((e) => e.hp > 0);
  if (living.length === 0) return { fight, acted: false };

  const target =
    living.find((e) => e.id === params.preferredTargetId) ??
    [...living].sort(
      (a, b) => Math.hypot(a.x - allyPos.x, a.z - allyPos.z) - Math.hypot(b.x - allyPos.x, b.z - allyPos.z),
    )[0];

  const weapon = slots.jWeapon;
  const dmgPower = kitPowers.find((p) => p.damageDice !== '0d0');

  // Player-priority detonation window (2.5s): companion AI detonators WAIT to detonate player-primed target!
  const targetHasPlayerPriority = (fight.playerPrimerWindows[target.id] ?? 0) > 0;
  const isDetonatorPower =
    dmgPower?.comboTag === 'detonator' || (dmgPower?.detonatesStatuses?.length ?? 0) > 0;
  const canUseDetonator = !targetHasPlayerPriority;
  const useSkill = Boolean(dmgPower && (!isDetonatorPower || canUseDetonator) && rng() < 0.42);

  const scalingStatVal =
    useSkill && dmgPower
      ? ally.stats[dmgPower.scalingStat]
      : weapon.kind === 'ranged'
        ? ally.stats.speed
        : ally.stats.strength;

  const markedBonus = target.statuses.some((s) => s.id === 'marked') ? 2 : 0;
  const mod = statToModifier(scalingStatVal) + (weapon.attackBonus ?? 2) + markedBonus;
  const d20 = rollD20(rng);
  const total = d20 + mod;
  const isCrit = d20 === 20;
  const targetAc = target.defense;
  const isHit = isCrit || (d20 !== 1 && total >= targetAc);

  let dmg = 0;
  let detonated = false;
  let nextHitPopups = pruneCombatHitPopups(fight.hitPopups, Date.now());
  const nextLockouts = { ...fight.detonationLockouts };
  const allyBuffs = fight.fighterBuffs?.[ally.id];
  const allyDmgMult = getBuffDamageMultiplier(allyBuffs);
  const targetDmgRed = getBuffDamageReduction(target.activeBuffs);
  let kbResult: ReturnType<typeof computeKnockbackImpulse> | null = null;
  let kbVec: ReturnType<typeof computeKnockbackVector> | null = null;

  if (isHit) {
    const expr = useSkill && dmgPower ? dmgPower.damageDice : weapon.damageDice;
    dmg = rollDiceExpression(expr, rng).total + (weapon.fusedBonusDamage ?? 0);
    if (
      useSkill &&
      dmgPower &&
      isDetonatorPower &&
      canUseDetonator &&
      (nextLockouts[target.id] ?? 0) <= 0 &&
      target.statuses.some((s) => s.id === 'primed' || s.id === 'marked')
    ) {
      dmg += rollDiceExpression('1d6', rng).total;
      nextLockouts[target.id] = DETONATION_LOCKOUT_SECONDS;
      detonated = true;
    }
    dmg = Math.max(1, Math.round(dmg * allyDmgMult * (1 - targetDmgRed)));
    if (isCrit) dmg = Math.round(dmg * 1.5);

    kbResult = computeKnockbackImpulse({
      power: useSkill ? dmgPower : undefined,
      weapon,
      damage: dmg,
      targetHpAfter: Math.max(0, target.hp - dmg),
      targetMaxHp: target.maxHp,
      isCrit,
      attackerBuffs: allyBuffs,
      targetBuffs: target.activeBuffs,
    });
    kbVec = computeKnockbackVector(allyPos, target, kbResult.launchSpeed);
    nextHitPopups = appendCombatHitPopup(
      nextHitPopups,
      createCombatHitPopup({
        pos: { x: target.x, y: target.y, z: target.z },
        amount: dmg,
        power: useSkill ? dmgPower : undefined,
        weapon,
        isCrit,
        isHeavy: kbResult.heavy,
        rng,
      }),
    );
  }

  const nextEnemies = fight.enemies.map((e) => {
    if (e.id !== target.id || !isHit) return e;
    let nextStatuses = [...e.statuses];
    if (detonated) {
      nextStatuses = nextStatuses.filter((s) => s.id !== 'primed');
    }
    if (useSkill && dmgPower?.statusEffect) {
      nextStatuses = nextStatuses.filter((s) => s.id !== dmgPower.statusEffect);
      nextStatuses.push({
        id: dmgPower.statusEffect,
        timeLeft: OPEN_WORLD_STATUS_SECONDS[dmgPower.statusEffect] ?? 6.0,
      });
    }
    return {
      ...e,
      hp: Math.max(0, e.hp - dmg),
      hitFlashTimer: 0.2,
      kbVx: (e.kbVx ?? 0) + (kbVec?.vx ?? 0),
      kbVz: (e.kbVz ?? 0) + (kbVec?.vz ?? 0),
      kbLift: Math.max(e.kbLift ?? 0, kbResult?.lift ?? 0),
      statuses: nextStatuses,
    };
  });

  const allyVfx: OpenWorldVfxPulse[] = [
    {
      id: `vfx-${owSeq++}`,
      kind: useSkill ? 'energy' : 'slash',
      x: target.x,
      y: target.y + 1.0,
      z: target.z,
      color: kit.accentColor,
      createdAt: Date.now(),
    },
  ];

  return {
    acted: true,
    fight: {
      ...fight,
      enemies: nextEnemies,
      bloodSplatters: [],
      hitPopups: nextHitPopups,
      detonationLockouts: nextLockouts,
      diceFeed: [
        ...fight.diceFeed,
        {
          id: `ow-roll-${owSeq++}`,
          timestamp: Date.now(),
          actorName: `${ally.name} (${kit.name})`,
          label: useSkill && dmgPower ? dmgPower.name : weapon.name,
          d20,
          modifier: mod,
          total,
          targetAc,
          isCrit,
          isMiss: !isHit,
          damage: dmg,
          detail: isHit
            ? `d20(${d20})+${mod}=${total} vs AC ${targetAc} → ${dmg} DMG${kbResult?.heavy ? ` [KB ${kbResult.distance.toFixed(1)}m]` : ''}${detonated ? ' [DETONATE]' : ''}${isCrit ? ' [CRIT!]' : ''}`
            : `d20(${d20})+${mod}=${total} vs AC ${targetAc} → MISSED`,
        },
      ].slice(-14),
      vfxPulses: [...fight.vfxPulses.slice(-5), ...allyVfx],
    },
  };
}

/**
 * Resolve an enemy's real-time attack roll against active player or AI companion:
 *  - Dodge i-frames evade for 0 damage
 *  - Riposte Stance negates 1 incoming hit, auto-counters enemy, and grants +1 Focus Edge
 *  - Braced Keel-Bulwark mitigates 30% damage and gains +15 Brace Integrity
 */
export function resolveOpenWorldEnemyAttack(params: {
  fight: OpenWorldFightState;
  enemy: OpenWorldEnemy;
  player: CrewMemberData;
  playerPos?: { x: number; y: number; z: number };
  isActivePlayerTarget?: boolean;
  classKitsDb?: ClassKitData[];
  rng?: RngFn;
  blockHeld?: boolean;
  blockHeldSeconds?: number;
}): {
  fight: OpenWorldFightState;
  damageToPlayer: number;
  perfectDodged: boolean;
  perfectParried?: boolean;
  riposteTriggered?: boolean;
  counterDamage?: number;
  knockbackVel?: { vx: number; vz: number; heavy: boolean; distance: number };
} {
  const rng = params.rng ?? Math.random;
  const { fight, enemy, player, classKitsDb, playerPos } = params;
  const isPlayerTarget = params.isActivePlayerTarget !== false;

  // 1. Invulnerability window during active player's Dodge
  if (isPlayerTarget && fight.dodgeIframeTimer > 0) {
    let nextBossEncounter = fight.bossEncounter ?? null;
    if (nextBossEncounter && enemy.isBoss) {
      const stagRes = addBossStagger(nextBossEncounter, BOSS_STAGGER_GAINS.perfectDodge, 'open-world');
      nextBossEncounter = addBossUltimate(stagRes.runtime, 8);
    }
    return {
      damageToPlayer: 0,
      perfectDodged: true,
      fight: {
        ...fight,
        bossEncounter: nextBossEncounter,
        diceFeed: [
          ...fight.diceFeed,
          {
            id: `ow-roll-${owSeq++}`,
            timestamp: Date.now(),
            actorName: player.name,
            label: 'PERFECT DODGE',
            total: 0,
            isMiss: true,
            detail: nextBossEncounter
              ? `Evaded ${enemy.name}'s strike! (+5 Stagger, +8 Ultimate)`
              : `Evaded ${enemy.name}'s strike with high-speed dodge!`,
          },
        ].slice(-14),
      },
    };
  }

  // 2. Twin-Tide Bladesman Riposte Stance: negates 1 incoming hit, auto-counters, grants +1 Focus Edge!
  if (fight.riposteArmed[player.id]) {
    const counterDmg = Math.max(4, rollDiceExpression('1d10+3', rng).total + statToModifier(player.stats.strength));
    const { resource, kit } = ensureCrewClassResource(fight, player, classKitsDb);
    const boostedRes = clampClassResource({ ...resource, value: resource.value + 1 }, kit);
    const riposteKb = computeKnockbackImpulse({
      damage: counterDmg,
      targetHpAfter: Math.max(0, enemy.hp - counterDmg),
      targetMaxHp: enemy.maxHp,
      isCrit: true,
      attackerBuffs: fight.fighterBuffs?.[player.id],
      targetBuffs: enemy.activeBuffs,
    });
    const riposteVec = computeKnockbackVector(
      playerPos ?? { x: enemy.x - Math.sin(enemy.yaw), z: enemy.z - Math.cos(enemy.yaw) },
      enemy,
      riposteKb.launchSpeed,
    );
    let nextBossEncounter = fight.bossEncounter ?? null;
    let nextBossPhase = enemy.bossPhase;
    if (nextBossEncounter && enemy.isBoss) {
      const stagRes = addBossStagger(nextBossEncounter, BOSS_STAGGER_GAINS.riposteRecovery, 'open-world');
      nextBossEncounter = addBossUltimate(stagRes.runtime, 6);
      const hpAfter = Math.max(0, enemy.hp - counterDmg);
      if (hpAfter > 0) {
        const phaseRes = applyBossPhaseTransition({
          runtime: nextBossEncounter,
          hp: hpAfter,
          maxHp: enemy.maxHp,
          mode: 'open-world',
          bossPos: { x: enemy.x, z: enemy.z },
        });
        nextBossEncounter = phaseRes.runtime;
        if (phaseRes.transitioned) nextBossPhase = nextBossEncounter.phaseIndex;
      }
    }
    const nextEnemies = fight.enemies.map((e) =>
      e.id === enemy.id
        ? {
            ...e,
            hp: Math.max(0, e.hp - counterDmg),
            bossPhase: nextBossPhase,
            hitFlashTimer: 0.28,
            kbVx: (e.kbVx ?? 0) + riposteVec.vx,
            kbVz: (e.kbVz ?? 0) + riposteVec.vz,
            kbLift: Math.max(e.kbLift ?? 0, riposteKb.lift),
          }
        : e,
    );
    const nextRipostePopups = appendCombatHitPopup(
      pruneCombatHitPopups(fight.hitPopups, Date.now()),
      createCombatHitPopup({
        pos: { x: enemy.x, y: enemy.y, z: enemy.z },
        amount: counterDmg,
        label: 'Riposte Counter',
        isCrit: true,
        isHeavy: true,
        rng,
      }),
    );
    return {
      damageToPlayer: 0,
      perfectDodged: false,
      riposteTriggered: true,
      counterDamage: counterDmg,
      fight: {
        ...fight,
        enemies: nextEnemies,
        bossEncounter: nextBossEncounter,
        bloodSplatters: [],
        hitPopups: nextRipostePopups,
        riposteArmed: { ...fight.riposteArmed, [player.id]: false },
        classResources: withCrewResource(fight, player.id, boostedRes),
        diceFeed: [
          ...fight.diceFeed,
          {
            id: `ow-roll-${owSeq++}`,
            timestamp: Date.now(),
            actorName: player.name,
            label: 'RIPOSTE COUNTER',
            total: counterDmg,
            isCrit: true,
            damage: counterDmg,
            detail: `Negated ${enemy.name}'s strike! Countered for ${counterDmg} DMG & KB ${riposteKb.distance.toFixed(1)}m!`,
          },
        ].slice(-14),
        vfxPulses: [
          ...fight.vfxPulses.slice(-5),
          {
            id: `vfx-${owSeq++}`,
            kind: 'slash',
            x: enemy.x,
            y: enemy.y + 1.1,
            z: enemy.z,
            color: '#38bdf8',
            createdAt: Date.now(),
          },
        ],
      },
    };
  }

  const playerStatuses = fight.playerStatuses[player.id] ?? [];
  const isGuarded =
    (isPlayerTarget && fight.guardBuffTimer > 0) ||
    playerStatuses.some((s) => s.id === 'guarded');
  const isBraced =
    (isPlayerTarget && fight.bracedBuffTimer > 0) ||
    playerStatuses.some((s) => s.id === 'braced');

  const d20 = rollD20(rng);
  const mod = statToModifier(enemy.strength) + 1;
  const targetAc = player.stats.defense + (isGuarded ? 3 : 0);
  const total = d20 + mod;
  const isCrit = d20 === 20;
  const isHit = isCrit || (d20 !== 1 && total >= targetAc);

  let dmg = 0;
  let nextResources = fight.classResources;
  let nextBossEncounter = fight.bossEncounter ?? null;
  let braceNote = '';
  let nextHitPopups = pruneCombatHitPopups(fight.hitPopups, Date.now());
  let knockbackVel: { vx: number; vz: number; heavy: boolean; distance: number } | undefined;
  let perfectParried = false;
  const hitVfx: OpenWorldVfxPulse[] = [];

  if (isHit) {
    const enemyDmgMult = getBuffDamageMultiplier(enemy.activeBuffs);
    const playerBuffs = fight.fighterBuffs?.[player.id];
    const playerAegisRed = getBuffDamageReduction(playerBuffs);

    dmg = Math.max(
      1,
      Math.round(rollDiceExpression(enemy.attackDice, rng).total * enemyDmgMult * (1 - playerAegisRed)),
    );
    if (isCrit) dmg = Math.round(dmg * 1.4);
    if (isBraced) {
      dmg = Math.max(1, Math.round(dmg * 0.7));
      if (resolveFightingStyle(player) === 'keel-bulwark') {
        const { resource, kit } = ensureCrewClassResource(fight, player, classKitsDb);
        const gained = clampClassResource({ ...resource, value: resource.value + 15 }, kit);
        nextResources = withCrewResource(fight, player.id, gained);
        braceNote = ' [Braced -30%, +15 Brace Integrity]';
        if (nextBossEncounter && enemy.isBoss) {
          const stagRes = addBossStagger(nextBossEncounter, BOSS_STAGGER_GAINS.braceAbsorb, 'open-world');
          nextBossEncounter = addBossUltimate(stagRes.runtime, 4);
        }
      } else {
        braceNote = ' [Braced -30%]';
      }
    }
    if (enemyDmgMult > 1.05) braceNote += ' [SURGE]';
    if (playerAegisRed > 0.05) braceNote += ' [AEGIS]';

    const kb = computeKnockbackImpulse({
      damage: dmg,
      targetHpAfter: Math.max(0, player.stats.hp - dmg),
      targetMaxHp: player.stats.maxHp,
      isCrit,
      isTeamCombo: Boolean(enemy.isBoss || enemy.archetype === 'bruiser'),
      attackerBuffs: enemy.activeBuffs,
      targetBuffs: playerBuffs,
    });
    const targetCoord = playerPos ?? {
      x: enemy.x + Math.sin(enemy.yaw) * 2,
      y: enemy.y,
      z: enemy.z + Math.cos(enemy.yaw) * 2,
    };
    const kbVec = computeKnockbackVector(enemy, targetCoord, kb.launchSpeed, enemy.yaw);
    knockbackVel = {
      vx: kbVec.vx,
      vz: kbVec.vz,
      heavy: kb.heavy,
      distance: kb.distance,
    };
    if (kb.heavy) {
      braceNote += ` [KB ${kb.distance.toFixed(1)}m!]`;
    }

    if (isPlayerTarget && params.blockHeld) {
      const blocked = resolveHoldBlockHit({
        blocking: true,
        blockHeldSeconds: params.blockHeldSeconds ?? 0,
        incomingDamage: dmg,
        parryRoll: rng(),
      });
      perfectParried = blocked.perfectParry;
      dmg = blocked.damage;
      if (perfectParried) {
        knockbackVel = undefined;
        braceNote += ' [PERFECT PARRY]';
      } else {
        braceNote += ' [BLOCK]';
      }
    }

    if (dmg > 0) {
      nextHitPopups = appendCombatHitPopup(
        nextHitPopups,
        createCombatHitPopup({
          pos: targetCoord,
          amount: dmg,
          label: `${enemy.name} ${enemy.archetype}`,
          isCrit,
          isHeavy: kb.heavy,
          rng,
        }),
      );
    }
  }

  return {
    damageToPlayer: dmg,
    perfectDodged: false,
    perfectParried,
    knockbackVel,
    fight: {
      ...fight,
      bossEncounter: nextBossEncounter,
      bloodSplatters: [],
      hitPopups: nextHitPopups,
      classResources: nextResources,
      diceFeed: [
        ...fight.diceFeed,
        {
          id: `ow-roll-${owSeq++}`,
          timestamp: Date.now(),
          actorName: enemy.name,
          label: 'Enemy Strike',
          d20,
          modifier: mod,
          total,
          targetAc,
          isCrit,
          isMiss: !isHit,
          damage: dmg,
          detail: isHit
            ? `d20(${d20})+${mod}=${total} vs AC ${targetAc} → ${dmg} DMG to ${player.name}${braceNote}`
            : `d20(${d20})+${mod}=${total} vs AC ${targetAc} → MISSED ${player.name}`,
        },
      ].slice(-14),
      vfxPulses: hitVfx.length > 0 ? [...fight.vfxPulses.slice(-5), ...hitVfx] : fight.vfxPulses,
    },
  };
}

/**
 * Resolve the guaranteed auto-connect climax impact of a Boss Encounter Ultimate
 * at ~55% cutscene progress (or directly in Turn-Based mode).
 * Uses production dice expressions scaled by the active crew member's stats + Break multiplier.
 */
export function resolveOpenWorldBossUltimateImpact(params: {
  fight: OpenWorldFightState;
  actor: CrewMemberData;
  styleId: FightingStyleId;
  classKitsDb?: ClassKitData[];
  rng?: RngFn;
}): {
  fight: OpenWorldFightState;
  damageDealt: number;
  healAllies: number;
  bossDefeated: boolean;
} {
  const rng = params.rng ?? Math.random;
  const { fight, actor, styleId, classKitsDb } = params;
  const bossRuntime = fight.bossEncounter;
  if (!bossRuntime) {
    return { fight, damageDealt: 0, healAllies: 0, bossDefeated: false };
  }

  const boss = fight.enemies.find((e) => e.isBoss && e.hp > 0);
  if (!boss) {
    return { fight, damageDealt: 0, healAllies: 0, bossDefeated: true };
  }

  const ultSpec = BOSS_ULTIMATE_STYLES[styleId];
  const rolled = rollDiceExpression(ultSpec.damageDice, rng);
  const statVal = actor.stats[ultSpec.scalingStat] ?? actor.stats.strength;
  const statBonus = Math.max(0, statToModifier(statVal));
  const breakMult = getBossBreakDamageMultiplier(bossRuntime);
  const damageDealt = Math.max(12, Math.round((rolled.total + statBonus) * breakMult));
  const nextHp = Math.max(0, boss.hp - damageDealt);

  let nextRuntime = bossRuntime;
  if (ultSpec.defenseShred && ultSpec.defenseShredSeconds) {
    nextRuntime = {
      ...nextRuntime,
      defenseShred: Math.max(nextRuntime.defenseShred, ultSpec.defenseShred),
      defenseShredRemaining: Math.max(nextRuntime.defenseShredRemaining, ultSpec.defenseShredSeconds),
    };
  }
  const stagRes = addBossStagger(nextRuntime, ultSpec.staggerGain, 'open-world');
  nextRuntime = stagRes.runtime;

  let nextBossPhase = boss.bossPhase;
  const extraEntries: DiceRollEntry[] = [];
  if (nextHp > 0) {
    const phaseRes = applyBossPhaseTransition({
      runtime: nextRuntime,
      hp: nextHp,
      maxHp: boss.maxHp,
      mode: 'open-world',
      bossPos: { x: boss.x, z: boss.z },
    });
    nextRuntime = phaseRes.runtime;
    if (phaseRes.transitioned && phaseRes.newPhase) {
      nextBossPhase = nextRuntime.phaseIndex;
      extraEntries.push({
        id: `ow-roll-${owSeq++}`,
        timestamp: Date.now(),
        actorName: boss.name,
        label: `PHASE ${nextRuntime.phaseIndex}: ${phaseRes.newPhase.name}`,
        total: nextHp,
        isCrit: true,
        detail: `${boss.name} entered Phase ${nextRuntime.phaseIndex} (${phaseRes.newPhase.name})!`,
      });
    }
  }

  let nextClassResources = fight.classResources;
  if (ultSpec.selfHeatGain) {
    const { resource, kit } = ensureCrewClassResource(fight, actor, classKitsDb);
    nextClassResources = withCrewResource(
      fight,
      actor.id,
      clampClassResource({ ...resource, value: resource.value + ultSpec.selfHeatGain }, kit),
    );
  }

  let nextZones = fight.activeZones;
  if (ultSpec.spawnStormZoneSeconds) {
    const stormZone: OpenWorldCombatZone = {
      id: `ow-zone-${owSeq++}`,
      kind: 'storm',
      ownerCrewId: actor.id,
      x: boss.x,
      y: boss.y,
      z: boss.z,
      radius: 4.5,
      timeLeft: ultSpec.spawnStormZoneSeconds,
      tickAccum: 0,
      color: ultSpec.accentColor,
      label: ultSpec.name,
    };
    nextZones = [...fight.activeZones.filter((z) => z.ownerCrewId !== actor.id || z.kind !== 'storm'), stormZone];
  }

  const nextEnemies = fight.enemies.map((e) => {
    if (e.id !== boss.id) return e;
    let statuses = [...e.statuses];
    if (ultSpec.applyStatus) {
      statuses = statuses.filter((s) => s.id !== ultSpec.applyStatus);
      statuses.push({
        id: ultSpec.applyStatus,
        timeLeft: OPEN_WORLD_STATUS_SECONDS[ultSpec.applyStatus] ?? 6.0,
      });
    }
    return {
      ...e,
      hp: nextHp,
      bossPhase: nextBossPhase,
      hitFlashTimer: 0.45,
      statuses,
    };
  });

  const nextHitPopups = appendCombatHitPopup(
    pruneCombatHitPopups(fight.hitPopups, Date.now()),
    createCombatHitPopup({
      pos: { x: boss.x, y: boss.y + 0.6, z: boss.z },
      amount: damageDealt,
      label: ultSpec.name,
      isCrit: true,
      isHeavy: true,
      rng,
    }),
  );

  const tags: string[] = ['GUARANTEED HIT'];
  if (breakMult > 1.01) tags.push(`BREAK ${breakMult.toFixed(2)}×`);
  if (ultSpec.applyStatus) tags.push(`+${ultSpec.applyStatus.toUpperCase()}`);
  if (ultSpec.defenseShred) tags.push(`-${ultSpec.defenseShred} DEF`);
  if (ultSpec.partyHealPool) tags.push(`+${ultSpec.partyHealPool} PARTY HP`);

  return {
    damageDealt,
    healAllies: ultSpec.partyHealPool ?? 0,
    bossDefeated: nextHp <= 0,
    fight: {
      ...fight,
      enemies: nextEnemies,
      bossEncounter: nextRuntime,
      classResources: nextClassResources,
      activeZones: nextZones,
      hitPopups: nextHitPopups,
      diceFeed: [
        ...fight.diceFeed,
        {
          id: `ow-roll-${owSeq++}`,
          timestamp: Date.now(),
          actorName: actor.name,
          label: `ULTIMATE · ${ultSpec.name}`,
          total: damageDealt,
          isCrit: true,
          damage: damageDealt,
          detail: `${ultSpec.damageDice} (+${statBonus}) → ${damageDealt} DMG to ${boss.name} [${tags.join(', ')}]`,
        },
        ...extraEntries,
      ].slice(-14),
      vfxPulses: [
        ...fight.vfxPulses.slice(-4),
        {
          id: `vfx-${owSeq++}`,
          kind: 'combo',
          x: boss.x,
          y: boss.y + 1.4,
          z: boss.z,
          radius: 4.5,
          color: ultSpec.accentColor,
          createdAt: Date.now(),
        },
      ],
    },
  };
}

/**
 * Collect a Super Smash Bros.-style Arena Power-Up in Open-World Battle Arena
 * (can be grabbed by the player, an AI companion, or a strategic Team B rival!).
 */
export function resolveOpenWorldPowerUpPickup(params: {
  fight: OpenWorldFightState;
  pickupId: string;
  collectorTeam: 'teamA' | 'teamB';
  collectorId: string;
  collectorName: string;
  collectorMaxHp: number;
  collectorFighter?: CrewMemberData;
  classKitsDb?: ClassKitData[];
}): {
  fight: OpenWorldFightState;
  collected: ArenaPowerUp | null;
  healTeamACrewId?: string;
  healAmount?: number;
} {
  const { fight, pickupId, collectorTeam, collectorId, collectorName, collectorMaxHp, collectorFighter, classKitsDb } = params;
  const powerUps = fight.powerUps ?? [];
  const pickup = powerUps.find((p) => p.id === pickupId);
  if (!pickup) return { fight, collected: null };

  const spec = ARENA_POWERUP_SPECS[pickup.kind];
  const remainingPowerUps = powerUps.filter((p) => p.id !== pickupId);
  const newBuff = createBuffFromPowerUp(pickup.kind);

  let nextEnemies = fight.enemies;
  let nextFighterBuffs = { ...(fight.fighterBuffs ?? {}) };
  let nextResources = { ...fight.classResources };
  let nextPlayerStatuses = { ...fight.playerStatuses };
  let nextDodgeCharges = fight.dodgeCharges;
  let healTeamACrewId: string | undefined;
  let healAmount = 0;

  if (collectorTeam === 'teamA') {
    if (spec.healPct && spec.healPct > 0) {
      healAmount = Math.max(12, Math.round(collectorMaxHp * spec.healPct));
      healTeamACrewId = collectorId;
      nextPlayerStatuses = cleanseCrewStatuses(nextPlayerStatuses, collectorId, [
        'burning',
        'bleeding',
        'stunned',
      ]).nextMap;
    }
    if (newBuff) {
      nextFighterBuffs[collectorId] = upsertArenaBuff(nextFighterBuffs[collectorId], newBuff);
    }
    if (spec.resourceGainPct && collectorFighter) {
      const { resource, kit } = ensureCrewClassResource(fight, collectorFighter, classKitsDb);
      const gain = Math.max(1, Math.round(kit.resource.max * spec.resourceGainPct));
      nextResources[collectorId] = clampClassResource(
        { ...resource, value: resource.value + gain },
        kit,
      );
    }
    if (spec.refillDodges) {
      nextDodgeCharges = fight.maxDodgeCharges;
    }
  } else {
    nextEnemies = fight.enemies.map((e) => {
      if (e.id !== collectorId || e.hp <= 0) return e;
      const healedHp =
        spec.healPct && spec.healPct > 0
          ? Math.min(e.maxHp, e.hp + Math.max(12, Math.round(e.maxHp * spec.healPct)))
          : e.hp;
      const cleansedStatuses =
        spec.healPct && spec.healPct > 0
          ? e.statuses.filter((s) => s.id !== 'burning' && s.id !== 'bleeding' && s.id !== 'stunned')
          : e.statuses;
      return {
        ...e,
        hp: healedHp,
        statuses: cleansedStatuses,
        activeBuffs: newBuff ? upsertArenaBuff(e.activeBuffs, newBuff) : e.activeBuffs,
      };
    });
  }

  const pickupHealAmount =
    healAmount > 0
      ? healAmount
      : spec.healPct && spec.healPct > 0
        ? Math.max(12, Math.round(collectorMaxHp * spec.healPct))
        : 0;
  const nextPickupPopups =
    pickupHealAmount > 0
      ? appendCombatHitPopup(
          pruneCombatHitPopups(fight.hitPopups, Date.now()),
          createCombatHitPopup({
            pos: { x: pickup.x, y: pickup.y, z: pickup.z },
            amount: pickupHealAmount,
            isHeal: true,
          }),
        )
      : fight.hitPopups;

  return {
    collected: pickup,
    healTeamACrewId,
    healAmount: healAmount > 0 ? healAmount : undefined,
    fight: {
      ...fight,
      enemies: nextEnemies,
      powerUps: remainingPowerUps,
      hitPopups: nextPickupPopups,
      fighterBuffs: nextFighterBuffs,
      classResources: nextResources,
      playerStatuses: nextPlayerStatuses,
      dodgeCharges: nextDodgeCharges,
      aimFeedbackCue: `${collectorName} grabbed ${spec.name}!`,
      aimFeedbackTimer: 2.2,
      diceFeed: [
        ...fight.diceFeed,
        {
          id: `ow-pwr-${owSeq++}`,
          timestamp: Date.now(),
          actorName: collectorName,
          label: `POWER-UP · ${spec.shortLabel}`,
          total: healAmount > 0 ? healAmount : Math.round(spec.durationSeconds),
          detail: `${collectorName} claimed ${spec.name} — ${spec.description}`,
        },
      ].slice(-14),
      vfxPulses: [
        ...fight.vfxPulses.slice(-5),
        {
          id: `vfx-${owSeq++}`,
          kind: 'powerup',
          x: pickup.x,
          y: pickup.y + 0.9,
          z: pickup.z,
          radius: 2.4,
          color: spec.color,
          createdAt: Date.now(),
        },
      ],
    },
  };
}

/**
 * Tick cooldowns, dodge charges, buff timers, active zones, detonation lockouts,
 * player-priority windows, class resource passives (Stillness Focus, Beat Track decay),
 * and charged skills (returning completedCharge if a charge finishes this tick).
 */
export function tickOpenWorldTimers(
  fight: OpenWorldFightState,
  dt: number,
  context?: {
    activeFighter?: CrewMemberData;
    activePos?: { x: number; y: number; z: number };
    isPlayerMoving?: boolean;
    classKitsDb?: ClassKitData[];
    getGroundHeight?: (x: number, z: number) => number;
  },
): OpenWorldFightState {
  const elapsedFightTime = fight.elapsedFightTime + dt;

  const nextCooldowns: Record<string, number> = {};
  for (const [k, v] of Object.entries(fight.cooldowns)) {
    const rem = Math.max(0, v - dt);
    if (rem > 0) nextCooldowns[k] = rem;
  }

  const nextDetonationLockouts: Record<string, number> = {};
  for (const [k, v] of Object.entries(fight.detonationLockouts)) {
    const rem = Math.max(0, v - dt);
    if (rem > 0) nextDetonationLockouts[k] = rem;
  }

  const nextPrimerWindows: Record<string, number> = {};
  for (const [k, v] of Object.entries(fight.playerPrimerWindows)) {
    const rem = Math.max(0, v - dt);
    if (rem > 0) nextPrimerWindows[k] = rem;
  }

  let dodgeCharges = fight.dodgeCharges;
  let dodgeCooldownTimer = fight.dodgeCooldownTimer;
  if (dodgeCharges < fight.maxDodgeCharges) {
    dodgeCooldownTimer -= dt;
    if (dodgeCooldownTimer <= 0) {
      dodgeCharges = Math.min(fight.maxDodgeCharges, dodgeCharges + 1);
      dodgeCooldownTimer = dodgeCharges < fight.maxDodgeCharges ? fight.dodgeCooldownDuration : 0;
    }
  } else {
    dodgeCooldownTimer = 0;
  }

  // Tick per-crew statuses
  const nextPlayerStatuses: Record<string, Array<{ id: StatusEffectId; timeLeft: number }>> = {};
  for (const [cid, list] of Object.entries(fight.playerStatuses)) {
    const remaining = list
      .map((s) => ({ ...s, timeLeft: s.timeLeft - dt }))
      .filter((s) => s.timeLeft > 0);
    if (remaining.length > 0) nextPlayerStatuses[cid] = remaining;
  }

  // Tick active zones (Charted Tempest storm primes enemies inside; Drydock Barricade guards allies)
  const stormZones: OpenWorldCombatZone[] = [];
  const nextZones: OpenWorldCombatZone[] = [];
  let guardBuffTimer = Math.max(0, fight.guardBuffTimer - dt);
  let bracedBuffTimer = Math.max(0, fight.bracedBuffTimer - dt);

  for (const z of fight.activeZones) {
    const timeLeft = z.timeLeft - dt;
    if (timeLeft <= 0) continue;
    const tickAccum = z.tickAccum + dt;
    const shouldPulse = tickAccum >= 1.5;
    const updatedZone = { ...z, timeLeft, tickAccum: shouldPulse ? tickAccum - 1.5 : tickAccum };
    nextZones.push(updatedZone);
    if (z.kind === 'storm' && shouldPulse) {
      stormZones.push(updatedZone);
    }
    if (
      z.kind === 'barricade' &&
      context?.activePos &&
      Math.hypot(context.activePos.x - z.x, context.activePos.z - z.z) <= z.radius
    ) {
      guardBuffTimer = Math.max(guardBuffTimer, 1.0);
      bracedBuffTimer = Math.max(bracedBuffTimer, 1.0);
    }
  }

  const now = Date.now();
  const freezeBossDots = Boolean(fight.bossEncounter?.ultimateCutsceneActive);
  const nextEnemies = fight.enemies.map((e) => {
    if (e.hp <= 0) return e;
    if (freezeBossDots) {
      return {
        ...e,
        hitFlashTimer: Math.max(0, e.hitFlashTimer - dt),
      };
    }
    let hp = e.hp;
    let nextStatuses = e.statuses
      .map((st) => {
        if (st.id === 'burning') hp = Math.max(0, hp - 1.8 * dt);
        if (st.id === 'bleeding') hp = Math.max(0, hp - 1.3 * dt);
        return { ...st, timeLeft: st.timeLeft - dt };
      })
      .filter((st) => st.timeLeft > 0);

    for (const sz of stormZones) {
      if (Math.hypot(e.x - sz.x, e.z - sz.z) <= sz.radius) {
        hp = Math.max(0, hp - 3);
        nextStatuses = nextStatuses.filter((s) => s.id !== 'primed');
        nextStatuses.push({ id: 'primed', timeLeft: OPEN_WORLD_STATUS_SECONDS.primed });
        nextPrimerWindows[e.id] = PLAYER_PRIMER_PRIORITY_SECONDS;
      }
    }

    return {
      ...e,
      hp: Math.floor(hp) === Math.floor(e.hp) ? hp : Math.ceil(hp),
      hitFlashTimer: Math.max(0, e.hitFlashTimer - dt),
      statuses: nextStatuses,
      activeBuffs: tickActiveArenaBuffs(e.activeBuffs, dt),
    };
  });

  // Tick Team A Smash power-up buffs
  const nextFighterBuffs: Record<string, ActiveArenaBuff[]> = {};
  for (const [cid, list] of Object.entries(fight.fighterBuffs ?? {})) {
    const remaining = tickActiveArenaBuffs(list, dt);
    if (remaining.length > 0) nextFighterBuffs[cid] = remaining;
  }

  // Periodic Smash-style Arena Power-Up spawns inside PvP Battle Arena
  let nextPowerUps = fight.powerUps ?? [];
  let nextPowerUpSpawnTimer = fight.powerUpSpawnTimer ?? ARENA_POWERUP_RESPAWN_SECONDS;
  if (fight.isPvpArena && fight.arenaCenter) {
    nextPowerUpSpawnTimer -= dt;
    if (nextPowerUpSpawnTimer <= 0) {
      const spawned = spawnArenaPowerUp({
        center: fight.arenaCenter,
        existing: nextPowerUps,
        getGroundHeight: context?.getGroundHeight,
        nowSec: elapsedFightTime,
      });
      if (spawned) {
        nextPowerUps = [...nextPowerUps, spawned];
      }
      nextPowerUpSpawnTimer = ARENA_POWERUP_RESPAWN_SECONDS;
    }
  }

  // Tick class resources for active fighter (Stillness Focus & Beat Track decay)
  const nextClassResources = { ...fight.classResources };
  if (context?.activeFighter) {
    const fighter = context.activeFighter;
    const { resource, kit } = ensureCrewClassResource(fight, fighter, context.classKitsDb);
    if (kit.id === 'crows-nest-marksman') {
      const moving = Boolean(context.isPlayerMoving);
      const highGround = (context.activePos?.y ?? 0) >= HIGH_GROUND_WORLD_Y_THRESHOLD;
      let delta = 0;
      if (moving) {
        delta = -(kit.resource.moveDrainPerSecond ?? 28) * dt;
      } else {
        delta =
          ((kit.resource.stillGainPerSecond ?? 18) +
            (highGround ? kit.resource.highGroundGainPerSecond ?? 12 : 0)) *
          dt;
      }
      nextClassResources[fighter.id] = clampClassResource(
        { ...resource, value: resource.value + delta, decaying: moving && resource.value > 0 },
        kit,
      );
    } else if (kit.id === 'shanty-weaver') {
      const lastAct = fight.lastSkillTimestamp[fighter.id] ?? 0;
      const idleSec = elapsedFightTime - lastAct;
      const delay = kit.resource.decayDelaySeconds ?? 0.6;
      const decayRate = kit.resource.decayPerSecond ?? 0.35;
      if (idleSec >= delay && resource.value > 0) {
        nextClassResources[fighter.id] = clampClassResource(
          { ...resource, value: Math.max(0, resource.value - decayRate * dt), decaying: true },
          kit,
        );
      } else {
        nextClassResources[fighter.id] = { ...resource, decaying: false };
      }
    }
  }

  let nextFight: OpenWorldFightState = {
    ...fight,
    enemies: nextEnemies,
    cooldowns: nextCooldowns,
    detonationLockouts: nextDetonationLockouts,
    playerPrimerWindows: nextPrimerWindows,
    dodgeCharges,
    dodgeCooldownTimer: Math.max(0, dodgeCooldownTimer),
    dodgeIframeTimer: Math.max(0, fight.dodgeIframeTimer - dt),
    guardBuffTimer,
    bolsterBuffTimer: Math.max(0, fight.bolsterBuffTimer - dt),
    bracedBuffTimer,
    tauntTimer: Math.max(0, fight.tauntTimer - dt),
    tauntCrewId: fight.tauntTimer - dt > 0 ? fight.tauntCrewId : null,
    classResources: nextClassResources,
    playerStatuses: nextPlayerStatuses,
    activeZones: nextZones,
    fighterBuffs: nextFighterBuffs,
    powerUps: nextPowerUps,
    powerUpSpawnTimer: nextPowerUpSpawnTimer,
    elapsedFightTime,
    aimFeedbackTimer: Math.max(0, fight.aimFeedbackTimer - dt),
    aimFeedbackCue: fight.aimFeedbackTimer - dt > 0 ? fight.aimFeedbackCue : null,
    vfxPulses: fight.vfxPulses.filter((p) => now - p.createdAt < 450),
    hitPopups: pruneCombatHitPopups(fight.hitPopups, now),
  };

  // Tick or cancel active charge
  if (nextFight.activeCharge) {
    if (nextFight.activeCharge.cancelOnMove && context?.isPlayerMoving) {
      nextFight = cancelOpenWorldCharge(nextFight, 'moved', context.classKitsDb).fight;
    } else {
      nextFight = {
        ...nextFight,
        activeCharge: {
          ...nextFight.activeCharge,
          elapsed: nextFight.activeCharge.elapsed + dt,
        },
      };
    }
  }

  return nextFight;
}
