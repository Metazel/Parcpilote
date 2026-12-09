import { MINUTE } from '../domain/time';
import type { GeoPoint } from '../domain/types';
import type { FetchFn } from './themeparks';
import { arr, int, isRecord, num } from './validate';

/**
 * Weather at the park, from Open-Meteo (free for non-commercial use, no key, CC BY 4.0: the
 * source is credited next to every display). Only the park's own coordinates, rounded to about
 * 1 km, are sent — never the phone's position. Rain comes in 15-minute steps (Météo-France
 * AROME over France, other national models elsewhere), which gives « pluie dans 30 min » and
 * « fin de l'averse dans 10 min ».
 */
export const WEATHER_ORIGIN = 'https://api.open-meteo.com';
export const WEATHER_CREDIT_URL = 'https://open-meteo.com/';

/** Rain worth mentioning, in mm per 15 minutes. */
export const RAIN_MM = 0.2;
/** Felt temperature from which the heat is mentioned (°C). */
export const HOT_C = 30;
/** Downloaded again after this long. */
export const WEATHER_REFRESH_MS = 15 * MINUTE;
/** Not shown any more past this age (no network for a while). */
export const WEATHER_MAX_AGE_MS = 90 * MINUTE;
const TIMEOUT_MS = 15_000;
/** 15-minute steps asked for: three hours ahead. */
const STEPS = 12;

export interface Weather {
  readonly fetchedAt: number;
  /** Air and felt temperature now (°C), when given. */
  readonly tempC: number | null;
  readonly feelsC: number | null;
  /** Rain in the current quarter of an hour. */
  readonly rainingNow: boolean;
  /** Raining: when it should stop (null: not within three hours). */
  readonly rainEndsAt: number | null;
  /** Dry: when the next rain should start, and stop (null: none within three hours). */
  readonly rainStartsAt: number | null;
  readonly rainStopsAt: number | null;
  /** Highest felt temperature over the next hours (°C), when given. */
  readonly maxFeelsC: number | null;
  /** The sky now, for the picture (from the weather code, rain now taking precedence). */
  readonly sky: Sky;
  readonly night: boolean;
  /** The next three hours, for a small forecast strip. */
  readonly hours: ReadonlyArray<{ readonly at: number; readonly sky: Sky; readonly feelsC: number | null }>;
}

/** What the sky looks like, in the few kinds a picture can show. */
export type Sky = 'clear' | 'partly' | 'cloudy' | 'fog' | 'drizzle' | 'rain' | 'snow' | 'storm';

export const SKY_LABEL: Readonly<Record<Sky, string>> = {
  clear: 'Ensoleillé',
  partly: 'Éclaircies',
  cloudy: 'Nuageux',
  fog: 'Brouillard',
  drizzle: 'Bruine',
  rain: 'Pluie',
  snow: 'Neige',
  storm: 'Orage',
};

/** WMO weather code (Open-Meteo) → sky; null for anything unexpected. */
export function skyOf(code: unknown): Sky | null {
  const c = int(code, 0, 99);
  if (c === null) return null;
  if (c === 0) return 'clear';
  if (c <= 2) return 'partly';
  if (c === 3) return 'cloudy';
  if (c === 45 || c === 48) return 'fog';
  if (c >= 51 && c <= 57) return 'drizzle';
  if ((c >= 61 && c <= 67) || (c >= 80 && c <= 82)) return 'rain';
  if ((c >= 71 && c <= 77) || c === 85 || c === 86) return 'snow';
  if (c >= 95) return 'storm';
  return null;
}

/** Request address: park coordinates rounded to two decimals (about 1 km). */
export function weatherUrl(at: GeoPoint): string {
  const lat = (Math.round(at.lat * 100) / 100).toFixed(2);
  const lon = (Math.round(at.lon * 100) / 100).toFixed(2);
  const q = [
    `latitude=${lat}`,
    `longitude=${lon}`,
    'minutely_15=precipitation',
    `forecast_minutely_15=${STEPS}`,
    'past_minutely_15=1',
    'current=temperature_2m,apparent_temperature,precipitation,weather_code,is_day',
    'hourly=apparent_temperature,weather_code',
    'forecast_hours=8',
    'timeformat=unixtime',
    'timezone=GMT',
  ].join('&');
  return `${WEATHER_ORIGIN}/v1/forecast?${q}`;
}

