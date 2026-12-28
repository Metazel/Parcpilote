import { MAX_GROUPS, cleanGroupName, parseStoredMeeting, parseStoredStatus, type GroupStatus, type Meeting } from '../data/groups';
import { CHILD_HEIGHT_RANGE, type Child, MAX_CHILDREN, cleanChildName, smallestOf } from '../domain/children';
import { parkDateKey } from '../domain/time';
import type {
  EasyAccessReservation,
  GroupProfile,
  MealMode,
  MealPick,
  MealPref,
  MealSlot,
  LiveAttraction,
  LiveSnapshot,
  PaBooking,
  Pace,
  ParkHours,
  ParkId,
  ParkInfo,
  Place,
  Position,
  Priority,
  ShowPick,
  WaitCorrection,
} from '../domain/types';
import { arr, bool, int, isRecord, num, oneOf, safeId, str } from '../data/validate';
import { DEFAULT_DESTINATION, DESTINATION_IDS } from '../data/destinations';
import { MAX_REPEATS } from '../domain/planner';
import { VISIT_STYLES, type VisitStyle } from '../domain/visitStyles';

/**
 * Persistence on the device only (localStorage). Everything read back is treated as
 * untrusted and validated field by field; anything invalid falls back to defaults.
 */

export const STORAGE_KEY = 'parcpilote:v1';
/** Set once the visitor has swiped the ticket: the hint under it is no longer shown. */
export const GESTURE_KEY = 'parcpilote:geste';
/** Ma liste: which sub-lists (attractions, rencontres, spectacles) of each park are open. */
export const LIST_FOLDS_KEY = 'parcpilote:liste-plis';
const MAX_BYTES = 512 * 1024;

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface DayProgress {
  readonly dateKey: string;
  readonly done: readonly string[];
  readonly skipped: readonly string[];
  readonly lunchDone: boolean;
  readonly dinnerDone: boolean;
  /** Place and table reservation chosen for each meal today. */
  readonly meals: Readonly<Partial<Record<MealSlot, MealPick>>>;
  readonly position: (Position & { readonly key: string }) | null;
  readonly shows: readonly ShowPick[];
  readonly paBookings: readonly PaBooking[];
  /** Ride id → epoch until which the user reported it closed. */
  readonly closedReports: Readonly<Record<string, number>>;
  /** Demo only: ride id → epoch until which a breakdown is simulated. */
  readonly forcedDown: Readonly<Record<string, number>>;
  /** Carte Facilité registration currently held. */
  readonly easyAccess: EasyAccessReservation | null;
  /** Manual mode: show sessions entered by the visitor (show id → start instants). */
  readonly manualShowtimes: Readonly<Record<string, readonly number[]>>;
  /** Manual mode: waits seen on site (ride id → minutes). */
  readonly manualWaits: Readonly<Record<string, number>>;
  /** Manual mode: the day's opening hours, when the visitor set them. */
  readonly manualHours: { readonly open: number; readonly close: number } | null;
  /** Unforeseen break: the plan starts again at this instant. */
  readonly pauseUntil: number | null;
  /** Break with no set end (« On a fini ! »): when it started, why, and what was planned then. */
  readonly openPause: OpenPause | null;
  /** « Escapade des grands » in progress. */
  readonly escape: Escape | null;
  /** "Plus tard": place id → instant before which it is not planned. */
  readonly later: Readonly<Record<string, number>>;
  /** Day log (« Carnet du jour »): what was done, when, with the wait and walk then planned. */
  readonly log: readonly LogEntry[];
  /** Where the other groups said they were (latest message of each). */
  readonly groups: readonly GroupStatus[];
  /** Meeting set in our plan, if any. */
  readonly meeting: Meeting | null;
}

export type PauseKind = 'toilets' | 'food' | 'pause';
export const PAUSE_KINDS: readonly PauseKind[] = ['toilets', 'food', 'pause'];

export interface OpenPause {
  readonly since: number;
  readonly kind: PauseKind;
  /** Steps planned when the break started (to tell, on return, what no longer fits). */
  readonly planned: readonly string[];
}

export interface Escape {
  readonly rideId: string;
  readonly name: string;
  readonly since: number;
  readonly returnAt: number;
  /** Where the group should be at that time (name of a place), or null: where they left. */
  readonly meet: string | null;
  readonly waitMin: number;
  readonly walkMin: number;
  /** When they leave the last ride (then walk back to the group). */
  readonly offAt: number;
  /** Rides done before the current one during the same escapade (chained). */
  readonly before: ReadonlyArray<{ readonly id: string; readonly name: string; readonly waitMin: number }>;
  /** Who went, in words (« Tom et Léa », « les adultes »); null before v0.30: « les grands ». */
  readonly who: string | null;
  /** Height of the smallest child who went (chained rides must accept them); null: adults only. */
  readonly limitCm: number | null;
}

/** Most rides chained in one escapade. */
export const ESCAPE_MAX_RIDES = 4;

export type LogKind = 'ride' | 'show' | 'pa' | 'meal';
export const LOG_KINDS: readonly LogKind[] = ['ride', 'show', 'pa', 'meal'];
export const LOG_MAX = 120;

export interface LogEntry {
  readonly id: string;
  readonly kind: LogKind;
  readonly name: string;
  readonly at: number;
  /** Estimated minutes, as planned at the time (not measured). */
  readonly waitMin: number;
  readonly walkMin: number;
  /** Park of the destination where it was done (exploit « Deux parcs »), when known. */
  readonly park: string | null;
}

