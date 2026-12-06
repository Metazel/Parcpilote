/**
 * Games to pass the time in a queue. Pure logic, tested; the screens only draw it.
 * Everything runs on the phone, offline, with nothing sent anywhere.
 */

/** Small deterministic generator (mulberry32): the same seed gives the same game. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(r: () => number, list: readonly T[]): T {
  return list[Math.floor(r() * list.length)]!;
}

function shuffle<T>(r: () => number, list: readonly T[]): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/* ---- La tour de blocs ------------------------------------------------------- */

export const STACK_WIDTH = 100;
const PERFECT = 2.5;

export interface Block {
  readonly x: number;
  readonly w: number;
}

export interface StackState {
  readonly blocks: readonly Block[];
  /** The block swinging above the tower. */
  readonly moving: Block;
  /** +1 to the right, -1 to the left. */
  readonly dir: 1 | -1;
  readonly over: boolean;
  readonly perfects: number;
}

export function newStack(): StackState {
  return { blocks: [{ x: 20, w: 60 }], moving: { x: 0, w: 60 }, dir: 1, over: false, perfects: 0 };
}

/** Units per second for a pace, a little faster at each floor. */
export function stackSpeed(pace: 'calm' | 'normal' | 'fast', floors: number): number {
  const base = pace === 'calm' ? 28 : pace === 'normal' ? 50 : 78;
  return base * Math.min(1.8, 1 + floors * 0.035);
}

/** Moves the swinging block, bouncing on both sides. */
export function swing(s: StackState, dtSec: number, speed: number): StackState {
  if (s.over) return s;
  let x = s.moving.x + s.dir * speed * dtSec;
  let dir = s.dir;
  const max = STACK_WIDTH - s.moving.w;
  for (let i = 0; i < 4 && (x < 0 || x > max); i++) {
    if (x > max) {
      x = 2 * max - x;
      dir = -1;
    } else if (x < 0) {
      x = -x;
      dir = 1;
    }
  }
  return { ...s, moving: { x: Math.max(0, Math.min(max, x)), w: s.moving.w }, dir };
}

export type DropResult = 'perfect' | 'cut' | 'miss';

/** Drops the block: what overlaps stays, the rest falls; nothing overlaps: the game ends. */
export function drop(s: StackState): { state: StackState; result: DropResult; kept: number } {
  if (s.over) return { state: s, result: 'miss', kept: 0 };
  const top = s.blocks[s.blocks.length - 1]!;
  const m = s.moving;
  if (Math.abs(m.x - top.x) <= PERFECT) {
    // Nearly aligned: snapped, and a few perfect drops in a row widen the block again.
    const perfects = s.perfects + 1;
    const w = perfects >= 3 ? Math.min(60, top.w + 4) : top.w;
    const placed = { x: Math.max(0, Math.min(STACK_WIDTH - w, top.x - (w - top.w) / 2)), w };
    return { state: { blocks: [...s.blocks, placed], moving: { x: 0, w }, dir: 1, over: false, perfects }, result: 'perfect', kept: 1 };
  }
  const left = Math.max(top.x, m.x);
  const right = Math.min(top.x + top.w, m.x + m.w);
  if (right - left <= 0.5) return { state: { ...s, over: true }, result: 'miss', kept: 0 };
  const placed = { x: left, w: right - left };
  const start = s.blocks.length % 2 === 0 ? 0 : STACK_WIDTH - placed.w;
  return {
    state: { blocks: [...s.blocks, placed], moving: { x: start, w: placed.w }, dir: start === 0 ? 1 : -1, over: false, perfects: 0 },
    result: 'cut',
    kept: placed.w / m.w,
  };
}

export function floors(s: StackState): number {
  return s.blocks.length - 1;
}

/* ---- Défends le village (tour par tour) --------------------------------------- */

export const LANES = 4;
export const COLS = 7;
export const DEFENSE_TURNS = 14;

export type DefenderKind = 'frondeur' | 'palissade';
export const DEFENDER_COST: Record<DefenderKind, number> = { frondeur: 3, palissade: 2 };
const DEFENDER_HP: Record<DefenderKind, number> = { frondeur: 2, palissade: 5 };

export interface Unit {
  readonly lane: number;
  readonly col: number;
  readonly hp: number;
}
export interface Defender extends Unit {
  readonly kind: DefenderKind;
}
export interface Roman extends Unit {
  readonly kind: 'legionnaire' | 'centurion';
}

