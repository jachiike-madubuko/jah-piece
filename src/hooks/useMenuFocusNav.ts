import { useEffect, useRef, RefObject } from 'react';
import { inputController } from '../game/input';
import { soundFx } from '../game/audio';

export interface UseMenuFocusNavOptions {
  /** Whether this menu/modal is currently open and owns focus. */
  active: boolean;
  /** Container ref enclosing focusable controls. */
  containerRef: RefObject<HTMLElement | null>;
  /** Called on Cancel/Back (Escape or PS5 Circle). */
  onCancel?: () => void;
  /** Called on PS5 L1 / Keyboard Q or '[' (previous top section). */
  onPrevPage?: () => void;
  /** Called on PS5 R1 / Keyboard E or ']' (next top section). */
  onNextPage?: () => void;
  /** Called on PS5 L2 / Right Stick Left (previous category sub-tab). */
  onPrevSubTab?: () => void;
  /** Called on PS5 R2 / Right Stick Right (next category sub-tab). */
  onNextSubTab?: () => void;
  /** Called on PS5 Square / Keyboard F (secondary contextual action). */
  onSquare?: () => void;
  /** Called on PS5 Triangle / Keyboard R (sort / toggle filter). */
  onTriangle?: () => void;
  /** Called on PS5 Options (toggle/close menu). */
  onOptions?: () => void;
  /** Called on PS5 Touchpad / Create (jump to World Map or toggle). */
  onTouchpad?: () => void;
  /** Optional directional override (return true if handled internally, e.g. 2D item grid). */
  onDirection?: (dir: 'up' | 'down' | 'left' | 'right') => boolean;
  /** Optional confirm override (return true if handled internally). */
  onConfirm?: () => boolean;
  /** Layout flow: vertical list, horizontal row, or 2D grid (uses bounding-box spatial nav). */
  orientation?: 'vertical' | 'horizontal' | 'grid';
  /** Automatically move focus into the container when `active` becomes true. Defaults to true. */
  autoFocus?: boolean;
  /** Trap Tab cycling inside container. Defaults to true. */
  trapFocus?: boolean;
}

const FOCUSABLE_SELECTOR = [
  'button:not([disabled]):not([data-focus-skip="true"])',
  '[href]:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"]):not([disabled])',
].join(', ');

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  const nodes = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
  return nodes.filter((el) => {
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0 && window.getComputedStyle(el).visibility !== 'hidden';
  });
}

function findSpatialNeighbor(
  items: HTMLElement[],
  current: HTMLElement,
  dir: 'up' | 'down' | 'left' | 'right',
): HTMLElement | null {
  if (items.length <= 1) return current;
  const curRect = current.getBoundingClientRect();
  const cx = curRect.left + curRect.width / 2;
  const cy = curRect.top + curRect.height / 2;

  let best: HTMLElement | null = null;
  let bestScore = Infinity;

  for (const el of items) {
    if (el === current) continue;
    const r = el.getBoundingClientRect();
    const tx = r.left + r.width / 2;
    const ty = r.top + r.height / 2;
    const dx = tx - cx;
    const dy = ty - cy;

    if (dir === 'up' && dy >= -4) continue;
    if (dir === 'down' && dy <= 4) continue;
    if (dir === 'left' && dx >= -4) continue;
    if (dir === 'right' && dx <= 4) continue;

    const primary = dir === 'up' || dir === 'down' ? Math.abs(dy) : Math.abs(dx);
    const cross = dir === 'up' || dir === 'down' ? Math.abs(dx) : Math.abs(dy);
    const score = primary + cross * 2.2;
    if (score < bestScore) {
      bestScore = score;
      best = el;
    }
  }

  return best;
}

/**
 * Shared mouse-free Keyboard + PS5 DualSense directional focus & menu-chord manager.
 * Supports D-Pad/Left-Stick/Arrows, Cross/Enter, Circle/Esc, L1/R1 pages, L2/R2/R-Stick sub-tabs,
 * Square/Triangle contextual actions, Options close, and Touchpad map jumps.
 */
