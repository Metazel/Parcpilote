import { haversineM } from '../domain/geo';
import { HEIGHT_MAX_CM, HEIGHT_MIN_CM, type FactsPart } from '../domain/rideFacts';
import { parkDateKey, parkWallTime } from '../domain/time';
import type { CompactSight } from '../domain/walkGraph';
import type {
  Attraction,
  LiveAttraction,
  LiveSnapshot,
  GeoPoint,
  PaState,
  ParkHours,
  ParkId,
  ParkInfo,
  Place,
  PremierAccessOffer,
  RideStatus,
  Show,
  TimeWindow,
} from '../domain/types';
import { normalizeName } from './catalog';
import type { DestinationDef } from './destinations';
import { arr, int, isRecord, isoTime, num, oneOf, safeId, str } from './validate';

/**
 * Adapter for the ThemeParks.wiki public API (https://api.themeparks.wiki/v1).
 * Every response is validated field by field; unknown or malformed entries are dropped.
 */

export const API_BASE = 'https://api.themeparks.wiki/v1';
const TIMEOUT_MS = 10_000;
/** Ignore API coordinates further than this from the park gate (bad data guard). */
const MAX_DISTANCE_FROM_GATE_M = 3_000;

export type FetchFn = (url: string, init: { signal: AbortSignal; headers: Record<string, string> }) => Promise<{
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
}>;

export class LiveDataError extends Error {
  override readonly name = 'LiveDataError';
}

async function getJson(fetchFn: FetchFn, path: string): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetchFn(`${API_BASE}${path}`, { signal: controller.signal, headers: { Accept: 'application/json' } });
    if (!res.ok) throw new LiveDataError(`HTTP ${res.status}`);
    return await res.json();
  } catch (e) {
    if (e instanceof LiveDataError) throw e;
    throw new LiveDataError(controller.signal.aborted ? 'Délai dépassé' : 'Réseau indisponible');
  } finally {
    clearTimeout(timer);
  }
}

export interface ApiPark {
  readonly id: string;
  readonly park: ParkId;
  readonly name: string;
}

/** True when an API destination (slug, name) is the one described by `tokens`. */
export function destinationMatches(slug: string, name: string, tokens: readonly string[]): boolean {
  const label = normalizeName(`${slug.replace(/[-_]/g, ' ')} ${name}`);
  const compact = label.replace(/ /g, '');
  return tokens.some((t) => label.includes(t) || compact.includes(t.replace(/ /g, '')));
}

/** The destination's parks in the API. Curated destinations map API parks to known ids. */
export function parseDestinations(json: unknown, def: DestinationDef): ApiPark[] {
  if (!isRecord(json)) throw new LiveDataError('Réponse destinations invalide');
  if (!def.live) throw new LiveDataError('Pas de données en direct pour ce parc');
  for (const d of arr(json.destinations) ?? []) {
    if (!isRecord(d) || !destinationMatches(str(d.slug) ?? '', str(d.name) ?? '', def.live)) continue;
    const parks: ApiPark[] = [];
    for (const p of arr(d.parks, 20) ?? []) {
      if (!isRecord(p)) continue;
      const id = safeId(p.id);
      const name = str(p.name, 120);
      if (!id || !name) continue;
      if (def.parks.length > 0) {
        const known = def.parks.find((k) => k.match.test(normalizeName(name)));
        if (known && !parks.some((x) => x.park === known.id)) parks.push({ id, park: known.id, name: known.name });
      } else if (!parks.some((x) => x.park === id) && (!def.onlyParks || def.onlyParks.test(normalizeName(name)))) {
        parks.push({ id, park: id, name });
      }
    }
    if (parks.length > 0) return parks;
  }
  throw new LiveDataError(`${def.name} introuvable dans l’API`);
}

export interface ApiEntity {
  readonly id: string;
  readonly name: string;
  readonly type: 'ATTRACTION' | 'SHOW' | 'RESTAURANT';
  readonly lat: number | null;
  readonly lon: number | null;
}

