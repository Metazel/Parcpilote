import { mkdirSync, writeFileSync } from 'node:fs';
import { afterAll, describe, expect, it } from 'vitest';
import { type Outcome, Sim } from './engine';
import { FAMILY_DAYS, cardsReport } from './families';
import { PANORAMA, panoramaReport } from './panorama';
import { PROFILE_DAYS } from './profiles';
import { report } from './report';
import { SCENARIOS } from './scenarios';

/**
 * Banc d'essai : each scenario plays a whole park day in accelerated time against the real app
 * code, writes its QA report to `sim/rapports/`, and fails only on invariant violations (bugs):
 * frictions and blind spots are findings for the product, not test failures. The panorama plays
 * the same family day in every other park and sums them up in `0-panorama.md`.
 */
const panorama: Outcome[] = [];

function play(make: () => ReturnType<(typeof SCENARIOS)[number]>, keep?: Outcome[]) {
  const sc = make();
  it(sc.title, async () => {
    const outcome = await new Sim(sc).run();
    keep?.push(outcome);
    mkdirSync(new URL('./rapports/', import.meta.url), { recursive: true });
    writeFileSync(new URL(`./rapports/${sc.id}.md`, import.meta.url), report(outcome));
    const bugs = outcome.findings.filter((f) => f.severity === 'bug').map((f) => f.text);
    expect(bugs, `${sc.title} : invariants violés`).toEqual([]);
  }, 60_000);
}

describe('banc d’essai : journées simulées', () => {
  for (const make of SCENARIOS) play(make);
});

describe('banc d’essai : profils de visite', () => {
  for (const make of PROFILE_DAYS) play(make);
});

const families: Outcome[] = [];

describe('banc d’essai : enfants et cartes d’accès', () => {
  for (const make of FAMILY_DAYS) play(make, families);
  afterAll(() => {
    const text = cardsReport(families);
    if (text) writeFileSync(new URL('./rapports/0-cartes.md', import.meta.url), text);
  });
});

describe('banc d’essai : panorama des parcs', () => {
  for (const make of PANORAMA) play(make, panorama);
  afterAll(() => {
    if (panorama.length > 0) writeFileSync(new URL('./rapports/0-panorama.md', import.meta.url), panoramaReport(panorama));
  });
});
