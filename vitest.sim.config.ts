import type { UserConfig } from 'vite';
import { defineConfig } from 'vitest/config';
import base from './vite.config';

/** Banc d'essai: simulated park days (`npm run sim`), apart from the unit tests. */
export default defineConfig((env) => {
  const config = (typeof base === 'function' ? base(env) : base) as UserConfig;
  return { ...config, test: { include: ['sim/**/*.sim.ts'], environment: 'node' } };
});
