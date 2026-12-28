import { seedCatalog } from '../data/catalog';
import { childrenOf, escapeCandidates, escapeLimit, escapeWho, smallestOf } from '../domain/children';
import { feedLayer, feedRideEntities, osmLayer } from '../data/factsLayers';
import { isCovered, refLayer } from '../data/rideRef';
import { enrichCatalog, factsOf, type FactsPart, type RideType } from '../domain/rideFacts';
import { proposalWishes, proposeStyle, type VisitStyle } from '../domain/visitStyles';
import { type WaitModel, curvesFor, parseWaitModel } from '../domain/waitModel';
import { WAIT_MODEL_PREFIX, WAIT_MODEL_REFRESH_MS, fetchWaitModel } from '../data/attente';
import { MAX_GROUPS, MEET_MAX_DURATION, MEET_MIN_DURATION, PLACE_LABEL_MAX, cleanGroupName, cleanLabel, type GroupStatus, type Meeting, type MeetingProposal, type SharedPlace } from '../data/groups';
import { FEED_FACTS_KEY, VISITOR_FACTS_KEY, loadFeedFacts, loadVisitorFacts, saveFeedFacts, saveVisitorFacts, type VisitorFacts } from './rideFactsStore';
import { OSM_CACHE_PREFIX, OSM_MAX_AGE_MS, OSM_SITE_MAX_AGE_MS, RESORT_BBOX, bboxAround, fetchOsm, fetchSiteOsm, parseCompactOsm } from '../data/osm';
import { buildPois } from '../data/pois';
import { SHARE_MAX_WISHES, type SharedList } from '../data/share';
import { type ExploitInput, exploits } from '../domain/exploits';
import { SCORES_KEY } from '../games/scores';
import { safeId } from '../data/validate';
import { PEAK_WAIT, curatedParks, demoCatalog, demoSnapshot } from '../data/demo';
import { DESTINATIONS, FEED_HEIGHTS, type DestinationDef, type DestinationId, destination } from '../data/destinations';
import { FREE_VISIT_MIN, cachedCatalog, customPlaces, defParks, manualCatalog, manualSnapshot, withFreeVisits } from '../data/manual';
import { type EntityFacts, type FetchFn, LiveDataError, type LiveBundle, type Opening, StructureCache, fetchEntityFacts, loadLive, nameFromSights, placeFromSights } from '../data/themeparks';
import { arrivalAdvice, dateRef, forecastSnapshot } from '../data/forecast';
import { DETOUR_FACTOR, type NetworkFn, haversineM, walkMinutes } from '../domain/geo';
import { type Route, WalkGraph } from '../domain/walkGraph';
import { EXIT_MARGIN_MIN, HELD_SHOW_GRACE_MIN, MAX_REPEATS, type PlanInput, computePlan, entrancesOf, heightAllowed, priorityWait, wantedRides } from '../domain/planner';
import { type PaAdvice, advisePremierAccess, remainingBudgetCents } from '../domain/premierAccess';
import { MINUTE, formatHM, parkDateKey, parkMinutesOfDay, parkWallTime } from '../domain/time';
import type { Attraction, GeoPoint, GroupProfile, LiveSnapshot, MealSlot, ParkHours, ParkId, ParkInfo, Place, Plan, PlanStep, Poi, Position, Priority } from '../domain/types';
import { typicalWait, updateCorrection } from '../domain/waits';
import { type Weather, WEATHER_MAX_AGE_MS, WEATHER_REFRESH_MS, fetchWeather, weatherNews } from '../data/weather';
import type { PlannerClient } from './planner';
import type { CompactSight } from '../domain/walkGraph';
import {
  type CustomPlace,
  type DayProgress,
  ESCAPE_MAX_RIDES,
  LOG_MAX,
  MAX_FREE_VISITS,
  type Escape,
  type LogEntry,
  PAUSE_KINDS,
  type PauseKind,
  type PersistedState,
  MAX_SESSIONS,
  MAX_VISITS,
  cleanNote,
  type PlannedVisit,
  type Settings,
  STORAGE_KEY,
  GESTURE_KEY,
  LIST_FOLDS_KEY,
  type StorageLike,
  emptyDay,
  loadState,
  saveState,
  MAX_GROUP_SIZE,
} from './storage';

/** What the visitor kept from a pasted programme (minutes after midnight). */
export interface ProgrammeSelection {
  readonly hours: { readonly open: number; readonly close: number } | null;
  readonly shows: ReadonlyArray<{ readonly id: string; readonly times: readonly number[] }>;
  readonly newShows: ReadonlyArray<{ readonly name: string; readonly times: readonly number[] }>;
  readonly waits: ReadonlyArray<{ readonly id: string; readonly min: number }>;
  readonly closed: readonly string[];
}

export interface Alert {
  readonly id: string;
  readonly level: 'info' | 'warn';
  readonly text: string;
  readonly at: number;
  /** Time to leave (show, Premier Access, table, Carte Facilité): may vibrate and notify. */
  readonly remind: boolean;
  /** A choice offered with the alert (two chosen shows overlap: keep the other one). */
  readonly action: AlertAction | null;
}

export interface AlertAction {
  readonly label: string;
  readonly kind: 'keep-show';
  readonly showId: string;
  readonly start: number;
  readonly dropId: string;
}

export interface DataStatus {
  /** `manual`: estimated waits and visitor entries; `unavailable`: nothing to plan with yet. */
  readonly mode: 'live' | 'demo' | 'offline' | 'manual' | 'unavailable';
  readonly state: 'loading' | 'ok';
  readonly message: string | null;
  readonly fetchedAt: number | null;
}

/** The visited destination and its parks for the day. */
export interface ResortView {
  readonly def: DestinationDef;
  readonly parks: readonly ParkInfo[];
}

/** What the day's exploits are computed from (store and « Carnet du jour » agree). */
export function exploitInput(state: Pick<AppState, 'persisted' | 'snapshot' | 'resort'>): ExploitInput {
  const opens = Object.values(state.snapshot?.hours ?? {}).map((h) => h.open);
  return {
    log: state.persisted.day.log,
    must: state.persisted.wishes.filter(([, p]) => p === 'must').map(([id]) => id),
    openAt: opens.length > 0 ? Math.min(...opens) : null,
    parkCount: state.resort.parks.length,
  };
}

export interface AppState {
  readonly persisted: PersistedState;
  readonly resort: ResortView;
  readonly catalog: ReadonlyMap<string, Place>;
  readonly snapshot: LiveSnapshot | null;
  readonly now: number;
  readonly data: DataStatus;
  readonly plan: Plan | null;
  /** A newer plan is being computed (off-thread); the current one may be slightly stale. */
  readonly planPending: boolean;
  readonly advice: PaAdvice | null;
  readonly alerts: readonly Alert[];
  readonly forcedNextId: string | null;
  readonly gps: Position | null;
  /** Weather at the park (Open-Meteo), or null: not fetched, demo day, or too old. */
  readonly weather: Weather | null;
  readonly gpsAccuracyM: number | null;
  /** The phone is at the entrance of a park of the programmed visit, not yet started (park id). */
  readonly arrivalAt: string | null;
  /** OpenStreetMap footways and service points. */
  readonly osm: { readonly status: 'loading' | 'ok' | 'unavailable'; readonly fetchedAt: number | null };
  readonly graph: WalkGraph | null;
  readonly pois: readonly Poi[];
  /** Published opening days of the destination (live parks), from today on. */
  readonly openings: readonly Opening[];
  /** Day shown by the Plan screen: null for today as it goes, else a day to prepare. */
  readonly prepDate: string | null;
  /** Usual waits of the park's rides (historique des attentes), when the site serves them. */
  readonly waitModel: WaitModel | null;
  /** Day the list is prepared for (Ma liste): null for today, else a prepared day. */
  readonly listDay: string | null;
  /** Place or service point the map should open on (from « Un besoin ? »). */
  readonly mapFocus: string | null;
  /** List received through a link, waiting for the visitor's choice. */
  readonly pendingShare: SharedList | null;
  /** Meeting proposed by another group, waiting for an answer. */
  readonly pendingMeeting: MeetingProposal | null;
  /** A message from a group in another park: nothing changes until the visitor switches park. */
  readonly pendingPark: { readonly dest: DestinationId; readonly status: GroupStatus | null; readonly meeting: MeetingProposal | null } | null;
  /** Exploits just won, celebrated for a few seconds. */
  readonly celebration: { readonly key: string; readonly titles: readonly string[] } | null;
}

/** A day to come, as offered for preparation. */
export interface PrepDay {
  readonly dateKey: string;
  /** Hours read from the park's published calendar (else usual hours, to check). */
  readonly published: boolean;
}

/** The plan of a day to come, from its opening, with typical waits. */
export interface Forecast {
  readonly dateKey: string;
  readonly published: boolean;
  readonly snapshot: LiveSnapshot;
  readonly plan: Plan;
  /** When to be at the gates (null for a simulation from a place in the park). */
  readonly arriveBy: number | null;
  /** Park the day starts in. */
  readonly startPark: ParkId;
  /** Where and when the simulation starts, when not at the gates at opening. */
  readonly from: { readonly label: string; readonly at: number } | null;
  /** When the plan goes from one park to the other. */
  readonly switches: readonly ParkSwitch[];
}

/** A change of park in a plan: leave after `after`, walk between the gates, first step there. */
export interface ParkSwitch {
  readonly at: number;
  readonly from: ParkId;
  readonly to: ParkId;
  readonly after: string | null;
  readonly next: string;
}

/** Where a simulation starts: a park's gates, or a place, at a time of day (minutes). */
export interface SimStart {
  readonly key: string;
  readonly atMin: number;
}

/** Which park to start with: each option's forecast, the advised one first. */
export interface StartAdvice {
  readonly advised: ParkId;
  readonly options: ReadonlyArray<{ readonly park: ParkId; readonly mustPlanned: number; readonly mustTotal: number; readonly rides: number; readonly waitMin: number; readonly endAt: number | null }>;
}

/** Park changes along a plan's steps (meals taken where the group stands do not count). */
export function parkSwitches(steps: readonly PlanStep[]): ParkSwitch[] {
  const out: ParkSwitch[] = [];
  let prev: PlanStep | null = null;
  for (const s of steps) {
    if (s.targetId === '') continue;
    if (prev && prev.position.park !== s.position.park) out.push({ at: prev.endAt, from: prev.position.park, to: s.position.park, after: prev.name, next: s.name });
    prev = s;
  }
  return out;
}

/** A route to draw: along footways when the network is known, else a straight estimate. */
export interface DrawnRoute extends Route {
  readonly onNetwork: boolean;
}

export interface StoreDeps {
  readonly storage: StorageLike;
  readonly fetchFn: FetchFn | null;
  readonly realNow: () => number;
  /** Off-thread planner; plans are computed synchronously without one. */
  readonly planner?: PlannerClient | null;
}

const TICK_MS = 5_000;
const LIVE_REFRESH_MS = 5 * MINUTE;
/** Overpass is often saturated: try again soon, then every 5 minutes while the app is open. */
const OSM_RETRY_MS = [30_000, 2 * MINUTE, 5 * MINUTE] as const;
const OFFLINE_MAX_AGE_MS = 90 * MINUTE;
const STALE_AFTER_MS = 20 * MINUTE;
const CLOSED_REPORT_MS = 30 * MINUTE;
const DEMO_BREAKDOWN_MS = 45 * MINUTE;
/** The meeting set with another group, planned as a show of that id. */
export const MEET_ID = 'meet-rdv';

/** The catalogue plus the meeting, as a show at the meeting place. */
function withMeeting(catalog: ReadonlyMap<string, Place>, m: Meeting, park: ParkId): Map<string, Place> {
  const out = new Map(catalog);
  const at = m.place.id ? catalog.get(m.place.id) : undefined;
  out.set(MEET_ID, {
    kind: 'show',
    id: MEET_ID,
    name: m.with ? `Rendez-vous avec « ${m.with} » : ${m.place.label}` : `Rendez-vous : ${m.place.label}`,
    park: at?.park ?? park,
    land: at?.land ?? '',
    lat: m.place.lat,
    lon: m.place.lon,
    durationMin: m.minutes,
    arriveBeforeMin: { low: 5, mid: 5, high: 5 },
  });
  return out;
}

/** A place to say where we are or to meet: id when it has one, label, position. */
export interface PlaceChoice {
  readonly key: string;
  readonly label: string;
  readonly place: SharedPlace;
}

export interface MergeItem {
  readonly id: string;
  readonly name: string;
  readonly priority: Priority;
}

/** What two groups must settle together before finishing the visit as one. */
export interface MergePreview {
  readonly onlyTheirs: readonly MergeItem[];
  readonly onlyMine: readonly MergeItem[];
  /** Wanted by both, with the higher priority kept. */
  readonly both: readonly MergeItem[];
  /** Too tall for the smallest of the whole group: out of the common plan. */
  readonly tooTall: readonly MergeItem[];
  /** Kept, but not fitting before closing together. */
  readonly wontFit: readonly MergeItem[];
}

/** Below this, free time is not worth offering. */
export const FREE_TIME_MIN = 20;

export interface FreeOption {
  readonly ride: Attraction;
  readonly walkMin: number;
  readonly waitMin: number;
  /** Walk there, wait, ride, and walk on to the next fixed step if any. */
  readonly totalMin: number;
  readonly type: RideType | null;
  /** Already ridden today. */
  readonly again: boolean;
}

export interface FreeTime {
  readonly minutes: number;
  /** What bounds the free time: closing, or a step at a set time (show, table). */
  readonly until: { readonly kind: 'close' | 'step'; readonly name: string | null; readonly at: number };
  readonly options: readonly FreeOption[];
}
const MAX_ALERTS = 6;
const GPS_MAX_DISTANCE_M = 1_500;
/** A show left to the plan is no longer moved this close to the time to leave for it (minutes). */
const FLEX_COMMIT_MIN = 60;

/** An imposed session prepared ahead and the day's real one: the same if this close (minutes). */
const SESSION_MATCH_MIN = 15;

/** The phone this close to a park's gates is « at the entrance » of a programmed visit. */
const ARRIVAL_RADIUS_M = 300;

/** A failed reading of the rides' own documents is tried again after this long. */
const ENTITY_FACTS_RETRY_MS = 6 * 3_600_000;

/** A wait this many times the usual one, and this many minutes above it, is unusual. */
const UNUSUAL_WAIT_RATIO = 1.6;
const UNUSUAL_WAIT_MIN = 25;

/** Disneyland Paris' typical busiest waits (curated): first queues before waits are posted. */
const DLP_PEAKS: ReadonlyMap<string, number> = new Map(Object.entries(PEAK_WAIT));

export class AppStore {
  private state: AppState;
  private readonly listeners = new Set<() => void>();
  private timer: ReturnType<typeof setInterval> | null = null;
  private osmRetryAt: number | null = null;
  private osmFailures = 0;
  private osmLoading = false;
  private nextLiveAttempt = 0;
  private liveFailures = 0;
  /** Live load in flight, per destination (a switch starts its own load). */
  private inflight: { readonly dest: string; readonly promise: Promise<void> } | null = null;
  private lastPlanAt = 0;
  private lastDemoKey = '';
  private lastManualKey = '';
  /** Destination whose OpenStreetMap data is loaded. */
  private osmDest = '';
  private readonly firedAlerts = new Set<string>();
  private weatherLoading = false;
  /** Last attempt to read the rides' own documents, per park. */
  private readonly entityFactsTried = new Map<string, number>();
  private nextWeatherAt = 0;
  /** Daily feed answers (attraction lists, schedules): downloaded once per park day. */
  private readonly structure = new StructureCache(() => parkDateKey(this.deps.realNow()));
  private officialRestaurants: ReadonlyArray<{ park: ParkId; id: string; name: string; lat: number; lon: number }> = [];
  private osmData: ReturnType<typeof parseCompactOsm> = null;
  /** The visitor's notes on rides (type, heights, age), per destination. */
  private visitorFacts: VisitorFacts = {};
  /** Heights read from the feed's ride documents, for `entityFactsDest`. */
  private entityFacts: ReadonlyMap<string, EntityFacts> | null = null;
  private entityFactsDest = '';
  private entityFactsLoading = '';
  /** Sequence number of the latest plan request: older answers are ignored. */
  private planSeq = 0;

  constructor(private readonly deps: StoreDeps) {
    const real = deps.realNow();
    const persisted = loadState(deps.storage, real);
    const def = destination(persisted.settings.destination);
    this.state = {
      persisted,
      resort: { def, parks: AppStore.knownParks(def, persisted) },
      catalog: AppStore.initialCatalog(def, persisted),
      snapshot: null,
      now: real,
      data: { mode: persisted.settings.source === 'demo' && def.features.demo ? 'demo' : def.live ? 'live' : 'manual', state: 'loading', message: null, fetchedAt: null },
      plan: null,
      planPending: false,
      advice: null,
      alerts: [],
      forcedNextId: null,
      gps: null,
      arrivalAt: null,
      gpsAccuracyM: null,
      osm: { status: 'loading', fetchedAt: null },
      graph: null,
      pois: [],
      openings: [],
      prepDate: null,
      listDay: null,
      waitModel: null,
      mapFocus: null,
      pendingShare: null,
      pendingMeeting: null,
      pendingPark: null,
      weather: null,
      celebration: null,
    };
    this.visitorFacts = loadVisitorFacts(deps.storage);
    this.state = { ...this.state, now: this.clockNow(), catalog: this.withFacts(this.state.catalog, def.id) };
  }