export function parseChildren(json: unknown): ApiEntity[] {
  if (!isRecord(json)) throw new LiveDataError('Réponse entités invalide');
  const out: ApiEntity[] = [];
  for (const c of arr(json.children) ?? []) {
    if (!isRecord(c)) continue;
    const id = safeId(c.id);
    const name = str(c.name, 120);
    const type = oneOf(c.entityType, ['ATTRACTION', 'SHOW', 'RESTAURANT'] as const);
    if (!id || !name || !type) continue;
    const loc = isRecord(c.location) ? c.location : null;
    out.push({ id, name, type, lat: loc ? num(loc.latitude, -90, 90) : null, lon: loc ? num(loc.longitude, -180, 180) : null });
  }
  return out;
}

export interface ApiLive {
  readonly id: string;
  readonly name: string;
  readonly type: 'ATTRACTION' | 'SHOW';
  readonly status: RideStatus;
  readonly standby: number | null;
  readonly singleRider: number | null;
  readonly pa: PremierAccessOffer | null;
  readonly showtimes: number[];
}

function parsePa(v: unknown): PremierAccessOffer | null {
  if (!isRecord(v)) return null;
  const state = oneOf(v.state, ['AVAILABLE', 'TEMP_FULL', 'FINISHED'] as const satisfies readonly PaState[]);
  if (!state) return null;
  const price = isRecord(v.price) ? v.price : null;
  // ThemeParks.wiki prices are expressed in minor units (cents).
  const amount = price && (price.currency === undefined || price.currency === 'EUR') ? int(price.amount, 0, 100_000) : null;
  return { state, priceCents: amount, returnStart: isoTime(v.returnStart), returnEnd: isoTime(v.returnEnd) };
}

export function parseLive(json: unknown): ApiLive[] {
  if (!isRecord(json)) throw new LiveDataError('Réponse temps réel invalide');
  const out: ApiLive[] = [];
  for (const e of arr(json.liveData) ?? []) {
    if (!isRecord(e)) continue;
    const id = safeId(e.id) ?? safeId(e.entityId);
    const name = str(e.name, 120);
    const type = oneOf(e.entityType, ['ATTRACTION', 'SHOW'] as const);
    const status = oneOf(e.status, ['OPERATING', 'DOWN', 'CLOSED', 'REFURBISHMENT'] as const);
    if (!id || !name || !type || !status) continue;
    const queue = isRecord(e.queue) ? e.queue : {};
    const wait = (q: unknown) => (isRecord(q) ? int(q.waitTime, 0, 600) : null);
    const showtimes: number[] = [];
    for (const s of arr(e.showtimes, 200) ?? []) {
      const t = isRecord(s) ? isoTime(s.startTime) : null;
      if (t !== null) showtimes.push(t);
    }
    out.push({
      id,
      name,
      type,
      status,
      standby: wait(queue.STANDBY),
      singleRider: wait(queue.SINGLE_RIDER),
      pa: parsePa(queue.PAID_RETURN_TIME),
      showtimes,
    });
  }
  return out;
}

/** Today's opening hours, with Extra Magic Hours (EXTRA_HOURS entries) when announced. */
export function parseSchedule(json: unknown, now: number): ParkHours | null {
  if (!isRecord(json)) return null;
  const today = parkDateKey(now);
  const windows = { OPERATING: null as TimeWindow | null, EXTRA_HOURS: null as TimeWindow | null };
  for (const s of arr(json.schedule) ?? []) {
    if (!isRecord(s) || str(s.date, 10) !== today) continue;
    const type = oneOf(s.type, ['OPERATING', 'EXTRA_HOURS'] as const);
    const o = isoTime(s.openingTime);
    const c = isoTime(s.closingTime);
    if (!type || o === null || c === null || c <= o) continue;
    const prev = windows[type];
    windows[type] = prev ? { open: Math.min(prev.open, o), close: Math.max(prev.close, c) } : { open: o, close: c };
  }
  const op = windows.OPERATING;
  return op ? { open: op.open, close: op.close, emh: windows.EXTRA_HOURS } : null;
}

/**
 * What the published schedule says beyond today: whether the park publishes opening days at
 * all, and its next opening window after today (to tell a closed day from missing data).
 */
