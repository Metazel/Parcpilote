import { type Entrances, type NetworkFn, createWalkCache, haversineM } from './geo';
import { MINUTE, minuteOfDayFn, parkWallTime } from './time';
import {
  type Attraction,
  type CrowdLevel,
  type DroppedAnchor,
  EASY_ACCESS_MAX_PARTY,
  type GeoPoint,
  type ParkId,
  type EasyAccessReservation,
  type GroupProfile,
  type LiveSnapshot,
  type MealMode,
  type MealPick,
  type MealSlot,
  type OthersPlan,
  type PaBooking,
  type ParkHours,
  type Place,
  type Plan,
  type PlanStep,
  type Poi,
  type Position,
  type Priority,
  type QueueKind,
  type Show,
  type ShowPick,
  type UnplannedReason,
  type WaitCorrection,
} from './types';
import { SINGLE_RIDER_MIN_GAIN, crowdLevel, predictWaitAt, typicalWait } from './waits';
import { type RideCurve, usualWait } from './waitModel';

/**
 * Planner: a time-dependent orienteering problem with time windows, solved by a
 * priority-weighted greedy construction followed by local search (insert / relocate /
 * swap / remove / Carte Facilité on-off), evaluated by full timeline simulation.
 * Pure and deterministic.
 *
 * Carte Facilité model (Disneyland Paris, long-term illness): the holder registers at the
 * ride's Premier Access entrance and gets a return time equal to the current wait; one
 * registration at a time. The simulator registers the next "card" ride as soon as no
 * registration is held, so the wait is filled with other rides in the regular queues.
 */

export const PRIORITY_WEIGHT: Readonly<Record<Priority, number>> = { must: 5, nice: 1 };

/** A show wanted « au meilleur moment » weighs a little more than a ride of the same priority. */
export const FLEX_SHOW_BONUS = 1.2;
/** Second and later rides of the same attraction count less than a first discovery. */
export const REPEAT_WEIGHT = 0.6;
/** Most rides of one attraction a wish may ask for. */
export const MAX_REPEATS = 5;
/** Exit / regroup margin after a ride (minutes). */
export const EXIT_MARGIN_MIN = 2;
/** Assumed residual wait in the Premier Access line (minutes). */
export const PA_RESIDUAL_WAIT_MIN = 10;
/** Registering the Carte Facilité with the Cast Member (minutes). */
export const EASY_ACCESS_BOOK_MIN = 2;
/** Residual wait at the Premier Access entrance once the return time is reached (minutes). */
export const EASY_ACCESS_RESIDUAL_WAIT_MIN = 5;
/** Initial guess: use the card on rides whose wait reaches this (the optimiser then decides). */
export const EASY_ACCESS_MIN_WAIT = 20;
/** The card is only moved around for rides whose wait reaches this (minutes). */
const EASY_ACCESS_MOVE_MIN_WAIT = 15;
/** Members outside the card party only ride if they exit at most this long after it (minutes). */
export const OTHERS_REGROUP_TOLERANCE_MIN = 10;
/** Default wait when a ride has no published wait (minutes). */
export const UNKNOWN_WAIT_MIN = 15;
/**
 * Busiest typical wait by intensity, for rides without a known one: before opening (no wait
 * posted yet) the first queues are estimated from the day's curve instead of a flat 15 min.
 */
const PEAK_BY_INTENSITY: Readonly<Record<1 | 2 | 3, number>> = { 1: 25, 2: 40, 3: 55 };
/** The next step only changes if the new plan saves more than this (minutes). */
export const HYSTERESIS_MIN = 10;
/** A table reservation is kept if the group arrives at most this late (minutes). */
export const RESERVATION_GRACE_MIN = 10;
/** Default extra time to leave the park and pass security again (picnic outside the gates). */
export const DEFAULT_REENTRY_MIN = 15;
/** Candidate eateries examined for an unpicked meal (nearest by straight line). */
const MEAL_CANDIDATES = 5;
/** A meal may slip this long after the preferred time (minutes). */
export const LUNCH_SLACK_MIN = 60;

const WEIGHT_SCALE = 10_000;
const MISSED_ANCHOR_PENALTY = 1e9;
/** Weighs more than any number of rides: a plan starting in another park than chosen loses. */
const FIRST_PARK_PENALTY = 1e8;
/**
 * A show reached with less margin than wanted is kept (« on y va quand même ») as long as the
 * group gets there this many minutes before it starts; each minute short weighs like a ride
 * minute times this factor, so rides are not squeezed in at the cost of the margin.
 */
export const SHOW_MIN_MARGIN_MIN = 3;
const SHORT_MARGIN_PENALTY = 5_000;
/** « Juste à l'heure »: the arrival margin the visitor chose instead of the park's advice. */
export const SHOW_JUST_MARGIN_MIN = 10;

/** Minutes before a show the group wants to be there, by crowd level and the visitor's choice. */
export function showMargin(show: Show, level: CrowdLevel, profile: Pick<GroupProfile, 'showArrival'>): number {
  const advised = show.arriveBeforeMin[level];
  return profile.showArrival === 'just' ? Math.min(advised, SHOW_JUST_MARGIN_MIN) : advised;
}
const OTHERS_IDLE_PENALTY_MIN = 5;
const RESERVED_WEIGHT_FACTOR = 3;
/** Search budget: simulated steps per plan (bounds the cost on phones), and evaluations. */
const MAX_WORK = 400_000;
const MAX_EVALUATIONS = 30_000;
/** After a show the group left for, time to tap « Spectacle vu » before it leaves the plan. */
export const HELD_SHOW_GRACE_MIN = 20;

