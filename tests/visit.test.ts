import { afterEach, describe, expect, it } from 'vitest';
import { MINUTE, parkDateKey, parkWallTime } from '../src/domain/time';
import type { PlanStep } from '../src/domain/types';
import { DEFAULT_PROFILE, loadState } from '../src/state/storage';
import { AppStore, parkSwitches } from '../src/state/store';
import { MemoryStorage, at } from './helpers';

const stores: AppStore[] = [];
afterEach(() => {
  for (const s of stores.splice(0)) s.stop();
});

const noMeals = { ...DEFAULT_PROFILE, lunch: { ...DEFAULT_PROFILE.lunch, enabled: false }, dinner: { ...DEFAULT_PROFILE.dinner, enabled: false } };

async function dlp(clock: { t: number }, storage = new MemoryStorage()) {
  const s = new AppStore({ storage, fetchFn: null, realNow: () => clock.t });
  stores.push(s);
  await s.refresh();
  s.saveProfile(noMeals);
  return { s, storage };
}

function step(park: string, name: string, endAt: number, targetId = name): PlanStep {
  return { kind: 'ride', targetId, name, position: { lat: 0, lon: 0, park }, departAt: endAt - 30 * MINUTE, walkMin: 5, arriveAt: endAt - 25 * MINUTE, waitMin: 15, queue: 'standby', startAt: endAt - 10 * MINUTE, endAt, latestDepartAt: null, rep: 1, returnAt: null, others: null, meal: null };
}

describe('park changes along a plan', () => {
  it('lists each change of park with what comes before and after, meals where we stand aside', () => {
    const steps = [step('dlp', 'A', at(10)), step('dlp', 'B', at(11)), { ...step('dlp', 'Déjeuner', at(12), ''), kind: 'meal' as const }, step('daw', 'C', at(13)), step('dlp', 'D', at(14))];
    expect(parkSwitches(steps)).toEqual([
      { at: at(11), from: 'dlp', to: 'daw', after: 'B', next: 'C' },
      { at: at(13), from: 'daw', to: 'dlp', after: 'C', next: 'D' },
    ]);
    expect(parkSwitches([step('dlp', 'A', at(10))])).toEqual([]);
  });
});

describe('preparing a visit of two parks', () => {
  it('advises the park to start with, each start planned over the whole day', async () => {
    const { s } = await dlp({ t: at(10) });
    for (const id of ['dlp-big-thunder', 'dlp-peter-pan', 'dlp-pirates', 'daw-crush', 'daw-tower-terror', 'daw-ratatouille']) s.setWish(id, 'must');
    const day = parkDateKey(at(10) + 3 * 24 * 60 * MINUTE);
    const advice = (await s.startAdvice(day))!;
    expect(advice.options.map((o) => o.park).sort()).toEqual(['daw', 'dlp']);
    expect(advice.advised).toBe(advice.options[0]!.park);
    const [best, other] = advice.options as [(typeof advice.options)[number], (typeof advice.options)[number]];
    expect(best.mustPlanned > other.mustPlanned || (best.mustPlanned === other.mustPlanned && (best.rides > other.rides || (best.rides === other.rides && best.waitMin <= other.waitMin)))).toBe(true);
    // Forcing the other start changes the whole organisation of the day.
    const forced = (await s.forecast(day, { startPark: other.park }))!;
    expect(forced.startPark).toBe(other.park);
    expect(forced.plan.steps.find((x) => x.targetId !== '')!.position.park).toBe(other.park);
    // The day goes through both parks: when to change is said.
    const f = (await s.forecast(day, { startPark: advice.advised }))!;
    expect(f.switches.length).toBeGreaterThan(0);
    expect(f.switches[0]!.from).toBe(advice.advised);
  });

  it('gives no advice for a single park', async () => {
    const clock = { t: at(10) };
    const s = new AppStore({ storage: new MemoryStorage(), fetchFn: null, realNow: () => clock.t });
    stores.push(s);
    await s.setDestination('puydufou');
    s.saveProfile(noMeals);
    expect(await s.startAdvice(parkDateKey(at(10) + 24 * 60 * MINUTE))).toBeNull();
  });

  it('simulates the day from a place in the park at a chosen time', async () => {
    const { s } = await dlp({ t: at(10) });
    for (const id of ['dlp-big-thunder', 'dlp-peter-pan', 'dlp-pirates']) s.setWish(id, 'must');
    const day = parkDateKey(at(10) + 2 * 24 * 60 * MINUTE);
    const f = (await s.forecast(day, { from: { key: 'dlp-phantom-manor', atMin: 14 * 60 } }))!;
    expect(f.from).toEqual({ label: 'Phantom Manor', at: parkWallTime(f.snapshot.fetchedAt, 14 * 60) });
    expect(f.arriveBy).toBeNull();
    expect(f.plan.steps[0]!.departAt).toBeGreaterThanOrEqual(f.from!.at);
    expect(s.simStarts()[0]).toEqual({ key: 'gate-dlp', label: 'Entrée de Disneyland Park' });
    // Unknown place, odd time, or after closing: no simulation.
    expect(await s.forecast(day, { from: { key: 'nowhere', atMin: 600 } })).toBeNull();
    expect(await s.forecast(day, { from: { key: 'gate-dlp', atMin: 24 * 60 } })).toBeNull();
    expect(await s.forecast(day, { from: { key: 'gate-dlp', atMin: 23 * 60 + 30 } })).toBeNull();
    // Before opening: from the opening.
    const early = (await s.forecast(day, { from: { key: 'gate-dlp', atMin: 7 * 60 } }))!;
    expect(early.from!.at).toBe(early.snapshot.hours.dlp!.open);
  });
});

