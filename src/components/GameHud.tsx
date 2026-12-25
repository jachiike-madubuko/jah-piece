import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Anchor,
  BookOpen,
  Bug,
  ChevronDown,
  ChevronUp,
  Crosshair,
  Database,
  Dices,
  EyeOff,
  FlaskConical,
  Gamepad2,
  Hammer,
  Map as MapIcon,
  MoreHorizontal,
  Pause,
  RefreshCw,
  ScrollText,
  ShieldAlert,
  Ship,
  Sparkles,
  Swords,
  Users,
  Volume2,
  VolumeX,
  Wind,
  X,
} from 'lucide-react';
import { ActivePanel, getActiveCrewMember, getCurrentBountyTier, useGameStore } from '../game/store';
import { simWorld } from '../game/simState';
import { inputController } from '../game/input';
import { ControlActionId, getActionPromptBadge } from '../game/controlBindings';
import { computeDynamicHudVisibility, getStealthReadout } from '../game/uiPreferences';
import { soundFx } from '../game/audio';
import { ControlsRemapperModal } from './ControlsRemapperModal';
import { TutorialMissionTrackerCard } from './TutorialOverlay';
import { resolveFightingStyle } from '../data/schema';
import {
  BOSS_ENCOUNTER_SPECS,
  BOSS_ULTIMATE_STYLES,
  computeBossDodgeProfile,
} from '../game/bossEncounter';
import {
  computeDodgeProfile,
  createInitialClassResource,
  getFighterAttackSlots,
} from '../game/openWorldCombat';
import { getFighterWoundState } from '../game/arenaMechanics';
import {
  ClassResourceWidget,
  ClassStyleIdentityRow,
  STATUS_BADGE_STYLES,
} from './ClassStyleWidgets';
import { ODA_PHASE_LABELS, getActiveStoryBeat } from '../game/storyEngine';
import {
  AudioSoundscapeId,
  BOSS_ARCHETYPES,
  BossArchetypeId,
  COMBAT_FEEL_PRESETS,
  CombatFeelPresetId,
  SAGA2_BIOMES,
  Saga2BiomeId,
  TelegraphStyleId,
  computeActiveStoryWaypoint,
  createSaga2PreviewIsland,
  getSeaGateWorldBarriers,
} from '../game/variations';
import { evaluateEscapeTrigger } from '../game/escapeEngine';
import { SEASON_PALETTES, TINY_INTERMEDIATE_ISLETS } from '../game/worldMath';
import { createTutorialIsland } from '../game/tutorialEngine';
import {
  OCEAN_CURRENT_LANES,
  computeCrewNavalAssists,
  sampleWindAndSeaCurrent,
} from '../game/openSeaNavalEngine';
import { CompactFoldableLog } from './CompactFoldableLog';

