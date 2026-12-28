import { useState } from 'preact/hooks';
import { Fold } from './Fold';
import type { ParkId } from '../../domain/types';
import type { PlannedVisit } from '../../state/storage';
import { type Tab, useAppState, useStore } from '../context';
import { dayShort } from '../format';
import { STYLE_LABEL, type StyleSettings } from '../../domain/visitStyles';
import { StyleChooser } from './StyleChooser';

/** What the profile chooser needs from the Groupe form: the smallest's height, and where advised settings go. */
export interface StyleHooks {
  readonly smallestHeightCm: number | null;
  readonly onSettings: ((s: StyleSettings) => void) | null;
}

/**
 * Groupe → « Préparer la visite »: how preparing works, the days prepared (parks of each day),
 * and the way to each day's list and plan. Today needs nothing: the plan follows live waits.
 */
export function PrepareVisit({ go, hooks = { smallestHeightCm: null, onSettings: null } }: { go: ((tab: Tab) => void) | null; hooks?: StyleHooks }) {
  const store = useStore();
  const { resort } = useAppState();
  const days = store.plannedDays();
  const planned = new Set(days.map((v) => v.dateKey));
  const offered = store.prepDays().filter((d) => !planned.has(d.dateKey));
  const [pick, setPick] = useState('');
  const [error, setError] = useState<string | null>(null);
  const several = resort.parks.length > 1;

  const add = (e: Event) => {
    e.preventDefault();
    const dateKey = pick || offered[0]?.dateKey || '';
    if (!dateKey || !store.planDay(dateKey)) {
      setError(days.length >= 7 ? 'Sept journées au plus : retirez-en une pour en ajouter une autre.' : 'Choisissez un jour à venir.');
      return;
    }
    setError(null);
    setPick('');
  };

  return (
    <Fold
      id="sec-prepare"
      title="Préparer la visite"
      class="prepare-visit"
      summary={days.length === 0 ? 'Pour une visite à venir' : `${days.length} ${days.length > 1 ? 'journées préparées' : 'journée préparée'} : ${days.map((v) => dayShort(v.dateKey)).join(', ')}`}
    >
      <details class="how">
        <summary>Comment ça marche ?</summary>
      <p>Une visite aujourd’hui ne demande rien de plus : le plan suit les attentes en direct. Pour une visite à venir, d’un jour ou de plusieurs :</p>
      <ol class="prepare-steps">
        <li>
          <strong>Vos journées</strong> : ajoutez chaque jour de visite{several ? ' et cochez les parcs de la journée' : ''}.
        </li>
        <li>
          <strong>Un profil de visite</strong>, si vous le souhaitez (sensations, tout-petits, en amoureux, fans, première visite, visite accessible) : il propose une liste de départ{' '}
          et des réglages, que vous voyez avant de les accepter.
        </li>
        <li>
          <strong>Ma liste</strong>, journée par journée : les attractions (incontournables ou si possible) et les spectacles, à une séance que vous imposez ou « au meilleur moment », choisi par le plan.
        </li>
        <li>
          <strong>Plan</strong> : la journée heure par heure{several ? ', le parc par lequel commencer et le meilleur moment pour changer de parc' : ''}, et une simulation depuis l’entrée ou n’importe quel lieu, à l’heure voulue.
        </li>
        <li>
          <strong>Le jour J</strong> : à l’entrée, ParcPilote propose de commencer ; le plan suit alors les attentes et les vraies séances du jour.
        </li>
      </ol>
      </details>
      {days.length === 0 && (
        <details class="day-style">
          <summary>Choisir un profil de visite</summary>
          <StyleChooser dateKey={null} label="" smallestHeightCm={hooks.smallestHeightCm} onSettings={hooks.onSettings} compact />
        </details>
      )}
      {days.length > 0 && (
        <ul class="prepared-days" aria-label="Journées préparées">
          {days.map((v) => (
            <PreparedDay key={v.dateKey} visit={v} go={go} hooks={hooks} />
          ))}
        </ul>
      )}
      {offered.length > 0 && (
        <form class="row add-day" onSubmit={add} noValidate>
          <div class="field">
            <label for="add-day">Ajouter une journée</label>
            <select id="add-day" value={pick || offered[0]!.dateKey} aria-invalid={error ? 'true' : undefined} aria-describedby={error ? 'add-day-error' : undefined} onChange={(e) => setPick((e.target as HTMLSelectElement).value)}>
              {offered.map((d) => (
                <option key={d.dateKey} value={d.dateKey}>
                  {dayShort(d.dateKey)}
                  {d.published ? '' : ' (horaires habituels)'}
                </option>
              ))}
            </select>
          </div>
          <button class="btn" type="submit">
            Ajouter
          </button>
          {error && (
            <p class="field-error" id="add-day-error" role="alert">
              {error}
            </p>
          )}
        </form>
      )}
    </Fold>
  );
}

function PreparedDay({ visit, go, hooks }: { visit: PlannedVisit; go: ((tab: Tab) => void) | null; hooks: StyleHooks }) {
  const store = useStore();
  const { resort } = useAppState();
  const chosen = store.dayParks(visit).map((p) => p.id);
  const label = dayShort(visit.dateKey);
  const toggle = (id: ParkId, on: boolean) => {
    const next = on ? [...chosen, id] : chosen.filter((x) => x !== id);
    // At least one park a day.
    if (next.length > 0) store.planDay(visit.dateKey, next);
  };
  return (
    <li class="prepared-day">
      <p class="prepared-day-title">
        <strong>{label}</strong>
        {resort.parks.length < 2 ? ` · ${resort.def.name}` : ''}
      </p>
      {resort.parks.length > 1 && (
        <fieldset class="day-parks">
          <legend>
            Parcs<span class="visually-hidden"> du {label}</span>
          </legend>
          {resort.parks.map((p) => (
            <label key={p.id} class="toggle">
              <input
                type="checkbox"
                checked={chosen.includes(p.id)}
                aria-describedby={`parks-hint-${visit.dateKey}`}
                onClick={(e) => {
                  // At least one park a day: the last one stays ticked.
                  if (chosen.length === 1 && chosen.includes(p.id)) e.preventDefault();
                }}
                onChange={(e) => toggle(p.id, (e.target as HTMLInputElement).checked)}
              />
              <span>{p.name}</span>
            </label>
          ))}
          <p class="hint" id={`parks-hint-${visit.dateKey}`}>
            Au moins un parc par journée.
          </p>
        </fieldset>
      )}
      <details class="day-style">
        <summary>
          Profil de visite<span class="visually-hidden"> du {label}</span>
          {visit.style ? ` : ${STYLE_LABEL[visit.style]}` : ''}
        </summary>
        <StyleChooser dateKey={visit.dateKey} label={label} smallestHeightCm={hooks.smallestHeightCm} onSettings={hooks.onSettings} compact />
      </details>
      <div class="row">
        {go && (
          <>
            <button
              class="btn btn-small"
              type="button"
              onClick={() => {
                store.setListDay(visit.dateKey);
                go('list');
              }}
            >
              Ma liste<span class="visually-hidden"> du {label}</span>
            </button>
            <button
              class="btn btn-small"
              type="button"
              onClick={() => {
                store.setPrepDate(visit.dateKey === store.realDay() ? null : visit.dateKey);
                go('plan');
              }}
            >
              Plan<span class="visually-hidden"> du {label}</span>
            </button>
          </>
        )}
        <button class="btn btn-quiet btn-small" type="button" onClick={() => store.cancelVisit(visit.dateKey)}>
          Retirer<span class="visually-hidden"> la journée du {label}</span>
        </button>
      </div>
    </li>
  );
}
