import React, { useState } from 'react';
import { ChevronDown, ChevronUp, ScrollText } from 'lucide-react';

export interface CompactLogItem {
  id: string;
  tag: string;
  text: string;
  meta?: string;
  tone?: 'gold' | 'teal' | 'crimson' | 'navy' | 'muted';
}

interface CompactFoldableLogProps {
  title: string;
  items: CompactLogItem[];
  defaultExpanded?: boolean;
  emptyText?: string;
  testId?: string;
  maxWidthClass?: string;
  anchorDirection?: 'up' | 'down';
}

const TONE_CLASS: Record<NonNullable<CompactLogItem['tone']>, string> = {
  gold: 'text-[#f4c96b]',
  teal: 'text-[#4fd1c5]',
  crimson: 'text-[#ff8a80]',
  navy: 'text-[#7cc7ff]',
  muted: 'text-[#9eb4c7]',
};

/**
 * Unified, space-saving collapsible log bar used across Open-World Combat,
 * Tactical Combat, Naval Battle, and Escape Mode so logs stay concise and
 * never obstruct the 3D scene.
 */
export function CompactFoldableLog({
  title,
  items,
  defaultExpanded = false,
  emptyText = 'No events yet.',
  testId = 'foldable-log',
  maxWidthClass = 'w-[300px] sm:w-[340px]',
  anchorDirection = 'down',
}: CompactFoldableLogProps) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const latest = items[0] ?? null;

  const listNode = expanded ? (
    <div
      data-testid={`${testId}-list`}
      className="max-h-44 overflow-y-auto nautical-scroll divide-y divide-[#d4a24c]/12 px-2.5 py-1 text-[11px]"
    >
      {items.length === 0 ? (
        <div className="py-2 text-[#8fa8be]">{emptyText}</div>
      ) : (
        items.slice(0, 14).map((item) => {
          const toneCls = TONE_CLASS[item.tone ?? 'muted'];
          return (
            <div key={item.id} className="py-1 flex items-baseline justify-between gap-2 leading-snug">
              <div className="min-w-0 flex-1">
                <span className={`font-mono-num font-semibold mr-1.5 ${toneCls}`}>
                  {item.tag}
                </span>
                <span className="text-[#e6dcc6]">{item.text}</span>
              </div>
              {item.meta && (
                <span className="font-mono-num text-[10px] text-[#8fa8be] shrink-0">
                  {item.meta}
                </span>
              )}
            </div>
          );
        })
      )}
    </div>
  ) : null;

  const headerBar = (
    <button
      type="button"
      tabIndex={-1}
      data-testid={`${testId}-toggle`}
      aria-expanded={expanded}
      onClick={(e) => {
        e.currentTarget.blur();
        setExpanded((v) => !v);
      }}
      className="w-full px-2.5 py-1.5 flex items-center justify-between gap-2 text-left cursor-pointer hover:bg-[#16293d]/70 transition-colors"
    >
      <div className="flex items-center gap-1.5 min-w-0 flex-1">
        <ScrollText className="w-3.5 h-3.5 text-[#d4a24c] shrink-0" />
        {!expanded && latest ? (
          <div className="truncate text-[11px]">
            <span className={`font-mono-num font-semibold mr-1.5 ${TONE_CLASS[latest.tone ?? 'muted']}`}>
              {latest.tag}
            </span>
            <span className="text-[#e6dcc6]">{latest.text}</span>
          </div>
        ) : (
          <span className="font-display font-bold text-[11px] uppercase tracking-wider text-[#f4c96b] truncate">
            {title}
          </span>
        )}
      </div>
      <div className="flex items-center gap-1 shrink-0 font-mono-num text-[10px] text-[#9ec7d8]">
        <span>{items.length}</span>
        {expanded ? (
          anchorDirection === 'up' ? (
            <ChevronDown className="w-3.5 h-3.5" />
          ) : (
            <ChevronUp className="w-3.5 h-3.5" />
          )
        ) : anchorDirection === 'up' ? (
          <ChevronUp className="w-3.5 h-3.5" />
        ) : (
          <ChevronDown className="w-3.5 h-3.5" />
        )}
      </div>
    </button>
  );

  return (
    <div
      data-testid={testId}
      className={`pointer-events-auto nautical-panel rounded-lg overflow-hidden ${maxWidthClass}`}
    >
      {anchorDirection === 'up' ? (
        <>
          {listNode && <div className="border-b border-[#d4a24c]/20">{listNode}</div>}
          {headerBar}
        </>
      ) : (
        <>
          {headerBar}
          {listNode && <div className="border-t border-[#d4a24c]/20">{listNode}</div>}
        </>
      )}
    </div>
  );
}
