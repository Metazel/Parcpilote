import { useState } from 'preact/hooks';
import { Defense } from './Defense';
import { LookAround, NeitherYesNorNo, ParkBac, WhoAmI } from './FamilyGames';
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
  quisuisje: { title: () => 'Qui suis-je ?', pitch: 'Téléphone sur le front, les autres font deviner le mot : animaux, métiers, fête foraine, histoire.' },
  petitbac: { title: () => 'Le petit bac du parc', pitch: 'Une lettre, cinq catégories : chacun répond à voix haute.' },
  nioui: { title: () => 'Ni oui ni non', pitch: 'Répondre aux questions pièges sans dire oui ni non, le plus longtemps possible.' },
  cherche: { title: () => 'Cherche et trouve', pitch: 'Des défis d’observation dans la file, parfaits pour les petits.' },
};

const FAMILY: readonly GameId[] = ['quisuisje', 'cherche', 'petitbac', 'nioui'];
/** Games that keep a record (the others are scored out loud). */
const SCORED: ReadonlySet<GameId> = new Set(['tour', 'defense', 'enquete', 'quiestce', 'quisuisje', 'nioui']);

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
        {game === 'quisuisje' && <WhoAmI best={best} onScore={onScore('quisuisje')} />}
        {game === 'petitbac' && <ParkBac />}
        {game === 'nioui' && <NeitherYesNorNo best={best} onScore={onScore('nioui')} />}
        {game === 'cherche' && <LookAround />}
      </section>
    );
  }

  const card = (id: GameId) => (
    <li key={id}>
      <button type="button" class={`game-card game-card-${FAMILY.includes(id) ? 'family' : id}`} onClick={() => setGame(id)}>
        <span class="game-card-title">{GAMES[id].title(destId)}</span>
        {id === first && (first !== 'tour' || SKINS[destId]) && <span class="game-card-tag">Le jeu de {parkName}</span>}
        <span class="game-card-pitch">{GAMES[id].pitch}</span>
        {SCORED.has(id) && <span class="game-card-best">Record : {scores[id] ?? 0}</span>}
      </button>
    </li>
  );

  return (
    <section class="games" aria-labelledby="games-title">
      <h1 id="games-title">Jeux pour patienter</h1>
      <p class="hint">Pour passer le temps dans la file : sans réseau, rien n’est envoyé, les records restent sur ce téléphone.</p>
      <h2 class="games-group">À plusieurs, en famille</h2>
      <ul class="games-list">{FAMILY.map(card)}</ul>
      <h2 class="games-group">Chacun son tour</h2>
      <ul class="games-list">{order.map(card)}</ul>
    </section>
  );
}
