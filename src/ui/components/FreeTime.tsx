import { useState } from 'preact/hooks';
import { RIDE_TYPES, RIDE_TYPE_SHORT, type RideType } from '../../domain/rideFacts';
import { formatHM } from '../../domain/time';
import { useAppState, useStore } from '../context';
import { minutes } from '../format';
import { roll } from '../../domain/board';

/** Pips of a die face (1 to 6) on a 3 × 3 grid, original drawing. */
const PIPS: Record<number, ReadonlyArray<readonly [number, number]>> = {
  1: [[1, 1]],
  2: [[0, 0], [2, 2]],
  3: [[0, 0], [1, 1], [2, 2]],
  4: [[0, 0], [2, 0], [0, 2], [2, 2]],
  5: [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]],
  6: [[0, 0], [2, 0], [0, 1], [2, 1], [0, 2], [2, 2]],
};

export function Die({ face }: { face: number }) {
  return (
    <svg class="die" width="44" height="44" viewBox="0 0 30 30" aria-hidden="true" focusable="false">
      <rect x="1.5" y="1.5" width="27" height="27" rx="6" fill="var(--surface)" stroke="var(--ink)" stroke-width="2" />
      {(PIPS[face] ?? PIPS[1]!).map(([x, y]) => (
        <circle key={`${x}${y}`} cx={8 + x * 7} cy={8 + y * 7} r="2.4" fill="var(--ink)" />
      ))}
    </svg>
  );
}

/** Hours and minutes, the way one says it: « 1 h 40 », « 35 min ». */
export function duration(min: number): string {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m === 0 ? `${h} h` : `${h} h ${String(m).padStart(2, '0')}`;
}

/** Nearly nobody in line: worth saying out loud. */
const EMPTY_LINE_MIN = 5;
const SHOWN = 6;

type Filter = 'all' | 'again' | RideType;

/**
 * The list is done before closing: say how much time is left, point at the rides nearly
 * nobody queues for, and offer those that fit before closing or the evening show.
 */
export function FreeTimePanel() {
  const store = useStore();
  useAppState(); // re-render with the state
  const [filter, setFilter] = useState<Filter>('all');
  const [rolled, setRolled] = useState<{ id: string; face: number; n: number } | null>(null);
  const free = store.freeTime();
  if (!free) return null;

  const until = free.until.kind === 'close' ? `avant la fermeture (${formatHM(free.until.at)})` : `avant de partir pour « ${free.until.name} » (${formatHM(free.until.at)})`;
  const types = RIDE_TYPES.filter((t) => free.options.some((o) => o.type === t));
  const shown = free.options.filter((o) => (filter === 'all' ? true : filter === 'again' ? o.again : o.type === filter));
  const empty = free.options.filter((o) => o.waitMin <= EMPTY_LINE_MIN).slice(0, 2);

  return (
    <section class="panel free-time" aria-labelledby="free-title">
      <h2 id="free-title">Votre liste est faite : il reste {duration(free.minutes)}</h2>
      <p class="hint">{until}. De quoi faire encore un tour ou deux.</p>
      {empty.length > 0 && (
        <ul class="free-empty" aria-label="Presque personne">
          {empty.map((o) => (
            <li key={o.ride.id}>
              <span>
                Presque personne à <strong>{o.ride.name}</strong> : {minutes(o.waitMin)} d’attente, à {minutes(o.walkMin)} à pied.
              </span>
              <button class="btn btn-primary btn-small" type="button" aria-label={`On y va : ${o.ride.name}`} onClick={() => store.fillWith(o.ride.id)}>
                On y va
              </button>
            </li>
          ))}
        </ul>
      )}
      {free.options.length === 0 ? (
        <p class="muted">Aucune attraction ouverte ne tient dans ce temps : une pause, un spectacle ou une boutique ?</p>
      ) : (
        <>
          <div class="field">
            <label for="free-type">Refaire quel type d’attraction ?</label>
            <select id="free-type" value={filter} onChange={(e) => setFilter((e.target as HTMLSelectElement).value as Filter)}>
              <option value="all">Peu importe</option>
              {free.options.some((o) => o.again) && <option value="again">Une déjà faite aujourd’hui</option>}
              {types.map((t) => (
                <option key={t} value={t}>
                  {RIDE_TYPE_SHORT[t]}
                </option>
              ))}
            </select>
          </div>
          {shown.length > 1 && (
            <div class="dice-row">
              <button
                class="btn btn-primary btn-small"
                type="button"
                onClick={() => {
                  const pool = shown.slice(0, SHOWN);
                  const i = roll(pool.length);
                  const pick = pool[i];
                  if (pick) setRolled({ id: pick.ride.id, face: (i % 6) + 1, n: (rolled?.n ?? 0) + 1 });
                }}
              >
                {rolled ? 'Relancer le dé' : 'Laisser le dé choisir'}
              </button>
              <div class="dice-result" role="status">
                {(() => {
                  const pick = rolled ? shown.find((o) => o.ride.id === rolled.id) : undefined;
                  if (!rolled || !pick) return null;
                  return (
                    <>
                      <span key={rolled.n} class="die-roll">
                        <Die face={rolled.face} />
                      </span>
                      <span>
                        Le dé a choisi <strong>{pick.ride.name}</strong>
                      </span>
                    </>
                  );
                })()}
              </div>
            </div>
          )}
          {shown.length === 0 ? (
            <p class="muted">Rien de ce type ne tient dans le temps qui reste.</p>
          ) : (
            <ul class="waits free-list" aria-label="Attractions qui tiennent dans le temps restant">
              {shown.slice(0, SHOWN).map((o) => (
                <li key={o.ride.id} class={rolled?.id === o.ride.id ? 'free-rolled' : undefined}>
                  <span>
                    <span class="nearby-name">{o.ride.name}</span>
                    <span class="muted num">
                      {' '}
                      {minutes(o.waitMin)} d’attente, {minutes(o.walkMin)} à pied{o.again ? ', déjà faite' : ''}
                    </span>
                  </span>
                  <button class="btn btn-small" type="button" aria-label={`On y va : ${o.ride.name}`} onClick={() => store.fillWith(o.ride.id)}>
                    On y va
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
