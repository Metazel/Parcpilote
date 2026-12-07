// Refreshes the OpenStreetMap copies served by the site (static/osm/<parc>.json).
// Run by the GitHub workflow « Données OpenStreetMap » (osm.yml), on several off-peak nights a month:
//   npm run osm:site
// Data © OpenStreetMap contributors, ODbL 1.0. No secret, no write outside static/osm/.
import { build } from 'vite';
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const OUT_DIR = resolve('static/osm');
const ID = /^[a-z0-9-]{2,32}$/;
const fileOf = (id) => {
  if (!ID.test(id)) throw new Error(`identifiant refusé : ${id}`);
  return join(OUT_DIR, `${id}.json`);
};

// Bundles the TypeScript module for Node with the project's own tooling (no new dependency).
const work = mkdtempSync(join(tmpdir(), 'parcpilote-osm-'));
try {
  await build({
    configFile: false,
    logLevel: 'warn',
    define: { __PWA__: 'true', __APP_VERSION__: '"osm-site"' },
    build: { ssr: 'src/data/osmSite.ts', outDir: work, emptyOutDir: true, target: 'node22', rollupOptions: { output: { entryFileNames: 'osmSite.mjs' } } },
  });
  const { refreshSiteOsm } = await import(pathToFileURL(join(work, 'osmSite.mjs')).href);
  mkdirSync(OUT_DIR, { recursive: true });
  const userAgent = 'ParcPilote/mensuel (+https://github.com/Metazel/Parcpilote)';
  const results = await refreshSiteOsm({
    fetchFn: (url, init = {}) => fetch(url, { ...init, headers: { ...init.headers, 'User-Agent': userAgent } }),
    now: () => Date.now(),
    read: (id) => (existsSync(fileOf(id)) ? readFileSync(fileOf(id), 'utf8') : null),
    write: (id, json) => writeFileSync(fileOf(id), json),
    sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
    log: (line) => console.log(line),
  });
  const updated = results.filter((r) => r.status === 'updated').length;
  const lines = ['## Données OpenStreetMap', '', `${updated} parc(s) mis à jour sur ${results.length}.`, '', '| Parc | Résultat | Détail |', '|---|---|---|'];
  for (const r of results) lines.push(`| ${r.id} | ${{ updated: 'mis à jour', fresh: 'déjà récent', kept: 'gardé', failed: 'échec' }[r.status]} | ${r.detail.replace(/\|/g, '/')} |`);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, lines.join('\n') + '\n');
  console.log(`${updated}/${results.length} parcs mis à jour`);
  // Parks still out of date and nothing obtained: the workflow fails, so that the owner is told.
  // Every copy already recent: nothing to do, success.
  const failed = results.filter((r) => r.status === 'failed').length;
  process.exitCode = updated === 0 && failed > 0 ? 1 : 0;
} finally {
  rmSync(work, { recursive: true, force: true });
}
