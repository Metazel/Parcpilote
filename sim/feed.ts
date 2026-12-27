import { readFileSync } from 'node:fs';
import { seedCatalog } from '../src/data/catalog';
import { PEAK_WAIT, SHOW_TIMES } from '../src/data/demo';
import type { FetchFn } from '../src/data/themeparks';
import { MINUTE, parkDateKey, parkMinutesOfDay, parkWallTime } from '../src/domain/time';
import type { Place } from '../src/domain/types';

/**
 * A synthetic park day, served the way ThemeParks.wiki serves a real one, so that ParcPilote runs
 * its real code path (feed adapter, catalogue merge, planner) on a day we control: crowd level,
 * breakdowns, wait spikes, cancelled shows. The same seed gives the same day.
 */

export type FeedEvent =
  | { readonly kind: 'down'; readonly id: string; readonly from: number; readonly to: number }
  | { readonly kind: 'wait'; readonly id: string; readonly from: number; readonly to: number; readonly min: number }
  | { readonly kind: 'no-show'; readonly id: string; readonly start: number };

/** Deterministic 0..1 from a string (FNV-1a). */
export function unit(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h / 0xffffffff;
}

const round5 = (n: number) => Math.round(n / 5) * 5;

/** Crowd over the day (minutes after midnight): quiet at opening, peak early afternoon, eases in the evening. */
export function crowdCurve(min: number): number {
  const points: Array<[number, number]> = [
    [9 * 60, 0.35],
    [10 * 60 + 30, 0.7],
    [13 * 60, 1],
    [16 * 60, 1],
    [18 * 60, 0.8],
    [20 * 60, 0.55],
    [22 * 60, 0.35],
  ];
  if (min <= points[0]![0]) return points[0]![1];
  for (let i = 1; i < points.length; i++) {
    const [m1, v1] = points[i]!;
    const [m0, v0] = points[i - 1]!;
    if (min <= m1) return v0 + ((v1 - v0) * (min - m0)) / (m1 - m0);
  }
  return points[points.length - 1]![1];
}

export interface DayParams {
  /** Any instant of the simulated day. */
  readonly day: number;
  /** Multiplies the usual peak waits: 1 = ordinary day, 1.5 = busy summer Saturday. */
  readonly crowd: number;
  readonly seed: string;
}

const PARKS = [
  { id: 'p-dlp', name: 'Disneyland Park', park: 'dlp', hours: [9 * 60 + 30, 22 * 60] },
  { id: 'p-daw', name: 'Disney Adventure World', park: 'daw', hours: [9 * 60 + 30, 21 * 60] },
] as const;

export class SyntheticDlp {
  readonly catalog: ReadonlyMap<string, Place> = seedCatalog();
  readonly events: FeedEvent[] = [];
  /** Requests served, by path family, to check frugality. */
  readonly requests = new Map<string, number>();

  constructor(readonly params: DayParams) {}

  hours(park: string): { open: number; close: number } {
    const p = PARKS.find((x) => x.park === park) ?? PARKS[0];
    return { open: parkWallTime(this.params.day, p.hours[0]), close: parkWallTime(this.params.day, p.hours[1]) };
  }

  /** Ride status at `t`: closed outside hours, down during a breakdown event. */
  status(id: string, t: number): 'OPERATING' | 'DOWN' | 'CLOSED' {
    const place = this.catalog.get(id);
    if (!place) return 'CLOSED';
    const h = this.hours(place.park);
    if (t < h.open || t >= h.close) return 'CLOSED';
    return this.events.some((e) => e.kind === 'down' && e.id === id && t >= e.from && t < e.to) ? 'DOWN' : 'OPERATING';
  }

  /** Posted standby at `t` (what the feed shows), null when not operating. */
  posted(id: string, t: number): number | null {
    if (this.status(id, t) !== 'OPERATING') return null;
    const spike = this.events.find((e) => e.kind === 'wait' && e.id === id && t >= e.from && t < e.to);
    if (spike && spike.kind === 'wait') return spike.min;
    const peak = PEAK_WAIT[id] ?? 20;
    const bucket = Math.floor(parkMinutesOfDay(t) / 15);
    const noise = 0.85 + 0.3 * unit(`${this.params.seed}:${id}:${bucket}`);
    return Math.max(5, round5(peak * this.params.crowd * crowdCurve(parkMinutesOfDay(t)) * noise));
  }

