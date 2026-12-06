import { describe, expect, it } from 'vitest';
import { DESTINATIONS } from '../src/data/destinations';
import { sceneOf } from '../src/ui/components/ParkScenes';

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

describe('park scenes', () => {
  it('every park has its own scene, with white text >= 7:1 on its darkest sky', () => {
    for (const d of DESTINATIONS) {
      const scene = sceneOf(d.id);
      expect(typeof scene.draw, d.id).toBe('function');
      const ratio = 1.05 / (luminance(scene.ink) + 0.05);
      expect(ratio, `${d.id} ${scene.ink}`).toBeGreaterThanOrEqual(7);
    }
    // Only the three Walibi parks share one.
    const draws = new Set(DESTINATIONS.map((d) => sceneOf(d.id).draw));
    expect(draws.size).toBe(DESTINATIONS.length - 2);
  });
});
