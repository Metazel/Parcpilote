/**
 * Tester feedback, written on the phone and sent by the tester through their own apps
 * (share sheet, or copy and paste). Nothing is sent by ParcPilote itself: no server, no
 * third-party form, and the technical details are shown before they leave the device.
 */

import { RIDE_TYPE_LABEL, type FactsPart } from '../domain/rideFacts';

export const FEEDBACK_MAX_CHARS = 1000;
/** Ride notes joined to a message: enough for a park visit, short enough for a text message. */
export const FEEDBACK_MAX_NOTES = 40;

export type FeedbackKind = 'bug' | 'idea' | 'other';

export const FEEDBACK_KIND_LABEL: Readonly<Record<FeedbackKind, string>> = {
  bug: 'Problème',
  idea: 'Idée',
  other: 'Autre',
};

export interface TechInfo {
  readonly version: string;
  readonly park: string;
  readonly data: string;
  readonly screen: string;
  readonly browser: string;
  readonly at: string;
  readonly wishes: number;
}

/** Plain text, no control or bidi characters, capped. */
export function cleanText(raw: string, max: number): string {
  return (
    raw
      // eslint-disable-next-line no-control-regex
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2066-\u2069]/g, '')
      .replace(/\r\n?/g, '\n')
      .trim()
      .slice(0, max)
  );
}

/** Technical lines offered with the message (no position, no personal data). */
export function techLines(t: TechInfo): string[] {
  return [
    `Version : ParcPilote ${cleanText(t.version, 20)}`,
    `Parc : ${cleanText(t.park, 80)}`,
    `Données : ${cleanText(t.data, 40)}`,
    `Attractions choisies : ${Math.max(0, Math.min(999, Math.round(t.wishes)))}`,
    `Écran : ${cleanText(t.screen, 20)}`,
    `Navigateur : ${cleanText(t.browser, 160)}`,
    `Date : ${cleanText(t.at, 40)}`,
  ];
}

/** One ride's notes in words, as the tester typed them. */
export function factsSummary(p: FactsPart): string {
  const bits: string[] = [];
  if (p.type) bits.push(RIDE_TYPE_LABEL[p.type]);
  if (p.intensity) bits.push(['douce', 'familiale', 'sensations fortes'][p.intensity - 1]!);
  if (p.minHeightCm != null) bits.push(p.minHeightCm === 0 ? 'pas de taille minimale' : `${p.minHeightCm} cm minimum`);
  if (p.aloneHeightCm != null) bits.push(p.aloneHeightCm === 0 ? 'pas de taille pour y aller seul' : `seul dès ${p.aloneHeightCm} cm`);
  if (p.minAge != null) bits.push(p.minAge === 0 ? 'pas d’âge minimum' : `dès ${p.minAge} ans`);
  return bits.join(', ');
}

/** The tester's ride notes, for the referential (names cleaned, list capped). */
export function notesLines(notes: ReadonlyArray<{ readonly name: string; readonly part: FactsPart }>): string[] {
  return notes.slice(0, FEEDBACK_MAX_NOTES).map((n) => `${cleanText(n.name, 80)} : ${factsSummary(n.part)}`);
}

/** The message the tester sends. */
export function buildFeedback(kind: FeedbackKind, message: string, tech: TechInfo | null, notes: readonly string[] = []): string {
  const body = cleanText(message, FEEDBACK_MAX_CHARS);
  const parts = [`Avis ParcPilote : ${FEEDBACK_KIND_LABEL[kind]}`, '', body || '(sans message)'];
  if (notes.length > 0) parts.push('', '— Attractions précisées sur place —', ...notes);
  if (tech) parts.push('', '— Informations techniques —', ...techLines(tech));
  return parts.join('\n');
}