/** A ride or show the visitor added (manual mode, or anything missing from the feed). */
export interface CustomPlace {
  readonly dest: string;
  readonly id: string;
  readonly name: string;
  readonly kind: 'ride' | 'show';
  readonly durationMin: number;
}

/** Wish list kept per destination while another park is visited. */
export interface SavedList {
  readonly wishes: ReadonlyArray<readonly [string, Priority]>;
  readonly repeats: Readonly<Record<string, number>>;
}

/** Last attractions list read from the live feed, for offline use (30 days). */
export interface CatalogCache {
  readonly dest: string;
  readonly fetchedAt: number;
  readonly places: readonly Place[];
  readonly parks: readonly ParkInfo[];
}

export interface DemoClock {
  /** Simulated epoch at `realBase`. */
  readonly base: number;
  readonly realBase: number;
  readonly speed: 1 | 10 | 60;
}

export interface Settings {
  /** Destination visited (see data/destinations). */
  readonly destination: string;
  readonly source: 'auto' | 'demo';
  readonly demoClock: DemoClock | null;
  readonly useGps: boolean;
  /** Vibration and system notification for reminders (app open), opted in by the visitor. */
  readonly reminders: boolean;
  /** Our group's name in messages to the other groups (« les parents »), '' until set. */
  readonly groupName: string;
}

export interface PersistedState {
  readonly version: 1;
  readonly profile: GroupProfile | null;
  readonly wishes: ReadonlyArray<readonly [string, Priority]>;
  /** Ride id → rides wanted today, only when more than one. */
  readonly repeats: Readonly<Record<string, number>>;
  readonly corrections: Readonly<Record<string, WaitCorrection>>;
  readonly day: DayProgress;
  readonly settings: Settings;
  readonly lastLive: LiveSnapshot | null;
  /** Lists of the other destinations, restored when the visitor goes back there. */
  readonly saved: Readonly<Record<string, SavedList>>;
  readonly custom: readonly CustomPlace[];
  readonly catalogCache: CatalogCache | null;
  /**
   * Places of a park without live feed that the visitor marked « visite libre » (no session:
   * a labyrinth, a garden): planned like a ride, with a typical visit length and an estimated wait.
   */
  readonly freeVisits: readonly FreeVisit[];
  /** Days prepared ahead (Groupe → « Préparer la visite », or Plan → Jour), by date. */
  readonly visits: readonly PlannedVisit[];
  /**
   * Destination → place id → day it is planned on (date, or '*' every day of its park), when
   * the visitor moved it; otherwise a place goes to the first prepared day of its park.
   */
  readonly dayOf: Readonly<Record<string, Readonly<Record<string, string>>>>;
  /** Destination → show id → sessions last seen in the live feed (minutes of the day), 30 days. */
  readonly seenShows: Readonly<Record<string, Readonly<Record<string, SeenSessions>>>>;
  /** Destination → place id → the visitor's own note (advice read, what to watch for). */
  readonly notes: Readonly<Record<string, Readonly<Record<string, string>>>>;
}

/** Longest note on a place, and most notes per park. */
export const NOTE_MAX = 280;
const NOTES_MAX = 300;

/** A note as stored: plain text, no control character, trimmed, bounded; null if empty. */
export function cleanNote(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  // eslint-disable-next-line no-control-regex
  const t = v.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]+/g, ' ').replace(/\s+/g, ' ').trim();
  return t.length === 0 ? null : t.slice(0, NOTE_MAX);
}

function parseNotes(v: unknown): Record<string, Record<string, string>> {
  const out: Record<string, Record<string, string>> = {};
  if (!isRecord(v)) return out;
  for (const [d, map] of Object.entries(v)) {
    const dest = oneOf(d, DESTINATION_IDS);
    if (!dest || !isRecord(map)) continue;
    const m: Record<string, string> = {};
    for (const [k, note] of Object.entries(map).slice(0, NOTES_MAX)) {
      const id = safeId(k);
      const text = cleanNote(note);
      if (id && text) m[id] = text;
    }
    out[dest] = m;
  }
  return out;
}

/** Sessions of a show seen on a day the park was open: « séances habituelles » for days to come. */
export interface SeenSessions {
  readonly dateKey: string;
  readonly mins: readonly number[];
}

/**
 * A day prepared ahead: on that day, ParcPilote offers to start at the entrance of the park
 * chosen (or advised) to begin with; until then the live plan waits for « On commence ».
 */
export interface PlannedVisit {
  readonly dest: string;
  readonly dateKey: string;
  /** Park the group chose to start with; null: the one advised. */
  readonly startPark: string | null;
  /** Park advised when the visit was programmed (several parks), else null. */
  readonly advised: string | null;
  /** « On commence » given: the day runs live. */
  readonly started: boolean;
  /** Parks visited that day; empty: every park of the destination. */
  readonly parks: readonly string[];
  /** Sessions imposed for that day: show id → minute of the day. */
  readonly shows: Readonly<Record<string, number>>;
  /** Sessions the visitor typed for that day (programme, official app): show id → minutes. */
  readonly sessions: Readonly<Record<string, readonly number[]>>;
  /** On the day, imposed sessions were matched once to the real ones. */
  readonly applied: boolean;
  /** Profil de visite the day's list was built from, if any. */
  readonly style: VisitStyle | null;
}