export interface PlanInput {
  readonly now: number;
  readonly position: Position;
  /** Id of the place the group stands at (cache key), or a synthetic key. */
  readonly positionKey: string;
  /** Show the group already left for (on its way, waiting or watching): kept until it ends. */
  readonly atShowId?: string | null | undefined;
  readonly catalog: ReadonlyMap<string, Place>;
  readonly snapshot: LiveSnapshot;
  readonly profile: GroupProfile;
  readonly wishes: ReadonlyMap<string, Priority>;
  /** Ride id → number of rides wanted today (default 1). */
  readonly repeats?: ReadonlyMap<string, number> | undefined;
  readonly shows: readonly ShowPick[];
  readonly paBookings: readonly PaBooking[];
  /** Places not to plan any more today (skipped rides, shows seen). */
  readonly done: ReadonlySet<string>;
  /** Ride id → rides already done today. */
  readonly doneCounts?: ReadonlyMap<string, number> | undefined;
  readonly lunchDone: boolean;
  readonly dinnerDone?: boolean | undefined;
  /** Food and picnic places (official feed and OpenStreetMap). */
  readonly mealPlaces?: readonly Poi[] | undefined;
  /** Place (and table reservation) chosen for each meal. */
  readonly mealPicks?: Readonly<Partial<Record<MealSlot, MealPick>>> | undefined;
  /** Leaving the gates for a picnic and coming back through security (minutes). */
  readonly reentryMin?: number | undefined;
  readonly corrections: Readonly<Record<string, WaitCorrection>>;
  /** Carte Facilité registration currently held, if any. */
  readonly easyAccessReservation?: EasyAccessReservation | null | undefined;
  /** Target of the previous plan's first step, for recommendation stability. */
  readonly previousNextId?: string | undefined;
  /** Ride the user explicitly asked to do next ("Faire maintenant"). */
  readonly forcedNextId?: string | undefined;
  /** Park the day starts in (chosen or advised): the first ride is taken there when possible. */
  readonly firstPark?: ParkId | null | undefined;
  /** When the group leaves the park (it must be off every ride by then); null: at closing. */
  readonly leaveAt?: number | null | undefined;
  /** Ride id → busiest typical wait (minutes), when known: estimates waits not posted yet. */
  readonly typicalPeak?: ReadonlyMap<string, number> | undefined;
  /** Usual day of each ride for the plan's day type (historique des attentes). */
  readonly curves?: ReadonlyMap<string, RideCurve> | undefined;
  /** Pedestrian network distances (OpenStreetMap); straight-line model when absent. */
  readonly network?: NetworkFn | undefined;
}

type Anchor =
  | { readonly type: 'show'; readonly key: string; readonly show: Show; readonly start: number; readonly deadline: number; /** Arrival deadline to show (held shows keep the real one). */ readonly showDeadline: number; /** The group already left for it: straight there, nothing before. */ readonly held: boolean }
  | { readonly type: 'pa'; readonly key: string; readonly ride: Attraction; readonly booking: PaBooking }
  | {
      readonly type: 'meal';
      readonly key: string;
      readonly slot: MealSlot;
      readonly mode: MealMode;
      readonly earliest: number;
      readonly latest: number;
      readonly durationMin: number;
      /** Table reservation time, if booked. */
      readonly fixedAt: number | null;
      /** The chosen place, else candidates the simulator picks from (nearest on the route). */
      readonly picked: Poi | null;
      readonly candidates: readonly Poi[];
    };

/**
 * One ride of one attraction. `key` is unique (`id#occurrence`).
 * `availableFrom`: earliest instant the group may queue (official opening, or Extra Magic Hours).
 * `easy`: done with the Carte Facilité; `reserved`: the registration is already held.
 */
interface RideItem {
  readonly kind: 'ride';
  readonly key: string;
  readonly ride: Attraction;
  readonly weight: number;
  readonly availableFrom: number;
  readonly easy: boolean;
  readonly reserved: boolean;
}

/**
 * A show wanted without a set session (« au meilleur moment »): the plan takes the first session
 * it reaches with the margin wanted, wherever it is placed in the day.
 */
interface ShowItem {
  readonly kind: 'show';
  readonly key: string;
  readonly show: Show;
  readonly weight: number;
  /** The day's sessions still to come (start instants, ascending). */
  readonly sessions: readonly number[];
}

/** What the optimiser moves around: rides and shows without a set session. */
type Movable = RideItem | ShowItem;
type Item = Movable | { readonly kind: 'anchor'; readonly anchor: Anchor };

const idOf = (m: Movable): string => (m.kind === 'ride' ? m.ride.id : m.show.id);
const parkOf = (m: Movable): ParkId => (m.kind === 'ride' ? m.ride.park : m.show.park);

interface SimResult {
  readonly steps: PlanStep[];
  readonly score: number;
  readonly weight: number;
  readonly elapsedMin: number;
  readonly feasible: boolean;
  readonly missed: number;
  /** Minutes of show margin given up, all shows together (kept, but less well placed). */
  readonly short: number;
  /** Ride item keys in the sequence that could not be done (park closed by arrival). */
  readonly skipped: ReadonlySet<string>;
  /** Ride item key → index of its step. */
  readonly stepOf: ReadonlyMap<string, number>;
}

/** Opening hours of a park; a park missing from the feed borrows the destination's first one. */
export function parkHours(snapshot: LiveSnapshot, park: ParkId): ParkHours {
  return snapshot.hours[park] ?? Object.values(snapshot.hours)[0] ?? { open: 0, close: 0, emh: null };
}

/** Gates of the day's parks, for park-to-park transfers. */
export function entrancesOf(snapshot: LiveSnapshot): Entrances {
  const out: Record<ParkId, GeoPoint> = {};
  for (const p of snapshot.parks) out[p.id] = p.entrance;
  return out;
}

export function heightAllowed(ride: Attraction, profile: GroupProfile): boolean {
  return profile.smallestHeightCm === null || ride.minHeightCm <= profile.smallestHeightCm;
}

export function singleRiderAllowed(profile: GroupProfile): boolean {
  // Never split a group that includes a child.
  return profile.singleRiderOk && profile.smallestHeightCm === null && profile.size > 1;
}

/** Members riding on their own because the Carte Facilité party is full (children stay with the holder). */
export function othersCount(profile: GroupProfile): number {
  return profile.easyAccess || profile.priorityCard ? Math.max(0, profile.size - EASY_ACCESS_MAX_PARTY) : 0;
}

/**
 * Carte de Priorité: estimated wait through the dedicated entrance — the Premier Access queue on
 * rides that have one, otherwise the exit or an alternative entrance. Priority, not immediate;
 * never longer than the standby queue.
 */
export const PRIORITY_PA_WAIT_MIN = 10;
export const PRIORITY_DIRECT_WAIT_MIN = 5;

export function priorityWait(ride: Attraction, standby: number): number {
  return Math.min(standby, ride.premierAccess ? PRIORITY_PA_WAIT_MIN : PRIORITY_DIRECT_WAIT_MIN);
}

