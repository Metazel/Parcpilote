import { useState } from 'preact/hooks';
import { COLS, DEFENDER_COST, DEFENSE_TURNS, type DefenderKind, type DefenseState, LANES, canPlace, endTurn, newDefense, place } from './logic';

const KIND_LABEL: Record<DefenderKind, string> = { frondeur: 'Frondeur', palissade: 'Palissade' };
const KIND_HELP: Record<DefenderKind, string> = {
  frondeur: 'lance une pierre par tour sur le premier Romain de son chemin',
  palissade: 'arrête les Romains qui la frappent, 5 coups',
};

function Gaul() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <circle cx="12" cy="7" r="4" fill="#f1c9a0" />
      <path d="M8 6c-2 2-2 6-1 8M16 6c2 2 2 6 1 8" stroke="#d98c2b" stroke-width="2" fill="none" stroke-linecap="round" />
      <path d="M6 22v-6a6 6 0 0 1 12 0v6z" fill="#3f8a3a" />
      <path d="M17 12l4-4" stroke="#6b4423" stroke-width="1.6" />
      <circle cx="21.5" cy="7.5" r="1.4" fill="#9a9a9a" />
    </svg>
  );
}

function Fence() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      {[3, 9, 15].map((x) => (
        <path key={x} d={`M${x} 22V8l3-4 3 4v14z`} fill={x === 9 ? '#8a5c2c' : '#9b6a35'} />
      ))}
      <path d="M2 12h20M2 18h20" stroke="#6b4423" stroke-width="1.6" />
    </svg>
  );
}

function Roman({ chief }: { chief: boolean }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M6 22v-6a6 6 0 0 1 12 0v6z" fill="#c62f2f" />
      <circle cx="12" cy="8" r="4" fill="#f1c9a0" />
      <path d="M7.5 7.5a4.5 4.5 0 0 1 9 0z" fill="#c9a227" />
      {chief ? <path d="M5 4h14" stroke="#c62f2f" stroke-width="3" stroke-linecap="round" /> : <path d="M12 3V0.5" stroke="#c62f2f" stroke-width="3" stroke-linecap="round" />}
      <rect x="2" y="13" width="5" height="8" rx="1.5" fill="#c9a227" />
    </svg>
  );
}

/**
 * Défends le village: Roman legions march on a Gaulish village, lane by lane. Turn by turn
 * (no reflexes needed): place slingers and palisades, then end the turn.
 * History and Gauls in general, no comic-book character.
 */
