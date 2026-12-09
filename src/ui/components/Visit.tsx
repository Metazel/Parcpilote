import { useEffect, useRef, useState } from 'preact/hooks';
import { formatHM } from '../../domain/time';
import type { ParkInfo } from '../../domain/types';
import type { ParkSwitch, SimStart, StartAdvice } from '../../state/store';
import { useAppState, useStore } from '../context';
import { minutes } from '../format';

const parkName = (parks: readonly ParkInfo[], id: string) => parks.find((p) => p.id === id)?.name ?? id;

/** Several parks: which one to start with, the advised one first, and the group's choice. */
export function StartAdvicePanel({ advice, chosen, onChoose }: { advice: StartAdvice; chosen: string; onChoose: (park: string) => void }) {
  const { resort } = useAppState();
  const best = advice.options[0]!;
  const forced = chosen !== advice.advised;
  return (
    <section class="panel start-advice" aria-labelledby="advice-title">
      <h2 id="advice-title">Par quel parc commencer ?</h2>
      <p>
        Je vous conseille de commencer par <strong>{parkName(resort.parks, advice.advised)}</strong> : {best.mustPlanned}/{best.mustTotal} incontournables et {best.rides} attractions dans la journée, {minutes(best.waitMin)} d’attente estimée.
      </p>
      <fieldset>
        <legend>Commencer par</legend>
        <div class="choice-list">
          {advice.options.map((o) => (
            <label key={o.park} class="choice">
              <input type="radio" name="start-park" checked={chosen === o.park} onChange={() => onChoose(o.park)} />
              <span>
                <strong>{parkName(resort.parks, o.park)}</strong>
                {o.park === advice.advised ? ' (conseillé)' : ''}
                <span class="muted">
                  {' '}
                  · {o.mustPlanned}/{o.mustTotal} incontournables, {o.rides} attractions, {minutes(o.waitMin)} d’attente
                  {o.endAt !== null ? `, fin vers ${formatHM(o.endAt)}` : ''}
                </span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      {forced && <p class="hint">Vous avez choisi de commencer par {parkName(resort.parks, chosen)} : le plan ci-dessous est réorganisé en conséquence.</p>}
    </section>
  );
}

/** When the plan goes from one park to the other. */
export function ParkSwitchNote({ switches }: { switches: readonly ParkSwitch[] }) {
  const { resort } = useAppState();
  if (switches.length === 0) return null;
  return (
    <ul class="reasons park-switches" aria-label="Changements de parc">
      {switches.map((s) => (
        <li key={`${s.at}:${s.to}`}>
          <span>
            <strong>Changer de parc vers {formatHM(s.at)}</strong> : {s.after ? `après ${s.after}, ` : ''}direction {parkName(resort.parks, s.to)} (première étape : {s.next}).
          </span>
        </li>
      ))}
    </ul>
  );
}

/** « Simuler la visite » from the gates or a place, at a time of day. */
export function SimulationPanel({ sim, onSim }: { sim: SimStart | null; onSim: (s: SimStart | null) => void }) {
  const store = useStore();
  const starts = store.simStarts();
  // Read from the fields themselves when « Simuler » is pressed (no state to fall out of step).
  const fromRef = useRef<HTMLSelectElement>(null);
  const atRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const run = () => {
    const key = fromRef.current?.value ?? '';
    const time = atRef.current?.value ?? '';
    const m = /^(\d{2}):(\d{2})$/.exec(time);
    const atMin = m ? Number(m[1]) * 60 + Number(m[2]) : NaN;
    if (!m || !(atMin >= 0 && atMin < 24 * 60) || !starts.some((s) => s.key === key)) {
      setError('Choisissez un point de départ et une heure.');
      return;
    }
    setError(null);
    onSim({ key, atMin });
  };
  return (
    <section class="panel" aria-labelledby="sim-title">
      <h2 id="sim-title">Simuler la visite</h2>
      <p class="hint">Heure par heure, depuis l’entrée ou un lieu du parc : pratique pour savoir quoi faire en arrivant l’après-midi, ou après un spectacle.</p>
      <div class="row sim-form">
        <div class="field">
          <label for="sim-from">Point de départ</label>
          <select id="sim-from" ref={fromRef} defaultValue={sim?.key ?? starts[0]?.key ?? ''}>
            {starts.map((s) => (
              <option key={s.key} value={s.key}>
                {s.label}
              </option>
            ))}
          </select>
        </div>
        <div class="field">
          <label for="sim-at">Heure</label>
          <input
            id="sim-at"
            ref={atRef}
            type="time"
            defaultValue={sim ? `${String(Math.floor(sim.atMin / 60)).padStart(2, '0')}:${String(sim.atMin % 60).padStart(2, '0')}` : '14:00'}
            aria-invalid={error ? 'true' : undefined}
            aria-describedby={error ? 'sim-error' : undefined}
          />
        </div>
      </div>
      {error && (
        <p class="field-error" id="sim-error">
          {error}
        </p>
      )}
      <div class="row">
        <button class="btn" type="button" onClick={run}>
          Simuler
        </button>
        {sim && (
          <button class="btn btn-quiet" type="button" onClick={() => onSim(null)}>
            Revenir à l’ouverture
          </button>
        )}
      </div>
    </section>
  );
}

/** « Programmer cette visite »: on the day, ParcPilote offers to start at the entrance. */
export function ProgramVisit({ dateKey, chosen, advised }: { dateKey: string; chosen: string | null; advised: string | null }) {
  const store = useStore();
  const { resort } = useAppState();
  const visit = store.visitOn(dateKey);
  if (visit) {
    const start = visit.startPark ?? visit.advised;
    return (
      <div class="visit-programmed" role="status">
        <p>
          <strong>Visite programmée</strong>
          {start ? ` : on commence par ${parkName(resort.parks, start)}${visit.startPark ? ' (votre choix)' : ' (conseillé)'}` : ''}. Le jour J, ParcPilote vous proposera de démarrer en arrivant à l’entrée.
        </p>
        <button class="btn btn-quiet btn-small" type="button" onClick={() => store.cancelVisit(dateKey)}>
          Annuler la programmation
        </button>
      </div>
    );
  }
  return (
    <button class="btn btn-primary" type="button" onClick={() => store.programVisit(dateKey, chosen !== null && chosen !== advised ? chosen : null, advised)}>
      Programmer cette visite
    </button>
  );
}

/** On the day of a programmed visit, before « On commence »: where to go, and starting. */
export function VisitStartCard() {
  const store = useStore();
  const { resort, arrivalAt, persisted } = useAppState();
  const ref = useRef<HTMLElement>(null);
  const visit = store.visitWaiting();
  useEffect(() => {
    if (arrivalAt) ref.current?.focus();
  }, [arrivalAt]);
  if (!visit) return null;
  const parks = store.dayParks(visit);
  const start = store.plannedStartPark(visit.dateKey) ?? parks[0]?.id ?? '';
  const others = parks.filter((p) => p.id !== start);
  const atGate = arrivalAt !== null;
  return (
    <section class="panel visit-start" ref={ref} tabIndex={-1} aria-labelledby="visit-start-title">
      <h2 id="visit-start-title">{atGate ? `Vous êtes à l’entrée de ${parkName(resort.parks, arrivalAt)}` : 'Visite programmée aujourd’hui'}</h2>
      <p>
        {parks.length > 1 ? (
          <>
            On commence par <strong>{parkName(resort.parks, start)}</strong>
            {visit.startPark ? ' (votre choix)' : ' (conseillé)'}.{' '}
          </>
        ) : null}
        {atGate ? 'On lance la visite ? Le plan suivra les attentes en direct.' : 'En arrivant à l’entrée, touchez « On commence » : le plan suivra alors les attentes en direct.'}
      </p>
      {atGate && arrivalAt !== start && parks.length > 1 && <p class="hint">Vous êtes devant {parkName(resort.parks, arrivalAt)} : vous pouvez aussi commencer par ce parc.</p>}
      <div class="row">
        <button class="btn btn-primary" type="button" onClick={() => store.startVisit(start)}>
          On commence{parks.length > 1 ? ` par ${parkName(resort.parks, start)}` : ''}
        </button>
        {others.map((p) => (
          <button key={p.id} class="btn btn-quiet" type="button" onClick={() => store.startVisit(p.id)}>
            Commencer plutôt par {p.name}
          </button>
        ))}
      </div>
      {!persisted.settings.useGps && (
        <p class="hint">
          Pour être prévenu en arrivant à l’entrée, activez la position (elle reste sur ce téléphone).{' '}
          <button type="button" class="btn btn-quiet btn-small" onClick={() => store.setUseGps(true)}>
            Activer la position
          </button>
        </p>
      )}
    </section>
  );
}
