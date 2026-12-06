import { useEffect, useRef, useState } from 'preact/hooks';
import { DECKS, type DeckId, LOOKS, TRAPS, bacRound, deal, shuffled } from './family';

const seed = () => Math.floor(Math.random() * 1e6);

/** A countdown that pauses when the app is hidden; null duration: no countdown. */
function useCountdown(seconds: number | null, running: boolean, onEnd: () => void): number | null {
  const [left, setLeft] = useState(seconds);
  const end = useRef(onEnd);
  end.current = onEnd;
  useEffect(() => setLeft(seconds), [seconds, running]);
  useEffect(() => {
    if (!running || seconds === null) return;
    const id = setInterval(() => {
      if (document.hidden) return;
      setLeft((l) => {
        if (l === null) return l;
        if (l <= 1) {
          clearInterval(id);
          end.current();
          return 0;
        }
        return l - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [running, seconds]);
  return left;
}

function TimerChoice({ value, onChange, name, disabled }: { value: number | null; onChange: (v: number | null) => void; name: string; disabled?: boolean }) {
  const options: ReadonlyArray<readonly [number | null, string]> = [
    [60, '1 min'],
    [90, '1 min 30'],
    [null, 'Sans minuteur'],
  ];
  return (
    <fieldset class="game-pace" hidden={disabled}>
      <legend>Durée</legend>
      <div class="segmented">
        {options.map(([v, label]) => (
          <label key={label}>
            <input type="radio" name={name} checked={value === v} onChange={() => onChange(v)} />
            <span>{label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/**
 * Qui suis-je ? One player holds the phone on their forehead, the others give clues without
 * saying the word. « Trouvé » or « Passer », then pass the phone on.
 */
export function WhoAmI({ best, onScore }: { best: number; onScore: (n: number) => void }) {
  const [deck, setDeck] = useState<DeckId>('animaux');
  const [time, setTime] = useState<number | null>(60);
  const [cards, setCards] = useState<string[]>([]);
  const [i, setI] = useState(0);
  const [found, setFound] = useState<string[]>([]);
  const [running, setRunning] = useState(false);
  const [say, setSay] = useState('');

  const stop = () => {
    setRunning(false);
    onScore(found.length);
    setSay(`Fin du tour : ${found.length} mot${found.length > 1 ? 's' : ''} trouvé${found.length > 1 ? 's' : ''}. Passez le téléphone !`);
  };
  const left = useCountdown(time, running, stop);

  const start = () => {
    setCards(deal(deck, seed()));
    setI(0);
    setFound([]);
    setRunning(true);
    setSay('Téléphone sur le front : les autres font deviner le mot.');
  };
  const next = (ok: boolean) => {
    if (ok) setFound([...found, cards[i]!]);
    if (i + 1 >= cards.length) {
      setI(i + 1);
      stop();
    } else setI(i + 1);
  };

  return (
    <div class="game whoami">
      {!running && (
        <>
          <p class="game-lead">
            Un joueur pose le téléphone sur son front, écran vers les autres, qui lui font deviner le mot sans le dire. Record : <span class="num">{best}</span> mots.
          </p>
          <div class="field">
            <label for="whoami-deck">Thème</label>
            <select id="whoami-deck" value={deck} onChange={(e) => setDeck((e.target as HTMLSelectElement).value as DeckId)}>
              {(Object.keys(DECKS) as DeckId[]).map((d) => (
                <option key={d} value={d}>
                  {DECKS[d].label}
                </option>
              ))}
            </select>
          </div>
          <TimerChoice value={time} onChange={setTime} name="whoami-time" />
          <button class="btn btn-primary btn-block game-big" type="button" onClick={start}>
            {found.length > 0 ? 'Joueur suivant' : 'Commencer'}
          </button>
        </>
      )}
      {running && cards[i] && (
        <>
          <p class="whoami-time num" aria-live="off">
            {left === null ? `${found.length} trouvé${found.length > 1 ? 's' : ''}` : `${left} s, ${found.length} trouvé${found.length > 1 ? 's' : ''}`}
          </p>
          <p class="whoami-word" aria-live="polite">
            {cards[i]}
          </p>
          <div class="row whoami-buttons">
            <button class="btn btn-primary game-big" type="button" onClick={() => next(true)}>
              Trouvé !
            </button>
            <button class="btn game-big" type="button" onClick={() => next(false)}>
              Passer
            </button>
          </div>
          <button class="btn btn-quiet btn-small" type="button" onClick={stop}>
            Arrêter le tour
          </button>
        </>
      )}
      {!running && found.length > 0 && <p class="hint">Trouvés : {found.join(', ')}.</p>}
      <p class="game-say" role="status">
        {say}
      </p>
    </div>
  );
}

/** Le petit bac du parc: a letter, five categories, everyone answers out loud. */
export function ParkBac() {
  const [round, setRound] = useState(() => bacRound(seed()));
  const [time, setTime] = useState<number | null>(90);
  const [running, setRunning] = useState(false);
  const [say, setSay] = useState('');
  const left = useCountdown(time, running, () => {
    setRunning(false);
    setSay('Temps écoulé : chacun donne ses réponses, un point par bonne réponse, deux si personne n’a la même.');
  });
  const again = () => {
    setRound(bacRound(seed()));
    setRunning(true);
    setSay('Nouvelle lettre : à vous de jouer !');
  };
  return (
    <div class="game bac">
      <p class="game-lead">Trouvez un mot qui commence par la lettre pour chaque catégorie. Chacun répond à voix haute, ou sur un papier.</p>
      <p class="bac-letter" aria-label={`Lettre ${round.letter}`}>
        {round.letter}
      </p>
      <ol class="bac-list">
        {round.categories.map((c) => (
          <li key={c}>{c}</li>
        ))}
      </ol>
      {running && left !== null && <p class="whoami-time num">{left} s</p>}
      <TimerChoice value={time} onChange={setTime} name="bac-time" disabled={running} />
      <button class="btn btn-primary btn-block game-big" type="button" onClick={again}>
        {running ? 'Nouvelle lettre' : 'Lancer une lettre'}
      </button>
      <p class="game-say" role="status">
        {say}
      </p>
    </div>
  );
}

/** Ni oui ni non: answer the others' questions without saying « oui » or « non ». */
export function NeitherYesNorNo({ best, onScore }: { best: number; onScore: (n: number) => void }) {
  const [start, setStart] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  const [traps] = useState(() => shuffled(TRAPS, seed()));
  const [t, setT] = useState(0);
  const [say, setSay] = useState('');
  useEffect(() => {
    if (start === null) return;
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, [start]);
  const secs = start === null ? 0 : Math.floor((now - start) / 1000);
  const lost = () => {
    const s = Math.floor((Date.now() - (start ?? Date.now())) / 1000);
    setStart(null);
    onScore(s);
    setSay(`Perdu après ${s} secondes ! Au suivant.`);
  };
  return (
    <div class="game nioui">
      <p class="game-lead">
        Un joueur répond aux questions des autres sans jamais dire « oui » ni « non ». Le chrono tourne jusqu’à ce qu’il se trompe. Record : <span class="num">{best}</span> s.
      </p>
      {start === null ? (
        <button class="btn btn-primary btn-block game-big" type="button" onClick={() => (setStart(Date.now()), setNow(Date.now()), setSay('C’est parti !'))}>
          Lancer le chrono
        </button>
      ) : (
        <>
          <p class="whoami-time num">{secs} s</p>
          <p class="hint">Question piège : « {traps[t % traps.length]} »</p>
          <button class="btn btn-small" type="button" onClick={() => setT(t + 1)}>
            Autre question
          </button>
          <button class="btn btn-primary btn-block game-big" type="button" onClick={lost}>
            Il ou elle a dit oui ou non !
          </button>
        </>
      )}
      <p class="game-say" role="status">
        {say}
      </p>
    </div>
  );
}

/** Cherche et trouve: observation challenges around the queue, for the little ones. */
export function LookAround() {
  const [cards, setCards] = useState(() => shuffled(LOOKS, seed()));
  const [i, setI] = useState(0);
  const [won, setWon] = useState(0);
  const card = cards[i % cards.length]!;
  return (
    <div class="game look">
      <p class="game-lead">Regardez autour de vous dans la file : le premier qui trouve gagne le défi.</p>
      <p class="whoami-word look-card" aria-live="polite">
        {card}
      </p>
      <p class="game-score">
        Défis réussis : <strong class="num">{won}</strong>
      </p>
      <div class="row whoami-buttons">
        <button class="btn btn-primary game-big" type="button" onClick={() => (setWon(won + 1), setI(i + 1))}>
          Trouvé !
        </button>
        <button class="btn game-big" type="button" onClick={() => setI(i + 1)}>
          Défi suivant
        </button>
      </div>
      {i >= cards.length && (
        <button class="btn btn-quiet btn-small" type="button" onClick={() => (setCards(shuffled(LOOKS, seed())), setI(0), setWon(0))}>
          Recommencer
        </button>
      )}
    </div>
  );
}
