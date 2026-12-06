import { useEffect } from 'preact/hooks';
import { useAppState, useStore } from '../context';
import { Burst } from './Carnet';

/** Exploits just won: a medal and confetti above the tab bar for a few seconds, read aloud once. */
export function Celebration() {
  const store = useStore();
  const { celebration } = useAppState();
  useEffect(() => {
    if (!celebration) return;
    const t = setTimeout(() => store.endCelebration(), 4500);
    return () => clearTimeout(t);
  }, [celebration, store]);
  return (
    <div class="celebration-region" role="status">
      {celebration && (
        <div class="celebration" key={celebration.key}>
          <span class="celebration-medal" aria-hidden="true">
            <svg viewBox="0 0 40 48" width="34" height="41" focusable="false">
              <path d="M12 0h7l-4 16H8zM21 0h7l4 16h-7z" fill="#e0358a" />
              <circle cx="20" cy="30" r="15" fill="#f2b10f" />
              <path d="M20 21.5l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z" fill="#ffffff" />
            </svg>
            <Burst />
          </span>
          <span>
            <span class="celebration-kicker">Exploit débloqué</span>
            <span class="celebration-title">{celebration.titles.join(', ')}</span>
          </span>
          <button type="button" class="celebration-close" aria-label="Fermer" onClick={() => store.endCelebration()}>
            ×
          </button>
        </div>
      )}
    </div>
  );
}