  /** Parks known before any data arrives: curated, manual, or from the last download. */
  private static knownParks(def: DestinationDef, persisted: PersistedState): ParkInfo[] {
    if (def.parks.length > 0) return def.id === 'dlp' ? curatedParks() : defParks(def);
    const cache = persisted.catalogCache;
    return cache && cache.dest === def.id ? [...cache.parks] : [];
  }

  private static initialCatalog(def: DestinationDef, persisted: PersistedState): Map<string, Place> {
    if (def.id === 'dlp') return seedCatalog();
    if (!def.live) return manualCatalog(def, [], persisted.custom);
    const cache = persisted.catalogCache;
    return cache && cache.dest === def.id ? cachedCatalog(cache, persisted.custom) : new Map();
  }

  private get def(): DestinationDef {
    return this.state.resort.def;
  }

  // ---- subscription -------------------------------------------------------

  getState = (): AppState => this.state;

  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  private set(patch: Partial<AppState>): void {
    // Every catalogue that enters the state carries the ride facts known for its destination.
    if (patch.catalog) {
      const def = (patch.resort ?? this.state.resort).def;
      const visits = (patch.persisted ?? this.state.persisted).freeVisits;
      const catalog = def.live ? patch.catalog : withFreeVisits(patch.catalog, visits, def.id);
      patch = { ...patch, catalog: this.withFacts(catalog, def.id) };
    }
    this.state = { ...this.state, ...patch };
    for (const fn of this.listeners) fn();
  }

  private persist(patch: Partial<PersistedState>): void {
    const persisted = { ...this.state.persisted, ...patch };
    saveState(this.deps.storage, persisted);
    this.set({ persisted });
  }

  private patchDay(patch: Partial<DayProgress>): void {
    this.persist({ day: { ...this.state.persisted.day, ...patch } });
  }

  // ---- lifecycle ----------------------------------------------------------

