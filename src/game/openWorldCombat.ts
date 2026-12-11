import {
  CrewMemberData,
  EncounterData,
  EnemyAIArchetype,
  EnemyData,
  PowerData,
  StatusEffectId,
  WeaponData,
} from '../data/schema';
import {
  DiceRollEntry,
  RngFn,
  rollD20,
  rollDiceExpression,
  statToModifier,
} from './combatEngine';
import {
  BOSS_ARCHETYPES,
  BossArchetypeId,
  COMBAT_FEEL_PRESETS,
  CombatFeelPresetId,
  TelegraphStyleId,
} from './variations';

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
  telegraphTimer: number; // > 0 means enemy is winding up an attack (dodgeable!)
  hitFlashTimer: number;
  statuses: Array<{ id: StatusEffectId; timeLeft: number }>;
  coatColor: string;
  accentColor: string;
  xpReward: number;
  goldDrop: number;
  bountyIncrease: number;
  lootTable: Array<{ itemId: string; qty: number }>;

  // Multi-phase 3D Boss Silhouette & Ground Telegraph fields
  isBoss?: boolean;
  bossArchetype?: BossArchetypeId;
  bossPhase?: 1 | 2;
  bossAuraColor?: string;
  telegraphStyle?: TelegraphStyleId;
  telegraphRadius?: number;
  telegraphMaxDuration?: number;
  telegraphOriginX?: number;
  telegraphOriginZ?: number;
  telegraphAngle?: number;
  telegraphAttackName?: string;
}

export interface OpenWorldVfxPulse {
  id: string;
  kind: 'slash' | 'energy' | 'dodge' | 'hit' | 'guard' | 'combo' | 'heal';
  x: number;
  y: number;
  z: number;
  color: string;
  createdAt: number;
}

export interface FighterAttackSlots {
  jWeapon: WeaponData;
  kPower: PowerData | null;
  lPower: PowerData | null;
  iCombo: PowerData;
}

/**
 * Deterministic J / K / L / I attack slot mapping for any recruited crew fighter:
 *  - J: Equipped weapon strike
 *  - K: Primary fruit / weapon technique
 *  - L: Secondary willpower / technique / heal
 *  - I: Coordinated Team Combo (falls back to Crew Combo: Twin Tide Volley so I always fires!)
 */
export function getFighterAttackSlots(
  fighter: CrewMemberData,
  powersDb: PowerData[],
  weaponsDb: WeaponData[],
): FighterAttackSlots {
  const jWeapon = weaponsDb.find((w) => w.id === fighter.weaponId) ?? weaponsDb[0];
  const fighterPowers = fighter.skills
    .map((pid) => powersDb.find((p) => p.id === pid))
    .filter((p): p is PowerData => Boolean(p));

  const nonCombo = fighterPowers.filter((p) => p.category !== 'crew-combo');
  const ownCombo = fighterPowers.find((p) => p.category === 'crew-combo');
  const fallbackCombo =
    powersDb.find((p) => p.id === 'pwr-broadside-sync') ??
    powersDb.find((p) => p.category === 'crew-combo') ??
    fighterPowers[fighterPowers.length - 1] ?? {
      id: 'pwr-team-surge',
      name: 'Crew Combo: Grand Surge',
      category: 'crew-combo' as const,
      actionType: 'action' as const,
      range: 8.5,
      staminaCost: 24,
      damageDice: '3d6+5',
      scalingStat: 'powerMastery' as const,
      statusEffect: 'burning' as const,
      description: 'Coordinated multi-crew strike surging from all standing teammates.',
    };

  return {
    jWeapon,
    kPower: nonCombo[0] ?? null,
    lPower: nonCombo[1] ?? null,
    iCombo: ownCombo ?? fallbackCombo,
  };
}

export interface OpenWorldFightState {
  encounterId: string;
  encounterName: string;
  islandId: string;
  enemies: OpenWorldEnemy[];
  cooldowns: Record<string, number>; // 'weapon' or power.id -> seconds remaining
  maxCooldowns: Record<string, number>;
  dodgeCharges: number;
  maxDodgeCharges: number;
  dodgeCooldownTimer: number; // counts down to recharge 1 charge
  dodgeCooldownDuration: number;
  dodgeIframeTimer: number;
  guardBuffTimer: number;
  bolsterBuffTimer: number;
  diceFeed: DiceRollEntry[];
  vfxPulses: OpenWorldVfxPulse[];
  victoryRewardClaimed: boolean;
}

let owSeq = 1;

