/**
 * Combo learner: teach DualSense strings inside the practice arena.
 * First pass is Base Luffy grounded keep rows the current pad can press.
 * Live combat wrap, hold, LEVEL, aerials, and other characters stay unwired.
 */

import { GOMU_COMBO_WINDOW_SEC } from './gomuCombat';

export type ComboLearnerPress = 'Square' | 'Triangle';
export type ComboLearnerResult = 'success' | 'miss' | null;

export interface ComboLearnerLibraryRow {
  moveId: string;
  character: string;
  form: string;
  jahPiecePad: string;
  moveName: string;
  grounded: 'yes' | 'no';
  status: 'keep' | 'skip';
}

export interface ComboLearnerRow extends ComboLearnerLibraryRow {
  inputs: ComboLearnerPress[];
}

export interface ComboLearnerSession {
  comboIndex: number;
  stepIndex: number;
  lastPressAt: number | null;
  result: ComboLearnerResult;
}

/** Base Luffy library rows from the 2026-12-28 moveset handoff. Not live combat wiring. */
export const BASE_LUFFY_LIBRARY_ROWS: readonly ComboLearnerLibraryRow[] = [
  {
    moveId: 'luffy-base-01',
    character: 'Monkey D. Luffy',
    form: 'Base',
    jahPiecePad: 'Square light x5',
    moveName: 'no title',
    grounded: 'yes',
    status: 'keep',
  },
  {
    moveId: 'luffy-base-02',
    character: 'Monkey D. Luffy',
    form: 'Base',
    jahPiecePad: 'Triangle',
    moveName: 'no title',
    grounded: 'yes',
    status: 'keep',
  },
  {
    moveId: 'luffy-base-03',
    character: 'Monkey D. Luffy',
    form: 'Base',
    jahPiecePad: 'Triangle (hold)',
    moveName: 'no title',
    grounded: 'yes',
    status: 'keep',
  },
  {
    moveId: 'luffy-base-04',
    character: 'Monkey D. Luffy',
    form: 'Base',
    jahPiecePad: 'Square + Triangle x3',
    moveName: 'no title',
    grounded: 'yes',
    status: 'keep',
  },
  {
    moveId: 'luffy-base-05',
    character: 'Monkey D. Luffy',
    form: 'Base',
    jahPiecePad: 'Square x2 + Triangle x3',
    moveName: 'no title',
    grounded: 'yes',
    status: 'keep',
  },
  {
    moveId: 'luffy-base-06',
    character: 'Monkey D. Luffy',
    form: 'Base',
    jahPiecePad: 'Square x3 + Triangle x3',
    moveName: 'no title',
    grounded: 'yes',
    status: 'keep',
  },
  {
    moveId: 'luffy-base-07',
    character: 'Monkey D. Luffy',
    form: 'Base',
    jahPiecePad: 'Square x4 + Triangle x3',
    moveName: 'no title',
    grounded: 'yes',
    status: 'keep',
  },
  {
    moveId: 'luffy-base-08',
    character: 'Monkey D. Luffy',
    form: 'Base',
    jahPiecePad: 'Cross jump + Square light x5',
    moveName: 'no title',
    grounded: 'no',
    status: 'keep',
  },
  {
    moveId: 'luffy-base-09',
    character: 'Monkey D. Luffy',
    form: 'Base',
    jahPiecePad: 'Cross jump + Triangle',
    moveName: 'no title',
    grounded: 'no',
    status: 'keep',
  },
  {
    moveId: 'luffy-base-10',
    character: 'Monkey D. Luffy',
    form: 'Base',
    jahPiecePad: 'Cross jump + Triangle (hold)',
    moveName: 'no title',
    grounded: 'no',
    status: 'keep',
  },
  {
    moveId: 'luffy-base-11',
    character: 'Monkey D. Luffy',
    form: 'Base',
    jahPiecePad: 'Cross jump + Square light x1 + Triangle',
    moveName: 'no title',
    grounded: 'no',
    status: 'keep',
  },
  {
    moveId: 'luffy-base-12',
    character: 'Monkey D. Luffy',
    form: 'Base',
    jahPiecePad: 'Cross jump + Square light x2 + Triangle',
    moveName: 'no title',
    grounded: 'no',
    status: 'keep',
  },
  {
    moveId: 'luffy-base-13',
    character: 'Monkey D. Luffy',
    form: 'Base',
    jahPiecePad: 'Cross jump + Square light x3 + Triangle',
    moveName: 'no title',
    grounded: 'no',
    status: 'keep',
  },
  {
    moveId: 'luffy-base-14',
    character: 'Monkey D. Luffy',
    form: 'Base',
    jahPiecePad: 'Cross jump + Square light x4 + Triangle',
    moveName: 'no title',
    grounded: 'no',
    status: 'keep',
  },
  {
    moveId: 'luffy-base-15',
    character: 'Monkey D. Luffy',
    form: 'Base',
    jahPiecePad: 'Circle dodge',
    moveName: 'no title',
    grounded: 'yes',
    status: 'keep',
  },
  {
    moveId: 'luffy-base-16',
    character: 'Monkey D. Luffy',
    form: 'Base',
    jahPiecePad: 'Cross jump + Circle dodge',
    moveName: 'no title',
    grounded: 'no',
    status: 'keep',
  },
  {
    moveId: 'luffy-base-17',
    character: 'Monkey D. Luffy',
    form: 'Base',
    jahPiecePad: 'Square light + Cross jump',
    moveName: 'no title',
    grounded: 'no',
    status: 'keep',
  },
];

