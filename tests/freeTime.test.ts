import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_PROFILE } from '../src/state/storage';
import { MAX_REPEATS } from '../src/domain/planner';
import { AppStore, FREE_TIME_MIN } from '../src/state/store';
import { appLink, inviteText } from '../src/ui/sharePlan';
import { duration } from '../src/ui/components/FreeTime';
import { MemoryStorage, at } from './helpers';

describe('free time once the list is done', () => {
  let stores: AppStore[] = [];
  afterEach(() => {
    for (const s of stores) s.stop();
    stores = [];
  });

  async function demo(clock: { t: number }) {
    const s = new AppStore({ storage: new MemoryStorage(), fetchFn: null, realNow: () => clock.t });
    stores.push(s);
    await s.refresh();
    s.saveProfile({ ...DEFAULT_PROFILE, smallestHeightCm: 110, lunch: { ...DEFAULT_PROFILE.lunch, enabled: false }, dinner: { ...DEFAULT_PROFILE.dinner, enabled: false } });
    return s;
  }

  it('says nothing while rides of the list remain, then offers what fits before closing', async () => {
    const clock = { t: at(18) };
    const s = await demo(clock);
    s.setWish('dlp-peter-pan', 'must');
    expect(s.freeTime()).toBeNull();
    s.completeStep(s.getState().plan!.steps[0]!);
    const free = s.freeTime()!;
    expect(free.until.kind).toBe('close');
    expect(free.minutes).toBeGreaterThan(FREE_TIME_MIN);
    expect(free.options.length).toBeGreaterThan(3);
    // Quickest first; all fit; nothing too tall for the smallest; Peter Pan counts as « again ».
    const quick = free.options.map((o) => o.waitMin + o.walkMin);
    expect(quick).toEqual([...quick].sort((a, b) => a - b));
    for (const o of free.options) {
      expect(o.totalMin).toBeLessThanOrEqual(free.minutes);
      expect(o.ride.minHeightCm).toBeLessThanOrEqual(110);
    }
    expect(free.options.find((o) => o.ride.id === 'dlp-peter-pan')?.again).toBe(true);
    expect(free.options.find((o) => o.ride.id === 'dlp-indiana-jones')).toBeUndefined();
  });

  it('stops at the evening show picked, and « On y va » makes one more ride the next step', async () => {
    const clock = { t: at(19) };
    const s = await demo(clock);
    s.setWish('dlp-buzz', 'must');
    const night = s.getState().snapshot!.showtimes['dlp-show-castle-night']![0]!;
    s.pickShow('dlp-show-castle-night', night);
    s.completeStep(s.getState().plan!.steps.find((x) => x.kind === 'ride')!);
    const free = s.freeTime()!;
    expect(free.until).toMatchObject({ kind: 'step', name: 'Spectacle nocturne du Château' });
    expect(free.until.at).toBeLessThan(night);
    const pick = free.options.find((o) => o.ride.id === 'dlp-buzz') ?? free.options[0]!;
    s.fillWith(pick.ride.id);
    expect(s.getState().plan!.steps[0]!.targetId).toBe(pick.ride.id);
    expect(s.freeTime()).toBeNull();
    if (pick.ride.id === 'dlp-buzz') expect(s.getState().persisted.repeats['dlp-buzz']).toBe(2);
  });

  it('never offers a ride already done as many times as a day allows (« On y va » could not add it)', async () => {
    const clock = { t: at(14) };
    const s = await demo(clock);
    s.setWish('dlp-peter-pan', 'must');
    for (let i = 0; i < MAX_REPEATS; i++) {
      // Each time the list is done, « On y va » on Peter Pan again, then it is done.
      if (i > 0) s.fillWith('dlp-peter-pan');
      s.completeStep(s.getState().plan!.steps.find((x) => x.targetId === 'dlp-peter-pan')!);
    }
    expect(s.getState().persisted.day.done.filter((id) => id === 'dlp-peter-pan').length).toBe(MAX_REPEATS);
    const free = s.freeTime()!;
    expect(free.options.length).toBeGreaterThan(0);
    expect(free.options.find((o) => o.ride.id === 'dlp-peter-pan')).toBeUndefined();
    // Every option offered is planned by « On y va ».
    const pick = free.options[0]!.ride.id;
    s.fillWith(pick);
    expect(s.getState().plan!.steps[0]!.targetId).toBe(pick);
  });

  it('says so when the ride asked for next no longer fits before closing', async () => {
    const clock = { t: at(14) };
    const s = await demo(clock);
    s.setWish('dlp-peter-pan', 'must');
    const close = s.getState().snapshot!.hours['dlp']!.close;
    clock.t = close - 6 * 60_000;
    await s.refresh();
    s.fillWith('dlp-big-thunder');
    expect(s.getState().plan!.steps.some((x) => x.targetId === 'dlp-big-thunder')).toBe(false);
    expect(s.getState().alerts.some((a) => a.text === 'Big Thunder Mountain ne tient plus d’ici la fermeture ou votre départ : choisissez-en une autre.')).toBe(true);
    expect(s.getState().forcedNextId).toBeNull();
  });

  it('ignores too little time and closed parks', async () => {
    const clock = { t: at(21, 50) };
    const s = await demo(clock);
    s.setWish('dlp-peter-pan', 'must');
    expect(s.freeTime()).toBeNull();
    clock.t = at(23);
    s.tick();
    expect(s.freeTime()).toBeNull();
  });
});

describe('introducing ParcPilote', () => {
  it('sends the bare address, never the list or the visitor’s state', () => {
    expect(appLink('https://metazel.github.io/Parcpilote/index.html?x=1#liste=1~dlp~dlp-buzz!m')).toBe('https://metazel.github.io/Parcpilote/');
    expect(appLink('file:///tmp/parcpilote.html')).toBe('https://metazel.github.io/Parcpilote/');
    expect(appLink('not a url')).toBe('https://metazel.github.io/Parcpilote/');
    const text = inviteText('https://metazel.github.io/Parcpilote/');
    expect(text).toContain('https://metazel.github.io/Parcpilote/');
    expect(text).toMatch(/Sur l’écran d’accueil/);
  });

  it('says durations the way people do', () => {
    expect(duration(35)).toBe('35 min');
    expect(duration(60)).toBe('1 h');
    expect(duration(100)).toBe('1 h 40');
    expect(duration(125)).toBe('2 h 05');
  });
});
