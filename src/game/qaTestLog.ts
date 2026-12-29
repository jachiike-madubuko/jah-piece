export const QA_TEST_LOG_STORAGE_KEY = 'jahpiece_qa_test_log_v1';
export const QA_TEST_LOG_TOGGLE_CODE = 'Backquote';
export const QA_CONSOLE_LINE_CAP = 40;
export const QA_CONSOLE_LINE_CHAR_CAP = 240;
export const QA_CONSOLE_TOTAL_CHAR_CAP = 6000;

export interface QaAppSnapshot {
  phase: string;
  practiceArenaActive: boolean;
  isSailing: boolean;
  gold: number;
  bounty: number;
  currentIslandId: string;
  currentZoneName: string;
  hudMode: string;
  activeCrewId: string;
  combatMode: string;
  pausedFromPhase: string | null;
  fightEnemyCount: number;
  crewAgentError?: string | null;
}

export interface QaTestNote {
  id: string;
  at: string;
  screen: string;
  text: string;
  consoleLines?: string[];
  snapshot?: QaAppSnapshot;
}

export interface QaScreenInput {
  phase: string;
  practiceArenaActive: boolean;
  openWorldFight: unknown;
  isSailing: boolean;
  pausedFromPhase: string | null;
}

export interface QaSnapshotInput {
  phase: string;
  practiceArenaActive: boolean;
  isSailing: boolean;
  gold: number;
  bounty: number;
  currentIslandId: string;
  currentZoneName: string;
  hudMode: string;
  activeCrewId: string;
  combatMode: string;
  pausedFromPhase: string | null;
  openWorldFight: { encounterId?: string; enemies?: unknown[] } | null;
  crewAgentError?: string | null;
}

export interface QaNoteCapture {
  consoleLines?: string[];
  snapshot?: QaAppSnapshot;
}

const SECRET_VALUE =
  /((?:password|passwd|secret|token|api[_-]?key|authorization|database_url|connectionstring)\s*[:=]\s*)([^\s,;]+)/gi;
const BEARER_VALUE = /\b(bearer)\s+[A-Za-z0-9._\-+=/]+/gi;
const URL_CREDS = /\b([a-z][a-z0-9+.-]*:\/\/)([^/\s:@]+):([^/\s@]+)@/gi;
const LIVE_KEY = /\bsk-[A-Za-z0-9_-]{8,}\b/g;

let consoleLines: string[] = [];
let consolePatched = false;

function storage(): Storage | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

export function redactQaSecrets(text: string): string {
  return text
    .replace(SECRET_VALUE, '$1[redacted]')
    .replace(BEARER_VALUE, '$1 [redacted]')
    .replace(URL_CREDS, '$1[redacted]@')
    .replace(LIVE_KEY, '[redacted]');
}

function clipLine(text: string): string {
  const redacted = redactQaSecrets(text);
  if (redacted.length <= QA_CONSOLE_LINE_CHAR_CAP) return redacted;
  return `${redacted.slice(0, QA_CONSOLE_LINE_CHAR_CAP - 1)}…`;
}

function capConsoleLines(lines: string[]): string[] {
  const clipped = lines.map(clipLine);
  const recent = clipped.slice(-QA_CONSOLE_LINE_CAP);
  let total = 0;
  const kept: string[] = [];
  for (let i = recent.length - 1; i >= 0; i -= 1) {
    const line = recent[i] ?? '';
    if (total + line.length > QA_CONSOLE_TOTAL_CHAR_CAP) break;
    kept.push(line);
    total += line.length;
  }
  return kept.reverse();
}

export function resetQaConsoleCapture(): void {
  consoleLines = [];
}

export function recordQaConsoleLine(level: string, message: string): void {
  consoleLines.push(clipLine(`[${level}] ${message}`));
  if (consoleLines.length > QA_CONSOLE_LINE_CAP * 2) {
    consoleLines = consoleLines.slice(-QA_CONSOLE_LINE_CAP);
  }
}

export function getQaConsoleLines(): string[] {
  return capConsoleLines(consoleLines);
}

