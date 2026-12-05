/**
 * Tester feedback, written on the phone and sent by the tester through their own apps
 * (share sheet, or copy and paste). Nothing is sent by ParcPilote itself: no server, no
 * third-party form, and the technical details are shown before they leave the device.
 */

export const FEEDBACK_MAX_CHARS = 1000;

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

/** The message the tester sends. */
export function buildFeedback(kind: FeedbackKind, message: string, tech: TechInfo | null): string {
  const body = cleanText(message, FEEDBACK_MAX_CHARS);
  const parts = [`Avis ParcPilote : ${FEEDBACK_KIND_LABEL[kind]}`, '', body || '(sans message)'];
  if (tech) parts.push('', '— Informations techniques —', ...techLines(tech));
  return parts.join('\n');
}
