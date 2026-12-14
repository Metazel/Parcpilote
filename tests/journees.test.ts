import { afterEach, describe, expect, it } from 'vitest';
import { computePlan } from '../src/domain/planner';
import { MINUTE, parkDateKey, parkMinutesOfDay, parkWallTime } from '../src/domain/time';
import { DEFAULT_PROFILE } from '../src/state/storage';
import { AppStore } from '../src/state/store';
import { MemoryStorage, at, input, snapshot } from './helpers';

const stores: AppStore[] = [];
afterEach(() => {
  for (const s of stores.splice(0)) s.stop();
});

const noMeals = { ...DEFAULT_PROFILE, lunch: { ...DEFAULT_PROFILE.lunch, enabled: false }, dinner: { ...DEFAULT_PROFILE.dinner, enabled: false } };
const DAY = 24 * 60 * MINUTE;

async function dlp(clock: { t: number }) {
  const s = new AppStore({ storage: new MemoryStorage(), fetchFn: null, realNow: () => clock.t });
  stores.push(s);
  await s.refresh();
  s.saveProfile(noMeals);
  return s;
}

describe('a show « au meilleur moment »', () => {
  const sessions = { 'daw-show-arendelle': [at(10, 30), at(13), at(16)] };

  it('is planned at a session the group reaches with the margin wanted, and counts as an incontournable', () => {
    const plan = computePlan(input({ snapshot: snapshot({}, at(10), sessions), wishList: [['daw-show-arendelle', 'must'], ['daw-crush', 'must'], ['daw-ratatouille', 'nice']] }));
    const show = plan.steps.find((s) => s.targetId === 'daw-show-arendelle')!;
    expect(show.kind).toBe('show');
    expect(sessions['daw-show-arendelle']).toContain(show.startAt);
    // Never later than the time to leave for it with the advised margin.
    expect(show.arriveAt).toBeLessThanOrEqual(show.startAt - 10 * MINUTE);
    expect(show.departAt).toBeLessThanOrEqual(show.latestDepartAt!);
    expect(plan.totals.mustPlanned).toBe(2);
    expect(plan.totals.mustTotal).toBe(2);
  });

  it('is said to have no session left, and an imposed session wins over it', () => {
    const none = computePlan(input({ now: at(17), snapshot: snapshot({}, at(17), sessions), wishList: [['daw-show-arendelle', 'must']] }));
    expect(none.unplanned).toEqual([{ id: 'daw-show-arendelle', reason: 'session' }]);
    const fixed = computePlan(input({ snapshot: snapshot({}, at(10), sessions), wishList: [['daw-show-arendelle', 'must']], shows: [{ showId: 'daw-show-arendelle', start: at(16) }] }));
    expect(fixed.steps.filter((s) => s.targetId === 'daw-show-arendelle').map((s) => s.startAt)).toEqual([at(16)]);
  });

  it('ends before the group leaves the park', () => {
    const plan = computePlan(input({ snapshot: snapshot({}, at(10), { 'daw-show-arendelle': [at(16)] }), wishList: [['daw-show-arendelle', 'must']], leaveAt: at(16, 10) }));
    expect(plan.steps).toEqual([]);
  });
});

describe('choosing a show in Ma liste, today', () => {
  it('none, at the best session, or at a session the group imposes', async () => {
    const s = await dlp({ t: at(10) });
    expect(s.showChoice('daw-show-arendelle', null)).toBe('none');
    s.setShowChoice('daw-show-arendelle', null, 'best');
    expect(s.showChoice('daw-show-arendelle', null)).toBe('best');
    expect(s.getState().persisted.wishes).toContainEqual(['daw-show-arendelle', 'must']);
    expect(s.getState().plan!.steps.some((x) => x.targetId === 'daw-show-arendelle')).toBe(true);
    // Imposing a session: a fixed step, no longer left to the plan.
    const session = s.getState().snapshot!.showtimes['daw-show-arendelle']!.find((t) => t > at(12))!;
    s.setShowChoice('daw-show-arendelle', null, session);
    expect(s.showChoice('daw-show-arendelle', null)).toBe(session);
    expect(s.getState().persisted.wishes.some(([id]) => id === 'daw-show-arendelle')).toBe(false);
    expect(s.getState().persisted.day.shows).toEqual([{ showId: 'daw-show-arendelle', start: session }]);
    // A session that does not exist changes nothing.
    s.setShowChoice('daw-show-arendelle', null, at(12, 1));
    expect(s.showChoice('daw-show-arendelle', null)).toBe(session);
    s.setShowChoice('daw-show-arendelle', null, 'none');
    expect(s.showChoice('daw-show-arendelle', null)).toBe('none');
    expect(s.getState().persisted.day.shows).toEqual([]);
  });

  it('keeps a show left to the plan once the group has left for it', async () => {
    const clock = { t: at(10) };
    const s = await dlp(clock);
    s.setShowChoice('dlp-show-parade', null, 'best');
    clock.t = at(17);
    s.tick();
    const first = s.getState().plan!.steps[0]!;
    expect(first).toMatchObject({ targetId: 'dlp-show-parade', startAt: at(17, 30) });
    clock.t = first.latestDepartAt! + MINUTE;
    s.tick();
    clock.t = at(17, 40);
    s.tick();
    expect(s.getState().plan!.steps[0]?.targetId).toBe('dlp-show-parade');
  });
});