/** Most days prepared ahead, all destinations together. */
export const MAX_VISITS = 7;
/** Most shows with sessions kept, per day or per destination. */
const MAX_SHOWS_KEPT = 200;
/** Most sessions of one show in a day. */
export const MAX_SESSIONS = 20;
/** Sessions seen in the feed serve as « habituelles » this long. */
export const SEEN_SHOWS_MAX_DAYS = 30;

export interface FreeVisit {
  readonly dest: string;
  readonly id: string;
  readonly durationMin: number;
}

/** Most free visits kept, all parks together. */
export const MAX_FREE_VISITS = 200;

/** Largest group: two groups merged (« Finir la visite ensemble ») can reach it. */
export const MAX_GROUP_SIZE = 30;

export const DEFAULT_PROFILE: GroupProfile = {
  size: 4,
  children: [],
  smallestHeightCm: null,
  singleRiderOk: false,
  paBudgetEur: 0,
  pace: 'normal',
  stroller: false,
  lunch: { enabled: true, atMin: 12 * 60 + 30, durationMin: 45, mode: 'quick' },
  dinner: { enabled: false, atMin: 19 * 60, durationMin: 60, mode: 'quick' },
  startPark: 'dlp',
  emhAccess: false,
  easyAccess: false,
  priorityCard: false,
  escape: false,
  leaveAtMin: null,
  showArrival: 'advised',
};

export function emptyDay(now: number): DayProgress {
  return { dateKey: parkDateKey(now), done: [], skipped: [], lunchDone: false, dinnerDone: false, meals: {}, position: null, shows: [], paBookings: [], closedReports: {}, forcedDown: {}, easyAccess: null, manualShowtimes: {}, manualWaits: {}, manualHours: null, pauseUntil: null, openPause: null, escape: null, later: {}, log: [], groups: [], meeting: null };
}

export function defaultState(now: number): PersistedState {
  return {
    version: 1,
    profile: null,
    wishes: [],
    repeats: {},
    corrections: {},
    day: emptyDay(now),
    settings: { destination: DEFAULT_DESTINATION, source: 'auto', demoClock: null, useGps: false, reminders: false, groupName: '' },
    lastLive: null,
    saved: {},
    custom: [],
    catalogCache: null,
    freeVisits: [],
    visits: [],
    dayOf: {},
    seenShows: {},
    notes: {},
  };
}

const CATALOG_MAX_AGE_MS = 30 * 24 * 3_600_000;
const TIME_MIN = Date.UTC(2020, 0, 1);
const TIME_MAX = Date.UTC(2100, 0, 1);
const epoch = (v: unknown) => int(v, TIME_MIN, TIME_MAX);

const MEAL_MODES = ['free', 'picnic', 'quick', 'table'] as const satisfies readonly MealMode[];
/** Preferred start bounds (minutes after midnight). */
export const MEAL_WINDOWS: Readonly<Record<MealSlot, readonly [number, number]>> = { lunch: [10 * 60, 16 * 60], dinner: [16 * 60 + 30, 22 * 60 + 30] };

/** A meal preference; `fallbackMode` reads older profiles that had no mode (a break in place). */
function parseMeal(v: unknown, slot: MealSlot, fallbackMode: MealMode): MealPref | null {
  if (!isRecord(v)) return null;
  const enabled = bool(v.enabled);
  const atMin = int(v.atMin, MEAL_WINDOWS[slot][0], MEAL_WINDOWS[slot][1]);
  const durationMin = int(v.durationMin, 15, 150);
  const mode = v.mode === undefined ? fallbackMode : oneOf(v.mode, MEAL_MODES);
  return enabled === null || atMin === null || durationMin === null || !mode ? null : { enabled, atMin, durationMin, mode };
}

/** Leaving time bounds (minutes after midnight). */
export const LEAVE_WINDOW: readonly [number, number] = [10 * 60, 23 * 60 + 59];

export function parseProfile(v: unknown): GroupProfile | null {
  if (!isRecord(v) || !isRecord(v.lunch)) return null;
  const size = int(v.size, 1, MAX_GROUP_SIZE);
  const oldSmallest = v.smallestHeightCm === null || v.smallestHeightCm === undefined ? null : int(v.smallestHeightCm, 60, 220);
  if (v.smallestHeightCm !== null && v.smallestHeightCm !== undefined && oldSmallest === null) return null;
  // Absent before v0.30: the smallest child only.
  const children = v.children === undefined ? (oldSmallest === null ? [] : [{ name: null, heightCm: oldSmallest }]) : parseChildren(v.children);
  if (!children) return null;
  const smallest = smallestOf(children);
  const singleRiderOk = bool(v.singleRiderOk);
  const paBudgetEur = num(v.paBudgetEur, 0, 1000);
  const pace = oneOf(v.pace, ['slow', 'normal', 'fast'] as const satisfies readonly Pace[]);
  const stroller = bool(v.stroller);
  // Profiles before v0.5 had a lunch break without mode, and no dinner.
  const lunch = parseMeal(v.lunch, 'lunch', 'free');
  const dinner = v.dinner === undefined ? DEFAULT_PROFILE.dinner : parseMeal(v.dinner, 'dinner', 'quick');
  const startPark = safeId(v.startPark);
  // Absent in profiles saved by v0.1: defaults to no access.
  const emhAccess = v.emhAccess === undefined ? false : bool(v.emhAccess);
  // Absent before v0.3: no Carte Facilité.
  const easyAccess = v.easyAccess === undefined ? false : bool(v.easyAccess);
  // Absent before v0.31: no Carte de Priorité. One card per group: the Carte de Priorité wins.
  const priorityCard = v.priorityCard === undefined ? false : bool(v.priorityCard);
  if (emhAccess === null || easyAccess === null || priorityCard === null) return null;
  if (size === null || children.length > size || singleRiderOk === null || paBudgetEur === null) return null;
  if (!pace || stroller === null || !lunch || !dinner || !startPark) return null;
  // Before v0.30, a height « des grands » (absent before v0.17: no escapade). Only with a child.
  const escape = children.length > 0 && (v.escape === undefined ? typeof v.bigHeightCm === 'number' && smallest !== null && v.bigHeightCm > smallest : v.escape === true);
  if (v.escape !== undefined && typeof v.escape !== 'boolean') return null;
  // Absent before v0.22: until closing, and the park's advice before a show.
  const leaveAtMin = v.leaveAtMin === undefined || v.leaveAtMin === null ? null : int(v.leaveAtMin, LEAVE_WINDOW[0], LEAVE_WINDOW[1]);
  if (leaveAtMin === null && v.leaveAtMin !== undefined && v.leaveAtMin !== null) return null;
  const showArrival = v.showArrival === undefined ? 'advised' : oneOf(v.showArrival, ['advised', 'just'] as const);
  if (!showArrival) return null;
  return { size, children, smallestHeightCm: smallest, singleRiderOk, paBudgetEur, pace, stroller, lunch, dinner, startPark, emhAccess, easyAccess: easyAccess && !priorityCard, priorityCard, escape, leaveAtMin, showArrival };
}

