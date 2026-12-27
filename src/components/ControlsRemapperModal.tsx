import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Gamepad2,
  Keyboard,
  Plug,
  RotateCcw,
  Upload,
  Wrench,
  X,
} from 'lucide-react';
import {
  CONTROL_ACTION_DEFS,
  CONTROL_PRESETS,
  ControlActionId,
  ControlCategory,
  ControlPresetId,
  ControlSettings,
  DUALSENSE_BUTTON_META,
  GamepadBinding,
  GamepadButtonIndex,
  InputPromptMode,
  applyControlPreset,
  captureGamepadRebindInput,
  exportControlSettingsJson,
  formatGamepadBinding,
  formatKeyboardCode,
  importControlSettingsJson,
  isDualSenseGamepadId,
  rebindGamepadAction,
  rebindKeyboardAction,
} from '../game/controlBindings';
import { GamepadDiagnostics, inputController } from '../game/input';
import { useMenuFocusNav } from '../hooks/useMenuFocusNav';

interface ControlsRemapperModalProps {
  open: boolean;
  onClose: () => void;
}

type ListeningTarget =
  | { actionId: ControlActionId; kind: 'gamepad' }
  | { actionId: ControlActionId; kind: 'keyboard' }
  | null;

interface LivePadSnapshot {
  connected: boolean;
  source: 'gamepad-api' | 'webhid' | 'none';
  name: string;
  isDualSense: boolean;
  pressedIndices: GamepadButtonIndex[];
  lsX: number;
  lsY: number;
  rsX: number;
  rsY: number;
}

const ALL_DUALSENSE_INDICES: GamepadButtonIndex[] = [
  0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 17,
];

const MODIFIER_INDICES: Array<{ value: string; label: string }> = [
  { value: '', label: 'No Modifier' },
  { value: '4', label: 'L1 +' },
  { value: '6', label: 'L2 +' },
  { value: '5', label: 'R1 +' },
  { value: '7', label: 'R2 +' },
];

const PRESET_LIST: Array<Exclude<ControlPresetId, 'custom'>> = [
  'ps5_action_brawler',
  'ps5_souls_tactical',
  'ps5_face_chord',
];

const CATEGORY_TABS: Array<{ id: ControlCategory; label: string }> = [
  { id: 'combat', label: 'Combat' },
  { id: 'movement', label: 'Movement & Crew' },
  { id: 'naval', label: 'Sailing & Naval' },
];

function getButtonColorClass(binding: GamepadBinding | null): string {
  if (!binding) return 'text-[#7c94a8]';
  return DUALSENSE_BUTTON_META[binding.button]?.colorClass ?? 'text-[#f7eed9]';
}