  start(): void {
    if (this.timer) return;
    void this.refresh();
    if (this.osmArea()) void this.loadOsm();
    void this.loadWaitModel();
    this.timer = setInterval(() => this.tick(), TICK_MS);
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  /** Simulated time when demo data is in use, real time otherwise. */
  private clockNow(): number {
    const real = this.deps.realNow();
    const clock = this.state.persisted.settings.demoClock;
    if (this.state.data.mode === 'demo' && clock && this.def.features.demo) return clock.base + (real - clock.realBase) * clock.speed;
    return real;
  }

  tick(): void {
    const now = this.clockNow();
    const { day } = this.state.persisted;
    if (parkDateKey(now) !== day.dateKey) {
      this.firedAlerts.clear();
      this.persist({ day: emptyDay(now) });
    }
    this.set({ now });
    void this.refreshWeather();
    if (this.osmRetryAt !== null && this.deps.realNow() >= this.osmRetryAt && !this.osmLoading) {
      this.osmRetryAt = null;
      void this.loadOsm();
    }
    if (this.state.data.mode === 'demo') {
      // Demo data moves in 5-minute steps: regenerate only then (or when a breakdown is simulated).
      const key = `${Math.floor(now / (5 * MINUTE))}|${JSON.stringify(this.state.persisted.day.forcedDown)}`;
      if (key !== this.lastDemoKey) {
        this.lastDemoKey = key;
        this.useSnapshot(demoSnapshot(now, this.state.catalog, { forcedDown: this.state.persisted.day.forcedDown }));
      } else if (now - this.lastPlanAt >= MINUTE) {
        this.recompute();
      }
    } else if (this.state.data.mode === 'manual' && !this.def.live) {
      this.manualTick();
    } else if (this.deps.realNow() >= this.nextLiveAttempt) {
      void this.refresh();
    } else if (this.state.data.mode === 'manual') {
      this.manualTick();
    } else if (now - this.lastPlanAt >= MINUTE) {
      this.recompute();
    }
  }

  /**
   * Park weather every 15 minutes while the park is open (and the hour before): never on a
   * demo day (the real sky would not match it), never before the group is described.
   */
  private async refreshWeather(): Promise<void> {
    const real = this.deps.realNow();
    const w = this.state.weather;
    if (w && real - w.fetchedAt > WEATHER_MAX_AGE_MS) this.set({ weather: null });
    const fetchFn = this.deps.fetchFn;
    const at = this.def.center ?? this.state.resort.parks[0]?.entrance ?? null;
    if (!fetchFn || !at || this.weatherLoading || real < this.nextWeatherAt) return;
    if (this.state.persisted.profile === null || this.state.data.mode === 'demo' || this.state.data.mode === 'unavailable') return;
    const hours = Object.values(this.state.snapshot?.hours ?? {});
    if (hours.length > 0 && !hours.some((h) => real >= h.open - 60 * MINUTE && real < h.close)) return;
    this.weatherLoading = true;
    this.nextWeatherAt = real + WEATHER_REFRESH_MS;
    const dest = this.def.id;
    try {
      const next = await fetchWeather(fetchFn, at, real);
      if (next && dest === this.def.id) {
        this.set({ weather: next });
        this.weatherAlert(next);
      }
    } finally {
      this.weatherLoading = false;
    }
  }

  /** Rain coming soon: said once, with where to stay dry. */
  private weatherAlert(w: Weather): void {
    const now = this.state.now;
    if (w.rainStartsAt === null || w.rainStartsAt - now > 60 * MINUTE) return;
    const covered = this.coveredNearby(1)[0];
    const tip = covered ? ` À l’abri près d’ici : ${covered.ride.name} (${covered.waitMin} min d’attente).` : '';
    this.pushAlert(`rain:${Math.floor(w.rainStartsAt / (30 * MINUTE))}`, 'info', `${weatherNews(w, now, formatHM) ?? ''}${tip}`);
  }

  /** Covered rides (dark rides, films) open now, nearest first: where to wait out a shower. */
  coveredNearby(count = 3): Array<{ readonly ride: Attraction; readonly walkMin: number; readonly waitMin: number }> {
    const { catalog, snapshot, persisted } = this.state;
    const profile = persisted.profile;
    const out: Array<{ ride: Attraction; walkMin: number; waitMin: number }> = [];
    for (const place of catalog.values()) {
      if (place.kind !== 'ride' || (profile && !heightAllowed(place, profile))) continue;
      if (!isCovered(place, factsOf(place)?.type)) continue;
      const live = snapshot?.attractions[place.id];
      if (!live || live.status !== 'OPERATING' || live.standby === null) continue;
      out.push({ ride: place, walkMin: Math.round(this.walkMinutesTo(place)), waitMin: live.standby });
    }
    return out.sort((a, b) => a.walkMin + a.waitMin - (b.walkMin + b.waitMin)).slice(0, count);
  }

  /** Manual data moves with the visitor's entries and the clock (5-minute steps). */
  private manualTick(force = false): void {
    const { day } = this.state.persisted;
    const now = this.state.now;
    const key = `${Math.floor(now / (5 * MINUTE))}|${JSON.stringify([day.manualShowtimes, day.manualWaits, day.manualHours, this.state.catalog.size])}`;
    if (force || key !== this.lastManualKey) {
      this.lastManualKey = key;
      this.useSnapshot(manualSnapshot(now, this.state.catalog, this.state.resort.parks, this.def.id, day));
    } else if (now - this.lastPlanAt >= MINUTE) {
      this.recompute();
    }
  }

  // ---- data ---------------------------------------------------------------

  refresh(): Promise<void> {
    const dest = this.def.id;
    if (this.inflight?.dest === dest) return this.inflight.promise;
    const promise = this.load().finally(() => {
      if (this.inflight?.promise === promise) this.inflight = null;
    });
    this.inflight = { dest, promise };
    return promise;
  }

  private async load(): Promise<void> {
    const { settings } = this.state.persisted;
    const def = this.def;
    if (!def.live) {
      this.enterManual(`Mode estimé : ${def.name} ne publie pas ses temps d’attente. Attentes estimées selon l’heure d’après une journée type, à corriger sur place depuis « Maintenant » ; saisissez les séances des spectacles dans Ma liste.`);
      return;
    }
    if (def.features.demo && (settings.source === 'demo' || !this.deps.fetchFn)) {
      this.enterDemo(settings.source === 'demo' ? null : 'Temps d’attente en direct inaccessibles ici : journée de démonstration simulée.');
      return;
    }
    if (!this.deps.fetchFn) {
      this.liveUnavailable('connexion indisponible');
      return;
    }
    const real = this.deps.realNow();
    try {
      const bundle = await loadLive(this.deps.fetchFn, def, def.id === 'dlp' ? seedCatalog() : new Map(), real, this.structure);
      if (def.id !== this.def.id) return; // destination changed meanwhile
      this.liveFailures = 0;
      this.nextLiveAttempt = real + LIVE_REFRESH_MS;
      const wasFallback = this.state.data.mode === 'demo' || this.state.data.mode === 'manual';
      this.officialRestaurants = bundle.restaurants;
      const sights = this.osmDest === def.id ? (this.osmData?.sights ?? []) : [];
      const catalog = withSights(def, bundle.catalog, sights, bundle.snapshot.parks) ?? new Map(bundle.catalog);
      const park = bundle.snapshot.parks[0];
      if (park) for (const p of customPlaces(this.state.persisted.custom, def.id, park)) catalog.set(p.id, p);
      this.set({ catalog, resort: { def, parks: bundle.snapshot.parks }, data: { mode: 'live', state: 'ok', message: liveNotice(def, bundle), fetchedAt: real }, now: real, openings: bundle.openings });
      this.rebuildPois();
      this.persist({
        lastLive: bundle.snapshot,
        // Curated parks need no cache; others keep their list for offline days.
        catalogCache: def.id === 'dlp' ? this.state.persisted.catalogCache : { dest: def.id, fetchedAt: real, places: [...bundle.catalog.values()], parks: bundle.snapshot.parks },
      });
      if (wasFallback) this.pushAlert('live-back', 'info', 'Données en direct rétablies.');
      this.useSnapshot(bundle.snapshot);
      if (this.osmDest !== def.id) void this.loadOsm();
      void this.loadEntityFacts();
    } catch (e) {
      if (def.id !== this.def.id) return;
      this.liveFailures++;
      this.nextLiveAttempt = real + Math.min(15, 2 ** (this.liveFailures - 1)) * MINUTE;
      this.liveUnavailable(e instanceof LiveDataError ? e.message : 'Erreur inattendue');
    }
  }

  /** Live feed down: today's last data, else the demo day (Disneyland Paris), else estimates. */
  private liveUnavailable(reason: string): void {
    const real = this.deps.realNow();
    const why = reason.toLowerCase();
    const last = this.state.persisted.lastLive;
    if (last && real - last.fetchedAt <= OFFLINE_MAX_AGE_MS) {
      this.set({ resort: { def: this.def, parks: last.parks }, data: { mode: 'offline', state: 'ok', message: `Temps d’attente en direct inaccessibles (${why}) : dernières données de ${formatHM(last.fetchedAt)}.`, fetchedAt: last.fetchedAt }, now: real });
      this.useSnapshot(last);
    } else if (this.def.features.demo) {
      this.enterDemo(`Temps d’attente en direct inaccessibles (${why}) : journée de démonstration simulée.`);
    } else if (this.state.catalog.size > 0 && this.state.resort.parks.length > 0) {
      this.enterManual(`Mode estimé : temps d’attente en direct inaccessibles (${why}). Attentes estimées selon l’heure d’après une journée type, à corriger sur place depuis « Maintenant ».`);
    } else {
      this.set({ data: { mode: 'unavailable', state: 'ok', message: `Données de ${this.def.name} inaccessibles (${why}). Réessai automatique ; une première connexion est nécessaire pour ce parc.`, fetchedAt: null }, now: real });
    }
  }

  /** Estimated waits and the visitor's entries (parks without live feed, or feed down). */
  private enterManual(message: string): void {
    const real = this.deps.realNow();
    const def = this.def;
    if (!def.live) {
      const sights = this.osmDest === def.id && this.osmData ? this.osmData.sights : [];
      this.set({ catalog: manualCatalog(def, sights, this.state.persisted.custom), resort: { def, parks: defParks(def) } });
    }
    this.set({ data: { mode: 'manual', state: 'ok', message, fetchedAt: null }, now: real });
    if (parkDateKey(real) !== this.state.persisted.day.dateKey) this.persist({ day: emptyDay(real) });
    this.manualTick(true);
  }

  private enterDemo(message: string | null): void {
    const real = this.deps.realNow();
    let settings = this.state.persisted.settings;
    if (!settings.demoClock) {
      // Start the simulated day at the real time when parks are open, else at 10:00.
      const m = parkMinutesOfDay(real);
      const base = m >= 9 * 60 + 30 && m < 20 * 60 ? real : parkWallTime(real, 10 * 60);
      settings = { ...settings, demoClock: { base, realBase: real, speed: 1 } };
      this.persist({ settings });
    }
    this.set({ catalog: demoCatalog(), resort: { def: this.def, parks: curatedParks() }, data: { mode: 'demo', state: 'ok', message, fetchedAt: null } });
    const now = this.clockNow();
    if (parkDateKey(now) !== this.state.persisted.day.dateKey) this.persist({ day: emptyDay(now) });
    this.set({ now });
    this.useSnapshot(demoSnapshot(now, this.state.catalog, { forcedDown: this.state.persisted.day.forcedDown }));
  }

  private useSnapshot(next: LiveSnapshot): void {
    const prev = this.state.snapshot;
    this.set({ snapshot: next, data: { ...this.state.data, fetchedAt: next.source === 'demo' ? next.fetchedAt : this.state.data.fetchedAt } });
    this.recordSeenShows(next);
    // A prepared day: its imposed sessions join the day (estimated mode: the data is built again).
    if (this.applyPlannedDay(next)) return;
    this.statusAlerts(prev, next);
    this.recompute();
  }

  /** Snapshot with the user's own "closed" reports applied. */
  effectiveSnapshot(): LiveSnapshot | null {
    const snap = this.state.snapshot;
    if (!snap) return null;
    const reports = this.state.persisted.day.closedReports;
    const now = this.state.now;
    const active = Object.entries(reports).filter(([, until]) => until > now);
    if (active.length === 0) return snap;
    const attractions = { ...snap.attractions };
    for (const [id] of active) {
      const a = attractions[id];
      if (a) attractions[id] = { ...a, status: 'DOWN', standby: null, singleRider: null };
    }
    return { ...snap, attractions };
  }

  /** The snapshot the plan works with: the group's leaving time ends the day when it comes first. */
  private planSnapshot(): LiveSnapshot | null {
    const snap = this.effectiveSnapshot();
    const leave = this.leaveAt();
    if (!snap || leave === null) return snap;
    const hours: Record<string, ParkHours> = {};
    for (const [id, h] of Object.entries(snap.hours)) hours[id] = leave > h.open && leave < h.close ? { ...h, close: leave } : h;
    return { ...snap, hours };
  }

  /** Today's leaving time chosen by the group, or null (until closing). */
  leaveAt(): number | null {
    const m = this.state.persisted.profile?.leaveAtMin ?? null;
    return m === null ? null : parkWallTime(this.state.now, m);
  }

  // ---- map data (OpenStreetMap) --------------------------------------------

  /** Area to download: Disneyland Paris' plaza, else around the known parks or the park centre. */
  private osmArea(): readonly [number, number, number, number] | null {
    const def = this.def;
    if (def.id === 'dlp') return RESORT_BBOX;
    const parks = this.state.resort.parks;
    const center = parks.length > 0 ? { lat: parks.reduce((a, p) => a + p.entrance.lat, 0) / parks.length, lon: parks.reduce((a, p) => a + p.entrance.lon, 0) / parks.length } : def.center;
    return center ? bboxAround(center, def.radiusM) : null;
  }

  /**
   * Loads footways and service points: device cache, then the copy served by the site (refreshed
   * monthly), then Overpass as a last resort. An older device copy still beats a download.
   */
  async loadOsm(): Promise<void> {
    const now = this.deps.realNow();
    const def = this.def;
    const area = this.osmArea();
    const key = `${OSM_CACHE_PREFIX}${def.id}`;
    this.osmDest = def.id;
    this.osmLoading = true;
    let cached = null;
    try {
      const raw = this.deps.storage.getItem(key);
      if (raw && raw.length < 6_000_000) cached = parseCompactOsm(JSON.parse(raw), now, OSM_SITE_MAX_AGE_MS);
    } catch {
      cached = null;
    }
    let data = cached && now - cached.fetchedAt <= OSM_MAX_AGE_MS ? cached : null;
    let failed = false;
    if (!data && this.deps.fetchFn) {
      const site = __PWA__ ? await fetchSiteOsm(this.deps.fetchFn, def.id, now) : null;
      data = site && (!cached || site.fetchedAt > cached.fetchedAt) ? site : cached;
      if (!data && area) {
        try {
          // Sights: the catalogue of parks without live feed, and positions for feeds without any.
          data = await fetchOsm(this.deps.fetchFn, now, area, !def.live || def.parks.length === 0);
        } catch {
          data = null;
          failed = true;
        }
      }
      if (data && data !== cached) {
        try {
          this.deps.storage.setItem(key, JSON.stringify(data));
        } catch {
          // Storage full or blocked: keep the data for this session only.
        }
      }
    }
    if (!data) data = cached;
    this.osmLoading = false;
    if (def.id !== this.def.id) return; // destination changed meanwhile
    if (failed) {
      this.osmRetryAt = this.deps.realNow() + OSM_RETRY_MS[Math.min(this.osmFailures, OSM_RETRY_MS.length - 1)]!;
      this.osmFailures++;
    } else {
      this.osmRetryAt = null;
      this.osmFailures = 0;
    }
    this.osmData = data;
    this.deps.planner?.setNetwork(data);
    if (!data) {
      this.set({ osm: { status: 'unavailable', fetchedAt: null }, graph: null });
      this.rebuildPois();
      return;
    }
    const graph = data.lat.length >= 20 ? new WalkGraph(data) : null;
    this.set({ osm: { status: graph ? 'ok' : 'unavailable', fetchedAt: data.fetchedAt }, graph });
    // Parks without live feed take their attractions from the map data.
    if (!def.live) {
      this.set({ catalog: manualCatalog(def, data.sights, this.state.persisted.custom) });
      this.rebuildPois();
      this.manualTick(true);
      return;
    }
    const placed = withSights(def, this.state.catalog, data.sights, this.state.resort.parks);
    // Re-enriched even when nothing moved: the map may bring ride types.
    this.set({ catalog: placed ?? this.state.catalog });
    this.rebuildPois();
    this.recompute();
  }

  // ---- ride facts -------------------------------------------------------------

  private withFacts(catalog: ReadonlyMap<string, Place>, dest: DestinationId): Map<string, Place> {
    return enrichCatalog(catalog, {
      visitor: new Map(Object.entries(this.visitorFacts[dest] ?? {})),
      ref: refLayer(dest, catalog),
      osm: this.osmDest === dest ? osmLayer(catalog, this.osmData?.facts) : new Map(),
      feed: this.entityFacts && this.entityFactsDest === dest ? feedLayer(catalog, this.entityFacts) : new Map(),
    });
  }

  /** Heights published in each ride's own document: from the phone's copy, else one request per ride. */
  private async loadEntityFacts(): Promise<void> {
    const def = this.def;
    if (!FEED_HEIGHTS.has(def.id) || this.entityFactsDest === def.id || this.entityFactsLoading === def.id) return;
    const real = this.deps.realNow();
    // A failed attempt (feed without these documents, bad connection) is not retried at every
    // refresh: at most once every few hours (found by the banc d'essai: ~200 requests a day).
    const tried = this.entityFactsTried.get(def.id);
    if (tried !== undefined && real - tried < ENTITY_FACTS_RETRY_MS) return;
    const cached = loadFeedFacts(this.deps.storage, def.id, real);
    if (cached) {
      this.useEntityFacts(def.id, cached);
      return;
    }
    const ids = feedRideEntities(this.state.catalog);
    if (!this.deps.fetchFn || ids.length === 0) return;
    this.entityFactsLoading = def.id;
    this.entityFactsTried.set(def.id, real);
    try {
      const facts = await fetchEntityFacts(this.deps.fetchFn, ids);
      // Keep a copy only when most rides answered: a bad connection must not hide heights for a month.
      if (facts.size >= ids.length / 2) saveFeedFacts(this.deps.storage, def.id, facts, real);
      if (def.id === this.def.id && facts.size > 0) this.useEntityFacts(def.id, facts);
    } finally {
      if (this.entityFactsLoading === def.id) this.entityFactsLoading = '';
    }
  }

  private useEntityFacts(dest: DestinationId, facts: ReadonlyMap<string, EntityFacts>): void {
    this.entityFacts = facts;
    this.entityFactsDest = dest;
    this.set({ catalog: this.state.catalog });
    this.recompute();
  }

  /** The visitor corrects or completes a ride (null clears their notes). Returns false when refused. */
  setRideFacts(rideId: string, part: FactsPart | null): boolean {
    if (this.state.catalog.get(rideId)?.kind !== 'ride') return false;
    this.visitorFacts = saveVisitorFacts(this.deps.storage, this.def.id, rideId, part);
    this.set({ catalog: this.state.catalog });
    this.recompute();
    return true;
  }

  /** The visitor's notes for this park, with ride names, to join to a tester's message. */
  visitorNotes(): Array<{ readonly name: string; readonly part: FactsPart }> {
    const notes = this.visitorFacts[this.def.id] ?? {};
    return Object.entries(notes).flatMap(([id, part]) => {
      const p = this.state.catalog.get(id);
      return p && factsOf(p) ? [{ name: p.name, part }] : [];
    });
  }

  private rebuildPois(): void {
    this.set({ pois: buildPois(this.osmData, this.officialRestaurants, this.state.catalog, this.def.dining) });
  }

  private network(): NetworkFn | undefined {
    const graph = this.state.graph;
    return graph ? (a, b) => graph.distanceM(a, b) : undefined;
  }

  /** Walking minutes from the group's current position (footways when known). */
  walkMinutesTo(to: Position): number {
    const profile = this.state.persisted.profile;
    const snapshot = this.state.snapshot;
    return walkMinutes(this.currentPosition(), to, { pace: profile?.pace ?? 'normal', stroller: profile?.stroller ?? false }, this.network(), snapshot ? entrancesOf(snapshot) : undefined);
  }

  /** Route between two points for display (footways when known). */
  route(from: GeoPoint, to: GeoPoint): DrawnRoute {
    const r = this.state.graph?.route(from, to);
    const crow = haversineM(from, to);
    if (r && r.meters <= crow * 4 + 300) return { ...r, onNetwork: true };
    return { meters: crow * DETOUR_FACTOR, points: [from, to], via: [], onNetwork: false };
  }

  // ---- planning -----------------------------------------------------------

  currentPosition(): Position & { key: string } {
    const { day, profile } = this.state.persisted;
    if (this.state.gps) return { ...this.state.gps, key: 'gps' };
    if (day.position) return day.position;
    const parks = this.state.resort.parks;
    const planned = this.plannedStartPark(parkDateKey(this.deps.realNow()));
    const park = parks.find((p) => p.id === (planned ?? profile?.startPark)) ?? parks[0];
    if (park) return { ...park.entrance, park: park.id, key: `gate-${park.id}` };
    const c = this.def.center ?? { lat: 48.87, lon: 2.777 };
    return { ...c, park: this.def.id, key: `gate-${this.def.id}` };
  }

  recompute(): void {
    const input = this.planInputNow();
    if (!input) {
      this.planSeq++;
      this.set({ plan: null, planPending: false, advice: null });
      return;
    }
    const now = this.state.now;
    this.lastPlanAt = now;
    const seq = ++this.planSeq;
    const planner = this.deps.planner;
    if (!planner) {
      this.applyPlan(seq, input, computePlan({ ...input, network: this.network() }));
      return;
    }
    this.set({ planPending: true });
    planner.plan(input).then(
      (plan) => this.applyPlan(seq, input, plan),
      // Worker failure: compute here rather than leave the user without a plan.
      () => this.applyPlan(seq, input, computePlan({ ...input, network: this.network() })),
    );
  }

  /** Everything the planner needs, as things stand; null without data or group. */
  private planInputNow(override?: { readonly wishes: ReadonlyArray<readonly [string, Priority]>; readonly profile: GroupProfile }): PlanInput | null {
    const { persisted, now } = this.state;
    const snapshot = this.planSnapshot();
    const profile = override?.profile ?? persisted.profile;
    if (!snapshot || !profile) return null;
    const { day } = persisted;
    // A meeting set with another group is planned like a show: be there on time, stay a while.
    const catalog = day.meeting ? withMeeting(this.state.catalog, day.meeting, this.currentPosition().park) : this.state.catalog;
    // A prepared day: what was planned for it (its parks, its share of the list).
    const today = this.realDay();
    const planned = this.visitOn(today);
    const wishes = this.wishesOn(today, override?.wishes ?? persisted.wishes);
    const dayParks = planned ? new Set(this.dayParks(planned).map((p) => p.id)) : null;
    const repeats = new Map(Object.entries(persisted.repeats));
    const doneCounts = new Map<string, number>();
    for (const id of day.done) doneCounts.set(id, (doneCounts.get(id) ?? 0) + 1);
    // Not to plan again: skipped, shows seen, rides done as many times as wished, put off for later.
    const done = new Set(day.skipped);
    for (const [id, n] of doneCounts) {
      if (catalog.get(id)?.kind !== 'ride' || n >= wantedRides({ repeats }, id)) done.add(id);
    }
    for (const [id, until] of Object.entries(day.later)) if (until > now) done.add(id);
    const prevFirst = this.state.plan?.steps.find((s) => s.kind !== 'easy-book');
    // The show (or meeting) was next and the time to leave for it has passed: the app takes it
    // that the group left, as told; it is on its way, waiting or watching. Not given up until over.
    // A show left to the plan (« au meilleur moment ») is held at the session the group left for.
    const flexHeld = (s: PlanStep) => !day.shows.some((x) => x.showId === s.targetId) && wishes.has(s.targetId) && catalog.get(s.targetId)?.kind === 'show';
    const atShow =
      prevFirst && prevFirst.kind === 'show' && prevFirst.latestDepartAt !== null && prevFirst.latestDepartAt <= now && now < prevFirst.endAt + HELD_SHOW_GRACE_MIN * MINUTE && (prevFirst.targetId === MEET_ID ? day.meeting !== null : day.shows.some((x) => x.showId === prevFirst.targetId && x.start === prevFirst.startAt) || flexHeld(prevFirst))
        ? prevFirst
        : null;
    const shows = [...day.shows];
    if (atShow && atShow.targetId !== MEET_ID && !shows.some((x) => x.showId === atShow.targetId)) shows.push({ showId: atShow.targetId, start: atShow.startAt });
    // A show left to the plan is kept at its session once the time to leave for it is near: the
    // plan does not move it again (the group counts on it).
    for (const s of this.state.plan?.steps ?? []) {
      if (s.kind !== 'show' || s.latestDepartAt === null || s.startAt <= now || s.latestDepartAt - now > FLEX_COMMIT_MIN * MINUTE || shows.some((x) => x.showId === s.targetId) || !flexHeld(s)) continue;
      shows.push({ showId: s.targetId, start: s.startAt });
    }
    if (day.meeting) shows.push({ showId: MEET_ID, start: day.meeting.at });
    const pos = this.currentPosition();
    const forcedNextId = this.state.forcedNextId && !done.has(this.state.forcedNextId) ? this.state.forcedNextId : undefined;
    const input: PlanInput = {
      // During a break, the plan starts when it ends.
      now: day.pauseUntil !== null && day.pauseUntil > now ? day.pauseUntil : now,
      position: pos,
      positionKey: pos.key,
      atShowId: atShow?.targetId ?? null,
      catalog,
      snapshot,
      // Disneyland Paris programmes only count where the destination offers them.
      profile: { ...profile, easyAccess: profile.easyAccess && this.def.features.easyAccess, emhAccess: profile.emhAccess && this.def.features.emh },
      wishes,
      repeats,
      shows,
      paBookings: day.paBookings,
      done,
      doneCounts,
      lunchDone: day.lunchDone,
      dinnerDone: day.dinnerDone,
      mealPlaces: this.state.pois.filter((p) => (p.kind === 'food' || p.kind === 'picnic') && (!dayParks || dayParks.has(p.park) || p.outside)),
      mealPicks: day.meals,
      reentryMin: this.def.dining.reentryMin,
      corrections: persisted.corrections,
      easyAccessReservation: profile.easyAccess && this.def.features.easyAccess ? day.easyAccess : null,
      previousNextId: prevFirst?.kind === 'ride' ? prevFirst.targetId : undefined,
      forcedNextId,
      typicalPeak: this.def.id === 'dlp' ? DLP_PEAKS : undefined,
      curves: curvesFor(this.state.waitModel, now),
      leaveAt: this.leaveAt(),
      // A programmed visit of several parks: the day's first ride is in the park chosen or advised.
      firstPark: (dayParks ? dayParks.size : this.state.resort.parks.length) > 1 && persisted.day.done.length === 0 ? this.plannedStartPark(today) : null,
    };
    return input;
  }

  /** Installs a computed plan unless a newer request was made meanwhile. */
  private applyPlan(seq: number, input: PlanInput, plan: Plan): void {
    if (seq !== this.planSeq) return;
    const { now, catalog, snapshot, profile, wishes, done, forcedNextId } = input;
    const { persisted } = this.state;
    const day = persisted.day;
    const advice = advisePremierAccess({
      now,
      catalog,
      snapshot,
      profile,
      wishes,
      done,
      paBookings: day.paBookings,
      shows: day.shows,
      corrections: persisted.corrections,
      plan,
    });
    // Asked for next (« On y va », « Faire maintenant ») but it no longer fits: say so, never a silent button.
    const missed = forcedNextId && !plan.steps.some((st) => st.targetId === forcedNextId) ? catalog.get(forcedNextId) : undefined;
    this.set({ plan, planPending: false, advice, forcedNextId: missed ? null : (forcedNextId ?? null) });
    if (missed) this.pushAlert(`forced-miss:${missed.id}:${Math.floor(now / (5 * MINUTE))}`, 'warn', `${missed.name} ne tient plus d’ici la fermeture ou votre départ : choisissez-en une autre.`);
    this.planAlerts(plan);
    this.followEscape(plan);
    this.leavingAlert();
  }

  /** Current plan without some steps, shown while the new plan is computed. */
  private planWithout(drop: (s: PlanStep, i: number) => boolean): Plan | null {
    const plan = this.state.plan;
    return plan ? { ...plan, steps: plan.steps.filter((s, i) => !drop(s, i)) } : null;
  }

  // ---- alerts -------------------------------------------------------------

  private pushAlert(key: string, level: Alert['level'], text: string, remind = false, action: AlertAction | null = null): void {
    if (this.firedAlerts.has(key)) return;
    this.firedAlerts.add(key);
    const alert: Alert = { id: key, level, text, at: this.state.now, remind, action };
    this.set({ alerts: [alert, ...this.state.alerts.filter((a) => a.id !== key)].slice(0, MAX_ALERTS) });
  }

  /** Overlapping shows: keep the one the plan gave up, drop the other. */
  runAlertAction(id: string): void {
    const action = this.state.alerts.find((a) => a.id === id)?.action;
    this.dismissAlert(id);
    if (!action || action.kind !== 'keep-show') return;
    const show = this.state.catalog.get(action.showId);
    if (show?.kind !== 'show' || action.start <= this.state.now) return;
    const shows = this.state.persisted.day.shows.filter((x) => x.showId !== action.dropId && x.showId !== action.showId);
    this.patchDay({ shows: [...shows, { showId: action.showId, start: action.start }] });
    this.firedAlerts.delete(`dropped:${action.showId}`);
    this.recompute();
  }

  dismissAlert(id: string): void {
    this.set({ alerts: this.state.alerts.filter((a) => a.id !== id) });
  }

  private statusAlerts(prev: LiveSnapshot | null, next: LiveSnapshot): void {
    if (!prev || this.state.persisted.profile === null) return;
    const day = this.state.persisted.day.dateKey;
    for (const [id, priority] of this.state.persisted.wishes) {
      if (this.state.persisted.day.done.includes(id)) continue;
      const before = prev.attractions[id];
      const after = next.attractions[id];
      const name = this.state.catalog.get(id)?.name;
      if (!before || !after || !name) continue;
      if (before.status === 'OPERATING' && after.status === 'DOWN') {
        this.firedAlerts.delete(`up:${id}`);
        this.pushAlert(`down:${id}:${next.fetchedAt}`, 'warn', `${name} est en panne. Le plan a été recalculé.`);
      } else if (before.status === 'DOWN' && after.status === 'OPERATING') {
        this.pushAlert(`up:${id}:${next.fetchedAt}`, 'info', `${name} a rouvert.`);
      } else if (priority === 'must' && before.standby !== null && after.standby !== null && before.standby >= 25 && after.standby <= 15) {
        this.pushAlert(`low:${id}:${day}`, 'info', `Bonne fenêtre : ${name} à ${after.standby} min.`);
      }
    }
  }

  private planAlerts(plan: Plan): void {
    const { now, data } = this.state;
    for (const d of plan.droppedAnchors) {
      const pick = this.state.persisted.day.shows.find((s) => s.showId === d.id);
      // A show that has started is simply over for us; one still ahead could not be reached.
      if (d.reason === 'passed' || (pick && pick.start <= now)) this.pushAlert(`passed:${d.id}`, 'info', `${d.name} est passé : retiré du plan.`);
      else if (d.reason === 'overlap' && d.with && pick) {
        const keep = d.with.id === MEET_ID ? 'le rendez-vous' : `${d.with.name} (${formatHM(d.with.start)})`;
        // Both were chosen: the visitor decides which one to keep.
        const swap = d.with.id !== MEET_ID && this.state.persisted.day.shows.some((x) => x.showId === d.with!.id) ? { label: `Garder ${d.name} à la place`, kind: 'keep-show' as const, showId: d.id, start: pick.start, dropId: d.with.id } : null;
        this.pushAlert(`dropped:${d.id}`, 'warn', `${d.name} (${formatHM(pick.start)}) chevauche ${keep}, gardé : ${d.name} est retiré du plan.`, false, swap);
      } else this.pushAlert(`dropped:${d.id}`, 'warn', `Impossible d’arriver à temps pour ${d.name}.`);
    }
    // Shows over or out of reach whatever the plan are removed from the day's picks; one the plan
    // cannot fit as it stands is kept, so that it comes back if the day allows it again (the
    // group was still finishing a ride, a queue was shorter than announced).
    const droppedIds = new Set(plan.droppedAnchors.filter((d) => d.reason === 'passed' || d.reason === 'too-late' || this.state.persisted.day.shows.some((x) => x.showId === d.id && x.start <= now)).map((d) => d.id));
    const shows = this.state.persisted.day.shows.filter((s) => !droppedIds.has(s.showId));
    if (shows.length !== this.state.persisted.day.shows.length) this.patchDay({ shows });

    const first = plan.steps[0];
    const booked = first?.kind === 'meal' && first.meal?.reservationAt != null;
    if (first && (first.kind === 'show' || first.kind === 'pa' || booked) && first.latestDepartAt !== null) {
      const left = (first.latestDepartAt - now) / MINUTE;
      if (left <= 15 && left >= 0) {
        const what = booked ? `votre table (${first.name}, réservée à ${formatHM(first.meal!.reservationAt!)})` : first.name;
        this.pushAlert(`go:${first.targetId}:${first.startAt}`, 'warn', `Partez vers ${what} au plus tard à ${formatHM(first.latestDepartAt)}.`, true);
      }
    }
    const resv = this.state.persisted.profile?.easyAccess ? this.state.persisted.day.easyAccess : null;
    if (resv && now >= resv.returnAt) {
      const name = this.state.catalog.get(resv.rideId)?.name ?? 'L’attraction';
      this.pushAlert(`easy:${resv.rideId}:${resv.returnAt}`, 'info', `Carte Facilité : ${name} est accessible depuis ${formatHM(resv.returnAt)}.`, true);
    }
    if (data.mode !== 'demo' && data.fetchedAt !== null && now - data.fetchedAt > STALE_AFTER_MS) {
      this.pushAlert(`stale:${data.fetchedAt}`, 'warn', `Données datant de ${formatHM(data.fetchedAt)} : prévisions moins fiables.`);
    }
  }

  // ---- actions ------------------------------------------------------------

  saveProfile(profile: GroupProfile): void {
    this.persist({ profile });
    this.recompute();
  }

  setWish(id: string, priority: Priority | null): void {
    if (!this.state.catalog.has(id)) return;
    const wishes = this.state.persisted.wishes.filter(([w]) => w !== id);
    if (priority) wishes.push([id, priority]);
    const repeats = { ...this.state.persisted.repeats };
    if (!priority) delete repeats[id];
    this.persist({ wishes, repeats });
    this.recompute();
  }

  /** Number of rides wanted today for an attraction (1 to MAX_REPEATS). */
  setRepeat(id: string, count: number): void {
    if (this.state.catalog.get(id)?.kind !== 'ride' || !Number.isInteger(count) || count < 1 || count > MAX_REPEATS) return;
    const repeats = { ...this.state.persisted.repeats };
    if (count === 1) delete repeats[id];
    else repeats[id] = count;
    this.persist({ repeats });
    this.recompute();
  }

  pickShow(showId: string, start: number | null): void {
    const place = this.state.catalog.get(showId);
    if (!place || place.kind !== 'show') return;
    const shows = this.state.persisted.day.shows.filter((s) => s.showId !== showId);
    if (start !== null) {
      const sessions = this.state.snapshot?.showtimes[showId] ?? [];
      if (!sessions.includes(start)) return;
      shows.push({ showId, start });
      this.firedAlerts.delete(`dropped:${showId}`);
    }
    this.patchDay({ shows });
    this.recompute();
  }

  completeStep(step: PlanStep): void {
    const { day } = this.state.persisted;
    if (step.kind === 'easy-book') {
      if (step.returnAt !== null) this.registerEasyAccess(step.targetId, step.returnAt);
      return;
    }
    if (step.targetId === MEET_ID) {
      this.patchDay({ meeting: null, position: { lat: step.position.lat, lon: step.position.lon, park: step.position.park, key: MEET_ID } });
      this.set({ forcedNextId: null, plan: this.planWithout((s) => s === step) });
      this.recompute();
      return;
    }
    this.logStep(step);
    if (step.kind === 'meal') {
      const slot = step.meal?.slot ?? 'lunch';
      this.patchDay({
        ...(slot === 'lunch' ? { lunchDone: true } : { dinnerDone: true }),
        ...(step.targetId ? { position: { lat: step.position.lat, lon: step.position.lon, park: step.position.park, key: step.targetId } } : {}),
      });
    } else {
      // Rides may be done several times a day; shows and Premier Access count once.
      const repeatable = step.kind === 'ride';
      this.patchDay({
        done: repeatable || !day.done.includes(step.targetId) ? [...day.done, step.targetId] : day.done,
        position: { lat: step.position.lat, lon: step.position.lon, park: step.position.park, key: step.targetId },
        easyAccess: day.easyAccess?.rideId === step.targetId ? null : day.easyAccess,
        paBookings: step.kind === 'pa' ? day.paBookings.map((b) => (b.attractionId === step.targetId ? { ...b, used: true } : b)) : day.paBookings,
      });
    }
    this.set({ forcedNextId: null, plan: this.planWithout((s) => s === step) });
    this.recompute();
  }

  /** One line of the « Carnet du jour ». */
  private logStep(step: PlanStep): void {
    if (step.kind === 'easy-book') return;
    const slot = step.meal?.slot ?? 'lunch';
    const id = safeId(step.targetId) ?? (step.kind === 'meal' ? `meal-${slot}` : null);
    const name = (step.name.trim() || (slot === 'dinner' ? 'Dîner' : 'Déjeuner')).slice(0, 80);
    if (!id) return;
    const entry: LogEntry = {
      id,
      kind: step.kind,
      name,
      at: this.state.now,
      waitMin: Math.max(0, Math.min(600, Math.round(step.waitMin))),
      walkMin: Math.max(0, Math.min(240, Math.round(step.walkMin))),
      park: safeId(step.position.park),
    };
    const before = new Set(exploits(exploitInput(this.state)).filter((x) => x.done).map((x) => x.id));
    this.patchDay({ log: [...this.state.persisted.day.log, entry].slice(-LOG_MAX) });
    const won = exploits(exploitInput(this.state)).filter((x) => x.done && !before.has(x.id));
    if (won.length > 0) this.set({ celebration: { key: `${entry.id}:${entry.at}`, titles: won.map((x) => x.title) } });
  }

  endCelebration(): void {
    if (this.state.celebration) this.set({ celebration: null });
  }

  /** Records the Carte Facilité registration, with the return time given by the Cast Member. */
  registerEasyAccess(rideId: string, returnAt: number): boolean {
    const place = this.state.catalog.get(rideId);
    const { now } = this.state;
    if (!this.state.persisted.profile?.easyAccess || place?.kind !== 'ride') return false;
    if (!Number.isFinite(returnAt) || returnAt < now - 15 * MINUTE || returnAt > now + 8 * 60 * MINUTE) return false;
    this.patchDay({
      easyAccess: { rideId, returnAt },
      position: { lat: place.lat, lon: place.lon, park: place.park, key: rideId },
    });
    this.set({ forcedNextId: null, plan: this.planWithout((s) => s.kind === 'easy-book' && s.targetId === rideId) });
    this.recompute();
    return true;
  }

  cancelEasyAccess(): void {
    this.patchDay({ easyAccess: null });
    this.recompute();
  }

  skip(targetId: string): void {
    const { day } = this.state.persisted;
    if (targetId === '') return;
    if (!day.skipped.includes(targetId)) this.patchDay({ skipped: [...day.skipped, targetId] });
    if (targetId !== '' && day.easyAccess?.rideId === targetId) this.patchDay({ easyAccess: null });
    if (this.state.persisted.day.shows.some((s) => s.showId === targetId)) {
      this.patchDay({ shows: this.state.persisted.day.shows.filter((s) => s.showId !== targetId) });
    }
    this.set({ forcedNextId: null, plan: this.planWithout((s) => s.targetId === targetId) });
    this.recompute();
  }

  /** "Passer" on any step: rides and shows are dropped for the day, a meal is marked as taken. */
  skipStep(step: PlanStep): void {
    if (step.kind !== 'meal') {
      this.skip(step.targetId);
      return;
    }
    this.patchDay(step.meal?.slot === 'dinner' ? { dinnerDone: true } : { lunchDone: true });
    this.set({ forcedNextId: null, plan: this.planWithout((s) => s === step) });
    this.recompute();
  }

  /** Where to eat for a meal (null: the most convenient on the route) and the table reservation. */
  setMealPick(slot: MealSlot, placeId: string | null, reservationAt: number | null): boolean {
    if (placeId !== null && !this.state.pois.some((p) => p.id === placeId && (p.kind === 'food' || p.kind === 'picnic'))) return false;
    const now = this.state.now;
    if (reservationAt !== null && (!Number.isFinite(reservationAt) || reservationAt < now - 60 * MINUTE || reservationAt > now + 16 * 60 * MINUTE)) return false;
    const meals = { ...this.state.persisted.day.meals, [slot]: { placeId, reservationAt } };
    this.patchDay({ meals });
    this.recompute();
    return true;
  }

  restore(targetId: string): void {
    const { day } = this.state.persisted;
    const later = { ...day.later };
    delete later[targetId];
    this.patchDay({ skipped: day.skipped.filter((id) => id !== targetId), done: day.done.filter((id) => id !== targetId), later, log: day.log.filter((e) => e.id !== targetId) });
    this.recompute();
  }

  /**
   * A wait far above what this ride usually shows at this time of day (a peak, a slow queue):
   * the visitor may prefer to come back later. Null when the wait looks ordinary or is unknown.
   */
  unusualWait(rideId: string): { readonly now: number; readonly usual: number } | null {
    const ride = this.state.catalog.get(rideId);
    const posted = this.state.snapshot?.attractions[rideId]?.standby ?? null;
    if (ride?.kind !== 'ride' || posted === null || this.state.data.mode === 'manual') return null;
    const peak = this.def.id === 'dlp' ? (DLP_PEAKS.get(rideId) ?? null) : null;
    if (peak === null) return null;
    const usual = typicalWait(peak, parkMinutesOfDay(this.state.now));
    return posted >= usual * UNUSUAL_WAIT_RATIO && posted - usual >= UNUSUAL_WAIT_MIN ? { now: posted, usual } : null;
  }

  /** "Plus tard": the ride or show leaves the plan for a while, then comes back by itself. */
  postpone(targetId: string, minutes = 60): void {
    if (!this.state.catalog.has(targetId) || !Number.isInteger(minutes) || minutes < 10 || minutes > 180) return;
    const { day } = this.state.persisted;
    this.patchDay({ later: { ...day.later, [targetId]: this.state.now + minutes * MINUTE } });
    this.set({ forcedNextId: null, plan: this.planWithout((s) => s.targetId === targetId) });
    this.recompute();
  }

  /** Unforeseen break (toilets, rest, a child's nap…): the plan starts again after it. */
  pause(minutes: number): void {
    if (!Number.isInteger(minutes) || minutes < 5 || minutes > 120) return;
    this.patchDay({ pauseUntil: this.state.now + minutes * MINUTE });
    this.recompute();
  }

  resume(): void {
    this.patchDay({ pauseUntil: null });
    this.recompute();
  }

  /**
   * A break with no set end (toilets, a meal that drags on, a tired child): the plan keeps
   * being computed from « now » and the visitor says when it is over (« On a fini ! »).
   */
  startPause(kind: PauseKind): void {
    if (!PAUSE_KINDS.includes(kind)) return;
    const planned = [...new Set((this.state.plan?.steps ?? []).map((st) => safeId(st.targetId)).filter((id): id is string => id !== null))].slice(0, 200);
    this.patchDay({ pauseUntil: null, openPause: { since: this.state.now, kind, planned } });
    this.recompute();
  }

  /** End of an open break: the plan is computed again and what no longer fits is said. */
  endPause(): void {
    const open = this.state.persisted.day.openPause;
    if (!open) return;
    const minutesOff = Math.max(0, Math.round((this.state.now - open.since) / MINUTE));
    // A break to eat that ends: the meal planned now counts as taken.
    const meal = open.kind === 'food' ? this.state.plan?.steps.slice(0, 2).find((st) => st.kind === 'meal') : undefined;
    this.patchDay({ openPause: null });
    if (meal) this.completeStep(meal);
    else this.recompute();
    const now = new Set((this.state.plan?.steps ?? []).map((st) => st.targetId));
    const lost = open.planned.filter((id) => !now.has(id) && this.state.catalog.has(id) && !this.state.persisted.day.done.includes(id));
    const wishes = new Map(this.state.persisted.wishes);
    const names = (ids: string[]) => ids.map((id) => this.state.catalog.get(id)!.name).join(', ');
    const must = lost.filter((id) => wishes.get(id) === 'must');
    const label = `Pause de ${minutesOff} min terminée`;
    if (lost.length === 0) this.pushAlert(`pause-end:${open.since}`, 'info', `${label} : tout le programme tient encore.`);
    else this.pushAlert(`pause-end:${open.since}`, must.length > 0 ? 'warn' : 'info', `${label}. Ne tient plus dans la journée : ${names(lost)}.${must.length > 0 ? ' Pour garder un incontournable, retirez une autre attraction de la liste.' : ''}`);
  }

  // ---- escapade des grands -------------------------------------------------

  /**
   * Rides the « grands » can do while the little ones cannot (height), open now, with the
   * time it takes to go, queue, ride and come back. Wished ones first, then the quickest.
   */
  escapeOptions(going?: readonly number[]): Array<{ readonly ride: Attraction; readonly walkMin: number; readonly waitMin: number; readonly totalMin: number; readonly wished: boolean }> {
    const { persisted, catalog, snapshot } = this.state;
    const profile = persisted.profile;
    const small = profile?.smallestHeightCm ?? null;
    if (!profile?.escape || small === null || !snapshot) return [];
    const big = this.escapeHeight(going) ?? Infinity;
    const wishes = new Map(persisted.wishes);
    const out = [];
    for (const place of catalog.values()) {
      if (place.kind !== 'ride' || place.minHeightCm <= small || place.minHeightCm > big) continue;
      const live = snapshot.attractions[place.id];
      if (!live || live.status !== 'OPERATING' || live.standby === null) continue;
      const walkMin = Math.round(this.walkMinutesTo(place));
      const totalMin = Math.round(walkMin * 2 + live.standby + place.durationMin);
      out.push({ ride: place, walkMin, waitMin: live.standby, totalMin, wished: wishes.has(place.id) });
    }
    return out.sort((a, b) => Number(b.wished) - Number(a.wished) || a.totalMin - b.totalMin);
  }

  /**
   * The « grands » leave for a ride (or, already away, chain one more): when they should be
   * back, and where the group will be then.
   */
  startEscape(rideId: string, going?: readonly number[]): void {
    const ride = this.state.catalog.get(rideId);
    const live = this.state.snapshot?.attractions[rideId];
    const profile = this.state.persisted.profile;
    const prev = this.state.persisted.day.escape;
    const limitCm = this.escapeHeight(going);
    if (ride?.kind !== 'ride' || !live || live.standby === null || !profile?.escape || profile.smallestHeightCm === null) return;
    if (ride.minHeightCm <= profile.smallestHeightCm || (limitCm !== null && ride.minHeightCm > limitCm)) return;
    const now = this.state.now;
    const children = childrenOf(profile);
    const who = prev ? prev.who : escapeWho(children, going ?? escapeCandidates(children));
    if (prev && (prev.before.length + 1 >= ESCAPE_MAX_RIDES || prev.rideId === rideId)) return;
    const snapshot = this.state.snapshot;
    const entrances = snapshot ? entrancesOf(snapshot) : undefined;
    const bigs = { pace: profile.pace, stroller: false };
    const prevRide = prev ? this.state.catalog.get(prev.rideId) : undefined;
    // Chained: from the previous ride's exit, once they are off it.
    const from = prev ? Math.max(now, prev.offAt) : now;
    const walkTo = prev && prevRide ? walkMinutes(prevRide, ride, bigs, this.network(), entrances) : this.walkMinutesTo(ride);
    const offAt = from + (walkTo + live.standby + ride.durationMin) * MINUTE;
    const meet = this.escapeMeet(ride, offAt, this.state.plan?.steps ?? []);
    const escape: Escape = {
      rideId,
      name: ride.name.slice(0, 80),
      since: prev?.since ?? now,
      returnAt: Math.round(meet.at),
      meet: meet.name,
      waitMin: Math.round(live.standby),
      walkMin: Math.round((prev ? prev.walkMin : 0) + walkTo + meet.walkMin),
      offAt: Math.round(offAt),
      before: prev ? [...prev.before, { id: prev.rideId, name: prev.name, waitMin: prev.waitMin }] : [],
      who: who === null ? null : who.slice(0, 120),
      limitCm,
    };
    this.patchDay({ escape });
  }

  /**
   * Height limit of an escapade: during one, the one of those who left; else the smallest of the
   * children who go (default: every child taller than the smallest); null when only adults go.
   */
  private escapeHeight(going?: readonly number[]): number | null {
    const e = this.state.persisted.day.escape;
    if (e) return e.limitCm;
    const profile = this.state.persisted.profile;
    if (!profile) return null;
    const children = childrenOf(profile);
    return escapeLimit(children, going ?? escapeCandidates(children));
  }

  /** Where the group will be when the « grands » come off `ride` at `offAt`, and when they get there. */
  private escapeMeet(ride: Attraction, offAt: number, steps: readonly PlanStep[]): { readonly name: string | null; readonly at: number; readonly walkMin: number } {
    const profile = this.state.persisted.profile;
    const snapshot = this.state.snapshot;
    const at = steps.find((st) => st.arriveAt <= offAt && st.endAt >= offAt) ?? steps.find((st) => st.arriveAt >= offAt) ?? null;
    const meetPos = at ? at.position : this.currentPosition();
    const back = walkMinutes(ride, meetPos, { pace: profile?.pace ?? 'normal', stroller: false }, this.network(), snapshot ? entrancesOf(snapshot) : undefined);
    return { name: at ? at.name.slice(0, 80) || null : null, at: offAt + back * MINUTE, walkMin: back };
  }

  /** Shortly before the group's leaving time: the nearest souvenir shop, if one is known. */
  private leavingAlert(): void {
    const leave = this.leaveAt();
    const now = this.state.now;
    if (leave === null || now < leave - 40 * MINUTE || now > leave - 15 * MINUTE) return;
    const shop = this.nearest('shop', 1)[0];
    if (!shop) return;
    this.pushAlert(`leave-shop:${this.state.persisted.day.dateKey}`, 'info', `Départ prévu à ${formatHM(leave)} : une boutique avant de partir ? La plus proche : ${shop.poi.name}, ${Math.max(1, Math.round(shop.min))} min à pied.`);
  }

  /** The plan moved while the « grands » are away: the meeting place follows, and the group is told. */
  private followEscape(plan: Plan): void {
    const e = this.state.persisted.day.escape;
    const ride = e ? this.state.catalog.get(e.rideId) : undefined;
    if (!e || ride?.kind !== 'ride' || this.state.now > e.returnAt) return;
    const meet = this.escapeMeet(ride, e.offAt, plan.steps);
    if (meet.name === e.meet) return;
    const returnAt = Math.round(meet.at);
    this.patchDay({ escape: { ...e, meet: meet.name, returnAt } });
    this.pushAlert(`escape-meet:${e.since}:${meet.name ?? ''}`, 'warn', `Escapade : le plan a changé, nouveau rendez-vous ${meet.name ? `à ${meet.name}` : 'là où vous êtes'} vers ${formatHM(returnAt)}. Prévenez ${e.who ?? 'les grands'}.`, true);
  }

  /** The « grands » are back: a stamp in the day's carnet, and the group goes on together. */
  endEscape(): void {
    const e = this.state.persisted.day.escape;
    if (!e) return;
    const who = e.who ?? 'les grands';
    const stamp = (id: string, name: string, waitMin: number, walkMin: number): LogEntry => ({ id, kind: 'ride', name: `${name} (${who})`.slice(0, 80), at: this.state.now, waitMin: Math.min(600, waitMin), walkMin: Math.min(240, walkMin), park: safeId(this.state.catalog.get(id)?.park) });
    const entries = [...e.before.map((b) => stamp(b.id, b.name, b.waitMin, 0)), stamp(e.rideId, e.name, e.waitMin, e.walkMin)];
    this.patchDay({ escape: null, log: [...this.state.persisted.day.log, ...entries].slice(-LOG_MAX) });
    this.pushAlert(`escape-end:${e.since}`, 'info', `${who.charAt(0).toUpperCase()}${who.slice(1)} ${e.who && !e.who.startsWith('les ') && !e.who.includes(' et ') ? 'est' : 'sont'} de retour de ${[...e.before.map((b) => b.name), e.name].join(', puis ')} : le groupe repart ensemble.`);
  }

  /**
   * The list is done and time is left: how long until the park closes or the next fixed step
   * (the show picked for the evening, a booked table), and the rides that fit in between,
   * quickest first. Null while rides of the list remain to do.
   */
  freeTime(): FreeTime | null {
    const { plan, persisted, catalog, now } = this.state;
    const snapshot = this.planSnapshot();
    const profile = persisted.profile;
    if (!plan || !snapshot || !profile || persisted.wishes.length === 0) return null;
    // Rides still planned: free time only while waiting for a set-time step that comes first
    // (rides that did not fit before the fireworks wait until after).
    const first = plan.steps[0];
    const ridesLeft = plan.steps.some((st) => st.kind === 'ride' || st.kind === 'pa' || st.kind === 'easy-book');
    if (ridesLeft && !(first && first.latestDepartAt !== null && first.kind !== 'pa')) return null;
    const here = this.currentPosition();
    const hours = snapshot.hours[here.park] ?? Object.values(snapshot.hours)[0];
    if (!hours || now < hours.open || now >= hours.close) return null;
    // The next step with a set time (the fireworks, a table) bounds the free time, else closing.
    const fixed = plan.steps.find((st) => st.latestDepartAt !== null && st.startAt > now);
    const until = fixed ? { kind: 'step' as const, name: fixed.name, at: fixed.latestDepartAt!, position: fixed.position } : { kind: 'close' as const, name: null, at: hours.close, position: null };
    const minutes = Math.floor((until.at - now) / MINUTE);
    if (minutes < FREE_TIME_MIN) return null;
    const opts = { pace: profile.pace, stroller: profile.stroller };
    const entrances = entrancesOf(snapshot);
    const doneCounts = new Map<string, number>();
    for (const id of persisted.day.done) doneCounts.set(id, (doneCounts.get(id) ?? 0) + 1);
    const options: FreeOption[] = [];
    for (const place of catalog.values()) {
      if (place.kind !== 'ride' || !heightAllowed(place, profile) || place.park !== here.park) continue;
      // Already done as many times as a day allows: « On y va » could not add it.
      if ((doneCounts.get(place.id) ?? 0) >= MAX_REPEATS) continue;
      const live = snapshot.attractions[place.id];
      if (!live || live.status !== 'OPERATING' || live.standby === null) continue;
      const walkMin = Math.round(this.walkMinutesTo(place));
      // Back in time for the fixed step: count the walk from the ride to it.
      const onward = until.position ? Math.round(walkMinutes(place, until.position, opts, this.network(), entrances)) : 0;
      // With the Carte de Priorité, the dedicated entrance (estimated).
      const waitMin = profile.priorityCard ? priorityWait(place, live.standby) : live.standby;
      // As the planner counts it: the ride over (exit included) before closing or the set-time step.
      const totalMin = walkMin + waitMin + place.durationMin + EXIT_MARGIN_MIN + onward;
      if (totalMin > minutes) continue;
      options.push({ ride: place, walkMin, waitMin, totalMin, type: factsOf(place)?.type ?? null, again: (doneCounts.get(place.id) ?? 0) > 0 });
    }
    options.sort((a, b) => a.waitMin + a.walkMin - (b.waitMin + b.walkMin));
    return { minutes, until: { kind: until.kind, name: until.name, at: until.at }, options };
  }

  /** « On y va » on a free-time suggestion: one more ride of it, done next. */
  fillWith(rideId: string): void {
    const place = this.state.catalog.get(rideId);
    if (place?.kind !== 'ride') return;
    const wished = this.state.persisted.wishes.some(([id]) => id === rideId);
    const done = this.state.persisted.day.done.filter((id) => id === rideId).length;
    if (!wished) {
      const wishes = [...this.state.persisted.wishes, [rideId, 'nice'] as [string, Priority]];
      const repeats = { ...this.state.persisted.repeats };
      if (done > 0) repeats[rideId] = Math.min(MAX_REPEATS, done + 1);
      this.persist({ wishes, repeats });
    } else {
      const want = Math.max(wantedRides({ repeats: new Map(Object.entries(this.state.persisted.repeats)) }, rideId), done + 1);
      if (want > MAX_REPEATS) return;
      const repeats = { ...this.state.persisted.repeats, [rideId]: want };
      if (want === 1) delete repeats[rideId];
      this.persist({ repeats });
    }
    this.set({ forcedNextId: rideId });
    this.recompute();
  }

  // ---- other groups --------------------------------------------------------------

  setGroupName(raw: string): boolean {
    const groupName = cleanGroupName(raw);
    if (!groupName) return false;
    this.persist({ settings: { ...this.state.persisted.settings, groupName } });
    return true;
  }

  private placeOf(id: string): SharedPlace | null {
    const p: { name: string; lat: number; lon: number } | undefined = this.state.catalog.get(id) ?? this.state.pois.find((x) => x.id === id && x.name);
    const label = p ? cleanLabel(p.name, PLACE_LABEL_MAX) : '';
    return p && label ? { id, label, lat: p.lat, lon: p.lon } : null;
  }

  /** Where we could say we are, or meet: next step, last step, our position, then the nearest places. */
  placeChoices(): PlaceChoice[] {
    const out: PlaceChoice[] = [];
    const add = (key: string, label: string, place: SharedPlace | null) => {
      if (place && !out.some((c) => c.place.id !== null && c.place.id === place.id)) out.push({ key, label, place });
    };
    const first = this.state.plan?.steps.find((st) => st.targetId && st.targetId !== MEET_ID);
    if (first) add(`id:${first.targetId}`, `${this.placeOf(first.targetId)?.label ?? first.name} (prochaine étape)`, this.placeOf(first.targetId));
    const last = this.state.persisted.day.position;
    if (last && !last.key.startsWith('gate-') && last.key !== MEET_ID) add(`id:${last.key}`, `${this.placeOf(last.key)?.label ?? ''} (dernière étape)`, this.placeOf(last.key));
    const gps = this.state.gps;
    if (gps) out.push({ key: 'gps', label: 'Notre position (GPS, à 10 m près)', place: { id: null, label: 'Notre position', lat: gps.lat, lon: gps.lon } });
    const here = this.currentPosition();
    const near = [...this.state.catalog.values(), ...this.state.pois.filter((x) => x.kind === 'food' && x.name)]
      .map((x) => ({ x, d: haversineM(here, x) }))
      .sort((a, b) => a.d - b.d)
      .slice(0, 20);
    for (const { x } of near) add(`id:${x.id}`, cleanLabel(x.name, PLACE_LABEL_MAX), this.placeOf(x.id));
    return out;
  }

  /** « Where we are », to send: needs our group's name and a place among `placeChoices`. */
  statusToSend(choiceKey: string): GroupStatus | null {
    const name = this.state.persisted.settings.groupName;
    const choice = this.placeChoices().find((c) => c.key === choiceKey);
    if (!name || !choice) return null;
    const next = this.state.plan?.steps.find((st) => st.targetId && st.targetId !== choice.place.id && st.targetId !== MEET_ID);
    return {
      dest: this.def.id,
      name,
      at: this.state.now,
      place: choice.place,
      next: next ? { label: cleanLabel(next.name || 'Repas', PLACE_LABEL_MAX) || 'Repas', at: next.arriveAt } : null,
    };
  }

  /**
   * True on a phone that has not described its group nor chosen anything yet: the park shown is
   * only the default one, so a message from another park may switch it without asking.
   */
  private isNewcomer(): boolean {
    const { persisted } = this.state;
    return persisted.profile === null && persisted.wishes.length === 0 && Object.keys(persisted.saved).length === 0;
  }

  /** A message from another park: switch right away on a new phone, otherwise ask first. */
  private async reachPark(dest: DestinationId, status: GroupStatus | null, meeting: MeetingProposal | null): Promise<boolean> {
    if (dest === this.def.id) return true;
    if (!this.isNewcomer()) {
      this.set({ pendingPark: { dest, status, meeting } });
      return false;
    }
    await this.setDestination(dest);
    return true;
  }

  /** The visitor agrees to follow the other group to its park. */
  async acceptPark(): Promise<void> {
    const p = this.state.pendingPark;
    if (!p) return;
    this.set({ pendingPark: null });
    await this.setDestination(p.dest);
    if (p.status) this.keepStatus(p.status);
    if (p.meeting) this.set({ pendingMeeting: p.meeting });
  }

  dismissPark(): void {
    this.set({ pendingPark: null });
  }

  /** A message from another group: kept (latest per group), never changes our plan. */
  async receiveStatus(s: GroupStatus | null): Promise<void> {
    if (!s) {
      this.pushAlert(`group-bad:${this.state.now}`, 'warn', 'Message de groupe illisible, trop ancien ou hors du parc : rien n’a été changé.');
      return;
    }
    if (await this.reachPark(s.dest, s, null)) this.keepStatus(s);
  }

  private keepStatus(s: GroupStatus): void {
    const others = this.state.persisted.day.groups.filter((g) => g.name !== s.name);
    const prev = this.state.persisted.day.groups.find((g) => g.name === s.name);
    if (prev && prev.at > s.at) return; // an older message opened late
    this.patchDay({ groups: [s, ...others].slice(0, MAX_GROUPS) });
    this.pushAlert(`group:${s.name}:${s.at}`, 'info', `Nouvelles de « ${s.name} » : ${s.place.label}${s.next ? `, ensuite ${s.next.label} vers ${formatHM(s.next.at)}` : ''}.`);
  }

  forgetGroup(name: string): void {
    this.patchDay({ groups: this.state.persisted.day.groups.filter((g) => g.name !== name) });
  }

  async offerMeeting(m: MeetingProposal | null): Promise<void> {
    if (!m) {
      this.pushAlert(`meet-bad:${this.state.now}`, 'warn', 'Rendez-vous illisible, déjà passé ou hors du parc : rien n’a été changé.');
      return;
    }
    if (await this.reachPark(m.dest, null, m)) this.set({ pendingMeeting: m });
  }

  answerMeeting(accept: boolean): void {
    const m = this.state.pendingMeeting;
    this.set({ pendingMeeting: null });
    if (accept && m) this.setMeeting({ place: m.place, at: m.at, minutes: m.minutes, with: m.from });
  }

  /** Puts a meeting in our plan (one at a time). False when it is in the past, too far or too long. */
  setMeeting(m: Meeting): boolean {
    const now = this.state.now;
    const away = this.state.persisted.day.escape;
    if (away && m.at < away.returnAt) {
      // The whole group cannot be there: the « grands » are not back yet.
      this.pushAlert(`meet-escape:${m.at}`, 'warn', `Rendez-vous de ${formatHM(m.at)} non ajouté : les grands ne seront de retour que vers ${formatHM(away.returnAt)}. Fixez-le plus tard, ou terminez l’escapade d’abord.`);
      return false;
    }
    if (m.at < now + 5 * MINUTE || m.at > now + 16 * 60 * MINUTE || !Number.isInteger(m.minutes) || m.minutes < MEET_MIN_DURATION || m.minutes > MEET_MAX_DURATION) return false;
    const label = cleanLabel(m.place.label, PLACE_LABEL_MAX);
    if (!label) return false;
    const withName = m.with === null ? null : cleanGroupName(m.with) || null;
    this.patchDay({ meeting: { place: { ...m.place, label }, at: m.at, minutes: m.minutes, with: withName } });
    this.recompute();
    return true;
  }

  cancelMeeting(): void {
    if (!this.state.persisted.day.meeting) return;
    this.patchDay({ meeting: null });
    this.recompute();
  }

  /** The meeting in our plan, to send to the other group. */
  meetingToSend(): MeetingProposal | null {
    const m = this.state.persisted.day.meeting;
    const name = this.state.persisted.settings.groupName;
    return m && name ? { dest: this.def.id, from: name, place: m.place, at: m.at, minutes: m.minutes } : null;
  }

  /**
   * Finishing the visit together: both lists side by side, what is too tall for the smallest of
   * the whole group, and what would not fit before closing with the kept list. `keep` = ids kept
   * (all by default).
   */
  mergePreview(list: SharedList, size: number, smallest: number | null, keep?: ReadonlySet<string>, withPlan = true): MergePreview | null {
    const { persisted, catalog } = this.state;
    const profile = persisted.profile;
    if (!profile || list.dest !== this.def.id) return null;
    const mine = new Map(persisted.wishes);
    const theirs = new Map(list.wishes);
    const item = (id: string, priority: Priority): MergeItem => ({ id, name: catalog.get(id)?.name ?? id, priority });
    const onlyTheirs: MergeItem[] = [];
    const onlyMine: MergeItem[] = [];
    const both: MergeItem[] = [];
    const tooTall: MergeItem[] = [];
    const merged: Array<[string, Priority]> = [];
    for (const id of new Set([...mine.keys(), ...theirs.keys()])) {
      const place = catalog.get(id);
      if (!place) continue;
      const a = mine.get(id);
      const b = theirs.get(id);
      const priority: Priority = a === 'must' || b === 'must' ? 'must' : 'nice';
      const it = item(id, priority);
      if (place.kind === 'ride' && smallest !== null && place.minHeightCm > smallest) {
        tooTall.push(it);
        continue;
      }
      (a && b ? both : a ? onlyMine : onlyTheirs).push(it);
      if (!keep || keep.has(id)) merged.push([id, priority]);
    }
    const input = withPlan ? this.planInputNow({ wishes: merged, profile: { ...profile, size, smallestHeightCm: smallest } }) : null;
    const plan = input ? computePlan({ ...input, network: this.network() }) : null;
    const wontFit = (plan?.unplanned ?? []).filter((u) => u.reason === 'time' && merged.some(([id]) => id === u.id)).map((u) => item(u.id, merged.find(([id]) => id === u.id)![1]));
    const byName = (a: MergeItem, b: MergeItem) => a.name.localeCompare(b.name, 'fr');
    return { onlyTheirs: onlyTheirs.sort(byName), onlyMine: onlyMine.sort(byName), both: both.sort(byName), tooTall: tooTall.sort(byName), wontFit };
  }

  /** One group, one list: the kept attractions, the whole group's size and smallest height. */
  applyMerge(list: SharedList, size: number, smallest: number | null, keep: ReadonlySet<string>): boolean {
    const preview = this.mergePreview(list, size, smallest, keep);
    const profile = this.state.persisted.profile;
    if (!preview || !profile || !Number.isInteger(size) || size < 1 || size > MAX_GROUP_SIZE) return false;
    const kept = [...preview.both, ...preview.onlyMine, ...preview.onlyTheirs].filter((it) => keep.has(it.id));
    const repeats: Record<string, number> = { ...this.state.persisted.repeats };
    for (const [id, n] of Object.entries(list.repeats)) if (keep.has(id) && Number.isInteger(n) && n >= 2 && n <= MAX_REPEATS) repeats[id] = Math.max(repeats[id] ?? 1, n);
    for (const id of Object.keys(repeats)) if (!keep.has(id)) delete repeats[id];
    this.set({ pendingShare: null });
    this.persist({ wishes: kept.map((it) => [it.id, it.priority] as const), repeats, profile: withSmallest(profile, size, smallest) });
    this.recompute();
    this.pushAlert(`merge:${this.state.now}`, 'info', `Listes réunies : ${kept.length} attraction${kept.length > 1 ? 's' : ''} pour les ${size} personnes du groupe.`);
    return true;
  }

  cancelEscape(): void {
    if (this.state.persisted.day.escape) this.patchDay({ escape: null });
  }

  doNow(targetId: string): void {
    const place = this.state.catalog.get(targetId);
    if (place?.kind !== 'ride') return;
    this.set({ forcedNextId: targetId });
    this.recompute();
  }

  reportWait(id: string, actualMin: number): boolean {
    const live = this.state.snapshot?.attractions[id];
    if (!Number.isInteger(actualMin) || actualMin < 0 || actualMin > 300) return false;
    if (this.state.data.mode === 'manual' && this.state.catalog.get(id)?.kind === 'ride') {
      // No feed to correct: what the visitor sees becomes the wait for this ride.
      this.patchDay({ manualWaits: { ...this.state.persisted.day.manualWaits, [id]: actualMin } });
      this.manualTick(true);
      return true;
    }
    if (live?.standby == null) return false;
    const corrections = { ...this.state.persisted.corrections, [id]: updateCorrection(this.state.persisted.corrections[id], live.standby, actualMin) };
    this.persist({ corrections });
    this.recompute();
    return true;
  }

  reportClosed(id: string): void {
    if (this.state.catalog.get(id)?.kind !== 'ride') return;
    this.patchDay({ closedReports: { ...this.state.persisted.day.closedReports, [id]: this.state.now + CLOSED_REPORT_MS } });
    this.recompute();
  }

  reportShowFull(showId: string): void {
    const name = this.state.catalog.get(showId)?.name ?? 'Le spectacle';
    this.patchDay({ shows: this.state.persisted.day.shows.filter((s) => s.showId !== showId) });
    this.pushAlert(`full:${showId}:${this.state.now}`, 'info', `${name} retiré du plan (complet).`);
    this.recompute();
  }

  bookPremierAccess(attractionId: string, returnStart: number, priceCents: number): boolean {
    const profile = this.state.persisted.profile;
    const place = this.state.catalog.get(attractionId);
    if (!profile || place?.kind !== 'ride') return false;
    if (!Number.isFinite(returnStart) || !Number.isInteger(priceCents) || priceCents < 0 || priceCents > 100_000) return false;
    if (priceCents > remainingBudgetCents(profile, this.state.persisted.day.paBookings)) return false;
    const paBookings = [
      ...this.state.persisted.day.paBookings.filter((b) => b.attractionId !== attractionId),
      { attractionId, returnStart, returnEnd: returnStart + 60 * MINUTE, priceCents },
    ];
    this.patchDay({ paBookings });
    this.recompute();
    return true;
  }

  cancelPremierAccess(attractionId: string): void {
    this.patchDay({ paBookings: this.state.persisted.day.paBookings.filter((b) => b.attractionId !== attractionId) });
    this.recompute();
  }

  setSource(source: Settings['source']): void {
    this.persist({ settings: { ...this.state.persisted.settings, source } });
    this.nextLiveAttempt = 0;
    if (source === 'auto') this.set({ data: { ...this.state.data, mode: 'live', state: 'loading' } });
    void this.refresh();
  }

  setDemoTime(epoch: number): void {
    const clock = this.state.persisted.settings.demoClock;
    if (!clock || !Number.isFinite(epoch)) return;
    this.persist({ settings: { ...this.state.persisted.settings, demoClock: { ...clock, base: epoch, realBase: this.deps.realNow() } } });
    this.tick();
  }

  setDemoSpeed(speed: 1 | 10 | 60): void {
    const clock = this.state.persisted.settings.demoClock;
    if (!clock) return;
    const now = this.clockNow();
    this.persist({ settings: { ...this.state.persisted.settings, demoClock: { base: now, realBase: this.deps.realNow(), speed } } });
  }

  simulateBreakdown(id: string): void {
    if (this.state.data.mode !== 'demo' || this.state.catalog.get(id)?.kind !== 'ride') return;
    this.patchDay({ forcedDown: { ...this.state.persisted.day.forcedDown, [id]: this.state.now + DEMO_BREAKDOWN_MS } });
    this.tick();
  }

  // ---- destinations and manual mode -----------------------------------------

  /** Visits another park: its own list comes back, the day starts over. */
  setDestination(id: string): Promise<void> {
    const next = destination(id);
    const { persisted } = this.state;
    if (next.id === this.def.id) return Promise.resolve();
    const saved = { ...persisted.saved, [this.def.id]: { wishes: persisted.wishes, repeats: persisted.repeats } };
    const back = saved[next.id] ?? { wishes: [], repeats: {} };
    delete saved[next.id];
    const parks = next.parks.length > 0 ? (next.id === 'dlp' ? curatedParks() : defParks(next)) : [];
    this.planSeq++;
    this.firedAlerts.clear();
    this.officialRestaurants = [];
    this.osmData = null;
    this.osmDest = '';
    this.osmRetryAt = null;
    this.osmFailures = 0;
    this.liveFailures = 0;
    this.nextLiveAttempt = 0;
    this.nextWeatherAt = 0;
    this.lastManualKey = '';
    this.persist({
      settings: { ...persisted.settings, destination: next.id, source: next.features.demo ? persisted.settings.source : 'auto' },
      wishes: back.wishes,
      repeats: back.repeats,
      saved,
      day: emptyDay(this.deps.realNow()),
      lastLive: null,
      profile: persisted.profile ? { ...persisted.profile, startPark: parks[0]?.id ?? next.id } : null,
    });
    const resort = { def: next, parks: AppStore.knownParks(next, this.state.persisted) };
    this.set({
      resort,
      catalog: AppStore.initialCatalog(next, this.state.persisted),
      snapshot: null,
      plan: null,
      weather: null,
      planPending: false,
      advice: null,
      alerts: [],
      forcedNextId: null,
      gps: null,
      graph: null,
      pois: [],
      openings: [],
      prepDate: null,
      listDay: null,
      mapFocus: null,
      osm: { status: 'loading', fetchedAt: null },
      data: { mode: next.live ? 'live' : 'manual', state: 'loading', message: null, fetchedAt: null },
      now: this.deps.realNow(),
      waitModel: null,
    });
    if (this.osmArea()) void this.loadOsm();
    void this.loadWaitModel();
    return this.refresh();
  }

  /** Adds a ride or show missing from the list (manual mode or incomplete feed). */
  addCustomPlace(name: string, kind: 'ride' | 'show', durationMin: number): string | null {
    const clean = name.trim().replace(/\s+/g, ' ');
    if (clean.length < 2 || clean.length > 80 || !Number.isInteger(durationMin) || durationMin < 1 || durationMin > 180) return null;
    const custom = this.state.persisted.custom;
    if (custom.length >= 200) return null;
    const id = `custom-${this.deps.realNow().toString(36)}${custom.length.toString(36)}`;
    const entry: CustomPlace = { dest: this.def.id, id, name: clean, kind, durationMin };
    this.persist({ custom: [...custom, entry] });
    const park = this.state.resort.parks[0];
    if (park) {
      const catalog = new Map(this.state.catalog);
      for (const p of customPlaces([entry], this.def.id, park)) catalog.set(p.id, p);
      this.set({ catalog });
    }
    if (this.state.data.mode === 'manual') this.manualTick(true);
    else this.recompute();
    return id;
  }

  /**
   * Estimated mode: a place without session (labyrinth, garden) marked « visite libre » is
   * planned like a ride; unmarked, it is a show again. Sessions picked for it are dropped.
   */
  setFreeVisit(id: string, on: boolean, length?: number): boolean {
    const place = this.state.catalog.get(id);
    if (this.def.live || !place || place.kind !== (on ? 'show' : 'ride')) return false;
    // A place the visitor added keeps the length they gave; others get a typical visit.
    const durationMin = length ?? (id.startsWith('custom-') ? place.durationMin : FREE_VISIT_MIN);
    if (!Number.isInteger(durationMin) || durationMin < 5 || durationMin > 180) return false;
    const others = this.state.persisted.freeVisits.filter((v) => !(v.dest === this.def.id && v.id === id));
    if (on && others.length >= MAX_FREE_VISITS) return false;
    const freeVisits = on ? [...others, { dest: this.def.id, id, durationMin }] : others;
    const day = this.state.persisted.day;
    this.persist({ freeVisits, day: { ...day, shows: day.shows.filter((x) => x.showId !== id), manualShowtimes: on ? Object.fromEntries(Object.entries(day.manualShowtimes).filter(([k]) => k !== id)) : day.manualShowtimes } });
    this.set({ catalog: withFreeVisits(this.state.catalog, freeVisits, this.def.id, on ? undefined : id) });
    if (this.state.data.mode === 'manual') this.manualTick(true);
    else this.recompute();
    return true;
  }

  removeCustomPlace(id: string): void {
    if (!id.startsWith('custom-')) return;
    const catalog = new Map(this.state.catalog);
    catalog.delete(id);
    this.persist({ custom: this.state.persisted.custom.filter((c) => c.id !== id), wishes: this.state.persisted.wishes.filter(([w]) => w !== id) });
    this.set({ catalog });
    if (this.state.data.mode === 'manual') this.manualTick(true);
    else this.recompute();
  }

  /** Manual mode: a show session read on the day's programme. */
  addManualShowtime(showId: string, start: number): boolean {
    const now = this.state.now;
    if (this.state.catalog.get(showId)?.kind !== 'show' || !Number.isFinite(start) || parkDateKey(start) !== parkDateKey(now)) return false;
    const list = this.state.persisted.day.manualShowtimes[showId] ?? [];
    if (list.includes(start) || list.length >= 20) return list.includes(start);
    this.patchDay({ manualShowtimes: { ...this.state.persisted.day.manualShowtimes, [showId]: [...list, start].sort((a, b) => a - b) } });
    this.manualTick(true);
    return true;
  }

  removeManualShowtime(showId: string, start: number): void {
    const list = (this.state.persisted.day.manualShowtimes[showId] ?? []).filter((t) => t !== start);
    const manualShowtimes = { ...this.state.persisted.day.manualShowtimes, [showId]: list };
    this.patchDay({ manualShowtimes, shows: this.state.persisted.day.shows.filter((s) => !(s.showId === showId && s.start === start)) });
    this.manualTick(true);
  }

  /** Manual mode: the day's opening hours (minutes after midnight). */
  setManualHours(openMin: number, closeMin: number): boolean {
    if (!Number.isInteger(openMin) || !Number.isInteger(closeMin) || openMin < 6 * 60 || closeMin > 24 * 60 || closeMin <= openMin + 60) return false;
    const now = this.state.now;
    this.patchDay({ manualHours: { open: parkWallTime(now, openMin), close: parkWallTime(now, closeMin) } });
    this.manualTick(true);
    return true;
  }

  /**
   * Manual mode: what the visitor confirmed from a pasted programme, applied in one go.
   * Every value is checked again here (the selection comes from the UI). Returns the number
   * of entries applied, or null outside manual mode.
   */
  importProgramme(sel: ProgrammeSelection): number | null {
    if (this.state.data.mode !== 'manual') return null;
    const now = this.state.now;
    const today = parkDateKey(now);
    const day = this.state.persisted.day;
    const catalog = new Map(this.state.catalog);
    const kindOf = (id: string) => catalog.get(id)?.kind;
    const validMinute = (t: number) => Number.isInteger(t) && t >= 0 && t < 24 * 60;
    const showtimes: Record<string, readonly number[]> = { ...day.manualShowtimes };
    let applied = 0;

    const addTimes = (id: string, times: readonly number[]) => {
      const list = new Set(showtimes[id] ?? []);
      for (const t of times) {
        if (!validMinute(t) || list.size >= 20) continue;
        const start = parkWallTime(now, t);
        if (parkDateKey(start) !== today || list.has(start)) continue;
        list.add(start);
        applied++;
      }
      showtimes[id] = [...list].sort((a, b) => a - b);
    };

    for (const s of sel.shows.slice(0, 200)) if (kindOf(s.id) === 'show') addTimes(s.id, s.times);

    let custom = this.state.persisted.custom;
    const park = this.state.resort.parks[0];
    const base = this.deps.realNow().toString(36);
    for (const n of sel.newShows.slice(0, 30)) {
      const name = n.name.trim().replace(/\s+/g, ' ');
      if (!park || name.length < 2 || name.length > 80 || custom.length >= 200 || !n.times.some(validMinute)) continue;
      const entry: CustomPlace = { dest: this.def.id, id: `custom-${base}${custom.length.toString(36)}`, name, kind: 'show', durationMin: 30 };
      custom = [...custom, entry];
      for (const p of customPlaces([entry], this.def.id, park)) catalog.set(p.id, p);
      applied++;
      addTimes(entry.id, n.times);
    }

    const manualWaits: Record<string, number> = { ...day.manualWaits };
    for (const w of sel.waits.slice(0, 300)) {
      if (kindOf(w.id) !== 'ride' || !Number.isInteger(w.min) || w.min < 0 || w.min > 300) continue;
      manualWaits[w.id] = w.min;
      applied++;
    }

    const closedReports: Record<string, number> = { ...day.closedReports };
    for (const id of sel.closed.slice(0, 300)) {
      if (kindOf(id) !== 'ride') continue;
      closedReports[id] = now + CLOSED_REPORT_MS;
      delete manualWaits[id];
      applied++;
    }

    let manualHours = day.manualHours;
    const h = sel.hours;
    if (h && Number.isInteger(h.open) && Number.isInteger(h.close) && h.open >= 6 * 60 && h.close <= 24 * 60 && h.close > h.open + 60) {
      manualHours = { open: parkWallTime(now, h.open), close: parkWallTime(now, h.close) };
      applied++;
    }

    if (applied === 0) return 0;
    this.persist({ custom, day: { ...day, manualShowtimes: showtimes, manualWaits, closedReports, manualHours } });
    this.set({ catalog });
    this.manualTick(true);
    return applied;
  }

  /** Days that can be prepared: published opening days, else the next two weeks (usual hours). */
  prepDays(): PrepDay[] {
    const now = this.state.now;
    const today = parkDateKey(now);
    const known = this.state.openings.filter((o) => o.dateKey > today || (o.dateKey === today && Object.values(o.hours).some((h) => h && now < h.open)));
    if (known.length > 0) return known.slice(0, 30).map((o) => ({ dateKey: o.dateKey, published: true }));
    const out: PrepDay[] = [];
    for (let i = 1; i <= 14; i++) out.push({ dateKey: parkDateKey(dateRef(today) + i * 24 * 60 * MINUTE), published: false });
    return out;
  }

  /** Asks the map to open on a place or service point (null: done). */
  setMapFocus(id: string | null): void {
    const group = id?.startsWith('grp:') && this.state.persisted.day.groups.some((g) => `grp:${g.name}` === id);
    if (id !== null && !group && !this.state.catalog.has(id) && !this.state.pois.some((p) => p.id === id)) return;
    this.set({ mapFocus: id });
  }

  /** Nearest service points of a kind, by walking time from the group. */
  nearest(kind: Poi['kind'], count = 3): Array<{ readonly poi: Poi; readonly min: number }> {
    return this.state.pois
      .filter((p) => p.kind === kind)
      .map((poi) => ({ poi, min: this.walkMinutesTo(poi) }))
      .sort((a, b) => a.min - b.min)
      .slice(0, count);
  }

  /** Chooses the day Ma liste is prepared for (null: today). */
  setListDay(dateKey: string | null): void {
    if (dateKey !== null && !this.visitOn(dateKey)) return;
    this.set({ listDay: dateKey === this.realDay() ? null : dateKey });
  }

  /** Chooses the day shown by the Plan screen (null: today, live). */
  setPrepDate(dateKey: string | null): void {
    if (dateKey !== null && !/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return;
    this.set({ prepDate: dateKey });
  }

  /**
   * Plan of a day to come, from the gates at opening, with typical waits. Pure preview: the
   * day in progress (done, skipped, position, meals taken) is neither read nor changed.
   */
  async forecast(dateKey: string, opts: { readonly startPark?: ParkId | null; readonly from?: SimStart | null } = {}): Promise<Forecast | null> {
    const { persisted, catalog, resort } = this.state;
    const profile = persisted.profile;
    if (!profile || !/^\d{4}-\d{2}-\d{2}$/.test(dateKey) || resort.parks.length === 0) return null;
    const opening = this.state.openings.find((o) => o.dateKey === dateKey) ?? null;
    // A prepared day: its parks only, its share of the list, its sessions.
    const planned = this.visitOn(dateKey);
    const parks = planned ? this.dayParks(planned) : resort.parks;
    const parkIds = new Set(parks.map((p) => p.id));
    const raw = forecastSnapshot(this.def, catalog, parks, dateKey, opening?.hours ?? null);
    const dayStart = dateRef(dateKey);
    const showtimes: Record<string, number[]> = {};
    for (const place of catalog.values()) {
      if (place.kind !== 'show' || !parkIds.has(place.park)) continue;
      const { usual, typed } = this.daySessions(dateKey, place.id);
      const times = [...usual, ...typed].sort((a, b) => a - b).map((m) => parkWallTime(dayStart, m));
      if (times.length > 0) showtimes[place.id] = times;
    }
    const base: LiveSnapshot = { ...raw, parks: raw.parks.filter((p) => parkIds.has(p.id)), hours: Object.fromEntries(Object.entries(raw.hours).filter(([id]) => parkIds.has(id))), showtimes };
    const startId = opts.startPark ?? this.plannedStartPark(dateKey) ?? profile.startPark;
    const park = base.parks.find((p) => p.id === startId) ?? base.parks[0];
    if (!park) return null;
    const shows = Object.entries(planned?.shows ?? {})
      .filter(([id]) => catalog.get(id)?.kind === 'show')
      .map(([showId, m]) => ({ showId, start: parkWallTime(dayStart, m) }));
    // A simulation from a place, at a time of day: the plan starts there and then.
    const from = opts.from ? this.simStart(dateKey, opts.from, base) : null;
    if (opts.from && !from) return null;
    const snapshot = from ? { ...base, fetchedAt: from.at } : base;
    const emhAccess = profile.emhAccess && this.def.features.emh;
    const input: PlanInput = {
      now: snapshot.fetchedAt,
      position: from ? from.position : { ...park.entrance, park: park.id },
      positionKey: from ? from.key : `gate-${park.id}`,
      catalog,
      snapshot,
      profile: { ...profile, easyAccess: profile.easyAccess && this.def.features.easyAccess, emhAccess },
      wishes: this.wishesOn(dateKey),
      repeats: new Map(Object.entries(persisted.repeats)),
      shows,
      paBookings: [],
      done: new Set(),
      lunchDone: false,
      dinnerDone: false,
      mealPlaces: this.state.pois.filter((p) => (p.kind === 'food' || p.kind === 'picnic') && (parkIds.has(p.park) || p.outside)),
      // Same places as today, without today's table reservations.
      mealPicks: Object.fromEntries(Object.entries(persisted.day.meals).map(([slot, pick]) => [slot, { ...pick, reservationAt: null }])),
      reentryMin: this.def.dining.reentryMin,
      corrections: {},
      easyAccessReservation: null,
      typicalPeak: this.def.id === 'dlp' ? DLP_PEAKS : undefined,
      curves: curvesFor(this.state.waitModel, dateKey),
      leaveAt: profile.leaveAtMin === null ? null : parkWallTime(snapshot.fetchedAt, profile.leaveAtMin),
      firstPark: from || parks.length < 2 ? null : park.id,
    };
    const plan = await (this.deps.planner ? this.deps.planner.plan(input).catch(() => computePlan({ ...input, network: this.network() })) : Promise.resolve(computePlan({ ...input, network: this.network() })));
    const startPark = from ? from.position.park : park.id;
    return { dateKey, published: opening !== null, snapshot, plan, arriveBy: from ? null : arrivalAdvice(snapshot, emhAccess), startPark, from: from ? { label: from.label, at: from.at } : null, switches: parkSwitches(plan.steps) };
  }

  /** Places a simulation can start from: each park's gates, then the attractions and shows. */
  simStarts(): Array<{ readonly key: string; readonly label: string }> {
    const gates = this.state.resort.parks.map((p) => ({ key: `gate-${p.id}`, label: `Entrée de ${p.name}` }));
    const places = [...this.state.catalog.values()]
      .filter((p) => p.kind === 'ride' || p.kind === 'show')
      .map((p) => ({ key: p.id, label: p.name }))
      .sort((a, b) => a.label.localeCompare(b.label, 'fr'));
    return [...gates, ...places];
  }

  /** Resolves a simulation start; null when the place is unknown or the park closed then. */
  private simStart(dateKey: string, from: SimStart, snapshot: LiveSnapshot): { position: Position; key: string; label: string; at: number } | null {
    if (!Number.isInteger(from.atMin) || from.atMin < 0 || from.atMin >= 24 * 60) return null;
    const at = parkWallTime(dateRef(dateKey), from.atMin);
    const gate = this.state.resort.parks.find((p) => `gate-${p.id}` === from.key);
    const place = gate ? null : this.state.catalog.get(from.key);
    const position: Position | null = gate ? { ...gate.entrance, park: gate.id } : place ? { lat: place.lat, lon: place.lon, park: place.park } : null;
    if (!position) return null;
    const hours = snapshot.hours[position.park];
    if (!hours || at >= hours.close) return null;
    return { position, key: gate ? from.key : `sim-${from.key}`, label: gate ? `Entrée de ${gate.name}` : place!.name, at: Math.max(at, hours.open) };
  }

  /**
   * Several parks: which one to start with. Each start is planned over the whole day; the one
   * that fits the most « incontournables », then the most rides, then the least waiting, wins.
   */
  async startAdvice(dateKey: string): Promise<StartAdvice | null> {
    const planned = this.visitOn(dateKey);
    const parks = planned ? this.dayParks(planned) : this.state.resort.parks;
    if (parks.length < 2) return null;
    const options: Array<StartAdvice['options'][number]> = [];
    for (const p of parks) {
      const f = await this.forecast(dateKey, { startPark: p.id });
      if (!f || !f.snapshot.hours[p.id]) continue;
      const t = f.plan.totals;
      options.push({ park: p.id, mustPlanned: t.mustPlanned, mustTotal: t.mustTotal, rides: f.plan.steps.filter((x) => x.kind === 'ride').length, waitMin: t.waitMin, endAt: f.plan.steps.at(-1)?.endAt ?? null });
    }
    // A single park open that day: nothing to choose.
    if (options.length < 2) return null;
    const ranked = [...options].sort((a, b) => b.mustPlanned - a.mustPlanned || b.rides - a.rides || a.waitMin - b.waitMin || (a.endAt ?? 0) - (b.endAt ?? 0));
    return { advised: ranked[0]!.park, options: ranked };
  }

  // ---- the visitor's notes ------------------------------------------------------

  /** The visitor's note on a place (advice read before the visit), or null. */
  noteOf(placeId: string): string | null {
    return this.state.persisted.notes[this.def.id]?.[placeId] ?? null;
  }

  /** Saves (or, empty, removes) the note on a place; it stays on the phone. */
  setNote(placeId: string, text: string): void {
    if (!this.state.catalog.has(placeId)) return;
    const mine = { ...(this.state.persisted.notes[this.def.id] ?? {}) };
    const clean = cleanNote(text);
    if (clean) mine[placeId] = clean;
    else delete mine[placeId];
    this.persist({ notes: { ...this.state.persisted.notes, [this.def.id]: mine } });
  }

  // ---- historique des attentes ---------------------------------------------------

  /**
   * The park's wait model (usual wait of each ride by day type and half-hour): device copy of
   * less than a week, else the one the site serves, else an older device copy. None: the
   * generic day curve is used, as before.
   */
  async loadWaitModel(): Promise<void> {
    const def = this.def;
    const now = this.deps.realNow();
    const key = `${WAIT_MODEL_PREFIX}${def.id}`;
    let cached: WaitModel | null = null;
    let fetchedAt = 0;
    try {
      const raw = this.deps.storage.getItem(key);
      if (raw && raw.length < 2_000_000) {
        const box = JSON.parse(raw) as { fetchedAt?: unknown; model?: unknown };
        cached = parseWaitModel(box.model, def.id, now);
        fetchedAt = typeof box.fetchedAt === 'number' ? box.fetchedAt : 0;
      }
    } catch {
      cached = null;
    }
    let model = cached;
    if ((!cached || now - fetchedAt > WAIT_MODEL_REFRESH_MS) && this.deps.fetchFn && __PWA__) {
      const site = await fetchWaitModel(this.deps.fetchFn, def.id, now);
      if (site && (!cached || site.updatedAt >= cached.updatedAt)) {
        model = site;
        try {
          this.deps.storage.setItem(key, JSON.stringify({ fetchedAt: now, model: site }));
        } catch {
          // Storage full or blocked: this session only.
        }
      }
    }
    if (def.id !== this.def.id) return; // destination changed meanwhile
    this.set({ waitModel: model });
    if (model) this.recompute();
  }

  // ---- prepared days ----------------------------------------------------------

  /** The visitor's calendar day (a visit is a real day, whatever the demo clock shows). */
  realDay(): string {
    return parkDateKey(this.deps.realNow());
  }

  /** Days prepared for this destination, from today on, by date. */
  plannedDays(): PlannedVisit[] {
    const today = this.realDay();
    return this.state.persisted.visits.filter((v) => v.dest === this.def.id && v.dateKey >= today);
  }

  /** The prepared day of this destination on `dateKey`, if any. */
  visitOn(dateKey: string): PlannedVisit | null {
    return this.plannedDays().find((v) => v.dateKey === dateKey) ?? null;
  }

  /** Parks visited on a prepared day (all of the destination's when none was chosen). */
  dayParks(v: PlannedVisit): ParkInfo[] {
    const all = this.state.resort.parks;
    const chosen = all.filter((p) => v.parks.includes(p.id));
    return chosen.length > 0 ? chosen : [...all];
  }

  /** Park the prepared day starts with (chosen, else advised), or null. */
  plannedStartPark(dateKey: string): ParkId | null {
    const v = this.visitOn(dateKey);
    if (!v) return null;
    const parks = this.dayParks(v);
    const id = v.startPark ?? v.advised;
    return id && parks.some((p) => p.id === id) ? id : parks.length === 1 ? parks[0]!.id : null;
  }

  /**
   * Prepared days a place is planned on: those visiting its park; the first of them unless the
   * visitor moved it to another one, or to every one (« Chaque jour »).
   */
  daysOf(placeId: string): { readonly options: readonly PlannedVisit[]; readonly chosen: string | null } {
    const place = this.state.catalog.get(placeId);
    const options = place ? this.plannedDays().filter((v) => this.dayParks(v).some((p) => p.id === place.park)) : [];
    const set = this.state.persisted.dayOf[this.def.id]?.[placeId] ?? null;
    const chosen = set === '*' || options.some((v) => v.dateKey === set) ? set : (options[0]?.dateKey ?? null);
    return { options, chosen };
  }

  /** Moves a wished place to another prepared day of its park, or to every one ('*'). */
  setDayOf(placeId: string, day: string): void {
    const { options } = this.daysOf(placeId);
    if (day !== '*' && !options.some((v) => v.dateKey === day)) return;
    const dayOf = { ...this.state.persisted.dayOf, [this.def.id]: { ...(this.state.persisted.dayOf[this.def.id] ?? {}), [placeId]: day } };
    this.persist({ dayOf });
    if (day === '*' || day === this.realDay()) this.recompute();
  }

  /** What the group wants to do on a day: everything, unless the day is prepared (its parks, its share). */
  private wishesOn(dateKey: string, list: ReadonlyArray<readonly [string, Priority]> = this.state.persisted.wishes): Map<string, Priority> {
    const out = new Map<string, Priority>(list);
    if (!this.visitOn(dateKey)) return out;
    for (const id of [...out.keys()]) {
      const { chosen } = this.daysOf(id);
      if (chosen !== '*' && chosen !== dateKey) out.delete(id);
    }
    return out;
  }

  /** Adds a day to prepare (with its parks; none: every park), or changes its parks. */
  planDay(dateKey: string, parks: readonly ParkId[] = []): boolean {
    const known = parks.filter((id) => this.state.resort.parks.some((p) => p.id === id));
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey) || dateKey < this.realDay()) return false;
    const all = known.length === 0 || known.length === this.state.resort.parks.length ? [] : [...new Set(known)];
    const visits = [...this.state.persisted.visits];
    const i = visits.findIndex((v) => v.dest === this.def.id && v.dateKey === dateKey);
    if (i >= 0) {
      const v = visits[i]!;
      // A start park outside the day's parks is forgotten; the advice is worked out again.
      const keep = (id: string | null) => (id !== null && (all.length === 0 || all.includes(id)) ? id : null);
      visits[i] = { ...v, parks: all, startPark: keep(v.startPark), advised: keep(v.advised) };
    } else {
      if (visits.length >= MAX_VISITS) return false;
      visits.push({ dest: this.def.id, dateKey, startPark: null, advised: null, started: false, parks: all, shows: {}, sessions: {}, applied: false, style: null });
    }
    this.persist({ visits: visits.sort((a, b) => a.dateKey.localeCompare(b.dateKey)) });
    if (dateKey === this.realDay()) this.recompute();
    return true;
  }

