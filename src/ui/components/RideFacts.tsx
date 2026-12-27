import { useState } from 'preact/hooks';
import { AGE_MAX, HEIGHT_MAX_CM, HEIGHT_MIN_CM, RIDE_TYPES, RIDE_TYPE_LABEL, RIDE_TYPE_SHORT, type FactsPart, type Intensity, type RideFacts, type RideType } from '../../domain/rideFacts';
import type { Attraction } from '../../domain/types';
import { useStore } from '../context';

export const INTENSITY_LABEL = { 1: 'Douce', 2: 'Familiale', 3: 'Sensations' } as const;

/** Chips: type, who it suits, heights and age, and whether the figures must be checked on site. */
export function RideFactsTags({ facts }: { facts: RideFacts | null }) {
  if (!facts) return null;
  const known = facts.type !== null || facts.intensity !== null || facts.minHeightCm !== null || facts.aloneHeightCm !== null || facts.unclearHeightCm !== null || facts.minAge !== null;
  return (
    <>
      {facts.type && <span class={`tag tag-type tag-type-${facts.type}`}>{RIDE_TYPE_SHORT[facts.type]}</span>}
      {facts.intensity && <span class={`tag tag-int tag-int-${facts.intensity}`}>{INTENSITY_LABEL[facts.intensity]}</span>}
      {facts.minHeightCm !== null && facts.minHeightCm > 0 && <span class="tag">{facts.minHeightCm} cm min.</span>}
      {facts.aloneHeightCm !== null && facts.aloneHeightCm > 0 && <span class="tag">Seul dès {facts.aloneHeightCm} cm</span>}
      {facts.unclearHeightCm !== null && <span class="tag">{facts.unclearHeightCm} cm indiqués</span>}
      {facts.maxHeightCm !== null && facts.maxHeightCm > 0 && <span class="tag">Jusqu’à {facts.maxHeightCm} cm</span>}
      {facts.minAge !== null && facts.minAge > 0 && <span class="tag">Dès {facts.minAge} ans</span>}
      {facts.toCheck && <span class="tag tag-check">À vérifier sur place</span>}
      {facts.byVisitor && <span class="tag tag-mine">Précisé par vous</span>}
      {!known && <span class="tag tag-unknown">Type et taille non renseignés</span>}
    </>
  );
}

/** What the figures mean for this group, in words. */
export function RideFactsHint({ facts, smallest, withAdultShown = false }: { facts: RideFacts | null; smallest: number | null; withAdultShown?: boolean }) {
  if (!facts) return null;
  const lines: string[] = [];
  if (facts.unclearHeightCm !== null && (smallest === null || smallest < facts.unclearHeightCm)) {
    lines.push(`${facts.unclearHeightCm} cm indiqués, sans dire si c’est la taille minimale ou celle pour y aller sans adulte : vérifiez à l’entrée avant de faire la queue.`);
  }
  if (!withAdultShown && facts.aloneHeightCm !== null && facts.aloneHeightCm > 0 && smallest !== null && smallest < facts.aloneHeightCm && (facts.minHeightCm === null || facts.minHeightCm <= smallest)) {
    lines.push(`Sous ${facts.aloneHeightCm} cm, un adulte accompagne l’enfant.`);
  }
  if (lines.length === 0) return null;
  return (
    <>
      {lines.map((l) => (
        <p key={l} class="hint facts-hint">
          {l}
        </p>
      ))}
    </>
  );
}

type Draft = { type: RideType | ''; intensity: '' | '1' | '2' | '3'; min: string; alone: string; age: string };
type Field = 'min' | 'alone' | 'age';

function draftOf(f: RideFacts | null): Draft {
  const n = (v: number | null) => (v === null ? '' : String(v));
  return { type: f?.type ?? '', intensity: f?.intensity ? (String(f.intensity) as Draft['intensity']) : '', min: n(f?.minHeightCm ?? null), alone: n(f?.aloneHeightCm ?? null), age: n(f?.minAge ?? null) };
}

/** Empty → unknown; 0 → none; else a credible value; NaN when invalid. */
function parseNum(v: string, min: number, max: number): number | null {
  const t = v.trim();
  if (t === '') return null;
  if (!/^\d{1,3}$/.test(t)) return Number.NaN;
  const n = Number(t);
  return n === 0 || (n >= min && n <= max) ? n : Number.NaN;
}

