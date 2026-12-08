import { haversineM } from '../domain/geo';
import { MINUTE } from '../domain/time';
import type { GeoPoint } from '../domain/types';
import { DESTINATION_IDS, type DestinationId } from './destinations';
import { safeId } from './validate';

/**
 * Groups that split up in the park keep each other posted by message: « where we are » and
 * « let's meet there at that time » travel as links, after « # », through the phone's own apps.
 * No server and nothing automatic: each message is sent by a person, read by the other group's
 * phone, validated field by field, and shown with its age. Live location stays with the apps
 * families already use for it (choice of the owner, December 2026).
 */

export const GROUP_PREFIX = '#groupe=';
export const MEET_PREFIX = '#rdv=';
const VERSION = '1';
const MAX_HASH = 1200;
export const GROUP_NAME_MAX = 24;
export const PLACE_LABEL_MAX = 60;
export const MAX_GROUPS = 6;
/** Messages older than this are not taken (yesterday's, or forwarded much later). */
export const STATUS_MAX_AGE_MS = 12 * 60 * MINUTE;
/** A point further than this from the park is a mistake or a trap: dropped. */
const MAX_FROM_PARK_M = 5_000;
export const MEET_MIN_DURATION = 5;
export const MEET_MAX_DURATION = 240;

export interface SharedPlace {
  /** Place id on the sender's phone (attraction, restaurant), when it has one. */
  readonly id: string | null;
  readonly label: string;
  readonly lat: number;
  readonly lon: number;
}

export interface GroupStatus {
  readonly dest: DestinationId;
  readonly name: string;
  /** When the sender wrote the message. */
  readonly at: number;
  readonly place: SharedPlace;
  /** Their next step, when they have one. */
  readonly next: { readonly label: string; readonly at: number } | null;
}

export interface MeetingProposal {
  readonly dest: DestinationId;
  /** Group that proposes. */
  readonly from: string;
  readonly place: SharedPlace;
  readonly at: number;
  readonly minutes: number;
}

/** Text typed or received: no control, direction or separator characters, single spaces, capped. */
export function cleanLabel(raw: string, max: number): string {
  return raw
    .normalize('NFC')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2066-\u2069~<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max)
    .trim();
}

