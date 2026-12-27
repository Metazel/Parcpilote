import { describe, expect, it } from 'vitest';
import { MINUTE } from '../src/domain/time';
import { DEFAULT_PROFILE, STORAGE_KEY, loadState, parseProfile } from '../src/state/storage';
import { AppStore } from '../src/state/store';
import { MemoryStorage, at } from './helpers';

async function demo(clock: { t: number }, profile = DEFAULT_PROFILE) {
  const storage = new MemoryStorage();
  const s = new AppStore({ storage, fetchFn: null, realNow: () => clock.t });
  await s.refresh();
  s.saveProfile(profile);
  return { s, storage };
}

describe('break with no set end (« On a fini ! »)', () => {
  it('keeps planning from now, then says what no longer fits', async () => {
    const clock = { t: at(16) };
    const { s, storage } = await demo(clock);
    for (const id of ['dlp-peter-pan', 'dlp-big-thunder', 'dlp-buzz', 'dlp-dumbo', 'dlp-pirates', 'dlp-small-world', 'dlp-autopia', 'dlp-orbitron']) s.setWish(id, 'must');
    s.startPause('toilets');
    const open = s.getState().persisted.day.openPause!;
    expect(open.kind).toBe('toilets');
    expect(open.planned.length).toBeGreaterThan(3);
    expect(loadState(storage, clock.t).day.openPause?.since).toBe(at(16));
    // A very long break: part of the programme no longer fits before closing.
    clock.t = at(20, 30);
    s.tick();
    s.endPause();
    expect(s.getState().persisted.day.openPause).toBeNull();
    const alert = s.getState().alerts[0]!;
    expect(alert.text).toMatch(/^Pause de 270 min terminée\. Ne tient plus dans la journée : /);
    expect(alert.level).toBe('warn');
  });

  it('a short break: everything still fits', async () => {
    const clock = { t: at(10) };
    const { s } = await demo(clock);
    s.setWish('dlp-peter-pan', 'must');
    s.startPause('pause');
    clock.t = at(10, 12);
    s.tick();
    s.endPause();
    expect(s.getState().alerts[0]?.text).toBe('Pause de 12 min terminée : tout le programme tient encore.');
  });

  it('a break to eat counts the meal planned then as taken', async () => {
    const clock = { t: at(12, 25) };
    const { s } = await demo(clock);
    s.setWish('dlp-peter-pan', 'must');
    expect(s.getState().plan?.steps[0]?.kind).toBe('meal');
    s.startPause('food');
    clock.t = at(13, 40);
    s.tick();
    s.endPause();
    expect(s.getState().persisted.day.lunchDone).toBe(true);
  });

  it('rejects a broken or hostile break when reading back', () => {
    const storage = new MemoryStorage();
    const key = loadState(storage, at(10)).day.dateKey;
    storage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, day: { dateKey: key, openPause: { since: at(9), kind: 'sieste<script>', planned: [] } } }));
    expect(loadState(storage, at(10)).day.openPause).toBeNull();
    storage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, day: { dateKey: key, openPause: { since: at(9), kind: 'food', planned: ['dlp-buzz', '<img>'] } } }));
    expect(loadState(storage, at(10)).day.openPause).toEqual({ since: at(9), kind: 'food', planned: ['dlp-buzz'] });
  });
});

