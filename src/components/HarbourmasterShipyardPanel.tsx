import React, { useMemo, useState } from 'react';
import {
  Anchor,
  CheckCircle2,
  Coins,
  Compass,
  Flame,
  Lock,
  Shield,
  Ship,
  Skull,
  Wrench,
} from 'lucide-react';
import { computeCrewShipBonuses, useGameStore } from '../game/store';
import {
  HARBOURMASTER_TECH_TREE,
  HarbourmasterCategory,
  SHIPWRECK_DIVE_SITES,
  canPurchaseHarbourmasterUpgrade,
  computeShipyardNavalProfile,
  isHarbourmasterUpgradeInstalled,
} from '../game/harbourmasterTechTree';
import {
  BLACK_FLAG_VESSEL_BLUEPRINTS,
  getHarbourmasterBribeCost,
} from '../game/openSeaNavalEngine';

type ShipyardTab = 'tech-tree' | 'munitions-diving' | 'fleet' | 'services';

const CATEGORY_LABELS: Record<HarbourmasterCategory, string> = {
  'hull-armor': 'Hull Armor',
  weapons: 'Broadsides & Bow',
  auxiliary: 'Mortar, Barrels, Swivel & Ram',
  'storage-exploration': 'Sails, Quarters, Storage & Bell',
};

