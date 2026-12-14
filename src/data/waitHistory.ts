import { seedCatalog } from './catalog';
import { DESTINATIONS } from './destinations';
import { type FetchFn, loadLive } from './themeparks';
import { type ModelState, type WaitModel, emptyState, learn, parseWaitModel, publish, stateFromModel } from '../domain/waitModel';

/**
 * Relevé des attentes (workflow « Historique des attentes »): one reading of every live park,
 * folded into each park's model. Run every 15 minutes; never more than once per 5 minutes
 * (ThemeParks.wiki terms). Only the model is kept, never the readings.
 */
export interface RecordOptions {
  readonly fetchFn: FetchFn;
  readonly now: () => number;
  /** Learning state of a park (workflow cache), raw JSON or null. */
  readonly readState: (dest: string) => string | null;
  /** Model served by the site (fallback when the cache was lost), raw JSON or null. */
  readonly readPublished: (dest: string) => string | null;
  readonly writeState: (dest: string, json: string) => void;
  readonly writePublished: ((dest: string, json: string) => void) | null;
  readonly log: (line: string) => void;
}

export interface RecordResult {
  readonly dest: string;
  readonly status: 'recorded' | 'closed' | 'failed';
  readonly rides: number;
}

function parseState(raw: string | null, dest: string): ModelState | null {
  if (!raw) return null;
  try {
    const s = JSON.parse(raw) as ModelState;
    return s && s.v === 1 && s.dest === dest && typeof s.updatedAt === 'number' && typeof s.rides === 'object' && s.rides !== null ? s : null;
  } catch {
    return null;
  }
}

export async function recordWaits(opts: RecordOptions): Promise<RecordResult[]> {
  const out: RecordResult[] = [];
  for (const def of DESTINATIONS.filter((d) => d.live)) {
    const now = opts.now();
    let published: WaitModel | null;
    try {
      const raw = opts.readPublished(def.id);
      published = raw ? parseWaitModel(JSON.parse(raw), def.id, now) : null;
    } catch {
      published = null;
    }
    const state = parseState(opts.readState(def.id), def.id) ?? (published ? stateFromModel(published) : emptyState(def.id, now));
    try {
      const bundle = await loadLive(opts.fetchFn, def, def.id === 'dlp' ? seedCatalog() : new Map(), now);
      const open = Object.values(bundle.snapshot.attractions).filter((a) => a.status === 'OPERATING' || a.status === 'DOWN').length;
      const next = learn(state, bundle.snapshot, now);
      opts.writeState(def.id, JSON.stringify(next));
      opts.writePublished?.(def.id, JSON.stringify(publish(next)));
      out.push({ dest: def.id, status: open > 0 ? 'recorded' : 'closed', rides: open });
    } catch (e) {
      opts.log(`${def.id} : ${e instanceof Error ? e.message : 'échec'}`);
      // Keep the state as it was (the forgetting is applied at the next reading).
      opts.writeState(def.id, JSON.stringify(state));
      out.push({ dest: def.id, status: 'failed', rides: 0 });
    }
  }
  return out;
}
