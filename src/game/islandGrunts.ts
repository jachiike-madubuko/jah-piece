import type { EncounterData, EnemyData, IslandBuilding, IslandData } from '../data/schema';
import { getIslandLocalHeight, sampleIslandRiver } from './worldMath';

export const GRUNT_AGGRO_RADIUS = 8.5;
export const GRUNT_STRIKE_RADIUS = 3.4;
export const PLAYER_WALK_RADIUS = 0.55;

export const GRUNT_ISLAND_ENCOUNTER_IDS = [
  'enc-windward-skirmish',
  'enc-saltspire-garrison',
  'enc-cinderwake-raiders',
] as const;

export const BOSS_ISLAND_ENCOUNTER_IDS = ['enc-bastion-commander'] as const;

export const LEAVE_ALONE_ENCOUNTER_IDS = [
  'enc-corsair-cove-spar',
  'enc-rd-alvida',
  'enc-navy-patrol-sea',
  'enc-escape-marine-squad',
  'enc-escape-vice-admiral',
] as const;

export type IslandEncounterClass = 'grunt' | 'boss' | 'leave-alone';

export interface IslandGruntMemberLayout {
  id: string;
  enemyId: string;
  localX: number;
  localZ: number;
}

export interface IslandGruntGroupLayout {
  id: string;
  islandId: string;
  encounterId: string;
  zoneId: string;
  anchorX: number;
  anchorZ: number;
  hideStand: { x: number; z: number };
  openStand: { x: number; z: number };
  coverBuildingIds: string[];
  members: IslandGruntMemberLayout[];
}

export interface IslandGruntMemberRuntime extends IslandGruntMemberLayout {
  hp: number;
  maxHp: number;
}

export interface IslandGruntGroupRuntime {
  id: string;
  islandId: string;
  encounterId: string;
  zoneId: string;
  anchorX: number;
  anchorZ: number;
  hideStand: { x: number; z: number };
  openStand: { x: number; z: number };
  coverBuildingIds: string[];
  members: IslandGruntMemberRuntime[];
}

export type IslandGruntRuntime = Record<string, IslandGruntGroupRuntime[]>;

export interface BuildingFootprint {
  halfW: number;
  halfD: number;
}

interface GruntDb {
  islands: IslandData[];
  encounters: EncounterData[];
  enemies: EnemyData[];
}

interface CoverSpec {
  id: string;
  name: string;
  kind: IslandBuilding['kind'];
  dx: number;
  dz: number;
  rotationY: number;
}

interface GroupSpec {
  id: string;
  islandId: string;
  encounterId: string;
  zoneId: string;
  anchorX: number;
  anchorZ: number;
  hideDx: number;
  hideDz: number;
  openDx: number;
  openDz: number;
  cover: CoverSpec[];
}

