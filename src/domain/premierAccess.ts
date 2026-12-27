import { PA_RESIDUAL_WAIT_MIN } from './planner';
import { MINUTE } from './time';
import type { Attraction, GroupProfile, LiveSnapshot, PaBooking, Place, Plan, Priority, ShowPick, WaitCorrection } from './types';
import { predictWait } from './waits';

/** Recommend only when the standby forecast reaches this (minutes). */
export const PA_MIN_STANDBY = 30;
/** …and the purchase saves at least this (minutes). */
export const PA_MIN_GAIN = 20;

export interface PaAdvice {
  readonly attractionId: string;
  readonly name: string;
  readonly standbyMin: number;
  readonly gainMin: number;
  readonly priceCents: number;
  readonly groupPriceCents: number;
  readonly returnStart: number;
  readonly returnEnd: number;
  /** The group waits for a show first: its return window starts right after it. */
  readonly afterShow: { readonly name: string; readonly end: number } | null;
}

/** A return window counts as « right after the show » this soon after it ends (minutes). */
export const AFTER_SHOW_WINDOW_MIN = 60;

export interface PaAdviceInput {
  readonly now: number;
  readonly catalog: ReadonlyMap<string, Place>;
  readonly snapshot: LiveSnapshot;
  readonly profile: GroupProfile;
  readonly wishes: ReadonlyMap<string, Priority>;
  readonly done: ReadonlySet<string>;
  readonly paBookings: readonly PaBooking[];
  readonly shows: readonly ShowPick[];
  readonly corrections: Readonly<Record<string, WaitCorrection>>;
  readonly plan: Plan | null;
}

/** Remaining Premier Access budget per person, in cents. */
export function remainingBudgetCents(profile: GroupProfile, bookings: readonly PaBooking[]): number {
  const spent = bookings.reduce((s, b) => s + b.priceCents, 0);
  return Math.max(0, Math.round(profile.paBudgetEur * 100) - spent);
}

function windowBlockedByShows(start: number, end: number, input: PaAdviceInput): boolean {
  // Blocked only if the whole return window falls inside a show slot (arrival margin included).
  return input.shows.some((pick) => {
    const show = input.catalog.get(pick.showId);
    if (!show || show.kind !== 'show') return false;
    const busyFrom = pick.start - show.arriveBeforeMin.high * MINUTE;
    const busyTo = pick.start + show.durationMin * MINUTE;
    return start >= busyFrom && end <= busyTo;
  });
}

/**
 * Best Premier Access purchase right now, or null. Advice only: buying happens in the
 * official app; the user then records the slot so the planner can schedule it.
 */
export function advisePremierAccess(input: PaAdviceInput): PaAdvice | null {
  const budget = remainingBudgetCents(input.profile, input.paBookings);
  if (budget <= 0) return null;
  const booked = new Set(input.paBookings.map((b) => b.attractionId));
  // The Carte de Priorité already gives a dedicated entrance: buying a Premier Access is pointless.
  if (input.profile.priorityCard) return null;
  let best: (PaAdvice & { value: number }) | null = null;
  // Waiting for a show (being well placed takes time): a return window starting as it ends
  // turns that wait into time saved on the next ride.
  const first = input.plan?.steps[0];
  const show = first && first.kind === 'show' && first.startAt > input.now ? { name: first.name, end: first.endAt } : null;

  for (const [id, priority] of input.wishes) {
    if (input.done.has(id) || booked.has(id)) continue;
    const place = input.catalog.get(id);
    if (!place || place.kind !== 'ride' || !place.premierAccess) continue;
    const live = input.snapshot.attractions[id];
    const pa = live?.pa;
    if (!live || live.status !== 'OPERATING' || live.standby == null || !pa || pa.state !== 'AVAILABLE') continue;
    if (pa.priceCents == null || pa.returnStart == null || pa.returnEnd == null) continue;
    if (pa.priceCents > budget || pa.returnEnd <= input.now) continue;
    if (windowBlockedByShows(pa.returnStart, pa.returnEnd, input)) continue;

    const planned = input.plan?.steps.find((s) => s.kind === 'ride' && s.targetId === id);
    // Already covered by the Carte Facilité: paying would save nothing.
    if (planned?.queue === 'easy') continue;
    const standby =
      planned && planned.queue === 'standby'
        ? planned.waitMin
        : predictWait(live.standby, input.now, Math.max(input.now, pa.returnStart), input.corrections[id]);
    const gain = standby - PA_RESIDUAL_WAIT_MIN;
    if (standby < PA_MIN_STANDBY || gain < PA_MIN_GAIN) continue;

    // Must-do rides first, then minutes saved per euro; right after the awaited show, better still.
    const afterShow = show && pa.returnStart >= show.end - 15 * MINUTE && pa.returnStart <= show.end + AFTER_SHOW_WINDOW_MIN * MINUTE ? show : null;
    const value = (gain / (pa.priceCents / 100)) * (priority === 'must' ? 2 : 1) * (afterShow ? 1.5 : 1);
    if (!best || value > best.value) {
      best = {
        attractionId: id,
        name: (place as Attraction).name,
        standbyMin: standby,
        gainMin: gain,
        priceCents: pa.priceCents,
        groupPriceCents: pa.priceCents * input.profile.size,
        returnStart: pa.returnStart,
        returnEnd: pa.returnEnd,
        afterShow,
        value,
      };
    }
  }
  if (!best) return null;
  const { attractionId, name, standbyMin, gainMin, priceCents, groupPriceCents, returnStart, returnEnd, afterShow } = best;
  return { attractionId, name, standbyMin, gainMin, priceCents, groupPriceCents, returnStart, returnEnd, afterShow };
}

/** A ride of the day's plan where a Premier Access would save the most. */
export interface PaGain {
  readonly id: string;
  readonly name: string;
  readonly waitMin: number;
  readonly gainMin: number;
}

/** Below this planned standby wait (minutes), a Premier Access is not worth suggesting. */
export const PA_BALANCE_MIN_WAIT = 30;

/**
 * « Bilan coupe-file » of a day to come: the must-do rides of the plan with a Premier Access and
 * a long planned standby, best first (at most 3). Prices and windows are only known on the day.
 */
export function paBalance(plan: Plan, catalog: ReadonlyMap<string, Place>, wishes: ReadonlyMap<string, Priority>): { readonly rides: readonly PaGain[]; readonly totalMin: number } {
  const seen = new Set<string>();
  const rides: PaGain[] = [];
  for (const s of plan.steps) {
    if (s.kind !== 'ride' || s.queue !== 'standby' || seen.has(s.targetId)) continue;
    const place = catalog.get(s.targetId);
    if (place?.kind !== 'ride' || !place.premierAccess || wishes.get(s.targetId) !== 'must') continue;
    if (s.waitMin < PA_BALANCE_MIN_WAIT) continue;
    seen.add(s.targetId);
    rides.push({ id: s.targetId, name: place.name, waitMin: s.waitMin, gainMin: s.waitMin - PA_RESIDUAL_WAIT_MIN });
  }
  rides.sort((a, b) => b.gainMin - a.gainMin);
  const top = rides.slice(0, 3);
  return { rides: top, totalMin: top.reduce((t, r) => t + r.gainMin, 0) };
}