  /** What the group really waits: posted wait give or take 20 %, as in real parks. */
  actual(id: string, t: number, queue: 'standby' | 'single' | 'pa' | 'priority'): number {
    const posted = this.posted(id, t) ?? 0;
    if (queue === 'pa') return 10;
    // Carte de Priorité: priority but not immediate. The Premier Access queue (busy at peak:
    // 6 to 18 min), else the exit or an alternative entrance (2 to 10 min); never over standby.
    if (queue === 'priority') {
      const u = unit(`${this.params.seed}:priority:${id}:${Math.floor(t / (10 * MINUTE))}`);
      const viaPa = this.catalog.get(id)?.kind === 'ride' && (this.catalog.get(id) as { premierAccess?: boolean }).premierAccess === true;
      return Math.min(Math.max(2, posted), Math.round(viaPa ? 6 + 12 * u : 2 + 8 * u));
    }
    const base = queue === 'single' ? posted * 0.45 : posted;
    return Math.max(2, Math.round(base * (0.8 + 0.4 * unit(`${this.params.seed}:truth:${id}:${Math.floor(t / (10 * MINUTE))}`))));
  }

  showtimes(id: string): number[] {
    return (SHOW_TIMES[id] ?? [])
      .map((s) => {
        const [h, m] = s.split(':').map(Number);
        return parkWallTime(this.params.day, (h ?? 0) * 60 + (m ?? 0));
      })
      .filter((start) => !this.events.some((e) => e.kind === 'no-show' && e.id === id && e.start === start));
  }

  private live(park: string, t: number): unknown {
    const liveData: unknown[] = [];
    for (const p of this.catalog.values()) {
      if (p.park !== park) continue;
      if (p.kind === 'show') {
        liveData.push({ id: `e-${p.id}`, name: p.name, entityType: 'SHOW', status: 'OPERATING', showtimes: this.showtimes(p.id).map((s) => ({ startTime: new Date(s).toISOString(), type: 'Performance Time' })) });
        continue;
      }
      const status = this.status(p.id, t);
      const standby = this.posted(p.id, t);
      const queue: Record<string, unknown> = { STANDBY: { waitTime: standby } };
      if (p.singleRider && standby !== null) queue.SINGLE_RIDER = { waitTime: Math.max(5, round5(standby * 0.45)) };
      if (p.premierAccess && standby !== null) {
        const peak = PEAK_WAIT[p.id] ?? 20;
        const returnStart = Math.ceil((t + (20 + peak / 2) * MINUTE) / (5 * MINUTE)) * 5 * MINUTE;
        const open = returnStart < this.hours(p.park).close - 60 * MINUTE;
        queue.PAID_RETURN_TIME = {
          state: open ? 'AVAILABLE' : 'FINISHED',
          price: { amount: Math.min(2100, Math.round((500 + peak * 15) / 100) * 100), currency: 'EUR' },
          returnStart: open ? new Date(returnStart).toISOString() : null,
          returnEnd: open ? new Date(returnStart + 60 * MINUTE).toISOString() : null,
        };
      }
      liveData.push({ id: `e-${p.id}`, name: p.name, entityType: 'ATTRACTION', status, queue });
    }
    return { liveData };
  }

