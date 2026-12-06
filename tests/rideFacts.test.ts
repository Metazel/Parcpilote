import { afterEach, describe, expect, it, vi } from 'vitest';
import { seedCatalog } from '../src/data/catalog';
import { FEED_HEIGHTS, destination } from '../src/data/destinations';
import { feedLayer, osmLayer } from '../src/data/factsLayers';
import { forChildren, isGraded } from '../src/data/forecast';
import { buildCompactOsm, osmHeightCm, parseCompactOsm, sightFacts } from '../src/data/osm';
import { refLayer, refNames } from '../src/data/rideRef';
import { type FetchFn, factsFromEntity, fetchEntityFacts, parseEntityFacts } from '../src/data/themeparks';
import { normalizeName } from '../src/data/catalog';
import { NO_LAYERS, enrichCatalog, factsOf, mergeFacts, suitsChildren, type FactsPart } from '../src/domain/rideFacts';
import type { Attraction, Place } from '../src/domain/types';
import type { CompactFact } from '../src/domain/walkGraph';
import { FEED_FACTS_KEY, FEED_FACTS_MAX_AGE_MS, VISITOR_FACTS_KEY, loadFeedFacts, loadVisitorFacts, parseFactsPart, saveFeedFacts, saveVisitorFacts } from '../src/state/rideFactsStore';
import { DEFAULT_PROFILE } from '../src/state/storage';
import { AppStore } from '../src/state/store';
import { buildFeedback, factsSummary, notesLines } from '../src/ui/feedback';
import { MemoryStorage, at } from './helpers';

const ride = (id: string, name: string, lat = 49.13, lon = 2.57, extra: Partial<Attraction> = {}): Attraction => ({
  kind: 'ride',
  id,
  name,
  park: 'ast',
  land: 'Parc',
  lat,
  lon,
  durationMin: 5,
  minHeightCm: 0,
  singleRider: false,
  premierAccess: false,
  intensity: 1,
  ...extra,
});

describe('heights published by the feed', () => {
  it('reads both figures, the same figure twice, a stated « none », and a lone figure cautiously', () => {
    // Gardaland: minimum with an adult, then alone.
    expect(factsFromEntity({ minimum: 110, alone: 130, maximum: null, transport: false })).toEqual({ minHeightCm: 110, aloneHeightCm: 130 });
    // Nigloland toddler ride: the same figure twice is only the height to ride alone.
    expect(factsFromEntity({ minimum: 120, alone: 120, maximum: 0, transport: false })).toEqual({ aloneHeightCm: 120 });
    // Nigloland thrill ride: « alone » stated as 0, the figure is a hard minimum.
    expect(factsFromEntity({ minimum: 140, alone: 0, maximum: 0, transport: false })).toEqual({ minHeightCm: 140 });
    // Europa-Park, Parc Astérix: a lone figure, even on a carousel, is never enforced.
    expect(factsFromEntity({ minimum: 120, alone: null, maximum: null, transport: false })).toEqual({ unclearHeightCm: 120 });
    expect(factsFromEntity({ minimum: null, alone: 105, maximum: null, transport: false })).toEqual({ aloneHeightCm: 105 });
    expect(factsFromEntity({ minimum: 100, alone: 0, maximum: 140, transport: false })).toEqual({ minHeightCm: 100, maxHeightCm: 140 });
    expect(factsFromEntity({ minimum: null, alone: null, maximum: null, transport: true })).toEqual({ type: 'transport' });
    expect(factsFromEntity({ minimum: null, alone: null, maximum: null, transport: false })).toBeNull();
  });

  it('validates each entity document: junk heights dropped, other entities ignored', () => {
    expect(parseEntityFacts({ entityType: 'ATTRACTION', minimumHeight: 1, minimumHeightUnaccompanied: '130', maximumHeight: 999 })).toEqual({ minimum: null, alone: null, maximum: null, transport: false });
    expect(parseEntityFacts({ entityType: 'ATTRACTION', attractionType: 'TRANSPORT', minimumHeight: 120.5 })).toEqual({ minimum: null, alone: null, maximum: null, transport: true });
    expect(parseEntityFacts({ entityType: 'SHOW', minimumHeight: 120 })).toBeNull();
    expect(parseEntityFacts('<html>')).toBeNull();
  });

  it('fetches politely, skips failures and gives up after repeated errors', async () => {
    let inFlight = 0;
    let peak = 0;
    const calls: string[] = [];
    const fetchFn: FetchFn = async (url) => {
      calls.push(url);
      inFlight++;
      peak = Math.max(peak, inFlight);
      await new Promise((r) => setTimeout(r, 1));
      inFlight--;
      const id = url.split('/').pop()!;
      if (id === 'bad') return { ok: false, status: 500, json: async () => null };
      return { ok: true, status: 200, json: async () => ({ entityType: 'ATTRACTION', minimumHeight: 120 }) };
    };
    const out = await fetchEntityFacts(fetchFn, ['a', 'b', 'bad', 'c', '../x', 'd']);
    expect([...out.keys()].sort()).toEqual(['a', 'b', 'c', 'd']);
    expect(peak).toBeLessThanOrEqual(3);
    expect(calls.every((u) => u.startsWith('https://api.themeparks.wiki/v1/entity/'))).toBe(true);
    expect(calls.some((u) => u.includes('..'))).toBe(false);
    const failing: FetchFn = async () => ({ ok: false, status: 429, json: async () => null });
    const spy = vi.fn(failing);
    await fetchEntityFacts(spy, Array.from({ length: 40 }, (_, i) => `r${i}`));
    expect(spy.mock.calls.length).toBeLessThan(15);
  });

  it('is only asked for the parks that publish heights', () => {
    expect([...FEED_HEIGHTS].sort()).toEqual(['asterix', 'europapark', 'gardaland', 'nigloland']);
  });
});