/** Children as stored: a height in range each, a cleaned first name or null; at most 8. */
function parseChildren(v: unknown): Child[] | null {
  if (!Array.isArray(v) || v.length > MAX_CHILDREN) return null;
  const out: Child[] = [];
  for (const c of v) {
    if (!isRecord(c)) return null;
    const heightCm = int(c.heightCm, CHILD_HEIGHT_RANGE[0], CHILD_HEIGHT_RANGE[1]);
    if (heightCm === null) return null;
    if (c.name !== null && c.name !== undefined && typeof c.name !== 'string') return null;
    out.push({ name: cleanChildName(c.name), heightCm });
  }
  return out;
}

function parseIdList(v: unknown, max = 300): string[] {
  const out: string[] = [];
  for (const x of arr(v, max) ?? []) {
    const id = safeId(x);
    if (id && !out.includes(id)) out.push(id);
  }
  return out;
}

/** Ids in order, repeats kept (a ride done twice appears twice). */
function parseIdSequence(v: unknown, max = 300): string[] {
  const out: string[] = [];
  for (const x of arr(v, max) ?? []) {
    const id = safeId(x);
    if (id) out.push(id);
  }
  return out;
}

function parseRepeats(v: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!isRecord(v)) return out;
  for (const [k, val] of Object.entries(v).slice(0, 300)) {
    const id = safeId(k);
    const n = int(val, 2, MAX_REPEATS);
    if (id && n !== null) out[id] = n;
  }
  return out;
}

function parseShowtimes(v: unknown): Record<string, number[]> {
  const out: Record<string, number[]> = {};
  if (!isRecord(v)) return out;
  for (const [k, list] of Object.entries(v).slice(0, 200)) {
    const id = safeId(k);
    if (!id) continue;
    const times = [...new Set((arr(list, 30) ?? []).map(epoch).filter((t): t is number => t !== null))].sort((a, b) => a - b);
    if (times.length > 0) out[id] = times;
  }
  return out;
}

function parseWaits(v: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!isRecord(v)) return out;
  for (const [k, w] of Object.entries(v).slice(0, 300)) {
    const id = safeId(k);
    const n = int(w, 0, 300);
    if (id && n !== null) out[id] = n;
  }
  return out;
}

function parseWindow(v: unknown): { open: number; close: number } | null {
  if (!isRecord(v)) return null;
  const open = epoch(v.open);
  const close = epoch(v.close);
  return open !== null && close !== null && close > open ? { open, close } : null;
}

function parseWishes(v: unknown): Array<[string, Priority]> {
  const wishes: Array<[string, Priority]> = [];
  for (const w of arr(v, 300) ?? []) {
    if (!Array.isArray(w)) continue;
    const id = safeId(w[0]);
    const p = oneOf(w[1], ['must', 'nice'] as const);
    if (id && p && !wishes.some(([x]) => x === id)) wishes.push([id, p]);
  }
  return wishes;
}

function parseSaved(v: unknown): Record<string, SavedList> {
  const out: Record<string, SavedList> = {};
  if (!isRecord(v)) return out;
  for (const [k, list] of Object.entries(v).slice(0, 20)) {
    const dest = oneOf(k, DESTINATION_IDS);
    if (dest && isRecord(list)) out[dest] = { wishes: parseWishes(list.wishes), repeats: parseRepeats(list.repeats) };
  }
  return out;
}

