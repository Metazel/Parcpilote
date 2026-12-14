import { describe, expect, it } from 'vitest';
import { PA_BALANCE_MIN_WAIT, advisePremierAccess, paBalance, remainingBudgetCents } from '../src/domain/premierAccess';
import { PA_RESIDUAL_WAIT_MIN } from '../src/domain/planner';
import type { PaAdviceInput } from '../src/domain/premierAccess';
import type { Plan, PlanStep, Priority } from '../src/domain/types';
import { at, catalog, profile, snapshot } from './helpers';

const pa = (priceCents: number, from = at(11)) => ({ state: 'AVAILABLE' as const, priceCents, returnStart: from, returnEnd: from + 3_600_000 });

function adviceInput(p: Partial<PaAdviceInput> & { wishList?: Array<[string, Priority]> } = {}): PaAdviceInput {
  const { wishList, ...rest } = p;
  return {
    now: at(10),
    catalog,
    snapshot: snapshot({
      'dlp-big-thunder': { standby: 70, pa: pa(1500) },
      'dlp-peter-pan': { standby: 60, pa: pa(800) },
      'dlp-buzz': { standby: 20, pa: pa(500) },
    }),
    profile: profile({ paBudgetEur: 20, size: 3 }),
    wishes: new Map(wishList ?? [['dlp-big-thunder', 'must'], ['dlp-peter-pan', 'nice'], ['dlp-buzz', 'must']]),
    done: new Set(),
    paBookings: [],
    shows: [],
    corrections: {},
    plan: null,
    ...rest,
  };
}

describe('Premier Access advice', () => {
  it('recommends the best value purchase within budget', () => {
    const advice = advisePremierAccess(adviceInput());
    expect(advice).not.toBeNull();
    // Must-do weighting: Big Thunder (must) beats Peter Pan (nice) despite the price.
    expect(advice!.attractionId).toBe('dlp-big-thunder');
    expect(advice!.gainMin).toBeGreaterThanOrEqual(20);
    expect(advice!.groupPriceCents).toBe(4500);
  });

  it('ignores short waits', () => {
    const advice = advisePremierAccess(adviceInput({ wishList: [['dlp-buzz', 'must']] }));
    expect(advice).toBeNull();
  });

  it('respects the remaining budget', () => {
    expect(advisePremierAccess(adviceInput({ profile: profile({ paBudgetEur: 0 }) }))).toBeNull();
    const advice = advisePremierAccess(adviceInput({ profile: profile({ paBudgetEur: 10 }) }));
    expect(advice?.attractionId).toBe('dlp-peter-pan');
    const bookings = [{ attractionId: 'dlp-peter-pan', returnStart: at(11), returnEnd: at(12), priceCents: 800 }];
    expect(remainingBudgetCents(profile({ paBudgetEur: 10 }), bookings)).toBe(200);
  });

  it('skips rides already booked or done', () => {
    const bookings = [{ attractionId: 'dlp-big-thunder', returnStart: at(11), returnEnd: at(12), priceCents: 1500 }];
    expect(advisePremierAccess(adviceInput({ paBookings: bookings, profile: profile({ paBudgetEur: 40 }) }))?.attractionId).toBe('dlp-peter-pan');
    expect(advisePremierAccess(adviceInput({ done: new Set(['dlp-big-thunder']) }))?.attractionId).toBe('dlp-peter-pan');
  });

  it('skips a return window entirely covered by a chosen show', () => {
    // Show at 11:30 (30 min, up to 40 min arrival margin) keeps the group busy 10:50–12:00.
    const shows = [{ showId: 'daw-show-mickey-magician', start: at(11, 30) }];
    const snap = snapshot({ 'dlp-big-thunder': { standby: 70, pa: pa(1500, at(11)) } });
    const wishList: Array<[string, Priority]> = [['dlp-big-thunder', 'must']];
    expect(advisePremierAccess(adviceInput({ snapshot: snap, shows, wishList }))).toBeNull();
    expect(advisePremierAccess(adviceInput({ snapshot: snap, wishList }))?.attractionId).toBe('dlp-big-thunder');
  });

  it('needs an available offer with a known price', () => {
    const snap = snapshot({ 'dlp-big-thunder': { standby: 70, pa: { state: 'FINISHED', priceCents: 1500, returnStart: null, returnEnd: null } } });
    expect(advisePremierAccess(adviceInput({ snapshot: snap, wishList: [['dlp-big-thunder', 'must']] }))).toBeNull();
  });
});

