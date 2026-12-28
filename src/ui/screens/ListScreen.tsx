import { useMemo, useState } from 'preact/hooks';
import { childrenOf, joinNames, whoRides, whoRidesText } from '../../domain/children';
import { normalizeName } from '../../data/catalog';
import { forChildren, isGraded } from '../../data/forecast';
import { LIST_CATEGORIES, LIST_CATEGORY_LABEL, RIDE_TYPES, RIDE_TYPE_SHORT, categoryOf, factsOf, type ListCategory, type RideType } from '../../domain/rideFacts';
import { foldOpen, readFolds, saveFolds, withFold, type ListFolds } from '../listFolds';
import { RideFactsEditor, RideFactsHint, RideFactsTags } from '../components/RideFacts';
import { LiveCredit, NoteEditor, ParkFacts, RecentReviews, UsualTimes } from '../components/RideInsights';
import { MAX_REPEATS, heightAllowed } from '../../domain/planner';
import { MINUTE, formatHM, parkWallTime } from '../../domain/time';
import type { Attraction, GroupProfile, ParkId, Place, Priority, Show } from '../../domain/types';
import { useAppState, useStore } from '../context';
import { ExternalLink } from '../components/ExternalLink';
import { MealPicker } from '../components/MealPicker';
import { ProgrammeImport } from '../components/ProgrammeImport';
import { ShareButton } from '../components/ShareButton';
import { listLink, listText } from '../sharePlan';
import { MEAL_MODE_LABEL, MEAL_SLOT_LABEL, clockOf, dayShort, liveLabel, parkClass, whereLabel, waitBand } from '../format';
import { Fold } from '../components/Fold';

type ParkFilter = 'all' | ParkId;
type TypeFilter = 'all' | RideType | 'unknown';

const PRIORITY_OPTIONS: ReadonlyArray<{
  value: Priority | 'none';
  label: string;
  mark: string;
}> = [
  { value: 'none', label: 'Non', mark: '✕' },
  { value: 'nice', label: 'Si possible', mark: '☆' },
  { value: 'must', label: 'Incontournable', mark: '★' },
];