describe('merging the sources', () => {
  it('lets the most trusted source win, heights travelling together', () => {
    const f = mergeFacts([
      ['visitor', { type: 'coaster' }],
      ['ref', { type: 'dark' }],
      ['osm', undefined],
      ['feed', { unclearHeightCm: 120, maxHeightCm: 190 }],
      ['catalog', undefined],
    ]);
    expect(f.type).toBe('coaster');
    expect(f.unclearHeightCm).toBe(120);
    expect(f.minHeightCm).toBeNull();
    expect(f.heightSource).toBe('feed');
    expect(f.toCheck).toBe(true);
    expect(f.byVisitor).toBe(true);
    // The visitor read the sign: their figures replace the feed's, no longer « to check ».
    const g = mergeFacts([
      ['visitor', { minHeightCm: 0, aloneHeightCm: 120 }],
      ['feed', { unclearHeightCm: 120 }],
    ]);
    expect(g).toMatchObject({ minHeightCm: 0, aloneHeightCm: 120, unclearHeightCm: null, heightSource: 'visitor', toCheck: false });
  });

  it('enriches idempotently and returns to the raw values when a layer goes away', () => {
    const raw = new Map<string, Place>([['api-zeus', ride('api-zeus', 'Zeus')]]);
    const visitor = new Map<string, FactsPart>([['api-zeus', { minHeightCm: 140, intensity: 3 }]]);
    const once = enrichCatalog(raw, { ...NO_LAYERS, visitor });
    const twice = enrichCatalog(once, { ...NO_LAYERS, visitor });
    expect(twice.get('api-zeus')).toEqual(once.get('api-zeus'));
    expect(twice.get('api-zeus')).toMatchObject({ minHeightCm: 140, intensity: 3 });
    const back = enrichCatalog(twice, NO_LAYERS);
    expect(back.get('api-zeus')).toMatchObject({ minHeightCm: 0, intensity: 1 });
    expect(factsOf(back.get('api-zeus')!)?.byVisitor).toBe(false);
  });

  it('keeps the curated Disneyland Paris heights and adds the types', () => {
    const dlp = seedCatalog();
    const e = enrichCatalog(dlp, { ...NO_LAYERS, ref: refLayer('dlp', dlp) });
    expect(e.get('dlp-indiana-jones')).toMatchObject({ minHeightCm: 140, intensity: 3 });
    expect(factsOf(e.get('dlp-indiana-jones')!)).toMatchObject({ type: 'coaster', minHeightCm: 140, heightSource: 'catalog', toCheck: false });
    // Every curated ride has a type.
    for (const p of e.values()) if (p.kind === 'ride') expect(factsOf(p)?.type, p.name).not.toBeNull();
  });

  it('feeds never invent a limit on rides without published facts', () => {
    const raw = new Map<string, Place>([['api-a', ride('api-a', 'A')], ['api-b', ride('api-b', 'B')]]);
    const layer = feedLayer(raw, new Map([['a', { minimum: 120, alone: null, maximum: null, transport: false }]]));
    const e = enrichCatalog(raw, { ...NO_LAYERS, feed: layer });
    expect((e.get('api-a') as Attraction).minHeightCm).toBe(0); // unclear: shown, not enforced
    expect(factsOf(e.get('api-a')!)?.unclearHeightCm).toBe(120);
    expect(factsOf(e.get('api-b')!)).toMatchObject({ type: null, minHeightCm: null });
    expect(isGraded(e)).toBe(false);
  });
});

