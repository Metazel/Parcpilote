import { useState } from 'preact/hooks';
import { FIGURES, QUESTIONS, guessScore } from './logic';

/**
 * Qui est-ce ? Les grandes figures de l'histoire de France. ParcPilote thinks of a figure;
 * ask yes/no questions (the figures that do not fit are set aside), then name the figure.
 */
export function WhoIs({ best, onScore }: { best: number; onScore: (n: number) => void }) {
  const [secret, setSecret] = useState(() => Math.floor(Math.random() * FIGURES.length));
  const [asked, setAsked] = useState<ReadonlyArray<{ id: string; yes: boolean }>>([]);
  const [wrong, setWrong] = useState<ReadonlySet<number>>(new Set());
  const [done, setDone] = useState<number | null>(null);
  const [say, setSay] = useState('');

  const target = FIGURES[secret]!;
  const fits = (i: number) => !wrong.has(i) && asked.every((a) => QUESTIONS.find((q) => q.id === a.id)!.test(FIGURES[i]!) === a.yes);
  const left = FIGURES.map((_, i) => i).filter(fits);

  const ask = (id: string) => {
    const q = QUESTIONS.find((x) => x.id === id)!;
    const yes = q.test(target);
    const next = [...asked, { id, yes }];
    setAsked(next);
    const remaining = FIGURES.filter((f, i) => !wrong.has(i) && next.every((a) => QUESTIONS.find((x) => x.id === a.id)!.test(f) === a.yes)).length;
    setSay(`${q.text} ${yes ? 'Oui' : 'Non'}. ${remaining} personnage${remaining > 1 ? 's' : ''} possible${remaining > 1 ? 's' : ''}.`);
  };

  const guess = (i: number) => {
    if (done !== null) return;
    if (i === secret) {
      const score = guessScore(asked.length, wrong.size);
      setDone(score);
      onScore(score);
      setSay(`Bravo, c’était ${target.name} ! ${score} points.`);
    } else {
      setWrong(new Set(wrong).add(i));
      setSay(`Ce n’est pas ${FIGURES[i]!.name}.`);
    }
  };

  const restart = () => {
    setSecret(Math.floor(Math.random() * FIGURES.length));
    setAsked([]);
    setWrong(new Set());
    setDone(null);
    setSay('Nouveau personnage : posez vos questions.');
  };

  const free = QUESTIONS.filter((q) => !asked.some((a) => a.id === q.id));

  return (
    <div class="game whois">
      <p class="game-lead">
        J’ai choisi une grande figure de l’histoire de France. Posez des questions, puis touchez son nom. Moins de questions, plus de points (record : <span class="num">{best}</span>).
      </p>
      {asked.length > 0 && (
        <ul class="answers">
          {asked.map((a) => (
            <li key={a.id}>
              {QUESTIONS.find((q) => q.id === a.id)!.text} <strong>{a.yes ? 'Oui' : 'Non'}</strong>
            </li>
          ))}
        </ul>
      )}
      {done === null && free.length > 0 && (
        <div class="field">
          <label for="whois-q">Question</label>
          <select id="whois-q" value="" onChange={(e) => (e.target as HTMLSelectElement).value && ask((e.target as HTMLSelectElement).value)}>
            <option value="">Choisir une question…</option>
            {free.map((q) => (
              <option key={q.id} value={q.id}>
                {q.text}
              </option>
            ))}
          </select>
        </div>
      )}
      <h3 class="game-sub">
        Personnages ({left.length} possible{left.length > 1 ? 's' : ''})
      </h3>
      <ul class="figures">
        {FIGURES.map((f, i) => {
          const ok = fits(i);
          return (
            <li key={f.name}>
              <button
                type="button"
                class={`figure${ok ? '' : ' figure-out'}${done !== null && i === secret ? ' figure-found' : ''}`}
                onClick={() => guess(i)}
                disabled={done !== null}
                aria-label={`${f.name}${ok ? '' : ', écarté'}`}
              >
                <span class="figure-name">{f.name}</span>
                {done !== null && <span class="figure-year">né{f.woman ? 'e' : ''} {f.approx ? 'vers' : 'en'} {f.born < 0 ? `${-f.born} av. J.-C.` : f.born}</span>}
              </button>
            </li>
          );
        })}
      </ul>
      {done !== null && (
        <button class="btn btn-primary btn-block game-big" type="button" onClick={restart}>
          Nouveau personnage
        </button>
      )}
      <p class="game-say" role="status">
        {say}
      </p>
    </div>
  );
}
