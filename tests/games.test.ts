import { describe, expect, it } from 'vitest';
import {
  COLS,
  DEFENSE_TURNS,
  FIGURES,
  LANES,
  QUESTIONS,
  STACK_WIDTH,
  canPlace,
  drop,
  endTurn,
  featuredGame,
  floors,
  guessScore,
  mysteryScore,
  newDefense,
  newMystery,
  newStack,
  place,
  rng,
  stackSpeed,
  swing,
} from '../src/games/logic';

describe('La tour de blocs', () => {
  it('keeps what overlaps, and ends when nothing does', () => {
    let s = newStack();
    s = { ...s, moving: { x: 30, w: 60 } };
    const a = drop(s);
    expect(a.result).toBe('cut');
    expect(a.state.blocks.at(-1)).toEqual({ x: 30, w: 50 });
    expect(floors(a.state)).toBe(1);
    const b = drop({ ...a.state, moving: { x: 0, w: 50 } }); // overlaps 30..50
    expect(b.state.blocks.at(-1)).toEqual({ x: 30, w: 20 });
    const c = drop({ ...b.state, moving: { x: 70, w: 20 } });
    expect(c.result).toBe('miss');
    expect(c.state.over).toBe(true);
  });

  it('a nearly aligned drop is perfect, and three in a row widen the block', () => {
    let s = newStack();
    for (let i = 0; i < 3; i++) {
      const top = s.blocks.at(-1)!;
      s = drop({ ...s, moving: { x: top.x + 1, w: s.moving.w } }).state;
    }
    expect(s.perfects).toBe(3);
    expect(s.blocks.at(-1)!.w).toBe(60);
  });

  it('the block swings within the frame, faster as the tower grows', () => {
    let s = newStack();
    for (let i = 0; i < 100; i++) {
      s = swing(s, 0.13, stackSpeed('fast', 10));
      expect(s.moving.x).toBeGreaterThanOrEqual(0);
      expect(s.moving.x + s.moving.w).toBeLessThanOrEqual(STACK_WIDTH);
    }
    expect(stackSpeed('calm', 0)).toBeLessThan(stackSpeed('normal', 0));
    expect(stackSpeed('normal', 20)).toBeGreaterThan(stackSpeed('normal', 0));
  });
});

describe('Défends le village', () => {
  it('places defenders only where allowed and affordable', () => {
    let s = newDefense(7);
    expect(canPlace(s, 'frondeur', 0, COLS - 1)).toBe(false); // the Romans' column
    expect(canPlace(s, 'frondeur', LANES, 0)).toBe(false);
    s = place(s, 'frondeur', 1, 0);
    expect(s.coins).toBe(3);
    expect(canPlace(s, 'palissade', 1, 0)).toBe(false); // taken
    s = place(s, 'frondeur', 2, 0);
    expect(s.coins).toBe(0);
    expect(place(s, 'palissade', 3, 0)).toBe(s); // too poor
  });

  it('slingers repel Romans; an undefended lane costs a life', () => {
    let s = newDefense(3);
    const lane = s.romans[0]!.lane;
    s = place(s, 'frondeur', lane, 1);
    let repelled = 0;
    for (let t = 0; t < 4; t++) {
      const r = endTurn(s);
      repelled += r.report.repelled;
      s = r.state;
    }
    expect(repelled).toBeGreaterThanOrEqual(1);
    // Nobody defends: the village is overrun.
    let open = newDefense(3);
    for (let t = 0; t < 40 && open.status === 'playing'; t++) open = endTurn(open).state;
    expect(open.status).toBe('lost');
    expect(open.lives).toBe(0);
  });

  it('a steady defence holds the siege to the end', () => {
    let s = newDefense(11);
    for (let t = 0; t < DEFENSE_TURNS + 8 && s.status === 'playing'; t++) {
      for (let lane = 0; lane < LANES; lane++) {
        if (canPlace(s, 'frondeur', lane, 0)) s = place(s, 'frondeur', lane, 0);
        else if (canPlace(s, 'palissade', lane, 2)) s = place(s, 'palissade', lane, 2);
      }
      s = endTurn(s).state;
    }
    expect(s.status).toBe('won');
    expect(s.repelled).toBeGreaterThan(5);
  });
});