export function scheduleOutlook(json: unknown, now: number): { readonly known: boolean; readonly next: TimeWindow | null } {
  if (!isRecord(json)) return { known: false, next: null };
  const today = parkDateKey(now);
  let known = false;
  let next: TimeWindow | null = null;
  for (const s of arr(json.schedule) ?? []) {
    if (!isRecord(s) || oneOf(s.type, ['OPERATING'] as const) === null) continue;
    const o = isoTime(s.openingTime);
    const c = isoTime(s.closingTime);
    if (o === null || c === null || c <= o) continue;
    known = true;
    if (parkDateKey(o) > today && (!next || o < next.open)) next = { open: o, close: c };
  }
  return { known, next };
}

/** Published opening days from today on (park date → hours, with Extra Magic Hours), at most 60. */
export function parseOpenings(json: unknown, now: number): Map<string, ParkHours> {
  const out = new Map<string, { open: number; close: number; emh: TimeWindow | null }>();
  if (!isRecord(json)) return out;
  const today = parkDateKey(now);
  const extra = new Map<string, TimeWindow>();
  for (const s of arr(json.schedule, 2000) ?? []) {
    if (!isRecord(s)) continue;
    const type = oneOf(s.type, ['OPERATING', 'EXTRA_HOURS'] as const);
    const o = isoTime(s.openingTime);
    const c = isoTime(s.closingTime);
    if (!type || o === null || c === null || c <= o || c - o > 20 * 3_600_000) continue;
    const key = parkDateKey(o);
    if (key < today) continue;
    if (type === 'EXTRA_HOURS') {
      const prev = extra.get(key);
      extra.set(key, prev ? { open: Math.min(prev.open, o), close: Math.max(prev.close, c) } : { open: o, close: c });
      continue;
    }
    const prev = out.get(key);
    if (prev) out.set(key, { ...prev, open: Math.min(prev.open, o), close: Math.max(prev.close, c) });
    else if (out.size < 60) out.set(key, { open: o, close: c, emh: null });
  }
  for (const [key, h] of out) {
    const e = extra.get(key);
    if (e && e.open < h.open) h.emh = { open: e.open, close: Math.min(e.close, h.open) };
  }
  return out;
}

/** Distance under which a mapped ride is taken to be the feed's ride (same building or station). */
export const SAME_SPOT_M = 12;

/** Feed rides renamed after the OpenStreetMap ride mapped at the same spot (local names). */
export function nameFromSights(catalog: ReadonlyMap<string, Place>, sights: readonly CompactSight[]): Map<string, Place> | null {
  let out: Map<string, Place> | null = null;
  for (const place of catalog.values()) {
    if (!place.id.startsWith('api-')) continue;
    let best: { name: string; d: number } | null = null;
    for (const [name, lat, lon, kind] of sights) {
      if (kind !== place.kind) continue;
      const d = haversineM(place, { lat, lon });
      if (d <= SAME_SPOT_M && (!best || d < best.d)) best = { name, d };
    }
    if (!best || best.name === place.name) continue;
    out ??= new Map(catalog);
    out.set(place.id, { ...place, name: best.name });
  }
  return out;
}

/** Places of a live park that the feed left at the entrance, moved to their OpenStreetMap position (same name). */
export function placeFromSights(catalog: ReadonlyMap<string, Place>, sights: readonly CompactSight[], parks: readonly ParkInfo[]): Map<string, Place> | null {
  if (sights.length === 0) return null;
  const keyed = sights.map(([name, lat, lon, kind]) => ({ key: normalizeName(name), lat, lon, kind }));
  let out: Map<string, Place> | null = null;
  for (const place of catalog.values()) {
    const gate = parks.find((p) => p.id === place.park)?.entrance;
    if (!gate || place.lat !== gate.lat || place.lon !== gate.lon) continue;
    const key = normalizeName(place.name);
    const hit = keyed.find((k) => k.key === key) ?? keyed.find((k) => namesMatch(k.key, key));
    if (!hit || haversineM(gate, hit) > MAX_DISTANCE_FROM_GATE_M) continue;
    out ??= new Map(catalog);
    out.set(place.id, { ...place, lat: hit.lat, lon: hit.lon });
  }
  return out;
}

const SINGLE_RIDER_SUFFIX = / single rider$/;

function tokens(s: string): Set<string> {
  return new Set(s.split(' ').filter((t) => t.length > 2));
}

