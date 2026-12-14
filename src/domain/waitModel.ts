import { parkMinutesOfDay } from './time';
import type { LiveSnapshot } from './types';

/**
 * Historique des attentes: a model of each ride's usual day, learnt from the waits the parks
 * post (relevé every 15 minutes by a GitHub workflow), never a copy of them. Per ride, day type
 * and half-hour: mean posted wait and spread, recent weeks weighing more (half-life 4 weeks).
 * Published rounded (30-minute slots, 5-minute steps): statistics, not a feed (ThemeParks.wiki
 * terms allow derived statistics; republishing the data itself is not allowed).
 */

export const DAY_TYPES = ['wd', 'sat', 'sun'] as const;
export type DayType = (typeof DAY_TYPES)[number];

export const DAY_TYPE_LABEL: Readonly<Record<DayType, string>> = { wd: 'en semaine', sat: 'le samedi', sun: 'le dimanche' };

/** First slot at 08:00, last at 23:30: 32 half-hours. */
export const SLOT_MIN = 30;
export const FIRST_SLOT_MIN = 8 * 60;
export const SLOTS = 32;
/** Recent weeks weigh more: a reading counts half as much after this long. */
export const HALF_LIFE_DAYS = 28;
/** A slot is trusted from this effective number of readings (about three days). */
export const MIN_WEIGHT = 6;

const DAY_MS = 24 * 3_600_000;
const WEEKDAY = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', weekday: 'short' });

export function dayTypeOf(epoch: number): DayType {
  const d = WEEKDAY.format(new Date(epoch));
  return d === 'Sat' ? 'sat' : d === 'Sun' ? 'sun' : 'wd';
}

/** Day type of a day key (YYYY-MM-DD), at noon. */
export function dayTypeOfKey(dateKey: string): DayType {
  return dayTypeOf(Date.parse(`${dateKey}T12:00:00Z`));
}

/** Half-hour slot of a minute of the day, or null outside 08:00–24:00. */
export function slotOf(minutesOfDay: number): number | null {
  const s = Math.floor((minutesOfDay - FIRST_SLOT_MIN) / SLOT_MIN);
  return s >= 0 && s < SLOTS ? s : null;
}

// ---- learning state (kept by the workflow between readings) ---------------------------

/** One cell: weighted mean, weighted mean of squares, weight. */
type Cell = [number, number, number];

export interface RideState {
  /** Day type → 32 cells (null: never read). */
  readonly slots: Record<DayType, Array<Cell | null>>;
  /** Day type → [weighted share of readings « en panne », weight]. */
  readonly down: Record<DayType, [number, number]>;
}

export interface ModelState {
  readonly v: 1;
  readonly dest: string;
  readonly updatedAt: number;
  readonly rides: Record<string, RideState>;
}

export function emptyState(dest: string, now: number): ModelState {
  return { v: 1, dest, updatedAt: now, rides: {} };
}

const emptyRide = (): RideState => ({
  slots: { wd: Array<Cell | null>(SLOTS).fill(null), sat: Array<Cell | null>(SLOTS).fill(null), sun: Array<Cell | null>(SLOTS).fill(null) },
  down: { wd: [0, 0], sat: [0, 0], sun: [0, 0] },
});

/**
 * Folds one reading of the live feed into the model. Every weight first fades with the time
 * gone by (exponential forgetting); a ride open and posting a wait adds to its slot, a ride
 * « en panne » to its breakdown share. Closed rides and parks add nothing.
 */