function stringifyConsoleArg(value: unknown): string {
  if (typeof value === 'string') return value;
  if (value instanceof Error) return `${value.name}: ${value.message}`;
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

export function installQaConsoleCapture(): void {
  if (consolePatched || typeof console === 'undefined') return;
  consolePatched = true;
  (['log', 'info', 'warn', 'error'] as const).forEach((level) => {
    const original = console[level].bind(console);
    console[level] = (...args: unknown[]) => {
      recordQaConsoleLine(level, args.map(stringifyConsoleArg).join(' '));
      original(...args);
    };
  });
}

function fightEnemyCount(fight: QaSnapshotInput['openWorldFight']): number {
  return Array.isArray(fight?.enemies) ? fight.enemies.length : 0;
}

export function buildQaAppSnapshot(input: QaSnapshotInput): QaAppSnapshot {
  return {
    phase: String(input.phase ?? ''),
    practiceArenaActive: Boolean(input.practiceArenaActive),
    isSailing: Boolean(input.isSailing),
    gold: Number(input.gold) || 0,
    bounty: Number(input.bounty) || 0,
    currentIslandId: String(input.currentIslandId ?? ''),
    currentZoneName: String(input.currentZoneName ?? ''),
    hudMode: String(input.hudMode ?? ''),
    activeCrewId: String(input.activeCrewId ?? ''),
    combatMode: String(input.combatMode ?? ''),
    pausedFromPhase: input.pausedFromPhase ? String(input.pausedFromPhase) : null,
    fightEnemyCount: fightEnemyCount(input.openWorldFight),
    crewAgentError: input.crewAgentError ? redactQaSecrets(String(input.crewAgentError)) : null,
  };
}

function sanitizeSnapshot(raw: unknown): QaAppSnapshot | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Record<string, unknown>;
  return buildQaAppSnapshot({
    phase: typeof obj.phase === 'string' ? obj.phase : '',
    practiceArenaActive: Boolean(obj.practiceArenaActive),
    isSailing: Boolean(obj.isSailing),
    gold: typeof obj.gold === 'number' ? obj.gold : 0,
    bounty: typeof obj.bounty === 'number' ? obj.bounty : 0,
    currentIslandId: typeof obj.currentIslandId === 'string' ? obj.currentIslandId : '',
    currentZoneName: typeof obj.currentZoneName === 'string' ? obj.currentZoneName : '',
    hudMode: typeof obj.hudMode === 'string' ? obj.hudMode : '',
    activeCrewId: typeof obj.activeCrewId === 'string' ? obj.activeCrewId : '',
    combatMode: typeof obj.combatMode === 'string' ? obj.combatMode : '',
    pausedFromPhase: typeof obj.pausedFromPhase === 'string' ? obj.pausedFromPhase : null,
    openWorldFight: {
      enemies: Array.from({ length: typeof obj.fightEnemyCount === 'number' ? obj.fightEnemyCount : 0 }),
    },
    crewAgentError: typeof obj.crewAgentError === 'string' ? obj.crewAgentError : null,
  });
}

function sanitizeNote(raw: unknown): QaTestNote | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.id !== 'string' || typeof obj.at !== 'string') return null;
  if (typeof obj.screen !== 'string' || typeof obj.text !== 'string') return null;
  const text = obj.text.trim();
  if (!text) return null;
  const note: QaTestNote = { id: obj.id, at: obj.at, screen: obj.screen, text };
  if (Array.isArray(obj.consoleLines)) {
    note.consoleLines = capConsoleLines(obj.consoleLines.filter((line): line is string => typeof line === 'string'));
  }
  const snapshot = sanitizeSnapshot(obj.snapshot);
  if (snapshot) note.snapshot = snapshot;
  return note;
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

export function addQaNote(
  text: string,
  screen: string,
  now: Date = new Date(),
  capture: QaNoteCapture = {},
): QaTestNote[] {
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
      consoleLines: capConsoleLines(capture.consoleLines ?? getQaConsoleLines()),
      snapshot: capture.snapshot,
    },
  ];
  saveQaNotes(next);
  return next;
}

export function formatQaNotes(notes: QaTestNote[]): string {
  return notes
    .map((note) => {
      const parts = [`[${note.at}] ${note.screen}`, note.text];
      if (note.snapshot) {
        parts.push(`snapshot: ${JSON.stringify(note.snapshot)}`);
      }
      if (note.consoleLines && note.consoleLines.length > 0) {
        parts.push(`console:\n${note.consoleLines.join('\n')}`);
      }
      return parts.join('\n');
    })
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
