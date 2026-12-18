import {
  ClassKitData,
  CrewMemberData,
  EncounterData,
  EnemyData,
  StatusEffectId,
  WeaponData,
  resolveFightingStyle,
} from '../data/schema';
import {
  CombatCoverPoint,
  CombatState,
  CombatZone,
  Combatant,
  RngFn,
  isPositionInCover,
  rollD20,
  statToModifier,
} from './combatEngine';
import {
  DETONATION_LOCKOUT_SECONDS,
  OpenWorldCombatZone,
  OpenWorldEnemy,
  OpenWorldFightState,
  cancelOpenWorldCharge,
  clampClassResource,
  computeDodgeProfile,
  createInitialClassResource,
  getClassKitByStyle,
} from './openWorldCombat';
import { CombatFeelPresetId } from './variations';
import { BossEncounterRuntime, computeBossDodgeProfile } from './bossEncounter';

export const MODE_HANDOFF_SECONDS_PER_TURN = 4.0;

export function secondsToTurns(seconds: number): number {
  if (seconds <= 0) return 0;
  return Math.max(1, Math.ceil(seconds / MODE_HANDOFF_SECONDS_PER_TURN));
}

export function turnsToSeconds(turns: number): number {
  if (turns <= 0) return 0;
  return Number((turns * MODE_HANDOFF_SECONDS_PER_TURN).toFixed(2));
}

/**
 * Bidirectional Handoff: Open-World Real-Time Fight -> Turn-Based Tactical CombatState.
 * Cancels any active OW charge (50% resource refund rounded down + 1.5s short cooldown)
 * BEFORE converting, then preserves HP, stamina, XYZ positions, role/fightingStyle,
 * class resources, statuses (1 turn = 4s), cooldowns, Riposte armed, marks, taunt, and zones.
 */
