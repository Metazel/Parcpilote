import { haversineM } from '../domain/geo';
import { RIDE_TYPES, type FactsPart, type RideType } from '../domain/rideFacts';
import type { Place } from '../domain/types';
import type { CompactFact } from '../domain/walkGraph';
import { normalizeName } from './catalog';
import { factsFromEntity, type EntityFacts } from './themeparks';

/** A ride and an OpenStreetMap feature this close are the same place (the feed may name it in English). */
const SAME_SPOT_M = 25;

function osmPart([, , , type, height, age]: CompactFact): FactsPart {
  const part: { -readonly [K in keyof FactsPart]: FactsPart[K] } = {};
  if (type && (RIDE_TYPES as readonly string[]).includes(type)) part.type = type as RideType;
  // A height mapped in OpenStreetMap does not say whether an adult may lower it: shown, never enforced.
  if (height > 0) part.unclearHeightCm = height;
  if (age > 0) part.minAge = age;
  return part;
}

/** OpenStreetMap layer: each ride takes the facts mapped under its name, or at its spot. */
export function osmLayer(catalog: ReadonlyMap<string, Place>, facts: readonly CompactFact[] | undefined): Map<string, FactsPart> {
  const out = new Map<string, FactsPart>();
  if (!facts || facts.length === 0) return out;
  const byName = new Map(facts.map((f) => [normalizeName(f[0]), f] as const));
  // Rides without a position of their own all sit on the entrance: no matching by spot for them.
  const spots = new Map<string, number>();
  for (const p of catalog.values()) spots.set(`${p.lat},${p.lon}`, (spots.get(`${p.lat},${p.lon}`) ?? 0) + 1);
  for (const [id, p] of catalog) {
    if (p.kind !== 'ride') continue;
    let f = byName.get(normalizeName(p.name));
    if (!f && spots.get(`${p.lat},${p.lon}`) === 1) {
      let best = SAME_SPOT_M;
      for (const c of facts) {
        const d = haversineM(p, { lat: c[1], lon: c[2] });
        if (d <= best) {
          best = d;
          f = c;
        }
      }
    }
    if (f) out.set(id, osmPart(f));
  }
  return out;
}

/** Feed layer: rides discovered from the feed are named `api-<entity id>`. */
export function feedLayer(catalog: ReadonlyMap<string, Place>, entities: ReadonlyMap<string, EntityFacts>): Map<string, FactsPart> {
  const out = new Map<string, FactsPart>();
  for (const [id, p] of catalog) {
    if (p.kind !== 'ride' || !id.startsWith('api-')) continue;
    const e = entities.get(id.slice(4));
    const part = e ? factsFromEntity(e) : null;
    if (part) out.set(id, part);
  }
  return out;
}

/** Entity ids of the feed's rides, to fetch their documents. */
export function feedRideEntities(catalog: ReadonlyMap<string, Place>): string[] {
  const ids: string[] = [];
  for (const [id, p] of catalog) if (p.kind === 'ride' && id.startsWith('api-')) ids.push(id.slice(4));
  return ids;
}