function parseCustom(v: unknown): CustomPlace[] {
  const out: CustomPlace[] = [];
  for (const c of arr(v, 200) ?? []) {
    if (!isRecord(c)) continue;
    const dest = oneOf(c.dest, DESTINATION_IDS);
    const id = safeId(c.id);
    const name = str(c.name, 80);
    const kind = oneOf(c.kind, ['ride', 'show'] as const);
    const durationMin = int(c.durationMin, 1, 180);
    if (dest && id && id.startsWith('custom-') && name && kind && durationMin !== null && !out.some((x) => x.id === id)) out.push({ dest, id, name, kind, durationMin });
  }
  return out;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const minuteOfDay = (v: unknown) => int(v, 0, 24 * 60 - 1);

/** Sorted, distinct minutes of the day, bounded; null when the value is not a list of them. */
function parseMins(v: unknown): number[] | null {
  const list = arr(v, MAX_SESSIONS);
  if (!list) return null;
  const out: number[] = [];
  for (const m of list) {
    const x = minuteOfDay(m);
    if (x === null) return null;
    if (!out.includes(x)) out.push(x);
  }
  return out.sort((a, b) => a - b);
}

/** A prepared day, dropped once over. Older versions stored one visit, without parks or shows. */
function parseVisit(v: unknown, now: number): PlannedVisit | null {
  if (!isRecord(v)) return null;
  const dest = oneOf(v.dest, DESTINATION_IDS);
  const dateKey = typeof v.dateKey === 'string' && DATE_RE.test(v.dateKey) ? v.dateKey : null;
  const startPark = v.startPark === null ? null : safeId(v.startPark);
  const advised = v.advised === null ? null : safeId(v.advised);
  if (!dest || !dateKey || dateKey < parkDateKey(now) || (v.startPark !== null && !startPark) || (v.advised !== null && !advised) || typeof v.started !== 'boolean') return null;
  const parks: string[] = [];
  for (const p of v.parks === undefined ? [] : (arr(v.parks, 8) ?? [null])) {
    const id = safeId(p);
    if (!id) return null;
    if (!parks.includes(id)) parks.push(id);
  }
  const shows: Record<string, number> = {};
  if (v.shows !== undefined) {
    if (!isRecord(v.shows) || Object.keys(v.shows).length > MAX_SHOWS_KEPT) return null;
    for (const [k, m] of Object.entries(v.shows)) {
      const id = safeId(k);
      const at = minuteOfDay(m);
      if (!id || at === null) return null;
      shows[id] = at;
    }
  }
  const sessions: Record<string, number[]> = {};
  if (v.sessions !== undefined) {
    if (!isRecord(v.sessions) || Object.keys(v.sessions).length > MAX_SHOWS_KEPT) return null;
    for (const [k, list] of Object.entries(v.sessions)) {
      const id = safeId(k);
      const mins = parseMins(list);
      if (!id || !mins) return null;
      if (mins.length > 0) sessions[id] = mins;
    }
  }
  const applied = v.applied === undefined ? false : v.applied;
  if (typeof applied !== 'boolean') return null;
  const style = v.style === undefined || v.style === null ? null : oneOf(v.style, VISIT_STYLES);
  if (style === null && v.style !== undefined && v.style !== null) return null;
  return { dest, dateKey, startPark, advised, started: v.started, parks, shows, sessions, applied, style };
}

/** Prepared days still to come, one per destination and date, by date. */
function parseVisits(list: unknown, single: unknown, now: number): PlannedVisit[] {
  const out: PlannedVisit[] = [];
  for (const v of [...(arr(list, MAX_VISITS) ?? []), ...(single === undefined || single === null ? [] : [single])]) {
    const x = parseVisit(v, now);
    if (x && !out.some((o) => o.dest === x.dest && o.dateKey === x.dateKey)) out.push(x);
  }
  return out.sort((a, b) => a.dateKey.localeCompare(b.dateKey)).slice(0, MAX_VISITS);
}

/** Places moved to another prepared day: date, or '*' (every day of its park). */
function parseDayOf(v: unknown): Record<string, Record<string, string>> {
  const out: Record<string, Record<string, string>> = {};
  if (!isRecord(v)) return out;
  for (const [d, map] of Object.entries(v)) {
    const dest = oneOf(d, DESTINATION_IDS);
    if (!dest || !isRecord(map)) continue;
    const m: Record<string, string> = {};
    for (const [k, day] of Object.entries(map).slice(0, MAX_SHOWS_KEPT * 2)) {
      const id = safeId(k);
      if (id && typeof day === 'string' && (day === '*' || DATE_RE.test(day))) m[id] = day;
    }
    out[dest] = m;
  }
  return out;
}

/** Sessions seen in the feed, kept 30 days. */
function parseSeenShows(v: unknown, now: number): Record<string, Record<string, SeenSessions>> {
  const out: Record<string, Record<string, SeenSessions>> = {};
  if (!isRecord(v)) return out;
  const oldest = parkDateKey(now - SEEN_SHOWS_MAX_DAYS * 24 * 3_600_000);
  for (const [d, map] of Object.entries(v)) {
    const dest = oneOf(d, DESTINATION_IDS);
    if (!dest || !isRecord(map)) continue;
    const m: Record<string, SeenSessions> = {};
    for (const [k, s] of Object.entries(map).slice(0, MAX_SHOWS_KEPT)) {
      const id = safeId(k);
      if (!id || !isRecord(s) || typeof s.dateKey !== 'string' || !DATE_RE.test(s.dateKey) || s.dateKey < oldest) continue;
      const mins = parseMins(s.mins);
      if (mins && mins.length > 0) m[id] = { dateKey: s.dateKey, mins };
    }
    out[dest] = m;
  }
  return out;
}

function parseFreeVisits(v: unknown): FreeVisit[] {
  const out: FreeVisit[] = [];
  for (const c of arr(v, MAX_FREE_VISITS) ?? []) {
    if (!isRecord(c)) continue;
    const dest = oneOf(c.dest, DESTINATION_IDS);
    const id = safeId(c.id);
    const durationMin = int(c.durationMin, 5, 180);
    if (dest && id && durationMin !== null && !out.some((x) => x.dest === dest && x.id === id)) out.push({ dest, id, durationMin });
  }
  return out;
}

function parseParkInfo(v: unknown): ParkInfo | null {
  if (!isRecord(v) || !isRecord(v.entrance)) return null;
  const id = safeId(v.id);
  const name = str(v.name, 120);
  const short = str(v.short, 120);
  const lat = num(v.entrance.lat, -90, 90);
  const lon = num(v.entrance.lon, -180, 180);
  const color = int(v.color, 0, 20);
  return id && name && short && lat !== null && lon !== null && color !== null ? { id, name, short, entrance: { lat, lon }, color } : null;
}

function parseParks(v: unknown): ParkInfo[] | null {
  const list = arr(v, 10);
  if (!list || list.length === 0) return null;
  const parks = list.map(parseParkInfo);
  return parks.every((p): p is ParkInfo => p !== null) && new Set(parks.map((p) => p.id)).size === parks.length ? parks : null;
}

function parsePlace(v: unknown, parkIds: ReadonlySet<string>): Place | null {
  if (!isRecord(v)) return null;
  const id = safeId(v.id);
  const name = str(v.name, 120);
  const park = typeof v.park === 'string' && parkIds.has(v.park) ? v.park : null;
  const land = str(v.land, 120);
  const lat = num(v.lat, -90, 90);
  const lon = num(v.lon, -180, 180);
  const durationMin = int(v.durationMin, 1, 180);
  if (!id || !name || !park || !land || lat === null || lon === null || durationMin === null) return null;
  if (v.kind === 'ride') {
    const minHeightCm = int(v.minHeightCm, 0, 220);
    const singleRider = bool(v.singleRider);
    const premierAccess = bool(v.premierAccess);
    const intensity = v.intensity === 1 || v.intensity === 2 || v.intensity === 3 ? v.intensity : null;
    if (minHeightCm === null || singleRider === null || premierAccess === null || intensity === null) return null;
    return { kind: 'ride', id, name, park, land, lat, lon, durationMin, minHeightCm, singleRider, premierAccess, intensity };
  }
  if (v.kind === 'show' && isRecord(v.arriveBeforeMin)) {
    const low = int(v.arriveBeforeMin.low, 0, 120);
    const mid = int(v.arriveBeforeMin.mid, 0, 120);
    const high = int(v.arriveBeforeMin.high, 0, 120);
    if (low === null || mid === null || high === null) return null;
    return { kind: 'show', id, name, park, land, lat, lon, durationMin, arriveBeforeMin: { low, mid, high } };
  }
  return null;
}

/** Cached live catalogue: validated like any untrusted input, dropped after 30 days. */
export function parseCatalogCache(v: unknown, now: number): CatalogCache | null {
  if (!isRecord(v)) return null;
  const dest = oneOf(v.dest, DESTINATION_IDS);
  const fetchedAt = epoch(v.fetchedAt);
  const parks = parseParks(v.parks);
  if (!dest || fetchedAt === null || now - fetchedAt > CATALOG_MAX_AGE_MS || !parks) return null;
  const ids = new Set(parks.map((p) => p.id));
  const places: Place[] = [];
  for (const p of arr(v.places, 600) ?? []) {
    const place = parsePlace(p, ids);
    if (place && !places.some((x) => x.id === place.id)) places.push(place);
  }
  return places.length > 0 ? { dest, fetchedAt, places, parks } : null;
}

function parseMealPicks(v: unknown): Partial<Record<MealSlot, MealPick>> {
  const out: Partial<Record<MealSlot, MealPick>> = {};
  if (!isRecord(v)) return out;
  for (const slot of ['lunch', 'dinner'] as const) {
    const m = v[slot];
    if (!isRecord(m)) continue;
    const placeId = m.placeId === null ? null : safeId(m.placeId);
    const reservationAt = m.reservationAt === null ? null : epoch(m.reservationAt);
    if ((m.placeId === null || placeId) && (m.reservationAt === null || reservationAt !== null)) out[slot] = { placeId, reservationAt };
  }
  return out;
}

function parseEasyAccess(v: unknown): EasyAccessReservation | null {
  if (!isRecord(v)) return null;
  const rideId = safeId(v.rideId);
  const returnAt = epoch(v.returnAt);
  return rideId && returnAt !== null ? { rideId, returnAt } : null;
}

function parseEpochMap(v: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!isRecord(v)) return out;
  for (const [k, val] of Object.entries(v).slice(0, 300)) {
    const id = safeId(k);
    const t = epoch(val);
    if (id && t !== null) out[id] = t;
  }
  return out;
}

