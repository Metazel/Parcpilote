import type { ListCategory } from '../domain/rideFacts';
import { LIST_FOLDS_KEY } from '../state/storage';

/**
 * Ma liste is cut, park by park, into attractions, character meets, and shows. Each sub-list
 * folds; the choice is kept on the phone so that coming back to the tab finds it as it was.
 * By default only the first sub-list of a park is open (its attractions, if any): the visitor
 * works through one sub-list at a time.
 */

export type ListFolds = Readonly<Record<string, boolean>>;

const FOLD_KEY = /^[a-z0-9_-]{1,40}:(ride|meet|show)$/;
const MAX_FOLDS = 60;

export function foldKey(park: string, cat: ListCategory): string {
  return `${park}:${cat}`;
}

/** Reads the stored folds; anything unexpected is dropped. */
export function parseFolds(raw: string | null): ListFolds {
  if (raw === null || raw.length > 4096) return {};
  let v: unknown;
  try {
    v = JSON.parse(raw);
  } catch {
    return {};
  }
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return {};
  const out: Record<string, boolean> = {};
  for (const [k, open] of Object.entries(v as Record<string, unknown>).slice(0, MAX_FOLDS)) {
    if (FOLD_KEY.test(k) && typeof open === 'boolean') out[k] = open;
  }
  return out;
}

/** `first`: the park's first sub-list shown (attractions, or shows in a park made of shows). */
export function foldOpen(folds: ListFolds, park: string, cat: ListCategory, first: ListCategory): boolean {
  return folds[foldKey(park, cat)] ?? cat === first;
}

export function withFold(folds: ListFolds, park: string, cat: ListCategory, open: boolean): ListFolds {
  const next = { ...folds, [foldKey(park, cat)]: open };
  const keys = Object.keys(next);
  // Oldest choices go first when too many parks were visited.
  return keys.length > MAX_FOLDS ? Object.fromEntries(keys.slice(-MAX_FOLDS).map((k) => [k, next[k]!])) : next;
}

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export function readFolds(store: Pick<Storage, 'getItem'> | null = storage()): ListFolds {
  try {
    return parseFolds(store?.getItem(LIST_FOLDS_KEY) ?? null);
  } catch {
    return {};
  }
}

export function saveFolds(folds: ListFolds, store: Pick<Storage, 'setItem'> | null = storage()): void {
  try {
    store?.setItem(LIST_FOLDS_KEY, JSON.stringify(folds));
  } catch {
    // Full or blocked storage: the folds simply reset next time.
  }
}