function anchorDeadline(a: Anchor): number {
  switch (a.type) {
    case 'show':
      return a.deadline;
    case 'pa':
      return a.booking.returnEnd;
    case 'meal':
      return a.fixedAt ?? a.latest;
  }
}

class Simulator {
  private readonly walk;
  private readonly srMain: boolean;
  private readonly srOthers: boolean;
  private readonly others: number;
  readonly easyOn: boolean;
  private readonly minuteOfDay: (epoch: number) => number;
  private readonly nowMin: number;
  private readonly level: CrowdLevel;
  readonly now: number;
  private readonly standbyCache = new Map<string, number>();
  private readonly waitCache = new Map<string, { wait: number; queue: QueueKind }>();
  private readonly othersCache = new Map<string, { wait: number; queue: QueueKind }>();
  evaluations = 0;
  /** Evaluation budget for this problem size. */
  maxEvaluations = MAX_EVALUATIONS;

  constructor(
    private readonly input: PlanInput,
    /** Rides already done today (or covered by Premier Access), to number occurrences. */
    private readonly repBase: ReadonlyMap<string, number>,
    /** Item key holding the current Carte Facilité registration. */
    private readonly reservedKey: string | null,
    /** "Do this now": no registration detour before the first item. */
    private readonly firstIsForced: boolean,
  ) {
    const { profile } = input;
    this.walk = createWalkCache({ pace: profile.pace, stroller: profile.stroller }, input.network, entrancesOf(input.snapshot));
    this.srMain = singleRiderAllowed(profile);
    this.others = othersCount(profile);
    this.srOthers = this.others > 0 && profile.singleRiderOk;
    this.easyOn = profile.easyAccess;
    this.minuteOfDay = minuteOfDayFn(input.now);
    this.nowMin = this.minuteOfDay(input.now);
    this.level = crowdLevel(input.snapshot);
    this.now = input.now;
  }

  private get reentryMin(): number {
    return this.input.reentryMin ?? DEFAULT_REENTRY_MIN;
  }

  /** Nearest eatery by walking time among the closest ones by straight line. */
  private nearestPlace(candidates: readonly Poi[], posKey: string, pos: Position): Poi | null {
    if (candidates.length === 0) return null;
    const near = [...candidates].sort((x, y) => haversineM(pos, x) - haversineM(pos, y)).slice(0, MEAL_CANDIDATES);
    let best: Poi | null = null;
    let bestMin = Infinity;
    for (const c of near) {
      const m = this.walk(posKey, pos, c.id, c);
      if (m < bestMin) {
        bestMin = m;
        best = c;
      }
    }
    return best;
  }

  /** Forecast standby wait, memoised per ride and arrival minute. */
  standbyWait(ride: Attraction, arrive: number): number {
    const key = `${ride.id}@${Math.floor(arrive / MINUTE)}`;
    let v = this.standbyCache.get(key);
    if (v === undefined) {
      const live = this.input.snapshot.attractions[ride.id];
      v = live?.standby == null ? this.unknownWait(ride, arrive) : predictWaitAt(live.standby, this.nowMin, this.minuteOfDay(arrive), (arrive - this.input.now) / MINUTE, this.input.corrections[ride.id], this.usualRatio(ride, arrive));
      this.standbyCache.set(key, v);
    }
    return v;
  }

  /** How the ride's usual wait changes from now to `arrive` (its own day), or null if unknown. */
  private usualRatio(ride: Attraction, arrive: number): number | null {
    const curve = this.input.curves?.get(ride.id);
    if (!curve) return null;
    const a = usualWait(curve, this.minuteOfDay(arrive));
    const b = usualWait(curve, this.nowMin);
    return a !== null && b !== null && b >= 5 ? Math.min(3, Math.max(0.2, Math.max(a, 5) / b)) : null;
  }

  /** No wait posted (before opening, or a feed without waits): the ride's usual day, else a typical one. */
  private unknownWait(ride: Attraction, arrive: number): number {
    const usual = usualWait(this.input.curves?.get(ride.id), this.minuteOfDay(arrive));
    if (usual !== null) return Math.max(5, usual);
    const peak = this.input.typicalPeak?.get(ride.id) ?? PEAK_BY_INTENSITY[ride.intensity];
    return typicalWait(peak, this.minuteOfDay(arrive));
  }

  private singleWait(ride: Attraction, arrive: number): number | null {
    const live = this.input.snapshot.attractions[ride.id];
    if (!ride.singleRider || live?.singleRider == null) return null;
    return predictWaitAt(live.singleRider, this.nowMin, this.minuteOfDay(arrive), (arrive - this.input.now) / MINUTE);
  }

  private bestQueue(ride: Attraction, arrive: number, srOk: boolean, cache: Map<string, { wait: number; queue: QueueKind }>): { wait: number; queue: QueueKind } {
    const key = `${ride.id}@${Math.floor(arrive / MINUTE)}`;
    const cached = cache.get(key);
    if (cached) return cached;
    const standby = this.standbyWait(ride, arrive);
    let result: { wait: number; queue: QueueKind } = { wait: standby, queue: 'standby' };
    const single = srOk ? this.singleWait(ride, arrive) : null;
    if (single !== null && single <= standby - SINGLE_RIDER_MIN_GAIN) result = { wait: single, queue: 'single' };
    cache.set(key, result);
    return result;
  }

  /** Queue and wait for the group (or the card party): the Carte de Priorité entrance, else the regular queues. */
  rideWait(ride: Attraction, arrive: number): { wait: number; queue: QueueKind } {
    if (this.input.profile.priorityCard) {
      const standby = this.standbyWait(ride, arrive);
      const wait = priorityWait(ride, standby);
      return wait < standby ? { wait, queue: 'priority' } : { wait: standby, queue: 'standby' };
    }
    return this.bestQueue(ride, arrive, this.srMain, this.waitCache);
  }