function parsePosition(v: unknown): (Position & { key: string }) | null {
  if (!isRecord(v)) return null;
  const lat = num(v.lat, -90, 90);
  const lon = num(v.lon, -180, 180);
  const park = safeId(v.park);
  const key = safeId(v.key);
  return lat !== null && lon !== null && park && key ? { lat, lon, park, key } : null;
}

function parseDay(v: unknown, now: number): DayProgress {
  const today = parkDateKey(now);
  if (!isRecord(v) || v.dateKey !== today) return emptyDay(now);
  const shows: ShowPick[] = [];
  for (const s of arr(v.shows, 20) ?? []) {
    if (!isRecord(s)) continue;
    const showId = safeId(s.showId);
    const start = epoch(s.start);
    if (showId && start !== null && !shows.some((x) => x.showId === showId)) shows.push({ showId, start });
  }
  const paBookings: PaBooking[] = [];
  for (const b of arr(v.paBookings, 30) ?? []) {
    if (!isRecord(b)) continue;
    const attractionId = safeId(b.attractionId);
    const returnStart = epoch(b.returnStart);
    const returnEnd = epoch(b.returnEnd);
    const priceCents = int(b.priceCents, 0, 100_000);
    if (attractionId && returnStart !== null && returnEnd !== null && returnEnd > returnStart && priceCents !== null) {
      paBookings.push(b.used === true ? { attractionId, returnStart, returnEnd, priceCents, used: true } : { attractionId, returnStart, returnEnd, priceCents });
    }
  }
  return {
    dateKey: today,
    done: parseIdSequence(v.done),
    skipped: parseIdList(v.skipped),
    lunchDone: bool(v.lunchDone) ?? false,
    dinnerDone: bool(v.dinnerDone) ?? false,
    meals: parseMealPicks(v.meals),
    position: parsePosition(v.position),
    shows,
    paBookings,
    closedReports: parseEpochMap(v.closedReports),
    forcedDown: parseEpochMap(v.forcedDown),
    easyAccess: parseEasyAccess(v.easyAccess),
    manualShowtimes: parseShowtimes(v.manualShowtimes),
    manualWaits: parseWaits(v.manualWaits),
    manualHours: parseWindow(v.manualHours),
    pauseUntil: epoch(v.pauseUntil),
    openPause: parseOpenPause(v.openPause),
    escape: parseEscape(v.escape),
    later: parseEpochMap(v.later),
    log: parseLog(v.log),
    groups: (arr(v.groups, MAX_GROUPS) ?? []).map(parseStoredStatus).filter((g): g is GroupStatus => g !== null),
    meeting: parseStoredMeeting(v.meeting),
  };
}

