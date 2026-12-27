import { parseProgramme } from '../src/data/programme';
import { MINUTE, formatHM, parkWallTime } from '../src/domain/time';
import { DEFAULT_PROFILE } from '../src/state/storage';
import type { Ctx, Scenario } from './engine';
import { SyntheticDlp, osmOnlyFetch, withSky } from './feed';

/** Saturday 17 July 2027: busy summer day (Paris, UTC+2). */
export const SIM_DAY = Date.UTC(2027, 6, 17, 10, 0);

const lunch = DEFAULT_PROFILE.lunch;
const dinner = DEFAULT_PROFILE.dinner;

/** First free-time option of a type, else the quickest. */
function pickFree(prefer: readonly string[]): (ctx: Ctx) => string | null {
  return ({ store }) => {
    const free = store.freeTime();
    if (!free || free.options.length === 0) return null;
    for (const t of prefer) {
      const o = free.options.find((x) => x.type === t);
      if (o) return o.ride.id;
    }
    return free.options[0]!.ride.id;
  };
}

// ---- 1. Three generations that split up ----------------------------------------

function familySplit(): Scenario {
  const feed = new SyntheticDlp({ day: SIM_DAY, crowd: 1.4, seed: 'famille-1' });
  return {
    id: '1-famille-trois-generations',
    title: 'Famille de trois générations qui se scinde',
    persona:
      '6 personnes : grands-parents (marchent plus lentement que le rythme « tranquille »), parents, enfant de 4 ans (95 cm, poussette), ado de 14 ans (162 cm). Pique-nique à midi, parade à 17:30. L’ado veut deux grands huit pendant que les petits font des attractions douces, puis rendez-vous. Départ du parc vers 19:00.',
    park: 'Disneyland Paris (journée synthétique)',
    environment: [
      'Affluence forte : attentes de pointe ×1,4 (samedi d’été).',
      'Panne de Pirates of the Caribbean de 14:00 à 15:15.',
      'Averse de 20 min à 15:00, servie par une météo synthétique au format Open-Meteo.',
      'Attente réelle = attente affichée ±20 %.',
    ],
    day: SIM_DAY,
    arrive: '09:20',
    leaveBy: '19:00',
    dest: 'dlp',
    feed,
    fetch: (clock) => withSky(feed.fetchFn(clock), clock, { rain: [[parkWallTime(SIM_DAY, 15 * 60), parkWallTime(SIM_DAY, 15 * 60 + 20)]] }, feed.requests),
    profile: {
      size: 6,
      // The little one and the teenager (who leaves with his father on an escapade).
      children: [
        { name: 'Lou', heightCm: 95 },
        { name: 'Hugo', heightCm: 162 },
      ],
      smallestHeightCm: 95,
      pace: 'slow',
      stroller: true,
      singleRiderOk: false,
      paBudgetEur: 0,
      escape: true,
      lunch: { ...lunch, enabled: true, atMin: 12 * 60, durationMin: 45, mode: 'picnic' },
      dinner: { ...dinner, enabled: false },
    },
    walkFactor: 1.15,
    mealMinutes: { lunch: 55 },
    wishes: [
      ['dlp-peter-pan', 'must'],
      ['dlp-dumbo', 'must'],
      ['dlp-small-world', 'must'],
      ['dlp-pirates', 'nice'],
      ['dlp-casey-jr', 'nice'],
      ['dlp-lancelot', 'nice'],
      ['dlp-buzz', 'nice'],
      ['dlp-phantom-manor', 'nice'],
      ['dlp-big-thunder', 'nice'],
      ['dlp-hyperspace', 'nice'],
    ],
    shows: [['dlp-show-parade', '17:30']],
    showMarginMin: 20,
    buyPremierAccess: false,
    onFreeTime: pickFree(['kids', 'spin', 'dark']),
    events: [
      { at: '10:40', label: 'L’enfant de 4 ans a envie de faire pipi, maintenant.', interrupts: true, run: ({ sim }) => sim.need('toilets', 8) },
      {
        at: '13:55',
        label: 'Pirates of the Caribbean tombe en panne (14:00–15:15).',
        run: ({ at }) => {
          feed.events.push({ kind: 'down', id: 'dlp-pirates', from: at('14:00'), to: at('15:15') });
        },
      },
      { at: '14:00', label: 'Le groupe se scinde : l’ado et son père partent faire un grand huit.', run: ({ sim }) => sim.startEscape('dlp-hyperspace') },
      {
        at: '14:05',
        label: 'Ils veulent enchaîner un second grand huit, puis retrouver la famille à 15:30.',
        run: ({ sim, store, at }) => {
          store.startEscape('dlp-big-thunder');
          const esc = store.getState().persisted.day.escape;
          if (esc && esc.before.length === 1) sim.find('succes', `Escapade : second grand huit enchaîné (${esc.before[0]!.name}, puis ${esc.name}), retour annoncé à ${formatHM(esc.returnAt)}.`);
          else sim.find('friction', 'Escapade : impossible d’enchaîner un second grand huit.');
          const place = store.placeChoices().find((c) => c.place.id === 'dlp-lancelot') ?? store.placeChoices()[0];
          if (!place) return;
          if (store.setMeeting({ place: place.place, at: at('15:30'), minutes: 5, with: 'les grands' })) sim.log('appli', `Rendez-vous fixé à 15:30 : ${place.place.label}.`);
          else if (esc) {
            // Refused (the « grands » are not back by then): the family sets it just after their return.
            const later = Math.ceil((esc.returnAt + 5 * MINUTE) / (5 * MINUTE)) * 5 * MINUTE;
            sim.find('succes', `Rendez-vous de 15:30 refusé : l’appli rappelle que les grands ne seront de retour que vers ${formatHM(esc.returnAt)}.`);
            if (store.setMeeting({ place: place.place, at: later, minutes: 5, with: 'les grands' })) sim.log('appli', `Rendez-vous fixé à ${formatHM(later)} : ${place.place.label}.`);
          }
        },
      },
      {
        at: '15:00',
        label: 'Averse de 20 minutes.',
        run: async ({ sim, store }) => {
          const told = store.getState().alerts.find((a) => a.text.startsWith('Pluie dans'));
          if (told) sim.find('succes', `Averse annoncée à l’avance : « ${told.text} »`);
          else sim.find('friction', 'Averse non annoncée par l’appli.');
          const covered = store.coveredNearby(3);
          if (covered.length > 0) sim.find('succes', `Pendant l’averse, l’appli propose ${covered.length} attraction${covered.length > 1 ? 's' : ''} couverte${covered.length > 1 ? 's' : ''} (${covered.map((c) => c.ride.name).join(', ')}).`);
          else sim.find('angle-mort', 'Pendant l’averse : aucune attraction couverte connue à proposer (type de l’attraction non renseigné).');
          await sim.advance(sim.clock.t + 20 * MINUTE);
        },
      },
      { at: '16:05', label: 'Coup de fatigue des grands-parents : pause à l’ombre, sans savoir combien de temps.', interrupts: true, run: ({ sim }) => sim.openPause('pause', 35) },
    ],
  };
}