const GROUP_SPECS: GroupSpec[] = [
  {
    id: 'wc-g1',
    islandId: 'windward-cay',
    encounterId: 'enc-windward-skirmish',
    zoneId: 'wc-beacon-heights',
    anchorX: -38,
    anchorZ: -28,
    hideDx: 0,
    hideDz: 6.3,
    openDx: 0,
    openDz: -6.3,
    cover: [
      { id: 'b-wc-cover-g1-a', name: 'Levy Hide Hut', kind: 'house', dx: -4.4, dz: 3.6, rotationY: 0.1 },
      { id: 'b-wc-cover-g1-b', name: 'Levy Hide Store', kind: 'workshop', dx: 0.2, dz: 4.1, rotationY: 0 },
      { id: 'b-wc-cover-g1-c', name: 'Levy Hide Stall', kind: 'market', dx: 4.6, dz: 3.6, rotationY: -0.1 },
    ],
  },
  {
    id: 'wc-g2',
    islandId: 'windward-cay',
    encounterId: 'enc-windward-skirmish',
    zoneId: 'wc-amber-divide',
    anchorX: 56,
    anchorZ: -16,
    hideDx: -6.3,
    hideDz: 0,
    openDx: 6.3,
    openDz: 0,
    cover: [
      { id: 'b-wc-cover-g2-a', name: 'Amber Hide Hut', kind: 'house', dx: -3.6, dz: -4.4, rotationY: 1.5 },
      { id: 'b-wc-cover-g2-b', name: 'Amber Hide Post', kind: 'barracks', dx: -4.2, dz: 0.2, rotationY: 1.57 },
      { id: 'b-wc-cover-g2-c', name: 'Amber Hide Stall', kind: 'market', dx: -3.6, dz: 4.6, rotationY: 1.5 },
    ],
  },
  {
    id: 'ss-g1',
    islandId: 'saltspire-outpost',
    encounterId: 'enc-saltspire-garrison',
    zoneId: 'ss-sun-garrison',
    anchorX: 50,
    anchorZ: -36,
    hideDx: 0,
    hideDz: 6.3,
    openDx: 0,
    openDz: -6.3,
    cover: [
      { id: 'b-ss-cover-g1-a', name: 'Mesa Hide Hut', kind: 'house', dx: -4.4, dz: 3.6, rotationY: 0.1 },
      { id: 'b-ss-cover-g1-b', name: 'Mesa Hide Hall', kind: 'barracks', dx: 0.2, dz: 4.2, rotationY: 0 },
      { id: 'b-ss-cover-g1-c', name: 'Mesa Hide Stall', kind: 'market', dx: 4.8, dz: 3.6, rotationY: -0.1 },
    ],
  },
  {
    id: 'ss-g2',
    islandId: 'saltspire-outpost',
    encounterId: 'enc-saltspire-garrison',
    zoneId: 'ss-glacier-ridge',
    anchorX: -40,
    anchorZ: -48,
    hideDx: 6.3,
    hideDz: 0,
    openDx: -6.3,
    openDz: 0,
    cover: [
      { id: 'b-ss-cover-g2-a', name: 'Ridge Hide Hut', kind: 'house', dx: 3.6, dz: -4.4, rotationY: 1.5 },
      { id: 'b-ss-cover-g2-b', name: 'Ridge Hide Store', kind: 'workshop', dx: 4.1, dz: 0.2, rotationY: 1.57 },
      { id: 'b-ss-cover-g2-c', name: 'Ridge Hide Stall', kind: 'market', dx: 3.6, dz: 4.6, rotationY: 1.5 },
    ],
  },
  {
    id: 'cw-g1',
    islandId: 'cinderwake-reef',
    encounterId: 'enc-cinderwake-raiders',
    zoneId: 'cw-cinder-den',
    anchorX: -36,
    anchorZ: 18,
    hideDx: 0,
    hideDz: -6.3,
    openDx: 0,
    openDz: 6.3,
    cover: [
      { id: 'b-cw-cover-g1-a', name: 'Den Hide Hut', kind: 'house', dx: -4.4, dz: -3.6, rotationY: 0.1 },
      { id: 'b-cw-cover-g1-b', name: 'Den Hide Store', kind: 'workshop', dx: 0.2, dz: -4.1, rotationY: 0 },
      { id: 'b-cw-cover-g1-c', name: 'Den Hide Stall', kind: 'market', dx: 4.6, dz: -3.6, rotationY: -0.1 },
    ],
  },
  {
    id: 'cw-g2',
    islandId: 'cinderwake-reef',
    encounterId: 'enc-cinderwake-raiders',
    zoneId: 'cw-plunder-caldera',
    anchorX: 58,
    anchorZ: -42,
    hideDx: -6.3,
    hideDz: 0,
    openDx: 6.3,
    openDz: 0,
    cover: [
      { id: 'b-cw-cover-g2-a', name: 'Plunder Hide Hut', kind: 'house', dx: -3.6, dz: -4.4, rotationY: 1.5 },
      { id: 'b-cw-cover-g2-b', name: 'Plunder Hide Post', kind: 'barracks', dx: -4.2, dz: 0.2, rotationY: 1.57 },
      { id: 'b-cw-cover-g2-c', name: 'Plunder Hide Stall', kind: 'market', dx: -3.6, dz: 4.6, rotationY: 1.5 },
    ],
  },
];

export function classifyIslandEncounter(
  encounterId: string,
  db: Pick<GruntDb, 'encounters' | 'enemies'>,
): IslandEncounterClass {
  if ((LEAVE_ALONE_ENCOUNTER_IDS as readonly string[]).includes(encounterId)) {
    return 'leave-alone';
  }
  if (encounterId === 'enc-corsair-cove-spar' || encounterId === 'enc-rd-alvida') return 'leave-alone';
  if ((BOSS_ISLAND_ENCOUNTER_IDS as readonly string[]).includes(encounterId)) {
    return 'boss';
  }
  if ((GRUNT_ISLAND_ENCOUNTER_IDS as readonly string[]).includes(encounterId)) {
    return 'grunt';
  }
  const encounter = db.encounters.find((e) => e.id === encounterId);
  if (!encounter) return 'leave-alone';
  const hasCommander = encounter.enemyIds.some((enemyId) => {
    const enemy = db.enemies.find((e) => e.id === enemyId);
    return enemy?.archetype === 'commander';
  });
  return hasCommander ? 'boss' : 'leave-alone';
}