/** True when two normalized names designate the same attraction. */
export function namesMatch(a: string, b: string): boolean {
  if (a === b) return true;
  if (a.length >= 6 && b.length >= 6 && (a.startsWith(b) || b.startsWith(a))) return true;
  const ta = tokens(a);
  const tb = tokens(b);
  if (ta.size === 0 || tb.size === 0) return false;
  let inter = 0;
  for (const t of ta) if (tb.has(t)) inter++;
  return inter / (ta.size + tb.size - inter) >= 0.5;
}

export interface MergeResult {
  readonly catalog: Map<string, Place>;
  /** API entity id → catalog id. Single-rider twins map to their ride with `single: true`. */
  readonly idMap: Map<string, { id: string; single: boolean }>;
}

function sanePosition(gate: GeoPoint | undefined, lat: number | null, lon: number | null): { lat: number; lon: number } | null {
  if (lat === null || lon === null || !gate) return null;
  return haversineM(gate, { lat, lon }) <= MAX_DISTANCE_FROM_GATE_M ? { lat, lon } : null;
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2]! : (s[s.length / 2 - 1]! + s[s.length / 2]!) / 2;
};

/**
 * Where each park is: the curated gate when known, else the median position of its
 * entities (robust to the odd misplaced one).
 */
export function parkGates(def: DestinationDef, entities: ReadonlyArray<{ park: ParkId; entity: ApiEntity }>): Map<ParkId, GeoPoint> {
  const gates = new Map<ParkId, GeoPoint>();
  for (const k of def.parks) gates.set(k.id, k.entrance);
  const byPark = new Map<ParkId, { lat: number[]; lon: number[] }>();
  for (const { park, entity } of entities) {
    if (gates.has(park) || entity.lat === null || entity.lon === null) continue;
    let b = byPark.get(park);
    if (!b) byPark.set(park, (b = { lat: [], lon: [] }));
    b.lat.push(entity.lat);
    b.lon.push(entity.lon);
  }
  for (const [park, b] of byPark) gates.set(park, { lat: median(b.lat), lon: median(b.lon) });
  return gates;
}

/** Merges API entities into the seed referential (seed enriches, API positions win). */
export function mergeCatalog(
  seed: ReadonlyMap<string, Place>,
  entities: ReadonlyArray<{ park: ParkId; entity: ApiEntity }>,
  gates: ReadonlyMap<ParkId, GeoPoint>,
  landOf: (park: ParkId) => string = () => 'Autres',
): MergeResult {
  const catalog = new Map(seed);
  const idMap = new Map<string, { id: string; single: boolean }>();
  const seedByPark = [...seed.values()].map((p) => ({ p, key: normalizeName(p.name) }));

  for (const { park, entity } of entities) {
    if (entity.type === 'RESTAURANT') continue;
    let key = normalizeName(entity.name);
    const single = SINGLE_RIDER_SUFFIX.test(key);
    if (single) key = key.replace(SINGLE_RIDER_SUFFIX, '');
    const kind = entity.type === 'SHOW' ? 'show' : 'ride';
    const match = seedByPark.find((s) => s.p.park === park && s.p.kind === kind && namesMatch(s.key, key));
    const pos = sanePosition(gates.get(park), entity.lat, entity.lon);

    if (match) {
      idMap.set(entity.id, { id: match.p.id, single });
      if (pos && !single) catalog.set(match.p.id, { ...match.p, ...pos });
      continue;
    }
    if (single) continue; // twin of an unknown ride: ignored
    const at = pos ?? gates.get(park);
    if (!at) continue;
    const id = `api-${entity.id}`;
    const place: Place =
      kind === 'ride'
        ? ({ kind, id, name: entity.name, park, land: landOf(park), lat: at.lat, lon: at.lon, durationMin: 5, minHeightCm: 0, singleRider: false, premierAccess: false, intensity: 1 } satisfies Attraction)
        : ({ kind, id, name: entity.name, park, land: landOf(park), lat: at.lat, lon: at.lon, durationMin: 20, arriveBeforeMin: { low: 10, mid: 20, high: 30 } } satisfies Show);
    catalog.set(id, place);
    idMap.set(entity.id, { id, single: false });
  }
  return { catalog, idMap };
}

/** Disneyland Paris usual hours (demo day). */
export const DEFAULT_HOURS = {
  dlp: [9 * 60 + 30, 22 * 60],
  daw: [9 * 60 + 30, 21 * 60],
} as const satisfies Readonly<Record<ParkId, readonly [number, number]>>;

