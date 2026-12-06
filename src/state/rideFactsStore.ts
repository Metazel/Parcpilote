import { AGE_MAX, HEIGHT_MAX_CM, HEIGHT_MIN_CM, RIDE_TYPES, type FactsPart, type Intensity } from '../domain/rideFacts';
import { DESTINATION_IDS, type DestinationId } from '../data/destinations';
import type { EntityFacts } from '../data/themeparks';
import { isRecord, oneOf, safeId } from '../data/validate';

/**
 * Ride facts kept on the phone: the visitor's own notes (type, height, age), and the heights read
 * from the feed (cached 30 days, one request per ride otherwise). Validated when read back.
 */
export const VISITOR_FACTS_KEY = 'parcpilote:fiches';
export const FEED_FACTS_KEY = 'parcpilote:fiches-flux';
export const FEED_FACTS_MAX_AGE_MS = 30 * 24 * 3600 * 1000;

const MAX_RAW = 200_000;
const MAX_RIDES = 400;

type StorageGet = Pick<Storage, 'getItem'>;
type StorageSet = Pick<Storage, 'getItem' | 'setItem'>;

export type VisitorFacts = Partial<Record<DestinationId, Record<string, FactsPart>>>;

function readJson(storage: StorageGet, key: string): unknown {
  try {
    const raw = storage.getItem(key);
    if (!raw || raw.length > MAX_RAW) return null;
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

function writeJson(storage: StorageSet, key: string, v: unknown): boolean {
  try {
    const raw = JSON.stringify(v);
    if (raw.length > MAX_RAW) return false;
    (storage as Pick<Storage, 'setItem'>).setItem(key, raw);
    return true;
  } catch {
    return false;
  }
}

/** Height typed by a person: 0 (no limit) or a credible height in cm. */
function height(v: unknown): number | null {
  if (v === 0) return 0;
  return typeof v === 'number' && Number.isInteger(v) && v >= HEIGHT_MIN_CM && v <= HEIGHT_MAX_CM ? v : null;
}

/** Validates one ride's notes; null when nothing usable remains. */
export function parseFactsPart(v: unknown): FactsPart | null {
  if (!isRecord(v)) return null;
  const out: { -readonly [K in keyof FactsPart]: FactsPart[K] } = {};
  const type = oneOf(v.type, RIDE_TYPES);
  if (type) out.type = type;
  if (v.intensity === 1 || v.intensity === 2 || v.intensity === 3) out.intensity = v.intensity as Intensity;
  for (const k of ['minHeightCm', 'aloneHeightCm', 'maxHeightCm'] as const) {
    const h = height(v[k]);
    if (h !== null) out[k] = h;
  }
  if (typeof v.minAge === 'number' && Number.isInteger(v.minAge) && v.minAge >= 0 && v.minAge <= AGE_MAX) out.minAge = v.minAge;
  // Coherence: riding alone never needs less height than riding with an adult.
  if (out.minHeightCm != null && out.aloneHeightCm != null && out.aloneHeightCm > 0 && out.aloneHeightCm < out.minHeightCm) delete out.aloneHeightCm;
  return Object.keys(out).length > 0 ? out : null;
}

export function loadVisitorFacts(storage: StorageGet): VisitorFacts {
  const v = readJson(storage, VISITOR_FACTS_KEY);
  if (!isRecord(v)) return {};
  const out: VisitorFacts = {};
  for (const dest of DESTINATION_IDS) {
    const rides = v[dest];
    if (!isRecord(rides)) continue;
    const clean: Record<string, FactsPart> = {};
    let n = 0;
    for (const [id, part] of Object.entries(rides)) {
      if (n >= MAX_RIDES) break;
      const safe = safeId(id);
      const p = parseFactsPart(part);
      if (safe && p) {
        clean[safe] = p;
        n++;
      }
    }
    if (n > 0) out[dest] = clean;
  }
  return out;
}

/** Saves (or clears, with null) the visitor's notes on one ride. Returns the new set. */
export function saveVisitorFacts(storage: StorageSet, dest: DestinationId, rideId: string, part: FactsPart | null): VisitorFacts {
  const all = loadVisitorFacts(storage);
  const safe = safeId(rideId);
  if (!safe) return all;
  const rides = { ...(all[dest] ?? {}) };
  const clean = part ? parseFactsPart(part) : null;
  if (clean) rides[safe] = clean;
  else delete rides[safe];
  if (Object.keys(rides).length > MAX_RIDES) return all;
  const next: VisitorFacts = { ...all };
  if (Object.keys(rides).length > 0) next[dest] = rides;
  else delete next[dest];
  writeJson(storage, VISITOR_FACTS_KEY, next);
  return next;
}

// ---- feed cache -----------------------------------------------------------------

type Packed = [min: number | null, alone: number | null, max: number | null, transport: 0 | 1];

function feedHeight(v: unknown): number | null {
  return v === null ? null : height(v);
}

export function loadFeedFacts(storage: StorageGet, dest: DestinationId, now: number): Map<string, EntityFacts> | null {
  const v = readJson(storage, FEED_FACTS_KEY);
  if (!isRecord(v)) return null;
  const entry = v[dest];
  if (!isRecord(entry) || typeof entry.at !== 'number' || !Number.isFinite(entry.at) || entry.at > now + 60_000 || now - entry.at > FEED_FACTS_MAX_AGE_MS) return null;
  if (!isRecord(entry.items)) return null;
  const out = new Map<string, EntityFacts>();
  for (const [id, p] of Object.entries(entry.items)) {
    if (out.size >= MAX_RIDES) break;
    const safe = safeId(id);
    if (!safe || !Array.isArray(p) || p.length !== 4) continue;
    const [min, alone, max, transport] = p as unknown[];
    if ((min !== null && feedHeight(min) === null) || (alone !== null && feedHeight(alone) === null) || (max !== null && feedHeight(max) === null)) continue;
    if (transport !== 0 && transport !== 1) continue;
    out.set(safe, { minimum: feedHeight(min), alone: feedHeight(alone), maximum: feedHeight(max), transport: transport === 1 });
  }
  return out;
}

export function saveFeedFacts(storage: StorageSet, dest: DestinationId, facts: ReadonlyMap<string, EntityFacts>, now: number): void {
  const v = readJson(storage, FEED_FACTS_KEY);
  const all: Record<string, unknown> = {};
  // Keep the other destinations' fresh entries only.
  if (isRecord(v)) for (const d of DESTINATION_IDS) if (d !== dest && loadFeedFacts(storage, d, now)) all[d] = v[d];
  const items: Record<string, Packed> = {};
  for (const [id, f] of [...facts].slice(0, MAX_RIDES)) items[id] = [f.minimum, f.alone, f.maximum, f.transport ? 1 : 0];
  all[dest] = { at: now, items };
  writeJson(storage, FEED_FACTS_KEY, all);
}
