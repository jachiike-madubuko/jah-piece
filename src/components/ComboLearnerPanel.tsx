import React from 'react';
import { useGameStore } from '../game/store';
import {
  COMBO_LEARNER_CATALOG,
  currentComboLearnerRow,
  type ComboLearnerPress,
} from '../game/comboLearner';

function pressGlyph(press: ComboLearnerPress): string {
  switch (press) {
    case 'Square':
      return '□';
    case 'Triangle':
      return '△';
    default: {
      const exhaustive: never = press;
      return exhaustive;
    }
  }
}

export function ComboLearnerPanel() {
  const comboLearnerActive = useGameStore((s) => s.comboLearnerActive);
  const session = useGameStore((s) => s.comboLearnerSession);
  const stopComboLearner = useGameStore((s) => s.stopComboLearner);
  const nextComboLearner = useGameStore((s) => s.nextComboLearner);
  const retryComboLearner = useGameStore((s) => s.retryComboLearner);

  if (!comboLearnerActive || !session) {
    return null;
  }

  const row = currentComboLearnerRow(session);
  if (!row) return null;
  const nextPress = row.inputs[session.stepIndex] ?? null;

  return (
    <div
      data-testid="combo-learner-panel"
      className="nautical-panel rounded-lg px-3 py-2 mt-2 w-[min(92vw,340px)] border-[#4fd1c5]/70 text-left pointer-events-auto"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="text-[11px] font-display font-bold uppercase tracking-wider text-[#4fd1c5]">
          Combo Learner
        </div>
        <button
          type="button"
          tabIndex={-1}
          data-testid="combo-learner-close"
          onClick={(e) => {
            e.currentTarget.blur();
            stopComboLearner();
          }}
          className="h-7 px-2 rounded-md text-[10px] font-bold uppercase tracking-wider text-[#9eb4c7] border border-[#284059] hover:text-[#f7eed9] cursor-pointer"
        >
          Close
        </button>
      </div>
      <div className="mt-1 text-[11px] text-[#f5ebd6]">
        {row.moveId} · {row.jahPiecePad}
      </div>
      <div className="text-[10px] text-[#9eb4c7]">
        {session.comboIndex + 1}/{COMBO_LEARNER_CATALOG.length} · Base Luffy grounded Square and Triangle
      </div>
      <div
        data-testid="combo-learner-inputs"
        className="mt-2 flex flex-wrap gap-1.5"
      >
        {row.inputs.map((press, idx) => {
          const done = idx < session.stepIndex;
          const current = idx === session.stepIndex && session.result == null;
          return (
            <span
              key={`${row.moveId}-${idx}`}
              data-testid={`combo-learner-input-${idx}`}
              className={`min-w-8 h-8 px-1.5 rounded-md border text-center leading-8 text-sm font-bold ${
                done
                  ? 'bg-[#143d32] text-[#7dffa8] border-[#3dbe7a]'
                  : current
                    ? 'bg-[#1a3a52] text-[#f4c96b] border-[#e7be5d]'
                    : 'bg-[#102234] text-[#9eb4c7] border-[#284059]'
              }`}
              title={press}
            >
              {pressGlyph(press)}
            </span>
          );
        })}
      </div>
      <div className="mt-1.5 text-[11px] text-[#f5ebd6]">
        {session.result === 'success' ? (
          <span data-testid="combo-learner-success" className="text-[#7dffa8] font-bold uppercase">
            Success
          </span>
        ) : session.result === 'miss' ? (
          <span data-testid="combo-learner-miss" className="text-[#ff8a80] font-bold uppercase">
            Miss
          </span>
        ) : (
          <span data-testid="combo-learner-prompt">
            Press {nextPress} ({nextPress ? pressGlyph(nextPress) : ''})
          </span>
        )}
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        <button
          type="button"
          tabIndex={-1}
          data-testid="combo-learner-retry"
          onClick={(e) => {
            e.currentTarget.blur();
            retryComboLearner();
          }}
          className="h-7 px-2 rounded-md text-[10px] font-bold uppercase tracking-wider text-[#f4c96b] border border-[#e7be5d]/60 cursor-pointer"
        >
          Retry
        </button>
        <button
          type="button"
          tabIndex={-1}
          data-testid="combo-learner-next"
          onClick={(e) => {
            e.currentTarget.blur();
            nextComboLearner();
          }}
          className="h-7 px-2 rounded-md text-[10px] font-bold uppercase tracking-wider text-[#4fd1c5] border border-[#4fd1c5]/60 cursor-pointer"
        >
          Next
        </button>
      </div>
    </div>
  );
}