export function getAbilityCooldownDuration(
  power?: PowerData,
  weapon?: WeaponData,
  feelPreset: CombatFeelPresetId = 'balanced',
): number {
  const mult = COMBAT_FEEL_PRESETS[feelPreset].cooldownMult;
  let base: number;
  if (!power) {
    base = weapon?.kind === 'heavy' ? 1.35 : weapon?.kind === 'ranged' ? 1.05 : 0.85;
  } else if (power.category === 'crew-combo') {
    base = 9.0;
  } else if (power.category === 'fruit') {
    base = 5.0;
  } else if (power.category === 'weapon-technique') {
    base = 4.5;
  } else {
    base = 6.0; // willpower / heal
  }
  return Number(Math.max(0.45, base * mult).toFixed(2));
}

export function createOpenWorldFightState(params: {
  encounter: EncounterData;
  activeFighter: CrewMemberData;
  enemiesDb: EnemyData[];
  centerPos: { x: number; y: number; z: number };
  getGroundHeight: (x: number, z: number) => number;
}): OpenWorldFightState {
  const dodgeProfile = computeDodgeProfile(params.activeFighter.stats.speed);
  const enemies: OpenWorldEnemy[] = params.encounter.enemyIds.map((enemyId, idx) => {
    const tpl = params.enemiesDb.find((e) => e.id === enemyId) ?? params.enemiesDb[0];
    const angle = (idx / Math.max(1, params.encounter.enemyIds.length)) * Math.PI * 1.4 - 0.7;
    const dist = tpl.archetype === 'ranged' ? 9.5 : 7.0;
    const ex = params.centerPos.x + Math.sin(angle) * dist;
    const ez = params.centerPos.z - Math.cos(angle) * dist;
    const ey = Math.max(0.35, params.getGroundHeight(ex, ez));
    const inferredBossArchetype: BossArchetypeId | undefined =
      tpl.archetype === 'commander'
        ? tpl.id.includes('vane')
          ? 'vane_titan'
          : tpl.id.includes('redwake') || tpl.id.includes('crimson')
            ? 'redwake_duelist'
            : 'marrow_bulwark'
        : undefined;
    const bossSpec = inferredBossArchetype ? BOSS_ARCHETYPES[inferredBossArchetype] : undefined;

    return {
      id: `ow-enemy-${tpl.id}-${idx}-${owSeq++}`,
      sourceId: tpl.id,
      name: params.encounter.enemyIds.length > 2 ? `${tpl.name} #${idx + 1}` : tpl.name,
      archetype: tpl.archetype,
      hp: tpl.stats.maxHp,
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
      attackCooldown: 1.4 + idx * 0.55,
      telegraphTimer: 0,
      hitFlashTimer: 0,
      statuses: [],
      coatColor: bossSpec?.coatColor ?? tpl.coatColor,
      accentColor: bossSpec?.accentColor ?? tpl.accentColor,
      xpReward: tpl.xpReward,
      goldDrop: tpl.goldDrop,
      bountyIncrease: tpl.bountyIncrease,
      lootTable: tpl.lootTable,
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
    diceFeed: [
      {
        id: `ow-roll-${owSeq++}`,
        timestamp: Date.now(),
        actorName: params.activeFighter.name,
        label: 'Free-Roam Clash',
        total: enemies.length,
        detail: `Engaged ${params.encounter.name}! (${dodgeProfile.maxCharges} Dodges · ${dodgeProfile.cooldownSeconds}s CD)`,
      },
    ],
    vfxPulses: [],
    victoryRewardClaimed: false,
  };
}

/** Stage an instant live 3D Multi-Phase Boss Variation Fight directly in front of the player */
export function createBossTestFightState(params: {
  archetypeId: BossArchetypeId;
  telegraphStyle: TelegraphStyleId;
  feelPreset: CombatFeelPresetId;
  activeFighter: CrewMemberData;
  islandId: string;
  centerPos: { x: number; y: number; z: number };
  facingYaw: number;
  getGroundHeight: (x: number, z: number) => number;
}): OpenWorldFightState {
  const spec = BOSS_ARCHETYPES[params.archetypeId];
  const dodgeProfile = computeDodgeProfile(params.activeFighter.stats.speed, params.feelPreset);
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
    attackCooldown: 1.5,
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
  };
}

/** Check if a player position falls inside a boss's active Ring / Cone / Wave telegraph zone */
export function isPositionInsideBossTelegraph(
  boss: OpenWorldEnemy,
  pos: { x: number; z: number },
): boolean {
  const ox = boss.telegraphOriginX ?? boss.x;
  const oz = boss.telegraphOriginZ ?? boss.z;
  const radius = (boss.telegraphRadius ?? 5.5) * (boss.bossPhase === 2 ? 1.2 : 1.0);
  const dx = pos.x - ox;
  const dz = pos.z - oz;
  const dist = Math.hypot(dx, dz);
  if (dist > radius) return false;

  if (boss.telegraphStyle === 'cone') {
    const angleToPlayer = Math.atan2(dx, dz);
    const diff = Math.abs(normalizeAngle(angleToPlayer - (boss.telegraphAngle ?? boss.yaw)));
    return diff <= Math.PI * 0.34;
  }
  if (boss.telegraphStyle === 'wave') {
    // Shockwave ring hits outside a tiny safe core or full band
    return dist <= radius * 1.15;
  }
  return true;
}

/** Execute a real-time DBZ-style attack/power with cooldown + D&D d20 hit roll & damage dice */
export function resolveOpenWorldPlayerAction(params: {
  fight: OpenWorldFightState;
  actor: CrewMemberData;
  actorPos: { x: number; y: number; z: number };
  targetEnemyId: string | null;
  weapon?: WeaponData;
  power?: PowerData;
  feelPreset?: CombatFeelPresetId;
  rng?: RngFn;
}): {
  fight: OpenWorldFightState;
  executed: boolean;
  staminaSpent: number;
  healSelf: number;
  dashToPos?: { x: number; z: number };
  hitLanded: boolean;
} {
  const rng = params.rng ?? Math.random;
  const feelPreset = params.feelPreset ?? 'balanced';
  const feelCfg = COMBAT_FEEL_PRESETS[feelPreset];
  const { fight, actor, actorPos, weapon, power } = params;
  const slotKey = power ? power.id : 'weapon';

  // Cooldown check
  if ((fight.cooldowns[slotKey] ?? 0) > 0.02) {
    return { fight, executed: false, staminaSpent: 0, healSelf: 0, hitLanded: false };
  }

  const cdDuration = getAbilityCooldownDuration(power, weapon, feelPreset);
  const staminaCost = power ? power.staminaCost : Math.max(4, Math.floor((weapon?.staminaCost ?? 8) * 0.5));

  // Self-buff or heal power
  if (power && (power.healAmount || power.damageDice === '0d0')) {
    const nextFight: OpenWorldFightState = {
      ...fight,
      cooldowns: { ...fight.cooldowns, [slotKey]: cdDuration },
      maxCooldowns: { ...fight.maxCooldowns, [slotKey]: cdDuration },
      guardBuffTimer: power.statusEffect === 'guarded' ? 6.0 : fight.guardBuffTimer,
      bolsterBuffTimer: power.statusEffect === 'bolstered' ? 6.0 : fight.bolsterBuffTimer,
      diceFeed: [
        ...fight.diceFeed,
        {
          id: `ow-roll-${owSeq++}`,
          timestamp: Date.now(),
          actorName: actor.name,
          label: power.name,
          total: power.healAmount ?? 3,
          detail: power.healAmount
            ? `Restored +${power.healAmount} HP (${cdDuration}s CD)`
            : `Activated ${power.statusEffect?.toUpperCase() ?? 'BUFF'} for 6s (${cdDuration}s CD)`,
        },
      ].slice(-12),
      vfxPulses: [
        ...fight.vfxPulses.slice(-6),
        {
          id: `vfx-${owSeq++}`,
          kind: 'guard',
          x: actorPos.x,
          y: actorPos.y + 1.1,
          z: actorPos.z,
          color: '#4fd1c5',
          createdAt: Date.now(),
        },
      ],
    };
    return {
      fight: nextFight,
      executed: true,
      staminaSpent: staminaCost,
      healSelf: power.healAmount ?? 0,
      hitLanded: true,
    };
  }

  // Pick locked target or nearest living enemy
  const living = fight.enemies.filter((e) => e.hp > 0);
  if (living.length === 0) {
    return { fight, executed: false, staminaSpent: 0, healSelf: 0, hitLanded: false };
  }

  let target = living.find((e) => e.id === params.targetEnemyId);
  if (!target) {
    target = [...living].sort(
      (a, b) =>
        Math.hypot(a.x - actorPos.x, a.z - actorPos.z) -
        Math.hypot(b.x - actorPos.x, b.z - actorPos.z),
    )[0];
  }

  const dist = Math.hypot(target.x - actorPos.x, target.z - actorPos.z);
  const baseRange = (power ? power.range : weapon?.range ?? 3.4) + 1.8;
  const maxLunge = 15.5 + feelCfg.lungeRangeBonus;
  let dashToPos: { x: number; z: number } | undefined;

  // DBZ-style Z-Burst lunge when attacking within reach!
  if (dist > baseRange && dist <= maxLunge) {
    const stopDist = Math.max(1.8, baseRange * 0.65);
    const ratio = (dist - stopDist) / dist;
    dashToPos = {
      x: actorPos.x + (target.x - actorPos.x) * ratio,
      z: actorPos.z + (target.z - actorPos.z) * ratio,
    };
  } else if (dist > maxLunge) {
    return {
      fight: {
        ...fight,
        diceFeed: [
          ...fight.diceFeed,
          {
            id: `ow-roll-${owSeq++}`,
            timestamp: Date.now(),
            actorName: actor.name,
            label: 'Out of Reach',
            total: Math.round(dist),
            detail: `${target.name} is ${dist.toFixed(1)}m away — close in or lock on!`,
          },
        ].slice(-12),
      },
      executed: false,
      staminaSpent: 0,
      healSelf: 0,
      hitLanded: false,
    };
  }

  // Roll D&D d20 To-Hit & Dice Damage!
  const scalingStatVal = power
    ? actor.stats[power.scalingStat]
    : weapon?.kind === 'ranged'
      ? actor.stats.speed
      : actor.stats.strength;

  const highGroundBonus = actorPos.y - target.y >= 0.9 ? 2 : 0;
  const bolsterBonus = fight.bolsterBuffTimer > 0 ? 3 : 0;
  const attackMod = statToModifier(scalingStatVal) + (weapon?.attackBonus ?? 2) + highGroundBonus + bolsterBonus;

  const d20 = rollD20(rng);
  const totalRoll = d20 + attackMod;
  const isCrit = d20 === 20;
  const targetAc = target.defense - (target.statuses.some((s) => s.id === 'stunned') ? 2 : 0);
  const isHit = isCrit || (d20 !== 1 && totalRoll >= targetAc);

  let dmg = 0;
  let statusApplied: StatusEffectId | undefined;
  if (isHit) {
    const diceExpr = power ? power.damageDice : weapon?.damageDice ?? '1d8+3';
    const rolled = rollDiceExpression(diceExpr, rng);
    const fuseDmg = !power && weapon?.fusedBonusDamage ? weapon.fusedBonusDamage : 0;
    dmg = Math.max(1, Math.round((rolled.total + highGroundBonus + fuseDmg) * feelCfg.damageMult));
    if (isCrit) dmg = Math.round(dmg * 1.6);
    statusApplied = power?.statusEffect ?? (!power ? weapon?.fusedStatus : undefined);
  }

  const nextEnemies = fight.enemies.map((e) => {
    if (e.id !== target!.id) return e;
    const nextStatuses = [...e.statuses];
    if (isHit && statusApplied) {
      const filtered = nextStatuses.filter((s) => s.id !== statusApplied);
      filtered.push({ id: statusApplied, timeLeft: 4.5 });
      return {
        ...e,
        hp: Math.max(0, e.hp - dmg),
        hitFlashTimer: 0.22,
        statuses: filtered,
      };
    }
    return {
      ...e,
      hp: isHit ? Math.max(0, e.hp - dmg) : e.hp,
      hitFlashTimer: isHit ? 0.22 : e.hitFlashTimer,
    };
  });

  const tags: string[] = [];
  if (highGroundBonus > 0) tags.push('High Ground +2');
  if (isCrit) tags.push('CRIT!');
  if (statusApplied && isHit) tags.push(`+${statusApplied.toUpperCase()}`);

  const nextFight: OpenWorldFightState = {
    ...fight,
    enemies: nextEnemies,
    cooldowns: { ...fight.cooldowns, [slotKey]: cdDuration },
    maxCooldowns: { ...fight.maxCooldowns, [slotKey]: cdDuration },
    diceFeed: [
      ...fight.diceFeed,
      {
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
          ? `d20(${d20})+${attackMod}=${totalRoll} vs AC ${targetAc} → ${dmg} DMG${tags.length ? ` [${tags.join(', ')}]` : ''}`
          : `d20(${d20})+${attackMod}=${totalRoll} vs AC ${targetAc} → MISSED`,
      },
    ].slice(-12),
    vfxPulses: [
      ...fight.vfxPulses.slice(-6),
      {
        id: `vfx-${owSeq++}`,
        kind: power ? 'energy' : 'slash',
        x: target.x,
        y: target.y + 1.1,
        z: target.z,
        color: isCrit ? '#f4c96b' : power ? '#4fd1c5' : '#ff6b4a',
        createdAt: Date.now(),
      },
    ],
  };

  return {
    fight: nextFight,
    executed: true,
    staminaSpent: staminaCost,
    healSelf: 0,
    dashToPos,
    hitLanded: isHit,
  };
}

/** Consume 1 speed-scaled dodge charge and grant invulnerability frames */
export function triggerOpenWorldDodge(
  fight: OpenWorldFightState,
  actor: CrewMemberData,
  actorPos: { x: number; y: number; z: number },
  feelPreset: CombatFeelPresetId = 'balanced',
): { fight: OpenWorldFightState; dodged: boolean; profile: DodgeProfile } {
  const profile = computeDodgeProfile(actor.stats.speed, feelPreset);
  if (fight.dodgeCharges <= 0) {
    return { fight, dodged: false, profile };
  }

  const nextCharges = fight.dodgeCharges - 1;
  const nextTimer = fight.dodgeCooldownTimer > 0 ? fight.dodgeCooldownTimer : profile.cooldownSeconds;

  return {
    dodged: true,
    profile,
    fight: {
      ...fight,
      dodgeCharges: nextCharges,
      maxDodgeCharges: profile.maxCharges,
      dodgeCooldownDuration: profile.cooldownSeconds,
      dodgeCooldownTimer: nextTimer,
      dodgeIframeTimer: profile.iframeSeconds,
      vfxPulses: [
        ...fight.vfxPulses.slice(-6),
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
 * Execute the synchronized [I] Team Combo:
 *  - Scales hit bonus (+1 per standing ally) and bonus damage (+1d6+2 per standing ally)
 *  - Converges participating standing allies around the target with golden DBZ pincer burst VFX
 *  - Still fires cleanly at base strength even if Captain Rowan is currently solo!
 */
export function resolveOpenWorldTeamCombo(params: {
  fight: OpenWorldFightState;
  actor: CrewMemberData;
  actorPos: { x: number; y: number; z: number };
  standingAllies: CrewMemberData[];
  targetEnemyId: string | null;
  comboPower: PowerData;
  rng?: RngFn;
}): {
  fight: OpenWorldFightState;
  executed: boolean;
  staminaSpent: number;
  healAllies: number;
  dashToPos?: { x: number; z: number };
  allyPincerPositions: Record<string, { x: number; z: number }>;
  hitLanded: boolean;
} {
  const rng = params.rng ?? Math.random;
  const { fight, actor, actorPos, standingAllies, comboPower } = params;
  const slotKey = 'team-combo';

  if ((fight.cooldowns[slotKey] ?? 0) > 0.02) {
    return {
      fight,
      executed: false,
      staminaSpent: 0,
      healAllies: 0,
      allyPincerPositions: {},
      hitLanded: false,
    };
  }

  const cdDuration = getAbilityCooldownDuration(comboPower);
  const staminaCost = comboPower.staminaCost;

  // Support/Rally Team Combo (e.g., Lyra's Horizon Shanty Rally heals + bolsters whole squad!)
  if (comboPower.healAmount && comboPower.damageDice === '0d0') {
    const squadBonus = standingAllies.length * 4;
    const totalHeal = comboPower.healAmount + squadBonus;
    const nextFight: OpenWorldFightState = {
      ...fight,
      cooldowns: { ...fight.cooldowns, [slotKey]: cdDuration },
      maxCooldowns: { ...fight.maxCooldowns, [slotKey]: cdDuration },
      bolsterBuffTimer: 8.0,
      diceFeed: [
        ...fight.diceFeed,
        {
          id: `ow-roll-${owSeq++}`,
          timestamp: Date.now(),
          actorName: `${actor.name} + ${standingAllies.length} Crew`,
          label: `TEAM COMBO · ${comboPower.name}`,
          total: totalHeal,
          isCrit: true,
          detail: `Restored +${totalHeal} HP to squad & +3 Bolster for 8s (${cdDuration}s CD)`,
        },
      ].slice(-14),
      vfxPulses: [
        ...fight.vfxPulses.slice(-5),
        {
          id: `vfx-${owSeq++}`,
          kind: 'combo',
          x: actorPos.x,
          y: actorPos.y + 1.2,
          z: actorPos.z,
          color: '#f4c96b',
          createdAt: Date.now(),
        },
      ],
    };
    return {
      fight: nextFight,
      executed: true,
      staminaSpent: staminaCost,
      healAllies: totalHeal,
      allyPincerPositions: {},
      hitLanded: true,
    };
  }

  const living = fight.enemies.filter((e) => e.hp > 0);
  if (living.length === 0) {
    return {
      fight,
      executed: false,
      staminaSpent: 0,
      healAllies: 0,
      allyPincerPositions: {},
      hitLanded: false,
    };
  }

  let target = living.find((e) => e.id === params.targetEnemyId);
  if (!target) {
    target = [...living].sort(
      (a, b) =>
        Math.hypot(a.x - actorPos.x, a.z - actorPos.z) -
        Math.hypot(b.x - actorPos.x, b.z - actorPos.z),
    )[0];
  }

  const dist = Math.hypot(target.x - actorPos.x, target.z - actorPos.z);
  if (dist > 20) {
    return {
      fight: {
        ...fight,
        diceFeed: [
          ...fight.diceFeed,
          {
            id: `ow-roll-${owSeq++}`,
            timestamp: Date.now(),
            actorName: actor.name,
            label: 'Team Combo Out of Range',
            total: Math.round(dist),
            detail: `${target.name} is ${dist.toFixed(1)}m away — close within 20m for Team Combo!`,
          },
        ].slice(-14),
      },
      executed: false,
      staminaSpent: 0,
      healAllies: 0,
      allyPincerPositions: {},
      hitLanded: false,
    };
  }

  // Pincer surge: dash player & standing allies into dramatic circle around target
  let dashToPos: { x: number; z: number } | undefined;
  if (dist > 3.2) {
    const ratio = (dist - 2.4) / dist;
    dashToPos = {
      x: actorPos.x + (target.x - actorPos.x) * ratio,
      z: actorPos.z + (target.z - actorPos.z) * ratio,
    };
  }

  const allyPincerPositions: Record<string, { x: number; z: number }> = {};
  const newVfx: OpenWorldVfxPulse[] = [
    {
      id: `vfx-${owSeq++}`,
      kind: 'combo',
      x: target.x,
      y: target.y + 1.2,
      z: target.z,
      color: '#f4c96b',
      createdAt: Date.now(),
    },
  ];

  standingAllies.forEach((ally, idx) => {
    const angle = ((idx + 1) / (standingAllies.length + 1)) * Math.PI * 2 + 0.6;
    const ax = target!.x + Math.sin(angle) * 2.6;
    const az = target!.z + Math.cos(angle) * 2.6;
    allyPincerPositions[ally.id] = { x: ax, z: az };
    newVfx.push({
      id: `vfx-${owSeq++}`,
      kind: 'energy',
      x: ax,
      y: target!.y + 1.0,
      z: az,
      color: '#3be3cf',
      createdAt: Date.now(),
    });
  });

  // Synchronized Team Combo D&D Roll (ally synergy adds +1 hit & bonus 1d6+2 per ally!)
  const allyCount = standingAllies.length;
  const highGroundBonus = actorPos.y - target.y >= 0.9 ? 2 : 0;
  const bolsterBonus = fight.bolsterBuffTimer > 0 ? 3 : 0;
  const attackMod =
    statToModifier(actor.stats[comboPower.scalingStat]) + 3 + allyCount + highGroundBonus + bolsterBonus;

  const d20 = rollD20(rng);
  const totalRoll = d20 + attackMod;
  const isCrit = d20 >= 19; // Team Combos expand crit range to 19-20!
  const targetAc = target.defense - (target.statuses.some((s) => s.id === 'stunned') ? 2 : 0);
  const isHit = isCrit || (d20 !== 1 && totalRoll >= targetAc);

  let dmg = 0;
  if (isHit) {
    const baseRolled = rollDiceExpression(comboPower.damageDice, rng).total;
    const allyBonusDmg =
      allyCount > 0 ? rollDiceExpression(`${allyCount}d6+${allyCount * 2}`, rng).total : 0;
    dmg = baseRolled + allyBonusDmg + highGroundBonus;
    if (isCrit) dmg = Math.round(dmg * 1.5);
  }

  // Team Combo splashes 45% shockwave damage to other enemies within 4.5m!
  const nextEnemies = fight.enemies.map((e) => {
    if (e.hp <= 0) return e;
    if (e.id === target!.id) {
      const nextStatuses = [...e.statuses];
      if (isHit && comboPower.statusEffect) {
        const filtered = nextStatuses.filter((s) => s.id !== comboPower.statusEffect);
        filtered.push({ id: comboPower.statusEffect, timeLeft: 5.0 });
        return { ...e, hp: Math.max(0, e.hp - dmg), hitFlashTimer: 0.3, statuses: filtered };
      }
      return { ...e, hp: isHit ? Math.max(0, e.hp - dmg) : e.hp, hitFlashTimer: isHit ? 0.3 : e.hitFlashTimer };
    }
    if (isHit && Math.hypot(e.x - target!.x, e.z - target!.z) <= 4.8) {
      const splash = Math.max(3, Math.round(dmg * 0.45));
      return { ...e, hp: Math.max(0, e.hp - splash), hitFlashTimer: 0.24 };
    }
    return e;
  });

  const squadLabel = allyCount > 0 ? `${actor.name} + ${allyCount} Crew` : actor.name;
  const nextFight: OpenWorldFightState = {
    ...fight,
    enemies: nextEnemies,
    cooldowns: { ...fight.cooldowns, [slotKey]: cdDuration },
    maxCooldowns: { ...fight.maxCooldowns, [slotKey]: cdDuration },
    diceFeed: [
      ...fight.diceFeed,
      {
        id: `ow-roll-${owSeq++}`,
        timestamp: Date.now(),
        actorName: squadLabel,
        label: `TEAM COMBO · ${comboPower.name}`,
        d20,
        modifier: attackMod,
        total: totalRoll,
        targetAc,
        isCrit,
        isMiss: !isHit,
        damage: dmg,
        detail: isHit
          ? `d20(${d20})+${attackMod}=${totalRoll} vs AC ${targetAc} → ${dmg} DMG (${allyCount + 1}x Squad${isCrit ? ', CRIT!' : ''})`
          : `d20(${d20})+${attackMod}=${totalRoll} vs AC ${targetAc} → MISSED`,
      },
    ].slice(-14),
    vfxPulses: [...fight.vfxPulses.slice(-4), ...newVfx],
  };

  return {
    fight: nextFight,
    executed: true,
    staminaSpent: staminaCost,
    healAllies: 0,
    dashToPos,
    allyPincerPositions,
    hitLanded: isHit,
  };
}

/**
 * Autonomous AI Crew Companion combat action (real d20 hit roll + dice damage or support heal).
 */
export function resolveOpenWorldAllyAction(params: {
  fight: OpenWorldFightState;
  ally: CrewMemberData;
  allyPos: { x: number; y: number; z: number };
  squad: CrewMemberData[];
  weaponsDb: WeaponData[];
  powersDb: PowerData[];
  preferredTargetId: string | null;
  rng?: RngFn;
}): {
  fight: OpenWorldFightState;
  healedCrewId?: string;
  healAmount?: number;
  acted: boolean;
} {
  const rng = params.rng ?? Math.random;
  const { fight, ally, allyPos, squad, weaponsDb, powersDb } = params;
  if (ally.stats.hp <= 0) return { fight, acted: false };

  // Support roles (doctor/cook/musician) heal wounded teammates automatically
  const healPower = ally.skills
    .map((pid) => powersDb.find((p) => p.id === pid))
    .find((p) => p && (p.healAmount ?? 0) > 0);
  if (healPower) {
    const injured = squad
      .filter((m) => m.recruited && m.stats.hp > 0 && m.stats.hp < m.stats.maxHp * 0.72)
      .sort((a, b) => a.stats.hp / a.stats.maxHp - b.stats.hp / b.stats.maxHp)[0];
    if (injured) {
      const healAmt = Math.max(8, Math.round((healPower.healAmount ?? 12) * 0.75));
      return {
        acted: true,
        healedCrewId: injured.id,
        healAmount: healAmt,
        fight: {
          ...fight,
          diceFeed: [
            ...fight.diceFeed,
            {
              id: `ow-roll-${owSeq++}`,
              timestamp: Date.now(),
              actorName: `${ally.name} (Ally)`,
              label: healPower.name,
              total: healAmt,
              detail: `Healed ${injured.name} for +${healAmt} HP!`,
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
              color: '#4fd1c5',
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

  const weapon = weaponsDb.find((w) => w.id === ally.weaponId) ?? weaponsDb[0];
  const dmgPower = ally.skills
    .map((pid) => powersDb.find((p) => p.id === pid))
    .find((p) => p && p.category !== 'crew-combo' && p.damageDice !== '0d0');

  // 35% chance to use signature skill, otherwise weapon strike
  const useSkill = Boolean(dmgPower && rng() < 0.35);
  const scalingStatVal = useSkill && dmgPower
    ? ally.stats[dmgPower.scalingStat]
    : weapon.kind === 'ranged'
      ? ally.stats.speed
      : ally.stats.strength;

  const mod = statToModifier(scalingStatVal) + (weapon.attackBonus ?? 2);
  const d20 = rollD20(rng);
  const total = d20 + mod;
  const isCrit = d20 === 20;
  const targetAc = target.defense;
  const isHit = isCrit || (d20 !== 1 && total >= targetAc);

  let dmg = 0;
  if (isHit) {
    const expr = useSkill && dmgPower ? dmgPower.damageDice : weapon.damageDice;
    dmg = rollDiceExpression(expr, rng).total + (weapon.fusedBonusDamage ?? 0);
    if (isCrit) dmg = Math.round(dmg * 1.5);
  }

  const nextEnemies = fight.enemies.map((e) =>
    e.id === target.id && isHit
      ? { ...e, hp: Math.max(0, e.hp - dmg), hitFlashTimer: 0.2 }
      : e,
  );

  return {
    acted: true,
    fight: {
      ...fight,
      enemies: nextEnemies,
      diceFeed: [
        ...fight.diceFeed,
        {
          id: `ow-roll-${owSeq++}`,
          timestamp: Date.now(),
          actorName: `${ally.name} (Ally)`,
          label: useSkill && dmgPower ? dmgPower.name : weapon.name,
          d20,
          modifier: mod,
          total,
          targetAc,
          isCrit,
          isMiss: !isHit,
          damage: dmg,
          detail: isHit
            ? `d20(${d20})+${mod}=${total} vs AC ${targetAc} → ${dmg} DMG${isCrit ? ' [CRIT!]' : ''}`
            : `d20(${d20})+${mod}=${total} vs AC ${targetAc} → MISSED`,
        },
      ].slice(-14),
      vfxPulses: [
        ...fight.vfxPulses.slice(-5),
        {
          id: `vfx-${owSeq++}`,
          kind: useSkill ? 'energy' : 'slash',
          x: target.x,
          y: target.y + 1.0,
          z: target.z,
          color: '#3be3cf',
          createdAt: Date.now(),
        },
      ],
    },
  };
}

/** Resolve an enemy's real-time attack roll against either the active player or an AI companion */
export function resolveOpenWorldEnemyAttack(params: {
  fight: OpenWorldFightState;
  enemy: OpenWorldEnemy;
  player: CrewMemberData;
  isActivePlayerTarget?: boolean;
  rng?: RngFn;
}): { fight: OpenWorldFightState; damageToPlayer: number; perfectDodged: boolean } {
  const rng = params.rng ?? Math.random;
  const { fight, enemy, player } = params;
  const isPlayerTarget = params.isActivePlayerTarget !== false;

  // Invulnerability window during active player's Dodge!
  if (isPlayerTarget && fight.dodgeIframeTimer > 0) {
    return {
      damageToPlayer: 0,
      perfectDodged: true,
      fight: {
        ...fight,
        diceFeed: [
          ...fight.diceFeed,
          {
            id: `ow-roll-${owSeq++}`,
            timestamp: Date.now(),
            actorName: player.name,
            label: 'PERFECT DODGE',
            total: 0,
            isMiss: true,
            detail: `Evaded ${enemy.name}'s strike with high-speed dodge!`,
          },
        ].slice(-14),
      },
    };
  }

  const d20 = rollD20(rng);
  const mod = statToModifier(enemy.strength) + 1;
  const targetAc = player.stats.defense + (isPlayerTarget && fight.guardBuffTimer > 0 ? 3 : 0);
  const total = d20 + mod;
  const isCrit = d20 === 20;
  const isHit = isCrit || (d20 !== 1 && total >= targetAc);

  let dmg = 0;
  if (isHit) {
    dmg = rollDiceExpression(enemy.attackDice, rng).total;
    if (isCrit) dmg = Math.round(dmg * 1.4);
  }

  return {
    damageToPlayer: dmg,
    perfectDodged: false,
    fight: {
      ...fight,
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
            ? `d20(${d20})+${mod}=${total} vs AC ${targetAc} → ${dmg} DMG to ${player.name}`
            : `d20(${d20})+${mod}=${total} vs AC ${targetAc} → MISSED ${player.name}`,
        },
      ].slice(-14),
    },
  };
}

/** Tick cooldowns, dodge charge recharge, buff timers, and ongoing enemy DoTs */
export function tickOpenWorldTimers(fight: OpenWorldFightState, dt: number): OpenWorldFightState {
  const nextCooldowns: Record<string, number> = {};
  for (const [k, v] of Object.entries(fight.cooldowns)) {
    const rem = Math.max(0, v - dt);
    if (rem > 0) nextCooldowns[k] = rem;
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

  const now = Date.now();
  const nextEnemies = fight.enemies.map((e) => {
    if (e.hp <= 0) return e;
    let hp = e.hp;
    const nextStatuses = e.statuses
      .map((st) => {
        if (st.id === 'burning') hp = Math.max(0, hp - 1.8 * dt);
        if (st.id === 'bleeding') hp = Math.max(0, hp - 1.3 * dt);
        return { ...st, timeLeft: st.timeLeft - dt };
      })
      .filter((st) => st.timeLeft > 0);
    return {
      ...e,
      hp: Math.floor(hp) === Math.floor(e.hp) ? hp : Math.ceil(hp),
      hitFlashTimer: Math.max(0, e.hitFlashTimer - dt),
      statuses: nextStatuses,
    };
  });

  return {
    ...fight,
    enemies: nextEnemies,
    cooldowns: nextCooldowns,
    dodgeCharges,
    dodgeCooldownTimer: Math.max(0, dodgeCooldownTimer),
    dodgeIframeTimer: Math.max(0, fight.dodgeIframeTimer - dt),
    guardBuffTimer: Math.max(0, fight.guardBuffTimer - dt),
    bolsterBuffTimer: Math.max(0, fight.bolsterBuffTimer - dt),
    vfxPulses: fight.vfxPulses.filter((p) => now - p.createdAt < 450),
  };
}