export interface DefenseState {
  readonly turn: number;
  readonly coins: number;
  readonly lives: number;
  readonly defenders: readonly Defender[];
  readonly romans: readonly Roman[];
  readonly repelled: number;
  readonly seed: number;
  readonly status: 'playing' | 'won' | 'lost';
}

export function newDefense(seed: number): DefenseState {
  return { turn: 0, coins: 6, lives: 3, defenders: [], romans: spawn(seed, 0), repelled: 0, seed, status: 'playing' };
}

/** Who arrives at a turn: more and stronger as the siege goes on, none on the last turns. */
function spawn(seed: number, turn: number): Roman[] {
  if (turn >= DEFENSE_TURNS - 3) return [];
  const r = rng(seed * 31 + turn);
  const count = turn < 3 ? 1 : turn < 8 ? (r() < 0.5 ? 1 : 2) : 2;
  const lanes = shuffle(r, Array.from({ length: LANES }, (_, i) => i)).slice(0, count);
  return lanes.map((lane) => (turn >= 6 && r() < 0.35 ? { lane, col: COLS - 1, hp: 4, kind: 'centurion' } : { lane, col: COLS - 1, hp: 2, kind: 'legionnaire' }));
}

export function canPlace(s: DefenseState, kind: DefenderKind, lane: number, col: number): boolean {
  return (
    s.status === 'playing' &&
    lane >= 0 &&
    lane < LANES &&
    col >= 0 &&
    col < COLS - 1 &&
    s.coins >= DEFENDER_COST[kind] &&
    !s.defenders.some((d) => d.lane === lane && d.col === col) &&
    !s.romans.some((x) => x.lane === lane && x.col === col)
  );
}

export function place(s: DefenseState, kind: DefenderKind, lane: number, col: number): DefenseState {
  if (!canPlace(s, kind, lane, col)) return s;
  return { ...s, coins: s.coins - DEFENDER_COST[kind], defenders: [...s.defenders, { kind, lane, col, hp: DEFENDER_HP[kind] }] };
}

export interface TurnReport {
  readonly hits: number;
  readonly repelled: number;
  readonly breached: number;
  readonly arrived: number;
}

/** End of the turn: slingers throw, Romans attack or advance, newcomers arrive. */
export function endTurn(s: DefenseState): { state: DefenseState; report: TurnReport } {
  if (s.status !== 'playing') return { state: s, report: { hits: 0, repelled: 0, breached: 0, arrived: 0 } };
  let romans = s.romans.map((x) => ({ ...x }));
  let hits = 0;
  for (const d of s.defenders) {
    if (d.kind !== 'frondeur') continue;
    const target = romans.filter((x) => x.lane === d.lane && x.col > d.col && x.hp > 0).sort((a, b) => a.col - b.col)[0];
    if (target) {
      target.hp -= 1;
      hits++;
    }
  }
  const repelled = romans.filter((x) => x.hp <= 0).length;
  romans = romans.filter((x) => x.hp > 0);
  let defenders = s.defenders.map((d) => ({ ...d }));
  let breached = 0;
  const moved: Roman[] = [];
  for (const x of [...romans].sort((a, b) => a.col - b.col)) {
    const blocker = defenders.find((d) => d.lane === x.lane && d.col === x.col - 1 && d.hp > 0);
    if (blocker) {
      blocker.hp -= x.kind === 'centurion' ? 2 : 1;
      moved.push(x);
    } else if (x.col - 1 < 0) {
      breached++;
    } else if (moved.some((y) => y.lane === x.lane && y.col === x.col - 1)) {
      moved.push(x);
    } else {
      moved.push({ ...x, col: x.col - 1 });
    }
  }
  defenders = defenders.filter((d) => d.hp > 0);
  const turn = s.turn + 1;
  const arrivals = spawn(s.seed, turn).filter((n) => !moved.some((x) => x.lane === n.lane && x.col === n.col));
  const lives = Math.max(0, s.lives - breached);
  const all = [...moved, ...arrivals];
  const status = lives === 0 ? 'lost' : turn >= DEFENSE_TURNS && all.length === 0 ? 'won' : turn >= DEFENSE_TURNS + 6 ? 'won' : 'playing';
  return {
    state: { ...s, turn, coins: s.coins + 2 + repelled, lives, defenders, romans: all, repelled: s.repelled + repelled, status },
    report: { hits, repelled, breached, arrived: arrivals.length },
  };
}