  run(seq: readonly Item[]): SimResult {
    this.evaluations++;
    const { now, snapshot } = this.input;
    let t = now;
    let pos = this.input.position;
    let posKey = this.input.positionKey;
    let weight = 0;
    let missed = 0;
    let short = 0;
    let othersIdle = 0;
    const steps: PlanStep[] = [];
    const skipped = new Set<string>();
    const stepOf = new Map<string, number>();
    const occurrences = new Map<string, number>();
    let held: { key: string; returnAt: number } | null =
      this.reservedKey && this.input.easyAccessReservation ? { key: this.reservedKey, returnAt: this.input.easyAccessReservation.returnAt } : null;

    // nextEasy[i]: first card ride at or after position i.
    const nextEasy: Array<RideItem | null> = new Array<RideItem | null>(seq.length + 1).fill(null);
    if (this.easyOn) {
      for (let j = seq.length - 1; j >= 0; j--) {
        const it = seq[j]!;
        nextEasy[j] = it.kind === 'ride' && it.easy ? it : nextEasy[j + 1]!;
      }
    }

    /** Registers the next card ride of the sequence when no registration is held. */
    const register = (from: number): void => {
      if (!this.easyOn || held || (from === 0 && this.firstIsForced)) return;
      const next = nextEasy[from];
      if (!next) return;
      const ride = next.ride;
      const walk = this.walk(posKey, pos, ride.id, ride);
      const arrive = Math.max(t + walk * MINUTE, next.availableFrom);
      if (arrive + EASY_ACCESS_BOOK_MIN * MINUTE > parkHours(snapshot, ride.park).close) return;
      const returnAt = arrive + this.standbyWait(ride, arrive) * MINUTE;
      const endAt = arrive + EASY_ACCESS_BOOK_MIN * MINUTE;
      steps.push({
        kind: 'easy-book',
        targetId: ride.id,
        name: ride.name,
        position: ride,
        departAt: t,
        walkMin: walk,
        arriveAt: arrive,
        waitMin: 0,
        queue: null,
        startAt: arrive,
        endAt,
        latestDepartAt: null,
        rep: 0,
        returnAt,
        others: null,
        meal: null,
      });
      held = { key: next.key, returnAt };
      t = endAt;
      pos = ride;
      posKey = ride.id;
    };

    for (let i = 0; i < seq.length; i++) {
      register(i);
      const item = seq[i]!;
      if (item.kind === 'show') {
        // First session reached with the margin wanted; none left: not in the plan.
        const show = item.show;
        const walk = this.walk(posKey, pos, show.id, show);
        const arrive = t + walk * MINUTE;
        const margin = showMargin(show, this.level, this.input.profile) * MINUTE;
        const start = item.sessions.find((x) => x - margin >= arrive);
        const endAt = start === undefined ? 0 : start + show.durationMin * MINUTE;
        if (start === undefined || (this.input.leaveAt != null && endAt > this.input.leaveAt)) {
          skipped.add(item.key);
          continue;
        }
        stepOf.set(item.key, steps.length);
        steps.push({
          kind: 'show',
          targetId: show.id,
          name: show.name,
          position: show,
          departAt: t,
          walkMin: walk,
          arriveAt: arrive,
          waitMin: Math.round((start - arrive) / MINUTE),
          queue: null,
          startAt: start,
          endAt,
          latestDepartAt: start - margin - walk * MINUTE,
          rep: 0,
          returnAt: null,
          others: null,
          meal: null,
        });
        weight += item.weight;
        t = endAt;
        pos = show;
        posKey = show.id;
        continue;
      }
      if (item.kind === 'ride') {
        const ride = item.ride;
        const hours = parkHours(snapshot, ride.park);
        const walk = this.walk(posKey, pos, ride.id, ride);
        let arrive = t + walk * MINUTE;
        const viaCard = held !== null && held.key === item.key;
        if (arrive > hours.close) {
          skipped.add(item.key);
          if (viaCard) held = null;
          continue;
        }
        if (arrive < item.availableFrom) arrive = item.availableFrom;
        let startAt: number;
        let queue: QueueKind;
        if (viaCard) {
          startAt = Math.max(arrive, held!.returnAt) + EASY_ACCESS_RESIDUAL_WAIT_MIN * MINUTE;
          queue = 'easy';
          held = null;
        } else {
          const w = this.rideWait(ride, arrive);
          startAt = arrive + w.wait * MINUTE;
          queue = w.queue;
        }
        const rideMin = ride.durationMin + EXIT_MARGIN_MIN;
        let endAt = startAt + rideMin * MINUTE;
        // The group leaves the park at a set time: a ride must be over by then, not only begun.
        if (!viaCard && this.input.leaveAt != null && endAt > this.input.leaveAt) {
          skipped.add(item.key);
          continue;
        }
        let others: OthersPlan | null = null;
        if (this.others > 0) {
          // The others queue on arrival, in Single Rider when allowed and worth it.
          const o = this.bestQueue(ride, arrive, this.srOthers, this.othersCache);
          const othersEnd = arrive + (o.wait + rideMin) * MINUTE;
          const rides = othersEnd <= endAt + OTHERS_REGROUP_TOLERANCE_MIN * MINUTE;
          if (rides) endAt = Math.max(endAt, othersEnd);
          else othersIdle++;
          others = { count: this.others, rides, queue: o.queue, waitMin: o.wait };
        }
        const n = (occurrences.get(ride.id) ?? 0) + 1;
        occurrences.set(ride.id, n);
        stepOf.set(item.key, steps.length);
        steps.push({
          kind: 'ride',
          targetId: ride.id,
          name: ride.name,
          position: ride,
          departAt: t,
          walkMin: walk,
          arriveAt: arrive,
          waitMin: Math.round((startAt - arrive) / MINUTE),
          queue,
          startAt,
          endAt,
          latestDepartAt: null,
          rep: (this.repBase.get(ride.id) ?? 0) + n,
          returnAt: null,
          others,
          meal: null,
        });
        weight += item.weight;
        t = endAt;
        pos = ride;
        posKey = ride.id;
        continue;
      }

      const a = item.anchor;
      if (a.type === 'meal') {
        const place = a.picked ?? this.nearestPlace(a.candidates, posKey, pos);
        const walk = place ? this.walk(posKey, pos, place.id, place) : 0;
        const arrive = t + walk * MINUTE;
        let startAt: number;
        let latest: number;
        if (a.fixedAt !== null) {
          // Booked table: be there on time. Lateness is only accepted when it cannot be avoided
          // (reservation too close to make it from here), and never beyond the grace period.
          startAt = Math.max(arrive, a.fixedAt);
          latest = a.fixedAt - walk * MINUTE;
          const soonest = place ? now + this.walk(this.input.positionKey, this.input.position, place.id, place) * MINUTE : now;
          if (arrive > Math.max(a.fixedAt, soonest) || arrive > a.fixedAt + RESERVATION_GRACE_MIN * MINUTE) missed++;
        } else {
          startAt = Math.max(arrive, a.earliest);
          latest = a.latest - walk * MINUTE;
          if (startAt > a.latest) missed++;
        }
        // A picnic outside the gates: way out, then security again on the way back in.
        const reentryMin = place?.outside ? this.reentryMin : 0;
        const endAt = startAt + (a.durationMin + reentryMin) * MINUTE;
        steps.push({
          kind: 'meal',
          targetId: place?.id ?? '',
          name: place?.name ?? (a.slot === 'lunch' ? 'Pause déjeuner' : 'Pause dîner'),
          position: place ?? pos,
          departAt: t,
          walkMin: walk,
          arriveAt: arrive,
          waitMin: Math.max(0, Math.round((startAt - arrive) / MINUTE)),
          queue: null,
          startAt,
          endAt,
          latestDepartAt: latest,
          rep: 0,
          returnAt: null,
          others: null,
          meal: { slot: a.slot, mode: a.mode, reservationAt: a.fixedAt, reentryMin, url: place?.url ?? null },
        });
        t = endAt;
        if (place) {
          pos = place;
          posKey = place.id;
        }
        continue;
      }

      const place: Show | Attraction = a.type === 'show' ? a.show : a.ride;
      const walk = this.walk(posKey, pos, place.id, place);
      const arrive = t + walk * MINUTE;
      let startAt: number;
      let endAt: number;
      let latest: number;
      if (a.type === 'show') {
        latest = a.showDeadline - walk * MINUTE;
        // A held show: straight from where the group stands, whatever its arrival deadline.
        const limit = a.held ? Math.max(a.deadline, now + this.walk(this.input.positionKey, this.input.position, place.id, place) * MINUTE) : a.deadline;
        // Too late for the margin wanted, still before it starts: kept, less well placed.
        if (arrive > limit && !a.held) {
          if (arrive <= a.start - SHOW_MIN_MARGIN_MIN * MINUTE) short += (arrive - limit) / MINUTE;
          else missed++;
        } else if (arrive > limit) missed++;
        startAt = a.start;
        endAt = a.start + a.show.durationMin * MINUTE;
      } else {
        latest = a.booking.returnEnd - walk * MINUTE;
        if (arrive > a.booking.returnEnd) missed++;
        startAt = Math.max(arrive, a.booking.returnStart) + PA_RESIDUAL_WAIT_MIN * MINUTE;
        endAt = startAt + (a.ride.durationMin + EXIT_MARGIN_MIN) * MINUTE;
      }
      steps.push({
        kind: a.type,
        targetId: place.id,
        name: place.name,
        position: place,
        departAt: t,
        walkMin: walk,
        arriveAt: arrive,
        waitMin: Math.max(0, Math.round((startAt - arrive) / MINUTE)),
        queue: a.type === 'pa' ? 'premier' : null,
        startAt,
        endAt,
        latestDepartAt: latest,
        rep: 0,
        returnAt: null,
        others: null,
        meal: null,
      });
      t = Math.max(t, endAt);
      pos = place;
      posKey = place.id;
    }

    const elapsedMin = (t - now) / MINUTE;
    const walkTotal = steps.reduce((s, x) => s + x.walkMin, 0);
    // The group chose (or was advised) the park to start with: the first ride is there.
    const firstRide = this.input.firstPark ? steps.find((x) => x.kind === 'ride' || x.kind === 'pa') : undefined;
    const elsewhere = firstRide !== undefined && firstRide.position.park !== this.input.firstPark ? FIRST_PARK_PENALTY : 0;
    const score = weight * WEIGHT_SCALE - elapsedMin - 0.1 * walkTotal - othersIdle * OTHERS_IDLE_PENALTY_MIN - missed * MISSED_ANCHOR_PENALTY - short * SHORT_MARGIN_PENALTY - elsewhere;
    return { steps, score, weight, elapsedMin, feasible: missed === 0, missed, short, skipped, stepOf };
  }
}