  /** Programs the start of a day (adding the day if needed); `startPark` null: follow the advice. */
  programVisit(dateKey: string, startPark: ParkId | null, advised: ParkId | null): void {
    const known = (id: ParkId | null) => id === null || this.state.resort.parks.some((p) => p.id === id);
    if (!known(startPark) || !known(advised)) return;
    if (!this.visitOn(dateKey) && !this.planDay(dateKey)) return;
    this.patchVisit(dateKey, (v) => ({ ...v, startPark, advised }));
    if (dateKey === this.realDay()) this.recompute();
  }

  /** Forgets a prepared day (what was moved to it goes back to the first day of its park). */
  cancelVisit(dateKey: string): void {
    this.persist({ visits: this.state.persisted.visits.filter((v) => !(v.dest === this.def.id && v.dateKey === dateKey)) });
    // The list and the plan no longer show a day that is gone.
    if (this.state.listDay === dateKey) this.set({ listDay: null });
    if (dateKey === this.realDay()) {
      this.set({ arrivalAt: null });
      this.recompute();
    }
  }

  private patchVisit(dateKey: string, f: (v: PlannedVisit) => PlannedVisit): void {
    this.persist({ visits: this.state.persisted.visits.map((v) => (v.dest === this.def.id && v.dateKey === dateKey ? f(v) : v)) });
  }

