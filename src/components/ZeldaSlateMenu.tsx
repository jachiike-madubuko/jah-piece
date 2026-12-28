import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Anchor,
  Compass,
  Eye,
  Flame,
  FlaskConical,
  Gamepad2,
  Gem,
  Heart,
  Home,
  Lock,
  Package,
  Play,
  RotateCcw,
  Save,
  Ship,
  SkipForward,
  Sparkles,
  Swords,
  Users,
  UtensilsCrossed,
  Wrench,
  X,
} from 'lucide-react';
import { getActiveCrewMember, useGameStore } from '../game/store';
import { inputController } from '../game/input';
import { soundFx } from '../game/audio';
import {
  InventorySortMode,
  ZELDA_ADVENTURE_SUBTABS,
  ZELDA_INVENTORY_SUBTABS,
  ZELDA_SYSTEM_SUBTABS,
  ZELDA_TOP_SECTIONS,
  ZeldaAdventureSubTab,
  ZeldaInventorySubTab,
  ZeldaSystemSubTab,
  ZeldaTopSection,
  cycleTabId,
  mapPanelToZeldaRoute,
  moveGridIndex,
  sortZeldaMaterials,
} from '../game/zeldaMenu';
import {
  CameraShakeScale,
  HudDensityMode,
  HudOpacityOption,
  UiScaleOption,
  computeWeaponDelta,
} from '../game/uiPreferences';
import { SEASON_PALETTES } from '../game/worldMath';
import { resolveFightingStyle } from '../data/schema';
import { useMenuFocusNav } from '../hooks/useMenuFocusNav';
import { ControllerKeyGlyph, ZeldaHeartsRow, ZeldaStaminaWheel } from './ZeldaWidgets';
import { ControlsRemapperModal } from './ControlsRemapperModal';
import { CampaignDrawer } from './CampaignDrawer';
import { ManagementDrawers } from './ManagementDrawers';
import { CrewAutonomySection } from './CrewAutonomySection';
import { HarbourmasterShipyardPanel } from './HarbourmasterShipyardPanel';

type MapSubTab = 'chart' | 'islands';
const ZELDA_MAP_SUBTABS: ReadonlyArray<{ id: MapSubTab; label: string }> = [
  { id: 'chart', label: 'Suncrest Sea Chart' },
  { id: 'islands', label: 'Island Control' },
];

interface PopoverAction {
  id: string;
  label: string;
  tone?: 'primary' | 'accent' | 'neutral';
  disabled?: boolean;
  onExecute: () => void;
}

function shortTileLabel(name: string): string {
  const words = name.trim().split(/\s+/);
  if (words.length <= 2) return name;
  const genericFirst = new Set(['Coastal', 'Seasoned', 'Fresh', 'Woven', 'Suncrest', 'Ancient']);
  if (genericFirst.has(words[0])) {
    return words.slice(1).join(' ');
  }
  return words.slice(0, 2).join(' ');
}

function ItemCategoryIcon({
  category,
  className = 'w-6 h-6',
}: {
  category: string;
  className?: string;
}) {
  switch (category) {
    case 'food':
      return <UtensilsCrossed className={`${className} text-[#f6c453]`} />;
    case 'fuse':
      return <Flame className={`${className} text-[#ff7b54]`} />;
    case 'ship-part':
      return <Anchor className={`${className} text-[#64e8dc]`} />;
    case 'treasure':
      return <Gem className={`${className} text-[#f4c96b]`} />;
    default:
      return <Package className={`${className} text-[#c8d8e6]`} />;
  }
}