function parseOpenPause(v: unknown): OpenPause | null {
  if (!isRecord(v)) return null;
  const since = epoch(v.since);
  const kind = oneOf(v.kind, PAUSE_KINDS);
  const planned = (arr(v.planned, 200) ?? []).map((x) => safeId(x)).filter((x): x is string => x !== null);
  return since !== null && kind ? { since, kind, planned } : null;
}

function parseEscape(v: unknown): Escape | null {
  if (!isRecord(v)) return null;
  const rideId = safeId(v.rideId);
  const name = str(v.name, 80);
  const since = epoch(v.since);
  const returnAt = epoch(v.returnAt);
  const meet = v.meet === null ? null : str(v.meet, 80);
  const waitMin = int(v.waitMin, 0, 600);
  const walkMin = int(v.walkMin, 0, 240);
  if (!rideId || !name || since === null || returnAt === null || returnAt < since || (v.meet !== null && meet === null) || waitMin === null || walkMin === null) return null;
  // Absent before v0.22: one ride, off when back (no chaining).
  const offAt = v.offAt === undefined ? returnAt : epoch(v.offAt);
  if (offAt === null || offAt < since || offAt > returnAt) return null;
  const before: Array<Escape['before'][number]> = [];
  for (const b of arr(v.before, ESCAPE_MAX_RIDES - 1) ?? []) {
    if (!isRecord(b)) return null;
    const id = safeId(b.id);
    const n = str(b.name, 80);
    const w = int(b.waitMin, 0, 600);
    if (!id || !n || w === null) return null;
    before.push({ id, name: n, waitMin: w });
  }
  if (v.before !== undefined && !Array.isArray(v.before)) return null;
  // Absent before v0.30: « les grands », no height limit kept.
  const who = v.who === undefined || v.who === null ? null : str(v.who, 120);
  const limitCm = v.limitCm === undefined || v.limitCm === null ? null : int(v.limitCm, 60, 220);
  if ((v.who !== undefined && v.who !== null && who === null) || (v.limitCm !== undefined && v.limitCm !== null && limitCm === null)) return null;
  return { rideId, name, since, returnAt, meet, waitMin, walkMin, offAt, before, who, limitCm };
}

function parseLog(v: unknown): LogEntry[] {
  const out: LogEntry[] = [];
  for (const e of arr(v, LOG_MAX) ?? []) {
    if (!isRecord(e)) continue;
    const id = safeId(e.id);
    const kind = oneOf(e.kind, LOG_KINDS);
    const name = str(e.name, 80);
    const at = epoch(e.at);
    const waitMin = int(e.waitMin, 0, 600);
    const walkMin = int(e.walkMin, 0, 240);
    if (id && kind && name && at !== null && waitMin !== null && walkMin !== null) out.push({ id, kind, name, at, waitMin, walkMin, park: safeId(e.park) });
  }
  return out;
}

function parseCorrections(v: unknown): Record<string, WaitCorrection> {
  const out: Record<string, WaitCorrection> = {};
  if (!isRecord(v)) return out;
  for (const [k, c] of Object.entries(v).slice(0, 300)) {
    const id = safeId(k);
    if (!id || !isRecord(c)) continue;
    const ratio = num(c.ratio, 0.4, 1.5);
    const samples = int(c.samples, 1, 20);
    if (ratio !== null && samples !== null) out[id] = { ratio, samples };
  }
  return out;
}