export function isGruntIslandEncounter(encounterId: string | undefined | null): boolean {
  return Boolean(encounterId && (GRUNT_ISLAND_ENCOUNTER_IDS as readonly string[]).includes(encounterId));
}

export function isBossIslandEncounter(encounterId: string | undefined | null): boolean {
  return Boolean(encounterId && (BOSS_ISLAND_ENCOUNTER_IDS as readonly string[]).includes(encounterId));
}

export function getBuildingFootprint(building: Pick<IslandBuilding, 'kind'>): BuildingFootprint {
  const w = building.kind === 'barracks' || building.kind === 'tavern' ? 5.2 : 3.8;
  const d = building.kind === 'tavern' ? 4.4 : 3.6;
  return { halfW: w * 0.5, halfD: d * 0.5 };
}

function worldToBuildingLocal(
  wx: number,
  wz: number,
  island: IslandData,
  building: IslandBuilding,
): { lx: number; lz: number } {
  const dx = wx - (island.travelPosition.x + building.offsetX);
  const dz = wz - (island.travelPosition.z + building.offsetZ);
  const c = Math.cos(-building.rotationY);
  const s = Math.sin(-building.rotationY);
  return { lx: dx * c - dz * s, lz: dx * s + dz * c };
}

export function isInsideBuildingFootprint(
  wx: number,
  wz: number,
  island: IslandData,
  building: IslandBuilding,
  pad = 0,
): boolean {
  const { lx, lz } = worldToBuildingLocal(wx, wz, island, building);
  const fp = getBuildingFootprint(building);
  return Math.abs(lx) <= fp.halfW + pad && Math.abs(lz) <= fp.halfD + pad;
}

function segmentHitsAabb(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  halfW: number,
  halfD: number,
): boolean {
  const dx = bx - ax;
  const dz = bz - az;
  let tMin = 0;
  let tMax = 1;
  const slabs: Array<[number, number, number]> = [
    [-halfW, halfW, ax],
    [-halfD, halfD, az],
  ];
  const dirs = [dx, dz];
  for (let i = 0; i < 2; i++) {
    const origin = slabs[i][2];
    const dir = dirs[i];
    const min = slabs[i][0];
    const max = slabs[i][1];
    if (Math.abs(dir) < 1e-8) {
      if (origin < min || origin > max) return false;
      continue;
    }
    let t1 = (min - origin) / dir;
    let t2 = (max - origin) / dir;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return false;
  }
  return tMax >= 0 && tMin <= 1;
}

export function hasClearBuildingLos(
  from: { x: number; z: number },
  to: { x: number; z: number },
  island: IslandData,
): boolean {
  for (const building of island.buildings) {
    const a = worldToBuildingLocal(from.x, from.z, island, building);
    const b = worldToBuildingLocal(to.x, to.z, island, building);
    const fp = getBuildingFootprint(building);
    if (segmentHitsAabb(a.lx, a.lz, b.lx, b.lz, fp.halfW, fp.halfD)) {
      return false;
    }
  }
  return true;
}

export function buildingBlocksWalk(
  wx: number,
  wz: number,
  islands: IslandData[],
): boolean {
  for (const island of islands) {
    for (const building of island.buildings) {
      if (isInsideBuildingFootprint(wx, wz, island, building, PLAYER_WALK_RADIUS)) {
        return true;
      }
    }
  }
  return false;
}

