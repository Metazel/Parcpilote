import { useState } from 'preact/hooks';
import { type Mystery as M, type Suspect, mysteryScore, newMystery } from './logic';

const COLOR: Record<Suspect['color'], string> = { rouge: '#d6342f', bleu: '#2f5fd6', vert: '#2f9e44', jaune: '#e8b100' };

function Portrait({ s }: { s: Suspect }) {
  return (
    <svg class="suspect-face" viewBox="0 0 40 40" aria-hidden="true" focusable="false">
      <path d="M8 40v-6a12 12 0 0 1 24 0v6z" fill={COLOR[s.color]} />
      <circle cx="20" cy="17" r="8" fill="#f1c9a0" />
      {s.hat && <path d="M10 12h20M13 12V5h14v7" fill="#2a1a4a" stroke="#2a1a4a" stroke-width="2" />}
      {s.glasses ? (
        <g fill="none" stroke="#2a1a4a" stroke-width="1.4">
          <circle cx="16.5" cy="17" r="2.6" />
          <circle cx="23.5" cy="17" r="2.6" />
          <path d="M19.1 17h1.8" />
        </g>
      ) : (
        <g fill="#2a1a4a">
          <circle cx="17" cy="17" r="1" />
          <circle cx="23" cy="17" r="1" />
        </g>
      )}
      <path d="M17 21q3 2 6 0" stroke="#2a1a4a" stroke-width="1.2" fill="none" />
    </svg>
  );
}

function traits(s: Suspect): string {
  return [s.hat ? 'chapeau' : 'sans chapeau', s.glasses ? 'lunettes' : 'sans lunettes', `habit ${s.color}`, `ce matin ${s.place}`].join(', ');
}

/** L'enquête du reporter: read the clues one at a time, rule suspects out, accuse. */
export function Mystery({ best, onScore }: { best: number; onScore: (n: number) => void }) {
  const [m, setM] = useState<M>(() => newMystery(Math.floor(Math.random() * 1e6)));
  const [read, setRead] = useState(1);
  const [out, setOut] = useState<ReadonlySet<number>>(new Set());
  const [wrong, setWrong] = useState(0);
  const [done, setDone] = useState<number | null>(null);
  const [say, setSay] = useState('');

  const restart = () => {
    setM(newMystery(Math.floor(Math.random() * 1e6)));
    setRead(1);
    setOut(new Set());
    setWrong(0);
    setDone(null);
    setSay('Nouvelle enquête.');
  };

  const toggle = (i: number) => {
    const next = new Set(out);
    if (next.has(i)) next.delete(i);
    else next.add(i);
    setOut(next);
  };

  const accuse = (i: number) => {
    if (done !== null) return;
    if (i === m.culprit) {
      const score = mysteryScore(read, m.clues.length, wrong);
      setDone(score);
      onScore(score);
      setSay(`Bravo ! ${m.suspects[i]!.name.split(',')[0]} avait ${m.object}. ${score} points.`);
    } else {
      setWrong(wrong + 1);
      setOut(new Set(out).add(i));
      setSay(`${m.suspects[i]!.name.split(',')[0]} est innocent${m.suspects[i]!.name.includes(', la ') ? 'e' : ''} : continuez l’enquête.`);
    }
  };

  return (
    <div class="game mystery">
      <p class="game-lead">
        Ce matin, quelqu’un a pris <strong>{m.object}</strong>. Six suspects, des indices : écartez les innocents, puis accusez le coupable. Moins vous lisez d’indices, plus vous marquez de points
        (record : <span class="num">{best}</span>).
      </p>
      <h3 class="game-sub">Indices</h3>
      <ol class="clues">
        {m.clues.slice(0, read).map((c, i) => (
          <li key={i}>{c}</li>
        ))}
      </ol>
      {done === null && read < m.clues.length && (
        <button class="btn" type="button" onClick={() => setRead(read + 1)}>
          Indice suivant ({m.clues.length - read} restant{m.clues.length - read > 1 ? 's' : ''})
        </button>
      )}
      <h3 class="game-sub">Suspects</h3>
      <ul class="suspects">
        {m.suspects.map((s, i) => (
          <li key={s.name} class={`suspect${out.has(i) ? ' suspect-out' : ''}${done !== null && i === m.culprit ? ' suspect-culprit' : ''}`}>
            <Portrait s={s} />
            <span class="suspect-text">
              <span class="suspect-name">{s.name}</span>
              <span class="suspect-traits">{traits(s)}</span>
            </span>
            {done === null && (
              <span class="suspect-actions">
                <button class="btn btn-small btn-quiet" type="button" aria-pressed={out.has(i)} onClick={() => toggle(i)} aria-label={`Écarter ${s.name.split(',')[0]}`}>
                  Écarter
                </button>
                <button class="btn btn-small" type="button" onClick={() => accuse(i)} aria-label={`Accuser ${s.name.split(',')[0]}`}>
                  Accuser
                </button>
              </span>
            )}
          </li>
        ))}
      </ul>
      {done !== null && (
        <button class="btn btn-primary btn-block game-big" type="button" onClick={restart}>
          Nouvelle enquête
        </button>
      )}
      <p class="game-say" role="status">
        {say}
      </p>
    </div>
  );
}