  /** Today's prepared day, waiting for « On commence ». */
  visitWaiting(): PlannedVisit | null {
    const v = this.visitOn(this.realDay());
    // Prepared on the day itself, once the visit is under way: nothing to start (and the
    // group's position must not jump back to the gates).
    if (v && !v.started && this.state.persisted.day.done.length > 0) return null;
    return v && !v.started ? v : null;
  }

  /**
   * « On commence » at the entrance: the group starts with `parkId` (default: the park chosen or
   * advised), from its gates, and the day runs live.
   */
  startVisit(parkId?: ParkId): void {
    const v = this.visitWaiting();
    const profile = this.state.persisted.profile;
    if (!v || !profile) return;
    const id = parkId ?? this.plannedStartPark(v.dateKey) ?? profile.startPark;
    const park = this.dayParks(v).find((p) => p.id === id);
    if (!park) return;
    const at = this.state.gps && this.state.gps.park === park.id ? { ...this.state.gps, key: 'gps' } : { ...park.entrance, park: park.id, key: `gate-${park.id}` };
    this.patchVisit(v.dateKey, (x) => ({ ...x, startPark: park.id, started: true }));
    this.persist({ profile: { ...profile, startPark: park.id } });
    this.patchDay({ position: at });
    this.set({ arrivalAt: null });
    this.pushAlert(`visit-start:${v.dateKey}`, 'info', `C’est parti : la visite commence par ${park.name}. Le plan suit maintenant les attentes en direct.`);
    this.recompute();
  }

