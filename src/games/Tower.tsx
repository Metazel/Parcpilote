import { useEffect, useRef, useState } from 'preact/hooks';
import { type StackState, STACK_WIDTH, drop, floors, newStack, stackSpeed, swing } from './logic';

type Pace = 'calm' | 'normal' | 'fast';
const PACE_LABEL: Record<Pace, string> = { calm: 'Calme', normal: 'Normal', fast: 'Rapide' };
const BLOCK_H = 8;
const VIEW_H = 120;
const SHOWN = 11;

export interface TowerSkin {
  readonly title: string;
  readonly sky: string;
  readonly blocks: readonly string[];
  readonly ground: string;
}

/**
 * La tour de blocs: a block swings above the tower; drop it at the right moment, what
 * overhangs falls. One button (or Space / Enter), three paces, pause when the app is hidden.
 */
export function Tower({ skin, best, onScore }: { skin: TowerSkin; best: number; onScore: (n: number) => void }) {
  const [pace, setPace] = useState<Pace>('normal');
  const [s, setS] = useState<StackState>(newStack);
  const [running, setRunning] = useState(false);
  const [say, setSay] = useState('');
  const state = useRef(s);
  state.current = s;

  useEffect(() => {
    if (!running) return;
    let last = performance.now();
    let id = 0;
    const loop = (t: number) => {
      const dt = Math.min(0.05, (t - last) / 1000);
      last = t;
      setS((cur) => swing(cur, dt, stackSpeed(pace, floors(cur))));
      id = requestAnimationFrame(loop);
    };
    id = requestAnimationFrame(loop);
    const hide = () => document.hidden && setRunning(false);
    document.addEventListener('visibilitychange', hide);
    return () => {
      cancelAnimationFrame(id);
      document.removeEventListener('visibilitychange', hide);
    };
  }, [running, pace]);

  const start = () => {
    setS(newStack());
    setSay('C’est parti : touchez « Lâcher » quand le bloc est au-dessus de la tour.');
    setRunning(true);
  };

  const release = () => {
    if (!running) return;
    const { state: next, result, kept } = drop(state.current);
    setS(next);
    const n = floors(next);
    if (result === 'miss') {
      setRunning(false);
      onScore(floors(state.current));
      setSay(`Raté : la tour s’arrête à ${floors(state.current)} étage${floors(state.current) > 1 ? 's' : ''}.`);
    } else if (result === 'perfect') {
      setSay(`Étage ${n} : parfait !`);
    } else {
      setSay(`Étage ${n} : ${Math.round(kept * 100)} % du bloc gardé.`);
    }
  };

  const n = floors(s);
  const shift = Math.max(0, s.blocks.length - SHOWN) * BLOCK_H;
  const yOf = (i: number) => VIEW_H - (i + 1) * BLOCK_H + shift;

  return (
    <div class="game tower">
      <fieldset class="game-pace" hidden={running}>
        <legend>Vitesse</legend>
        <div class="segmented">
          {(['calm', 'normal', 'fast'] as const).map((p) => (
            <label key={p}>
              <input type="radio" name="tower-pace" checked={pace === p} onChange={() => setPace(p)} />
              <span>{PACE_LABEL[p]}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <p class="game-score">
        Étages : <strong class="num">{n}</strong>, record : <span class="num">{best}</span>
      </p>
      <svg class="tower-view" viewBox={`0 0 ${STACK_WIDTH} ${VIEW_H}`} role="img" aria-label={`Tour de ${n} étage${n > 1 ? 's' : ''}`} onClick={release}>
        <rect width={STACK_WIDTH} height={VIEW_H} fill={skin.sky} />
        <rect y={VIEW_H - BLOCK_H + shift} width={STACK_WIDTH} height={BLOCK_H * 4} fill={skin.ground} />
        {s.blocks.map((b, i) =>
          yOf(i) < -BLOCK_H ? null : (
            <g key={i}>
              <rect x={b.x} y={yOf(i)} width={b.w} height={BLOCK_H - 0.6} rx="1" fill={skin.blocks[i % skin.blocks.length]} />
              <rect x={b.x} y={yOf(i)} width={b.w} height="1.6" fill="#ffffff" opacity="0.35" />
            </g>
          ),
        )}
        {!s.over && (
          <rect class="tower-moving" x={s.moving.x} y={yOf(s.blocks.length) - 6} width={s.moving.w} height={BLOCK_H - 0.6} rx="1" fill={skin.blocks[s.blocks.length % skin.blocks.length]} stroke="#ffffff" stroke-width="0.6" />
        )}
      </svg>
      <div class="game-actions">
        {running ? (
          <button class="btn btn-primary btn-block game-big" type="button" onClick={release}>
            Lâcher
          </button>
        ) : (
          <button class="btn btn-primary btn-block game-big" type="button" onClick={start}>
            {s.over || n > 0 ? 'Rejouer' : 'Commencer'}
          </button>
        )}
      </div>
      <p class="game-say" role="status">
        {say}
      </p>
    </div>
  );
}
