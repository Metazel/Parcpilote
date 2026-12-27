import type { Child } from './children';
/** Domain model shared by the planner, the data adapters and the UI. All instants are epoch ms. */

/** A park within the visited destination ('dlp', 'daw', or an id from the live feed). */
export type ParkId = string;

/** A park of the destination, as known for the day (curated or read from live data). */
export interface ParkInfo {
  readonly id: ParkId;
  readonly name: string;
  readonly short: string;
  /** Main gate (or best estimate): start of the day and park-to-park transfers. */
  readonly entrance: GeoPoint;
  /** Colour slot of the park's "line" (0, 1, 2…). */
  readonly color: number;
}

export interface GeoPoint {
  readonly lat: number;
  readonly lon: number;
}

export interface Position extends GeoPoint {
  readonly park: ParkId;
}

interface PlaceBase extends Position {
  readonly id: string;
  readonly name: string;
  readonly land: string;
}

export interface Attraction extends PlaceBase {
  readonly kind: 'ride';
  /** Ride duration, boarding to exit, in minutes. */
  readonly durationMin: number;
  /** Minimum height in cm, 0 when none. */
  readonly minHeightCm: number;
  readonly singleRider: boolean;
  readonly premierAccess: boolean;
  /** 1 = calme, 2 = modérée, 3 = sensations. */
  readonly intensity: 1 | 2 | 3;
}

export type CrowdLevel = 'low' | 'mid' | 'high';

export interface Show extends PlaceBase {
  readonly kind: 'show';
  readonly durationMin: number;
  /** Advised arrival margin before start, per crowd level (minutes). */
  readonly arriveBeforeMin: Readonly<Record<CrowdLevel, number>>;
}

export type Place = Attraction | Show;

/** `rest`: a bench or a shelter to sit down; `shop`: a gift or souvenir shop. */
export type PoiKind = 'toilets' | 'food' | 'water' | 'picnic' | 'rest' | 'shop';

/** How a place feeds the group: grab-and-go counter or kiosk, or seated table service. */
export type FoodService = 'quick' | 'table';

/** Service point (restroom, food, drinking water, picnic area) from OpenStreetMap or the official feed. */
export interface Poi extends GeoPoint {
  readonly id: string;
  readonly kind: PoiKind;
  readonly name: string;
  readonly park: ParkId;
  readonly source: 'osm' | 'official' | 'resort';
  /** Food places only. */
  readonly service: FoodService | null;
  /** Official page or menu (https only), when known. */
  readonly url: string | null;
  /** Outside the park gates: leaving and coming back means a new security check. */
  readonly outside: boolean;
}

export type MealSlot = 'lunch' | 'dinner';

/** `free`: a break wherever the group is (the v0.1 behaviour). */
export type MealMode = 'free' | 'picnic' | 'quick' | 'table';

export interface MealPref {
  readonly enabled: boolean;
  /** Preferred start, minutes after midnight. */
  readonly atMin: number;
  readonly durationMin: number;
  readonly mode: MealMode;
}

/** Where to eat for one meal of the day; null place: the most convenient on the route. */
export interface MealPick {
  readonly placeId: string | null;
  /** Table reservation time, when booked. */
  readonly reservationAt: number | null;
}

export type RideStatus = 'OPERATING' | 'DOWN' | 'CLOSED' | 'REFURBISHMENT';

export type PaState = 'AVAILABLE' | 'TEMP_FULL' | 'FINISHED';

export interface PremierAccessOffer {
  readonly state: PaState;
  /** Price per person in euro cents, when known. */
  readonly priceCents: number | null;
  readonly returnStart: number | null;
  readonly returnEnd: number | null;
}

export interface LiveAttraction {
  readonly status: RideStatus;
  readonly standby: number | null;
  readonly singleRider: number | null;
  readonly pa: PremierAccessOffer | null;
}

export interface TimeWindow {
  readonly open: number;
  readonly close: number;
}

export interface ParkHours extends TimeWindow {
  /** Extra Magic Hours ("Heures de Magie en Plus") for eligible guests, when announced. */
  readonly emh: TimeWindow | null;
}

export interface LiveSnapshot {
  /** `manual`: no live feed for this park; waits estimated, show times entered by the visitor. */
  readonly source: 'live' | 'demo' | 'manual';
  readonly parks: readonly ParkInfo[];
  readonly fetchedAt: number;
  readonly attractions: Readonly<Record<string, LiveAttraction>>;
  /** Show id -> start instants of today's sessions, sorted. */
  readonly showtimes: Readonly<Record<string, readonly number[]>>;
  readonly hours: Readonly<Record<ParkId, ParkHours>>;
}

export type Pace = 'slow' | 'normal' | 'fast';

