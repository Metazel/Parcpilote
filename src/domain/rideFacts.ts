import type { Attraction, Place } from './types';

/**
 * What a family needs to choose a ride: its type, who it suits, and the height or age limits.
 * Several sources contribute, from the most to the least trusted: the visitor's own notes,
 * the ParcPilote referential, OpenStreetMap, the ThemeParks.wiki feed, the curated catalogue.
 */

export const RIDE_TYPES = ['coaster', 'dark', 'water', 'spin', 'tower', 'drive', 'kids', 'film', 'walk', 'play', 'transport', 'meet'] as const;
export type RideType = (typeof RIDE_TYPES)[number];

export const RIDE_TYPE_LABEL: Readonly<Record<RideType, string>> = {
  coaster: 'Montagnes russes',
  dark: 'Parcours scénique',
  water: 'Aquatique (on peut être mouillé)',
  spin: 'Manège',
  tower: 'Tour, chute ou balancier',
  drive: 'Voitures à piloter',
  kids: 'Manège pour les petits',
  film: 'Film ou simulateur',
  walk: 'Balade ou visite à pied',
  play: 'Aire de jeux',
  transport: 'Train, bateau ou navette',
  meet: 'Rencontre de personnages',
};

/** Short label for chips and filters. */
export const RIDE_TYPE_SHORT: Readonly<Record<RideType, string>> = {
  coaster: 'Montagnes russes',
  dark: 'Parcours scénique',
  water: 'Aquatique',
  spin: 'Manège',
  tower: 'Tour ou balancier',
  drive: 'Voitures',
  kids: 'Pour les petits',
  film: 'Film ou simulateur',
  walk: 'À pied',
  play: 'Aire de jeux',
  transport: 'Train ou bateau',
  meet: 'Rencontre',
};

export type Intensity = 1 | 2 | 3;

export type FactSource = 'visitor' | 'ref' | 'osm' | 'feed' | 'catalog';

/** Sources whose height figures must be checked at the ride entrance. */
const UNCHECKED: ReadonlySet<FactSource> = new Set(['osm', 'feed']);

/** One source's knowledge about a ride. `null` = unknown; a height of 0 = no limit. */
export interface FactsPart {
  readonly type?: RideType | null;
  readonly intensity?: Intensity | null;
  /** Minimum height even with an adult: the ride is out of reach below it. */
  readonly minHeightCm?: number | null;
  /** Height from which a child may ride without an adult. */
  readonly aloneHeightCm?: number | null;
  /** A published figure that does not say whether it is the minimum or the height to ride alone. */
  readonly unclearHeightCm?: number | null;
  readonly maxHeightCm?: number | null;
  readonly minAge?: number | null;
}

/** Merged knowledge about a ride. */
export interface RideFacts {
  readonly type: RideType | null;
  readonly intensity: Intensity | null;
  readonly minHeightCm: number | null;
  readonly aloneHeightCm: number | null;
  readonly unclearHeightCm: number | null;
  readonly maxHeightCm: number | null;
  readonly minAge: number | null;
  /** Source of the height figures, when any. */
  readonly heightSource: FactSource | null;
  /** Height figures from a source that may be wrong: to check at the entrance. */
  readonly toCheck: boolean;
  /** The visitor corrected or completed this ride. */
  readonly byVisitor: boolean;
}

export type FactsLayer = ReadonlyMap<string, FactsPart>;

export interface FactsLayers {
  readonly visitor: FactsLayer;
  readonly ref: FactsLayer;
  readonly osm: FactsLayer;
  readonly feed: FactsLayer;
}

export const NO_LAYERS: FactsLayers = { visitor: new Map(), ref: new Map(), osm: new Map(), feed: new Map() };

const HEIGHT_KEYS = ['minHeightCm', 'aloneHeightCm', 'unclearHeightCm', 'maxHeightCm'] as const;

/** Field-wise merge: for each field, the most trusted source that knows it wins. */
export function mergeFacts(parts: ReadonlyArray<readonly [FactSource, FactsPart | undefined]>): RideFacts {
  const pick = <K extends keyof FactsPart>(k: K): [NonNullable<FactsPart[K]> | null, FactSource | null] => {
    for (const [src, p] of parts) {
      const v = p?.[k];
      if (v !== undefined && v !== null) return [v as NonNullable<FactsPart[K]>, src];
    }
    return [null, null];
  };
  // Heights travel together: a source that states the minimum also defines what « unclear » means.
  let heightSource: FactSource | null = null;
  let heights: FactsPart = {};
  for (const [src, p] of parts) {
    if (p && HEIGHT_KEYS.some((k) => p[k] !== undefined && p[k] !== null)) {
      heightSource = src;
      heights = p;
      break;
    }
  }
  const [minAge] = pick('minAge');
  return {
    type: pick('type')[0],
    intensity: pick('intensity')[0],
    minHeightCm: heights.minHeightCm ?? null,
    aloneHeightCm: heights.aloneHeightCm ?? null,
    unclearHeightCm: heights.unclearHeightCm ?? null,
    maxHeightCm: heights.maxHeightCm ?? null,
    minAge,
    heightSource,
    toCheck: heightSource !== null && UNCHECKED.has(heightSource),
    byVisitor: parts.some(([src, p]) => src === 'visitor' && p !== undefined),
  };
}

