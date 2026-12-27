import { haversineM } from '../src/domain/geo';
import { childrenOf, escapeLimit } from '../src/domain/children';
import { MINUTE, formatHM, parkDateKey, parkWallTime } from '../src/domain/time';
import type { GroupProfile, MealSlot, PlanStep, Position, Priority } from '../src/domain/types';
import type { FetchFn } from '../src/data/themeparks';
import { DEFAULT_PROFILE, type StorageLike } from '../src/state/storage';
import { AppStore, MEET_ID } from '../src/state/store';
import { factsOf } from '../src/domain/rideFacts';
import { STYLE_LABEL, STYLE_SETTINGS, type VisitStyle } from '../src/domain/visitStyles';
import type { FeedEvent } from './feed';

/**
 * Accelerated park day: a persona follows ParcPilote's real plan, minute by simulated minute.
 * Walking, waiting and eating take what they really take (the persona's own pace, the true
 * queue), imprévus are injected at set times, and every step is checked against invariants.
 */

export class MemoryStorage implements StorageLike {
  private m = new Map<string, string>();
  getItem(k: string): string | null {
    return this.m.get(k) ?? null;
  }
  setItem(k: string, v: string): void {
    this.m.set(k, v);
  }
  removeItem(k: string): void {
    this.m.delete(k);
  }
}

export type Severity = 'bug' | 'friction' | 'angle-mort' | 'succes';

export interface Finding {
  readonly severity: Severity;
  readonly at: number;
  readonly text: string;
}

export interface JournalLine {
  readonly at: number;
  readonly kind: 'arrivee' | 'etape' | 'imprevu' | 'appli' | 'controle';
  readonly text: string;
}

export interface Ctx {
  readonly store: AppStore;
  readonly sim: Sim;
  /** Wall time of the simulated day, « 14:30 ». */
  at(hhmm: string): number;
}

export interface ChaosEvent {
  readonly at: string;
  readonly label: string;
  /** The group leaves the queue it is in (a pressing need, fatigue). */
  readonly interrupts?: boolean;
  readonly run: (ctx: Ctx) => void | Promise<void>;
}

/** What the engine needs from a synthetic park: the truth on the ground, and the requests served. */
export interface SimFeed {
  readonly events: FeedEvent[];
  readonly requests: Map<string, number>;
  status(id: string, t: number): 'OPERATING' | 'DOWN' | 'CLOSED';
  actual(id: string, t: number, queue: 'standby' | 'single' | 'pa' | 'priority'): number;
}

export interface Scenario {
  readonly id: string;
  readonly title: string;
  readonly persona: string;
  readonly park: string;
  /** Simulated environment, as told to the reader (including what the app cannot know). */
  readonly environment: readonly string[];
  readonly day: number;
  readonly arrive: string;
  readonly leaveBy: string;
  readonly profile: Partial<GroupProfile>;
  /** Real walking time over what the app plans for the declared pace (1.2 = 20 % slower). */
  readonly walkFactor: number;
  /** Real meal durations, by slot (minutes). */
  readonly mealMinutes: Partial<Record<MealSlot, number>>;
  readonly wishes: ReadonlyArray<readonly [string, Priority, number?]>;
  readonly shows: ReadonlyArray<readonly [string, string]>;
  /** Shows wanted « au meilleur moment »: the app picks the session. */
  readonly bestShows?: readonly string[];
  /** Profil de visite: the list comes from it, with its advised settings saved. */
  readonly style?: VisitStyle;
  /** Margin the persona wants before a show (minutes). */
  readonly showMarginMin: number;
  readonly events: readonly ChaosEvent[];
  /** Setup once the park data is loaded (programme import, meal bookings…). */
  readonly setup?: (ctx: Ctx) => void | Promise<void>;
  /** When the list is done and time is left: which ride to pick, or null to stop. */
  readonly onFreeTime?: (ctx: Ctx) => string | null;
  /** Most free-time picks in the day (default 8). */
  readonly maxFills?: number;
  /** Accept Premier Access advice within the budget. */
  readonly buyPremierAccess: boolean;
  readonly dest: string;
  readonly fetch: (clock: { readonly t: number }) => FetchFn;
  readonly feed?: SimFeed;
}

