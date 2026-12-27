import React, { useEffect, useRef, useState } from 'react';
import {
  Anchor,
  CheckCircle2,
  CloudRain,
  Compass,
  Download,
  Flame,
  Hammer,
  Lock,
  Save,
  ScrollText,
  Shield,
  Sparkles,
  Sun,
  Swords,
  Trash2,
  Upload,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { IslandControlState, WeatherState } from '../data/schema';
import {
  ActivePanel,
  ActivityLogEntry,
  computeCrewShipBonuses,
  getCurrentBountyTier,
  useGameStore,
} from '../game/store';
import { simWorld } from '../game/simState';
import { computeDodgeProfile, getClassKitForFighter } from '../game/openWorldCombat';
import { ClassStyleIdentityRow } from './ClassStyleWidgets';
import { evaluateRouteGate, validateStoryReferences } from '../game/storyEngine';
import { SAGA2_BIOMES, createSaga2PreviewIsland } from '../game/variations';
import {
  TINY_INTERMEDIATE_ISLETS,
  getIslandCoastRadiusAtAngle,
  getIslandGeologyProfile,
} from '../game/worldMath';
import {
  OCEAN_CURRENT_LANES,
  computeCrewNavalAssists,
  sampleWindAndSeaCurrent,
} from '../game/openSeaNavalEngine';
import {
  AlmanacReportRecord,
  CampaignTableKey,
  UploadedPackRecord,
  WorldPulseSummary,
  fetchAlmanacReportsApi,
  fetchUploadedPacksApi,
  fetchWorldSummaryApi,
  postWorldDispatchApi,
  runAlmanacDigestApi,
  uploadVoyagePackApi,
} from '../game/cloudSync';
import schemaV4Sql from '../data/schema-v4.sql?raw';
import { CrewAutonomySection } from './CrewAutonomySection';
import { CrewAiFeedPanel } from './CrewAiFeedPanel';
import { HarbourmasterShipyardPanel } from './HarbourmasterShipyardPanel';
import {
  InventoryFilterCategory,
  computeWeaponDelta,
  filterAndSortInventory,
} from '../game/uiPreferences';
import { useMenuFocusNav } from '../hooks/useMenuFocusNav';
import { soundFx } from '../game/audio';

export function ManagementDrawers({
  embeddedPanel,
}: {
  embeddedPanel?: Exclude<ActivePanel, null | 'story'>;
} = {}) {
  const phase = useGameStore((s) => s.phase);
  const storeActivePanel = useGameStore((s) => s.activePanel);
  const activePanel = embeddedPanel ?? storeActivePanel;
  const setActivePanel = useGameStore((s) => s.setActivePanel);

  const db = useGameStore((s) => s.db);
  const gold = useGameStore((s) => s.gold);
  const bounty = useGameStore((s) => s.bounty);
  const inventory = useGameStore((s) => s.inventory);
  const unlockedIslands = useGameStore((s) => s.unlockedIslands);
  const discoveredLandmarks = useGameStore((s) => s.discoveredLandmarks);
  const clearedEncounters = useGameStore((s) => s.clearedEncounters);
  const placedBuilds = useGameStore((s) => s.placedBuilds);
  const selectedBuildBlueprintId = useGameStore((s) => s.selectedBuildBlueprintId);
  const ship = useGameStore((s) => s.ship);
  const currentIslandId = useGameStore((s) => s.currentIslandId);
  const timeOfDay = useGameStore((s) => s.timeOfDay);
  const weather = useGameStore((s) => s.weather);
  const timePaused = useGameStore((s) => s.timePaused);
  const hasSave = useGameStore((s) => s.hasSave);

  const activeCrewId = useGameStore((s) => s.activeCrewId);
  const setActiveCrewMember = useGameStore((s) => s.setActiveCrewMember);
  const recruitCrewMember = useGameStore((s) => s.recruitCrewMember);
  const openCrewTalk = useGameStore((s) => s.openCrewTalk);
  const feedCrewMember = useGameStore((s) => s.feedCrewMember);
  const equipWeapon = useGameStore((s) => s.equipWeapon);
  const craftWeapon = useGameStore((s) => s.craftWeapon);
  const fuseItemToWeapon = useGameStore((s) => s.fuseItemToWeapon);
  const cookMeal = useGameStore((s) => s.cookMeal);
  const selectBuildBlueprint = useGameStore((s) => s.selectBuildBlueprint);
  const placeBuildObject = useGameStore((s) => s.placeBuildObject);
  const clearBuiltObjects = useGameStore((s) => s.clearBuiltObjects);
  const fastTravelToIsland = useGameStore((s) => s.fastTravelToIsland);
  const startCombatEncounter = useGameStore((s) => s.startCombatEncounter);
  const openBossEncounterDialogue = useGameStore((s) => s.openBossEncounterDialogue);
  const acceptQuest = useGameStore((s) => s.acceptQuest);
  const changeIslandControl = useGameStore((s) => s.changeIslandControl);
  const saveGame = useGameStore((s) => s.saveGame);
  const loadGame = useGameStore((s) => s.loadGame);
  const resetNewVoyage = useGameStore((s) => s.resetNewVoyage);
  const exportDatabaseJson = useGameStore((s) => s.exportDatabaseJson);
  const importDatabaseJson = useGameStore((s) => s.importDatabaseJson);
  const setTimeOfDay = useGameStore((s) => s.setTimeOfDay);
  const setWeather = useGameStore((s) => s.setWeather);
  const toggleTimePaused = useGameStore((s) => s.toggleTimePaused);
  const debugAdjustBounty = useGameStore((s) => s.debugAdjustBounty);
  const debugGrantMaterials = useGameStore((s) => s.debugGrantMaterials);
  const gatherResourceNode = useGameStore((s) => s.gatherResourceNode);
  const gatheredNodes = useGameStore((s) => s.gatheredNodes);

  const story = useGameStore((s) => s.story);
  const saga2Biome = useGameStore((s) => s.saga2Biome);
  const teleportToSaga2Preview = useGameStore((s) => s.teleportToSaga2Preview);
  const cloudSaveSlots = useGameStore((s) => s.cloudSaveSlots);
  const cloudSyncBusy = useGameStore((s) => s.cloudSyncBusy);
  const saveToCloudSlot = useGameStore((s) => s.saveToCloudSlot);
  const loadFromCloudSlot = useGameStore((s) => s.loadFromCloudSlot);
  const deleteCloudSlot = useGameStore((s) => s.deleteCloudSlot);
  const updateCampaignTableRecord = useGameStore((s) => s.updateCampaignTableRecord);
  const resetCampaignTableOverrides = useGameStore((s) => s.resetCampaignTableOverrides);
  const activityLog = useGameStore((s) => s.activityLog);
  const crewAiFeed = useGameStore((s) => s.crewAiFeed);
  const clearActivityLog = useGameStore((s) => s.clearActivityLog);

  const [selectedWeaponForFuse, setSelectedWeaponForFuse] = useState('wpn-sea-cutlass');
  const [logCategoryFilter, setLogCategoryFilter] = useState<'all' | ActivityLogEntry['category']>('all');
  const [jsonBuffer, setJsonBuffer] = useState('');
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const [dataSubTab, setDataSubTab] = useState<'saves' | 'tables' | 'json'>('saves');
  const [slotLabels, setSlotLabels] = useState<Record<number, string>>({
    1: 'Main Voyage Log',
    2: 'Alt Choice Branch',
    3: 'Boss Lab Snapshot',
  });
  const [editorTable, setEditorTable] = useState<CampaignTableKey>('islands');
  const [editingRowId, setEditingRowId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<Record<string, string | number>>({});
  const [worldPulse, setWorldPulse] = useState<WorldPulseSummary | null>(null);
  const [dispatchHeadline, setDispatchHeadline] = useState('');
  const [dispatchBusy, setDispatchBusy] = useState(false);
  const [almanacReports, setAlmanacReports] = useState<AlmanacReportRecord[]>([]);
  const [almanacBusy, setAlmanacBusy] = useState(false);
  const [uploadedPacks, setUploadedPacks] = useState<UploadedPackRecord[]>([]);
  const [packUploadBusy, setPackUploadBusy] = useState(false);
  const [packUploadStatus, setPackUploadStatus] = useState<string | null>(null);
  const [invCategory, setInvCategory] = useState<InventoryFilterCategory>('all');
  const [showEmptyInv, setShowEmptyInv] = useState(false);
  const [weaponCompareCrewId, setWeaponCompareCrewId] = useState<string | null>(null);
  const [confirmDataReset, setConfirmDataReset] = useState(false);
  const drawerRef = useRef<HTMLDivElement | null>(null);

  const isDrawerOpen = !embeddedPanel && phase === 'playing' && Boolean(activePanel) && activePanel !== 'story';
  useMenuFocusNav({
    active: isDrawerOpen,
    containerRef: drawerRef,
    orientation: 'grid',
    onCancel: () => setActivePanel(null),
  });

  useEffect(() => {
    if (activePanel !== 'data') return;
    let cancelled = false;
    void Promise.all([
      fetchWorldSummaryApi(),
      fetchAlmanacReportsApi(),
      fetchUploadedPacksApi(),
    ]).then(([pulse, reports, packs]) => {
      if (cancelled) return;
      if (pulse) setWorldPulse(pulse);
      setAlmanacReports(reports);
      setUploadedPacks(packs);
    });
    return () => {
      cancelled = true;
    };
  }, [activePanel, cloudSaveSlots]);

  if (!embeddedPanel && (phase !== 'playing' || !activePanel || activePanel === 'story')) return null;
  if (!activePanel || activePanel === 'story') return null;

  const bonuses = computeCrewShipBonuses(db);
  const bountyTier = getCurrentBountyTier(db, bounty);
  const storyValidation = validateStoryReferences(db);
  const foodItems = db.items.filter((i) => i.category === 'food');
  const fuseItems = db.items.filter((i) => i.category === 'fuse');

  const panelTitles: Record<Exclude<typeof activePanel, null | 'story'>, string> = {
    crew: 'Crew Roster & Ship Bonuses',
    log: 'Ship’s Logbook & Live Crew AI Feed',
    inventory: 'Sea Chest & Editable Powers',
    craft: 'Harbor Crafting, Weapon Fusing & Ship Refit',
    cook: 'Galley Cooking Pot',
    build: 'Physics Structure Builder',
    map: `${db.seaRegionName} — Interactive World Chart`,
    quests: 'Captain’s Quest Log',
    islands: 'Island Control & Faction Standings',
    data: 'Save / Load, JSON Database & Schema v4',
    debug: 'Developer & World Debug Panel',
  };

  const drawerTabs: Array<{ id: Exclude<ActivePanel, null | 'story'>; label: string }> = [
    { id: 'crew', label: 'Crew' },
    { id: 'log', label: `AI Feed & Log (${crewAiFeed.length})` },
    { id: 'inventory', label: 'Bag' },
    { id: 'craft', label: 'Craft & Ship' },
    { id: 'cook', label: 'Cook' },
    { id: 'build', label: 'Build' },
    { id: 'map', label: 'Map' },
    { id: 'quests', label: 'Quests' },
    { id: 'islands', label: 'Control' },
    { id: 'data', label: 'Save' },
    { id: 'debug', label: 'Debug' },
  ];

  const filteredActivityLog =
    logCategoryFilter === 'all'
      ? activityLog
      : activityLog.filter((item) => item.category === logCategoryFilter);

  const bodyContent = (
    <div
      className={
        embeddedPanel
          ? 'space-y-4 text-xs sm:text-sm'
          : 'p-4 overflow-y-auto nautical-scroll space-y-4 text-xs sm:text-sm'
      }
    >
          {/* ===================== CENTRALIZED LOGBOOK & LIVE CREW AI FEED ===================== */}
          {activePanel === 'log' && (
            <div className="space-y-4" data-testid="centralized-logbook-panel">
              <CrewAiFeedPanel collapsible={false} maxHeightClass="max-h-64" />

              <section className="nautical-card rounded-lg overflow-hidden">
                <div className="px-3.5 py-2.5 bg-[#0f1f30] border-b border-[#d4a24c]/20 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ScrollText className="w-4 h-4 text-[#f4c96b]" />
                    <h3 className="font-display font-bold text-sm text-[#f7eed9]">
                      Voyage &amp; Combat Activity Log
                    </h3>
                    <span className="text-[11px] font-mono-num text-[#9ec7d8]">
                      · {filteredActivityLog.length} entries
                    </span>
                  </div>
                  {activityLog.length > 0 && (
                    <button
                      type="button"
                      onClick={() => clearActivityLog()}
                      className="px-2.5 py-1 rounded text-[11px] font-semibold bg-[#241a24] hover:bg-[#382330] text-[#ffb8b0] cursor-pointer whitespace-nowrap"
                    >
                      Clear Log
                    </button>
                  )}
                </div>

                <div className="p-3 space-y-2.5">
                  <div className="flex flex-wrap items-center gap-1 bg-[#0b1724] p-1 rounded-md border border-[#d4a24c]/18">
                    {(
                      [
                        ['all', 'All'],
                        ['crew-ai', 'Crew AI'],
                        ['combat', 'Combat'],
                        ['naval', 'Naval'],
                        ['escape', 'Escape'],
                        ['voyage', 'Voyage'],
                      ] as const
                    ).map(([cat, label]) => (
                      <button
                        key={cat}
                        type="button"
                        data-testid={`activity-filter-${cat}`}
                        onClick={() => setLogCategoryFilter(cat)}
                        className={`px-2.5 py-1 rounded text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                          logCategoryFilter === cat
                            ? 'bg-[#213a54] text-[#f7eed9]'
                            : 'text-[#9eb4c7] hover:text-[#e6dcc6]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  <div
                    data-testid="centralized-activity-log-list"
                    className="max-h-60 overflow-y-auto nautical-scroll divide-y divide-[#d4a24c]/12 text-xs"
                  >
                    {filteredActivityLog.length === 0 ? (
                      <div className="py-4 text-center text-[#8fa8be]">
                        No activity logged in this category yet.
                      </div>
                    ) : (
                      filteredActivityLog.map((item) => {
                        const toneCls =
                          item.tone === 'crimson'
                            ? 'text-[#ff8a80]'
                            : item.tone === 'teal'
                              ? 'text-[#4fd1c5]'
                              : item.tone === 'navy'
                                ? 'text-[#7cc7ff]'
                                : 'text-[#f4c96b]';
                        return (
                          <div
                            key={item.id}
                            className="py-1.5 flex items-baseline justify-between gap-3 leading-snug"
                          >
                            <div className="min-w-0 flex-1">
                              <span className={`font-mono-num text-[10.5px] font-bold uppercase mr-2 ${toneCls}`}>
                                {item.category}
                              </span>
                              <span className="text-[#e9dfc8]">{item.text}</span>
                            </div>
                            <span className="font-mono-num text-[10px] text-[#7f9bb2] shrink-0">
                              {new Date(item.timestamp).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                                second: '2-digit',
                              })}
                            </span>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </section>
            </div>
          )}

          {/* ===================== CREW PANEL ===================== */}
          {activePanel === 'crew' && (
            <>
              <div className="nautical-card rounded-lg p-3 flex flex-wrap gap-3 items-center justify-between text-xs">
                <div className="flex items-center gap-2 font-semibold text-[#f4c96b]">
                  <Users className="w-4 h-4" />
                  Active Ship Bonuses:
                </div>
                <div className="flex flex-wrap gap-2 font-mono-num text-[11px]">
                  <span className="px-2 py-0.5 rounded bg-[#152d42] text-[#4fd1c5]">Speed +{bonuses.speedPct}%</span>
                  <span className="px-2 py-0.5 rounded bg-[#152d42] text-[#f2cf72]">Hull +{bonuses.extraHull}</span>
                  <span className="px-2 py-0.5 rounded bg-[#152d42] text-[#f28479]">Cannon +{bonuses.cannonBonus}%</span>
                  <span className="px-2 py-0.5 rounded bg-[#152d42] text-[#a7f3d0]">Heal +{bonuses.healPct}%</span>
                  <span className="px-2 py-0.5 rounded bg-[#152d42] text-[#e7be5d]">Morale +{bonuses.moralePct}%</span>
                </div>
              </div>

              <CrewAutonomySection />

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {db.crew.map((member) => {
                  const home = db.islands.find((i) => i.id === member.homeIslandId);
                  const unlockedHome = unlockedIslands.includes(member.homeIslandId);
                  const mealAvailable = foodItems.find((f) => (inventory[f.id] ?? 0) > 0);
                  return (
                    <div key={member.id} className="nautical-card rounded-lg p-3 flex flex-col justify-between gap-2.5">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="font-display font-bold text-sm text-[#f7eed9]">
                              {member.name}{' '}
                              <span className="text-[11px] font-sans text-[#d4a24c]">“{member.epithet}”</span>
                            </div>
                            <div className="text-[11px] text-[#9ec7d8] uppercase tracking-wider">
                              Lv.{member.level} · Loyalty {member.loyalty}% · XP {member.xp}
                            </div>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                              member.recruited
                                ? 'bg-[#1d544c] text-[#9ef7ea]'
                                : 'bg-[#36291a] text-[#f2cf72]'
                            }`}
                          >
                            {member.recruited ? 'Recruited' : home?.name ?? 'At Sea'}
                          </span>
                        </div>

                        {(() => {
                          const kit = getClassKitForFighter(member, db.classKits);
                          return (
                            <div className="mt-1.5 space-y-1">
                              <ClassStyleIdentityRow role={member.role} kit={kit} compact />
                              <div className="text-[10.5px] text-[#b4c8d8]">
                                <span className="text-[#f4c96b] font-semibold">{kit.resource.label}</span>
                                {' · '}
                                {kit.tagline}
                              </div>
                            </div>
                          );
                        })()}

                        <p className="text-[11px] text-[#c7d6e3] mt-1.5">{member.bio}</p>

                        {/* One Piece / RPG Stat Block (>= 12px MacBook floor) */}
                        <div className="grid grid-cols-4 gap-1.5 mt-2 font-mono-num text-xs">
                          <div className="bg-[#0e1c2b] rounded px-2 py-1">HP {member.stats.hp}/{member.stats.maxHp}</div>
                          <div className="bg-[#0e1c2b] rounded px-2 py-1">STA {member.stats.stamina}</div>
                          <div className="bg-[#0e1c2b] rounded px-2 py-1">STR {member.stats.strength}</div>
                          <div className="bg-[#0e1c2b] rounded px-2 py-1">SPD {member.stats.speed}</div>
                          <div className="bg-[#0e1c2b] rounded px-2 py-1">DEF {member.stats.defense}</div>
                          <div className="bg-[#0e1c2b] rounded px-2 py-1">WIL {member.stats.willpower}</div>
                          <div className="bg-[#0e1c2b] rounded px-2 py-1">PWR {member.stats.powerMastery}</div>
                          <div className="bg-[#0e1c2b] rounded px-2 py-1 text-[#f2cf72]">
                            ฿{(member.stats.bounty / 1000).toFixed(0)}k
                          </div>
                        </div>

                        <div className="text-xs text-[#64e8dc] mt-2">
                          Ship Passive: <strong>{member.shipBonus.label}</strong>
                        </div>
                        {(() => {
                          const dp = computeDodgeProfile(member.stats.speed);
                          return (
                            <div className="text-xs text-[#f4c96b] mt-1 font-mono-num">
                              Open-World Dodge: <strong>{dp.maxCharges} Charges</strong> · {dp.cooldownSeconds}s CD (SPD {member.stats.speed})
                            </div>
                          );
                        })()}
                      </div>

                      <div className="flex flex-col gap-2 pt-2 border-t border-[#d4a24c]/20">
                        <div className="flex flex-wrap items-center gap-2">
                          {member.recruited ? (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  soundFx.playUiConfirm();
                                  setActiveCrewMember(member.id);
                                }}
                                className={`px-2.5 py-1.5 rounded text-xs font-bold cursor-pointer border ${
                                  activeCrewId === member.id
                                    ? 'bg-[#c84236] text-[#fff6e5] border-[#f4c96b]'
                                    : 'bg-[#1a344c] hover:bg-[#244869] text-[#f5ebd6] border-[#d4a24c]/40'
                                }`}
                              >
                                {activeCrewId === member.id ? 'Active Fighter' : 'Set Active Fighter'}
                              </button>
                              {member.role !== 'captain' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    soundFx.playUiConfirm();
                                    openCrewTalk(member.id);
                                  }}
                                  className="px-2.5 py-1.5 rounded text-xs font-bold cursor-pointer bg-[#14374a] hover:bg-[#1d4d66] text-[#8be9dd] border border-[#3be3cf]/40"
                                >
                                  Talk / Orders
                                </button>
                              )}
                              <button
                                type="button"
                                data-testid={`crew-compare-weapon-${member.id}`}
                                onClick={() => {
                                  soundFx.playUiFocus();
                                  setWeaponCompareCrewId(
                                    weaponCompareCrewId === member.id ? null : member.id,
                                  );
                                }}
                                className="px-2.5 py-1.5 rounded text-xs font-semibold cursor-pointer bg-[#0d1b29] hover:bg-[#173049] text-[#f5ebd6] border border-[#d4a24c]/45"
                              >
                                Gear: {db.weapons.find((w) => w.id === member.weaponId)?.name ?? 'Weapon'}{' '}
                                {weaponCompareCrewId === member.id ? '▲' : '▼'}
                              </button>
                              <button
                                type="button"
                                disabled={!mealAvailable}
                                onClick={() => {
                                  if (!mealAvailable) return;
                                  soundFx.playUiConfirm();
                                  feedCrewMember(member.id, mealAvailable.id);
                                }}
                                className="px-2.5 py-1.5 rounded text-xs font-semibold bg-[#204c42] hover:bg-[#2a6356] disabled:opacity-40 text-[#d6fff5] cursor-pointer"
                              >
                                {mealAvailable ? `Feed ${mealAvailable.name}` : 'Cook Meal to Feed'}
                              </button>
                            </>
                          ) : unlockedHome ? (
                            <button
                              type="button"
                              onClick={() => {
                                soundFx.playUiConfirm();
                                recruitCrewMember(member.id);
                              }}
                              className="w-full py-2 rounded text-xs font-bold uppercase tracking-wider bg-[#c84236] hover:bg-[#dc5144] text-[#fff6e5] border border-[#f2cf72] cursor-pointer"
                            >
                              Recruit {member.name} ({member.recruitCostGold > 0 ? `${member.recruitCostGold}G` : 'Free'})
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled
                              className="w-full py-2 rounded text-xs font-semibold bg-[#132232] text-[#a5bccf] border border-[#3a4f63] flex items-center justify-center gap-1.5"
                            >
                              <Lock className="w-3.5 h-3.5" /> Sail to {home?.name} to unlock recruit
                            </button>
                          )}
                        </div>

                        {/* Mouse-Free Inline Weapon Comparator with Before/After Stat Deltas */}
                        {member.recruited && weaponCompareCrewId === member.id && (
                          <div
                            data-testid={`weapon-compare-list-${member.id}`}
                            className="bg-[#0b1724] border border-[#d4a24c]/35 rounded-md p-2 space-y-1.5"
                          >
                            <div className="text-xs font-semibold text-[#e7be5d]">
                              Compare &amp; Equip Weapon (Before / After Delta)
                            </div>
                            {db.weapons.map((w) => {
                              const currentWeapon = db.weapons.find((cw) => cw.id === member.weaponId);
                              const isEquipped = w.id === member.weaponId;
                              const delta = computeWeaponDelta(currentWeapon, w);
                              return (
                                <button
                                  key={w.id}
                                  type="button"
                                  data-testid={`equip-weapon-option-${w.id}`}
                                  onClick={() => {
                                    soundFx.playUiConfirm();
                                    equipWeapon(member.id, w.id);
                                    setWeaponCompareCrewId(null);
                                  }}
                                  className={`w-full text-left px-2.5 py-2 rounded border text-xs flex items-center justify-between gap-2 cursor-pointer ${
                                    isEquipped
                                      ? 'bg-[#1b3a4b] border-[#4fd1c5] text-[#e6fffa]'
                                      : 'bg-[#122436] hover:bg-[#1a334c] border-[#2d4863] text-[#f5ebd6]'
                                  }`}
                                >
                                  <div>
                                    <div className="font-bold">
                                      {w.name} <span className="font-mono-num text-[#f2cf72]">({w.damageDice})</span>
                                    </div>
                                    <div className="text-xs text-[#b4cadb]">
                                      {isEquipped ? 'Currently Equipped' : delta.summary}
                                    </div>
                                  </div>
                                  <span
                                    className={`font-mono-num font-bold shrink-0 ${
                                      isEquipped
                                        ? 'text-[#64e8dc]'
                                        : delta.avgDelta > 0
                                          ? 'text-[#6ee7b7]'
                                          : delta.avgDelta < 0
                                            ? 'text-[#ff9185]'
                                            : 'text-[#c2d6e6]'
                                    }`}
                                  >
                                    {isEquipped
                                      ? 'EQUIPPED'
                                      : delta.avgDelta > 0
                                        ? `+${delta.avgDelta}`
                                        : delta.avgDelta < 0
                                          ? `${delta.avgDelta}`
                                          : '0'}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {/* ===================== BAG & POWERS PANEL ===================== */}
          {activePanel === 'inventory' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <h3 className="font-display font-bold text-sm text-[#f4c96b]">Sea Chest Inventory</h3>
                  <button
                    type="button"
                    data-testid="inventory-toggle-empty"
                    onClick={() => {
                      soundFx.playUiFocus();
                      setShowEmptyInv((v) => !v);
                    }}
                    className="px-2.5 py-1 rounded text-xs font-semibold bg-[#132638] hover:bg-[#1d3952] text-[#d6e4f0] border border-[#d4a24c]/35 cursor-pointer"
                  >
                    {showEmptyInv ? 'Hide Empty (x0)' : 'Show All Items'}
                  </button>
                </div>

                {/* Inventory Category Filter Bar */}
                <div className="flex flex-wrap items-center gap-1 p-1 rounded-md bg-[#0b1724] border border-[#d4a24c]/25 mb-2.5">
                  {(
                    [
                      ['all', 'All'],
                      ['food', 'Food'],
                      ['material', 'Materials'],
                      ['fuse', 'Fuse'],
                      ['ship-part', 'Ship Parts'],
                      ['treasure', 'Treasure'],
                    ] as ReadonlyArray<[InventoryFilterCategory, string]>
                  ).map(([cat, label]) => (
                    <button
                      key={cat}
                      type="button"
                      data-testid={`inventory-filter-${cat}`}
                      onClick={() => {
                        soundFx.playUiFocus();
                        setInvCategory(cat);
                      }}
                      className={`px-2.5 py-1 rounded text-xs font-semibold cursor-pointer ${
                        invCategory === cat
                          ? 'bg-[#c84236] text-[#fff6e5]'
                          : 'text-[#bdd1e0] hover:text-[#f7eed9] hover:bg-[#162d44]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div data-testid="inventory-sorted-list" className="space-y-2">
                  {(() => {
                    const rows = filterAndSortInventory(
                      db.items,
                      inventory,
                      invCategory,
                      showEmptyInv,
                    );
                    if (rows.length === 0) {
                      return (
                        <div className="nautical-card rounded-md p-4 text-center text-xs text-[#bdd1e0]">
                          No owned items in this category yet. Gather resources or click &ldquo;Show All Items&rdquo;.
                        </div>
                      );
                    }
                    return rows.map(({ item, qty, owned }) => (
                      <div
                        key={item.id}
                        className={`nautical-card rounded-md p-2.5 flex items-center justify-between gap-2 ${
                          owned ? 'opacity-100' : 'opacity-65'
                        }`}
                      >
                        <div>
                          <div className="font-semibold text-[#f7eed9] text-sm">
                            {item.name}
                            <span className="text-xs text-[#a9c7d9] font-normal ml-2 capitalize">
                              · {item.category}
                            </span>
                          </div>
                          <div className="text-xs text-[#c5d7e6] mt-0.5">{item.description}</div>
                        </div>
                        <div
                          className={`font-mono-num text-sm font-bold shrink-0 ${
                            owned ? 'text-[#f2cf72]' : 'text-[#9bb4c9]'
                          }`}
                        >
                          {owned ? `x${qty}` : 'Empty'}
                        </div>
                      </div>
                    ));
                  })()}
                </div>
              </div>

              <div>
                <h3 className="font-display font-bold text-sm text-[#64e8dc] mb-2">
                  Editable Power Slots (Fruit · Willpower · Tech · Crew Combo)
                </h3>
                <div className="space-y-2">
                  {db.powers.map((pwr) => (
                    <div key={pwr.id} className="nautical-card rounded-md p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-sm text-[#f7eed9] flex items-center gap-1.5">
                          <Sparkles className="w-4 h-4 text-[#f2cf72]" /> {pwr.name}
                        </span>
                        <span className="text-xs uppercase font-mono-num text-[#64e8dc]">
                          {pwr.category} · {pwr.actionType}
                        </span>
                      </div>
                      <p className="text-xs text-[#c5d7e6] mt-1">{pwr.description}</p>
                      <div className="text-xs font-mono-num text-[#f2cf72] mt-1">
                        Dice: {pwr.damageDice} · Range: {pwr.range}m · Cost: {pwr.staminaCost} STA
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ===================== CRAFTING, FUSING & HARBOURMASTER SHIPYARD ===================== */}
          {activePanel === 'craft' && (
            <div className="space-y-4">
              {/* Black Flag Tiered Harbourmaster Shipyard, Munitions, Diving Bell & Naval Fleet */}
              <HarbourmasterShipyardPanel />

              {/* Weapon Fusing (Zelda TotK style!) */}
              <div className="nautical-card rounded-lg p-3.5">
                <h3 className="font-display font-bold text-sm text-[#f4c96b] flex items-center gap-1.5 mb-2">
                  <Sparkles className="w-4 h-4" /> Fuse Elemental Attachment onto Weapon
                </h3>
                <div className="flex flex-wrap items-center gap-2 mb-3">
                  <label htmlFor="fuse-weapon-select" className="text-xs text-[#c7d6e3]">
                    Target Weapon:
                  </label>
                  <select
                    id="fuse-weapon-select"
                    value={selectedWeaponForFuse}
                    onChange={(e) => setSelectedWeaponForFuse(e.target.value)}
                    className="bg-[#0d1b29] border border-[#d4a24c]/50 rounded px-2.5 py-1.5 text-xs text-[#f5ebd6]"
                  >
                    {db.weapons.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name} ({w.damageDice}
                        {w.fusedBonusDamage ? ` +${w.fusedBonusDamage} ${w.fusedStatus}` : ''})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {fuseItems.map((fi) => {
                    const count = inventory[fi.id] ?? 0;
                    return (
                      <div key={fi.id} className="bg-[#0f1f30] border border-[#d4a24c]/25 rounded-md p-2.5 flex flex-col justify-between gap-2">
                        <div>
                          <div className="font-semibold text-xs text-[#f7eed9]">
                            {fi.name} <span className="font-mono-num text-[#f2cf72]">(x{count})</span>
                          </div>
                          <div className="text-[11px] text-[#b4c8d8] mt-0.5">{fi.description}</div>
                        </div>
                        <button
                          type="button"
                          disabled={count <= 0}
                          onClick={() => fuseItemToWeapon(selectedWeaponForFuse, fi.id)}
                          className="w-full py-1.5 rounded text-xs font-bold bg-[#c84236] hover:bg-[#dc5144] disabled:opacity-40 text-[#fff6e5] cursor-pointer"
                        >
                          Fuse to Weapon
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Craftable Weapons */}
              <div className="nautical-card rounded-lg p-3.5">
                <h3 className="font-display font-bold text-sm text-[#4fd1c5] flex items-center gap-1.5 mb-2">
                  <Hammer className="w-4 h-4" /> Forge Weapons
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {db.weapons
                    .filter((w) => w.craftRecipe)
                    .map((w) => (
                      <div key={w.id} className="bg-[#0f1f30] border border-[#d4a24c]/25 rounded-md p-2.5 flex flex-col justify-between gap-2">
                        <div>
                          <div className="font-semibold text-xs text-[#f7eed9]">{w.name}</div>
                          <div className="text-[10px] font-mono-num text-[#4fd1c5]">
                            {w.damageDice} · Range {w.range}m
                          </div>
                          <div className="text-[11px] text-[#b4c8d8] mt-1">
                            Requires:{' '}
                            {w.craftRecipe!.map((r) => `${r.qty}x ${r.itemId} (have ${inventory[r.itemId] ?? 0})`).join(', ')}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => craftWeapon(w.id)}
                          className="w-full py-1.5 rounded text-xs font-bold bg-[#1d4a66] hover:bg-[#276085] text-[#fff6e5] border border-[#4fd1c5]/40 cursor-pointer"
                        >
                          Craft & Equip
                        </button>
                      </div>
                    ))}
                </div>
              </div>
            </div>
          )}

          {/* ===================== COOKING POT PANEL ===================== */}
          {activePanel === 'cook' && (
            <div className="space-y-3">
              <p className="text-xs text-[#b4c8d8]">
                Cook fresh island ingredients into galley meals. Cooked meals can be eaten as a Bonus Action in tactical combat or shared with crew members to boost loyalty.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {foodItems.map((food) => {
                  const owned = inventory[food.id] ?? 0;
                  return (
                    <div key={food.id} className="nautical-card rounded-lg p-3 flex flex-col justify-between gap-2.5">
                      <div>
                        <div className="flex items-center justify-between">
                          <span className="font-display font-bold text-sm text-[#f7eed9]">{food.name}</span>
                          <span className="font-mono-num text-xs text-[#f2cf72]">Owned: {owned}</span>
                        </div>
                        <p className="text-[11px] text-[#b4c8d8] mt-1">{food.description}</p>
                        {food.cookRecipe && (
                          <div className="text-[10px] font-mono-num text-[#4fd1c5] mt-2">
                            Recipe:{' '}
                            {food.cookRecipe
                              .map((r) => `${r.qty}x ${r.itemId} (have ${inventory[r.itemId] ?? 0})`)
                              .join(' + ')}
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => cookMeal(food.id)}
                        className="w-full py-2 rounded text-xs font-bold uppercase tracking-wider bg-[#c84236] hover:bg-[#dc5144] text-[#fff6e5] border border-[#f2cf72] flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Flame className="w-3.5 h-3.5" /> Cook Meal
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ===================== PHYSICS BUILD MENU ===================== */}
          {activePanel === 'build' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-[#b4c8d8]">
                  Place physics-enabled ramps, bridges, buoyant rafts, spike traps, cover barricades, and elevated lookout towers right in front of your captain.
                </p>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono-num text-[#f2cf72]">
                    Placed: {placedBuilds.length}
                  </span>
                  {placedBuilds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => clearBuiltObjects()}
                      className="px-2.5 py-1 rounded text-xs font-semibold bg-[#3d1c22] hover:bg-[#52242d] text-[#ffd4d0] flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Clear All
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {db.buildables.map((bp) => {
                  const selected = selectedBuildBlueprintId === bp.id;
                  return (
                    <div
                      key={bp.id}
                      className={`nautical-card rounded-lg p-3 flex flex-col justify-between gap-2 border ${
                        selected ? 'border-[#f4c96b]' : 'border-[#d4a24c]/25'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-display font-bold text-sm text-[#f7eed9]">{bp.name}</span>
                          {bp.floatsOnWater && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#184152] text-[#7be8dc]">Buoyant</span>
                          )}
                          {bp.grantsCover && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#364729] text-[#d6f5c9]">Cover</span>
                          )}
                        </div>
                        <p className="text-[11px] text-[#b4c8d8] mt-1">{bp.description}</p>
                        <div className="text-[10px] font-mono-num text-[#d4a24c] mt-1.5">
                          Cost: {bp.cost.map((c) => `${c.qty}x ${c.itemId} (${inventory[c.itemId] ?? 0})`).join(', ')}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          selectBuildBlueprint(bp.id);
                          placeBuildObject(bp.id);
                        }}
                        className="w-full py-1.5 rounded text-xs font-bold uppercase tracking-wider bg-[#d4a24c] hover:bg-[#e5b660] text-[#0c1a27] flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Wrench className="w-3.5 h-3.5" /> Build Here
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ===================== WORLD MAP & FAST TRAVEL ===================== */}
          {activePanel === 'map' && (() => {
            const navAssists = computeCrewNavalAssists(db.crew);
            const mapWind = sampleWindAndSeaCurrent(
              simWorld.shipPos.x,
              simWorld.shipPos.z,
              simWorld.elapsedTime,
              weather,
            );
            return (
            <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
              {/* Interactive Sea Chart SVG */}
              <div className="lg:col-span-2 nautical-card rounded-lg p-3 flex flex-col items-center self-start">
                <svg
                  data-testid="world-map-svg"
                  viewBox="-600 -845 1470 1050"
                  className="w-full max-w-[380px] h-auto rounded bg-[#0c2135] border border-[#d4a24c]/35"
                >
                  <defs>
                    <marker
                      id="sea-current-arrow"
                      viewBox="0 0 10 10"
                      refX="6"
                      refY="5"
                      markerWidth="5"
                      markerHeight="5"
                      orient="auto-start-reverse"
                    >
                      <path d="M 0 1 L 10 5 L 0 9 z" fill="#38e8ff" />
                    </marker>
                  </defs>
                  {/* Chart latitude/longitude grid */}
                  {[-480, -240, 0, 240, 480, 720].map((x) => (
                    <line key={`vx-${x}`} x1={x} y1="-845" x2={x} y2="205" stroke="rgba(212,162,76,0.12)" strokeWidth="2.5" />
                  ))}
                  {[-720, -520, -320, -120, 80].map((y) => (
                    <line key={`hy-${y}`} x1="-600" y1={y} x2="870" y2={y} stroke="rgba(212,162,76,0.12)" strokeWidth="2.5" />
                  ))}

                  {/* Navigator Chart Upgrade: Sea Current Jetstreams & Wind Vane */}
                  {navAssists.revealsWindAndCurrents && (
                    <g data-testid="world-map-navigator-currents">
                      {OCEAN_CURRENT_LANES.map((lane) => (
                        <g key={lane.id}>
                          <polyline
                            points={lane.points.map((p) => `${p.x},${p.z}`).join(' ')}
                            fill="none"
                            stroke="#38e8ff"
                            strokeWidth="8.5"
                            strokeOpacity="0.62"
                            strokeDasharray="20 12"
                            markerEnd="url(#sea-current-arrow)"
                          />
                          <text
                            x={lane.points[1]?.x ?? lane.points[0].x}
                            y={(lane.points[1]?.z ?? lane.points[0].z) - 18}
                            textAnchor="middle"
                            fill="#7ef4ff"
                            fontSize="21"
                            fontWeight="700"
                          >
                            +{lane.speedBonusKnots}kn
                          </text>
                        </g>
                      ))}
                      {/* Live Trade Wind Compass Box */}
                      <g transform="translate(615, 48)">
                        <rect
                          x="-24"
                          y="-28"
                          width="235"
                          height="118"
                          rx="14"
                          fill="#091a2a"
                          fillOpacity="0.9"
                          stroke="#38e8ff"
                          strokeWidth="3"
                        />
                        <text x="94" y="2" textAnchor="middle" fill="#7ef4ff" fontSize="22" fontWeight="700">
                          WIND {mapWind.windCardinal}
                        </text>
                        <text x="94" y="36" textAnchor="middle" fill="#f5ebd6" fontSize="25" fontWeight="700">
                          {mapWind.windSpeedKnots} kn
                        </text>
                        <line
                          x1={94 - Math.sin(mapWind.windDirRad) * 26}
                          y1={64 - Math.cos(mapWind.windDirRad) * 15}
                          x2={94 + Math.sin(mapWind.windDirRad) * 26}
                          y2={64 + Math.cos(mapWind.windDirRad) * 15}
                          stroke="#38e8ff"
                          strokeWidth="4.5"
                          markerEnd="url(#sea-current-arrow)"
                        />
                      </g>
                    </g>
                  )}

                  {/* Sea Route Connections (Open = teal solid, Gated = gold dashed) */}
                  {(db.story?.seaRoutes ?? []).map((route) => {
                    const fromIsl = db.islands.find((i) => i.id === route.fromIslandId);
                    const toIsl = db.islands.find((i) => i.id === route.toIslandId);
                    if (!fromIsl || !toIsl) return null;
                    const open = evaluateRouteGate(route.id, db, story).canTraverse;
                    return (
                      <line
                        key={route.id}
                        x1={fromIsl.travelPosition.x}
                        y1={fromIsl.travelPosition.z}
                        x2={toIsl.travelPosition.x}
                        y2={toIsl.travelPosition.z}
                        stroke={open ? '#4fd1c5' : '#d4a24c'}
                        strokeOpacity={open ? 0.6 : 0.35}
                        strokeWidth={open ? 5.5 : 4}
                        strokeDasharray={open ? undefined : '14 14'}
                      />
                    );
                  })}

                  {/* Tiny Intermediate Explorable Islets */}
                  <g data-testid="world-map-tiny-islets">
                    {TINY_INTERMEDIATE_ISLETS.map((islet) => (
                      <g key={islet.id}>
                        <circle
                          cx={islet.travelPosition.x}
                          cy={islet.travelPosition.z}
                          r={Math.max(14, Math.round(islet.radius * 0.72))}
                          fill="#d8c38d"
                          fillOpacity="0.82"
                          stroke="#0b1724"
                          strokeWidth="3"
                        />
                        <text
                          x={islet.travelPosition.x}
                          y={islet.travelPosition.z + 36}
                          textAnchor="middle"
                          fill="#cbdbe6"
                          fontSize="20"
                          fontWeight="600"
                        >
                          {islet.name}
                        </text>
                      </g>
                    ))}
                  </g>

                  {/* Base 5 Enlarged Geological Islands + 6th Saga II Frontier Preview Island */}
                  {[...db.islands, createSaga2PreviewIsland(saga2Biome)].map((isl) => {
                    const isPreview = isl.id === 'stormspire-reach';
                    const unlocked = isPreview || unlockedIslands.includes(isl.id);
                    const chartScale = 0.64;
                    const chartLabel = isPreview ? isl.name.replace(/\s*\([^)]*\)/, '') : isl.name;
                    const geo = getIslandGeologyProfile(isl);
                    const col = isPreview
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

                    // Sample irregular multi-lobed coastline & inner highland contour polygon
                    const coastPts: string[] = [];
                    const contourPts: string[] = [];
                    const steps = 20;
                    for (let i = 0; i < steps; i++) {
                      const a = (i / steps) * Math.PI * 2;
                      const cr = getIslandCoastRadiusAtAngle(isl, a) * chartScale;
                      coastPts.push(
                        `${(isl.travelPosition.x + Math.cos(a) * cr).toFixed(1)},${(isl.travelPosition.z + Math.sin(a) * cr).toFixed(1)}`,
                      );
                      contourPts.push(
                        `${(isl.travelPosition.x + Math.cos(a) * cr * 0.58).toFixed(1)},${(isl.travelPosition.z + Math.sin(a) * cr * 0.58).toFixed(1)}`,
                      );
                    }
                    const labelOffsetY = Math.round(isl.radius * chartScale) + 32;

                    return (
                      <g key={isl.id}>
                        <polygon
                          points={coastPts.join(' ')}
                          fill={col}
                          fillOpacity={unlocked ? 0.9 : 0.48}
                          stroke={isl.id === currentIslandId ? '#ffffff' : isPreview ? '#4fd1c5' : '#0b1724'}
                          strokeWidth={isl.id === currentIslandId ? 6.5 : 3.5}
                          strokeDasharray={isPreview ? '10 6' : undefined}
                        />
                        {/* Topographic elevation contour ring */}
                        <polygon
                          points={contourPts.join(' ')}
                          fill="none"
                          stroke="rgba(12,26,39,0.38)"
                          strokeWidth="2.5"
                        />
                        {/* Interior Atoll Lagoon */}
                        {geo.lagoon && (
                          <ellipse
                            cx={isl.travelPosition.x + geo.lagoon.x * chartScale}
                            cy={isl.travelPosition.z + geo.lagoon.z * chartScale}
                            rx={geo.lagoon.rx * chartScale}
                            ry={geo.lagoon.rz * chartScale}
                            fill="#2bc7c9"
                            fillOpacity="0.85"
                          />
                        )}
                        {/* Island Rivers & Magma Streams */}
                        {geo.rivers.map((rv) => (
                          <polyline
                            key={rv.id}
                            points={rv.points
                              .map(
                                (p) =>
                                  `${(isl.travelPosition.x + p.x * chartScale).toFixed(1)},${(isl.travelPosition.z + p.z * chartScale).toFixed(1)}`,
                              )
                              .join(' ')}
                            fill="none"
                            stroke={rv.isLava ? '#ff6f28' : '#7ef4ff'}
                            strokeWidth="4.2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        ))}
                        {/* Mountain Peak Triangles */}
                        {geo.mountains.slice(0, 2).map((m) => {
                          const mx = isl.travelPosition.x + m.x * chartScale;
                          const mz = isl.travelPosition.z + m.z * chartScale;
                          return (
                            <polygon
                              key={m.name}
                              points={`${mx},${mz - 9} ${mx + 8},${mz + 6} ${mx - 8},${mz + 6}`}
                              fill="#f5ebd6"
                              fillOpacity="0.85"
                              stroke="#0b1724"
                              strokeWidth="1.8"
                            />
                          );
                        })}
                        <text
                          x={isl.travelPosition.x}
                          y={isl.travelPosition.z + labelOffsetY}
                          textAnchor="middle"
                          fill="#f5ebd6"
                          fontSize="26"
                          fontWeight="700"
                        >
                          {chartLabel}
                        </text>
                      </g>
                    );
                  })}

                  {/* Crimson Wake / Saga II Rival Flagship marker */}
                  <polygon
                    points={`${simWorld.rivalPos.x},${simWorld.rivalPos.z - 15} ${simWorld.rivalPos.x + 13},${simWorld.rivalPos.z + 11} ${simWorld.rivalPos.x - 13},${simWorld.rivalPos.z + 11}`}
                    fill="#ff6b4a"
                    stroke="#fff3d6"
                    strokeWidth="2.5"
                  />

                  {/* Navy Patrol marker */}
                  <rect
                    x={simWorld.patrolPos.x - 10}
                    y={simWorld.patrolPos.z - 10}
                    width="20"
                    height="20"
                    fill="#55aef7"
                    stroke="#ffffff"
                    strokeWidth="2.5"
                  />

                  {/* Player Ship marker */}
                  <circle cx={simWorld.shipPos.x} cy={simWorld.shipPos.z} r="11" fill="#f4c96b" stroke="#0c1a27" strokeWidth="3" />
                </svg>
                <div className="flex flex-wrap justify-center gap-2 mt-2 text-[10px] text-[#9ec7d8]">
                  <span>● Gold: Your Ship</span>
                  <span>■ Blue: Navy Patrol</span>
                  <span>▲ Coral: Rival Flagship</span>
                  <span className="text-[#d8c38d]">• Sand: Tiny Islets (6)</span>
                  <span>○ White Ring: Current Island</span>
                  {navAssists.revealsWindAndCurrents ? (
                    <span className="text-[#38e8ff] font-semibold">≈ Cyan: Sea Currents &amp; Wind (Navigator Active)</span>
                  ) : (
                    <span className="text-[#e7be5d]">Recruit Navigator Mira Solis to reveal Wind &amp; Sea Currents</span>
                  )}
                </div>
              </div>

              {/* Island Cards List */}
              <div className="lg:col-span-3 space-y-2.5">
                {db.islands.map((isl) => {
                  const unlocked = unlockedIslands.includes(isl.id);
                  const cleared = Boolean(isl.encounterId && clearedEncounters.includes(isl.encounterId));
                  return (
                    <div key={isl.id} className="nautical-card rounded-lg p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-display font-bold text-sm text-[#f7eed9]">{isl.name}</span>
                          <span className="text-[10px] uppercase px-1.5 py-0.5 rounded bg-[#142c42] text-[#e7be5d]">
                            Danger {isl.dangerLevel} · {isl.biome}
                          </span>
                          <span className="text-[10px] uppercase px-1.5 py-0.5 rounded bg-[#1a2938] text-[#4fd1c5]">
                            {isl.factionControl}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#b4c8d8] mt-1">{isl.description}</p>
                        <div className="text-[10px] text-[#9eb4c7] mt-1">
                          Landmarks:{' '}
                          {isl.landmarks
                            .map((l) => `${l.name} ${discoveredLandmarks.includes(l.id) ? '✓' : '(Undiscovered)'}`)
                            .join(', ')}
                        </div>
                      </div>

                      <div className="flex sm:flex-col gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={!unlocked}
                          onClick={() => fastTravelToIsland(isl.id)}
                          className={`px-3 py-1.5 rounded text-xs font-bold flex items-center justify-center gap-1 ${
                            unlocked
                              ? 'bg-[#2aa89c] hover:bg-[#35bfb2] text-[#091926] cursor-pointer'
                              : 'bg-[#132232] text-[#7b92a8] border border-[#3a4f63]'
                          }`}
                        >
                          {unlocked ? <Compass className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                          {unlocked ? 'Fast Travel' : 'Sail to Unlock'}
                        </button>

                        {isl.encounterId && !cleared && isl.encounterId === 'enc-bastion-commander' && (
                          <button
                            type="button"
                            onClick={() => openBossEncounterDialogue(isl.encounterId!)}
                            className="px-3 py-1.5 rounded text-xs font-bold bg-[#c84236] hover:bg-[#dc5144] text-[#fff6e5] flex items-center justify-center gap-1 cursor-pointer"
                          >
                            <Swords className="w-3.5 h-3.5" /> Challenge Vane
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}

                {/* 6th Saga II Frontier Preview Island Card */}
                {(() => {
                  const s2 = SAGA2_BIOMES[saga2Biome];
                  return (
                    <div className="nautical-card rounded-lg p-3 border border-[#4fd1c5]/55 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-display font-bold text-sm text-[#f7eed9]">{s2.islandName}</span>
                          <span className="text-[10px] uppercase px-1.5 py-0.5 rounded bg-[#143742] text-[#4fd1c5]">
                            Saga II Frontier · {s2.rivalArchetypeLabel}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#b4c8d8] mt-1">{s2.subtitle}</p>
                        <div className="text-[10px] text-[#f4c96b] mt-1">
                          Centerpiece: {s2.landmarkName} · Rival Ship: {s2.rivalShipName}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => teleportToSaga2Preview()}
                        className="px-3 py-1.5 rounded text-xs font-bold bg-[#2aa89c] hover:bg-[#35bfb2] text-[#091926] flex items-center justify-center gap-1 shrink-0 cursor-pointer"
                      >
                        <Compass className="w-3.5 h-3.5" /> Visit Saga II Preview
                      </button>
                    </div>
                  );
                })()}
              </div>
            </div>
            );
          })()}

          {/* ===================== QUESTS PANEL ===================== */}
          {activePanel === 'quests' && (
            <div className="space-y-3">
              {db.quests.map((q) => (
                <div key={q.id} className="nautical-card rounded-lg p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-display font-bold text-sm text-[#f7eed9]">{q.title}</span>
                      <span className="ml-2 text-[11px] text-[#9ec7d8]">Giver: {q.giver}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          q.status === 'completed'
                            ? 'bg-[#1d544c] text-[#9ef7ea]'
                            : q.status === 'active'
                              ? 'bg-[#4f3918] text-[#ffe1a6]'
                              : 'bg-[#192f45] text-[#9ec7d8]'
                        }`}
                      >
                        {q.status}
                      </span>
                      {q.status === 'available' && (
                        <button
                          type="button"
                          onClick={() => acceptQuest(q.id)}
                          className="px-2.5 py-1 rounded text-xs font-bold bg-[#d4a24c] hover:bg-[#e5b660] text-[#0c1a27] cursor-pointer"
                        >
                          Accept Quest
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="text-xs text-[#b4c8d8] mt-1">{q.description}</p>
                  <div className="mt-2.5 space-y-1">
                    {q.objectives.map((o) => {
                      const done = o.currentCount >= o.requiredCount;
                      return (
                        <div key={o.id} className="flex items-center justify-between text-xs bg-[#0f1f30] rounded px-2.5 py-1.5">
                          <span className={done ? 'text-[#4fd1c5] line-through' : 'text-[#f5ebd6]'}>
                            {done && <CheckCircle2 className="w-3.5 h-3.5 inline mr-1" />}
                            {o.label}
                          </span>
                          <span className="font-mono-num text-[11px] text-[#f2cf72]">
                            {o.currentCount}/{o.requiredCount}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                  <div className="text-[11px] font-mono-num text-[#d4a24c] mt-2">
                    Rewards: +{q.rewards.gold}G · +{q.rewards.xp} XP · +฿{q.rewards.bounty.toLocaleString()} Bounty
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* ===================== ISLAND CONTROL & FACTIONS ===================== */}
          {activePanel === 'islands' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {db.islands.map((isl) => {
                  const controls: IslandControlState[] = [
                    'neutral',
                    'allied',
                    'contested',
                    'pirate-held',
                    'navy-held',
                  ];
                  return (
                    <div key={isl.id} className="nautical-card rounded-lg p-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="font-display font-bold text-sm text-[#f7eed9]">{isl.name}</div>
                          <div className="text-[11px] text-[#9ec7d8]">
                            Rep: <strong className="font-mono-num text-[#f2cf72]">{isl.reputation}</strong> · Tax:{' '}
                            <strong className="font-mono-num">{isl.taxRate}%</strong> · Danger {isl.dangerLevel}
                          </div>
                        </div>
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-[#1a334a] text-[#4fd1c5]">
                          {isl.factionControl}
                        </span>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {controls.map((st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() => changeIslandControl(isl.id, st, 'Captain Decree')}
                            className={`px-2 py-1 rounded text-[10px] font-bold uppercase cursor-pointer border ${
                              isl.factionControl === st
                                ? 'bg-[#c84236] text-[#fff6e5] border-[#f2cf72]'
                                : 'bg-[#0f1f30] hover:bg-[#1a334a] text-[#c7d6e3] border-[#d4a24c]/25'
                            }`}
                          >
                            {st}
                          </button>
                        ))}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {isl.encounterId === 'enc-bastion-commander' && (
                          <button
                            type="button"
                            onClick={() => openBossEncounterDialogue(isl.encounterId!)}
                            className="px-2.5 py-1 rounded text-[11px] font-bold bg-[#1d3e59] hover:bg-[#275375] text-[#f5ebd6] flex items-center gap-1 cursor-pointer"
                          >
                            <Swords className="w-3 h-3" /> Challenge Vane
                          </button>
                        )}
                        {/* Quick gather nearby starter resources for testing/convenience */}
                        {isl.id === currentIslandId &&
                          isl.resources.some((r) => !gatheredNodes.includes(r.id)) && (
                            <button
                              type="button"
                              onClick={() => {
                                const firstAvail = isl.resources.find((r) => !gatheredNodes.includes(r.id));
                                if (firstAvail) gatherResourceNode(isl.id, firstAvail.id);
                              }}
                              className="px-2.5 py-1 rounded text-[11px] font-bold bg-[#1f4d43] hover:bg-[#2a6658] text-[#d6fff5] cursor-pointer"
                            >
                              Collect Harbor Tribute
                            </button>
                          )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div>
                <h3 className="font-display font-bold text-sm text-[#f4c96b] mb-2">Regional Factions</h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {db.factions.map((fac) => (
                    <div key={fac.id} className="nautical-card rounded-md p-2.5">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-xs text-[#f7eed9]">{fac.name}</span>
                        <span className="font-mono-num text-xs text-[#f2cf72]">
                          {fac.standing >= 0 ? `+${fac.standing}` : fac.standing}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#b4c8d8] mt-1">{fac.description}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ===================== SAVE SLOTS, EDITABLE CAMPAIGN TABLES & JSON ===================== */}
          {activePanel === 'data' && (
            <div className="space-y-4">
              {/* Sub-tab bar */}
              <div className="flex flex-wrap items-center gap-1.5 border-b border-[#d4a24c]/25 pb-2.5">
                {(
                  [
                    ['saves', 'Multi-Slot Saves'],
                    ['tables', 'Campaign Tables'],
                    ['json', 'JSON & Schema v4'],
                  ] as const
                ).map(([tid, label]) => (
                  <button
                    key={tid}
                    type="button"
                    data-testid={`data-tab-${tid}`}
                    onClick={() => setDataSubTab(tid)}
                    className={`px-3 py-1.5 rounded-md text-xs font-bold uppercase tracking-wider cursor-pointer border transition-colors ${
                      dataSubTab === tid
                        ? 'bg-[#c84236] text-[#fff6e5] border-[#f4c96b]'
                        : 'bg-[#102336] text-[#d8cbb0] border-[#d4a24c]/25 hover:bg-[#19344f]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {/* SUB-TAB 1: 3 MULTI-SLOT VOYAGE SAVES */}
              {dataSubTab === 'saves' && (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {[1, 2, 3].map((slotNum) => {
                      const slotEntry = cloudSaveSlots.find((s) => s.slot === slotNum);
                      const saved = slotEntry?.hasData ? slotEntry : undefined;
                      return (
                        <div
                          key={slotNum}
                          data-testid={`save-slot-card-${slotNum}`}
                          className="nautical-card rounded-lg p-3 flex flex-col justify-between gap-2.5"
                        >
                          <div className="space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono-num text-[11px] uppercase tracking-wider text-[#f4c96b] font-bold">
                                Log Pose Slot 0{slotNum}
                              </span>
                              <span className="text-[10px] font-mono-num text-[#9ec7d8]">
                                {saved?.updatedAt ? new Date(saved.updatedAt).toLocaleTimeString() : 'Empty'}
                              </span>
                            </div>

                            <input
                              type="text"
                              aria-label={`Slot ${slotNum} Label`}
                              value={slotLabels[slotNum] ?? saved?.label ?? `Slot ${slotNum}`}
                              onChange={(e) =>
                                setSlotLabels((prev) => ({ ...prev, [slotNum]: e.target.value }))
                              }
                              className="w-full rounded bg-[#0a1624] border border-[#d4a24c]/35 px-2 py-1 text-xs text-[#f7eed9] focus:outline-none focus:border-[#f4c96b]"
                            />

                            {saved ? (
                              <div className="text-[11px] text-[#c7d6e3] space-y-0.5 font-mono-num">
                                <div>Island: {saved.islandName}</div>
                                <div>Arc: {saved.activeArcTitle}</div>
                                <div className="text-[#f2cf72]">
                                  ฿{saved.bounty.toLocaleString()} · {saved.gold}G
                                </div>
                              </div>
                            ) : (
                              <div className="text-[11px] text-[#8fa5b8]">
                                No voyage recorded in this slot yet.
                              </div>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5 pt-2 border-t border-[#d4a24c]/20">
                            <button
                              type="button"
                              disabled={cloudSyncBusy}
                              data-testid={`save-slot-btn-${slotNum}`}
                              onClick={() => void saveToCloudSlot(slotNum, slotLabels[slotNum])}
                              className="flex-1 py-1.5 rounded text-xs font-bold bg-[#2aa89c] hover:bg-[#35bfb2] disabled:opacity-50 text-[#091926] cursor-pointer"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              disabled={cloudSyncBusy || !saved}
                              data-testid={`load-slot-btn-${slotNum}`}
                              onClick={() => void loadFromCloudSlot(slotNum)}
                              className="flex-1 py-1.5 rounded text-xs font-bold bg-[#1d3b54] hover:bg-[#274e70] disabled:opacity-40 text-[#f5ebd6] border border-[#d4a24c]/40 cursor-pointer"
                            >
                              Load
                            </button>
                            <button
                              type="button"
                              disabled={cloudSyncBusy || !saved}
                              onClick={() => void deleteCloudSlot(slotNum)}
                              aria-label={`Clear Slot ${slotNum}`}
                              className="px-2 py-1.5 rounded text-xs font-bold bg-[#421f25] hover:bg-[#5c2a32] disabled:opacity-35 text-[#ffd7d2] cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Grand Sea World Pulse & News Coo Dispatches (Neon Functions + Lakebase Postgres) */}
                  <div className="nautical-card rounded-lg p-3 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="font-display font-bold text-xs uppercase tracking-wider text-[#f4c96b]">
                          Grand Sea World Pulse &amp; News Coo Chronicle
                        </div>
                        <div className="text-[11px] text-[#9ec7d8]">
                          Live chronicle tally and sea-wide captain dispatches
                        </div>
                      </div>
                      {worldPulse && (
                        <div className="flex items-center gap-3 text-[11px] font-mono-num text-[#d8cbb0]">
                          <span>Voyages: {worldPulse.savedVoyages}</span>
                          <span className="text-[#f2cf72]">
                            Peak ฿{worldPulse.highestBounty.toLocaleString()}
                          </span>
                          <span>Edits: {worldPulse.campaignOverrides}</span>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        aria-label="News Coo Dispatch Headline"
                        placeholder="Broadcast a News Coo headline from this voyage..."
                        value={dispatchHeadline}
                        onChange={(e) => setDispatchHeadline(e.target.value)}
                        className="flex-1 rounded bg-[#0a1624] border border-[#d4a24c]/35 px-2.5 py-1.5 text-xs text-[#f7eed9] focus:outline-none focus:border-[#f4c96b]"
                      />
                      <button
                        type="button"
                        disabled={dispatchBusy || dispatchHeadline.trim().length < 3}
                        onClick={async () => {
                          setDispatchBusy(true);
                          const currentIsland =
                            db.islands.find((i) => i.id === currentIslandId)?.name ?? 'Windward Cay';
                          const created = await postWorldDispatchApi({
                            headline: dispatchHeadline.trim(),
                            islandName: currentIsland,
                            bounty,
                          });
                          if (created) {
                            setDispatchHeadline('');
                            const refreshed = await fetchWorldSummaryApi();
                            if (refreshed) setWorldPulse(refreshed);
                          }
                          setDispatchBusy(false);
                        }}
                        className="px-3 py-1.5 rounded text-xs font-bold bg-[#c84236] hover:bg-[#dc5144] disabled:opacity-45 text-[#fff6e5] cursor-pointer"
                      >
                        Send Dispatch
                      </button>
                    </div>

                    {worldPulse && worldPulse.recentDispatches.length > 0 && (
                      <div className="space-y-1 pt-1 border-t border-[#d4a24c]/20">
                        {worldPulse.recentDispatches.map((d) => (
                          <div
                            key={d.id}
                            className="flex items-center justify-between gap-2 text-[11px] text-[#d8cbb0]"
                          >
                            <span className="truncate">&ldquo;{d.headline}&rdquo;</span>
                            <span className="shrink-0 font-mono-num text-[10px] text-[#9ec7d8]">
                              {d.islandName} · ฿{d.bounty.toLocaleString()}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Scheduled Grand Sea Bounty Almanac & Cloud Campaign Packs */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="nautical-card rounded-lg p-3 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <div className="font-display font-bold text-xs uppercase tracking-wider text-[#f4c96b]">
                            Grand Sea Bounty Almanac
                          </div>
                          <div className="text-[11px] text-[#9ec7d8]">
                            Hourly scheduled digest &amp; dispatch cleanup
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={almanacBusy}
                          onClick={async () => {
                            setAlmanacBusy(true);
                            const created = await runAlmanacDigestApi();
                            if (created) {
                              const next = await fetchAlmanacReportsApi();
                              setAlmanacReports(next);
                            }
                            setAlmanacBusy(false);
                          }}
                          className="px-2.5 py-1 rounded text-[11px] font-bold bg-[#1d3b54] hover:bg-[#274e70] disabled:opacity-45 text-[#f5ebd6] border border-[#d4a24c]/40 cursor-pointer"
                        >
                          {almanacBusy ? 'Running...' : 'Run Digest'}
                        </button>
                      </div>
                      {almanacReports.length > 0 ? (
                        <div className="space-y-1.5 pt-1 border-t border-[#d4a24c]/20">
                          {almanacReports.slice(0, 3).map((rep) => (
                            <div key={rep.id} className="text-[11px] text-[#d8cbb0] space-y-0.5">
                              <div className="leading-snug">{rep.summaryHeadline}</div>
                              <div className="font-mono-num text-[10px] text-[#9ec7d8]">
                                {rep.triggerName} · {new Date(rep.scheduledAt).toLocaleTimeString()} · Pruned {rep.prunedDispatches}
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="text-[11px] text-[#8fa5b8]">
                          No Almanac editions recorded yet.
                        </div>
                      )}
                    </div>

                    <div className="nautical-card rounded-lg p-3 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <div className="font-display font-bold text-xs uppercase tracking-wider text-[#f4c96b]">
                            Cloud Campaign Packs
                          </div>
                          <div className="text-[11px] text-[#9ec7d8]">
                            Auto-indexed on upload to voyage-packs bucket
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={packUploadBusy}
                          onClick={async () => {
                            setPackUploadBusy(true);
                            setPackUploadStatus(null);
                            const exported = exportDatabaseJson();
                            const res = await uploadVoyagePackApi({
                              filename: `campaign-${currentIslandId}.json`,
                              content: exported,
                              contentType: 'application/json',
                            });
                            if (res.ok) {
                              setPackUploadStatus('Uploaded! Indexing in background...');
                              setTimeout(async () => {
                                const next = await fetchUploadedPacksApi();
                                setUploadedPacks(next);
                                setPackUploadStatus(null);
                              }, 2000);
                            } else {
                              setPackUploadStatus(res.error ?? 'Upload failed.');
                            }
                            setPackUploadBusy(false);
                          }}
                          className="px-2.5 py-1 rounded text-[11px] font-bold bg-[#2aa89c] hover:bg-[#35bfb2] disabled:opacity-45 text-[#091926] cursor-pointer flex items-center gap-1"
                        >
                          <Upload className="w-3 h-3" /> {packUploadBusy ? 'Uploading...' : 'Upload Pack'}
                        </button>
                      </div>
                      {packUploadStatus && (
                        <div className="text-[11px] text-[#5ce1e6]">{packUploadStatus}</div>
                      )}
                      {uploadedPacks.length > 0 ? (
                        <div className="space-y-1.5 pt-1 border-t border-[#d4a24c]/20">
                          {uploadedPacks.slice(0, 3).map((pack) => (
                            <div key={pack.objectKey} className="text-[11px] text-[#d8cbb0] space-y-0.5">
                              <div className="flex items-center justify-between gap-2">
                                <span className="truncate font-mono-num text-[#f7eed9]">
                                  {pack.objectKey.replace(/^packs\//, '')}
                                </span>
                                <span className="shrink-0 font-mono-num text-[10px] text-[#5ce1e6]">
                                  {pack.validationStatus}
                                </span>
                              </div>
                              <div className="text-[10px] text-[#9ec7d8]">{pack.summary}</div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="text-[11px] text-[#8fa5b8]">
                          Upload your current campaign JSON to index it automatically.
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Quick Local Browser Save & Reset */}
                  <div className="nautical-card rounded-lg p-3 flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => saveGame()}
                      className="px-3.5 py-1.5 rounded-md text-xs font-bold uppercase tracking-wider bg-[#1f5c57] hover:bg-[#28756e] text-[#e6fffb] flex items-center gap-1.5 cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" /> Quick Browser Save
                    </button>
                    <button
                      type="button"
                      disabled={!hasSave}
                      onClick={() => loadGame()}
                      className="px-3.5 py-1.5 rounded-md text-xs font-bold uppercase tracking-wider bg-[#1d3b54] hover:bg-[#274e70] disabled:opacity-40 text-[#f5ebd6] border border-[#d4a24c]/40 cursor-pointer"
                    >
                      Load Quick Save
                    </button>
                    {confirmDataReset ? (
                      <div className="inline-flex items-center gap-1.5 bg-[#2d1317] border border-[#e05246] rounded-md px-2 py-1">
                        <span className="text-xs text-[#ffd7d2] font-semibold">Wipe voyage?</span>
                        <button
                          type="button"
                          onClick={() => {
                            soundFx.playUiCancel();
                            setConfirmDataReset(false);
                          }}
                          className="px-2.5 py-1 rounded text-xs font-bold bg-[#163047] text-[#f5ebd6] cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            soundFx.playUiConfirm();
                            setConfirmDataReset(false);
                            resetNewVoyage();
                          }}
                          className="px-2.5 py-1 rounded text-xs font-bold bg-[#c84236] text-[#fff6e5] cursor-pointer"
                        >
                          Confirm Reset
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          soundFx.playUiFocus();
                          setConfirmDataReset(true);
                        }}
                        className="px-3.5 py-1.5 rounded-md text-xs font-bold uppercase tracking-wider bg-[#472026] hover:bg-[#5e2932] text-[#ffd7d2] cursor-pointer"
                      >
                        Reset New Voyage
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* SUB-TAB 2: EDITABLE CAMPAIGN TABLES */}
              {dataSubTab === 'tables' && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(
                        [
                          ['islands', 'Islands'],
                          ['arcs', 'Arcs'],
                          ['beats', 'Story Beats'],
                          ['poneglyphs', 'Poneglyphs'],
                          ['rivals', 'Rival Crews'],
                        ] as ReadonlyArray<[CampaignTableKey, string]>
                      ).map(([tkey, tlabel]) => (
                        <button
                          key={tkey}
                          type="button"
                          data-testid={`campaign-table-tab-${tkey}`}
                          onClick={() => {
                            setEditorTable(tkey);
                            setEditingRowId(null);
                            setEditDraft({});
                          }}
                          className={`px-2.5 py-1 rounded text-xs font-semibold cursor-pointer border ${
                            editorTable === tkey
                              ? 'bg-[#2a4966] text-[#fff6e5] border-[#4fd1c5]'
                              : 'bg-[#102336] text-[#c7d6e3] border-[#d4a24c]/25 hover:bg-[#19344f]'
                          }`}
                        >
                          {tlabel}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingRowId(null);
                        void resetCampaignTableOverrides();
                      }}
                      className="px-3 py-1 rounded text-xs font-bold bg-[#472026] hover:bg-[#5e2932] text-[#ffd7d2] cursor-pointer"
                    >
                      Reset Table Overrides
                    </button>
                  </div>

                  {/* Table Rows */}
                  <div className="space-y-2 max-h-[46vh] overflow-y-auto nautical-scroll pr-1">
                    {editorTable === 'islands' &&
                      db.islands.map((isl) => {
                        const isEditing = editingRowId === isl.id;
                        return (
                          <div key={isl.id} className="nautical-card rounded-lg p-3 space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <div>
                                <div className="font-display font-bold text-sm text-[#f7eed9]">{isl.name}</div>
                                <div className="text-[11px] text-[#9ec7d8]">
                                  Danger {isl.dangerLevel} · {isl.factionControl} · Tax {isl.taxRate}%
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  if (isEditing) {
                                    setEditingRowId(null);
                                  } else {
                                    setEditingRowId(isl.id);
                                    setEditDraft({
                                      name: isl.name,
                                      dangerLevel: isl.dangerLevel,
                                      description: isl.description,
                                    });
                                  }
                                }}
                                className="px-2.5 py-1 rounded text-xs font-semibold bg-[#18344d] hover:bg-[#234a6e] text-[#f5ebd6] cursor-pointer"
                              >
                                {isEditing ? 'Cancel' : 'Edit'}
                              </button>
                            </div>
                            {isEditing && (
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-[#d4a24c]/20">
                                <input
                                  type="text"
                                  value={String(editDraft.name ?? '')}
                                  onChange={(e) => setEditDraft((d) => ({ ...d, name: e.target.value }))}
                                  className="rounded bg-[#0a1624] border border-[#d4a24c]/40 px-2 py-1 text-xs text-[#f7eed9]"
                                />
                                <input
                                  type="number"
                                  min={1}
                                  max={10}
                                  value={Number(editDraft.dangerLevel ?? 1)}
                                  onChange={(e) =>
                                    setEditDraft((d) => ({ ...d, dangerLevel: Number(e.target.value) }))
                                  }
                                  className="rounded bg-[#0a1624] border border-[#d4a24c]/40 px-2 py-1 text-xs text-[#f7eed9]"
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    void updateCampaignTableRecord('islands', isl.id, {
                                      name: String(editDraft.name ?? isl.name),
                                      dangerLevel: Number(editDraft.dangerLevel ?? isl.dangerLevel),
                                      description: String(editDraft.description ?? isl.description),
                                    });
                                    setEditingRowId(null);
                                  }}
                                  className="py-1 rounded text-xs font-bold bg-[#2aa89c] hover:bg-[#35bfb2] text-[#091926] cursor-pointer"
                                >
                                  Save Row
                                </button>
                                <textarea
                                  rows={2}
                                  value={String(editDraft.description ?? '')}
                                  onChange={(e) => setEditDraft((d) => ({ ...d, description: e.target.value }))}
                                  className="sm:col-span-3 rounded bg-[#0a1624] border border-[#d4a24c]/40 px-2 py-1 text-xs text-[#f7eed9]"
                                />
                              </div>
                            )}
                          </div>
                        );
                      })}

                    {editorTable === 'arcs' &&
                      (db.story?.arcs ?? []).map((arc) => {
                        const isEditing = editingRowId === arc.id;
                        return (
                          <div key={arc.id} className="nautical-card rounded-lg p-3 space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <div>
                                <div className="font-display font-bold text-sm text-[#f7eed9]">{arc.title}</div>
                                <div className="text-[11px] text-[#9ec7d8] line-clamp-1">{arc.moralWound}</div>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  if (isEditing) {
                                    setEditingRowId(null);
                                  } else {
                                    setEditingRowId(arc.id);
                                    setEditDraft({
                                      title: arc.title,
                                      moralWound: arc.moralWound,
                                      villainIdeology: arc.villainIdeology,
                                    });
                                  }
                                }}
                                className="px-2.5 py-1 rounded text-xs font-semibold bg-[#18344d] hover:bg-[#234a6e] text-[#f5ebd6] cursor-pointer"
                              >
                                {isEditing ? 'Cancel' : 'Edit'}
                              </button>
                            </div>
                            {isEditing && (
                              <div className="space-y-2 pt-2 border-t border-[#d4a24c]/20">
                                <input
                                  type="text"
                                  value={String(editDraft.title ?? '')}
                                  onChange={(e) => setEditDraft((d) => ({ ...d, title: e.target.value }))}
                                  className="w-full rounded bg-[#0a1624] border border-[#d4a24c]/40 px-2 py-1 text-xs text-[#f7eed9]"
                                />
                                <textarea
                                  rows={2}
                                  value={String(editDraft.moralWound ?? '')}
                                  onChange={(e) => setEditDraft((d) => ({ ...d, moralWound: e.target.value }))}
                                  className="w-full rounded bg-[#0a1624] border border-[#d4a24c]/40 px-2 py-1 text-xs text-[#f7eed9]"
                                />
                                <textarea
                                  rows={2}
                                  value={String(editDraft.villainIdeology ?? '')}
                                  onChange={(e) => setEditDraft((d) => ({ ...d, villainIdeology: e.target.value }))}
                                  className="w-full rounded bg-[#0a1624] border border-[#d4a24c]/40 px-2 py-1 text-xs text-[#f7eed9]"
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    void updateCampaignTableRecord('arcs', arc.id, {
                                      title: String(editDraft.title ?? arc.title),
                                      moralWound: String(editDraft.moralWound ?? arc.moralWound),
                                      villainIdeology: String(editDraft.villainIdeology ?? arc.villainIdeology),
                                    });
                                    setEditingRowId(null);
                                  }}
                                  className="px-4 py-1.5 rounded text-xs font-bold bg-[#2aa89c] hover:bg-[#35bfb2] text-[#091926] cursor-pointer"
                                >
                                  Save Row
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}

                    {editorTable === 'beats' &&
                      (db.story?.beats ?? []).map((beat) => {
                        const isEditing = editingRowId === beat.id;
                        return (
                          <div key={beat.id} className="nautical-card rounded-lg p-3 space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <div className="min-w-0">
                                <div className="font-display font-bold text-sm text-[#f7eed9] truncate">{beat.title}</div>
                                <div className="text-[11px] text-[#9ec7d8] line-clamp-1">{beat.narrative}</div>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  if (isEditing) {
                                    setEditingRowId(null);
                                  } else {
                                    setEditingRowId(beat.id);
                                    setEditDraft({ title: beat.title, narrative: beat.narrative });
                                  }
                                }}
                                className="px-2.5 py-1 rounded text-xs font-semibold bg-[#18344d] hover:bg-[#234a6e] text-[#f5ebd6] shrink-0 cursor-pointer"
                              >
                                {isEditing ? 'Cancel' : 'Edit'}
                              </button>
                            </div>
                            {isEditing && (
                              <div className="space-y-2 pt-2 border-t border-[#d4a24c]/20">
                                <input
                                  type="text"
                                  value={String(editDraft.title ?? '')}
                                  onChange={(e) => setEditDraft((d) => ({ ...d, title: e.target.value }))}
                                  className="w-full rounded bg-[#0a1624] border border-[#d4a24c]/40 px-2 py-1 text-xs text-[#f7eed9]"
                                />
                                <textarea
                                  rows={3}
                                  value={String(editDraft.narrative ?? '')}
                                  onChange={(e) => setEditDraft((d) => ({ ...d, narrative: e.target.value }))}
                                  className="w-full rounded bg-[#0a1624] border border-[#d4a24c]/40 px-2 py-1 text-xs text-[#f7eed9]"
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    void updateCampaignTableRecord('beats', beat.id, {
                                      title: String(editDraft.title ?? beat.title),
                                      narrative: String(editDraft.narrative ?? beat.narrative),
                                    });
                                    setEditingRowId(null);
                                  }}
                                  className="px-4 py-1.5 rounded text-xs font-bold bg-[#2aa89c] hover:bg-[#35bfb2] text-[#091926] cursor-pointer"
                                >
                                  Save Row
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}

                    {editorTable === 'poneglyphs' &&
                      (db.story?.poneglyphClues ?? []).map((pg) => {
                        const isEditing = editingRowId === pg.id;
                        return (
                          <div key={pg.id} className="nautical-card rounded-lg p-3 space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <div className="min-w-0">
                                <div className="font-display font-bold text-sm text-[#f7eed9]">{pg.title}</div>
                                <div className="text-[11px] text-[#9ec7d8] line-clamp-1">{pg.inscription}</div>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  if (isEditing) {
                                    setEditingRowId(null);
                                  } else {
                                    setEditingRowId(pg.id);
                                    setEditDraft({
                                      title: pg.title,
                                      inscription: pg.inscription,
                                      decipheredMeaning: pg.decipheredMeaning,
                                    });
                                  }
                                }}
                                className="px-2.5 py-1 rounded text-xs font-semibold bg-[#18344d] hover:bg-[#234a6e] text-[#f5ebd6] shrink-0 cursor-pointer"
                              >
                                {isEditing ? 'Cancel' : 'Edit'}
                              </button>
                            </div>
                            {isEditing && (
                              <div className="space-y-2 pt-2 border-t border-[#d4a24c]/20">
                                <input
                                  type="text"
                                  value={String(editDraft.title ?? '')}
                                  onChange={(e) => setEditDraft((d) => ({ ...d, title: e.target.value }))}
                                  className="w-full rounded bg-[#0a1624] border border-[#d4a24c]/40 px-2 py-1 text-xs text-[#f7eed9]"
                                />
                                <textarea
                                  rows={2}
                                  value={String(editDraft.inscription ?? '')}
                                  onChange={(e) => setEditDraft((d) => ({ ...d, inscription: e.target.value }))}
                                  className="w-full rounded bg-[#0a1624] border border-[#d4a24c]/40 px-2 py-1 text-xs text-[#f7eed9]"
                                />
                                <textarea
                                  rows={2}
                                  value={String(editDraft.decipheredMeaning ?? '')}
                                  onChange={(e) =>
                                    setEditDraft((d) => ({ ...d, decipheredMeaning: e.target.value }))
                                  }
                                  className="w-full rounded bg-[#0a1624] border border-[#d4a24c]/40 px-2 py-1 text-xs text-[#f7eed9]"
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    void updateCampaignTableRecord('poneglyphs', pg.id, {
                                      title: String(editDraft.title ?? pg.title),
                                      inscription: String(editDraft.inscription ?? pg.inscription),
                                      decipheredMeaning: String(editDraft.decipheredMeaning ?? pg.decipheredMeaning),
                                    });
                                    setEditingRowId(null);
                                  }}
                                  className="px-4 py-1.5 rounded text-xs font-bold bg-[#2aa89c] hover:bg-[#35bfb2] text-[#091926] cursor-pointer"
                                >
                                  Save Row
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}

                    {editorTable === 'rivals' &&
                      (db.story?.rivalCrews ?? []).map((rc) => {
                        const isEditing = editingRowId === rc.id;
                        return (
                          <div key={rc.id} className="nautical-card rounded-lg p-3 space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <div>
                                <div className="font-display font-bold text-sm text-[#f7eed9]">
                                  {rc.name} — {rc.captainName}
                                </div>
                                <div className="text-[11px] text-[#9ec7d8]">
                                  Ship: {rc.shipName} · Bounty ฿{rc.bounty.toLocaleString()}
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  if (isEditing) {
                                    setEditingRowId(null);
                                  } else {
                                    setEditingRowId(rc.id);
                                    setEditDraft({
                                      name: rc.name,
                                      bounty: rc.bounty,
                                      goal: rc.goal,
                                    });
                                  }
                                }}
                                className="px-2.5 py-1 rounded text-xs font-semibold bg-[#18344d] hover:bg-[#234a6e] text-[#f5ebd6] cursor-pointer"
                              >
                                {isEditing ? 'Cancel' : 'Edit'}
                              </button>
                            </div>
                            {isEditing && (
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-[#d4a24c]/20">
                                <input
                                  type="text"
                                  value={String(editDraft.name ?? '')}
                                  onChange={(e) => setEditDraft((d) => ({ ...d, name: e.target.value }))}
                                  className="rounded bg-[#0a1624] border border-[#d4a24c]/40 px-2 py-1 text-xs text-[#f7eed9]"
                                />
                                <input
                                  type="number"
                                  value={Number(editDraft.bounty ?? 0)}
                                  onChange={(e) => setEditDraft((d) => ({ ...d, bounty: Number(e.target.value) }))}
                                  className="rounded bg-[#0a1624] border border-[#d4a24c]/40 px-2 py-1 text-xs text-[#f7eed9]"
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    void updateCampaignTableRecord('rivals', rc.id, {
                                      name: String(editDraft.name ?? rc.name),
                                      bounty: Number(editDraft.bounty ?? rc.bounty),
                                      goal: String(editDraft.goal ?? rc.goal),
                                    });
                                    setEditingRowId(null);
                                  }}
                                  className="py-1 rounded text-xs font-bold bg-[#2aa89c] hover:bg-[#35bfb2] text-[#091926] cursor-pointer"
                                >
                                  Save Row
                                </button>
                                <textarea
                                  rows={2}
                                  value={String(editDraft.goal ?? '')}
                                  onChange={(e) => setEditDraft((d) => ({ ...d, goal: e.target.value }))}
                                  className="sm:col-span-3 rounded bg-[#0a1624] border border-[#d4a24c]/40 px-2 py-1 text-xs text-[#f7eed9]"
                                />
                              </div>
                            )}
                          </div>
                        );
                      })}
                  </div>
                </div>
              )}

              {/* SUB-TAB 3: JSON EXPORT/IMPORT & SCHEMA V4 */}
              {dataSubTab === 'json' && (
                <div className="nautical-card rounded-lg p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-display font-bold text-sm text-[#f4c96b]">
                        Editable JSON Database Export / Import
                      </h3>
                      <p className="text-[11px] text-[#b4c8d8]">
                        Export the active islands, crew, factions, weapons, items, powers, quests & bounties JSON, or paste a custom JSON database to replace seed data live.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setJsonBuffer(exportDatabaseJson());
                          setImportStatus(
                            `Loaded active v${db.version} JSON (${storyValidation.summary.arcs} arcs, ${storyValidation.summary.beats} beats, ${storyValidation.errors.length} broken targets).`,
                          );
                        }}
                        className="px-3 py-1.5 rounded text-xs font-bold bg-[#1a344c] hover:bg-[#234666] text-[#f5ebd6] flex items-center gap-1 whitespace-nowrap cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" /> Export JSON
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setJsonBuffer(schemaV4Sql);
                          setImportStatus('Loaded unified Postgres Schema v4 SQL reference into viewer below.');
                        }}
                        className="px-3 py-1.5 rounded text-xs font-bold bg-[#173a42] hover:bg-[#1f4d57] text-[#a7f3ea] flex items-center gap-1 whitespace-nowrap cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" /> View Schema v4 SQL
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const res = importDatabaseJson(jsonBuffer);
                          setImportStatus(res.ok ? 'Database JSON imported successfully!' : `Error: ${res.error}`);
                        }}
                        className="px-3 py-1.5 rounded text-xs font-bold bg-[#d4a24c] hover:bg-[#e5b660] text-[#0c1a27] flex items-center gap-1 whitespace-nowrap cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5" /> Import JSON
                      </button>
                    </div>
                  </div>

                  <div className="text-[11px] font-mono-num text-[#9ec7d8]">
                    Story Layer Integrity: {storyValidation.ok ? 'PASS' : 'ERRORS'} · {storyValidation.summary.arcs} Arcs ·{' '}
                    {storyValidation.summary.phases} Oda Phases · {storyValidation.summary.beats} Beats ·{' '}
                    {storyValidation.summary.clues} Poneglyph Clues · {storyValidation.summary.routes} Sea Routes
                  </div>

                  {importStatus && (
                    <div className="text-xs font-mono-num text-[#4fd1c5] bg-[#0d1c2b] px-2.5 py-1.5 rounded">
                      {importStatus}
                    </div>
                  )}

                  <textarea
                    aria-label="Game Database JSON"
                    value={jsonBuffer}
                    onChange={(e) => setJsonBuffer(e.target.value)}
                    placeholder='Click "Export JSON" to inspect or paste an exported GameDatabase JSON payload here...'
                    rows={9}
                    className="w-full rounded bg-[#0a1624] border border-[#d4a24c]/35 p-2.5 font-mono-num text-[11px] text-[#e5eef7] focus:outline-none focus:border-[#f4c96b]"
                  />
                </div>
              )}
            </div>
          )}

          {/* ===================== DEBUG PANEL ===================== */}
          {activePanel === 'debug' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {/* Atmosphere & Time Controls */}
              <div className="nautical-card rounded-lg p-3.5 space-y-3">
                <h3 className="font-display font-bold text-sm text-[#f4c96b] flex items-center gap-1.5">
                  <Sun className="w-4 h-4" /> Day/Night & Weather Simulation
                </h3>
                <div>
                  <label htmlFor="time-slider" className="flex justify-between text-xs mb-1">
                    <span>Time of Day</span>
                    <span className="font-mono-num text-[#4fd1c5]">{timeOfDay.toFixed(1)}h</span>
                  </label>
                  <input
                    id="time-slider"
                    type="range"
                    min={0}
                    max={23.9}
                    step={0.5}
                    value={timeOfDay}
                    onChange={(e) => setTimeOfDay(Number(e.target.value))}
                    className="w-full accent-[#d4a24c]"
                  />
                  <button
                    type="button"
                    onClick={() => toggleTimePaused()}
                    className="mt-2 px-3 py-1 rounded text-xs font-semibold bg-[#183148] hover:bg-[#234463] text-[#f5ebd6] cursor-pointer"
                  >
                    {timePaused ? 'Resume Day/Night Cycle' : 'Pause Day/Night Cycle'}
                  </button>
                </div>

                <div>
                  <div className="text-xs mb-1.5 flex items-center gap-1">
                    <CloudRain className="w-3.5 h-3.5 text-[#4fd1c5]" /> Weather State
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(['clear', 'breezy', 'squall', 'fog'] as WeatherState[]).map((w) => (
                      <button
                        key={w}
                        type="button"
                        onClick={() => setWeather(w)}
                        className={`px-2.5 py-1 rounded text-xs font-bold uppercase cursor-pointer ${
                          weather === w
                            ? 'bg-[#2aa89c] text-[#091926]'
                            : 'bg-[#0f1f30] text-[#c7d6e3] hover:bg-[#1a334a]'
                        }`}
                      >
                        {w}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Bounty, Materials & Encounter Testing */}
              <div className="nautical-card rounded-lg p-3.5 space-y-3">
                <h3 className="font-display font-bold text-sm text-[#f28479] flex items-center gap-1.5">
                  <Shield className="w-4 h-4" /> Gameplay & Encounter Triggers
                </h3>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => debugAdjustBounty(2000000)}
                    className="px-3 py-1.5 rounded text-xs font-bold bg-[#c84236] hover:bg-[#dc5144] text-[#fff6e5] cursor-pointer"
                  >
                    +฿2M Bounty (Raise Navy Aggro)
                  </button>
                  <button
                    type="button"
                    onClick={() => debugGrantMaterials()}
                    className="px-3 py-1.5 rounded text-xs font-bold bg-[#d4a24c] hover:bg-[#e5b660] text-[#0c1a27] cursor-pointer"
                  >
                    +Materials & 300G Kit
                  </button>
                </div>

                <div className="pt-2 border-t border-[#d4a24c]/20 space-y-1.5">
                  <div className="text-xs text-[#9ec7d8]">Instant Tactical Combat Test:</div>
                  <div className="flex flex-wrap gap-1.5">
                    {db.encounters
                      .filter((enc) => enc.id !== 'enc-windward-skirmish' && enc.id !== 'enc-saltspire-garrison' && enc.id !== 'enc-cinderwake-raiders')
                      .map((enc) => (
                      <button
                        key={enc.id}
                        type="button"
                        onClick={() =>
                          enc.id === 'enc-bastion-commander'
                            ? openBossEncounterDialogue(enc.id)
                            : startCombatEncounter(enc.id)
                        }
                        className="px-2.5 py-1 rounded text-[11px] font-semibold bg-[#183148] hover:bg-[#254969] text-[#f5ebd6] border border-[#d4a24c]/30 cursor-pointer"
                      >
                        {enc.name}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="text-[11px] font-mono-num text-[#9eb4c7] pt-1">
                  Player: ({simWorld.playerPos.x.toFixed(1)}, {simWorld.playerPos.y.toFixed(1)},{' '}
                  {simWorld.playerPos.z.toFixed(1)}) · Navy Patrol Chasing: {simWorld.patrolChasing ? 'YES' : 'NO'}
                </div>
              </div>
            </div>
          )}
        </div>
  );

  if (embeddedPanel) {
    return bodyContent;
  }

  return (
    <div className="fixed inset-0 z-30 bg-[#06101a]/65 flex items-center justify-center p-3 sm:p-5">
      <div
        ref={drawerRef}
        role="dialog"
        aria-modal="true"
        aria-label={panelTitles[activePanel]}
        className="nautical-panel rounded-xl w-full max-w-4xl max-h-[86vh] flex flex-col overflow-hidden"
      >
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-[#d4a24c]/25 bg-[#0e1c2b]">
          <div>
            <h2 className="font-display font-bold text-base sm:text-lg text-[#f7eed9] tracking-wide">
              {panelTitles[activePanel]}
            </h2>
            <p className="text-[11px] text-[#9ec7d8]">
              Gold: <span className="font-mono-num text-[#f2cf72] font-semibold">{gold}G</span> · Bounty:{' '}
              <span className="font-mono-num text-[#f28479] font-semibold">฿{bounty.toLocaleString()}</span> ({bountyTier.title})
            </p>
          </div>
          <button
            type="button"
            aria-label="Close panel"
            onClick={() => setActivePanel(null)}
            className="w-8 h-8 rounded-md bg-[#182e45] hover:bg-[#244363] text-[#f5ebd6] flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div
          data-testid="drawer-tab-strip"
          className="px-3 py-1.5 bg-[#0a1623] border-b border-[#d4a24c]/25 flex items-center gap-1 overflow-x-auto nautical-scroll shrink-0"
        >
          {drawerTabs.map((tab) => {
            const isCurrent = activePanel === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                data-testid={`drawer-tab-${tab.id}`}
                onClick={() => {
                  if (!isCurrent) setActivePanel(tab.id);
                }}
                className={`px-2.5 py-1 rounded text-[11px] font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  isCurrent
                    ? 'bg-[#c84236] text-[#fff6e5]'
                    : 'text-[#b4c8d8] hover:text-[#f7eed9] hover:bg-[#15293e]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {bodyContent}
      </div>
    </div>
  );
}