function RideItem({ ride }: { ride: Attraction }) {
  const store = useStore();
  const { persisted, snapshot, resort } = useAppState();
  const freeVisit = !resort.def.live && persisted.freeVisits.some((v) => v.dest === resort.def.id && v.id === ride.id);
  const profile = persisted.profile;
  const current = persisted.wishes.find(([id]) => id === ride.id)?.[1] ?? 'none';
  const live = snapshot?.attractions[ride.id];
  const allowed = !profile || heightAllowed(ride, profile);
  // Too tall for the smallest, but others can go on an escapade.
  const forBigs = !allowed && profile?.escape === true;
  const children = profile ? childrenOf(profile) : [];
  const who = whoRides(children, ride.minHeightCm, factsOf(ride)?.aloneHeightCm ?? null);
  const whoLine = children.length > 0 ? whoRidesText(who, profile?.escape === true) : null;
  const band = waitBand(live);
  const name = `prio-${ride.id}`;
  const times = persisted.repeats[ride.id] ?? 1;
  const doneTimes = persisted.day.done.filter((id) => id === ride.id).length;
  const facts = factsOf(ride);

  const pickable = allowed || forBigs;

  return (
    <fieldset class={`item item-${current} item-row`}>
      <legend>{ride.name}</legend>
      {pickable ? (
        <div class="segmented joined prio prio-icons" role="radiogroup" aria-label={`Priorité pour ${ride.name}`}>
          {PRIORITY_OPTIONS.map((o) => (
            <label key={o.value} title={o.label}>
              <input type="radio" name={name} value={o.value} checked={current === o.value} onChange={() => store.setWish(ride.id, o.value === 'none' ? null : o.value)} />
              <span class={`prio-${o.value}`}>
                <b class="prio-mark" aria-hidden="true">
                  {o.mark}
                </b>
                <span class="visually-hidden">{o.label}</span>
              </span>
            </label>
          ))}
        </div>
      ) : (
        <p class="item-off">Dès {ride.minHeightCm} cm</p>
      )}
      <div class="item-meta">
        <span class={`wait-pill wait-${band}`}>{liveLabel(live)}</span>
        <RideFactsTags facts={facts} />
        {ride.singleRider && <span class="tag">Single Rider</span>}
        {ride.premierAccess && <span class="tag">Premier Access</span>}
        {doneTimes > 0 && <span class="tag">Faite{doneTimes > 1 ? ` ${doneTimes} fois` : ''}</span>}
        {current !== 'none' && times > 1 && <span class="tag">{times} fois</span>}
      </div>
      {whoLine && pickable && <p class="hint who-rides">{whoLine}</p>}
      {forBigs && <p class="hint escape-hint">Hors du plan du groupe : en escapade pendant que le groupe continue (écran Maintenant).</p>}
      <details class="item-more">
        <summary>
          Détails<span class="visually-hidden"> : {ride.name}</span>
        </summary>
        {!pickable && (
          <p class="hint">
            Réservée aux personnes d'au moins {ride.minHeightCm} cm
            {who.cannot.length > 0 && children.length > 1 ? ` (pas pour ${joinNames(who.cannot)})` : ''} : retirée selon le profil du groupe.
          </p>
        )}
        <RemoveCustom id={ride.id} name={ride.name} />
        {freeVisit && (
          <p class="hint">
            Visite libre, environ {ride.durationMin} min, sans séance : planifiée comme une attraction, attente estimée et corrigeable.{' '}
            <button type="button" class="btn btn-quiet btn-small" onClick={() => store.setFreeVisit(ride.id, false)}>
              Il y a des séances
              <span class="visually-hidden"> : {ride.name}</span>
            </button>
          </p>
        )}
        <RideFactsHint facts={facts} smallest={profile?.smallestHeightCm ?? null} withAdultShown={whoLine !== null} />
        <UsualTimes id={ride.id} />
        {pickable && current !== 'none' && <DayOfPlace id={ride.id} name={ride.name} />}
        {pickable && current !== 'none' && (
          <div class="field field-inline">
            <label for={`times-${ride.id}`}>Nombre de fois dans la journée</label>
            <select id={`times-${ride.id}`} value={String(times)} onChange={(e) => store.setRepeat(ride.id, Number((e.target as HTMLSelectElement).value))}>
              {Array.from({ length: MAX_REPEATS }, (_, i) => i + 1).map((n) => (
                <option key={n} value={String(n)}>
                  {n === 1 ? '1 fois' : `${n} fois`}
                </option>
              ))}
            </select>
          </div>
        )}
        <RideFactsEditor ride={ride} facts={facts} />
        <div class="row item-tools">
          <RecentReviews name={ride.name} park={resort.def.name} />
          <NoteEditor id={ride.id} name={ride.name} />
        </div>
      </details>
    </fieldset>
  );
}

/** Removes a place the visitor added themselves. */
function RemoveCustom({ id, name }: { id: string; name: string }) {
  const store = useStore();
  if (!id.startsWith('custom-')) return null;
  return (
    <button type="button" class="btn btn-quiet btn-small" onClick={() => store.removeCustomPlace(id)}>
      Retirer <span class="visually-hidden">{name}</span> de la liste
    </button>
  );
}

/** "14:30" → minutes after midnight, or null. */
function parseClock(v: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(v);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  return h < 24 && min < 60 ? h * 60 + min : null;
}

/** Several prepared days visit this place's park: which one it is planned on. */
function DayOfPlace({ id, name }: { id: string; name: string }) {
  const store = useStore();
  useAppState();
  const { options, chosen } = store.daysOf(id);
  if (options.length < 2) return null;
  return (
    <div class="field field-inline">
      <label for={`day-${id}`}>
        Jour<span class="visually-hidden"> pour {name}</span>
      </label>
      <select id={`day-${id}`} value={chosen ?? ''} onChange={(e) => store.setDayOf(id, (e.target as HTMLSelectElement).value)}>
        {options.map((v) => (
          <option key={v.dateKey} value={v.dateKey}>
            {dayShort(v.dateKey)}
          </option>
        ))}
        <option value="*">Chaque jour</option>
      </select>
    </div>
  );
}

