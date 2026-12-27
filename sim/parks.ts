import { readFileSync } from 'node:fs';
import { normalizeName } from '../src/data/catalog';
import { type DestinationDef, destination } from '../src/data/destinations';
import type { FetchFn } from '../src/data/themeparks';
import { MINUTE, parkDateKey, parkMinutesOfDay, parkWallTime } from '../src/domain/time';
import type { FeedEvent } from './feed';
import { crowdCurve, unit } from './feed';

/**
 * Any park of ParcPilote, served the way ThemeParks.wiki serves it, built from the park's own
 * OpenStreetMap copy (static/osm/<parc>.json): its named rides and shows at their real places,
 * its restaurants. Waits follow a typical day by kind of ride; nothing is copied from a park's
 * website. Ride ids are those the app gives to feed entities (`api-<entity id>`).
 */

export interface SimRide {
  /** App id (`api-e-…`). */
  readonly id: string;
  readonly entity: string;
  readonly name: string;
  readonly kind: 'ride' | 'show';
  readonly lat: number;
  readonly lon: number;
  /** OpenStreetMap ride type, when mapped ('' otherwise). */
  readonly type: string;
  /** Busiest posted wait of an ordinary day (minutes). */
  readonly peak: number;
}

/** Busiest wait by OpenStreetMap ride type; unknown types sit in between. */
const PEAK_BY_TYPE: Readonly<Record<string, number>> = { coaster: 50, water: 40, tower: 40, dark: 35, film: 25, drive: 25, spin: 20, transport: 15, kids: 15, walk: 10, play: 10 };

const round5 = (n: number) => Math.round(n / 5) * 5;

interface OsmCopy {
  readonly sights: ReadonlyArray<readonly [string, number, number, 'ride' | 'show']>;
  readonly facts?: ReadonlyArray<readonly [string, number, number, string, number, number]>;
  readonly pois: ReadonlyArray<readonly [string, string, number, number, string, string]>;
}

export function osmCopy(destId: string): OsmCopy & Record<string, unknown> {
  return JSON.parse(readFileSync(new URL(`../static/osm/${destId}.json`, import.meta.url), 'utf8')) as OsmCopy & Record<string, unknown>;
}

/** Name the feed gives to the park, so that the app's matching rules (`onlyParks`) keep it. */
function apiParkName(def: DestinationDef): string {
  if (def.id === 'europapark') return 'Europa-Park';
  if (def.id === 'portaventura') return 'PortAventura Park';
  return def.name;
}

export class SyntheticOsmPark {
  readonly def: DestinationDef;
  readonly rides: SimRide[] = [];
  readonly restaurants: Array<{ readonly entity: string; readonly name: string; readonly lat: number; readonly lon: number }> = [];
  readonly events: FeedEvent[] = [];
  readonly requests = new Map<string, number>();
  private readonly byId = new Map<string, SimRide>();
  private readonly parkEntity: string;

  constructor(
    destId: string,
    readonly params: { readonly day: number; readonly crowd: number; readonly seed: string },
  ) {
    this.def = destination(destId);
    this.parkEntity = `p-${destId}`;
    const copy = osmCopy(destId);
    const typeOf = new Map((copy.facts ?? []).map((f) => [normalizeName(f[0]), f[3]]));
    const seen = new Set<string>();
    let n = 0;
    for (const [name, lat, lon, hint] of copy.sights) {
      const key = normalizeName(name);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      const type = typeOf.get(key) ?? '';
      const entity = `e-${destId}-${(n++).toString(36)}`;
      const peak = hint === 'show' ? 0 : round5((PEAK_BY_TYPE[type] ?? 25) * (0.7 + 0.6 * unit(`${params.seed}:peak:${key}`)));
      const r: SimRide = { id: `api-${entity}`, entity, name, kind: hint, lat, lon, type, peak: Math.max(5, peak) };
      this.rides.push(r);
      this.byId.set(r.id, r);
    }
    let k = 0;
    for (const p of copy.pois) {
      if (p[0] !== 'food' || !p[1] || k >= 15) continue;
      this.restaurants.push({ entity: `r-${destId}-${(k++).toString(36)}`, name: p[1], lat: p[2], lon: p[3] });
    }
  }

  /** Rides by popularity (busiest first): the persona's wish list. */
  popular(count: number): SimRide[] {
    return this.rides
      .filter((r) => r.kind === 'ride')
      .sort((a, b) => b.peak - a.peak)
      .slice(0, count);
  }

  shows(): SimRide[] {
    return this.rides.filter((r) => r.kind === 'show');
  }

