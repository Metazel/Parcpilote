import { describe, expect, it } from 'vitest';
import { BOARD_MAX, boardOf, cellOf, roll } from '../src/domain/board';
import type { PlanStep } from '../src/domain/types';
import { SWIPE_TRIGGER_PX, revealSide, swipeSide } from '../src/ui/swipe';

const step = (id: string, at: number, kind: PlanStep['kind'] = 'ride'): PlanStep =>
  ({ kind, targetId: id, name: `Nom ${id}`, arriveAt: at, startAt: at + 10, endAt: at + 20, position: { park: 'p1', lat: 0, lon: 0 } }) as unknown as PlanStep;
const done = (id: string, at: number) => ({ id, kind: 'ride' as const, name: `Nom ${id}`, at, park: 'p1' });

describe('plateau du jour', () => {
  it('met les cases faites, puis le pion sur la prochaine étape, puis les suivantes', () => {
    const b = boardOf([done('b', 20), done('a', 10)], [step('c', 30), step('d', 40, 'show')], [['a', 'must'], ['c', 'must'], ['d', 'nice']]);
    expect(b.squares.map((s) => `${s.state}:${s.name}`)).toEqual(['done:Nom a', 'done:Nom b', 'here:Nom c', 'ahead:Nom d']);
    expect(b.here).toBe(2);
    expect(b.squares[3]?.at).toBe(50); // spectacle : heure de début
    expect([b.done, b.total, b.mustDone, b.mustTotal]).toEqual([2, 4, 1, 2]);
  });

  it('sans étape restante, aucun pion : le plateau est terminé', () => {
    const b = boardOf([done('a', 10)], [], []);
    expect(b.here).toBeNull();
    expect(b.squares).toHaveLength(1);
  });

  it('une longue journée garde la fin du passé et tout l’avenir, dans la limite', () => {
    const log = Array.from({ length: 30 }, (_, i) => done(`x${i}`, i));
    const b = boardOf(log, [step('n', 99)], [], BOARD_MAX);
    expect(b.squares).toHaveLength(BOARD_MAX);
    expect(b.squares.at(-1)?.state).toBe('here');
    expect(b.squares[0]?.name).toBe(`Nom x${30 - (BOARD_MAX - 1)}`);
    expect(b.done).toBe(30);
    // Futur plus long que la limite : au moins deux cases faites restent visibles.
    const long = boardOf(log, Array.from({ length: 40 }, (_, i) => step(`s${i}`, 100 + i)), [], 10);
    expect(long.squares.slice(0, 2).every((s) => s.state === 'done')).toBe(true);
    expect(long.squares[long.here!]?.state).toBe('here');
  });

  it('le plateau de Plan replie les cases faites au-delà des deux dernières', () => {
    const log = Array.from({ length: 6 }, (_, i) => done(`x${i}`, i));
    const b = boardOf(log, [step('n', 99), step('m', 120)], [], BOARD_MAX, 2);
    expect(b.squares.map((s) => s.state)).toEqual(['done', 'done', 'here', 'ahead']);
    expect(b.squares[0]?.name).toBe('Nom x4');
    expect(b.done).toBe(6);
    expect(b.here).toBe(2);
    expect(boardOf([], [step('n', 99)], [], BOARD_MAX, 2).here).toBe(0);
  });

  it('le plateau serpente : ligne paire de gauche à droite, impaire de droite à gauche', () => {
    expect([0, 1, 2, 3, 4, 5, 6].map((i) => cellOf(i, 3))).toEqual([
      { row: 0, col: 0 },
      { row: 0, col: 1 },
      { row: 0, col: 2 },
      { row: 1, col: 2 },
      { row: 1, col: 1 },
      { row: 1, col: 0 },
      { row: 2, col: 0 },
    ]);
  });

  it('le dé tire un choix valide, même avec une source aberrante', () => {
    expect(roll(6, () => 0)).toBe(0);
    expect(roll(6, () => 0.9999999)).toBe(5);
    expect(roll(6, () => 1)).toBe(5);
    expect(roll(6, () => Number.NaN)).toBe(0);
    expect(roll(3, () => -2)).toBe(0);
    expect(roll(0)).toBe(-1);
    for (let k = 0; k < 200; k++) expect(roll(4)).toBeGreaterThanOrEqual(0);
  });
});

describe('glisser le billet', () => {
  it('ne déclenche qu’au-delà du seuil et seulement du côté qui a une action', () => {
    expect(swipeSide(SWIPE_TRIGGER_PX, true, true)).toBe('right');
    expect(swipeSide(SWIPE_TRIGGER_PX - 1, true, true)).toBeNull();
    expect(swipeSide(-SWIPE_TRIGGER_PX, true, true)).toBe('left');
    expect(swipeSide(-200, false, true)).toBeNull();
    expect(swipeSide(200, true, false)).toBeNull();
  });

  it('ne révèle un côté qu’au-delà d’une petite zone morte', () => {
    expect([revealSide(0), revealSide(24), revealSide(25), revealSide(-25), revealSide(-10)]).toEqual([null, null, 'right', 'left', null]);
  });
});
