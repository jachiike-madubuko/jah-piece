import React, { useEffect, useRef, useState } from 'react';
import { useGameStore } from '../game/store';
import { inputController } from '../game/input';
import {
  QaTestNote,
  addQaNote,
  buildQaAppSnapshot,
  describeQaScreen,
  formatQaNotes,
  installQaConsoleCapture,
  isQaTestLogToggleCode,
  loadQaNotes,
} from '../game/qaTestLog';

function currentScreen(): string {
  const st = useGameStore.getState();
  return describeQaScreen({
    phase: st.phase,
    practiceArenaActive: st.practiceArenaActive,
    openWorldFight: st.openWorldFight,
    isSailing: st.isSailing,
    pausedFromPhase: st.pausedFromPhase,
  });
}

export function QaTestLog() {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [notes, setNotes] = useState<QaTestNote[]>(() => loadQaNotes());
  const [status, setStatus] = useState('');
  const draftRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    installQaConsoleCapture();
  }, []);

  useEffect(() => {
    inputController.setQaLogOpen(open);
    if (open) {
      setNotes(loadQaNotes());
      window.setTimeout(() => draftRef.current?.focus(), 0);
    }
    return () => inputController.setQaLogOpen(false);
  }, [open]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isQaTestLogToggleCode(e.code) && !e.repeat) {
        const typing =
          e.target instanceof HTMLElement &&
          (e.target.tagName === 'TEXTAREA' || e.target.tagName === 'INPUT');
        if (open && typing) return;
        e.preventDefault();
        setOpen((prev) => !prev);
        return;
      }
      if (open && e.code === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open]);

  const saveNote = () => {
    const st = useGameStore.getState();
    const screen = currentScreen();
    const snapshot = buildQaAppSnapshot({
      phase: st.phase,
      practiceArenaActive: st.practiceArenaActive,
      isSailing: st.isSailing,
      gold: st.gold,
      bounty: st.bounty,
      currentIslandId: st.currentIslandId,
      currentZoneName: st.currentZoneName,
      hudMode: st.hudMode,
      activeCrewId: st.activeCrewId,
      combatMode: st.combatMode,
      pausedFromPhase: st.pausedFromPhase,
      openWorldFight: st.openWorldFight,
      crewAgentError: st.crewAgentError,
    });
    const next = addQaNote(draft, screen, new Date(), { snapshot });
    setNotes(next);
    if (draft.trim()) {
      console.info('[qa-test-log] saved', screen, draft.trim());
      setDraft('');
      setStatus('Saved');
    }
  };

  const copyNotes = async () => {
    const text = formatQaNotes(notes);
    try {
      await navigator.clipboard.writeText(text);
      setStatus('Copied');
    } catch {
      setStatus('Copy failed');
    }
  };

  const downloadNotes = () => {
    const blob = new Blob([formatQaNotes(notes)], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'jah-piece-qa-log.txt';
    a.click();
    URL.revokeObjectURL(url);
    setStatus('Downloaded');
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-[80]">
      <button
        type="button"
        data-testid="qa-test-log-toggle"
        onClick={() => setOpen((prev) => !prev)}
        className="pointer-events-auto absolute top-3 right-3 rounded border border-[#d4a24c]/70 bg-[#0c1a27]/90 px-2 py-1 text-[11px] font-semibold tracking-wide text-[#f4e5c4]"
      >
        QA `
      </button>

      {open && (
        <div
          data-testid="qa-test-log-panel"
          className="pointer-events-auto absolute top-12 right-3 flex w-[min(92vw,380px)] flex-col gap-2 rounded-md border border-[#d4a24c] bg-[#0c1a27]/95 p-3 text-[#f4e5c4] shadow-[0_10px_28px_rgba(0,0,0,0.55)]"
        >
          <div className="flex items-center justify-between text-xs font-semibold tracking-wide">
            <span>QA test log</span>
            <button
              type="button"
              data-testid="qa-test-log-close"
              onClick={() => setOpen(false)}
              className="text-[#b4cadb]"
            >
              Close
            </button>
          </div>
          <textarea
            ref={draftRef}
            data-testid="qa-test-log-draft"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            rows={3}
            placeholder="Note what just happened"
            className="w-full resize-none rounded border border-[#4fd1c5]/50 bg-[#102333] px-2 py-1 text-sm text-[#f9f1de] outline-none"
          />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              data-testid="qa-test-log-save"
              onClick={saveNote}
              className="rounded bg-[#c84236] px-2 py-1 text-xs font-semibold text-[#fdf6e6]"
            >
              Save note
            </button>
            <button
              type="button"
              data-testid="qa-test-log-copy"
              onClick={() => void copyNotes()}
              className="rounded border border-[#4fd1c5] px-2 py-1 text-xs"
            >
              Copy
            </button>
            <button
              type="button"
              data-testid="qa-test-log-download"
              onClick={downloadNotes}
              className="rounded border border-[#4fd1c5] px-2 py-1 text-xs"
            >
              Download
            </button>
            {status && <span className="self-center text-[11px] text-[#9eb4c7]">{status}</span>}
          </div>
          <ul
            data-testid="qa-test-log-list"
            className="max-h-40 space-y-2 overflow-y-auto text-[11px] text-[#d7e6f2]"
          >
            {notes.length === 0 && <li>No notes yet.</li>}
            {notes
              .slice()
              .reverse()
              .map((note) => (
                <li key={note.id} className="border-t border-[#d4a24c]/20 pt-1">
                  <div className="text-[#9eb4c7]">
                    {note.at} · {note.screen}
                  </div>
                  <div>{note.text}</div>
                  <div className="text-[#9eb4c7]" data-testid="qa-test-log-capture">
                    console {note.consoleLines?.length ?? 0} · snapshot {note.snapshot ? 'yes' : 'no'}
                  </div>
                </li>
              ))}
          </ul>
        </div>
      )}
    </div>
  );
}