  /** Answers ParcPilote's requests: the feed, and the site's OpenStreetMap copies (dated the day before). */
  fetchFn(clock: { readonly t: number }): FetchFn {
    return async (url: string) => {
      const ok = (body: unknown) => ({ ok: true, status: 200, json: async () => body });
      const notFound = { ok: false, status: 404, json: async () => null };
      const osm = /\/osm\/([a-z0-9-]+)\.json$/.exec(url);
      if (osm) {
        this.count('osm');
        try {
          const data = JSON.parse(readFileSync(new URL(`../static/osm/${osm[1]}.json`, import.meta.url), 'utf8')) as Record<string, unknown>;
          return ok({ ...data, fetchedAt: this.params.day - 24 * 60 * MINUTE });
        } catch {
          return notFound;
        }
      }
      const path = url.replace(/^https:\/\/api\.themeparks\.wiki\/v1/, '');
      if (path === url) {
        this.count('other');
        return notFound;
      }
      if (path === '/destinations') {
        this.count('destinations');
        return ok({ destinations: [{ id: 'dlpr', name: 'Disneyland Paris', slug: 'disneylandparis', parks: PARKS.map((p) => ({ id: p.id, name: p.name })) }] });
      }
      const m = /^\/entity\/(p-dlp|p-daw)\/(children|live|schedule)$/.exec(path);
      if (!m) {
        this.count('other');
        return notFound;
      }
      const park = PARKS.find((p) => p.id === m[1])!;
      this.count(m[2]!);
      if (m[2] === 'children') {
        return ok({ children: [...this.catalog.values()].filter((p) => p.park === park.park).map((p) => ({ id: `e-${p.id}`, name: p.name, entityType: p.kind === 'show' ? 'SHOW' : 'ATTRACTION', location: { latitude: p.lat, longitude: p.lon } })) });
      }
      if (m[2] === 'live') return ok(this.live(park.park, clock.t));
      const h = this.hours(park.park);
      return ok({ schedule: [{ date: parkDateKey(this.params.day), type: 'OPERATING', openingTime: new Date(h.open).toISOString(), closingTime: new Date(h.close).toISOString() }] });
    };
  }

  private count(k: string): void {
    this.requests.set(k, (this.requests.get(k) ?? 0) + 1);
  }
}

/** Serves only the site's OpenStreetMap copies (parks without a feed, like the Puy du Fou). */
export function osmOnlyFetch(day: number): FetchFn {
  return async (url: string) => {
    const osm = /\/osm\/([a-z0-9-]+)\.json$/.exec(url);
    if (!osm) return { ok: false, status: 404, json: async () => null };
    const data = JSON.parse(readFileSync(new URL(`../static/osm/${osm[1]}.json`, import.meta.url), 'utf8')) as Record<string, unknown>;
    return { ok: true, status: 200, json: async () => ({ ...data, fetchedAt: day - 24 * 60 * MINUTE }) };
  };
}

/** The sky of a simulated day: showers (from, to) and hot hours (from, to, felt °C). */
export interface SkySpec {
  readonly rain: ReadonlyArray<readonly [number, number]>;
  readonly hot?: readonly [number, number, number];
}

/**
 * Answers the app's weather requests the way Open-Meteo does (15-minute rain amounts, current
 * and hourly felt temperature), from the scenario's sky; everything else goes to `inner`.
 */
export function withSky(inner: FetchFn, clock: { readonly t: number }, sky: SkySpec, requests?: Map<string, number>): FetchFn {
  const wet = (t: number) => sky.rain.some(([a, b]) => t + 15 * MINUTE > a && t < b);
  const feels = (t: number) => (sky.hot && t >= sky.hot[0] && t < sky.hot[1] ? sky.hot[2] : 22);
  return async (url, init) => {
    if (!url.startsWith('https://api.open-meteo.com/')) return inner(url, init);
    requests?.set('meteo', (requests.get('meteo') ?? 0) + 1);
    const q0 = Math.floor(clock.t / (15 * MINUTE)) * 15 * MINUTE;
    const quarters = Array.from({ length: 13 }, (_, i) => q0 + (i - 1) * 15 * MINUTE);
    const hours = Array.from({ length: 8 }, (_, i) => Math.floor(clock.t / (60 * MINUTE)) * 60 * MINUTE + i * 60 * MINUTE);
    const body = {
      current: { time: q0 / 1000, interval: 900, temperature_2m: feels(clock.t) - 1, apparent_temperature: feels(clock.t), precipitation: wet(q0) ? 0.8 : 0, weather_code: wet(q0) ? 63 : 1, is_day: 1 },
      minutely_15: { time: quarters.map((t) => t / 1000), precipitation: quarters.map((t) => (wet(t) ? 0.8 : 0)) },
      hourly: { time: hours.map((t) => t / 1000), apparent_temperature: hours.map(feels), weather_code: hours.map((t) => (wet(t) || wet(t + 30 * MINUTE) ? 63 : 1)) },
    };
    return { ok: true, status: 200, json: async () => body };
  };
}
