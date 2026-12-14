import { type WaitModel, parseWaitModel } from '../domain/waitModel';
import type { FetchFn } from './themeparks';

/** Device copy of a park's wait model. */
export const WAIT_MODEL_PREFIX = 'parcpilote:attente:';
/** The model is published weekly: the device copy is asked for again after this. */
export const WAIT_MODEL_REFRESH_MS = 7 * 24 * 3_600_000;

/** The wait model served by the site (static/attente/<parc>.json), or null (absent, invalid, offline). */
export async function fetchWaitModel(fetchFn: FetchFn, destId: string, now: number): Promise<WaitModel | null> {
  if (!/^[a-z0-9-]{2,32}$/.test(destId)) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20_000);
  try {
    const res = await fetchFn(`${import.meta.env.BASE_URL}attente/${destId}.json`, { signal: controller.signal, headers: { Accept: 'application/json' } });
    if (!res.ok) return null;
    return parseWaitModel(await res.json(), destId, now);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
