import { afterEach, describe, expect, it } from 'vitest';
import { READ_EVERY_MS, READ_FROM_UTC_H, nextReadingAt, publishWaits, recordWaits } from '../src/data/waitHistory';
import { WAIT_MODEL_PREFIX, fetchWaitModel } from '../src/data/attente';
import type { FetchFn } from '../src/data/themeparks';
import { AppStore } from '../src/state/store';
import { NOTE_MAX, STORAGE_KEY, cleanNote } from '../src/state/storage';
import { MINUTE, parkWallTime } from '../src/domain/time';
import {
  MIN_WEIGHT,
  MODEL_ATTRIBUTION,
  SLOTS,
  type ModelState,
  type RideCurve,
  type WaitModel,
  curvesFor,
  dayMean,
  dayTypeOf,
  dayTypeOfKey,
  dips,
  emptyState,
  learn,
  parseWaitModel,
  publish,
  slotOf,
  stateFromModel,
  usualWait,
} from '../src/domain/waitModel';
import type { LiveAttraction } from '../src/domain/types';
import { evaluateOrder } from '../src/domain/planner';
import { MemoryStorage, at, input, snapshot } from './helpers';
import { SyntheticDlp } from '../sim/feed';

const DAY = 24 * 60 * MINUTE;
// Monday 2 November 2026, Saturday 7, Sunday 8.
const MON = Date.UTC(2026, 10, 2, 12);
const SAT = Date.UTC(2026, 10, 7, 12);
const SUN = Date.UTC(2026, 10, 8, 12);
const live = (standby: number | null, status: LiveAttraction['status'] = 'OPERATING'): LiveAttraction => ({ status, standby, singleRider: null, pa: null });

/** Readings every 15 minutes from 09:00 to 22:00 for `days` days, wait given by `curve(minute)`. */
function feedDays(start: number, days: number, curve: (min: number, day: number) => number | null, step = 7, state: ModelState = emptyState('dlp', start)): ModelState {
  let s = state;
  for (let d = 0; d < days; d++) {
    const day = start + d * step * DAY;
    for (let min = 9 * 60; min < 22 * 60; min += 15) {
      const w = curve(min, d);
      s = learn(s, { attractions: { ride: w === null ? live(null, 'DOWN') : live(w) } }, parkWallTime(day, min));
    }
  }
  return s;
}

/** Long queue all day except a lull from 13:00 to 14:00. */
const withLull = (min: number) => (min >= 13 * 60 && min < 14 * 60 ? 25 : 70);

describe('relevé des attentes: day types and slots', () => {
  it('sorts days into weekday, Saturday and Sunday (Paris time)', () => {
    expect(dayTypeOf(MON)).toBe('wd');
    expect(dayTypeOf(SAT)).toBe('sat');
    expect(dayTypeOf(SUN)).toBe('sun');
    expect(dayTypeOfKey('2026-11-07')).toBe('sat');
    // Saturday 23:30 UTC is already Sunday in Paris.
    expect(dayTypeOf(Date.UTC(2026, 10, 7, 23, 30))).toBe('sun');
  });

  it('cuts the day in half-hours from 08:00 to midnight', () => {
    expect(slotOf(7 * 60 + 59)).toBeNull();
    expect(slotOf(8 * 60)).toBe(0);
    expect(slotOf(13 * 60 + 29)).toBe(10);
    expect(slotOf(23 * 60 + 59)).toBe(SLOTS - 1);
  });
});