export function useMenuFocusNav({
  active,
  containerRef,
  onCancel,
  onPrevPage,
  onNextPage,
  onPrevSubTab,
  onNextSubTab,
  onSquare,
  onTriangle,
  onOptions,
  onTouchpad,
  onDirection,
  onConfirm,
  orientation = 'grid',
  autoFocus = true,
  trapFocus = true,
}: UseMenuFocusNavOptions) {
  const prevFocusedRef = useRef<HTMLElement | null>(null);
  const cbRef = useRef({
    onCancel,
    onPrevPage,
    onNextPage,
    onPrevSubTab,
    onNextSubTab,
    onSquare,
    onTriangle,
    onOptions,
    onTouchpad,
    onDirection,
    onConfirm,
  });
  cbRef.current = {
    onCancel,
    onPrevPage,
    onNextPage,
    onPrevSubTab,
    onNextSubTab,
    onSquare,
    onTriangle,
    onOptions,
    onTouchpad,
    onDirection,
    onConfirm,
  };

  useEffect(() => {
    if (!active) return;

    const container = containerRef.current;
    if (!container) return;

    inputController.syncMenuNavBaseline();
    prevFocusedRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const focusInitial = () => {
      const items = getFocusableElements(container);
      if (items.length === 0) return;
      // Returning from a dialog that already handed focus back to its opener: keep the highlight there
      if (items.includes(document.activeElement as HTMLElement)) return;
      const preferred =
        items.find((el) => el.dataset.autofocus === 'true') ??
        items.find((el) => el.dataset.start === 'true') ??
        items[0];
      preferred?.focus({ preventScroll: false });
    };

    const initTimer = autoFocus ? window.requestAnimationFrame(focusInitial) : 0;

    const moveFocus = (dir: 'up' | 'down' | 'left' | 'right') => {
      if (cbRef.current.onDirection?.(dir)) {
        soundFx.playUiFocus();
        return;
      }

      const items = getFocusableElements(container);
      if (items.length === 0) return;
      const activeEl = document.activeElement as HTMLElement | null;
      const idx = activeEl ? items.indexOf(activeEl) : -1;

      if (idx === -1) {
        items[0].focus();
        soundFx.playUiFocus();
        return;
      }

      let next: HTMLElement | null = null;
      if (orientation === 'grid') {
        next = findSpatialNeighbor(items, items[idx], dir);
      }

      if (!next) {
        if (dir === 'down' || dir === 'right') {
          next = items[(idx + 1) % items.length];
        } else {
          next = items[(idx - 1 + items.length) % items.length];
        }
      }

      if (next && next !== activeEl) {
        next.focus({ preventScroll: false });
        next.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        soundFx.playUiFocus();
      }
    };

    const triggerFocused = () => {
      if (cbRef.current.onConfirm?.()) {
        soundFx.playUiConfirm();
        return;
      }
      const items = getFocusableElements(container);
      const activeEl = document.activeElement as HTMLElement | null;
      const target = activeEl && container.contains(activeEl) ? activeEl : items[0];
      if (target) {
        soundFx.playUiConfirm();
        target.click();
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (!active) return;
      const target = e.target as HTMLElement | null;
      const isTextInput =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') &&
        (target as HTMLInputElement).type !== 'button';

      if (e.code === 'Escape' && cbRef.current.onCancel) {
        e.preventDefault();
        e.stopPropagation();
        soundFx.playUiCancel();
        cbRef.current.onCancel();
        return;
      }

      if (isTextInput) return;

      if ((e.code === 'KeyQ' || e.code === 'BracketLeft') && cbRef.current.onPrevPage) {
        e.preventDefault();
        soundFx.playUiFocus();
        cbRef.current.onPrevPage();
        return;
      }
      if ((e.code === 'KeyE' || e.code === 'BracketRight') && cbRef.current.onNextPage) {
        e.preventDefault();
        soundFx.playUiFocus();
        cbRef.current.onNextPage();
        return;
      }
      if (e.code === 'KeyR' && cbRef.current.onTriangle) {
        e.preventDefault();
        soundFx.playUiFocus();
        cbRef.current.onTriangle();
        return;
      }
      if (e.code === 'KeyF' && cbRef.current.onSquare) {
        e.preventDefault();
        soundFx.playUiConfirm();
        cbRef.current.onSquare();
        return;
      }

      if (e.code === 'Tab' && trapFocus) {
        const items = getFocusableElements(container);
        if (items.length === 0) return;
        const idx = target ? items.indexOf(target) : -1;
        e.preventDefault();
        const nextIdx = e.shiftKey
          ? (idx <= 0 ? items.length - 1 : idx - 1)
          : (idx + 1) % items.length;
        items[nextIdx]?.focus();
        soundFx.playUiFocus();
        return;
      }

      if (e.code === 'ArrowUp') {
        e.preventDefault();
        moveFocus('up');
      } else if (e.code === 'ArrowDown') {
        e.preventDefault();
        moveFocus('down');
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        moveFocus('left');
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        moveFocus('right');
      }
    };

    window.addEventListener('keydown', onKeyDown, true);

    // Full PS5 DualSense / Gamepad Menu polling loop
    let rafId = 0;
    const pollGamepad = () => {
      const nav = inputController.pollMenuNav();
      if (nav) {
        if (nav === 'up' || nav === 'down' || nav === 'left' || nav === 'right') {
          moveFocus(nav);
        } else if (nav === 'confirm') {
          triggerFocused();
        } else if (nav === 'cancel' && cbRef.current.onCancel) {
          soundFx.playUiCancel();
          cbRef.current.onCancel();
        } else if (nav === 'prevPage' && cbRef.current.onPrevPage) {
          soundFx.playUiFocus();
          cbRef.current.onPrevPage();
        } else if (nav === 'nextPage' && cbRef.current.onNextPage) {
          soundFx.playUiFocus();
          cbRef.current.onNextPage();
        } else if (nav === 'prevSubTab' && cbRef.current.onPrevSubTab) {
          soundFx.playUiFocus();
          cbRef.current.onPrevSubTab();
        } else if (nav === 'nextSubTab' && cbRef.current.onNextSubTab) {
          soundFx.playUiFocus();
          cbRef.current.onNextSubTab();
        } else if (nav === 'square' && cbRef.current.onSquare) {
          soundFx.playUiConfirm();
          cbRef.current.onSquare();
        } else if (nav === 'triangle' && cbRef.current.onTriangle) {
          soundFx.playUiFocus();
          cbRef.current.onTriangle();
        } else if (nav === 'options' && cbRef.current.onOptions) {
          soundFx.playUiCancel();
          cbRef.current.onOptions();
        } else if (nav === 'touchpad' && cbRef.current.onTouchpad) {
          soundFx.playUiFocus();
          cbRef.current.onTouchpad();
        }
      }
      rafId = window.requestAnimationFrame(pollGamepad);
    };
    rafId = window.requestAnimationFrame(pollGamepad);

    return () => {
      if (initTimer) window.cancelAnimationFrame(initTimer);
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown, true);
      if (prevFocusedRef.current && document.body.contains(prevFocusedRef.current)) {
        prevFocusedRef.current.focus({ preventScroll: true });
      }
    };
  }, [active, containerRef, orientation, autoFocus, trapFocus]);
}
