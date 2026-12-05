import { describe, expect, it } from 'vitest';
import { FEEDBACK_MAX_CHARS, buildFeedback, cleanText, techLines } from '../src/ui/feedback';

const tech = { version: '0.10.0', park: 'Futuroscope', data: 'en direct', screen: '390×844', browser: 'Mozilla/5.0 (iPhone)', at: '05/12/2026 14:00', wishes: 7 };

describe('tester feedback', () => {
  it('builds a readable message, with the technical lines only when asked', () => {
    const text = buildFeedback('bug', '  Le plan saute une attraction.  ', tech);
    expect(text.split('\n').slice(0, 3)).toEqual(['Avis ParcPilote : Problème', '', 'Le plan saute une attraction.']);
    expect(text).toContain('Version : ParcPilote 0.10.0');
    expect(text).toContain('Attractions choisies : 7');
    expect(buildFeedback('idea', '', null)).toBe('Avis ParcPilote : Idée\n\n(sans message)');
  });

  it('keeps out control and direction characters, and caps the length', () => {
    expect(cleanText('a\u202Eb\u0000c\r\nd', 100)).toBe('abc\nd');
    expect(buildFeedback('other', 'x'.repeat(5000), null).length).toBeLessThan(FEEDBACK_MAX_CHARS + 50);
  });

  it('never carries a position, and bounds every technical field', () => {
    const lines = techLines({ ...tech, browser: 'U'.repeat(500), wishes: 1e9 });
    expect(lines.join('\n')).not.toMatch(/lat|lon|position/i);
    expect(lines.find((l) => l.startsWith('Navigateur'))!.length).toBeLessThan(180);
    expect(lines).toContain('Attractions choisies : 999');
  });
});
