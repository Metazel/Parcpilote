/**
 * Several children in the group: who can do which ride, and who can go on an escapade.
 * Names are optional, typed by the family and kept on the phone only.
 */

export interface Child {
  /** First name or nickname, as typed by the family; null: « Enfant 1 », « Enfant 2 »… */
  readonly name: string | null;
  readonly heightCm: number;
}

export const MAX_CHILDREN = 8;
export const CHILD_NAME_MAX = 20;
export const CHILD_HEIGHT_RANGE: readonly [number, number] = [60, 220];

/** A typed first name, without control or direction characters; null when empty. */
export function cleanChildName(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  // eslint-disable-next-line no-control-regex
  const t = v.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]+/g, ' ').replace(/\s+/g, ' ').trim();
  return t.length === 0 ? null : t.slice(0, CHILD_NAME_MAX).trim();
}

export function childLabel(children: readonly Child[], i: number): string {
  return children[i]?.name ?? `Enfant ${i + 1}`;
}

/** « Léa », « Léa et Tom », « Léa, Tom et Zoé ». */
export function joinNames(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} et ${names[names.length - 1]}`;
}

export function smallestOf(children: readonly Child[]): number | null {
  return children.length === 0 ? null : Math.min(...children.map((c) => c.heightCm));
}

export interface WhoRides {
  /** Every child can go (or there is no child). */
  readonly all: boolean;
  /** No child can go: adults only. */
  readonly none: boolean;
  readonly can: readonly string[];
  readonly cannot: readonly string[];
  /** Can go, but with an adult (below the height to ride alone). */
  readonly withAdult: readonly string[];
}

/**
 * Who can do a ride, from its minimum height (null or 0: none) and the height to ride
 * without an adult. A child exactly at the minimum can go.
 */
export function whoRides(children: readonly Child[], minHeightCm: number | null, aloneHeightCm: number | null = null): WhoRides {
  const can: string[] = [];
  const cannot: string[] = [];
  const withAdult: string[] = [];
  children.forEach((c, i) => {
    const label = childLabel(children, i);
    if (minHeightCm !== null && minHeightCm > 0 && c.heightCm < minHeightCm) cannot.push(label);
    else {
      can.push(label);
      if (aloneHeightCm !== null && aloneHeightCm > 0 && c.heightCm < aloneHeightCm) withAdult.push(label);
    }
  });
  return { all: cannot.length === 0, none: children.length > 0 && can.length === 0, can, cannot, withAdult };
}

/** One line for Ma liste: who can do it, when not everyone can; null when all can. */
export function whoRidesText(w: WhoRides, escape: boolean): string | null {
  const alone = w.withAdult.length > 0 ? ` ${joinNames(w.withAdult)} : avec un adulte.` : '';
  if (w.all) return alone ? alone.trim() : null;
  if (w.none) return `Pas pour les enfants${escape ? ' : les adultes peuvent y aller en escapade' : ''}.`;
  return `Pour ${joinNames(w.can)}, pas pour ${joinNames(w.cannot)}${escape ? ' : en escapade' : ''}.${alone}`;
}

/** Children who can leave on an escapade: taller than the smallest one. */
export function escapeCandidates(children: readonly Child[]): number[] {
  const smallest = smallestOf(children);
  return children.map((c, i) => (smallest !== null && c.heightCm > smallest ? i : -1)).filter((i) => i >= 0);
}

/**
 * Height limit of an escapade: the smallest of the children who go (a ride must accept them
 * all); null when only adults go (no limit).
 */
export function escapeLimit(children: readonly Child[], going: readonly number[]): number | null {
  const heights = going.map((i) => children[i]?.heightCm).filter((h): h is number => h !== undefined);
  return heights.length === 0 ? null : Math.min(...heights);
}

/** Who goes, in words: « Tom et Léa », or « les adultes ». */
export function escapeWho(children: readonly Child[], going: readonly number[]): string {
  const names = going.filter((i) => children[i] !== undefined).map((i) => childLabel(children, i));
  return names.length === 0 ? 'les adultes' : joinNames(names);
}

/** The children of a profile; a profile built with only a smallest height counts as one child. */
export function childrenOf(p: { readonly children: readonly Child[]; readonly smallestHeightCm: number | null }): readonly Child[] {
  if (p.children.length > 0) return p.children;
  return p.smallestHeightCm === null ? [] : [{ name: null, heightCm: p.smallestHeightCm }];
}