  /** Before « On commence »: the phone near a park's gates is noticed (position kept on the phone). */
  private noticeArrival(point: { lat: number; lon: number }): void {
    const v = this.visitWaiting();
    if (!v) return;
    // The nearest gates (two parks' gates may face each other), when close enough.
    const near = this.dayParks(v).sort((a, b) => haversineM(point, a.entrance) - haversineM(point, b.entrance)).find((p) => haversineM(point, p.entrance) <= ARRIVAL_RADIUS_M);
    if (near && this.state.arrivalAt !== near.id) {
      this.set({ arrivalAt: near.id });
      this.pushAlert(`visit-arrival:${v.dateKey}`, 'info', `Vous êtes à l’entrée de ${near.name} : on commence la visite ?`, true);
    }
  }

  // ---- profils de visite --------------------------------------------------------

  /** Wishes a prepared day (or, without one, the whole list) is made of. */
  private wishesInScope(dateKey: string | null): Array<readonly [string, Priority]> {
    const all = this.state.persisted.wishes;
    if (dateKey === null || !this.visitOn(dateKey)) return [...all];
    return all.filter(([id]) => this.daysOf(id).chosen === dateKey);
  }

  /**
   * What a profil de visite would make of the list of a prepared day (null: the whole list):
   * what it adds, and what « Remplacer » takes out. Settings are advised apart (form).
   */
  styleProposal(style: VisitStyle, dateKey: string | null, smallestHeightCm: number | null = this.state.persisted.profile?.smallestHeightCm ?? null): { must: Place[]; nice: Place[]; removed: Place[]; notes: readonly string[] } {
    const v = dateKey === null ? null : this.visitOn(dateKey);
    const parks = new Set((v ? this.dayParks(v) : this.state.resort.parks).map((p) => p.id));
    const places = [...this.state.catalog.values()].filter((p) => parks.has(p.park) && !p.id.startsWith('custom-'));
    const snap = this.state.snapshot;
    const waits: Record<string, number> = {};
    if (snap && snap.source === 'live') for (const [id, a] of Object.entries(snap.attractions)) if (a.standby !== null && a.status === 'OPERATING') waits[id] = a.standby;
    const p = proposeStyle(style, { places, smallestHeightCm, waits });
    const keep = new Set([...p.must, ...p.nice].map((x) => x.id));
    const removed = this.wishesInScope(dateKey)
      .map(([id]) => this.state.catalog.get(id))
      .filter((x): x is Place => x !== undefined && !keep.has(x.id));
    return { must: [...p.must], nice: [...p.nice], removed, notes: p.notes };
  }

