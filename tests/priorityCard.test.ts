import { describe, expect, it } from 'vitest';
import { advisePremierAccess } from '../src/domain/premierAccess';
import { EXIT_MARGIN_MIN, PRIORITY_DIRECT_WAIT_MIN, PRIORITY_PA_WAIT_MIN, computePlan, priorityWait } from '../src/domain/planner';
import type { Attraction, Priority } from '../src/domain/types';
import { DEFAULT_PROFILE, parseProfile } from '../src/state/storage';
import { at, catalog, input, profile, snapshot } from './helpers';

const LONG = snapshot({
  'dlp-peter-pan': { standby: 60 },
  'dlp-big-thunder': { standby: 75 },
  'dlp-small-world': { standby: 3 },
});
const WISHES: Array<[string, Priority]> = [
  ['dlp-peter-pan', 'must'],
  ['dlp-big-thunder', 'must'],
  ['dlp-small-world', 'nice'],
];
const ride = (id: string) => catalog.get(id) as Attraction;

describe('Carte de Priorité', () => {
  it('goes through the dedicated entrance: the Premier Access queue where there is one, else direct', () => {
    expect(ride('dlp-big-thunder').premierAccess).toBe(true);
    expect(priorityWait(ride('dlp-big-thunder'), 75)).toBe(PRIORITY_PA_WAIT_MIN);
    const direct = [...catalog.values()].find((p): p is Attraction => p.kind === 'ride' && !p.premierAccess)!;
    expect(priorityWait(direct, 40)).toBe(PRIORITY_DIRECT_WAIT_MIN);
    // Never longer than the regular queue.
    expect(priorityWait(ride('dlp-big-thunder'), 4)).toBe(4);
  });

  it('plans the short priority waits, and finishes long before the same day without the card', () => {
    const without = computePlan(input({ snapshot: LONG, wishList: WISHES, profile: profile({ size: 3 }) }));
    const withCard = computePlan(input({ snapshot: LONG, wishList: WISHES, profile: profile({ size: 3, priorityCard: true }) }));
    const thunder = withCard.steps.find((s) => s.targetId === 'dlp-big-thunder')!;
    expect(thunder.queue).toBe('priority');
    expect(thunder.waitMin).toBe(PRIORITY_PA_WAIT_MIN);
    expect(thunder.endAt - thunder.startAt).toBe((ride('dlp-big-thunder').durationMin + EXIT_MARGIN_MIN) * 60_000);
    // Shorter than the regular queue: the regular one.
    expect(withCard.steps.find((s) => s.targetId === 'dlp-small-world')?.queue).toBe('standby');
    expect(withCard.steps.at(-1)!.endAt).toBeLessThan(without.steps.at(-1)!.endAt - 60 * 60_000);
  });

  it('holder + 4: the others queue on their own and meet at the exit', () => {
    const plan = computePlan(input({ snapshot: LONG, wishList: WISHES, profile: profile({ size: 7, priorityCard: true }) }));
    const peter = plan.steps.find((s) => s.targetId === 'dlp-peter-pan')!;
    expect(peter.queue).toBe('priority');
    expect(peter.others?.count).toBe(2);
  });

  it('no paid Premier Access advice with the card', () => {
    const snap = snapshot({ 'dlp-big-thunder': { standby: 75, pa: { state: 'AVAILABLE', priceCents: 1500, returnStart: at(11), returnEnd: at(12) } } });
    const base = {
      now: at(10),
      catalog,
      snapshot: snap,
      wishes: new Map<string, Priority>([['dlp-big-thunder', 'must']]),
      done: new Set<string>(),
      paBookings: [],
      shows: [],
      corrections: {},
      plan: null,
    };
    expect(advisePremierAccess({ ...base, profile: profile({ paBudgetEur: 50 }) })).not.toBeNull();
    expect(advisePremierAccess({ ...base, profile: profile({ paBudgetEur: 50, priorityCard: true }) })).toBeNull();
  });

  it('is read back; one card per group (the Carte de Priorité wins), absent before v0.31', () => {
    expect(parseProfile({ ...DEFAULT_PROFILE, priorityCard: true })?.priorityCard).toBe(true);
    expect(parseProfile({ ...DEFAULT_PROFILE, priorityCard: true, easyAccess: true })).toMatchObject({ priorityCard: true, easyAccess: false });
    const old = { ...DEFAULT_PROFILE } as Record<string, unknown>;
    delete old.priorityCard;
    expect(parseProfile(old)?.priorityCard).toBe(false);
    expect(parseProfile({ ...DEFAULT_PROFILE, priorityCard: 'oui' })).toBeNull();
  });
});
