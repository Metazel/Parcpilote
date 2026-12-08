import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_PROFILE } from '../src/state/storage';
import { AppStore } from '../src/state/store';
import { MemoryStorage, at } from './helpers';

/** Found by the banc d'essai: a show the group was at disappeared from the plan, with « Impossible d'arriver à temps ». */
describe('a show the group left for', () => {
  let store: AppStore | null = null;
  afterEach(() => store?.stop());

  it('stays the next step while the group waits or watches, then leaves quietly once over', async () => {
    const clock = { t: at(16) };
    store = new AppStore({ storage: new MemoryStorage(), fetchFn: null, realNow: () => clock.t });
    await store.refresh();
    store.saveProfile({ ...DEFAULT_PROFILE, lunch: { ...DEFAULT_PROFILE.lunch, enabled: false } });
    store.pickShow('dlp-show-parade', at(17, 30));
    const first = store.getState().plan!.steps[0]!;
    expect(first.targetId).toBe('dlp-show-parade');
    // The time to leave passes (the group went, as told): waiting at the route, then watching.
    for (const t of [first.latestDepartAt! + 60_000, at(17, 25), at(17, 40)]) {
      clock.t = t;
      store.tick();
      expect(store.getState().plan!.steps[0]?.targetId).toBe('dlp-show-parade');
      expect(store.getState().persisted.day.shows).toHaveLength(1);
    }
    expect(store.getState().alerts.some((a) => a.text.includes('Impossible d’arriver'))).toBe(false);
    // Long over and never ticked « Spectacle vu »: out of the plan, said plainly.
    clock.t = at(18, 30);
    store.tick();
    expect(store.getState().plan!.steps.some((s) => s.targetId === 'dlp-show-parade')).toBe(false);
    expect(store.getState().alerts.some((a) => a.text === 'Parade de l\'après-midi est passé : retiré du plan.')).toBe(true);
  });

  it('is still given up when the group never had time to go (picked too late)', async () => {
    const clock = { t: at(17, 28) };
    store = new AppStore({ storage: new MemoryStorage(), fetchFn: null, realNow: () => clock.t });
    await store.refresh();
    store.saveProfile({ ...DEFAULT_PROFILE, lunch: { ...DEFAULT_PROFILE.lunch, enabled: false } });
    store.pickShow('dlp-show-parade', at(17, 30));
    expect(store.getState().persisted.day.shows).toHaveLength(0);
    expect(store.getState().alerts.some((a) => a.text.includes('Impossible d’arriver à temps pour Parade'))).toBe(true);
  });
});
