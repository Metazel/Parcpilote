import { destination } from '../src/data/destinations';
import { parkWallTime } from '../src/domain/time';
import type { Priority } from '../src/domain/types';
import { DEFAULT_PROFILE } from '../src/state/storage';
import type { Ctx, Outcome, Scenario } from './engine';
import { osmOnlyFetch, withSky } from './feed';
import { SyntheticOsmPark } from './parks';
import { SIM_DAY } from './scenarios';

/**
 * Panorama: the same family day in every park ParcPilote covers, so that parks can be compared
 * and each park's own data (feed shape, OpenStreetMap copy) is exercised. Disneyland Paris and
 * the Puy du Fou already have their own detailed days (scenarios 1 to 3).
 */
export const PANORAMA_LIVE = ['asterix', 'europapark', 'futuroscope', 'nigloland', 'walibi-ra', 'walibi-be', 'walibi-nl', 'gardaland', 'mirabilandia', 'portaventura'] as const;
export const PANORAMA_MANUAL = ['spirou'] as const;

const PERSONA =
  'Famille de 4 (enfant de 9 ans, 125 cm), rythme normal, déjeuner sur le pouce à 12:30. Les 4 attractions les plus courues en incontournables, 4 autres si possible, un spectacle l’après-midi s’il y en a. Arrivée à l’ouverture, départ 30 min avant la fermeture.';

const lunch = { ...DEFAULT_PROFILE.lunch, enabled: true, atMin: 12 * 60 + 30, durationMin: 40, mode: 'quick' as const };

