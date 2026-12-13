import type { VisitStyle } from '../src/domain/visitStyles';
import type { Scenario } from './engine';
import { SyntheticDlp } from './feed';
import { SIM_DAY } from './scenarios';

/**
 * Profils de visite on the bench: the same busy Disneyland Paris day, one group per profile,
 * whose list comes from the profile alone (advised settings saved). Invariants: the tribe and
 * the accessible visit never get a ride the profile is meant to spare them.
 */
const GROUPS: ReadonlyArray<{ style: VisitStyle; title: string; persona: string; profile: Scenario['profile']; walkFactor: number; leaveBy: string }> = [
  { style: 'thrill', title: 'Profil « Sensations fortes »', persona: '3 jeunes adultes, marchent vite.', profile: { size: 3, smallestHeightCm: null }, walkFactor: 0.9, leaveBy: '21:30' },
  { style: 'tribe', title: 'Profil « En tribu avec des tout-petits »', persona: '7 personnes dont deux enfants de 3 et 5 ans (92 cm), poussette.', profile: { size: 7, smallestHeightCm: 92, stroller: true }, walkFactor: 1.3, leaveBy: '18:00' },
  { style: 'couple', title: 'Profil « En amoureux »', persona: 'Un couple, sans se presser, dîner à table.', profile: { size: 2, smallestHeightCm: null }, walkFactor: 1, leaveBy: '22:00' },
  { style: 'fans', title: 'Profil « Fans du parc »', persona: '2 habitués, de l’ouverture à la fermeture.', profile: { size: 2, smallestHeightCm: null }, walkFactor: 0.95, leaveBy: '22:30' },
  { style: 'first', title: 'Profil « Première visite »', persona: 'Famille de 4 avec deux ados (150 cm).', profile: { size: 4, smallestHeightCm: 150 }, walkFactor: 1, leaveBy: '20:00' },
  { style: 'access', title: 'Profil « Visite accessible »', persona: '3 adultes dont une personne en fauteuil.', profile: { size: 3, smallestHeightCm: null }, walkFactor: 1.4, leaveBy: '19:00' },
];

function profileDay(g: (typeof GROUPS)[number]): Scenario {
  const feed = new SyntheticDlp({ day: SIM_DAY, crowd: 1.3, seed: `profil-${g.style}` });
  return {
    id: `profil-${g.style}`,
    title: g.title,
    persona: g.persona,
    park: 'Disneyland Paris (journée synthétique)',
    environment: ['Affluence forte : attentes de pointe ×1,3.', 'Liste construite par le profil de visite seul, réglages conseillés enregistrés.', 'Attente réelle = attente affichée ±20 %.'],
    day: SIM_DAY,
    arrive: '09:30',
    leaveBy: g.leaveBy,
    dest: 'dlp',
    feed,
    fetch: (clock) => feed.fetchFn(clock),
    profile: g.profile,
    walkFactor: g.walkFactor,
    mealMinutes: { lunch: 45, dinner: 60 },
    wishes: [],
    shows: [],
    style: g.style,
    showMarginMin: 20,
    events: [],
    buyPremierAccess: false,
  };
}

export const PROFILE_DAYS: ReadonlyArray<() => Scenario> = GROUPS.map((g) => () => profileDay(g));