export function convertOpenWorldFightToTurnBased(params: {
  fight: OpenWorldFightState;
  encounter: EncounterData;
  party: CrewMemberData[];
  activeCrewId: string;
  playerPos: { x: number; y: number; z: number };
  companionPositions?: Record<string, { x: number; y: number; z: number }>;
  weaponsDb: WeaponData[];
  classKitsDb?: ClassKitData[];
  coverPoints: CombatCoverPoint[];
  partyStrengthBonus?: number;
  isPvp?: boolean;
  pvpOpponentControl?: 'ai' | 'local-2p';
  rng?: RngFn;
}): {
  combat: CombatState;
  cancelledCharge: boolean;
  refundedResource: number;
} {
  const rng = params.rng ?? Math.random;
  const partyStrBonus = params.partyStrengthBonus ?? 0;

  // Cancel any in-progress OW charge before converting so partial refunds & short CD carry over
  const cancelRes = cancelOpenWorldCharge(params.fight, 'mode switch', params.classKitsDb);
  const fight = cancelRes.fight;

  // Convert active zones and spawn barricade cover points
  const activeZones: CombatZone[] = [];
  const nextCoverPoints: CombatCoverPoint[] = [...params.coverPoints];
  for (const z of fight.activeZones) {
    const turnsLeft = secondsToTurns(z.timeLeft);
    if (turnsLeft <= 0) continue;
    activeZones.push({
      id: z.id,
      kind: z.kind,
      x: z.x,
      y: z.y,
      z: z.z,
      radius: z.radius,
      turnsLeft,
      ownerId: `party-${z.ownerCrewId}`,
      label: z.label,
    });
    if (z.kind === 'barricade') {
      nextCoverPoints.push({
        x: z.x,
        y: z.y,
        z: z.z,
        radius: Math.max(2.0, z.radius),
        label: 'Drydock Barricade',
      });
    }
  }

  // Convert per-power cooldowns (excluding basic 'weapon-attack' / 'team-combo' wrapper keys)
  const activePowerCooldowns: Record<string, number> = {};
  for (const [key, sec] of Object.entries(fight.cooldowns)) {
    if (sec <= 0 || key === 'weapon-attack' || key === 'team-combo') continue;
    activePowerCooldowns[key] = secondsToTurns(sec);
  }

  const combatants: Combatant[] = [];

  // Map party combatants
  params.party.forEach((member, idx) => {
    const styleId = resolveFightingStyle(member);
    const kit = getClassKitByStyle(styleId, params.classKitsDb);
    const weapon = params.weaponsDb.find((w) => w.id === member.weaponId);
    const isActive = member.id === params.activeCrewId;

    const pos = isActive
      ? { ...params.playerPos }
      : params.companionPositions?.[member.id]
        ? { ...params.companionPositions[member.id] }
        : {
            x: params.playerPos.x + (idx - 1) * 2.2,
            y: params.playerPos.y,
            z: params.playerPos.z + 1.8,
          };

    const existingRes = fight.classResources[member.id];
    const classResource =
      existingRes && existingRes.id === kit.resource.id
        ? clampClassResource(existingRes, kit)
        : createInitialClassResource(kit);

    // Merge per-crew statuses + active global buff timers
    const statusMap = new Map<StatusEffectId, number>();
    for (const st of fight.playerStatuses[member.id] ?? []) {
      const t = secondsToTurns(st.timeLeft);
      if (t > 0) statusMap.set(st.id, Math.max(statusMap.get(st.id) ?? 0, t));
    }
    if (isActive) {
      if (fight.guardBuffTimer > 0) {
        statusMap.set('guarded', Math.max(statusMap.get('guarded') ?? 0, secondsToTurns(fight.guardBuffTimer)));
      }
      if (fight.bolsterBuffTimer > 0) {
        statusMap.set('bolstered', Math.max(statusMap.get('bolstered') ?? 0, secondsToTurns(fight.bolsterBuffTimer)));
      }
      if (fight.bracedBuffTimer > 0) {
        statusMap.set('braced', Math.max(statusMap.get('braced') ?? 0, secondsToTurns(fight.bracedBuffTimer)));
      }
    }

    const statuses = Array.from(statusMap.entries()).map(([id, turnsLeft]) => ({ id, turnsLeft }));
    const initTotal = rollD20(rng) + statToModifier(member.stats.speed);
    const kitPowerIds = [kit.basicPowerId, ...kit.signaturePowerIds, kit.burstPowerId];
    const powerCooldowns: Record<string, number> = {};
    for (const pid of kitPowerIds) {
      if (activePowerCooldowns[pid]) {
        powerCooldowns[pid] = activePowerCooldowns[pid];
      }
    }

    const markedEnemyOwId = fight.markedBy[member.id] ?? null;

    combatants.push({
      id: `party-${member.id}`,
      sourceId: member.id,
      name: member.name,
      team: 'party',
      role: member.role,
      fightingStyle: styleId,
      classKitId: kit.id,
      classResource,
      powerCooldowns,
      riposteArmed: Boolean(fight.riposteArmed[member.id]),
      markedTargetId: markedEnemyOwId,
      hp: Math.max(0, member.stats.hp),
      maxHp: member.stats.maxHp,
      stamina: member.stats.stamina,
      maxStamina: member.stats.maxStamina,
      strength: member.stats.strength + partyStrBonus,
      speed: member.stats.speed,
      defense: member.stats.defense,
      willpower: member.stats.willpower,
      powerMastery: member.stats.powerMastery,
      initiative: initTotal,
      position: pos,
      movementLeft: Math.max(6, Math.round(member.stats.speed * 0.65)),
      maxMovement: Math.max(6, Math.round(member.stats.speed * 0.65)),
      actionAvailable: true,
      bonusAvailable: true,
      reactionAvailable: true,
      weaponId: member.weaponId,
      attackDice: weapon?.damageDice ?? '1d8+2',
      attackRange: weapon?.range ?? 3.2,
      skills: kitPowerIds,
      statuses,
      coatColor: member.appearance.coatColor,
      accentColor: member.appearance.accentColor,
      inCover: isPositionInCover(pos, nextCoverPoints),
      activeBuffs: (fight.fighterBuffs?.[member.id] ?? []).map((b) => ({
        ...b,
        turnsLeft: Math.max(1, secondsToTurns(b.timeLeft)),
      })),
    });
  });

  // Map enemies preserving exact HP, XYZ, statuses, and IDs (preserving ow id so marks/lockouts match!)
  const detonatedThisRound: Record<string, boolean> = {};
  for (const enemy of fight.enemies) {
    const initTotal = rollD20(rng) + statToModifier(enemy.speed);
    const statuses = enemy.statuses
      .map((s) => ({ id: s.id, turnsLeft: secondsToTurns(s.timeLeft) }))
      .filter((s) => s.turnsLeft > 0);
    if ((fight.detonationLockouts[enemy.id] ?? 0) > 0) {
      detonatedThisRound[enemy.id] = true;
    }

    const enemyKit = enemy.fightingStyle
      ? getClassKitByStyle(enemy.fightingStyle, params.classKitsDb)
      : null;
    const enemyKitPowers = enemyKit
      ? [enemyKit.basicPowerId, ...enemyKit.signaturePowerIds, enemyKit.burstPowerId]
      : [];

    combatants.push({
      id: enemy.id,
      sourceId: enemy.sourceId,
      name: enemy.name,
      team: 'enemy',
      role: enemy.role,
      archetype: enemy.archetype,
      fightingStyle: enemy.fightingStyle,
      classKitId: enemyKit?.id,
      classResource: enemyKit ? createInitialClassResource(enemyKit) : undefined,
      powerCooldowns: {},
      riposteArmed: false,
      markedTargetId: null,
      hp: Math.max(0, enemy.hp),
      maxHp: enemy.maxHp,
      stamina: 50,
      maxStamina: 50,
      strength: enemy.strength,
      speed: enemy.speed,
      defense: enemy.defense,
      willpower: 12,
      powerMastery: 12,
      initiative: initTotal,
      position: { x: enemy.x, y: enemy.y, z: enemy.z },
      movementLeft: Math.max(5, Math.round(enemy.speed * 0.6)),
      maxMovement: Math.max(5, Math.round(enemy.speed * 0.6)),
      actionAvailable: true,
      bonusAvailable: true,
      reactionAvailable: true,
      weaponId: enemy.weaponId,
      attackDice: enemy.attackDice,
      attackRange: enemy.attackRange,
      skills: enemyKitPowers,
      statuses,
      coatColor: enemy.coatColor,
      accentColor: enemy.accentColor,
      inCover: isPositionInCover({ x: enemy.x, z: enemy.z }, nextCoverPoints),
      xpReward: enemy.xpReward,
      goldDrop: enemy.goldDrop,
      bountyIncrease: enemy.bountyIncrease,
      lootTable: enemy.lootTable,
      activeBuffs: (enemy.activeBuffs ?? []).map((b) => ({
        ...b,
        turnsLeft: Math.max(1, secondsToTurns(b.timeLeft)),
      })),
      ...(enemy.isBoss !== undefined ? { isBoss: enemy.isBoss } : {}),
      ...(enemy.bossArchetype !== undefined ? { bossArchetype: enemy.bossArchetype } : {}),
      ...(enemy.bossPhase !== undefined ? { bossPhase: enemy.bossPhase } : {}),
      ...(enemy.bossAuraColor !== undefined ? { bossAuraColor: enemy.bossAuraColor } : {}),
      ...(enemy.telegraphStyle !== undefined ? { telegraphStyle: enemy.telegraphStyle } : {}),
    });
  }

  // Sort initiative, then focus turnIndex on the active crew member if alive
  combatants.sort((a, b) => {
    if (b.initiative !== a.initiative) return b.initiative - a.initiative;
    return a.team === 'party' ? -1 : 1;
  });

  let turnIndex = combatants.findIndex(
    (c) => c.team === 'party' && c.sourceId === params.activeCrewId && c.hp > 0,
  );
  if (turnIndex < 0) {
    turnIndex = combatants.findIndex((c) => c.team === 'party' && c.hp > 0);
  }
  if (turnIndex < 0) turnIndex = 0;

  const bossEncounterForTb: BossEncounterRuntime | null = fight.bossEncounter
    ? {
        ...fight.bossEncounter,
        arena: {
          ...fight.bossEncounter.arena,
          center: { ...fight.bossEncounter.arena.center },
          playerOutsideSoftTether: false,
        },
        activeTelegraph: null,
        handoffTelegraphCooldown: 2.0,
        breakWindowRemaining:
          fight.bossEncounter.breakWindowRemaining > 0
            ? turnsToSeconds(secondsToTurns(fight.bossEncounter.breakWindowRemaining))
            : 0,
        defenseShredRemaining:
          fight.bossEncounter.defenseShredRemaining > 0
            ? turnsToSeconds(secondsToTurns(fight.bossEncounter.defenseShredRemaining))
            : 0,
        ultimateCutsceneActive: false,
        ultimateCutsceneRemaining: undefined,
        ultimateCutsceneDuration: undefined,
        ultimateCutsceneStyleId: undefined,
        ultimateCutsceneActorId: undefined,
        ultimateCutsceneImpactApplied: false,
        preUltCamera: undefined,
        preUltSnapshot: undefined,
      }
    : null;

  const bossCombatantAlive = bossEncounterForTb
    ? combatants.find((c) => c.team === 'enemy' && c.isBoss && c.hp > 0)
    : undefined;
  const firstAliveEnemy = bossCombatantAlive ?? combatants.find((c) => c.team === 'enemy' && c.hp > 0);
  const livingEnemies = combatants.filter((c) => c.team === 'enemy' && c.hp > 0);
  const livingParty = combatants.filter((c) => c.team === 'party' && c.hp > 0);

  const combat: CombatState = {
    encounterId: fight.encounterId,
    encounterName: fight.encounterName,
    islandId: fight.islandId,
    arenaKind: 'island',
    arenaCenter: bossEncounterForTb ? { ...bossEncounterForTb.arena.center } : { ...params.playerPos },
    round: 1,
    turnIndex,
    combatants,
    coverPoints: nextCoverPoints,
    selectedTargetId: firstAliveEnemy?.id ?? null,
    selectedPowerId: null,
    pendingAction: null,
    aoeHoverPoint: null,
    moveMode: false,
    diceFeed: [
      ...fight.diceFeed.slice(-10),
      {
        id: `handoff-tb-${Date.now()}`,
        timestamp: Date.now(),
        actorName: 'Tactical Mode',
        label: 'Mode Handoff',
        total: livingEnemies.length,
        detail: `Switched to Turn-Based mid-fight — HP, positions, resources & statuses preserved.`,
      },
    ].slice(-16),
    detonatedThisRound,
    activeZones,
    tauntActorId:
      fight.tauntCrewId && fight.tauntTimer > 0 ? `party-${fight.tauntCrewId}` : null,
    tauntTurnsLeft: fight.tauntTimer > 0 ? secondsToTurns(fight.tauntTimer) : 0,
    isPvp: params.isPvp,
    pvpOpponentControl: params.pvpOpponentControl,
    bloodSplatters: [],
    hitPopups: [...(fight.hitPopups ?? [])],
    powerUps: [...(fight.powerUps ?? [])],
    powerUpSpawnRound: 2,
    bossEncounter: bossEncounterForTb,
    outcome:
      livingEnemies.length === 0 ? 'victory' : livingParty.length === 0 ? 'defeat' : 'ongoing',
  };

  return {
    combat,
    cancelledCharge: cancelRes.cancelled,
    refundedResource: cancelRes.refundedResource,
  };
}

