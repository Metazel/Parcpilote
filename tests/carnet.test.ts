import { describe, expect, it } from 'vitest';
import { exploits } from '../src/domain/exploits';
import { DEFAULT_PROFILE, LOG_MAX, STORAGE_KEY, loadState, type LogEntry } from '../src/state/storage';
import { AppStore } from '../src/state/store';
import { dayText, daySummary } from '../src/ui/components/Carnet';
import { MemoryStorage, at } from './helpers';

const entry = (over: Partial<LogEntry>): LogEntry => ({ id: 'dlp-buzz', kind: 'ride', name: 'Buzz Lightyear', at: at(10), waitMin: 20, walkMin: 5, park: 'dlp', ...over });

describe('Carnet du jour: what was done today', () => {
  async function demo() {
    const storage = new MemoryStorage();
    const s = new AppStore({ storage, fetchFn: null, realNow: () => at(10) });
    await s.refresh();
    s.saveProfile(DEFAULT_PROFILE);
    s.setWish('dlp-peter-pan', 'must');
    s.setWish('dlp-buzz', 'must');
    return { s, storage };
  }

  it('records each step done, with the time and the wait and walk then planned, and keeps it', async () => {
    const { s, storage } = await demo();
    const step = s.getState().plan!.steps[0]!;
    s.completeStep(step);
    const [e] = s.getState().persisted.day.log;
    expect(e).toEqual({ id: step.targetId, kind: step.kind, name: step.name, at: at(10), waitMin: Math.round(step.waitMin), walkMin: Math.round(step.walkMin), park: step.position.park });
    expect(loadState(storage, at(11)).day.log).toHaveLength(1);
    // A new day starts an empty carnet.
    expect(loadState(storage, at(10) + 24 * 3_600_000).day.log).toEqual([]);
  });

  it('putting an attraction back removes its stamps', async () => {
    const { s } = await demo();
    const step = s.getState().plan!.steps[0]!;
    s.completeStep(step);
    s.restore(step.targetId);
    expect(s.getState().persisted.day.log).toEqual([]);
  });

  it('rejects hostile or broken entries when reading back, and bounds the size', () => {
    const storage = new MemoryStorage();
    const day = (log: unknown) => storage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, day: { dateKey: loadState(storage, at(10)).day.dateKey, log } }));
    day([
      entry({}),
      { ...entry({}), id: '<img src=x>' },
      { ...entry({}), kind: 'teleport' },
      { ...entry({}), name: 'x'.repeat(81) },
      { ...entry({}), waitMin: -3 },
      { ...entry({}), at: 'hier' },
      'nimporte quoi',
    ]);
    expect(loadState(storage, at(10)).day.log).toEqual([entry({})]);
    day(Array.from({ length: LOG_MAX + 30 }, (_, i) => entry({ at: at(10) + i })));
    expect(loadState(storage, at(10)).day.log.length).toBeLessThanOrEqual(LOG_MAX);
  });

  it('sums the day in one sentence, and writes it as a message', () => {
    const log = [entry({}), entry({ id: 'dlp-show', kind: 'show', name: 'Spectacle', at: at(11), waitMin: 0, walkMin: 8 }), entry({ id: 'meal-lunch', kind: 'meal', name: 'Déjeuner', at: at(12, 30), waitMin: 0, walkMin: 4 })];
    expect(daySummary(log)).toBe('1 attraction et 1 spectacle, environ 20 min d’attente et 17 min de marche.');
    const text = dayText('Disneyland Paris', log);
    expect(text.startsWith('Notre journée à Disneyland Paris : 1 attraction et 1 spectacle')).toBe(true);
    expect(text).toContain('10:00 Buzz Lightyear');
    expect(text).toContain('12:30 Déjeuner');
    expect(daySummary([entry({}), entry({ at: at(11) })])).toMatch(/^2 attractions,/);
  });
});

describe('exploits of the day', () => {
  const e = (id: string, kind: string, hh: number, mm = 0, park: string | null = 'dlp') => ({ id, kind, at: at(hh, mm), park });

  it('are won from the day log only', () => {
    const list = exploits({
      log: [e('a', 'ride', 9, 50), e('b', 'ride', 11), e('s1', 'show', 12), e('s2', 'show', 15), e('c', 'pa', 16, 0, 'daw')],
      must: ['a', 'c'],
      openAt: at(9, 30),
      parkCount: 2,
    });
    const won = Object.fromEntries(list.map((x) => [x.id, x.done]));
    expect(won).toEqual({ premier: true, 'leve-tot': true, cinq: false, dix: false, spectateur: true, mission: true, 'deux-parcs': true });
  });

  it('need what they say, and « Deux parcs » only where there are two', () => {
    const list = exploits({ log: [e('a', 'ride', 11)], must: ['a', 'b'], openAt: at(9, 30), parkCount: 1 });
    const won = Object.fromEntries(list.map((x) => [x.id, x.done]));
    expect(won).toEqual({ premier: true, 'leve-tot': false, cinq: false, dix: false, spectateur: false, mission: false });
    expect(exploits({ log: [], must: [], openAt: null, parkCount: 1 }).every((x) => !x.done)).toBe(true);
    const ten = Array.from({ length: 10 }, (_, i) => e(`r${i}`, 'ride', 10 + i));
    expect(exploits({ log: ten, must: [], openAt: null, parkCount: 1 }).filter((x) => x.done).map((x) => x.id)).toEqual(['premier', 'cinq', 'dix']);
  });

  it('a newly won exploit is celebrated once', async () => {
    const s = new AppStore({ storage: new MemoryStorage(), fetchFn: null, realNow: () => at(10) });
    await s.refresh();
    s.saveProfile(DEFAULT_PROFILE);
    s.setWish('dlp-peter-pan', 'must');
    s.setWish('dlp-buzz', 'nice');
    s.completeStep(s.getState().plan!.steps[0]!);
    expect(s.getState().celebration?.titles).toContain('Premier tampon');
    s.endCelebration();
    expect(s.getState().celebration).toBeNull();
    const next = s.getState().plan!.steps.find((st) => st.kind === 'ride');
    if (next) {
      s.completeStep(next);
      expect(s.getState().celebration?.titles ?? []).not.toContain('Premier tampon');
    }
  });
});
