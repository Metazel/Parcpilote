import { afterEach, describe, expect, it } from 'vitest';
import { factsOf } from '../src/domain/rideFacts';
import { MINUTE, parkDateKey } from '../src/domain/time';
import type { Place } from '../src/domain/types';
import { STYLE_SETTINGS, VISIT_STYLES, proposeStyle, settingsText } from '../src/domain/visitStyles';
import { DEFAULT_PROFILE, loadState } from '../src/state/storage';
import { AppStore } from '../src/state/store';
import { MemoryStorage, at } from './helpers';

const stores: AppStore[] = [];
afterEach(() => {
  for (const s of stores.splice(0)) s.stop();
});

async function dlp(storage = new MemoryStorage(), smallest: number | null = null) {
  const s = new AppStore({ storage, fetchFn: null, realNow: () => at(10) });
  stores.push(s);
  await s.refresh();
  s.saveProfile({ ...DEFAULT_PROFILE, smallestHeightCm: smallest });
  return s;
}

const intensity = (p: Place) => (p.kind === 'ride' ? (factsOf(p)?.intensity ?? p.intensity) : null);
const type = (p: Place) => factsOf(p)?.type ?? null;
const minHeight = (p: Place) => (p.kind === 'ride' ? p.minHeightCm : 0);

describe('profils de visite', () => {
  it('build a starting list that fits each kind of group', async () => {
    const s = await dlp(new MemoryStorage(), 95);
    const all = (st: (typeof VISIT_STYLES)[number]) => {
      const p = s.styleProposal(st, null);
      return { ...p, list: [...p.must, ...p.nice] };
    };
    const tribe = all('tribe');
    expect(tribe.must.length).toBe(4);
    expect(tribe.list.filter((p) => p.kind === 'ride').every((p) => intensity(p) !== 3 && minHeight(p) <= 95)).toBe(true);
    expect(tribe.must.every((p) => intensity(p) === 1 && minHeight(p) === 0)).toBe(true);
    expect(tribe.list.some((p) => p.kind === 'show')).toBe(true);

    const adults = await dlp(new MemoryStorage(), null);
    const thrill = adults.styleProposal('thrill', null);
    expect(thrill.notes).toEqual([]);
    // With a small child: the thrills left out, and the escapade to say so.
    expect(s.styleProposal('thrill', null).notes.join()).toMatch(/Le plus petit \(95 cm\) n’a pas la taille pour \d+ attractions à sensations/);
    expect(thrill.must.map((p) => p.id)).toEqual(expect.arrayContaining(['dlp-big-thunder', 'dlp-indiana-jones']));
    expect(thrill.must.every((p) => intensity(p) === 3 || ['coaster', 'tower', 'drive'].includes(type(p) ?? ''))).toBe(true);
    expect([...thrill.must, ...thrill.nice].some((p) => p.kind === 'show')).toBe(false);

    const access = all('access');
    expect(access.list.filter((p) => p.kind === 'ride').every((p) => !['coaster', 'tower', 'spin', 'water', 'kids', 'play'].includes(type(p) ?? '') && intensity(p) !== 3)).toBe(true);
    expect(access.notes.join()).toContain('à vérifier auprès du parc');

    const fans = all('fans');
    expect(fans.must.length).toBe(10);
    expect(fans.must.some((p) => p.kind === 'show')).toBe(true);

    const first = all('first');
    const types = first.must.map(type);
    for (const t of new Set(types)) expect(types.filter((x) => x === t).length).toBeLessThanOrEqual(2);
    expect(adults.styleProposal('first', null).must.map((p) => p.id)).toEqual(expect.arrayContaining(['dlp-big-thunder', 'dlp-small-world']));

    const couple = all('couple');
    expect(couple.must.every((p) => type(p) === 'dark')).toBe(true);
    for (const st of VISIT_STYLES) expect(all(st).list.length).toBeLessThanOrEqual(20);
    // Same data, same list.
    expect(s.styleProposal('first', null).must.map((p) => p.id)).toEqual(first.must.map((p) => p.id));
  });

  it('tells when a park says too little about its rides, and settings read plainly', () => {
    const bare: Place = { kind: 'ride', id: 'x', name: 'X', land: '', park: 'p', lat: 0, lon: 0, durationMin: 3, minHeightCm: 0, singleRider: false, premierAccess: false, intensity: 2 };
    const p = proposeStyle('fans', { places: [{ ...bare, facts: { type: null, intensity: null, minHeightCm: null, aloneHeightCm: null, unclearHeightCm: null, maxHeightCm: null, minAge: null, heightSource: null, toCheck: false, byVisitor: false } } as Place], smallestHeightCm: null, waits: {} });
    expect(p.notes.some((n) => n.startsWith('Ce parc publie peu'))).toBe(true);
    expect(settingsText(STYLE_SETTINGS.thrill)).toEqual(['rythme rapide', 'Single Rider accepté', 'spectacles juste à l’heure', 'déjeuner sur le pouce']);
  });

  it('replaces or completes the list, and goes to the day it is chosen for', async () => {
    const storage = new MemoryStorage();
    const s = await dlp(storage);
    s.setWish('dlp-casey-jr', 'must');
    s.setWish('daw-crush', 'nice');
    const prop = s.styleProposal('thrill', null);
    expect(prop.removed.map((p) => p.id)).toEqual(['dlp-casey-jr']);
    s.applyStyle('thrill', null, 'add');
    expect(s.getState().persisted.wishes).toContainEqual(['dlp-casey-jr', 'must']);
    s.applyStyle('thrill', null, 'replace');
    const ids = s.getState().persisted.wishes.map(([id]) => id);
    expect(ids).not.toContain('dlp-casey-jr');
    expect(ids).toContain('daw-crush');
    expect(s.getState().plan!.steps.length).toBeGreaterThan(0);

    // Two days in Disneyland Park: a tribe day, then a thrill day.
    const d1 = parkDateKey(at(10) + 2 * 24 * 60 * MINUTE);
    const d2 = parkDateKey(at(10) + 3 * 24 * 60 * MINUTE);
    for (const [id] of s.getState().persisted.wishes) s.setWish(id, null);
    s.planDay(d1, ['dlp']);
    s.planDay(d2, ['dlp']);
    s.applyStyle('tribe', d1, 'replace');
    s.setWish('dlp-big-thunder', 'nice'); // a nice-to-have of day 1
    s.applyStyle('thrill', d2, 'replace');
    expect(s.daysOf('dlp-indiana-jones').chosen).toBe(d2);
    expect(s.daysOf('dlp-big-thunder').chosen).toBe('*');
    expect(s.daysOf('dlp-casey-jr').chosen).toBe(d1);
    expect(s.visitOn(d1)?.style).toBe('tribe');
    expect(loadState(storage, at(10)).visits.map((v) => v.style)).toEqual(['tribe', 'thrill']);
    // Replacing day 2 leaves day 1 alone.
    s.applyStyle('couple', d2, 'replace');
    expect(s.daysOf('dlp-casey-jr').chosen).toBe(d1);
    expect(s.getState().persisted.wishes.some(([id]) => id === 'dlp-indiana-jones')).toBe(false);
    const raw = JSON.parse(storage.getItem('parcpilote:v1')!) as { visits: object[] };
    storage.setItem('parcpilote:v1', JSON.stringify({ ...raw, visits: [{ ...raw.visits[0], style: 'party' }] }));
    expect(loadState(storage, at(10)).visits).toEqual([]);
  });
});
