import { useEffect, useRef, useState } from 'preact/hooks';
import { childLabel, childrenOf, escapeCandidates, escapeLimit } from '../../domain/children';
import { LiveCredit } from '../components/RideInsights';
import { MINUTE, formatHM, parkDateKey, parkWallTime } from '../../domain/time';
import type { PlanStep } from '../../domain/types';
import { ESCAPE_MAX_RIDES, type PauseKind } from '../../state/storage';
import { useAppState, useStore } from '../context';
import type { Tab } from '../context';
import { MEAL_MODE_LABEL, MEAL_SLOT_LABEL, QUEUE_LABEL, STEP_LABEL, euros, inMinutes, minutes, parkClass, parkShort, stepTitle, whereLabel } from '../format';
import { Carnet } from '../components/Carnet';
import { FreeTimePanel } from '../components/FreeTime';
import { GroupsPanel } from '../components/Groups';
import { MEET_ID } from '../../state/store';
import { Glyph } from '../components/Glyph';
import { ExternalLink } from '../components/ExternalLink';
import { HOT_C, SKY_LABEL, WEATHER_CREDIT_URL, weatherNews } from '../../data/weather';
import { WeatherGlyph } from '../components/WeatherGlyph';
import { VisitStartCard } from '../components/Visit';
import { NowGauge } from '../components/Plateau';
import { ChipIcon } from '../components/Icons';
import { gestureKnown, useSwipe } from '../swipe';

interface Props {
  readonly go: (tab: Tab) => void;
  readonly report: (placeId: string) => void;
}


function doneLabel(step: PlanStep): string {
  if (step.targetId === MEET_ID) return 'On s’est retrouvés';
  switch (step.kind) {
    case 'show':
      return 'Spectacle vu';
    case 'meal':
      return 'Repas terminé';
    default:
      return 'Attraction faite';
  }
}

/** What the members outside the card party (Carte Facilité or de Priorité: holder + 4) do. */
function OthersNote({ step }: { step: PlanStep }) {
  const o = step.others;
  if (!o) return null;
  const who = o.count === 1 ? 'La personne hors carte' : `Les ${o.count} personnes hors carte`;
  return (
    <p class="party-note">
      {o.rides
        ? `${who} : ${QUEUE_LABEL[o.queue]}, environ ${minutes(o.waitMin)} d'attente. Retrouvailles à la sortie vers ${formatHM(step.endAt)}.`
        : `${who} : pas de file assez rapide ici. Pause ou attraction voisine, retrouvailles à la sortie vers ${formatHM(step.endAt)}.`}
    </p>
  );
}

/** Practical notes for a meal stop: way out for a picnic, booking, menu. */
function MealNotes({ step }: { step: PlanStep }) {
  const meal = step.meal!;
  const { resort } = useAppState();
  return (
    <>
      {meal.reentryMin > 0 && (
        <p class="queue-note">Sortie du parc, puis nouveau contrôle de sécurité au retour : {minutes(meal.reentryMin)} comptées dans la durée.</p>
      )}
      {meal.mode === 'table' && meal.reservationAt === null && (
        <p class="queue-note">Réservation conseillée : indiquez votre créneau dans Ma liste, rubrique Repas, pour caler le plan dessus.</p>
      )}
      {meal.mode === 'free' && <p class="queue-note">Pause où vous voulez, sans détour.</p>}
      {(meal.mode === 'quick' || meal.mode === 'table') && step.targetId && (
        <p class="queue-note">
          <ExternalLink href={meal.url ?? resort.def.dining.restaurantsUrl}>{meal.url ? 'Voir le menu' : 'Menus sur le site officiel'}</ExternalLink>
        </p>
      )}
    </>
  );
}

/** Registration step: the holder gets a return time; the user records the one actually given. */
function EasyAccessForm({ step }: { step: PlanStep }) {
  const store = useStore();
  const { now } = useAppState();
  const [time, setTime] = useState('');
  const [error, setError] = useState<string | null>(null);
  const submit = (e: Event) => {
    e.preventDefault();
    const m = /^(\d{2}):(\d{2})$/.exec(time || formatHM(step.returnAt ?? now));
    if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) {
      setError('Indiquez l’heure de retour donnée par le Cast Member.');
      return;
    }
    if (!store.registerEasyAccess(step.targetId, parkWallTime(now, Number(m[1]) * 60 + Number(m[2])))) {
      setError('Heure de retour invalide : elle doit être dans les prochaines heures.');
      return;
    }
    setError(null);
  };
  return (
    <form onSubmit={submit} noValidate>
      <div class="field">
        <label for="easy-return">Heure de retour donnée</label>
        <input id="easy-return" type="time" value={time || formatHM(step.returnAt ?? now)} onInput={(e) => setTime((e.target as HTMLInputElement).value)} />
      </div>
      {error && (
        <p role="alert" class="queue-note">
          {error}
        </p>
      )}
      <button class="btn btn-primary btn-block" type="submit">
        Inscription faite
      </button>
    </form>
  );
}