describe('L’enquête', () => {
  it('always has exactly one culprit left by the clues', () => {
    for (let seed = 1; seed < 300; seed++) {
      const m = newMystery(seed);
      expect(m.suspects).toHaveLength(6);
      // Replay the clues as a player would: each one keeps the suspects it fits.
      const left = m.suspects.map((s, i) => ({ s, i })).filter(({ s }) =>
        m.clues.every((c) => {
          const name = s.name.split(',')[0]!;
          if (c.endsWith('a un alibi solide.')) return !c.startsWith(name);
          const neg = c.includes('ne porte pas') || c.includes('n’est pas') || c.includes('n’était pas');
          const fits =
            c.includes('chapeau') ? s.hat : c.includes('lunettes') ? s.glasses : c.includes('habillé en') ? c.includes(s.color) : c.includes(s.place);
          return neg ? !fits : fits;
        }),
      );
      expect(left.map((x) => x.i), `graine ${seed}`).toEqual([m.culprit]);
    }
  });

  it('is the same for the same seed, and rewards few clues', () => {
    expect(newMystery(42)).toEqual(newMystery(42));
    expect(mysteryScore(1, 4, 0)).toBe(100);
    expect(mysteryScore(4, 4, 0)).toBeLessThan(mysteryScore(2, 4, 0));
    expect(mysteryScore(2, 4, 1)).toBeLessThan(mysteryScore(2, 4, 0));
  });
});

describe('Qui est-ce ? (histoire de France)', () => {
  it('every figure can be told apart by the questions', () => {
    const keys = FIGURES.map((f) => QUESTIONS.map((q) => (q.test(f) ? 1 : 0)).join(''));
    expect(new Set(keys).size).toBe(FIGURES.length);
  });

  it('a few facts are right', () => {
    const by = (n: string) => FIGURES.find((f) => f.name === n)!;
    expect(by('Jeanne d’Arc')).toMatchObject({ woman: true, executed: true, crowned: false });
    expect(by('Napoléon Ier')).toMatchObject({ emperor: true, crowned: true });
    expect(by('Henri IV').assassinated).toBe(true);
    expect(by('Louis XIV').born).toBe(1638);
    expect(guessScore(3, 0)).toBe(100);
    expect(guessScore(6, 1)).toBe(45);
  });
});

describe('games: shared', () => {
  it('each park puts its own game first; all games stay available everywhere', () => {
    expect(featuredGame('asterix')).toBe('defense');
    expect(featuredGame('spirou')).toBe('enquete');
    expect(featuredGame('puydufou')).toBe('quiestce');
    expect(featuredGame('dlp')).toBe('tour');
    const r = rng(1);
    const a = [r(), r()];
    const r2 = rng(1);
    expect([r2(), r2()]).toEqual(a);
  });
});

describe('game records', () => {
  it('are kept on the phone, validated, and only improve', async () => {
    const { MemoryStorage } = await import('./helpers');
    const { SCORES_KEY, loadScores, saveScore } = await import('../src/games/scores');
    const s = new MemoryStorage();
    expect(saveScore(s, 'tour', 7)).toBe(true);
    expect(saveScore(s, 'tour', 5)).toBe(false);
    expect(loadScores(s)).toEqual({ tour: 7 });
    s.setItem(SCORES_KEY, JSON.stringify({ tour: -3, defense: 1e9, enquete: 'x', quiestce: 40, autre: 5 }));
    expect(loadScores(s)).toEqual({ quiestce: 40 });
    s.setItem(SCORES_KEY, '{oops');
    expect(loadScores(s)).toEqual({});
  });
});

describe('family games', () => {
  it('word decks are clean and shuffled fairly', async () => {
    const { DECKS, deal, BAC_LETTERS, bacRound, LOOKS, TRAPS } = await import('../src/games/family');
    for (const [id, d] of Object.entries(DECKS)) {
      expect(new Set(d.words).size, id).toBe(d.words.length);
      expect(d.words.length, id).toBeGreaterThanOrEqual(16);
      expect(deal(id as keyof typeof DECKS, 3).sort()).toEqual([...d.words].sort());
    }
    expect(BAC_LETTERS).not.toMatch(/[KQWXYZ]/);
    for (let s = 0; s < 50; s++) {
      const r = bacRound(s);
      expect(BAC_LETTERS).toContain(r.letter);
      expect(new Set(r.categories).size).toBe(5);
    }
    expect(new Set(LOOKS).size).toBe(LOOKS.length);
    expect(new Set(TRAPS).size).toBe(TRAPS.length);
  });

  it('family games keep their records like the others', async () => {
    const { MemoryStorage } = await import('./helpers');
    const { loadScores, saveScore } = await import('../src/games/scores');
    const s = new MemoryStorage();
    saveScore(s, 'quisuisje', 9);
    saveScore(s, 'nioui', 42);
    expect(loadScores(s)).toEqual({ quisuisje: 9, nioui: 42 });
  });
});