describe('relevé des attentes: learning and publishing', () => {
  it('learns the usual curve of a day type, and finds the lull that comes back', () => {
    const model = publish(feedDays(SAT, 4, withLull));
    const curve = model.rides.ride?.sat;
    expect(curve).toBeDefined();
    expect(model.rides.ride?.wd).toBeUndefined();
    expect(usualWait(curve, 10 * 60)).toBe(70);
    expect(usualWait(curve, 13 * 60 + 15)).toBe(25);
    expect(dayMean(curve)).toBe(65);
    const lulls = dips(curve);
    expect(lulls).toHaveLength(1);
    expect(lulls[0]).toMatchObject({ from: 13 * 60, to: 14 * 60, wait: 25 });
    expect(model.attribution).toBe(MODEL_ATTRIBUTION);
  });

  it('does not keep a lull seen only once (its spread is too wide)', () => {
    const model = publish(feedDays(SAT, 4, (min, d) => (d === 0 ? withLull(min) : 70)));
    expect(dips(model.rides.ride?.sat)).toEqual([]);
  });

  it('publishes nothing below the minimum of readings, only rounded values', () => {
    let s = emptyState('dlp', SAT);
    for (let i = 0; i < MIN_WEIGHT - 1; i++) s = learn(s, { attractions: { ride: live(42) } }, parkWallTime(SAT, 10 * 60 + i));
    expect(publish(s).rides).toEqual({});
    const model = publish(feedDays(SAT, 3, () => 42));
    for (const v of model.rides.ride!.sat!.w) if (v !== null) expect(v % 5).toBe(0);
    // No reading is ever served, only the half-hour means.
    expect(JSON.stringify(model)).not.toContain('42');
  });

  it('counts breakdowns, ignores closed rides, impossible waits and the night', () => {
    let s = feedDays(SAT, 3, (min) => (min >= 15 * 60 && min < 16 * 60 ? null : 30));
    expect(publish(s).rides.ride?.sat?.down).toBe(8);
    s = learn(s, { attractions: { ride: live(30, 'CLOSED'), other: live(999), night: live(10) } }, parkWallTime(SAT + 7 * DAY, 3 * 60));
    expect(Object.keys(s.rides)).toEqual(['ride']);
  });

  it('forgets: four weeks later, the old readings weigh half', () => {
    const s = feedDays(SAT, 1, () => 60);
    const later = learn(s, { attractions: {} }, s.updatedAt + 28 * DAY);
    const w = (st: ModelState) => st.rides.ride!.slots.sat.reduce((t, c) => t + (c ? c[2] : 0), 0);
    expect(w(later) / w(s)).toBeCloseTo(0.5, 5);
    // New Saturdays take over from an old pattern.
    const changed = publish(feedDays(SAT + 7 * DAY, 8, () => 20, 7, feedDays(SAT, 2, () => 80)));
    expect(dayMean(changed.rides.ride?.sat)).toBeLessThanOrEqual(25);
  });

  it('rebuilds a learning state from the published model (cache lost)', () => {
    const model = publish(feedDays(SAT, 4, withLull));
    const again = publish(stateFromModel(model));
    expect(again.rides.ride?.sat?.w).toEqual(model.rides.ride?.sat?.w);
  });
});

describe('relevé des attentes: the model served by the site', () => {
  const model = publish(feedDays(SAT, 4, withLull));
  const json = () => JSON.parse(JSON.stringify(model)) as Record<string, unknown>;

  it('is read back exactly', () => {
    expect(parseWaitModel(json(), 'dlp', model.updatedAt + 30 * DAY)).toEqual(model);
  });

  it('refuses anything unexpected', () => {
    const now = model.updatedAt + DAY;
    const ride = (patch: Partial<RideCurve>) => ({ ...json(), rides: { ride: { sat: { ...model.rides.ride!.sat!, ...patch } } } });
    expect(parseWaitModel(json(), 'parcasterix', now)).toBeNull();
    expect(parseWaitModel({ ...json(), v: 2 }, 'dlp', now)).toBeNull();
    expect(parseWaitModel(json(), 'dlp', model.updatedAt + 190 * DAY)).toBeNull();
    expect(parseWaitModel({ ...json(), updatedAt: now + 3 * DAY }, 'dlp', now)).toBeNull();
    expect(parseWaitModel({ ...json(), rides: { '<img>': {} } }, 'dlp', now)).toBeNull();
    expect(parseWaitModel({ ...json(), rides: { ride: { fri: model.rides.ride!.sat } } }, 'dlp', now)).toBeNull();
    expect(parseWaitModel(ride({ w: [...model.rides.ride!.sat!.w.slice(1), 42] }), 'dlp', now)).toBeNull();
    expect(parseWaitModel(ride({ w: model.rides.ride!.sat!.w.slice(1) }), 'dlp', now)).toBeNull();
    expect(parseWaitModel(ride({ down: 140 }), 'dlp', now)).toBeNull();
    const many = Object.fromEntries(Array.from({ length: 401 }, (_, i) => [`r${i}`, {}]));
    expect(parseWaitModel({ ...json(), rides: many }, 'dlp', now)).toBeNull();
  });

  it('gives the planner the curves of the day type asked for', () => {
    expect(curvesFor(model, '2026-11-14').get('ride')).toEqual(model.rides.ride?.sat);
    expect(curvesFor(model, '2026-11-16').size).toBe(0);
    expect(curvesFor(null, SAT).size).toBe(0);
  });

  it('is fetched from the site and validated', async () => {
    const urls: string[] = [];
    const fetchFn = async (url: string) => {
      urls.push(url);
      return { ok: true, status: 200, json: async () => json() };
    };
    expect(await fetchWaitModel(fetchFn, 'dlp', model.updatedAt + DAY)).toEqual(model);
    expect(urls[0]).toMatch(/attente\/dlp\.json$/);
    expect(await fetchWaitModel(async () => ({ ok: false, status: 404, json: async () => null }), 'dlp', SAT)).toBeNull();
    expect(await fetchWaitModel(async () => { throw new Error('réseau'); }, 'dlp', SAT)).toBeNull();
  });
});

