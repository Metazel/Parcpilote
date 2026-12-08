import { useEffect, useRef, useState } from 'preact/hooks';
import { destination } from '../../data/destinations';
import { GROUP_PREFIX, MEET_PREFIX, parseMeeting, parseStatus } from '../../data/groups';
import { SHARE_PREFIX, parseShare } from '../../data/share';
import { useAppState, useStore } from '../context';
import { MergeDialog } from './Groups';

/** Reads a list link once (at start or when the address changes), then removes it from the address. */
export function useShareLink(): void {
  const store = useStore();
  useEffect(() => {
    const read = () => {
      const { hash } = window.location;
      if (!hash.startsWith(SHARE_PREFIX) && !hash.startsWith(GROUP_PREFIX) && !hash.startsWith(MEET_PREFIX)) return;
      // The message must not stay in the address (history, screenshots, a second reading).
      history.replaceState(null, '', window.location.pathname + window.location.search);
      const st = store.getState();
      // Each message is checked against its own park: it may come from a park not yet on screen.
      const park = (d: string) => (d === st.resort.def.id ? (st.resort.def.center ?? st.resort.parks[0]?.entrance ?? null) : destination(d).center);
      if (hash.startsWith(SHARE_PREFIX)) store.offerShare(parseShare(hash));
      else if (hash.startsWith(GROUP_PREFIX)) void store.receiveStatus(parseStatus(hash, st.now, park));
      else void store.offerMeeting(parseMeeting(hash, st.now, park));
    };
    read();
    window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  }, [store]);
}

/** A received list: nothing changes until the visitor chooses. */
export function ShareOffer() {
  const store = useStore();
  const { pendingShare, persisted, resort } = useAppState();
  const ref = useRef<HTMLElement>(null);
  const [merging, setMerging] = useState(false);
  useEffect(() => {
    if (pendingShare) ref.current?.focus();
    setMerging(false);
  }, [pendingShare]);
  if (!pendingShare) return null;
  const park = destination(pendingShare.dest).name;
  const must = pendingShare.wishes.filter(([, p]) => p === 'must').length;
  const n = pendingShare.wishes.length;
  const otherPark = pendingShare.dest !== resort.def.id;
  const hasList = (otherPark ? (persisted.saved[pendingShare.dest]?.wishes.length ?? 0) : persisted.wishes.length) > 0;
  return (
    <section class="panel share-offer" ref={ref} tabIndex={-1} aria-labelledby="share-offer-title">
      <h2 id="share-offer-title">Liste reçue</h2>
      <p>
        {park} : {n} attraction{n > 1 ? 's' : ''}, dont {must} incontournable{must > 1 ? 's' : ''}.
        {otherPark && ` L’appliquer fait passer l’application sur ${park} ; votre liste de ${resort.def.name} est gardée pour plus tard.`}
      </p>
      {merging ? (
        <MergeDialog list={pendingShare} onCancel={() => setMerging(false)} />
      ) : (
      <div class="row">
        <button class="btn btn-primary" type="button" onClick={() => void store.applyShare('replace')}>
          {hasList ? 'Remplacer ma liste' : 'Utiliser cette liste'}
        </button>
        {hasList && (
          <button class="btn" type="button" onClick={() => void store.applyShare('add')}>
            Ajouter à ma liste
          </button>
        )}
        {hasList && !otherPark && (
          <button class="btn" type="button" onClick={() => setMerging(true)}>
            Finir la visite ensemble
          </button>
        )}
        <button class="btn btn-quiet" type="button" onClick={() => store.dismissShare()}>
          Ignorer
        </button>
      </div>
      )}
    </section>
  );
}