/** A group's name: letters, digits, spaces, apostrophes and dashes only. */
export function cleanGroupName(raw: string): string {
  return cleanLabel(raw.replace(/[^\p{L}\p{N} '’-]/gu, ''), GROUP_NAME_MAX);
}

const round4 = (n: number) => Math.round(n * 1e4) / 1e4;
const minuteOf = (t: number) => Math.round(t / MINUTE);

function enc(s: string): string {
  return encodeURIComponent(s);
}

function placeFields(p: SharedPlace): string[] {
  return [enc(cleanLabel(p.label, PLACE_LABEL_MAX)), `${round4(p.lat)},${round4(p.lon)}`, p.id && safeId(p.id) === p.id ? p.id : ''];
}

export function encodeStatus(s: GroupStatus): string {
  const next = s.next ? [enc(cleanLabel(s.next.label, PLACE_LABEL_MAX)), String(minuteOf(s.next.at))] : ['', ''];
  return `${GROUP_PREFIX}${VERSION}~${s.dest}~${enc(cleanGroupName(s.name))}~${minuteOf(s.at)}~${placeFields(s.place).join('~')}~${next.join('~')}`;
}

export function encodeMeeting(m: MeetingProposal): string {
  return `${MEET_PREFIX}${VERSION}~${m.dest}~${enc(cleanGroupName(m.from))}~${placeFields(m.place).join('~')}~${minuteOf(m.at)}~${m.minutes}`;
}

function fields(hash: string, prefix: string, count: number): string[] | null {
  if (!hash.startsWith(prefix) || hash.length > MAX_HASH) return null;
  const parts = hash.slice(prefix.length).split('~');
  if (parts.length !== count || parts[0] !== VERSION) return null;
  try {
    return parts.map((p) => decodeURIComponent(p));
  } catch {
    return null;
  }
}

/**
 * Where the park of a message is: a fixed point (tests), or a lookup by the message's own park,
 * so that a message for another park than the one on screen can still be checked and offered.
 */
export type ParkLocator = GeoPoint | null | ((dest: DestinationId) => GeoPoint | null);

function locate(park: ParkLocator, dest: DestinationId): GeoPoint | null {
  return typeof park === 'function' ? park(dest) : park;
}

function destOf(v: string): DestinationId | null {
  return (DESTINATION_IDS as readonly string[]).includes(v) ? (v as DestinationId) : null;
}

/** An instant in whole minutes since the epoch, within the bounds. */
function instant(v: string, min: number, max: number): number | null {
  if (!/^\d{7,9}$/.test(v)) return null;
  const t = Number(v) * MINUTE;
  return t >= min && t <= max ? t : null;
}

function point(v: string, park: GeoPoint | null): GeoPoint | null {
  const m = /^(-?\d{1,2}(?:\.\d{1,6})?),(-?\d{1,3}(?:\.\d{1,6})?)$/.exec(v);
  if (!m) return null;
  const lat = Number(m[1]);
  const lon = Number(m[2]);
  if (Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  if (park && haversineM(park, { lat, lon }) > MAX_FROM_PARK_M) return null;
  return { lat, lon };
}

function sharedPlace(label: string, at: string, id: string, park: GeoPoint | null): SharedPlace | null {
  const clean = cleanLabel(label, PLACE_LABEL_MAX);
  const p = point(at, park);
  if (!clean || clean !== label || !p) return null;
  const safe = id === '' ? null : safeId(id);
  if (id !== '' && !safe) return null;
  return { id: safe, label: clean, ...p };
}

/**
 * Reads « where we are » from an address fragment; null when absent, unreadable, too old,
 * farther than 5 km from its park (as `park` locates it), or tampered with.
 */
export function parseStatus(hash: string, now: number, park: ParkLocator): GroupStatus | null {
  const f = fields(hash, GROUP_PREFIX, 9);
  if (!f) return null;
  const [, d, name, at, label, pos, id, nextLabel, nextAt] = f as [string, string, string, string, string, string, string, string, string];
  const dest = destOf(d);
  const cleanName = cleanGroupName(name);
  const when = instant(at, now - STATUS_MAX_AGE_MS, now + 10 * MINUTE);
  const place = dest ? sharedPlace(label, pos, id, locate(park, dest)) : null;
  if (!dest || !cleanName || cleanName !== name || when === null || !place) return null;
  let next: GroupStatus['next'] = null;
  if (nextLabel !== '' || nextAt !== '') {
    const l = cleanLabel(nextLabel, PLACE_LABEL_MAX);
    const t = instant(nextAt, when - 60 * MINUTE, when + 16 * 60 * MINUTE);
    if (!l || l !== nextLabel || t === null) return null;
    next = { label: l, at: t };
  }
  return { dest, name: cleanName, at: when, place, next };
}

/** Reads a meeting proposal; null when absent, unreadable, already past or tampered with. */
export function parseMeeting(hash: string, now: number, park: ParkLocator): MeetingProposal | null {
  const f = fields(hash, MEET_PREFIX, 8);
  if (!f) return null;
  const [, d, from, label, pos, id, at, minutes] = f as [string, string, string, string, string, string, string, string];
  const dest = destOf(d);
  const cleanFrom = cleanGroupName(from);
  const when = instant(at, now, now + 16 * 60 * MINUTE);
  const place = dest ? sharedPlace(label, pos, id, locate(park, dest)) : null;
  const n = /^\d{1,3}$/.test(minutes) ? Number(minutes) : NaN;
  if (!dest || !cleanFrom || cleanFrom !== from || when === null || !place || !(n >= MEET_MIN_DURATION && n <= MEET_MAX_DURATION)) return null;
  return { dest, from: cleanFrom, place, at: when, minutes: n };
}

export function statusLink(base: string, s: GroupStatus): string {
  return `${base.split('#')[0]}${encodeStatus(s)}`;
}

export function meetingLink(base: string, m: MeetingProposal): string {
  return `${base.split('#')[0]}${encodeMeeting(m)}`;
}

// ---- kept on the phone (validated when read back) ------------------------------

/** A meeting in our own plan: where, when, for how long, and with whom. */
export interface Meeting {
  readonly place: SharedPlace;
  readonly at: number;
  readonly minutes: number;
  readonly with: string | null;
}

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function storedTime(v: unknown): number | null {
  return typeof v === 'number' && Number.isInteger(v) && v > Date.UTC(2020, 0, 1) && v < Date.UTC(2100, 0, 1) ? v : null;
}

export function parseStoredPlace(v: unknown): SharedPlace | null {
  if (!isObj(v) || typeof v.label !== 'string' || typeof v.lat !== 'number' || typeof v.lon !== 'number') return null;
  const label = cleanLabel(v.label, PLACE_LABEL_MAX);
  if (!label || label !== v.label || Math.abs(v.lat) > 90 || Math.abs(v.lon) > 180) return null;
  const id = v.id === null ? null : safeId(v.id);
  if (v.id !== null && !id) return null;
  return { id, label, lat: v.lat, lon: v.lon };
}

export function parseStoredStatus(v: unknown): GroupStatus | null {
  if (!isObj(v) || typeof v.name !== 'string') return null;
  const dest = typeof v.dest === 'string' ? destOf(v.dest) : null;
  const name = cleanGroupName(v.name);
  const at = storedTime(v.at);
  const place = parseStoredPlace(v.place);
  if (!dest || !name || name !== v.name || at === null || !place) return null;
  let next: GroupStatus['next'] = null;
  if (v.next !== null) {
    if (!isObj(v.next) || typeof v.next.label !== 'string') return null;
    const label = cleanLabel(v.next.label, PLACE_LABEL_MAX);
    const t = storedTime(v.next.at);
    if (!label || label !== v.next.label || t === null) return null;
    next = { label, at: t };
  }
  return { dest, name, at, place, next };
}

export function parseStoredMeeting(v: unknown): Meeting | null {
  if (!isObj(v)) return null;
  const place = parseStoredPlace(v.place);
  const at = storedTime(v.at);
  const minutes = typeof v.minutes === 'number' && Number.isInteger(v.minutes) && v.minutes >= MEET_MIN_DURATION && v.minutes <= MEET_MAX_DURATION ? v.minutes : null;
  const withName = v.with === null ? null : typeof v.with === 'string' ? cleanGroupName(v.with) : '';
  if (!place || at === null || minutes === null || withName === '' || (typeof v.with === 'string' && withName !== v.with)) return null;
  return { place, at, minutes, with: withName };
}