export function expandJahPiecePad(pad: string): ComboLearnerPress[] | null {
  const trimmed = pad.trim();
  if (!trimmed || trimmed === 'unmapped') return null;
  if (/\(hold\)/i.test(trimmed) || /\bLEVEL\b/i.test(trimmed) || /\bhold\b/i.test(trimmed)) {
    return null;
  }
  if (/Cross|Circle|dodge|jump/i.test(trimmed)) return null;

  const parts = trimmed.split('+').map((part) => part.trim());
  const presses: ComboLearnerPress[] = [];
  for (const part of parts) {
    const square = part.match(/^Square(?: light)?(?: x(\d+))?$/i);
    const triangle = part.match(/^Triangle(?: x(\d+))?$/i);
    if (square) {
      const count = square[1] ? Number(square[1]) : 1;
      if (!Number.isInteger(count) || count < 1) return null;
      for (let i = 0; i < count; i += 1) presses.push('Square');
      continue;
    }
    if (triangle) {
      const count = triangle[1] ? Number(triangle[1]) : 1;
      if (!Number.isInteger(count) || count < 1) return null;
      for (let i = 0; i < count; i += 1) presses.push('Triangle');
      continue;
    }
    return null;
  }
  if (presses.length === 0) return null;

  let sawTriangle = false;
  for (const press of presses) {
    if (press === 'Triangle') {
      sawTriangle = true;
    } else if (sawTriangle) {
      return null;
    }
  }
  return presses;
}

export function isFirstPassLearnerRow(row: ComboLearnerLibraryRow): boolean {
  return (
    row.character === 'Monkey D. Luffy' &&
    row.form === 'Base' &&
    row.status === 'keep' &&
    row.grounded === 'yes' &&
    expandJahPiecePad(row.jahPiecePad) !== null
  );
}

function toLearnerRow(row: ComboLearnerLibraryRow): ComboLearnerRow | null {
  const inputs = expandJahPiecePad(row.jahPiecePad);
  if (!inputs) return null;
  return { ...row, inputs };
}

export const COMBO_LEARNER_CATALOG: readonly ComboLearnerRow[] = BASE_LUFFY_LIBRARY_ROWS.filter(
  isFirstPassLearnerRow,
)
  .map(toLearnerRow)
  .filter((row): row is ComboLearnerRow => row !== null);

export const COMBO_LEARNER_SKIPPED_BASE_LUFFY: readonly ComboLearnerLibraryRow[] =
  BASE_LUFFY_LIBRARY_ROWS.filter((row) => !isFirstPassLearnerRow(row));

export function createComboLearnerSession(comboIndex = 0): ComboLearnerSession {
  const wrapped =
    COMBO_LEARNER_CATALOG.length === 0
      ? 0
      : ((comboIndex % COMBO_LEARNER_CATALOG.length) + COMBO_LEARNER_CATALOG.length) %
        COMBO_LEARNER_CATALOG.length;
  return {
    comboIndex: wrapped,
    stepIndex: 0,
    lastPressAt: null,
    result: null,
  };
}

export function currentComboLearnerRow(
  session: ComboLearnerSession,
): ComboLearnerRow | null {
  return COMBO_LEARNER_CATALOG[session.comboIndex] ?? null;
}

export function applyComboLearnerPress(
  session: ComboLearnerSession,
  press: ComboLearnerPress,
  now: number,
): ComboLearnerSession {
  if (session.result) return session;
  const row = currentComboLearnerRow(session);
  if (!row) return session;
  if (
    session.lastPressAt != null &&
    now - session.lastPressAt > GOMU_COMBO_WINDOW_SEC
  ) {
    return { ...session, result: 'miss' };
  }
  const expected = row.inputs[session.stepIndex];
  if (press !== expected) {
    return { ...session, result: 'miss' };
  }
  const stepIndex = session.stepIndex + 1;
  return {
    ...session,
    stepIndex,
    lastPressAt: now,
    result: stepIndex >= row.inputs.length ? 'success' : null,
  };
}

export function tickComboLearner(
  session: ComboLearnerSession,
  now: number,
): ComboLearnerSession {
  if (session.result || session.lastPressAt == null) return session;
  if (now - session.lastPressAt > GOMU_COMBO_WINDOW_SEC) {
    return { ...session, result: 'miss' };
  }
  return session;
}

export function nextComboLearnerSession(
  session: ComboLearnerSession,
): ComboLearnerSession {
  return createComboLearnerSession(session.comboIndex + 1);
}

export function retryComboLearnerSession(
  session: ComboLearnerSession,
): ComboLearnerSession {
  return createComboLearnerSession(session.comboIndex);
}
