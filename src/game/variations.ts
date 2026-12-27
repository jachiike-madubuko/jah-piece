import {
  GameDatabase,
  IslandData,
  StoryBeatData,
  StorySaveState,
} from '../data/schema';
import { evaluateRouteGate, getActiveStoryBeat } from './storyEngine';

export type CombatFeelPresetId = 'balanced' | 'anime_brawl' | 'heavy_tactical';
export type AudioSoundscapeId = 'brass' | 'synth' | 'ocean' | 'muted';
export type BossArchetypeId = 'vane_titan' | 'redwake_duelist' | 'marrow_bulwark';
export type TelegraphStyleId = 'ring' | 'cone' | 'wave';
export type Saga2BiomeId = 'volcanic_spire' | 'glacial_atoll' | 'abyssal_reef';

export interface CombatFeelConfig {
  id: CombatFeelPresetId;
  label: string;
  shortLabel: string;
  description: string;
  moveSpeedMult: number;
  cooldownMult: number;
  dodgeBonusCharges: number;
  dodgeCooldownMult: number;
  telegraphSpeedMult: number;
  damageMult: number;
  lungeRangeBonus: number;
}

export const COMBAT_FEEL_PRESETS: Record<CombatFeelPresetId, CombatFeelConfig> = {
  balanced: {
    id: 'balanced',
    label: 'Balanced Grand Sea',
    shortLabel: 'Balanced',
    description: 'Standard third-person pace, readable telegraphs, and classic d20 rolls.',
    moveSpeedMult: 1.0,
    cooldownMult: 1.0,
    dodgeBonusCharges: 0,
    dodgeCooldownMult: 1.0,
    telegraphSpeedMult: 1.0,
    damageMult: 1.0,
    lungeRangeBonus: 0,
  },
  anime_brawl: {
    id: 'anime_brawl',
    label: 'Fast Anime Brawl',
    shortLabel: 'Anime',
    description: 'High-speed sprints, rapid ability cooldowns, extra dodge dashes, and extended Z-burst lunges.',
    moveSpeedMult: 1.28,
    cooldownMult: 0.65,
    dodgeBonusCharges: 2,
    dodgeCooldownMult: 0.62,
    telegraphSpeedMult: 1.25,
    damageMult: 1.18,
    lungeRangeBonus: 5.5,
  },
  heavy_tactical: {
    id: 'heavy_tactical',
    label: 'Heavy Tactical',
    shortLabel: 'Tactical',
    description: 'Deliberate strikes, slower high-stakes telegraphs, heavier hits, and tighter dodge economy.',
    moveSpeedMult: 0.88,
    cooldownMult: 1.32,
    dodgeBonusCharges: -1,
    dodgeCooldownMult: 1.35,
    telegraphSpeedMult: 0.78,
    damageMult: 1.34,
    lungeRangeBonus: -1.5,
  },
};

export interface BossArchetypeSpec {
  id: BossArchetypeId;
  name: string;
  shortLabel: string;
  title: string;
  islandId: string;
  maxHp: number;
  defense: number;
  strength: number;
  speed: number;
  attackDice: string;
  attackRange: number;
  coatColor: string;
  accentColor: string;
  auraColor: string;
  phase2Shout: string;
  primaryTelegraphName: string;
  phase2TelegraphName: string;
  telegraphRadius: number;
  telegraphDuration: number;
  xpReward: number;
  goldDrop: number;
  bountyIncrease: number;
}