describe('« Escapade des grands »', () => {
  const family = {
    ...DEFAULT_PROFILE,
    children: [
      { name: 'Zoé', heightCm: 100 },
      { name: 'Tom', heightCm: 145 },
    ],
    smallestHeightCm: 100,
    escape: true,
  };

  it('offers the rides too tall for the little one but not for those who go (Tom, with an adult)', async () => {
    const { s } = await demo({ t: at(11) }, family);
    const options = s.escapeOptions();
    expect(options.length).toBeGreaterThan(0);
    for (const o of options) {
      expect(o.ride.minHeightCm).toBeGreaterThan(100);
      expect(o.ride.minHeightCm).toBeLessThanOrEqual(145);
      expect(o.totalMin).toBeGreaterThanOrEqual(o.waitMin + o.ride.durationMin);
    }
    expect(options.some((o) => o.ride.id === 'dlp-indiana-jones')).toBe(true);
    // Adults only: no height limit; Zoé is never a candidate (she is the smallest).
    expect(s.escapeOptions([]).length).toBeGreaterThanOrEqual(options.length);
    // Nobody to leave: no escapade.
    const { s: adults } = await demo({ t: at(11) });
    expect(adults.escapeOptions()).toEqual([]);
  });

  it('wished rides come first; the group plan never includes them', async () => {
    const { s } = await demo({ t: at(11) }, family);
    s.setWish('dlp-indiana-jones', 'must');
    s.setWish('dlp-dumbo', 'must');
    expect(s.escapeOptions()[0]?.ride.id).toBe('dlp-indiana-jones');
    expect(s.getState().plan?.steps.some((st) => st.targetId === 'dlp-indiana-jones')).toBe(false);
  });

  it('gives a return time and a meeting place, then stamps the carnet on return', async () => {
    const clock = { t: at(11) };
    const { s, storage } = await demo(clock, family);
    s.setWish('dlp-dumbo', 'must');
    s.setWish('dlp-peter-pan', 'must');
    s.startEscape('dlp-indiana-jones');
    const e = s.getState().persisted.day.escape!;
    expect(e.returnAt).toBeGreaterThan(at(11) + 10 * MINUTE);
    expect(loadState(storage, clock.t).day.escape).toEqual(e);
    clock.t = e.returnAt;
    s.tick();
    s.endEscape();
    expect(s.getState().persisted.day.escape).toBeNull();
    expect(e.who).toBe('Tom');
    expect(s.getState().persisted.day.log.at(-1)?.name).toBe('Indiana Jones and the Temple of Peril (Tom)');
  });

  it('chains a second ride, keeps the meeting place in step with the plan, and refuses a meeting before they are back', async () => {
    const clock = { t: at(11) };
    const { s, storage } = await demo(clock, family);
    s.setWish('dlp-dumbo', 'must');
    s.setWish('dlp-peter-pan', 'must');
    s.startEscape('dlp-indiana-jones');
    const first = s.getState().persisted.day.escape!;
    s.startEscape('dlp-big-thunder');
    const e = s.getState().persisted.day.escape!;
    expect(e.before.map((b) => b.id)).toEqual(['dlp-indiana-jones']);
    expect(e.since).toBe(first.since);
    expect(e.offAt).toBeGreaterThan(first.offAt);
    expect(e.returnAt).toBeGreaterThan(first.returnAt);
    expect(loadState(storage, clock.t).day.escape).toEqual(e);
    // The family changes its plan: the meeting place follows, and the group is told.
    s.setWish('dlp-dumbo', null);
    s.setWish('dlp-peter-pan', null);
    s.setWish('dlp-small-world', 'must');
    const moved = s.getState().persisted.day.escape!;
    if (moved.meet !== e.meet) expect(s.getState().alerts.some((a) => a.text.startsWith('Escapade : le plan a changé'))).toBe(true);
    // A meeting before they are back cannot gather the whole group.
    expect(s.setMeeting({ place: { id: null, label: 'Château', lat: 48.8732, lon: 2.7764 }, at: moved.returnAt - 10 * MINUTE, minutes: 15, with: null })).toBe(false);
    expect(s.getState().alerts.some((a) => a.text.includes('ne seront de retour que vers'))).toBe(true);
    clock.t = moved.returnAt;
    s.tick();
    s.endEscape();
    expect(s.getState().persisted.day.log.slice(-2).map((l) => l.name)).toEqual(['Indiana Jones and the Temple of Peril (Tom)', 'Big Thunder Mountain (Tom)']);
  });

  it('never sends a child on a ride too tall for them; adults alone can go', async () => {
    const { s } = await demo({ t: at(11) }, { ...family, children: [{ name: 'Zoé', heightCm: 100 }, { name: 'Léa', heightCm: 120 }] });
    s.startEscape('dlp-indiana-jones');
    expect(s.getState().persisted.day.escape).toBeNull();
    s.startEscape('dlp-indiana-jones', []);
    expect(s.getState().persisted.day.escape).toMatchObject({ who: 'les adultes', limitCm: null });
    // Chained: the same people, so the same limit.
    s.startEscape('dlp-big-thunder', [1]);
    expect(s.getState().persisted.day.escape?.who).toBe('les adultes');
  });

  it('reads profiles saved before v0.30 (one height, a height « des grands »)', () => {
    const old = (patch: Record<string, unknown>) => {
      const o = { ...DEFAULT_PROFILE, ...patch } as Record<string, unknown>;
      delete o.children;
      delete o.escape;
      return o;
    };
    expect(parseProfile(old({ smallestHeightCm: 110, bigHeightCm: 140 }))).toMatchObject({ children: [{ name: null, heightCm: 110 }], smallestHeightCm: 110, escape: true });
    expect(parseProfile(old({ smallestHeightCm: 110, bigHeightCm: 100 }))?.escape).toBe(false);
    expect(parseProfile(old({ smallestHeightCm: 110 }))?.escape).toBe(false);
    expect(parseProfile(old({ smallestHeightCm: null, bigHeightCm: 140 }))).toMatchObject({ children: [], smallestHeightCm: null, escape: false });
  });
});