/* ---- L'enquête --------------------------------------------------------------- */

export interface Suspect {
  readonly name: string;
  readonly hat: boolean;
  readonly glasses: boolean;
  readonly color: 'rouge' | 'bleu' | 'vert' | 'jaune';
  /** Where they were this morning, with its preposition (« à la gare », « au port »). */
  readonly place: 'à la gare' | 'au marché' | 'au port' | 'au musée';
}

const PEOPLE = [
  'Firmin, le marchand de glaces',
  'Odette, la photographe',
  'Basile, le jardinier',
  'Léon, le contrôleur',
  'Mia, la musicienne',
  'Hector, le magicien',
  'Rosa, la cuisinière',
  'Jules, le peintre',
  'Nina, la journaliste',
  'Marcel, le facteur',
  'Lucie, la pilote',
  'Victor, l’horloger',
];
const COLORS: Suspect['color'][] = ['rouge', 'bleu', 'vert', 'jaune'];
const PLACES: Suspect['place'][] = ['à la gare', 'au marché', 'au port', 'au musée'];

export interface Mystery {
  readonly object: string;
  readonly suspects: readonly Suspect[];
  readonly culprit: number;
  /** In the order they are revealed; together they leave only the culprit. */
  readonly clues: readonly string[];
}

const OBJECTS = ['la clé du manège', 'la carte au trésor', 'le chapeau du chef d’orchestre', 'la recette du nougat', 'le carnet de croquis'];

function describe(fact: Fact, yes: boolean): string {
  switch (fact.kind) {
    case 'hat':
      return yes ? 'Le coupable porte un chapeau.' : 'Le coupable ne porte pas de chapeau.';
    case 'glasses':
      return yes ? 'Le coupable porte des lunettes.' : 'Le coupable ne porte pas de lunettes.';
    case 'color':
      return yes ? `Le coupable est habillé en ${fact.value}.` : `Le coupable n’est pas habillé en ${fact.value}.`;
    case 'place':
      return yes ? `Le coupable était ${fact.value} ce matin.` : `Le coupable n’était pas ${fact.value} ce matin.`;
  }
}

type Fact = { kind: 'hat' } | { kind: 'glasses' } | { kind: 'color'; value: Suspect['color'] } | { kind: 'place'; value: Suspect['place'] };

function holds(s: Suspect, f: Fact): boolean {
  switch (f.kind) {
    case 'hat':
      return s.hat;
    case 'glasses':
      return s.glasses;
    case 'color':
      return s.color === f.value;
    case 'place':
      return s.place === f.value;
  }
}

export function newMystery(seed: number): Mystery {
  const r = rng(seed);
  const names = shuffle(r, PEOPLE).slice(0, 6);
  const suspects: Suspect[] = names.map((name) => ({ name, hat: r() < 0.5, glasses: r() < 0.5, color: pick(r, COLORS), place: pick(r, PLACES) }));
  const culprit = Math.floor(r() * suspects.length);
  const c = suspects[culprit]!;
  const facts: Fact[] = shuffle(r, [{ kind: 'hat' }, { kind: 'glasses' }, ...COLORS.map((value) => ({ kind: 'color' as const, value })), ...PLACES.map((value) => ({ kind: 'place' as const, value }))]);
  let left = suspects.map((_, i) => i);
  const clues: string[] = [];
  // Each clue rules out at least one innocent, until only the culprit is left.
  for (const f of facts) {
    if (left.length === 1) break;
    const truth = holds(c, f);
    const keep = left.filter((i) => holds(suspects[i]!, f) === truth);
    if (keep.length < left.length) {
      clues.push(describe(f, truth));
      left = keep;
    }
  }
  if (left.length > 1) {
    // Two suspects alike on every point: tell them apart by name.
    const other = left.find((i) => i !== culprit)!;
    clues.push(`${suspects[other]!.name.split(',')[0]} a un alibi solide.`);
    for (const i of left) if (i !== culprit && i !== other) clues.push(`${suspects[i]!.name.split(',')[0]} a un alibi solide.`);
  }
  return { object: pick(r, OBJECTS), suspects, culprit, clues };
}

/** Fewer clues read, more points; a wrong accusation costs. */
export function mysteryScore(cluesRead: number, total: number, wrong: number): number {
  return Math.max(0, 100 - Math.max(0, cluesRead - 1) * Math.round(60 / Math.max(1, total)) - wrong * 30);
}

