import { useState } from 'preact/hooks';
import { formatHM } from '../../domain/time';
import { ExternalLink } from '../components/ExternalLink';
import { ShareButton } from '../components/ShareButton';
import { appLink, inviteText } from '../sharePlan';
import { useAppState, useStore } from '../context';
import type { Tab } from '../context';
import { FEEDBACK_KIND_LABEL, FEEDBACK_MAX_CHARS, type FeedbackKind, type TechInfo, buildFeedback, notesLines, techLines } from '../feedback';

const DATA_LABEL = { live: 'en direct', offline: 'hors-ligne', demo: 'démonstration', manual: 'estimé', unavailable: 'indisponible' } as const;

function useTechInfo(): TechInfo {
  const { resort, data, now, persisted } = useAppState();
  return {
    version: __APP_VERSION__,
    park: resort.def.name,
    data: DATA_LABEL[data.mode],
    screen: typeof window === 'undefined' ? '?' : `${window.innerWidth}×${window.innerHeight}`,
    browser: typeof navigator === 'undefined' ? '?' : navigator.userAgent,
    at: `${new Date(now).toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris' })} ${formatHM(now)}`,
    wishes: persisted.wishes.length,
  };
}

/** Feedback written here, sent by the tester through their own apps. */
function Feedback() {
  const tech = useTechInfo();
  const store = useStore();
  const notes = notesLines(store.visitorNotes());
  const [withNotes, setWithNotes] = useState(true);
  const [kind, setKind] = useState<FeedbackKind>('bug');
  const [message, setMessage] = useState('');
  const [withTech, setWithTech] = useState(true);
  const [status, setStatus] = useState('');
  const text = buildFeedback(kind, message, withTech ? tech : null, withNotes ? notes : []);
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const share = async () => {
    try {
      await navigator.share({ title: 'Avis ParcPilote', text });
      setStatus('Message prêt dans l’application choisie : il ne reste qu’à l’envoyer.');
    } catch {
      setStatus('Partage annulé. Vous pouvez aussi copier le message.');
    }
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setStatus('Message copié : collez-le dans un e-mail ou une messagerie.');
    } catch {
      setStatus('Copie impossible sur cet appareil : sélectionnez le texte de l’aperçu.');
    }
  };

  return (
    <section class="panel" aria-labelledby="feedback-title">
      <h2 id="feedback-title">Donner mon avis</h2>
      <p class="hint">Un souci, une idée ? Écrivez-le ici, puis envoyez-le à la personne qui vous a invité à tester, par e-mail ou messagerie. ParcPilote n’envoie rien tout seul.</p>
      <fieldset>
        <legend>C’est plutôt…</legend>
        <div class="segmented joined">
          {(Object.keys(FEEDBACK_KIND_LABEL) as FeedbackKind[]).map((k) => (
            <label key={k}>
              <input type="radio" name="feedback-kind" checked={kind === k} onChange={() => setKind(k)} />
              <span>{FEEDBACK_KIND_LABEL[k]}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <div class="field">
        <label for="feedback-text">Votre message</label>
        <textarea
          id="feedback-text"
          rows={5}
          maxLength={FEEDBACK_MAX_CHARS}
          aria-describedby="feedback-count"
          placeholder="Ce que vous faisiez, ce qui s’est passé, ce que vous attendiez."
          value={message}
          onInput={(e) => setMessage((e.target as HTMLTextAreaElement).value)}
        />
        <span class="hint" id="feedback-count">
          {message.length} / {FEEDBACK_MAX_CHARS} caractères
        </span>
      </div>
      {notes.length > 0 && (
        <>
          <label class="toggle">
            <input type="checkbox" checked={withNotes} onChange={(e) => setWithNotes((e.target as HTMLInputElement).checked)} aria-describedby="feedback-notes" />
            <span>Joindre mes précisions sur les attractions ({notes.length})</span>
          </label>
          <ul class="hint feedback-tech" id="feedback-notes" aria-label="Précisions jointes">
            {notes.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
        </>
      )}
      <label class="toggle">
        <input type="checkbox" checked={withTech} onChange={(e) => setWithTech((e.target as HTMLInputElement).checked)} aria-describedby="feedback-tech" />
        <span>Joindre les informations techniques</span>
      </label>
      <ul class="hint feedback-tech" id="feedback-tech" aria-label="Informations techniques jointes">
        {techLines(tech).map((l) => (
          <li key={l}>{l}</li>
        ))}
        <li>Ni position, ni nom, ni contenu de votre liste.</li>
      </ul>
      <div class="row">
        {canShare && (
          <button class="btn btn-primary" type="button" onClick={() => void share()}>
            Partager
          </button>
        )}
        <button class={`btn${canShare ? '' : ' btn-primary'}`} type="button" onClick={() => void copy()}>
          Copier le message
        </button>
      </div>
      <p class="hint" role="status">
        {status}
      </p>
    </section>
  );
}

/** Erasure of everything kept on the phone (RGPD), with a confirmation. */
function ForgetAll() {
  const store = useStore();
  const [confirm, setConfirm] = useState(false);
  return (
    <div>
      {confirm ? (
        <div class="row">
          <button
            class="btn btn-small"
            type="button"
            onClick={() => {
              store.forgetAll();
              window.location.reload();
            }}
          >
            Confirmer : tout effacer
          </button>
          <button class="btn btn-quiet btn-small" type="button" onClick={() => setConfirm(false)}>
            Annuler
          </button>
        </div>
      ) : (
        <button class="btn btn-small" type="button" onClick={() => setConfirm(true)}>
          Effacer toutes mes données
        </button>
      )}
    </div>
  );
}

export function AboutScreen({ go, onboarding }: { go: (tab: Tab) => void; onboarding: boolean }) {
  const { resort } = useAppState();
  return (
    <div class="about">
      <h1>Aide et avis</h1>
      <p class="muted">ParcPilote, version {__APP_VERSION__} (version de test).</p>
      {onboarding && (
        <button class="btn" type="button" onClick={() => go('profile')}>
          Retour aux réglages du groupe
        </button>
      )}

      <section class="panel" aria-labelledby="how-title">
        <h2 id="how-title">Comment ça marche</h2>
        <ol class="steps-help">
          <li>
            <strong>Groupe</strong> : choisissez le parc, qui vient, le rythme et les repas.
          </li>
          <li>
            <strong>Ma liste</strong> : marquez vos « Incontournables » et vos « Si possible » (filtre « Pour les enfants » à Disneyland Paris).
          </li>
          <li>
            <strong>Plan → Jour</strong> : avant la visite, le plan prévisionnel et « Par où commencer ».
          </li>
          <li>
            <strong>Maintenant</strong>, dans le parc : la prochaine étape, puis « Fait », « Plus tard » ou « Passer ». « Un besoin ? » donne les toilettes, l’eau ou de quoi manger
            les plus proches, ou une pause.
          </li>
        </ol>
        <p class="hint">
          Pas de visite prévue ? Choisissez Disneyland Paris, puis Groupe → Données → « Démonstration » : une journée simulée, avec horloge accélérée et pannes à déclencher.
        </p>
      </section>

      <section class="panel" aria-labelledby="invite-title">
        <h2 id="invite-title">Faire découvrir ParcPilote</h2>
        <p class="hint">Envoyez le lien de l’application à une personne qui va au parc : elle l’ouvre et l’installe depuis son navigateur, rien à télécharger dans un magasin. Votre liste et vos réglages ne sont pas envoyés.</p>
        <ShareButton id="invite" label="Envoyer le lien de ParcPilote" title="ParcPilote" text={() => inviteText(appLink(location.href))} />
      </section>

      <Feedback />

      <section class="panel" aria-labelledby="privacy-title">
        <h2 id="privacy-title">Vos données</h2>
        <ul class="plain">
          <li>Aucun compte et aucune collecte : vos réglages, listes et journées restent dans ce téléphone.</li>
          <li>La position, si vous l’activez, est utilisée sur le téléphone seulement, jamais envoyée.</li>
          <li>
            Partager le plan ou la liste passe par les applications de votre téléphone : vous choisissez à qui. Le lien de liste ne contient que le parc et les attractions choisies. Le
            message « où on est » contient le nom que vous donnez à votre groupe et le lieu choisi ; votre position GPS seulement si vous la choisissez, arrondie à 10 m.
          </li>
          <li>
            Pour les attentes, le téléphone interroge ThemeParks.wiki. Les plans des parcs viennent du site ParcPilote lui-même (copie mensuelle d’OpenStreetMap), et d’OpenStreetMap
            seulement en secours. La météo du parc vient d’Open-Meteo, interrogé avec les coordonnées du parc seulement (jamais la position du téléphone). Ces services voient
            l’adresse internet du téléphone comme pour toute page web ; aucune autre donnée ne leur est transmise.
          </li>
        </ul>
        <ForgetAll />
      </section>

      <section class="panel" aria-labelledby="sources-title">
        <h2 id="sources-title">Sources et licences</h2>
        <ul class="plain">
          <li>
            Temps d’attente, séances et horaires : <ExternalLink href="https://themeparks.wiki/">Powered by ThemeParks.wiki</ExternalLink>. Les relevés d’attente (moyennes par créneau, arrondies) sont calculés par ParcPilote à partir de ces attentes.
          </li>
          <li>
            Plans, allées et services : © les contributeurs <ExternalLink href="https://www.openstreetmap.org/copyright">OpenStreetMap</ExternalLink> (licence ODbL).
          </li>
          <li>
            Météo : <ExternalLink href="https://open-meteo.com/">Open-Meteo.com</ExternalLink> (licence CC BY 4.0), prévisions indicatives.
          </li>
          <li>
            Carte affichée avec <ExternalLink href="https://leafletjs.com/">Leaflet</ExternalLink>.
          </li>
          <li>
            Application indépendante, non affiliée aux parcs proposés. Horaires, tailles et durées sont indicatifs : vérifiez-les sur le{' '}
            <ExternalLink href={resort.def.site}>site officiel de {resort.def.name}</ExternalLink>.
          </li>
        </ul>
      </section>
    </div>
  );
}
