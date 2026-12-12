/**
 * Simple open-world companion AI keyed off fighting-style combo tags
 * (Enablers/Amplifiers buff/support, Detonators chase primed/marked, Primers open on elites).
 */

import {
  resolveFightingStyle,
  getKit,
  distanceXZ,
  hasStatus,
  useSkill,
  isOnHighGround,
} from './combatLogic.js';

function pickNearest(from, list) {
  let best = null;
  let bestD = Infinity;
  for (const t of list) {
    if (!t || t.hp <= 0) continue;
    const d = distanceXZ(from.position, t.position);
    if (d < bestD) {
      bestD = d;
      best = t;
    }
  }
  return best;
}

function moveToward(unit, targetPos, speed, dt, sampleGroundHeight) {
  const dx = targetPos.x - unit.position.x;
  const dz = targetPos.z - unit.position.z;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.15) {
    unit.isMoving = false;
    return;
  }
  const step = Math.min(dist, speed * dt);
  unit.position.x += (dx / dist) * step;
  unit.position.z += (dz / dist) * step;
  unit.position.y = sampleGroundHeight(unit.position.x, unit.position.z);
  unit.isMoving = true;
}

function clampArena(pos) {
  const lim = 13;
  pos.x = Math.max(-lim, Math.min(lim, pos.x));
  pos.z = Math.max(-lim, Math.min(lim, pos.z));
}

/**
 * @param {object} companion
 * @param {object} ctx
 */
export function updateCompanionAI(companion, ctx) {
  const {
    dt,
    player,
    enemies,
    allies,
    mode,
    detonationTracker,
    sampleGroundHeight,
    onSkillUsed,
  } = ctx;

  if (companion.hp <= 0 || mode !== 'open-world') return;
  if (companion.id === player.id) return;

  const style = resolveFightingStyle(companion);
  const kit = getKit(style);
  if (!kit) return;

  const tag = kit.defaultComboTag;
  const livingEnemies = enemies.filter((e) => e.hp > 0);
  if (!livingEnemies.length) {
    companion.isMoving = false;
    return;
  }

  const elite = livingEnemies.find((e) => e.kind === 'officer') || null;
  const primed = livingEnemies.find((e) => hasStatus(e, 'primed') || hasStatus(e, 'marked'));
  let focus = null;
  let desiredRange = 3;

  if (tag === 'detonator') {
    focus = primed || pickNearest(companion, livingEnemies);
    desiredRange = 2.6;
  } else if (tag === 'primer') {
    // Crow's Nest: prefer high ground + elite
    focus = elite || pickNearest(companion, livingEnemies);
    desiredRange = style === 'crows-nest-marksman' ? 9 : 6;
  } else if (tag === 'amplifier' || tag === 'enabler') {
    // Stay near player / allies and buff
    focus = player;
    desiredRange = 4.5;
  } else {
    focus = pickNearest(companion, livingEnemies);
  }

  if (!focus) return;

  const dist = distanceXZ(companion.position, focus.position);

  // Positioning
  if (style === 'crows-nest-marksman' && !isOnHighGround(companion.position)) {
    // Seek platform
    moveToward(companion, { x: -7, z: -6 }, 4.2, dt, sampleGroundHeight);
  } else if (tag === 'amplifier') {
    if (dist > desiredRange + 1.5) {
      moveToward(companion, focus.position, 3.8, dt, sampleGroundHeight);
    } else if (dist < 2) {
      // Soft backstep from player clutter
      moveToward(
        companion,
        {
          x: companion.position.x - (focus.position.x - companion.position.x) * 0.2,
          z: companion.position.z - (focus.position.z - companion.position.z) * 0.2,
        },
        2.5,
        dt,
        sampleGroundHeight,
      );
    } else {
      companion.isMoving = false;
    }
  } else if (dist > desiredRange + 0.8) {
    moveToward(companion, focus.position, style === 'twin-tide-bladesman' ? 5.2 : 4.0, dt, sampleGroundHeight);
  } else if (dist < desiredRange - 1.5 && style === 'crows-nest-marksman') {
    moveToward(
      companion,
      {
        x: companion.position.x - (focus.position.x - companion.position.x),
        z: companion.position.z - (focus.position.z - companion.position.z),
      },
      3.5,
      dt,
      sampleGroundHeight,
    );
  } else {
    companion.isMoving = false;
  }
  clampArena(companion.position);

  // Skill policy
  const now = performance.now() / 1000;
  if (now - (companion._aiNextSkillAt || 0) < 0.85) return;
  companion._aiNextSkillAt = now + 0.9 + Math.random() * 0.5;

  let slot = 'J';
  let targets = livingEnemies;

  if (tag === 'amplifier') {
    // Prefer Shanty (L) then Wave (K)
    if ((companion.classResource?.value ?? 0) >= 3) slot = 'L';
    else slot = Math.random() > 0.4 ? 'K' : 'J';
    targets = slot === 'L' ? [companion] : livingEnemies;
  } else if (tag === 'detonator') {
    if (primed && (companion.classResource?.value ?? 0) >= 3) slot = 'I';
    else if (primed) slot = 'K';
    else if (!(companion.classResource?.stanceActive) && Math.random() > 0.7) slot = 'L';
    else slot = Math.random() > 0.5 ? 'K' : 'J';
    targets = primed ? [primed] : [pickNearest(companion, livingEnemies)].filter(Boolean);
  } else if (tag === 'primer') {
    if (elite && !hasStatus(elite, 'marked')) {
      slot = 'L';
      targets = [elite];
    } else if (
      (companion.classResource?.value ?? 0) >= 80 &&
      isOnHighGround(companion.position) &&
      (primed || elite)
    ) {
      slot = 'I';
      targets = [primed || elite];
    } else {
      slot = Math.random() > 0.45 ? 'K' : 'J';
      targets = [elite || pickNearest(companion, livingEnemies)].filter(Boolean);
    }
  }

  const result = useSkill({
    attacker: companion,
    targets,
    slotKey: slot,
    mode: 'open-world',
    detonationTracker,
    allies,
  });

  if (result.ok && onSkillUsed) onSkillUsed(companion, result);
}