// ---- 2. Thrill-seeking teenagers ------------------------------------------------

function teens(): Scenario {
  const feed = new SyntheticDlp({ day: SIM_DAY, crowd: 1.5, seed: 'ados-2' });
  return {
    id: '2-ados-sensations',
    title: 'Ados accros aux sensations fortes',
    persona: '4 ados de 15–17 ans (plus petit 158 cm), marchent vite, acceptent le Single Rider, 15 € par personne de Premier Access. Grands huit en priorité, certains deux fois. Dîner rapide, feu d’artifice à 21:35.',
    park: 'Disneyland Paris (journée synthétique)',
    environment: ['Affluence très forte : attentes de pointe ×1,5.', 'Crush’s Coaster affiche 90 min de 10:30 à 13:00.', 'Panne de The Twilight Zone Tower of Terror de 13:10 à 14:00.', 'Attente réelle = attente affichée ±20 %.'],
    day: SIM_DAY,
    arrive: '09:15',
    leaveBy: '22:00',
    dest: 'dlp',
    feed,
    fetch: (clock) => feed.fetchFn(clock),
    profile: {
      size: 4,
      smallestHeightCm: 158,
      pace: 'fast',
      stroller: false,
      singleRiderOk: true,
      paBudgetEur: 15,
      escape: false,
      startPark: 'daw',
      lunch: { ...lunch, enabled: true, atMin: 12 * 60 + 30, durationMin: 25, mode: 'quick' },
      dinner: { ...dinner, enabled: true, atMin: 19 * 60, durationMin: 25, mode: 'quick' },
    },
    walkFactor: 0.9,
    mealMinutes: { lunch: 25, dinner: 30 },
    wishes: [
      ['dlp-hyperspace', 'must', 2],
      ['dlp-big-thunder', 'must', 2],
      ['dlp-indiana-jones', 'must'],
      ['daw-tower-of-terror', 'must'],
      ['daw-crush', 'must'],
      ['daw-flight-force', 'must'],
      ['daw-rc-racer', 'nice'],
      ['daw-spider-man', 'nice'],
      ['dlp-star-tours', 'nice'],
      ['dlp-phantom-manor', 'nice'],
      ['dlp-pirates', 'nice'],
    ],
    shows: [['dlp-show-castle-night', '21:35']],
    bestShows: ['daw-show-together'],
    showMarginMin: 20,
    buyPremierAccess: true,
    onFreeTime: pickFree(['coaster', 'tower', 'dark']),
    events: [
      {
        at: '10:25',
        label: 'Crush’s Coaster affiche 90 min d’attente.',
        run: ({ at }) => {
          feed.events.push({ kind: 'wait', id: 'daw-crush', from: at('10:30'), to: at('13:00'), min: 90 });
        },
      },
      {
        at: '12:00',
        label: 'Tower of Terror tombera en panne à 13:10 (inconnu du groupe).',
        run: ({ at }) => {
          feed.events.push({ kind: 'down', id: 'daw-tower-of-terror', from: at('13:10'), to: at('14:00') });
        },
      },
      {
        at: '16:00',
        label: 'Un ado veut faire Hyperspace Mountain une troisième fois.',
        run: ({ sim, store }) => {
          store.setRepeat('dlp-hyperspace', 3);
          if ((store.getState().persisted.repeats['dlp-hyperspace'] ?? 1) < 3) sim.find('friction', 'Impossible de demander un 3e tour d’Hyperspace Mountain.');
        },
      },
    ],
  };
}