  /**
   * Applies a profil de visite to a prepared day (null: the whole list): « replace » takes out
   * the day's other wishes, « add » keeps them. A place already planned on another day of its
   * park is then planned every day; a new one goes to this day.
   */
  applyStyle(style: VisitStyle, dateKey: string | null, mode: 'replace' | 'add', smallestHeightCm?: number | null): number {
    const v = dateKey === null ? null : this.visitOn(dateKey);
    const prop = this.styleProposal(style, v ? v.dateKey : null, smallestHeightCm);
    const out = new Set(mode === 'replace' ? prop.removed.map((x) => x.id) : []);
    const wishes = new Map<string, Priority>(this.state.persisted.wishes.filter(([id]) => !out.has(id)));
    const dayOf = { ...(this.state.persisted.dayOf[this.def.id] ?? {}) };
    for (const id of out) if (dayOf[id] !== undefined) delete dayOf[id];
    const wanted = proposalWishes({ must: prop.must, nice: prop.nice, notes: [] });
    for (const [id, priority] of wanted) {
      const before = wishes.get(id);
      if (v && this.daysOf(id).options.length > 1) dayOf[id] = before !== undefined && this.daysOf(id).chosen !== v.dateKey ? '*' : v.dateKey;
      wishes.set(id, before === 'must' ? 'must' : priority);
    }
    this.persist({ wishes: [...wishes], dayOf: { ...this.state.persisted.dayOf, [this.def.id]: dayOf } });
    if (v) this.patchVisit(v.dateKey, (x) => ({ ...x, style }));
    this.recompute();
    return wanted.length;
  }