export function ControlsRemapperModal({ open, onClose }: ControlsRemapperModalProps) {
  const [settings, setSettings] = useState<ControlSettings>(() =>
    inputController.getControlSettings(),
  );
  const [activeCategory, setActiveCategory] = useState<ControlCategory>('combat');
  const [listening, setListening] = useState<ListeningTarget>(null);
  const [manualModifier, setManualModifier] = useState<string>('');
  const [manualButton, setManualButton] = useState<GamepadButtonIndex>(0);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [copiedJson, setCopiedJson] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [livePad, setLivePad] = useState<LivePadSnapshot>({
    connected: false,
    source: 'none',
    name: '',
    isDualSense: false,
    pressedIndices: [],
    lsX: 0,
    lsY: 0,
    rsX: 0,
    rsY: 0,
  });
  const [padBlocked, setPadBlocked] = useState(false);
  const [diagOpen, setDiagOpen] = useState(false);
  const [diag, setDiag] = useState<GamepadDiagnostics | null>(null);
  const [connectingHid, setConnectingHid] = useState(false);
  const [copiedDiag, setCopiedDiag] = useState(false);

  /** Binding cell to put the highlight back on once recording ends. */
  const [lastRecordedCell, setLastRecordedCell] = useState<string | null>(null);

  const prevPadButtonsRef = useRef<boolean[]>([]);
  const listeningRef = useRef<ListeningTarget>(null);
  listeningRef.current = listening;
  const modalRef = useRef<HTMLDivElement | null>(null);

  const closeImport = () => {
    setImportOpen(false);
    setImportError(null);
  };

  useMenuFocusNav({
    active: open && !listening,
    containerRef: modalRef,
    orientation: 'grid',
    onCancel: importOpen ? closeImport : onClose,
  });

  const settingsRef = useRef<ControlSettings>(settings);
  settingsRef.current = settings;

  // Keep synced with inputController store
  useEffect(() => {
    if (!open) return;
    setSettings(inputController.getControlSettings());
    const unsub = inputController.subscribe(() => {
      setSettings(inputController.getControlSettings());
    });
    return unsub;
  }, [open]);

  // The game ignores input while this screen is open. Menu navigation pauses only while recording a button.
  useEffect(() => {
    if (!open) return;
    inputController.setControlsScreenOpen(true);
    return () => inputController.setControlsScreenOpen(false);
  }, [open]);

  const isListening = open && listening !== null;
  useEffect(() => {
    if (!isListening) return;
    inputController.setRebindCaptureActive(true);
    return () => inputController.setRebindCaptureActive(false);
  }, [isListening]);

  // Reset transient modal UI when closed
  useEffect(() => {
    if (!open) {
      setListening(null);
      setLastRecordedCell(null);
      setImportOpen(false);
      setImportError(null);
      setStatusNotice(null);
    }
  }, [open]);

  const startListening = (target: NonNullable<ListeningTarget>) => {
    // The X press that starts recording is still held, so do not count it as the new button
    const ctrl = inputController.readNormalizedController();
    prevPadButtonsRef.current = ctrl ? [...ctrl.buttons] : [];
    setLastRecordedCell(`${target.kind}-${target.actionId}`);
    setListening(target);
  };

  const showNotice = (message: string) => {
    setStatusNotice(message);
  };

  // While recording, the keyboard belongs to the recorder. (Escape otherwise closes via useMenuFocusNav.)
  useEffect(() => {
    if (!isListening) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = listeningRef.current;
      if (!target) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.code === 'Escape') {
        setListening(null);
        return;
      }
      if (target.kind === 'keyboard') {
        const result = rebindKeyboardAction(settingsRef.current, target.actionId, e.code);
        inputController.setControlSettings(result.settings);
        setListening(null);
        const actionDef = CONTROL_ACTION_DEFS.find((d) => d.id === target.actionId);
        if (result.clearedConflicts.length > 0) {
          const conflictNames = result.clearedConflicts
            .map((id) => CONTROL_ACTION_DEFS.find((d) => d.id === id)?.label ?? id)
            .join(', ');
          showNotice(
            `Bound ${actionDef?.label ?? target.actionId} to ${formatKeyboardCode(e.code)} (shared key note: ${conflictNames}).`,
          );
        } else {
          showNotice(
            `Bound ${actionDef?.label ?? target.actionId} to ${formatKeyboardCode(e.code)}.`,
          );
        }
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [isListening]);

  // Live DualSense / Gamepad + WebHID polling loop for tester + press-to-rebind capture
  useEffect(() => {
    if (!open) return;
    let rafId = 0;
    let lastDiagSampleMs = 0;

    // Seed previous button snapshot so buttons already held on open do not misfire
    const initialCtrl = inputController.readNormalizedController();
    prevPadButtonsRef.current = initialCtrl ? [...initialCtrl.buttons] : [];
    setDiag(inputController.getGamepadDiagnostics());

    const tick = (now: number) => {
      const ctrl = inputController.readNormalizedController();
      const access = inputController.getGamepadAccessStatus();
      setPadBlocked((prev) => (prev === access.blocked ? prev : access.blocked));

      if (now - lastDiagSampleMs > 350) {
        lastDiagSampleMs = now;
        setDiag(inputController.getGamepadDiagnostics());
      }

      if (ctrl && ctrl.connected) {
        const pressedArr = ctrl.buttons;
        const pressedIndices: GamepadButtonIndex[] = [];
        for (let i = 0; i < Math.min(18, pressedArr.length); i++) {
          if (pressedArr[i]) pressedIndices.push(i as GamepadButtonIndex);
        }

        // Capture live gamepad rebind if listening
        const target = listeningRef.current;
        if (target && target.kind === 'gamepad') {
          const captured = captureGamepadRebindInput(pressedArr, prevPadButtonsRef.current);
          if (captured) {
            const result = rebindGamepadAction(settingsRef.current, target.actionId, captured);
            inputController.setControlSettings(result.settings);
            setListening(null);
            const actionDef = CONTROL_ACTION_DEFS.find((d) => d.id === target.actionId);
            const bindingLabel = formatGamepadBinding(captured);
            if (result.clearedConflicts.length > 0) {
              const clearedNames = result.clearedConflicts
                .map((id) => CONTROL_ACTION_DEFS.find((d) => d.id === id)?.label ?? id)
                .join(', ');
              showNotice(
                `Bound ${actionDef?.label ?? target.actionId} to ${bindingLabel} (cleared from ${clearedNames}).`,
              );
            } else {
              showNotice(`Bound ${actionDef?.label ?? target.actionId} to ${bindingLabel}.`);
            }
          }
        }

        // No keyboard at hand: Circle backs out of recording a key
        if (target?.kind === 'keyboard' && pressedArr[1] && !prevPadButtonsRef.current[1]) {
          setListening(null);
        }

        prevPadButtonsRef.current = [...pressedArr];
        const nextLsX = Number((ctrl.axes[0] ?? 0).toFixed(1));
        const nextLsY = Number((ctrl.axes[1] ?? 0).toFixed(1));
        const nextRsX = Number((ctrl.axes[2] ?? 0).toFixed(1));
        const nextRsY = Number((ctrl.axes[3] ?? 0).toFixed(1));
        const nextName = ctrl.id || 'Standard Gamepad';
        const nextIsDualSense = ctrl.source === 'webhid' || isDualSenseGamepadId(nextName);

        setLivePad((prev) => {
          const sameButtons =
            prev.pressedIndices.length === pressedIndices.length &&
            prev.pressedIndices.every((v, i) => v === pressedIndices[i]);
          if (
            prev.connected &&
            prev.source === ctrl.source &&
            prev.name === nextName &&
            prev.lsX === nextLsX &&
            prev.lsY === nextLsY &&
            prev.rsX === nextRsX &&
            prev.rsY === nextRsY &&
            sameButtons
          ) {
            return prev;
          }
          return {
            connected: true,
            source: ctrl.source,
            name: nextName,
            isDualSense: nextIsDualSense,
            pressedIndices,
            lsX: nextLsX,
            lsY: nextLsY,
            rsX: nextRsX,
            rsY: nextRsY,
          };
        });
      } else {
        prevPadButtonsRef.current = [];
        setLivePad((prev) =>
          prev.connected
            ? {
                connected: false,
                source: 'none',
                name: '',
                isDualSense: false,
                pressedIndices: [],
                lsX: 0,
                lsY: 0,
                rsX: 0,
                rsY: 0,
              }
            : prev,
        );
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [open]);

  if (!open) return null;

  const updateSettings = (next: ControlSettings) => {
    inputController.setControlSettings(next);
  };

  const handleSelectPreset = (presetId: Exclude<ControlPresetId, 'custom'>) => {
    setListening(null);
    updateSettings(applyControlPreset(settings, presetId));
    showNotice(`Switched layout to ${CONTROL_PRESETS[presetId].name}.`);
  };

  const handleResetPreset = () => {
    const basePreset: Exclude<ControlPresetId, 'custom'> =
      settings.presetId === 'custom' ? 'ps5_action_brawler' : settings.presetId;
    setListening(null);
    updateSettings(applyControlPreset(settings, basePreset));
    showNotice(`Reset bindings to ${CONTROL_PRESETS[basePreset].name} defaults.`);
  };

  const handleStartGamepadListen = (actionId: ControlActionId) => {
    const existing = settings.bindings[actionId]?.gamepad;
    setManualModifier(
      existing && existing.modifier !== null && existing.modifier !== undefined
        ? String(existing.modifier)
        : '',
    );
    setManualButton(existing ? existing.button : 0);
    startListening({ actionId, kind: 'gamepad' });
  };

  const handleApplyManualGamepad = (actionId: ControlActionId) => {
    const modVal = manualModifier === '' ? null : (Number(manualModifier) as GamepadButtonIndex);
    if (modVal !== null && modVal === manualButton) {
      showNotice('Modifier and primary button must be different buttons.');
      return;
    }
    const nextBinding: GamepadBinding = { button: manualButton, modifier: modVal };
    const result = rebindGamepadAction(settings, actionId, nextBinding);
    updateSettings(result.settings);
    setListening(null);
    const actionDef = CONTROL_ACTION_DEFS.find((d) => d.id === actionId);
    const bindingLabel = formatGamepadBinding(nextBinding);
    if (result.clearedConflicts.length > 0) {
      const clearedNames = result.clearedConflicts
        .map((id) => CONTROL_ACTION_DEFS.find((d) => d.id === id)?.label ?? id)
        .join(', ');
      showNotice(
        `Bound ${actionDef?.label ?? actionId} to ${bindingLabel} (cleared from ${clearedNames}).`,
      );
    } else {
      showNotice(`Bound ${actionDef?.label ?? actionId} to ${bindingLabel}.`);
    }
  };

  const handleUnbindGamepad = (actionId: ControlActionId) => {
    const result = rebindGamepadAction(settings, actionId, null);
    updateSettings(result.settings);
    setListening(null);
    const actionDef = CONTROL_ACTION_DEFS.find((d) => d.id === actionId);
    showNotice(`Unbound PS5 button for ${actionDef?.label ?? actionId}.`);
  };

  const handleCopyJson = async () => {
    const json = exportControlSettingsJson(settings);
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(json);
      }
      setCopiedJson(true);
      showNotice('Copied controller layout JSON to clipboard.');
      window.setTimeout(() => setCopiedJson(false), 1800);
    } catch {
      setImportOpen(true);
      setImportText(json);
      showNotice('Clipboard unavailable — layout JSON placed in the box below.');
    }
  };

  const handleConnectWebHid = async () => {
    setConnectingHid(true);
    const res = await inputController.connectDualSenseWebHid();
    setConnectingHid(false);
    setDiag(inputController.getGamepadDiagnostics());
    if (res.ok) {
      showNotice(`Connected ${res.deviceName ?? 'PS5 DualSense'} directly via WebHID.`);
    } else if (res.error) {
      showNotice(res.error);
      setDiagOpen(true);
    }
  };

  const handleCopyDiagnostics = async () => {
    const snap = inputController.getGamepadDiagnostics();
    setDiag(snap);
    const text = JSON.stringify(snap, null, 2);
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      }
      setCopiedDiag(true);
      showNotice('Copied controller diagnostics to clipboard.');
      window.setTimeout(() => setCopiedDiag(false), 1800);
    } catch {
      showNotice('Clipboard blocked — view diagnostics below.');
    }
  };

  const handleImportJson = () => {
    const res = importControlSettingsJson(importText);
    if (!res.ok) {
      setImportError(res.error);
      return;
    }
    setImportError(null);
    setImportOpen(false);
    setImportText('');
    updateSettings(res.settings);
    showNotice('Imported controller layout JSON and saved.');
  };

  const visibleActions = CONTROL_ACTION_DEFS.filter((d) => d.category === activeCategory);
  const activePresetMeta =
    settings.presetId === 'custom' ? null : CONTROL_PRESETS[settings.presetId];

  return (
    <div
      data-testid="controls-remapper-modal"
      className="fixed inset-0 z-50 bg-[#050d17]/86 flex items-center justify-center p-3 sm:p-4 pointer-events-auto"
    >
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-label="Controls"
        className="nautical-panel rounded-xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden border border-[#d4a24c]/60 shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 border-b border-[#d4a24c]/25 bg-[#0c1a29]/90">
          <div className="flex items-center gap-2.5 min-w-0">
            <Gamepad2 className="w-5 h-5 text-[#4fd1c5] shrink-0" />
            <div className="min-w-0">
              <h2 className="font-display font-extrabold text-base sm:text-lg text-[#f7eed9] tracking-wide truncate">
                Controls
              </h2>
              <p className="text-xs text-[#b4cadb] truncate">
                {activePresetMeta
                  ? `${activePresetMeta.name} — ${activePresetMeta.summary}`
                  : 'Custom Layout — changes save automatically and apply immediately'}
              </p>
            </div>
          </div>
          <button
            type="button"
            data-testid="controls-close-top-btn"
            aria-label="Close Controls"
            onClick={onClose}
            className="w-8 h-8 rounded-md bg-[#122538] hover:bg-[#1c3752] border border-[#d4a24c]/30 text-[#d8cbb0] flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Live DualSense Telemetry Strip + Direct WebHID Pairing + Diagnostics */}
        {(() => {
          const iframeRestricted = padBlocked || Boolean(diag?.inIframe);
          return (
        <div
          data-testid="controls-live-tester"
          className="px-4 sm:px-5 py-2.5 bg-[#08131f] border-b border-[#d4a24c]/20 space-y-2 text-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <span
                className={`font-semibold whitespace-nowrap shrink-0 ${
                  livePad.connected
                    ? 'text-[#4fd1c5]'
                    : iframeRestricted
                      ? 'text-[#f4c96b]'
                      : 'text-[#9eb4c7]'
                }`}
              >
                {livePad.connected
                  ? livePad.source === 'webhid'
                    ? 'PS5 Direct (WebHID):'
                    : livePad.isDualSense
                      ? 'PS5 DualSense Connected:'
                      : 'Controller Connected:'
                  : iframeRestricted
                    ? 'Embedded preview blocks PS5:'
                    : 'Waiting for controller:'}
              </span>
              <span className="text-[#c7d8e6] truncate">
                {livePad.connected
                  ? livePad.name
                  : iframeRestricted
                    ? 'Chrome blocks USB/BT controller access inside iframes — open in a full tab.'
                    : 'Press any PS5 button, or pair directly via USB / BT.'}
              </span>
            </div>

            <div className="flex items-center gap-2 font-mono-num text-[11px] shrink-0">
              {livePad.connected ? (
                <>
                  <span className="text-[#9ec7d8]">
                    LS {livePad.lsX.toFixed(1)},{livePad.lsY.toFixed(1)}
                  </span>
                  <span className="text-[#9ec7d8]">
                    RS {livePad.rsX.toFixed(1)},{livePad.rsY.toFixed(1)}
                  </span>
                  <span className="text-[#f4c96b] font-bold">
                    {livePad.pressedIndices.length > 0
                      ? livePad.pressedIndices
                          .map((idx) => DUALSENSE_BUTTON_META[idx]?.glyph ?? `B${idx}`)
                          .join(' + ')
                      : 'Press buttons to test'}
                  </span>
                </>
              ) : (
                <>
                  {iframeRestricted && typeof window !== 'undefined' && (
                    <a
                      href={window.location.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      data-testid="controls-open-full-tab-link"
                      className="px-2.5 py-1 rounded bg-[#c84236] hover:bg-[#dc4e41] text-[#fff6e5] border border-[#f4c96b] font-sans font-semibold whitespace-nowrap"
                    >
                      Open Full Tab
                    </a>
                  )}
                  {!iframeRestricted && (
                    <button
                      type="button"
                      data-testid="controls-webhid-connect-btn"
                      disabled={connectingHid}
                      onClick={handleConnectWebHid}
                      className="px-2.5 py-1 rounded bg-[#1f6a64] hover:bg-[#27827b] text-[#e6fffb] border border-[#4fd1c5] font-sans font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-60"
                    >
                      <Plug className="w-3.5 h-3.5" />
                      <span>{connectingHid ? 'Pairing…' : 'Connect PS5 (USB / BT)'}</span>
                    </button>
                  )}
                </>
              )}
              <button
                type="button"
                data-testid="controls-diag-toggle-btn"
                onClick={() => {
                  setDiag(inputController.getGamepadDiagnostics());
                  setDiagOpen((v) => !v);
                }}
                className={`px-2 py-1 rounded font-sans font-semibold flex items-center gap-1 cursor-pointer border whitespace-nowrap ${
                  diagOpen
                    ? 'bg-[#1a3752] text-[#f4c96b] border-[#d4a24c]'
                    : 'bg-[#102234] text-[#9eb4c7] border-[#284059] hover:text-[#f7eed9]'
                }`}
              >
                <Wrench className="w-3 h-3" />
                <span>Debug</span>
              </button>
            </div>
          </div>

          {diagOpen && diag && (
            <div
              data-testid="controls-diagnostics-panel"
              className="rounded-md bg-[#050d17] border border-[#2e4861] p-2.5 text-[11px] font-mono-num text-[#c7d8e6] space-y-1.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-1 border-b border-[#1d3347]">
                <span className="font-sans font-semibold text-[#f4c96b]">
                  Live Controller Diagnostics
                </span>
                <div className="flex items-center gap-2">
                  {livePad.source !== 'webhid' && (
                    <button
                      type="button"
                      onClick={handleConnectWebHid}
                      className="px-2 py-0.5 rounded bg-[#15344b] hover:bg-[#1e4969] text-[#4fd1c5] border border-[#4fd1c5]/50 font-sans font-semibold cursor-pointer"
                    >
                      Pair via WebHID
                    </button>
                  )}
                  <button
                    type="button"
                    data-testid="controls-copy-diag-btn"
                    onClick={handleCopyDiagnostics}
                    className="px-2 py-0.5 rounded bg-[#102234] hover:bg-[#18324c] text-[#e5d8bc] border border-[#2e4861] font-sans font-semibold cursor-pointer"
                  >
                    {copiedDiag ? 'Copied' : 'Copy Debug'}
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-0.5">
                <div>
                  Context:{' '}
                  <span className={diag.secureContext ? 'text-[#4fd1c5]' : 'text-[#ff8a80]'}>
                    {diag.secureContext ? 'HTTPS Secure' : 'Insecure HTTP (blocks controllers)'}
                  </span>{' '}
                  · {diag.inIframe ? 'Embedded iframe' : 'Top-level tab'}
                </div>
                <div>
                  Active Source:{' '}
                  <span className="text-[#f4c96b]">{diag.activeSource}</span>
                  {diag.activeControllerId ? ` (${diag.activeControllerId})` : ''}
                </div>
                <div>
                  Browser Gamepad API:{' '}
                  {diag.gamepadApiBlocked ? (
                    <span className="text-[#ff8a80]">Blocked ({diag.gamepadApiError})</span>
                  ) : diag.hasGamepadApi ? (
                    <span>
                      Ready · {diag.rawSlots.length} slot(s) · {diag.gamepadEventsSeen} connect event(s)
                    </span>
                  ) : (
                    <span className="text-[#ff8a80]">Unavailable in this browser</span>
                  )}
                </div>
                <div>
                  WebHID Direct PS5:{' '}
                  <span className={diag.webHid.supported ? 'text-[#4fd1c5]' : 'text-[#f4c96b]'}>
                    {diag.webHid.supported
                      ? diag.webHid.connected
                        ? `Connected (${diag.webHid.deviceName}, ${diag.webHid.packetCount} pkts)`
                        : 'Supported — click Connect PS5 (USB / BT)'
                      : 'Unsupported (use Chrome/Edge/Arc/Brave)'}
                  </span>
                </div>
              </div>
              {diag.rawSlots.length > 0 ? (
                <div className="text-[10.5px] text-[#9ec7d8] pt-0.5">
                  Slots:{' '}
                  {diag.rawSlots
                    .map(
                      (s) =>
                        `[${s.index}] ${s.id} | map=${s.mapping} | ${s.buttons}b/${s.axes}a`,
                    )
                    .join(' ; ')}
                </div>
              ) : (
                <div className="text-[10.5px] text-[#8da7bd] pt-0.5">
                  Browser Gamepad API sees 0 slots. Common fixes: click Connect PS5 (USB / BT) above, disable Brave Shields, close Steam/DS4Windows grabbing the DualSense, or test in Chrome/Edge.
                </div>
              )}
              {diag.webHid.error && (
                <div className="text-[10.5px] text-[#ff8a80]">
                  WebHID note: {diag.webHid.error}
                </div>
              )}
            </div>
          )}
        </div>
          );
        })()}

        {/* Presets, HUD Icon Mode & Stick Tuning */}
        <div className="px-4 sm:px-5 py-3 border-b border-[#d4a24c]/20 bg-[#0d1d2d]/70 space-y-2.5">
          {/* Row 1: PS5 Layout Presets */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] uppercase tracking-wider font-semibold text-[#d4a24c] mr-1">
                PS5 Preset
              </span>
              {PRESET_LIST.map((pid) => {
                const isSelected = settings.presetId === pid;
                return (
                  <button
                    key={pid}
                    type="button"
                    data-testid={`preset-btn-${pid}`}
                    onClick={() => handleSelectPreset(pid)}
                    className={`px-2.5 py-1 rounded text-xs font-semibold cursor-pointer border transition-colors whitespace-nowrap shrink-0 ${
                      isSelected
                        ? 'bg-[#c84236] text-[#fff6e5] border-[#f4c96b]'
                        : 'bg-[#112437] text-[#d8cbb0] border-[#2e4861] hover:border-[#d4a24c]/70'
                    }`}
                  >
                    {CONTROL_PRESETS[pid].name}
                  </button>
                );
              })}
              {settings.presetId === 'custom' && (
                <span
                  data-testid="preset-custom-label"
                  className="px-2 py-1 rounded text-[11px] font-semibold bg-[#243952] text-[#f4c96b] border border-[#f4c96b]/50 whitespace-nowrap shrink-0"
                >
                  Custom
                </span>
              )}
            </div>

            <button
              type="button"
              data-testid="controls-reset-btn"
              onClick={handleResetPreset}
              className="px-2.5 py-1 rounded text-xs font-semibold bg-[#13283d] hover:bg-[#1c3854] text-[#e5d8bc] border border-[#d4a24c]/35 flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5 text-[#f4c96b]" />
              <span>Reset Preset</span>
            </button>
          </div>

          {/* Row 2: HUD Prompt Mode + Stick/Camera Tuning */}
          <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2 pt-2 border-t border-[#d4a24c]/15 text-xs">
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] uppercase tracking-wider font-semibold text-[#9eb4c7] mr-1">
                HUD Prompts
              </span>
              {(
                [
                  ['auto', 'Auto'],
                  ['ps5', 'PS5 Icons'],
                  ['keyboard', 'Keyboard'],
                ] as ReadonlyArray<[InputPromptMode, string]>
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  data-testid={`prompt-mode-${mode}`}
                  onClick={() => updateSettings({ ...settings, promptMode: mode })}
                  className={`px-2 py-1 rounded text-[11px] font-semibold cursor-pointer border transition-colors whitespace-nowrap shrink-0 ${
                    settings.promptMode === mode
                      ? 'bg-[#1f6a64] text-[#e6fffb] border-[#4fd1c5]'
                      : 'bg-[#102234] text-[#9eb4c7] border-[#284059] hover:text-[#f7eed9]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <label className="flex items-center gap-2 text-[11px] text-[#c7d8e6] whitespace-nowrap">
                <span>Deadzone</span>
                <input
                  type="range"
                  data-testid="controls-deadzone-slider"
                  min={0.08}
                  max={0.35}
                  step={0.01}
                  value={settings.stickDeadzone}
                  onChange={(e) =>
                    updateSettings({
                      ...settings,
                      stickDeadzone: Number(e.target.value),
                    })
                  }
                  className="w-20 accent-[#4fd1c5] cursor-pointer"
                />
                <span className="font-mono-num text-[#f4c96b] w-8">
                  {Math.round(settings.stickDeadzone * 100)}%
                </span>
              </label>

              <label className="flex items-center gap-2 text-[11px] text-[#c7d8e6] whitespace-nowrap">
                <span>Camera</span>
                <input
                  type="range"
                  data-testid="controls-sensitivity-slider"
                  min={0.5}
                  max={2.5}
                  step={0.1}
                  value={settings.cameraSensitivity}
                  onChange={(e) =>
                    updateSettings({
                      ...settings,
                      cameraSensitivity: Number(e.target.value),
                    })
                  }
                  className="w-20 accent-[#4fd1c5] cursor-pointer"
                />
                <span className="font-mono-num text-[#f4c96b] w-8">
                  {settings.cameraSensitivity.toFixed(1)}×
                </span>
              </label>

              <button
                type="button"
                data-testid="controls-invert-y-btn"
                onClick={() =>
                  updateSettings({ ...settings, invertLookY: !settings.invertLookY })
                }
                className={`px-2 py-1 rounded text-[11px] font-semibold cursor-pointer border whitespace-nowrap shrink-0 ${
                  settings.invertLookY
                    ? 'bg-[#6b4616] text-[#fff4d4] border-[#f4c96b]'
                    : 'bg-[#102234] text-[#9eb4c7] border-[#284059] hover:text-[#f7eed9]'
                }`}
              >
                Invert Y: {settings.invertLookY ? 'ON' : 'OFF'}
              </button>
            </div>
          </div>
        </div>

        {/* Category Tabs + Optional Status Feedback */}
        <div className="px-4 sm:px-5 pt-2.5 pb-2 border-b border-[#d4a24c]/20 flex flex-wrap items-center justify-between gap-2 bg-[#0a1724]">
          <div className="flex items-center gap-1.5">
            {CATEGORY_TABS.map((tab) => {
              const active = activeCategory === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  data-testid={`controls-tab-${tab.id}`}
                  onClick={() => {
                    setActiveCategory(tab.id);
                    setListening(null);
                  }}
                  className={`px-3 py-1.5 rounded-md text-xs font-bold uppercase tracking-wider cursor-pointer border transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#1a3752] text-[#f4c96b] border-[#d4a24c]'
                      : 'bg-transparent text-[#9eb4c7] border-transparent hover:text-[#f7eed9] hover:bg-[#12263a]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {statusNotice && (
            <div
              data-testid="controls-status-notice"
              className="text-[11px] text-[#4fd1c5] font-medium truncate max-w-[360px]"
            >
              {statusNotice}
            </div>
          )}
        </div>

        {/* Action Binding List */}
        <div className="flex-1 overflow-y-auto nautical-scroll px-4 sm:px-5 py-2.5 bg-[#091420]/95">
          {/* Column Header */}
          <div className="grid grid-cols-[1fr_132px_116px] sm:grid-cols-[1fr_160px_132px] gap-2 pb-1.5 mb-1.5 border-b border-[#d4a24c]/20 text-[10px] uppercase tracking-wider text-[#9eb4c7] font-semibold">
            <div>Action</div>
            <div className="flex items-center gap-1 justify-center">
              <Gamepad2 className="w-3.5 h-3.5 text-[#4fd1c5]" />
              <span>PS5 DualSense</span>
            </div>
            <div className="flex items-center gap-1 justify-center">
              <Keyboard className="w-3.5 h-3.5 text-[#f4c96b]" />
              <span>Keyboard</span>
            </div>
          </div>

          <div className="divide-y divide-[#d4a24c]/12">
            {visibleActions.map((def) => {
              const entry = settings.bindings[def.id];
              const isGpListening =
                listening?.actionId === def.id && listening.kind === 'gamepad';
              const isKbListening =
                listening?.actionId === def.id && listening.kind === 'keyboard';

              return (
                <div key={def.id} className="py-2">
                  <div className="grid grid-cols-[1fr_132px_116px] sm:grid-cols-[1fr_160px_132px] gap-2 items-center">
                    <div className="min-w-0 pr-2">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs sm:text-[13px] font-bold text-[#f7eed9] truncate">
                          {def.label}
                        </span>
                        {def.supportsHold && (
                          <span className="text-[9.5px] font-mono-num uppercase text-[#9ec7d8]">
                            Hold
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-[#8da7bd] truncate">
                        {def.description}
                      </div>
                    </div>

                    {/* PS5 DualSense Rebind Button */}
                    <button
                      type="button"
                      data-testid={`rebind-gp-${def.id}`}
                      data-autofocus={lastRecordedCell === `gamepad-${def.id}`}
                      onClick={() =>
                        isGpListening ? setListening(null) : handleStartGamepadListen(def.id)
                      }
                      className={`h-8 px-2.5 rounded-md font-mono-num text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap truncate ${
                        isGpListening
                          ? 'bg-[#174845] text-[#e6fffb] border-[#4fd1c5]'
                          : 'bg-[#102235] hover:bg-[#19334d] border-[#2e4963] hover:border-[#4fd1c5]/70'
                      }`}
                    >
                      {isGpListening ? (
                        'Press PS5 button…'
                      ) : (
                        <span className={getButtonColorClass(entry?.gamepad ?? null)}>
                          {formatGamepadBinding(entry?.gamepad ?? null)}
                        </span>
                      )}
                    </button>

                    {/* Keyboard Rebind Button */}
                    <button
                      type="button"
                      data-testid={`rebind-kb-${def.id}`}
                      data-autofocus={lastRecordedCell === `keyboard-${def.id}`}
                      onClick={() =>
                        isKbListening
                          ? setListening(null)
                          : startListening({ actionId: def.id, kind: 'keyboard' })
                      }
                      className={`h-8 px-2.5 rounded-md font-mono-num text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap truncate ${
                        isKbListening
                          ? 'bg-[#6b4616] text-[#fff6e5] border-[#f4c96b]'
                          : 'bg-[#102235] hover:bg-[#19334d] text-[#f5ebd6] border-[#2e4963] hover:border-[#f4c96b]/70'
                      }`}
                    >
                      {isKbListening
                        ? 'Press key…'
                        : formatKeyboardCode(entry?.keyboard ?? '')}
                    </button>
                  </div>

                  {/* Inline Live Capture & Manual PS5 Picker when listening for PS5 button */}
                  {isGpListening && (
                    <div
                      data-testid="controls-manual-ps5-picker"
                      className="mt-2 px-3 py-2 rounded-md bg-[#0e2234] border border-[#4fd1c5]/45 flex flex-wrap items-center justify-between gap-2 text-[11px]"
                    >
                      <span className="text-[#c9f5ef]">
                        Press any DualSense button (or hold L1/R1/L2/R2 + button for a chord), or pick manually:
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <select
                          aria-label="Chord Modifier"
                          data-testid="manual-ps5-modifier-select"
                          value={manualModifier}
                          onChange={(e) => setManualModifier(e.target.value)}
                          className="h-7 px-2 rounded bg-[#091522] text-[#f7eed9] border border-[#2e4963] text-xs"
                        >
                          {MODIFIER_INDICES.map((m) => (
                            <option key={m.value} value={m.value}>
                              {m.label}
                            </option>
                          ))}
                        </select>
                        <select
                          aria-label="PS5 Button"
                          data-testid="manual-ps5-button-select"
                          value={manualButton}
                          onChange={(e) =>
                            setManualButton(Number(e.target.value) as GamepadButtonIndex)
                          }
                          className="h-7 px-2 rounded bg-[#091522] text-[#f7eed9] border border-[#2e4963] text-xs"
                        >
                          {ALL_DUALSENSE_INDICES.map((idx) => {
                            const meta = DUALSENSE_BUTTON_META[idx];
                            return (
                              <option key={idx} value={idx}>
                                {meta.glyph} ({meta.name})
                              </option>
                            );
                          })}
                        </select>
                        <button
                          type="button"
                          data-testid="manual-ps5-apply-btn"
                          onClick={() => handleApplyManualGamepad(def.id)}
                          className="h-7 px-2.5 rounded bg-[#1f6a64] hover:bg-[#27827b] text-[#e6fffb] font-semibold border border-[#4fd1c5] cursor-pointer whitespace-nowrap"
                        >
                          Apply
                        </button>
                        <button
                          type="button"
                          data-testid="manual-ps5-unbind-btn"
                          onClick={() => handleUnbindGamepad(def.id)}
                          className="h-7 px-2 rounded bg-[#331a20] hover:bg-[#4a252e] text-[#ffb8b0] font-semibold border border-[#c84236]/60 cursor-pointer whitespace-nowrap"
                        >
                          Unbind
                        </button>
                        <button
                          type="button"
                          onClick={() => setListening(null)}
                          className="h-7 px-2 rounded bg-[#122436] hover:bg-[#1c354f] text-[#9eb4c7] font-semibold border border-[#2e4963] cursor-pointer whitespace-nowrap"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Optional Import JSON Drawer */}
        {importOpen && (
          <div
            data-testid="controls-import-drawer"
            className="px-4 sm:px-5 py-3 bg-[#0a1826] border-t border-[#d4a24c]/25 space-y-2"
          >
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#f4c96b]">
                Paste Control Layout JSON
              </span>
              {importError && <span className="text-[#ff8a80]">{importError}</span>}
            </div>
            <textarea
              data-testid="controls-import-textarea"
              value={importText}
              onChange={(e) => {
                setImportText(e.target.value);
                setImportError(null);
              }}
              rows={3}
              placeholder='{"presetId":"custom","bindings":{...}}'
              className="w-full rounded-md bg-[#060f19] border border-[#2e4963] p-2 font-mono-num text-[11px] text-[#e5edf5] focus:outline-none focus:border-[#4fd1c5]"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={closeImport}
                className="px-3 py-1 rounded text-xs font-semibold bg-[#122436] text-[#9eb4c7] border border-[#2e4963] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                data-testid="controls-import-apply-btn"
                onClick={handleImportJson}
                className="px-3 py-1 rounded text-xs font-bold bg-[#1f6a64] hover:bg-[#27827b] text-[#e6fffb] border border-[#4fd1c5] cursor-pointer"
              >
                Apply JSON
              </button>
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="px-4 sm:px-5 py-3 border-t border-[#d4a24c]/25 bg-[#0c1a29]/95 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              data-testid="controls-copy-json-btn"
              onClick={handleCopyJson}
              className="px-3 py-1.5 rounded-md text-xs font-semibold bg-[#13283d] hover:bg-[#1c3854] text-[#e5d8bc] border border-[#d4a24c]/35 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              {copiedJson ? (
                <Check className="w-3.5 h-3.5 text-[#4fd1c5]" />
              ) : (
                <Copy className="w-3.5 h-3.5 text-[#9ec7d8]" />
              )}
              <span>{copiedJson ? 'Copied' : 'Copy JSON'}</span>
            </button>
            <button
              type="button"
              data-testid="controls-import-toggle-btn"
              onClick={() => setImportOpen((v) => !v)}
              className="px-3 py-1.5 rounded-md text-xs font-semibold bg-[#13283d] hover:bg-[#1c3854] text-[#e5d8bc] border border-[#d4a24c]/35 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5 text-[#f4c96b]" />
              <span>Import JSON</span>
            </button>
          </div>

          <button
            type="button"
            data-testid="controls-close-btn"
            onClick={onClose}
            className="px-5 py-1.5 rounded-md font-display font-bold text-xs uppercase tracking-wider bg-[#c84236] hover:bg-[#dc4e41] text-[#fff6e5] border border-[#f2cf72] cursor-pointer whitespace-nowrap"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
