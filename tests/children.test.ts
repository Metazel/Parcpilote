import { describe, expect, it } from 'vitest';
import {
  type Child,
  childrenOf,
  cleanChildName,
  escapeCandidates,
  escapeLimit,
  escapeWho,
  joinNames,
  whoRides,
  whoRidesText,
} from '../src/domain/children';
import { DEFAULT_PROFILE, MAX_GROUP_SIZE, parseProfile } from '../src/state/storage';
import { AppStore } from '../src/state/store';
import { MemoryStorage, at } from './helpers';

const kids: Child[] = [
  { name: 'Léa', heightCm: 125 },
  { name: null, heightCm: 98 },
  { name: 'Tom', heightCm: 142 },
];

describe('plusieurs enfants : qui peut faire quoi', () => {
  it('says who can ride, by height, and who needs an adult', () => {
    expect(whoRides(kids, 0)).toMatchObject({ all: true, none: false, cannot: [] });
    const thunder = whoRides(kids, 102);
    expect(thunder).toMatchObject({ all: false, none: false, can: ['Léa', 'Tom'], cannot: ['Enfant 2'] });
    expect(whoRidesText(thunder, false)).toBe('Pour Léa et Tom, pas pour Enfant 2.');
    expect(whoRidesText(thunder, true)).toBe('Pour Léa et Tom, pas pour Enfant 2 : en escapade.');
    const indiana = whoRides(kids, 140);
    expect(whoRidesText(indiana, true)).toBe('Pour Tom, pas pour Léa et Enfant 2 : en escapade.');
    expect(whoRidesText(whoRides(kids, 150), true)).toBe('Pas pour les enfants : les adultes peuvent y aller en escapade.');
    // Exactly the minimum height: allowed.
    expect(whoRides([{ name: 'Zoé', heightCm: 102 }], 102).all).toBe(true);
    // Below the height to ride alone: with an adult.
    const autopia = whoRides(kids, 81, 132);
    expect(autopia.withAdult).toEqual(['Léa', 'Enfant 2']);
    expect(whoRidesText(autopia, false)).toBe('Léa et Enfant 2 : avec un adulte.');
    expect(whoRidesText(whoRides(kids, 0), false)).toBeNull();
    expect(joinNames(['A', 'B', 'C'])).toBe('A, B et C');
  });

  it('lets the taller children go on an escapade, within the smallest of those who go', () => {
    expect(escapeCandidates(kids)).toEqual([0, 2]);
    expect(escapeLimit(kids, [0, 2])).toBe(125);
    expect(escapeLimit(kids, [2])).toBe(142);
    expect(escapeLimit(kids, [])).toBeNull();
    expect(escapeWho(kids, [0, 2])).toBe('Léa et Tom');
    expect(escapeWho(kids, [])).toBe('les adultes');
    // Twins of the same height as the smallest: nobody to leave but adults.
    expect(escapeCandidates([{ name: null, heightCm: 100 }, { name: null, heightCm: 100 }])).toEqual([]);
  });

  it('cleans a typed first name (no control or direction characters, 20 characters)', () => {
    expect(cleanChildName('  Léa\u202e\u0007 Rose ')).toBe('Léa Rose');
    expect(cleanChildName('x'.repeat(40))).toHaveLength(20);
    expect(cleanChildName('   ')).toBeNull();
    expect(cleanChildName(42)).toBeNull();
  });
});

describe('plusieurs enfants : profil enregistré', () => {
  const base = { ...DEFAULT_PROFILE, size: 5, escape: true };

  it('keeps every child; the smallest drives the group plan', () => {
    const p = parseProfile({ ...base, children: kids, smallestHeightCm: 150 });
    expect(p?.children).toEqual(kids);
    expect(p?.smallestHeightCm).toBe(98);
    expect(p?.escape).toBe(true);
    expect(childrenOf({ children: [], smallestHeightCm: 110 })).toEqual([{ name: null, heightCm: 110 }]);
  });

  it('refuses what does not make sense', () => {
    expect(parseProfile({ ...base, children: [{ name: 'Léa', heightCm: 40 }] })).toBeNull();
    expect(parseProfile({ ...base, children: [{ name: 3, heightCm: 120 }] })).toBeNull();
    expect(parseProfile({ ...base, children: Array.from({ length: 9 }, () => ({ name: null, heightCm: 120 })), size: 20 })).toBeNull();
    expect(parseProfile({ ...base, size: 2, children: kids })).toBeNull();
    expect(parseProfile({ ...base, children: 'Léa' })).toBeNull();
    expect(parseProfile({ ...base, escape: 'oui' })).toBeNull();
    // No child: no escapade.
    expect(parseProfile({ ...base, children: [] })?.escape).toBe(false);
    expect(parseProfile({ ...base, size: MAX_GROUP_SIZE })?.size).toBe(MAX_GROUP_SIZE);
  });

  it('adds the other group’s smaller child when two groups merge', () => {
    const storage = new MemoryStorage();
    const store = new AppStore({ storage, fetchFn: null, realNow: () => at(10) });
    store.saveProfile(parseProfile({ ...base, children: kids.slice(0, 1) })!);
    const before = store.getState().persisted.profile!;
    expect(before.smallestHeightCm).toBe(125);
    expect(store.applyMerge({ dest: 'dlp', wishes: [['dlp-dumbo', 'must']], repeats: {} }, 9, 90, new Set(['dlp-dumbo']))).toBe(true);
    const after = store.getState().persisted.profile!;
    expect(after.size).toBe(9);
    expect(after.children.map((c) => c.heightCm)).toEqual([125, 90]);
    expect(after.smallestHeightCm).toBe(90);
    // What is saved reads back the same.
    expect(parseProfile(JSON.parse(JSON.stringify(after)))).toEqual(after);
    store.stop();
  });
});