describe('the programmed visit, on its day', () => {
  it('waits at the entrance, notices the phone there, starts with the chosen park and keeps it across reloads', async () => {
    const clock = { t: at(8, 40) };
    const { s, storage } = await dlp(clock);
    s.setWish('dlp-big-thunder', 'must');
    s.setWish('daw-crush', 'must');
    const today = parkDateKey(clock.t);
    s.programVisit(today, null, 'daw');
    expect(s.visitWaiting()).toMatchObject({ dateKey: today, startPark: null, advised: 'daw', started: false });
    // Before « On commence », the plan starts from the advised park's gates.
    expect(s.currentPosition().key).toBe('gate-daw');
    expect(loadState(storage, clock.t).visits[0]).toMatchObject({ advised: 'daw' });
    // Position kept on the phone: far away, nothing; at the gates, « on commence ? ».
    s.setUseGps(true);
    s.updateGps(48.9, 2.5);
    expect(s.getState().arrivalAt).toBeNull();
    s.updateGps(48.8682, 2.7796);
    expect(s.getState().arrivalAt).toBe('daw');
    expect(s.getState().alerts.some((a) => a.text === 'Vous êtes à l’entrée de Disney Adventure World : on commence la visite ?')).toBe(true);
    // The group would rather start with the other park.
    s.startVisit('dlp');
    expect(s.visitWaiting()).toBeNull();
    expect(s.getState().persisted.visits[0]).toMatchObject({ startPark: 'dlp', started: true });
    expect(s.getState().persisted.profile?.startPark).toBe('dlp');
    expect(s.getState().alerts.some((a) => a.text.startsWith('C’est parti : la visite commence par Disneyland Park'))).toBe(true);
    // The next day, the visit is gone.
    expect(loadState(storage, clock.t + 24 * 60 * MINUTE).visits).toEqual([]);
  });

  it('refuses odd visits, and drops broken ones when reading them back', async () => {
    const clock = { t: at(10) };
    const { s, storage } = await dlp(clock);
    s.programVisit('2020-01-01', null, null);
    s.programVisit(parkDateKey(clock.t), 'nowhere', null);
    expect(s.getState().persisted.visits).toEqual([]);
    const tomorrow = parkDateKey(clock.t + 24 * 60 * MINUTE);
    s.programVisit(tomorrow, 'dlp', 'daw');
    expect(s.visitWaiting()).toBeNull(); // tomorrow
    const raw = JSON.parse(storage.getItem('parcpilote:v1')!) as Record<string, unknown>;
    const good = (raw.visits as object[])[0]!;
    for (const bad of [{ dest: 'x' }, { started: 'yes' }, { startPark: '<b>' }, { dateKey: 'demain' }, { parks: ['<b>'] }, { shows: { 'dlp-show-parade': 1440 } }, { sessions: { 'dlp-show-parade': ['14:00'] } }, { applied: 1 }]) {
      storage.setItem('parcpilote:v1', JSON.stringify({ ...raw, visits: [{ ...good, ...bad }] }));
      expect(loadState(storage, clock.t).visits).toEqual([]);
    }
    // A visit stored by 0.26 (one visit, no parks or shows) is read as a prepared day.
    storage.setItem('parcpilote:v1', JSON.stringify({ ...raw, visits: undefined, visit: { dest: 'dlp', dateKey: tomorrow, startPark: 'dlp', advised: null, started: false } }));
    expect(loadState(storage, clock.t).visits).toEqual([{ dest: 'dlp', dateKey: tomorrow, startPark: 'dlp', advised: null, started: false, parks: [], shows: {}, sessions: {}, applied: false, style: null }]);
    s.cancelVisit(tomorrow);
    expect(s.getState().persisted.visits).toEqual([]);
  });
});
