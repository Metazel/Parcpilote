import { type RideType, factsOf, knownMinimum } from './rideFacts';
import type { Attraction, Place, Priority, Show } from './types';

/**
 * Profils de visite: a starting list for a kind of group, built from ParcPilote's own data about
 * the rides (type, intensity, height, Premier Access, today's waits), never from a park's or a
 * guide's selection. The live planner does the rest; the list stays the visitor's to change.
 */

export const VISIT_STYLES = ['thrill', 'tribe', 'couple', 'fans', 'first', 'access'] as const;
export type VisitStyle = (typeof VISIT_STYLES)[number];

export const STYLE_LABEL: Readonly<Record<VisitStyle, string>> = {
  thrill: 'Sensations fortes',
  tribe: 'En tribu avec des tout-petits',
  couple: 'En amoureux',
  fans: 'Fans du parc',
  first: 'Première visite',
  access: 'Visite accessible',
};

export const STYLE_HINT: Readonly<Record<VisitStyle, string>> = {
  thrill: 'Montagnes russes, tours et chutes d’abord, à bon rythme, Single Rider si possible.',
  tribe: 'Attractions douces sans taille minimum, petits spectacles, rythme tranquille et pauses.',
  couple: 'Parcours scéniques, balades et spectacles, rythme posé, dîner à table.',
  fans: 'Les plus demandées puis tout le reste, spectacles compris, jusqu’à la fermeture.',
  first: 'Les plus demandées, de chaque genre, sans les plus extrêmes, pour découvrir le parc.',
  access: 'Parcours scéniques, films, trains et spectacles, trajets ménagés, rythme tranquille.',
};

/** Group settings a style advises (the visitor sees them in the form and saves them, or not). */
export interface StyleSettings {
  readonly pace?: 'slow' | 'normal' | 'fast';
  readonly singleRiderOk?: boolean;
  readonly showArrival?: 'advised' | 'just';
  readonly lunchMode?: 'quick' | 'table';
  readonly dinner?: 'table';
  readonly untilClosing?: boolean;
}

export const STYLE_SETTINGS: Readonly<Record<VisitStyle, StyleSettings>> = {
  thrill: {
    pace: 'fast',
    singleRiderOk: true,
    showArrival: 'just',
    lunchMode: 'quick',
  },
  tribe: { pace: 'slow', showArrival: 'advised' },
  couple: { pace: 'normal', showArrival: 'advised', dinner: 'table' },
  fans: { pace: 'fast', showArrival: 'advised', untilClosing: true },
  first: { pace: 'normal', showArrival: 'advised' },
  access: { pace: 'slow', showArrival: 'advised' },
};

/** Plain-words summary of the advised settings. */
export function settingsText(s: StyleSettings): string[] {
  const out: string[] = [];
  if (s.pace) out.push(`rythme ${s.pace === 'fast' ? 'rapide' : s.pace === 'slow' ? 'tranquille' : 'normal'}`);
  if (s.singleRiderOk) out.push('Single Rider accepté');
  if (s.showArrival) out.push(s.showArrival === 'just' ? 'spectacles juste à l’heure' : 'bien placés aux spectacles');
  if (s.lunchMode === 'quick') out.push('déjeuner sur le pouce');
  if (s.dinner === 'table') out.push('dîner à table');
  if (s.untilClosing) out.push('jusqu’à la fermeture');
  return out;
}

export interface StyleInput {
  /** Rides and shows of the parks visited that day. */
  readonly places: readonly Place[];
  /** Smallest member's height (cm), null: adults only or not said. */
  readonly smallestHeightCm: number | null;
  /** Today's posted waits (minutes), when the park is open: how much a ride is wanted. */
  readonly waits: Readonly<Record<string, number>>;
}

export interface StyleProposal {
  readonly must: readonly Place[];
  readonly nice: readonly Place[];
  readonly notes: readonly string[];
}

/** Most wishes a style proposes (a list one can read and still change). */
export const STYLE_MAX = 20;

interface Known {
  readonly ride: Attraction;
  readonly type: RideType | null;
  readonly intensity: 1 | 2 | 3 | null;
  readonly min: number;
  readonly pop: number;
}

const THRILL_TYPES: ReadonlySet<RideType> = new Set(['coaster', 'tower', 'drive']);
const LITTLE_TYPES: ReadonlySet<RideType> = new Set(['kids', 'spin', 'dark', 'transport', 'play', 'walk', 'film', 'meet']);
const ROMANTIC_TYPES: ReadonlySet<RideType> = new Set(['dark', 'water', 'transport', 'walk', 'film']);
const STEP_FREE_TYPES: ReadonlySet<RideType> = new Set(['dark', 'film', 'transport', 'walk']);