interface Prepared {
  readonly candidates: Movable[];
  readonly anchors: Anchor[];
  readonly unplanned: Array<{ id: string; reason: UnplannedReason }>;
  readonly dropped: DroppedAnchor[];
  readonly mustTotal: number;
  readonly repBase: ReadonlyMap<string, number>;
  readonly reservedKey: string | null;
}

/**
 * Earliest queueing instant for a ride, or null when it is out of reach today.
 * Before official opening, CLOSED rides open at opening time; rides already OPERATING are
 * Extra Magic Hours rides, usable early only by eligible groups.
 */
export function availableFrom(ride: Attraction, input: Pick<PlanInput, 'now' | 'snapshot' | 'profile'>): number | null {
  const hours = parkHours(input.snapshot, ride.park);
  const live = input.snapshot.attractions[ride.id];
  const preOpening = input.now < hours.open;
  if (!live) return hours.open;
  switch (live.status) {
    case 'DOWN':
    case 'REFURBISHMENT':
      return null;
    case 'CLOSED':
      return preOpening ? hours.open : null;
    case 'OPERATING':
      return preOpening && input.profile.emhAccess && hours.emh ? hours.emh.open : hours.open;
  }
}

/** Rides wanted today for a wish, bounded. */
export function wantedRides(input: Pick<PlanInput, 'repeats'>, id: string): number {
  const n = input.repeats?.get(id) ?? 1;
  return Number.isInteger(n) ? Math.min(MAX_REPEATS, Math.max(1, n)) : 1;
}