/** Sessions the visitor types (programme of the day, official app): added, listed, removed. */
function SessionsForm({
  show,
  label,
  list,
  onAdd,
  onRemove,
}: {
  show: Show;
  label: string;
  list: ReadonlyArray<{ value: number; text: string }>;
  onAdd: (min: number) => boolean;
  onRemove: (value: number) => void;
}) {
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const inputId = `session-${show.id}`;
  const errId = `${inputId}-err`;

  const add = (e: Event) => {
    e.preventDefault();
    const min = parseClock(value);
    if (min === null || !onAdd(min)) {
      setError('Heure non valide : saisissez une heure de séance, par exemple 14:30.');
      return;
    }
    setError(null);
    setValue('');
  };

  return (
    <form class="manual-sessions" onSubmit={add} noValidate>
      <div class="field field-inline">
        <label for={inputId}>{label}</label>
        <input
          id={inputId}
          type="time"
          value={value}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={error ? errId : undefined}
          onInput={(e) => setValue((e.target as HTMLInputElement).value)}
        />
        <button type="submit" class="btn btn-small">
          Ajouter la séance
        </button>
      </div>
      {error && (
        <p class="field-error" id={errId} role="alert">
          {error}
        </p>
      )}
      {list.length > 0 && (
        <ul class="chips" aria-label={`Séances saisies pour ${show.name}`}>
          {list.map((t) => (
            <li key={t.value}>
              <span class="num">{t.text}</span>
              <button type="button" class="chip-remove" onClick={() => onRemove(t.value)}>
                <span aria-hidden="true">×</span>
                <span class="visually-hidden">Retirer la séance de {t.text}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </form>
  );
}

/**
 * A show: not planned, « au meilleur moment » (the plan picks the session), or a session the
 * group imposes. `dayKey`: a prepared day to come (usual sessions, to confirm), null: today.
 */
function ShowItem({ show, dayKey }: { show: Show; dayKey: string | null }) {
  const store = useStore();
  const { persisted, snapshot, now, data, resort } = useAppState();
  const choice = store.showChoice(show.id, dayKey);
  const name = `show-${show.id}`;
  const manual = data.mode === 'manual';
  const typedMins = dayKey ? store.daySessions(dayKey, show.id).typed : [];
  const sessions: Array<{ value: number; text: string; past: boolean }> =
    dayKey === null
      ? (snapshot?.showtimes[show.id] ?? []).map((t) => ({
          value: t,
          text: formatHM(t),
          past: t - show.arriveBeforeMin.low * MINUTE < now,
        }))
      : (() => {
          const { usual, typed } = store.daySessions(dayKey, show.id);
          return [...usual, ...typed].sort((a, b) => a - b).map((m) => ({ value: m, text: clockOf(m), past: false }));
        })();
  const wished = persisted.wishes.some(([id]) => id === show.id);

  return (
    <fieldset class={`item item-row item-show${choice !== 'none' ? ' item-nice' : ''}`}>
      <legend>{show.name}</legend>
      <div class="item-meta">
        <span>{show.durationMin} min</span>
        <span>
          Arriver {show.arriveBeforeMin.low} à {show.arriveBeforeMin.high} min avant selon l'affluence
        </span>
      </div>
      <div class="segmented show-choice" role="radiogroup" aria-label={`Séance de ${show.name}`}>
        <label>
          <input type="radio" name={name} checked={choice === 'none'} onChange={() => store.setShowChoice(show.id, dayKey, 'none')} />
          <span>Non</span>
        </label>
        <label>
          <input type="radio" name={name} checked={choice === 'best'} onChange={() => store.setShowChoice(show.id, dayKey, 'best')} />
          <span>Au meilleur moment</span>
        </label>
        {sessions.map((t) => (
          <label key={t.value}>
            <input type="radio" name={name} checked={choice === t.value} disabled={t.past} onChange={() => store.setShowChoice(show.id, dayKey, t.value)} />
            <span class="num">{t.text}</span>
          </label>
        ))}
      </div>
      <details class="item-more" open={sessions.length === 0 && (dayKey !== null || manual)}>
        <summary>
          Détails<span class="visually-hidden"> : {show.name}</span>
        </summary>
        <RemoveCustom id={show.id} name={show.name} />
        <p class="hint">
          {choice === 'best'
            ? 'Le plan choisit la séance qui s’insère le mieux dans la journée.'
            : sessions.length === 0
              ? dayKey
                ? 'Pas encore de séance connue pour ce jour : ajoutez celles du programme ou de l’application officielle, ou choisissez « Au meilleur moment » : le plan prendra les séances du jour J.'
                : manual
                  ? 'Ajoutez les séances lues sur le programme du jour pour que le plan en tienne compte.'
                  : 'Pas de séance annoncée aujourd’hui.'
              : typeof choice === 'number'
                ? 'Séance imposée : le plan s’organise pour que vous y soyez à l’heure.'
                : dayKey
                  ? 'Séances habituelles, à confirmer le jour J : le plan se recale alors sur les vraies séances.'
                  : 'Choisissez une séance, ou laissez le plan trouver la meilleure.'}
        </p>
        {dayKey ? (
          <SessionsForm
            show={show}
            label="Séance lue sur le programme"
            list={typedMins.map((m) => ({ value: m, text: clockOf(m) }))}
            onAdd={(m) => store.setDaySession(dayKey, show.id, m, true)}
            onRemove={(m) => store.setDaySession(dayKey, show.id, m, false)}
          />
        ) : (
          manual && (
            <SessionsForm
              show={show}
              label="Séance du programme"
              list={(persisted.day.manualShowtimes[show.id] ?? []).map((t) => ({
                value: t,
                text: formatHM(t),
              }))}
              onAdd={(m) => store.addManualShowtime(show.id, parkWallTime(now, m))}
              onRemove={(t) => store.removeManualShowtime(show.id, t)}
            />
          )
        )}
        {wished && <DayOfPlace id={show.id} name={show.name} />}
        <div class="row item-tools">
          <RecentReviews name={show.name} park={resort.def.name} />
          <NoteEditor id={show.id} name={show.name} />
        </div>
        {!resort.def.live && sessions.length === 0 && !dayKey && (
          <button type="button" class="btn btn-small" onClick={() => store.setFreeVisit(show.id, true)}>
            Visite libre, sans séance
            <span class="visually-hidden"> : {show.name}</span>
          </button>
        )}
      </details>
    </fieldset>
  );
}

/** Several prepared days: which one Ma liste is prepared for. */
function ListDayPicker() {
  const store = useStore();
  const { listDay: chosenDay, resort } = useAppState();
  const days = store.plannedDays();
  const listDay = chosenDay && store.visitOn(chosenDay) ? chosenDay : null;
  if (days.length === 0) return null;
  const today = store.realDay();
  const names = (v: (typeof days)[number]) =>
    store
      .dayParks(v)
      .map((p) => p.short ?? p.name)
      .join(' + ');
  const todayPlanned = days.find((v) => v.dateKey === today);
  return (
    <div class="field day-picker">
      <label for="list-day">Journée</label>
      <select id="list-day" aria-describedby="list-day-hint" value={listDay ?? ''} onChange={(e) => store.setListDay((e.target as HTMLSelectElement).value || null)}>
        <option value="">
          Aujourd’hui
          {todayPlanned && resort.parks.length > 1 ? ` · ${names(todayPlanned)}` : ''}
        </option>
        {days
          .filter((v) => v.dateKey !== today)
          .map((v) => (
            <option key={v.dateKey} value={v.dateKey}>
              {dayShort(v.dateKey)}
              {resort.parks.length > 1 ? ` · ${names(v)}` : ''}
            </option>
          ))}
      </select>
      <p class="hint" id="list-day-hint">
        Chaque journée préparée reprend ce que vous choisissez dans ses parcs ; « Jour » le déplace sur une autre. Ajouter ou retirer une journée : Groupe → Préparer la visite.
      </p>
    </div>
  );
}

/** Adds a ride or show the feed does not list (always available, opened in manual mode). */
function AddPlace({ open }: { open: boolean }) {
  const store = useStore();
  const [name, setName] = useState('');
  const [kind, setKind] = useState<'ride' | 'show'>('show');
  const [duration, setDuration] = useState('30');
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const submit = (e: Event) => {
    e.preventDefault();
    const id = store.addCustomPlace(name, kind, Number(duration));
    if (!id) {
      setMessage({
        ok: false,
        text: 'Indiquez un nom (2 à 80 caractères) et une durée entre 1 et 180 minutes.',
      });
      return;
    }
    setMessage({ ok: true, text: `« ${name.trim()} » ajouté à la liste.` });
    setName('');
  };

  return (
    <details class="add-place" open={open}>
      <summary>Ajouter une attraction ou un spectacle</summary>
      <form onSubmit={submit} noValidate>
        <div class="field">
          <label for="add-name">Nom</label>
          <input
            id="add-name"
            type="text"
            maxLength={80}
            autoComplete="off"
            value={name}
            aria-describedby={message ? 'add-msg' : undefined}
            onInput={(e) => setName((e.target as HTMLInputElement).value)}
          />
        </div>
        <fieldset class="field">
          <legend>Type</legend>
          <div class="segmented joined">
            {(['show', 'ride'] as const).map((k) => (
              <label key={k}>
                <input type="radio" name="add-kind" checked={kind === k} onChange={() => setKind(k)} />
                <span>{k === 'show' ? 'Spectacle' : 'Attraction'}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <div class="field">
          <label for="add-duration">Durée (minutes)</label>
          <input id="add-duration" type="number" inputMode="numeric" min={1} max={180} value={duration} onInput={(e) => setDuration((e.target as HTMLInputElement).value)} />
        </div>
        <button type="submit" class="btn btn-primary">
          Ajouter
        </button>
        <p id="add-msg" class={message?.ok === false ? 'field-error' : 'hint'} role="status">
          {message?.text ?? ''}
        </p>
      </form>
    </details>
  );
}

export function ListScreen() {
  const store = useStore();
  const { catalog, persisted, resort, data, listDay: chosenDay } = useAppState();
  // A day gone (past midnight, or removed) falls back to today.
  const listDay = chosenDay && store.visitOn(chosenDay) ? chosenDay : null;
  // The day prepared here (its parks only): a day to come, or today when it was prepared.
  const dayVisit = store.visitOn(listDay ?? store.realDay());
  const parks = dayVisit ? store.dayParks(dayVisit) : resort.parks;
  const parkIds = parks.map((p) => p.id).join();
  const [park, setPark] = useState<ParkFilter>('all');
  const [query, setQuery] = useState('');
  const [kids, setKids] = useState(false);
  const [type, setType] = useState<TypeFilter>('all');
  const graded = useMemo(() => isGraded(catalog), [catalog]);
  const smallest = persisted.profile?.smallestHeightCm ?? null;

  const [folds, setFolds] = useState<ListFolds>(() => readFolds());
  const toggleFold = (parkId: ParkId, cat: ListCategory, first: ListCategory, open: boolean) => {
    // The browser also reports the opening it does itself at first display: nothing to keep then.
    if (foldOpen(folds, parkId, cat, first) === open) return;
    const next = withFold(folds, parkId, cat, open);
    setFolds(next);
    saveFolds(next);
  };

  // Park by park, then attractions, character meets and shows, each cut by land.
  const sections = useMemo(() => {
    const q = normalizeName(query);
    const ids = parkIds.split(',');
    const byPark = new Map<ParkId, Map<ListCategory, Map<string, Place[]>>>();
    for (const p of catalog.values()) {
      if (park !== 'all' && p.park !== park) continue;
      if (!ids.includes(p.park)) continue;
      if (kids && graded && !forChildren(p, smallest)) continue;
      if (q && !normalizeName(p.name).includes(q)) continue;
      const cat = categoryOf(p);
      if (type !== 'all' && (cat !== 'ride' || (factsOf(p)?.type ?? 'unknown') !== type)) continue;
      let cats = byPark.get(p.park);
      if (!cats) byPark.set(p.park, (cats = new Map()));
      let lands = cats.get(cat);
      if (!lands) cats.set(cat, (lands = new Map()));
      let list = lands.get(p.land);
      if (!list) lands.set(p.land, (list = []));
      list.push(p);
    }
    return ids
      .filter((id) => byPark.has(id))
      .map((id) => {
        const cats = byPark.get(id)!;
        return {
          park: id,
          cats: LIST_CATEGORIES.filter((c) => cats.has(c)).map((c) => {
            const lands = [...cats.get(c)!.entries()].sort(([a], [b]) => a.localeCompare(b, 'fr'));
            return { cat: c, lands, places: lands.flatMap(([, l]) => l) };
          }),
        };
      });
  }, [catalog, park, query, kids, graded, smallest, type, parkIds]);

  // Types present in this park, in the referential order, and rides still without one.
  const types = useMemo(() => {
    const seen = new Set<RideType | 'unknown'>();
    for (const p of catalog.values()) if (categoryOf(p) === 'ride') seen.add(factsOf(p)?.type ?? 'unknown');
    return {
      known: RIDE_TYPES.filter((t) => t !== 'meet' && seen.has(t)),
      unknown: seen.has('unknown'),
    };
  }, [catalog]);

  // A prepared day counts its own share of the list.
  const mine = dayVisit
    ? persisted.wishes.filter(([id]) => {
        const c = store.daysOf(id).chosen;
        return c === '*' || c === dayVisit.dateKey;
      })
    : persisted.wishes;
  const mustCount = mine.filter(([, p]) => p === 'must').length;
  const n = mine.length;
  const chosen = new Set(mine.map(([id]) => id));
  // A search or a type shows its results wherever they are, without changing the stored folds.
  const searching = normalizeName(query) !== '' || type !== 'all';
  const several = sections.length > 1 || parks.length > 1;

  return (
    <div>
      <div class="list-head">
        <h1>{listDay ? `Ma liste : ${dayShort(listDay)}` : 'Ma liste'}</h1>
        {persisted.wishes.length > 0 && (
          <ShareButton
            id="share-list"
            label="Partager ma liste"
            title="Ma liste ParcPilote"
            text={() => {
              const names = (p: Priority) => persisted.wishes.filter(([id, w]) => w === p && catalog.has(id)).map(([id]) => catalog.get(id)!.name);
              return listText(`Ma liste pour ${resort.def.name}`, names('must'), names('nice'), listLink(persisted, location.href) ?? location.href);
            }}
          />
        )}
      </div>
      <ListDayPicker />
      <p class="list-count">
        {n === 0
          ? 'Marquez ce que vous voulez faire : attractions, et spectacles à une séance choisie ou « au meilleur moment ». Les incontournables passent en priorité.'
          : `${n} choix (attractions, rencontres et spectacles)${dayVisit ? ' ce jour-là' : ''}, dont ${mustCount} ${mustCount > 1 ? 'incontournables' : 'incontournable'}.`}
      </p>
      <p class="prio-legend" aria-hidden="true">
        <span>
          <b>★</b> incontournable
        </span>
        <span>
          <b>☆</b> si possible
        </span>
        <span>
          <b>✕</b> non
        </span>
      </p>
      {data.mode === 'manual' && <ProgrammeImport />}
      {(['lunch', 'dinner'] as const).some((m) => persisted.profile?.[m].enabled && persisted.profile[m].mode !== 'free') && (
        <Fold id="meals-title" title="Repas" class="meals fold-mini" summary={mealsSummary(persisted.profile)}>
          <div class="items items-single">
            <MealPicker slot="lunch" />
            <MealPicker slot="dinner" />
          </div>
        </Fold>
      )}
      <Fold id="before-title" title="Avant d’y aller" class="fold-mini" summary="Avis récents, site officiel, relevés des attentes">
        <p class="hint">
          <RecentReviews name={resort.def.name} park="" label={`avis récents sur ${resort.def.name}`} /> ; et, sur chaque attraction (« Détails »), ses avis récents et votre note.
        </p>
        <p>
          <ExternalLink href={resort.def.site}>Site officiel de {resort.def.name}</ExternalLink>
        </p>
        <ParkFacts />
      </Fold>

      <div class="filters">
        {parks.length > 1 && (
          <div class="segmented joined" role="radiogroup" aria-label="Parc">
            {(['all', ...parks.map((p) => p.id)] as const).map((p) => (
              <label key={p}>
                <input type="radio" name="park-filter" checked={park === p} onChange={() => setPark(p)} />
                <span>{p === 'all' ? (parks.length === 2 ? 'Les deux parcs' : 'Tous les parcs') : (parks.find((x) => x.id === p)?.short ?? p)}</span>
              </label>
            ))}
          </div>
        )}
        <label class="visually-hidden" for="search">
          Rechercher une attraction
        </label>
        <input id="search" type="search" placeholder="Rechercher une attraction ou un spectacle" maxLength={60} value={query} onInput={(e) => setQuery((e.target as HTMLInputElement).value)} />
        <div class="filter-row">
          {types.known.length > 0 && (
            <div class="type-filter">
              <label class="visually-hidden" for="type-filter">
                Type
              </label>
              <select id="type-filter" value={type} onChange={(e) => setType((e.target as HTMLSelectElement).value as TypeFilter)}>
                <option value="all">Tous les types</option>
                {types.known.map((t) => (
                  <option key={t} value={t}>
                    {RIDE_TYPE_SHORT[t]}
                  </option>
                ))}
                {types.unknown && <option value="unknown">Type non renseigné</option>}
              </select>
            </div>
          )}
          {graded && (
            <label class="toggle kids-filter">
              <input type="checkbox" checked={kids} onChange={(e) => setKids((e.target as HTMLInputElement).checked)} aria-describedby={kids ? 'kids-hint' : undefined} />
              <span>Pour les enfants</span>
            </label>
          )}
        </div>
      </div>
      {graded && kids && (
        <p class="hint" id="kids-hint">
          {`Attractions douces${smallest !== null ? ` et accessibles à ${smallest} cm` : ''}, et spectacles. Marquez leurs préférées en « Incontournable » : elles passeront en priorité.${types.unknown ? ' Les attractions non renseignées n’apparaissent pas : « Préciser » les ajoute.' : ''}`}
        </p>
      )}

      {sections.length === 0 && (
        <p class="muted">{catalog.size === 0 ? 'La liste du parc se charge ; si elle reste vide, ajoutez vous-même ce que vous voulez faire.' : 'Aucun résultat pour cette recherche.'}</p>
      )}
      {sections.map((s) => {
        const info = parks.find((p) => p.id === s.park);
        const first = s.cats[0]!.cat;
        const CatTitle = several ? 'h3' : 'h2';
        const LandTitle = several ? 'h4' : 'h3';
        const body = s.cats.map(({ cat, lands, places }) => {
          const open = searching || foldOpen(folds, s.park, cat, first);
          const id = `cat-${s.park}-${cat}`.replace(/[^a-z0-9-]/gi, '-');
          const mineHere = places.filter((p) => chosen.has(p.id)).length;
          return (
            <details
              key={cat}
              class={`list-cat list-cat-${cat}`}
              open={open}
              onToggle={(e) => {
                if (!searching) toggleFold(s.park, cat, first, (e.currentTarget as HTMLDetailsElement).open);
              }}
            >
              <summary>
                <CatTitle id={id} class="list-cat-title">
                  {LIST_CATEGORY_LABEL[cat]}
                </CatTitle>
                <span class="list-cat-sum">
                  {places.length}
                  {mineHere > 0 && ` · ${mineHere} dans ma liste`}
                </span>
              </summary>
              {open &&
                lands.map(([land, list]) => (
                  <section key={land} class="land-group" aria-label={`${LIST_CATEGORY_LABEL[cat]} : ${land || info?.name || s.park}`}>
                    {(lands.length > 1 || land !== '') && <LandTitle class="land">{land || whereLabel(land, parks, s.park)}</LandTitle>}
                    <div class="items">
                      {list.map((p) => (p.kind === 'ride' ? <RideItem key={p.id} ride={p} /> : <ShowItem key={p.id} show={p} dayKey={listDay} />))}
                    </div>
                  </section>
                ))}
            </details>
          );
        });
        return several ? (
          <section key={s.park} class={`park-list ${parkClass(parks, s.park)}`} aria-labelledby={`park-${s.park}`}>
            <h2 id={`park-${s.park}`} class="park-title">
              {info?.name ?? s.park}
            </h2>
            {body}
          </section>
        ) : (
          <div key={s.park} class="park-list">
            {body}
          </div>
        );
      })}
      <AddPlace open={data.mode === 'manual' && catalog.size === 0} />
      <LiveCredit />
    </div>
  );
}

/** « Déjeuner sur le pouce vers 12:30, dîner à table vers 19:00 »: the meals section folded. */
function mealsSummary(profile: GroupProfile | null): string | null {
  if (!profile) return null;
  const parts = (['lunch', 'dinner'] as const)
    .filter((m) => profile[m].enabled && profile[m].mode !== 'free')
    .map((m) => `${MEAL_SLOT_LABEL[m]} ${MEAL_MODE_LABEL[profile[m].mode].toLowerCase()} vers ${clockOf(profile[m].atMin)}`);
  return parts.length > 0 ? parts.join(', ') : null;
}