/** Usual hours of a park when the day's schedule is missing. */
export function usualHours(def: DestinationDef, park: ParkId): readonly [number, number] {
  return def.parks.find((k) => k.id === park)?.hours ?? def.hours;
}

export function buildSnapshot(
  merge: MergeResult,
  live: readonly ApiLive[],
  hours: Partial<Record<ParkId, ParkHours>>,
  now: number,
  parks: readonly ParkInfo[],
  def: DestinationDef,
): LiveSnapshot {
  const attractions: Record<string, LiveAttraction> = {};
  const singles = new Map<string, number | null>();
  const showtimes: Record<string, number[]> = {};
  const today = parkDateKey(now);

  for (const e of live) {
    const target = merge.idMap.get(e.id);
    if (!target) continue;
    const place = merge.catalog.get(target.id);
    if (!place) continue;
    if (target.single) {
      singles.set(target.id, e.status === 'OPERATING' ? e.standby : null);
      continue;
    }
    if (place.kind === 'show') {
      const times = e.showtimes.filter((t) => parkDateKey(t) === today);
      showtimes[target.id] = [...new Set(times)].sort((a, b) => a - b);
      continue;
    }
    attractions[target.id] = { status: e.status, standby: e.standby, singleRider: e.singleRider, pa: e.pa };
    // Queue options published by the API win over the seed flags.
    const hasSingle = e.singleRider !== null;
    const hasPa = e.pa !== null;
    if (hasSingle !== place.singleRider || hasPa !== place.premierAccess) {
      merge.catalog.set(place.id, { ...place, singleRider: place.singleRider || hasSingle, premierAccess: place.premierAccess || hasPa });
    }
  }
  for (const [id, wait] of singles) {
    const a = attractions[id];
    const place = merge.catalog.get(id);
    if (a && a.singleRider === null) attractions[id] = { ...a, singleRider: wait };
    if (place?.kind === 'ride' && !place.singleRider) merge.catalog.set(id, { ...place, singleRider: true });
  }

  const fullHours: Record<ParkId, ParkHours> = {};
  for (const { id } of parks) {
    const [o, c] = usualHours(def, id);
    fullHours[id] = hours[id] ?? { open: parkWallTime(now, o), close: parkWallTime(now, c), emh: null };
  }
  return { source: 'live', fetchedAt: now, parks, attractions, showtimes, hours: fullHours };
}

export interface LiveBundle {
  readonly catalog: Map<string, Place>;
  readonly snapshot: LiveSnapshot;
  /** Official restaurants with a usable position. */
  readonly restaurants: ReadonlyArray<{ readonly park: ParkId; readonly id: string; readonly name: string; readonly lat: number; readonly lon: number }>;
  /** Every park closed today according to its published schedule, with the next opening if known. */
  readonly closure: { readonly next: TimeWindow | null } | null;
  /** No park publishes its opening days: usual hours are assumed. */
  readonly hoursUnknown: boolean;
  /** Published opening days from today on, oldest first (hours of each park open that day). */
  readonly openings: readonly Opening[];
}

export interface Opening {
  /** Park date (YYYY-MM-DD, Paris time). */
  readonly dateKey: string;
  readonly hours: Readonly<Partial<Record<ParkId, ParkHours>>>;
}

/**
 * Answers that change at most once a day (destinations, a park's attractions, its schedule),
 * kept in memory for the park day: only the live waits are downloaded every few minutes.
 */
export class StructureCache {
  private readonly entries = new Map<string, { readonly day: string; readonly json: unknown }>();

  constructor(private readonly today: () => string) {}

  async json(path: string, load: () => Promise<unknown>): Promise<unknown> {
    const day = this.today();
    const hit = this.entries.get(path);
    if (hit && hit.day === day) return hit.json;
    const json = await load();
    this.entries.set(path, { day, json });
    return json;
  }

  get size(): number {
    return this.entries.size;
  }
}