export interface Outcome {
  readonly scenario: Scenario;
  readonly journal: readonly JournalLine[];
  readonly findings: readonly Finding[];
  readonly stats: {
    readonly ridesDone: number;
    readonly mustDone: number;
    readonly mustTotal: number;
    readonly mustMissed: readonly string[];
    readonly showsOnTime: number;
    readonly showsLate: number;
    readonly waitMin: number;
    readonly walkMin: number;
    readonly walkKm: number;
    readonly idleMin: number;
    readonly paSpentEur: number;
    /** When the group left the park. */
    readonly endAt: number;
    readonly parkSwitches: number;
    readonly landSwitches: number;
    readonly replans: number;
    readonly requests: Readonly<Record<string, number>>;
  };
}

/** Fastest believable walk in a crowded park, km/h (an adult hurrying). */
const MAX_KMH = 6;

const sleep = () => new Promise((r) => setTimeout(r, 0));

export class Sim {
  readonly clock = { t: 0 };
  readonly store: AppStore;
  readonly journal: JournalLine[] = [];
  readonly findings: Finding[] = [];
  private lastRefresh = 0;
  private waitMin = 0;
  private walkMin = 0;
  private walkM = 0;
  private idleMin = 0;
  private replans = 0;
  private showsOnTime = 0;
  private showsLate = 0;
  private visits: Array<{ park: string; land: string }> = [];
  private escape: { rideId: string; name: string; backAt: number; returnAt: number; meet: string | null } | null = null;
  private paSpent = 0;
  private pending: ChaosEvent[] = [];
  /** What the group was doing, when: to know where it was at a given time. */
  private timeline: Array<{ from: number; to: number; name: string }> = [];

  constructor(readonly sc: Scenario) {
    this.clock.t = this.at(sc.arrive);
    this.store = new AppStore({ storage: new MemoryStorage(), fetchFn: sc.fetch(this.clock), realNow: () => this.clock.t });
  }

  at(hhmm: string): number {
    const [h, m] = hhmm.split(':').map(Number);
    return parkWallTime(this.sc.day, (h ?? 0) * 60 + (m ?? 0));
  }

  log(kind: JournalLine['kind'], text: string): void {
    this.journal.push({ at: this.clock.t, kind, text });
  }

  find(severity: Severity, text: string): void {
    if (!this.findings.some((f) => f.text === text)) this.findings.push({ severity, at: this.clock.t, text });
  }

  /** Moves the clock and lets the app catch up (feed every 5 minutes, as on the phone). */
  async advance(to: number): Promise<void> {
    if (to > this.clock.t) this.clock.t = to;
    this.store.tick();
    if (this.clock.t - this.lastRefresh >= 5 * MINUTE) {
      this.lastRefresh = this.clock.t;
      await this.store.refresh();
    }
    for (let i = 0; i < 5; i++) await sleep();
    this.store.tick();
  }

  /** Real walking minutes for what the app planned. */
  realWalk(planned: number): number {
    return Math.round(planned * this.sc.walkFactor);
  }

  private position(): Position {
    return this.store.currentPosition();
  }

  /** Alerts the app raised since the last look, told in the journal. */
  private seenAlerts = new Set<string>();
  private readAlerts(): void {
    for (const a of this.store.getState().alerts) {
      if (this.seenAlerts.has(a.id)) continue;
      this.seenAlerts.add(a.id);
      this.log('appli', `Alerte : ${a.text}`);
    }
  }

  private ctx(): Ctx {
    return { store: this.store, sim: this, at: (s) => this.at(s) };
  }

  // ---- persona actions used by scenarios ------------------------------------

  /** « Un besoin ? » → the nearest of a kind, there and back, plus the need itself. */
  async need(kind: 'toilets' | 'water' | 'food', minutesThere: number): Promise<void> {
    const near = this.store.nearest(kind, 1)[0];
    if (!near) {
      this.find('friction', `« Un besoin ? » ${kind} : aucun lieu connu (plan OpenStreetMap absent ou incomplet).`);
      await this.advance(this.clock.t + (10 + minutesThere) * MINUTE);
      return;
    }
    const walk = this.realWalk(near.min);
    this.log('appli', `« Un besoin ? » propose ${near.poi.name || kind} à ${near.min} min à pied.`);
    this.walkMin += 2 * walk;
    if (near.min > 8) this.find('friction', `Besoin pressant : le plus proche (${kind}) est à ${near.min} min à pied.`);
    await this.advance(this.clock.t + (2 * walk + minutesThere) * MINUTE);
  }