export function resolveBuildingCollision(
  wx: number,
  wz: number,
  islands: IslandData[],
): { x: number; z: number } {
  let x = wx;
  let z = wz;
  for (let iter = 0; iter < 6; iter++) {
    let pushed = false;
    for (const island of islands) {
      for (const building of island.buildings) {
        const local = worldToBuildingLocal(x, z, island, building);
        const fp = getBuildingFootprint(building);
        const padW = fp.halfW + PLAYER_WALK_RADIUS;
        const padD = fp.halfD + PLAYER_WALK_RADIUS;
        if (Math.abs(local.lx) > padW || Math.abs(local.lz) > padD) continue;
        const overlapX = padW - Math.abs(local.lx);
        const overlapZ = padD - Math.abs(local.lz);
        let pushLx = 0;
        let pushLz = 0;
        if (overlapX < overlapZ) {
          pushLx = (local.lx >= 0 ? 1 : -1) * (overlapX + 0.02);
        } else {
          pushLz = (local.lz >= 0 ? 1 : -1) * (overlapZ + 0.02);
        }
        const c = Math.cos(building.rotationY);
        const s = Math.sin(building.rotationY);
        x += pushLx * c - pushLz * s;
        z += pushLx * s + pushLz * c;
        pushed = true;
      }
    }
    if (!pushed) break;
  }
  return { x, z };
}

function memberOffsets(count: number): Array<{ x: number; z: number }> {
  if (count <= 1) return [{ x: 0, z: 0 }];
  if (count === 2) return [{ x: -1.6, z: 0.4 }, { x: 1.6, z: -0.4 }];
  return [
    { x: -2.1, z: 0.6 },
    { x: 2.1, z: 0.5 },
    { x: 0, z: -1.8 },
  ];
}

export function getCoverBuildingsForIsland(islandId: string): IslandBuilding[] {
  return GROUP_SPECS.filter((g) => g.islandId === islandId).flatMap((group) =>
    group.cover.map((c) => ({
      id: c.id,
      name: c.name,
      kind: c.kind,
      offsetX: group.anchorX + c.dx,
      offsetZ: group.anchorZ + c.dz,
      rotationY: c.rotationY,
    })),
  );
}

export function getIslandGruntGroups(
  island: IslandData,
  db: Pick<GruntDb, 'encounters'>,
): IslandGruntGroupLayout[] {
  if (!island.encounterId || !isGruntIslandEncounter(island.encounterId)) return [];
  const encounter = db.encounters.find((e) => e.id === island.encounterId);
  if (!encounter) return [];
  return GROUP_SPECS.filter((g) => g.islandId === island.id).map((spec) => {
    const offsets = memberOffsets(encounter.enemyIds.length);
    return {
      id: spec.id,
      islandId: spec.islandId,
      encounterId: spec.encounterId,
      zoneId: spec.zoneId,
      anchorX: spec.anchorX,
      anchorZ: spec.anchorZ,
      hideStand: { x: spec.anchorX + spec.hideDx, z: spec.anchorZ + spec.hideDz },
      openStand: { x: spec.anchorX + spec.openDx, z: spec.anchorZ + spec.openDz },
      coverBuildingIds: spec.cover.map((c) => c.id),
      members: encounter.enemyIds.map((enemyId, idx) => ({
        id: `${spec.id}-m${idx}`,
        enemyId,
        localX: spec.anchorX + offsets[idx].x,
        localZ: spec.anchorZ + offsets[idx].z,
      })),
    };
  });
}

export function createIslandGruntRuntime(db: GruntDb): IslandGruntRuntime {
  const runtime: IslandGruntRuntime = {};
  for (const island of db.islands) {
    const groups = getIslandGruntGroups(island, db);
    if (groups.length === 0) continue;
    runtime[island.id] = groups.map((group) => ({
      ...group,
      members: group.members.map((member) => {
        const tpl = db.enemies.find((e) => e.id === member.enemyId);
        const maxHp = tpl?.stats.maxHp ?? 40;
        return { ...member, hp: maxHp, maxHp };
      }),
    }));
  }
  return runtime;
}

export function livingMembers(group: IslandGruntGroupRuntime): IslandGruntMemberRuntime[] {
  return group.members.filter((m) => m.hp > 0);
}

export function groupIsAlive(group: IslandGruntGroupRuntime): boolean {
  return group.members.some((m) => m.hp > 0);
}

