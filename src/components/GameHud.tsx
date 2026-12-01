import React, { useEffect, useRef, useState } from 'react';
import {
  Anchor,
  Backpack,
  BookOpen,
  Bug,
  ChevronDown,
  ChevronUp,
  Compass,
  Crosshair,
  Database,
  Dices,
  Flame,
  Flag,
  Hammer,
  Map as MapIcon,
  Pause,
  RefreshCw,
  ScrollText,
  Ship,
  Sparkles,
  Swords,
  Users,
  Volume2,
  VolumeX,
  Wind,
  Wrench,
  X,
} from 'lucide-react';
import { ActivePanel, getActiveCrewMember, getCurrentBountyTier, useGameStore } from '../game/store';
import { simWorld } from '../game/simState';
import { inputController } from '../game/input';
import { computeDodgeProfile, getFighterAttackSlots } from '../game/openWorldCombat';
import { ODA_PHASE_LABELS, getActiveStoryBeat } from '../game/storyEngine';

function formatTimeOfDay(hour: number): string {
  const h = Math.floor(hour) % 24;
  const m = Math.floor((hour - Math.floor(hour)) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** Live top-right circular nautical minimap showing all 5 islands, player, ship, and Navy patrol */
function MiniMapWidget({ onOpenWorldMap }: { onOpenWorldMap: () => void }) {
  const islands = useGameStore((s) => s.db.islands);
  const [tick, setTick] = useState(0);

  // Low-frequency 4Hz refresh for smooth minimap blips
  useEffect(() => {
    const id = window.setInterval(() => setTick((t) => (t + 1) % 1000), 250);
    return () => window.clearInterval(id);
  }, []);
  void tick;

  const mapScale = 0.24; // world meters -> px around center (56,56)
  const cx = 56;
  const cy = 56;
  const px = simWorld.playerPos.x;
  const pz = simWorld.playerPos.z;

  const toMap = (wx: number, wz: number) => ({
    x: Math.max(8, Math.min(104, cx + (wx - px) * mapScale)),
    y: Math.max(8, Math.min(104, cy + (wz - pz) * mapScale)),
  });

  const shipPt = toMap(simWorld.shipPos.x, simWorld.shipPos.z);
  const patrolPt = toMap(simWorld.patrolPos.x, simWorld.patrolPos.z);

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

        {/* Islands */}
        {islands.map((isl) => {
          const pt = toMap(isl.travelPosition.x, isl.travelPosition.z);
          const col =
            isl.factionControl === 'pirate-held'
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
              r={Math.max(4.5, isl.radius * mapScale)}
              fill={col}
              stroke="#0a1624"
              strokeWidth="1"
            />
          );
        })}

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

        {/* Cardinal N */}
        <text x="56" y="12" textAnchor="middle" fill="#e7be5d" fontSize="9" fontWeight="700">
          N
        </text>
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
  const setPhase = useGameStore((s) => s.setPhase);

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
  const triggerNearbyInteraction = useGameStore((s) => s.triggerNearbyInteraction);
  const story = useGameStore((s) => s.story);
  const openStoryBeatModal = useGameStore((s) => s.openStoryBeatModal);

  const activeFighter = getActiveCrewMember(db, activeCrewId);
  const attackSlots = getFighterAttackSlots(activeFighter, db.powers, db.weapons);
  const dodgeProfile = computeDodgeProfile(activeFighter.stats.speed);
  const recruitedSquad = db.crew.filter((c) => c.recruited);
  const recruitedCount = recruitedSquad.length;
  const standingAlliesCount = recruitedSquad.filter(
    (c) => c.id !== activeFighter.id && c.stats.hp > 0,
  ).length;
  const currentIsland = db.islands.find((i) => i.id === currentIslandId) ?? db.islands[0];
  const bountyTier = getCurrentBountyTier(db, bounty);
  const activeStoryBeat = getActiveStoryBeat(db, story);
  const activeStoryArc = activeStoryBeat
    ? db.story?.arcs.find((a) => a.id === activeStoryBeat.arcId)
    : undefined;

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

  const dockTabs: Array<{ id: Exclude<ActivePanel, null>; label: string; icon: React.ReactNode }> = [
    { id: 'story', label: 'Campaign', icon: <BookOpen className="w-3.5 h-3.5" /> },
    { id: 'crew', label: `Crew (${recruitedCount})`, icon: <Users className="w-3.5 h-3.5" /> },
    { id: 'inventory', label: 'Bag', icon: <Backpack className="w-3.5 h-3.5" /> },
    { id: 'craft', label: 'Craft/Fuse', icon: <Hammer className="w-3.5 h-3.5" /> },
    { id: 'cook', label: 'Cook', icon: <Flame className="w-3.5 h-3.5" /> },
    { id: 'build', label: 'Build', icon: <Wrench className="w-3.5 h-3.5" /> },
    { id: 'map', label: 'Map', icon: <MapIcon className="w-3.5 h-3.5" /> },
    { id: 'quests', label: 'Quests', icon: <ScrollText className="w-3.5 h-3.5" /> },
    { id: 'islands', label: 'Control', icon: <Flag className="w-3.5 h-3.5" /> },
    { id: 'data', label: 'Save/JSON', icon: <Database className="w-3.5 h-3.5" /> },
    { id: 'debug', label: 'Debug', icon: <Bug className="w-3.5 h-3.5" /> },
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

  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-3 sm:p-4">
      {/* TOP PERIMETER CLUSTERS */}
      <div className="flex items-start justify-between gap-2">
        {/* TOP-LEFT: Active Fighter Vitality Card + Live Squad Strip [1]-[4] */}
        <div className="flex flex-col gap-1.5">
          <div className="pointer-events-auto nautical-panel rounded-lg px-2.5 sm:px-3 py-2 sm:py-2.5 w-[212px] sm:w-[278px]">
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <div className="min-w-0">
                <div className="font-display font-bold text-xs sm:text-sm text-[#f7eed9] tracking-wide truncate">
                  {activeFighter.name}
                </div>
                <div className="text-[10px] uppercase tracking-widest text-[#d4a24c]">
                  Lv.{activeFighter.level} · SPD {activeFighter.stats.speed} · {bountyTier.title}
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="text-[9px] uppercase tracking-widest text-[#9eb4c7]">BOUNTY</div>
                <div className="font-mono-num text-xs sm:text-sm font-bold text-[#f4c96b]">
                  ฿ {bounty.toLocaleString()}
                </div>
              </div>
            </div>

            {/* HP Bar with delayed ghost bar */}
            <div className="mb-1.5">
              <div className="flex justify-between text-[10px] font-mono-num text-[#e9dfc8] mb-0.5">
                <span className="uppercase tracking-wider text-[#f28479] font-semibold">HP</span>
                <span>
                  {activeFighter.stats.hp} / {activeFighter.stats.maxHp}
                </span>
              </div>
              <div className="relative h-2 rounded-sm bg-[#09131e] overflow-hidden border border-[#d4a24c]/30">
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
              <div className="flex justify-between text-[10px] font-mono-num text-[#d8e8ea] mb-0.5">
                <span className="uppercase tracking-wider text-[#4fd1c5] font-semibold">STA</span>
                <span>
                  {hudStamina} / {hudMaxStamina}
                </span>
              </div>
              <div className="h-1.5 rounded-sm bg-[#09131e] overflow-hidden border border-[#2aa89c]/35">
                <div
                  className="h-full bg-[#2aa89c] transition-all duration-100"
                  style={{ width: `${stamPct}%` }}
                />
              </div>
            </div>

            {/* Compact stats footer: Gold, Hull, Mode */}
            <div className="flex items-center justify-between text-[11px] pt-1 border-t border-[#d4a24c]/20 font-mono-num">
              <span className="text-[#f2cf72] font-semibold">{gold}G</span>
              <span className="text-[#9ec7d8]">
                Hull {ship.hull}/{ship.maxHull}
              </span>
              <span className="uppercase text-[10px] px-1.5 py-0.5 rounded bg-[#1b334a] text-[#f5ebd6] font-sans font-semibold">
                {isSailing ? `${hudSpeedKnots} kt` : hudMode}
              </span>
            </div>
          </div>

          {/* Live Recruited Squad Strip [1]-[4] for instant click or hotkey swap */}
          {recruitedSquad.length > 1 && (
            <div
              data-testid="live-squad-strip"
              className="pointer-events-auto nautical-panel rounded-lg p-1.5 w-[212px] sm:w-[278px] grid grid-cols-2 sm:flex sm:flex-col gap-1"
            >
              {recruitedSquad.slice(0, 4).map((member, idx) => {
                const isSelected = member.id === activeFighter.id;
                const isKo = member.stats.hp <= 0;
                const compState = companionStatuses[member.id] ?? (isSailing ? 'deck' : 'roam');
                const statusLabel = isSelected
                  ? 'ACTIVE'
                  : isKo
                    ? 'KO'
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
                        <span className="font-mono-num text-[#d4a24c] mr-1">[{idx + 1}]</span>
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

          {/* Compact Campaign Objective Tracker (Desktop only when not in active open-world combat) */}
          {activeStoryBeat && !openWorldFight && !activePanel && (
            <button
              type="button"
              tabIndex={-1}
              data-testid="hud-campaign-tracker"
              onClick={(e) => {
                e.currentTarget.blur();
                openStoryBeatModal(activeStoryBeat.id);
              }}
              className="hidden sm:block pointer-events-auto nautical-panel rounded-lg px-3 py-2 w-[278px] text-left hover:border-[#f4c96b] transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2 text-[10px] font-mono-num uppercase tracking-wider text-[#d4a24c]">
                <span className="truncate">
                  {activeStoryArc ? `Arc 0${activeStoryArc.order}` : 'Campaign'} ·{' '}
                  {ODA_PHASE_LABELS[activeStoryBeat.phaseKind]}
                </span>
                <span className="text-[#4fd1c5] font-bold shrink-0">Play Beat</span>
              </div>
              <div className="font-display font-bold text-xs text-[#f7eed9] truncate mt-0.5">
                {activeStoryBeat.title}
              </div>
            </button>
          )}
        </div>

        {/* TOP-RIGHT: Island Location Badge, Utility Buttons & Circular Minimap */}
        <div className="flex items-start gap-2.5">
          <div className="hidden sm:flex flex-col items-end gap-1.5">
            <div className="nautical-panel rounded-lg px-3 py-1.5 text-right pointer-events-auto">
              <div className="font-display font-bold text-xs text-[#f7eed9] tracking-wide">
                {currentIsland.name}
              </div>
              <div className="flex items-center justify-end gap-2 text-[10px] font-mono-num">
                <span className={`uppercase font-semibold ${controlColor}`}>
                  {currentIsland.factionControl}
                </span>
                <span className="text-[#9eb4c7]">
                  {formatTimeOfDay(timeOfDay)} · {weather}
                </span>
              </div>
              {lockedTargetLabel && (
                <div className="text-[10px] text-[#f2786d] font-semibold mt-0.5">
                  Locked: {lockedTargetLabel}
                </div>
              )}
            </div>

            {/* Utility Controls: Combat Mode Toggle, Lock-On Toggle, Mute, Pause */}
            <div className="flex items-center gap-1.5 pointer-events-auto">
              <button
                type="button"
                tabIndex={-1}
                data-testid="combat-mode-toggle"
                onClick={(e) => {
                  e.currentTarget.blur();
                  toggleCombatMode();
                }}
                title="Switch between Open-World Free-Roam & Turn-Based Combat"
                className={`h-8 px-2.5 rounded-md nautical-panel flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider cursor-pointer transition-colors ${
                  combatMode === 'open-world'
                    ? 'text-[#f4c96b] border-[#d4a24c]'
                    : 'text-[#4fd1c5] border-[#2aa89c]'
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
                  toggleTargetLock();
                }}
                aria-label="Toggle Lock-On Mode"
                title="Lock-On Mode ON/OFF [Tab]"
                className={`h-8 px-2.5 rounded-md nautical-panel flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider cursor-pointer transition-colors ${
                  lockOnEnabled
                    ? 'bg-[#c84236] text-[#fff6e5] border-[#f4c96b]'
                    : 'text-[#e8dcc2] hover:border-[#f0c869]'
                }`}
              >
                <Crosshair className="w-3.5 h-3.5" />
                <span>Lock-On: {lockOnEnabled ? 'ON' : 'OFF'}</span>
              </button>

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
                  setPhase('paused');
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
                  setPhase('paused');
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
      </div>

      {/* OPEN-WORLD FREE-ROAM COMBAT ENEMY STRIP & DICE ROLL FEED */}
      {openWorldFight && !activePanel && (
        <>
          {/* Top-center compact enemy health bars & dodge telegraph warning (offset cleanly below mobile top HUD) */}
          <div
            className={`fixed left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-1.5 pointer-events-auto w-[94vw] sm:w-auto sm:max-w-[40vw] ${
              recruitedSquad.length > 1 ? 'top-[224px] sm:top-3' : 'top-[174px] sm:top-3'
            }`}
          >
            <div className="nautical-panel rounded-lg px-2.5 sm:px-3 py-1.5 flex flex-wrap items-center justify-center gap-1.5 sm:gap-2">
              {openWorldFight.enemies.map((e) => {
                if (e.hp <= 0) return null;
                const isLocked = lockOnEnabled && lockedTargetId === e.id;
                const pct = Math.max(0, Math.round((e.hp / e.maxHp) * 100));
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
                    className={`rounded px-2.5 py-1 text-left min-w-[128px] cursor-pointer transition-colors border ${
                      e.telegraphTimer > 0
                        ? 'bg-[#5c1614] border-[#ff5b49]'
                        : isLocked
                          ? 'bg-[#281b20] border-[#f4c96b]'
                          : 'bg-[#102133] border-[#d4a24c]/30 hover:border-[#f0c869]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[10px]">
                      <span className="font-bold text-[#f7eed9] truncate max-w-[100px]">{e.name}</span>
                      <span className="font-mono-num text-[#f2b35e]">AC {e.defense}</span>
                    </div>
                    <div className="h-1.5 rounded-sm bg-[#09131e] overflow-hidden mt-1">
                      <div className="h-full bg-[#e05246] transition-all duration-100" style={{ width: `${pct}%` }} />
                    </div>
                    <div className="flex items-center justify-between text-[9px] font-mono-num text-[#d8cbb0] mt-0.5">
                      <span>
                        {Math.ceil(e.hp)}/{e.maxHp} HP
                      </span>
                      {e.telegraphTimer > 0 && (
                        <span className="text-[#ff8375] font-bold">DODGE!</span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right-side compact Open-World Dice Feed */}
          <div className="hidden md:flex fixed right-4 top-44 z-20 w-[268px] nautical-panel rounded-lg p-2.5 flex-col gap-1 pointer-events-auto">
            <div className="flex items-center justify-between text-[10px] font-display font-bold uppercase tracking-wider text-[#f4c96b] border-b border-[#d4a24c]/25 pb-1">
              <span className="flex items-center gap-1.5">
                <Dices className="w-3.5 h-3.5" /> Free-Roam Dice Feed
              </span>
              <span className="text-[#9ec7d8] font-mono-num">d20 + DMG</span>
            </div>
            <div className="space-y-1 max-h-44 overflow-y-auto nautical-scroll text-[10px]">
              {[...openWorldFight.diceFeed].reverse().slice(0, 5).map((entry) => (
                <div
                  key={entry.id}
                  className={`rounded px-2 py-1 border ${
                    entry.isCrit
                      ? 'bg-[#3b2912] border-[#f4c96b] text-[#fff1c9]'
                      : entry.label === 'PERFECT DODGE'
                        ? 'bg-[#10383a] border-[#3be3cf] text-[#c4fff7]'
                        : entry.isMiss
                          ? 'bg-[#132233] border-[#3d546b] text-[#a7bdcf]'
                          : 'bg-[#162739] border-[#d4a24c]/30 text-[#f2e8d2]'
                  }`}
                >
                  <div className="font-semibold">
                    {entry.actorName} · {entry.label}
                  </div>
                  <div className="font-mono-num text-[9.5px] opacity-90">{entry.detail}</div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      {/* TOAST NOTIFICATIONS (Non-blocking, offset below Enemy HP strip during open-world fights) */}
      {toasts.length > 0 && (
        <div
          className={`fixed left-1/2 -translate-x-1/2 z-30 flex flex-col items-center gap-1.5 w-[90vw] max-w-md pointer-events-none ${
            openWorldFight
              ? recruitedSquad.length > 1
                ? 'top-[296px] sm:top-[82px]'
                : 'top-[248px] sm:top-[82px]'
              : recruitedSquad.length > 1
                ? 'top-[224px] sm:top-4'
                : 'top-[174px] sm:top-4'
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
      <div className="flex flex-col items-center gap-2">
        {/* OPEN-WORLD FREE-ROAM ACTION BAR (DBZ Cooldowns + Speed-Scaled Dodge Button + Lock-On) */}
        {openWorldFight && !activePanel && (
          <div
            data-testid="open-world-combat-bar"
            className="pointer-events-auto nautical-panel rounded-xl px-2.5 sm:px-3 py-2 flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 max-w-[96vw]"
          >
            {/* [J] Weapon Strike */}
            {(() => {
              const cd = openWorldFight.cooldowns.weapon ?? 0;
              const onCd = cd > 0.05;
              return (
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="ow-attack-btn"
                  disabled={onCd}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    openWorldAttack();
                  }}
                  className={`relative px-3 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer border transition-colors ${
                    onCd
                      ? 'bg-[#132232] text-[#7c94a8] border-[#324a61]'
                      : 'bg-[#c84236] hover:bg-[#dc4f43] text-[#fff6e5] border-[#f4c96b]'
                  }`}
                >
                  <Swords className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{attackSlots.jWeapon.name}</span>
                  <span className="sm:hidden">Strike</span>
                  <span className="font-mono-num text-[10px] opacity-90">
                    {onCd ? `${cd.toFixed(1)}s` : '[J]'}
                  </span>
                </button>
              );
            })()}

            {/* [K] Power Slot 1 & [L] Power Slot 2 */}
            {(
              [
                { keyLabel: 'K', testId: 'ow-power-k-btn', power: attackSlots.kPower },
                { keyLabel: 'L', testId: 'ow-power-l-btn', power: attackSlots.lPower },
              ] as const
            ).map(({ keyLabel, testId, power }) => {
              if (!power) return null;
              const cd = openWorldFight.cooldowns[power.id] ?? 0;
              const onCd = cd > 0.05;
              const disabled = onCd || hudStamina < power.staminaCost;
              return (
                <button
                  key={power.id}
                  type="button"
                  tabIndex={-1}
                  data-testid={testId}
                  disabled={disabled}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    openWorldAttack(power.id);
                  }}
                  title={`${power.description} (${power.damageDice} · ${power.staminaCost} STA)`}
                  className={`px-2.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer border transition-colors ${
                    disabled
                      ? 'bg-[#122030] text-[#7d95aa] border-[#2e455c]'
                      : 'bg-[#1a344c] hover:bg-[#234869] text-[#f5ebd6] border-[#d4a24c]/55'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#f4c96b]" />
                  <span className="hidden sm:inline">{power.name}</span>
                  <span className="sm:hidden">{power.name.split(' ')[0]}</span>
                  <span className="font-mono-num text-[10px] text-[#4fd1c5]">
                    {onCd ? `${cd.toFixed(1)}s` : `[${keyLabel}]`}
                  </span>
                </button>
              );
            })}

            {/* [I] Synchronized Team Combo */}
            {(() => {
              const combo = attackSlots.iCombo;
              const cd = openWorldFight.cooldowns['team-combo'] ?? 0;
              const onCd = cd > 0.05;
              const disabled = onCd || hudStamina < combo.staminaCost;
              return (
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="ow-combo-btn"
                  disabled={disabled}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    openWorldTeamCombo();
                  }}
                  title={`Team Combo [I]: ${combo.name} — scales with ${standingAlliesCount + 1} standing crew (${combo.staminaCost} STA)`}
                  className={`px-3 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer border transition-colors ${
                    disabled
                      ? 'bg-[#181e2a] text-[#7d95aa] border-[#364457]'
                      : 'bg-[#6b3c14] hover:bg-[#824b1b] text-[#fff3cf] border-[#f4c96b]'
                  }`}
                >
                  <Users className="w-3.5 h-3.5 text-[#f4c96b]" />
                  <span>Combo</span>
                  <span className="font-mono-num text-[10px] px-1 rounded bg-[#2b1708] text-[#f4c96b]">
                    {standingAlliesCount + 1}x
                  </span>
                  <span className="font-mono-num text-[10px] text-[#ffd97d]">
                    {onCd ? `${cd.toFixed(1)}s` : '[I]'}
                  </span>
                </button>
              );
            })()}

            <div className="w-px h-7 bg-[#d4a24c]/30 hidden sm:block" />

            {/* Prominent Speed-Scaled DODGE Button [U] */}
            <button
              type="button"
              tabIndex={-1}
              data-testid="ow-dodge-btn"
              disabled={openWorldFight.dodgeCharges <= 0}
              onClick={(e) => {
                e.currentTarget.blur();
                openWorldDodge();
              }}
              title={`High-speed Dodge [U / Ctrl] · SPD ${activeFighter.stats.speed} grants ${dodgeProfile.maxCharges} charges & ${dodgeProfile.cooldownSeconds}s recharge`}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-2 cursor-pointer border transition-colors ${
                openWorldFight.dodgeCharges > 0
                  ? 'bg-[#134e4a] hover:bg-[#196661] text-[#d6fff9] border-[#3be3cf]'
                  : 'bg-[#10202e] text-[#748fa6] border-[#324c63]'
              }`}
            >
              <Wind className="w-4 h-4 text-[#3be3cf]" />
              <div className="text-left leading-tight">
                <div className="flex items-center gap-1.5">
                  <span>DODGE [U]</span>
                  <span className="font-mono-num text-[10px] text-[#f4c96b]">
                    {openWorldFight.dodgeCharges}/{openWorldFight.maxDodgeCharges}
                  </span>
                </div>
                <div className="flex items-center gap-1 mt-0.5">
                  {Array.from({ length: openWorldFight.maxDodgeCharges }).map((_, i) => (
                    <span
                      key={i}
                      className={`inline-block w-2.5 h-1.5 rounded-xs ${
                        i < openWorldFight.dodgeCharges ? 'bg-[#3be3cf]' : 'bg-[#243c4d]'
                      }`}
                    />
                  ))}
                  <span className="font-mono-num text-[9px] text-[#9ec7d8] ml-1">
                    {openWorldFight.dodgeCooldownTimer > 0
                      ? `${openWorldFight.dodgeCooldownTimer.toFixed(1)}s`
                      : `${openWorldFight.dodgeCooldownDuration}s CD`}
                  </span>
                </div>
              </div>
            </button>

            {/* Target Cycle & Disengage */}
            {openWorldFight.enemies.filter((e) => e.hp > 0).length > 1 && (
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  cycleLockOnTarget();
                }}
                title="Cycle Locked Enemy"
                className="px-2 py-2 rounded-lg text-xs font-semibold bg-[#182e45] hover:bg-[#22405e] text-[#f4e5c4] border border-[#d4a24c]/40 flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Target</span>
              </button>
            )}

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
            <span className="px-2 py-0.5 rounded bg-[#d4a24c] text-[#0c1a27] font-mono-num font-bold text-xs">
              F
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

        {/* Unified Collapsible Bottom Control Dock */}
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
            <div className="nautical-panel rounded-lg px-2 py-1.5 flex items-center gap-1 overflow-x-auto max-w-[96vw] nautical-scroll">
              {/* Quick Ship Board / Dock button */}
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  if (isSailing) dockAtNearestIsland();
                  else boardOrDisembarkShip();
                }}
                className="px-2.5 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer bg-[#1e435e] hover:bg-[#265475] text-[#f5ebd6] border border-[#4fd1c5]/45 transition-colors"
              >
                {isSailing ? <Anchor className="w-3.5 h-3.5 text-[#f4c96b]" /> : <Ship className="w-3.5 h-3.5 text-[#4fd1c5]" />}
                <span>{isSailing ? 'Dock Ship' : 'Board Ship'}</span>
              </button>

              <div className="w-px h-5 bg-[#d4a24c]/30 mx-0.5 shrink-0" />

              {dockTabs.map((tab) => {
                const isActive = activePanel === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      setActivePanel(tab.id);
                    }}
                    className={`px-2.5 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors ${
                      isActive
                        ? 'bg-[#c84236] text-[#fff6e5] border border-[#f2cf72]'
                        : 'text-[#e5d8bc] hover:bg-[#1a3147] border border-transparent'
                    }`}
                  >
                    {tab.icon}
                    <span>{tab.label}</span>
                  </button>
                );
              })}

              {/* Quick compass indicator */}
              <div className="hidden lg:flex items-center gap-1 pl-2 ml-1 border-l border-[#d4a24c]/25 text-[11px] text-[#9ec7d8] shrink-0">
                <Compass className="w-3.5 h-3.5 text-[#d4a24c]" />
                <span>{db.seaRegionName}</span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
