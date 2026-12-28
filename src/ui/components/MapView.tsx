import * as L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { GeoPoint } from '../../domain/types';

/**
 * Interactive base map (Leaflet + OpenStreetMap tiles). Everything drawn is styled through CSS
 * classes (theme tokens) and never through HTML strings built from data.
 */

export interface MapMarker extends GeoPoint {
  readonly id: string;
  /** CSS classes, e.g. "mk mk-ride mk-ok". */
  readonly className: string;
  readonly radius: number;
  /** Short text drawn on the map instead of a dot (a wait in minutes), already validated. */
  readonly label?: string;
}

export interface MapLine {
  readonly points: readonly GeoPoint[];
  readonly className: string;
}

export interface MapStop extends GeoPoint {
  readonly n: number;
  readonly id: string;
}

interface Props {
  /** Initial centre (the park the group visits). */
  readonly center: GeoPoint;
  readonly markers: readonly MapMarker[];
  readonly lines: readonly MapLine[];
  readonly stops: readonly MapStop[];
  readonly me: (GeoPoint & { readonly accuracyM: number | null; readonly live: boolean }) | null;
  readonly selectedId: string | null;
  readonly onSelect: (id: string) => void;
  /** Footway segments drawn underneath when tiles cannot load (offline, blocked). */
  readonly fallbackNetwork: (() => ReadonlyArray<readonly [GeoPoint, GeoPoint]>) | null;
  /** Points to frame; changes of `fitKey` re-frame the view. */
  readonly fit: readonly GeoPoint[];
  readonly fitKey: string;
  /** False: a still miniature (no drag, zoom or marker taps); a tap on it is handled by the screen. */
  readonly interactive?: boolean;
  /** Room (px) kept free at the bottom when framing: a card covers that part of the map. */
  readonly bottomInset?: number;
}

const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const ll = (p: GeoPoint): L.LatLngTuple => [p.lat, p.lon];