  /** Open pause (« On y va : mettre la visite en pause » … « On a fini ! »). */
  async openPause(kind: 'toilets' | 'food' | 'pause', minutes: number): Promise<void> {
    const before = this.store.getState().plan?.steps.filter((s) => s.kind === 'ride').length ?? 0;
    this.store.startPause(kind);
    await this.advance(this.clock.t + minutes * MINUTE);
    this.store.endPause();
    await this.advance(this.clock.t);
    const fresh = this.store.getState().alerts.filter((a) => !this.seenAlerts.has(a.id)).map((a) => a.text);
    if (fresh.some((t) => t.includes('tout le programme tient encore')) && fresh.some((t) => t.startsWith('Impossible d’arriver'))) {
      this.find('friction', `Fin de pause : « tout le programme tient encore » annoncé en même temps qu’un spectacle perdu (${fresh.find((t) => t.startsWith('Impossible d’arriver'))}) ; le bilan de pause ne compte pas les spectacles.`);
    }
    this.readAlerts();
    const after = this.store.getState().plan?.steps.filter((s) => s.kind === 'ride').length ?? 0;
    this.log('appli', `« On a fini ! » après ${minutes} min : ${before} → ${after} attractions au plan.`);
  }

  /** The big ones leave for a ride the little ones cannot do (`going`: indexes of the children who go). */
  startEscape(prefer?: string, going?: readonly number[]): void {
    const options = this.store.escapeOptions(going);
    if (options.length === 0) {
      this.find('friction', 'Escapade des grands demandée, aucune attraction proposée.');
      return;
    }
    // Invariants: an escapade ride is out of the smallest's reach, and within the reach of every
    // child who goes.
    const profile = this.store.getState().persisted.profile;
    const kids = profile ? childrenOf(profile) : [];
    const limit = going === undefined ? null : escapeLimit(kids, going);
    for (const o of options) {
      if (profile?.smallestHeightCm != null && o.ride.minHeightCm <= profile.smallestHeightCm) this.find('bug', `Escapade : ${o.ride.name} proposée alors que le plus petit peut la faire.`);
      if (limit !== null && o.ride.minHeightCm > limit) this.find('bug', `Escapade : ${o.ride.name} (${o.ride.minHeightCm} cm) proposée à des enfants de ${limit} cm.`);
    }
    const pick = options.find((o) => o.ride.id === prefer) ?? options[0]!;
    this.store.startEscape(pick.ride.id, going);
    const esc = this.store.getState().persisted.day.escape;
    if (!esc) {
      this.find('bug', 'Escapade lancée mais non enregistrée.');
      return;
    }
    // The truth for the big ones: they walk fast (×0.9), queue the real line, ride, come back.
    const walk = Math.round(pick.walkMin * 0.9);
    const arrive = this.clock.t + walk * MINUTE;
    const wait = this.sc.feed ? this.sc.feed.actual(pick.ride.id, arrive, 'standby') : pick.waitMin;
    const backAt = arrive + (wait + pick.ride.durationMin + walk) * MINUTE;
    this.escape = { rideId: pick.ride.id, name: pick.ride.name, backAt, returnAt: esc.returnAt, meet: esc.meet };
    this.log('appli', `Escapade : ${pick.ride.name}, retour prévu ${formatHM(esc.returnAt)}${esc.meet ? `, rendez-vous à ${esc.meet}` : ''} (${pick.totalMin} min annoncées).`);
  }

  private async maybeEndEscape(): Promise<void> {
    const e = this.escape;
    if (!e || this.clock.t < e.backAt) return;
    const late = Math.round((e.backAt - e.returnAt) / MINUTE);
    if (late > 10) this.find('friction', `Escapade : les grands reviennent ${late} min après l'heure annoncée (attente réelle plus longue que l'affichage).`);
    else this.find('succes', `Escapade tenue : retour à ${formatHM(e.backAt)} pour ${formatHM(e.returnAt)} annoncé.`);
    this.store.endEscape();
    this.log('etape', `Les grands reviennent de ${e.name} (${formatHM(e.backAt)}).`);
    const was = this.doingAt(e.backAt);
    if (e.meet && was && !was.includes(e.meet) && !e.meet.includes(was)) {
      this.find('friction', `Escapade : rendez-vous annoncé « ${e.meet} », mais à ${formatHM(e.backAt)} la famille était à « ${was} » (le plan a bougé entre-temps, rien ne prévient les grands).`);
    }
    this.escape = null;
  }

