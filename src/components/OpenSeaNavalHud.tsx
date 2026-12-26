import React, { useEffect, useMemo, useRef } from 'react';
import {
  Anchor,
  Binoculars,
  Compass,
  Crosshair,
  Flame,
  Lock,
  RefreshCw,
  Shield,
  Ship,
  Skull,
  Swords,
  Target,
  Trophy,
  Users,
  Waves,
  Wind,
  Wrench,
} from 'lucide-react';
import { computeCrewShipBonuses, useGameStore } from '../game/store';
import { simWorld } from '../game/simState';
import { SHIPWRECK_DIVE_SITES, computeShipyardNavalProfile } from '../game/harbourmasterTechTree';
import {
  BLACK_FLAG_VESSEL_BLUEPRINTS,
  SailGear,
  computeCrewNavalAssists,
  validateGrappleBoarding,
} from '../game/openSeaNavalEngine';
import { CompactFoldableLog } from './CompactFoldableLog';
import { inputController } from '../game/input';
import { getActionPromptBadge } from '../game/controlBindings';

const SAIL_GEARS: Array<{ id: SailGear; label: string; short: string }> = [
  { id: 'travel', label: 'Travel-Sail', short: 'TRV' },
  { id: 'full', label: 'Full-Sail', short: 'FUL' },
  { id: 'half', label: 'Half-Sail', short: 'HLF' },
  { id: 'stopped', label: 'Stopped', short: 'STP' },
];