function prepare(input: PlanInput): Prepared {
  const { catalog, snapshot, profile, wishes, done, now } = input;
  // Unused Premier Access slots cover one ride each; used ones are already in doneCounts.
  const bookedIds = new Set(input.paBookings.filter((b) => !b.used).map((b) => b.attractionId));
  const candidates: Movable[] = [];
  const unplanned: Prepared['unplanned'] = [];
  const repBase = new Map<string, number>();
  let mustTotal = 0;

  const level = crowdLevel(snapshot);
  const fixed = new Set(input.shows.map((p) => p.showId));
  for (const [id, priority] of wishes) {
    const place = catalog.get(id);
    if (place?.kind === 'show') {
      // A show wanted « au meilleur moment »; with a session set, it is a fixed step instead.
      if (priority === 'must') mustTotal++;
      if (done.has(id) || fixed.has(id)) continue;
      const sessions = [...(snapshot.showtimes[id] ?? [])].filter((x) => x > now).sort((a, b) => a - b);
      if (sessions.length === 0) unplanned.push({ id, reason: 'session' });
      // A show cannot be caught later like a ride: it wins a tie with one.
      else candidates.push({ kind: 'show', key: `${id}#1`, show: place, weight: PRIORITY_WEIGHT[priority] * FLEX_SHOW_BONUS, sessions });
      continue;
    }
    if (!place || place.kind !== 'ride') continue;
    if (priority === 'must') mustTotal++;
    if (done.has(id)) continue;
    const already = (input.doneCounts?.get(id) ?? 0) + (bookedIds.has(id) ? 1 : 0);
    const wanted = wantedRides(input, id);
    if (already >= wanted) continue;
    repBase.set(id, already);
    const from = availableFrom(place, input);
    if (!heightAllowed(place, profile)) unplanned.push({ id, reason: 'height' });
    else if (from === null) unplanned.push({ id, reason: 'closed' });
    else {
      for (let rep = already + 1; rep <= wanted; rep++) {
        const weight = PRIORITY_WEIGHT[priority] * (rep === 1 ? 1 : REPEAT_WEIGHT);
        candidates.push({ kind: 'ride', key: `${id}#${rep}`, ride: place, weight, availableFrom: from, easy: false, reserved: false });
      }
    }
  }

  // A held Carte Facilité registration pins its ride (first remaining occurrence).
  let reservedKey: string | null = null;
  const resv = input.easyAccessReservation;
  if (profile.easyAccess && resv) {
    const idx = candidates.findIndex((c) => c.kind === 'ride' && c.ride.id === resv.rideId);
    const c = candidates[idx];
    if (c?.kind === 'ride') {
      candidates[idx] = { ...c, easy: true, reserved: true, weight: c.weight * RESERVED_WEIGHT_FACTOR };
      reservedKey = c.key;
    }
  }

  const anchors: Anchor[] = [];
  const dropped: Prepared['dropped'] = [];
  for (const pick of input.shows) {
    const show = catalog.get(pick.showId);
    if (!show || show.kind !== 'show' || done.has(show.id)) continue;
    const end = pick.start + (show.durationMin + HELD_SHOW_GRACE_MIN) * MINUTE;
    const held = input.atShowId === show.id && now < end;
    const showDeadline = pick.start - showMargin(show, level, profile) * MINUTE;
    // Held: the group already left for it; never given up until it is over, nothing planned before.
    const deadline = held ? Math.max(showDeadline, now) : showDeadline;
    // Past the margin wanted but not the start: still worth going, with less margin.
    if (!held && pick.start - SHOW_MIN_MARGIN_MIN * MINUTE < now) dropped.push({ id: show.id, name: show.name, reason: pick.start <= now ? 'passed' : 'too-late', with: null });
    else anchors.push({ type: 'show', key: `show:${show.id}`, show, start: pick.start, deadline, showDeadline, held });
  }
  for (const booking of input.paBookings) {
    const ride = catalog.get(booking.attractionId);
    if (!ride || ride.kind !== 'ride' || done.has(ride.id) || booking.used) continue;
    if (booking.returnEnd < now) dropped.push({ id: ride.id, name: `${ride.name} (Premier Access)`, reason: 'passed', with: null });
    else anchors.push({ type: 'pa', key: `pa:${ride.id}`, ride, booking });
  }
  for (const slot of ['lunch', 'dinner'] as const) {
    const pref = profile[slot];
    const already = slot === 'lunch' ? input.lunchDone : input.dinnerDone;
    if (!pref.enabled || already) continue;
    const earliest = parkWallTime(now, pref.atMin);
    const pick = input.mealPicks?.[slot] ?? null;
    const fixedAt = pref.mode === 'table' && pick?.reservationAt != null ? pick.reservationAt : null;
    const latest = earliest + LUNCH_SLACK_MIN * MINUTE;
    if ((fixedAt ?? latest) + RESERVATION_GRACE_MIN * MINUTE < now) continue;
    const candidates = mealCandidates(input.mealPlaces ?? [], pref.mode);
    const picked = pick?.placeId ? (candidates.find((c) => c.id === pick.placeId) ?? null) : null;
    anchors.push({ type: 'meal', key: `meal:${slot}`, slot, mode: pref.mode, earliest, latest, durationMin: pref.durationMin, fixedAt, picked, candidates });
  }
  anchors.sort((a, b) => anchorDeadline(a) - anchorDeadline(b));
  return { candidates, anchors, unplanned, dropped, mustTotal, repBase, reservedKey };
}

/** Places suited to a meal mode; none for a break taken where the group stands. */
export function mealCandidates(places: readonly Poi[], mode: MealMode): Poi[] {
  switch (mode) {
    case 'free':
      return [];
    case 'picnic':
      return places.filter((p) => p.kind === 'picnic');
    case 'quick':
    case 'table':
      return places.filter((p) => p.kind === 'food' && p.service === mode);
  }
}

/** Initial Carte Facilité choice: long waits use the card; local search refines it. */
function withEasyGuess(sim: Simulator, input: PlanInput, candidates: readonly Movable[]): Movable[] {
  if (!sim.easyOn) return [...candidates];
  return candidates.map((c) => (c.kind !== 'ride' || c.reserved ? c : { ...c, easy: sim.standbyWait(c.ride, Math.max(input.now, c.availableFrom)) >= EASY_ACCESS_MIN_WAIT }));
}