  // ---- the day ----------------------------------------------------------------


  /** Imprévus that happen before `end`, at their time. True when one makes the group leave the queue. */
  private async eventsUntil(end: number, abortable: boolean): Promise<boolean> {
    while (this.pending.length > 0 && this.at(this.pending[0]!.at) < end) {
      const ev = this.pending.shift()!;
      await this.advance(this.at(ev.at));
      this.log('imprevu', ev.label);
      await ev.run(this.ctx());
      await this.advance(this.clock.t);
      this.readAlerts();
      if (abortable && ev.interrupts) return true;
    }
    return false;
  }

  /** Where the group was at `t` (the step it was busy with, or heading to). */
  private doingAt(t: number): string | null {
    const hit = this.timeline.find((x) => t >= x.from && t <= x.to) ?? [...this.timeline].reverse().find((x) => x.from <= t);
    return hit?.name ?? null;
  }

  private async executeStep(step: PlanStep): Promise<void> {
    const s = this.sc;
    const from = this.position();
    const distM = haversineM(from, step.position);
    // Invariant: the app never plans a walk faster than a hurried adult in a straight line.
    if (step.walkMin > 0 && distM / 1000 / (step.walkMin / 60) > MAX_KMH) {
      this.find('bug', `Marche impossible vers ${step.name} : ${Math.round(distM)} m en ${step.walkMin} min.`);
    }
    if (step.walkMin === 0 && distM > 150) this.find('bug', `Aucune marche prévue vers ${step.name} alors qu'il est à ${Math.round(distM)} m.`);
    const walk = this.realWalk(step.walkMin);
    let arrive = this.clock.t + walk * MINUTE;
    this.walkMin += walk;
    this.walkM += distM;
    let end: number;
    let detail: string;

    if (step.kind === 'show' && step.targetId !== MEET_ID) {
      // Invariant: a show is only planned at one of the day's real sessions.
      if (!(this.store.getState().snapshot?.showtimes[step.targetId] ?? []).includes(step.startAt)) this.find('bug', `${step.name} : séance de ${formatHM(step.startAt)} absente du programme du jour.`);
      const margin = Math.round((step.startAt - arrive) / MINUTE);
      if (arrive > step.startAt) {
        this.showsLate++;
        this.find('bug', `${step.name} : arrivée ${formatHM(arrive)} après le début (${formatHM(step.startAt)}).`);
      } else if (margin < s.showMarginMin) {
        this.showsOnTime++;
        this.find('friction', `${step.name} : arrivée ${margin} min avant le début, le groupe voulait ${s.showMarginMin} min (marge choisie dans l’appli : « Bien placés »).`);
      } else this.showsOnTime++;
      if (margin > 45) this.find('friction', `${step.name} : arrivée ${margin} min avant le début ; l’appli n’a rien proposé à faire entre-temps.`);
      end = Math.max(arrive, step.startAt) + (step.endAt - step.startAt);
      await this.eventsUntil(end, false);
      this.waitMin += Math.max(0, Math.round((step.startAt - arrive) / MINUTE));
      detail = `spectacle ${formatHM(step.startAt)}, arrivée ${formatHM(arrive)}`;
    } else if (step.targetId === MEET_ID) {
      if (arrive > step.startAt + 2 * MINUTE) this.find('bug', `Rendez-vous manqué : arrivée ${formatHM(arrive)} pour ${formatHM(step.startAt)}.`);
      else this.find('succes', `Rendez-vous tenu : arrivée ${formatHM(arrive)} pour ${formatHM(step.startAt)}.`);
      end = Math.max(arrive, step.startAt) + (step.endAt - step.startAt);
      detail = 'rendez-vous';
    } else if (step.kind === 'meal') {
      const real = s.mealMinutes[step.meal?.slot ?? 'lunch'] ?? Math.round((step.endAt - step.startAt) / MINUTE);
      const planned = Math.round((step.endAt - step.startAt) / MINUTE);
      if (step.meal?.reservationAt && arrive > step.meal.reservationAt + 5 * MINUTE) this.find('bug', `Table réservée à ${formatHM(step.meal.reservationAt)}, arrivée ${formatHM(arrive)}.`);
      if (step.meal?.mode === 'picnic' && step.walkMin + (step.meal?.reentryMin ?? 0) === 0) this.find('bug', 'Pique-nique : ni trajet ni retour au contrôle comptés.');
      if (Math.abs(real - planned) > 20) this.find('friction', `Repas : ${planned} min prévues, ${real} min en vrai.`);
      end = Math.max(arrive, step.meal?.reservationAt ?? arrive) + real * MINUTE;
      await this.eventsUntil(end, false);
      detail = `${step.meal?.mode ?? 'repas'}, ${real} min (prévu ${planned})`;
    } else {
      // A ride: the real queue, which may break down while the group is in it.
      // Before opening: the group waits at the ride's entrance until the time the plan gave.
      if (s.feed && step.arriveAt > arrive && s.feed.status(step.targetId, arrive) !== 'OPERATING' && s.feed.status(step.targetId, step.arriveAt) === 'OPERATING') {
        this.idleMin += Math.round((step.arriveAt - arrive) / MINUTE);
        arrive = step.arriveAt;
      }
      const queue = step.queue === 'single' ? 'single' : step.kind === 'pa' || step.queue === 'premier' ? 'pa' : step.queue === 'priority' ? 'priority' : 'standby';
      // Invariant: the Carte de Priorité entrance is only planned for a group that has the card.
      if (step.queue === 'priority' && !this.store.getState().persisted.profile?.priorityCard) this.find('bug', `${step.name} : entrée prioritaire planifiée sans Carte de Priorité.`);
      const feed = s.feed;
      const firstWait = feed ? feed.actual(step.targetId, arrive, queue) : step.waitMin;
      const started = this.clock.t;
      if (await this.eventsUntil(arrive + firstWait * MINUTE, true)) {
        const lost = Math.max(0, Math.round((this.clock.t - started) / MINUTE));
        this.waitMin += lost;
        this.find('friction', `${step.name} : file quittée pour un imprévu ; l’appli recalcule depuis là où est le groupe.`);
        this.log('etape', `${step.name} : abandonnée en cours de route ou de file.`);
        return;
      }
      const wait = firstWait;
      const down = feed?.events.find((e): e is Extract<typeof e, { kind: 'down' }> => e.kind === 'down' && e.id === step.targetId && e.from > this.clock.t && e.from < arrive + wait * MINUTE);
      if (feed && feed.status(step.targetId, arrive) !== 'OPERATING') {
        this.find('friction', `${step.name} fermée à l'arrivée (${formatHM(arrive)}) : panne survenue pendant le trajet.`);
        await this.advance(arrive);
        this.store.reportClosed(step.targetId);
        this.log('etape', `${step.name} : fermée à l'arrivée, signalée.`);
        return;
      }
      if (down) {
        const lost = Math.round((Math.max(down.from, arrive) - arrive) / MINUTE);
        this.waitMin += lost;
        this.find('friction', `Panne de ${step.name} en pleine file : ${lost} min perdues ; l'appli ne peut pas le savoir avant le flux suivant.`);
        await this.advance(Math.max(down.from, arrive) + MINUTE);
        this.store.reportClosed(step.targetId);
        this.log('etape', `${step.name} : panne dans la file après ${lost} min, signalée.`);
        return;
      }
      if (Math.abs(wait - step.waitMin) >= 20) this.log('controle', `${step.name} : ${step.waitMin} min annoncées, ${wait} min en vrai.`);
      this.waitMin += wait;
      const ridePlace = this.store.getState().catalog.get(step.targetId);
      const rideMin = ridePlace?.kind === 'ride' ? ridePlace.durationMin : 5;
      end = arrive + (wait + rideMin) * MINUTE;
      detail = `${queue === 'single' ? 'Single Rider, ' : queue === 'pa' ? 'Premier Access, ' : queue === 'priority' ? 'Carte de Priorité, ' : ''}attente ${wait} min (annoncé ${step.waitMin})`;
      const place = this.store.getState().catalog.get(step.targetId);
      const smallest = this.store.getState().persisted.profile?.smallestHeightCm ?? null;
      if (place?.kind === 'ride' && smallest !== null && place.minHeightCm > smallest) this.find('bug', `${step.name} planifiée alors que le plus petit (${smallest} cm) n'a pas la taille (${place.minHeightCm} cm).`);
      // Invariant: a profil de visite never sends the group to what it is meant to spare it.
      if (place?.kind === 'ride' && this.sc.style) {
        const f = factsOf(place);
        const intensity = f?.intensity ?? place.intensity;
        if (this.sc.style === 'tribe' && intensity === 3) this.find('bug', `Profil « tout-petits » : ${step.name} (sensations) planifiée.`);
        if (this.sc.style === 'access' && (f?.type === 'coaster' || f?.type === 'tower' || intensity === 3)) this.find('bug', `Profil « visite accessible » : ${step.name} planifiée.`);
      }
    }
    // Live: what happens during the step (other events) is replayed at its end.
    await this.advance(end);
    const current = this.store.getState().plan?.steps.find((x) => x.targetId === step.targetId && x.kind === step.kind) ?? step;
    // Invariant: the day's first ride is in the park the programmed visit started with.
    if (this.startPark && current.kind === 'ride' && this.store.getState().persisted.day.done.length === 0) {
      if (current.position.park !== this.startPark) this.find('bug', `Première attraction (${current.name}) hors du parc choisi pour commencer.`);
      else this.find('succes', `Visite programmée : première attraction dans le parc conseillé (${current.name}).`);
    }
    this.store.completeStep(current);
    await this.advance(this.clock.t);
    const place = this.store.getState().catalog.get(step.targetId);
    if (place) this.visits.push({ park: place.park, land: place.land });
    this.timeline.push({ from: arrive - walk * MINUTE, to: end, name: step.name });
    this.log('etape', `${step.name} (${detail}) : ${formatHM(arrive)} → ${formatHM(end)}, ${walk} min à pied.`);
  }

