import { describe, expect, it } from 'vitest';
import { DESTINATIONS } from '../src/data/destinations';
import { OSM_ATTRIBUTION, OSM_CACHE_KEY, RESORT_BBOX, buildCompactOsm, fetchSiteOsm, parseCompactOsm } from '../src/data/osm';
import { FRESH_MS, PAUSE_MS, RETRY_WAIT_MS, refreshSiteOsm, siteOsmJson, siteOsmTargets, type SiteOsmTarget } from '../src/data/osmSite';
import type { FetchFn } from '../src/data/themeparks';
import { AppStore } from '../src/state/store';
import { overpassGrid } from './fixtures';
import { MemoryStorage, at } from './helpers';

const DAY = 24 * 3_600_000;
const ok = (body: unknown) => ({ ok: true, status: 200, json: async () => body });
const notFound = { ok: false, status: 404, json: async () => null };

describe('copies served by the site: production (monthly workflow)', () => {
  it('asks Overpass for the same areas as the app, one per park', () => {
    const targets = siteOsmTargets();
    expect(targets.map((t) => t.id)).toEqual(DESTINATIONS.map((d) => d.id));
    expect(targets.find((t) => t.id === 'dlp')).toEqual({ id: 'dlp', area: RESORT_BBOX, sights: false });
    // Parks without live feed or positions need the named attractions too.
    expect(targets.find((t) => t.id === 'puydufou')?.sights).toBe(true);
    for (const t of targets) {
      expect(t.id).toMatch(/^[a-z0-9-]{2,32}$/);
      const [s, w, n, e] = t.area;
      expect(n - s).toBeGreaterThan(0);
      expect(n - s).toBeLessThanOrEqual(0.1);
      expect(e - w).toBeLessThanOrEqual(0.1);
    }
  });

  const target: SiteOsmTarget = { id: 'dlp', area: RESORT_BBOX, sights: false };
  function deps(fetchFn: FetchFn, existing: string | null = null) {
    const written = new Map<string, string>();
    const sleeps: number[] = [];
    const logs: string[] = [];
    return {
      written,
      sleeps,
      logs,
      d: {
        fetchFn,
        now: () => at(4),
        read: () => existing,
        write: (id: string, json: string) => void written.set(id, json),
        sleep: async (ms: number) => void sleeps.push(ms),
        log: (l: string) => void logs.push(l),
      },
    };
  }

  it('writes a valid copy with the ODbL attribution', async () => {
    const { d, written, sleeps } = deps(async () => ok(overpassGrid()));
    const [r] = await refreshSiteOsm(d, [target, { ...target, id: 'dlp2' }]);
    expect(r?.status).toBe('updated');
    expect(sleeps).toEqual([PAUSE_MS]); // one pause between two parks, no retry
    const json = JSON.parse(written.get('dlp')!);
    expect(json.attribution).toBe(OSM_ATTRIBUTION);
    expect(parseCompactOsm(json, at(4))?.lat.length).toBeGreaterThan(100);
  });

  it('tries three times when Overpass is saturated, then keeps the current copy', async () => {
    let calls = 0;
    const { d, written, sleeps } = deps(async () => {
      calls++;
      return { ok: false, status: 502, json: async () => null };
    });
    const [r] = await refreshSiteOsm(d, [target]);
    expect(calls).toBe(3);
    expect(sleeps).toEqual([...RETRY_WAIT_MS]);
    expect(r?.status).toBe('failed');
    expect(written.size).toBe(0);
  });

  it('refuses an answer far smaller than the current copy (partial answer)', async () => {
    const current = siteOsmJson(buildCompactOsm(overpassGrid(), at(4) - 30 * DAY, RESORT_BBOX));
    const grid = overpassGrid();
    const small = { elements: grid.elements.slice(0, Math.floor(grid.elements.length / 4)) };
    const { d, written } = deps(async () => ok(small), current);
    const [r] = await refreshSiteOsm(d, [target]);
    expect(r?.status).toBe('kept');
    expect(written.size).toBe(0);
  });

  it('skips a recent copy (several off-peak nights a month): only out-of-date parks are downloaded', async () => {
    const recent = siteOsmJson(buildCompactOsm(overpassGrid(), at(4) - 2 * DAY, RESORT_BBOX));
    let calls = 0;
    const { d, written, sleeps } = deps(async () => {
      calls++;
      return ok(overpassGrid());
    }, recent);
    const results = await refreshSiteOsm(d, [target, { ...target, id: 'dlp2' }]);
    expect(results.map((r) => r.status)).toEqual(['fresh', 'fresh']);
    expect(calls).toBe(0);
    expect(sleeps).toEqual([]); // no pause when nothing is asked
    expect(written.size).toBe(0);
  });

  it('downloads again a copy older than the freshness limit, with one pause between downloads only', async () => {
    const recent = siteOsmJson(buildCompactOsm(overpassGrid(), at(4) - 2 * DAY, RESORT_BBOX));
    const old = siteOsmJson(buildCompactOsm(overpassGrid(), at(4) - FRESH_MS - DAY, RESORT_BBOX));
    const copies: Record<string, string | null> = { a: recent, b: old, c: null };
    const { d, written, sleeps } = deps(async () => ok(overpassGrid()));
    const results = await refreshSiteOsm({ ...d, read: (id) => copies[id] ?? null }, [
      { ...target, id: 'a' },
      { ...target, id: 'b' },
      { ...target, id: 'c' },
    ]);
    expect(results.map((r) => r.status)).toEqual(['fresh', 'updated', 'updated']);
    expect(sleeps).toEqual([PAUSE_MS]);
    expect([...written.keys()]).toEqual(['b', 'c']);
  });

  it('does not publish a hostile answer', async () => {
    const { d, written } = deps(async () => ok({ elements: [{ type: 'node', id: 1, lat: 48.87, lon: 2.77, tags: { amenity: 'toilets', website: 'javascript:alert(1)' } }] }));
    const [r] = await refreshSiteOsm(d, [target]);
    expect(r?.status).toBe('kept'); // too small to be a park
    expect(written.size).toBe(0);
  });

  it('every copy in the repository is valid and carries the ODbL attribution', () => {
    const ids = new Set<string>(DESTINATIONS.map((d) => d.id));
    const files = import.meta.glob<{ default: Record<string, unknown> }>('../static/osm/*.json', { eager: true });
    for (const [f, mod] of Object.entries(files)) {
      expect(ids.has(f.replace(/^.*\/|\.json$/g, '')), f).toBe(true);
      const json = mod.default;
      expect(json.attribution, f).toBe(OSM_ATTRIBUTION);
      expect(parseCompactOsm(json, Number(json.fetchedAt), Number.POSITIVE_INFINITY), f).not.toBeNull();
    }
  });
});