export const BOSS_ARCHETYPES: Record<BossArchetypeId, BossArchetypeSpec> = {
  vane_titan: {
    id: 'vane_titan',
    name: 'Commander Vane',
    shortLabel: 'Vane',
    title: 'Iron-Coat Sea-Gate Titan',
    islandId: 'bastion-shoal',
    maxHp: 290,
    defense: 15,
    strength: 18,
    speed: 12,
    attackDice: '2d8+4',
    attackRange: 5.2,
    coatColor: '#edf3fa',
    accentColor: '#d4a24c',
    auraColor: '#3b82f6',
    phase2Shout: 'IRON SEA-GATE OVERDRIVE — BREAK AGAINST MY WALL!',
    primaryTelegraphName: 'Anchor Cleave',
    phase2TelegraphName: 'Citadel Shockwave',
    telegraphRadius: 5.8,
    telegraphDuration: 1.85,
    xpReward: 420,
    goldDrop: 460,
    bountyIncrease: 65000,
  },
  redwake_duelist: {
    id: 'redwake_duelist',
    name: 'Captain Redwake',
    shortLabel: 'Redwake',
    title: 'Crimson Dual-Saber Sovereign',
    islandId: 'cinderwake-reef',
    maxHp: 240,
    defense: 14,
    strength: 16,
    speed: 18,
    attackDice: '2d6+5',
    attackRange: 4.8,
    coatColor: '#8f1d24',
    accentColor: '#f59e0b',
    auraColor: '#ef4444',
    phase2Shout: 'CRIMSON WAKE TEMPEST — TRY TO TRACK MY BLADES!',
    primaryTelegraphName: 'Twin Ember Cross',
    phase2TelegraphName: 'Cinder Vortex Slash',
    telegraphRadius: 5.0,
    telegraphDuration: 1.45,
    xpReward: 360,
    goldDrop: 390,
    bountyIncrease: 52000,
  },
  marrow_bulwark: {
    id: 'marrow_bulwark',
    name: 'Levy Captain Marrow',
    shortLabel: 'Marrow',
    title: 'Harbor Shield-Bulwark',
    islandId: 'windward-cay',
    maxHp: 264,
    defense: 16,
    strength: 17,
    speed: 10,
    attackDice: '2d6+4',
    attackRange: 4.5,
    coatColor: '#1e3a5f',
    accentColor: '#cbd5e1',
    auraColor: '#f59e0b',
    phase2Shout: 'DOUBLE LEVY BARRICADE — NONE LEAVE THIS PIER!',
    primaryTelegraphName: 'Iron Bulwark Slam',
    phase2TelegraphName: 'Harbor Chain Tremor',
    telegraphRadius: 6.2,
    telegraphDuration: 2.05,
    xpReward: 310,
    goldDrop: 320,
    bountyIncrease: 40000,
  },
};

export interface Saga2BiomeSpec {
  id: Saga2BiomeId;
  islandName: string;
  shortLabel: string;
  seaRegion: string;
  subtitle: string;
  rivalShipName: string;
  rivalArchetypeLabel: string;
  rivalHullColor: string;
  rivalSailColor: string;
  rivalAccentColor: string;
  palette: IslandData['palette'];
  fogHint: string;
  landmarkName: string;
  landmarkDesc: string;
}

export const SAGA2_PREVIEW_ISLAND_ID = 'stormspire-reach';
export const SAGA2_PREVIEW_POS = { x: 685, y: 0, z: -560 };