export interface GroupProfile {
  readonly size: number;
  /** The children of the group (height, optional first name); empty when adults only. */
  readonly children: readonly Child[];
  /** Height of the smallest child in cm (kept equal to the smallest of `children`); null when adults only. */
  readonly smallestHeightCm: number | null;
  readonly singleRiderOk: boolean;
  /** Premier Access budget per person for the day, in euros. */
  readonly paBudgetEur: number;
  readonly pace: Pace;
  readonly stroller: boolean;
  readonly lunch: MealPref;
  readonly dinner: MealPref;
  readonly startPark: ParkId;
  /** Eligible to Extra Magic Hours (Disney hotel guests, some annual passes). */
  readonly emhAccess: boolean;
  /**
   * A member holds the Disneyland Paris "Carte Facilité" (long-term illness, ALD): return time
   * equal to the current wait, one registration at a time, holder + up to 4 companions.
   * Children ride with the holder; members beyond 5 ride on their own (Single Rider when
   * `singleRiderOk`) and regroup at the exit.
   */
  readonly easyAccess: boolean;
  /**
   * A member holds the Disneyland Paris « Carte de Priorité » (recognised disability): a dedicated
   * entrance, priority but not immediate (the exit, or the Premier Access queue on some rides),
   * holder + up to 4 companions; the holder must ride. Never with `easyAccess` (one card).
   */
  readonly priorityCard: boolean;
  /**
   * « Escapade des grands »: some (adults, taller children) can leave the group for a ride the
   * smallest cannot do, then rejoin it. Who goes is chosen each time.
   */
  readonly escape: boolean;
  /** Time the group leaves the park (minutes after midnight); null: until closing. */
  readonly leaveAtMin: number | null;
  /** Arrival before a show: the park's advice (good seats) or just in time (10 min). */
  readonly showArrival: 'advised' | 'just';
}

/** Holder plus companions allowed on a Carte Facilité. */
export const EASY_ACCESS_MAX_PARTY = 5;

/** The Carte Facilité registration currently held, as given by the Cast Member. */
export interface EasyAccessReservation {
  readonly rideId: string;
  readonly returnAt: number;
}

export type Priority = 'must' | 'nice';

export interface ShowPick {
  readonly showId: string;
  readonly start: number;
}

export interface PaBooking {
  readonly attractionId: string;
  readonly returnStart: number;
  readonly returnEnd: number;
  readonly priceCents: number;
  /** Ride done with this slot (it then counts among the day's rides). */
  readonly used?: boolean;
}

/** Local correction learned from the user's own "actual wait" reports. */
export interface WaitCorrection {
  readonly ratio: number;
  readonly samples: number;
}

/** `easy`: Premier Access entrance at the return time given with the Carte Facilité. */
export type QueueKind = 'standby' | 'single' | 'premier' | 'easy' | 'priority';

/** `easy-book`: go to the ride and register the Carte Facilité holder (return time). */
export type StepKind = 'ride' | 'show' | 'meal' | 'pa' | 'easy-book';

/** What the members outside the Carte Facilité party do on a ride step. */
export interface OthersPlan {
  readonly count: number;
  /** False when no queue lets them exit close to the card party: they wait at the exit. */
  readonly rides: boolean;
  readonly queue: QueueKind;
  readonly waitMin: number;
}

export interface PlanStep {
  readonly kind: StepKind;
  /** Place id; empty string for a meal break taken where the group stands. */
  readonly targetId: string;
  readonly name: string;
  readonly position: Position;
  readonly departAt: number;
  readonly walkMin: number;
  readonly arriveAt: number;
  readonly waitMin: number;
  readonly queue: QueueKind | null;
  readonly startAt: number;
  readonly endAt: number;
  /** For time-bound steps (show, Premier Access, meal): latest departure that still makes it. */
  readonly latestDepartAt: number | null;
  /** Ride occurrence today (2 for the second ride of the same attraction), 0 for other steps. */
  readonly rep: number;
  /** Forecast Carte Facilité return time (registration steps), else null. */
  readonly returnAt: number | null;
  /** Members outside the Carte Facilité party, on ride steps of a split group; else null. */
  readonly others: OthersPlan | null;
  /** Meal steps: which meal, how, and whether the table is booked. */
  readonly meal: {
    readonly slot: MealSlot;
    readonly mode: MealMode;
    /** Table reservation time, when booked. */
    readonly reservationAt: number | null;
    readonly reentryMin: number;
    readonly url: string | null;
  } | null;
}

/** `repeat`: planned at least once, but not as many times as wished. */
export type UnplannedReason = 'closed' | 'height' | 'time' | 'done' | 'repeat' | 'session';

/** A fixed step the plan cannot honour: over, too late, or clashing with another fixed step. */
export interface DroppedAnchor {
  readonly id: string;
  readonly name: string;
  /**
   * `passed`: started already; `too-late`: cannot be reached before it starts whatever the plan;
   * `late`: not with the plan as it stands (may come back); `overlap`: clashes with another fixed step.
   */
  readonly reason: 'passed' | 'too-late' | 'late' | 'overlap';
  /** Overlap: the fixed step kept instead. */
  readonly with: { readonly id: string; readonly name: string; readonly start: number } | null;
}

export interface Plan {
  readonly computedAt: number;
  readonly steps: readonly PlanStep[];
  readonly unplanned: ReadonlyArray<{ readonly id: string; readonly reason: UnplannedReason }>;
  readonly droppedAnchors: readonly DroppedAnchor[];
  readonly totals: { readonly waitMin: number; readonly walkMin: number; readonly mustPlanned: number; readonly mustTotal: number };
}