describe('copies served by the site: in the app', () => {
  const site = (fetchedAt: number) => JSON.parse(siteOsmJson(buildCompactOsm(overpassGrid(), fetchedAt, RESORT_BBOX)));

  function make(opts: { siteAt?: number; cacheAt?: number }) {
    const storage = new MemoryStorage();
    if (opts.cacheAt !== undefined) storage.setItem(OSM_CACHE_KEY, JSON.stringify(buildCompactOsm(overpassGrid(), opts.cacheAt, RESORT_BBOX)));
    const calls = { site: 0, overpass: 0 };
    const fetchFn: FetchFn = async (url) => {
      if (url.endsWith('osm/dlp.json')) {
        calls.site++;
        return opts.siteAt === undefined ? notFound : ok(site(opts.siteAt));
      }
      if (url.startsWith('https://overpass-api.de/')) {
        calls.overpass++;
        return ok(overpassGrid());
      }
      throw new TypeError('offline');
    };
    const store = new AppStore({ storage, fetchFn, realNow: () => at(10) });
    return { store, storage, calls };
  }

  it('reads the copy of the site instead of Overpass, and keeps it on the phone', async () => {
    const { store, storage, calls } = make({ siteAt: at(10) - 20 * DAY });
    await store.loadOsm();
    expect(store.getState().osm).toEqual({ status: 'ok', fetchedAt: at(10) - 20 * DAY });
    expect(calls).toEqual({ site: 1, overpass: 0 });
    expect(storage.getItem(OSM_CACHE_KEY)).not.toBeNull();
  });

  it('a recent copy on the phone needs no download at all', async () => {
    const { store, calls } = make({ siteAt: at(10), cacheAt: at(10) - 5 * DAY });
    await store.loadOsm();
    expect(store.getState().osm.status).toBe('ok');
    expect(calls).toEqual({ site: 0, overpass: 0 });
  });

  it('an older copy on the phone is replaced by a newer copy of the site', async () => {
    const { store, calls } = make({ siteAt: at(10) - 2 * DAY, cacheAt: at(10) - 40 * DAY });
    await store.loadOsm();
    expect(store.getState().osm.fetchedAt).toBe(at(10) - 2 * DAY);
    expect(calls).toEqual({ site: 1, overpass: 0 });
  });

  it('without the copy of the site, an older copy on the phone still beats Overpass', async () => {
    const { store, calls } = make({ cacheAt: at(10) - 40 * DAY });
    await store.loadOsm();
    expect(store.getState().osm.fetchedAt).toBe(at(10) - 40 * DAY);
    expect(calls).toEqual({ site: 1, overpass: 0 });
  });

  it('falls back to Overpass when the site has no copy, or one too old', async () => {
    for (const siteAt of [undefined, at(10) - 150 * DAY]) {
      const { store, calls } = make(siteAt === undefined ? {} : { siteAt });
      await store.loadOsm();
      expect(store.getState().osm.status).toBe('ok');
      expect(calls).toEqual({ site: 1, overpass: 1 });
    }
  });

  it('validates the copy of the site like any other source', async () => {
    const tampered = { ...site(at(10)), edges: [0, 999_999, -1] };
    const fetchFn: FetchFn = async () => ok(tampered);
    expect(await fetchSiteOsm(fetchFn, 'dlp', at(10))).toBeNull();
    expect(await fetchSiteOsm(fetchFn, '../secret', at(10))).toBeNull();
    expect(await fetchSiteOsm(async () => ok(site(at(10))), 'dlp', at(10))).not.toBeNull();
  });
});