export const SAGA2_BIOMES: Record<Saga2BiomeId, Saga2BiomeSpec> = {
  volcanic_spire: {
    id: 'volcanic_spire',
    islandName: 'Stormspire Reach (Volcanic)',
    shortLabel: 'Volcanic',
    seaRegion: 'Tempest Frontier · Saga II Preview',
    subtitle: 'Floating basalt sky-pillars and magma fissures guarded by Sky-Corsair raiders.',
    rivalShipName: 'Obsidian Gale',
    rivalArchetypeLabel: 'Sky-Corsair Fire-Brig',
    rivalHullColor: '#2c2226',
    rivalSailColor: '#c94726',
    rivalAccentColor: '#ff9638',
    palette: {
      sand: '#5e5049',
      grass: '#7a4b32',
      rock: '#342c30',
      foliage: '#b84f24',
      accent: '#ff7828',
    },
    fogHint: '#4b3842',
    landmarkName: 'Sky-Spire Magma Obelisk',
    landmarkDesc: 'A cracked obsidian spire levitating glowing ember rings above the Tempest Frontier.',
  },
  glacial_atoll: {
    id: 'glacial_atoll',
    islandName: 'Frostmaw Atoll (Glacial)',
    shortLabel: 'Glacial',
    seaRegion: 'Rime Current · Saga II Preview',
    subtitle: 'Faceted glacier peaks and frozen sea-king ribs patrolled by the Frost-Armada icebreaker.',
    rivalShipName: 'Rimebreaker',
    rivalArchetypeLabel: 'Frost-Armada Icebreaker',
    rivalHullColor: '#cbd8e6',
    rivalSailColor: '#2b6cb0',
    rivalAccentColor: '#7dd3fc',
    palette: {
      sand: '#d8e6f0',
      grass: '#9ec4d8',
      rock: '#668299',
      foliage: '#467d96',
      accent: '#5ce1e6',
    },
    fogHint: '#9cc2d9',
    landmarkName: 'Leviathan Ice-Rib Sanctum',
    landmarkDesc: 'Towering crystalline ribs framing an ancient aurora compass prism.',
  },
  abyssal_reef: {
    id: 'abyssal_reef',
    islandName: 'Nautilus Abyss (Biolume)',
    shortLabel: 'Abyssal',
    seaRegion: 'Luminous Trench · Saga II Preview',
    subtitle: 'Giant bioluminescent coral arches rising from deep teal currents haunted by Phantom Galleons.',
    rivalShipName: 'Mire Lantern',
    rivalArchetypeLabel: 'Phantom Trench Galleon',
    rivalHullColor: '#1d2d3a',
    rivalSailColor: '#1f7a73',
    rivalAccentColor: '#4fd1c5',
    palette: {
      sand: '#3e5e68',
      grass: '#266d6b',
      rock: '#243c4d',
      foliage: '#2ebfa5',
      accent: '#48f0d8',
    },
    fogHint: '#173e4c',
    landmarkName: 'Biolume Twin Coral Arch',
    landmarkDesc: 'A luminous living coral gateway pulsing over a deep-sea Poneglyph vault.',
  },
};

/** Generate a playable 6th preview IslandData dynamically from the selected Saga II biome */
export function createSaga2PreviewIsland(biome: Saga2BiomeId): IslandData {
  const spec = SAGA2_BIOMES[biome];
  return {
    id: SAGA2_PREVIEW_ISLAND_ID,
    name: spec.islandName,
    seaRegion: spec.seaRegion,
    biome: biome === 'volcanic_spire' ? 'volcanic-reef' : biome === 'glacial_atoll' ? 'craggy-outpost' : 'coral-atoll',
    seasonProfile:
      biome === 'volcanic_spire'
        ? {
            mode: 'split',
            primarySeason: 'summer',
            secondarySeason: 'autumn',
            splitAxisAngle: 0.5,
            label: 'Magma Summer / Ash Autumn Split',
          }
        : biome === 'glacial_atoll'
          ? {
              mode: 'split',
              primarySeason: 'winter',
              secondarySeason: 'spring',
              splitAxisAngle: 1.2,
              label: 'Glacial Winter / Thaw Spring Split',
            }
          : {
              mode: 'single',
              primarySeason: 'spring',
              label: 'Bioluminescent Perpetual Spring',
            },
    zones: [
      {
        id: 's2-frontier-dock',
        name: 'Frontier Waystation Quay',
        offsetX: -46,
        offsetZ: 46,
        radius: 38,
        season: biome === 'glacial_atoll' ? 'winter' : 'summer',
        stealthRisk: 'medium',
        temptationTags: ['contraband', 'lore'],
        description: 'Forward anchorage for crews brave enough to cross into the Tempest Frontier.',
      },
      {
        id: 's2-obelisk-crest',
        name: 'Tempest Reliquary Crest',
        offsetX: 6,
        offsetZ: -28,
        radius: 44,
        season: biome === 'volcanic_spire' ? 'autumn' : 'spring',
        stealthRisk: 'high',
        temptationTags: ['relic', 'gold', 'duel'],
        description: 'High-elevation sanctum plateau surrounding the Frontier landmark and sealed reliquary.',
      },
    ],
    dangerLevel: 5,
    factionControl: 'contested',
    controllingFactionId: 'crimson-wake',
    reputation: -35,
    taxRate: 0,
    seed: biome === 'volcanic_spire' ? 6401 : biome === 'glacial_atoll' ? 6402 : 6403,
    radius: 102,
    maxElevation: biome === 'glacial_atoll' ? 38.0 : 35.0,
    travelPosition: { ...SAGA2_PREVIEW_POS },
    dockOffset: { x: -72, z: 66, yaw: -0.78 },
    landingZoneOffset: { x: -48, z: 48 },
    hasCraftingBench: true,
    craftingOffset: { x: -24, z: 32 },
    hasCookingPot: true,
    cookingOffset: { x: 24, z: 32 },
    hasBuildZone: true,
    buildZoneOffset: { x: 40, z: 16, radius: 14 },
    encounterId: 'enc-bastion-commander',
    enemySpawnOffset: { x: 18, z: -12 },
    description: spec.subtitle,
    palette: spec.palette,
    landmarks: [
      {
        id: `lm-saga2-${biome}`,
        name: spec.landmarkName,
        type: 'obsidian-arch',
        description: spec.landmarkDesc,
        offsetX: 0,
        offsetZ: -26,
        xpReward: 200,
      },
    ],
    buildings: [
      {
        id: 'b-s2-outpost',
        name: 'Frontier Waystation',
        kind: 'tavern',
        offsetX: -36,
        offsetZ: 14,
        rotationY: 0.5,
      },
    ],
    resources: [
      {
        id: 'res-s2-1',
        itemId: biome === 'volcanic_spire' ? 'flame-stone' : 'shock-coil',
        label: biome === 'volcanic_spire' ? 'Sky-Spire Ember Core' : 'Frontier Storm Shard',
        offsetX: 27,
        offsetZ: -22,
        yieldQty: 2,
      },
    ],
    chests: [
      {
        id: 'chest-s2-preview',
        name: 'Uncharted Frontier Reliquary',
        offsetX: 0,
        offsetZ: -35,
        loot: [
          { itemId: 'flame-stone', qty: 2 },
          { itemId: 'shock-coil', qty: 2 },
        ],
        goldReward: 650,
      },
    ],
    questHooks: [],
  };
}