/**
 * The ticket is replaced (and slides in) when the next step changes. When that change comes
 * from one of its own buttons, keyboard and screen reader users land on the new title.
 */
let refocusTicket = false;

function NextSign({ step, now, report, go }: { step: PlanStep; now: number; report: (id: string) => void; go: (tab: Tab) => void }) {
  const store = useStore();
  const titleRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (refocusTicket) titleRef.current?.focus();
    refocusTicket = false;
  }, []);
  const act = (fn: () => void) => () => {
    refocusTicket = true;
    setTimeout(() => (refocusTicket = false), 1000);
    fn();
  };
  const state = useAppState();
  const place = step.targetId ? state.catalog.get(step.targetId) : undefined;
  const meal = step.kind === 'meal' ? step.meal : null;
  const timed = step.latestDepartAt !== null && step.kind !== 'meal';
  const late = timed && step.latestDepartAt! < now;
  const booking = step.kind === 'easy-book';
  const held = state.persisted.day.easyAccess;
  const note = step.targetId ? (state.persisted.notes[state.resort.def.id]?.[step.targetId] ?? null) : null;
  const canLater = step.targetId !== '' && !meal && !booking;
  const swipe = useSwipe<HTMLElement>(canLater ? act(() => store.postpone(step.targetId)) : null, booking ? null : act(() => store.completeStep(step)));
  const side = swipe.side ? ` swipe-${swipe.side}` : '';

  return (
    <div class={`swipe-wrap${side}`}>
    <div class="swipe-hints" aria-hidden="true">
      <span class="swipe-done">✓ C’est fait</span>
      {canLater && <span class="swipe-later">Plus tard</span>}
    </div>
    <section
      ref={swipe.ref}
      class={`sign ticket ${meal ? 'meal' : parkClass(state.resort.parks, step.position.park)}${swipe.dragging ? ' dragging' : ''}`}
      aria-labelledby="next-title"
      {...swipe.handlers}
    >
      <div class="ticket-band">
        <p class="sign-kind">
          <Glyph kind={step.kind} size={18} />
          Prochaine étape : {meal ? `${MEAL_SLOT_LABEL[meal.slot].toLowerCase()}, ${MEAL_MODE_LABEL[meal.mode].toLowerCase()}` : step.targetId === MEET_ID ? 'rendez-vous' : STEP_LABEL[step.kind].toLowerCase()}
          {step.departAt > now + MINUTE ? `, départ ${inMinutes(step.departAt, now)}` : ''}
        </p>
      </div>
      <div class="ticket-main">
        <h1 id="next-title" class="sign-title" ref={titleRef} tabIndex={-1}>
          {meal ? (step.targetId ? step.name : MEAL_SLOT_LABEL[meal.slot]) : stepTitle(step)}
        </h1>
        <p class="sign-where">
          {meal
            ? step.targetId
              ? `${parkShort(state.resort.parks, step.position.park)}${meal.reentryMin > 0 ? ', hors du parc' : ''}`
              : 'Où vous voulez, près de votre position'
            : whereLabel(place?.land ?? '', state.resort.parks, step.position.park)}
        </p>
        {note && <p class="ticket-note">Votre note : {note}</p>}
      </div>
      <div class="ticket-perf" aria-hidden="true" />
      <div class="ticket-stub">
      <dl class="facts">
        {meal ? (
          <>
            <div>
              <dt>{step.targetId ? 'de marche' : 'au plus tard'}</dt>
              <dd>{step.targetId ? minutes(step.walkMin) : formatHM(step.latestDepartAt ?? step.startAt)}</dd>
            </div>
            <div>
              <dt>{meal.reservationAt !== null ? 'réservation' : 'début'}</dt>
              <dd>{formatHM(meal.reservationAt ?? step.startAt)}</dd>
            </div>
            <div>
              <dt>durée</dt>
              <dd>{minutes(Math.round((step.endAt - step.startAt) / MINUTE))}</dd>
            </div>
          </>
        ) : booking ? (
          <>
            <div>
              <dt>de marche</dt>
              <dd>{minutes(step.walkMin)}</dd>
            </div>
            <div>
              <dt>retour prévu</dt>
              <dd>{formatHM(step.returnAt ?? step.endAt)}</dd>
            </div>
            <div>
              <dt>arrivée</dt>
              <dd>{formatHM(step.arriveAt)}</dd>
            </div>
          </>
        ) : (
          <>
            <div>
              <dt>de marche</dt>
              <dd>{minutes(step.walkMin)}</dd>
            </div>
            <div>
              <dt>{step.kind === 'show' ? 'avant le début' : "d'attente"}</dt>
              <dd>{minutes(step.waitMin)}</dd>
            </div>
            <div>
              <dt>{timed ? 'partir avant' : 'arrivée'}</dt>
              <dd>{formatHM(timed ? step.latestDepartAt! : step.arriveAt)}</dd>
            </div>
          </>
        )}
      </dl>
      {booking && (
        <p class="queue-note">
          Présentez la Carte Facilité à l'entrée Premier Access pour obtenir l'heure de retour. En attendant, le plan enchaîne d'autres attractions en file normale.
        </p>
      )}
      {step.queue === 'easy' && (
        <p class="queue-note">
          Passez par l'{QUEUE_LABEL.easy}
          {held && held.rideId === step.targetId ? `, à partir de ${formatHM(held.returnAt)}.` : '.'}
        </p>
      )}
      {step.queue === 'priority' && (
        <p class="queue-note">
          Présentez la Carte de Priorité à l’entrée de l’attraction : accès dédié ou file Premier Access selon l’attraction, prioritaire mais pas toujours immédiat (attente estimée).
        </p>
      )}
      {step.queue && step.queue !== 'standby' && step.queue !== 'easy' && step.queue !== 'priority' && (
        <p class="queue-note">
          Prenez la {QUEUE_LABEL[step.queue]}
          {step.queue === 'single' ? ' : vous serez séparés, retrouvez-vous à la sortie.' : '.'}
        </p>
      )}
      <OthersNote step={step} />
      {meal && <MealNotes step={step} />}
      {late ? (
        <p class="queue-note">Départ conseillé dépassé : y aller maintenant reste possible si vous vous pressez.</p>
      ) : (
        step.kind === 'show' && step.latestDepartAt !== null && step.departAt > step.latestDepartAt && (
          <p class="queue-note">Moins de marge que voulu : arrivée {Math.round((step.startAt - step.arriveAt) / MINUTE)} min avant le début, places sans doute moins bonnes.</p>
        )
      )}
      {step.kind === 'ride' && <UnusualWait rideId={step.targetId} />}
      {booking && <EasyAccessForm step={step} />}
      {!booking && (
        <button class="btn btn-primary btn-block" type="button" onClick={act(() => store.completeStep(step))}>
          {doneLabel(step)}
        </button>
      )}
      <div class="ticket-actions">
        <button class="chip" type="button" onClick={act(() => store.skipStep(step))}>
          <ChipIcon name="skip" />
          Passer
        </button>
        {canLater && (
          <button class="chip" type="button" onClick={act(() => store.postpone(step.targetId))} aria-label={`Plus tard : ${stepTitle(step)} revient dans le plan dans une heure`}>
            <ChipIcon name="later" />
            Plus tard
          </button>
        )}
        {step.targetId && step.walkMin > 0 && (
          <button class="chip" type="button" onClick={() => go('map')}>
            <ChipIcon name="route" />
            Trajet
          </button>
        )}
        {step.targetId && !meal && (
          <button class="chip" type="button" onClick={() => report(step.targetId)}>
            <ChipIcon name="report" />
            Signaler
          </button>
        )}
        {(step.kind === 'ride' || step.kind === 'pa') && step.waitMin >= 10 && (
          <button class="chip" type="button" onClick={() => go('games')}>
            <ChipIcon name="dice" />
            Jouer<span class="visually-hidden"> en attendant</span>
          </button>
        )}
      </div>
      {!booking && !gestureKnown() && <p class="swipe-tip">Glissez : à droite c’est fait{canLater ? ', à gauche plus tard' : ''}.</p>}
      </div>
    </section>
    </div>
  );
}