/** Lets the family note what they read on the sign at the entrance (kept on this phone). */
export function RideFactsEditor({ ride, facts }: { ride: Attraction; facts: RideFacts | null }) {
  const store = useStore();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Draft>(() => draftOf(facts));
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [status, setStatus] = useState('');
  const id = `facts-${ride.id}`;

  const submit = (e: Event) => {
    e.preventDefault();
    const min = parseNum(draft.min, HEIGHT_MIN_CM, HEIGHT_MAX_CM);
    const alone = parseNum(draft.alone, HEIGHT_MIN_CM, HEIGHT_MAX_CM);
    const age = parseNum(draft.age, 1, AGE_MAX);
    const errs: Partial<Record<Field, string>> = {};
    const range = `un nombre de centimètres entre ${HEIGHT_MIN_CM} et ${HEIGHT_MAX_CM}, 0 s’il n’y en a pas, ou laissez vide`;
    if (Number.isNaN(min)) errs.min = `Indiquez ${range}.`;
    if (Number.isNaN(alone)) errs.alone = `Indiquez ${range}.`;
    else if (alone !== null && alone > 0 && min !== null && !Number.isNaN(min) && alone < min) errs.alone = 'La taille pour y aller seul ne peut pas être plus petite que la taille minimale.';
    if (Number.isNaN(age)) errs.age = `Indiquez un âge entre 1 et ${AGE_MAX} ans, 0 s’il n’y en a pas, ou laissez vide.`;
    setErrors(errs);
    const first = (['min', 'alone', 'age'] as const).find((k) => errs[k]);
    if (first) {
      document.getElementById(`${id}-${first}`)?.focus();
      return;
    }
    const part: { -readonly [K in keyof FactsPart]: FactsPart[K] } = {};
    if (draft.type) part.type = draft.type;
    if (draft.intensity) part.intensity = Number(draft.intensity) as Intensity;
    if (min !== null) part.minHeightCm = min;
    if (alone !== null) part.aloneHeightCm = alone;
    if (age !== null) part.minAge = age;
    store.setRideFacts(ride.id, Object.keys(part).length > 0 ? part : null);
    setStatus(Object.keys(part).length > 0 ? 'Précisions enregistrées sur ce téléphone : le plan en tient compte.' : 'Aucune précision à enregistrer.');
  };

  const clear = () => {
    store.setRideFacts(ride.id, null);
    setDraft(draftOf(null));
    setErrors({});
    setStatus('Vos précisions sont effacées.');
  };

  const field = (k: Field, label: string, hint: string) => {
    const err = errors[k];
    return (
      <div class="field field-inline">
        <label for={`${id}-${k}`}>{label}</label>
        <input
          id={`${id}-${k}`}
          type="text"
          inputMode="numeric"
          maxLength={3}
          size={4}
          autoComplete="off"
          value={draft[k]}
          aria-invalid={err ? 'true' : undefined}
          aria-describedby={`${id}-${k}-hint${err ? ` ${id}-${k}-err` : ''}`}
          onInput={(e) => setDraft({ ...draft, [k]: (e.target as HTMLInputElement).value })}
        />
        <span class="hint" id={`${id}-${k}-hint`}>
          {hint}
        </span>
        {err && (
          <p class="field-error" id={`${id}-${k}-err`}>
            {err}
          </p>
        )}
      </div>
    );
  };

  return (
    <details class="facts-edit" open={open} onToggle={(e) => setOpen((e.currentTarget as HTMLDetailsElement).open)}>
      <summary>
        Préciser <span class="visually-hidden">le type ou la taille de {ride.name}</span>
      </summary>
      {open && (
        <form onSubmit={submit} noValidate>
          <p class="hint">Notez ce qu’indique le panneau à l’entrée de l’attraction. C’est gardé sur ce téléphone et le plan en tient compte.</p>
          <div class="field">
            <label for={`${id}-type`}>Type</label>
            <select id={`${id}-type`} value={draft.type} onChange={(e) => setDraft({ ...draft, type: (e.target as HTMLSelectElement).value as Draft['type'] })}>
              <option value="">Je ne sais pas</option>
              {RIDE_TYPES.map((t) => (
                <option key={t} value={t}>
                  {RIDE_TYPE_LABEL[t]}
                </option>
              ))}
            </select>
          </div>
          <div class="field">
            <label for={`${id}-int`}>Pour qui ?</label>
            <select id={`${id}-int`} value={draft.intensity} onChange={(e) => setDraft({ ...draft, intensity: (e.target as HTMLSelectElement).value as Draft['intensity'] })}>
              <option value="">Je ne sais pas</option>
              <option value="1">Douce : tout le monde</option>
              <option value="2">Familiale</option>
              <option value="3">Sensations fortes</option>
            </select>
          </div>
          {field('min', 'Taille minimale (cm)', 'Même avec un adulte. 0 s’il n’y en a pas.')}
          {field('alone', 'Taille pour y aller sans adulte (cm)', 'Vide si le panneau n’en parle pas.')}
          {field('age', 'Âge minimum (ans)', 'Vide si le panneau n’en parle pas.')}
          <div class="row">
            <button type="submit" class="btn btn-primary btn-small">
              Enregistrer <span class="visually-hidden">les précisions sur {ride.name}</span>
            </button>
            {facts?.byVisitor && (
              <button type="button" class="btn btn-quiet btn-small" onClick={clear}>
                Effacer mes précisions <span class="visually-hidden">sur {ride.name}</span>
              </button>
            )}
          </div>
          <p class="hint" role="status">
            {status}
          </p>
        </form>
      )}
    </details>
  );
}
