import { useMemo } from 'preact/hooks';
import { BOARD_MAX, type Board, type DoneEntry, type Square, boardOf, cellOf } from '../../domain/board';
import type { ParkInfo, PlanStep, Priority } from '../../domain/types';
import { formatHM } from '../../domain/time';
import { STEP_LABEL, parkClass } from '../format';
import { Glyph } from './Glyph';

/**
 * The day as a board game. A pawn stands on the next step; squares behind it are stamped,
 * squares ahead wait. Original drawing: a pawn, a road, a flag. Text always says the same
 * thing as the picture (state, kind, time), so nothing relies on colour or shape alone.
 */

/** A board-game pawn (original drawing). */
export function Pawn({ size = 28, hop = false }: { size?: number; hop?: boolean }) {
  return (
    <svg class={`pawn${hop ? ' pawn-hop' : ''}`} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <ellipse cx="12" cy="21" rx="7.5" ry="2" fill="rgb(0 0 0 / 0.18)" />
      <path d="M12 2.5a4 4 0 0 1 2.4 7.2c1.6 1.4 2.6 4.4 3.1 8.3H6.5c.5-3.9 1.5-6.9 3.1-8.3A4 4 0 0 1 12 2.5z" fill="var(--brass)" stroke="var(--ink)" stroke-width="1.6" stroke-linejoin="round" />
      <rect x="4.5" y="17.6" width="15" height="3" rx="1.5" fill="var(--brass)" stroke="var(--ink)" stroke-width="1.6" />
    </svg>
  );
}

function Flag() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M5 21V3.5" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
      <path d="M5 4h13l-3 4 3 4H5z" fill="currentColor" />
    </svg>
  );
}

const STATE_TEXT: Record<Square['state'], string> = { done: 'fait', here: 'prochaine étape', ahead: 'à venir' };

/** « 4 étapes faites sur 11 ; 3 incontournables sur 7 » */
export function boardText(b: Board): string {
  const parts = [`${b.done} ${b.done > 1 ? 'étapes faites' : 'étape faite'} sur ${b.total}`];
  if (b.mustTotal > 0) parts.push(`${b.mustDone} ${b.mustDone > 1 ? 'incontournables' : 'incontournable'} sur ${b.mustTotal}`);
  return parts.join(' ; ');
}

/** Progress of the day, as a strip of squares with the pawn on the next one. */
export function DayGauge({ board, onOpen }: { board: Board; onOpen: () => void }) {
  if (board.total === 0) return null;
  const strip = Math.min(board.total, 14);
  // Window of the strip around the pawn.
  const first = Math.max(0, Math.min(board.done - 3, board.total - strip));
  const pos = board.here === null ? board.total : board.done;
  const finished = board.here === null;
  return (
    <section class="gauge" aria-labelledby="gauge-title">
      <div class="gauge-head">
        <h2 id="gauge-title" class="gauge-title">
          {finished ? 'Terminé !' : `Case ${board.done + 1} sur ${board.total}`}
        </h2>
        <div class="gauge-end-row">
          {board.mustTotal > 0 && (
            <p class="gauge-must">
              <span aria-hidden="true">★</span> {board.mustDone}/{board.mustTotal}
              <span class="visually-hidden"> incontournables faits</span>
            </p>
          )}
          <button class="chip" type="button" onClick={onOpen}>
            Plateau<span class="visually-hidden"> : voir tout le plateau du jour</span>
          </button>
        </div>
      </div>
      <ol class="gauge-strip" aria-hidden="true">
        {Array.from({ length: strip }, (_, k) => {
          const i = first + k;
          const state = i < pos ? 'done' : i === pos ? 'here' : 'ahead';
          return (
            <li key={i} class={`gauge-sq gauge-${state}`}>
              {state === 'here' && <Pawn size={26} />}
            </li>
          );
        })}
        <li class={`gauge-sq gauge-end${finished ? ' gauge-here' : ''}`}>{finished ? <Pawn size={26} /> : <Flag />}</li>
      </ol>
      <p class="visually-hidden">{boardText(board)}.</p>
    </section>
  );
}