  /** Park the programmed visit started with (several parks), checked against the first ride. */
  private startPark: string | null = null;

  async run(): Promise<Outcome> {
    const s = this.sc;
    await this.store.setDestination(s.dest);
    await this.advance(this.clock.t);
    for (let i = 0; i < 20 && !this.store.getState().graph; i++) await this.advance(this.clock.t);
    if (!this.store.getState().graph) this.find('angle-mort', 'Plan des allées OpenStreetMap non chargé : marche estimée à vol d’oiseau.');
    // The group tells the app when it leaves (Groupe → heure de départ).
    const [lh, lm] = s.leaveBy.split(':').map(Number) as [number, number];
    const advised = s.style ? STYLE_SETTINGS[s.style] : {};
    const base = { ...DEFAULT_PROFILE, leaveAtMin: lh * 60 + lm, ...s.profile };
    this.store.saveProfile({
      ...base,
      pace: advised.pace ?? base.pace,
      showArrival: advised.showArrival ?? base.showArrival,
      singleRiderOk: advised.singleRiderOk ?? base.singleRiderOk,
      lunch: advised.lunchMode ? { ...base.lunch, mode: advised.lunchMode } : base.lunch,
      dinner: advised.dinner ? { ...base.dinner, enabled: true, mode: advised.dinner } : base.dinner,
    });
    if (s.style) {
      const n = this.store.applyStyle(s.style, null, 'replace');
      this.log('appli', `Profil de visite « ${STYLE_LABEL[s.style]} » : ${n} choix dans la liste.`);
      if (n === 0) this.find('bug', 'Profil de visite : liste vide.');
    }
    for (const [id, p, n] of s.wishes) {
      this.store.setWish(id, p);
      if (n && n > 1) this.store.setRepeat(id, n);
    }
    await s.setup?.(this.ctx());
    for (const [id, hhmm] of s.shows) this.store.pickShow(id, this.at(hhmm));
    for (const id of s.bestShows ?? []) {
      this.store.setShowChoice(id, null, 'best');
      if (this.store.showChoice(id, null) !== 'best') this.find('friction', `« ${this.store.getState().catalog.get(id)?.name ?? id} » ne peut pas être demandé au meilleur moment.`);
    }
    // Several parks: the group prepared its day ahead (advice), and starts at the entrance.
    const day = parkDateKey(this.clock.t);
    const advice = await this.store.startAdvice(day);
    if (advice) {
      const names = (id: string) => this.store.getState().resort.parks.find((p) => p.id === id)?.name ?? id;
      this.store.programVisit(day, null, advice.advised);
      this.log('appli', `Visite programmée : l’appli conseille de commencer par ${names(advice.advised)} (${advice.options.map((o) => `${names(o.park)} : ${o.mustPlanned}/${o.mustTotal} incontournables, ${o.waitMin} min d’attente`).join(' ; ')}).`);
      this.store.startVisit();
      this.startPark = advice.advised;
    }
    await this.advance(this.clock.t);
    const plan0 = this.store.getState().plan;
    this.log('arrivee', `Arrivée ${s.arrive}. Plan initial : ${plan0?.steps.length ?? 0} étapes, ${plan0?.totals.mustPlanned ?? 0}/${plan0?.totals.mustTotal ?? 0} incontournables, ${plan0?.totals.waitMin ?? 0} min d'attente prévues.`);
    for (const u of plan0?.unplanned ?? []) if (u.reason !== 'done') this.log('appli', `Hors plan dès le départ : ${this.store.getState().catalog.get(u.id)?.name ?? u.id} (${u.reason}).`);
    this.readAlerts();

    this.pending = [...s.events].sort((a, b) => this.at(a.at) - this.at(b.at));
    const pending = this.pending;
    const leaveBy = this.at(s.leaveBy);
    let fills = 0;
    let lastPlanAt = plan0?.computedAt ?? 0;
    for (let guard = 0; guard < 400 && this.clock.t < leaveBy; guard++) {
      while (pending.length > 0 && this.at(pending[0]!.at) <= this.clock.t) {
        const ev = pending.shift()!;
        this.log('imprevu', ev.label);
        await ev.run(this.ctx());
        await this.advance(this.clock.t);
        this.readAlerts();
      }
      await this.maybeEndEscape();
      const st = this.store.getState();
      if (st.plan && st.plan.computedAt !== lastPlanAt) {
        this.replans++;
        lastPlanAt = st.plan.computedAt;
      }
      // Invariant: with the Carte de Priorité, a paid Premier Access is never advised.
      if (st.advice && st.persisted.profile?.priorityCard) this.find('bug', `Premier Access conseillé (${st.advice.name}) malgré la Carte de Priorité.`);
      if (s.buyPremierAccess && st.advice && st.persisted.profile) {
        const a = st.advice;
        if (this.store.bookPremierAccess(a.attractionId, a.returnStart, a.priceCents)) {
          this.paSpent += a.groupPriceCents / 100;
          this.log('appli', `Premier Access conseillé et acheté : ${a.name}, retour ${formatHM(a.returnStart)}, ${(a.groupPriceCents / 100).toFixed(0)} € (gain ${a.gainMin} min).`);
          await this.advance(this.clock.t);
        }
      }
      const step = this.store.getState().plan?.steps[0];
      const nextEvent = pending[0] ? this.at(pending[0].at) : Infinity;
      // A step at a set time (show, table, meeting) with time to spare: the group follows the
      // app's « partez au plus tard », and fills the gap if the app offers something.
      if (step && step.latestDepartAt !== null && step.latestDepartAt > this.clock.t + 20 * MINUTE && (step.kind === 'show' || step.meal?.reservationAt != null)) {
        const free = this.store.freeTime();
        const pick = free && s.onFreeTime ? s.onFreeTime(this.ctx()) : null;
        if (free && pick && fills < (s.maxFills ?? 8)) {
          fills++;
          this.log('appli', `${free.minutes} min avant « ${step.name} » : on fait ${this.store.getState().catalog.get(pick)?.name ?? pick}.`);
          this.store.fillWith(pick);
          await this.advance(this.clock.t);
          continue;
        }
        const until = Math.min(step.latestDepartAt, nextEvent, this.escape?.backAt ?? Infinity);
        const gap = Math.round((step.latestDepartAt - this.clock.t) / MINUTE);
        if (gap >= 30) this.find('friction', `${gap} min sans rien à faire avant « ${step.name} » : l’appli n’a rien proposé qui tienne${free ? '' : ' (temps libre non proposé tant que des attractions restent au plan)'}.`);
        this.idleMin += Math.round((until - this.clock.t) / MINUTE);
        await this.advance(until);
        if (until === step.latestDepartAt) {
          const again = this.store.getState().plan?.steps[0];
          if (again) await this.executeStep(again);
          this.readAlerts();
        }
        continue;
      }
      if (step && step.departAt <= this.clock.t + MINUTE) {
        await this.executeStep(step);
        this.readAlerts();
        continue;
      }
      if (step) {
        // The plan says « leave at … » (a show, a table): wait for it, or for the next imprévu.
        const until = Math.min(step.departAt, nextEvent, this.escape?.backAt ?? Infinity);
        this.idleMin += Math.round((until - this.clock.t) / MINUTE);
        await this.advance(until);
        continue;
      }
      const free = this.store.freeTime();
      const pick = free && s.onFreeTime ? s.onFreeTime(this.ctx()) : null;
      if (free && pick && fills < (s.maxFills ?? 8)) {
        fills++;
        this.log('appli', `Liste faite, ${free.minutes} min libres : on refait ${this.store.getState().catalog.get(pick)?.name ?? pick}.`);
        this.store.fillWith(pick);
        await this.advance(this.clock.t);
        // Invariant: what « Votre liste est faite » offers, « On y va » puts in the plan.
        if (!this.store.getState().plan?.steps.some((x) => x.targetId === pick)) this.find('bug', `« On y va » sur ${this.store.getState().catalog.get(pick)?.name ?? pick} : rien n’est ajouté au plan.`);
        continue;
      }
      const until = Math.min(nextEvent, this.escape?.backAt ?? Infinity, this.clock.t + 15 * MINUTE);
      this.idleMin += Math.round((until - this.clock.t) / MINUTE);
      await this.advance(until);
    }
    await this.maybeEndEscape();
    for (const [id] of s.shows) {
      const name = this.store.getState().catalog.get(id)?.name ?? id;
      if (!this.timeline.some((x) => x.name === name)) {
        const why = this.journal.find((j) => j.kind === 'appli' && j.text.includes(`Impossible d’arriver à temps pour ${name}`));
        this.find('friction', `${name} perdu${why ? ` : retiré par l’appli à ${formatHM(why.at)} ` : ''}.`);
      }
    }
    if (this.timeline.length > 0 && this.timeline[this.timeline.length - 1]!.to > leaveBy + 10 * MINUTE) {
      this.find('friction', `Heure de départ du groupe (${s.leaveBy}) dépassée : la journée finit à ${formatHM(this.timeline[this.timeline.length - 1]!.to)}.`);
    }
    return this.outcome();
  }