/**
 * Bidirectional Handoff: Turn-Based Tactical CombatState -> Open-World Real-Time Fight.
 * Preserves HP, stamina, XYZ positions (active fighter + companions + enemies),
 * role/fightingStyle, class resources, statuses (1 turn = 4s), cooldowns, Riposte armed,
 * marks, taunt, detonation lockouts, and active storm/barricade zones.
 */
export function convertTurnBasedToOpenWorldFight(params: {
  combat: CombatState;
  party: CrewMemberData[];
  activeCrewId: string;
  enemiesDb: EnemyData[];
  classKitsDb?: ClassKitData[];
  feelPreset?: CombatFeelPresetId;
}): {
  fight: OpenWorldFightState;
  updatedPartyVitals: Record<string, { hp: number; stamina: number }>;
  playerPos: { x: number; y: number; z: number };
  companionPositions: Record<string, { x: number; y: number; z: number }>;
  nextActiveCrewId: string;
} {
  const feelPreset = params.feelPreset ?? 'balanced';
  const partyCombatants = params.combat.combatants.filter((c) => c.team === 'party');
  const enemyCombatants = params.combat.combatants.filter((c) => c.team === 'enemy');

  // Prefer currently acting TB party combatant if alive, else activeCrewId, else first living party member
  const currentTbActor = params.combat.combatants[params.combat.turnIndex];
  const preferredCrewId =
    currentTbActor && currentTbActor.team === 'party' && currentTbActor.hp > 0
      ? currentTbActor.sourceId
      : partyCombatants.find((c) => c.sourceId === params.activeCrewId && c.hp > 0)?.sourceId ??
        partyCombatants.find((c) => c.hp > 0)?.sourceId ??
        params.activeCrewId;

  const activeFighter =
    params.party.find((m) => m.id === preferredCrewId) ?? params.party[0];
  const activePartyCombatant =
    partyCombatants.find((c) => c.sourceId === preferredCrewId) ?? partyCombatants[0];

  const playerPos = activePartyCombatant
    ? { ...activePartyCombatant.position }
    : { ...params.combat.arenaCenter };

  const updatedPartyVitals: Record<string, { hp: number; stamina: number }> = {};
  const companionPositions: Record<string, { x: number; y: number; z: number }> = {};
  const classResources: OpenWorldFightState['classResources'] = {};
  const playerStatuses: OpenWorldFightState['playerStatuses'] = {};
  const riposteArmed: Record<string, boolean> = {};
  const markedBy: Record<string, string> = {};
  const cooldowns: Record<string, number> = {};
  const maxCooldowns: Record<string, number> = {};

  let guardBuffTimer = 0;
  let bolsterBuffTimer = 0;
  let bracedBuffTimer = 0;

  for (const pc of partyCombatants) {
    const member = params.party.find((m) => m.id === pc.sourceId);
    const styleId = pc.fightingStyle ?? (member ? resolveFightingStyle(member) : 'gale-oathblade');
    const kit = getClassKitByStyle(styleId, params.classKitsDb);

    updatedPartyVitals[pc.sourceId] = {
      hp: Math.max(0, Math.min(pc.maxHp, pc.hp)),
      stamina: Math.max(0, Math.min(pc.maxStamina, pc.stamina)),
    };

    if (pc.sourceId !== preferredCrewId) {
      companionPositions[pc.sourceId] = { ...pc.position };
    }

    classResources[pc.sourceId] = pc.classResource
      ? clampClassResource(pc.classResource, kit)
      : createInitialClassResource(kit);

    const statusList = pc.statuses
      .map((s) => ({ id: s.id, timeLeft: turnsToSeconds(s.turnsLeft) }))
      .filter((s) => s.timeLeft > 0);
    if (statusList.length > 0) {
      playerStatuses[pc.sourceId] = statusList;
    }

    if (pc.sourceId === preferredCrewId) {
      for (const s of statusList) {
        if (s.id === 'guarded') guardBuffTimer = Math.max(guardBuffTimer, s.timeLeft);
        if (s.id === 'bolstered') bolsterBuffTimer = Math.max(bolsterBuffTimer, s.timeLeft);
        if (s.id === 'braced') bracedBuffTimer = Math.max(bracedBuffTimer, s.timeLeft);
      }
    }

    if (pc.riposteArmed) {
      riposteArmed[pc.sourceId] = true;
    }
    if (pc.markedTargetId) {
      markedBy[pc.sourceId] = pc.markedTargetId;
    }

    for (const [pid, turns] of Object.entries(pc.powerCooldowns ?? {})) {
      if (turns > 0) {
        const sec = turnsToSeconds(turns);
        cooldowns[pid] = Math.max(cooldowns[pid] ?? 0, sec);
        maxCooldowns[pid] = Math.max(maxCooldowns[pid] ?? 0, sec);
      }
    }
  }

  const enemies: OpenWorldEnemy[] = enemyCombatants.map((ec) => {
    const template = params.enemiesDb.find((e) => e.id === ec.sourceId);
    const dx = playerPos.x - ec.position.x;
    const dz = playerPos.z - ec.position.z;
    return {
      id: ec.id,
      sourceId: ec.sourceId,
      name: ec.name,
      archetype: ec.archetype ?? template?.archetype ?? 'rusher',
      hp: Math.max(0, ec.hp),
      maxHp: ec.maxHp,
      defense: ec.defense,
      strength: ec.strength,
      speed: ec.speed,
      attackDice: ec.attackDice,
      attackRange: ec.attackRange,
      x: ec.position.x,
      y: ec.position.y,
      z: ec.position.z,
      yaw: Math.atan2(dx, dz),
      attackCooldown: 1.4,
      telegraphTimer: 0,
      hitFlashTimer: 0,
      statuses: ec.statuses
        .map((s) => ({ id: s.id, timeLeft: turnsToSeconds(s.turnsLeft) }))
        .filter((s) => s.timeLeft > 0),
      coatColor: ec.coatColor,
      accentColor: ec.accentColor,
      xpReward: ec.xpReward ?? template?.xpReward ?? 45,
      goldDrop: ec.goldDrop ?? template?.goldDrop ?? 40,
      bountyIncrease: ec.bountyIncrease ?? template?.bountyIncrease ?? 150000,
      lootTable: ec.lootTable ?? template?.lootTable ?? [],
      fightingStyle: ec.fightingStyle,
      role: ec.role as CrewMemberData['role'] | undefined,
      weaponId: ec.weaponId,
      activeBuffs: (ec.activeBuffs ?? []).map((b) => ({
        ...b,
        timeLeft: turnsToSeconds(b.turnsLeft),
      })),
      ...(ec.isBoss !== undefined ? { isBoss: ec.isBoss } : {}),
      ...(ec.bossArchetype !== undefined ? { bossArchetype: ec.bossArchetype } : {}),
      ...(ec.bossPhase !== undefined ? { bossPhase: ec.bossPhase } : {}),
      ...(ec.bossAuraColor !== undefined ? { bossAuraColor: ec.bossAuraColor } : {}),
      ...(ec.telegraphStyle !== undefined ? { telegraphStyle: ec.telegraphStyle } : {}),
    };
  });

  const activeZones: OpenWorldCombatZone[] = (params.combat.activeZones ?? [])
    .filter((z) => z.turnsLeft > 0)
    .map((z) => ({
      id: z.id,
      kind: z.kind,
      ownerCrewId: z.ownerId.replace(/^party-/, ''),
      x: z.x,
      y: z.y,
      z: z.z,
      radius: z.radius,
      timeLeft: turnsToSeconds(z.turnsLeft),
      tickAccum: 0,
      color: z.kind === 'storm' ? '#38bdf8' : '#d97706',
      label: z.label,
    }));

  const detonationLockouts: Record<string, number> = {};
  for (const [eid, used] of Object.entries(params.combat.detonatedThisRound ?? {})) {
    if (used) detonationLockouts[eid] = DETONATION_LOCKOUT_SECONDS;
  }

  const bossEncounterForOw: BossEncounterRuntime | null = params.combat.bossEncounter
    ? {
        ...params.combat.bossEncounter,
        arena: {
          ...params.combat.bossEncounter.arena,
          center: { ...params.combat.bossEncounter.arena.center },
          playerOutsideSoftTether: false,
        },
        activeTelegraph: null,
        handoffTelegraphCooldown: 1.5,
        idleForcedRemaining: Math.max(params.combat.bossEncounter.idleForcedRemaining, 1.5),
        ultimateCutsceneActive: false,
        ultimateCutsceneRemaining: undefined,
        ultimateCutsceneDuration: undefined,
        ultimateCutsceneStyleId: undefined,
        ultimateCutsceneActorId: undefined,
        ultimateCutsceneImpactApplied: false,
        preUltCamera: undefined,
        preUltSnapshot: undefined,
      }
    : null;

  const baseDodgeProfile = computeDodgeProfile(activeFighter.stats.speed, feelPreset);
  const dodgeProfile = bossEncounterForOw
    ? computeBossDodgeProfile(baseDodgeProfile)
    : baseDodgeProfile;

  const tauntCrewId =
    params.combat.tauntActorId && (params.combat.tauntTurnsLeft ?? 0) > 0
      ? params.combat.tauntActorId.replace(/^party-/, '')
      : null;

  const fight: OpenWorldFightState = {
    encounterId: params.combat.encounterId,
    encounterName: params.combat.encounterName,
    islandId: params.combat.islandId,
    enemies,
    cooldowns,
    maxCooldowns,
    dodgeCharges: dodgeProfile.maxCharges,
    maxDodgeCharges: dodgeProfile.maxCharges,
    dodgeCooldownTimer: 0,
    dodgeCooldownDuration: dodgeProfile.cooldownSeconds,
    dodgeIframeTimer: 0,
    guardBuffTimer,
    bolsterBuffTimer,
    bracedBuffTimer,
    classResources,
    playerStatuses,
    riposteArmed,
    detonationLockouts,
    playerPrimerWindows: {},
    activeCharge: null,
    activeZones,
    tauntCrewId,
    tauntTimer: turnsToSeconds(params.combat.tauntTurnsLeft ?? 0),
    markedBy,
    elapsedFightTime: 0,
    lastSkillTimestamp: {},
    aimFeedbackCue: null,
    aimFeedbackTimer: 0,
    diceFeed: [
      ...params.combat.diceFeed.slice(-10),
      {
        id: `handoff-ow-${Date.now()}`,
        timestamp: Date.now(),
        actorName: 'Real-Time Mode',
        label: 'Mode Handoff',
        total: enemies.filter((e) => e.hp > 0).length,
        detail: `Switched to Open-World mid-fight — HP, positions, resources & statuses preserved.`,
      },
    ].slice(-14),
    vfxPulses: [],
    victoryRewardClaimed: params.combat.outcome === 'victory',
    isPvpArena: params.combat.isPvp,
    arenaCenter: { ...params.combat.arenaCenter },
    bloodSplatters: [],
    hitPopups: [...(params.combat.hitPopups ?? [])],
    powerUps: [...(params.combat.powerUps ?? [])],
    powerUpSpawnTimer: 8.5,
    bossEncounter: bossEncounterForOw,
    fighterBuffs: Object.fromEntries(
      partyCombatants
        .filter((pc) => (pc.activeBuffs?.length ?? 0) > 0)
        .map((pc) => [
          pc.sourceId,
          (pc.activeBuffs ?? []).map((b) => ({ ...b, timeLeft: turnsToSeconds(b.turnsLeft) })),
        ]),
    ),
  };

  return {
    fight,
    updatedPartyVitals,
    playerPos,
    companionPositions,
    nextActiveCrewId: preferredCrewId,
  };
}