/**
 * Simple enemy AI: rushers chase active fighter; officer keeps range and shoots.
 */
export function updateEnemyAI(enemy, ctx) {
  const { dt, player, sampleGroundHeight, mode } = ctx;
  if (enemy.hp <= 0 || mode !== 'open-world') return;

  if (enemy.kind === 'officer') {
    const dist = distanceXZ(enemy.position, player.position);
    const desired = 9;
    if (dist < desired - 1) {
      moveToward(
        enemy,
        {
          x: enemy.position.x - (player.position.x - enemy.position.x),
          z: enemy.position.z - (player.position.z - enemy.position.z),
        },
        2.8,
        dt,
        sampleGroundHeight,
      );
    } else if (dist > desired + 2) {
      moveToward(enemy, player.position, 2.6, dt, sampleGroundHeight);
    } else {
      enemy.isMoving = false;
    }
    // Periodic chip damage telegraph via callback
    const now = performance.now() / 1000;
    if (now - (enemy._nextShot || 0) > 2.2 && dist < 12) {
      enemy._nextShot = now + 2.2;
      if (ctx.onEnemyAttack) ctx.onEnemyAttack(enemy, player, 4);
    }
  } else {
    const dist = distanceXZ(enemy.position, player.position);
    if (dist > 1.4) {
      moveToward(enemy, player.position, 3.4, dt, sampleGroundHeight);
    } else {
      enemy.isMoving = false;
      const now = performance.now() / 1000;
      if (now - (enemy._nextHit || 0) > 1.35) {
        enemy._nextHit = now + 1.35;
        if (ctx.onEnemyAttack) ctx.onEnemyAttack(enemy, player, 6);
      }
    }
  }
  clampArena(enemy.position);
}
