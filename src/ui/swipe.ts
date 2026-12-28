import { useRef, useState } from 'preact/hooks';

/**
 * Swipe a card sideways to act (right: done, left: later). A shortcut only: every swipe has a
 * button that does the same (WCAG 2.5.1 and 2.5.7). Vertical scrolling stays free
 * (touch-action: pan-y on the card); a short or mostly vertical move does nothing.
 */

/** Distance (px) past which releasing triggers the action. */
export const SWIPE_TRIGGER_PX = 96;
/** Movement (px) before deciding whether the gesture is horizontal. */
const SLOP_PX = 10;

export interface Swipe {
  readonly dx: number;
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

export function useSwipe(onLeft: (() => void) | null, onRight: (() => void) | null): Swipe {
  const start = useRef<{ x: number; y: number; id: number; horizontal: boolean | null } | null>(null);
  const [dx, setDx] = useState(0);

  const reset = () => {
    start.current = null;
    setDx(0);
  };

  return {
    dx,
    dragging: start.current?.horizontal === true,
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
          try {
            (e.currentTarget as Element).setPointerCapture(e.pointerId);
          } catch {
            // Capture is a comfort only.
          }
        }
        // Resist on a side with no action.
        const blocked = (mx > 0 && !onRight) || (mx < 0 && !onLeft);
        setDx(blocked ? mx / 6 : mx);
      },
      onPointerUp: (e) => {
        const s = start.current;
        if (!s || s.id !== e.pointerId) return reset();
        const side = s.horizontal ? swipeSide(e.clientX - s.x, onLeft !== null, onRight !== null) : null;
        reset();
        if (side === 'right') onRight?.();
        if (side === 'left') onLeft?.();
      },
      onPointerCancel: reset,
    },
  };
}