function hhmm(min: number): string {
  return `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
}

/** A live park: synthetic feed built from its OpenStreetMap copy, with a breakdown, a peak and a shower. */
function liveDay(destId: string): Scenario {
  const def = destination(destId);
  const feed = new SyntheticOsmPark(destId, { day: SIM_DAY, crowd: 1.2, seed: `panorama-${destId}` });
  const popular = feed.popular(8);
  const wishes: Array<readonly [string, Priority]> = popular.map((r, i) => [r.id, i < 4 ? 'must' : 'nice'] as const);
  const show = feed.shows()[0];
  const [open, close] = def.hours;
  const at = (m: number) => parkWallTime(SIM_DAY, m);
  const down = popular[0];
  const spike = popular[1];
  return {
    id: `p-${destId}`,
    title: `Panorama : ${def.name}`,
    persona: PERSONA,
    park: `${def.name} (flux synthétique bâti sur la copie OpenStreetMap du parc : ${feed.rides.filter((r) => r.kind === 'ride').length} attractions, ${feed.shows().length} spectacles)`,
    environment: [
      'Affluence : attentes de pointe ×1,2, courbe d’une journée type ; attente réelle = attente affichée ±20 %.',
      ...(down ? [`Panne de ${down.name} de 11:00 à 12:00.`] : []),
      ...(spike ? [`${spike.name} affiche une attente doublée de 13:00 à 15:00.`] : []),
      'Averse de 20 min à 15:30 (météo synthétique au format Open-Meteo).',
    ],
    day: SIM_DAY,
    arrive: hhmm(open - 10),
    leaveBy: hhmm(close - 30),
    dest: destId,
    feed,
    fetch: (clock) => withSky(feed.fetchFn(clock), clock, { rain: [[at(15 * 60 + 30), at(15 * 60 + 50)]] }, feed.requests),
    profile: { size: 4, smallestHeightCm: 125, pace: 'normal', stroller: false, singleRiderOk: false, paBudgetEur: 0, bigHeightCm: null, lunch, dinner: { ...DEFAULT_PROFILE.dinner, enabled: false } },
    walkFactor: 1,
    mealMinutes: { lunch: 45 },
    wishes,
    shows: show ? [[show.id, '16:30']] : [],
    showMarginMin: 15,
    buyPremierAccess: false,
    onFreeTime: ({ store }) => store.freeTime()?.options[0]?.ride.id ?? null,
    events: [
      ...(down
        ? [{ at: '10:55', label: `${down.name} tombe en panne (11:00–12:00).`, run: () => void feed.events.push({ kind: 'down', id: down.id, from: at(11 * 60), to: at(12 * 60) }) }]
        : []),
      ...(spike
        ? [
            {
              at: '12:55',
              label: `${spike.name} : attente doublée (13:00–15:00).`,
              run: ({ store }: Ctx) => {
                const now = store.getState().snapshot?.attractions[spike.id]?.standby ?? 30;
                feed.events.push({ kind: 'wait', id: spike.id, from: at(13 * 60), to: at(15 * 60), min: Math.max(30, Math.round((now * 2) / 5) * 5) });
              },
            },
          ]
        : []),
      { at: '16:00', label: 'Envie pressante en pleine file.', interrupts: true, run: ({ sim }: Ctx) => sim.need('toilets', 6) },
    ],
  };
}

/** A park without feed (estimated mode): the family enters two sessions and corrects a wait. */
function manualDay(destId: string): Scenario {
  const def = destination(destId);
  const [open, close] = def.hours;
  return {
    id: `p-${destId}`,
    title: `Panorama : ${def.name} (mode estimé)`,
    persona: `${PERSONA} Le parc n’a pas de flux : la famille saisit les séances lues sur place et corrige une attente.`,
    park: `${def.name} (mode estimé, plan OpenStreetMap réel)`,
    environment: ['Attentes estimées par l’appli selon une journée type ; aucune donnée en direct.', 'Averse de 20 min à 15:30 (météo synthétique au format Open-Meteo).'],
    day: SIM_DAY,
    arrive: hhmm(open - 10),
    leaveBy: hhmm(close - 30),
    dest: destId,
    fetch: (clock) => withSky(osmOnlyFetch(SIM_DAY), clock, { rain: [[parkWallTime(SIM_DAY, 15 * 60 + 30), parkWallTime(SIM_DAY, 15 * 60 + 50)]] }),
    profile: { size: 4, smallestHeightCm: 125, pace: 'normal', stroller: false, singleRiderOk: false, paBudgetEur: 0, bigHeightCm: null, lunch, dinner: { ...DEFAULT_PROFILE.dinner, enabled: false } },
    walkFactor: 1,
    mealMinutes: { lunch: 45 },
    wishes: [],
    shows: [],
    showMarginMin: 15,
    buyPremierAccess: false,
    setup: ({ store, sim, at }) => {
      const cat = [...store.getState().catalog.values()];
      const rides = cat.filter((p) => p.kind === 'ride').slice(0, 8);
      rides.forEach((r, i) => store.setWish(r.id, i < 4 ? 'must' : 'nice'));
      sim.log('appli', `Liste : ${rides.length} attractions du plan OpenStreetMap (${rides.slice(0, 4).map((r) => r.name).join(', ')} en incontournables).`);
      const show = cat.find((p) => p.kind === 'show');
      if (show && store.addManualShowtime(show.id, at('14:00')) && store.addManualShowtime(show.id, at('16:30'))) {
        store.pickShow(show.id, at('16:30'));
        sim.log('appli', `Séances saisies pour ${show.name} : 14:00 et 16:30 ; 16:30 choisie.`);
      } else if (!show) sim.find('angle-mort', 'Aucun spectacle dans le plan OpenStreetMap du parc : à ajouter à la main.');
      if (rides.length < 4) sim.find('friction', `Plan OpenStreetMap pauvre : ${rides.length} attraction(s) nommée(s) seulement.`);
    },
    onFreeTime: ({ store }) => store.freeTime()?.options[0]?.ride.id ?? null,
    events: [
      {
        at: '11:00',
        label: 'La famille voit 40 min de file sur la première attraction de sa liste et le dit à l’appli.',
        run: ({ store, sim }) => {
          const id = store.getState().persisted.wishes[0]?.[0];
          if (id && store.reportWait(id, 40)) sim.log('appli', 'Attente corrigée : 40 min.');
          else sim.find('friction', 'Attente non corrigeable.');
        },
      },
      { at: '16:00', label: 'Envie pressante.', interrupts: true, run: ({ sim }) => sim.need('toilets', 6) },
    ],
  };
}

export const PANORAMA: ReadonlyArray<() => Scenario> = [...PANORAMA_LIVE.map((d) => () => liveDay(d)), ...PANORAMA_MANUAL.map((d) => () => manualDay(d))];

/** One table for all parks: what the same family gets out of its day, park by park. */
export function panoramaReport(outcomes: readonly Outcome[]): string {
  const rows = outcomes.map((o) => {
    const s = o.stats;
    const count = (sev: string) => o.findings.filter((f) => f.severity === sev).length;
    const rain = o.findings.some((f) => f.text.startsWith('Averse annoncée')) || o.journal.some((j) => j.text.includes('Alerte : Pluie dans'));
    return `| ${o.scenario.title.replace(/^Panorama : /, '').replace(/^[^:]+ : /, '')} | ${s.mustDone}/${s.mustTotal} | ${s.ridesDone} | ${s.showsOnTime}/${s.showsOnTime + s.showsLate} | ${s.waitMin} | ${s.walkMin} (${s.walkKm} km) | ${s.idleMin} | ${rain ? 'oui' : 'non'} | ${count('bug')} | ${count('friction')} | ${count('angle-mort')} |`;
  });
  const frictions = new Map<string, string[]>();
  for (const o of outcomes) {
    for (const f of o.findings) {
      if (f.severity !== 'friction' && f.severity !== 'angle-mort') continue;
      // Group by the finding's kind (its text without names and figures).
      const plain = f.text.replace(/\d+/g, '#').replace(/«[^»]*»/g, '«…»');
      const [head, ...rest] = plain.split(' : ');
      // « <attraction> : what happened » → what happened ; « what (figures) : detail » → what.
      const kind = (rest.length === 0 || head!.includes('#') ? head! : rest.join(' : ')).split(',')[0]!.slice(0, 90);
      const parks = frictions.get(kind) ?? [];
      const park = o.scenario.title.replace(/^Panorama : /, '');
      if (!parks.includes(park)) parks.push(park);
      frictions.set(kind, parks);
    }
  }
  const top = [...frictions.entries()].sort((a, b) => b[1].length - a[1].length).slice(0, 12);
  return [
    '# Banc d’essai : panorama des parcs',
    '',
    `Journée simulée du samedi 17 juillet 2027, même famille partout : ${PERSONA} Disneyland Paris et le Puy du Fou ont leurs journées détaillées (rapports 1 à 3).`,
    '',
    '| Parc | Incontournables | Attractions | Spectacles à l’heure | Attente (min) | Marche (min) | Temps sans étape (min) | Pluie annoncée | Bugs | Frictions | Angles morts |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |',
    ...rows,
    '',
    '## Constats qui reviennent',
    '',
    ...(top.length === 0 ? ['_Aucun._'] : top.map(([k, parks]) => `- ${k} — ${parks.length} parc${parks.length > 1 ? 's' : ''} (${parks.join(', ')})`)),
    '',
    '_Généré par `npm run sim` ; un rapport détaillé par parc dans ce dossier (`p-<parc>.md`)._',
    '',
  ].join('\n');
}
