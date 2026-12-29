export const QA_TEST_LOG_STORAGE_KEY = 'jahpiece_qa_test_log_v1';
export const QA_TEST_LOG_TOGGLE_CODE = 'Backquote';

export interface QaTestNote {
  id: string;
  at: string;
  screen: string;
  text: string;
}

export interface QaScreenInput {
  phase: string;
  practiceArenaActive: boolean;
  openWorldFight: unknown;
  isSailing: boolean;
  pausedFromPhase: string | null;
}

function storage(): Storage | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

function sanitizeNote(raw: unknown): QaTestNote | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.id !== 'string' || typeof obj.at !== 'string') return null;
  if (typeof obj.screen !== 'string' || typeof obj.text !== 'string') return null;
  const text = obj.text.trim();
  if (!text) return null;
  return { id: obj.id, at: obj.at, screen: obj.screen, text };
}

export function loadQaNotes(): QaTestNote[] {
  const store = storage();
  if (!store) return [];
  try {
    const raw = store.getItem(QA_TEST_LOG_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map(sanitizeNote).filter((note): note is QaTestNote => Boolean(note));
  } catch {
    return [];
  }
}

export function saveQaNotes(notes: QaTestNote[]): void {
  const store = storage();
  if (!store) return;
  try {
    store.setItem(QA_TEST_LOG_STORAGE_KEY, JSON.stringify(notes));
  } catch {
    // Ignore quota or private-mode storage errors.
  }
}

export function addQaNote(text: string, screen: string, now: Date = new Date()): QaTestNote[] {
  const trimmed = text.trim();
  const notes = loadQaNotes();
  if (!trimmed) return notes;
  const next: QaTestNote[] = [
    ...notes,
    {
      id: `${now.getTime()}-${notes.length + 1}`,
      at: now.toISOString(),
      screen,
      text: trimmed,
    },
  ];
  saveQaNotes(next);
  return next;
}

export function formatQaNotes(notes: QaTestNote[]): string {
  return notes
    .map((note) => `[${note.at}] ${note.screen}\n${note.text}`)
    .join('\n\n');
}

export function describeQaScreen(input: QaScreenInput): string {
  if (input.practiceArenaActive) return 'practice-arena';
  if (input.phase === 'paused') {
    return input.pausedFromPhase ? `paused:${input.pausedFromPhase}` : 'paused';
  }
  if (input.phase === 'playing') {
    if (input.openWorldFight) return 'open-world-combat';
    if (input.isSailing) return 'sailing';
    return 'open-world';
  }
  return input.phase || 'unknown';
}

export function isQaTestLogToggleCode(code: string): boolean {
  return code === QA_TEST_LOG_TOGGLE_CODE;
}

export function qaToggleStealsCombatControl(): boolean {
  return false;
}
