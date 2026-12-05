import { MAX_REPEATS } from '../domain/planner';
import type { Priority } from '../domain/types';
import { DESTINATION_IDS, type DestinationId } from './destinations';
import { safeId } from './validate';

/**
 * A wish list passed from one phone to another as a link. Everything sits in the part of the
 * address after « # », which browsers never send to the site: no server, no account, nothing
 * stored elsewhere. Only the park and attraction identifiers travel, never names or people.
 * The receiving phone validates every value and asks before changing anything.
 */

export const SHARE_PREFIX = '#liste=';
const VERSION = '1';
export const SHARE_MAX_WISHES = 150;
const MAX_HASH = 9000;

export interface SharedList {
  readonly dest: DestinationId;
  readonly wishes: ReadonlyArray<readonly [string, Priority]>;
  readonly repeats: Readonly<Record<string, number>>;
}

/** Visitor-added places only exist on the phone that created them: they are not shared. */
function shareable(id: string): boolean {
  return !id.startsWith('custom-');
}

/** `#liste=1~dlp~dlp-peter-pan!m*2,dlp-buzz!n`: '~', '!', '*' and ',' never occur in identifiers. */
export function encodeShare(list: SharedList): string {
  const entries = list.wishes
    .filter(([id]) => shareable(id) && safeId(id) === id)
    .slice(0, SHARE_MAX_WISHES)
    .map(([id, p]) => {
      const n = list.repeats[id];
      return `${id}!${p === 'must' ? 'm' : 'n'}${n && n > 1 ? `*${Math.min(n, MAX_REPEATS)}` : ''}`;
    });
  return `${SHARE_PREFIX}${VERSION}~${list.dest}~${entries.join(',')}`;
}

/** Full link to send, on the address the app was opened from. */
export function shareLink(base: string, list: SharedList): string {
  return `${base.split('#')[0]}${encodeShare(list)}`;
}

/**
 * Reads a shared list from an address fragment; null when absent or unreadable.
 * Unknown parks, malformed identifiers and duplicates are rejected; sizes are bounded.
 */
export function parseShare(hash: string): SharedList | null {
  if (!hash.startsWith(SHARE_PREFIX) || hash.length > MAX_HASH) return null;
  let body: string;
  try {
    body = decodeURIComponent(hash.slice(SHARE_PREFIX.length));
  } catch {
    return null;
  }
  const parts = body.split('~');
  if (parts.length !== 3 || parts[0] !== VERSION) return null;
  const dest = (DESTINATION_IDS as readonly string[]).includes(parts[1]!) ? (parts[1] as DestinationId) : null;
  if (!dest) return null;
  const wishes: Array<[string, Priority]> = [];
  const repeats: Record<string, number> = {};
  const raw = parts[2] ? parts[2].split(',') : [];
  if (raw.length > SHARE_MAX_WISHES) return null;
  for (const entry of raw) {
    const m = new RegExp(`^([^!*]+)!([mn])(?:\\*([2-${MAX_REPEATS}]))?$`).exec(entry);
    if (!m) return null;
    const id = safeId(m[1]!);
    if (!id || !shareable(id) || wishes.some(([w]) => w === id)) return null;
    wishes.push([id, m[2] === 'm' ? 'must' : 'nice']);
    if (m[3]) repeats[id] = Number(m[3]);
  }
  if (wishes.length === 0) return null;
  return { dest, wishes, repeats };
}