describe('coupe-file: anticipation and balance', () => {
  const step = (p: Partial<PlanStep>): PlanStep => ({ kind: 'ride', targetId: '', name: '', departAt: at(10), walkMin: 0, arriveAt: at(10), waitMin: 0, queue: 'standby', startAt: at(10), endAt: at(10, 10), latestDepartAt: null, rep: 1, returnAt: null, others: null, ...p }) as PlanStep;
  const planOf = (steps: PlanStep[]) => ({ steps }) as unknown as Plan;

  it('while waiting for a show, prefers a return window that starts right after it', () => {
    const rides = [step({ targetId: 'dlp-big-thunder', waitMin: 60 }), step({ targetId: 'dlp-peter-pan', waitMin: 50 })];
    const parade = step({ kind: 'show', targetId: 'show', name: 'La parade', startAt: at(10, 30), endAt: at(11) });
    // Same price, both must-dos: Big Thunder saves more, Peter Pan comes right after the parade.
    const snap = snapshot({ 'dlp-big-thunder': { standby: 60, pa: pa(800, at(13)) }, 'dlp-peter-pan': { standby: 50, pa: pa(800, at(11, 5)) } });
    const wishList: Array<[string, Priority]> = [['dlp-big-thunder', 'must'], ['dlp-peter-pan', 'must']];
    expect(advisePremierAccess(adviceInput({ snapshot: snap, wishList, plan: planOf(rides) }))?.attractionId).toBe('dlp-big-thunder');
    const advice = advisePremierAccess(adviceInput({ snapshot: snap, wishList, plan: planOf([parade, ...rides]) }));
    expect(advice?.attractionId).toBe('dlp-peter-pan');
    expect(advice?.afterShow).toEqual({ name: 'La parade', end: at(11) });
    // A window long after the show is not « right after ».
    const late = snapshot({ 'dlp-peter-pan': { standby: 50, pa: pa(800, at(12, 30)) } });
    expect(advisePremierAccess(adviceInput({ snapshot: late, wishList, plan: planOf([parade, ...rides]) }))?.afterShow).toBeNull();
  });

  it('sums what a Premier Access on the longest musts of a day to come would save', () => {
    const plan = planOf([
      step({ targetId: 'dlp-big-thunder', waitMin: 75 }),
      step({ targetId: 'dlp-peter-pan', waitMin: 50 }),
      step({ targetId: 'dlp-buzz', waitMin: PA_BALANCE_MIN_WAIT - 5 }),
      step({ targetId: 'dlp-big-thunder', waitMin: 60, rep: 2 }),
      step({ targetId: 'dlp-pirates', waitMin: 40 }),
    ]);
    const wishes = new Map<string, Priority>([['dlp-big-thunder', 'must'], ['dlp-peter-pan', 'must'], ['dlp-buzz', 'must'], ['dlp-pirates', 'must']]);
    const b = paBalance(plan, catalog, wishes);
    // Buzz waits too little, Pirates has no Premier Access, the second Big Thunder is counted once.
    expect(b.rides.map((r) => r.id)).toEqual(['dlp-big-thunder', 'dlp-peter-pan']);
    expect(b.totalMin).toBe(75 + 50 - 2 * PA_RESIDUAL_WAIT_MIN);
    expect(paBalance(plan, catalog, new Map([['dlp-peter-pan', 'nice']])).rides).toEqual([]);
    expect(paBalance(planOf([step({ targetId: 'dlp-big-thunder', waitMin: 90, queue: 'premier' })]), catalog, wishes).rides).toEqual([]);
  });
});