/* ---- Qui est-ce ? Grandes figures de l'histoire de France ----------------------- */

export interface Figure {
  readonly name: string;
  readonly born: number;
  readonly woman: boolean;
  readonly crowned: boolean;
  readonly emperor: boolean;
  readonly church: boolean;
  readonly writer: boolean;
  readonly louis: boolean;
  readonly executed: boolean;
  readonly assassinated: boolean;
  /** Birth year uncertain: shown as « vers ». */
  readonly approx: boolean;
}

const F = (name: string, born: number, flags: Partial<Omit<Figure, 'name' | 'born'>> = {}): Figure => ({
  name,
  born,
  woman: false,
  crowned: false,
  emperor: false,
  church: false,
  writer: false,
  louis: false,
  executed: false,
  assassinated: false,
  approx: false,
  ...flags,
});

/** Historical facts only (birth years rounded where uncertain). */
export const FIGURES: readonly Figure[] = [
  F('Vercingétorix', -80, { executed: true, approx: true }),
  F('Clovis', 466, { crowned: true, approx: true }),
  F('Charlemagne', 747, { crowned: true, emperor: true, approx: true }),
  F('Aliénor d’Aquitaine', 1122, { woman: true, crowned: true, approx: true }),
  F('Saint Louis', 1214, { crowned: true, louis: true }),
  F('Bertrand du Guesclin', 1320, { approx: true }),
  F('Jeanne d’Arc', 1412, { woman: true, executed: true }),
  F('François Ier', 1494, { crowned: true }),
  F('Catherine de Médicis', 1519, { woman: true, crowned: true }),
  F('Henri IV', 1553, { crowned: true, assassinated: true }),
  F('Richelieu', 1585, { church: true }),
  F('Louis XIV', 1638, { crowned: true, louis: true }),
  F('Marie-Antoinette', 1755, { woman: true, crowned: true, executed: true }),
  F('La Fayette', 1757),
  F('Napoléon Ier', 1769, { crowned: true, emperor: true }),
  F('Victor Hugo', 1802, { writer: true }),
];

export interface Question {
  readonly id: string;
  readonly text: string;
  readonly test: (f: Figure) => boolean;
}

export const QUESTIONS: readonly Question[] = [
  { id: 'woman', text: 'Est-ce une femme ?', test: (f) => f.woman },
  { id: 'crowned', text: 'A-t-il ou elle porté une couronne (roi, reine, empereur) ?', test: (f) => f.crowned },
  { id: 'emperor', text: 'A-t-il été empereur ?', test: (f) => f.emperor },
  { id: 'b1000', text: 'Est-il ou elle né avant l’an 1000 ?', test: (f) => f.born < 1000 },
  { id: 'b1500', text: 'Est-il ou elle né entre 1000 et 1500 ?', test: (f) => f.born >= 1000 && f.born < 1500 },
  { id: 'b1700', text: 'Est-il ou elle né entre 1500 et 1700 ?', test: (f) => f.born >= 1500 && f.born < 1700 },
  { id: 'after1700', text: 'Est-il ou elle né après 1700 ?', test: (f) => f.born >= 1700 },
  { id: 'louis', text: 'S’appelle-t-il Louis ?', test: (f) => f.louis },
  { id: 'church', text: 'Est-ce un homme d’Église ?', test: (f) => f.church },
  { id: 'writer', text: 'Est-ce surtout un écrivain ?', test: (f) => f.writer },
  { id: 'executed', text: 'A-t-il ou elle été exécuté ?', test: (f) => f.executed },
  { id: 'assassinated', text: 'A-t-il été assassiné ?', test: (f) => f.assassinated },
];

/** Fewer questions, more points; a wrong guess costs. */
export function guessScore(questions: number, wrong: number): number {
  return Math.max(0, 100 - Math.max(0, questions - 3) * 10 - wrong * 25);
}

/* ---- Which game each park puts first ------------------------------------------ */

export type GameId = 'tour' | 'defense' | 'enquete' | 'quiestce' | 'quisuisje' | 'petitbac' | 'nioui' | 'cherche';

const FEATURED: Record<string, GameId> = { asterix: 'defense', spirou: 'enquete', puydufou: 'quiestce' };

export function featuredGame(destId: string): GameId {
  return FEATURED[destId] ?? 'tour';
}