export function MapView({ center, markers, lines, stops, me, selectedId, onSelect, fallbackNetwork, fit, fitKey, interactive = true, bottomInset = 0 }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layers = useRef<Record<'network' | 'lines' | 'markers' | 'stops' | 'me', L.LayerGroup> | null>(null);
  const select = useRef(onSelect);
  select.current = onSelect;
  const [tilesFailed, setTilesFailed] = useState(false);
  // Latest framing, applied again when the map changes size (miniature ↔ full screen).
  const frame = useRef<() => void>(() => undefined);
  const inset = useRef(bottomInset);
  inset.current = bottomInset;

  useEffect(() => {
    if (!el.current || map.current) return;
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const m = L.map(el.current, {
      zoomControl: true,
      attributionControl: true,
      minZoom: 14,
      maxZoom: 19,
      zoomSnap: 0.5,
      fadeAnimation: false,
      zoomAnimation: !reduceMotion,
      markerZoomAnimation: !reduceMotion,
    });
    m.attributionControl.setPrefix(false);
    let loaded = 0;
    let failed = 0;
    // No tile is ever fetched ahead or kept for offline use (OpenStreetMap tile usage policy):
    // offline, or when tiles keep failing, the park's own footways are drawn instead.
    const offline = () => typeof navigator !== 'undefined' && navigator.onLine === false;
    const tiles = L.tileLayer(TILE_URL, {
      maxZoom: 19,
      attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap<span class="visually-hidden"> (nouvelle fenêtre)</span></a>',
      referrerPolicy: 'strict-origin-when-cross-origin',
    })
      .on('tileload', () => {
        loaded++;
        setTilesFailed(false);
      })
      .on('tileerror', () => {
        failed++;
        // Some tiles may come from the browser's cache (allowed for re-visits): the others fail.
        if (offline() || (failed >= 3 && failed > loaded)) setTilesFailed(true);
      })
      .addTo(m);
    const goneOffline = () => setTilesFailed(true);
    const backOnline = () => {
      loaded = 0;
      failed = 0;
      setTilesFailed(false);
      tiles.redraw();
    };
    window.addEventListener('offline', goneOffline);
    window.addEventListener('online', backOnline);
    if (offline()) setTilesFailed(true);
    layers.current = {
      network: L.layerGroup().addTo(m),
      lines: L.layerGroup().addTo(m),
      markers: L.layerGroup().addTo(m),
      stops: L.layerGroup().addTo(m),
      me: L.layerGroup().addTo(m),
    };
    m.setView([center.lat, center.lon], 16);
    // Exposed for tests and assistive tooling: current zoom and centre.
    const expose = () => {
      const c = m.getCenter();
      el.current?.setAttribute('data-view', `${m.getZoom()}|${c.lat.toFixed(5)}|${c.lng.toFixed(5)}`);
    };
    m.on('moveend zoomend', expose);
    expose();
    // The map grows and shrinks (miniature, full screen): Leaflet must measure it again.
    const resized = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => {
            m.invalidateSize({ animate: false });
            frame.current();
          });
    resized?.observe(el.current);
    map.current = m;
    return () => {
      resized?.disconnect();
      window.removeEventListener('offline', goneOffline);
      window.removeEventListener('online', backOnline);
      m.remove();
      map.current = null;
      layers.current = null;
    };
  }, []);

  useEffect(() => {
    const m = map.current;
    if (!m) return;
    for (const h of [m.dragging, m.touchZoom, m.doubleClickZoom, m.scrollWheelZoom, m.boxZoom, m.keyboard]) {
      if (interactive) h.enable();
      else h.disable();
    }
    el.current?.classList.toggle('map-still', !interactive);
  }, [interactive]);

  useEffect(() => {
    const g = layers.current?.network;
    if (!g) return;
    g.clearLayers();
    if (!tilesFailed || !fallbackNetwork) return;
    // One path for the whole network: thousands of separate lines are slow on a phone.
    const segments = fallbackNetwork().map(([a, b]) => [ll(a), ll(b)]);
    if (segments.length > 0) L.polyline(segments, { className: 'map-footway', interactive: false, smoothFactor: 1.5 }).addTo(g);
  }, [tilesFailed, fallbackNetwork]);

  useEffect(() => {
    const g = layers.current?.lines;
    if (!g) return;
    g.clearLayers();
    for (const line of lines) {
      if (line.points.length < 2) continue;
      L.polyline(line.points.map(ll), { className: line.className, interactive: false }).addTo(g);
    }
  }, [lines]);

  useEffect(() => {
    const g = layers.current?.markers;
    if (!g) return;
    g.clearLayers();
    for (const mk of markers) {
      const selected = mk.id === selectedId;
      if (mk.label !== undefined) {
        // The wait beside the dot: text set as text (never HTML), also listed under the map.
        const pill = document.createElement('span');
        pill.textContent = mk.label;
        L.marker(ll(mk), { icon: L.divIcon({ html: pill, className: `${mk.className.replace(/\bmk\b/, '')} mk-pill${selected ? ' mk-selected' : ''}`, iconSize: [48, 20], iconAnchor: [-9, 10] }), keyboard: false, zIndexOffset: 300 })
          .on('click', () => select.current(mk.id))
          .addTo(g);
      }
      L.circleMarker(ll(mk), { radius: selected ? mk.radius + 3 : mk.radius, className: `${mk.className}${selected ? ' mk-selected' : ''}`, bubblingMouseEvents: false })
        .on('click', () => select.current(mk.id))
        .addTo(g);
    }
  }, [markers, selectedId]);

  useEffect(() => {
    const g = layers.current?.stops;
    if (!g) return;
    g.clearLayers();
    for (const stop of stops) {
      const badge = document.createElement('span');
      badge.textContent = String(stop.n);
      L.marker(ll(stop), { icon: L.divIcon({ html: badge, className: 'stop-badge', iconSize: [26, 26] }), keyboard: false, zIndexOffset: 500 })
        .on('click', () => select.current(stop.id))
        .addTo(g);
    }
  }, [stops]);

  useEffect(() => {
    const g = layers.current?.me;
    if (!g) return;
    g.clearLayers();
    if (!me) return;
    if (me.live && me.accuracyM) L.circle(ll(me), { radius: me.accuracyM, className: 'me-accuracy', interactive: false }).addTo(g);
    L.circleMarker(ll(me), { radius: 8, className: me.live ? 'me-dot' : 'me-dot me-estimated', interactive: false }).addTo(g);
  }, [me]);

  useEffect(() => {
    const m = map.current;
    if (!m || fit.length === 0) return;
    const points = fit.map(ll);
    // Programmatic framing is instant: predictable, and kind to reduced-motion users.
    frame.current = () => {
      if (points.length === 1) m.setView(points[0]!, Math.max(m.getZoom(), 17), { animate: false });
      else m.fitBounds(L.latLngBounds(points), { paddingTopLeft: [64, 28], paddingBottomRight: [28, 28 + inset.current], maxZoom: 18, animate: false });
    };
    frame.current();
    // fitKey drives re-framing; the points themselves change on every tick.
  }, [fitKey]);

  return (
    <div class="map-wrap">
      <div ref={el} class="map-canvas" role="region" aria-label="Carte interactive des parcs (les mêmes informations sont listées sous la carte)" />
      {tilesFailed && <p class="map-note">Fond de carte indisponible (hors-ligne ou bloqué) : allées, positions et trajets restent affichés.</p>}
    </div>
  );
}
