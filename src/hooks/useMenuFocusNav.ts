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
 * Shared mouse-free Keyboard + PS5 DualSense directional focus manager.
 * Guarantees default focus on open, visual-layout-matched directional nav,
 * consistent Confirm (Enter/Cross) & Cancel (Esc/Circle), and zero focus traps.
 */
export function useMenuFocusNav({
  active,
  containerRef,
  onCancel,
  orientation = 'grid',
  autoFocus = true,
  trapFocus = true,
}: UseMenuFocusNavOptions) {
  const prevFocusedRef = useRef<HTMLElement | null>(null);
  const onCancelRef = useRef(onCancel);
  onCancelRef.current = onCancel;

  useEffect(() => {
    if (!active) return;

    const container = containerRef.current;
    if (!container) return;

    prevFocusedRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const focusInitial = () => {
      const items = getFocusableElements(container);
      if (items.length === 0) return;
      const preferred =
        items.find((el) => el.dataset.autofocus === 'true') ??
        items.find((el) => el.dataset.start === 'true') ??
        items[0];
      preferred?.focus({ preventScroll: false });
    };

    const initTimer = autoFocus ? window.requestAnimationFrame(focusInitial) : 0;

    const moveFocus = (dir: 'up' | 'down' | 'left' | 'right') => {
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
        target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') && (target as HTMLInputElement).type !== 'button';

      if (e.code === 'Escape' && onCancelRef.current) {
        e.preventDefault();
        e.stopPropagation();
        soundFx.playUiCancel();
        onCancelRef.current();
        return;
      }

      if (isTextInput) return;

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

    // PS5 DualSense / Gamepad D-pad + Left Stick + Cross/Circle polling loop
    let rafId = 0;
    const pollGamepad = () => {
      const nav = inputController.pollMenuNav();
      if (nav) {
        if (nav === 'up' || nav === 'down' || nav === 'left' || nav === 'right') {
          moveFocus(nav);
        } else if (nav === 'confirm') {
          triggerFocused();
        } else if (nav === 'cancel' && onCancelRef.current) {
          soundFx.playUiCancel();
          onCancelRef.current();
        }
      }
      rafId = window.requestAnimationFrame(pollGamepad);
    };
    rafId = window.requestAnimationFrame(pollGamepad);

    return () => {
      if (initTimer) window.cancelAnimationFrame(initTimer);
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown, true);
      // Restore focus cleanly if previous element is still connected and not inside a hidden tree
      if (prevFocusedRef.current && document.body.contains(prevFocusedRef.current)) {
        prevFocusedRef.current.focus({ preventScroll: true });
      }
    };
  }, [active, containerRef, orientation, autoFocus, trapFocus]);
}
