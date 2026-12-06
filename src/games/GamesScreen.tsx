import { useState } from 'preact/hooks';
import { Defense } from './Defense';
import { type GameId, featuredGame } from './logic';
import { Mystery } from './Mystery';
import { loadScores, saveScore } from './scores';
import { Tower, type TowerSkin } from './Tower';
import { WhoIs } from './WhoIs';

/**
 * « Jeux pour patienter »: four small games for the queue, all available whatever the park;
 * the park's own one comes first. Offline, nothing sent, best scores kept on the phone.
 * Loaded only when opened, so the rest of the app stays light.
 */

const SKINS: Record<string, TowerSkin> = {
  dlp: { title: 'La tour du château', sky: '#2a1760', blocks: ['#f3e8ff', '#e2559e', '#5b6ee8', '#ffd76a'], ground: '#4a7bd8' },
  futuroscope: { title: 'La tour de cristal', sky: '#0b2a42', blocks: ['#a8ecff', '#6fd3f5', '#e6fbff', '#3fb4e0'], ground: '#123a52' },
  puydufou: { title: 'Le donjon', sky: '#2c1d4a', blocks: ['#cdbb98', '#bfae8b', '#d8c8a6', '#a8916c'], ground: '#3a2a3e' },
  asterix: { title: 'La tour de bois', sky: '#7cc2ec', blocks: ['#b9854a', '#9b6a35', '#d8a86c', '#8a5c2c'], ground: '#4f9a3a' },
};
const DEFAULT_SKIN: TowerSkin = { title: 'La tour de blocs', sky: '#1f3a6e', blocks: ['#ff5d73', '#ffd23f', '#3ad1c4', '#a78bfa'], ground: '#2f6fa8' };

const GAMES: Record<GameId, { title: (dest: string) => string; pitch: string }> = {
  tour: { title: (d) => (SKINS[d] ?? DEFAULT_SKIN).title, pitch: 'Empilez les blocs le plus haut possible : un seul bouton, au bon moment.' },
  defense: { title: () => 'Défends le village', pitch: 'Les légions romaines attaquent un village gaulois : frondeurs et palissades, tour par tour.' },
  enquete: { title: () => 'L’enquête du reporter', pitch: 'Un objet a disparu : lisez les indices, écartez les suspects, trouvez le coupable.' },
  quiestce: { title: () => 'Qui est-ce ? Histoire de France', pitch: 'Devinez la grande figure de l’histoire en posant le moins de questions possible.' },
};

export default function GamesScreen({ destId, parkName }: { destId: string; parkName: string }) {
  const [game, setGame] = useState<GameId | null>(null);
  const [scores, setScores] = useState(() => loadScores(localStorage));
  const [record, setRecord] = useState(false);
  const first = featuredGame(destId);
  const order: GameId[] = [first, ...(['tour', 'defense', 'enquete', 'quiestce'] as const).filter((g) => g !== first)];

  const onScore = (id: GameId) => (n: number) => {
    const beat = saveScore(localStorage, id, n);
    setRecord(beat && n > 0);
    setScores(loadScores(localStorage));
  };

  if (game) {
    const best = scores[game] ?? 0;
    return (
      <section class="games" aria-labelledby="game-title">
        <button class="btn btn-quiet btn-small" type="button" onClick={() => (setGame(null), setRecord(false))}>
          Tous les jeux
        </button>
        <h1 id="game-title">{GAMES[game].title(destId)}</h1>
        {record && <p class="game-record">Nouveau record !</p>}
        {game === 'tour' && <Tower skin={SKINS[destId] ?? DEFAULT_SKIN} best={best} onScore={onScore('tour')} />}
        {game === 'defense' && <Defense best={best} onScore={onScore('defense')} />}
        {game === 'enquete' && <Mystery best={best} onScore={onScore('enquete')} />}
        {game === 'quiestce' && <WhoIs best={best} onScore={onScore('quiestce')} />}
      </section>
    );
  }

  return (
    <section class="games" aria-labelledby="games-title">
      <h1 id="games-title">Jeux pour patienter</h1>
      <p class="hint">Pour passer le temps dans la file : sans réseau, rien n’est envoyé, les records restent sur ce téléphone.</p>
      <ul class="games-list">
        {order.map((id) => (
          <li key={id}>
            <button type="button" class={`game-card game-card-${id}`} onClick={() => setGame(id)}>
              <span class="game-card-title">{GAMES[id].title(destId)}</span>
              {id === first && (first !== 'tour' || SKINS[destId]) && <span class="game-card-tag">Le jeu de {parkName}</span>}
              <span class="game-card-pitch">{GAMES[id].pitch}</span>
              <span class="game-card-best">Record : {scores[id] ?? 0}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
