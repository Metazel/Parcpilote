import { useState } from 'preact/hooks';
import type { Place } from '../../domain/types';
import { STYLE_HINT, STYLE_LABEL, STYLE_SETTINGS, type StyleSettings, VISIT_STYLES, type VisitStyle, settingsText } from '../../domain/visitStyles';
import { useAppState, useStore } from '../context';

const names = (list: readonly Place[], max = 8) => {
  const shown = list.slice(0, max).map((p) => p.name);
  return list.length > max ? `${shown.join(', ')} et ${list.length - max} autre${list.length - max > 1 ? 's' : ''}` : shown.join(', ');
};

/**
 * « Profil de visite »: a starting list for a kind of group (sensations, tout-petits…), shown
 * before it changes anything, then applied to the list of a prepared day (or the whole list),
 * replacing or completing it. Advised settings go to the form, where the visitor saves them.
 */
export function StyleChooser({ dateKey, label, smallestHeightCm, onSettings, compact = false }: { dateKey: string | null; label: string; smallestHeightCm: number | null; onSettings: ((s: StyleSettings) => void) | null; compact?: boolean }) {
  const store = useStore();
  const { persisted } = useAppState();
  const current = dateKey === null ? null : (store.visitOn(dateKey)?.style ?? null);
  const [style, setStyle] = useState<VisitStyle | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const id = `style-${dateKey ?? 'all'}`;
  const proposal = style ? store.styleProposal(style, dateKey, smallestHeightCm) : null;
  const inScope = persisted.wishes.length > 0 && (dateKey === null || persisted.wishes.some(([w]) => store.daysOf(w).chosen === dateKey));

  const apply = (mode: 'replace' | 'add') => {
    if (!style) return;
    const n = store.applyStyle(style, dateKey, mode, smallestHeightCm);
    onSettings?.(STYLE_SETTINGS[style]);
    setDone(`Profil « ${STYLE_LABEL[style]} » appliqué : ${n} choix ${mode === 'replace' ? 'dans la liste' : 'ajoutés ou gardés'}.${onSettings ? ' Réglages conseillés reportés dans le formulaire ci-dessous : enregistrez-les pour les garder.' : ''}`);
    setStyle(null);
  };

  return (
    <div class="style-chooser">
      <fieldset>
        <legend class={compact ? 'visually-hidden' : undefined}>
          Profil de visite{dateKey ? <span class="visually-hidden"> du {label}</span> : ''}
          {current ? <span class="muted"> (actuel : {STYLE_LABEL[current]})</span> : ''}
        </legend>
        <div class="choice-list">
          {VISIT_STYLES.map((s) => (
            // The hint describes the choice, apart from its name (labels stay short and unique).
            <div key={s} class="choice style-choice">
              <input
                type="radio"
                id={`${id}-${s}`}
                name={id}
                aria-describedby={`${id}-${s}-hint`}
                checked={style === s}
                onChange={() => {
                  setDone(null);
                  setStyle(s);
                }}
              />
              <span>
                <label for={`${id}-${s}`}>
                  <strong>{STYLE_LABEL[s]}</strong>
                </label>
                <span class="muted" id={`${id}-${s}-hint`}>
                  {' '}
                  · {STYLE_HINT[s]}
                </span>
              </span>
            </div>
          ))}
        </div>
      </fieldset>
      {style && proposal && (
        <div class="style-preview" role="region" aria-label={`Ce que change le profil ${STYLE_LABEL[style]}`}>
          {proposal.must.length + proposal.nice.length === 0 ? (
            <p>Rien à proposer avec ce profil dans {dateKey ? 'les parcs de cette journée' : 'ce parc'}.</p>
          ) : (
            <ul>
              {proposal.must.length > 0 && (
                <li>
                  <strong>Incontournables ({proposal.must.length})</strong> : {names(proposal.must)}
                </li>
              )}
              {proposal.nice.length > 0 && (
                <li>
                  <strong>Si possible ({proposal.nice.length})</strong> : {names(proposal.nice)}
                </li>
              )}
              {inScope && proposal.removed.length > 0 && (
                <li>
                  <strong>Retirés si vous remplacez ({proposal.removed.length})</strong> : {names(proposal.removed)}
                </li>
              )}
              <li>
                <strong>Réglages conseillés</strong> : {settingsText(STYLE_SETTINGS[style]).join(', ')}.
              </li>
            </ul>
          )}
          {proposal.notes.map((n) => (
            <p key={n} class="hint">
              {n}
            </p>
          ))}
          <p class="hint">
            {[...proposal.must, ...proposal.nice].some((x) => x.kind === 'show') ? 'Les spectacles sont pris «\u00a0au meilleur moment\u00a0». ' : ''}Tout reste modifiable dans Ma liste.
          </p>
          {proposal.must.length + proposal.nice.length > 0 && (
            <div class="row">
              {inScope ? (
                <>
                  <button class="btn btn-small btn-primary" type="button" onClick={() => apply('replace')}>
                    Remplacer la liste{dateKey ? <span class="visually-hidden"> du {label}</span> : ''}
                  </button>
                  <button class="btn btn-small" type="button" onClick={() => apply('add')}>
                    Compléter la liste{dateKey ? <span class="visually-hidden"> du {label}</span> : ''}
                  </button>
                </>
              ) : (
                <button class="btn btn-small btn-primary" type="button" onClick={() => apply('replace')}>
                  Utiliser ce profil{dateKey ? <span class="visually-hidden"> pour le {label}</span> : ''}
                </button>
              )}
              <button class="btn btn-quiet btn-small" type="button" onClick={() => setStyle(null)}>
                Annuler
              </button>
            </div>
          )}
        </div>
      )}
      {done && (
        <p class="hint" role="status">
          {done}
        </p>
      )}
    </div>
  );
}