export interface WorldStoryAnchor {
  beatId: string;
  arcId: string;
  islandId: string;
  districtName?: string;
  title: string;
  phaseKind: StoryBeatData['phaseKind'];
  speakerName: string;
  anchorKind: 'npc' | 'poneglyph' | 'sea_gate' | 'feast' | 'landmark';
  x: number;
  z: number;
  triggerRadius: number;
  coatColor: string;
  accentColor: string;
}

/** Deterministic 3D world anchor for any story beat so physical travel across larger island districts triggers the arc */
export function getBeatWorldAnchor(db: GameDatabase, beat: StoryBeatData): WorldStoryAnchor | null {
  const island = db.islands.find((i) => i.id === beat.locationIslandId) ?? db.islands[0];
  if (!island) return null;

  let localX = island.landingZoneOffset.x;
  let localZ = island.landingZoneOffset.z - 5;
  let anchorKind: WorldStoryAnchor['anchorKind'] = 'npc';
  let coatColor = '#2a6f97';
  let accentColor = '#f2cf72';
  let districtName: string | undefined;

  const district = beat.districtZoneId
    ? island.zones?.find((z) => z.id === beat.districtZoneId)
    : undefined;

  if (beat.phaseKind === 'land' || beat.phaseKind === 'departure') {
    localX = island.landingZoneOffset.x;
    localZ = island.landingZoneOffset.z - 2.5;
    anchorKind = 'landmark';
    districtName = district?.name ?? island.zones?.[0]?.name;
  } else if (district) {
    localX = district.offsetX;
    localZ = district.offsetZ;
    districtName = district.name;
    anchorKind =
      beat.phaseKind === 'feast'
        ? 'feast'
        : beat.phaseKind === 'resolution' || beat.phaseKind === 'world_reaction'
          ? 'landmark'
          : 'npc';
    if (
      beat.phaseKind === 'captain_fight' ||
      beat.phaseKind === 'first_loss' ||
      beat.phaseKind === 'parallel_fights'
    ) {
      coatColor = '#1e4f8a';
      accentColor = '#dc3c32';
    } else if (beat.phaseKind === 'feast') {
      coatColor = '#c84236';
    } else {
      coatColor = '#2aa89c';
    }
  } else if (beat.phaseKind === 'feast') {
    localX = island.cookingOffset?.x ?? island.landingZoneOffset.x + 5;
    localZ = (island.cookingOffset?.z ?? island.landingZoneOffset.z - 6) - 2;
    anchorKind = 'feast';
    coatColor = '#c84236';
  } else if (
    beat.phaseKind === 'captain_fight' ||
    beat.phaseKind === 'first_loss' ||
    beat.phaseKind === 'parallel_fights'
  ) {
    localX = island.enemySpawnOffset?.x ?? 0;
    localZ = island.enemySpawnOffset?.z ?? -6;
    anchorKind = 'npc';
    coatColor = '#1e4f8a';
    accentColor = '#dc3c32';
  } else if (beat.phaseKind === 'meet_core_cast' || beat.phaseKind === 'learn_wound' || beat.phaseKind === 'bond' || beat.phaseKind === 'flashback') {
    localX = island.recruitOffset?.x ?? island.landingZoneOffset.x - 6;
    localZ = island.recruitOffset?.z ?? island.landingZoneOffset.z - 6;
    anchorKind = 'npc';
    coatColor = '#2aa89c';
  } else if (beat.phaseKind === 'resolution' || beat.phaseKind === 'world_reaction') {
    const lm = island.landmarks[0];
    localX = (lm?.offsetX ?? 0) + 3.5;
    localZ = (lm?.offsetZ ?? -6) + 5.5;
    anchorKind = 'landmark';
  } else {
    const b = island.buildings[0];
    localX = (b?.offsetX ?? -6) + 4.5;
    localZ = (b?.offsetZ ?? 6) + 3.5;
    anchorKind = 'npc';
  }

  return {
    beatId: beat.id,
    arcId: beat.arcId,
    islandId: island.id,
    districtName,
    title: beat.title,
    phaseKind: beat.phaseKind,
    speakerName: beat.speaker || 'Story Cast',
    anchorKind,
    x: island.travelPosition.x + localX,
    z: island.travelPosition.z + localZ,
    triggerRadius: anchorKind === 'feast' || anchorKind === 'landmark' ? 8.5 : 7.5,
    coatColor,
    accentColor,
  };
}

