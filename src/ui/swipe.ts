import { useRef, useState } from 'preact/hooks';
import { GESTURE_KEY } from '../state/storage';

/** Whether the visitor already used the gesture (the hint is then left out). */
export function gestureKnown(storage: Pick<Storage, 'getItem'> | null = safeStorage()): boolean {
  try {
    return storage?.getItem(GESTURE_KEY) === '1';
  } catch {
    return false;
  }
}

function rememberGesture(): void {
  try {
    safeStorage()?.setItem(GESTURE_KEY, '1');
  } catch {
    // Private browsing: the hint simply stays.
  }
}

function safeStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/**
 * Swipe a card sideways to act (right: done, left: later). A shortcut only: every swipe has a
 * button that does the same (WCAG 2.5.1 and 2.5.7). Vertical scrolling stays free
 * (touch-action: pan-y on the card); a short or mostly vertical move does nothing.
 */

/** Distance (px) past which releasing triggers the action. */
export const SWIPE_TRIGGER_PX = 96;
/** Movement (px) before deciding whether the gesture is horizontal. */
const SLOP_PX = 10;

export type SwipeSide = 'left' | 'right' | null;

export interface Swipe<T extends HTMLElement> {
  /** The card that moves (its transform is set directly: no re-render per finger move). */
  readonly ref: { current: T | null };
  /** Side shown behind the card (changes a few times per gesture, not on every move). */
  readonly side: SwipeSide;
  /** A horizontal drag is under way (set once per gesture). */
  readonly dragging: boolean;
  readonly handlers: {
    onPointerDown: (e: PointerEvent) => void;
    onPointerMove: (e: PointerEvent) => void;
    onPointerUp: (e: PointerEvent) => void;
    onPointerCancel: () => void;
  };
}

/** Pure decision on release: which side was chosen, if any. */
export function swipeSide(dx: number, canLeft: boolean, canRight: boolean): 'left' | 'right' | null {
  if (dx >= SWIPE_TRIGGER_PX && canRight) return 'right';
  if (dx <= -SWIPE_TRIGGER_PX && canLeft) return 'left';
  return null;
}

/** Side to reveal behind the card while it moves (24 px of dead zone). */
export function revealSide(dx: number): SwipeSide {
  return dx > 24 ? 'right' : dx < -24 ? 'left' : null;
}

export function useSwipe<T extends HTMLElement>(onLeft: (() => void) | null, onRight: (() => void) | null): Swipe<T> {
  const ref = useRef<T>(null);
  const start = useRef<{ x: number; y: number; id: number; horizontal: boolean | null } | null>(null);
  const frame = useRef(0);
  const [side, setSide] = useState<SwipeSide>(null);
  const [dragging, setDragging] = useState(false);

  const place = (dx: number) => {
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      const el = ref.current;
      if (!el) return;
      el.style.transform = dx === 0 ? '' : `translateX(${dx}px) rotate(${dx / 40}deg)`;
    });
  };

  const reset = () => {
    start.current = null;
    place(0);
    setSide(null);
    setDragging(false);
  };

  return {
    ref,
    side,
    dragging,
    handlers: {
      onPointerDown: (e) => {
        if (e.button !== 0 || (!onLeft && !onRight)) return;
        // Never start on a control: buttons, fields and links keep their own behaviour.
        const target = e.target as Element | null;
        if (target?.closest('button, a, input, select, textarea, label')) return;
        start.current = { x: e.clientX, y: e.clientY, id: e.pointerId, horizontal: null };
      },
      onPointerMove: (e) => {
        const s = start.current;
        if (!s || s.id !== e.pointerId) return;
        const mx = e.clientX - s.x;
        const my = e.clientY - s.y;
        if (s.horizontal === null) {
          if (Math.abs(mx) < SLOP_PX && Math.abs(my) < SLOP_PX) return;
          s.horizontal = Math.abs(mx) > Math.abs(my) * 1.5;
          if (!s.horizontal) {
            start.current = null;
            return;
          }
          setDragging(true);
          // A drag that started on text must not leave it selected (a second drag would then
          // start a native drag-and-drop and be cancelled).
          window.getSelection()?.removeAllRanges();
          try {
            (e.currentTarget as Element).setPointerCapture(e.pointerId);
          } catch {
            // Capture is a comfort only.
          }
        }
        // Resist on a side with no action.
        const blocked = (mx > 0 && !onRight) || (mx < 0 && !onLeft);
        const dx = blocked ? mx / 6 : mx;
        place(dx);
        const next = revealSide(dx);
        if (next !== side) setSide(next);
      },
      onPointerUp: (e) => {
        const s = start.current;
        if (!s || s.id !== e.pointerId) return reset();
        const chosen = s.horizontal ? swipeSide(e.clientX - s.x, onLeft !== null, onRight !== null) : null;
        reset();
        if (chosen) rememberGesture();
        if (chosen === 'right') onRight?.();
        if (chosen === 'left') onLeft?.();
      },
      onPointerCancel: reset,
    },
  };
}