describe('relevé des attentes: the planner uses the usual shape of the day', () => {
  const flat = (v: number): RideCurve => ({ w: Array<number>(SLOTS).fill(v), sd: Array<number>(SLOTS).fill(5), n: 200, down: 0 });
  const ride = 'dlp-peter-pan';

  it('takes the usual wait when the ride posts none', () => {
    const base = input({ now: at(10), wishList: [[ride, 'must']], snapshot: snapshot({ [ride]: { standby: null } }, at(10)) });
    const usual = evaluateOrder({ ...base, curves: new Map([[ride, flat(45)]]) }, [ride]);
    expect(usual.steps[0]?.waitMin).toBe(45);
  });

  it('expects a posted wait to follow the ride’s own lull', () => {
    // Posts 60 at 10:00; usually 60 until 11:00, then 15.
    const curve: RideCurve = { ...flat(60), w: Array.from({ length: SLOTS }, (_, i) => (i < 6 ? 60 : 15)) };
    const order = ['dlp-indiana-jones', 'dlp-big-thunder', 'dlp-pirates', ride];
    const base = input({ now: at(10), wishList: order.map((id): [string, 'must'] => [id, 'must']), snapshot: snapshot({ [ride]: { standby: 60 }, 'dlp-indiana-jones': { standby: 5 } }, at(10)) });
    const generic = evaluateOrder(base, order).steps.find((s) => s.targetId === ride);
    const learned = evaluateOrder({ ...base, curves: new Map([[ride, curve]]) }, order).steps.find((s) => s.targetId === ride);
    expect(generic && learned).toBeTruthy();
    expect(learned!.waitMin).toBeLessThan(generic!.waitMin);
  });
});

describe('relevé des attentes: the collector (workflow)', () => {
  it('reads every live park once, keeps the state and the rounded model', async () => {
    const day = Date.UTC(2027, 6, 17, 12);
    const feed = new SyntheticDlp({ day, crowd: 1.2, seed: 'attente' });
    const clock = { t: parkWallTime(day, 11 * 60) };
    const dlpFetch = feed.fetchFn(clock);
    const fetchFn: FetchFn = async (url, init) => {
      return url.includes('themeparks.wiki') && !url.includes('/destinations') && !/p-dl|p-da/.test(url) ? { ok: false, status: 503, json: async () => null } : dlpFetch(url, init);
    };
    const states = new Map<string, string>();
    const published = new Map<string, string>();
    const res = await recordWaits({
      fetchFn,
      now: () => clock.t,
      readState: (d) => states.get(d) ?? null,
      readPublished: () => null,
      writeState: (d, j) => states.set(d, j),
      writePublished: (d, j) => published.set(d, j),
      log: () => undefined,
    });
    expect(res.find((r) => r.dest === 'dlp')).toMatchObject({ status: 'recorded' });
    expect(res.filter((r) => r.dest !== 'dlp').every((r) => r.status === 'failed')).toBe(true);
    const state = JSON.parse(states.get('dlp')!) as ModelState;
    expect(Object.keys(state.rides).length).toBeGreaterThan(10);
    // The state of a failed park is still written (forgetting applies at the next reading).
    expect(states.has('asterix')).toBe(true);
    // One reading: nothing published yet for any ride.
    const m = JSON.parse(published.get('dlp')!) as WaitModel;
    expect(m.rides).toEqual({});
    expect(m.attribution).toBe(MODEL_ATTRIBUTION);
  });

  it('starts again from the published model when the cache is lost', async () => {
    const model = publish(feedDays(SAT, 4, withLull));
    const states = new Map<string, string>();
    await recordWaits({
      fetchFn: async () => ({ ok: false, status: 503, json: async () => null }),
      now: () => model.updatedAt + 30 * DAY,
      readState: () => null,
      readPublished: (d) => (d === 'dlp' ? JSON.stringify(model) : null),
      writeState: (d, j) => states.set(d, j),
      writePublished: null,
      log: () => undefined,
    });
    const state = JSON.parse(states.get('dlp')!) as ModelState;
    expect(state.rides.ride).toBeDefined();
  });
});

