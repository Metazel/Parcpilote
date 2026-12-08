import { afterEach, describe, expect, it } from 'vitest';
import { StructureCache } from '../src/data/themeparks';
import { SHOW_JUST_MARGIN_MIN, computePlan, showMargin } from '../src/domain/planner';
import { DEFAULT_PROFILE, parseProfile } from '../src/state/storage';
import { AppStore } from '../src/state/store';
import { MINUTE, MemoryStorage, at, catalog, input, profile, snapshot } from './helpers';

const parade = catalog.get('dlp-show-parade')!;
const magician = catalog.get('daw-show-mickey-magician')!;

describe('arrival before a show (banc d’essai, recommandation 4)', () => {
  it('uses the park’s advice, or 10 minutes when the group prefers just in time', () => {
    if (parade.kind !== 'show') throw new Error('show expected');
    expect(showMargin(parade, 'high', { showArrival: 'advised' })).toBe(45);
    expect(showMargin(parade, 'high', { showArrival: 'just' })).toBe(SHOW_JUST_MARGIN_MIN);
    expect(showMargin(parade, 'low', { showArrival: 'just' })).toBe(10);
    const start = at(17, 30);
    const base = input({ now: at(16, 30), shows: [{ showId: parade.id, start }], wishList: [['dlp-casey-jr', 'must']], snapshot: snapshot({}, at(16, 30), { [parade.id]: [start] }) });
    const advised = computePlan(base).steps.find((s) => s.targetId === parade.id)!;
    const just = computePlan({ ...base, profile: profile({ showArrival: 'just' }) }).steps.find((s) => s.targetId === parade.id)!;
    expect(just.latestDepartAt!).toBeGreaterThan(advised.latestDepartAt!);
    expect(start - just.latestDepartAt!).toBeLessThanOrEqual((SHOW_JUST_MARGIN_MIN + just.walkMin) * MINUTE);
  });

  it('reads profiles saved before these settings, and refuses odd values', () => {
    const old = { ...DEFAULT_PROFILE } as Record<string, unknown>;
    delete old.leaveAtMin;
    delete old.showArrival;
    expect(parseProfile(old)).toMatchObject({ leaveAtMin: null, showArrival: 'advised' });
    expect(parseProfile({ ...DEFAULT_PROFILE, leaveAtMin: 19 * 60 })?.leaveAtMin).toBe(19 * 60);
    expect(parseProfile({ ...DEFAULT_PROFILE, leaveAtMin: 3 * 60 })).toBeNull();
    expect(parseProfile({ ...DEFAULT_PROFILE, showArrival: 'never' })).toBeNull();
  });
});

describe('overlapping shows (recommandation 5)', () => {
  it('names the show kept, and lets the visitor keep the other one instead', async () => {
    const clock = { t: at(16) };
    const store = new AppStore({ storage: new MemoryStorage(), fetchFn: null, realNow: () => clock.t });
    stores.push(store);
    await store.refresh();
    store.saveProfile({ ...DEFAULT_PROFILE, lunch: { ...DEFAULT_PROFILE.lunch, enabled: false } });
    store.pickShow(magician.id, at(17, 15));
    store.pickShow(parade.id, at(17, 30));
    const alert = store.getState().alerts.find((a) => a.action?.kind === 'keep-show');
    expect(alert?.text).toMatch(/chevauche .*\((17:15|17:30)\), gardé/);
    const dropped = alert!.action!.showId;
    store.runAlertAction(alert!.id);
    const shows = store.getState().persisted.day.shows.map((s) => s.showId);
    expect(shows).toEqual([dropped]);
    expect(store.getState().plan!.steps.some((s) => s.targetId === dropped)).toBe(true);
  });

  it('reports the clash in the plan itself', () => {
    const now = at(16);
    const plan = computePlan(
      input({
        now,
        shows: [
          { showId: magician.id, start: at(17, 15) },
          { showId: parade.id, start: at(17, 30) },
        ],
        snapshot: snapshot({}, now, { [magician.id]: [at(17, 15)], [parade.id]: [at(17, 30)] }),
      }),
    );
    expect(plan.droppedAnchors).toHaveLength(1);
    expect(plan.droppedAnchors[0]).toMatchObject({ reason: 'overlap' });
    expect(plan.droppedAnchors[0]!.with?.id).not.toBe(plan.droppedAnchors[0]!.id);
  });
});

const stores: AppStore[] = [];
afterEach(() => {
  for (const s of stores.splice(0)) s.stop();
});

describe('leaving time (recommandation 3)', () => {
  it('ends the plan at the leaving time', async () => {
    const clock = { t: at(17) };
    const store = new AppStore({ storage: new MemoryStorage(), fetchFn: null, realNow: () => clock.t });
    stores.push(store);
    await store.refresh();
    for (const id of ['dlp-big-thunder', 'dlp-pirates', 'dlp-phantom-manor', 'dlp-buzz', 'dlp-peter-pan', 'dlp-small-world', 'dlp-indiana-jones', 'dlp-star-tours']) store.setWish(id, 'must');
    store.saveProfile({ ...DEFAULT_PROFILE, lunch: { ...DEFAULT_PROFILE.lunch, enabled: false }, leaveAtMin: 18 * 60 });
    const steps = store.getState().plan!.steps;
    expect(steps.length).toBeGreaterThan(0);
    expect(Math.max(...steps.map((s) => s.arriveAt))).toBeLessThanOrEqual(at(18));
    expect(store.leaveAt()).toBe(at(18));
  });
});

