import { useEffect, useRef, useState } from 'preact/hooks';
import { GROUP_NAME_MAX, cleanGroupName, meetingLink, statusLink, type GroupStatus, type MeetingProposal } from '../../data/groups';
import { destination } from '../../data/destinations';
import type { SharedList } from '../../data/share';
import { MINUTE, formatHM, parkWallTime } from '../../domain/time';
import type { MergeItem } from '../../state/store';
import { useAppState, useStore } from '../context';
import type { Tab } from '../context';
import { ShareButton } from './ShareButton';

/** « il y a 12 min », « il y a 1 h 05 ». */
export function ago(at: number, now: number): string {
  const m = Math.max(0, Math.round((now - at) / MINUTE));
  if (m < 1) return 'à l’instant';
  if (m < 60) return `il y a ${m} min`;
  return `il y a ${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;
}

/** A message gets old fast in a park: past this, it says so. */
const STALE_MIN = 30;

export function statusText(s: GroupStatus, link: string): string {
  const next = s.next ? ` Ensuite : ${s.next.label} vers ${formatHM(s.next.at)}.` : '';
  return `« ${s.name} » : nous sommes à ${s.place.label} (${formatHM(s.at)}).${next}\nPour nous voir sur la carte de ParcPilote : ${link}\n${NEWCOMER_LINE}`;
}

export function meetingText(m: MeetingProposal, link: string): string {
  return `« ${m.from} » propose un rendez-vous à ${formatHM(m.at)} : ${m.place.label} (${m.minutes} min ensemble).\nPour l’ajouter à votre plan ParcPilote : ${link}\n${NEWCOMER_LINE}`;
}

/** For a recipient who does not have the app yet. */
export const NEWCOMER_LINE = 'Pas encore ParcPilote ? Le lien l’ouvre dans le navigateur, sans compte ni installation.';

/** "14:30" → minutes after midnight, or null. */
function clock(v: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(v);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  return h < 24 && min < 60 ? h * 60 + min : null;
}

function OurName({ onDone }: { onDone: () => void }) {
  const store = useStore();
  const { persisted } = useAppState();
  const [value, setValue] = useState(persisted.settings.groupName);
  const [error, setError] = useState('');
  return (
    <form
      class="field"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (!store.setGroupName(value)) {
          setError('Donnez un nom à votre groupe, par exemple « les parents » (lettres et chiffres).');
          document.getElementById('group-name')?.focus();
          return;
        }
        setError('');
        onDone();
      }}
    >
      <label for="group-name">Nom de notre groupe</label>
      <input
        id="group-name"
        type="text"
        maxLength={GROUP_NAME_MAX}
        autoComplete="off"
        placeholder="les parents"
        value={value}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={error ? 'group-name-err' : undefined}
        onInput={(e) => setValue((e.target as HTMLInputElement).value)}
      />
      {error && (
        <p class="field-error" id="group-name-err">
          {error}
        </p>
      )}
      <button type="submit" class="btn btn-small">
        Enregistrer le nom
      </button>
    </form>
  );
}

/** « Where we are », sent by message. */
function SendStatus() {
  const store = useStore();
  const { persisted } = useAppState();
  const choices = store.placeChoices();
  const [key, setKey] = useState(choices[0]?.key ?? '');
  const [naming, setNaming] = useState(!persisted.settings.groupName);
  if (naming) return <OurName onDone={() => setNaming(false)} />;
  if (choices.length === 0) return <p class="muted">Lieux du parc pas encore chargés.</p>;
  const current = choices.some((c) => c.key === key) ? key : choices[0]!.key;
  return (
    <div class="group-form">
      <p class="hint">
        Vous êtes « {persisted.settings.groupName} ».{' '}
        <button type="button" class="btn btn-quiet btn-small" onClick={() => setNaming(true)}>
          Changer le nom
        </button>
      </p>
      <div class="field">
        <label for="status-place">Où êtes-vous ?</label>
        <select id="status-place" value={current} onChange={(e) => setKey((e.target as HTMLSelectElement).value)}>
          {choices.map((c) => (
            <option key={c.key} value={c.key}>
              {c.label}
            </option>
          ))}
        </select>
      </div>
      <ShareButton
        id="send-status"
        label="Envoyer où on est"
        title="Où on est"
        text={() => {
          const s = store.statusToSend(current);
          return s ? statusText(s, statusLink(location.href, s)) : '';
        }}
      />
    </div>
  );
}

/** A meeting added to our plan, then sent to the other group. */
function MeetingForm({ preset, onDone }: { preset: { key?: string; with?: string; at?: number } | null; onDone: () => void }) {
  const store = useStore();
  const { now, persisted } = useAppState();
  const choices = store.placeChoices();
  const others = persisted.day.groups;
  const defaultAt = preset?.at ?? now + 30 * MINUTE;
  const [key, setKey] = useState(preset?.key ?? choices[0]?.key ?? '');
  const [time, setTime] = useState(formatHM(Math.ceil(defaultAt / (5 * MINUTE)) * 5 * MINUTE));
  const [minutes, setMinutes] = useState('15');
  const [withName, setWithName] = useState(preset?.with ?? others[0]?.name ?? '');
  const [error, setError] = useState('');
  const theirs = others.map((g) => ({ key: `grp:${g.name}`, label: `Là où sont « ${g.name} » : ${g.place.label}`, place: g.place }));
  const all = [...theirs, ...choices];

  const submit = (e: Event) => {
    e.preventDefault();
    const min = clock(time);
    const choice = all.find((c) => c.key === key) ?? all[0];
    let at = min === null ? null : parkWallTime(now, min);
    if (at !== null && at < now - 60 * MINUTE) at += 24 * 60 * MINUTE; // after midnight: tomorrow
    const ok = choice && at !== null && store.setMeeting({ place: choice.place, at, minutes: Number(minutes), with: cleanGroupName(withName) || null });
    if (!ok) {
      setError('Choisissez une heure dans au moins 5 minutes, par exemple 15:30.');
      document.getElementById('meet-time')?.focus();
      return;
    }
    setError('');
    onDone();
  };

  return (
    <form class="group-form" onSubmit={submit} noValidate>
      <div class="field">
        <label for="meet-place">Où ?</label>
        <select id="meet-place" value={key} onChange={(e) => setKey((e.target as HTMLSelectElement).value)}>
          {all.map((c) => (
            <option key={c.key} value={c.key}>
              {c.label}
            </option>
          ))}
        </select>
      </div>
      <div class="field field-inline">
        <label for="meet-time">À quelle heure ?</label>
        <input
          id="meet-time"
          type="time"
          value={time}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={error ? 'meet-time-err' : undefined}
          onInput={(e) => setTime((e.target as HTMLInputElement).value)}
        />
      </div>
      {error && (
        <p class="field-error" id="meet-time-err">
          {error}
        </p>
      )}
      <div class="field field-inline">
        <label for="meet-length">Temps ensemble</label>
        <select id="meet-length" value={minutes} onChange={(e) => setMinutes((e.target as HTMLSelectElement).value)}>
          <option value="5">Juste se retrouver</option>
          <option value="15">15 min</option>
          <option value="30">30 min</option>
          <option value="60">1 h</option>
        </select>
      </div>
      <div class="field">
        <label for="meet-with">Avec quel groupe ?</label>
        <input id="meet-with" type="text" maxLength={GROUP_NAME_MAX} autoComplete="off" list="meet-with-names" value={withName} onInput={(e) => setWithName((e.target as HTMLInputElement).value)} />
        <datalist id="meet-with-names">
          {others.map((g) => (
            <option key={g.name} value={g.name} />
          ))}
        </datalist>
      </div>
      <div class="row">
        <button type="submit" class="btn btn-primary btn-small">
          Ajouter le rendez-vous au plan
        </button>
        <button type="button" class="btn btn-quiet btn-small" onClick={onDone}>
          Annuler
        </button>
      </div>
    </form>
  );
}

/** The other groups' latest news. Without `go` (before the group is described), text only. */
function GroupNews({ go, onMeet }: { go?: (tab: Tab) => void; onMeet?: (preset: { key?: string; with?: string; at?: number }) => void }) {
  const store = useStore();
  const { persisted, now } = useAppState();
  const { groups } = persisted.day;
  return (
    <ul class="groups-list" aria-label="Nouvelles des autres groupes">
      {groups.map((g) => {
        const stale = now - g.at > STALE_MIN * MINUTE;
        return (
          <li key={g.name}>
            <p>
              <strong>« {g.name} »</strong> : {g.place.label}, <span class={stale ? 'stale' : 'muted'}>{ago(g.at, now)}</span>
              {g.next && (
                <>
                  <br />
                  <span class="muted">
                    Ensuite : {g.next.label} vers {formatHM(g.next.at)}
                  </span>
                </>
              )}
            </p>
            {go && onMeet && (
              <div class="row">
                <button
                  class="btn btn-small"
                  type="button"
                  aria-label={`Voir sur la carte : « ${g.name} »`}
                  onClick={() => {
                    store.setMapFocus(`grp:${g.name}`);
                    go('map');
                  }}
                >
                  Voir sur la carte
                </button>
                <button
                  class="btn btn-quiet btn-small"
                  type="button"
                  aria-label={`Rendez-vous avec « ${g.name} »`}
                  onClick={() => onMeet({ key: `grp:${g.name}`, with: g.name, ...(g.next ? { at: Math.max(g.next.at, now + 20 * MINUTE) } : {}) })}
                >
                  Rendez-vous
                </button>
                <button class="btn btn-quiet btn-small" type="button" aria-label={`Retirer « ${g.name} »`} onClick={() => store.forgetGroup(g.name)}>
                  Retirer
                </button>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Before the group is described (a phone that opened a message first): the news stays in view,
 * with what to do next. Everything else (map, meeting, reply) comes once the group is described.
 */
export function NewcomerNews() {
  const { persisted, pendingMeeting } = useAppState();
  const { groups, meeting } = persisted.day;
  if (groups.length === 0 && !meeting && !pendingMeeting) return null;
  return (
    <section class="panel groups" aria-labelledby="newcomer-news-title">
      <h2 id="newcomer-news-title">Message de l’autre groupe</h2>
      {groups.length > 0 && <GroupNews />}
      {meeting && (
        <p>
          <strong>Rendez-vous{meeting.with ? ` avec « ${meeting.with} »` : ''}</strong> à <strong class="num">{formatHM(meeting.at)}</strong> : {meeting.place.label}. Il sera dans votre plan.
        </p>
      )}
      {!persisted.settings.groupName ? (
        <div class="group-form">
          <p class="hint">Donnez un nom à votre groupe : c’est lui que verra l’autre groupe quand vous lui répondrez.</p>
          <OurName onDone={() => undefined} />
        </div>
      ) : (
        <p class="hint">Vous êtes « {persisted.settings.groupName} ».</p>
      )}
      <p class="hint">Décrivez ensuite votre groupe ci-dessous. Dans « Maintenant », vous retrouverez ces nouvelles sur la carte, et pourrez répondre ou fixer un rendez-vous.</p>
    </section>
  );
}

/** A message from a group in another park: switch park only if the visitor agrees. */
export function ParkSwitchOffer() {
  const store = useStore();
  const { pendingPark, resort } = useAppState();
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    if (pendingPark) ref.current?.focus();
  }, [pendingPark]);
  if (!pendingPark) return null;
  const from = pendingPark.status?.name ?? pendingPark.meeting?.from ?? '';
  const park = destination(pendingPark.dest).name;
  return (
    <section class="panel share-offer" ref={ref} tabIndex={-1} aria-labelledby="park-offer-title">
      <h2 id="park-offer-title">Message d’un autre parc</h2>
      <p>
        « {from} » vous écrit depuis {park}. Vous êtes sur {resort.def.name} : pour voir {pendingPark.meeting ? 'son rendez-vous' : 'où ce groupe se trouve'}, passez sur {park}. Votre liste de {resort.def.name} est gardée pour plus tard.
      </p>
      <div class="row">
        <button class="btn btn-primary" type="button" onClick={() => void store.acceptPark()}>
          Passer sur {park}
        </button>
        <button class="btn btn-quiet" type="button" onClick={() => store.dismissPark()}>
          Ignorer
        </button>
      </div>
    </section>
  );
}

/** Now screen: the other groups' news, our message, the meeting, finishing together. */
export function GroupsPanel({ go }: { go: (tab: Tab) => void }) {
  const store = useStore();
  const { persisted } = useAppState();
  const { groups, meeting } = persisted.day;
  const [mode, setMode] = useState<'none' | 'status' | 'meet'>('none');
  const [preset, setPreset] = useState<{ key?: string; with?: string; at?: number } | null>(null);
  const toSend = store.meetingToSend();

  return (
    <section class="panel groups" aria-labelledby="groups-title">
      <h2 id="groups-title">Groupes séparés</h2>
      {groups.length === 0 && !meeting && (
        <p class="hint">Vous vous êtes séparés ? Dites aux autres où vous êtes, fixez un rendez-vous, ou finissez la visite ensemble. Pour une position en direct, utilisez le partage de position de votre messagerie.</p>
      )}
      {groups.length > 0 && (
        <GroupNews
          go={go}
          onMeet={(p) => {
            setPreset(p);
            setMode('meet');
          }}
        />
      )}
      {groups.length > 0 && !persisted.settings.groupName && mode === 'none' && (
        <div class="group-form">
          <p class="hint">Pour leur répondre et fixer un rendez-vous, donnez d’abord un nom à votre groupe.</p>
          <OurName onDone={() => setMode('status')} />
        </div>
      )}
      {meeting && (
        <div class="meeting">
          <p>
            <strong>Rendez-vous{meeting.with ? ` avec « ${meeting.with} »` : ''}</strong> à <strong class="num">{formatHM(meeting.at)}</strong> : {meeting.place.label}. Il est dans votre plan ({meeting.minutes} min ensemble).
          </p>
          <div class="row">
            {toSend ? (
              <ShareButton id="send-meeting" label="Envoyer le rendez-vous" title="Rendez-vous" text={() => meetingText(toSend, meetingLink(location.href, toSend))} />
            ) : (
              <button class="btn btn-small" type="button" onClick={() => setMode('status')}>
                Donner un nom à notre groupe pour l’envoyer
              </button>
            )}
            <button class="btn btn-quiet btn-small" type="button" onClick={() => store.cancelMeeting()}>
              Annuler le rendez-vous
            </button>
          </div>
        </div>
      )}
      {mode === 'status' && <SendStatus />}
      {mode === 'meet' && (
        <MeetingForm
          preset={preset}
          onDone={() => {
            setMode('none');
            setPreset(null);
          }}
        />
      )}
      {mode === 'none' && (
        <div class="row">
          <button class="btn btn-small" type="button" onClick={() => setMode('status')}>
            Dire où on est
          </button>
          {!meeting && (
            <button
              class="btn btn-small"
              type="button"
              onClick={() => {
                setPreset(null);
                setMode('meet');
              }}
            >
              Proposer un rendez-vous
            </button>
          )}
        </div>
      )}
      {mode === 'status' && (
        <button class="btn btn-quiet btn-small" type="button" onClick={() => setMode('none')}>
          Fermer
        </button>
      )}
      <p class="hint">Finir la visite ensemble : l’autre groupe vous envoie sa liste (« Partager ma liste ») ; en ouvrant le lien, choisissez « Finir la visite ensemble ».</p>
    </section>
  );
}

/** A meeting proposed by another group: nothing changes until accepted. */
export function MeetingOffer() {
  const store = useStore();
  const { pendingMeeting, persisted } = useAppState();
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    if (pendingMeeting) ref.current?.focus();
  }, [pendingMeeting]);
  if (!pendingMeeting) return null;
  const m = pendingMeeting;
  return (
    <section class="panel share-offer" ref={ref} tabIndex={-1} aria-labelledby="meet-offer-title">
      <h2 id="meet-offer-title">Rendez-vous proposé</h2>
      <p>
        « {m.from} » propose de se retrouver à <strong class="num">{formatHM(m.at)}</strong> : {m.place.label} ({m.minutes} min ensemble).
      </p>
      {!persisted.settings.groupName && <p class="hint">Pour lui confirmer le rendez-vous ensuite, votre groupe aura besoin d’un nom (« Groupes séparés », dans « Maintenant »).</p>}
      <div class="row">
        <button class="btn btn-primary" type="button" onClick={() => store.answerMeeting(true)}>
          Ajouter à notre plan
        </button>
        <button class="btn btn-quiet" type="button" onClick={() => store.answerMeeting(false)}>
          Ignorer
        </button>
      </div>
    </section>
  );
}

function MergeGroup({ title, items, keep, toggle, note }: { title: string; items: readonly MergeItem[]; keep: ReadonlySet<string>; toggle: (id: string) => void; note?: string }) {
  if (items.length === 0) return null;
  return (
    <fieldset class="merge-group">
      <legend>
        {title} ({items.length})
      </legend>
      {note && <p class="hint">{note}</p>}
      {items.map((it) => (
        <label key={it.id} class="toggle">
          <input type="checkbox" checked={keep.has(it.id)} onChange={() => toggle(it.id)} />
          <span>
            {it.name}
            {it.priority === 'must' ? ' (incontournable)' : ''}
          </span>
        </label>
      ))}
    </fieldset>
  );
}

/** Finishing the visit together: what the two groups must settle, then one list for all. */
export function MergeDialog({ list, onCancel }: { list: SharedList; onCancel: () => void }) {
  const store = useStore();
  const { persisted } = useAppState();
  const profile = persisted.profile;
  const [size, setSize] = useState(String((profile?.size ?? 2) * 2));
  const [smallest, setSmallest] = useState(profile?.smallestHeightCm != null ? String(profile.smallestHeightCm) : '');
  const [keep, setKeep] = useState<Set<string> | null>(null);
  const [error, setError] = useState('');
  const n = Number(size);
  const sizeOk = /^\d{1,2}$/.test(size) && n >= 1 && n <= 30;
  const s = smallest.trim() === '' ? null : Number(smallest);
  const smallestOk = s === null || (/^\d{2,3}$/.test(smallest.trim()) && s >= 60 && s <= 210);
  const base = sizeOk && smallestOk ? store.mergePreview(list, n, s, undefined, false) : null;
  const allIds = base ? [...base.both, ...base.onlyMine, ...base.onlyTheirs].map((it) => it.id) : [];
  const kept = keep ?? new Set(allIds);
  const preview = sizeOk && smallestOk ? store.mergePreview(list, n, s, kept) : null;
  const toggle = (id: string) => {
    const next = new Set(kept);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setKeep(next);
  };

  return (
    <div class="merge">
      <h3>Finir la visite ensemble</h3>
      <p class="hint">Une seule liste pour tout le monde. Voici ce qu’il faut décider ensemble ; décochez ce que vous laissez de côté.</p>
      <div class="field field-inline">
        <label for="merge-size">Nombre de personnes en tout</label>
        <input id="merge-size" type="text" inputMode="numeric" maxLength={2} size={3} value={size} aria-invalid={sizeOk ? undefined : 'true'} onInput={(e) => setSize((e.target as HTMLInputElement).value)} />
      </div>
      <div class="field field-inline">
        <label for="merge-smallest">Taille du plus petit des deux groupes (cm)</label>
        <input id="merge-smallest" type="text" inputMode="numeric" maxLength={3} size={4} value={smallest} aria-invalid={smallestOk ? undefined : 'true'} onInput={(e) => setSmallest((e.target as HTMLInputElement).value)} />
      </div>
      {(!sizeOk || !smallestOk) && <p class="field-error">Indiquez un nombre de personnes (1 à 30) et une taille en centimètres (60 à 210), ou laissez la taille vide.</p>}
      {preview && (
        <>
          <MergeGroup title="Les deux groupes la veulent" items={preview.both} keep={kept} toggle={toggle} />
          <MergeGroup title="Seulement dans leur liste" items={preview.onlyTheirs} keep={kept} toggle={toggle} />
          <MergeGroup title="Seulement dans la vôtre" items={preview.onlyMine} keep={kept} toggle={toggle} />
          {preview.tooTall.length > 0 && (
            <div class="merge-group">
              <p>
                <strong>Trop grandes pour le plus petit ({preview.tooTall.length})</strong> : hors du plan commun ; les grands peuvent y aller en escapade.
              </p>
              <p class="muted">{preview.tooTall.map((it) => it.name).join(', ')}</p>
            </div>
          )}
          {preview.wontFit.length > 0 ? (
            <p class="queue-note" role="status">
              Ne tiendraient pas avant la fermeture : {preview.wontFit.map((it) => it.name).join(', ')}. Décochez-en ou acceptez de les manquer.
            </p>
          ) : (
            <p class="hint" role="status">
              Tout ce qui est coché tient avant la fermeture.
            </p>
          )}
        </>
      )}
      {error && <p class="field-error">{error}</p>}
      <div class="row">
        <button
          class="btn btn-primary"
          type="button"
          onClick={() => {
            if (!sizeOk || !smallestOk || !store.applyMerge(list, n, s, kept)) setError('Fusion impossible : vérifiez le nombre de personnes et la taille.');
          }}
        >
          Finir ensemble avec cette liste
        </button>
        <button class="btn btn-quiet" type="button" onClick={onCancel}>
          Revenir
        </button>
      </div>
      <p class="hint">Pensez à fixer un rendez-vous pour vous retrouver (Maintenant, « Groupes séparés »).</p>
    </div>
  );
}