/** Park weather: rain coming or under way (with where to stay dry), heat (with water). */
function WeatherPanel({ go }: { go: (tab: Tab) => void }) {
  const store = useStore();
  const { weather, now } = useAppState();
  if (!weather) return null;
  const news = weatherNews(weather, now, formatHM);
  const wet = weather.rainingNow || (weather.rainStartsAt !== null && weather.rainStartsAt - now <= 60 * MINUTE);
  const hot = !wet && weather.maxFeelsC !== null && weather.maxFeelsC >= HOT_C;
  const covered = wet ? store.coveredNearby(3) : [];
  const water = hot ? store.nearest('water', 1)[0] : undefined;
  return (
    <section class="panel weather" aria-labelledby="weather-title">
      <h2 id="weather-title">Météo du parc</h2>
      <div class="weather-now">
        <WeatherGlyph sky={weather.sky} night={weather.night} size={72} />
        <div>
          <p class="weather-sky">
            {SKY_LABEL[weather.sky]}
            {weather.tempC !== null && (
              <span class="num">
                {' '}
                · {`${Math.round(weather.tempC)}\u00a0°C`}{weather.feelsC !== null && Math.round(weather.feelsC) !== Math.round(weather.tempC) ? ` (ressenti ${Math.round(weather.feelsC)} °C)` : ''}
              </span>
            )}
          </p>
          <p>{news ?? 'Pas de pluie prévue dans les trois heures.'}</p>
        </div>
      </div>
      {weather.hours.length > 0 && (
        <ul class="weather-hours" aria-label="Prochaines heures">
          {weather.hours.map((h) => (
            <li key={h.at}>
              <span class="muted">{formatHM(h.at)}</span>
              <WeatherGlyph sky={h.sky} size={36} label={false} />
              <span>{SKY_LABEL[h.sky]}</span>
              {h.feelsC !== null && <span class="muted num">{`${Math.round(h.feelsC)}\u00a0°C`}</span>}
            </li>
          ))}
        </ul>
      )}
      {wet &&
        (covered.length > 0 ? (
          <ul class="waits nearby" aria-label="À l’abri près d’ici">
            {covered.map((c) => (
              <li key={c.ride.id}>
                <span>
                  <span class="nearby-name">{c.ride.name}</span>
                  <span class="muted num">
                    {' '}
                    {minutes(c.walkMin)} à pied, {minutes(c.waitMin)} d’attente
                  </span>
                </span>
                <button class="btn btn-small" type="button" aria-label={`On y va : ${c.ride.name}`} onClick={() => store.fillWith(c.ride.id)}>
                  On y va
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p class="hint">Pour s’abriter : « Un besoin ? » → S’asseoir montre les abris connus.</p>
        ))}
      {hot && (
        <p class="hint">
          Buvez souvent et faites des pauses à l’ombre.
          {water && (
            <>
              {' '}
              Point d’eau le plus proche : {water.poi.name}, {minutes(Math.max(1, Math.round(water.min)))} à pied.{' '}
              <button
                type="button"
                class="btn btn-quiet btn-small"
                onClick={() => {
                  store.setMapFocus(water.poi.id);
                  go('map');
                }}
              >
                Itinéraire<span class="visually-hidden"> vers {water.poi.name}</span>
              </button>
            </>
          )}
        </p>
      )}
      <p class="footer-note">
        Données météo : <ExternalLink href={WEATHER_CREDIT_URL}>Open-Meteo.com</ExternalLink> (licence CC BY 4.0), prévisions indicatives.
      </p>
    </section>
  );
}

type Need = 'toilets' | 'water' | 'food' | 'rest' | 'shop' | 'pause';
const NEEDS: ReadonlyArray<readonly [Need, string]> = [
  ['toilets', 'Toilettes'],
  ['water', 'Eau'],
  ['food', 'Manger'],
  ['rest', 'S’asseoir'],
  ['shop', 'Boutique'],
  ['pause', 'Pause'],
];

/** Unforeseen needs: the nearest toilets, water or food, or a break that shifts the plan. */
function NeedPanel({ go }: { go: (tab: Tab) => void }) {
  const store = useStore();
  const { persisted } = useAppState(); // re-render with position and data
  const [need, setNeed] = useState<Need | null>(null);
  const near = need && need !== 'pause' ? store.nearest(need) : [];
  return (
    <section class="panel need" aria-labelledby="need-title">
      <h2 id="need-title">Un besoin ?</h2>
      <div class="row need-buttons">
        {NEEDS.map(([k, label]) => (
          <button key={k} class={`btn btn-small${need === k ? ' btn-primary' : ''}`} type="button" aria-pressed={need === k} onClick={() => setNeed(need === k ? null : k)}>
            {label}
          </button>
        ))}
      </div>
      {need === 'pause' && (
        <div>
          <p class="hint">Le plan repart après la pause, depuis l’endroit où vous êtes.</p>
          <div class="row">
            <button
              class="btn btn-small btn-primary"
              type="button"
              onClick={() => {
                store.startPause('pause');
                setNeed(null);
              }}
            >
              Jusqu’à ce qu’on ait fini
            </button>
            {[15, 30, 45].map((m) => (
              <button
                key={m}
                class="btn btn-small"
                type="button"
                onClick={() => {
                  store.pause(m);
                  setNeed(null);
                }}
              >
                {m} min
              </button>
            ))}
          </div>
        </div>
      )}
      {(need === 'toilets' || need === 'food') && !persisted.day.openPause && (
        <button
          class="btn btn-small btn-block need-stop"
          type="button"
          onClick={() => {
            store.startPause(need);
            setNeed(null);
          }}
        >
          {need === 'toilets' ? 'On y va : mettre la visite en pause' : 'On s’arrête manger : mettre la visite en pause'}
        </button>
      )}
      {need && need !== 'pause' && (
        near.length > 0 ? (
          <ul class="waits nearby" aria-label={`${NEEDS.find(([k]) => k === need)?.[1]} les plus proches`}>
            {near.map(({ poi, min }) => (
              <li key={poi.id}>
                <span>
                  <span class="nearby-name">{poi.name}</span>
                  <span class="muted num"> {minutes(min)} à pied</span>
                </span>
                <button
                  class="btn btn-small"
                  type="button"
                  aria-label={`Itinéraire vers ${poi.name}`}
                  onClick={() => {
                    store.setMapFocus(poi.id);
                    go('map');
                  }}
                >
                  Itinéraire
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p class="muted">
            {need === 'rest' || need === 'shop'
              ? 'Aucun lieu de ce type connu dans ce parc pour l’instant (données OpenStreetMap).'
              : 'Aucun lieu de ce type connu : les données OpenStreetMap ne sont pas chargées (réseau requis une première fois).'}
          </p>
        )
      )}
    </section>
  );
}

/** A break in progress, with a way out. */
const PAUSE_LABEL: Record<PauseKind, string> = { toilets: 'Pause toilettes', food: 'Pause repas', pause: 'Pause' };

function PauseBanner() {
  const store = useStore();
  const { persisted, now } = useAppState();
  const until = persisted.day.pauseUntil;
  const open = persisted.day.openPause;
  if (open) {
    const since = Math.max(0, Math.round((now - open.since) / 60_000));
    return (
      <section class="panel pause-banner pause-open" aria-labelledby="pause-title">
        <h2 id="pause-title">
          {PAUSE_LABEL[open.kind]} depuis {since} min
        </h2>
        <p class="hint">Prenez votre temps : le plan est recalculé à votre retour, et l’application dit ce qui ne tient plus dans la journée.</p>
        <button class="btn btn-primary btn-block pause-done" type="button" onClick={() => store.endPause()}>
          On a fini !
        </button>
      </section>
    );
  }
  if (until === null || until <= now) return null;
  return (
    <section class="panel pause-banner" role="status">
      <p>
        Pause jusqu’à <strong>{formatHM(until)}</strong> : le plan reprend ensuite.
      </p>
      <button class="btn btn-small" type="button" onClick={() => store.resume()}>
        Reprendre maintenant
      </button>
    </section>
  );
}

function PremierAccessAdvice() {
  const store = useStore();
  const { advice, now, resort } = useAppState();
  const [open, setOpen] = useState(false);
  const [time, setTime] = useState('');
  const [error, setError] = useState<string | null>(null);
  if (!advice) return null;

  const confirm = (e: Event) => {
    e.preventDefault();
    const m = /^(\d{2}):(\d{2})$/.exec(time || formatHM(advice.returnStart));
    if (!m) {
      setError('Indiquez l’heure de début du créneau acheté.');
      return;
    }
    const hh = Number(m[1]);
    const mm = Number(m[2]);
    if (hh > 23 || mm > 59) {
      setError('Heure invalide.');
      return;
    }
    const start = parkWallTime(advice.returnStart, hh * 60 + mm);
    if (start + 60 * MINUTE < now) {
      setError('Ce créneau est déjà passé.');
      return;
    }
    if (!store.bookPremierAccess(advice.attractionId, start, advice.priceCents)) {
      setError('Achat non enregistré : budget Premier Access dépassé.');
      return;
    }
    setOpen(false);
    setError(null);
  };

  return (
    <section class="panel" aria-labelledby="pa-title">
      <h2 id="pa-title">Premier Access conseillé{'\u00a0'}: {advice.name}</h2>
      <p>
        Environ {advice.gainMin} min gagnées sur {advice.standbyMin} min d'attente prévue, pour {euros(advice.priceCents)} par personne (
        {euros(advice.groupPriceCents)} pour le groupe). Créneau proposé : {formatHM(advice.returnStart)}–{formatHM(advice.returnEnd)}.
      </p>
      {advice.afterShow && (
        <p>
          Pendant l’attente de {advice.afterShow.name} (fin vers {formatHM(advice.afterShow.end)}) : ce créneau tombe juste après, la place gardée devient du temps gagné sur l’attraction suivante.
        </p>
      )}
      <p class="hint">L'achat se fait dans l'application officielle du parc. Enregistrez ensuite le créneau ici pour l'intégrer au plan.</p>
      {open ? (
        <form onSubmit={confirm} noValidate>
          <div class="field">
            <label for="pa-start">Début du créneau acheté</label>
            <input id="pa-start" type="time" value={time || formatHM(advice.returnStart)} onInput={(e) => setTime((e.target as HTMLInputElement).value)} />
          </div>
          {error && (
            <p role="alert" class="hint">
              {error}
            </p>
          )}
          <div class="row">
            <button class="btn btn-primary btn-small" type="submit">
              Enregistrer le créneau
            </button>
            <button class="btn btn-quiet btn-small" type="button" onClick={() => setOpen(false)}>
              Annuler
            </button>
          </div>
        </form>
      ) : (
        <div class="row">
          <button class="btn btn-small" type="button" onClick={() => setOpen(true)}>
            J'ai acheté
          </button>
          <ExternalLink class="btn btn-quiet btn-small" href={resort.def.site}>
            Site officiel
          </ExternalLink>
        </div>
      )}
    </section>
  );
}

/** The registration currently held, with a way to drop it. */
function EasyAccessHeld() {
  const store = useStore();
  const { persisted, catalog, now } = useAppState();
  const held = persisted.day.easyAccess;
  if (!held || !persisted.profile?.easyAccess) return null;
  const name = catalog.get(held.rideId)?.name ?? held.rideId;
  return (
    <section class="panel" aria-labelledby="easy-title">
      <h2 id="easy-title">Carte Facilité{'\u00a0'}: {name}</h2>
      <p>
        {held.returnAt > now ? `Retour à partir de ${formatHM(held.returnAt)} (${inMinutes(held.returnAt, now)}).` : `Accessible depuis ${formatHM(held.returnAt)}.`} Pas d'autre inscription
        possible d'ici là.
      </p>
      <button class="btn btn-quiet btn-small" type="button" onClick={() => store.cancelEasyAccess()}>
        Annuler l'inscription
      </button>
    </section>
  );
}

export function NowScreen({ go, report }: Props) {
  const store = useStore();
  const state = useAppState();
  const { plan, now, persisted, snapshot } = state;

  if (!snapshot) {
    if (state.data.mode === 'unavailable') {
      return (
        <div class="empty">
          <h1>Données de {state.resort.def.name} inaccessibles</h1>
          <p class="muted">{state.data.message ?? 'Une connexion est nécessaire au premier chargement de ce parc.'} Vous pouvez aussi choisir un autre parc.</p>
          <div class="row">
            <button class="btn btn-primary" type="button" onClick={() => void store.refresh()}>
              Réessayer
            </button>
            <button class="btn" type="button" onClick={() => go('profile')}>
              Changer de parc
            </button>
          </div>
        </div>
      );
    }
    return (
      <div class="empty" role="status">
        <h1>Chargement des temps d'attente…</h1>
      </div>
    );
  }

  if (persisted.wishes.length === 0 && persisted.day.shows.length === 0) {
    return (
      <div class="empty">
        <h1>Que voulez-vous faire aujourd'hui ?</h1>
        <p class="muted">Choisissez vos attractions incontournables et vos spectacles : l'itinéraire se calcule tout seul, puis s'adapte aux attentes et aux pannes.</p>
        <div class="row">
          <button class="btn btn-primary" type="button" onClick={() => go('list')}>
            Choisir les attractions
          </button>
          <button
            class="btn"
            type="button"
            onClick={() => {
              store.setPrepDate(store.prepDays()[0]?.dateKey ?? null);
              go('plan');
            }}
          >
            Préparer une visite à venir
          </button>
        </div>
        {(persisted.day.groups.length > 0 || persisted.day.meeting) && <GroupsPanel go={go} />}
      </div>
    );
  }

  if (!plan && state.planPending) {
    return (
      <div class="empty" role="status">
        <h1>Calcul de l'itinéraire…</h1>
      </div>
    );
  }

  const [first, ...rest] = plan?.steps ?? [];
  const parkClosed = Object.values(snapshot.hours).every((h) => now >= h.close || now < h.open - 60 * MINUTE);
  const nextDay = parkClosed ? (store.prepDays()[0] ?? null) : null;

  return (
    <div class="now-layout">
      <div class="now-main">
      <VisitStartCard />
      <PauseBanner />
      <FreeTimePanel />
      {plan && <NowGauge log={persisted.day.log} steps={plan.steps} wishes={persisted.wishes} onOpen={() => go('plan')} />}
      {first ? (
        <NextSign key={`${first.kind}:${first.targetId}:${first.rep}`} step={first} now={now} report={report} go={go} />
      ) : store.freeTime() ? null : (
        <div class="empty">
          <h1>{parkClosed ? (state.resort.parks.length > 1 ? 'Les parcs sont fermés' : 'Le parc est fermé') : 'Rien d’autre de faisable'}</h1>
          <p class="muted">
            {parkClosed
              ? state.data.mode === 'demo'
                ? 'Changez l’heure simulée dans Groupe pour rejouer la journée.'
                : state.resort.def.features.demo
                  ? 'Le plan en direct reprendra à l’ouverture. Vous pouvez préparer votre visite sur une journée simulée.'
                  : 'Le plan reprendra à l’ouverture. Préparez votre liste en attendant.'
              : 'Tout ce qui reste dans votre liste est fait, fermé ou hors de portée avant la fermeture. Ajoutez des attractions pour continuer.'}
          </p>
          <div class="row">
            {parkClosed && nextDay && (
              <button
                class="btn btn-primary"
                type="button"
                onClick={() => {
                  store.setPrepDate(nextDay.dateKey);
                  go('plan');
                }}
              >
                {nextDay.dateKey === parkDateKey(now) ? 'Par où commencer aujourd’hui' : 'Préparer ma prochaine visite'}
              </button>
            )}
            {parkClosed && state.data.mode !== 'demo' && state.resort.def.features.demo && (
              <button class="btn btn-primary" type="button" onClick={() => store.setSource('demo')}>
                Préparer sur une journée simulée
              </button>
            )}
            <button class="btn" type="button" onClick={() => go('list')}>
              Modifier ma liste
            </button>
          </div>
        </div>
      )}
      </div>

      <div class="now-side">
      <NeedPanel go={go} />
      <EscapePanel />
      <EasyAccessHeld />
      <Glance rest={rest} go={go} />
      <LiveCredit />
      </div>
    </div>
  );
}

type GlanceId = 'pa' | 'then' | 'weather' | 'groups' | 'carnet';

/**
 * The rest of the day at a glance: one small tile per subject with what matters now (next
 * steps, sky, other groups, stamps). A tile opens its panel below; one at a time, so the
 * screen stays a screen.
 */
function Glance({ rest, go }: { rest: readonly PlanStep[]; go: (tab: Tab) => void }) {
  const { weather, now, persisted, advice } = useAppState();
  const [open, setOpen] = useState<GlanceId | null>(null);
  const { groups, meeting, log } = persisted.day;
  const next = rest[0];
  const stamps = log.filter((e) => e.kind !== 'meal').length;
  const news = weather ? weatherNews(weather, now, formatHM) : null;
  const tiles: Array<{ id: GlanceId; label: string; value: string; icon: preact.ComponentChildren }> = [];
  if (advice) {
    tiles.push({ id: 'pa', label: `Coupe-file, ${euros(advice.priceCents)}`, value: advice.name, icon: <Glyph kind="pa" size={18} /> });
  }
  if (next) {
    tiles.push({
      id: 'then',
      label: `Ensuite, ${formatHM(next.kind === 'ride' || next.kind === 'pa' ? next.arriveAt : next.startAt)}`,
      value: next.kind === 'easy-book' ? `Inscription : ${next.name}` : stepTitle(next),
      icon: <Glyph kind={next.kind} size={18} />,
    });
  }
  if (weather) {
    const temp = weather.tempC !== null ? `${Math.round(weather.tempC)}\u00a0°C` : '';
    tiles.push({
      id: 'weather',
      label: 'Météo',
      value: news ?? [SKY_LABEL[weather.sky], temp].filter(Boolean).join(', '),
      icon: <WeatherGlyph sky={weather.sky} night={weather.night} size={22} />,
    });
  }
  tiles.push({
    id: 'groups',
    label: 'Groupes',
    value: meeting ? `Rendez-vous à ${formatHM(meeting.at)}` : groups.length > 0 ? `${groups.length} ${groups.length > 1 ? 'autres groupes' : 'autre groupe'}` : 'Se retrouver',
    icon: <ChipIcon name="route" />,
  });
  tiles.push({
    id: 'carnet',
    label: 'Carnet',
    value: stamps === 0 ? 'Aucun tampon' : `${stamps} ${stamps > 1 ? 'tampons' : 'tampon'}`,
    icon: <Glyph kind="ride" size={18} />,
  });
  const shown = open && tiles.some((t) => t.id === open) ? open : null;

  return (
    <section class="glance" aria-label="La journée en un coup d’œil">
      <ul class="glance-tiles">
        {tiles.map((t) => (
          <li key={t.id}>
            <button
              type="button"
              class="glance-tile"
              aria-expanded={shown === t.id}
              aria-controls={`glance-${t.id}`}
              onClick={() => setOpen(shown === t.id ? null : t.id)}
            >
              <span class="glance-icon" aria-hidden="true">
                {t.icon}
              </span>
              <span class="glance-label">{t.label}</span>
              <span class="glance-value">{t.value}</span>
            </button>
          </li>
        ))}
      </ul>
      {shown && (
        <div id={`glance-${shown}`} class="glance-panel">
          {shown === 'pa' && <PremierAccessAdvice />}
          {shown === 'then' && <ThenPanel rest={rest} go={go} />}
          {shown === 'weather' && <WeatherPanel go={go} />}
          {shown === 'groups' && <GroupsPanel go={go} />}
          {shown === 'carnet' && <Carnet />}
        </div>
      )}
    </section>
  );
}

function ThenPanel({ rest, go }: { rest: readonly PlanStep[]; go: (tab: Tab) => void }) {
  return (
    <section class="panel" aria-labelledby="then-title">
      <h2 id="then-title">Ensuite</h2>
      <ol class="reasons">
        {rest.slice(0, 4).map((s, i) => (
          <li key={`${s.kind}:${s.targetId}:${i}`}>
            <span>{s.kind === 'easy-book' ? `Inscription Carte Facilité : ${s.name}` : stepTitle(s)}</span>
            <span class="num muted">{formatHM(s.kind === 'ride' || s.kind === 'pa' ? s.arriveAt : s.startAt)}</span>
          </li>
        ))}
      </ol>
      <button class="btn btn-quiet btn-small" type="button" onClick={() => go('plan')}>
        Voir tout le plan
      </button>
    </section>
  );
}

/**
 * « Escapade des grands »: the older ones leave for a ride the little ones cannot do, and
 * rejoin the group. Their return time and the meeting place follow the group's plan.
 */
/** A queue far longer than usual at this time: say so, the « Plus tard » button is just below. */
function UnusualWait({ rideId }: { rideId: string }) {
  const store = useStore();
  useAppState();
  const w = store.unusualWait(rideId);
  if (!w) return null;
  return (
    <p class="queue-note">
      Attente inhabituelle : {minutes(w.now)} au lieu d’environ {minutes(w.usual)} à cette heure. « Plus tard » la remet dans le plan dans une heure.
    </p>
  );
}

function EscapePanel() {
  const store = useStore();
  const { persisted, plan, catalog, now } = useAppState();
  const [open, setOpen] = useState(false);
  const profile = persisted.profile;
  const children = profile ? childrenOf(profile) : [];
  const candidates = escapeCandidates(children);
  const [going, setGoing] = useState<readonly number[] | null>(null);
  const chosen = (going ?? candidates).filter((i) => candidates.includes(i));
  const escape = persisted.day.escape;
  if (!profile?.escape || profile.smallestHeightCm === null) return null;
  if (escape) {
    const late = now > escape.returnAt;
    const done = new Set([escape.rideId, ...escape.before.map((b) => b.id)]);
    const more = escape.before.length + 1 < ESCAPE_MAX_RIDES ? store.escapeOptions().filter((o) => !done.has(o.ride.id)).slice(0, 3) : [];
    return (
      <section class="panel escape escape-on" aria-labelledby="escape-title">
        <h2 id="escape-title">Escapade des grands : {[...escape.before.map((b) => b.name), escape.name].join(', puis ')}</h2>
        {escape.who && <p class="muted">{escape.who === 'les adultes' ? 'Des adultes sont partis.' : `${escape.who}, avec un adulte.`}</p>}
        <p>
          Retour prévu vers <strong class="num">{formatHM(escape.returnAt)}</strong>
          {escape.meet ? (
            <>
              , rendez-vous <strong>{escape.meet}</strong> (là où sera le groupe).
            </>
          ) : (
            ', là où ils vous ont laissés.'
          )}
        </p>
        {late && <p class="queue-note">L’heure prévue est passée : un appel ou un message pour se retrouver ?</p>}
        {!late && more.length > 0 && (
          <details class="escape-more">
            <summary>Ils veulent en enchaîner une autre</summary>
            <ul class="waits escape-list" aria-label="Attraction à enchaîner pour les grands">
              {more.map((o) => (
                <li key={o.ride.id}>
                  <span>
                    <span class="nearby-name">{o.ride.name}</span>
                    <span class="muted num"> {minutes(o.waitMin)} d’attente</span>
                  </span>
                  <button class="btn btn-small" type="button" aria-label={`Ils enchaînent : ${o.ride.name}`} onClick={() => store.startEscape(o.ride.id)}>
                    Ils enchaînent
                  </button>
                </li>
              ))}
            </ul>
          </details>
        )}
        <div class="row">
          <button class="btn btn-primary" type="button" onClick={() => store.endEscape()}>
            Ils sont revenus !
          </button>
          <button class="btn btn-quiet" type="button" onClick={() => store.cancelEscape()}>
            Annuler l’escapade
          </button>
        </div>
      </section>
    );
  }
  const options = store.escapeOptions(chosen).slice(0, 5);
  const limit = escapeLimit(children, chosen);
  const first = plan?.steps.find((st) => st.kind === 'ride');
  const gentle = first ? catalog.get(first.targetId) : undefined;
  const goodMoment = first && gentle?.kind === 'ride' && gentle.intensity === 1 && first.waitMin >= 15;
  return (
    <section class="panel escape" aria-labelledby="escape-title">
      <h2 id="escape-title">Escapade des grands</h2>
      <p class="hint">
        Des plus grands font une attraction interdite au plus petit, pendant que le groupe continue, puis le rejoignent.
        {goodMoment && ` Bon moment : la famille attend environ ${minutes(first.waitMin)} à ${first.name}.`}
      </p>
      {candidates.length > 0 && (
        <fieldset class="escape-who">
          <legend>Qui part, avec un adulte ?</legend>
          {candidates.map((i) => (
            <label key={i} class="toggle">
              <input
                type="checkbox"
                checked={chosen.includes(i)}
                onChange={(e) => {
                  const on = (e.target as HTMLInputElement).checked;
                  setGoing(on ? [...chosen, i] : chosen.filter((j) => j !== i));
                }}
              />
              <span>
                {childLabel(children, i)} ({children[i]!.heightCm} cm)
              </span>
            </label>
          ))}
          <p class="hint">{chosen.length === 0 ? 'Aucun enfant coché : des adultes seulement.' : `Attractions dont la taille minimale ne dépasse pas ${limit} cm.`}</p>
        </fieldset>
      )}
      {!open ? (
        <button class="btn btn-small" type="button" aria-expanded="false" onClick={() => setOpen(true)}>
          Voir les attractions pour les grands
        </button>
      ) : options.length === 0 ? (
        <p class="muted">Aucune attraction pour les grands ouverte en ce moment, ou attentes inconnues.</p>
      ) : (
        <ul class="waits escape-list" aria-label="Attractions possibles pour les grands">
          {options.map((o) => (
            <li key={o.ride.id}>
              <span>
                <span class="nearby-name">{o.ride.name}</span>
                <span class="muted num">
                  {' '}
                  environ {minutes(o.totalMin)} aller-retour, dont {minutes(o.waitMin)} d’attente{o.wished ? ', dans la liste' : ''}
                </span>
              </span>
              <button class="btn btn-small" type="button" aria-label={`Ils y vont : ${o.ride.name}`} onClick={() => store.startEscape(o.ride.id, chosen)}>
                Ils y vont
              </button>
            </li>
          ))}
        </ul>
      )}
      <p class="hint">Chaque parc fixe un âge minimum pour faire une attraction sans adulte : vérifiez-le à l’entrée de l’attraction.</p>
    </section>
  );
}