// ---- 3. Food lovers and show-going seniors, Puy du Fou (estimated mode) --------

/** Invented programme, written for the simulation (never the park's own text). */
const PROGRAMME = [
  'Programme du jour (texte fictif)',
  'Ouverture 9h30 – Fermeture 19h',
  'Les Vikings 10h45 14h00 16h45',
  'Le Bal des Oiseaux Fantômes 11h00 14h45 17h30',
  'Le Secret de la Lance 12h00 16h00',
  'Le Dernier Panache 13h15 17h15',
  'Mousquetaire de Richelieu 10h15 15h30',
  'Le Signe du Triomphe 11h30 15h30 18h00',
].join('\n');

function seniors(): Scenario {
  return {
    id: '3-gastronomes-spectacles',
    title: 'Couple gastronome et seniors amateurs de spectacles',
    persona: '4 adultes dont deux seniors (marchent nettement plus lentement que « tranquille »), aucun enfant. Table réservée à 12:30 pour 1 h 15. Cinq grands spectacles, arrivée 25 min avant pour être bien placés, et quatre lieux en visite libre (labyrinthe, carillon, clairière, automates). Boutique en fin de journée. Départ 19:00.',
    park: 'Puy du Fou (mode estimé, plan OpenStreetMap réel)',
    environment: ['Programme du jour importé depuis un texte fictif réécrit (horaires inventés).', 'Chaleur : 34 °C de 14:00 à 18:00.', 'Séance de 17:15 du Dernier Panache supprimée à 16:30.', 'Attentes estimées par l’appli ; une file corrigée par le groupe.'],
    day: SIM_DAY,
    arrive: '09:30',
    leaveBy: '19:00',
    dest: 'puydufou',
    fetch: (clock) => withSky(osmOnlyFetch(SIM_DAY), clock, { rain: [], hot: [parkWallTime(SIM_DAY, 14 * 60), parkWallTime(SIM_DAY, 18 * 60), 34] }),
    profile: {
      size: 4,
      smallestHeightCm: null,
      pace: 'slow',
      stroller: false,
      singleRiderOk: false,
      paBudgetEur: 0,
      escape: false,
      startPark: 'puydufou',
      lunch: { ...lunch, enabled: true, atMin: 12 * 60 + 30, durationMin: 75, mode: 'table' },
      dinner: { ...dinner, enabled: false },
    },
    walkFactor: 1.25,
    mealMinutes: { lunch: 80 },
    wishes: [],
    shows: [],
    showMarginMin: 25,
    buyPremierAccess: false,
    setup: ({ sim, store, at }) => {
      const places = [...store.getState().catalog.values()].map((p) => ({ id: p.id, name: p.name, kind: p.kind }));
      const prog = parseProgramme(PROGRAMME, places);
      const n = store.importProgramme({ hours: prog.hours, shows: prog.shows, newShows: prog.newShows, waits: prog.waits.map((w) => ({ id: w.id, min: w.min })), closed: prog.closed.map((c) => c.id) });
      sim.log('appli', `Programme importé : ${n ?? 0} éléments (${prog.shows.length} spectacles reconnus, ${prog.newShows.length} nouveaux).`);
      const cat = store.getState().catalog;
      const byName = (name: string) => [...cat.values()].find((p) => p.name === name);
      for (const s of prog.shows) {
        const p = cat.get(s.id);
        if (p && p.kind !== 'show') sim.find('bug', `« ${p.name} » a des séances dans le programme mais reste une attraction (sans horaire) : l’appli ne peut pas le planifier comme un spectacle.`);
      }
      const pick = (name: string, hhmm: string) => {
        const p = byName(name);
        if (!p || p.kind !== 'show') {
          sim.find('friction', `Spectacle « ${name} » introuvable comme spectacle après l’import.`);
          return;
        }
        store.pickShow(p.id, at(hhmm));
        if (!store.getState().persisted.day.shows.some((x) => x.showId === p.id)) sim.log('appli', `Séance ${hhmm} de « ${name} » écartée : impossible d’y arriver à temps avec les autres choix.`);
      };
      pick('Les Vikings', '10:45');
      pick('Le Signe du Triomphe', '11:30');
      pick('Le Bal des Oiseaux Fantômes', '14:45');
      pick('Mousquetaire de Richelieu', '15:30');
      pick('Le Dernier Panache', '17:15');
      const kept = new Set(store.getState().persisted.day.shows.map((x) => x.showId));
      const lost = ['Les Vikings', 'Le Signe du Triomphe', 'Le Bal des Oiseaux Fantômes', 'Mousquetaire de Richelieu', 'Le Dernier Panache'].filter((n) => !kept.has(byName(n)?.id ?? ''));
      if (lost.length > 0) {
        const named = store.getState().alerts.filter((a) => a.text.includes('chevauche'));
        if (named.length === 0) sim.find('friction', `Séances écartées (${lost.join(', ')}) sans dire avec quoi elles entrent en conflit.`);
        else sim.find('succes', `Séances qui se chevauchent : l’appli dit lesquelles et propose de garder l’autre (${named.map((a) => a.text.split(' chevauche')[0]).join(' ; ')}).`);
      }
      const table = store.getState().pois.find((p) => p.kind === 'food' && p.name === 'Le Relais de Poste');
      if (!table || !store.setMealPick('lunch', table.id, at('12:30'))) sim.find('friction', 'Réservation de table à 12:30 non enregistrée.');
      else sim.log('appli', `Table réservée : ${table.name}, 12:30.`);
      // Places without session: the group marks them « visite libre » in Ma liste, then wants them.
      for (const w of ['Le labyrinthe des animaux', 'Le Grand Carillon', 'La Clairière aux daims', 'Les Automates musiciens']) {
        const p = byName(w);
        if (p?.kind === 'show' && !store.setFreeVisit(p.id, true)) sim.find('friction', `« ${w} » ne peut pas être marqué visite libre.`);
        const now = p ? store.getState().catalog.get(p.id) : undefined;
        if (now?.kind === 'ride') store.setWish(now.id, 'nice');
        else if (now) sim.find('bug', `« ${w} » marqué visite libre reste un spectacle.`);
      }
    },
    events: [
      {
        at: '10:00',
        label: 'Le groupe voit 35 min de file à l’entrée du labyrinthe et veut le dire à l’appli.',
        run: ({ store, sim }) => {
          const p = [...store.getState().catalog.values()].find((x) => x.name === 'Le labyrinthe des animaux');
          if (!p || !store.reportWait(p.id, 35)) sim.find('bug', 'Attente du labyrinthe (visite libre) non corrigeable.');
          else sim.log('appli', 'Attente du labyrinthe corrigée : 35 min.');
        },
      },
      {
        at: '14:00',
        label: 'Chaleur : 34 °C jusqu’à 18:00. Les seniors veulent s’asseoir.',
        run: ({ store, sim }) => {
          const seat = store.nearest('rest', 1)[0];
          if (seat) sim.find('succes', `« Un besoin ? » → S’asseoir : ${seat.poi.name || 'banc ou abri'} à ${Math.round(seat.min)} min.`);
          else sim.find('angle-mort', 'S’asseoir : aucun banc ni abri dans la copie OpenStreetMap actuelle du parc (ajoutés à la prochaine copie mensuelle).');
          const news = store.getState().weather;
          if (news?.maxFeelsC !== null && news?.maxFeelsC !== undefined && news.maxFeelsC >= 30) sim.find('succes', `Chaleur annoncée par la météo du parc (${Math.round(news.maxFeelsC)} °C ressentis), avec le point d’eau le plus proche.`);
          else sim.find('friction', 'Chaleur non signalée par l’appli.');
        },
      },
      {
        at: '16:30',
        label: 'La séance de 17:15 du Dernier Panache est supprimée.',
        run: ({ store, sim, at }) => {
          const p = [...store.getState().catalog.values()].find((x) => x.name === 'Le Dernier Panache');
          if (!p) return;
          store.removeManualShowtime(p.id, at('17:15'));
          const kept = store.getState().persisted.day.shows.some((s) => s.showId === p.id);
          sim.log('appli', kept ? 'Séance retirée mais toujours choisie dans le plan.' : 'Séance retirée : le spectacle sort du plan.');
          if (kept) sim.find('bug', 'Séance supprimée encore choisie dans le plan.');
        },
      },
      {
        at: '18:15',
        label: 'Arrêt boutique souvenirs avant la sortie (20 min).',
        run: async ({ store, sim }) => {
          const told = store.getState().alerts.some((a) => a.text.includes('une boutique avant de partir'));
          if (told) sim.find('succes', 'Boutique proposée par l’appli avant l’heure de départ.');
          else if (store.nearest('shop', 1).length === 0) sim.find('angle-mort', 'Boutique : aucune dans la copie OpenStreetMap actuelle du parc (ajoutées à la prochaine copie mensuelle).');
          else sim.find('friction', 'Boutique connue, mais rien proposé avant l’heure de départ.');
          await sim.advance(sim.clock.t + 20 * MINUTE);
        },
      },
    ],
  };
}

export const SCENARIOS: ReadonlyArray<() => Scenario> = [familySplit, teens, seniors];