/** Walk-up talk distance for story scenes. Used by the prompt and the ground ring. */
export const STORY_TALK_RADIUS = 4;

export function preferStoryTalkPrompt<C, S>(
  current: C | null,
  story: S | null,
  storyDist: number,
): C | S | null {
  if (story && storyDist <= STORY_TALK_RADIUS) return story;
  return current;
}

export interface PoneglyphWorldPlacement {
  clueId: string;
  title: string;
  islandId: string;
  x: number;
  z: number;
  clueKind: 'road' | 'historical' | 'cipher_key';
  deciphered: boolean;
  discovered: boolean;
}

/** Place every Road/Historical Poneglyph physically on its island near its primary landmark */
export function getPoneglyphWorldPlacements(
  db: GameDatabase,
  story: StorySaveState,
): PoneglyphWorldPlacement[] {
  const clues = db.story?.poneglyphClues ?? [];
  return clues
    .map<PoneglyphWorldPlacement | null>((clue, idx) => {
      const island = db.islands.find((i) => i.id === clue.islandId);
      if (!island) return null;
      const lm = island.landmarks[0];
      const offsetX = (lm?.offsetX ?? 0) + (idx % 2 === 0 ? -7.5 : 7.5);
      const offsetZ = (lm?.offsetZ ?? -8) - 4.5;
      return {
        clueId: clue.id,
        title: clue.title,
        islandId: island.id,
        x: island.travelPosition.x + offsetX,
        z: island.travelPosition.z + offsetZ,
        clueKind: clue.unlocksRouteId ? 'road' : 'historical',
        deciphered: story.decipheredClues.includes(clue.id),
        discovered: story.discoveredClues.includes(clue.id),
      };
    })
    .filter((p): p is PoneglyphWorldPlacement => p !== null);
}

export interface SeaGateWorldBarrier {
  routeId: string;
  name: string;
  fromIslandId: string;
  toIslandId: string;
  x: number;
  z: number;
  yaw: number;
  width: number;
  unlocked: boolean;
  reason?: string;
}