export function learn(state: ModelState, snap: Pick<LiveSnapshot, 'attractions'>, now: number): ModelState {
  const slot = slotOf(parkMinutesOfDay(now));
  const fade = Math.pow(0.5, Math.max(0, now - state.updatedAt) / (HALF_LIFE_DAYS * DAY_MS));
  const rides: Record<string, RideState> = {};
  for (const [id, r] of Object.entries(state.rides)) {
    const slots = {} as Record<DayType, Array<Cell | null>>;
    for (const t of DAY_TYPES) slots[t] = r.slots[t].map((c) => (c ? [c[0], c[1], c[2] * fade] : null));
    const down = {} as Record<DayType, [number, number]>;
    for (const t of DAY_TYPES) down[t] = [r.down[t][0], r.down[t][1] * fade];
    rides[id] = { slots, down };
  }
  if (slot === null) return { ...state, updatedAt: now, rides };
  const type = dayTypeOf(now);
  for (const [id, a] of Object.entries(snap.attractions)) {
    if (a.status !== 'OPERATING' && a.status !== 'DOWN') continue;
    const r = rides[id] ?? (rides[id] = emptyRide());
    const [share, w] = r.down[type];
    const isDown = a.status === 'DOWN' ? 1 : 0;
    r.down[type] = [(share * w + isDown) / (w + 1), w + 1];
    if (a.status !== 'OPERATING' || a.standby === null || !Number.isFinite(a.standby) || a.standby < 0 || a.standby > 300) continue;
    const c = r.slots[type][slot] ?? [0, 0, 0];
    const nw = c[2] + 1;
    r.slots[type][slot] = [(c[0] * c[2] + a.standby) / nw, (c[1] * c[2] + a.standby * a.standby) / nw, nw];
  }
  return { ...state, updatedAt: now, rides };
}

// ---- published model (served by the site, read by the phone) ---------------------------

export interface RideCurve {
  /** Usual posted wait per half-hour (minutes, 5-minute steps), null when too few readings. */
  readonly w: ReadonlyArray<number | null>;
  /** Spread (standard deviation, 5-minute steps): how much the slot varies from day to day. */
  readonly sd: ReadonlyArray<number | null>;
  /** Readings behind the curve (effective, rounded). */
  readonly n: number;
  /** Share of the readings « en panne » (percent). */
  readonly down: number;
}

export interface WaitModel {
  readonly v: 1;
  readonly dest: string;
  readonly updatedAt: number;
  readonly attribution: string;
  readonly rides: Readonly<Record<string, Partial<Record<DayType, RideCurve>>>>;
}

export const MODEL_ATTRIBUTION = 'Statistiques ParcPilote calculées à partir des attentes publiées par les parcs (Powered by ThemeParks.wiki).';

const r5 = (x: number) => Math.round(x / 5) * 5;

/** The rounded model the site serves: half-hours, 5-minute steps, no individual reading. */
export function publish(state: ModelState): WaitModel {
  const rides: Record<string, Partial<Record<DayType, RideCurve>>> = {};
  for (const [id, r] of Object.entries(state.rides)) {
    const out: Partial<Record<DayType, RideCurve>> = {};
    for (const t of DAY_TYPES) {
      const cells = r.slots[t];
      const n = cells.reduce((s, c) => s + (c ? c[2] : 0), 0);
      if (n < MIN_WEIGHT) continue;
      out[t] = {
        w: cells.map((c) => (c && c[2] >= MIN_WEIGHT ? r5(c[0]) : null)),
        sd: cells.map((c) => (c && c[2] >= MIN_WEIGHT ? r5(Math.sqrt(Math.max(0, c[1] - c[0] * c[0]))) : null)),
        n: Math.round(n),
        down: Math.round(r.down[t][0] * 100),
      };
    }
    if (Object.keys(out).length > 0) rides[id] = out;
  }
  return { v: 1, dest: state.dest, updatedAt: state.updatedAt, attribution: MODEL_ATTRIBUTION, rides };
}

/** Learning state back from a published model (the workflow's cache was lost): less precise, same shape. */
export function stateFromModel(m: WaitModel): ModelState {
  const rides: Record<string, RideState> = {};
  for (const [id, byType] of Object.entries(m.rides)) {
    const r = emptyRide();
    for (const t of DAY_TYPES) {
      const c = byType[t];
      if (!c) continue;
      const per = c.n / Math.max(1, c.w.filter((x) => x !== null).length);
      r.slots[t] = c.w.map((w, i) => (w === null ? null : [w, w * w + (c.sd[i] ?? 0) ** 2, per]));
      r.down[t] = [c.down / 100, c.n];
    }
    rides[id] = r;
  }
  return { v: 1, dest: m.dest, updatedAt: m.updatedAt, rides };
}

const ID = /^[A-Za-z0-9:._-]{1,80}$/;
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const slotValue = (v: unknown) => v === null || (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 300 && v % 5 === 0);

