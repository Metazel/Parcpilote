// Relevé des attentes (workflow « Historique des attentes », attente.yml), every 15 minutes:
//   npm run attente            -> folds one reading of every live park into .historique/<parc>.json
//   npm run attente -- --publier  -> also writes the rounded model served by the site, static/attente/<parc>.json
// Only statistics are kept (no reading is stored). Data: ThemeParks.wiki (Powered by ThemeParks.wiki).
import { build } from 'vite';
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const STATE_DIR = resolve('.historique');
const OUT_DIR = resolve('static/attente');
const ID = /^[a-z0-9-]{2,32}$/;
const file = (dir, id) => {
  if (!ID.test(id)) throw new Error(`identifiant refusé : ${id}`);
  return join(dir, `${id}.json`);
};
const publier = process.argv.includes('--publier');

const work = mkdtempSync(join(tmpdir(), 'parcpilote-attente-'));
try {
  await build({
    configFile: false,
    logLevel: 'warn',
    define: { __PWA__: 'true', __APP_VERSION__: '"attente"' },
    build: { ssr: 'src/data/waitHistory.ts', outDir: work, emptyOutDir: true, target: 'node22', rollupOptions: { output: { entryFileNames: 'waitHistory.mjs' } } },
  });
  const { recordWaits } = await import(pathToFileURL(join(work, 'waitHistory.mjs')).href);
  mkdirSync(STATE_DIR, { recursive: true });
  mkdirSync(OUT_DIR, { recursive: true });
  const userAgent = 'ParcPilote/historique (+https://github.com/Metazel/Parcpilote)';
  const results = await recordWaits({
    fetchFn: (url, init = {}) => fetch(url, { ...init, headers: { ...init.headers, 'User-Agent': userAgent } }),
    now: () => Date.now(),
    readState: (id) => (existsSync(file(STATE_DIR, id)) ? readFileSync(file(STATE_DIR, id), 'utf8') : null),
    readPublished: (id) => (existsSync(file(OUT_DIR, id)) ? readFileSync(file(OUT_DIR, id), 'utf8') : null),
    writeState: (id, json) => writeFileSync(file(STATE_DIR, id), json),
    writePublished: publier ? (id, json) => writeFileSync(file(OUT_DIR, id), json + '\n') : null,
    log: (line) => console.log(line),
  });
  const label = { recorded: 'relevé', closed: 'fermé', failed: 'échec' };
  const lines = ['## Historique des attentes', '', '| Parc | Résultat | Attractions ouvertes |', '|---|---|---|'];
  for (const r of results) lines.push(`| ${r.dest} | ${label[r.status]} | ${r.rides} |`);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, lines.join('\n') + '\n');
  console.log(results.map((r) => `${r.dest}:${label[r.status]}`).join(' '));
  // Every park failed: the workflow fails, so that the owner is told.
  process.exitCode = results.length > 0 && results.every((r) => r.status === 'failed') ? 1 : 0;
} finally {
  rmSync(work, { recursive: true, force: true });
}
