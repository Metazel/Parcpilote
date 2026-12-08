import { mkdirSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Sim } from './engine';
import { report } from './report';
import { SCENARIOS } from './scenarios';

/**
 * Banc d'essai : each scenario plays a whole park day in accelerated time against the real app
 * code, writes its QA report to `sim/rapports/`, and fails only on invariant violations (bugs):
 * frictions and blind spots are findings for the product, not test failures.
 */
describe('banc d’essai : journées simulées', () => {
  for (const make of SCENARIOS) {
    const sc = make();
    it(sc.title, async () => {
      const outcome = await new Sim(sc).run();
      mkdirSync(new URL('./rapports/', import.meta.url), { recursive: true });
      writeFileSync(new URL(`./rapports/${sc.id}.md`, import.meta.url), report(outcome));
      const bugs = outcome.findings.filter((f) => f.severity === 'bug').map((f) => f.text);
      expect(bugs, `${sc.title} : invariants violés`).toEqual([]);
    }, 60_000);
  }
});