/** Full live load: destination discovery, then entities, live data and schedule per park. */
export async function loadLive(fetchFn: FetchFn, def: DestinationDef, seed: ReadonlyMap<string, Place>, now: number, cache?: StructureCache): Promise<LiveBundle> {
  const daily = (path: string) => (cache ? cache.json(path, () => getJson(fetchFn, path)) : getJson(fetchFn, path));
  const parks = parseDestinations(await daily('/destinations'), def);
  const perPark = await Promise.all(
    parks.map(async ({ id, park }) => {
      const enc = encodeURIComponent(id);
      const [children, live, schedule] = await Promise.all([
        daily(`/entity/${enc}/children`),
        getJson(fetchFn, `/entity/${enc}/live`),
        daily(`/entity/${enc}/schedule`).catch(() => null),
      ]);
      const hours = parseSchedule(schedule, now);
      const outlook = scheduleOutlook(schedule, now);
      return { park, children: parseChildren(children), live: parseLive(live), hours, outlook, closed: !hours && outlook.known, openings: parseOpenings(schedule, now) };
    }),
  );
  const excluded = (e: ApiEntity) => e.lat !== null && e.lon !== null && def.excludeAreas.some((a) => haversineM(a, { lat: e.lat!, lon: e.lon! }) <= a.radiusM);
  const entities = perPark.flatMap((p) => p.children.filter((e) => !excluded(e)).map((entity) => ({ park: p.park, entity })));
  const gates = parkGates(def, entities);
  // Feeds without any position (Nigloland): the curated park centre stands in for the entrance.
  for (const p of parks) if (!gates.has(p.park) && def.center) gates.set(p.park, def.center);
  const names = new Map(parks.map((p) => [p.park, p.name]));
  const merge = mergeCatalog(seed, entities, gates, (park) => names.get(park) ?? def.name);
  const parkInfos: ParkInfo[] = parks.flatMap((p, i) => {
    const entrance = gates.get(p.park);
    const known = def.parks.find((k) => k.id === p.park);
    return entrance ? [{ id: p.park, name: known?.name ?? p.name, short: known?.short ?? p.name, entrance, color: i }] : [];
  });
  const hours: Partial<Record<ParkId, ParkHours>> = {};
  const midnight = parkWallTime(now, 0);
  for (const p of perPark) {
    if (p.hours) hours[p.park] = p.hours;
    // Closed today: an empty window, so nothing is planned and stale statuses are ignored.
    else if (p.closed) hours[p.park] = { open: midnight, close: midnight, emh: null };
  }
  const built = buildSnapshot(merge, perPark.flatMap((p) => p.live), hours, now, parkInfos, def);
  if (Object.keys(built.attractions).length === 0) throw new LiveDataError('Aucune donnée d’attente reçue');
  const closedParks = new Set(perPark.filter((p) => p.closed).map((p) => p.park));
  const snapshot: LiveSnapshot =
    closedParks.size === 0
      ? built
      : {
          ...built,
          attractions: Object.fromEntries(
            Object.entries(built.attractions).map(([id, a]) => [id, closedParks.has(merge.catalog.get(id)?.park ?? '') ? { ...a, status: 'CLOSED' as const, standby: null, singleRider: null } : a]),
          ),
          showtimes: Object.fromEntries(Object.entries(built.showtimes).filter(([id]) => !closedParks.has(merge.catalog.get(id)?.park ?? ''))),
        };
  const restaurants: Array<LiveBundle['restaurants'][number]> = [];
  for (const p of perPark) {
    for (const e of p.children) {
      const pos = e.type === 'RESTAURANT' ? sanePosition(gates.get(p.park), e.lat, e.lon) : null;
      if (pos) restaurants.push({ park: p.park, id: e.id, name: e.name, ...pos });
    }
  }
  const counted = perPark.filter((p) => parkInfos.some((i) => i.id === p.park));
  const allClosed = counted.length > 0 && counted.every((p) => p.closed);
  const nexts = counted.map((p) => p.outlook.next).filter((w): w is TimeWindow => w !== null);
  const next = nexts.length > 0 ? nexts.reduce((a, b) => (b.open < a.open ? b : a)) : null;
  return {
    catalog: merge.catalog,
    snapshot,
    restaurants,
    closure: allClosed ? { next } : null,
    hoursUnknown: counted.length > 0 && counted.every((p) => !p.hours && !p.outlook.known),
    openings: mergeOpenings(counted.map((p) => [p.park, p.openings] as const)),
  };
}

