import { formatHM } from '../src/domain/time';
import type { Finding, Outcome, Severity } from './engine';

const SECTION: ReadonlyArray<readonly [Severity, string]> = [
  ['succes', 'Succès'],
  ['bug', 'Échecs (bugs)'],
  ['friction', 'Frictions'],
  ['angle-mort', 'Angles morts'],
];

const KIND = { arrivee: 'Arrivée', etape: 'Étape', imprevu: 'Imprévu', appli: 'Appli', controle: 'Contrôle' } as const;

function list(findings: readonly Finding[], s: Severity): string {
  const items = findings.filter((f) => f.severity === s);
  return items.length === 0 ? '_Aucun._' : items.map((f) => `- ${formatHM(f.at)} · ${f.text}`).join('\n');
}

/** QA report of one simulated day, in Markdown (generated: do not edit by hand). */
export function report(o: Outcome): string {
  const s = o.scenario;
  const st = o.stats;
  const lines = [
    `# ${s.title}`,
    '',
    '_Rapport généré par le banc d’essai (`npm run sim`) : journée synthétique, vrai code de ParcPilote._',
    '',
    '## Scénario',
    '',
    `- **Parc** : ${s.park}`,
    `- **Groupe** : ${s.persona}`,
    `- **Environnement simulé** :`,
    ...s.environment.map((e) => `  - ${e}`),
    '',
    '## Bilan chiffré',
    '',
    '| Indicateur | Valeur |',
    '| --- | --- |',
    `| Incontournables faits | ${st.mustDone}/${st.mustTotal}${st.mustMissed.length ? ` (manqués : ${st.mustMissed.join(', ')})` : ''} |`,
    `| Attractions faites | ${st.ridesDone} |`,
    `| Spectacles à l’heure / en retard | ${st.showsOnTime} / ${st.showsLate} |`,
    `| Attente réelle | ${st.waitMin} min |`,
    `| Marche réelle | ${st.walkMin} min (${st.walkKm} km à vol d’oiseau) |`,
    `| Temps sans étape (attente d’un horaire, de rien) | ${st.idleMin} min |`,
    `| Changements de parc / de land | ${st.parkSwitches} / ${st.landSwitches} |`,
    `| Plans recalculés | ${st.replans} |`,
    `| Premier Access acheté | ${st.paSpentEur} € |`,
    ...(Object.keys(st.requests).length ? [`| Requêtes au flux | ${Object.entries(st.requests).map(([k, v]) => `${k} ${v}`).join(', ')} |`] : []),
    '',
    '## Journée en accéléré',
    '',
    '| Heure | Quoi | Détail |',
    '| --- | --- | --- |',
    ...o.journal.map((j) => `| ${formatHM(j.at)} | ${KIND[j.kind]} | ${j.text.replace(/\|/g, '/')} |`),
    '',
    '## Rapport QA',
    '',
    ...SECTION.flatMap(([sev, title]) => [`### ${title}`, '', list(o.findings, sev), '']),
  ];
  return lines.join('\n');
}
