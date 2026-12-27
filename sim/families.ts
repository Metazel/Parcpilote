import { whoRides, whoRidesText } from '../src/domain/children';
import { formatHM } from '../src/domain/time';
import { DEFAULT_PROFILE } from '../src/state/storage';
import type { Outcome, Scenario } from './engine';
import { SyntheticDlp } from './feed';
import { SIM_DAY } from './scenarios';

/**
 * Bench days for the testers' first remarks (27/12): several children of different heights who
 * split up on escapades, and the Disneyland Paris Carte de Priorité (played twice, with and
 * without the card, to measure what it changes).
 */
const lunch = DEFAULT_PROFILE.lunch;
const dinner = DEFAULT_PROFILE.dinner;

function threeChildren(): Scenario {
  const feed = new SyntheticDlp({ day: SIM_DAY, crowd: 1.3, seed: 'enfants-3' });
  const children = [
    { name: 'Zoé', heightCm: 95 },
    { name: 'Léa', heightCm: 118 },
    { name: 'Tom', heightCm: 142 },
  ];
  return {
    id: 'enfants-trois-tailles',
    title: 'Trois enfants de tailles différentes, deux escapades',
    persona:
      '5 personnes : deux parents et trois enfants, Zoé (95 cm), Léa (118 cm) et Tom (142 cm). À 11:00, Léa et Tom partent avec leur père sur une attraction interdite à Zoé ; à 15:30, Tom seul (avec son père) part sur une grande attraction. Départ vers 19:00.',
    park: 'Disneyland Paris (journée synthétique)',
    environment: ['Affluence forte : attentes de pointe ×1,3 (samedi d’été).', 'Attente réelle = attente affichée ±20 %.'],
    day: SIM_DAY,
    arrive: '09:30',
    leaveBy: '19:00',
    dest: 'dlp',
    feed,
    fetch: (clock) => feed.fetchFn(clock),
    profile: {
      size: 5,
      children,
      smallestHeightCm: 95,
      escape: true,
      lunch: { ...lunch, enabled: true, atMin: 12 * 60 + 30, durationMin: 45, mode: 'quick' },
      dinner: { ...dinner, enabled: false },
    },
    walkFactor: 1.1,
    mealMinutes: { lunch: 45 },
    wishes: [
      ['dlp-peter-pan', 'must'],
      ['dlp-dumbo', 'must'],
      ['dlp-small-world', 'must'],
      ['dlp-buzz', 'must'],
      ['dlp-pirates', 'nice'],
      ['dlp-phantom-manor', 'nice'],
      ['dlp-big-thunder', 'nice'],
      ['dlp-star-tours', 'nice'],
      ['dlp-hyperspace', 'nice'],
      ['dlp-indiana-jones', 'nice'],
    ],
    shows: [],
    showMarginMin: 20,
    buyPremierAccess: false,
    setup: ({ store, sim }) => {
      // What Ma liste says, ride by ride (checked against the heights, not against the app).
      const cat = store.getState().catalog;
      const say = (id: string, expected: string) => {
        const ride = cat.get(id);
        const line = ride?.kind === 'ride' ? whoRidesText(whoRides(children, ride.minHeightCm), true) : null;
        if (line === expected) sim.find('succes', `Ma liste, ${ride?.name} : « ${line} »`);
        else sim.find('bug', `Ma liste, ${ride?.name ?? id} : « ${line} » au lieu de « ${expected} ».`);
      };
      say('dlp-big-thunder', 'Pour Léa et Tom, pas pour Zoé : en escapade.');
      say('dlp-hyperspace', 'Pour Tom, pas pour Zoé et Léa : en escapade.');
      say('dlp-indiana-jones', 'Pour Tom, pas pour Zoé et Léa : en escapade.');
    },
    events: [
      {
        at: '11:00',
        label: 'Léa et Tom partent avec leur père (escapade : les enfants cochés sont Léa et Tom).',
        run: ({ sim, store }) => {
          const offered = store.escapeOptions([1, 2]).map((o) => o.ride.id);
          if (offered.includes('dlp-hyperspace') || offered.includes('dlp-indiana-jones')) sim.find('bug', 'Escapade de Léa (118 cm) et Tom : une attraction trop grande pour Léa est proposée.');
          else sim.find('succes', `Escapade de Léa et Tom : seulement des attractions à leur taille (${offered.length} proposées).`);
          sim.startEscape('dlp-big-thunder', [1, 2]);
          const e = store.getState().persisted.day.escape;
          if (e?.who !== 'Léa et Tom') sim.find('bug', `Escapade : « ${e?.who ?? 'personne'} » au lieu de « Léa et Tom ».`);
        },
      },
      {
        at: '15:30',
        label: 'Tom part seul avec son père (escapade : seul Tom est coché).',
        run: ({ sim, store }) => {
          const offered = store.escapeOptions([2]).map((o) => o.ride.id);
          if (!offered.includes('dlp-indiana-jones') && !offered.includes('dlp-hyperspace')) sim.find('friction', 'Escapade de Tom (142 cm) : aucune grande attraction proposée.');
          sim.startEscape('dlp-indiana-jones', [2]);
          const e = store.getState().persisted.day.escape;
          if (e) sim.find('succes', `Escapade de Tom : ${e.name}, retour annoncé à ${formatHM(e.returnAt)}.`);
        },
      },
    ],
  };
}