  hours(): { open: number; close: number } {
    const [o, c] = this.def.hours;
    return { open: parkWallTime(this.params.day, o), close: parkWallTime(this.params.day, c) };
  }

  status(id: string, t: number): 'OPERATING' | 'DOWN' | 'CLOSED' {
    if (!this.byId.has(id)) return 'CLOSED';
    const h = this.hours();
    if (t < h.open || t >= h.close) return 'CLOSED';
    return this.events.some((e) => e.kind === 'down' && e.id === id && t >= e.from && t < e.to) ? 'DOWN' : 'OPERATING';
  }

  posted(id: string, t: number): number | null {
    const r = this.byId.get(id);
    if (!r || r.kind !== 'ride' || this.status(id, t) !== 'OPERATING') return null;
    const spike = this.events.find((e) => e.kind === 'wait' && e.id === id && t >= e.from && t < e.to);
    if (spike && spike.kind === 'wait') return spike.min;
    const bucket = Math.floor(parkMinutesOfDay(t) / 15);
    const noise = 0.85 + 0.3 * unit(`${this.params.seed}:${id}:${bucket}`);
    return Math.max(5, round5(r.peak * this.params.crowd * crowdCurve(parkMinutesOfDay(t)) * noise));
  }

  actual(id: string, t: number, queue: 'standby' | 'single' | 'pa' | 'priority'): number {
    const posted = this.posted(id, t) ?? 0;
    if (queue === 'pa') return 10;
    // Carte de Priorité (Disneyland Paris only): never planned in these parks.
    if (queue === 'priority') return Math.min(Math.max(2, posted), 8);
    const base = queue === 'single' ? posted * 0.45 : posted;
    return Math.max(2, Math.round(base * (0.8 + 0.4 * unit(`${this.params.seed}:truth:${id}:${Math.floor(t / (10 * MINUTE))}`))));
  }

  /** Two sessions a day for every show. */
  showtimes(id: string): number[] {
    return [14 * 60, 16 * 60 + 30].map((m) => parkWallTime(this.params.day, m)).filter((start) => !this.events.some((e) => e.kind === 'no-show' && e.id === id && e.start === start));
  }

  fetchFn(clock: { readonly t: number }): FetchFn {
    return async (url: string) => {
      const ok = (body: unknown) => ({ ok: true, status: 200, json: async () => body });
      const notFound = { ok: false, status: 404, json: async () => null };
      const osm = /\/osm\/([a-z0-9-]+)\.json$/.exec(url);
      if (osm) {
        this.count('osm');
        try {
          return ok({ ...osmCopy(osm[1]!), fetchedAt: this.params.day - 24 * 60 * MINUTE });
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
        const tokens = this.def.live ?? [];
        return ok({ destinations: [{ id: `d-${this.def.id}`, name: this.def.name, slug: (tokens[1] ?? tokens[0] ?? this.def.id).replace(/\s+/g, ''), parks: [{ id: this.parkEntity, name: apiParkName(this.def) }] }] });
      }
      const m = /^\/entity\/([a-z0-9-]+)\/(children|live|schedule)$/.exec(path);
      if (!m || m[1] !== this.parkEntity) {
        this.count('other');
        return notFound;
      }
      this.count(m[2]!);
      if (m[2] === 'children') {
        return ok({
          children: [
            ...this.rides.map((r) => ({ id: r.entity, name: r.name, entityType: r.kind === 'show' ? 'SHOW' : 'ATTRACTION', location: { latitude: r.lat, longitude: r.lon } })),
            ...this.restaurants.map((r) => ({ id: r.entity, name: r.name, entityType: 'RESTAURANT', location: { latitude: r.lat, longitude: r.lon } })),
          ],
        });
      }
      if (m[2] === 'live') {
        return ok({
          liveData: this.rides.map((r) =>
            r.kind === 'show'
              ? { id: r.entity, name: r.name, entityType: 'SHOW', status: 'OPERATING', showtimes: this.showtimes(r.id).map((s) => ({ startTime: new Date(s).toISOString(), type: 'Performance Time' })) }
              : { id: r.entity, name: r.name, entityType: 'ATTRACTION', status: this.status(r.id, clock.t), queue: { STANDBY: { waitTime: this.posted(r.id, clock.t) } } },
          ),
        });
      }
      const h = this.hours();
      return ok({ schedule: [{ date: parkDateKey(this.params.day), type: 'OPERATING', openingTime: new Date(h.open).toISOString(), closingTime: new Date(h.close).toISOString() }] });
    };
  }

  private count(k: string): void {
    this.requests.set(k, (this.requests.get(k) ?? 0) + 1);
  }
}
