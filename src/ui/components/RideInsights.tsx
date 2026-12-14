import { useState } from 'preact/hooks';
import { DAY_TYPE_LABEL, type DayType, type RideCurve, dayMean, dayTypeOf, dayTypeOfKey, dips } from '../../domain/waitModel';
import { NOTE_MAX } from '../../state/storage';
import { useAppState, useStore } from '../context';
import { clockOf } from '../format';
import { ExternalLink } from './ExternalLink';

const hm = (min: number) => clockOf(min).replace(':', ' h ').replace(' h 00', ' h');

/** Day type the list is prepared for: the chosen prepared day, else today. */
export function useDayType(): DayType {
  const store = useStore();
  const { listDay, now } = useAppState();
  return listDay && store.visitOn(listDay) ? dayTypeOfKey(listDay) : dayTypeOf(now);
}

function curveOf(rides: Readonly<Record<string, Partial<Record<DayType, RideCurve>>>> | undefined, id: string, type: DayType): RideCurve | undefined {
  return rides?.[id]?.[type];
}

/**
 * What the readings say about a ride: its usual wait that kind of day, the lulls that come
 * back, and how often it is down. Nothing until enough readings exist.
 */
export function UsualTimes({ id }: { id: string }) {
  const { waitModel } = useAppState();
  const type = useDayType();
  const curve = curveOf(waitModel?.rides, id, type);
  const mean = dayMean(curve);
  if (!curve || mean === null) return null;
  const lulls = dips(curve);
  const parts = [`D’habitude ${DAY_TYPE_LABEL[type]} : environ ${mean} min`];
  if (lulls.length > 0) parts.push(`moins d’attente ${lulls.map((d) => `${hm(d.from)}–${hm(d.to)} (≈ ${d.wait} min)`).join(', ')}`);
  const down = curve.down >= 10 ? ` Souvent arrêtée (${curve.down} % du temps relevé).` : '';
  return <p class="hint usual-times">{`${parts.join('\u00a0; ')}.${down}`}</p>;
}

/** Search link for recent opinions (Google, last month): a link, nothing is copied from the pages. */
export function recentReviewsUrl(name: string, park: string): string {
  const q = `"${name}" ${park} avis`;
  return `https://www.google.com/search?q=${encodeURIComponent(q)}&tbs=qdr:m&hl=fr`;
}

export function RecentReviews({ name, park, label = 'Avis récents' }: { name: string; park: string; label?: string }) {
  return (
    <ExternalLink class="recent-reviews" href={recentReviewsUrl(name, park)}>
      {label}
      <span class="visually-hidden"> sur {name} (recherche Google, dernier mois)</span>
    </ExternalLink>
  );
}

/** The visitor's own note on a place: advice read, what to watch for. Kept on the phone. */
export function NoteEditor({ id, name }: { id: string; name: string }) {
  const store = useStore();
  useAppState();
  const saved = store.noteOf(id) ?? '';
  const [text, setText] = useState(saved);
  const [open, setOpen] = useState(saved.length > 0);
  const fieldId = `note-${id}`;
  if (!open)
    return (
      <button class="btn btn-quiet btn-small" type="button" onClick={() => setOpen(true)}>
        Ajouter une note<span class="visually-hidden"> sur {name}</span>
      </button>
    );
  return (
    <div class="field note-field">
      <label for={fieldId}>
        Ma note<span class="visually-hidden"> sur {name}</span>
      </label>
      <textarea
        id={fieldId}
        rows={2}
        maxLength={NOTE_MAX}
        value={text}
        aria-describedby={`${fieldId}-hint`}
        onInput={(e) => setText((e.target as HTMLTextAreaElement).value)}
        onBlur={() => store.setNote(id, text)}
      />
      <p class="hint" id={`${fieldId}-hint`}>
        Un conseil lu, ce qu’il faut savoir. Gardée sur ce téléphone, affichée sur le billet le jour J.
      </p>
    </div>
  );
}

/**
 * « Ce que disent les relevés »: the park as the readings of the last weeks show it — the longest
 * usual waits, the rides often down, the usual lulls of the rides wanted.
 */
export function ParkFacts() {
  const { waitModel, catalog, persisted } = useAppState();
  const type = useDayType();
  if (!waitModel) return null;
  const rides = [...catalog.values()].filter((p) => p.kind === 'ride');
  const rows = rides
    .map((p) => ({ p, curve: curveOf(waitModel.rides, p.id, type) }))
    .filter((r): r is { p: (typeof rides)[number]; curve: RideCurve } => r.curve !== undefined);
  if (rows.length === 0) return null;
  const longest = rows
    .map((r) => ({ ...r, mean: dayMean(r.curve) ?? 0 }))
    .filter((r) => r.mean >= 20)
    .sort((a, b) => b.mean - a.mean)
    .slice(0, 5);
  const fragile = rows.filter((r) => r.curve.down >= 10).sort((a, b) => b.curve.down - a.curve.down).slice(0, 5);
  const wanted = new Set(persisted.wishes.map(([id]) => id));
  const lulls = rows.filter((r) => wanted.has(r.p.id)).map((r) => ({ ...r, dips: dips(r.curve) })).filter((r) => r.dips.length > 0);
  const updated = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', day: 'numeric', month: 'long' }).format(new Date(waitModel.updatedAt));
  return (
    <details class="park-facts">
      <summary>Ce que disent les relevés ({DAY_TYPE_LABEL[type]})</summary>
      {longest.length > 0 && (
        <>
          <h3>Les plus longues d’habitude</h3>
          <ul>
            {longest.map((r) => (
              <li key={r.p.id}>
                {r.p.name} : environ {r.mean} min
              </li>
            ))}
          </ul>
        </>
      )}
      {lulls.length > 0 && (
        <>
          <h3>Vos choix : les creux qui reviennent</h3>
          <ul>
            {lulls.map((r) => (
              <li key={r.p.id}>
                {r.p.name} : {r.dips.map((d) => `${hm(d.from)}–${hm(d.to)}`).join(', ')}
              </li>
            ))}
          </ul>
        </>
      )}
      {fragile.length > 0 && (
        <>
          <h3>Souvent arrêtées</h3>
          <ul>
            {fragile.map((r) => (
              <li key={r.p.id}>
                {r.p.name} : {r.curve.down} % du temps relevé
              </li>
            ))}
          </ul>
        </>
      )}
      <p class="hint">
        Moyennes des attentes affichées par le parc, relevées toutes les 15 minutes ; les 4 dernières semaines comptent le plus (mis à jour le {updated}). Le plan s’en sert pour placer les longues files dans leurs creux.{' '}
        <ExternalLink href="https://themeparks.wiki/">Powered by ThemeParks.wiki</ExternalLink>
      </p>
    </details>
  );
}

/** Credit owed to ThemeParks.wiki wherever its live waits are shown (its terms of use). */
export function LiveCredit() {
  const { data, resort } = useAppState();
  if (!resort.def.live || (data.mode !== 'live' && data.mode !== 'offline')) return null;
  return (
    <p class="hint live-credit">
      Attentes en direct : <ExternalLink href="https://themeparks.wiki/">Powered by ThemeParks.wiki</ExternalLink>
    </p>
  );
}
