import React, { useMemo, useState } from 'react';
import { Brain, ChevronDown, ChevronUp, Compass, Radio } from 'lucide-react';
import { useGameStore } from '../game/store';
import {
  CREW_AI_FEED_LABELS,
  CrewAiFeedCategory,
  CrewAiFeedFilter,
  filterCrewAiFeed,
} from '../game/crewAutonomy';

function formatShortTime(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  } catch {
    return '';
  }
}

const CATEGORY_TONE: Record<CrewAiFeedCategory, string> = {
  'loot-theft': 'text-[#f4c96b]',
  'personal-quest': 'text-[#38bdf8]',
  'ai-breakoff': 'text-[#ff8a80]',
  'quest-complete': 'text-[#4fd1c5]',
  rejoined: 'text-[#8ef2df]',
  'ai-scan': 'text-[#d8b4fe]',
  'captain-order': 'text-[#9ec7d8]',
};

interface CrewAiFeedPanelProps {
  collapsible?: boolean;
  defaultExpanded?: boolean;
  maxHeightClass?: string;
}

/**
 * Dedicated Live Crew AI Updates Feed in the Management Drawer.
 * Streams autonomous break-offs, personal side-quest departures, loot thefts,
 * stealth cover shifts, and Gemini Crew Agent evaluations with filter tabs.
 */
