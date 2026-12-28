import { describe, expect, it } from 'vitest';
import { NO_LAYERS, categoryOf, enrichCatalog, isMeetName, suitsChildren, factsOf } from '../src/domain/rideFacts';
import type { Attraction, Place, Show } from '../src/domain/types';
import { foldOpen, parseFolds, withFold } from '../src/ui/listFolds';
import { demoCatalog } from '../src/data/demo';
import { seedCatalog } from '../src/data/catalog';

const ride = (id: string, name: string): Attraction => ({ kind: 'ride', id, name, park: 'p', land: 'L', lat: 0, lon: 0, durationMin: 5, minHeightCm: 0, singleRider: false, premierAccess: false, intensity: 1 });
const show: Show = { kind: 'show', id: 's', name: 'Grande parade', park: 'p', land: 'L', lat: 0, lon: 0, durationMin: 20, arriveBeforeMin: { low: 10, mid: 20, high: 30 } };

describe('Rencontres de personnages', () => {
  it('reconnaît les rencontres à leur nom, en plusieurs langues', () => {
    for (const n of ['Meet Mickey Mouse', 'Meet & Greet Pluto', 'Rencontre avec Astérix', 'Princess Pavilion', 'Le Pavillon des Princesses', 'Starport: A Star Wars Encounter', 'Incontra Peppa Pig']) {
      expect(isMeetName(n), n).toBe(true);
    }
    for (const n of ['Big Thunder Mountain', 'Meeting Point', 'Greenwood Walk']) {
      expect(isMeetName(n), n).toBe(false);
    }
  });

  it('range attractions, rencontres et spectacles dans leur sous-liste', () => {
    const catalog = enrichCatalog(new Map<string, Place>([['a', ride('a', 'Big Thunder Mountain')], ['m', ride('m', 'Meet Mickey Mouse')], ['s', show]]), NO_LAYERS);
    expect(categoryOf(catalog.get('a')!)).toBe('ride');
    expect(categoryOf(catalog.get('m')!)).toBe('meet');
    expect(categoryOf(catalog.get('s')!)).toBe('show');
    // A meet suits young children.
    expect(suitsChildren(factsOf(catalog.get('m')!)!, 90)).toBe(true);
  });

  it('laisse le visiteur reclasser une rencontre en attraction', () => {
    const layers = { ...NO_LAYERS, visitor: new Map([['m', { type: 'dark' as const }]]) };
    const catalog = enrichCatalog(new Map<string, Place>([['m', ride('m', 'Meet the Ghosts')]]), layers);
    expect(categoryOf(catalog.get('m')!)).toBe('ride');
  });

  it('ajoute des rencontres à la démo seulement, pas au référentiel du mode direct', () => {
    const demo = [...demoCatalog().values()].filter((p) => categoryOf(p) === 'meet');
    expect(demo.length).toBeGreaterThanOrEqual(2);
    expect([...seedCatalog().values()].some((p) => isMeetName(p.name))).toBe(false);
  });
});

describe('Sous-listes repliables', () => {
  it('ouvre par défaut la première sous-liste du parc seulement', () => {
    expect(foldOpen({}, 'dlp', 'ride', 'ride')).toBe(true);
    expect(foldOpen({}, 'dlp', 'meet', 'ride')).toBe(false);
    expect(foldOpen({}, 'pdf', 'show', 'show')).toBe(true);
  });

  it('garde le choix du visiteur, parc par parc', () => {
    const f = withFold(withFold({}, 'dlp', 'ride', false), 'dlp', 'show', true);
    expect(foldOpen(f, 'dlp', 'ride', 'ride')).toBe(false);
    expect(foldOpen(f, 'dlp', 'show', 'ride')).toBe(true);
    expect(foldOpen(f, 'daw', 'ride', 'ride')).toBe(true);
    expect(parseFolds(JSON.stringify(f))).toEqual(f);
  });

  it('valide ce qui est relu du téléphone', () => {
    expect(parseFolds(null)).toEqual({});
    expect(parseFolds('pas du json')).toEqual({});
    expect(parseFolds('[true]')).toEqual({});
    expect(parseFolds(JSON.stringify({ 'dlp:ride': false, 'dlp:autre': true, '<img>:ride': true, 'daw:show': 'oui', ['x'.repeat(50) + ':ride']: true }))).toEqual({ 'dlp:ride': false });
    expect(parseFolds('{"a:ride":true,' + '"b":1,'.repeat(1000) + '"c:ride":true}')).toEqual({});
  });

  it('borne le nombre de choix gardés', () => {
    let f = {};
    for (let i = 0; i < 80; i++) f = withFold(f, `p${i}`, 'ride', false);
    expect(Object.keys(f)).toHaveLength(60);
    expect(foldOpen(f, 'p79', 'ride', 'ride')).toBe(false);
  });
});