describe('who the ride suits', () => {
  const facts = (p: FactsPart) => mergeFacts([['ref', p]]);
  it('uses the type, the intensity and the known minimum; unknown rides are not offered as « for children »', () => {
    expect(suitsChildren(facts({ type: 'kids' }), 95)).toBe(true);
    expect(suitsChildren(facts({ type: 'coaster' }), 95)).toBe(false);
    expect(suitsChildren(facts({ type: 'film', minHeightCm: 100 }), 95)).toBe(false);
    expect(suitsChildren(facts({ type: 'film' }), 95)).toBeNull();
    expect(suitsChildren(facts({ intensity: 2, minHeightCm: 105 }), 110)).toBe(true);
    const raw = new Map<string, Place>([['x', ride('x', 'X')]]);
    expect(forChildren(enrichCatalog(raw, NO_LAYERS).get('x')!, 100)).toBe(false);
  });
});

describe('ParcPilote referential', () => {
  it('has no name listed twice with two types, and matches feed names exactly', () => {
    for (const dest of ['dlp', 'futuroscope', 'asterix', 'europapark', 'gardaland', 'nigloland'] as const) {
      const types = new Map<string, string>();
      for (const n of refNames(dest)) {
        const type = refLayer(dest, new Map([['x', ride('x', n)]])).get('x')!.type!;
        const key = normalizeName(n);
        expect(types.get(key) ?? type, `${dest} : ${n}`).toBe(type);
        types.set(key, type);
      }
    }
    const raw = new Map<string, Place>([
      ['api-mars', ride('api-mars', 'Destination Mars')],
      ['api-x', ride('api-x', 'Destination Marseille')],
    ]);
    const layer = refLayer('futuroscope', raw);
    expect(layer.get('api-mars')).toEqual({ type: 'coaster' });
    expect(layer.has('api-x')).toBe(false);
  });

  it('writes types only: no height limit comes from the referential', () => {
    const raw = new Map<string, Place>(refNames('asterix').map((n, i) => [`api-${i}`, ride(`api-${i}`, n)]));
    for (const part of refLayer('asterix', raw).values()) expect(Object.keys(part)).toEqual(['type']);
  });
});

describe('OpenStreetMap facts', () => {
  it('maps attraction types and person heights, ignores building heights', () => {
    expect(sightFacts({ name: 'Grand huit', attraction: 'roller_coaster', minimum_height_requirement: '1.2' })).toEqual(['coaster', 120, 0]);
    expect(sightFacts({ name: 'Ciné', amenity: 'cinema', min_age: '6' })).toEqual(['film', 0, 6]);
    expect(sightFacts({ name: 'Pavillon', tourism: 'attraction', min_height: '3' })).toBeNull();
    expect(sightFacts({ name: 'Manège', attraction: 'amusement_ride' })).toBeNull();
    expect(osmHeightCm('120 cm')).toBe(120);
    expect(osmHeightCm('1,05 m')).toBe(105);
    expect(osmHeightCm('12')).toBeNull();
    expect(osmHeightCm('1.2; 1.4')).toBeNull();
  });

  it('keeps the facts apart from the sights, so older app versions still read the file', () => {
    const json = {
      elements: [
        { type: 'node', id: 1, lat: 46.668, lon: 0.367, tags: { name: 'Objectif Mars', attraction: 'roller_coaster', minimum_height_requirement: '120 cm' } },
        { type: 'node', id: 2, lat: 46.669, lon: 0.368, tags: { name: 'Théâtre', amenity: 'theatre' } },
      ],
    };
    const data = buildCompactOsm(json, at(10), [46.66, 0.36, 46.675, 0.375]);
    expect(data.sights.every((s) => s.length === 4)).toBe(true);
    expect(data.facts).toEqual([['Objectif Mars', 46.668, 0.367, 'coaster', 120, 0]]);
    const back = parseCompactOsm(JSON.parse(JSON.stringify(data)), at(10));
    expect(back?.facts).toEqual(data.facts);
    // Tampered facts are dropped one by one.
    const bad = { ...JSON.parse(JSON.stringify(data)), facts: [['x', 46.668, 0.367, 'rocket', 0, 0], ['y', 46.668, 0.367, 'coaster', 500, 0], ['z', 10, 10, 'coaster', 0, 0]] };
    expect(parseCompactOsm(bad, at(10))?.facts).toBeUndefined();
  });

  it('matches a ride by name, or by spot when the feed names it in English, never for rides piled on the entrance', () => {
    const facts: CompactFact[] = [['Objectif Mars', 46.66801, 0.36701, 'coaster', 0, 0]];
    const raw = new Map<string, Place>([
      ['api-a', ride('api-a', 'Destination Mars', 46.668, 0.367)],
      ['api-b', ride('api-b', 'Elsewhere', 46.6, 0.3)],
    ]);
    expect(osmLayer(raw, facts).get('api-a')).toEqual({ type: 'coaster' });
    expect(osmLayer(raw, facts).has('api-b')).toBe(false);
    const piled = new Map<string, Place>([
      ['api-a', ride('api-a', 'Un', 46.66801, 0.36701)],
      ['api-b', ride('api-b', 'Deux', 46.66801, 0.36701)],
    ]);
    expect(osmLayer(piled, facts).size).toBe(0);
  });
});