/** Reads Open-Meteo's answer; null when unusable. Every value is bounded. */
export function parseWeather(json: unknown, now: number): Weather | null {
  if (!isRecord(json) || !isRecord(json.minutely_15)) return null;
  const times = arr(json.minutely_15.time, 200);
  const rain = arr(json.minutely_15.precipitation, 200);
  if (!times || !rain || times.length !== rain.length || times.length === 0) return null;
  const steps: Array<{ readonly at: number; readonly wet: boolean }> = [];
  for (let i = 0; i < times.length; i++) {
    const t = int(times[i], 1_500_000_000, 4_000_000_000);
    // A missing value (null) counts as dry; anything else must be a plausible amount.
    const mm = rain[i] === null ? 0 : num(rain[i], 0, 200);
    if (t === null || mm === null) return null;
    steps.push({ at: t * 1000, wet: mm >= RAIN_MM });
  }
  steps.sort((a, b) => a.at - b.at);
  // The step under way now, and those after it.
  let k = steps.findIndex((s) => s.at + 15 * MINUTE > now);
  if (k < 0) return null;
  if (steps[k]!.at > now + 15 * MINUTE) k = Math.max(0, k - 1);
  const ahead = steps.slice(k);
  const current = isRecord(json.current) ? json.current : {};
  const curRain = num(current.precipitation, 0, 200);
  const rainingNow = ahead[0]!.wet || (curRain !== null && curRain >= RAIN_MM);
  let rainEndsAt: number | null = null;
  let rainStartsAt: number | null = null;
  let rainStopsAt: number | null = null;
  if (rainingNow) {
    const dry = ahead.findIndex((s, i) => i > 0 && !s.wet);
    rainEndsAt = dry > 0 ? ahead[dry]!.at : null;
  } else {
    const wet = ahead.findIndex((s) => s.wet);
    if (wet >= 0) {
      rainStartsAt = Math.max(now, ahead[wet]!.at);
      const dry = ahead.findIndex((s, i) => i > wet && !s.wet);
      rainStopsAt = dry > 0 ? ahead[dry]!.at : null;
    }
  }
  const tempC = num(current.temperature_2m, -40, 60);
  const feelsC = num(current.apparent_temperature, -50, 70);
  let maxFeelsC: number | null = feelsC;
  if (isRecord(json.hourly)) {
    const feels = arr(json.hourly.apparent_temperature, 48) ?? [];
    for (const f of feels) {
      const v = num(f, -50, 70);
      if (v !== null) maxFeelsC = maxFeelsC === null ? v : Math.max(maxFeelsC, v);
    }
  }
  // The sky: the weather code, unless the 15-minute rain says otherwise right now.
  const coded = skyOf(current.weather_code) ?? 'partly';
  const sky: Sky = rainingNow && coded !== 'rain' && coded !== 'storm' && coded !== 'snow' && coded !== 'drizzle' ? 'rain' : coded;
  const night = current.is_day === 0;
  const hours: Array<{ at: number; sky: Sky; feelsC: number | null }> = [];
  if (isRecord(json.hourly)) {
    const t = arr(json.hourly.time, 48) ?? [];
    const codes = arr(json.hourly.weather_code, 48) ?? [];
    const feels = arr(json.hourly.apparent_temperature, 48) ?? [];
    for (let i = 0; i < t.length && hours.length < 3; i++) {
      const at = int(t[i], 1_500_000_000, 4_000_000_000);
      const hs = skyOf(codes[i]);
      if (at === null || hs === null || at * 1000 <= now) continue;
      hours.push({ at: at * 1000, sky: hs, feelsC: num(feels[i], -50, 70) });
    }
  }
  return { fetchedAt: now, tempC, feelsC, rainingNow, rainEndsAt, rainStartsAt, rainStopsAt, maxFeelsC, sky, night, hours };
}

export async function fetchWeather(fetchFn: FetchFn, at: GeoPoint, now: number): Promise<Weather | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetchFn(weatherUrl(at), { signal: controller.signal, headers: { Accept: 'application/json' } });
    if (!res.ok) return null;
    return parseWeather(await res.json(), now);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** What to tell the group, in plain words (null: nothing worth saying). */
export function weatherNews(w: Weather, now: number, fmt: (t: number) => string): string | null {
  const mins = (t: number) => Math.max(1, Math.round((t - now) / MINUTE));
  if (w.rainingNow) return w.rainEndsAt !== null ? `Il pleut : fin prévue dans ${mins(w.rainEndsAt)} min (vers ${fmt(w.rainEndsAt)}).` : 'Il pleut, sans éclaircie prévue dans les trois heures.';
  if (w.rainStartsAt !== null) {
    const len = w.rainStopsAt !== null ? `, pendant environ ${Math.round((w.rainStopsAt - w.rainStartsAt) / MINUTE)} min` : '';
    return `Pluie dans ${mins(w.rainStartsAt)} min (vers ${fmt(w.rainStartsAt)})${len}.`;
  }
  if (w.maxFeelsC !== null && w.maxFeelsC >= HOT_C) return `Chaleur : jusqu’à ${Math.round(w.maxFeelsC)} °C ressentis dans les prochaines heures.`;
  return null;
}