function parseSettings(v: unknown): Settings {
  const d: Settings = { destination: DEFAULT_DESTINATION, source: 'auto', demoClock: null, useGps: false, reminders: false, groupName: '' };
  if (!isRecord(v)) return d;
  let demoClock: DemoClock | null = null;
  if (isRecord(v.demoClock)) {
    const base = epoch(v.demoClock.base);
    const realBase = epoch(v.demoClock.realBase);
    const speed = v.demoClock.speed === 1 || v.demoClock.speed === 10 || v.demoClock.speed === 60 ? v.demoClock.speed : null;
    if (base !== null && realBase !== null && speed !== null) demoClock = { base, realBase, speed };
  }
  return {
    destination: oneOf(v.destination, DESTINATION_IDS) ?? DEFAULT_DESTINATION,
    source: oneOf(v.source, ['auto', 'demo'] as const) ?? 'auto',
    demoClock,
    useGps: bool(v.useGps) ?? false,
    groupName: typeof v.groupName === 'string' && cleanGroupName(v.groupName) === v.groupName ? v.groupName : '',
    reminders: bool(v.reminders) ?? false,
  };
}

function parseLiveAttraction(v: unknown): LiveAttraction | null {
  if (!isRecord(v)) return null;
  const status = oneOf(v.status, ['OPERATING', 'DOWN', 'CLOSED', 'REFURBISHMENT'] as const);
  if (!status) return null;
  const wait = (x: unknown) => (x === null ? null : int(x, 0, 600));
  let pa: LiveAttraction['pa'] = null;
  if (isRecord(v.pa)) {
    const state = oneOf(v.pa.state, ['AVAILABLE', 'TEMP_FULL', 'FINISHED'] as const);
    if (state) {
      pa = {
        state,
        priceCents: v.pa.priceCents === null ? null : int(v.pa.priceCents, 0, 100_000),
        returnStart: v.pa.returnStart === null ? null : epoch(v.pa.returnStart),
        returnEnd: v.pa.returnEnd === null ? null : epoch(v.pa.returnEnd),
      };
    }
  }
  return { status, standby: wait(v.standby), singleRider: wait(v.singleRider), pa };
}

/** Only a live snapshot of the current day is kept (offline fallback). */
export function parseSnapshot(v: unknown, now: number): LiveSnapshot | null {
  if (!isRecord(v) || v.source !== 'live' || !isRecord(v.attractions) || !isRecord(v.showtimes) || !isRecord(v.hours)) return null;
  const parks = parseParks(v.parks);
  if (!parks) return null;
  const fetchedAt = epoch(v.fetchedAt);
  if (fetchedAt === null || parkDateKey(fetchedAt) !== parkDateKey(now)) return null;
  const attractions: Record<string, LiveAttraction> = {};
  for (const [k, a] of Object.entries(v.attractions).slice(0, 500)) {
    const id = safeId(k);
    const parsed = parseLiveAttraction(a);
    if (id && parsed) attractions[id] = parsed;
  }
  const showtimes: Record<string, number[]> = {};
  for (const [k, list] of Object.entries(v.showtimes).slice(0, 200)) {
    const id = safeId(k);
    if (!id) continue;
    showtimes[id] = (arr(list, 50) ?? []).map(epoch).filter((t): t is number => t !== null);
  }
  const hours: Record<ParkId, ParkHours> = {};
  for (const { id: park } of parks) {
    const h = v.hours[park];
    const open = isRecord(h) ? epoch(h.open) : null;
    const close = isRecord(h) ? epoch(h.close) : null;
    if (open === null || close === null || close <= open) return null;
    let emh: ParkHours['emh'] = null;
    if (isRecord(h) && isRecord(h.emh)) {
      const eo = epoch(h.emh.open);
      const ec = epoch(h.emh.close);
      if (eo !== null && ec !== null && ec > eo) emh = { open: eo, close: ec };
    }
    hours[park] = { open, close, emh };
  }
  return { source: 'live', fetchedAt, parks, attractions, showtimes, hours };
}

export function loadState(storage: StorageLike, now: number): PersistedState {
  let raw: string | null;
  try {
    raw = storage.getItem(STORAGE_KEY);
  } catch {
    return defaultState(now);
  }
  if (!raw || raw.length > MAX_BYTES) return defaultState(now);
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return defaultState(now);
  }
  if (!isRecord(json) || json.version !== 1) return defaultState(now);
  return {
    version: 1,
    profile: parseProfile(json.profile),
    wishes: parseWishes(json.wishes),
    repeats: parseRepeats(json.repeats),
    corrections: parseCorrections(json.corrections),
    day: parseDay(json.day, now),
    settings: parseSettings(json.settings),
    lastLive: parseSnapshot(json.lastLive, now),
    saved: parseSaved(json.saved),
    custom: parseCustom(json.custom),
    catalogCache: parseCatalogCache(json.catalogCache, now),
    freeVisits: parseFreeVisits(json.freeVisits),
    visits: parseVisits(json.visits, json.visit, now),
    dayOf: parseDayOf(json.dayOf),
    seenShows: parseSeenShows(json.seenShows, now),
    notes: parseNotes(json.notes),
  };
}

export function saveState(storage: StorageLike, state: PersistedState): boolean {
  try {
    const raw = JSON.stringify(state);
    if (raw.length > MAX_BYTES) return false;
    storage.setItem(STORAGE_KEY, raw);
    return true;
  } catch {
    return false;
  }
}