describe('relevé des attentes and notes on the phone', () => {
  const stores: AppStore[] = [];
  afterEach(() => {
    for (const s of stores.splice(0)) s.stop();
  });

  it('loads the park’s model from the site once a week, keeps it on the phone, forgets it on request', async () => {
    const model = publish(feedDays(SAT, 4, withLull));
    const now = model.updatedAt + DAY;
    const asked: string[] = [];
    const fetchFn = async (url: string) => {
      asked.push(url);
      return url.endsWith('attente/dlp.json') ? { ok: true, status: 200, json: async () => JSON.parse(JSON.stringify(model)) as unknown } : { ok: false, status: 404, json: async () => null };
    };
    const storage = new MemoryStorage();
    const store = new AppStore({ storage, fetchFn, realNow: () => now });
    stores.push(store);
    await store.loadWaitModel();
    expect(store.getState().waitModel).toEqual(model);
    expect(storage.getItem(`${WAIT_MODEL_PREFIX}dlp`)).toContain('"fetchedAt"');
    // A day later: the phone's copy, no new request.
    const again = new AppStore({ storage, fetchFn, realNow: () => now + DAY });
    stores.push(again);
    const before = asked.length;
    await again.loadWaitModel();
    expect(again.getState().waitModel).toEqual(model);
    expect(asked.length).toBe(before);
    again.forgetAll();
    expect(storage.getItem(`${WAIT_MODEL_PREFIX}dlp`)).toBeNull();
  });

  it('ignores a model that does not validate', async () => {
    const fetchFn = async () => ({ ok: true, status: 200, json: async () => ({ v: 1, dest: 'dlp', updatedAt: SAT, rides: { x: { sat: { w: [1], sd: [], n: 1, down: 0 } } } }) });
    const store = new AppStore({ storage: new MemoryStorage(), fetchFn, realNow: () => SAT + DAY });
    stores.push(store);
    await store.loadWaitModel();
    expect(store.getState().waitModel).toBeNull();
  });

  it('keeps a short clean note per place, removes it when emptied', () => {
    const storage = new MemoryStorage();
    const store = new AppStore({ storage, fetchFn: null, realNow: () => at(10) });
    stores.push(store);
    store.setNote('dlp-peter-pan', '  Faire tôt :\u0007 file\u202e lente  ');
    expect(store.noteOf('dlp-peter-pan')).toBe('Faire tôt : file lente');
    store.setNote('dlp-peter-pan', 'x'.repeat(400));
    expect(store.noteOf('dlp-peter-pan')).toHaveLength(NOTE_MAX);
    store.setNote('inconnu', 'rien');
    expect(store.noteOf('inconnu')).toBeNull();
    // Read back from storage.
    const back = new AppStore({ storage, fetchFn: null, realNow: () => at(10) });
    stores.push(back);
    expect(back.noteOf('dlp-peter-pan')).toHaveLength(NOTE_MAX);
    back.setNote('dlp-peter-pan', '   ');
    expect(back.noteOf('dlp-peter-pan')).toBeNull();
  });

  it('drops invalid notes when reading the storage', () => {
    expect(cleanNote('a\u0000b\u200fc')).toBe('a b c');
    const storage = new MemoryStorage();
    storage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, notes: { dlp: { 'dlp-peter-pan': 'ok', '<x>': 'non', 'dlp-buzz': 42 }, '../x': { a: 'b' } } }));
    const store = new AppStore({ storage, fetchFn: null, realNow: () => at(10) });
    stores.push(store);
    expect(store.getState().persisted.notes).toEqual({ dlp: { 'dlp-peter-pan': 'ok' } });
  });
});

describe('relevé des attentes: long runs (GitHub starts scheduled runs late and skips most)', () => {
  const deadline = (from: number, min: number) => from + min * MINUTE;

  it('reads now inside the window, waits for its opening outside, stops past the end', () => {
    const noon = Date.UTC(2026, 11, 28, 12, 0);
    expect(nextReadingAt(noon, deadline(noon, 330))).toBe(noon);
    const early = Date.UTC(2026, 11, 28, 4, 0);
    expect(nextReadingAt(early, deadline(early, 330))).toBe(Date.UTC(2026, 11, 28, READ_FROM_UTC_H));
    // Started at night: the window opens after the end of the run.
    const night = Date.UTC(2026, 11, 28, 23, 30);
    expect(nextReadingAt(night, deadline(night, 330))).toBeNull();
    const late = Date.UTC(2026, 11, 28, 1, 0);
    expect(nextReadingAt(late, deadline(late, 330))).toBe(Date.UTC(2026, 11, 28, READ_FROM_UTC_H));
    expect(READ_EVERY_MS).toBe(15 * MINUTE);
  });

  it('publishes from the learning state alone, without a reading', () => {
    const state = feedDays(SAT, 4, withLull);
    const written = new Map<string, string>();
    const count = publishWaits({
      now: () => state.updatedAt + DAY,
      readState: (d) => (d === 'dlp' ? JSON.stringify(state) : null),
      readPublished: () => null,
      writePublished: (d, j) => written.set(d, j),
      log: () => undefined,
    });
    expect(count).toBe(1);
    expect(JSON.parse(written.get('dlp')!)).toEqual(publish(state));
  });
});
