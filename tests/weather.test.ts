import { afterEach, describe, expect, it } from 'vitest';
import { RAIN_MM, parseWeather, skyOf, weatherNews, weatherUrl } from '../src/data/weather';
import { formatHM } from '../src/domain/time';
import { DEFAULT_PROFILE } from '../src/state/storage';
import { AppStore } from '../src/state/store';
import { MINUTE, MemoryStorage, at } from './helpers';

/** An Open-Meteo answer: 15-minute rain amounts from `from`, and current values. */
function answer(from: number, rain: Array<number | null>, current: Record<string, unknown> = { temperature_2m: 21.4, apparent_temperature: 20.8, precipitation: 0 }, hourly: number[] = [20, 22]) {
  return {
    latitude: 48.87,
    longitude: 2.78,
    current: { time: from / 1000, interval: 900, ...current },
    minutely_15: { time: rain.map((_, i) => (from + i * 15 * MINUTE) / 1000), precipitation: rain },
    hourly: { time: hourly.map((_, i) => (from + i * 60 * MINUTE) / 1000), apparent_temperature: hourly, weather_code: hourly.map((_, i) => [3, 61, 0, 95][i % 4]) },
  };
}

describe('park weather (Open-Meteo)', () => {
  it('asks for the park only, rounded to about 1 km, without any key', () => {
    const url = weatherUrl({ lat: 48.872345, lon: 2.775812 });
    expect(url.startsWith('https://api.open-meteo.com/v1/forecast?')).toBe(true);
    expect(url).toContain('latitude=48.87&longitude=2.78');
    expect(url).toContain('minutely_15=precipitation');
    expect(url).not.toMatch(/key|token/i);
  });

  it('says when the rain starts and how long it lasts', () => {
    const now = at(15, 5);
    const w = parseWeather(answer(at(15), [null, 0, RAIN_MM, 1.2, 0.8, 0, 0]), now)!;
    expect(w.rainingNow).toBe(false);
    expect(w.rainStartsAt).toBe(at(15, 30));
    expect(w.rainStopsAt).toBe(at(16, 15));
    expect(weatherNews(w, now, formatHM)).toBe('Pluie dans 25 min (vers 15:30), pendant environ 45 min.');
  });

  it('says when the shower under way should end, or that it lasts', () => {
    const now = at(15, 5);
    const w = parseWeather(answer(at(15), [0.6, 0.4, 0, 0]), now)!;
    expect(w.rainingNow).toBe(true);
    expect(weatherNews(w, now, formatHM)).toBe('Il pleut : fin prévue dans 25 min (vers 15:30).');
    const long = parseWeather(answer(at(15), [0.6, 0.4, 0.5, 0.9]), now)!;
    expect(weatherNews(long, now, formatHM)).toBe('Il pleut, sans éclaircie prévue dans les trois heures.');
  });

  it('mentions the heat, and nothing on a quiet day', () => {
    const now = at(14);
    expect(weatherNews(parseWeather(answer(at(14), [0, 0, 0], undefined, [31.6, 33.2]), now)!, now, formatHM)).toBe('Chaleur : jusqu’à 33 °C ressentis dans les prochaines heures.');
    expect(weatherNews(parseWeather(answer(at(14), [0, 0, 0]), now)!, now, formatHM)).toBeNull();
  });

  it('turns the weather code into a sky for the picture, rain now taking precedence', () => {
    expect([0, 1, 2, 3, 45, 53, 63, 81, 73, 86, 96, 99].map(skyOf)).toEqual(['clear', 'partly', 'partly', 'cloudy', 'fog', 'drizzle', 'rain', 'rain', 'snow', 'snow', 'storm', 'storm']);
    expect([4, 100, -1, '3', null].map(skyOf)).toEqual([null, null, null, null, null]);
    const now = at(15, 5);
    const sunny = parseWeather(answer(at(15), [0, 0, 0], { temperature_2m: 25, apparent_temperature: 26, precipitation: 0, weather_code: 0, is_day: 1 }, [25, 26, 27, 27]), now)!;
    expect(sunny.sky).toBe('clear');
    expect(sunny.night).toBe(false);
    // Hours after now only, three at most, each with its own sky.
    expect(sunny.hours.map((h) => [h.at, h.sky])).toEqual([
      [at(16), 'rain'],
      [at(17), 'clear'],
      [at(18), 'storm'],
    ]);
    const wet = parseWeather(answer(at(15), [0.9, 0], { temperature_2m: 18, apparent_temperature: 17, precipitation: 0.9, weather_code: 2, is_day: 0 }), now)!;
    expect(wet.sky).toBe('rain');
    expect(wet.night).toBe(true);
    // No code at all: a neutral sky rather than nothing.
    expect(parseWeather(answer(at(15), [0, 0]), now)!.sky).toBe('partly');
  });

  it('refuses odd answers', () => {
    const now = at(15);
    expect(parseWeather(null, now)).toBeNull();
    expect(parseWeather({ minutely_15: { time: [1, 2], precipitation: [0] } }, now)).toBeNull();
    expect(parseWeather(answer(at(15), [0, -3]), now)).toBeNull();
    expect(parseWeather(answer(at(15), [0, '<b>' as unknown as number]), now)).toBeNull();
    expect(parseWeather(answer(at(10), [0, 0]), now)).toBeNull(); // nothing ahead
    const hot = parseWeather(answer(at(15), [0, 0], { temperature_2m: 900, apparent_temperature: 'x' }), now)!;
    expect(hot.tempC).toBeNull();
    expect(hot.feelsC).toBeNull();
  });
});

describe('AppStore and the weather', () => {
  const stores: AppStore[] = [];
  afterEach(() => {
    for (const s of stores.splice(0)) s.stop();
  });

  it('asks Open-Meteo for the park on a live day, warns before rain, and never on a demo day', async () => {
    const clock = { t: at(15, 5) };
    const asked: string[] = [];
    const fetchFn = (url: string) => {
      asked.push(url);
      if (url.startsWith('https://api.open-meteo.com/')) return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(answer(at(15), [0, 0, 0.9, 0.9, 0])) });
      return Promise.resolve({ ok: false, status: 503, json: () => Promise.resolve(null) });
    };
    const store = new AppStore({ storage: new MemoryStorage(), fetchFn, realNow: () => clock.t });
    stores.push(store);
    await store.setDestination('puydufou');
    await store.refresh();
    store.saveProfile({ ...DEFAULT_PROFILE, startPark: 'puydufou' });
    store.tick();
    await new Promise((r) => setTimeout(r, 0));
    const meteo = asked.filter((u) => u.includes('open-meteo'));
    expect(meteo).toHaveLength(1);
    expect(meteo[0]).toContain('latitude=46.89&longitude=-0.93');
    expect(store.getState().weather?.rainStartsAt).toBe(at(15, 30));
    expect(store.getState().alerts.some((a) => a.text.startsWith('Pluie dans 25 min'))).toBe(true);
    // Not again before 15 minutes.
    store.tick();
    await new Promise((r) => setTimeout(r, 0));
    expect(asked.filter((u) => u.includes('open-meteo'))).toHaveLength(1);

    const demo = new AppStore({ storage: new MemoryStorage(), fetchFn: null, realNow: () => clock.t });
    stores.push(demo);
    await demo.refresh();
    demo.saveProfile(DEFAULT_PROFILE);
    demo.tick();
    expect(demo.getState().weather).toBeNull();
  });
});