/** Raw values of a ride, before any enrichment (kept on enriched rides). */
interface Base {
  readonly minHeightCm: number;
  readonly intensity: Intensity;
}

/** An attraction with its merged facts; `minHeightCm` and `intensity` are the effective values. */
export type EnrichedRide = Attraction & { readonly facts?: RideFacts; readonly base?: Base };

/** Whether the catalogue carries curated heights and intensities (Disneyland Paris), not defaults. */
export function isCurated(catalog: ReadonlyMap<string, Place>): boolean {
  for (const p of catalog.values()) {
    if (p.kind !== 'ride') continue;
    const b = (p as EnrichedRide).base ?? p;
    if (b.intensity !== 1 || b.minHeightCm > 0) return true;
  }
  return false;
}

/**
 * Applies the layers to a catalogue. Idempotent: an enriched ride keeps its raw values in `base`,
 * so enriching twice, or after a layer changed, starts from the same place.
 */
export function enrichCatalog(catalog: ReadonlyMap<string, Place>, layers: FactsLayers): Map<string, Place> {
  const curated = isCurated(catalog);
  const out = new Map<string, Place>();
  for (const [id, p] of catalog) {
    if (p.kind !== 'ride') {
      out.set(id, p);
      continue;
    }
    const base: Base = (p as EnrichedRide).base ?? { minHeightCm: p.minHeightCm, intensity: p.intensity };
    const catalogPart: FactsPart | undefined = curated ? { minHeightCm: base.minHeightCm, intensity: base.intensity } : undefined;
    const facts = mergeFacts([
      ['visitor', layers.visitor.get(id)],
      ['ref', layers.ref.get(id)],
      // A name such as « Meet Mickey » or « Rencontre avec… » says more than a generic map tag.
      ['catalog', isMeetName(p.name) ? { type: 'meet' } : undefined],
      ['osm', layers.osm.get(id)],
      ['feed', layers.feed.get(id)],
      ['catalog', catalogPart],
    ]);
    const ride: EnrichedRide = {
      ...p,
      minHeightCm: facts.minHeightCm ?? 0,
      intensity: facts.intensity ?? base.intensity,
      facts,
      base,
    };
    out.set(id, ride);
  }
  return out;
}

/**
 * Character meet-and-greets, as parks name them in English, French, Italian or German.
 * Matched on the name only: the feeds publish them as ordinary attractions.
 */
const MEET_NAME = /\b(meet|meet and greet|greet|greeting|rencontre|rencontrez|rencontrer|encounter|incontra|incontro|treffen|princess pavilion|pavillon des princesses)\b/;

export function isMeetName(name: string): boolean {
  const key = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ');
  return MEET_NAME.test(key);
}

/** The three sub-lists of Ma liste, park by park. */
export type ListCategory = 'ride' | 'meet' | 'show';

export const LIST_CATEGORIES: readonly ListCategory[] = ['ride', 'meet', 'show'];

export const LIST_CATEGORY_LABEL: Readonly<Record<ListCategory, string>> = {
  ride: 'Attractions',
  meet: 'Rencontres de personnages',
  show: 'Spectacles et événements',
};

/** Which sub-list a place belongs to: shows, character meets, or rides. */
export function categoryOf(p: Place): ListCategory {
  if (p.kind === 'show') return 'show';
  const type = (p as EnrichedRide).facts?.type ?? null;
  if (type === 'meet') return 'meet';
  return type === null && isMeetName(p.name) ? 'meet' : 'ride';
}

export function factsOf(p: Place): RideFacts | null {
  return p.kind === 'ride' ? ((p as EnrichedRide).facts ?? null) : null;
}

/** The most demanding height a child must reach to ride with an adult, or to be sure: null when none is known. */
export function knownMinimum(f: RideFacts): number | null {
  return f.minHeightCm !== null && f.minHeightCm > 0 ? f.minHeightCm : null;
}

/** Whether the ride says something useful about who it suits. */
export function hasFacts(f: RideFacts | null): boolean {
  return f !== null && (f.type !== null || f.intensity !== null || f.minHeightCm !== null || f.aloneHeightCm !== null || f.unclearHeightCm !== null || f.minAge !== null);
}

const GENTLE_TYPES: ReadonlySet<RideType> = new Set(['kids', 'walk', 'play', 'transport', 'meet']);

/**
 * Suits young children: gentle (or a type made for them) and open to the smallest of the group.
 * `null` when nothing is known about the ride.
 */
export function suitsChildren(f: RideFacts, smallestHeightCm: number | null): boolean | null {
  const min = knownMinimum(f);
  if (smallestHeightCm !== null && min !== null && min > smallestHeightCm) return false;
  if (f.type !== null && GENTLE_TYPES.has(f.type)) return true;
  if (f.intensity === 1) return true;
  if (f.intensity === 2) return min === null || min <= 110;
  if (f.intensity === 3) return false;
  if (f.type === 'coaster' || f.type === 'tower') return false;
  if (f.type !== null) return min !== null && min <= 110 ? true : null;
  return null;
}

/** Height sanity bounds for a person (cm). */
export const HEIGHT_MIN_CM = 60;
export const HEIGHT_MAX_CM = 210;
export const AGE_MAX = 18;

export function saneHeight(v: unknown): number | null {
  return typeof v === 'number' && Number.isInteger(v) && v >= HEIGHT_MIN_CM && v <= HEIGHT_MAX_CM ? v : null;
}