export function Defense({ best, onScore }: { best: number; onScore: (n: number) => void }) {
  const [seed, setSeed] = useState(() => Math.floor(Math.random() * 1e6));
  const [s, setS] = useState<DefenseState>(() => newDefense(seed));
  const [kind, setKind] = useState<DefenderKind>('frondeur');
  const [say, setSay] = useState('Les légions approchent : placez vos défenseurs, puis « Fin du tour ».');

  const restart = () => {
    const next = Math.floor(Math.random() * 1e6);
    setSeed(next);
    setS(newDefense(next));
    setSay('Nouveau siège : placez vos défenseurs.');
  };

  const cell = (lane: number, col: number) => {
    if (s.status !== 'playing') return;
    if (!canPlace(s, kind, lane, col)) {
      setSay(s.coins < DEFENDER_COST[kind] ? `Pas assez de pièces pour un ${KIND_LABEL[kind].toLowerCase()} (${DEFENDER_COST[kind]}).` : 'Case occupée ou interdite.');
      return;
    }
    setS(place(s, kind, lane, col));
    setSay(`${KIND_LABEL[kind]} placé sur le chemin ${lane + 1}, case ${col + 1}.`);
  };

  const next = () => {
    const { state, report } = endTurn(s);
    setS(state);
    const parts = [];
    if (report.repelled) parts.push(`${report.repelled} Romain${report.repelled > 1 ? 's' : ''} repoussé${report.repelled > 1 ? 's' : ''}`);
    if (report.breached) parts.push(`le village est touché (${state.lives} vie${state.lives > 1 ? 's' : ''})`);
    if (report.arrived) parts.push(`${report.arrived} nouveau${report.arrived > 1 ? 'x' : ''} Romain${report.arrived > 1 ? 's' : ''} en vue`);
    if (state.status === 'won') {
      onScore(state.repelled * 10 + state.lives * 20);
      setSay(`Victoire ! Le village tient : ${state.repelled} Romains repoussés.`);
    } else if (state.status === 'lost') {
      onScore(state.repelled * 10);
      setSay(`Le village est tombé au tour ${state.turn}. ${state.repelled} Romains repoussés.`);
    } else {
      setSay(`Tour ${state.turn} : ${parts.join(', ') || 'rien à signaler'}.`);
    }
  };

  const at = (lane: number, col: number) => {
    const d = s.defenders.find((x) => x.lane === lane && x.col === col);
    if (d) return { label: `${KIND_LABEL[d.kind]}, ${d.hp} point${d.hp > 1 ? 's' : ''} de vie`, draw: d.kind === 'frondeur' ? <Gaul /> : <Fence />, cls: 'def' };
    const r = s.romans.find((x) => x.lane === lane && x.col === col);
    if (r) return { label: `${r.kind === 'centurion' ? 'Centurion' : 'Légionnaire'}, ${r.hp} point${r.hp > 1 ? 's' : ''} de vie`, draw: <Roman chief={r.kind === 'centurion'} />, cls: 'foe' };
    return { label: 'vide', draw: null, cls: '' };
  };

  return (
    <div class="game defense">
      <p class="game-score">
        Tour <span class="num">{Math.min(s.turn + 1, DEFENSE_TURNS)}</span> sur {DEFENSE_TURNS}, pièces <strong class="num">{s.coins}</strong>, vies{' '}
        <span class="hearts" aria-label={`${s.lives} sur 3`}>
          {'♥'.repeat(s.lives)}
          <span class="hearts-lost">{'♥'.repeat(3 - s.lives)}</span>
        </span>
        , record <span class="num">{best}</span>
      </p>
      <fieldset class="game-pace">
        <legend>Défenseur à placer</legend>
        <div class="segmented">
          {(['frondeur', 'palissade'] as const).map((k) => (
            <label key={k}>
              <input type="radio" name="defense-kind" checked={kind === k} onChange={() => setKind(k)} />
              <span>
                {KIND_LABEL[k]} ({DEFENDER_COST[k]})
              </span>
            </label>
          ))}
        </div>
        <p class="hint">
          {KIND_LABEL[kind]} : {KIND_HELP[kind]}.
        </p>
      </fieldset>
      <div class="defense-field" role="group" aria-label="Le champ de bataille : le village est à gauche, les Romains arrivent par la droite">
        {Array.from({ length: LANES }, (_, lane) => (
          <div class="defense-lane" key={lane} role="group" aria-label={`Chemin ${lane + 1}`}>
            <span class="defense-village" aria-hidden="true">
              <svg viewBox="0 0 24 24">
                <path d="M3 22v-8h18v8z" fill="#d8a86c" />
                <path d="M1 15q11-16 22 0z" fill="#e9c35e" />
              </svg>
            </span>
            {Array.from({ length: COLS }, (_, col) => {
              const c = at(lane, col);
              return (
                <button key={col} type="button" class={`defense-cell ${c.cls}`} aria-label={`Chemin ${lane + 1}, case ${col + 1} : ${c.label}`} onClick={() => cell(lane, col)}>
                  {c.draw}
                </button>
              );
            })}
          </div>
        ))}
      </div>
      <div class="game-actions">
        {s.status === 'playing' ? (
          <button class="btn btn-primary btn-block game-big" type="button" onClick={next}>
            Fin du tour
          </button>
        ) : (
          <button class="btn btn-primary btn-block game-big" type="button" onClick={restart}>
            Nouveau siège
          </button>
        )}
      </div>
      <p class="game-say" role="status">
        {say}
      </p>
    </div>
  );
}
