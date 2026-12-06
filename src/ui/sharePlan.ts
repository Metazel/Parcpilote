import { DESTINATION_IDS } from '../data/destinations';
import { shareLink } from '../data/share';
import type { PlanStep } from '../domain/types';
import type { PersistedState } from '../state/storage';
import { cleanText } from './feedback';
import { MEAL_MODE_LABEL, formatHM, minutes, stepTitle } from './format';

/** Steps written into a shared plan (a message, not a document). */
export const SHARE_MAX_STEPS = 40;

function stepLine(s: PlanStep): string {
  const title = cleanText(s.kind === 'easy-book' ? `Inscription Carte Facilité : ${s.name}` : stepTitle(s), 120);
  switch (s.kind) {
    case 'show':
      return `${formatHM(s.startAt)} ${title} (début)`;
    case 'meal':
      return `${formatHM(s.meal?.reservationAt ?? s.startAt)} ${title}, ${s.meal ? MEAL_MODE_LABEL[s.meal.mode].toLowerCase() : 'repas'}${s.meal?.reservationAt != null ? ' (réservé)' : ''}`;
    case 'easy-book':
      return `${formatHM(s.arriveAt)} ${title}`;
    default:
      return `${formatHM(s.arriveAt)} ${title}${s.waitMin > 0 ? `, attente ${minutes(s.waitMin)}` : ''}`;
  }
}

/**
 * The plan as a short message for the rest of the group (sent through the phone's own apps).
 * Times only, no position, no personal data; the link carries the list, not the times.
 */
export function planText(heading: string, steps: readonly PlanStep[], link: string | null): string {
  const lines = [cleanText(heading, 160), ''];
  for (const s of steps.slice(0, SHARE_MAX_STEPS)) lines.push(stepLine(s));
  if (steps.length > SHARE_MAX_STEPS) lines.push(`… et ${steps.length - SHARE_MAX_STEPS} autres étapes`);
  const last = steps.at(-1);
  if (last) lines.push('', `Fin prévue vers ${formatHM(last.endAt)}. Horaires indicatifs, recalculés en direct dans ParcPilote.`);
  if (link) lines.push('', 'Notre liste, à ouvrir dans ParcPilote :', link);
  return lines.join('\n');
}

/** The list alone, as names grouped by priority. */
export function listText(heading: string, must: readonly string[], nice: readonly string[], link: string): string {
  const lines = [cleanText(heading, 160)];
  if (must.length > 0) lines.push('', 'Incontournables :', ...must.slice(0, 80).map((n) => `- ${cleanText(n, 120)}`));
  if (nice.length > 0) lines.push('', 'Si possible :', ...nice.slice(0, 80).map((n) => `- ${cleanText(n, 120)}`));
  lines.push('', 'À ouvrir dans ParcPilote pour retrouver la même liste :', link);
  return lines.join('\n');
}

/** Link carrying the current park and list, or null when the list is empty. */
export function listLink(persisted: PersistedState, base: string): string | null {
  const dest = DESTINATION_IDS.find((d) => d === persisted.settings.destination);
  if (!dest || persisted.wishes.length === 0) return null;
  return shareLink(base, { dest, wishes: persisted.wishes, repeats: persisted.repeats });
}

/** The app's own address, without the visitor's list or anything after « # » or « ? ». */
export function appLink(href: string): string {
  try {
    const u = new URL(href);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return 'https://metazel.github.io/Parcpilote/';
    return `${u.origin}${u.pathname.replace(/index\.html$/, '')}`;
  } catch {
    return 'https://metazel.github.io/Parcpilote/';
  }
}

/** Message to introduce ParcPilote to someone, with how to install it. */
export function inviteText(link: string): string {
  return [
    'ParcPilote : au parc d’attractions, la meilleure prochaine étape pour tout le groupe (attentes en direct, marche, spectacles, repas). Gratuit, sans compte ni publicité.',
    `Ouvrez ce lien sur votre téléphone : ${link}`,
    'Pour l’installer : iPhone, bouton Partager puis « Sur l’écran d’accueil » ; Android, menu ⋮ puis « Installer l’application ».',
  ].join('\n');
}