function formatTimeOfDay(hour: number): string {
  const h = Math.floor(hour) % 24;
  const m = Math.floor((hour - Math.floor(hour)) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** Live top-right circular nautical minimap showing all 6 islands, sea gates, rival flagship, player, ship, and Navy patrol */
function MiniMapWidget({ onOpenWorldMap }: { onOpenWorldMap: () => void }) {
  const db = useGameStore((s) => s.db);
  const story = useGameStore((s) => s.story);
  const saga2Biome = useGameStore((s) => s.saga2Biome);
  const [tick, setTick] = useState(0);

  // Low-frequency 4Hz refresh for smooth minimap blips
  useEffect(() => {
    const id = window.setInterval(() => setTick((t) => (t + 1) % 1000), 250);
    return () => window.clearInterval(id);
  }, []);
  void tick;

  const islands = [...db.islands, createTutorialIsland(), createSaga2PreviewIsland(saga2Biome)];
  const seaGates = getSeaGateWorldBarriers(db, story);
  const mapScale = 0.072; // world meters -> px around center (56,56) for expanded geological Suncrest Sea archipelago
  const cx = 56;
  const cy = 56;
  const px = simWorld.playerPos.x;
  const pz = simWorld.playerPos.z;

  const toMap = (wx: number, wz: number) => ({
    x: Math.max(8, Math.min(104, cx + (wx - px) * mapScale)),
    y: Math.max(8, Math.min(104, cy + (wz - pz) * mapScale)),
  });

  const weather = useGameStore((s) => s.weather);
  const crewAssists = computeCrewNavalAssists(db.crew);
  const windSample = sampleWindAndSeaCurrent(
    simWorld.shipPos.x,
    simWorld.shipPos.z,
    simWorld.elapsedTime,
    weather,
  );
  const shipPt = toMap(simWorld.shipPos.x, simWorld.shipPos.z);
  const patrolPt = toMap(simWorld.patrolPos.x, simWorld.patrolPos.z);
  const rivalPt = toMap(simWorld.rivalPos.x, simWorld.rivalPos.z);

  return (
    <button
      type="button"
      onClick={(e) => {
        e.currentTarget.blur();
        onOpenWorldMap();
      }}
      tabIndex={-1}
      aria-label="Open Suncrest Sea World Map"
      className="pointer-events-auto relative w-[86px] h-[86px] sm:w-[112px] sm:h-[112px] rounded-full nautical-panel overflow-hidden cursor-pointer hover:border-[#f0c869] transition-colors shrink-0"
    >
      <svg viewBox="0 0 112 112" className="w-full h-full">
        {/* Ocean radar rings */}
        <circle cx="56" cy="56" r="54" fill="#0d2236" />
        <circle cx="56" cy="56" r="36" fill="none" stroke="rgba(212,162,76,0.18)" strokeWidth="1" />
        <circle cx="56" cy="56" r="18" fill="none" stroke="rgba(212,162,76,0.18)" strokeWidth="1" />
        <line x1="56" y1="2" x2="56" y2="110" stroke="rgba(212,162,76,0.12)" strokeWidth="1" />
        <line x1="2" y1="56" x2="110" y2="56" stroke="rgba(212,162,76,0.12)" strokeWidth="1" />

        {/* Navigator Upgrade: Sea Current Jetstreams & Wind Vane */}
        {crewAssists.revealsWindAndCurrents &&
          OCEAN_CURRENT_LANES.map((lane) => {
            const pts = lane.points
              .map((p) => {
                const m = toMap(p.x, p.z);
                return `${m.x.toFixed(1)},${m.y.toFixed(1)}`;
              })
              .join(' ');
            return (
              <polyline
                key={lane.id}
                points={pts}
                fill="none"
                stroke="#38e8ff"
                strokeWidth="2.2"
                strokeOpacity="0.65"
                strokeDasharray="4 2.5"
              />
            );
          })}

        {/* Tiny Intermediate Islets */}
        {TINY_INTERMEDIATE_ISLETS.map((islet) => {
          const pt = toMap(islet.travelPosition.x, islet.travelPosition.z);
          return (
            <circle
              key={islet.id}
              cx={pt.x}
              cy={pt.y}
              r={Math.max(2.1, islet.radius * mapScale)}
              fill="#d8c38d"
              fillOpacity="0.82"
              stroke="#0a1624"
              strokeWidth="0.7"
            />
          );
        })}

        {/* Major Islands (Base 5 + Saga II Frontier Preview) */}
        {islands.map((isl) => {
          const pt = toMap(isl.travelPosition.x, isl.travelPosition.z);
          const col =
            isl.id === 'stormspire-reach'
              ? SAGA2_BIOMES[saga2Biome].palette.accent
              : isl.factionControl === 'pirate-held'
                ? '#c84236'
                : isl.factionControl === 'allied'
                  ? '#2aa89c'
                  : isl.factionControl === 'navy-held'
                    ? '#3b82c4'
                    : isl.factionControl === 'contested'
                      ? '#e38c2b'
                      : '#d4a24c';
          return (
            <circle
              key={isl.id}
              cx={pt.x}
              cy={pt.y}
              r={Math.max(4.4, isl.radius * mapScale)}
              fill={col}
              stroke="#0a1624"
              strokeWidth="1"
            />
          );
        })}

        {/* Locked Ocean Sea-Gate Barrier markers */}
        {seaGates
          .filter((g) => !g.unlocked)
          .map((g) => {
            const pt = toMap(g.x, g.z);
            return (
              <line
                key={g.routeId}
                x1={pt.x - 4}
                y1={pt.y}
                x2={pt.x + 4}
                y2={pt.y}
                stroke="#ff5252"
                strokeWidth="2.2"
              />
            );
          })}

        {/* Crimson Wake / Saga II Rival Flagship blip */}
        <polygon
          points={`${rivalPt.x},${rivalPt.y - 4} ${rivalPt.x + 3.5},${rivalPt.y + 3} ${rivalPt.x - 3.5},${rivalPt.y + 3}`}
          fill="#ff6b4a"
          stroke="#fff4d6"
          strokeWidth="0.9"
        />

        {/* Navy Patrol Cutter blip */}
        <rect
          x={patrolPt.x - 3}
          y={patrolPt.y - 3}
          width="6"
          height="6"
          fill="#4ea1f5"
          stroke="#ffffff"
          strokeWidth="1"
        />

        {/* Player Ship blip */}
        <circle cx={shipPt.x} cy={shipPt.y} r="3.5" fill="#f2cf72" stroke="#102030" strokeWidth="1" />

        {/* Player Center Marker */}
        <polygon points="56,50 60,60 56,57 52,60" fill="#ffffff" stroke="#0c1a27" strokeWidth="0.8" />

        {/* Cardinal N & Navigator Wind Readout */}
        <text x="56" y="12" textAnchor="middle" fill="#e7be5d" fontSize="9" fontWeight="700">
          N
        </text>
        {crewAssists.revealsWindAndCurrents && (
          <text x="56" y="105" textAnchor="middle" fill="#38e8ff" fontSize="7.5" fontWeight="700">
            W:{windSample.windCardinal} {windSample.windSpeedKnots}k
          </text>
        )}
      </svg>
    </button>
  );
}

export function GameHud() {
  const phase = useGameStore((s) => s.phase);
  const activePanel = useGameStore((s) => s.activePanel);
  const setActivePanel = useGameStore((s) => s.setActivePanel);
  const dockCollapsed = useGameStore((s) => s.dockCollapsed);
  const toggleDockCollapsed = useGameStore((s) => s.toggleDockCollapsed);
  const muted = useGameStore((s) => s.muted);
  const toggleMuted = useGameStore((s) => s.toggleMuted);
  const pauseGame = useGameStore((s) => s.pauseGame);

  const db = useGameStore((s) => s.db);
  const gold = useGameStore((s) => s.gold);
  const bounty = useGameStore((s) => s.bounty);
  const ship = useGameStore((s) => s.ship);
  const isSailing = useGameStore((s) => s.isSailing);
  const hudMode = useGameStore((s) => s.hudMode);
  const hudSpeedKnots = useGameStore((s) => s.hudSpeedKnots);
  const hudStamina = useGameStore((s) => s.hudStamina);
  const hudMaxStamina = useGameStore((s) => s.hudMaxStamina);
  const currentIslandId = useGameStore((s) => s.currentIslandId);
  const currentZoneName = useGameStore((s) => s.currentZoneName);
  const currentSeason = useGameStore((s) => s.currentSeason);
  const islandStealthCover = useGameStore((s) => s.islandStealthCover);
  const stealthAlertLevel = useGameStore((s) => s.stealthAlertLevel);
  const nearbyPrompt = useGameStore((s) => s.nearbyPrompt);
  const lockOnEnabled = useGameStore((s) => s.lockOnEnabled);
  const lockedTargetId = useGameStore((s) => s.lockedTargetId);
  const lockedTargetLabel = useGameStore((s) => s.lockedTargetLabel);
  const combatMode = useGameStore((s) => s.combatMode);
  const activeCrewId = useGameStore((s) => s.activeCrewId);
  const companionStatuses = useGameStore((s) => s.companionStatuses);
  const openWorldFight = useGameStore((s) => s.openWorldFight);
  const timeOfDay = useGameStore((s) => s.timeOfDay);
  const weather = useGameStore((s) => s.weather);
  const toasts = useGameStore((s) => s.toasts);
  const unreadCrewAiCount = useGameStore((s) => s.unreadCrewAiCount);
  const activityLogCount = useGameStore((s) => s.activityLog.length);

  const boardOrDisembarkShip = useGameStore((s) => s.boardOrDisembarkShip);
  const dockAtNearestIsland = useGameStore((s) => s.dockAtNearestIsland);
  const toggleTargetLock = useGameStore((s) => s.toggleTargetLock);
  const cycleLockOnTarget = useGameStore((s) => s.cycleLockOnTarget);
  const toggleCombatMode = useGameStore((s) => s.toggleCombatMode);
  const setActiveCrewMember = useGameStore((s) => s.setActiveCrewMember);
  const openWorldAttack = useGameStore((s) => s.openWorldAttack);
  const openWorldTeamCombo = useGameStore((s) => s.openWorldTeamCombo);
  const openWorldDodge = useGameStore((s) => s.openWorldDodge);
  const openWorldFlee = useGameStore((s) => s.openWorldFlee);
  const triggerBossUltimate = useGameStore((s) => s.triggerBossUltimate);
  const bossRetryPrompt = useGameStore((s) => s.bossRetryPrompt);
  const retryBossEncounter = useGameStore((s) => s.retryBossEncounter);
  const dismissBossRetryModal = useGameStore((s) => s.dismissBossRetryModal);
  const triggerNearbyInteraction = useGameStore((s) => s.triggerNearbyInteraction);
  const story = useGameStore((s) => s.story);

  // Version 3 Live Variations Switcher state & actions
  const combatFeelPreset = useGameStore((s) => s.combatFeelPreset);
  const audioSoundscape = useGameStore((s) => s.audioSoundscape);
  const bossArchetype = useGameStore((s) => s.bossArchetype);
  const telegraphStyle = useGameStore((s) => s.telegraphStyle);
  const saga2Biome = useGameStore((s) => s.saga2Biome);
  const variationsBarOpen = useGameStore((s) => s.variationsBarOpen);
  const setCombatFeelPreset = useGameStore((s) => s.setCombatFeelPreset);
  const setAudioSoundscape = useGameStore((s) => s.setAudioSoundscape);
  const setBossArchetype = useGameStore((s) => s.setBossArchetype);
  const setTelegraphStyle = useGameStore((s) => s.setTelegraphStyle);
  const setSaga2Biome = useGameStore((s) => s.setSaga2Biome);
  const toggleVariationsBar = useGameStore((s) => s.toggleVariationsBar);
  const spawnBossVariationTest = useGameStore((s) => s.spawnBossVariationTest);
  const teleportToSaga2Preview = useGameStore((s) => s.teleportToSaga2Preview);
  const startIslandEscape = useGameStore((s) => s.startIslandEscape);
  const spawnNearbyOpenSeaSquadron = useGameStore((s) => s.spawnNearbyOpenSeaSquadron);
  const pvpActive = useGameStore((s) => s.pvpActive);
  const pvpConfig = useGameStore((s) => s.pvpConfig);
  const rematchPvp = useGameStore((s) => s.rematchPvp);
  const exitPvpArena = useGameStore((s) => s.exitPvpArena);
  const uiPrefs = useGameStore((s) => s.uiPrefs);

  const [moreToolsOpen, setMoreToolsOpen] = useState(false);
  const [controlsOpen, setControlsOpen] = useState(false);
  const [controlSettings, setControlSettings] = useState(() => inputController.getControlSettings());
  const [activeInputDevice, setActiveInputDevice] = useState<'keyboard' | 'gamepad'>(() =>
    inputController.getActiveInputDevice(),
  );
  useEffect(() => {
    return inputController.subscribe(() => {
      setControlSettings(inputController.getControlSettings());
      setActiveInputDevice(inputController.getActiveInputDevice());
    });
  }, []);
  const promptBadge = (actionId: ControlActionId) =>
    getActionPromptBadge(controlSettings, actionId, activeInputDevice);
  const [waypointTick, setWaypointTick] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setWaypointTick((t) => (t + 1) % 1000), 250);
    return () => window.clearInterval(id);
  }, []);
  void waypointTick;

  const activeFighter = getActiveCrewMember(db, activeCrewId);
  const activeBossRuntime = openWorldFight?.bossEncounter ?? null;
  const activeUltimateStyleId = resolveFightingStyle(activeFighter);
  const activeUltimateSpec = BOSS_ULTIMATE_STYLES[activeUltimateStyleId];
  const attackSlots = getFighterAttackSlots(activeFighter, db.powers, db.weapons, db.classKits);
  const baseDodgeProfile = computeDodgeProfile(activeFighter.stats.speed, combatFeelPreset);
  const dodgeProfile = activeBossRuntime
    ? computeBossDodgeProfile(baseDodgeProfile)
    : baseDodgeProfile;
  const recruitedSquad = db.crew.filter((c) => c.recruited);
  const recruitedCount = recruitedSquad.length;
  const standingAlliesCount = recruitedSquad.filter(
    (c) => c.id !== activeFighter.id && c.stats.hp > 0,
  ).length;
  const tutorial = useGameStore((s) => s.tutorial);
  const tutorialIsland = createTutorialIsland();
  const saga2Island = createSaga2PreviewIsland(saga2Biome);
  const currentIsland =
    [...db.islands, tutorialIsland, saga2Island].find((i) => i.id === currentIslandId) ?? db.islands[0];
  const bountyTier = getCurrentBountyTier(db, bounty);
  const activeStoryBeat = getActiveStoryBeat(db, story);
  const activeStoryArc = activeStoryBeat
    ? db.story?.arcs.find((a) => a.id === activeStoryBeat.arcId)
    : undefined;
  const storyWaypoint = computeActiveStoryWaypoint(db, story, simWorld.playerPos);
  const escapePreview = evaluateEscapeTrigger({
    island: currentIsland,
    playerPos: { x: simWorld.playerPos.x, z: simWorld.playerPos.z },
    patrolPos: { x: simWorld.patrolPos.x, z: simWorld.patrolPos.z },
    patrolChasing: simWorld.patrolChasing,
  });

  // Delayed trailing HP bar ghost percentage
  const hpPct = Math.max(0, Math.min(100, Math.round((activeFighter.stats.hp / activeFighter.stats.maxHp) * 100)));
  const stamPct = Math.max(0, Math.min(100, Math.round((hudStamina / Math.max(1, hudMaxStamina)) * 100)));
  const ghostRef = useRef(hpPct);
  const [ghostHp, setGhostHp] = useState(hpPct);
  useEffect(() => {
    const t = window.setTimeout(() => {
      ghostRef.current = hpPct;
      setGhostHp(hpPct);
    }, 320);
    return () => window.clearTimeout(t);
  }, [hpPct]);

  if (phase !== 'playing') return null;

  const dockTabs: Array<{
    id: Exclude<ActivePanel, null>;
    label: string;
    icon: React.ReactNode;
    groupPanels?: Array<Exclude<ActivePanel, null>>;
    badge?: number;
  }> = [
    { id: 'story', label: 'Campaign', icon: <BookOpen className="w-3.5 h-3.5" /> },
    {
      id: 'crew',
      label: `Crew (${recruitedCount})`,
      icon: <Users className="w-3.5 h-3.5" />,
      badge: unreadCrewAiCount,
    },
    {
      id: 'craft',
      label: 'Ship & Gear',
      icon: <Hammer className="w-3.5 h-3.5" />,
      groupPanels: ['craft', 'inventory', 'cook', 'build'],
    },
    {
      id: 'map',
      label: 'World',
      icon: <MapIcon className="w-3.5 h-3.5" />,
      groupPanels: ['map', 'quests', 'islands'],
    },
    {
      id: 'log',
      label: activityLogCount > 0 ? `Log (${activityLogCount})` : 'Log',
      icon: <ScrollText className="w-3.5 h-3.5" />,
      badge: unreadCrewAiCount,
    },
  ];

  const controlColor =
    currentIsland.factionControl === 'pirate-held'
      ? 'text-[#f2786d]'
      : currentIsland.factionControl === 'allied'
        ? 'text-[#4fd1c5]'
        : currentIsland.factionControl === 'navy-held'
          ? 'text-[#6db3f2]'
          : currentIsland.factionControl === 'contested'
            ? 'text-[#f2b35e]'
            : 'text-[#e7be5d]';

  const hudVis = computeDynamicHudVisibility({
    hudDensity: uiPrefs.hudDensity,
    inCombat: Boolean(openWorldFight || pvpActive),
    isSailing,
    hp: activeFighter.stats.hp,
    maxHp: activeFighter.stats.maxHp,
    stamina: hudStamina,
    maxStamina: hudMaxStamina,
    hull: ship.hull,
    maxHull: ship.maxHull,
    factionControl: currentIsland.factionControl,
    stealthAlertLevel,
  });
  const stealthReadout = getStealthReadout(stealthAlertLevel, islandStealthCover);
  const cornerScaleStyle =
    uiPrefs.uiScale !== 1
      ? ({ transform: `scale(${uiPrefs.uiScale})` } as React.CSSProperties)
      : undefined;

  return (
    <div
      className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-3 sm:p-4"
      style={{ opacity: uiPrefs.hudOpacity }}
    >
      {/* TOP PERIMETER CLUSTERS */}
      <div className="flex items-start justify-between gap-2">
        {/* TOP-LEFT: Active Fighter Vitality Card + Live Squad Strip [1]-[4] + Tutorial/Campaign Stack */}
        <div
          className="flex flex-col gap-2 origin-top-left"
          style={cornerScaleStyle}
        >
          <div
            data-testid="hud-vitality-card"
            className="pointer-events-auto nautical-panel rounded-lg px-3 py-2.5 min-w-[260px] max-w-[348px] w-fit"
          >
            <div className="flex items-start justify-between gap-3 mb-1.5">
              <div className="min-w-0">
                <div
                  data-testid="hud-fighter-name"
                  className="font-display font-bold text-sm text-[#f7eed9] tracking-wide leading-tight whitespace-nowrap"
                >
                  {activeFighter.name}
                </div>
                <div className="text-xs text-[#e3b963] font-medium mt-0.5 whitespace-nowrap">
                  {pvpActive
                    ? `STR ${activeFighter.stats.strength} · SPD ${activeFighter.stats.speed} · DEF ${activeFighter.stats.defense}`
                    : `Lv.${activeFighter.level} · SPD ${activeFighter.stats.speed} · ${bountyTier.title}`}
                </div>
              </div>
              <div className="text-right shrink-0 pl-1">
                <div className="text-xs uppercase tracking-wider text-[#b4cadb] font-semibold">
                  {pvpActive ? 'TEAM A' : 'BOUNTY'}
                </div>
                <div className="font-mono-num text-sm font-bold text-[#f4c96b] whitespace-nowrap">
                  {pvpActive ? pvpConfig.format.toUpperCase() : `฿ ${bounty.toLocaleString()}`}
                </div>
              </div>
            </div>

            <div className="mb-2">
              <ClassStyleIdentityRow role={activeFighter.role} kit={attackSlots.kit} compact />
            </div>

            {/* Dynamic Disclosure for HP & Stamina bars */}
            {hudVis.showVitalsBars && (
              <div
                className={`transition-opacity duration-200 ${
                  hudVis.vitalsCalmFade ? 'opacity-75 hover:opacity-100' : 'opacity-100'
                }`}
              >
                {/* HP Bar with delayed trailing ghost bar */}
                <div className="mb-1.5">
                  <div className="flex justify-between text-xs font-mono-num text-[#efe5cf] mb-0.5">
                    <span className="uppercase tracking-wider text-[#ff9b91] font-semibold">HP</span>
                    <span>
                      {activeFighter.stats.hp} / {activeFighter.stats.maxHp}
                    </span>
                  </div>
                  <div className="relative h-2.5 rounded-sm bg-[#09131e] overflow-hidden border border-[#d4a24c]/35">
                    <div
                      className="absolute inset-y-0 left-0 bg-[#f2b66d] transition-all duration-300"
                      style={{ width: `${ghostHp}%` }}
                    />
                    <div
                      className="absolute inset-y-0 left-0 bg-[#c84236]"
                      style={{ width: `${hpPct}%` }}
                    />
                  </div>
                </div>

                {/* Stamina Bar */}
                <div className="mb-2">
                  <div className="flex justify-between text-xs font-mono-num text-[#d8e8ea] mb-0.5">
                    <span className="uppercase tracking-wider text-[#64e8dc] font-semibold">STA</span>
                    <span>
                      {hudStamina} / {hudMaxStamina}
                    </span>
                  </div>
                  <div className="h-2 rounded-sm bg-[#09131e] overflow-hidden border border-[#2aa89c]/40">
                    <div
                      className="h-full bg-[#2aa89c] transition-all duration-100"
                      style={{ width: `${stamPct}%` }}
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Compact stats footer: Gold, Hull (only when sailing or damaged), Mode */}
            <div className="flex items-center justify-between gap-2 text-xs pt-1.5 border-t border-[#d4a24c]/20 font-mono-num">
              {pvpActive ? (
                <>
                  <span className="text-[#64e8dc] font-semibold">PvP Sandbox</span>
                  <span className="text-[#f2cf72]">
                    {COMBAT_FEEL_PRESETS[combatFeelPreset].label}
                  </span>
                </>
              ) : (
                <>
                  <span className="text-[#f2cf72] font-semibold">{gold}G</span>
                  {hudVis.showHullStat && (
                    <span className="text-[#b8d8e8]">
                      Hull {ship.hull}/{ship.maxHull}
                    </span>
                  )}
                  <span className="uppercase text-xs px-2 py-0.5 rounded bg-[#1b334a] text-[#f5ebd6] font-sans font-semibold">
                    {isSailing ? `${hudSpeedKnots} kt` : hudMode}
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Live Recruited Squad Strip [1]-[4] for instant click or hotkey swap */}
          {recruitedSquad.length > 1 && (
            <div
              data-testid="live-squad-strip"
              className="pointer-events-auto nautical-panel rounded-lg p-1.5 min-w-[260px] max-w-[330px] w-full grid grid-cols-2 sm:flex sm:flex-col gap-1"
            >
              {recruitedSquad.slice(0, 4).map((member, idx) => {
                const isSelected = member.id === activeFighter.id;
                const isKo = member.stats.hp <= 0;
                const compState = companionStatuses[member.id] ?? (isSailing ? 'deck' : 'roam');
                const statusLabel = isSelected
                  ? 'ACTIVE'
                  : isKo
                    ? 'KO'
                    : compState === 'split_mission'
                      ? 'SPLIT'
                      : compState === 'returning'
                        ? 'RETURN'
                        : compState === 'gather'
                          ? 'GATHER'
                          : compState === 'combat'
                            ? 'FIGHT'
                            : compState === 'deck'
                              ? 'DECK'
                              : 'ROAM';
                const statusTone = isSelected
                  ? 'text-[#f4c96b]'
                  : isKo
                    ? 'text-[#f2786d]'
                    : compState === 'split_mission'
                      ? 'text-[#f59e0b]'
                      : compState === 'returning'
                        ? 'text-[#38bdf8]'
                        : compState === 'gather'
                          ? 'text-[#f2cf72]'
                          : compState === 'combat'
                            ? 'text-[#3be3cf]'
                            : 'text-[#9ec7d8]';
                const mHpPct = Math.max(0, Math.min(100, Math.round((member.stats.hp / member.stats.maxHp) * 100)));

                return (
                  <button
                    key={member.id}
                    type="button"
                    tabIndex={-1}
                    data-testid={`squad-slot-${idx + 1}`}
                    disabled={isKo}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      setActiveCrewMember(member.id);
                    }}
                    title={`Press [${idx + 1}] or click to control ${member.name} (SPD ${member.stats.speed})`}
                    className={`rounded px-1.5 py-1 text-left transition-colors border cursor-pointer ${
                      isSelected
                        ? 'bg-[#2a1d1c] border-[#f4c96b]'
                        : isKo
                          ? 'bg-[#131c26] border-[#3d4d5e]/40 opacity-55 cursor-not-allowed'
                          : 'bg-[#102336] border-[#d4a24c]/25 hover:border-[#3be3cf]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 text-[10px]">
                      <span className="font-semibold text-[#f7eed9] truncate">
                        <span className="font-mono-num text-[#d4a24c] mr-1">
                          [{promptBadge((`crewSlot${idx + 1}`) as ControlActionId)}]
                        </span>
                        {member.name.split(' ')[0]}
                      </span>
                      <span className={`font-mono-num text-[9px] font-bold ${statusTone}`}>
                        {statusLabel}
                      </span>
                    </div>
                    <div className="h-1 rounded-xs bg-[#09131e] overflow-hidden mt-0.5">
                      <div
                        className={`h-full ${isSelected ? 'bg-[#e05246]' : 'bg-[#2aa89c]'}`}
                        style={{ width: `${mHpPct}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* Live 3D Story Compass Waypoint (Physical travel auto-triggers at anchor; click opens Chronicle) */}
          {!pvpActive && !tutorial.active && activeStoryBeat && storyWaypoint && !openWorldFight && !activePanel && (
            <button
              type="button"
              tabIndex={-1}
              data-testid="hud-campaign-tracker"
              onClick={(e) => {
                e.currentTarget.blur();
                setActivePanel('story');
              }}
              className="hidden sm:block pointer-events-auto nautical-panel rounded-lg px-3 py-2 min-w-[260px] max-w-[330px] w-full text-left hover:border-[#f4c96b] cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2 text-xs font-mono-num uppercase tracking-wider text-[#e3b963]">
                <span className="truncate">
                  {activeStoryArc ? `Arc 0${activeStoryArc.order}` : 'Campaign'} ·{' '}
                  {ODA_PHASE_LABELS[activeStoryBeat.phaseKind]}
                </span>
                <span className="text-[#64e8dc] font-bold shrink-0">
                  {storyWaypoint.distanceMeters}m {storyWaypoint.cardinal}
                </span>
              </div>
              <div className="font-display font-bold text-sm text-[#f7eed9] truncate mt-0.5">
                {activeStoryBeat.title}
              </div>
              <div className="text-xs text-[#b8d4e6] truncate mt-0.5">
                Head to {storyWaypoint.islandName} beacon to trigger
              </div>
            </button>
          )}

          {/* Flex-stacked Tutorial Mission Tracker (never collides with Live Squad Strip) */}
          <TutorialMissionTrackerCard />
        </div>

        {/* TOP-RIGHT: PvP Arena Control Strip OR Campaign Island Location Badge & Circular Minimap */}
        {pvpActive ? (
          <div
            data-testid="pvp-hud-bar"
            className="flex flex-col items-end gap-1.5 pointer-events-auto"
          >
            <div className="nautical-panel rounded-lg px-3 py-1.5 flex flex-wrap items-center justify-end gap-2 border-[#4fd1c5]/70">
              <div className="flex items-center gap-1.5 text-[11px] font-display font-bold uppercase tracking-wider text-[#f4c96b]">
                <Swords className="w-3.5 h-3.5 text-[#4fd1c5]" />
                <span>PVP {pvpConfig.format.toUpperCase()}</span>
                <span className="text-[#5e7488]">·</span>
                <span className="text-[#4fd1c5]">Open-World</span>
              </div>

              <div className="flex items-center gap-1 border-l border-[#d4a24c]/30 pl-2">
                {(['balanced', 'anime_brawl', 'heavy_tactical'] as CombatFeelPresetId[]).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    tabIndex={-1}
                    data-testid={`pvp-live-feel-${preset}`}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      setCombatFeelPreset(preset);
                    }}
                    className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase cursor-pointer border transition-colors whitespace-nowrap ${
                      combatFeelPreset === preset
                        ? 'bg-[#6b4616] text-[#fff4d4] border-[#f4c96b]'
                        : 'bg-[#102234] text-[#9eb4c7] border-[#284059] hover:text-[#f7eed9]'
                    }`}
                  >
                    {preset === 'balanced' ? 'Balanced' : preset === 'anime_brawl' ? 'Anime' : 'Heavy'}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-1.5">
              <button
                type="button"
                tabIndex={-1}
                data-testid="combat-mode-toggle"
                onClick={(e) => {
                  e.currentTarget.blur();
                  toggleCombatMode();
                }}
                className="h-8 px-2.5 rounded-md nautical-panel flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#4fd1c5] border-[#2aa89c] hover:border-[#7ef0e4] cursor-pointer whitespace-nowrap"
              >
                <Dices className="w-3.5 h-3.5" />
                <span>Switch to D&amp;D</span>
              </button>

              <button
                type="button"
                tabIndex={-1}
                data-testid="lock-on-toggle"
                onClick={(e) => {
                  e.currentTarget.blur();
                  toggleTargetLock();
                }}
                className={`h-8 px-2.5 rounded-md nautical-panel flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider cursor-pointer transition-colors whitespace-nowrap ${
                  lockOnEnabled
                    ? 'bg-[#c84236] text-[#fff6e5] border-[#f4c96b]'
                    : 'text-[#e8dcc2] hover:border-[#f0c869]'
                }`}
              >
                <Crosshair className="w-3.5 h-3.5" />
                <span>Lock: {lockOnEnabled ? 'ON' : 'OFF'}</span>
              </button>

              <button
                type="button"
                tabIndex={-1}
                data-testid="pvp-hud-rematch-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  rematchPvp();
                }}
                className="h-8 px-2.5 rounded-md nautical-panel flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-[#f4c96b] hover:border-[#f4c96b] cursor-pointer whitespace-nowrap"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Rematch</span>
              </button>

              <button
                type="button"
                tabIndex={-1}
                data-testid="pvp-hud-controls-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  setControlsOpen(true);
                }}
                className="h-8 px-2.5 rounded-md nautical-panel flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-[#4fd1c5] hover:border-[#4fd1c5] cursor-pointer whitespace-nowrap"
              >
                <Gamepad2 className="w-3.5 h-3.5" />
                <span>Controls</span>
              </button>

              <button
                type="button"
                tabIndex={-1}
                data-testid="pvp-hud-setup-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  exitPvpArena(true);
                }}
                className="h-8 px-2.5 rounded-md nautical-panel text-[11px] font-bold uppercase tracking-wider text-[#e8dcc2] hover:border-[#4fd1c5] cursor-pointer whitespace-nowrap"
              >
                Setup
              </button>

              <button
                type="button"
                tabIndex={-1}
                data-testid="pvp-hud-exit-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  exitPvpArena(false);
                }}
                className="h-8 px-2.5 rounded-md nautical-panel text-[11px] font-bold uppercase tracking-wider text-[#ff8a80] border-[#c84236]/60 hover:border-[#ff8a80] cursor-pointer whitespace-nowrap"
              >
                Exit
              </button>
            </div>
          </div>
        ) : (
        <div className="flex items-start gap-2.5 origin-top-right" style={cornerScaleStyle}>
          <div className="hidden sm:flex flex-col items-end gap-1.5">
            <div
              data-testid="hud-island-badge"
              className="nautical-panel rounded-lg px-3.5 py-2 text-right pointer-events-auto"
            >
              <div className="flex items-baseline justify-end gap-1.5">
                <span className="font-display font-bold text-sm text-[#f7eed9] tracking-wide">
                  {currentIsland.name}
                </span>
                <span aria-hidden="true" className="text-[#9bb4c9] text-xs">·</span>
                <span className="text-xs text-[#d3e3f0] max-w-[220px] truncate">
                  {currentZoneName}
                </span>
              </div>
              <div className="flex items-center justify-end gap-1.5 text-xs font-mono-num mt-0.5">
                <span style={{ color: SEASON_PALETTES[currentSeason].accent }}>
                  {SEASON_PALETTES[currentSeason].label.split(' ')[0]}
                </span>
                <span aria-hidden="true" className="text-[#9bb4c9]">·</span>
                <span className={`uppercase font-semibold ${controlColor}`}>
                  {currentIsland.factionControl}
                </span>
                {hudVis.showStealthReadout && (
                  <>
                    <span aria-hidden="true" className="text-[#9bb4c9]">·</span>
                    <span
                      data-testid="hud-stealth-status"
                      className={`inline-flex items-center gap-1 font-semibold ${stealthReadout.textClass}`}
                    >
                      {stealthReadout.iconKind === 'spotted' ? (
                        <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                      ) : stealthReadout.iconKind === 'cautious' ? (
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      ) : (
                        <EyeOff className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span>{stealthReadout.formatted}</span>
                    </span>
                  </>
                )}
                <span aria-hidden="true" className="text-[#9bb4c9]">·</span>
                <span className="text-[#c3d7e6]">
                  {formatTimeOfDay(timeOfDay)} {weather !== 'clear' ? `· ${weather}` : ''}
                </span>
              </div>
              {(lockedTargetLabel || (!isSailing && escapePreview.shouldTrigger)) && (
                <div className="text-xs font-mono-num font-semibold text-[#ff9389] mt-0.5">
                  {lockedTargetLabel ? `Locked: ${lockedTargetLabel}` : 'Departure Risk: Navy Escape'}
                </div>
              )}
            </div>

            {/* Utility Controls: Combat Mode & Lock-On surface dynamically in combat or Full HUD mode */}
            <div className="flex items-center gap-1.5 pointer-events-auto">
              {hudVis.showCombatModeUtilityButtons && (
                <>
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="combat-mode-toggle"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      soundFx.playUiConfirm();
                      toggleCombatMode();
                    }}
                    title="Switch between Open-World Free-Roam & Turn-Based Combat"
                    className={`h-8 px-2.5 rounded-md nautical-panel flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider cursor-pointer ${
                      combatMode === 'open-world'
                        ? 'text-[#f4c96b] border-[#d4a24c]'
                        : 'text-[#64e8dc] border-[#2aa89c]'
                    }`}
                  >
                    <Swords className="w-3.5 h-3.5" />
                    <span>{combatMode === 'open-world' ? 'Open-World' : 'Turn-Based'}</span>
                  </button>

                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="lock-on-toggle"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      soundFx.playUiConfirm();
                      toggleTargetLock();
                    }}
                    aria-label="Toggle Lock-On Mode"
                    title={`Lock-On Mode [${promptBadge('aimToggle')}]`}
                    className={`h-8 px-2.5 rounded-md nautical-panel flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider cursor-pointer ${
                      lockOnEnabled
                        ? 'bg-[#c84236] text-[#fff6e5] border-[#f4c96b]'
                        : 'text-[#e8dcc2] hover:border-[#f0c869]'
                    }`}
                  >
                    <Crosshair className="w-3.5 h-3.5" />
                    <span>Lock-On: {lockOnEnabled ? 'ON' : 'OFF'}</span>
                  </button>
                </>
              )}

              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  toggleMuted();
                }}
                aria-label={muted ? 'Unmute Audio' : 'Mute Audio'}
                title="Mute / Unmute"
                className="w-8 h-8 rounded-md nautical-panel flex items-center justify-center text-[#e8dcc2] hover:border-[#f0c869] cursor-pointer"
              >
                {muted ? <VolumeX className="w-4 h-4 text-[#f2786d]" /> : <Volume2 className="w-4 h-4" />}
              </button>
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  pauseGame();
                }}
                aria-label="Pause Game"
                title="Pause [Esc]"
                className="w-8 h-8 rounded-md nautical-panel flex items-center justify-center text-[#e8dcc2] hover:border-[#f0c869] cursor-pointer"
              >
                <Pause className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Mobile compact controls + minimap */}
          <div className="flex flex-col items-end gap-1.5">
            <div className="flex sm:hidden items-center gap-1 pointer-events-auto">
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  toggleCombatMode();
                }}
                aria-label="Toggle Combat Mode"
                className="h-8 px-2 rounded-md nautical-panel text-[10px] font-bold uppercase text-[#f4c96b]"
              >
                {combatMode === 'open-world' ? 'OW' : 'TB'}
              </button>
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  toggleTargetLock();
                }}
                aria-label="Toggle Lock-On"
                className={`h-8 px-2 rounded-md nautical-panel flex items-center gap-1 text-[10px] font-bold ${
                  lockOnEnabled ? 'bg-[#c84236] text-[#fff6e5] border-[#f4c96b]' : 'text-[#e8dcc2]'
                }`}
              >
                <Crosshair className="w-3.5 h-3.5" />
                <span>{lockOnEnabled ? 'ON' : 'OFF'}</span>
              </button>
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  pauseGame();
                }}
                aria-label="Pause Game"
                className="w-8 h-8 rounded-md nautical-panel flex items-center justify-center text-[#e8dcc2]"
              >
                <Pause className="w-4 h-4" />
              </button>
            </div>
            <MiniMapWidget onOpenWorldMap={() => setActivePanel('map')} />
          </div>
        </div>
        )}
      </div>

      {/* OPEN-WORLD FREE-ROAM COMBAT ENEMY STRIP & DICE ROLL FEED */}
      {openWorldFight && !activePanel && (
        <>
          {/* Top-center compact enemy health bars / Boss Encounter Header & dodge telegraph warning */}
          <div
            className={`fixed left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-1.5 pointer-events-auto w-[94vw] sm:w-auto sm:max-w-[44vw] ${
              recruitedSquad.length > 1 ? 'top-[224px] sm:top-3' : 'top-[174px] sm:top-3'
            }`}
          >
            {activeBossRuntime && (() => {
              const bossEnemy = openWorldFight.enemies.find((e) => e.isBoss);
              if (!bossEnemy || bossEnemy.hp <= 0) return null;
              const bossSpec = BOSS_ENCOUNTER_SPECS[activeBossRuntime.specId];
              const phaseSpec = bossSpec?.phases[activeBossRuntime.phaseIndex - 1];
              const hpPct = Math.max(0, Math.min(100, Math.round((bossEnemy.hp / bossEnemy.maxHp) * 100)));
              const staggerPct = Math.max(
                0,
                Math.min(100, Math.round((activeBossRuntime.staggerGauge / Math.max(1, activeBossRuntime.staggerMax)) * 100)),
              );
              const isBroken = activeBossRuntime.breakWindowRemaining > 0;
              const activeTel = activeBossRuntime.activeTelegraph;
              const activeTelSegDur = activeTel
                ? activeTel.segment === 'windup'
                  ? activeTel.windupDuration
                  : activeTel.segment === 'active'
                    ? activeTel.activeDuration
                    : activeTel.recoveryDuration
                : 0;
              const activeTelRemaining = activeTel ? Math.max(0, activeTelSegDur - activeTel.elapsed) : 0;
              const phaseBarColor =
                activeBossRuntime.phaseIndex === 3
                  ? 'bg-gradient-to-r from-[#dc2626] via-[#f59e0b] to-[#fde047]'
                  : activeBossRuntime.phaseIndex === 2
                    ? 'bg-[#f59e0b]'
                    : 'bg-[#e05246]';
              return (
                <div
                  data-testid="ow-boss-banner"
                  className="nautical-panel rounded-lg px-3.5 py-2 w-[320px] sm:w-[468px] border border-[#f4c96b]/70 shadow-lg"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={() => {
                        useGameStore.setState({
                          lockOnEnabled: true,
                          lockedTargetId: bossEnemy.id,
                          lockedTargetLabel: bossEnemy.name,
                        });
                      }}
                      className="flex items-center gap-1.5 text-left cursor-pointer"
                    >
                      <span
                        data-testid="ow-boss-phase-badge"
                        className={`px-1.5 py-0.5 rounded-xs font-mono-num text-[10px] font-bold uppercase ${
                          activeBossRuntime.phaseIndex === 3
                            ? 'bg-[#7f1d1d] text-[#fef08a] border border-[#facc15]'
                            : activeBossRuntime.phaseIndex === 2
                              ? 'bg-[#78350f] text-[#fde68a] border border-[#f59e0b]'
                              : 'bg-[#451a1a] text-[#fecaca] border border-[#ef4444]'
                        }`}
                      >
                        [P{activeBossRuntime.phaseIndex}]
                      </span>
                      <span className="font-display font-bold text-[#fff5dd] truncate max-w-[260px]">
                        {bossEnemy.name}
                      </span>
                    </button>
                    <span className="font-mono-num text-[10px] text-[#f4c96b]">
                      {phaseSpec?.name ?? `Phase ${activeBossRuntime.phaseIndex}`} · AC{' '}
                      {Math.max(1, bossEnemy.defense - (isBroken ? activeBossRuntime.defenseShred : 0))}
                    </span>
                  </div>

                  {/* Boss HP Bar */}
                  <div className="h-2.5 rounded-sm bg-[#09131e] overflow-hidden mt-1.5 border border-[#d4a24c]/30">
                    <div
                      className={`h-full transition-all duration-100 ${phaseBarColor}`}
                      style={{ width: `${hpPct}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[10px] font-mono-num text-[#d8cbb0] mt-0.5">
                    <span>
                      {Math.ceil(bossEnemy.hp)} / {bossEnemy.maxHp} HP ({hpPct}%)
                    </span>
                    <span className="text-[#9ec7d8]">
                      Poise {Math.round(activeBossRuntime.staggerGauge)}/{activeBossRuntime.staggerMax}
                    </span>
                  </div>

                  {/* Boss Poise / Stagger Gauge or BREAK! Banner */}
                  {isBroken ? (
                    <div
                      data-testid="ow-boss-break-banner"
                      className="mt-1.5 px-2 py-1 rounded bg-[#0c3d47] border border-[#38bdf8] text-[#e0f2fe] text-[10.5px] font-mono-num font-bold uppercase tracking-wider flex items-center justify-between"
                    >
                      <span>BREAK! 1.75× DMG · -4 DEF</span>
                      <span>{activeBossRuntime.breakWindowRemaining.toFixed(1)}s</span>
                    </div>
                  ) : (
                    <div className="h-1.5 rounded-sm bg-[#09131e] overflow-hidden mt-1">
                      <div
                        data-testid="ow-boss-stagger-bar"
                        className="h-full bg-[#38bdf8] transition-all duration-100"
                        style={{ width: `${staggerPct}%` }}
                      />
                    </div>
                  )}

                  {/* Active Boss Telegraph / Punish Cue */}
                  {activeTel && (
                    <div
                      data-testid="ow-boss-telegraph-cue"
                      className={`mt-1.5 px-2 py-1 rounded text-[10px] font-mono-num font-bold flex items-center justify-between gap-2 border ${
                        activeTel.segment === 'recovery'
                          ? 'bg-[#0f3632] border-[#2dd4bf] text-[#ccfbf1]'
                          : activeTel.segment === 'active'
                            ? 'bg-[#6b1414] border-[#ff5b49] text-[#ffe4e6]'
                            : 'bg-[#4f260c] border-[#f59e0b] text-[#fef3c7]'
                      }`}
                    >
                      <span className="leading-snug">
                        {activeTel.segment === 'recovery'
                          ? `PUNISH WINDOW! (${activeTel.name})`
                          : `${activeTel.name.toUpperCase()} — ${activeTel.counterplayHint.replace('[U/Ctrl]', `[${promptBadge('dodge')}]`)}`}
                      </span>
                      <span className="shrink-0">{activeTelRemaining.toFixed(1)}s</span>
                    </div>
                  )}
                </div>
              );
            })()}

            {activeBossRuntime?.arena.playerOutsideSoftTether && (
              <div
                data-testid="ow-boss-tether-warning"
                className="px-3 py-1 rounded bg-[#5c2b0e]/95 border border-[#f59e0b] text-[#fef3c7] text-[11px] font-display font-bold uppercase tracking-wider shadow-md"
              >
                Return to the Arena
              </div>
            )}

            {(!activeBossRuntime || openWorldFight.enemies.filter((e) => e.hp > 0 && !e.isBoss).length > 0) && (
            <div className="nautical-panel rounded-lg px-2 py-1.5 flex flex-wrap items-center justify-center gap-1.5">
              {openWorldFight.enemies.map((e) => {
                if (e.hp <= 0) return null;
                if (activeBossRuntime && e.isBoss) return null;
                const isLocked = lockOnEnabled && lockedTargetId === e.id;
                const pct = Math.max(0, Math.round((e.hp / e.maxHp) * 100));
                const wound = getFighterWoundState(e.hp, e.maxHp);
                return (
                  <button
                    key={e.id}
                    type="button"
                    tabIndex={-1}
                    onClick={() => {
                      useGameStore.setState({
                        lockOnEnabled: true,
                        lockedTargetId: e.id,
                        lockedTargetLabel: e.name,
                      });
                    }}
                    className={`rounded px-2 py-1 text-left min-w-[116px] max-w-[168px] cursor-pointer transition-colors border ${
                      e.telegraphTimer > 0
                        ? 'bg-[#5c1614] border-[#ff5b49]'
                        : isLocked
                          ? 'bg-[#281b20] border-[#f4c96b]'
                          : 'bg-[#102133] border-[#d4a24c]/30 hover:border-[#f0c869]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-[#f7eed9] truncate max-w-[160px]">
                        {e.isBoss ? `[P${e.bossPhase ?? 1}] ` : ''}
                        {e.name}
                      </span>
                      <span className="font-mono-num text-[#f2b35e]">AC {e.defense}</span>
                    </div>
                    <div className="h-2 rounded-sm bg-[#09131e] overflow-hidden mt-1">
                      <div
                        className={`h-full transition-all duration-100 ${
                          e.isBoss && e.bossPhase === 2 ? 'bg-[#f59e0b]' : 'bg-[#e05246]'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2 text-xs font-mono-num text-[#e6dac3] mt-0.5">
                      <span>
                        {Math.ceil(e.hp)}/{e.maxHp} HP
                      </span>
                      {e.telegraphTimer > 0 ? (
                        <span className="text-[#ff9185] font-bold truncate max-w-[125px]">
                          {e.isBoss && e.telegraphAttackName ? e.telegraphAttackName : 'DODGE!'}
                        </span>
                      ) : (wound.tier === 'bloodied' || wound.tier === 'critical') ? (
                        <span
                          className="font-bold uppercase tracking-wider px-1.5 rounded-xs"
                          style={{
                            color: '#fff',
                            backgroundColor: wound.badgeColor,
                          }}
                        >
                          {wound.label}
                        </span>
                      ) : null}
                    </div>
                    {(e.statuses.length > 0 || (e.activeBuffs?.length ?? 0) > 0) && (
                      <div className="flex flex-wrap items-center gap-1 mt-1">
                        {e.statuses.map((st) => {
                          const meta = STATUS_BADGE_STYLES[st.id];
                          return (
                            <span
                              key={st.id}
                              className={`px-1.5 py-0.5 rounded-xs border text-xs font-mono-num font-bold ${meta.cls}`}
                            >
                              {meta.label} {st.timeLeft.toFixed(0)}s
                            </span>
                          );
                        })}
                        {(e.activeBuffs ?? []).map((buff) => (
                          <span
                            key={buff.kind}
                            className="px-1.5 py-0.5 rounded-xs border text-xs font-mono-num font-bold text-[#0b1521]"
                            style={{
                              backgroundColor: buff.color,
                              borderColor: '#ffffffaa',
                            }}
                          >
                            {buff.label} {Math.ceil(buff.timeLeft)}s
                          </span>
                        ))}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
            )}
            {openWorldFight.isPvpArena && (openWorldFight.powerUps?.length ?? 0) > 0 && (
              <div
                data-testid="ow-arena-powerups-badge"
                className="px-2.5 py-0.5 rounded bg-[#0f1f30]/92 border border-[#facc15]/60 text-[10px] font-mono-num font-bold text-[#fef08a] flex items-center gap-1 shadow-md"
              >
                <Sparkles className="w-3 h-3 text-[#facc15]" />
                <span>
                  {openWorldFight.powerUps?.length} Arena Power-Up
                  {openWorldFight.powerUps?.length === 1 ? '' : 's'} Active
                </span>
              </div>
            )}
          </div>

          {/* Right-side Foldable Open-World Dice Log (folded to 1 line by default) */}
          <div className="hidden md:block fixed right-4 top-40 z-20">
            <CompactFoldableLog
              title="Free-Roam Dice Log"
              testId="ow-dice-log"
              maxWidthClass="w-[275px]"
              items={[...openWorldFight.diceFeed].reverse().map((entry) => ({
                id: entry.id,
                tag: (entry.actorName ?? 'Crew').split(' ')[0],
                text: `${entry.label ?? 'Action'} · ${entry.detail ?? ''}`,
                tone: entry.isCrit
                  ? 'gold'
                  : entry.label === 'PERFECT DODGE'
                    ? 'teal'
                    : entry.isMiss
                      ? 'muted'
                      : 'crimson',
              }))}
            />
          </div>
        </>
      )}

      {/* CENTER-OF-GAZE COMBAT ARC: Keeps urgent Dodge pips, Low-Stamina & Telegraph alert near focal playfield */}
      {openWorldFight && !activePanel && !activeBossRuntime?.ultimateCutsceneActive && (
        <div
          data-testid="center-gaze-combat-arc"
          className="fixed left-1/2 bottom-[21%] -translate-x-1/2 z-20 pointer-events-none flex flex-col items-center gap-1.5"
        >
          {openWorldFight.enemies.some((e) => e.hp > 0 && e.telegraphTimer > 0) && (
            <div className="px-3 py-1 rounded bg-[#6b1414]/95 border border-[#ff8375] text-[#fff2ef] text-xs font-display font-bold uppercase tracking-wider shadow-lg flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 text-[#ffd05b]" />
              <span>Incoming Strike · Dodge [{promptBadge('dodge')}]</span>
            </div>
          )}

          <div className="flex items-center gap-2.5 px-3 py-1 rounded-md bg-[#0b1826]/86 border border-[#d4a24c]/35">
            <div className="flex items-center gap-1.5" aria-label="Dodge charges">
              {Array.from({ length: openWorldFight.maxDodgeCharges }).map((_, i) => {
                const filled = i < openWorldFight.dodgeCharges;
                return (
                  <span
                    key={i}
                    className={`inline-block w-2.5 h-2.5 rotate-45 border ${
                      filled
                        ? 'bg-[#64e8dc] border-[#b5fff6]'
                        : 'bg-transparent border-[#7f9bb3]'
                    }`}
                  />
                );
              })}
            </div>
            {stamPct < 30 && (
              <span className="text-xs font-mono-num font-bold text-[#ffd05b]">
                LOW STA {stamPct}%
              </span>
            )}
          </div>
        </div>
      )}

      {/* TOAST NOTIFICATIONS (Bottom-right upper lane during combat so Enemy Boss bars stay unobstructed) */}
      {toasts.length > 0 && (
        <div
          className={`fixed z-30 flex flex-col gap-1.5 w-[90vw] max-w-md pointer-events-none ${
            openWorldFight
              ? 'right-4 bottom-28 items-end'
              : 'left-1/2 -translate-x-1/2 top-4 items-center'
          }`}
        >
          {toasts.map((t) => {
            const accent =
              t.tone === 'crimson'
                ? 'border-[#e05246] text-[#ffd7d2]'
                : t.tone === 'teal'
                  ? 'border-[#2aa89c] text-[#d6fbf7]'
                  : t.tone === 'navy'
                    ? 'border-[#4a8fd4] text-[#d9ecff]'
                    : 'border-[#e7be5d] text-[#fdf2d6]';
            return (
              <div
                key={t.id}
                className={`nautical-panel rounded-md px-3.5 py-2 text-xs sm:text-sm font-medium border ${accent}`}
              >
                {t.text}
              </div>
            );
          })}
        </div>
      )}

      {/* BOTTOM AREA: Open-World Combat Bar + Contextual Prompt + Mobile Touch Pad + Bottom Dock */}
      <div className="flex flex-col items-center gap-2 origin-bottom" style={cornerScaleStyle}>
        {/* OPEN-WORLD FREE-ROAM ACTION BAR (Fighting-Style Kit + Resource Meter + Aim Mode + Boss Ultimate) */}
        {openWorldFight && !activePanel && !activeBossRuntime?.ultimateCutsceneActive && (
          <div className="flex flex-col items-center gap-1.5 max-w-[96vw]">
            {/* Top Combat Telemetry Strip: Class Resource, Aim Mode [R], Riposte/Brace, Charge Bar & Feedback Cue */}
            <div className="pointer-events-auto nautical-panel rounded-lg px-3 py-1.5 flex flex-wrap items-center justify-center gap-3">
              <ClassResourceWidget
                resource={
                  openWorldFight.classResources[activeFighter.id] ??
                  createInitialClassResource(attackSlots.kit)
                }
              />

              <div className="w-px h-6 bg-[#d4a24c]/25 hidden sm:block" />

              {/* Aim Mode Badge: FREE AIM [R] vs TARGET LOCK [R] + Q/E cycle */}
              <button
                type="button"
                tabIndex={-1}
                data-testid="ow-aim-mode-badge"
                onClick={(e) => {
                  e.currentTarget.blur();
                  toggleTargetLock();
                }}
                title="Toggle between Free Aim (cursor/facing) and Target Lock [R]"
                className={`px-2 py-1 rounded-sm text-[10px] font-mono-num font-bold uppercase tracking-wider border cursor-pointer transition-colors ${
                  lockOnEnabled
                    ? 'bg-[#4f1d1f] border-[#f4c96b] text-[#fff2d6]'
                    : 'bg-[#122b3d] border-[#38bdf8]/75 text-[#bae6fd]'
                }`}
              >
                {lockOnEnabled
                  ? `TARGET LOCK [${promptBadge('aimToggle')}]${lockedTargetLabel ? ` · ${lockedTargetLabel.split(' ')[0]}` : ''} · ${promptBadge('targetPrev')}/${promptBadge('targetNext')}`
                  : `FREE AIM [${promptBadge('aimToggle')}]`}
              </button>

              {openWorldFight.riposteArmed[activeFighter.id] && (
                <span className="px-2 py-0.5 rounded-sm text-[10px] font-mono-num font-bold uppercase bg-[#3b1c54] border border-[#c084fc] text-[#f3e8ff]">
                  RIPOSTE ARMED
                </span>
              )}

              {openWorldFight.bracedBuffTimer > 0 && (
                <span className="px-2 py-0.5 rounded-sm text-[10px] font-mono-num font-bold uppercase bg-[#453013] border border-[#f59e0b] text-[#fde68a]">
                  BRACED {openWorldFight.bracedBuffTimer.toFixed(1)}s
                </span>
              )}

              {(() => {
                const playerWound = getFighterWoundState(activeFighter.stats.hp, activeFighter.stats.maxHp);
                if (playerWound.tier !== 'bloodied' && playerWound.tier !== 'critical') return null;
                return (
                  <span
                    data-testid="ow-player-wound-badge"
                    className="px-2 py-0.5 rounded-sm text-[10px] font-mono-num font-bold uppercase text-white border border-white/30"
                    style={{ backgroundColor: playerWound.badgeColor }}
                  >
                    {playerWound.label}
                  </span>
                );
              })()}

              {(openWorldFight.fighterBuffs?.[activeFighter.id] ?? []).map((buff) => (
                <span
                  key={buff.kind}
                  data-testid={`ow-buff-${buff.kind}`}
                  className="px-2 py-0.5 rounded-sm text-[10px] font-mono-num font-bold uppercase text-[#09131e] border border-white/60"
                  style={{ backgroundColor: buff.color }}
                >
                  {buff.label} {Math.ceil(buff.timeLeft)}s
                </span>
              ))}

              {openWorldFight.aimFeedbackCue && openWorldFight.aimFeedbackTimer > 0 && (
                <span
                  data-testid="ow-aim-feedback-cue"
                  className="px-2 py-0.5 rounded-sm text-[10px] font-mono-num font-bold bg-[#5c1e12] border border-[#f97316] text-[#ffedd5]"
                >
                  {openWorldFight.aimFeedbackCue}
                </span>
              )}
            </div>

            {/* Active Charged Skill Progress Bar (Gilded Execution / Field Surgery Protocol) */}
            {openWorldFight.activeCharge && (
              <div
                data-testid="ow-charge-bar"
                className="pointer-events-auto nautical-panel rounded-md px-3 py-1.5 w-[280px] sm:w-[340px] border-[#f4c96b]"
              >
                <div className="flex items-center justify-between text-[10px] font-mono-num text-[#fef08a] mb-1">
                  <span className="font-bold uppercase tracking-wider">
                    Charging {openWorldFight.activeCharge.powerName}
                  </span>
                  <span>
                    {openWorldFight.activeCharge.elapsed.toFixed(1)}s /{' '}
                    {openWorldFight.activeCharge.duration.toFixed(1)}s
                  </span>
                </div>
                <div className="h-2 rounded-xs bg-[#09131e] overflow-hidden border border-[#f4c96b]/50">
                  <div
                    className="h-full bg-[#f4c96b] transition-all duration-75"
                    style={{
                      width: `${Math.min(
                        100,
                        Math.round(
                          (openWorldFight.activeCharge.elapsed /
                            Math.max(0.1, openWorldFight.activeCharge.duration)) *
                            100,
                        ),
                      )}%`,
                    }}
                  />
                </div>
              </div>
            )}

            <div
              data-testid="open-world-combat-bar"
              className="pointer-events-auto nautical-panel rounded-xl px-2.5 sm:px-3 py-2 flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 max-w-[96vw]"
            >
              {/* [J] Basic Kit Strike */}
              {(() => {
                const cd = openWorldFight.cooldowns.weapon ?? 0;
                const onCd = cd > 0.05;
                const cdPct = onCd ? Math.min(100, Math.round((cd / 0.85) * 100)) : 0;
                const basicLabel = attackSlots.jPower?.name ?? attackSlots.jWeapon.name;
                return (
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="ow-attack-btn"
                    onMouseEnter={() => {
                      simWorld.hoveredPreviewSlot = 'J';
                    }}
                    onMouseLeave={() => {
                      simWorld.hoveredPreviewSlot = null;
                    }}
                    onFocus={() => {
                      simWorld.hoveredPreviewSlot = 'J';
                    }}
                    onBlur={() => {
                      simWorld.hoveredPreviewSlot = null;
                    }}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      if (onCd) {
                        soundFx.playUiError();
                        return;
                      }
                      openWorldAttack();
                    }}
                    title={`${basicLabel} [${promptBadge('attack')}] (${attackSlots.jWeapon.name} · ${attackSlots.jWeapon.damageDice})`}
                    className={`relative overflow-hidden px-3 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer border ${
                      onCd
                        ? 'bg-[#132232] text-[#a5bccf] border-[#324a61]'
                        : 'bg-[#c84236] hover:bg-[#dc4f43] text-[#fff6e5] border-[#f4c96b]'
                    }`}
                  >
                    {onCd && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-y-0 left-0 bg-[#07111c]/65 pointer-events-none"
                        style={{ width: `${cdPct}%` }}
                      />
                    )}
                    <Swords className="w-3.5 h-3.5 relative z-10" />
                    <span className="hidden sm:inline relative z-10">{basicLabel}</span>
                    <span className="sm:hidden relative z-10">Strike</span>
                    <span className="font-mono-num text-xs opacity-95 relative z-10">
                      {onCd ? `${cd.toFixed(1)}s` : `[${promptBadge('attack')}]`}
                    </span>
                  </button>
                );
              })()}

              {/* [K] Signature 1 & [L] Signature 2 */}
              {(
                [
                  { keyLabel: 'K' as const, actionId: 'power1' as const, testId: 'ow-power-k-btn', power: attackSlots.kPower },
                  { keyLabel: 'L' as const, actionId: 'power2' as const, testId: 'ow-power-l-btn', power: attackSlots.lPower },
                ] as const
              ).map(({ keyLabel, actionId, testId, power }) => {
                if (!power) return null;
                const cd = openWorldFight.cooldowns[power.id] ?? 0;
                const maxCd = Math.max(1, power.openWorld?.cooldownSeconds ?? 4);
                const onCd = cd > 0.05;
                const cdPct = onCd ? Math.min(100, Math.round((cd / maxCd) * 100)) : 0;
                const resCost = power.openWorld?.resourceCost ?? 0;
                const curRes =
                  openWorldFight.classResources[activeFighter.id]?.value ??
                  attackSlots.kit.resource.start;
                const lackRes = resCost > 0 && curRes < resCost;
                const disabled = onCd || hudStamina < power.staminaCost || lackRes;
                return (
                  <button
                    key={power.id}
                    type="button"
                    tabIndex={-1}
                    data-testid={testId}
                    onMouseEnter={() => {
                      simWorld.hoveredPreviewSlot = keyLabel;
                    }}
                    onMouseLeave={() => {
                      simWorld.hoveredPreviewSlot = null;
                    }}
                    onFocus={() => {
                      simWorld.hoveredPreviewSlot = keyLabel;
                    }}
                    onBlur={() => {
                      simWorld.hoveredPreviewSlot = null;
                    }}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      if (disabled) {
                        soundFx.playUiError();
                        return;
                      }
                      openWorldAttack(power.id);
                    }}
                    title={`${power.name} [${promptBadge(actionId)}]: ${power.description} (${power.damageDice} · ${power.staminaCost} STA${resCost > 0 ? ` · ${resCost} ${attackSlots.kit.resource.label}` : ''})`}
                    className={`relative overflow-hidden px-2.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer border ${
                      disabled
                        ? 'bg-[#122030] text-[#9bb4c9] border-[#2e455c]'
                        : 'bg-[#1a344c] hover:bg-[#234869] text-[#f5ebd6] border-[#d4a24c]/55'
                    }`}
                  >
                    {onCd && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-y-0 left-0 bg-[#07111c]/65 pointer-events-none"
                        style={{ width: `${cdPct}%` }}
                      />
                    )}
                    <Sparkles className="w-3.5 h-3.5 text-[#f4c96b] relative z-10" />
                    <span className="hidden sm:inline relative z-10">{power.name}</span>
                    <span className="sm:hidden relative z-10">{power.name.split(' ')[0]}</span>
                    {resCost > 0 && (
                      <span className="font-mono-num text-xs px-1 rounded-xs bg-[#0d1d2e] text-[#f4c96b] relative z-10">
                        {resCost}
                      </span>
                    )}
                    <span className="font-mono-num text-xs text-[#64e8dc] relative z-10">
                      {onCd ? `${cd.toFixed(1)}s` : `[${promptBadge(actionId)}]`}
                    </span>
                  </button>
                );
              })}

              {/* [I] Fighting-Style Burst / Crew Combo */}
              {(() => {
                const combo = attackSlots.iCombo;
                const cd = Math.max(
                  openWorldFight.cooldowns['team-combo'] ?? 0,
                  openWorldFight.cooldowns[combo.id] ?? 0,
                );
                const maxCd = Math.max(1, combo.openWorld?.cooldownSeconds ?? 8);
                const onCd = cd > 0.05;
                const cdPct = onCd ? Math.min(100, Math.round((cd / maxCd) * 100)) : 0;
                const resCost = combo.openWorld?.resourceCost ?? 0;
                const curRes =
                  openWorldFight.classResources[activeFighter.id]?.value ??
                  attackSlots.kit.resource.start;
                const lackRes =
                  combo.id !== 'pwr-twin-tide-volley' && resCost > 0 && curRes < resCost;
                const isChargingThis = openWorldFight.activeCharge?.powerId === combo.id;
                const disabled = onCd || hudStamina < combo.staminaCost || lackRes || isChargingThis;
                return (
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="ow-combo-btn"
                    onMouseEnter={() => {
                      simWorld.hoveredPreviewSlot = 'I';
                    }}
                    onMouseLeave={() => {
                      simWorld.hoveredPreviewSlot = null;
                    }}
                    onFocus={() => {
                      simWorld.hoveredPreviewSlot = 'I';
                    }}
                    onBlur={() => {
                      simWorld.hoveredPreviewSlot = null;
                    }}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      if (disabled) {
                        soundFx.playUiError();
                        return;
                      }
                      openWorldTeamCombo();
                    }}
                    title={`Style Burst [${promptBadge('teamCombo')}]: ${combo.name} — ${combo.description} (${combo.staminaCost} STA${resCost > 0 ? ` · ${resCost} ${attackSlots.kit.resource.label}` : ''})`}
                    className={`relative overflow-hidden px-3 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer border ${
                      isChargingThis
                        ? 'bg-[#8a4d12] text-[#fff6e5] border-[#fef08a]'
                        : disabled
                          ? 'bg-[#181e2a] text-[#9bb4c9] border-[#364457]'
                          : 'bg-[#6b3c14] hover:bg-[#824b1b] text-[#fff3cf] border-[#f4c96b]'
                    }`}
                  >
                    {onCd && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-y-0 left-0 bg-[#07111c]/65 pointer-events-none"
                        style={{ width: `${cdPct}%` }}
                      />
                    )}
                    <Users className="w-3.5 h-3.5 text-[#f4c96b] relative z-10" />
                    <span className="hidden md:inline relative z-10">{combo.name}</span>
                    <span className="md:hidden relative z-10">Burst</span>
                    {resCost > 0 && (
                      <span className="font-mono-num text-xs px-1 rounded bg-[#2b1708] text-[#f4c96b] relative z-10">
                        {resCost}
                      </span>
                    )}
                    <span className="font-mono-num text-xs text-[#ffd97d] relative z-10">
                      {isChargingThis ? 'CHG' : onCd ? `${cd.toFixed(1)}s` : `[${promptBadge('teamCombo')}]`}
                    </span>
                  </button>
                );
              })()}

              <div className="w-px h-7 bg-[#d4a24c]/30 hidden sm:block" />

              {/* Prominent Speed-Scaled DODGE Button with Hollow vs Solid Diamond Pips & Cooldown Sweep */}
              {(() => {
                const dodgeEmpty = openWorldFight.dodgeCharges <= 0;
                const dodgeSweepPct =
                  openWorldFight.dodgeCooldownTimer > 0 && openWorldFight.dodgeCooldownDuration > 0
                    ? Math.min(
                        100,
                        Math.round(
                          (openWorldFight.dodgeCooldownTimer / openWorldFight.dodgeCooldownDuration) *
                            100,
                        ),
                      )
                    : 0;
                return (
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="ow-dodge-btn"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      if (dodgeEmpty) {
                        soundFx.playUiError();
                        return;
                      }
                      openWorldDodge();
                    }}
                    title={`High-speed Dodge [${promptBadge('dodge')}] · SPD ${activeFighter.stats.speed} grants ${dodgeProfile.maxCharges} charges & ${dodgeProfile.cooldownSeconds}s recharge`}
                    className={`relative overflow-hidden px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-2 cursor-pointer border ${
                      !dodgeEmpty
                        ? 'bg-[#134e4a] hover:bg-[#196661] text-[#d6fff9] border-[#3be3cf]'
                        : 'bg-[#10202e] text-[#a5bccf] border-[#324c63]'
                    }`}
                  >
                    {dodgeSweepPct > 0 && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-y-0 left-0 bg-[#07111c]/55 pointer-events-none"
                        style={{ width: `${dodgeSweepPct}%` }}
                      />
                    )}
                    <Wind className="w-4 h-4 text-[#64e8dc] relative z-10" />
                    <div className="text-left leading-tight relative z-10">
                      <div className="flex items-center gap-1.5">
                        <span>DODGE [{promptBadge('dodge')}]</span>
                        <span className="font-mono-num text-xs text-[#f4c96b]">
                          {openWorldFight.dodgeCharges}/{openWorldFight.maxDodgeCharges}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 mt-1">
                        {Array.from({ length: openWorldFight.maxDodgeCharges }).map((_, i) => (
                          <span
                            key={i}
                            className={`inline-block w-2 h-2 rotate-45 border ${
                              i < openWorldFight.dodgeCharges
                                ? 'bg-[#64e8dc] border-[#b5fff6]'
                                : 'bg-transparent border-[#7f9bb3]'
                            }`}
                          />
                        ))}
                        <span className="font-mono-num text-xs text-[#c3d7e6] ml-0.5">
                          {openWorldFight.dodgeCooldownTimer > 0
                            ? `${openWorldFight.dodgeCooldownTimer.toFixed(1)}s`
                            : `${openWorldFight.dodgeCooldownDuration}s CD`}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })()}

              {/* Shared Party Boss Ultimate Meter & Dynamic Interact Trigger */}
              {activeBossRuntime && (
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="ow-boss-ultimate-btn"
                  disabled={!activeBossRuntime.ultimateReady || activeBossRuntime.ultimateCutsceneActive}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    triggerBossUltimate();
                  }}
                  title={`${activeUltimateSpec.name} (${activeUltimateSpec.damageDice}) — Press [${promptBadge('ultimateInteract')}] when 100%`}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-2 border ${
                    activeBossRuntime.ultimateReady
                      ? 'bg-[#7c2d12] hover:bg-[#9a3412] text-[#fef9c3] border-[#facc15] cursor-pointer shadow-md'
                      : 'bg-[#10202e] text-[#b8d4e6] border-[#324c63]'
                  }`}
                >
                  <Sparkles
                    className={`w-4 h-4 ${
                      activeBossRuntime.ultimateReady ? 'text-[#fde047]' : 'text-[#8aa4ba]'
                    }`}
                  />
                  <div className="text-left leading-tight min-w-[116px]">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="font-display uppercase tracking-wider text-xs">
                        {activeBossRuntime.ultimateReady
                          ? `[${promptBadge('ultimateInteract')}] ULTIMATE`
                          : 'ULTIMATE'}
                      </span>
                      <span className="font-mono-num text-xs text-[#f4c96b]">
                        {Math.round(activeBossRuntime.ultimateMeter)}%
                      </span>
                    </div>
                    <div className="h-2 rounded-xs bg-[#09131e] overflow-hidden mt-0.5">
                      <div
                        data-testid="ow-boss-ultimate-meter"
                        className={`h-full transition-all duration-150 ${
                          activeBossRuntime.ultimateReady ? 'bg-[#facc15]' : 'bg-[#f59e0b]/80'
                        }`}
                        style={{
                          width: `${Math.max(0, Math.min(100, Math.round(activeBossRuntime.ultimateMeter)))}%`,
                        }}
                      />
                    </div>
                    <div className="text-xs text-[#e6dac3] truncate max-w-[160px] mt-0.5">
                      {activeUltimateSpec.name}
                    </div>
                  </div>
                </button>
              )}

              {/* Target Cycle & Disengage */}
              {openWorldFight.enemies.filter((e) => e.hp > 0).length > 1 && (
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    cycleLockOnTarget(1);
                  }}
                  title={`Cycle Locked Enemy (${promptBadge('targetPrev')} / ${promptBadge('targetNext')})`}
                  className="px-2 py-2 rounded-lg text-xs font-semibold bg-[#182e45] hover:bg-[#22405e] text-[#f4e5c4] border border-[#d4a24c]/40 flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">Target</span>
                </button>
              )}

              {(!activeBossRuntime || activeBossRuntime.allowFlee) && (
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    openWorldFlee();
                  }}
                  title="Disengage from Fight"
                  className="px-2 py-2 rounded-lg text-xs font-semibold bg-[#2b1a22] hover:bg-[#3f2430] text-[#ffb8b0] border border-[#c84236]/50 flex items-center gap-1 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">Flee</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Contextual Nearby Interaction Prompt */}
        {nearbyPrompt && !activePanel && !openWorldFight && (
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              triggerNearbyInteraction();
            }}
            className="pointer-events-auto nautical-panel rounded-lg px-4 py-2 flex items-center gap-3 hover:border-[#f4c96b] cursor-pointer transition-colors"
          >
            <span
              data-testid="hud-interact-badge"
              className="px-2 py-0.5 rounded bg-[#d4a24c] text-[#0c1a27] font-mono-num font-bold text-xs"
            >
              {promptBadge('ultimateInteract')}
            </span>
            <div className="text-left">
              <div className="text-xs sm:text-sm font-bold text-[#f7eed9]">{nearbyPrompt.label}</div>
              <div className="text-[11px] text-[#b4c8d8]">{nearbyPrompt.sublabel}</div>
            </div>
          </button>
        )}

        {/* Mobile Touch Controls (shown on narrow screens when no modal is open) */}
        {!activePanel && (
          <div className="flex md:hidden items-center justify-between w-full px-1 pointer-events-none">
            {/* Compact Touch D-Pad */}
            <div className="grid grid-cols-3 gap-1 pointer-events-auto">
              <div />
              <button
                type="button"
                aria-label="Move Forward"
                onPointerDown={() => inputController.setVirtualMove(0, -1)}
                onPointerUp={() => inputController.setVirtualMove(0, 0)}
                onPointerLeave={() => inputController.setVirtualMove(0, 0)}
                className="w-10 h-10 rounded-md nautical-panel flex items-center justify-center text-xs font-bold"
              >
                ▲
              </button>
              <div />
              <button
                type="button"
                aria-label="Move Left"
                onPointerDown={() => inputController.setVirtualMove(-1, 0)}
                onPointerUp={() => inputController.setVirtualMove(0, 0)}
                onPointerLeave={() => inputController.setVirtualMove(0, 0)}
                className="w-10 h-10 rounded-md nautical-panel flex items-center justify-center text-xs font-bold"
              >
                ◀
              </button>
              <button
                type="button"
                aria-label="Move Backward"
                onPointerDown={() => inputController.setVirtualMove(0, 1)}
                onPointerUp={() => inputController.setVirtualMove(0, 0)}
                onPointerLeave={() => inputController.setVirtualMove(0, 0)}
                className="w-10 h-10 rounded-md nautical-panel flex items-center justify-center text-xs font-bold"
              >
                ▼
              </button>
              <button
                type="button"
                aria-label="Move Right"
                onPointerDown={() => inputController.setVirtualMove(1, 0)}
                onPointerUp={() => inputController.setVirtualMove(0, 0)}
                onPointerLeave={() => inputController.setVirtualMove(0, 0)}
                className="w-10 h-10 rounded-md nautical-panel flex items-center justify-center text-xs font-bold"
              >
                ▶
              </button>
            </div>

            {/* Mobile Jump/Glide & Board/Dock quick buttons */}
            <div className="flex flex-col gap-1.5 pointer-events-auto">
              <button
                type="button"
                onClick={() => inputController.triggerAction('Space')}
                className="px-3 py-2 rounded-md nautical-panel text-xs font-bold text-[#4fd1c5]"
              >
                Jump / Glide
              </button>
              <button
                type="button"
                onClick={() => (isSailing ? dockAtNearestIsland() : boardOrDisembarkShip())}
                className="px-3 py-2 rounded-md nautical-panel text-xs font-bold text-[#f4c96b]"
              >
                {isSailing ? 'Dock Ship' : 'Board Ship'}
              </button>
            </div>
          </div>
        )}

        {/* Live Variations Switcher Strip (Hot-Swap Feel, Audio, Boss Silhouette/Telegraphs, Saga II Biome) */}
        {variationsBarOpen && !activePanel && (
          <div
            data-testid="variations-bar"
            className="pointer-events-auto nautical-panel rounded-lg px-2.5 py-1.5 max-w-[96vw] overflow-x-auto nautical-scroll flex items-center gap-2.5 text-[11px]"
          >
            {/* 1. Combat Feel Preset */}
            <div className="flex items-center gap-1 shrink-0">
              <span className="font-mono-num text-[10px] uppercase tracking-wider text-[#d4a24c] mr-0.5">
                Feel
              </span>
              {(['balanced', 'anime_brawl', 'heavy_tactical'] as CombatFeelPresetId[]).map((fid) => (
                <button
                  key={fid}
                  type="button"
                  tabIndex={-1}
                  data-testid={`var-feel-${fid}`}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    setCombatFeelPreset(fid);
                  }}
                  className={`px-2 py-1 rounded text-[11px] font-semibold whitespace-nowrap cursor-pointer border transition-colors ${
                    combatFeelPreset === fid
                      ? 'bg-[#c84236] text-[#fff6e5] border-[#f4c96b]'
                      : 'bg-[#102336] text-[#d8cbb0] border-[#d4a24c]/25 hover:bg-[#19344f]'
                  }`}
                >
                  {COMBAT_FEEL_PRESETS[fid].shortLabel}
                </button>
              ))}
            </div>

            <div className="w-px h-5 bg-[#d4a24c]/30 shrink-0" />

            {/* 2. Web Audio Soundscape */}
            <div className="flex items-center gap-1 shrink-0">
              <span className="font-mono-num text-[10px] uppercase tracking-wider text-[#4fd1c5] mr-0.5">
                Audio
              </span>
              {(
                [
                  ['brass', 'Brass'],
                  ['synth', 'Synth'],
                  ['ocean', 'Ocean'],
                  ['muted', 'Off'],
                ] as ReadonlyArray<[AudioSoundscapeId, string]>
              ).map(([sid, label]) => (
                <button
                  key={sid}
                  type="button"
                  tabIndex={-1}
                  data-testid={`var-audio-${sid}`}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    setAudioSoundscape(sid);
                  }}
                  className={`px-2 py-1 rounded text-[11px] font-semibold whitespace-nowrap cursor-pointer border transition-colors ${
                    audioSoundscape === sid
                      ? 'bg-[#1f6a64] text-[#e6fffb] border-[#4fd1c5]'
                      : 'bg-[#102336] text-[#d8cbb0] border-[#d4a24c]/25 hover:bg-[#19344f]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="w-px h-5 bg-[#d4a24c]/30 shrink-0" />

            {/* 3. Boss Silhouette & Telegraph Pattern + Instant Stage */}
            <div className="flex items-center gap-1 shrink-0">
              <span className="font-mono-num text-[10px] uppercase tracking-wider text-[#f28479] mr-0.5">
                Boss
              </span>
              {(['vane_titan', 'redwake_duelist', 'marrow_bulwark'] as BossArchetypeId[]).map((bid) => (
                <button
                  key={bid}
                  type="button"
                  tabIndex={-1}
                  data-testid={`var-boss-${bid}`}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    setBossArchetype(bid);
                  }}
                  className={`px-2 py-1 rounded text-[11px] font-semibold whitespace-nowrap cursor-pointer border transition-colors ${
                    bossArchetype === bid
                      ? 'bg-[#6b2121] text-[#ffe9e6] border-[#ff7a6b]'
                      : 'bg-[#102336] text-[#d8cbb0] border-[#d4a24c]/25 hover:bg-[#19344f]'
                  }`}
                >
                  {BOSS_ARCHETYPES[bid].shortLabel}
                </button>
              ))}
              {(['ring', 'cone', 'wave'] as TelegraphStyleId[]).map((tid) => (
                <button
                  key={tid}
                  type="button"
                  tabIndex={-1}
                  data-testid={`var-telegraph-${tid}`}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    setTelegraphStyle(tid);
                  }}
                  className={`px-1.5 py-1 rounded text-[10px] font-mono-num uppercase whitespace-nowrap cursor-pointer border transition-colors ${
                    telegraphStyle === tid
                      ? 'bg-[#5c3914] text-[#ffe7b3] border-[#f4c96b]'
                      : 'bg-[#0e1e2e] text-[#9eb4c7] border-[#d4a24c]/20 hover:bg-[#173048]'
                  }`}
                >
                  {tid}
                </button>
              ))}
              <button
                type="button"
                tabIndex={-1}
                data-testid="stage-boss-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  spawnBossVariationTest();
                }}
                className="px-2.5 py-1 rounded text-[11px] font-bold whitespace-nowrap cursor-pointer bg-[#c84236] hover:bg-[#dc5144] text-[#fff6e5] border border-[#f4c96b]"
              >
                Stage Boss
              </button>
            </div>

            <div className="w-px h-5 bg-[#d4a24c]/30 shrink-0" />

            {/* 4. Saga II Preview Island Biome & Rival Archetype */}
            <div className="flex items-center gap-1 shrink-0">
              <span className="font-mono-num text-[10px] uppercase tracking-wider text-[#f4c96b] mr-0.5">
                Saga II
              </span>
              {(['volcanic_spire', 'glacial_atoll', 'abyssal_reef'] as Saga2BiomeId[]).map((bid) => (
                <button
                  key={bid}
                  type="button"
                  tabIndex={-1}
                  data-testid={`var-biome-${bid}`}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    setSaga2Biome(bid);
                  }}
                  className={`px-2 py-1 rounded text-[11px] font-semibold whitespace-nowrap cursor-pointer border transition-colors ${
                    saga2Biome === bid
                      ? 'bg-[#2a4966] text-[#fff6e5] border-[#4fd1c5]'
                      : 'bg-[#102336] text-[#d8cbb0] border-[#d4a24c]/25 hover:bg-[#19344f]'
                  }`}
                >
                  {SAGA2_BIOMES[bid].shortLabel}
                </button>
              ))}
              <button
                type="button"
                tabIndex={-1}
                data-testid="visit-saga2-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  teleportToSaga2Preview();
                }}
                className="px-2.5 py-1 rounded text-[11px] font-bold whitespace-nowrap cursor-pointer bg-[#2aa89c] hover:bg-[#35bfb2] text-[#091926]"
              >
                Visit Isle
              </button>
            </div>
          </div>
        )}

        {/* Folded Secondary Tools Tray (Escape Drill, Lab, Save/JSON, Debug) — Campaign Only */}
        {!pvpActive && moreToolsOpen && !dockCollapsed && !activePanel && (
          <div
            data-testid="hud-more-tools-tray"
            className="pointer-events-auto nautical-panel rounded-lg px-2 py-1.5 flex flex-wrap items-center justify-center gap-1.5 max-w-[96vw]"
          >
            {(isSailing || !escapePreview.shouldTrigger) && (
              <button
                type="button"
                tabIndex={-1}
                data-testid="launch-escape-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  setMoreToolsOpen(false);
                  startIslandEscape({
                    islandId: currentIsland.id,
                    reason: escapePreview.reason ?? 'manual-drill',
                    headline: escapePreview.shouldTrigger
                      ? escapePreview.headline
                      : `Navy Buster Call Drill on ${currentIsland.name}! Break out to the pier before time runs out!`,
                  });
                }}
                className="px-2.5 py-1 rounded text-xs font-semibold flex items-center gap-1.5 cursor-pointer bg-[#2a1d26] hover:bg-[#3d2836] text-[#ffd4ce] border border-[#e05246]/55 whitespace-nowrap"
              >
                <Dices className="w-3.5 h-3.5 text-[#f4c96b]" />
                <span>Escape Drill</span>
              </button>
            )}

            <button
              type="button"
              tabIndex={-1}
              data-testid="hud-controls-btn"
              onClick={(e) => {
                e.currentTarget.blur();
                setMoreToolsOpen(false);
                setControlsOpen(true);
              }}
              className="px-2.5 py-1 rounded text-xs font-semibold flex items-center gap-1.5 cursor-pointer bg-[#15344b] hover:bg-[#1e4969] text-[#e6fffb] border border-[#4fd1c5]/55 whitespace-nowrap"
            >
              <Gamepad2 className="w-3.5 h-3.5 text-[#4fd1c5]" />
              <span>Controls / PS5</span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              data-testid="lab-toggle-btn"
              onClick={(e) => {
                e.currentTarget.blur();
                toggleVariationsBar();
              }}
              className={`px-2.5 py-1 rounded text-xs font-semibold flex items-center gap-1.5 cursor-pointer border whitespace-nowrap ${
                variationsBarOpen
                  ? 'bg-[#2a4966] text-[#fff6e5] border-[#4fd1c5]'
                  : 'bg-[#13283d] text-[#f4c96b] border-[#d4a24c]/40 hover:bg-[#1b3854]'
              }`}
            >
              <FlaskConical className="w-3.5 h-3.5" />
              <span>Lab</span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                setMoreToolsOpen(false);
                setActivePanel('data');
              }}
              className="px-2.5 py-1 rounded text-xs font-semibold flex items-center gap-1.5 cursor-pointer text-[#e5d8bc] hover:bg-[#1a3147] whitespace-nowrap"
            >
              <Database className="w-3.5 h-3.5 text-[#9ec7d8]" />
              <span>Save / JSON</span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                setMoreToolsOpen(false);
                setActivePanel('debug');
              }}
              className="px-2.5 py-1 rounded text-xs font-semibold flex items-center gap-1.5 cursor-pointer text-[#e5d8bc] hover:bg-[#1a3147] whitespace-nowrap"
            >
              <Bug className="w-3.5 h-3.5 text-[#9ec7d8]" />
              <span>Debug</span>
            </button>
          </div>
        )}

        {/* Unified Streamlined Collapsible Bottom Control Dock — Campaign Only */}
        {!pvpActive && (
        <div className="flex flex-col items-center max-w-[96vw] pointer-events-auto">
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              toggleDockCollapsed();
            }}
            aria-label={dockCollapsed ? 'Show Controls Dock' : 'Hide Controls Dock'}
            className="px-3 py-0.5 rounded-t-md nautical-panel border-b-0 text-[10px] uppercase tracking-widest text-[#d4a24c] hover:text-[#f7eed9] flex items-center gap-1 cursor-pointer"
          >
            {dockCollapsed ? (
              <>
                <ChevronUp className="w-3 h-3" /> Show Menu
              </>
            ) : (
              <>
                <ChevronDown className="w-3 h-3" /> Hide Menu
              </>
            )}
          </button>

          {!dockCollapsed && (
            <div
              data-testid="hud-bottom-dock"
              className="nautical-panel rounded-lg px-2 py-1.5 flex items-center gap-1 overflow-x-auto max-w-[96vw] nautical-scroll"
            >
              {/* Primary Sea Action: Board / Dock / Escape Island */}
              <button
                type="button"
                tabIndex={-1}
                data-testid="board-or-dock-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  if (isSailing) dockAtNearestIsland();
                  else boardOrDisembarkShip();
                }}
                className={`px-2.5 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer border transition-colors whitespace-nowrap ${
                  !isSailing && escapePreview.shouldTrigger
                    ? 'bg-[#6b2121] hover:bg-[#822828] text-[#fff2e6] border-[#f4c96b]'
                    : 'bg-[#1e435e] hover:bg-[#265475] text-[#f5ebd6] border-[#4fd1c5]/45'
                }`}
              >
                {isSailing ? <Anchor className="w-3.5 h-3.5 text-[#f4c96b]" /> : <Ship className="w-3.5 h-3.5 text-[#4fd1c5]" />}
                <span>
                  {isSailing
                    ? 'Dock Ship'
                    : escapePreview.shouldTrigger
                      ? 'Escape Island'
                      : 'Board Ship'}
                </span>
              </button>

              {/* Quick Seamless Open-Sea Squadron Launcher */}
              <button
                type="button"
                tabIndex={-1}
                data-testid="launch-naval-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  spawnNearbyOpenSeaSquadron({
                    kind: currentIsland.dangerLevel >= 3 ? 'convoy' : 'patrol',
                  });
                }}
                className="px-2.5 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer bg-[#14304b] hover:bg-[#1e466b] text-[#d6f0ff] border border-[#38bdf8]/55 transition-colors whitespace-nowrap"
              >
                <Ship className="w-3.5 h-3.5 text-[#38bdf8]" />
                <span>Open-Sea Fleet</span>
              </button>

              <div className="w-px h-5 bg-[#d4a24c]/30 mx-0.5 shrink-0" />

              {/* Core Consolidated Drawer Buttons */}
              {dockTabs.map((tab) => {
                const isActive =
                  activePanel === tab.id || Boolean(activePanel && tab.groupPanels?.includes(activePanel));
                return (
                  <button
                    key={tab.id}
                    type="button"
                    tabIndex={-1}
                    data-testid={`dock-tab-${tab.id}`}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      setActivePanel(tab.id);
                    }}
                    className={`px-2.5 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-[#c84236] text-[#fff6e5] border border-[#f2cf72]'
                        : 'text-[#e5d8bc] hover:bg-[#1a3147] border border-transparent'
                    }`}
                  >
                    {tab.icon}
                    <span>{tab.label}</span>
                    {tab.badge && tab.badge > 0 ? (
                      <span className="font-mono-num text-[10px] font-bold text-[#f4c96b]">
                        +{tab.badge}
                      </span>
                    ) : null}
                  </button>
                );
              })}

              {/* Foldable Secondary Tools Toggle */}
              <button
                type="button"
                tabIndex={-1}
                data-testid="hud-more-tools-btn"
                aria-expanded={moreToolsOpen}
                onClick={(e) => {
                  e.currentTarget.blur();
                  setMoreToolsOpen((v) => !v);
                }}
                className={`px-2.5 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1 shrink-0 cursor-pointer transition-colors whitespace-nowrap ${
                  moreToolsOpen || activePanel === 'data' || activePanel === 'debug'
                    ? 'bg-[#213a54] text-[#f4c96b]'
                    : 'text-[#b4c8d8] hover:bg-[#1a3147]'
                }`}
              >
                <MoreHorizontal className="w-3.5 h-3.5" />
                <span>More</span>
              </button>
            </div>
          )}
        </div>
        )}
      </div>
      {/* BOSS ULTIMATE CUTSCENE LETTERBOX OVERLAY */}
      {activeBossRuntime?.ultimateCutsceneActive && (
        <div
          data-testid="ow-boss-ultimate-cutscene"
          className="fixed inset-0 z-40 pointer-events-none flex flex-col justify-between"
        >
          <div className="h-14 sm:h-16 bg-[#050b12]/95 border-b border-[#f4c96b]/60 flex items-center justify-center px-4">
            <span className="font-display font-bold uppercase tracking-[0.22em] text-xs sm:text-sm text-[#fde047]">
              {activeFighter.name} · ULTIMATE TECHNIQUE
            </span>
          </div>
          <div className="h-16 sm:h-20 bg-[#050b12]/95 border-t border-[#f4c96b]/60 flex flex-col items-center justify-center px-4 text-center">
            <div className="font-display font-bold text-lg sm:text-2xl tracking-wider uppercase text-[#fff7dc]">
              {BOSS_ULTIMATE_STYLES[activeBossRuntime.ultimateCutsceneStyleId ?? activeUltimateStyleId].name}
            </div>
            <div className="text-[11px] font-mono-num text-[#f4c96b]">
              {BOSS_ULTIMATE_STYLES[activeBossRuntime.ultimateCutsceneStyleId ?? activeUltimateStyleId].tagline}
            </div>
          </div>
        </div>
      )}

      {/* STORY BOSS DEFEAT RETRY MODAL */}
      {bossRetryPrompt && (
        <div
          data-testid="boss-retry-modal"
          className="fixed inset-0 z-50 bg-[#07111c]/80 flex items-center justify-center p-4 pointer-events-auto"
        >
          <div className="nautical-panel rounded-xl p-6 max-w-md w-full text-center border border-[#e05246]/70">
            <div className="text-xs font-mono-num uppercase tracking-widest text-[#ff8a80] mb-1">
              Boss Encounter Defeat
            </div>
            <h2 className="font-display font-bold text-xl text-[#fff5dd] mb-2">
              {bossRetryPrompt.bossName} Prevailed
            </h2>
            <p className="text-xs text-[#d8cbb0] mb-5">
              Your crew fell back to regroup. Challenge {bossRetryPrompt.bossName} again from Phase 1 with full party health, or return to the harbor dock.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                data-testid="boss-retry-confirm-btn"
                onClick={() => retryBossEncounter()}
                className="px-4 py-2 rounded-lg text-xs font-display font-bold uppercase tracking-wider bg-[#c84236] hover:bg-[#de4d40] text-[#fff6e5] border border-[#f4c96b] cursor-pointer"
              >
                Retry Boss (Phase 1)
              </button>
              <button
                type="button"
                data-testid="boss-retry-retreat-btn"
                onClick={() => dismissBossRetryModal()}
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#182e45] hover:bg-[#22405e] text-[#e5d8bc] border border-[#d4a24c]/40 cursor-pointer"
              >
                Retreat to Dock
              </button>
            </div>
          </div>
        </div>
      )}
      <ControlsRemapperModal open={controlsOpen} onClose={() => setControlsOpen(false)} />
    </div>
  );
}