describe('notes kept on the phone', () => {
  it('validates the visitor notes and rejects hostile values', () => {
    expect(parseFactsPart({ type: 'coaster', intensity: 3, minHeightCm: 120, aloneHeightCm: 140, minAge: 8 })).toEqual({ type: 'coaster', intensity: 3, minHeightCm: 120, aloneHeightCm: 140, minAge: 8 });
    expect(parseFactsPart({ type: '<script>', minHeightCm: '120', minAge: 99, intensity: 4 })).toBeNull();
    expect(parseFactsPart({ minHeightCm: 130, aloneHeightCm: 110 })).toEqual({ minHeightCm: 130 });
    expect(parseFactsPart({ minHeightCm: 0 })).toEqual({ minHeightCm: 0 });
    const storage = new MemoryStorage();
    storage.setItem(VISITOR_FACTS_KEY, JSON.stringify({ asterix: { 'api-zeus': { type: 'coaster' }, '../x': { type: 'coaster' } }, hack: { a: { type: 'coaster' } } }));
    expect(loadVisitorFacts(storage)).toEqual({ asterix: { 'api-zeus': { type: 'coaster' } } });
    saveVisitorFacts(storage, 'asterix', 'api-zeus', null);
    expect(loadVisitorFacts(storage)).toEqual({});
    storage.setItem(VISITOR_FACTS_KEY, 'x'.repeat(300_000));
    expect(loadVisitorFacts(storage)).toEqual({});
  });

  it('caches the feed heights for 30 days, validated', () => {
    const storage = new MemoryStorage();
    saveFeedFacts(storage, 'asterix', new Map([['zeus', { minimum: 120, alone: null, maximum: null, transport: false }]]), at(10));
    expect(loadFeedFacts(storage, 'asterix', at(11))?.get('zeus')).toEqual({ minimum: 120, alone: null, maximum: null, transport: false });
    expect(loadFeedFacts(storage, 'asterix', at(10) + FEED_FACTS_MAX_AGE_MS + 1)).toBeNull();
    expect(loadFeedFacts(storage, 'europapark', at(11))).toBeNull();
    storage.setItem(FEED_FACTS_KEY, JSON.stringify({ asterix: { at: at(10), items: { zeus: [5000, null, null, 0], ok: [120, 140, null, 1] } } }));
    expect([...(loadFeedFacts(storage, 'asterix', at(11))?.keys() ?? [])]).toEqual(['ok']);
  });

  it('joins the notes to a tester message, in words', () => {
    expect(factsSummary({ type: 'film', minHeightCm: 0, aloneHeightCm: 120, minAge: 6 })).toBe('Film ou simulateur, pas de taille minimale, seul dès 120 cm, dès 6 ans');
    const lines = notesLines([{ name: `Objectif Mars${String.fromCharCode(0x202e)}`, part: { minHeightCm: 120 } }]);
    expect(lines).toEqual(['Objectif Mars : 120 cm minimum']);
    expect(buildFeedback('idea', 'ok', null, lines)).toContain('— Attractions précisées sur place —\nObjectif Mars : 120 cm minimum');
  });
});