/** Place physical Iron Sea-Gate chain barriers on ocean straits that have route gates */
export function getSeaGateWorldBarriers(
  db: GameDatabase,
  story: StorySaveState,
): SeaGateWorldBarrier[] {
  const routes = db.story?.seaRoutes ?? [];
  const gates = db.story?.routeGates ?? [];
  const barriers: SeaGateWorldBarrier[] = [];

  for (const route of routes) {
    const hasGate = !route.defaultUnlocked || gates.some((g) => g.routeId === route.id);
    if (!hasGate) continue;
    const fromIsl = db.islands.find((i) => i.id === route.fromIslandId);
    const toIsl = db.islands.find((i) => i.id === route.toIslandId);
    if (!fromIsl || !toIsl) continue;

    // Position the sea gate roughly 55% along the strait toward the destination island
    const t = 0.55;
    const x = fromIsl.travelPosition.x + (toIsl.travelPosition.x - fromIsl.travelPosition.x) * t;
    const z = fromIsl.travelPosition.z + (toIsl.travelPosition.z - fromIsl.travelPosition.z) * t;
    const dx = toIsl.travelPosition.x - fromIsl.travelPosition.x;
    const dz = toIsl.travelPosition.z - fromIsl.travelPosition.z;
    const yaw = Math.atan2(dx, dz);
    const evalRes = evaluateRouteGate(route.id, db, story);

    barriers.push({
      routeId: route.id,
      name: route.name,
      fromIslandId: route.fromIslandId,
      toIslandId: route.toIslandId,
      x,
      z,
      yaw,
      width: 30,
      unlocked: evalRes.canTraverse,
      reason: evalRes.reasons.join(' · ') || evalRes.gate?.unlockHint,
    });
  }

  return barriers;
}

export interface CompassWaypointGuidance {
  beatId: string;
  title: string;
  islandId: string;
  islandName: string;
  distanceMeters: number;
  cardinal: string;
  x: number;
  z: number;
}

export function getCardinalDirection(dx: number, dz: number): string {
  // In Three.js world space: -Z is North, +X is East, +Z is South, -X is West
  const angle = Math.atan2(dx, -dz); // 0 = N, PI/2 = E, PI = S, -PI/2 = W
  const deg = ((angle * 180) / Math.PI + 360) % 360;
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return dirs[Math.round(deg / 45) % 8];
}

/** Compute live distance & nautical bearing from player to the next active 3D story anchor */
export function computeActiveStoryWaypoint(
  db: GameDatabase,
  story: StorySaveState,
  playerPos: { x: number; z: number },
): CompassWaypointGuidance | null {
  const activeBeat = getActiveStoryBeat(db, story);
  if (!activeBeat) return null;
  const anchor = getBeatWorldAnchor(db, activeBeat);
  if (!anchor) return null;
  const island = db.islands.find((i) => i.id === anchor.islandId);
  const dx = anchor.x - playerPos.x;
  const dz = anchor.z - playerPos.z;
  return {
    beatId: activeBeat.id,
    title: activeBeat.title,
    islandId: anchor.islandId,
    islandName: island?.name ?? anchor.islandId,
    distanceMeters: Math.round(Math.hypot(dx, dz)),
    cardinal: getCardinalDirection(dx, dz),
    x: anchor.x,
    z: anchor.z,
  };
}

/** Check whether an island has reached Feast or Resolution in its Oda arc (unlocks celebration props!) */
export function isIslandFeastActive(db: GameDatabase, story: StorySaveState, islandId: string): boolean {
  const arc = db.story?.arcs.find((a) => a.primaryIslandId === islandId);
  if (!arc) return false;
  const st = story.islandStoryStates[islandId];
  if (!st) return false;
  if (st.status === 'resolved' || st.status === 'departed') return true;
  if (story.arcOutcomes[arc.id]) return true;
  const feastBeat = db.story?.beats.find((b) => b.arcId === arc.id && b.phaseKind === 'feast');
  if (feastBeat) {
    const bState = story.beatStates[feastBeat.id]?.status;
    if (bState === 'available' || bState === 'completed') return true;
  }
  return false;
}
