import type { StepKind } from '../../domain/types';

/**
 * Small pictures for the kind of a step: a Ferris wheel for rides, a star for shows, a bolt
 * for Premier Access, a ticket for Carte Facilité, a fork and knife for meals.
 * Always beside text that says the same thing: hidden from screen readers.
 */
const PATHS: Record<StepKind, string> = {
  ride: 'M18 9.2a6 6 0 1 1-12 0a6 6 0 1 1 12 0zM12 3.2v12M6 9.2h12M12 9.2L8 21M12 9.2l4 11.8M6.5 21h11',
  show: 'M12 3.2l2.6 5.5 6 .8-4.4 4.1 1.1 5.9L12 16.6l-5.3 2.9 1.1-5.9-4.4-4.1 6-.8z',
  pa: 'M13.5 2.5L5 13.5h6l-1.5 8 8.5-11h-6z',
  'easy-book': 'M3.5 7h17v3.2a1.8 1.8 0 0 0 0 3.6V17h-17v-3.2a1.8 1.8 0 0 0 0-3.6zM14 7v10',
  meal: 'M7 3v7.5M4.8 3v4.8a2.2 2.2 0 0 0 4.4 0V3M7 10.5V21M16.5 21V3c-2.2 1.2-3.3 3.6-3.3 7.2 0 1.6.9 2.6 3.3 2.6',
};

export function Glyph({ kind, size = 16 }: { kind: StepKind; size?: number }) {
  return (
    <svg class="glyph" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d={PATHS[kind]} fill={kind === 'show' || kind === 'pa' ? 'currentColor' : 'none'} stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
    </svg>
  );
}