function priorityDay(card: boolean): Scenario {
  const feed = new SyntheticDlp({ day: SIM_DAY, crowd: 1.3, seed: 'carte-priorite' });
  return {
    id: card ? 'carte-priorite' : 'carte-priorite-sans',
    title: card ? 'Carte de Priorité : la même journée avec la carte' : 'Carte de Priorité : la même journée sans la carte (témoin)',
    persona: `6 personnes dont un enfant de 125 cm ; ${card ? 'la mère a la Carte de Priorité (titulaire + 4, la 6e personne fait les attractions de son côté)' : 'sans carte d’accès (journée témoin)'}. Budget Premier Access de 30 € par personne, achat accepté s’il est conseillé. Départ vers 19:00.`,
    park: 'Disneyland Paris (journée synthétique)',
    environment: [
      'Affluence forte : attentes de pointe ×1,3 (samedi d’été).',
      'Carte de Priorité, attente réelle inconnue de l’appli : 6 à 18 min par la file Premier Access, 2 à 10 min sinon (jamais plus que la file normale).',
      'Attente réelle en file normale = attente affichée ±20 %.',
    ],
    day: SIM_DAY,
    arrive: '09:30',
    leaveBy: '19:00',
    dest: 'dlp',
    feed,
    fetch: (clock) => feed.fetchFn(clock),
    profile: {
      size: 6,
      children: [{ name: null, heightCm: 125 }],
      smallestHeightCm: 125,
      priorityCard: card,
      paBudgetEur: 30,
      lunch: { ...lunch, enabled: true, atMin: 12 * 60 + 30, durationMin: 45, mode: 'quick' },
      dinner: { ...dinner, enabled: false },
    },
    walkFactor: 1.2,
    mealMinutes: { lunch: 50 },
    wishes: [
      ['dlp-big-thunder', 'must'],
      ['dlp-hyperspace', 'must'],
      ['dlp-peter-pan', 'must'],
      ['dlp-phantom-manor', 'must'],
      ['dlp-star-tours', 'must'],
      ['dlp-buzz', 'nice'],
      ['dlp-pirates', 'nice'],
      ['dlp-small-world', 'nice'],
      ['dlp-dumbo', 'nice'],
    ],
    shows: [],
    showMarginMin: 20,
    buyPremierAccess: true,
    // List done: one more ride from « Votre liste est faite », the quickest not done yet, else the quickest.
    onFreeTime: ({ store }) => {
      const options = store.freeTime()?.options ?? [];
      return (options.find((o) => !o.again) ?? options[0])?.ride.id ?? null;
    },
    maxFills: 30,
    events: [],
  };
}

export const FAMILY_DAYS: ReadonlyArray<() => Scenario> = [threeChildren, () => priorityDay(true), () => priorityDay(false)];

/** Time of the day's last ride or meal. */
function finished(o: Outcome): string {
  const last = [...o.journal].reverse().find((j) => j.kind === 'etape');
  return last ? formatHM(last.at) : '—';
}

/** What the Carte de Priorité changes on the same day (`0-cartes.md`, generated). */
export function cardsReport(outcomes: readonly Outcome[]): string | null {
  const withCard = outcomes.find((o) => o.scenario.id === 'carte-priorite');
  const without = outcomes.find((o) => o.scenario.id === 'carte-priorite-sans');
  if (!withCard || !without) return null;
  const row = (label: string, a: string | number, b: string | number) => `| ${label} | ${b} | ${a} |`;
  const w = withCard.stats;
  const n = without.stats;
  return [
    '# Carte de Priorité : ce qu’elle change sur une même journée',
    '',
    '_Rapport généré par le banc d’essai (`npm run sim`) : même samedi d’été synthétique (affluence ×1,3), même groupe de 6, même liste._',
    '',
    '| Indicateur | Sans carte | Avec la Carte de Priorité |',
    '| --- | --- | --- |',
    row('Incontournables faits', `${w.mustDone}/${w.mustTotal}`, `${n.mustDone}/${n.mustTotal}`),
    row('Attractions faites', w.ridesDone, n.ridesDone),
    row('Attente réelle', `${w.waitMin} min`, `${n.waitMin} min`),
    row('Marche réelle', `${w.walkMin} min`, `${n.walkMin} min`),
    row('Premier Access acheté', `${w.paSpentEur} €`, `${n.paSpentEur} €`),
    row('Liste terminée vers', finished(withCard), finished(without)),
    '',
    'L’attente réelle avec la carte est tirée au hasard dans une fourchette (6 à 18 min par la file Premier Access, 2 à 10 min sinon), que l’appli ne connaît pas : elle prévoit 10 et 5 min. Les écarts entre annonce et réalité sont dans le rapport `carte-priorite.md`.',
    '',
  ].join('\n');
}
