import type { Bbox, CompactOsm } from '../domain/walkGraph';
import { DESTINATIONS, type DestinationDef } from './destinations';
import { OSM_ATTRIBUTION, OSM_SITE_MAX_AGE_MS, RESORT_BBOX, bboxAround, fetchOsm, parseCompactOsm } from './osm';
import type { FetchFn } from './themeparks';

/**
 * Monthly copies of the OpenStreetMap data, served by the site itself (GitHub workflow
 * « Données OpenStreetMap »). Run outside the app, on GitHub's servers: the visitors' phones
 * then read a same-origin file instead of the often saturated public Overpass server.
 * Data © OpenStreetMap contributors, ODbL 1.0: the copies stay under that licence.
 */

export interface SiteOsmTarget {
  readonly id: string;
  readonly area: Bbox;
  /** Named attractions and theatres too (parks without live feed or without positions). */
  readonly sights: boolean;
}

/** Same area and content as the app asks Overpass for (see AppStore.osmArea). */
export function siteOsmTargets(defs: readonly DestinationDef[] = DESTINATIONS): SiteOsmTarget[] {
  const out: SiteOsmTarget[] = [];
  for (const def of defs) {
    const area = def.id === 'dlp' ? RESORT_BBOX : def.center ? bboxAround(def.center, def.radiusM) : null;
    if (area) out.push({ id: def.id, area, sights: !def.live || def.parks.length === 0 });
  }
  return out;
}

export interface SiteOsmDeps {
  readonly fetchFn: FetchFn;
  readonly now: () => number;
  /** Current copy of a destination, or null. */
  readonly read: (id: string) => string | null;
  readonly write: (id: string, json: string) => void;
  readonly sleep: (ms: number) => Promise<void>;
  readonly log: (line: string) => void;
}

export interface SiteOsmResult {
  readonly id: string;
  readonly status: 'updated' | 'fresh' | 'kept' | 'failed';
  readonly detail: string;
}

/** Waits before the 2nd and 3rd tries: Overpass is often saturated for a few minutes. */
export const RETRY_WAIT_MS = [60_000, 180_000] as const;
/** Pause between two parks, to stay a light user of the public server. */
export const PAUSE_MS = 15_000;
/**
 * A copy younger than this is not downloaded again: the workflow runs on several off-peak
 * nights in a row, and each night only retries the parks that are still out of date.
 */
export const FRESH_MS = 20 * 24 * 3_600_000;
/** Fewer footways than this share of the current copy: suspicious (partial answer), not published. */
const MIN_KEEP_RATIO = 0.5;
const MIN_NODES = 20;

/** The text of a copy: attribution first, then the compact data the app validates. */
export function siteOsmJson(data: CompactOsm): string {
  return JSON.stringify({ attribution: OSM_ATTRIBUTION, ...data });
}

/** Downloads each park in turn; a park that fails keeps its current copy, a recent copy is skipped. */
export async function refreshSiteOsm(deps: SiteOsmDeps, targets: readonly SiteOsmTarget[] = siteOsmTargets()): Promise<SiteOsmResult[]> {
  const results: SiteOsmResult[] = [];
  let asked = false;
  for (const t of targets) {
    let current: CompactOsm | null;
    try {
      const raw = deps.read(t.id);
      current = raw ? parseCompactOsm(JSON.parse(raw), deps.now(), Number.POSITIVE_INFINITY) : null;
    } catch {
      current = null;
    }
    const age = current ? deps.now() - current.fetchedAt : Number.POSITIVE_INFINITY;
    if (age >= 0 && age < FRESH_MS) {
      const result: SiteOsmResult = { id: t.id, status: 'fresh', detail: `copie récente (${new Date(current!.fetchedAt).toISOString().slice(0, 10)}), pas de nouveau téléchargement` };
      deps.log(`${t.id} : ${result.detail}`);
      results.push(result);
      continue;
    }
    if (asked) await deps.sleep(PAUSE_MS);
    asked = true;
    let data: CompactOsm | null = null;
    let error = '';
    for (let attempt = 0; attempt <= RETRY_WAIT_MS.length && !data; attempt++) {
      if (attempt > 0) await deps.sleep(RETRY_WAIT_MS[attempt - 1]!);
      try {
        const fresh = await fetchOsm(deps.fetchFn, deps.now(), t.area, t.sights);
        // Same checks as on the phone, on the exact text that will be published.
        data = parseCompactOsm(JSON.parse(siteOsmJson(fresh)), deps.now(), OSM_SITE_MAX_AGE_MS);
        if (!data) error = 'données invalides';
      } catch (e) {
        error = e instanceof Error ? e.message.slice(0, 120) : 'erreur';
      }
      if (!data) deps.log(`${t.id} : essai ${attempt + 1} en échec (${error})`);
    }
    let result: SiteOsmResult;
    if (!data) result = { id: t.id, status: 'failed', detail: `copie actuelle gardée (${error})` };
    else if (data.lat.length < MIN_NODES) result = { id: t.id, status: 'kept', detail: `seulement ${data.lat.length} points d'allée : copie actuelle gardée` };
    else if (current && data.edges.length < current.edges.length * MIN_KEEP_RATIO)
      result = { id: t.id, status: 'kept', detail: `${data.edges.length / 3} tronçons contre ${current.edges.length / 3} : réponse suspecte, copie actuelle gardée` };
    else {
      deps.write(t.id, siteOsmJson(data));
      result = { id: t.id, status: 'updated', detail: `${data.lat.length} points, ${data.edges.length / 3} tronçons, ${data.pois.length} services, ${data.sights.length} lieux nommés` };
    }
    deps.log(`${t.id} : ${result.detail}`);
    results.push(result);
  }
  return results;
}