export function CrewAiFeedPanel({
  collapsible = true,
  defaultExpanded = true,
  maxHeightClass = 'max-h-56',
}: CrewAiFeedPanelProps) {
  const crewAiFeed = useGameStore((s) => s.crewAiFeed);
  const crewAutonomy = useGameStore((s) => s.crewAutonomy);
  const db = useGameStore((s) => s.db);
  const evaluateFullCrewWithGemini = useGameStore((s) => s.evaluateFullCrewWithGemini);
  const crewRosterAiBusy = useGameStore((s) => s.crewRosterAiBusy);
  const crewAgentBusyId = useGameStore((s) => s.crewAgentBusyId);

  const [filter, setFilter] = useState<CrewAiFeedFilter>('all');
  const [expanded, setExpanded] = useState(defaultExpanded);

  const activeBreakoffs = useMemo(
    () =>
      db.crew
        .filter((m) => m.recruited && m.role !== 'captain')
        .map((m) => ({ member: m, aut: crewAutonomy[m.id] }))
        .filter(
          (item) =>
            item.aut &&
            (item.aut.assignment === 'autonomous-breakoff' ||
              item.aut.assignment === 'captain-order' ||
              item.aut.assignment === 'returning'),
        ),
    [db.crew, crewAutonomy],
  );

  const filtered = useMemo(() => filterCrewAiFeed(crewAiFeed, filter), [crewAiFeed, filter]);
  const breakoffCount = useMemo(
    () => filterCrewAiFeed(crewAiFeed, 'breakoffs').length,
    [crewAiFeed],
  );
  const recruitedCompanionsCount = db.crew.filter((c) => c.recruited && c.role !== 'captain').length;

  const filterTabs: Array<{ id: CrewAiFeedFilter; label: string }> = [
    { id: 'all', label: `All (${crewAiFeed.length})` },
    { id: 'breakoffs', label: `Break-Offs (${breakoffCount})` },
    { id: 'loot-theft', label: 'Loot Heists' },
    { id: 'personal-quest', label: 'Personal Quests' },
    { id: 'ai-scan', label: 'AI Scans' },
  ];

  return (
    <section
      data-testid="crew-ai-live-feed"
      className="nautical-card rounded-lg overflow-hidden border border-[#c084fc]/35"
    >
      {/* Header Row */}
      <div className="px-3.5 py-2.5 bg-[#121c2e] border-b border-[#d4a24c]/20 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Radio className="w-4 h-4 text-[#d8b4fe] shrink-0" />
          <div className="min-w-0">
            <h3 className="font-display font-bold text-sm text-[#f7eed9] leading-tight">
              Live Crew AI Feed
            </h3>
            <div className="text-[11px] font-mono-num text-[#9ec7d8] flex flex-wrap items-center gap-1.5">
              <span>
                {crewAiFeed.length} update{crewAiFeed.length === 1 ? '' : 's'}
              </span>
              <span aria-hidden="true">·</span>
              <span className={activeBreakoffs.length > 0 ? 'text-[#f4c96b] font-semibold' : ''}>
                {activeBreakoffs.length} active split-off{activeBreakoffs.length === 1 ? '' : 's'}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {recruitedCompanionsCount > 0 && (
            <button
              type="button"
              disabled={crewRosterAiBusy || Boolean(crewAgentBusyId)}
              onClick={() => void evaluateFullCrewWithGemini()}
              className="px-2.5 py-1 rounded text-[11px] font-semibold bg-[#432357] hover:bg-[#572d70] disabled:opacity-50 text-[#f5e6ff] border border-[#c084fc]/45 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <Brain className="w-3 h-3" />
              <span>{crewRosterAiBusy ? 'Scanning...' : 'Scan Crew (AI)'}</span>
            </button>
          )}
          {collapsible && (
            <button
              type="button"
              data-testid="crew-ai-feed-toggle"
              aria-expanded={expanded}
              onClick={() => setExpanded((v) => !v)}
              className="px-2 py-1 rounded text-[11px] font-mono-num text-[#b8cde0] hover:text-[#f7eed9] bg-[#16273a] border border-[#d4a24c]/25 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <span>{expanded ? 'Fold' : 'Expand'}</span>
              {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          )}
        </div>
      </div>

      {/* Live Split-Off Tracker Strip (always visible when any crewmate is split off) */}
      {activeBreakoffs.length > 0 && (
        <div
          data-testid="crew-ai-active-splits"
          className="px-3.5 py-2 bg-[#162436] border-b border-[#d4a24c]/18 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px]"
        >
          {activeBreakoffs.map(({ member, aut }) => (
            <div key={member.id} className="flex items-center gap-1.5 font-mono-num">
              <Compass className="w-3.5 h-3.5 text-[#f4c96b] shrink-0" />
              <span className="font-sans font-semibold text-[#f7eed9]">{member.name}</span>
              <span className="text-[#9ec7d8]">
                {aut.orderType === 'steal-loot'
                  ? 'Stealing Loot'
                  : aut.orderType === 'personal-quest'
                    ? 'Personal Quest'
                    : aut.assignment === 'returning'
                      ? 'Returning'
                      : 'Field Order'}
              </span>
              {aut.targetZoneName && (
                <>
                  <span aria-hidden="true" className="text-[#5e7488]">·</span>
                  <span className="text-[#c7d7e5]">{aut.targetZoneName}</span>
                </>
              )}
              <span aria-hidden="true" className="text-[#5e7488]">·</span>
              <span className="text-[#4fd1c5] font-bold">{aut.missionProgress}%</span>
            </div>
          ))}
        </div>
      )}

      {/* Collapsible Filter Tabs + Feed Rows */}
      {expanded && (
        <div className="p-3 space-y-2.5">
          {/* Interactive Filter Segmented Bar */}
          <div className="flex flex-wrap items-center gap-1 bg-[#0b1724] p-1 rounded-md border border-[#d4a24c]/18">
            {filterTabs.map((tab) => {
              const active = filter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  data-testid={`crew-feed-filter-${tab.id}`}
                  onClick={() => setFilter(tab.id)}
                  className={`px-2.5 py-1 rounded text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#213a54] text-[#f7eed9]'
                      : 'text-[#9eb4c7] hover:text-[#e6dcc6]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Concise Hairline-Divided Feed Stream */}
          <div
            data-testid="crew-ai-feed-list"
            className={`${maxHeightClass} overflow-y-auto nautical-scroll divide-y divide-[#d4a24c]/15`}
          >
            {filtered.length === 0 ? (
              <div className="py-4 px-2 text-xs text-[#9eb4c7] text-center">
                {crewAiFeed.length === 0
                  ? 'No crew autonomy alerts yet. Run Scan Crew (AI), dispatch a field order, or trigger an Impulse Check to see live break-offs, personal quests, and loot heists here.'
                  : 'No updates match this filter yet.'}
              </div>
            ) : (
              filtered.map((entry) => {
                const toneCls = CATEGORY_TONE[entry.category];
                return (
                  <div
                    key={entry.id}
                    data-testid={`crew-feed-item-${entry.category}`}
                    className="py-2 first:pt-0.5 last:pb-0.5 space-y-0.5"
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
                      <div className="flex flex-wrap items-baseline gap-1.5 min-w-0">
                        <span className={`font-mono-num text-[11px] font-bold ${toneCls}`}>
                          {CREW_AI_FEED_LABELS[entry.category]}
                        </span>
                        <span aria-hidden="true" className="text-[#5e7488]">·</span>
                        <span className="font-semibold text-[#f7eed9]">{entry.headline}</span>
                      </div>
                      <span className="font-mono-num text-[10px] text-[#7f9bb2] shrink-0">
                        {formatShortTime(entry.timestamp)}
                      </span>
                    </div>

                    <div className="text-[11px] text-[#c5d6e4] leading-snug">{entry.detail}</div>

                    {/* Clean unboxed inline metadata */}
                    <div className="flex flex-wrap items-center gap-2 text-[10.5px] font-mono-num text-[#8fa8be]">
                      <span>{entry.source === 'gemini-ai' ? 'Gemini Agent' : entry.source === 'captain' ? 'Captain Order' : 'Autonomy'}</span>
                      {entry.zoneName && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{entry.zoneName}</span>
                        </>
                      )}
                      {typeof entry.goldDelta === 'number' && entry.goldDelta !== 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#f4c96b] font-semibold">
                            {entry.goldDelta > 0 ? `+${entry.goldDelta}G` : `${entry.goldDelta}G`}
                          </span>
                        </>
                      )}
                      {typeof entry.stealthDelta === 'number' && entry.stealthDelta !== 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className={entry.stealthDelta < 0 ? 'text-[#ff8a80] font-semibold' : 'text-[#4fd1c5] font-semibold'}>
                            Stealth {entry.stealthDelta > 0 ? `+${entry.stealthDelta}` : entry.stealthDelta}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </section>
  );
}