/** Builds the starting list of a style. Pure: same input, same list. */
export function proposeStyle(style: VisitStyle, input: StyleInput): StyleProposal {
  const notes: string[] = [];
  const rides: Known[] = [];
  let unknown = 0;
  for (const p of input.places) {
    if (p.kind !== 'ride') continue;
    const f = factsOf(p);
    const type = f?.type ?? null;
    const intensity = f?.intensity ?? null;
    const min = (f ? knownMinimum(f) : null) ?? p.minHeightCm;
    if (type === null && intensity === null) unknown++;
    // Premier Access is sold where demand is high; today's wait says the rest.
    const pop = (p.premierAccess ? 60 : 0) + (input.waits[p.id] ?? 0) + (type === 'coaster' || type === 'dark' ? 5 : 0);
    rides.push({
      ride: p,
      type,
      intensity: intensity ?? (f ? null : p.intensity),
      min,
      pop,
    });
  }
  const fits = (k: Known) => input.smallestHeightCm === null || k.min <= input.smallestHeightCm;
  const byPop = (a: Known, b: Known) => b.pop - a.pop || a.ride.name.localeCompare(b.ride.name, 'fr');
  const shows = input.places.filter((p): p is Show => p.kind === 'show');
  const pick = (list: Known[], n: number) =>
    list
      .sort(byPop)
      .slice(0, n)
      .map((k) => k.ride);
  let must: Place[] = [];
  let nice: Place[] = [];

  switch (style) {
    case 'thrill': {
      const thrilling = (k: Known) => k.intensity === 3 || (k.type !== null && THRILL_TYPES.has(k.type) && k.intensity !== 1);
      const strong = rides.filter((k) => fits(k) && thrilling(k));
      const tooSmall = rides.filter((k) => !fits(k) && thrilling(k)).length;
      if (tooSmall >= 3) notes.push(`Le plus petit (${input.smallestHeightCm} cm) n’a pas la taille pour ${tooSmall} attractions à sensations : l’« escapade des grands » (Maintenant) permet aux plus grands d’en faire pendant que le groupe continue.`);
      must = pick(strong, 8);
      const rest = rides.filter((k) => fits(k) && !must.includes(k.ride) && (strong.includes(k) || (k.intensity === 2 && k.type !== 'kids')));
      nice = pick(rest, 8);
      break;
    }
    case 'tribe': {
      if (input.smallestHeightCm === null) notes.push('Indiquez la taille du plus petit dans « Qui vient » : les attractions trop grandes pour lui seront écartées.');
      const gentle = rides.filter((k) => fits(k) && k.min === 0 && k.intensity === 1 && (k.type === null || LITTLE_TYPES.has(k.type)));
      // Few incontournables: with little ones, every one of them must really happen.
      must = pick(gentle, 4);
      nice = pick(
        rides.filter((k) => !must.includes(k.ride) && fits(k) && (gentle.includes(k) || (k.type !== null && ['kids', 'play', 'transport'].includes(k.type) && k.intensity !== 3))),
        8,
      );
      nice = [...nice, ...shows.filter((s) => s.durationMin <= 30).slice(0, 3)];
      break;
    }
    case 'couple': {
      const scenic = rides.filter((k) => fits(k) && k.type !== null && ROMANTIC_TYPES.has(k.type) && k.intensity !== 3);
      must = pick(
        scenic.filter((k) => k.type === 'dark'),
        5,
      );
      nice = [
        ...pick(
          scenic.filter((k) => !must.includes(k.ride)),
          6,
        ),
        ...shows.slice(0, 4),
      ];
      break;
    }
    case 'fans': {
      const all = rides.filter((k) => fits(k) && k.type !== 'play');
      // A full day already: the most wanted first, the rest if time allows.
      must = [...pick([...all], 8), ...shows.slice(0, 2)];
      nice = [
        ...shows.slice(2, 4),
        ...pick(
          all.filter((k) => !must.includes(k.ride) && k.type !== 'kids'),
          STYLE_MAX - must.length - 2,
        ),
      ];
      break;
    }
    case 'first': {
      const ok = rides.filter((k) => fits(k) && k.type !== 'play' && !(k.intensity === 3 && k.type === 'tower'));
      // The most wanted, two of a kind at most: a taste of every genre.
      const count = new Map<RideType | null, number>();
      for (const k of [...ok].sort(byPop)) {
        if (k.type === 'kids' || (count.get(k.type) ?? 0) >= 2) continue;
        count.set(k.type, (count.get(k.type) ?? 0) + 1);
        must.push(k.ride);
        if (must.length >= 6) break;
      }
      nice = [
        ...pick(
          ok.filter((k) => !must.includes(k.ride)),
          6,
        ),
        ...shows.slice(0, 2),
      ];
      break;
    }
    case 'access': {
      notes.push('Accès en fauteuil, transferts et conditions : propres à chaque attraction, à vérifier auprès du parc. À Disneyland Paris, cochez la Carte Facilité si un membre en a une.');
      const calm = rides.filter((k) => fits(k) && k.type !== null && STEP_FREE_TYPES.has(k.type) && k.intensity !== 3);
      must = pick(
        calm.filter((k) => k.intensity === 1 || k.type === 'dark'),
        4,
      );
      nice = [
        ...pick(
          calm.filter((k) => !must.includes(k.ride)),
          6,
        ),
        ...shows.slice(0, 4),
      ];
      break;
    }
  }
  if (rides.length > 0 && unknown / rides.length > 0.5) notes.push('Ce parc publie peu d’informations sur ses attractions : profil approximatif. « Préciser » sur une attraction aide le suivant.');
  if (Object.keys(input.waits).length === 0 && (style === 'fans' || style === 'first')) notes.push('Sans les attentes du jour, les plus demandées sont celles qui proposent un accès payant.');
  const total = must.length;
  return {
    must,
    nice: nice.filter((p) => !must.includes(p)).slice(0, Math.max(0, STYLE_MAX - total)),
    notes,
  };
}

/** Priority of each place of a proposal. */
export function proposalWishes(p: StyleProposal): Array<[string, Priority]> {
  return [...p.must.map((x): [string, Priority] => [x.id, 'must']), ...p.nice.map((x): [string, Priority] => [x.id, 'nice'])];
}