export function evaluateGruntGroupAggro(params: {
  player: { x: number; z: number };
  group: IslandGruntGroupRuntime;
  island: IslandData;
}): { shouldStart: boolean; reason: 'open-sight' | 'blocked-sight' | 'out-of-range' | 'dead' } {
  const living = livingMembers(params.group);
  if (living.length === 0) return { shouldStart: false, reason: 'dead' };
  const inRange = living.filter((member) => {
    const mx = params.island.travelPosition.x + member.localX;
    const mz = params.island.travelPosition.z + member.localZ;
    return Math.hypot(params.player.x - mx, params.player.z - mz) <= GRUNT_AGGRO_RADIUS;
  });
  if (inRange.length === 0) return { shouldStart: false, reason: 'out-of-range' };
  const anyClear = inRange.some((member) =>
    hasClearBuildingLos(
      params.player,
      {
        x: params.island.travelPosition.x + member.localX,
        z: params.island.travelPosition.z + member.localZ,
      },
      params.island,
    ),
  );
  return anyClear
    ? { shouldStart: true, reason: 'open-sight' }
    : { shouldStart: false, reason: 'blocked-sight' };
}

export function strikeStartsGruntFight(params: {
  player: { x: number; z: number };
  group: IslandGruntGroupRuntime;
  island: IslandData;
  strikeTargetId: string;
}): boolean {
  const target = livingMembers(params.group).find((m) => m.id === params.strikeTargetId);
  if (!target) return false;
  const mx = params.island.travelPosition.x + target.localX;
  const mz = params.island.travelPosition.z + target.localZ;
  return Math.hypot(params.player.x - mx, params.player.z - mz) <= GRUNT_STRIKE_RADIUS + 5.2;
}

export function findStrikeGruntTarget(params: {
  player: { x: number; z: number };
  runtime: IslandGruntRuntime;
  islands: IslandData[];
  clearedEncounters: string[];
}): { island: IslandData; group: IslandGruntGroupRuntime; member: IslandGruntMemberRuntime } | null {
  let best: {
    island: IslandData;
    group: IslandGruntGroupRuntime;
    member: IslandGruntMemberRuntime;
    dist: number;
  } | null = null;
  for (const island of params.islands) {
    const groups = params.runtime[island.id] ?? [];
    for (const group of groups) {
      if (params.clearedEncounters.includes(group.encounterId)) continue;
      for (const member of livingMembers(group)) {
        const mx = island.travelPosition.x + member.localX;
        const mz = island.travelPosition.z + member.localZ;
        const dist = Math.hypot(params.player.x - mx, params.player.z - mz);
        if (dist > GRUNT_STRIKE_RADIUS) continue;
        if (!best || dist < best.dist) best = { island, group, member, dist };
      }
    }
  }
  return best ? { island: best.island, group: best.group, member: best.member } : null;
}

export function findAggroGruntGroup(params: {
  player: { x: number; z: number };
  runtime: IslandGruntRuntime;
  islands: IslandData[];
  clearedEncounters: string[];
}): { island: IslandData; group: IslandGruntGroupRuntime } | null {
  for (const island of params.islands) {
    const groups = params.runtime[island.id] ?? [];
    for (const group of groups) {
      if (params.clearedEncounters.includes(group.encounterId)) continue;
      const aggro = evaluateGruntGroupAggro({ player: params.player, group, island });
      if (aggro.shouldStart) return { island, group };
    }
  }
  return null;
}

export function clusterHasWalkableGap(
  island: IslandData,
  group: IslandGruntGroupLayout | IslandGruntGroupRuntime,
): boolean {
  const cover = island.buildings.filter((b) => group.coverBuildingIds.includes(b.id));
  if (cover.length === 0) return false;
  const cx = cover.reduce((s, b) => s + b.offsetX, 0) / cover.length;
  const cz = cover.reduce((s, b) => s + b.offsetZ, 0) / cover.length;
  let walkable = 0;
  const samples = 24;
  const radius = 9.5;
  for (let i = 0; i < samples; i++) {
    const ang = (i / samples) * Math.PI * 2;
    const lx = cx + Math.cos(ang) * radius;
    const lz = cz + Math.sin(ang) * radius;
    const wx = island.travelPosition.x + lx;
    const wz = island.travelPosition.z + lz;
    if (getIslandLocalHeight(island, lx, lz) <= 0.85) continue;
    if (sampleIslandRiver(island, lx, lz).inRiver) continue;
    if (buildingBlocksWalk(wx, wz, [island])) continue;
    walkable++;
  }
  return walkable >= 10;
}

export function bossDialogueBeatId(encounterId: string): string | null {
  if (encounterId === 'enc-bastion-commander') return 'beat-bs-captain-fight';
  return null;
}