  // ---- show sessions, today and days to come ------------------------------------

  /** Sessions seen in today's live feed become the « séances habituelles » of the days to come. */
  private recordSeenShows(snap: LiveSnapshot): void {
    if (snap.source !== 'live') return;
    const today = parkDateKey(snap.fetchedAt);
    const mine = this.state.persisted.seenShows[this.def.id] ?? {};
    const next: Record<string, { readonly dateKey: string; readonly mins: readonly number[] }> = { ...mine };
    let changed = false;
    for (const [id, times] of Object.entries(snap.showtimes)) {
      const mins = [...new Set(times.filter((t) => parkDateKey(t) === today).map((t) => parkMinutesOfDay(t)))].sort((a, b) => a - b).slice(0, MAX_SESSIONS);
      if (mins.length === 0) continue;
      const old = mine[id];
      if (old && old.dateKey === today && old.mins.join() === mins.join()) continue;
      next[id] = { dateKey: today, mins };
      changed = true;
    }
    if (changed) this.persist({ seenShows: { ...this.state.persisted.seenShows, [this.def.id]: next } });
  }

  /**
   * Sessions of a show on a day to come (minutes of the day): those the visitor typed for that
   * day, and the usual ones (seen in the feed these last days, or the demonstration's).
   */
  daySessions(dateKey: string, showId: string): { readonly usual: readonly number[]; readonly typed: readonly number[] } {
    const typed = this.visitOn(dateKey)?.sessions[showId] ?? [];
    let usual: readonly number[] = this.state.persisted.seenShows[this.def.id]?.[showId]?.mins ?? [];
    if (this.state.data.mode === 'demo') usual = (this.state.snapshot?.showtimes[showId] ?? []).map((t) => parkMinutesOfDay(t));
    return { usual: usual.filter((m) => !typed.includes(m)), typed };
  }

  /** Adds (or removes) a session read on the programme or the official app, for a prepared day. */
  setDaySession(dateKey: string, showId: string, atMin: number, on: boolean): boolean {
    const v = this.visitOn(dateKey);
    if (!v || this.state.catalog.get(showId)?.kind !== 'show' || !Number.isInteger(atMin) || atMin < 0 || atMin >= 24 * 60) return false;
    const list = (v.sessions[showId] ?? []).filter((m) => m !== atMin);
    if (on) {
      if (list.length >= MAX_SESSIONS) return false;
      list.push(atMin);
    }
    const sessions = { ...v.sessions, [showId]: list.sort((a, b) => a - b) };
    if (list.length === 0) delete sessions[showId];
    const shows = { ...v.shows };
    if (!on && shows[showId] === atMin) delete shows[showId];
    this.patchVisit(dateKey, (x) => ({ ...x, sessions, shows }));
    return true;
  }

  /**
   * How the group wants to see a show on a day: not at all, at the session the plan finds best,
   * or at a session it imposes (minute of the day). `dateKey` null: today, as it goes.
   */
  showChoice(showId: string, dateKey: string | null): 'none' | 'best' | number {
    // « Au meilleur moment » on that day only if the show is planned on it (prepared days).
    const day = dateKey ?? this.realDay();
    const chosen = this.visitOn(day) ? this.daysOf(showId).chosen : null;
    const wished = this.state.persisted.wishes.some(([id]) => id === showId) && (chosen === null || chosen === day || chosen === '*');
    if (dateKey === null) {
      const pick = this.state.persisted.day.shows.find((x) => x.showId === showId);
      return pick ? pick.start : wished ? 'best' : 'none';
    }
    const at = this.visitOn(dateKey)?.shows[showId];
    return at !== undefined ? at : wished ? 'best' : 'none';
  }

  setShowChoice(showId: string, dateKey: string | null, choice: 'none' | 'best' | number): void {
    if (this.state.catalog.get(showId)?.kind !== 'show') return;
    const v = dateKey === null ? null : this.visitOn(dateKey);
    if (dateKey !== null && !v) return;
    if (typeof choice === 'number') {
      if (v) {
        const { usual, typed } = this.daySessions(v.dateKey, showId);
        if (!usual.includes(choice) && !typed.includes(choice)) return;
        this.patchVisit(v.dateKey, (x) => ({ ...x, shows: { ...x.shows, [showId]: choice } }));
      } else {
        if (!(this.state.snapshot?.showtimes[showId] ?? []).includes(choice)) return;
        this.pickShow(showId, choice);
      }
      // A session is imposed that day: the show is no longer left to the plan, unless another
      // prepared day still counts on it.
      if (this.state.persisted.wishes.some(([id]) => id === showId) && !this.plannedElsewhere(showId, dateKey)) this.setWish(showId, null);
      return;
    }
    if (v) {
      const shows = { ...v.shows };
      delete shows[showId];
      this.patchVisit(v.dateKey, (x) => ({ ...x, shows }));
    } else if (this.state.persisted.day.shows.some((x) => x.showId === showId)) {
      this.pickShow(showId, null);
    }
    const wished = this.state.persisted.wishes.some(([id]) => id === showId);
    const day = dateKey ?? this.realDay();
    const { options, chosen } = this.daysOf(showId);
    const prepared = this.visitOn(day) !== null && options.length > 1;
    if (choice === 'best') {
      if (!wished) this.setWish(showId, 'must');
      // Several prepared days visit its park: the show goes to this one.
      if (prepared && chosen !== day && chosen !== '*') this.setDayOf(showId, day);
    } else if (wished) {
      // Not that day: other prepared days keep it.
      if (prepared && chosen === '*') this.setDayOf(showId, options.find((v) => v.dateKey !== day)!.dateKey);
      else if (!prepared || chosen === day) this.setWish(showId, null);
    }
    this.recompute();
  }

  /** Another prepared day than `dateKey` (null: today) counts on a show left to the plan. */
  private plannedElsewhere(showId: string, dateKey: string | null): boolean {
    const day = dateKey ?? this.realDay();
    const { options, chosen } = this.daysOf(showId);
    return options.some((v) => v.dateKey !== day) && chosen !== day;
  }

  /**
   * On a prepared day, once the day's sessions are known: each imposed session is matched to a
   * real one (a few minutes off is the same session); a session that does not exist that day
   * leaves the show to the plan, and says so. Sessions typed ahead go to the day (estimated mode).
   * True when the day's own sessions changed (estimated mode: the snapshot is built again).
   */
  private applyPlannedDay(snap: LiveSnapshot): boolean {
    const v = this.visitOn(this.realDay());
    if (!v || v.applied || parkDateKey(snap.fetchedAt) !== v.dateKey) return false;
    const day = this.state.persisted.day;
    let manual = day.manualShowtimes;
    let rebuilt = false;
    if (this.state.data.mode === 'manual') {
      const next: Record<string, readonly number[]> = { ...manual };
      for (const [id, mins] of Object.entries(v.sessions)) {
        const merged = [...new Set([...(next[id] ?? []), ...mins.map((m) => parkWallTime(snap.fetchedAt, m))])].sort((a, b) => a - b);
        if (merged.length !== (next[id] ?? []).length) {
          next[id] = merged;
          rebuilt = true;
        }
      }
      manual = next;
    } else if (Object.keys(v.shows).length > 0 && Object.keys(snap.showtimes).length === 0) {
      return false; // sessions not published yet: try again with the next data
    }
    const shows = [...day.shows];
    const wishes = [...this.state.persisted.wishes];
    for (const [id, atMin] of Object.entries(v.shows)) {
      const show = this.state.catalog.get(id);
      if (!show || show.kind !== 'show' || shows.some((x) => x.showId === id)) continue;
      const sessions = this.state.data.mode === 'manual' ? (manual[id] ?? []) : (snap.showtimes[id] ?? []);
      const match = sessions.find((t) => Math.abs(parkMinutesOfDay(t) - atMin) <= SESSION_MATCH_MIN);
      if (match !== undefined) {
        shows.push({ showId: id, start: match });
        continue;
      }
      if (!wishes.some(([w]) => w === id)) wishes.push([id, 'must']);
      this.pushAlert(`visit-session:${v.dateKey}:${id}`, 'warn', `${show.name} : pas de séance à ${formatHM(parkWallTime(snap.fetchedAt, atMin))} aujourd’hui. Le plan choisit la meilleure séance ; vous pouvez en imposer une dans Ma liste.`);
    }
    this.patchVisit(v.dateKey, (x) => ({ ...x, applied: true }));
    this.persist({ wishes, day: { ...this.state.persisted.day, shows, manualShowtimes: manual } });
    if (rebuilt) this.manualTick(true);
    return rebuilt;
  }

  /** Downloads what a visit needs without network (walkways, services); true when ready. */
  async prepareOffline(): Promise<{ readonly paths: boolean; readonly list: boolean }> {
    if (this.state.osm.status !== 'ok' && !this.osmLoading) {
      this.osmRetryAt = null;
      await this.loadOsm();
    }
    const cache = this.state.persisted.catalogCache;
    const list = this.def.parks.length > 0 || (cache !== null && cache.dest === this.def.id && cache.places.length > 0);
    return { paths: this.state.osm.status === 'ok', list };
  }

  /**
   * Right to erasure: removes everything this app keeps on the device (profile, lists, day,
   * cached park data). The caller reloads the page afterwards.
   */
  forgetAll(): void {
    const keys = [STORAGE_KEY, GESTURE_KEY, LIST_FOLDS_KEY, SCORES_KEY, VISITOR_FACTS_KEY, FEED_FACTS_KEY, ...DESTINATIONS.map((d) => `${OSM_CACHE_PREFIX}${d.id}`), ...DESTINATIONS.map((d) => `${WAIT_MODEL_PREFIX}${d.id}`), 'parcpilote:osm:v2', 'parcpilote:osm'];
    for (const k of keys) {
      try {
        this.deps.storage.removeItem(k);
      } catch {
        // already gone, or storage blocked
      }
    }
  }

  resetDay(): void {
    this.firedAlerts.clear();
    this.persist({ day: emptyDay(this.state.now) });
    this.set({ alerts: [], forcedNextId: null, plan: null, planPending: false });
    this.recompute();
  }

  setReminders(reminders: boolean): void {
    this.persist({ settings: { ...this.state.persisted.settings, reminders } });
  }

  // ---- list shared by link -------------------------------------------------

  /** A list received by link: kept aside until the visitor chooses (never applied silently). */
  offerShare(list: SharedList | null): void {
    if (list) this.set({ pendingShare: list });
    else this.pushAlert(`share-bad:${this.state.now}`, 'warn', 'Lien de liste illisible : rien n’a été changé.');
  }

  dismissShare(): void {
    this.set({ pendingShare: null });
  }

  /** Replaces or completes the list of the shared park (switching park first if needed). */
  async applyShare(mode: 'replace' | 'add'): Promise<void> {
    const list = this.state.pendingShare;
    if (!list) return;
    this.set({ pendingShare: null });
    if (list.dest !== this.def.id) await this.setDestination(list.dest);
    const { persisted } = this.state;
    const incoming = new Map<string, Priority>();
    for (const [id, p] of list.wishes.slice(0, SHARE_MAX_WISHES)) if (safeId(id) === id && (p === 'must' || p === 'nice')) incoming.set(id, p);
    const wishes = new Map<string, Priority>(mode === 'add' ? persisted.wishes : []);
    // Adding keeps the visitor's own priorities; a new attraction comes with the shared one.
    for (const [id, p] of incoming) if (!wishes.has(id)) wishes.set(id, p);
    const repeats: Record<string, number> = mode === 'add' ? { ...persisted.repeats } : {};
    for (const [id, n] of Object.entries(list.repeats)) {
      if (incoming.has(id) && Number.isInteger(n) && n >= 2 && n <= MAX_REPEATS && !(id in repeats)) repeats[id] = n;
    }
    this.persist({ wishes: [...wishes].map(([id, p]) => [id, p] as const), repeats });
    this.recompute();
    const known = [...incoming.keys()].filter((id) => this.state.catalog.has(id)).length;
    const missing = incoming.size - known;
    this.pushAlert(
      `share-ok:${this.state.now}`,
      'info',
      `Liste reçue ${mode === 'add' ? 'ajoutée à la vôtre' : 'appliquée'} : ${incoming.size} attraction${incoming.size > 1 ? 's' : ''}${missing > 0 && this.state.catalog.size > 0 ? `, dont ${missing} pas encore connue${missing > 1 ? 's' : ''} ici (elle${missing > 1 ? 's' : ''} apparaîtr${missing > 1 ? 'ont' : 'a'} avec les données du parc)` : ''}.`,
    );
  }

  setUseGps(useGps: boolean): void {
    this.persist({ settings: { ...this.state.persisted.settings, useGps } });
    if (!useGps) this.set({ gps: null });
  }

  /** Called when the device refuses or fails to give a position. */
  gpsUnavailable(): void {
    this.setUseGps(false);
    this.pushAlert(`gps:${this.state.now}`, 'info', 'Position du téléphone indisponible : la position utilisée est celle de la dernière étape.');
  }

  /** Accepts a device position only when it is inside the resort. */
  updateGps(lat: number, lon: number, accuracyM: number | null = null): void {
    if (!this.state.persisted.settings.useGps) return;
    const point = { lat, lon };
    this.noticeArrival(point);
    let best: Position | null = null;
    let bestD = Infinity;
    for (const place of this.state.catalog.values()) {
      const d = haversineM(point, place);
      if (d < bestD) {
        bestD = d;
        best = place;
      }
    }
    const gates = this.state.resort.parks.map((p) => p.entrance);
    const gateD = gates.length > 0 ? Math.min(...gates.map((g) => haversineM(point, g))) : bestD;
    if (!best || gateD > GPS_MAX_DISTANCE_M) {
      if (this.state.gps) this.set({ gps: null, gpsAccuracyM: null });
      this.pushAlert('gps-far', 'info', 'Vous êtes hors des parcs : la position du téléphone sera utilisée dès votre arrivée.');
      return;
    }
    this.set({ gps: { lat, lon, park: best.park }, gpsAccuracyM: accuracyM !== null && Number.isFinite(accuracyM) ? Math.round(accuracyM) : null });
    this.recompute();
  }
}

const DAY_FORMAT = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', weekday: 'long', day: 'numeric', month: 'long' });

/** Banner for a live park that is closed today, or whose opening days are not published. */
export function liveNotice(def: DestinationDef, bundle: Pick<LiveBundle, 'closure' | 'hoursUnknown'>): string | null {
  if (bundle.closure) {
    const next = bundle.closure.next;
    const when = next ? ` Prochaine ouverture : ${DAY_FORMAT.format(next.open)}, ${formatHM(next.open)}–${formatHM(next.close)}.` : '';
    return `${def.name} est fermé aujourd’hui selon ses horaires officiels.${when} Vous pouvez préparer votre liste en attendant.`;
  }
  if (bundle.hoursUnknown) {
    const [o, c] = def.hours;
    const hm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
    return `${def.name} ne publie pas ses horaires du jour : ${hm(o)}–${hm(c)} supposés. Vérifiez-les sur le site officiel avant de partir.`;
  }
  return null;
}

/** Positions (feeds without any) and local names (feeds in English) taken from OpenStreetMap; null if nothing changed. */
function withSights(def: DestinationDef, catalog: ReadonlyMap<string, Place>, sights: readonly CompactSight[], parks: readonly ParkInfo[]): Map<string, Place> | null {
  if (sights.length === 0) return null;
  const placed = placeFromSights(catalog, sights, parks);
  const named = def.osmNames ? nameFromSights(placed ?? catalog, sights) : null;
  return named ?? placed;
}

/**
 * The group after two lists were merged: its size, and a child of the given height added when
 * the other group has a smaller one (the merge form only asks for the smallest height).
 */
function withSmallest(profile: GroupProfile, size: number, smallest: number | null): GroupProfile {
  const mine = childrenOf(profile);
  const children = smallest !== null && (mine.length === 0 || smallest < (smallestOf(mine) ?? Infinity)) ? [...mine, { name: null, heightCm: smallest }] : [...mine];
  // More children than people (or than 8): the tallest are left out, the smallest decides the plan.
  const kept = children.length <= Math.min(size, 8) ? children : [...children].sort((a, b) => a.heightCm - b.heightCm).slice(0, Math.min(size, 8));
  return { ...profile, size, children: kept, smallestHeightCm: smallestOf(kept), escape: profile.escape && kept.length > 0 };
}