/** Greedy construction: best weight per minute, with an urgency bonus for waits that will grow. */
function construct(sim: Simulator, input: PlanInput, candidates: readonly Movable[], anchors: readonly Anchor[], forcedFirst?: Movable): Item[] {
  const seq: Item[] = [];
  const remaining = new Map(candidates.map((c) => [c.key, c]));
  if (forcedFirst) {
    remaining.delete(forcedFirst.key);
    seq.push(forcedFirst);
  }

  const anchorItems: Item[] = anchors.map((anchor) => ({ kind: 'anchor', anchor }));
  for (let k = 0; k <= anchorItems.length; k++) {
    // A ride is only taken if every remaining anchor can still be honoured after it.
    const tail = anchorItems.slice(k);
    const baseRun = sim.run([...seq, ...tail]);
    const baseline = baseRun.missed;
    for (;;) {
      const base = sim.run(seq);
      let best: { key: string; utility: number } | null = null;
      const lastEnd = base.steps.at(-1)?.endAt ?? input.now;
      for (const [key, c] of remaining) {
        const trial = sim.run([...seq, c, ...tail]);
        if (trial.missed > baseline || trial.short > baseRun.short + 0.5 || trial.skipped.has(key)) continue;
        const step = trial.steps[trial.stepOf.get(key) ?? -1];
        if (!step) continue;
        const cost = Math.max(5, (step.endAt - lastEnd) / MINUTE);
        // Urgency: waits that grow later make "now" relatively cheaper.
        const later = c.kind === 'ride' ? sim.rideWait(c.ride, step.arriveAt + 120 * MINUTE).wait : 0;
        const urgency = Math.max(0, later - step.waitMin) * 0.5;
        const utility = (c.weight * 100) / Math.max(5, cost - urgency);
        if (!best || utility > best.utility) best = { key, utility };
      }
      if (!best) break;
      seq.push(remaining.get(best.key)!);
      remaining.delete(best.key);
    }
    const next = anchorItems[k];
    if (next) seq.push(next);
  }
  return seq;
}

/** Local search over ride positions; anchors keep their relative order. */
function improve(sim: Simulator, seq: Item[], candidates: readonly Movable[], lockFirst: boolean): Item[] {
  let current = seq;
  let currentRes = sim.run(current);
  const minPos = lockFirst ? 1 : 0;
  let improved = true;

  const tryAccept = (candidate: Item[]): boolean => {
    const res = sim.run(candidate);
    if (res.score > currentRes.score + 1e-6) {
      current = candidate;
      currentRes = res;
      return true;
    }
    return false;
  };

  while (improved && sim.evaluations < sim.maxEvaluations) {
    improved = false;
    const inSeq = new Set(current.map((i) => (i.kind === 'anchor' ? '' : i.key)));

    // 1. Insert unscheduled candidates.
    for (const c of candidates) {
      if (inSeq.has(c.key)) continue;
      for (let p = minPos; p <= current.length && !improved; p++) {
        improved = tryAccept([...current.slice(0, p), c, ...current.slice(p)]);
      }
      if (improved) break;
    }
    if (improved) continue;

    // 2. Remove rides that are skipped or that make an anchor infeasible.
    for (let i = minPos; i < current.length && !improved; i++) {
      if (current[i]!.kind === 'anchor') continue;
      improved = tryAccept([...current.slice(0, i), ...current.slice(i + 1)]);
    }
    if (improved) continue;

    // 3. Use the Carte Facilité on a ride or stop using it, at any position: switching the card
    //    to a long ride only pays once short rides sit between registration and return.
    if (sim.easyOn) {
      outer3: for (let i = 0; i < current.length; i++) {
        const it = current[i]!;
        if (it.kind !== 'ride' || it.reserved) continue;
        const toggled: RideItem = { ...it, easy: !it.easy };
        const without = [...current.slice(0, i), ...current.slice(i + 1)];
        // Dropping the card is only tried in place; the card is only worth moving for real waits.
        const anywhere = toggled.easy && sim.standbyWait(it.ride, Math.max(sim.now, it.availableFrom)) >= EASY_ACCESS_MOVE_MIN_WAIT;
        const from = anywhere ? (i < minPos ? i : minPos) : i;
        const to = anywhere ? without.length : i;
        for (let p = from; p <= to; p++) {
          if (tryAccept([...without.slice(0, p), toggled, ...without.slice(p)])) {
            improved = true;
            break outer3;
          }
          if (sim.evaluations >= sim.maxEvaluations) break outer3;
        }
      }
      if (improved) continue;
    }

    // 4. Relocate a ride.
    outer: for (let i = minPos; i < current.length; i++) {
      const item = current[i]!;
      if (item.kind === 'anchor') continue;
      const without = [...current.slice(0, i), ...current.slice(i + 1)];
      for (let p = minPos; p <= without.length; p++) {
        if (p === i) continue;
        if (tryAccept([...without.slice(0, p), item, ...without.slice(p)])) {
          improved = true;
          break outer;
        }
        if (sim.evaluations >= sim.maxEvaluations) break outer;
      }
    }
    if (improved) continue;

    // 5. Swap two rides.
    outer2: for (let i = minPos; i < current.length; i++) {
      if (current[i]!.kind === 'anchor') continue;
      for (let j = i + 1; j < current.length; j++) {
        if (current[j]!.kind === 'anchor') continue;
        const cand = [...current];
        cand[i] = current[j]!;
        cand[j] = current[i]!;
        if (tryAccept(cand)) {
          improved = true;
          break outer2;
        }
        if (sim.evaluations >= sim.maxEvaluations) break outer2;
      }
    }
  }
  return current;
}

function newSimulator(input: PlanInput, prep: Prepared, forced: boolean): Simulator {
  const sim = new Simulator(input, prep.repBase, prep.reservedKey, forced);
  // Each evaluation simulates the whole sequence (plus registrations with the card).
  const items = (prep.candidates.length + prep.anchors.length) * (input.profile.easyAccess ? 1.5 : 1);
  sim.maxEvaluations = Math.min(MAX_EVALUATIONS, Math.floor(MAX_WORK / Math.max(1, items)));
  return sim;
}

/**
 * Solves with `forcedId` (a ride id) done first when given; `noDetour` (the user asked for it
 * now) also forbids a Carte Facilité registration detour before it.
 */
function solve(input: PlanInput, prep: Prepared, forcedId?: string, noDetour = false): SimResult {
  const sim = newSimulator(input, prep, noDetour);
  const candidates = withEasyGuess(sim, input, prep.candidates);
  const forced = forcedId === undefined ? undefined : candidates.find((c) => idOf(c) === forcedId);
  let seq = construct(sim, input, candidates, prep.anchors, forced);
  let lock = forced !== undefined;
  // The day starts in a chosen park: bring the best ride of that park to the front, then keep it.
  if (!lock && input.firstPark) {
    const first = seq.find((it): it is RideItem => it.kind === 'ride');
    if (first && first.ride.park !== input.firstPark) {
      let best: { seq: Item[]; score: number } | null = null;
      for (const it of [...seq.filter((x): x is RideItem => x.kind === 'ride'), ...candidates.filter((c): c is RideItem => c.kind === 'ride' && !seq.includes(c))]) {
        if (it.ride.park !== input.firstPark) continue;
        const trial = [it, ...seq.filter((x) => x !== it)];
        const score = sim.run(trial).score;
        if (!best || score > best.score) best = { seq: trial, score };
      }
      if (best) {
        seq = best.seq;
        lock = true;
      }
    }
  }
  return sim.run(improve(sim, seq, candidates, lock));
}