export function OpenSeaNavalHud() {
  const phase = useGameStore((s) => s.phase);
  const isSailing = useGameStore((s) => s.isSailing);
  const activePanel = useGameStore((s) => s.activePanel);
  const ship = useGameStore((s) => s.ship);
  const db = useGameStore((s) => s.db);
  const weather = useGameStore((s) => s.weather);
  const hudSpeedKnots = useGameStore((s) => s.hudSpeedKnots);
  const hudSailGear = useGameStore((s) => s.hudSailGear);
  const hudWaveRegime = useGameStore((s) => s.hudWaveRegime);
  const hudIsPivoting = useGameStore((s) => s.hudIsPivoting);
  const openSea = useGameStore((s) => s.openSeaNaval);

  const setOpenSeaSailGear = useGameStore((s) => s.setOpenSeaSailGear);
  const stepOpenSeaSailGear = useGameStore((s) => s.stepOpenSeaSailGear);
  const setOpenSeaBracing = useGameStore((s) => s.setOpenSeaBracing);
  const setOpenSeaAiming = useGameStore((s) => s.setOpenSeaAiming);
  const toggleOpenSeaMortarAim = useGameStore((s) => s.toggleOpenSeaMortarAim);
  const toggleOpenSeaSpyglass = useGameStore((s) => s.toggleOpenSeaSpyglass);
  const toggleOpenSeaBowDoubleShot = useGameStore((s) => s.toggleOpenSeaBowDoubleShot);
  const fireOpenSeaWeapon = useGameStore((s) => s.fireOpenSeaWeapon);
  const cycleOpenSeaWeaponOption = useGameStore((s) => s.cycleOpenSeaWeaponOption);
  const assignOpenSeaHelmsman = useGameStore((s) => s.assignOpenSeaHelmsman);
  const selectOpenSeaVessel = useGameStore((s) => s.selectOpenSeaVessel);
  const spawnNearbyOpenSeaSquadron = useGameStore((s) => s.spawnNearbyOpenSeaSquadron);
  const boardOpenSeaVessel = useGameStore((s) => s.boardOpenSeaVessel);
  const resolvePostBoardingSettlement = useGameStore((s) => s.resolvePostBoardingSettlement);
  const diveShipwreckSite = useGameStore((s) => s.diveShipwreckSite);
  const setActivePanel = useGameStore((s) => s.setActivePanel);

  const bonuses = useMemo(() => computeCrewShipBonuses(db), [db]);
  const crewAssists = useMemo(
    () => computeCrewNavalAssists(db.crew, openSea.assignedHelmsmanId),
    [db.crew, openSea.assignedHelmsmanId],
  );
  const recruitedCrew = useMemo(() => db.crew.filter((c) => c.recruited), [db.crew]);
  const profile = useMemo(
    () =>
      computeShipyardNavalProfile({
        installedUpgrades: ship.upgradesInstalled,
        crewBonuses: bonuses,
      }),
    [ship.upgradesInstalled, bonuses],
  );

  const lastSailHoldStepRef = useRef<number>(0);
  const [inputVersion, setInputVersion] = React.useState(0);
  useEffect(() => inputController.subscribe(() => setInputVersion((v) => v + 1)), []);
  const controlSettings = useMemo(() => inputController.getControlSettings(), [inputVersion]);
  const activeDevice = inputController.getActiveInputDevice();
  const isPs5 = controlSettings.promptMode === 'ps5' || (controlSettings.promptMode === 'auto' && activeDevice === 'gamepad');
  const kFire = getActionPromptBadge(controlSettings, 'navalFire', activeDevice);
  const kCycle = getActionPromptBadge(controlSettings, 'navalCycleAmmo', activeDevice);
  const kAim = getActionPromptBadge(controlSettings, 'navalAim', activeDevice);
  const kMortar = getActionPromptBadge(controlSettings, 'navalMortar', activeDevice);
  const kSwivel = getActionPromptBadge(controlSettings, 'navalSwivel', activeDevice);
  const kBrace = getActionPromptBadge(controlSettings, 'jump', activeDevice);
  const kSpyglass = getActionPromptBadge(controlSettings, 'navalSpyglass', activeDevice);
  const kSailUp = getActionPromptBadge(controlSettings, 'sailUp', activeDevice);
  const kSailDown = getActionPromptBadge(controlSettings, 'sailDown', activeDevice);
  const kBoard = getActionPromptBadge(controlSettings, 'ultimateInteract', activeDevice);

  useEffect(() => {
    if (phase !== 'playing' || !isSailing || activePanel) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }

      if (e.code === 'KeyW' || e.code === 'ArrowUp' || e.code === 'KeyS' || e.code === 'ArrowDown') {
        const now = performance.now();
        if (e.repeat && now - lastSailHoldStepRef.current < 420) {
          return;
        }
        lastSailHoldStepRef.current = now;
        e.preventDefault();
        stepOpenSeaSailGear(e.code === 'KeyW' || e.code === 'ArrowUp' ? 1 : -1);
        return;
      }

      if (e.code === 'KeyK' && !e.repeat) {
        e.preventDefault();
        cycleOpenSeaWeaponOption();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, isSailing, activePanel, cycleOpenSeaWeaponOption, stepOpenSeaSailGear]);

  if (phase !== 'playing') return null;

  const settlement = openSea.pendingSettlement;
  if (!isSailing && !settlement) return null;

  const travelLocked = openSea.inCombat || weather === 'squall';
  const hullPct = Math.max(0, Math.min(100, Math.round((ship.hull / Math.max(1, ship.maxHull)) * 100)));
  const filledNodes = Math.ceil((hullPct / 100) * profile.hullNodes);

  // Nearby live vessels sorted by distance
  const nearbyVessels = openSea.vessels
    .filter((v) => v.status === 'active' || v.status === 'disabled')
    .map((v) => ({
      vessel: v,
      dist: Math.round(Math.hypot(v.body.x - simWorld.shipPos.x, v.body.z - simWorld.shipPos.z)),
    }))
    .sort((a, b) => a.dist - b.dist);

  const selectedEntry =
    nearbyVessels.find((e) => e.vessel.id === openSea.selectedVesselId) ?? nearbyVessels[0] ?? null;

  // Check if any disabled ship is ready to grapple
  const nearestDisabled = nearbyVessels.find((e) => e.vessel.status === 'disabled')?.vessel ?? null;
  const grappleCheck = nearestDisabled
    ? validateGrappleBoarding({
        playerPos: simWorld.shipPos,
        playerSailGear: hudSailGear,
        grappleRange: profile.grappleRange,
        vessel: nearestDisabled,
        islands: db.islands,
      })
    : null;

  // Check nearby un-dived shipwreck
  const nearbyWreck = SHIPWRECK_DIVE_SITES.map((s) => ({
    site: s,
    dist: Math.round(Math.hypot(s.x - simWorld.shipPos.x, s.z - simWorld.shipPos.z)),
  }))
    .filter((w) => !openSea.divedShipwreckIds.includes(w.site.id) && w.dist <= 26)
    .sort((a, b) => a.dist - b.dist)[0];

  const inspectedVessel =
    openSea.spyglassActive && openSea.spyglassInspectedVesselId
      ? openSea.vessels.find((v) => v.id === openSea.spyglassInspectedVesselId) ?? null
      : null;

  const activeSectorLabel =
    openSea.mortarAimActive
      ? 'MORTAR AIM'
      : openSea.activeSector === 'port'
        ? openSea.isAiming
          ? 'PORT BROADSIDE'
          : openSea.heavyAmmo > 0
            ? 'PORT HEAVY SHOT'
            : 'PORT BROADSIDE'
        : openSea.activeSector === 'starboard'
          ? openSea.isAiming
            ? 'STARBOARD BROADSIDE'
            : openSea.heavyAmmo > 0
              ? 'STARBOARD HEAVY SHOT'
              : 'STARBOARD BROADSIDE'
          : openSea.activeSector === 'bow'
            ? openSea.useDoubleShotBow && profile.hasDoubleShot
              ? 'BOW DOUBLE SHOT'
              : 'BOW CHAIN-SHOT'
            : 'STERN FIRE BARRELS';

  const activeWeakSpotCount = nearbyVessels.reduce(
    (sum, e) => sum + (e.dist <= 65 ? e.vessel.weakSpots.length : 0),
    0,
  );
  const enemyBarrelCount = openSea.fireBarrels.filter(
    (b) => b.fromTeam === 'enemy' && Math.hypot(b.x - simWorld.shipPos.x, b.z - simWorld.shipPos.z) <= 56,
  ).length;

  return (
    <>
      {/* SPYGLASS OPTICAL OVERLAY */}
      {isSailing && openSea.spyglassActive && !activePanel && (
        <div
          data-testid="spyglass-overlay"
          className="fixed inset-0 z-20 pointer-events-none flex flex-col items-center justify-center pb-24"
        >
          <div className="w-[300px] h-[300px] sm:w-[390px] sm:h-[390px] rounded-full border-4 border-[#d4a24c]/85 shadow-[0_0_0_9999px_rgba(6,14,22,0.58)] relative flex items-center justify-center">
            <div className="w-8 h-[1px] bg-[#f4c96b]/75 absolute" />
            <div className="h-8 w-[1px] bg-[#f4c96b]/75 absolute" />
          </div>
          <div className="mt-4 w-[360px] max-w-[92vw] pointer-events-auto space-y-2">
            {inspectedVessel ? (
              <div
                data-testid="spyglass-recon-card"
                className="bg-[#0a1826]/95 border border-[#d4a24c]/65 rounded-lg px-3.5 py-2.5 text-xs space-y-1.5 shadow-xl"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display font-bold text-[#f4c96b] truncate">
                    {inspectedVessel.name}
                  </span>
                  <span className="font-mono-num text-[10.5px] text-[#4fd1c5] uppercase shrink-0">
                    {BLACK_FLAG_VESSEL_BLUEPRINTS[inspectedVessel.shipClass].label} · Lv {inspectedVessel.tierLevel}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11px] font-mono-num text-[#c7d8e6]">
                  <span>
                    Hull {inspectedVessel.hull}/{inspectedVessel.maxHull} ({inspectedVessel.hullNodes}/{inspectedVessel.maxHullNodes} Nodes)
                  </span>
                  <span className={inspectedVessel.isPirateHunter ? 'text-[#ff6b57] font-bold' : 'text-[#9ec7d8]'}>
                    {inspectedVessel.isPirateHunter ? 'PIRATE HUNTER' : inspectedVessel.faction.toUpperCase()}
                  </span>
                </div>
                <div className="text-[11px] font-mono-num text-[#f7eed9] border-t border-[#d4a24c]/25 pt-1">
                  Cargo: <span className="text-[#f4c96b] font-bold">{inspectedVessel.cargo.gold}G</span>
                  {' · '}
                  {inspectedVessel.cargo.materials.map((m) => `${m.qty}x ${m.itemId}`).join(', ')}
                </div>
              </div>
            ) : (
              <div className="bg-[#0a1826]/92 border border-[#d4a24c]/45 rounded-md px-3 py-2 text-center text-[11px] font-mono-num text-[#c7d8e6]">
                Sweep {isPs5 ? 'right stick' : 'mouse'} across the horizon to inspect hostile vessels · [{kSpyglass}] Close Spyglass
              </div>
            )}
          </div>
        </div>
      )}

      {/* OPEN-SEA NAVAL HELM HUD (Visible whenever sailing in seamless open world) */}
      {isSailing && !activePanel && (
        <div
          data-testid="open-sea-naval-hud"
          className="fixed inset-0 z-20 pointer-events-none"
        >
          {/* LEFT EDGE: 4-Gear Sail Ladder + Wave Sea Regime + Tactical Pivot Indicator */}
          <div className="fixed left-3 bottom-24 pointer-events-auto bg-[#0b1826]/90 border border-[#d4a24c]/35 rounded-lg p-2 w-28 space-y-1.5">
            <div className="flex items-center justify-between text-[10px] font-mono-num uppercase text-[#9ec7d8]">
              <span className="flex items-center gap-1">
                <Wind className="w-3 h-3 text-[#f4c96b]" /> Sails
              </span>
              <span className="text-[#f7eed9] font-bold">{hudSpeedKnots}kn</span>
            </div>

            <div className="space-y-1">
              {SAIL_GEARS.map((g) => {
                const active = hudSailGear === g.id;
                const locked = g.id === 'travel' && travelLocked;
                return (
                  <button
                    key={g.id}
                    type="button"
                    disabled={locked}
                    data-testid={`sail-gear-${g.id}`}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      setOpenSeaSailGear(g.id);
                    }}
                    className={`w-full px-2 py-1 rounded text-[10.5px] font-mono-num font-bold flex items-center justify-between cursor-pointer transition-colors ${
                      locked
                        ? 'bg-[#1a151c] text-[#7c6a73] border border-[#ff6b57]/30 cursor-not-allowed'
                        : active
                          ? 'bg-[#d4a24c] text-[#0b1826]'
                          : 'bg-[#122538] hover:bg-[#1a344e] text-[#c7d8e6] border border-[#d4a24c]/20'
                    }`}
                  >
                    <span>{g.short}</span>
                    {locked ? (
                      <Lock className="w-3 h-3 text-[#ff6b57]" />
                    ) : (
                      <span className="text-[9px] opacity-85">{active ? 'ON' : ''}</span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="border-t border-[#d4a24c]/20 pt-1 text-[9.5px] font-mono-num text-[#9ec7d8] space-y-0.5">
              <div className="flex items-center justify-between">
                <Waves className="w-3 h-3 text-[#4fd1c5]" />
                <span className="uppercase text-[#f7eed9]">{hudWaveRegime} sea</span>
              </div>
              {openSea.activeCurrentName && (openSea.activeCurrentBonusKnots ?? 0) > 0 && (
                <div
                  data-testid="sail-current-boost-badge"
                  className="text-[#4fd1c5] font-bold text-center bg-[#0d2d3a] border border-[#4fd1c5]/40 rounded px-1 py-0.5"
                >
                  CURRENT +{openSea.activeCurrentBonusKnots}kn
                </div>
              )}
              {hudIsPivoting && (
                <div className="text-[#f4c96b] font-bold uppercase text-center">Pivot Turn!</div>
              )}
              <div className="text-[9px] text-[#b4c8d8] text-center pt-0.5 border-t border-[#d4a24c]/15">
                {isPs5 ? `${kSailUp}/${kSailDown} Speed · ${kCycle} Weapon` : `[${kSailUp}/${kSailDown}] Speed · [${kCycle}] Cycle`}
              </div>
            </div>
          </div>

          {/* RIGHT EDGE: 4-Tier Wanted Level + Spyglass + Squadron Action + Selected Ship Card */}
          <div className="fixed right-3 top-36 sm:top-40 pointer-events-auto flex flex-col items-end gap-1.5 w-64">
            {/* 4-Tier Wanted Level + Spyglass & Squadron Row */}
            <div className="bg-[#0b1826]/92 border border-[#d4a24c]/35 rounded-lg px-2.5 py-2 w-full space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-mono-num uppercase tracking-wider text-[#9ec7d8]">
                  Wanted Heat
                </span>
                <div
                  data-testid="wanted-tier-indicator"
                  className="flex items-center gap-1 font-mono-num text-[11px]"
                >
                  {[1, 2, 3, 4].map((t) => (
                    <Skull
                      key={t}
                      className={`w-3.5 h-3.5 ${
                        openSea.wanted.tier >= t ? 'text-[#ff5252]' : 'text-[#31475c]'
                      }`}
                    />
                  ))}
                  <span className="ml-1 font-bold text-[#f7eed9]">T{openSea.wanted.tier}</span>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  data-testid="open-sea-spyglass-btn"
                  onClick={() => toggleOpenSeaSpyglass()}
                  className={`flex-1 py-1 px-2 rounded text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer border ${
                    openSea.spyglassActive
                      ? 'bg-[#d4a24c] text-[#0c1a27] border-[#fff1c2]'
                      : 'bg-[#12263a] hover:bg-[#1a3652] text-[#f7eed9] border-[#d4a24c]/35'
                  }`}
                >
                  <Binoculars className="w-3.5 h-3.5" />
                  <span>[{kSpyglass}] Spyglass</span>
                </button>
                <button
                  type="button"
                  data-testid="spawn-open-sea-squadron-btn"
                  onClick={() => spawnNearbyOpenSeaSquadron({ kind: 'patrol' })}
                  className="flex-1 py-1 px-2 rounded text-[11px] font-bold bg-[#7a2422] hover:bg-[#992d2a] text-[#fff2e6] border border-[#ff8a80]/50 inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Swords className="w-3.5 h-3.5" />
                  <span>Engage Fleet</span>
                </button>
              </div>
            </div>

            {/* Nearest / Selected Hostile Vessel Status Card */}
            {selectedEntry && (
              <div
                data-testid="selected-open-sea-vessel"
                className={`bg-[#0b1826]/92 border rounded-lg px-2.5 py-2 w-full space-y-1 ${
                  selectedEntry.vessel.status === 'disabled'
                    ? 'border-[#ff5252]'
                    : 'border-[#d4a24c]/35'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const idx = nearbyVessels.findIndex((e) => e.vessel.id === selectedEntry.vessel.id);
                      const next = nearbyVessels[(idx + 1) % nearbyVessels.length];
                      if (next) selectOpenSeaVessel(next.vessel.id);
                    }}
                    className="text-left min-w-0 cursor-pointer"
                  >
                    <div className="font-semibold text-xs text-[#f7eed9] truncate flex items-center gap-1">
                      <Crosshair className="w-3 h-3 text-[#f4c96b] shrink-0" />
                      <span>{selectedEntry.vessel.name}</span>
                    </div>
                  </button>
                  <span className="font-mono-num text-[10.5px] font-bold text-[#f4c96b] shrink-0">
                    {selectedEntry.dist}m
                  </span>
                </div>

                <div className="flex items-center justify-between text-[10px] font-mono-num text-[#9ec7d8]">
                  <span className="uppercase">
                    {BLACK_FLAG_VESSEL_BLUEPRINTS[selectedEntry.vessel.shipClass].label} · Lv{' '}
                    {selectedEntry.vessel.tierLevel}
                  </span>
                  <span
                    className={
                      selectedEntry.vessel.status === 'disabled'
                        ? 'text-[#ff5252] font-bold'
                        : selectedEntry.vessel.isPirateHunter
                          ? 'text-[#ff8a80] font-bold'
                          : 'text-[#c7d8e6]'
                    }
                  >
                    {selectedEntry.vessel.status === 'disabled'
                      ? '1% DISABLED · BOARD!'
                      : `${selectedEntry.vessel.hull}/${selectedEntry.vessel.maxHull} HP`}
                  </span>
                </div>

                {/* Enemy Hull Progress Bar (Turns Vivid Red at 1% Disabled) */}
                <div className="h-1.5 rounded-xs bg-[#08121c] overflow-hidden">
                  <div
                    className={
                      selectedEntry.vessel.status === 'disabled' ? 'h-full bg-[#ff3b30]' : 'h-full bg-[#dc4539]'
                    }
                    style={{
                      width: `${Math.max(
                        selectedEntry.vessel.status === 'disabled' ? 4 : 0,
                        Math.round(
                          (selectedEntry.vessel.hull / Math.max(1, selectedEntry.vessel.maxHull)) * 100,
                        ),
                      )}%`,
                    }}
                  />
                </div>

                {selectedEntry.vessel.weakSpots.length > 0 && (
                  <div className="text-[10px] font-mono-num font-bold text-[#ffbe3b]">
                    {selectedEntry.vessel.weakSpots.length} Weak Spot Exposed — Press [{kSwivel}] Swivel!
                  </div>
                )}
              </div>
            )}

            {/* Crew Naval Battle Stations & Helmsman Assignment Card */}
            <div
              data-testid="open-sea-crew-stations-card"
              className="bg-[#0b1826]/90 border border-[#d4a24c]/30 rounded-lg px-2.5 py-2 w-full space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2 text-[10px] font-mono-num uppercase text-[#9ec7d8]">
                <span className="flex items-center gap-1">
                  <Users className="w-3 h-3 text-[#4fd1c5]" /> Crew Stations
                </span>
                <button
                  type="button"
                  data-testid="assign-helmsman-btn"
                  onClick={() => {
                    if (recruitedCrew.length === 0) return;
                    const curIdx = recruitedCrew.findIndex((c) => c.id === openSea.assignedHelmsmanId);
                    const nextMember =
                      curIdx === -1
                        ? recruitedCrew[recruitedCrew.length > 1 ? 1 : 0]
                        : curIdx + 1 < recruitedCrew.length
                          ? recruitedCrew[curIdx + 1]
                          : null;
                    assignOpenSeaHelmsman(nextMember ? nextMember.id : null);
                  }}
                  className="text-[9.5px] px-1.5 py-0.5 rounded bg-[#132c40] hover:bg-[#1b3d59] text-[#f4c96b] border border-[#d4a24c]/35 cursor-pointer"
                >
                  Helm: {crewAssists.helmsmanName ? crewAssists.helmsmanName.split(' ')[0] : 'Assign'}
                </button>
              </div>
              {crewAssists.stationBadges.length > 0 ? (
                <div className="flex flex-wrap gap-1">
                  {crewAssists.stationBadges.map((b) => (
                    <span
                      key={b.id}
                      className="text-[9.5px] font-mono-num px-1.5 py-0.5 rounded bg-[#112638] text-[#d8f3f0] border border-[#4fd1c5]/30"
                      title={`${b.crewName} (${b.station}): ${b.perk}`}
                    >
                      {b.station}: {b.perk}
                    </span>
                  ))}
                </div>
              ) : (
                <div className="text-[10px] text-[#8fa9be]">
                  Assign a Helmsman or recruit Sniper / Navigator crew for battle assists.
                </div>
              )}
            </div>
          </div>

          {/* BOTTOM-CENTER: Hull Nodes, Brace Cue, Camera-Aimed Weapons & Contextual Board/Dive (Hidden during Spyglass zoom) */}
          {!openSea.spyglassActive && (
            <div className="fixed bottom-[82px] left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5 max-w-[96vw]">
              {/* Contextual Grapple & Board OR Dive Shipwreck Prompt */}
              {grappleCheck && nearestDisabled && (
                <button
                  type="button"
                  data-testid="open-sea-grapple-board-btn"
                  onClick={() => boardOpenSeaVessel(nearestDisabled.id)}
                  className={`pointer-events-auto px-4 py-1.5 rounded-md text-xs font-bold inline-flex items-center gap-2 border cursor-pointer ${
                    grappleCheck.allowed
                      ? 'bg-[#d4a24c] hover:bg-[#e5b660] text-[#0c1a27] border-[#fff1c2]'
                      : 'bg-[#1b2938]/95 text-[#f7eed9] border-[#ff6b57]/60'
                  }`}
                >
                  <Anchor className="w-4 h-4" />
                  <span>
                    {grappleCheck.allowed
                      ? `[${kBoard}] Grapple & Board ${nearestDisabled.name} (100% Plunder)`
                      : grappleCheck.reason}
                  </span>
                </button>
              )}

              {nearbyWreck && (
                <button
                  type="button"
                  data-testid="open-sea-dive-wreck-btn"
                  onClick={() => diveShipwreckSite(nearbyWreck.site.id)}
                  className="pointer-events-auto px-4 py-1.5 rounded-md text-xs font-bold bg-[#164a5c] hover:bg-[#1e647a] text-[#fff6e5] border border-[#f4c96b]/70 inline-flex items-center gap-2 cursor-pointer"
                >
                  <Compass className="w-4 h-4 text-[#f4c96b]" />
                  <span>
                    [{kBoard}] Dive {nearbyWreck.site.name} ({nearbyWreck.dist}m ·{' '}
                    {profile.hasDivingBell ? 'Diving Bell Ready' : 'Requires Diving Bell'})
                  </span>
                </button>
              )}

              {/* Compact Foldable Open-Sea Combat Log */}
              <CompactFoldableLog
                title="Naval Helm Log"
                testId="open-sea-naval-log"
                maxWidthClass="w-[560px] max-w-[94vw]"
                anchorDirection="up"
                items={[...openSea.log].reverse().map((entry) => ({
                  id: entry.id,
                  tag:
                    entry.tone === 'boarding'
                      ? 'BOARD'
                      : entry.tone === 'victory'
                        ? 'LOOT'
                        : entry.tone === 'warning'
                          ? 'ALERT'
                          : 'SEA',
                  text: entry.text,
                  tone:
                    entry.tone === 'boarding'
                      ? 'teal'
                      : entry.tone === 'victory'
                        ? 'gold'
                        : entry.tone === 'warning'
                          ? 'crimson'
                          : 'navy',
                }))}
              />

              {/* Main Black Flag Single-Row Weapon & Hull Strip */}
              <div className="pointer-events-auto bg-[#0b1826]/92 border border-[#d4a24c]/40 rounded-lg px-2.5 py-1.5 flex flex-wrap lg:flex-nowrap items-center justify-center gap-1.5 shadow-lg">
                {/* Segmented Hull Armor Nodes */}
                <div className="flex flex-col gap-0.5 pr-2 border-r border-[#d4a24c]/25 min-w-[108px]">
                <div className="flex items-center justify-between text-[10px] font-mono-num">
                  <span className="text-[#9ec7d8] uppercase flex items-center gap-1">
                    <Ship className="w-3 h-3 text-[#f4c96b]" /> Hull
                  </span>
                  <span className={hullPct <= 30 ? 'text-[#ff6b57] font-bold' : 'text-[#f7eed9] font-bold'}>
                    {ship.hull}/{ship.maxHull}
                  </span>
                </div>
                <div className="flex gap-0.5">
                  {Array.from({ length: profile.hullNodes }).map((_, i) => (
                    <div
                      key={i}
                      className={`h-2 flex-1 rounded-xs ${
                        i < filledNodes
                          ? hullPct <= 30
                            ? 'bg-[#dc4539]'
                            : 'bg-[#2aa89c]'
                          : 'bg-[#172838]'
                      }`}
                    />
                  ))}
                </div>
              </div>

              {/* Active Camera-Aimed Sector + Primary Fire */}
              <button
                type="button"
                data-testid="open-sea-fire-sector-btn"
                onClick={() => fireOpenSeaWeapon('sector')}
                className="px-3 py-1.5 rounded text-xs font-bold bg-[#c84236] hover:bg-[#dc4f42] text-[#fff6e5] border border-[#f4c96b]/70 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Flame className="w-3.5 h-3.5" />
                <span>[{kFire}] {activeSectorLabel}</span>
              </button>

              {/* [K] Cycle Firing Option (Bow -> Starboard -> Port -> Stern Barrels -> Mortar) */}
              <button
                type="button"
                data-testid="open-sea-cycle-weapon-btn"
                onClick={() => cycleOpenSeaWeaponOption()}
                title="Cycle Naval Firing Option [K]: Bow Front -> Starboard -> Port -> Stern Barrels -> Mortar"
                className="px-2.5 py-1.5 rounded text-xs font-bold bg-[#1a344c] hover:bg-[#244766] text-[#f4c96b] border border-[#d4a24c]/45 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>[{kCycle}] Cycle</span>
              </button>

              {/* Aim Toggle (Tightens Water Ribbon for Round/Heated vs Heavy Shot) */}
              <button
                type="button"
                data-testid="open-sea-aim-btn"
                onClick={() => setOpenSeaAiming(!openSea.isAiming)}
                className={`px-2.5 py-1.5 rounded text-xs font-bold inline-flex items-center gap-1 cursor-pointer border whitespace-nowrap ${
                  openSea.isAiming
                    ? 'bg-[#d4a24c] text-[#0c1a27] border-[#fff1c2]'
                    : 'bg-[#13283d] hover:bg-[#1b3855] text-[#c7d8e6] border-[#d4a24c]/30'
                }`}
              >
                <Crosshair className="w-3.5 h-3.5" />
                <span>[{kAim}] {openSea.isAiming ? 'Aimed Round' : `Heavy (${openSea.heavyAmmo})`}</span>
              </button>

              {/* Mortar Mode Toggle */}
              <button
                type="button"
                data-testid="open-sea-mortar-btn"
                onClick={() =>
                  openSea.mortarAimActive ? fireOpenSeaWeapon('mortar') : toggleOpenSeaMortarAim()
                }
                className={`px-2.5 py-1.5 rounded text-xs font-bold inline-flex items-center gap-1 cursor-pointer border whitespace-nowrap ${
                  openSea.mortarAimActive
                    ? 'bg-[#2aa89c] text-[#091822] border-[#a8fff5]'
                    : 'bg-[#122e3d] hover:bg-[#194054] text-[#d6f7ff] border-[#4fd1c5]/40'
                }`}
              >
                <Target className="w-3.5 h-3.5" />
                <span>
                  [{kMortar}] {openSea.mortarAimActive ? 'Launch Mortar' : `Mortar (${openSea.mortarAmmo})`}
                </span>
              </button>

              {/* Precision Swivel Lock (Weak Spots & Barrel Intercept) */}
              <button
                type="button"
                data-testid="open-sea-swivel-btn"
                onClick={() => fireOpenSeaWeapon('swivel')}
                className={`px-2.5 py-1.5 rounded text-xs font-bold inline-flex items-center gap-1 cursor-pointer border whitespace-nowrap ${
                  activeWeakSpotCount > 0 || enemyBarrelCount > 0
                    ? 'bg-[#b35c14] hover:bg-[#cc6b1a] text-[#fff6e5] border-[#ffbe3b]'
                    : 'bg-[#132638] hover:bg-[#1c3650] text-[#c7d8e6] border-[#d4a24c]/25'
                }`}
              >
                <Crosshair className="w-3.5 h-3.5" />
                <span>
                  [{kSwivel}] Swivel
                  {enemyBarrelCount > 0
                    ? ` (${enemyBarrelCount} Barrel)`
                    : activeWeakSpotCount > 0
                      ? ` (${activeWeakSpotCount} Weak)`
                      : ''}
                </span>
              </button>

              {/* Brace Hold / Toggle (Highlights Amber on Orange Deck-Glow Timing Cue) */}
              <button
                type="button"
                data-testid="open-sea-brace-btn"
                onMouseDown={() => setOpenSeaBracing(true)}
                onMouseUp={() => setOpenSeaBracing(false)}
                onMouseLeave={() => setOpenSeaBracing(false)}
                onClick={() => setOpenSeaBracing(!openSea.isBracing)}
                className={`px-2.5 py-1.5 rounded text-xs font-bold inline-flex items-center gap-1 cursor-pointer border whitespace-nowrap ${
                  openSea.isBracing
                    ? 'bg-[#2aa89c] text-[#081520] border-[#d6fff8]'
                    : openSea.braceTimingBonusActive
                      ? 'bg-[#d96b16] text-[#fff8eb] border-[#ffd166]'
                      : 'bg-[#17363a] hover:bg-[#1f494f] text-[#c8f7f1] border-[#4fd1c5]/40'
                }`}
              >
                <Shield className="w-3.5 h-3.5" />
                <span>
                  [{kBrace}] {openSea.isBracing ? 'BRACING' : openSea.braceTimingBonusActive ? 'BRACE NOW!' : 'Brace'}
                </span>
              </button>

              {/* Double Shot Toggle when Bow Chasers II is unlocked */}
              {profile.hasDoubleShot && openSea.activeSector === 'bow' && (
                <button
                  type="button"
                  onClick={() => toggleOpenSeaBowDoubleShot()}
                  className="px-2 py-1.5 rounded text-[11px] font-bold bg-[#1a344c] text-[#f4c96b] border border-[#f4c96b]/40 cursor-pointer"
                >
                  {openSea.useDoubleShotBow ? 'Mode: Double' : 'Mode: Chain'}
                </button>
              )}

              {/* Quick Harbourmaster Shipyard Shortcut */}
              <button
                type="button"
                data-testid="open-sea-shipyard-btn"
                onClick={() => setActivePanel('craft')}
                className="px-2.5 py-1.5 rounded text-xs font-bold bg-[#1d2e40] hover:bg-[#273f57] text-[#f4c96b] border border-[#d4a24c]/35 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <Wrench className="w-3.5 h-3.5" />
                <span>Shipyard</span>
              </button>
            </div>
          </div>
          )}
        </div>
      )}

      {/* POST-BOARDING SETTLEMENT MODAL (100% Plunder + Captain's Lockbox + Repair / Fleet / Lower Wanted) */}
      {settlement && (
        <div
          data-testid="post-boarding-settlement-modal"
          className="fixed inset-0 z-50 bg-[#06111c]/82 flex items-center justify-center p-4 pointer-events-auto"
        >
          <div className="nautical-panel rounded-xl max-w-lg w-full p-5 space-y-4">
            <div className="text-center space-y-1">
              <div className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-[#1a3248] border border-[#f4c96b]/60">
                <Trophy className="w-5 h-5 text-[#f4c96b]" />
              </div>
              <h2 className="font-display font-bold text-xl text-[#f7eed9]">
                Vessel Captured: {settlement.vesselName}
              </h2>
              <p className="text-xs font-mono-num text-[#9ec7d8]">
                {BLACK_FLAG_VESSEL_BLUEPRINTS[settlement.shipClass].label} (Lv {settlement.tierLevel}) · 100% Deck Plunder Claimed
              </p>
            </div>

            <div className="bg-[#0c1b29] border border-[#d4a24c]/30 rounded-lg p-3 space-y-1.5 text-xs font-mono-num">
              <div className="flex items-center justify-between">
                <span className="text-[#9ec7d8]">Cargo Plunder (100%)</span>
                <span className="text-[#f4c96b] font-bold">+{settlement.goldPlunder}G Reales</span>
              </div>
              {settlement.hasCaptainsLockbox && (
                <div className="flex items-center justify-between text-[#4fd1c5]">
                  <span>Captain&apos;s Lockbox Bonus (+10%)</span>
                  <span className="font-bold">+{settlement.lockboxBonusGold}G &amp; Bonus Cargo</span>
                </div>
              )}
              <div className="flex items-center justify-between text-[#c7d8e6]">
                <span>Salvaged Materials</span>
                <span>{settlement.materials.map((m) => `${m.qty}x ${m.itemId}`).join(', ')}</span>
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-[11px] font-mono-num uppercase tracking-wider text-[#9ec7d8]">
                Choose Captured Hull Fate
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <button
                  type="button"
                  data-testid="settlement-repair-btn"
                  onClick={() => resolvePostBoardingSettlement('repair')}
                  className="p-3 rounded-lg bg-[#163f3a] hover:bg-[#1e544d] border border-[#4fd1c5]/50 text-left space-y-1 cursor-pointer"
                >
                  <div className="font-bold text-xs text-[#e0fff9]">Repair Vessel</div>
                  <div className="text-[10.5px] text-[#9ec7d8]">
                    Strip hull planks to restore +55% of Dawnbreaker&apos;s Hull Nodes.
                  </div>
                </button>

                <button
                  type="button"
                  data-testid="settlement-fleet-btn"
                  onClick={() => resolvePostBoardingSettlement('fleet')}
                  className="p-3 rounded-lg bg-[#1a3350] hover:bg-[#23456b] border border-[#f4c96b]/50 text-left space-y-1 cursor-pointer"
                >
                  <div className="font-bold text-xs text-[#f4c96b]">Send to Fleet</div>
                  <div className="text-[10.5px] text-[#c7d8e6]">
                    Induct ship into your Fleet for passive Suncrest trade dispatches.
                  </div>
                </button>

                <button
                  type="button"
                  data-testid="settlement-lower-wanted-btn"
                  disabled={settlement.isPirateHunter || openSea.wanted.tier === 0}
                  onClick={() => resolvePostBoardingSettlement('lower-wanted')}
                  className="p-3 rounded-lg bg-[#352028] hover:bg-[#492a35] disabled:opacity-45 border border-[#ff8a80]/50 text-left space-y-1 cursor-pointer"
                >
                  <div className="font-bold text-xs text-[#ffd4ce]">Lower Wanted</div>
                  <div className="text-[10.5px] text-[#c7d8e6]">
                    {settlement.isPirateHunter
                      ? 'Pirate Hunters cannot lower Heat.'
                      : openSea.wanted.tier === 0
                        ? 'Wanted Heat is already Tier 0.'
                        : `Drop Wanted Level from T${openSea.wanted.tier} to T${openSea.wanted.tier - 1}.`}
                  </div>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
