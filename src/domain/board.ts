import type { PlanStep, Priority, StepKind } from './types';

/**
 * The day as a board game: one square per step, those done (from the day's log), the one the
 * group stands on, those still ahead. Pure: the screens draw it, the tests check it.
 */

export type SquareState = 'done' | 'here' | 'ahead';

export interface Square {
  readonly key: string;
  readonly state: SquareState;
  readonly kind: StepKind;
  readonly name: string;
  /** Time it was done, or planned arrival (start for shows and meals). */
  readonly at: number;
  readonly must: boolean;
  /** Park of the square, when known (its colour). */
  readonly park: string | null;
}

export interface DoneEntry {
  readonly id: string;
  readonly kind: 'ride' | 'show' | 'pa' | 'meal';
  readonly name: string;
  readonly at: number;
  readonly park: string | null;
}

export interface Board {
  readonly squares: readonly Square[];
  /** Index of the square the group stands on, or null when nothing is left to do. */
  readonly here: number | null;
  readonly done: number;
  readonly total: number;
  readonly mustDone: number;
  readonly mustTotal: number;
}

/** Most squares drawn: a long day stays readable (older squares fold into the count). */
export const BOARD_MAX = 24;

export function boardOf(
  log: readonly DoneEntry[],
  steps: readonly PlanStep[],
  wishes: ReadonlyArray<readonly [string, Priority]>,
  max = BOARD_MAX,
  /** Done squares always shown (older ones fold into the start square's count). */
  keepPast = Number.POSITIVE_INFINITY,
): Board {
  const musts = new Set(wishes.filter(([, p]) => p === 'must').map(([id]) => id));
  const doneIds = new Set(log.map((e) => e.id));
  const past: Square[] = [...log]
    .sort((a, b) => a.at - b.at)
    .map((e, i) => ({ key: `d:${e.id}:${i}`, state: 'done', kind: e.kind, name: e.name, at: e.at, must: musts.has(e.id), park: e.park }));
  const ahead: Square[] = steps.map((s, i) => ({
    key: `s:${s.kind}:${s.targetId}:${i}`,
    state: i === 0 ? 'here' : 'ahead',
    kind: s.kind,
    name: s.name,
    at: s.kind === 'ride' || s.kind === 'pa' || s.kind === 'easy-book' ? s.arriveAt : s.startAt,
    must: musts.has(s.targetId),
    park: s.position.park,
  }));
  // Keep the end of the past (at least the last two squares) and as much of the future as fits.
  const room = Math.min(keepPast, Math.max(max - ahead.length, Math.min(2, past.length)));
  const shownPast = room > 0 ? past.slice(-room) : [];
  const squares = [...shownPast, ...ahead].slice(0, Math.max(max, shownPast.length + 1));
  const here = ahead.length > 0 ? shownPast.length : null;
  const mustDone = [...musts].filter((id) => doneIds.has(id)).length;
  return { squares, here, done: past.length, total: past.length + ahead.length, mustDone, mustTotal: musts.size };
}

/** Grid cell of square i on a serpentine board of `cols` columns (row 0 left to right). */
export function cellOf(i: number, cols: number): { row: number; col: number } {
  const row = Math.floor(i / cols);
  const k = i % cols;
  return { row, col: row % 2 === 0 ? k : cols - 1 - k };
}

/** A fair die roll among n choices (index), from a random source in [0, 1). */
export function roll(n: number, random: () => number = Math.random): number {
  if (n <= 0) return -1;
  const r = random();
  const i = Math.floor((Number.isFinite(r) ? Math.min(Math.max(r, 0), 0.999999) : 0) * n);
  return Math.min(n - 1, i);
}