function toPlan(input: PlanInput, prep: Prepared, res: SimResult): Plan {
  const plannedRides = new Map<string, number>();
  for (const s of res.steps) if (s.kind === 'ride' || s.kind === 'show') plannedRides.set(s.targetId, (plannedRides.get(s.targetId) ?? 0) + 1);
  const planned = new Set(res.steps.map((s) => s.targetId));
  const unplanned = [...prep.unplanned];
  const candidateIds = new Set(prep.candidates.map(idOf));
  for (const id of candidateIds) {
    const n = plannedRides.get(id) ?? 0;
    const missing = prep.candidates.filter((c) => idOf(c) === id).length - n;
    if (n === 0) unplanned.push({ id, reason: 'time' });
    else if (missing > 0) unplanned.push({ id, reason: 'repeat' });
  }
  const dropped = [...prep.dropped, ...missedAnchors(res).map((m) => m.dropped)];
  const mustPlanned = new Set<string>();
  for (const s of res.steps) if ((s.kind === 'ride' || s.kind === 'pa' || s.kind === 'show') && input.wishes.get(s.targetId) === 'must') mustPlanned.add(s.targetId);
  for (const b of input.paBookings) if (input.wishes.get(b.attractionId) === 'must' && planned.has(b.attractionId)) mustPlanned.add(b.attractionId);
  return {
    computedAt: input.now,
    steps: res.steps,
    unplanned,
    droppedAnchors: dropped,
    totals: {
      waitMin: res.steps.reduce((s, x) => s + (x.kind === 'ride' || x.kind === 'pa' ? x.waitMin : 0), 0),
      walkMin: res.steps.reduce((s, x) => s + x.walkMin, 0),
      mustPlanned: mustPlanned.size,
      mustTotal: prep.mustTotal,
    },
  };
}

/**
 * Evaluates rides in a fixed order (anchors appended after), without optimisation.
 * Used as a baseline to measure the optimiser.
 */
export function evaluateOrder(input: PlanInput, rideIds: readonly string[]): Plan {
  const prep = prepare(input);
  const sim = newSimulator(input, prep, false);
  const pool = withEasyGuess(sim, input, prep.candidates);
  const seq: Item[] = [];
  for (const id of rideIds) {
    const i = pool.findIndex((c) => idOf(c) === id);
    if (i >= 0) seq.push(...pool.splice(i, 1));
  }
  for (const anchor of prep.anchors) seq.push({ kind: 'anchor', anchor });
  return toPlan(input, prep, sim.run(seq));
}

/** Computes the day plan from the current state. */
/** Fixed steps (shows, Premier Access, booked tables) the plan cannot honour, with why. */
function missedAnchors(res: SimResult): Array<{ readonly key: string; readonly dropped: DroppedAnchor }> {
  if (res.feasible) return [];
  const out: Array<{ key: string; dropped: DroppedAnchor }> = [];
  let prevTimed: PlanStep | null = null;
  for (const s of res.steps) {
    const timed = s.kind === 'show' || s.kind === 'pa' || (s.kind === 'meal' && s.meal?.reservationAt != null);
    if (!timed) continue;
    // A show reached a few minutes before it starts is kept, with less margin.
    const late = s.kind === 'show' ? s.arriveAt > s.startAt - SHOW_MIN_MARGIN_MIN * MINUTE : s.latestDepartAt !== null && s.departAt > s.latestDepartAt;
    if (late) {
      // Overlap: the previous fixed step still runs when the group should leave for this one.
      const clash = prevTimed && s.latestDepartAt !== null && prevTimed.endAt > s.latestDepartAt ? prevTimed : null;
      const key = s.kind === 'meal' ? `meal:${s.meal!.slot}` : `${s.kind}:${s.targetId}`;
      out.push({ key, dropped: { id: s.targetId, name: s.name, reason: clash ? 'overlap' : 'late', with: clash ? { id: clash.targetId, name: clash.name, start: clash.startAt } : null } });
    } else prevTimed = s;
  }
  return out;
}

/**
 * A plan that cannot honour a fixed step is solved again without it, so that the steps shown
 * never lead the group to a show it would reach too late (the step is reported as dropped).
 */
function settle(input: PlanInput, prep: Prepared, res: SimResult, again: (p: Prepared) => SimResult): Plan {
  let current = prep;
  let result = res;
  // One at a time: a late step makes the following ones late too, and may be all that is wrong.
  for (let k = 0; k < prep.anchors.length; k++) {
    // A booked table stays in the plan even when late (the restaurant may still seat the group).
    const first = missedAnchors(result).find((m) => !m.key.startsWith('meal:'));
    if (!first) break;
    current = { ...current, anchors: current.anchors.filter((a) => a.key !== first.key), dropped: [...current.dropped, first.dropped] };
    result = again(current);
  }
  return toPlan(input, current, result);
}

export function computePlan(given: PlanInput): Plan {
  const prep = prepare(given);
  // Nothing wanted in the park chosen to start with: the start is free.
  const input = given.firstPark && !prep.candidates.some((c) => c.kind === 'ride' && c.ride.park === given.firstPark) ? { ...given, firstPark: null } : given;
  const forcedId = input.forcedNextId;
  if (forcedId && prep.candidates.some((c) => idOf(c) === forcedId)) return settle(input, prep, solve(input, prep, forcedId, true), (p) => solve(input, p, forcedId, true));
  const best = solve(input, prep);

  // Stability: keep the previous next ride unless switching saves enough.
  const prevId = input.previousNextId;
  const firstRide = best.steps.find((s) => s.kind !== 'easy-book');
  const prevRide = prep.candidates.find((c) => idOf(c) === prevId);
  // …unless it is in another park than the one the day starts in.
  if (prevId && firstRide && firstRide.targetId !== prevId && prevRide && (!input.firstPark || parkOf(prevRide) === input.firstPark)) {
    const kept = solve(input, prep, prevId);
    if (kept.feasible && kept.weight >= best.weight && kept.elapsedMin - best.elapsedMin <= HYSTERESIS_MIN) {
      return toPlan(input, prep, kept);
    }
  }
  return settle(input, prep, best, (p) => solve(input, p));
}