export function HarbourmasterShipyardPanel() {
  const [tab, setTab] = useState<ShipyardTab>('tech-tree');
  const [catFilter, setCatFilter] = useState<HarbourmasterCategory>('hull-armor');

  const db = useGameStore((s) => s.db);
  const gold = useGameStore((s) => s.gold);
  const inventory = useGameStore((s) => s.inventory);
  const ship = useGameStore((s) => s.ship);
  const openSea = useGameStore((s) => s.openSeaNaval);

  const purchaseHarbourmasterUpgrade = useGameStore((s) => s.purchaseHarbourmasterUpgrade);
  const repairShipHull = useGameStore((s) => s.repairShipHull);
  const restockNavalMunitions = useGameStore((s) => s.restockNavalMunitions);
  const bribeHarbourmasterToClearWanted = useGameStore((s) => s.bribeHarbourmasterToClearWanted);
  const dispatchFleetShip = useGameStore((s) => s.dispatchFleetShip);
  const claimFleetDispatch = useGameStore((s) => s.claimFleetDispatch);

  const bonuses = useMemo(() => computeCrewShipBonuses(db), [db]);
  const profile = useMemo(
    () =>
      computeShipyardNavalProfile({
        installedUpgrades: ship.upgradesInstalled,
        crewBonuses: bonuses,
      }),
    [ship.upgradesInstalled, bonuses],
  );

  const bribeCost = getHarbourmasterBribeCost(openSea.wanted.tier);
  const filteredNodes = HARBOURMASTER_TECH_TREE.filter((n) => n.category === catFilter);

  return (
    <div data-testid="harbourmaster-shipyard-panel" className="nautical-card rounded-lg p-3.5 space-y-3">
      {/* Header Summary */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#d4a24c]/25 pb-2.5">
        <div>
          <h3 className="font-display font-bold text-sm text-[#f4c96b] flex items-center gap-1.5">
            <Anchor className="w-4 h-4" /> Harbourmaster Shipyard · {ship.name}
          </h3>
          <div className="text-[11px] font-mono-num text-[#9ec7d8] mt-0.5">
            PWR {profile.powerRating} · Hull {ship.hull}/{profile.maxHull} ({profile.hullNodes} Nodes) · Broadside{' '}
            {profile.broadsideDamage} · Heavy {profile.heavyShotDamage} · Mortar {profile.mortarDamage} · Reales{' '}
            <span className="text-[#f4c96b] font-bold">{gold}G</span>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          {(
            [
              { id: 'tech-tree', label: 'Tech Tree' },
              { id: 'munitions-diving', label: 'Ammo & Diving' },
              { id: 'fleet', label: `Fleet (${openSea.fleet.length})` },
              { id: 'services', label: `Services (Heat T${openSea.wanted.tier})` },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              data-testid={`shipyard-tab-${t.id}`}
              onClick={() => setTab(t.id)}
              className={`px-2.5 py-1 rounded text-[11px] font-bold cursor-pointer border ${
                tab === t.id
                  ? 'bg-[#d4a24c] text-[#0c1a27] border-[#fff1c2]'
                  : 'bg-[#102233] hover:bg-[#19334b] text-[#c7d8e6] border-[#d4a24c]/25'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* TAB 1: TIERED HARBOURMASTER TECH TREE */}
      {tab === 'tech-tree' && (
        <div className="space-y-2.5">
          <div className="flex flex-wrap gap-1.5">
            {(Object.keys(CATEGORY_LABELS) as HarbourmasterCategory[]).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCatFilter(cat)}
                className={`px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer border ${
                  catFilter === cat
                    ? 'bg-[#1b4661] text-[#f4c96b] border-[#4fd1c5]/60'
                    : 'bg-[#0e1e2e] text-[#9eb4c7] border-[#d4a24c]/20 hover:text-[#f7eed9]'
                }`}
              >
                {CATEGORY_LABELS[cat]}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {filteredNodes.map((node) => {
              const installed = isHarbourmasterUpgradeInstalled(ship.upgradesInstalled, node);
              const check = canPurchaseHarbourmasterUpgrade({
                upgradeId: node.id,
                installedIds: ship.upgradesInstalled,
                gold,
                inventory,
              });
              const hasPlan =
                !node.requiresPlanItemId || (inventory[node.requiresPlanItemId] ?? 0) >= 1;

              return (
                <div
                  key={node.id}
                  data-testid={`shipyard-upgrade-${node.id}`}
                  className={`rounded-md p-2.5 border flex flex-col justify-between gap-2 ${
                    installed
                      ? 'bg-[#122a2a] border-[#4fd1c5]/45'
                      : 'bg-[#0f1f30] border-[#d4a24c]/25'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-semibold text-xs text-[#f7eed9]">{node.name}</span>
                      <span className="font-mono-num text-[10px] text-[#4fd1c5]">Tier {node.tier}</span>
                    </div>
                    <p className="text-[11px] text-[#b4c8d8] leading-snug">{node.description}</p>
                    <div className="text-[10.5px] font-mono-num text-[#f4c96b]">
                      {node.goldCost}G ·{' '}
                      {node.materialCost
                        .map((m) => `${m.qty}x ${m.itemId} (${inventory[m.itemId] ?? 0})`)
                        .join(' · ')}
                    </div>
                    {node.requiresPlanItemId && (
                      <div
                        className={`text-[10px] font-mono-num flex items-center gap-1 ${
                          hasPlan ? 'text-[#4fd1c5]' : 'text-[#ff8a80]'
                        }`}
                      >
                        {hasPlan ? <CheckCircle2 className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                        <span>
                          {hasPlan
                            ? 'Shipwreck Ultimate Plan Acquired'
                            : 'Requires Diving Bell Shipwreck Plan'}
                        </span>
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={installed || !check.ok}
                    onClick={() => purchaseHarbourmasterUpgrade(node.id)}
                    title={check.reason}
                    className={`w-full py-1.5 rounded text-xs font-bold cursor-pointer ${
                      installed
                        ? 'bg-[#1c3d35] text-[#8ef2df] cursor-default'
                        : check.ok
                          ? 'bg-[#d4a24c] hover:bg-[#e5b660] text-[#0c1a27]'
                          : 'bg-[#1a2938] text-[#8ca3b8] cursor-not-allowed'
                    }`}
                  >
                    {installed ? 'Installed' : check.ok ? 'Install Refit' : check.reason}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: MUNITIONS STORAGE & DIVING BELL SHIPWRECK PLANS */}
      {tab === 'munitions-diving' && (
        <div className="space-y-3">
          <div className="bg-[#0e1d2c] border border-[#d4a24c]/25 rounded-md p-3 flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-mono-num space-y-0.5">
              <div className="text-[#f7eed9] font-bold flex items-center gap-1.5">
                <Flame className="w-3.5 h-3.5 text-[#ff8c38]" /> Ship Powder Magazine
              </div>
              <div className="text-[#9ec7d8]">
                Heavy Shot {openSea.heavyAmmo}/{profile.maxHeavyAmmo} · Mortar Shells{' '}
                {openSea.mortarAmmo}/{profile.maxMortarAmmo} · Fire Barrels {openSea.barrelAmmo}/
                {profile.maxBarrelAmmo}
              </div>
            </div>
            <button
              type="button"
              data-testid="restock-munitions-btn"
              onClick={() => restockNavalMunitions()}
              className="px-3 py-1.5 rounded text-xs font-bold bg-[#1d4e66] hover:bg-[#266584] text-[#fff6e5] border border-[#4fd1c5]/45 cursor-pointer"
            >
              Restock All Munitions
            </button>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-display font-bold text-[#f4c96b] flex items-center gap-1.5">
                <Compass className="w-4 h-4" /> Shipwreck Dive Sites ({openSea.divedShipwreckIds.length}/
                {SHIPWRECK_DIVE_SITES.length} Salvaged)
              </span>
              <span className="font-mono-num text-[11px] text-[#4fd1c5]">
                {profile.hasDivingBell ? 'Brass Diving Bell Installed' : 'Install Diving Bell in Tech Tree'}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {SHIPWRECK_DIVE_SITES.map((site) => {
                const salvaged = openSea.divedShipwreckIds.includes(site.id);
                return (
                  <div
                    key={site.id}
                    className={`p-2.5 rounded border text-xs ${
                      salvaged
                        ? 'bg-[#122b29] border-[#4fd1c5]/40'
                        : 'bg-[#0f1f30] border-[#d4a24c]/25'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-semibold text-[#f7eed9]">{site.name}</span>
                      <span className="font-mono-num text-[10px] text-[#f4c96b]">
                        {salvaged ? 'SALVAGED' : `${site.depthMeters}m`}
                      </span>
                    </div>
                    <div className="text-[10.5px] text-[#9ec7d8] mt-0.5">
                      {site.regionLabel} · Holds: <span className="text-[#f7eed9]">{site.planName}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: CAPTURED NAVAL FLEET & TRADE DISPATCHES */}
      {tab === 'fleet' && (
        <div className="space-y-2.5">
          {openSea.fleet.length === 0 ? (
            <div className="bg-[#0e1d2c] border border-[#d4a24c]/25 rounded-md p-4 text-center text-xs text-[#9ec7d8]">
              No ships in your Naval Fleet yet. Disable an enemy ship to 1% Red HP, board it, and choose{' '}
              <span className="text-[#f4c96b] font-bold">Send to Fleet</span> to launch passive Suncrest trade runs!
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {openSea.fleet.map((rec) => (
                <div
                  key={rec.id}
                  data-testid={`fleet-ship-${rec.id}`}
                  className="bg-[#0f1f30] border border-[#d4a24c]/30 rounded-md p-2.5 flex flex-col justify-between gap-2"
                >
                  <div>
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-semibold text-xs text-[#f7eed9] flex items-center gap-1.5">
                        <Ship className="w-3.5 h-3.5 text-[#f4c96b]" /> {rec.name}
                      </span>
                      <span className="font-mono-num text-[10px] text-[#4fd1c5] uppercase">
                        {BLACK_FLAG_VESSEL_BLUEPRINTS[rec.shipClass].label}
                      </span>
                    </div>
                    <div className="text-[11px] font-mono-num text-[#9ec7d8] mt-1">
                      Trade Yield: +{rec.dispatchRewardGold}G &amp;{' '}
                      {rec.dispatchCargo.map((c) => `${c.qty}x ${c.itemId}`).join(', ')}
                    </div>
                  </div>
                  {rec.dispatchStatus === 'idle' && (
                    <button
                      type="button"
                      onClick={() => dispatchFleetShip(rec.id)}
                      className="w-full py-1.5 rounded text-xs font-bold bg-[#1c4a66] hover:bg-[#256084] text-[#fff6e5] cursor-pointer"
                    >
                      Dispatch Trade Run (30s)
                    </button>
                  )}
                  {rec.dispatchStatus === 'voyage' && (
                    <div className="text-center py-1.5 rounded text-xs font-mono-num bg-[#132638] text-[#9ec7d8]">
                      At Sea · Returning in {Math.ceil(rec.dispatchSecondsLeft)}s
                    </div>
                  )}
                  {rec.dispatchStatus === 'ready' && (
                    <button
                      type="button"
                      onClick={() => claimFleetDispatch(rec.id)}
                      className="w-full py-1.5 rounded text-xs font-bold bg-[#d4a24c] hover:bg-[#e5b660] text-[#0c1a27] cursor-pointer"
                    >
                      Claim +{rec.dispatchRewardGold}G &amp; Cargo
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: HARBOURMASTER SERVICES (HULL REPAIR & WANTED BRIBE) */}
      {tab === 'services' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div className="bg-[#0f1f30] border border-[#d4a24c]/30 rounded-md p-3 flex flex-col justify-between gap-2.5">
            <div className="space-y-1">
              <div className="font-bold text-xs text-[#f7eed9] flex items-center gap-1.5">
                <Wrench className="w-4 h-4 text-[#4fd1c5]" /> Drydock Hull Repair
              </div>
              <p className="text-[11px] text-[#9ec7d8]">
                Patch Dawnbreaker&apos;s hull integrity ({ship.hull}/{ship.maxHull} HP) using seasoned driftwood.
              </p>
            </div>
            <button
              type="button"
              onClick={() => repairShipHull()}
              className="w-full py-1.5 rounded text-xs font-bold bg-[#20544a] hover:bg-[#2a6c5f] text-[#d6fff5] cursor-pointer"
            >
              Repair Hull (+45 HP · 2 Driftwood)
            </button>
          </div>

          <div className="bg-[#0f1f30] border border-[#ff6b57]/35 rounded-md p-3 flex flex-col justify-between gap-2.5">
            <div className="space-y-1">
              <div className="font-bold text-xs text-[#f7eed9] flex items-center gap-1.5">
                <Skull className="w-4 h-4 text-[#ff6b57]" /> Harbourmaster Wanted Bribe (Tier {openSea.wanted.tier})
              </div>
              <p className="text-[11px] text-[#9ec7d8]">
                Sinking Pirate Hunters never lowers Heat. Pay off regional Navy clerks to clear all Pirate Hunter convoys immediately.
              </p>
            </div>
            <button
              type="button"
              data-testid="harbourmaster-bribe-btn"
              disabled={openSea.wanted.tier === 0 || gold < bribeCost}
              onClick={() => bribeHarbourmasterToClearWanted()}
              className="w-full py-1.5 rounded text-xs font-bold bg-[#8c2d2a] hover:bg-[#a83834] disabled:opacity-45 text-[#fff5eb] inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Coins className="w-3.5 h-3.5" />
              <span>
                {openSea.wanted.tier === 0
                  ? 'No Active Wanted Heat'
                  : `Pay Bribe (-${bribeCost}G) -> Clear to T0`}
              </span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
