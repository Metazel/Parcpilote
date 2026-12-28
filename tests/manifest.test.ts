import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const manifest = JSON.parse(readFileSync(new URL('../static/manifest.webmanifest', import.meta.url), 'utf8')) as Record<string, unknown>;

describe('application installée', () => {
  it('s’ouvre en plein écran, et en application sans barre de navigateur là où le plein écran n’existe pas', () => {
    expect(manifest.display).toBe('fullscreen');
    expect(manifest.display_override).toEqual(['fullscreen', 'standalone']);
    expect(manifest.start_url).toBe('./');
    expect(manifest.scope).toBe('./');
  });
});