/** One list of opening days for the destination: a day counts when at least one park opens. */
function mergeOpenings(perPark: ReadonlyArray<readonly [ParkId, ReadonlyMap<string, ParkHours>]>): Opening[] {
  const days = new Map<string, Partial<Record<ParkId, ParkHours>>>();
  for (const [park, map] of perPark) {
    for (const [key, h] of map) {
      const day = days.get(key) ?? {};
      day[park] = h;
      days.set(key, day);
    }
  }
  return [...days.entries()]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .slice(0, 60)
    .map(([dateKey, hours]) => ({ dateKey, hours }));
}

// ---- ride facts from entity documents ---------------------------------------

/** Heights published in an entity document (cm); 0 = stated as « none », null = absent or not credible. */
export interface EntityFacts {
  readonly minimum: number | null;
  readonly alone: number | null;
  readonly maximum: number | null;
  readonly transport: boolean;
}

/** A height field: 0 stays 0 (stated as none), a credible person height is kept, anything else is dropped. */
function heightField(v: unknown): number | null {
  if (v === 0) return 0;
  return typeof v === 'number' && Number.isInteger(v) && v >= HEIGHT_MIN_CM && v <= HEIGHT_MAX_CM ? v : null;
}

export function parseEntityFacts(json: unknown): EntityFacts | null {
  if (!isRecord(json) || json.entityType !== 'ATTRACTION') return null;
  return {
    minimum: heightField(json.minimumHeight),
    alone: heightField(json.minimumHeightUnaccompanied),
    maximum: heightField(json.maximumHeight),
    transport: json.attractionType === 'TRANSPORT',
  };
}

/**
 * What the published figures mean, read cautiously (seen on the real feeds, December 2026):
 * - two different figures (Gardaland): minimum with an adult, and height to ride alone;
 * - the same figure twice (Nigloland, even on toddler rides): only the height to ride alone;
 * - a figure with « alone » stated as 0 (Nigloland thrill rides): a hard minimum;
 * - a single figure (Europa-Park, Parc Astérix, even on carousels): unclear, never a hard limit.
 */
export function factsFromEntity(e: EntityFacts): FactsPart | null {
  const part: { -readonly [K in keyof FactsPart]: FactsPart[K] } = {};
  const min = e.minimum !== null && e.minimum > 0 ? e.minimum : null;
  const alone = e.alone !== null && e.alone > 0 ? e.alone : null;
  if (min !== null && alone !== null) {
    if (alone > min) Object.assign(part, { minHeightCm: min, aloneHeightCm: alone });
    else if (alone === min) part.aloneHeightCm = alone;
    else part.unclearHeightCm = min;
  } else if (min !== null) {
    if (e.alone === 0) part.minHeightCm = min;
    else part.unclearHeightCm = min;
  } else if (alone !== null) {
    part.aloneHeightCm = alone;
  }
  if (e.maximum !== null && e.maximum > 0) part.maxHeightCm = e.maximum;
  if (e.transport) part.type = 'transport';
  return Object.keys(part).length > 0 ? part : null;
}

/** Requests in flight at once: polite to a free service, still done in seconds. */
const FACTS_CONCURRENCY = 3;
export const MAX_FACTS_ENTITIES = 250;

/**
 * Reads the entity document of each ride (one request each), for parks that publish heights.
 * Failures are skipped: a ride without facts stays « to check ». Stops early when `signal` aborts.
 */
export async function fetchEntityFacts(fetchFn: FetchFn, entityIds: readonly string[], signal?: AbortSignal): Promise<Map<string, EntityFacts>> {
  const out = new Map<string, EntityFacts>();
  const queue = entityIds.slice(0, MAX_FACTS_ENTITIES);
  let failures = 0;
  const worker = async () => {
    for (let id = queue.shift(); id !== undefined; id = queue.shift()) {
      if (signal?.aborted || failures >= 10) return;
      const safe = safeId(id);
      if (!safe) continue;
      try {
        const facts = parseEntityFacts(await getJson(fetchFn, `/entity/${encodeURIComponent(safe)}`));
        if (facts) out.set(safe, facts);
      } catch {
        failures++;
      }
    }
  };
  await Promise.all(Array.from({ length: FACTS_CONCURRENCY }, worker));
  return out;
}