/** Parc Astérix with two rides whose documents publish heights. */
const routes: Record<string, unknown> = {
  '/destinations': { destinations: [{ name: 'Parc Astérix', slug: 'parcasterix', parks: [{ id: 'ast', name: 'Parc Asterix' }] }] },
  '/entity/ast/children': {
    children: [
      { id: 'zeus', name: 'Thunder 2 Zeus', entityType: 'ATTRACTION', location: { latitude: 49.137, longitude: 2.57 } },
      { id: 'mini', name: 'Mini ride', entityType: 'ATTRACTION', location: { latitude: 49.135, longitude: 2.574 } },
    ],
  },
  '/entity/ast/live': {
    liveData: [
      { id: 'zeus', name: 'Thunder 2 Zeus', entityType: 'ATTRACTION', status: 'OPERATING', queue: { STANDBY: { waitTime: 20 } } },
      { id: 'mini', name: 'Mini ride', entityType: 'ATTRACTION', status: 'OPERATING', queue: { STANDBY: { waitTime: 5 } } },
    ],
  },
  '/entity/ast/schedule': { schedule: [] },
  '/entity/zeus': { entityType: 'ATTRACTION', minimumHeight: 120, minimumHeightUnaccompanied: 0 },
  '/entity/mini': { entityType: 'ATTRACTION', minimumHeight: 120 },
};

describe('AppStore with ride facts', () => {
  let stores: AppStore[] = [];
  afterEach(() => {
    for (const s of stores) s.stop();
    stores = [];
  });

  const counting = () => {
    const paths: string[] = [];
    const fetchFn: FetchFn = async (url) => {
      const path = url.replace('https://api.themeparks.wiki/v1', '');
      paths.push(path);
      const body = routes[path];
      return { ok: body !== undefined, status: body === undefined ? 404 : 200, json: async () => body };
    };
    return { fetchFn, paths };
  };

  it('reads the heights once, keeps them a month, and the plan respects the hard minimum only', async () => {
    const storage = new MemoryStorage();
    const { fetchFn, paths } = counting();
    const store = new AppStore({ storage, fetchFn, realNow: () => at(10) });
    stores.push(store);
    store.saveProfile({ ...DEFAULT_PROFILE, smallestHeightCm: 110, lunch: { ...DEFAULT_PROFILE.lunch, enabled: false } });
    await store.setDestination('asterix');
    await vi.waitFor(() => expect(factsOf(store.getState().catalog.get('api-zeus')!)?.minHeightCm).toBe(120));
    const s = store.getState();
    expect(factsOf(s.catalog.get('api-zeus')!)).toMatchObject({ type: 'coaster', minHeightCm: 120, toCheck: true });
    expect(factsOf(s.catalog.get('api-mini')!)).toMatchObject({ unclearHeightCm: 120, minHeightCm: null });
    store.setWish('api-zeus', 'must');
    store.setWish('api-mini', 'must');
    expect(store.getState().plan?.steps.map((x) => x.targetId)).toEqual(['api-mini']);
    expect(paths.filter((p) => /^\/entity\/(zeus|mini)$/.test(p))).toHaveLength(2);

    // Another day: the phone's copy, no request per ride.
    const second = counting();
    const again = new AppStore({ storage, fetchFn: second.fetchFn, realNow: () => at(11) });
    stores.push(again);
    await again.refresh();
    await vi.waitFor(() => expect(factsOf(again.getState().catalog.get('api-zeus')!)?.minHeightCm).toBe(120));
    expect(second.paths.filter((p) => /^\/entity\/(zeus|mini)$/.test(p))).toHaveLength(0);
  });

  it('the family corrects a ride from the sign; the plan follows; erasing everything removes the notes', async () => {
    const storage = new MemoryStorage();
    const store = new AppStore({ storage, fetchFn: null, realNow: () => at(10) });
    stores.push(store);
    await store.refresh();
    store.saveProfile({ ...DEFAULT_PROFILE, smallestHeightCm: 110, lunch: { ...DEFAULT_PROFILE.lunch, enabled: false } });
    store.setWish('dlp-peter-pan', 'must');
    expect(store.getState().plan?.steps.some((x) => x.targetId === 'dlp-peter-pan')).toBe(true);
    expect(store.setRideFacts('dlp-peter-pan', { minHeightCm: 120 })).toBe(true);
    expect(store.getState().plan?.steps.some((x) => x.targetId === 'dlp-peter-pan')).toBe(false);
    expect(store.visitorNotes()).toEqual([{ name: "Peter Pan's Flight", part: { minHeightCm: 120 } }]);
    expect(store.setRideFacts('dlp-show-parade', { type: 'coaster' })).toBe(false);
    store.setRideFacts('dlp-peter-pan', null);
    expect(store.getState().plan?.steps.some((x) => x.targetId === 'dlp-peter-pan')).toBe(true);
    store.setRideFacts('dlp-peter-pan', { type: 'dark' });
    saveFeedFacts(storage, 'asterix', new Map(), at(10));
    store.forgetAll();
    expect(storage.getItem(VISITOR_FACTS_KEY)).toBeNull();
    expect(storage.getItem(FEED_FACTS_KEY)).toBeNull();
    expect(destination('asterix').live).not.toBeNull();
  });
});