  private outcome(): Outcome {
    const st = this.store.getState();
    const req = this.sc.feed?.requests;
    // Frugality invariants: the park's structure once a day, failed extra reads not retried at every refresh.
    if (req && (req.get('children') ?? 0) > 2) {
      this.find('bug', `Frugalité : la liste des attractions est retéléchargée ${req.get('children')} fois dans la journée (une seule attendue).`);
    }
    if (req && (req.get('other') ?? 0) > 60) {
      this.find('bug', `Frugalité : ${req.get('other')} requêtes inutiles (documents absents redemandés à chaque actualisation).`);
    }
    const done = st.persisted.day.done;
    // Musts as the group set them (a profil de visite builds the list itself).
    const musts = this.sc.style ? st.persisted.wishes.filter(([, p]) => p === 'must').map(([id]) => id) : this.sc.wishes.filter(([, p]) => p === 'must').map(([id]) => id);
    const mustMissed = musts.filter((id) => !done.includes(id)).map((id) => st.catalog.get(id)?.name ?? id);
    let parkSwitches = 0;
    let landSwitches = 0;
    for (let i = 1; i < this.visits.length; i++) {
      if (this.visits[i]!.park !== this.visits[i - 1]!.park) parkSwitches++;
      else if (this.visits[i]!.land !== this.visits[i - 1]!.land) landSwitches++;
    }
    return {
      scenario: this.sc,
      journal: this.journal,
      findings: this.findings,
      stats: {
        ridesDone: done.filter((id) => st.catalog.get(id)?.kind === 'ride').length,
        mustDone: musts.length - mustMissed.length,
        mustTotal: musts.length,
        mustMissed,
        showsOnTime: this.showsOnTime,
        showsLate: this.showsLate,
        waitMin: this.waitMin,
        walkMin: this.walkMin,
        walkKm: Math.round(this.walkM / 100) / 10,
        idleMin: this.idleMin,
        paSpentEur: this.paSpent,
      endAt: this.clock.t,
        parkSwitches,
        landSwitches,
        replans: this.replans,
        requests: Object.fromEntries(this.sc.feed?.requests ?? []),
      },
    };
  }
}
