import type { GameId } from './logic';

/** Best scores, kept on the phone only and validated when read back. */
export const SCORES_KEY = 'parcpilote:jeux';
const IDS: readonly GameId[] = ['tour', 'defense', 'enquete', 'quiestce', 'quisuisje', 'petitbac', 'nioui', 'cherche'];

export type Scores = Partial<Record<GameId, number>>;

export function loadScores(storage: Pick<Storage, 'getItem'>): Scores {
  try {
    const raw = storage.getItem(SCORES_KEY);
    if (!raw || raw.length > 500) return {};
    const v: unknown = JSON.parse(raw);
    if (typeof v !== 'object' || v === null || Array.isArray(v)) return {};
    const out: Scores = {};
    for (const id of IDS) {
      const n = (v as Record<string, unknown>)[id];
      if (typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= 99_999) out[id] = n;
    }
    return out;
  } catch {
    return {};
  }
}

/** Records a score; returns true when it beats the previous best. */
export function saveScore(storage: Pick<Storage, 'getItem' | 'setItem'>, id: GameId, score: number): boolean {
  const s = Math.max(0, Math.min(99_999, Math.round(score)));
  const all = loadScores(storage);
  if ((all[id] ?? -1) >= s) return false;
  try {
    storage.setItem(SCORES_KEY, JSON.stringify({ ...all, [id]: s }));
  } catch {
    // Storage full or blocked: the record is simply not kept.
  }
  return true;
}