/** The whole day as a serpentine board (Plan screen). */
export function DayBoard({ board, parks, endAt, cols = 3 }: { board: Board; parks: readonly ParkInfo[]; endAt: number | null; cols?: number }) {
  if (board.squares.length === 0) return null;
  // Start square, the steps, the finish square.
  const n = board.squares.length + 2;
  const rows = Math.ceil(n / cols);
  const centre = (i: number) => {
    const { row, col } = cellOf(i, cols);
    return `${col * 100 + 50},${row * 100 + 50}`;
  };
  const road = Array.from({ length: n }, (_, i) => centre(i)).join(' ');
  const place = (i: number) => {
    const { row, col } = cellOf(i, cols);
    return { gridRow: String(row + 1), gridColumn: String(col + 1) };
  };
  const finished = board.here === null;
  const hidden = board.done - board.squares.filter((s) => s.state === 'done').length;

  return (
    <section class="board-panel" aria-labelledby="board-title">
      <div class="board-head">
        <h2 id="board-title">Plateau du jour</h2>
        <p class="board-score">{boardText(board)}</p>
      </div>
      <div class="board" style={{ '--cols': String(cols), '--rows': String(rows) }}>
        <svg class="board-road" viewBox={`0 0 ${cols * 100} ${rows * 100}`} preserveAspectRatio="none" aria-hidden="true" focusable="false">
          <polyline class="road-bed" points={road} />
          <polyline class="road-line" points={road} />
        </svg>
        <ol class="board-squares" aria-label="Cases du plateau, dans l’ordre">
          <li class="sq sq-start" style={place(0)}>
            <span class="sq-name">Départ</span>
            {hidden > 0 && <span class="sq-time">+{hidden} {hidden > 1 ? 'faites' : 'faite'}</span>}
          </li>
          {board.squares.map((s, k) => (
            <li key={s.key} class={`sq sq-${s.state} kind-${s.kind} ${s.park ? parkClass(parks, s.park) : ''}`} style={place(k + 1)}>
              <span class="sq-top">
                <span class="sq-glyph">
                  <Glyph kind={s.kind} size={14} />
                </span>
                <span class="sq-time num">{formatHM(s.at)}</span>
                {s.must && (
                  <span class="sq-star" aria-hidden="true">
                    ★
                  </span>
                )}
              </span>
              <span class="sq-name">{s.name}</span>
              <span class="visually-hidden">
                , {STEP_LABEL[s.kind]}, {STATE_TEXT[s.state]}
                {s.must ? ', incontournable' : ''}
              </span>
              {s.state === 'done' && (
                <span class="sq-stamp" aria-hidden="true">
                  ✓
                </span>
              )}
              {s.state === 'here' && (
                <span class="sq-pawn">
                  <Pawn size={30} />
                </span>
              )}
            </li>
          ))}
          <li class={`sq sq-finish${finished ? ' sq-here' : ''}`} style={place(n - 1)}>
            <span class="sq-glyph">
              <Flag />
            </span>
            <span class="sq-name">Arrivée</span>
            {endAt !== null && <span class="sq-time num">{formatHM(endAt)}</span>}
            {finished && (
              <span class="sq-pawn">
                <Pawn size={30} />
              </span>
            )}
          </li>
        </ol>
      </div>
    </section>
  );
}

interface BoardSource {
  readonly log: readonly DoneEntry[];
  readonly steps: readonly PlanStep[];
  readonly wishes: ReadonlyArray<readonly [string, Priority]>;
}

/** Done squares kept on the Plan board: the rest is in the day's stamp card. */
export const BOARD_PAST_SHOWN = 2;

/** The gauge of Maintenant, computed again only when the day or the plan changes. */
export function NowGauge({ log, steps, wishes, onOpen }: BoardSource & { onOpen: () => void }) {
  const board = useMemo(() => boardOf(log, steps, wishes), [log, steps, wishes]);
  return <DayGauge board={board} onOpen={onOpen} />;
}

/** The board of Plan: the last done squares, the pawn, everything ahead. */
export function PlanBoard({ log, steps, wishes, parks }: BoardSource & { parks: readonly ParkInfo[] }) {
  const board = useMemo(() => boardOf(log, steps, wishes, BOARD_MAX, BOARD_PAST_SHOWN), [log, steps, wishes]);
  return <DayBoard board={board} parks={parks} endAt={steps.length > 0 ? steps.at(-1)!.endAt : null} />;
}
