// Relevé des attentes (workflow « Historique des attentes », attente.yml):
//   npm run attente                    -> folds one reading of every live park into .historique/<parc>.json
//   npm run attente -- --boucle 330    -> one reading every 15 minutes for 330 minutes (inside the
//                                          reading window, 6 h–23 h UTC): GitHub starts scheduled
//                                          runs late and skips most of them, so one run reads for hours
//   npm run attente -- --publier       -> no reading: writes the rounded model served by the site,
//                                          static/attente/<parc>.json, from the learning state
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
const loopArg = process.argv.indexOf('--boucle');
const loopMin = loopArg >= 0 ? Number(process.argv[loopArg + 1]) : 0;
if (!Number.isInteger(loopMin) || loopMin < 0 || loopMin > 340) throw new Error('--boucle : durée en minutes, de 0 à 340');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const work = mkdtempSync(join(tmpdir(), 'parcpilote-attente-'));
try {
  await build({
    configFile: false,
    logLevel: 'warn',
    define: { __PWA__: 'true', __APP_VERSION__: '"attente"' },
    build: { ssr: 'src/data/waitHistory.ts', outDir: work, emptyOutDir: true, target: 'node22', rollupOptions: { output: { entryFileNames: 'waitHistory.mjs' } } },
  });
  const { nextReadingAt, publishWaits, READ_EVERY_MS, recordWaits } = await import(pathToFileURL(join(work, 'waitHistory.mjs')).href);
  mkdirSync(STATE_DIR, { recursive: true });
  mkdirSync(OUT_DIR, { recursive: true });
  const readState = (id) => (existsSync(file(STATE_DIR, id)) ? readFileSync(file(STATE_DIR, id), 'utf8') : null);
  const readPublished = (id) => (existsSync(file(OUT_DIR, id)) ? readFileSync(file(OUT_DIR, id), 'utf8') : null);
  const summary = (lines) => {
    if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, lines.join('\n') + '\n');
  };
  if (publier) {
    const count = publishWaits({ now: () => Date.now(), readState, readPublished, writePublished: (id, json) => writeFileSync(file(OUT_DIR, id), json + '\n'), log: (line) => console.log(line) });
    summary(['## Historique des attentes', '', `Modèle arrondi écrit pour ${count} parc(s).`]);
    console.log(`publication : ${count} parc(s)`);
    process.exitCode = count > 0 ? 0 : 1;
  } else {
    const userAgent = 'ParcPilote/historique (+https://github.com/Metazel/Parcpilote)';
    const label = { recorded: 'relevé', closed: 'fermé', failed: 'échec' };
    const deadline = Date.now() + loopMin * 60_000;
    let readings = 0;
    let failedAll = 0;
    const rows = [];
    for (;;) {
      const at = loopMin === 0 && readings === 0 ? Date.now() : nextReadingAt(Date.now(), deadline);
      if (at === null) break;
      if (at > Date.now()) await sleep(at - Date.now());
      const started = Date.now();
      const results = await recordWaits({
        fetchFn: (url, init = {}) => fetch(url, { ...init, headers: { ...init.headers, 'User-Agent': userAgent } }),
        now: () => Date.now(),
        readState,
        readPublished,
        writeState: (id, json) => writeFileSync(file(STATE_DIR, id), json),
        writePublished: null,
        log: (line) => console.log(line),
      });
      readings++;
      if (results.length > 0 && results.every((r) => r.status === 'failed')) failedAll++;
      const stamp = new Date(started).toISOString().slice(11, 16);
      rows.push(`| ${stamp} | ${results.filter((r) => r.status === 'recorded').length} | ${results.filter((r) => r.status === 'closed').length} | ${results.filter((r) => r.status === 'failed').length} |`);
      console.log(`${stamp} UTC ` + results.map((r) => `${r.dest}:${label[r.status]}`).join(' '));
      // Next reading a quarter of an hour after this one started (never more than one per 5 minutes).
      const next = started + READ_EVERY_MS;
      if (loopMin === 0 || next >= deadline) break;
      await sleep(Math.max(0, next - Date.now()));
    }
    summary(['## Historique des attentes', '', `${readings} relevé(s).`, '', '| Heure (UTC) | Parcs relevés | Fermés | Échecs |', '|---|---|---|---|', ...rows]);
    // Every park failed at every reading: the workflow fails, so that the owner is told.
    process.exitCode = readings > 0 && failedAll === readings ? 1 : 0;
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}