/** Reads a served model; anything unexpected and it is ignored (the generic curve stays). */
export function parseWaitModel(json: unknown, dest: string, now: number): WaitModel | null {
  if (!isRecord(json) || json.v !== 1 || json.dest !== dest || typeof json.updatedAt !== 'number' || !isRecord(json.rides)) return null;
  // Older than six months: the parks have changed too much.
  if (json.updatedAt > now + DAY_MS || now - json.updatedAt > 183 * DAY_MS) return null;
  const entries = Object.entries(json.rides);
  if (entries.length > 400) return null;
  const rides: Record<string, Partial<Record<DayType, RideCurve>>> = {};
  for (const [id, byType] of entries) {
    if (!ID.test(id) || !isRecord(byType)) return null;
    const out: Partial<Record<DayType, RideCurve>> = {};
    for (const [t, c] of Object.entries(byType)) {
      if (!(DAY_TYPES as readonly string[]).includes(t) || !isRecord(c)) return null;
      const { w, sd, n, down } = c;
      if (!Array.isArray(w) || !Array.isArray(sd) || w.length !== SLOTS || sd.length !== SLOTS || !w.every(slotValue) || !sd.every(slotValue)) return null;
      if (typeof n !== 'number' || !Number.isInteger(n) || n < 0 || n > 1_000_000 || typeof down !== 'number' || !Number.isInteger(down) || down < 0 || down > 100) return null;
      out[t as DayType] = { w: w as Array<number | null>, sd: sd as Array<number | null>, n, down };
    }
    rides[id] = out;
  }
  return { v: 1, dest, updatedAt: json.updatedAt, attribution: MODEL_ATTRIBUTION, rides };
}

// ---- reading the model ------------------------------------------------------------------

/** A ride's usual wait at a minute of the day, for a day type (null: not known). */
export function usualWait(curve: RideCurve | undefined, minutesOfDay: number): number | null {
  const s = slotOf(minutesOfDay);
  return curve && s !== null ? (curve.w[s] ?? null) : null;
}

export interface Dip {
  /** Minutes of the day. */
  readonly from: number;
  readonly to: number;
  /** Usual wait then, and the ride's usual wait over the day. */
  readonly wait: number;
  readonly dayMean: number;
}

/**
 * Lulls that come back: half-hours where the usual wait, even plus its day-to-day spread, stays
 * well under the ride's day (10:00–19:00). A dip seen only once is diluted in the mean and its
 * spread grows: it is not kept. Adjacent half-hours are merged.
 */
export function dips(curve: RideCurve | undefined): Dip[] {
  if (!curve) return [];
  const day = curve.w.map((w, i) => ({ w, i })).filter(({ w, i }) => w !== null && i >= 4 && i < 22);
  if (day.length < 6) return [];
  const mean = day.reduce((s, x) => s + (x.w ?? 0), 0) / day.length;
  if (mean < 20) return []; // short queues all day: nothing worth planning around
  const low = curve.w.map((w, i) => w !== null && w <= mean * 0.7 && w + (curve.sd[i] ?? mean) <= mean * 0.85);
  const out: Dip[] = [];
  for (let i = 0; i < SLOTS; i++) {
    if (!low[i]) continue;
    let j = i;
    while (j + 1 < SLOTS && low[j + 1]) j++;
    const ws = curve.w.slice(i, j + 1).filter((x): x is number => x !== null);
    out.push({ from: FIRST_SLOT_MIN + i * SLOT_MIN, to: FIRST_SLOT_MIN + (j + 1) * SLOT_MIN, wait: Math.min(...ws), dayMean: r5(mean) });
    i = j;
  }
  return out;
}

/** Usual wait over the day (10:00–19:00), or null. */
export function dayMean(curve: RideCurve | undefined): number | null {
  if (!curve) return null;
  const day = curve.w.filter((w, i): w is number => w !== null && i >= 4 && i < 22);
  return day.length >= 6 ? r5(day.reduce((s, x) => s + x, 0) / day.length) : null;
}

/** Day key's curve of each ride (for the planner): ride id → curve. */
export function curvesFor(model: WaitModel | null, dateKeyOrEpoch: string | number): Map<string, RideCurve> {
  const out = new Map<string, RideCurve>();
  if (!model) return out;
  const t = typeof dateKeyOrEpoch === 'string' ? dayTypeOfKey(dateKeyOrEpoch) : dayTypeOf(dateKeyOrEpoch);
  for (const [id, byType] of Object.entries(model.rides)) {
    const c = byType[t];
    if (c) out.set(id, c);
  }
  return out;
}