describe('a show left to the plan, near the time to leave for it', () => {
  it('is no longer moved to another session', async () => {
    const clock = { t: at(10) };
    const s = await dlp(clock);
    s.setShowChoice('daw-show-arendelle', null, 'best');
    const first = s.getState().plan!.steps.find((x) => x.targetId === 'daw-show-arendelle')!;
    clock.t = first.latestDepartAt! - 30 * MINUTE;
    s.tick();
    // Many musts arrive: the show stays where the group counts on it.
    for (const id of ['daw-crush', 'daw-ratatouille', 'daw-tower-of-terror', 'daw-rc-racer', 'daw-spider-man']) s.setWish(id, 'must');
    expect(s.getState().plan!.steps.find((x) => x.targetId === 'daw-show-arendelle')?.startAt).toBe(first.startAt);
  });
});

describe('several prepared days', () => {
  it('splits the list by park, moves a place to another day, and plans each day apart', async () => {
    const s = await dlp({ t: at(10) });
    const d1 = parkDateKey(at(10) + 2 * DAY);
    const d2 = parkDateKey(at(10) + 3 * DAY);
    expect(s.planDay(d1, ['dlp'])).toBe(true);
    expect(s.planDay(d2, ['daw', 'dlp'])).toBe(true);
    expect(s.getState().persisted.visits.map((v) => [v.dateKey, v.parks])).toEqual([
      [d1, ['dlp']],
      [d2, []],
    ]);
    for (const id of ['dlp-big-thunder', 'dlp-peter-pan', 'daw-crush']) s.setWish(id, 'must');
    // Each place goes to the first day of its park.
    expect(s.daysOf('dlp-big-thunder')).toMatchObject({ chosen: d1 });
    expect(s.daysOf('daw-crush')).toMatchObject({ chosen: d2 });
    const day1 = (await s.forecast(d1))!;
    expect(new Set(day1.plan.steps.map((x) => x.targetId))).toEqual(new Set(['dlp-big-thunder', 'dlp-peter-pan']));
    expect(Object.keys(day1.snapshot.hours)).toEqual(['dlp']);
    expect((await s.forecast(d2))!.plan.steps.map((x) => x.targetId)).toEqual(['daw-crush']);
    // Peter Pan moves to day 2; Big Thunder is done every day.
    s.setDayOf('dlp-peter-pan', d2);
    s.setDayOf('dlp-big-thunder', '*');
    s.setDayOf('daw-crush', d1); // not a day of its park: refused
    expect(s.daysOf('daw-crush').chosen).toBe(d2);
    expect((await s.forecast(d1))!.plan.steps.map((x) => x.targetId)).toEqual(['dlp-big-thunder']);
    expect(new Set((await s.forecast(d2))!.plan.steps.map((x) => x.targetId))).toEqual(new Set(['dlp-big-thunder', 'dlp-peter-pan', 'daw-crush']));
    // A day keeps at least its parks; forgetting it sends its places back.
    s.cancelVisit(d1);
    expect(s.daysOf('dlp-peter-pan').chosen).toBe(d2);
    expect(s.planDay('2020-01-01')).toBe(false);
  });

  it('keeps each day’s show choices apart, and forgets a day that is gone', async () => {
    const s = await dlp({ t: at(10) });
    const d1 = parkDateKey(at(10) + 2 * DAY);
    const d2 = parkDateKey(at(10) + 3 * DAY);
    s.planDay(d1, ['daw']);
    s.planDay(d2, ['daw']);
    // Best moment on day 2: day 1 does not show it as chosen.
    s.setShowChoice('daw-show-arendelle', d2, 'best');
    expect(s.showChoice('daw-show-arendelle', d2)).toBe('best');
    expect(s.showChoice('daw-show-arendelle', d1)).toBe('none');
    // A session imposed on day 1 leaves day 2's « best moment » alone.
    s.setShowChoice('daw-show-arendelle', d1, 14 * 60);
    expect(s.showChoice('daw-show-arendelle', d1)).toBe(14 * 60);
    expect(s.showChoice('daw-show-arendelle', d2)).toBe('best');
    // « Chaque jour », then « Non » on day 2: still seen on day 1's plan only.
    s.setShowChoice('daw-show-mickey-magician', d1, 'best');
    s.setDayOf('daw-show-mickey-magician', '*');
    s.setShowChoice('daw-show-mickey-magician', d2, 'none');
    expect(s.showChoice('daw-show-mickey-magician', d2)).toBe('none');
    expect(s.showChoice('daw-show-mickey-magician', d1)).toBe('best');
    // A day removed is no longer the one Ma liste shows.
    s.setListDay(d2);
    s.cancelVisit(d2);
    expect(s.getState().listDay).toBeNull();
  });

  it('does not offer to start a day prepared once the visit is under way', async () => {
    const s = await dlp({ t: at(10) });
    s.setWish('dlp-peter-pan', 'must');
    s.completeStep(s.getState().plan!.steps[0]!);
    s.planDay(parkDateKey(at(10)));
    expect(s.visitWaiting()).toBeNull();
  });

  it('plans shows at the usual sessions, at a session imposed or typed for the day', async () => {
    const s = await dlp({ t: at(10) });
    const d1 = parkDateKey(at(10) + 2 * DAY);
    s.planDay(d1, ['daw']);
    // Demonstration: its sessions serve as the usual ones.
    expect(s.daySessions(d1, 'daw-show-arendelle').usual).toContain(14 * 60);
    s.setShowChoice('daw-show-arendelle', d1, 14 * 60);
    expect(s.showChoice('daw-show-arendelle', d1)).toBe(14 * 60);
    expect(s.showChoice('daw-show-arendelle', null)).toBe('none'); // today is untouched
    // A session read on the official app, for that day only.
    expect(s.setDaySession(d1, 'daw-show-together', 19 * 60 + 5, true)).toBe(true);
    expect(s.setDaySession(d1, 'daw-show-together', 24 * 60, true)).toBe(false);
    s.setShowChoice('daw-show-together', d1, 19 * 60 + 5);
    s.setShowChoice('daw-show-mickey-magician', d1, 'best');
    const f = (await s.forecast(d1))!;
    const startOf = (id: string) => f.plan.steps.find((x) => x.targetId === id)?.startAt;
    expect(startOf('daw-show-arendelle')).toBe(parkWallTime(f.snapshot.fetchedAt, 14 * 60));
    expect(startOf('daw-show-together')).toBe(parkWallTime(f.snapshot.fetchedAt, 19 * 60 + 5));
    expect([11 * 60 + 30, 13 * 60 + 30, 15 * 60 + 30, 17 * 60 + 15]).toContain(parkMinutesOfDay(startOf('daw-show-mickey-magician')!));
    // Removing the typed session also drops it as the imposed one.
    s.setDaySession(d1, 'daw-show-together', 19 * 60 + 5, false);
    expect(s.showChoice('daw-show-together', d1)).toBe('none');
  });

  it('on the day, matches the imposed sessions to the real ones, and says when one is missing', async () => {
    const clock = { t: at(8, 30) };
    const storage = new MemoryStorage();
    const first = new AppStore({ storage, fetchFn: null, realNow: () => clock.t - DAY });
    stores.push(first);
    await first.refresh();
    first.saveProfile(noMeals);
    const today = parkDateKey(clock.t);
    first.planDay(today, ['daw']);
    first.setShowChoice('daw-show-arendelle', today, 14 * 60);
    first.setDaySession(today, 'daw-show-together', 19 * 60, true);
    first.setShowChoice('daw-show-together', today, 19 * 60);
    first.stop();
    // The day comes.
    const s = new AppStore({ storage, fetchFn: null, realNow: () => clock.t });
    stores.push(s);
    await s.refresh();
    const day = s.getState().persisted.day;
    expect(day.shows).toEqual([{ showId: 'daw-show-arendelle', start: at(14) }]);
    // No 19:00 session that day: the plan chooses the best one, and says so.
    expect(s.getState().persisted.wishes).toContainEqual(['daw-show-together', 'must']);
    expect(s.getState().alerts.some((a) => a.text.startsWith('TOGETHER: a Pixar Musical Adventure : pas de séance à 19:00 aujourd’hui'))).toBe(true);
    expect(s.getState().persisted.visits[0]!.applied).toBe(true);
    // Only the day's park, and its start.
    expect(s.plannedStartPark(today)).toBe('daw');
    expect(s.getState().plan!.steps.every((x) => x.position.park === 'daw')).toBe(true);
  });
});