export function ZeldaSlateMenu() {
  const phase = useGameStore((s) => s.phase);
  const pvpActive = useGameStore((s) => s.pvpActive);
  const activePanel = useGameStore((s) => s.activePanel);
  const setActivePanel = useGameStore((s) => s.setActivePanel);
  const resumeGame = useGameStore((s) => s.resumeGame);
  const quitToTitle = useGameStore((s) => s.quitToTitle);
  const saveGame = useGameStore((s) => s.saveGame);
  const resetNewVoyage = useGameStore((s) => s.resetNewVoyage);
  const openPvpLobby = useGameStore((s) => s.openPvpLobby);
  const startPracticeArena = useGameStore((s) => s.startPracticeArena);

  const db = useGameStore((s) => s.db);
  const gold = useGameStore((s) => s.gold);
  const bounty = useGameStore((s) => s.bounty);
  const inventory = useGameStore((s) => s.inventory);
  const activeCrewId = useGameStore((s) => s.activeCrewId);
  const unlockedIslands = useGameStore((s) => s.unlockedIslands);
  const hudStamina = useGameStore((s) => s.hudStamina);
  const hudMaxStamina = useGameStore((s) => s.hudMaxStamina);
  const currentSeason = useGameStore((s) => s.currentSeason);
  const combatMode = useGameStore((s) => s.combatMode);
  const setCombatMode = useGameStore((s) => s.setCombatMode);
  const showDamageVisuals = useGameStore((s) => s.showDamageVisuals);
  const setShowDamageVisuals = useGameStore((s) => s.setShowDamageVisuals);
  const uiPrefs = useGameStore((s) => s.uiPrefs);
  const updateUiPrefs = useGameStore((s) => s.updateUiPrefs);
  const tutorial = useGameStore((s) => s.tutorial);
  const startTutorial = useGameStore((s) => s.startTutorial);
  const skipTutorial = useGameStore((s) => s.skipTutorial);
  const toggleVariationsBar = useGameStore((s) => s.toggleVariationsBar);
  const variationsBarOpen = useGameStore((s) => s.variationsBarOpen);

  const setActiveCrewMember = useGameStore((s) => s.setActiveCrewMember);
  const recruitCrewMember = useGameStore((s) => s.recruitCrewMember);
  const openCrewTalk = useGameStore((s) => s.openCrewTalk);
  const feedCrewMember = useGameStore((s) => s.feedCrewMember);
  const equipWeapon = useGameStore((s) => s.equipWeapon);
  const craftWeapon = useGameStore((s) => s.craftWeapon);
  const fuseItemToWeapon = useGameStore((s) => s.fuseItemToWeapon);
  const cookMeal = useGameStore((s) => s.cookMeal);

  const route = useMemo(
    () => mapPanelToZeldaRoute(pvpActive ? 'pvp' : phase, activePanel),
    [phase, pvpActive, activePanel],
  );
  const isOpen = route.open && !pvpActive;

  const [section, setSection] = useState<ZeldaTopSection>('inventory');
  const [invSubTab, setInvSubTab] = useState<ZeldaInventorySubTab>('materials');
  const [advSubTab, setAdvSubTab] = useState<ZeldaAdventureSubTab>('campaign');
  const [mapSubTab, setMapSubTab] = useState<MapSubTab>('chart');
  const [sysSubTab, setSysSubTab] = useState<ZeldaSystemSubTab>('options');

  const [selectedIndex, setSelectedIndex] = useState(0);
  const [sortMode, setSortMode] = useState<InventorySortMode>('owned');
  const [showEmpty, setShowEmpty] = useState(false);
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [popoverIdx, setPopoverIdx] = useState(0);
  const [showAutonomyDrawer, setShowAutonomyDrawer] = useState(false);
  const [controlsOpen, setControlsOpen] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  const [activeDevice, setActiveDevice] = useState<'keyboard' | 'gamepad'>(() =>
    inputController.getActiveInputDevice(),
  );
  useEffect(() => {
    return inputController.subscribe(() => {
      setActiveDevice(inputController.getActiveInputDevice());
    });
  }, []);
  const isGamepad = activeDevice === 'gamepad';

  // Sync internal page/subtab whenever external trigger opens a specific panel/pause
  useEffect(() => {
    if (!isOpen) {
      setPopoverOpen(false);
      setConfirmResetOpen(false);
      return;
    }
    setSection(route.section);
    setInvSubTab(route.invSubTab);
    setAdvSubTab(route.advSubTab);
    setSysSubTab(route.sysSubTab);
    if (activePanel === 'islands') setMapSubTab('islands');
    else if (activePanel === 'map') setMapSubTab('chart');
    setSelectedIndex(0);
    setPopoverOpen(false);
  }, [isOpen, route.section, route.invSubTab, route.advSubTab, route.sysSubTab, activePanel]);

  const closeMenu = () => {
    setPopoverOpen(false);
    setConfirmResetOpen(false);
    setControlsOpen(false);
    if (phase === 'paused') {
      resumeGame();
    } else if (activePanel) {
      setActivePanel(null);
    }
  };

  const activeFighter = getActiveCrewMember(db, activeCrewId);
  const equippedWeapon = db.weapons.find((w) => w.id === activeFighter.weaponId);
  const foodItems = useMemo(() => db.items.filter((i) => i.category === 'food'), [db.items]);
  const fuseItems = useMemo(() => db.items.filter((i) => i.category === 'fuse'), [db.items]);
  const materialRows = useMemo(
    () => sortZeldaMaterials(db.items, inventory, sortMode, showEmpty),
    [db.items, inventory, sortMode, showEmpty],
  );

  // Determine whether the current view uses the native 5-column BOTW tile grid
  const isTileGridActive =
    isOpen &&
    section === 'inventory' &&
    (invSubTab === 'weapons' ||
      invSubTab === 'crew' ||
      invSubTab === 'materials' ||
      invSubTab === 'meals') &&
    !showAutonomyDrawer;

  const gridCount =
    invSubTab === 'weapons'
      ? db.weapons.length
      : invSubTab === 'crew'
        ? db.crew.length
        : invSubTab === 'materials'
          ? materialRows.length
          : invSubTab === 'meals'
            ? foodItems.length
            : 0;

  const safeSelectedIdx = gridCount > 0 ? Math.max(0, Math.min(gridCount - 1, selectedIndex)) : 0;

  // Build contextual BOTW Action Popover items for the currently highlighted tile
  const popoverActions: PopoverAction[] = useMemo(() => {
    if (!isTileGridActive || gridCount === 0) return [];
    const actions: PopoverAction[] = [];

    if (invSubTab === 'weapons') {
      const w = db.weapons[safeSelectedIdx];
      if (!w) return [];
      const isEq = activeFighter.weaponId === w.id;
      actions.push({
        id: 'equip',
        label: isEq ? `Equipped on ${activeFighter.name}` : `Equip on ${activeFighter.name}`,
        tone: 'primary',
        disabled: isEq,
        onExecute: () => {
          equipWeapon(activeFighter.id, w.id);
          setPopoverOpen(false);
        },
      });
      if (w.craftRecipe) {
        actions.push({
          id: 'craft',
          label: 'Forge & Equip',
          tone: 'accent',
          onExecute: () => {
            craftWeapon(w.id);
            setPopoverOpen(false);
          },
        });
      }
      for (const fi of fuseItems) {
        const cnt = inventory[fi.id] ?? 0;
        if (cnt > 0) {
          actions.push({
            id: `fuse-${fi.id}`,
            label: `Fuse ${fi.name} (x${cnt})`,
            tone: 'neutral',
            onExecute: () => {
              fuseItemToWeapon(w.id, fi.id);
              setPopoverOpen(false);
            },
          });
        }
      }
    } else if (invSubTab === 'crew') {
      const member = db.crew[safeSelectedIdx];
      if (!member) return [];
      const isAct = member.id === activeFighter.id;
      if (member.recruited) {
        if (!isAct) {
          actions.push({
            id: 'set-active',
            label: `Set Active Fighter`,
            tone: 'primary',
            onExecute: () => {
              setActiveCrewMember(member.id);
              setPopoverOpen(false);
            },
          });
        }
        actions.push({
          id: 'talk',
          label: `Talk / Give Orders`,
          tone: 'accent',
          onExecute: () => {
            setPopoverOpen(false);
            openCrewTalk(member.id);
          },
        });
        const firstOwnedFood = foodItems.find((f) => (inventory[f.id] ?? 0) > 0);
        if (firstOwnedFood) {
          actions.push({
            id: 'feed',
            label: `Feed ${firstOwnedFood.name}`,
            tone: 'neutral',
            onExecute: () => {
              feedCrewMember(member.id, firstOwnedFood.id);
              setPopoverOpen(false);
            },
          });
        }
      } else {
        const homeUnlocked = unlockedIslands.includes(member.homeIslandId);
        actions.push({
          id: 'recruit',
          label: homeUnlocked
            ? `Recruit (${member.recruitCostGold > 0 ? `${member.recruitCostGold}G` : 'Free'})`
            : 'Home Island Locked',
          tone: 'primary',
          disabled: !homeUnlocked,
          onExecute: () => {
            recruitCrewMember(member.id);
            setPopoverOpen(false);
          },
        });
      }
    } else if (invSubTab === 'materials') {
      const row = materialRows[safeSelectedIdx];
      if (!row) return [];
      if (row.item.category === 'food' && row.qty > 0) {
        actions.push({
          id: 'eat',
          label: `Eat (+${row.item.healHp ?? 20} HP)`,
          tone: 'primary',
          onExecute: () => {
            feedCrewMember(activeFighter.id, row.item.id);
            setPopoverOpen(false);
          },
        });
      }
      if (row.item.category === 'fuse' && row.qty > 0 && equippedWeapon) {
        actions.push({
          id: 'fuse-equipped',
          label: `Fuse onto ${equippedWeapon.name}`,
          tone: 'primary',
          onExecute: () => {
            fuseItemToWeapon(equippedWeapon.id, row.item.id);
            setPopoverOpen(false);
          },
        });
      }
      actions.push({
        id: 'toggle-empty',
        label: showEmpty ? 'Hide Empty Slots' : 'Show All Catalog Items',
        tone: 'neutral',
        onExecute: () => {
          setShowEmpty((v) => !v);
          setSelectedIndex(0);
          setPopoverOpen(false);
        },
      });
    } else if (invSubTab === 'meals') {
      const food = foodItems[safeSelectedIdx];
      if (!food) return [];
      const owned = inventory[food.id] ?? 0;
      if (owned > 0) {
        actions.push({
          id: 'eat-meal',
          label: `Eat / Heal ${activeFighter.name} (+${food.healHp ?? 25} HP)`,
          tone: 'primary',
          onExecute: () => {
            feedCrewMember(activeFighter.id, food.id);
            setPopoverOpen(false);
          },
        });
      }
      if (food.cookRecipe) {
        actions.push({
          id: 'cook-meal',
          label: 'Cook in Galley Pot',
          tone: 'accent',
          onExecute: () => {
            cookMeal(food.id);
            setPopoverOpen(false);
          },
        });
      }
    }

    actions.push({
      id: 'cancel',
      label: 'Cancel',
      tone: 'neutral',
      onExecute: () => setPopoverOpen(false),
    });

    return actions;
  }, [
    isTileGridActive,
    gridCount,
    invSubTab,
    db.weapons,
    db.crew,
    safeSelectedIdx,
    activeFighter,
    equippedWeapon,
    fuseItems,
    foodItems,
    inventory,
    materialRows,
    unlockedIslands,
    showEmpty,
    equipWeapon,
    craftWeapon,
    fuseItemToWeapon,
    setActiveCrewMember,
    openCrewTalk,
    feedCrewMember,
    recruitCrewMember,
    cookMeal,
  ]);

  const handleCycleSubTab = (delta: 1 | -1) => {
    setPopoverOpen(false);
    setShowAutonomyDrawer(false);
    setSelectedIndex(0);
    if (section === 'inventory') {
      setInvSubTab((cur) => cycleTabId(ZELDA_INVENTORY_SUBTABS, cur, delta));
    } else if (section === 'adventure') {
      setAdvSubTab((cur) => cycleTabId(ZELDA_ADVENTURE_SUBTABS, cur, delta));
    } else if (section === 'map') {
      setMapSubTab((cur) => cycleTabId(ZELDA_MAP_SUBTABS, cur, delta));
    } else if (section === 'system') {
      setSysSubTab((cur) => cycleTabId(ZELDA_SYSTEM_SUBTABS, cur, delta));
    }
  };

  const handleQuickSquareAction = () => {
    if (!isTileGridActive || gridCount === 0 || popoverOpen) return;
    if (invSubTab === 'weapons') {
      const w = db.weapons[safeSelectedIdx];
      if (w && w.id !== activeFighter.weaponId) {
        equipWeapon(activeFighter.id, w.id);
      }
    } else if (invSubTab === 'crew') {
      const m = db.crew[safeSelectedIdx];
      if (m && m.recruited && m.id !== activeFighter.id) {
        setActiveCrewMember(m.id);
      }
    } else if (invSubTab === 'materials') {
      const row = materialRows[safeSelectedIdx];
      if (row && row.qty > 0 && row.item.category === 'food') {
        feedCrewMember(activeFighter.id, row.item.id);
      } else if (row && row.qty > 0 && row.item.category === 'fuse' && equippedWeapon) {
        fuseItemToWeapon(equippedWeapon.id, row.item.id);
      } else {
        setShowEmpty((v) => !v);
        setSelectedIndex(0);
      }
    } else if (invSubTab === 'meals') {
      const food = foodItems[safeSelectedIdx];
      if (!food) return;
      if ((inventory[food.id] ?? 0) > 0) {
        feedCrewMember(activeFighter.id, food.id);
      } else if (food.cookRecipe) {
        cookMeal(food.id);
      }
    }
  };

  const handleCycleSortTriangle = () => {
    if (section === 'inventory' && invSubTab === 'materials') {
      const order: InventorySortMode[] = ['owned', 'name', 'category'];
      setSortMode((cur) => order[(order.indexOf(cur) + 1) % order.length]);
      setSelectedIndex(0);
    } else if (section === 'inventory' && invSubTab === 'crew') {
      setShowAutonomyDrawer((v) => !v);
    }
  };

  const shellRef = useRef<HTMLDivElement | null>(null);
  const confirmRef = useRef<HTMLDivElement | null>(null);

  // Master PS5 DualSense & Keyboard Controller Hook for the entire Slate Menu
  useMenuFocusNav({
    active: isOpen && !controlsOpen && !confirmResetOpen,
    containerRef: shellRef,
    orientation: 'grid',
    autoFocus: !isTileGridActive,
    onCancel: () => {
      if (popoverOpen) {
        setPopoverOpen(false);
      } else if (showAutonomyDrawer) {
        setShowAutonomyDrawer(false);
      } else {
        closeMenu();
      }
    },
    onOptions: () => closeMenu(),
    onTouchpad: () => {
      setPopoverOpen(false);
      if (section === 'map') {
        closeMenu();
      } else {
        setSection('map');
      }
    },
    onPrevPage: () => {
      setPopoverOpen(false);
      setShowAutonomyDrawer(false);
      setSelectedIndex(0);
      setSection((cur) => cycleTabId(ZELDA_TOP_SECTIONS, cur, -1));
    },
    onNextPage: () => {
      setPopoverOpen(false);
      setShowAutonomyDrawer(false);
      setSelectedIndex(0);
      setSection((cur) => cycleTabId(ZELDA_TOP_SECTIONS, cur, 1));
    },
    onPrevSubTab: () => handleCycleSubTab(-1),
    onNextSubTab: () => handleCycleSubTab(1),
    onSquare: () => handleQuickSquareAction(),
    onTriangle: () => handleCycleSortTriangle(),
    onDirection: (dir) => {
      if (popoverOpen) {
        if (dir === 'up') {
          setPopoverIdx((i) => (i - 1 + popoverActions.length) % Math.max(1, popoverActions.length));
          return true;
        }
        if (dir === 'down') {
          setPopoverIdx((i) => (i + 1) % Math.max(1, popoverActions.length));
          return true;
        }
        return true;
      }
      if (isTileGridActive && gridCount > 0) {
        setSelectedIndex((cur) => moveGridIndex(cur, gridCount, 5, dir));
        return true;
      }
      return false;
    },
    onConfirm: () => {
      if (popoverOpen) {
        const act = popoverActions[popoverIdx];
        if (act && !act.disabled) {
          act.onExecute();
        }
        return true;
      }
      if (isTileGridActive && gridCount > 0) {
        setPopoverIdx(0);
        setPopoverOpen(true);
        return true;
      }
      return false;
    },
  });

  // Keyboard Enter support for tile grid + action popover (since native Enter clicks focused button)
  useEffect(() => {
    if (!isOpen || controlsOpen || confirmResetOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLElement &&
        (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT')
      ) {
        return;
      }
      if (e.code === 'Digit1' && !e.shiftKey && !e.metaKey && !e.ctrlKey) {
        handleCycleSubTab(-1);
      } else if (e.code === 'Digit2' && !e.shiftKey && !e.metaKey && !e.ctrlKey) {
        handleCycleSubTab(1);
      } else if (e.code === 'Enter' || e.code === 'Space') {
        if (popoverOpen) {
          e.preventDefault();
          const act = popoverActions[popoverIdx];
          if (act && !act.disabled) {
            soundFx.playUiConfirm();
            act.onExecute();
          }
        } else if (isTileGridActive && gridCount > 0 && document.activeElement === document.body) {
          e.preventDefault();
          soundFx.playUiConfirm();
          setPopoverIdx(0);
          setPopoverOpen(true);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // Immediately land PS5 / Keyboard focus on the first actionable option whenever switching non-grid pages/sub-tabs
  const returningFromDialogRef = useRef(false);
  useEffect(() => {
    if (isOpen && (controlsOpen || confirmResetOpen)) {
      returningFromDialogRef.current = true;
      return;
    }
    if (!isOpen || isTileGridActive) return;
    if (returningFromDialogRef.current) {
      // The dialog hands focus back to the button that opened it, so leave it there
      returningFromDialogRef.current = false;
      return;
    }
    const raf = window.requestAnimationFrame(() => {
      const container = shellRef.current;
      if (!container) return;
      const focusables = Array.from(
        container.querySelectorAll<HTMLElement>(
          'button:not([disabled]):not([data-focus-skip="true"]), select:not([disabled]), input:not([disabled]):not([type="hidden"])',
        ),
      ).filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      });
      const preferred =
        focusables.find((el) => el.dataset.autofocus === 'true') ?? focusables[0];
      preferred?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(raf);
  }, [isOpen, isTileGridActive, controlsOpen, confirmResetOpen, section, invSubTab, advSubTab, mapSubTab, sysSubTab]);

  useMenuFocusNav({
    active: isOpen && confirmResetOpen,
    containerRef: confirmRef,
    orientation: 'horizontal',
    onCancel: () => setConfirmResetOpen(false),
  });

  if (!isOpen) return null;

  const seasonPalette = SEASON_PALETTES[currentSeason];
  const seasonNeedle =
    currentSeason === 'winter'
      ? -55
      : currentSeason === 'spring'
        ? -15
        : currentSeason === 'summer'
          ? 35
          : 5;

  // Resolve right-column Inspector Card contents for the currently selected tile
  const inspector = (() => {
    if (invSubTab === 'weapons') {
      const w = db.weapons[safeSelectedIdx];
      if (!w) return null;
      const isEq = w.id === activeFighter.weaponId;
      const delta = computeWeaponDelta(equippedWeapon, w);
      return {
        title: w.name,
        subtitle: `${w.kind.toUpperCase()} · ${w.damageDice}${w.fusedBonusDamage ? ` +${w.fusedBonusDamage}` : ''} · Range ${w.range}m`,
        deltaText: isEq ? 'Currently Equipped' : delta.summary,
        deltaPositive: !isEq && delta.avgDelta > 0,
        deltaNegative: !isEq && delta.avgDelta < 0,
        body: w.description,
        extra: w.craftRecipe
          ? `Forge: ${w.craftRecipe.map((r) => `${r.qty}x ${r.itemId} (${inventory[r.itemId] ?? 0})`).join(', ')}`
          : w.fusedStatus
            ? `Fused Element: ${w.fusedStatus.toUpperCase()}`
            : undefined,
        quickHint: isEq ? 'Press Select to Fuse Element' : 'Quick Equip or Select Options',
      };
    }
    if (invSubTab === 'crew') {
      const m = db.crew[safeSelectedIdx];
      if (!m) return null;
      const styleId = resolveFightingStyle(m);
      return {
        title: m.name,
        subtitle: `${m.epithet} · ${m.role.toUpperCase()} · Lv.${m.level}`,
        deltaText: m.recruited
          ? `Ship Bonus: ${m.shipBonus.label} (+${m.shipBonus.value}) · Loyalty ${m.loyalty}%`
          : `Unrecruited · Home: ${db.islands.find((i) => i.id === m.homeIslandId)?.name ?? m.homeIslandId}`,
        deltaPositive: m.recruited,
        deltaNegative: false,
        body: m.bio,
        extra: `Style: ${styleId.replace(/-/g, ' ')} · HP ${m.stats.hp}/${m.stats.maxHp} · STR ${m.stats.strength} · SPD ${m.stats.speed}`,
        quickHint: m.recruited ? 'Quick Set Active or Select to Talk/Feed' : 'Select to Recruit',
      };
    }
    if (invSubTab === 'materials') {
      const row = materialRows[safeSelectedIdx];
      if (!row) {
        return {
          title: 'Sea Chest Empty',
          subtitle: 'Materials & Provisions',
          deltaText: 'Gather driftwood, iron, spices, and shells on islands.',
          deltaPositive: false,
          deltaNegative: false,
          body: 'Press Show All Catalog Items to inspect every material in the Suncrest Sea.',
          extra: undefined,
          quickHint: 'Press □ to toggle all catalog items',
        };
      }
      const stats: string[] = [];
      if (row.item.healHp) stats.push(`+${row.item.healHp} HP`);
      if (row.item.restoreStamina) stats.push(`+${row.item.restoreStamina} STA`);
      if (row.item.fuseDamageBonus) stats.push(`Fuse +${row.item.fuseDamageBonus} DMG`);
      if (row.item.fuseStatus) stats.push(row.item.fuseStatus.toUpperCase());
      return {
        title: row.item.name,
        subtitle: `${row.item.category.toUpperCase()} · Owned x${row.qty} · Value ${row.item.value}G`,
        deltaText: stats.length > 0 ? stats.join(' · ') : 'Crafting & Shipwright Resource',
        deltaPositive: stats.length > 0,
        deltaNegative: false,
        body: row.item.description,
        extra: row.item.cookRecipe
          ? `Galley Recipe: ${row.item.cookRecipe.map((r) => `${r.qty}x ${r.itemId}`).join(' + ')}`
          : undefined,
        quickHint: row.item.category === 'food' ? 'Quick Eat or Select Options' : 'Select for Actions · △ Sort',
      };
    }
    if (invSubTab === 'meals') {
      const f = foodItems[safeSelectedIdx];
      if (!f) return null;
      const qty = inventory[f.id] ?? 0;
      return {
        title: f.name,
        subtitle: `GALLEY MEAL · Owned x${qty}`,
        deltaText: `+${f.healHp ?? 25} HP · +${f.restoreStamina ?? 20} Stamina${f.loyaltyBonus ? ` · +${f.loyaltyBonus} Loyalty` : ''}`,
        deltaPositive: true,
        deltaNegative: false,
        body: f.description,
        extra: f.cookRecipe
          ? `Recipe: ${f.cookRecipe.map((r) => `${r.qty}x ${r.itemId} (${inventory[r.itemId] ?? 0})`).join(' + ')}`
          : undefined,
        quickHint: qty > 0 ? 'Quick Eat (□) or Select to Eat/Cook (✕)' : 'Quick Cook (□) or Select (✕)',
      };
    }
    return null;
  })();

  const invSubTabIcons: Record<ZeldaInventorySubTab, React.ReactNode> = {
    weapons: <Swords className="w-5 h-5" />,
    crew: <Users className="w-5 h-5" />,
    materials: <Package className="w-5 h-5" />,
    meals: <UtensilsCrossed className="w-5 h-5" />,
    ship: <Ship className="w-5 h-5" />,
  };

  return (
    <div
      ref={shellRef}
      role="dialog"
      aria-modal="true"
      aria-label="Voyage Slate Menu"
      data-testid="zelda-slate-menu"
      className="fixed inset-0 z-40 bg-[#060e17]/90 text-[#f7eed9] flex flex-col overflow-hidden select-none"
    >
      {/* ======================= TOP BAR (BOTW IMAGE 1 ANATOMY) ======================= */}
      <header className="shrink-0 h-16 px-4 sm:px-8 border-b border-white/15 bg-[#050b12]/72 flex items-center justify-between gap-4">
        {/* Left: Floating BOTW Hearts Row */}
        <div className="flex items-center gap-3 min-w-0">
          <ZeldaHeartsRow
            hp={activeFighter.stats.hp}
            maxHp={activeFighter.stats.maxHp}
            size={18}
            showNumeric
          />
        </div>

        {/* Center: [L1] Adventure Log · Inventory · World Map · System [R1] with BOTW dots */}
        <nav aria-label="Menu Pages" className="flex items-center gap-2 sm:gap-5">
          <button
            type="button"
            data-focus-skip="true"
            aria-label="Previous Page"
            onClick={() => {
              soundFx.playUiFocus();
              setPopoverOpen(false);
              setSelectedIndex(0);
              setSection((cur) => cycleTabId(ZELDA_TOP_SECTIONS, cur, -1));
            }}
            className="inline-flex items-center cursor-pointer opacity-85 hover:opacity-100"
          >
            <ControllerKeyGlyph label={isGamepad ? 'L1' : 'Q'} isGamepad={isGamepad} />
          </button>

          <div className="flex items-center gap-3 sm:gap-6">
            {ZELDA_TOP_SECTIONS.map((sec) => {
              const active = section === sec.id;
              return (
                <button
                  key={sec.id}
                  type="button"
                  data-focus-skip="true"
                  data-testid={`zelda-page-tab-${sec.id}`}
                  onClick={() => {
                    soundFx.playUiFocus();
                    setPopoverOpen(false);
                    setShowAutonomyDrawer(false);
                    setSelectedIndex(0);
                    setSection(sec.id);
                  }}
                  className={`flex flex-col items-center cursor-pointer transition-colors ${
                    active ? 'text-[#fff9eb]' : 'text-[#8ea6bc] hover:text-[#d6e4f0]'
                  }`}
                >
                  <span
                    className={`font-display tracking-wide leading-none ${
                      active ? 'text-lg sm:text-xl font-extrabold italic' : 'text-xs sm:text-sm font-semibold'
                    }`}
                  >
                    {sec.label}
                  </span>
                  <div className="flex items-center gap-1 mt-1.5" aria-hidden="true">
                    {active ? (
                      ZELDA_TOP_SECTIONS.map((dot) => (
                        <span
                          key={dot.id}
                          className={`rounded-full ${
                            dot.id === sec.id ? 'w-1.5 h-1.5 bg-[#fff9eb]' : 'w-1 h-1 bg-white/35'
                          }`}
                        />
                      ))
                    ) : (
                      <span className="h-1.5" />
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            data-focus-skip="true"
            aria-label="Next Page"
            onClick={() => {
              soundFx.playUiFocus();
              setPopoverOpen(false);
              setSelectedIndex(0);
              setSection((cur) => cycleTabId(ZELDA_TOP_SECTIONS, cur, 1));
            }}
            className="inline-flex items-center cursor-pointer opacity-85 hover:opacity-100"
          >
            <ControllerKeyGlyph label={isGamepad ? 'R1' : 'E'} isGamepad={isGamepad} />
          </button>
        </nav>

        {/* Right: BOTW Rupee-styled Gold Counter + Close Button */}
        <div className="flex items-center gap-3 shrink-0">
          <div className="flex items-center gap-2" title={`Bounty ฿${bounty.toLocaleString()}`}>
            <svg width="16" height="20" viewBox="0 0 16 20" aria-hidden="true" className="shrink-0">
              <polygon
                points="8,1 15,6 15,14 8,19 1,14 1,6"
                fill="#3ad67f"
                stroke="#d9ffea"
                strokeWidth="1.2"
              />
              <polygon points="8,3.5 12,7 12,13 8,16.5 4,13 4,7" fill="#6bf0a6" opacity="0.55" />
            </svg>
            <span className="font-mono-num text-base sm:text-lg font-extrabold text-[#fff9eb]">
              {gold.toLocaleString()}
            </span>
          </div>
          <button
            type="button"
            data-focus-skip="true"
            data-testid="zelda-slate-close-btn"
            aria-label="Close Slate Menu"
            onClick={() => {
              soundFx.playUiCancel();
              closeMenu();
            }}
            className="w-8 h-8 rounded bg-white/10 hover:bg-white/20 text-[#f7eed9] flex items-center justify-center cursor-pointer border border-white/20"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* ======================= MAIN BODY ======================= */}
      <div className="flex-1 min-h-0 px-4 sm:px-8 py-4 overflow-hidden flex flex-col">
        {/* ================= PAGE 1: INVENTORY (EXACT BOTW IMAGE 1 LAYOUT) ================= */}
        {section === 'inventory' && (
          <div className="flex-1 min-h-0 flex flex-col gap-3">
            {/* Sub-Tab Category Icon Bar */}
            <div className="shrink-0 flex flex-col items-center">
              <div className="flex items-center gap-3 mb-1.5">
                <span className="font-display italic font-bold text-sm text-[#fff9eb] tracking-wide">
                  {ZELDA_INVENTORY_SUBTABS.find((t) => t.id === invSubTab)?.label}
                </span>
                {invSubTab === 'materials' && (
                  <span
                    data-testid="zelda-sort-badge"
                    className="text-xs font-mono-num text-[#9ec7d8]"
                  >
                    · Sort: <strong className="text-[#f4c96b] capitalize">{sortMode}</strong>
                  </span>
                )}
                {invSubTab === 'crew' && (
                  <button
                    type="button"
                    data-focus-skip="true"
                    onClick={() => setShowAutonomyDrawer((v) => !v)}
                    className="text-xs font-semibold text-[#64e8dc] hover:text-[#a8fff5] underline cursor-pointer"
                  >
                    {showAutonomyDrawer ? 'Back to Crew Grid' : 'Crew Autonomy & Orders'}
                  </button>
                )}
              </div>

              <div className="flex items-center gap-3 sm:gap-5 border-b border-white/20 pb-2 px-4">
                <button
                  type="button"
                  data-focus-skip="true"
                  aria-label="Previous Category"
                  onClick={() => {
                    soundFx.playUiFocus();
                    handleCycleSubTab(-1);
                  }}
                  className="cursor-pointer opacity-80 hover:opacity-100"
                >
                  <ControllerKeyGlyph label={isGamepad ? 'L2' : '1'} isGamepad={isGamepad} />
                </button>

                {ZELDA_INVENTORY_SUBTABS.map((sub) => {
                  const active = invSubTab === sub.id;
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      data-focus-skip="true"
                      data-testid={`zelda-inv-subtab-${sub.id}`}
                      aria-label={sub.label}
                      title={sub.label}
                      onClick={() => {
                        soundFx.playUiFocus();
                        setPopoverOpen(false);
                        setShowAutonomyDrawer(false);
                        setSelectedIndex(0);
                        setInvSubTab(sub.id);
                      }}
                      className={`relative px-2 py-1 flex flex-col items-center cursor-pointer transition-colors ${
                        active ? 'text-[#fff9eb]' : 'text-white/35 hover:text-white/75'
                      }`}
                    >
                      {invSubTabIcons[sub.id]}
                      {active && (
                        <span
                          aria-hidden="true"
                          className="absolute -bottom-2.5 left-1/2 -translate-x-1/2 w-6 h-[2px] bg-[#fff9eb] shadow-[0_0_8px_#fff9eb]"
                        />
                      )}
                    </button>
                  );
                })}

                <button
                  type="button"
                  data-focus-skip="true"
                  aria-label="Next Category"
                  onClick={() => {
                    soundFx.playUiFocus();
                    handleCycleSubTab(1);
                  }}
                  className="cursor-pointer opacity-80 hover:opacity-100"
                >
                  <ControllerKeyGlyph label={isGamepad ? 'R2' : '2'} isGamepad={isGamepad} />
                </button>
              </div>
            </div>

            {/* Sub-tab Content */}
            {invSubTab === 'ship' ? (
              <div className="flex-1 min-h-0 overflow-y-auto nautical-scroll pr-1 space-y-5">
                <HarbourmasterShipyardPanel />
                <div className="border-t border-white/15 pt-4">
                  <h3 className="font-display font-bold text-base text-[#f4c96b] flex items-center gap-2 mb-2">
                    <Wrench className="w-4 h-4" /> Physics Structure Builder
                  </h3>
                  <ManagementDrawers embeddedPanel="build" />
                </div>
              </div>
            ) : showAutonomyDrawer && invSubTab === 'crew' ? (
              <div className="flex-1 min-h-0 overflow-y-auto nautical-scroll pr-1">
                <CrewAutonomySection />
              </div>
            ) : (
              /* TWO-COLUMN BOTW IMAGE 1 SPLIT: 5-Column Dark Square Grid (Left) + Character Showcase & Description Box (Right) */
              <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[1.25fr_0.95fr] gap-6 pt-1">
                {/* LEFT: 5-Column BOTW Square Tile Grid */}
                <div className="relative min-h-0 flex flex-col">
                  <div
                    data-testid="zelda-inventory-grid"
                    className="grid grid-cols-5 gap-2.5 overflow-y-auto nautical-scroll p-1 pr-2 content-start"
                  >
                    {/* WEAPONS TILES */}
                    {invSubTab === 'weapons' &&
                      db.weapons.map((w, idx) => {
                        const selected = idx === safeSelectedIdx;
                        const isEq = w.id === activeFighter.weaponId;
                        return (
                          <button
                            key={w.id}
                            type="button"
                            data-testid={`zelda-grid-tile-${idx}`}
                            aria-label={`${w.name}${isEq ? ' (Equipped)' : ''}`}
                            onMouseEnter={() => {
                              if (!popoverOpen) setSelectedIndex(idx);
                            }}
                            onClick={() => {
                              soundFx.playUiConfirm();
                              setSelectedIndex(idx);
                              setPopoverIdx(0);
                              setPopoverOpen(true);
                            }}
                            className={`relative aspect-square rounded-[4px] flex flex-col items-center justify-center p-2 cursor-pointer transition-all ${
                              selected
                                ? 'bg-[#152638] border-2 border-[#fff9eb] shadow-[0_0_16px_rgba(255,249,235,0.42)]'
                                : 'bg-[#0a131d]/92 border border-white/22 hover:border-white/45'
                            }`}
                          >
                            <Swords
                              className={`w-7 h-7 ${
                                w.fusedStatus ? 'text-[#ff9c6e]' : isEq ? 'text-[#f4c96b]' : 'text-[#d8e6f2]'
                              }`}
                            />
                            <span className="text-[11px] font-semibold text-[#eef4fa] truncate max-w-full mt-1">
                              {shortTileLabel(w.name)}
                            </span>
                            <span className="absolute bottom-1 left-1.5 font-mono-num text-[11px] font-bold text-[#fff9eb] leading-none">
                              {w.damageDice}
                            </span>
                            {isEq && (
                              <span className="absolute top-1 right-1 px-1 py-0.5 rounded-xs bg-[#2aa89c] text-[#05141a] font-mono-num text-[9px] font-extrabold leading-none">
                                EQP
                              </span>
                            )}
                            {w.fusedStatus && !isEq && (
                              <Sparkles className="absolute top-1 right-1 w-3.5 h-3.5 text-[#ff9c6e]" />
                            )}
                          </button>
                        );
                      })}

                    {/* CREW TILES */}
                    {invSubTab === 'crew' &&
                      db.crew.map((m, idx) => {
                        const selected = idx === safeSelectedIdx;
                        const isAct = m.id === activeFighter.id;
                        return (
                          <button
                            key={m.id}
                            type="button"
                            data-testid={`zelda-grid-tile-${idx}`}
                            aria-label={`${m.name} (${m.role})`}
                            onMouseEnter={() => {
                              if (!popoverOpen) setSelectedIndex(idx);
                            }}
                            onClick={() => {
                              soundFx.playUiConfirm();
                              setSelectedIndex(idx);
                              setPopoverIdx(0);
                              setPopoverOpen(true);
                            }}
                            className={`relative aspect-square rounded-[4px] flex flex-col items-center justify-center p-2 cursor-pointer transition-all ${
                              selected
                                ? 'bg-[#152638] border-2 border-[#fff9eb] shadow-[0_0_16px_rgba(255,249,235,0.42)]'
                                : 'bg-[#0a131d]/92 border border-white/22 hover:border-white/45'
                            } ${!m.recruited ? 'opacity-65' : ''}`}
                          >
                            <span
                              className="w-8 h-8 rounded-full border-2 flex items-center justify-center font-display font-extrabold text-sm text-[#fff9eb]"
                              style={{
                                backgroundColor: m.appearance.coatColor,
                                borderColor: m.appearance.accentColor,
                              }}
                            >
                              {m.name.slice(0, 1)}
                            </span>
                            <span className="text-[11px] font-semibold text-[#eef4fa] truncate max-w-full mt-1">
                              {m.name.split(' ')[0]}
                            </span>
                            <span className="absolute bottom-1 left-1.5 font-mono-num text-[10px] font-bold text-[#c7d6e3] leading-none">
                              Lv{m.level}
                            </span>
                            {isAct ? (
                              <span className="absolute top-1 right-1 px-1 py-0.5 rounded-xs bg-[#f4c96b] text-[#091522] font-mono-num text-[9px] font-extrabold leading-none">
                                ACT
                              </span>
                            ) : !m.recruited ? (
                              <Lock className="absolute top-1 right-1 w-3.5 h-3.5 text-[#9eb4c7]" />
                            ) : null}
                          </button>
                        );
                      })}

                    {/* MATERIALS TILES (EXACT BOTW IMAGE 1) */}
                    {invSubTab === 'materials' &&
                      materialRows.map((row, idx) => {
                        const selected = idx === safeSelectedIdx;
                        return (
                          <button
                            key={row.item.id}
                            type="button"
                            data-testid={`zelda-grid-tile-${idx}`}
                            aria-label={`${row.item.name} quantity ${row.qty}`}
                            onMouseEnter={() => {
                              if (!popoverOpen) setSelectedIndex(idx);
                            }}
                            onClick={() => {
                              soundFx.playUiConfirm();
                              setSelectedIndex(idx);
                              setPopoverIdx(0);
                              setPopoverOpen(true);
                            }}
                            className={`relative aspect-square rounded-[4px] flex flex-col items-center justify-center p-2 cursor-pointer transition-all ${
                              selected
                                ? 'bg-[#152638] border-2 border-[#fff9eb] shadow-[0_0_16px_rgba(255,249,235,0.42)]'
                                : 'bg-[#0a131d]/92 border border-white/22 hover:border-white/45'
                            } ${row.qty === 0 ? 'opacity-45' : ''}`}
                          >
                            <ItemCategoryIcon category={row.item.category} className="w-7 h-7" />
                            <span className="text-[11px] font-semibold text-[#e6eef5] truncate max-w-full mt-1">
                              {shortTileLabel(row.item.name)}
                            </span>
                            <span className="absolute bottom-1 left-1.5 font-mono-num text-xs font-extrabold text-[#fff9eb] leading-none">
                              x{row.qty}
                            </span>
                          </button>
                        );
                      })}

                    {/* MEALS TILES */}
                    {invSubTab === 'meals' &&
                      foodItems.map((food, idx) => {
                        const selected = idx === safeSelectedIdx;
                        const qty = inventory[food.id] ?? 0;
                        return (
                          <button
                            key={food.id}
                            type="button"
                            data-testid={`zelda-grid-tile-${idx}`}
                            aria-label={`${food.name} quantity ${qty}`}
                            onMouseEnter={() => {
                              if (!popoverOpen) setSelectedIndex(idx);
                            }}
                            onClick={() => {
                              soundFx.playUiConfirm();
                              setSelectedIndex(idx);
                              setPopoverIdx(0);
                              setPopoverOpen(true);
                            }}
                            className={`relative aspect-square rounded-[4px] flex flex-col items-center justify-center p-2 cursor-pointer transition-all ${
                              selected
                                ? 'bg-[#152638] border-2 border-[#fff9eb] shadow-[0_0_16px_rgba(255,249,235,0.42)]'
                                : 'bg-[#0a131d]/92 border border-white/22 hover:border-white/45'
                            }`}
                          >
                            <UtensilsCrossed
                              className={`w-7 h-7 ${qty > 0 ? 'text-[#f6c453]' : 'text-[#738a9e]'}`}
                            />
                            <span className="text-[11px] font-semibold text-[#eef4fa] truncate max-w-full mt-1">
                              {shortTileLabel(food.name)}
                            </span>
                            <span className="absolute bottom-1 left-1.5 font-mono-num text-xs font-extrabold text-[#fff9eb] leading-none">
                              x{qty}
                            </span>
                            <span className="absolute top-1 right-1 font-mono-num text-[10px] font-bold text-[#ff8a80] flex items-center gap-0.5 leading-none">
                              <Heart className="w-2.5 h-2.5 fill-current" />
                              {food.healHp ?? 25}
                            </span>
                          </button>
                        );
                      })}

                    {/* Fill subtle empty BOTW grid slots so the 5-col grid always looks crisp */}
                    {gridCount < 15 &&
                      Array.from({ length: Math.max(0, 15 - gridCount) }).map((_, emptyIdx) => (
                        <div
                          key={`empty-slot-${emptyIdx}`}
                          aria-hidden="true"
                          className="aspect-square rounded-[4px] bg-[#081018]/50 border border-white/6"
                        />
                      ))}
                  </div>

                  {/* BOTW CONTEXTUAL ACTION POPOVER (D-Pad Up/Down + Cross / Enter) */}
                  {popoverOpen && popoverActions.length > 0 && (
                    <div
                      data-testid="zelda-action-popover"
                      className="absolute inset-0 z-20 bg-[#050c14]/60 flex items-center justify-center p-4"
                    >
                      <div className="w-64 rounded-md bg-[#091522] border-2 border-[#fff9eb]/80 shadow-[0_14px_36px_rgba(0,0,0,0.88)] p-2 space-y-1.5">
                        <div className="px-2 py-1 text-xs font-display font-bold text-[#f4c96b] border-b border-white/15 truncate">
                          {inspector?.title}
                        </div>
                        {popoverActions.map((act, idx) => {
                          const focused = idx === popoverIdx;
                          return (
                            <button
                              key={act.id}
                              type="button"
                              disabled={act.disabled}
                              data-testid={`zelda-popover-action-${act.id}`}
                              onMouseEnter={() => setPopoverIdx(idx)}
                              onClick={() => {
                                if (!act.disabled) {
                                  soundFx.playUiConfirm();
                                  act.onExecute();
                                }
                              }}
                              className={`w-full text-left px-3 py-2 rounded text-xs font-bold transition-colors flex items-center justify-between cursor-pointer disabled:opacity-40 ${
                                focused
                                  ? 'bg-[#fff9eb] text-[#091522]'
                                  : 'bg-[#122437] text-[#f5ebd6] hover:bg-[#1a344c]'
                              }`}
                            >
                              <span>{act.label}</span>
                              {focused && (
                                <span className="font-mono-num text-[11px]">
                                  {isGamepad ? '✕' : '↵'}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {/* RIGHT COLUMN: Character Status Showcase (Top) + BOTW Hairline Description Box (Bottom) */}
                <div className="flex flex-col justify-between gap-4 min-h-0">
                  {/* Upper Showcase: Stamina Wheel + Season Dial + Active Crew Card */}
                  <div className="flex items-center gap-4 px-2 pt-2">
                    {/* Vertical BOTW Status Gauges (exact Image 1 green ring + climate dial!) */}
                    <div className="flex flex-col items-center gap-3 shrink-0">
                      <ZeldaStaminaWheel
                        stamina={hudStamina}
                        maxStamina={hudMaxStamina}
                        size={42}
                        visible
                      />
                      <div
                        title={`Season: ${seasonPalette.label}`}
                        className="w-10 h-10 rounded-full bg-[#09131d]/90 border border-white/25 flex items-center justify-center"
                      >
                        <svg viewBox="0 0 32 32" className="w-8 h-8">
                          <path
                            d="M6 21 A10 10 0 0 1 14 7"
                            fill="none"
                            stroke="#60a5fa"
                            strokeWidth="2.8"
                            strokeLinecap="round"
                          />
                          <path
                            d="M14 7 A10 10 0 0 1 26 21"
                            fill="none"
                            stroke="#f59e0b"
                            strokeWidth="2.8"
                            strokeLinecap="round"
                          />
                          <g transform={`rotate(${seasonNeedle} 16 17)`}>
                            <line
                              x1="16"
                              y1="17"
                              x2="16"
                              y2="7.5"
                              stroke="#fff9eb"
                              strokeWidth="2.2"
                              strokeLinecap="round"
                            />
                          </g>
                          <circle cx="16" cy="17" r="2.2" fill={seasonPalette.accent} />
                        </svg>
                      </div>
                    </div>

                    {/* Active Captain / Crew Showcase Card */}
                    <div className="flex-1 min-w-0 bg-[#08121d]/80 border border-white/15 rounded-md p-3.5 space-y-2.5">
                      <div className="flex items-center gap-3">
                        <div
                          className="w-12 h-12 rounded-full border-2 flex items-center justify-center font-display font-extrabold text-xl text-[#fff9eb] shrink-0 shadow"
                          style={{
                            backgroundColor: activeFighter.appearance.coatColor,
                            borderColor: activeFighter.appearance.accentColor,
                          }}
                        >
                          {activeFighter.name.slice(0, 1)}
                        </div>
                        <div className="min-w-0">
                          <div className="font-display font-bold text-base text-[#fff9eb] truncate">
                            {activeFighter.name}
                          </div>
                          <div className="text-xs text-[#9ec7d8] truncate">
                            {activeFighter.epithet} · Lv.{activeFighter.level} {activeFighter.role}
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-4 gap-1.5 font-mono-num text-center text-xs">
                        <div className="bg-[#0d1c2b] rounded py-1">
                          <div className="text-[10px] text-[#8ea6bc]">STR</div>
                          <div className="font-bold text-[#fff9eb]">{activeFighter.stats.strength}</div>
                        </div>
                        <div className="bg-[#0d1c2b] rounded py-1">
                          <div className="text-[10px] text-[#8ea6bc]">SPD</div>
                          <div className="font-bold text-[#fff9eb]">{activeFighter.stats.speed}</div>
                        </div>
                        <div className="bg-[#0d1c2b] rounded py-1">
                          <div className="text-[10px] text-[#8ea6bc]">DEF</div>
                          <div className="font-bold text-[#fff9eb]">{activeFighter.stats.defense}</div>
                        </div>
                        <div className="bg-[#0d1c2b] rounded py-1">
                          <div className="text-[10px] text-[#8ea6bc]">PWR</div>
                          <div className="font-bold text-[#f4c96b]">{activeFighter.stats.powerMastery}</div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between text-xs border-t border-white/10 pt-2">
                        <span className="text-[#9ec7d8]">Weapon</span>
                        <span className="font-semibold text-[#f4c96b] truncate">
                          {equippedWeapon?.name ?? 'Cutlass'} ({equippedWeapon?.damageDice ?? '1d8'})
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Lower BOTW Hairline-Bordered Description Box (Image 1 signature element!) */}
                  {inspector && (
                    <div
                      data-testid="zelda-inspector-box"
                      className="bg-[#050c14]/90 border border-white/30 rounded-xs p-4 space-y-2.5"
                    >
                      <div>
                        <h3 className="font-display italic font-bold text-xl text-[#fff9eb] leading-tight">
                          {inspector.title}
                        </h3>
                        <div className="text-xs font-mono-num text-[#9ec7d8] mt-0.5">
                          {inspector.subtitle}
                        </div>
                      </div>
                      <div className="h-[1px] bg-white/22" />
                      <div
                        className={`text-xs font-mono-num font-bold ${
                          inspector.deltaPositive
                            ? 'text-[#64e8dc]'
                            : inspector.deltaNegative
                              ? 'text-[#ff8a80]'
                              : 'text-[#f4c96b]'
                        }`}
                      >
                        {inspector.deltaText}
                      </div>
                      <p className="text-sm text-[#dce8f2] leading-relaxed">{inspector.body}</p>
                      {inspector.extra && (
                        <div className="text-xs font-mono-num text-[#b4cadb] pt-1 border-t border-white/10">
                          {inspector.extra}
                        </div>
                      )}
                      <div className="text-xs text-[#9ec7d8] pt-1 flex items-center justify-between">
                        <span>{inspector.quickHint}</span>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ================= PAGE 2: ADVENTURE LOG ================= */}
        {section === 'adventure' && (
          <div className="flex-1 min-h-0 flex flex-col gap-3">
            <div className="shrink-0 flex items-center justify-center gap-2 border-b border-white/15 pb-2.5 overflow-x-auto">
              <ControllerKeyGlyph label={isGamepad ? 'L2' : '1'} isGamepad={isGamepad} />
              {ZELDA_ADVENTURE_SUBTABS.map((sub) => {
                const active = advSubTab === sub.id;
                return (
                  <button
                    key={sub.id}
                    type="button"
                    data-focus-skip="true"
                    data-testid={`zelda-adv-subtab-${sub.id}`}
                    onClick={() => {
                      soundFx.playUiFocus();
                      setAdvSubTab(sub.id);
                    }}
                    className={`px-3 py-1.5 rounded text-xs font-bold tracking-wide cursor-pointer border transition-colors ${
                      active
                        ? 'bg-[#fff9eb] text-[#091522] border-[#fff9eb]'
                        : 'bg-[#0d1c2b] text-[#c7d6e3] border-white/15 hover:border-white/40'
                    }`}
                  >
                    {sub.label}
                  </button>
                );
              })}
              <ControllerKeyGlyph label={isGamepad ? 'R2' : '2'} isGamepad={isGamepad} />
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto nautical-scroll pr-1">
              {advSubTab === 'campaign' && <CampaignDrawer embeddedTab="arcs" />}
              {advSubTab === 'quests' && <ManagementDrawers embeddedPanel="quests" />}
              {advSubTab === 'bonds' && <CampaignDrawer embeddedTab="bonds" />}
              {advSubTab === 'world' && <CampaignDrawer embeddedTab="world" />}
              {advSubTab === 'poneglyphs' && <CampaignDrawer embeddedTab="poneglyphs" />}
              {advSubTab === 'logbook' && <ManagementDrawers embeddedPanel="log" />}
            </div>
          </div>
        )}

        {/* ================= PAGE 3: WORLD MAP ================= */}
        {section === 'map' && (
          <div className="flex-1 min-h-0 flex flex-col gap-3">
            <div className="shrink-0 flex items-center justify-center gap-2 border-b border-white/15 pb-2.5">
              <ControllerKeyGlyph label={isGamepad ? 'L2' : '1'} isGamepad={isGamepad} />
              {ZELDA_MAP_SUBTABS.map((sub) => {
                const active = mapSubTab === sub.id;
                return (
                  <button
                    key={sub.id}
                    type="button"
                    data-focus-skip="true"
                    data-testid={`zelda-map-subtab-${sub.id}`}
                    onClick={() => {
                      soundFx.playUiFocus();
                      setMapSubTab(sub.id);
                    }}
                    className={`px-3.5 py-1.5 rounded text-xs font-bold tracking-wide cursor-pointer border transition-colors ${
                      active
                        ? 'bg-[#fff9eb] text-[#091522] border-[#fff9eb]'
                        : 'bg-[#0d1c2b] text-[#c7d6e3] border-white/15 hover:border-white/40'
                    }`}
                  >
                    {sub.label}
                  </button>
                );
              })}
              <ControllerKeyGlyph label={isGamepad ? 'R2' : '2'} isGamepad={isGamepad} />
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto nautical-scroll pr-1">
              {mapSubTab === 'chart' ? (
                <ManagementDrawers embeddedPanel="map" />
              ) : (
                <ManagementDrawers embeddedPanel="islands" />
              )}
            </div>
          </div>
        )}

        {/* ================= PAGE 4: SYSTEM (OPTIONS / SAVE / DEBUG & LAB) ================= */}
        {section === 'system' && (
          <div className="flex-1 min-h-0 flex flex-col gap-3">
            <div className="shrink-0 flex items-center justify-center gap-2 border-b border-white/15 pb-2.5">
              <ControllerKeyGlyph label={isGamepad ? 'L2' : '1'} isGamepad={isGamepad} />
              {ZELDA_SYSTEM_SUBTABS.map((sub) => {
                const active = sysSubTab === sub.id;
                return (
                  <button
                    key={sub.id}
                    type="button"
                    data-focus-skip="true"
                    data-testid={`zelda-sys-subtab-${sub.id}`}
                    onClick={() => {
                      soundFx.playUiFocus();
                      setSysSubTab(sub.id);
                    }}
                    className={`px-3.5 py-1.5 rounded text-xs font-bold tracking-wide cursor-pointer border transition-colors ${
                      active
                        ? 'bg-[#fff9eb] text-[#091522] border-[#fff9eb]'
                        : 'bg-[#0d1c2b] text-[#c7d6e3] border-white/15 hover:border-white/40'
                    }`}
                  >
                    {sub.label}
                  </button>
                );
              })}
              <ControllerKeyGlyph label={isGamepad ? 'R2' : '2'} isGamepad={isGamepad} />
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto nautical-scroll pr-1">
              {sysSubTab === 'options' && (
                <div className="max-w-4xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-5 pt-1">
                  {/* Left Column: Core BOTW System Menu Actions */}
                  <div className="space-y-2.5">
                    <button
                      type="button"
                      data-autofocus="true"
                      data-testid="zelda-resume-btn"
                      onClick={() => {
                        soundFx.playUiConfirm();
                        closeMenu();
                      }}
                      className="w-full py-3 px-4 rounded bg-[#c84236] hover:bg-[#dc4e41] text-[#fff9eb] border border-[#f2cf72] font-display font-bold text-sm uppercase tracking-wider flex items-center justify-between cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2">
                        <Play className="w-4 h-4" /> Resume Voyage
                      </span>
                      <span className="text-xs font-mono-num opacity-85">
                        {isGamepad ? 'OPT' : 'ESC'}
                      </span>
                    </button>

                    <button
                      type="button"
                      data-testid="zelda-save-btn"
                      onClick={() => {
                        soundFx.playUiConfirm();
                        saveGame();
                      }}
                      className="w-full py-2.5 px-4 rounded bg-[#12263a] hover:bg-[#1c3854] text-[#fff9eb] border border-white/20 font-semibold text-xs uppercase tracking-wider flex items-center gap-2 cursor-pointer"
                    >
                      <Save className="w-4 h-4 text-[#4fd1c5]" /> Save Voyage Now
                    </button>

                    <button
                      type="button"
                      data-testid="pause-controls-btn"
                      onClick={() => {
                        soundFx.playUiConfirm();
                        setControlsOpen(true);
                      }}
                      className="w-full py-2.5 px-4 rounded bg-[#12263a] hover:bg-[#1c3854] text-[#fff9eb] border border-[#4fd1c5]/50 font-semibold text-xs uppercase tracking-wider flex items-center gap-2 cursor-pointer"
                    >
                      <Gamepad2 className="w-4 h-4 text-[#4fd1c5]" /> Controls &amp; PS5 DualSense
                    </button>

                    <button
                      type="button"
                      data-testid="pause-pvp-arena-btn"
                      onClick={() => {
                        soundFx.playUiConfirm();
                        closeMenu();
                        openPvpLobby();
                      }}
                      className="w-full py-2.5 px-4 rounded bg-[#12263a] hover:bg-[#1c3854] text-[#fff9eb] border border-white/20 font-semibold text-xs uppercase tracking-wider flex items-center gap-2 cursor-pointer"
                    >
                      <Swords className="w-4 h-4 text-[#f4c96b]" /> Battle Arena (PvP)
                    </button>

                    <button
                      type="button"
                      data-testid="pause-practice-arena-btn"
                      onClick={() => {
                        soundFx.playUiConfirm();
                        closeMenu();
                        startPracticeArena();
                      }}
                      className="w-full py-2.5 px-4 rounded bg-[#12263a] hover:bg-[#1c3854] text-[#fff9eb] border border-[#e7be5d]/45 font-semibold text-xs uppercase tracking-wider flex items-center gap-2 cursor-pointer"
                    >
                      Practice Arena
                    </button>

                    <button
                      type="button"
                      data-testid="pause-tutorial-btn"
                      onClick={() => {
                        soundFx.playUiConfirm();
                        closeMenu();
                        if (tutorial.active) skipTutorial();
                        else startTutorial();
                      }}
                      className="w-full py-2.5 px-4 rounded bg-[#12263a] hover:bg-[#1c3854] text-[#fff9eb] border border-[#e7be5d]/45 font-semibold text-xs uppercase tracking-wider flex items-center gap-2 cursor-pointer"
                    >
                      {tutorial.active ? (
                        <>
                          <SkipForward className="w-4 h-4 text-[#e7be5d]" /> Skip Tutorial to Windward Cay
                        </>
                      ) : (
                        <>
                          <Compass className="w-4 h-4 text-[#e7be5d]" /> Replay Tutorial Island
                        </>
                      )}
                    </button>

                    {/* Isolated Destructive & Title Zone */}
                    <div className="pt-3 mt-3 border-t border-white/15 grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        data-testid="pause-reset-voyage-btn"
                        onClick={() => {
                          soundFx.playUiFocus();
                          setConfirmResetOpen(true);
                        }}
                        className="py-2.5 px-3 rounded bg-[#34161a] hover:bg-[#491e24] text-[#ffd7d2] border border-[#e05246]/55 font-semibold text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <RotateCcw className="w-4 h-4 text-[#ff8a80]" /> New Voyage
                      </button>
                      <button
                        type="button"
                        data-testid="zelda-title-btn"
                        onClick={() => {
                          soundFx.playUiCancel();
                          quitToTitle();
                        }}
                        className="py-2.5 px-3 rounded bg-[#0d1a28] hover:bg-[#162a3f] text-[#c2d6e6] border border-white/20 font-semibold text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Home className="w-4 h-4" /> Title Screen
                      </button>
                    </div>
                  </div>

                  {/* Right Column: Combat Style + Display & Accessibility */}
                  <div
                    data-testid="pause-accessibility-panel"
                    className="bg-[#08121d]/88 border border-white/20 rounded-md p-4 space-y-3.5"
                  >
                    <div className="flex items-center justify-between text-xs font-bold text-[#f4c96b]">
                      <span className="inline-flex items-center gap-1.5">
                        <Eye className="w-4 h-4 text-[#4fd1c5]" /> Display, Combat &amp; Accessibility
                      </span>
                      <span className="text-[#9ec7d8]">MacBook / PS5</span>
                    </div>

                    {/* Combat Style */}
                    <div>
                      <div className="text-xs text-[#d6e4f0] mb-1">Combat Style</div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            soundFx.playUiConfirm();
                            setCombatMode('open-world');
                          }}
                          className={`py-1.5 rounded text-xs font-bold cursor-pointer border ${
                            combatMode === 'open-world'
                              ? 'bg-[#c84236] text-[#fff6e5] border-[#f4c96b]'
                              : 'bg-[#112336] text-[#c2d6e6] border-white/15'
                          }`}
                        >
                          Open-World
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            soundFx.playUiConfirm();
                            setCombatMode('turn-based');
                          }}
                          className={`py-1.5 rounded text-xs font-bold cursor-pointer border ${
                            combatMode === 'turn-based'
                              ? 'bg-[#1f6a64] text-[#e0fffa] border-[#4fd1c5]'
                              : 'bg-[#112336] text-[#c2d6e6] border-white/15'
                          }`}
                        >
                          Turn-Based
                        </button>
                      </div>
                    </div>

                    {/* HUD Scale */}
                    <div>
                      <div className="flex items-center justify-between text-xs text-[#d6e4f0] mb-1">
                        <span>HUD Scale</span>
                        <span className="font-mono-num text-[#f4c96b]">
                          {Math.round(uiPrefs.uiScale * 100)}%
                        </span>
                      </div>
                      <div className="grid grid-cols-4 gap-1.5">
                        {([0.9, 1, 1.15, 1.25] as UiScaleOption[]).map((scale) => (
                          <button
                            key={scale}
                            type="button"
                            data-testid={`pause-scale-${Math.round(scale * 100)}`}
                            onClick={() => {
                              soundFx.playUiConfirm();
                              updateUiPrefs({ uiScale: scale });
                            }}
                            className={`py-1.5 rounded text-xs font-bold cursor-pointer border font-mono-num ${
                              uiPrefs.uiScale === scale
                                ? 'bg-[#1f6a64] text-[#e6fffa] border-[#4fd1c5]'
                                : 'bg-[#112336] text-[#c2d6e6] border-white/15'
                            }`}
                          >
                            {Math.round(scale * 100)}%
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* HUD Density */}
                    <div>
                      <div className="flex items-center justify-between text-xs text-[#d6e4f0] mb-1">
                        <span>HUD Density</span>
                        <span className="text-[#9ec7d8] capitalize">{uiPrefs.hudDensity}</span>
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(
                          [
                            { id: 'dynamic', label: 'Dynamic' },
                            { id: 'full', label: 'Full' },
                            { id: 'minimal', label: 'Minimal' },
                          ] as Array<{ id: HudDensityMode; label: string }>
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            data-testid={`pause-hud-density-${opt.id}`}
                            onClick={() => {
                              soundFx.playUiConfirm();
                              updateUiPrefs({ hudDensity: opt.id });
                            }}
                            className={`py-1.5 rounded text-xs font-bold cursor-pointer border ${
                              uiPrefs.hudDensity === opt.id
                                ? 'bg-[#1f6a64] text-[#e6fffa] border-[#4fd1c5]'
                                : 'bg-[#112336] text-[#c2d6e6] border-white/15'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* HUD Opacity & Camera Shake */}
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <div className="text-xs text-[#d6e4f0] mb-1">HUD Opacity</div>
                        <div className="grid grid-cols-3 gap-1">
                          {([0.78, 0.9, 1] as HudOpacityOption[]).map((op) => (
                            <button
                              key={op}
                              type="button"
                              data-testid={`pause-opacity-${Math.round(op * 100)}`}
                              onClick={() => {
                                soundFx.playUiConfirm();
                                updateUiPrefs({ hudOpacity: op });
                              }}
                              className={`py-1.5 rounded text-xs font-bold cursor-pointer border font-mono-num ${
                                uiPrefs.hudOpacity === op
                                  ? 'bg-[#1f6a64] text-[#e6fffa] border-[#4fd1c5]'
                                  : 'bg-[#112336] text-[#c2d6e6] border-white/15'
                              }`}
                            >
                              {Math.round(op * 100)}%
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <div className="text-xs text-[#d6e4f0] mb-1">Camera Shake</div>
                        <div className="grid grid-cols-3 gap-1">
                          {(
                            [
                              { v: 0, l: 'Off' },
                              { v: 0.5, l: '50%' },
                              { v: 1, l: 'Full' },
                            ] as Array<{ v: CameraShakeScale; l: string }>
                          ).map((opt) => (
                            <button
                              key={opt.l}
                              type="button"
                              data-testid={`pause-shake-${opt.l.toLowerCase()}`}
                              onClick={() => {
                                soundFx.playUiConfirm();
                                updateUiPrefs({ cameraShakeScale: opt.v });
                              }}
                              className={`py-1.5 rounded text-xs font-bold cursor-pointer border ${
                                uiPrefs.cameraShakeScale === opt.v
                                  ? 'bg-[#1f6a64] text-[#e6fffa] border-[#4fd1c5]'
                                  : 'bg-[#112336] text-[#c2d6e6] border-white/15'
                              }`}
                            >
                              {opt.l}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Motion, Sprint Mode, Hit FX */}
                    <div className="grid grid-cols-3 gap-1.5 pt-2 border-t border-white/10">
                      <button
                        type="button"
                        data-testid="pause-reduced-motion-toggle"
                        onClick={() => {
                          soundFx.playUiConfirm();
                          updateUiPrefs({ reducedMotion: !uiPrefs.reducedMotion });
                        }}
                        className={`py-1.5 px-2 rounded text-xs font-bold cursor-pointer border ${
                          uiPrefs.reducedMotion
                            ? 'bg-[#1f6a64] text-[#e6fffa] border-[#4fd1c5]'
                            : 'bg-[#112336] text-[#c2d6e6] border-white/15'
                        }`}
                      >
                        Motion: {uiPrefs.reducedMotion ? 'Reduced' : 'Normal'}
                      </button>

                      <button
                        type="button"
                        data-testid="pause-sprint-mode-toggle"
                        onClick={() => {
                          soundFx.playUiConfirm();
                          updateUiPrefs({ sprintMode: uiPrefs.sprintMode === 'hold' ? 'toggle' : 'hold' });
                        }}
                        className={`py-1.5 px-2 rounded text-xs font-bold cursor-pointer border ${
                          uiPrefs.sprintMode === 'toggle'
                            ? 'bg-[#1f6a64] text-[#e6fffa] border-[#4fd1c5]'
                            : 'bg-[#112336] text-[#c2d6e6] border-white/15'
                        }`}
                      >
                        Sprint: {uiPrefs.sprintMode === 'toggle' ? 'Toggle' : 'Hold'}
                      </button>

                      <button
                        type="button"
                        data-testid={showDamageVisuals ? 'pause-damage-fx-on' : 'pause-damage-fx-off'}
                        onClick={() => {
                          soundFx.playUiConfirm();
                          setShowDamageVisuals(!showDamageVisuals);
                        }}
                        className={`py-1.5 px-2 rounded text-xs font-bold cursor-pointer border ${
                          showDamageVisuals
                            ? 'bg-[#1f6a64] text-[#e6fffa] border-[#4fd1c5]'
                            : 'bg-[#c84236] text-[#fff6e5] border-[#f4c96b]'
                        }`}
                      >
                        Hit FX: {showDamageVisuals ? 'On' : 'Off'}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {sysSubTab === 'saves' && <ManagementDrawers embeddedPanel="data" />}

              {sysSubTab === 'lab' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between bg-[#08121d]/85 border border-white/20 rounded-md p-3">
                    <div>
                      <div className="font-display font-bold text-sm text-[#fff9eb] flex items-center gap-1.5">
                        <FlaskConical className="w-4 h-4 text-[#4fd1c5]" /> Live Variations Lab Overlay
                      </div>
                      <div className="text-xs text-[#9ec7d8]">
                        Test combat feel presets, soundscapes, boss archetypes, and Saga 2 preview biomes.
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        soundFx.playUiConfirm();
                        toggleVariationsBar();
                        closeMenu();
                      }}
                      className="px-3.5 py-2 rounded text-xs font-bold uppercase tracking-wider bg-[#1d4a66] hover:bg-[#276085] text-[#fff9eb] border border-[#4fd1c5]/50 cursor-pointer"
                    >
                      {variationsBarOpen ? 'Hide Lab Bar' : 'Open Lab Bar'}
                    </button>
                  </div>
                  <ManagementDrawers embeddedPanel="debug" />
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* ======================= BOTTOM CONTROL LEGEND (BOTW IMAGE 1 STYLE) ======================= */}
      <footer className="shrink-0 h-11 px-4 sm:px-8 border-t border-white/15 bg-[#040910]/85 flex items-center justify-between gap-4 text-xs text-[#dce8f2]">
        <div className="flex items-center gap-4 overflow-x-auto">
          {section === 'inventory' && invSubTab === 'materials' && (
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <span>Sort</span>
              <ControllerKeyGlyph label={isGamepad ? '△' : 'R'} isGamepad={isGamepad} />
            </span>
          )}
          {isTileGridActive && (
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <span>Quick Action</span>
              <ControllerKeyGlyph label={isGamepad ? '□' : 'F'} isGamepad={isGamepad} />
            </span>
          )}
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <span>Tabs</span>
            <ControllerKeyGlyph label={isGamepad ? 'L2/R2' : '1/2'} isGamepad={isGamepad} />
          </span>
        </div>

        <div className="flex items-center gap-4 shrink-0">
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <span>Back</span>
            <ControllerKeyGlyph label={isGamepad ? '○' : 'ESC'} isGamepad={isGamepad} />
          </span>
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <span>Select</span>
            <ControllerKeyGlyph label={isGamepad ? '✕' : '↵'} isGamepad={isGamepad} />
          </span>
          <span className="hidden sm:inline-flex items-center gap-1.5 whitespace-nowrap">
            <span>Pages</span>
            <ControllerKeyGlyph label={isGamepad ? 'L1/R1' : 'Q/E'} isGamepad={isGamepad} />
          </span>
        </div>
      </footer>

      {/* Destructive Reset 2-Step Confirmation Modal */}
      {confirmResetOpen && (
        <div
          data-testid="confirm-reset-modal"
          role="dialog"
          aria-modal="true"
          aria-label="Confirm Restart New Voyage"
          className="fixed inset-0 z-50 bg-[#050d16]/88 flex items-center justify-center p-4"
        >
          <div
            ref={confirmRef}
            className="nautical-panel rounded-xl p-5 max-w-sm w-full border-2 border-[#e05246]"
          >
            <div className="flex items-center gap-2 text-[#ff8a80] font-display font-bold text-lg">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <span>Restart New Voyage?</span>
            </div>
            <p className="text-sm text-[#d6e4f0] mt-2 leading-relaxed">
              This will erase your current crew, ship upgrades, gold, and story progress in this slot.
            </p>
            <div className="flex items-center justify-between gap-3 mt-5">
              <button
                type="button"
                data-autofocus="true"
                data-testid="confirm-reset-cancel-btn"
                onClick={() => {
                  soundFx.playUiCancel();
                  setConfirmResetOpen(false);
                }}
                className="flex-1 py-2.5 rounded-md text-xs font-bold uppercase tracking-wider bg-[#152d44] hover:bg-[#1f4060] text-[#f5ebd6] border border-[#d4a24c]/50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                data-testid="confirm-reset-confirm-btn"
                onClick={() => {
                  soundFx.playUiConfirm();
                  setConfirmResetOpen(false);
                  resetNewVoyage();
                }}
                className="flex-1 py-2.5 rounded-md text-xs font-bold uppercase tracking-wider bg-[#c84236] hover:bg-[#dc4e41] text-[#fff6e5] border border-[#ff8a80] cursor-pointer"
              >
                Reset Voyage
              </button>
            </div>
          </div>
        </div>
      )}

      <ControlsRemapperModal open={controlsOpen} onClose={() => setControlsOpen(false)} />
    </div>
  );
}