describe('frugality (recommandation 1)', () => {
  it('downloads a daily answer once per park day', async () => {
    let day = '2027-07-17';
    let calls = 0;
    const cache = new StructureCache(() => day);
    const load = () => Promise.resolve(++calls);
    expect(await cache.json('/entity/x/children', load)).toBe(1);
    expect(await cache.json('/entity/x/children', load)).toBe(1);
    day = '2027-07-18';
    expect(await cache.json('/entity/x/children', load)).toBe(2);
    await expect(cache.json('/entity/y/schedule', () => Promise.reject(new Error('down')))).rejects.toThrow();
    expect(cache.size).toBe(1);
  });
});

describe('waits not posted yet (recommandation 8)', () => {
  it('estimates the first queues from the typical day rather than a flat 15 min', () => {
    const now = at(8, 30);
    const closed = Object.fromEntries([...catalog.values()].filter((p) => p.kind === 'ride').map((p) => [p.id, { standby: null }]));
    const plan = computePlan(input({ now, wishList: [['dlp-big-thunder', 'must']], snapshot: snapshot(closed, now), typicalPeak: new Map([['dlp-big-thunder', 60]]) }));
    const step = plan.steps.find((s) => s.targetId === 'dlp-big-thunder')!;
    expect(step.waitMin).toBeGreaterThan(15);
  });
});

describe('unusual waits (recommandation 9)', () => {
  it('flags a queue far above the usual one at this time of day', async () => {
    const clock = { t: at(11) };
    const store = new AppStore({ storage: new MemoryStorage(), fetchFn: null, realNow: () => clock.t });
    stores.push(store);
    await store.refresh();
    const snap = store.getState().snapshot!;
    const usual = snap.attractions['dlp-big-thunder']!.standby!;
    expect(store.unusualWait('dlp-big-thunder')).toBeNull();
    (store as unknown as { state: { snapshot: typeof snap } }).state.snapshot = { ...snap, attractions: { ...snap.attractions, 'dlp-big-thunder': { ...snap.attractions['dlp-big-thunder']!, standby: usual + 90 } } };
    expect(store.unusualWait('dlp-big-thunder')).toMatchObject({ now: usual + 90 });
  });
});

describe('benches, shelters and souvenir shops (recommandation 10)', () => {
  it('reads them from OpenStreetMap, and files keep the older shape', async () => {
    const { buildCompactOsm, parseCompactOsm, overpassQuery } = await import('../src/data/osm');
    expect(overpassQuery()).toContain('"shop"~"^(gift|souvenir|toys)$"');
    expect(overpassQuery()).toContain('bench|shelter');
    const json = {
      elements: [
        { type: 'way', id: 1, nodes: [10, 11], geometry: [{ lat: 48.8722, lon: 2.7758 }, { lat: 48.8725, lon: 2.776 }], tags: { highway: 'footway' } },
        { type: 'node', id: 2, lat: 48.8723, lon: 2.7759, tags: { amenity: 'bench' } },
        { type: 'node', id: 3, lat: 48.8724, lon: 2.776, tags: { shop: 'gift', name: 'Boutique du Château' } },
        { type: 'node', id: 4, lat: 48.8724, lon: 2.776, tags: { shop: 'supermarket', name: 'Pas une boutique de souvenirs' } },
      ],
    };
    const c = buildCompactOsm(json, at(9));
    expect(c.pois.map((p) => [p[0], p[1]])).toEqual([
      ['rest', ''],
      ['shop', 'Boutique du Château'],
    ]);
    expect(parseCompactOsm(JSON.parse(JSON.stringify(c)), at(9))?.pois).toHaveLength(2);
  });
});

describe('a show the plan cannot fit (banc d’essai, panorama)', () => {
  it('is not left as a step that leads the group there too late', () => {
    const now = at(16);
    const plan = computePlan(
      input({
        now,
        shows: [
          { showId: magician.id, start: at(17, 15) },
          { showId: parade.id, start: at(17, 30) },
        ],
        snapshot: snapshot({}, now, { [magician.id]: [at(17, 15)], [parade.id]: [at(17, 30)] }),
      }),
    );
    const dropped = plan.droppedAnchors[0]!.id;
    expect(plan.steps.some((s) => s.targetId === dropped)).toBe(false);
    for (const s of plan.steps.filter((x) => x.kind === 'show')) expect(s.arriveAt).toBeLessThanOrEqual(s.startAt);
  });

  it('stays among the picks while it is only the current plan that cannot fit it', async () => {
    const clock = { t: at(16) };
    const store = new AppStore({ storage: new MemoryStorage(), fetchFn: null, realNow: () => clock.t });
    stores.push(store);
    await store.refresh();
    store.saveProfile({ ...DEFAULT_PROFILE, lunch: { ...DEFAULT_PROFILE.lunch, enabled: false } });
    store.pickShow(magician.id, at(17, 15));
    store.pickShow(parade.id, at(17, 30));
    expect(store.getState().persisted.day.shows).toHaveLength(2);
  });
});
