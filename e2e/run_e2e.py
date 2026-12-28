"""End-to-end acceptance tests for ParcPilote (Playwright, Chromium headless).

Serves dist/ with a small built-in static server (no Node needed, so it runs in the Playwright
CI image), then runs the user-story scenarios on a phone viewport.
Usage: npm run build && npm run build:single && python3 e2e/run_e2e.py [--shots DIR]
Requires: pip install -r e2e/requirements.txt && python -m playwright install chromium.
axe-core is read from node_modules or $AXE_PATH.
"""

from __future__ import annotations

import functools
import json
import os
import re
import sys
import threading
import time
import traceback
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from datetime import datetime, timedelta, timezone
from pathlib import Path

from playwright.sync_api import Browser, BrowserContext, Page, expect, sync_playwright

ROOT = Path(__file__).resolve().parent.parent
URL = "http://127.0.0.1:4173/"
PARIS = timezone(timedelta(hours=2))  # CEST on 22 Oct 2026
DAY_10H = datetime(2026, 10, 22, 10, 0, tzinfo=PARIS)
# Decorative animations off (as a visitor may ask): contrast checks never land on a half-faded
# element mid-animation. The motion itself is checked by the scenarios that turn it back on.
PHONE = {"viewport": {"width": 390, "height": 844}, "device_scale_factor": 2, "is_mobile": True, "has_touch": True, "locale": "fr-FR", "timezone_id": "Europe/Paris", "reduced_motion": "reduce"}
SHOTS = Path(sys.argv[sys.argv.index("--shots") + 1]) if "--shots" in sys.argv else None

results: list[tuple[str, bool, str]] = []


def scenario(name: str):
    def wrap(fn):
        def run(*args, **kwargs):
            t0 = time.perf_counter()
            try:
                fn(*args, **kwargs)
                results.append((name, True, f"{(time.perf_counter() - t0):.1f}s"))
            except Exception as exc:  # noqa: BLE001 - report every failure
                results.append((name, False, f"{type(exc).__name__}: {exc}".splitlines()[0][:300]))
                # Neutralise "::" so no error text can be read as a GitHub workflow command.
                print(traceback.format_exc().replace("::", ": :"), file=sys.stderr, flush=True)
        return run
    return wrap


def shot(page: Page, name: str) -> None:
    if SHOTS:
        SHOTS.mkdir(parents=True, exist_ok=True)
        page.screenshot(path=str(SHOTS / f"{name}.png"), full_page=True)


SITE_OSM = re.compile(r".*/osm/[a-z0-9-]+\.json(\?.*)?$")
SITE_ATTENTE = re.compile(r".*/attente/[a-z0-9-]+\.json(\?.*)?$")


def wait_model_body() -> str:
    """A wait model as the site serves it (rounded statistics): Peter Pan usually quiet 13:00–14:00 on weekdays."""
    def curve(base: int, lull: bool = False, down: int = 0) -> dict:
        w = [None] * 2 + [base] * 28 + [None] * 2
        if lull:
            w[10] = w[11] = 20
        return {"w": w, "sd": [None if v is None else 5 for v in w], "n": 240, "down": down}
    updated = int((DAY_10H - timedelta(days=2)).timestamp() * 1000)
    return json.dumps({"v": 1, "dest": "dlp", "updatedAt": updated, "attribution": "Statistiques ParcPilote", "rides": {"dlp-peter-pan": {"wd": curve(60, lull=True)}, "dlp-big-thunder": {"wd": curve(50, down=15)}}})


def meteo_body(now: datetime, rain_from_min: int | None, feels: float = 21.0) -> str:
    """An Open-Meteo answer: dry, or rain starting `rain_from_min` minutes after `now` for 45 min."""
    t0 = int(now.timestamp()) // 900 * 900
    quarters = [t0 + (i - 1) * 900 for i in range(13)]
    wet = [rain_from_min is not None and t0 + rain_from_min * 60 <= t < t0 + (rain_from_min + 45) * 60 for t in quarters]
    return json.dumps({
        "current": {"time": t0, "interval": 900, "temperature_2m": feels - 0.5, "apparent_temperature": feels, "precipitation": 0, "weather_code": 2, "is_day": 1},
        "minutely_15": {"time": quarters, "precipitation": [1.1 if w else 0 for w in wet]},
        "hourly": {"time": [t0 + h * 3600 for h in range(8)], "apparent_temperature": [feels] * 8, "weather_code": [2, 61, 3, 3, 1, 1, 0, 0]},
    })


UNFOLD_JS = """
new MutationObserver(() => {
  for (const d of document.querySelectorAll('details.fold:not([data-e2e]), details.item-more:not([data-e2e]), details.list-cat:not([data-e2e])')) { d.dataset.e2e = '1'; d.open = true; }
}).observe(document, { childList: true, subtree: true });
"""


def new_page(browser: Browser, *, unfold: bool = True, live_mock: bool = False, osm: bool = True, tiles: bool = True, site_osm: str | None = None, meteo: str | None = None, attente: str | None = None, **extra) -> tuple[BrowserContext, Page, list[str]]:
    ctx = browser.new_context(**{**PHONE, **extra})
    errors: list[str] = []
    # Groupe folds its sections (0.33). Most scenarios fill fields there: each folded section is
    # opened once as it appears, as a visitor would. The « Groupe en un écran » and « Ma liste compacte » scenarios keep them folded (Ma liste: « Détails » of each item, 0.34; sub-lists by park, 0.35).
    if unfold:
        ctx.add_init_script(UNFOLD_JS)
    # Park weather (Open-Meteo): offline unless a scenario provides an answer.
    if meteo is None:
        ctx.route("https://api.open-meteo.com/**", lambda route: route.abort("internetdisconnected"))
    else:
        ctx.route("https://api.open-meteo.com/**", lambda route: route.fulfill(status=200, body=meteo, content_type="application/json", headers={"access-control-allow-origin": "*"}))
    # Copies of the OpenStreetMap data served by the site: absent unless a scenario provides one,
    # so that the other scenarios keep using the simulated Overpass answer.
    if site_osm is None:
        ctx.route(SITE_OSM, lambda route: route.fulfill(status=404, body="", content_type="text/plain"))
    else:
        ctx.route(SITE_OSM, lambda route: route.fulfill(status=200, body=site_osm, content_type="application/json"))
    # Wait models served by the site (relevé des attentes): absent unless a scenario provides one.
    if attente is None:
        ctx.route(SITE_ATTENTE, lambda route: route.fulfill(status=404, body="", content_type="text/plain"))
    else:
        ctx.route(SITE_ATTENTE, lambda route: route.fulfill(status=200, body=attente, content_type="application/json"))
    if live_mock:
        ctx.route("https://api.themeparks.wiki/**", lambda route: route.fulfill(**mock_api(route.request.url)))
    else:
        ctx.route("https://api.themeparks.wiki/**", lambda route: route.abort("internetdisconnected"))
    if osm:
        ctx.route("https://overpass-api.de/**", lambda route: route.fulfill(status=200, body=OVERPASS, content_type="application/json", headers={"access-control-allow-origin": "*"}))
    else:
        ctx.route("https://overpass-api.de/**", lambda route: route.abort("internetdisconnected"))
    if tiles:
        ctx.route("https://tile.openstreetmap.org/**", lambda route: route.fulfill(status=200, body=TILE, content_type="image/png"))
    else:
        ctx.route("https://tile.openstreetmap.org/**", lambda route: route.abort("internetdisconnected"))
    page = ctx.new_page()
    page.clock.set_fixed_time(DAY_10H)
    page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
    page.on("console", lambda m: errors.append(f"console.{m.type}: {m.text}") if m.type == "error" and "themeparks.wiki" not in m.text and "ERR_INTERNET_DISCONNECTED" not in m.text and "openstreetmap" not in m.text and "open-meteo" not in m.text else None)
    page.on("dialog", lambda d: (errors.append(f"unexpected dialog: {d.message}"), d.dismiss()))
    return ctx, page, errors


def overpass_grid() -> dict:
    """Same synthetic footway grid as tests/fixtures.ts, plus service points."""
    elements: list[dict] = []
    lats = [round(48.862 + i * 0.0005, 6) for i in range(33)]
    lons = [round(2.769 + j * 0.0007, 6) for j in range(23)]
    nid = lambda r, c: 1_000_000 + r * 1000 + c  # noqa: E731
    for r, la in enumerate(lats):
        tags = {"highway": "footway", **({"name": "Allée centrale"} if r == 20 else {})}
        elements.append({"type": "way", "id": 10 + r, "tags": tags, "nodes": [nid(r, c) for c in range(len(lons))], "geometry": [{"lat": la, "lon": lo} for lo in lons]})
    for c, lo in enumerate(lons):
        tags = {"highway": "path" if c % 2 else "pedestrian", **({"name": "Promenade Est"} if c == 10 else {})}
        elements.append({"type": "way", "id": 500 + c, "tags": tags, "nodes": [nid(r, c) for r in range(len(lats))], "geometry": [{"lat": la, "lon": lo} for la in lats]})
    elements += [
        {"type": "node", "id": 1, "lat": 48.8735, "lon": 2.776, "tags": {"amenity": "toilets"}},
        {"type": "node", "id": 2, "lat": 48.8668, "lon": 2.778, "tags": {"amenity": "toilets", "name": "Toilettes Worlds of Pixar"}},
        {"type": "node", "id": 3, "lat": 48.8745, "lon": 2.7755, "tags": {"amenity": "fast_food", "name": "<img src=x onerror=alert(1)>"}},
        {"type": "node", "id": 4, "lat": 48.8712, "lon": 2.7738, "tags": {"amenity": "drinking_water"}},
        {"type": "node", "id": 5, "lat": 48.8716, "lon": 2.7745, "tags": {"amenity": "restaurant", "name": "Le Bistrot des Tests", "website:menu": "https://example.org/carte"}},
        {"type": "node", "id": 6, "lat": 48.8742, "lon": 2.7768, "tags": {"amenity": "fast_food", "name": "Tacos du Fort"}},
        {"type": "node", "id": 7, "lat": 48.8696, "lon": 2.7805, "tags": {"leisure": "picnic_site", "name": "Aire de pique-nique"}},
    ]
    return {"elements": elements}


def tile_png() -> bytes:
    """A 256 px grey grid map tile, encoded with the standard library only (no image dependency)."""
    import struct
    import zlib

    size, ground, line = 256, b"\xe8\xec\xe4", b"\xd2\xd6\xce"
    rows = []
    for y in range(size):
        px = b"".join(line if (y % 32 == 0 or x % 32 == 0) else ground for x in range(size))
        rows.append(b"\x00" + px)  # filter type 0 per scanline

    def chunk(kind: bytes, data: bytes) -> bytes:
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data) & 0xFFFFFFFF)

    header = struct.pack(">IIBBBBB", size, size, 8, 2, 0, 0, 0)  # 8-bit RGB
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", header) + chunk(b"IDAT", zlib.compress(b"".join(rows), 9)) + chunk(b"IEND", b"")


TILE = tile_png()
OVERPASS = json.dumps(overpass_grid())


# Ma liste renders its far-away sections lazily (content-visibility: auto, 600 px placeholder):
# axe would then measure targets overlapping the next section's placeholder, which nobody sees.
# The audit lays every section out for real first. Likewise the bar of an open sub-list sticks on
# top while scrolling (0.35): wherever the page stands, it covers whatever passes under it, which
# axe counts as overlapping targets; focus scrolls clear of it (scroll-padding-top), checked apart.
AXE_RUN = "(document.querySelectorAll('.land-group').forEach((s) => { s.style.contentVisibility = 'visible'; }), document.querySelectorAll('.list-cat > summary').forEach((s) => { s.style.position = 'static'; }), axe.run(document, %s))"


def mock_api(url: str) -> dict:
    path = url.split("/v1", 1)[1]
    iso = lambda h, m=0: f"2026-10-22T{h:02d}:{m:02d}:00+02:00"  # noqa: E731
    routes = {
        "/destinations": {"destinations": [
            {"id": "dlpr", "name": "Disneyland Paris", "slug": "disneylandparis", "parks": [{"id": "p-dlp", "name": "Disneyland Park"}, {"id": "p-daw", "name": "Disney Adventure World"}]},
            {"id": "astr", "name": "Parc Astérix", "slug": "parcasterix", "parks": [{"id": "p-ast", "name": "Parc Asterix"}]},
        ]},
        "/entity/p-ast/children": {"children": [
            {"id": "zeus", "name": "Tonnerre de Zeus", "entityType": "ATTRACTION", "location": {"latitude": 49.1370, "longitude": 2.5700}},
            {"id": "goudurix", "name": "Goudurix", "entityType": "ATTRACTION", "location": {"latitude": 49.1360, "longitude": 2.5720}},
            {"id": "oziris", "name": "OzIris", "entityType": "ATTRACTION", "location": {"latitude": 49.1350, "longitude": 2.5740}},
        ]},
        "/entity/p-ast/live": {"liveData": [
            {"id": "zeus", "name": "Tonnerre de Zeus", "entityType": "ATTRACTION", "status": "OPERATING", "queue": {"STANDBY": {"waitTime": 40}}},
            {"id": "goudurix", "name": "Goudurix", "entityType": "ATTRACTION", "status": "OPERATING", "queue": {"STANDBY": {"waitTime": 10}}},
            {"id": "oziris", "name": "OzIris", "entityType": "ATTRACTION", "status": "DOWN"},
        ]},
        "/entity/p-ast/schedule": {"schedule": [{"date": "2026-10-22", "type": "OPERATING", "openingTime": iso(10), "closingTime": iso(19)}]},
        # Ride documents (heights invented, shapes as on the real feeds): a lone figure, then a hard minimum.
        "/entity/zeus": {"id": "zeus", "entityType": "ATTRACTION", "attractionType": "RIDE", "minimumHeight": 120},
        "/entity/goudurix": {"id": "goudurix", "entityType": "ATTRACTION", "attractionType": "RIDE", "minimumHeight": 120, "minimumHeightUnaccompanied": 0},
        "/entity/oziris": {"id": "oziris", "entityType": "ATTRACTION", "attractionType": "RIDE"},
        "/entity/p-dlp/children": {"children": [
            {"id": "pp", "name": "Peter Pan's Flight", "entityType": "ATTRACTION"},
            {"id": "btm", "name": "Big Thunder Mountain", "entityType": "ATTRACTION"},
            {"id": "new1", "name": "<img src=x onerror=alert(1)>", "entityType": "ATTRACTION"},
        ]},
        "/entity/p-dlp/live": {"liveData": [
            {"id": "pp", "name": "Peter Pan's Flight", "entityType": "ATTRACTION", "status": "OPERATING", "queue": {"STANDBY": {"waitTime": 55}}},
            {"id": "btm", "name": "Big Thunder Mountain", "entityType": "ATTRACTION", "status": "DOWN", "queue": {"STANDBY": {"waitTime": None}}},
            {"id": "new1", "name": "<img src=x onerror=alert(1)>", "entityType": "ATTRACTION", "status": "OPERATING", "queue": {"STANDBY": {"waitTime": 5}}},
        ]},
        "/entity/p-dlp/schedule": {"schedule": [{"date": "2026-10-22", "type": "OPERATING", "openingTime": iso(9, 30), "closingTime": iso(22)}]},
        "/entity/p-daw/children": {"children": [{"id": "crush", "name": "Crush's Coaster", "entityType": "ATTRACTION"}]},
        "/entity/p-daw/live": {"liveData": [{"id": "crush", "name": "Crush's Coaster", "entityType": "ATTRACTION", "status": "OPERATING", "queue": {"STANDBY": {"waitTime": 75}}}]},
        "/entity/p-daw/schedule": {"schedule": []},
    }
    body = routes.get(path)
    if body is None:
        return {"status": 404, "body": "{}", "headers": {"access-control-allow-origin": "*"}}
    return {"status": 200, "body": json.dumps(body), "content_type": "application/json", "headers": {"access-control-allow-origin": "*"}}


def onboard(page: Page, *, child_cm: int | None = 110, budget: int = 20) -> None:
    page.goto(URL)
    expect(page.get_by_role("heading", name="Votre groupe")).to_be_visible()
    page.get_by_label("Nombre de personnes").fill("3")
    if child_cm is not None:
        page.get_by_label("Il y a des enfants dans le groupe").check()
        page.get_by_label("Taille de l’enfant 1 (cm)").fill(str(child_cm))
    page.get_by_label("Budget Premier Access par personne (€)").fill(str(budget))
    page.get_by_role("button", name="Commencer la visite").click()
    expect(page.get_by_role("heading", name="Ma liste")).to_be_visible()


def set_priority(page: Page, ride: str, label: str) -> None:
    page.get_by_role("radiogroup", name=f"Priorité pour {ride}").get_by_role("radio", name=label, exact=True).check()


def tab(page: Page, name: str) -> None:
    page.get_by_role("navigation", name="Navigation principale").get_by_role("button", name=name).click()


GLANCE = {"Coupe-file": "Premier Access conseillé", "Météo": "Météo du parc", "Groupes": "Groupes séparés", "Carnet": "Carnet du jour", "Ensuite": "Ensuite"}


def glance(page: Page, label: str) -> None:
    """Open a tile of « La journée en un coup d’œil » (Maintenant), unless its panel is already shown."""
    if page.get_by_role("region", name=GLANCE[label]).count():
        return
    page.get_by_role("region", name="La journée en un coup d’œil").get_by_role("button", name=re.compile("^" + label)).click()
    expect(page.get_by_role("region", name=GLANCE[label])).to_be_visible()


def sign_title(page: Page) -> str:
    return page.locator("#next-title").inner_text().strip()


def run(browser: Browser) -> None:
    ctx, page, errors = new_page(browser)

    @scenario("US1 Profil : taille de l'enfant exclut les attractions interdites")
    def s1():
        onboard(page)
        shot(page, "01-liste")
        indiana = page.get_by_role("group", name="Indiana Jones and the Temple of Peril")
        expect(indiana.get_by_text("Réservée aux personnes d'au moins 140 cm")).to_be_visible()
        expect(indiana.get_by_role("radio")).to_have_count(0)

    @scenario("Ma liste : priorités et séance de spectacle")
    def s2():
        for ride in ["Peter Pan's Flight", "Big Thunder Mountain", "Buzz Lightyear Laser Blast", "Crush's Coaster"]:
            set_priority(page, ride, "Incontournable")
        for ride in ["Dumbo the Flying Elephant", '"it\'s a small world"']:
            set_priority(page, ride, "Si possible")
        expect(page.get_by_text("6 choix (attractions, rencontres et spectacles), dont 4 incontournables.")).to_be_visible()
        group = page.get_by_role("radiogroup", name="Séance de Célébration à Arendelle")
        group.get_by_role("radio", name="14:00").check()
        expect(group.get_by_role("radio", name="14:00")).to_be_checked()

    state: dict[str, str] = {}

    @scenario("US2 Maintenant : prochaine étape lisible en un écran")
    def s3():
        tab(page, "Maintenant")
        title = sign_title(page)
        assert title, "titre vide"
        state["first"] = title
        facts = page.locator(".facts").inner_text()
        assert re.search(r"\d+ min", facts) and re.search(r"\d{2}:\d{2}", facts), facts
        box = page.locator(".sign").bounding_box()
        assert box and box["y"] + box["height"] <= 844, f"panneau hors écran: {box}"
        # One screen: the needs and the first tiles of the day stay above the tab bar (0.33).
        bar = page.locator(".tabbar").bounding_box()
        assert bar
        for sel in [".need", ".glance-tiles li >> nth=0"]:
            b = page.locator(sel).bounding_box()
            assert b and b["y"] + b["height"] <= bar["y"], f"{sel} sous la barre d'onglets: {b}, barre {bar}"
        shot(page, "02-maintenant")

    @scenario("Étape terminée : position et plan mis à jour")
    def s4():
        page.get_by_role("button", name=re.compile("Attraction faite|Spectacle vu|Repas terminé")).click()
        expect(page.locator("#next-title")).not_to_have_text(state["first"])
        # The new ticket takes the focus, and the first exploit is celebrated (status message).
        expect(page.locator("#next-title")).to_be_focused()
        expect(page.locator(".celebration-region[role=status]")).to_contain_text("Premier tampon")
        # Carnet du jour (a tile of the day): one stamp, named after the step just done.
        expect(page.get_by_role("button", name=re.compile("^Carnet"))).to_contain_text("1 tampon")
        glance(page, "Carnet")
        stamps = page.get_by_role("list", name="Tampons du jour").locator("li.stamp:not(.stamp-slot)")
        expect(stamps).to_have_count(1)
        expect(stamps.first).to_contain_text(state["first"])
        expect(page.locator(".carnet-sum")).to_contain_text("1 attraction")
        shot(page, "02b-carnet")
        expect(page.get_by_role("list", name="Tampons du jour")).to_be_visible()
        expect(page.locator(".medal-won", has_text="Premier tampon")).to_have_count(1)

    @scenario("US5 Plan : arrivée au spectacle avant l'heure, marge comprise")
    def s5():
        tab(page, "Plan")
        stop = page.locator(".stop.show", has_text="Célébration à Arendelle")
        expect(stop).to_be_visible()
        meta = stop.locator(".stop-meta").inner_text()
        m = re.search(r"Arrivée (\d{2}):(\d{2}), début (\d{2}):(\d{2})", meta)
        assert m, meta
        arrive = int(m[1]) * 60 + int(m[2])
        start = int(m[3]) * 60 + int(m[4])
        assert start == 14 * 60, meta
        assert start - arrive >= 10, f"marge insuffisante: {meta}"
        shot(page, "03-plan")

    @scenario("US3 Panne : replanification < 10 s et alerte")
    def s6():
        tab(page, "Maintenant")
        before = sign_title(page)
        tab(page, "Groupe")
        btn = page.get_by_role("button", name=re.compile("^Simuler une panne de "))
        target = btn.inner_text().replace("Simuler une panne de ", "")
        t0 = time.perf_counter()
        btn.click()
        tab(page, "Maintenant")
        expect(page.get_by_role("region", name="Alertes")).to_contain_text(f"{target} est en panne")
        assert time.perf_counter() - t0 < 10
        if target == before:
            expect(page.locator("#next-title")).not_to_have_text(before)
        tab(page, "Plan")
        expect(page.locator("ul.reasons li", has_text=target)).to_contain_text("Fermée ou en panne")
        shot(page, "04-panne")

    @scenario("US8 Signalement : attente réelle en deux gestes, saisie validée")
    def s7():
        tab(page, "Maintenant")
        page.locator(".sign").get_by_role("button", name="Signaler").click()
        dialog = page.get_by_role("dialog")
        expect(dialog).to_be_visible()
        dialog.get_by_label("J'ai réellement attendu (minutes)").fill("-4")
        dialog.get_by_role("button", name="Envoyer l'attente").click()
        expect(dialog.get_by_role("status")).to_contain_text("entre 0 et 300")
        dialog.get_by_label("J'ai réellement attendu (minutes)").fill("5")
        dialog.get_by_role("button", name="Envoyer l'attente").click()
        expect(dialog.get_by_role("status")).to_contain_text("Merci")
        shot(page, "05-signalement")
        dialog.get_by_role("button", name="Fermer").click()
        expect(dialog).to_be_hidden()

    @scenario("US6 Premier Access : conseil chiffré puis créneau intégré au plan")
    def s8():
        tab(page, "Groupe")
        page.get_by_label("Aller à l'heure").fill("13:00")
        page.get_by_role("button", name="Aller à cette heure").click()
        tab(page, "Maintenant")
        glance(page, "Coupe-file")
        panel = page.locator("section.panel", has_text="Premier Access conseillé")
        expect(panel).to_be_visible()
        name = re.split(r"\s*:\s*", panel.locator("h2").inner_text(), maxsplit=1)[1]
        assert re.search(r"\d+ min gagnées", panel.inner_text())
        shot(page, "06-premier-access")
        panel.get_by_role("button", name="J'ai acheté").click()
        panel.get_by_role("button", name="Enregistrer le créneau").click()
        tab(page, "Plan")
        expect(page.locator(".stop.pa", has_text=name)).to_be_visible()

    @scenario("Persistance : l'état survit au rechargement")
    def s9():
        page.reload()
        expect(page.get_by_role("navigation", name="Navigation principale")).to_be_visible()
        tab(page, "Plan")
        expect(page.get_by_role("heading", name="Déjà fait ou retiré")).to_be_visible()

    @scenario("US7 Hors-ligne : l'application se recharge sans réseau")
    def s10():
        page.evaluate("async () => { await navigator.serviceWorker.ready; }")
        if not page.evaluate("navigator.serviceWorker.controller !== null"):
            page.reload()
            page.wait_for_function("navigator.serviceWorker.controller !== null", timeout=15000)
        ctx.set_offline(True)
        page.reload()
        expect(page.get_by_role("navigation", name="Navigation principale")).to_be_visible()
        tab(page, "Plan")
        expect(page.get_by_role("heading", name="Plan du jour")).to_be_visible()
        ctx.set_offline(False)

    @scenario("Carte : fond OSM, marqueurs, circuit numéroté et explications par tronçon")
    def s11():
        tab(page, "Carte")
        expect(page.locator(".leaflet-container")).to_be_visible()
        expect(page.locator("img.leaflet-tile-loaded").first).to_be_visible()
        assert page.evaluate("getComputedStyle(document.querySelector('img.leaflet-tile-loaded')).opacity") == "1", "tuiles invisibles"
        assert page.locator("path.mk-ride").count() >= 30
        expect(page.locator("path.mk-toilets")).to_have_count(2)
        expect(page.locator("path.route-next")).to_have_count(1)
        legs = page.locator("ol.legs li")
        assert legs.count() >= 3, legs.count()
        expect(page.locator(".stop-badge")).to_have_count(legs.count())
        assert re.search(r"\d+ min, \d+ m", legs.first.inner_text()), legs.first.inner_text()
        expect(page.locator("ol.legs")).to_contain_text("par ")
        expect(page.get_by_text("Trajets calculés sur les allées OpenStreetMap.")).to_be_visible()
        legs.nth(1).get_by_role("button", name=re.compile("^Voir le trajet vers")).click()
        shot(page, "07-carte")

    for fn in (s1, s2, s3, s4, s5, s6, s7, s8, s9, s10, s11):
        fn()
    console_errors = [e for e in errors if "Failed to load resource" not in e]
    results.append(("Aucune erreur JavaScript ni dialogue inattendu (parcours principal)", not console_errors, "; ".join(console_errors)[:300] or "ok"))
    ctx.close()


def run_security(browser: Browser) -> None:
    ctx, page, errors = new_page(browser)

    @scenario("Sécurité : stockage local hostile ignoré, aucun script exécuté")
    def sec():
        page.goto(URL)
        hostile = {
            "version": 1,
            "profile": {"size": 3, "smallestHeightCm": None, "singleRiderOk": True, "paBudgetEur": 10, "pace": "fast", "stroller": False, "lunch": {"enabled": False, "atMin": 750, "durationMin": 45}, "startPark": "dlp", "__proto__": {"admin": True}},
            "wishes": [["<img src=x onerror=alert(1)>", "must"], ["dlp-buzz", "must"], ["javascript:alert(1)", "nice"]],
            "day": {"dateKey": "2026-10-22", "done": ["<script>alert(1)</script>"], "shows": [{"showId": "x\"><svg onload=alert(1)>", "start": 1}]},
            "settings": {"source": "demo", "demoClock": {"base": "evil", "realBase": 0, "speed": 1000}},
        }
        page.evaluate("s => localStorage.setItem('parcpilote:v1', s)", json.dumps(hostile))
        page.reload()
        expect(page.get_by_role("navigation", name="Navigation principale")).to_be_visible()
        stored = page.evaluate("JSON.parse(localStorage.getItem('parcpilote:v1'))")
        assert stored["wishes"] == [["dlp-buzz", "must"]], stored["wishes"]
        assert page.evaluate("({}).admin") is None
        assert page.locator("img[src='x']").count() == 0
        assert not [e for e in errors if "dialog" in e], errors

    @scenario("Sécurité : CSP stricte présente (script-src 'self', pas d'inline)")
    def csp():
        content = page.locator("meta[http-equiv='Content-Security-Policy']").get_attribute("content") or ""
        assert "script-src 'self'" in content and "unsafe-inline" not in content and "connect-src 'self' https://api.themeparks.wiki https://overpass-api.de https://api.open-meteo.com;" in content, content
        blocked = page.evaluate(
            """() => new Promise((resolve) => {
                document.addEventListener('securitypolicyviolation', () => resolve(true), { once: true });
                const s = document.createElement('script'); s.textContent = 'window.__pwned = 1'; document.body.appendChild(s);
                setTimeout(() => resolve(window.__pwned !== 1), 500);
            })"""
        )
        assert blocked, "un script inline a pu s'exécuter"

    sec()
    csp()
    ctx.close()


def onboard_at(page: Page, destination: str) -> None:
    """Onboarding for another park: choose it first, then a group of 2 adults."""
    page.goto(URL)
    expect(page.get_by_role("heading", name="Votre groupe")).to_be_visible()
    page.get_by_label("Où allez-vous ?").select_option(label=destination)
    page.get_by_label("Nombre de personnes").fill("2")
    page.get_by_role("button", name="Commencer la visite").click()
    expect(page.get_by_role("heading", name="Ma liste")).to_be_visible()


def run_parks(browser: Browser) -> None:
    """Other parks: one with a live feed (Parc Astérix), one without (Puy du Fou, manual mode)."""
    axe = Path(os.environ.get("AXE_PATH", ROOT / "node_modules/axe-core/axe.min.js")).read_text()
    ctx, page, errors = new_page(browser, live_mock=True)

    @scenario("Autres parcs : Parc Astérix en direct, sans options propres à Disney")
    def asterix():
        page.clock.set_fixed_time(DAY_10H)
        onboard_at(page, "Parc Astérix (Plailly)")
        expect(page.locator(".status")).to_contain_text("En direct")
        expect(page.get_by_role("group", name="Tonnerre de Zeus").locator(".item-meta")).to_contain_text("40 min")
        expect(page.get_by_role("group", name="OzIris").locator(".item-meta")).to_contain_text("En panne")
        assert page.get_by_role("radiogroup", name="Parc").count() == 0, "filtre de parc affiché pour un parc unique"
        # Heights read from each ride's document: enforced when clear, otherwise to check on site.
        expect(page.get_by_role("group", name="Goudurix").locator(".item-meta")).to_contain_text("120 cm min.")
        expect(page.get_by_role("group", name="Goudurix").locator(".item-meta")).to_contain_text("À vérifier sur place")
        expect(page.get_by_role("group", name="Tonnerre de Zeus").locator(".item-meta")).to_contain_text("120 cm indiqués")
        expect(page.get_by_role("group", name="OzIris").locator(".item-meta")).to_contain_text("Type et taille non renseignés")
        set_priority(page, "Tonnerre de Zeus", "Incontournable")
        set_priority(page, "Goudurix", "Si possible")
        tab(page, "Maintenant")
        expect(page.locator("#next-title")).to_have_text(re.compile("Tonnerre de Zeus|Goudurix"))
        tab(page, "Groupe")
        expect(page.get_by_label("Destination")).to_have_value("asterix")
        assert page.get_by_text("Carte Facilité").count() == 0
        assert page.get_by_text("Heures de Magie en Plus").count() == 0
        assert page.get_by_role("radio", name="Démonstration").count() == 0
        expect(page.get_by_label("Budget coupe-file payant par personne (€)")).to_be_visible()
        # Back to Disneyland Paris: its own list comes back.
        page.get_by_label("Destination").select_option("dlp")
        tab(page, "Ma liste")
        expect(page.get_by_role("radiogroup", name="Parc")).to_be_visible()
        tab(page, "Groupe")
        page.get_by_label("Destination").select_option("asterix")
        tab(page, "Ma liste")
        expect(page.get_by_role("radiogroup", name="Priorité pour Tonnerre de Zeus").get_by_role("radio", name="Incontournable", exact=True)).to_be_checked()
        assert not [e for e in errors if "dialog" in e], errors
        shot(page, "20-asterix")

    asterix()
    ctx.close()

    ctx, page, errors = new_page(browser, live_mock=True, bypass_csp=True)

    @scenario("Autres parcs : Puy du Fou en mode estimé (spectacle et séance saisis)")
    def puy():
        page.clock.set_fixed_time(DAY_10H)
        onboard_at(page, "Puy du Fou (Les Epesses)")
        expect(page.locator(".status")).to_contain_text("Estimé")
        expect(page.locator(".banner").first).to_contain_text("Mode estimé")
        add = page.locator("details.add-place")
        if add.get_attribute("open") is None:
            add.locator("summary").click()
        page.get_by_label("Nom", exact=True).fill("Le Signe du Triomphe")
        page.get_by_label("Durée (minutes)").fill("35")
        page.get_by_role("button", name="Ajouter", exact=True).click()
        show = page.get_by_role("group", name="Le Signe du Triomphe")
        expect(show).to_be_visible()
        show.get_by_label("Séance du programme").fill("14:30")
        show.get_by_role("button", name="Ajouter la séance").click()
        show.get_by_role("radiogroup", name="Séance de Le Signe du Triomphe").get_by_role("radio", name="14:30").check()
        # A place without session (0.22): marked « visite libre », it becomes plannable like a ride.
        if add.get_attribute("open") is None:
            add.locator("summary").click()
        page.get_by_label("Nom", exact=True).fill("Le labyrinthe")
        page.get_by_role("button", name="Ajouter", exact=True).click()
        page.get_by_role("group", name="Le labyrinthe").get_by_role("button", name=re.compile("^Visite libre, sans séance")).click()
        maze = page.get_by_role("group", name="Le labyrinthe")
        expect(maze).to_contain_text("Visite libre, environ 35 min")
        set_priority(page, "Le labyrinthe", "Incontournable")
        tab(page, "Plan")
        expect(page.locator("main")).to_contain_text("Le labyrinthe")
        expect(page.locator("main")).to_contain_text("Le Signe du Triomphe")
        expect(page.locator("main")).to_contain_text("14:30")
        tab(page, "Groupe")
        expect(page.get_by_role("heading", name="Horaires du jour")).to_be_visible()
        page.get_by_label("Fermeture").fill("20:00")
        page.get_by_role("button", name="Enregistrer les horaires").click()
        expect(page.get_by_text("Horaires enregistrés, plan recalculé.")).to_be_visible()
        # Leaving time and arrival before shows (0.22).
        page.get_by_label("Heure de départ du parc (facultatif)").fill("03:00")
        page.get_by_role("button", name="Enregistrer", exact=True).click()
        expect(page.get_by_label("Heure de départ du parc (facultatif)")).to_have_attribute("aria-invalid", "true")
        page.get_by_label("Heure de départ du parc (facultatif)").fill("18:30")
        page.get_by_role("radio", name="Juste à l’heure").check()
        page.get_by_role("button", name="Enregistrer", exact=True).click()
        expect(page.get_by_text("Enregistré, plan recalculé.")).to_be_visible()
        problems = []
        for name in ("Ma liste", "Groupe"):
            tab(page, name)
            page.wait_for_timeout(150)
            page.add_script_tag(content=axe)
            res = page.evaluate(AXE_RUN % "{ runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] }")
            for v in res["violations"]:
                if v["impact"] in ("serious", "critical", "moderate"):
                    problems.append(f"{name}: {v['id']} ({len(v['nodes'])}) {v['nodes'][0]['target']}")
        assert not problems, " | ".join(problems)
        assert not [e for e in errors if "dialog" in e], errors
        shot(page, "21-puy-du-fou")

    @scenario("Puy du Fou : programme collé, vérifié puis ajouté à la journée (RGAA)")
    def puy_import():
        tab(page, "Ma liste")
        panel = page.locator("details.programme-import")
        panel.locator("summary").click()
        link = panel.get_by_role("link", name=re.compile("Programme officiel de Puy du Fou"))
        expect(link).to_have_attribute("href", "https://www.puydufou.com/france/fr/program-day/download-today")
        expect(link).to_have_attribute("target", "_blank")
        page.get_by_role("button", name="Analyser le texte").click()
        expect(panel.get_by_role("status")).to_contain_text("Collez d’abord le texte")
        page.get_by_label("Texte du programme").fill(
            "PROGRAMME DU JOUR\nOuverture 9h30 - Fermeture 19h00\nLe Signe du Triomphe 11h30 - 17h00\n"
            "Le Bal des Oiseaux Fantômes\n12h15\n<img src=x onerror=alert(1)> Final 21h"
        )
        page.get_by_role("button", name="Analyser le texte").click()
        heading = page.get_by_role("heading", name="Informations reconnues")
        expect(heading).to_be_focused()
        expect(page.get_by_role("checkbox", name="Ouvert de 09:30 à 19:00")).to_be_checked()
        expect(page.get_by_role("checkbox", name=re.compile("Le Signe du Triomphe.*11:30, 17:00"))).to_be_checked()
        oiseaux = page.get_by_role("checkbox", name=re.compile("Le Bal des Oiseaux Fantômes.*12:15"))
        expect(oiseaux).not_to_be_checked()
        hostile = page.get_by_role("checkbox", name=re.compile("Final.*21:00"))
        expect(hostile).not_to_be_checked()
        assert page.locator("img[src=x]").count() == 0, "balise du texte collé insérée dans la page"
        oiseaux.check()
        problems = []
        for _ in (1, 2):
            page.add_script_tag(content=axe)
            res = page.evaluate(AXE_RUN % "{ runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] }")
            problems += [f"{v['id']} ({len(v['nodes'])}) {v['nodes'][0]['target']}" for v in res["violations"] if v["impact"] in ("serious", "critical", "moderate")]
            if page.get_by_role("button", name="Ajouter à ma journée").count() == 0:
                break
            shot(page, "22-puy-import-apercu")
            page.get_by_role("button", name="Ajouter à ma journée").click()
            expect(panel.get_by_role("status")).to_contain_text("informations ajoutées")
        assert not problems, " | ".join(problems)
        signe = page.get_by_role("radiogroup", name="Séance de Le Signe du Triomphe")
        for t in ("11:30", "14:30", "17:00"):
            expect(signe.get_by_role("radio", name=t)).to_be_visible()
        expect(page.get_by_role("radiogroup", name="Séance de Le Bal des Oiseaux Fantômes").get_by_role("radio", name="12:15")).to_be_visible()
        assert page.get_by_role("group", name=re.compile("Final")).count() == 0, "spectacle non coché ajouté"
        tab(page, "Groupe")
        expect(page.get_by_label("Fermeture")).to_have_value("19:00")
        assert not [e for e in errors if "dialog" in e or "pageerror" in e], errors

    puy()
    puy_import()
    ctx.close()


def run_live(browser: Browser) -> None:
    ctx, page, errors = new_page(browser, live_mock=True)

    @scenario("Direct : données ThemeParks.wiki affichées, noms hostiles échappés")
    def live():
        onboard(page, child_cm=None, budget=0)
        expect(page.locator(".status")).to_contain_text("En direct")
        peter = page.get_by_role("group", name="Peter Pan's Flight")
        expect(peter.locator(".item-meta")).to_contain_text("55 min")
        expect(page.get_by_role("group", name="Big Thunder Mountain").locator(".item-meta")).to_contain_text("En panne")
        expect(page.get_by_role("group", name="<img src=x onerror=alert(1)>")).to_be_visible()
        assert page.locator("img[src='x']").count() == 0
        assert not [e for e in errors if "dialog" in e], errors
        shot(page, "08-direct")

    live()
    ctx.close()

    ctx, page, errors = new_page(browser, live_mock=True, meteo=meteo_body(DAY_10H, 30), bypass_csp=True)

    @scenario("Météo du parc : pluie annoncée, attractions couvertes, source citée (RGAA)")
    def weather():
        onboard(page, child_cm=None, budget=0)
        set_priority(page, "Peter Pan's Flight", "Incontournable")
        tab(page, "Maintenant")
        glance(page, "Météo")
        panel = page.get_by_role("region", name="Météo du parc")
        expect(panel).to_contain_text(re.compile(r"Pluie dans \d+ min \(vers \d\d:\d\d\), pendant environ \d+ min\."))
        # The sky as a picture, with its text alternative, and the next hours.
        expect(panel.get_by_role("img", name="Éclaircies")).to_be_visible()
        expect(panel.get_by_role("list", name="Prochaines heures").get_by_role("listitem")).to_have_count(3)
        expect(panel.get_by_role("list", name="Prochaines heures")).to_contain_text("Pluie")
        expect(panel.get_by_role("link", name=re.compile("Open-Meteo.com"))).to_have_attribute("href", "https://open-meteo.com/")
        expect(page.get_by_role("region", name="Alertes")).to_contain_text("Pluie dans")
        page.add_script_tag(content=Path(os.environ.get("AXE_PATH", ROOT / "node_modules/axe-core/axe.min.js")).read_text())
        res = page.evaluate(AXE_RUN % "{ runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] }")
        problems = [f"{v['id']} {v['nodes'][0]['target']}" for v in res["violations"] if v["impact"] in ("serious", "critical", "moderate")]
        assert not problems, problems
        assert not [e for e in errors if "pageerror" in e], errors

    weather()
    ctx.close()

    ctx, page, errors = new_page(browser, live_mock=True)

    @scenario("Soir, parcs fermés : préparer la visite sur une journée simulée")
    def evening():
        page.clock.set_fixed_time(datetime(2026, 10, 22, 23, 15, tzinfo=PARIS))
        onboard(page, child_cm=None, budget=0)
        set_priority(page, "Peter Pan's Flight", "Incontournable")
        tab(page, "Maintenant")
        expect(page.get_by_role("heading", name="Les parcs sont fermés")).to_be_visible()
        page.get_by_role("button", name="Préparer sur une journée simulée").click()
        expect(page.locator(".status")).to_contain_text("Démo")
        expect(page.locator("#next-title")).to_have_text("Peter Pan's Flight")

    evening()
    ctx.close()

    axe = Path(os.environ.get("AXE_PATH", ROOT / "node_modules/axe-core/axe.min.js")).read_text()

    def check_axe(page: Page, where: str) -> None:
        page.add_script_tag(content=axe)
        res = page.evaluate(AXE_RUN % "{ runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] }")
        problems = [f"{v['id']} ({len(v['nodes'])}) {v['nodes'][0]['target']}" for v in res["violations"] if v["impact"] in ("serious", "critical", "moderate")]
        assert not problems, f"{where} : " + " | ".join(problems)

    ctx, page, errors = new_page(browser, live_mock=True, attente=wait_model_body(), bypass_csp=True)

    @scenario("Relevés des attentes, notes et avis récents : creux habituels, pannes, note sur le billet, crédit ThemeParks.wiki (RGAA)")
    def insights():
        onboard(page, child_cm=None, budget=0)
        peter = page.get_by_role("group", name="Peter Pan's Flight")
        expect(peter.locator(".usual-times")).to_have_text("D’habitude en semaine : environ 55 min\u00a0; moins d’attente 13 h–14 h (≈ 20 min).")
        expect(page.get_by_role("group", name="Big Thunder Mountain").locator(".usual-times")).to_contain_text("Souvent arrêtée (15 % du temps relevé).")
        facts = page.locator("details.park-facts")
        facts.locator("summary").click()
        expect(facts).to_contain_text("Peter Pan's Flight : environ 55 min")
        expect(facts.get_by_role("link", name=re.compile("Powered by ThemeParks.wiki"))).to_have_attribute("href", "https://themeparks.wiki/")
        reviews = peter.get_by_role("link", name=re.compile("Avis récents"))
        href = reviews.get_attribute("href") or ""
        assert href.startswith("https://www.google.com/search?q=") and "tbs=qdr:m" in href and "Peter%20Pan" in href, href
        expect(reviews).to_have_attribute("rel", re.compile("noopener"))
        peter.get_by_role("button", name="Ajouter une note sur Peter Pan's Flight").click()
        note = peter.get_by_label("Ma note sur Peter Pan's Flight")
        note.fill("Faire à l’ouverture <b>vite</b>")
        note.blur()
        set_priority(page, "Peter Pan's Flight", "Incontournable")
        check_axe(page, "relevés, avis récents et notes")
        tab(page, "Maintenant")
        expect(page.locator(".ticket-note")).to_have_text("Votre note : Faire à l’ouverture <b>vite</b>")
        assert page.locator(".ticket-note b").count() == 0
        expect(page.locator(".live-credit").get_by_role("link", name="Powered by ThemeParks.wiki")).to_be_visible()
        page.reload()
        tab(page, "Ma liste")
        expect(page.get_by_label("Ma note sur Peter Pan's Flight")).to_have_value("Faire à l’ouverture <b>vite</b>")
        assert not [e for e in errors if "pageerror" in e or "dialog" in e], errors
        shot(page, "28-releves")

    insights()
    ctx.close()


def run_visit(browser: Browser) -> None:
    """0.9.0 : préparer une visite à venir, imprévus pendant la visite, enfants d'abord."""
    axe = Path(os.environ.get("AXE_PATH", ROOT / "node_modules/axe-core/axe.min.js")).read_text()

    def check_axe(page: Page, where: str) -> None:
        page.add_script_tag(content=axe)
        res = page.evaluate(AXE_RUN % "{ runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] }")
        problems = [f"{v['id']} ({len(v['nodes'])}) {v['nodes'][0]['target']}" for v in res["violations"] if v["impact"] in ("serious", "critical", "moderate")]
        assert not problems, f"{where} : " + " | ".join(problems)

    ctx, page, errors = new_page(browser, live_mock=True, bypass_csp=True)

    @scenario("Préparer une visite à venir : jour choisi, par où commencer, hors-ligne (RGAA)")
    def prep():
        page.clock.set_fixed_time(datetime(2026, 10, 22, 23, 15, tzinfo=PARIS))
        onboard(page, child_cm=None, budget=0)
        set_priority(page, "Peter Pan's Flight", "Incontournable")
        set_priority(page, "Big Thunder Mountain", "Incontournable")
        tab(page, "Maintenant")
        page.get_by_role("button", name="Préparer ma prochaine visite").click()
        expect(page.get_by_role("heading", level=1)).to_have_text("Plan prévisionnel : vendredi 23 octobre")
        start = page.locator("section.start-card")
        expect(start).to_contain_text("Soyez à l’entrée")
        expect(start.locator("ol li").first).to_be_visible()
        expect(page.locator(".forecast-note")).to_contain_text("Attentes estimées")
        route = page.get_by_role("list", name="Étapes dans l'ordre")
        expect(route).to_contain_text("Peter Pan's Flight")
        expect(route).to_contain_text("Big Thunder Mountain")
        assert route.get_by_role("button").count() == 0, "actions du jour affichées sur un prévisionnel"
        check_axe(page, "prévisionnel")
        shot(page, "23-previsionnel")
        page.get_by_role("button", name="Préparer le hors-ligne").click()
        expect(page.locator("#ready-title ~ p[role=status]")).to_contain_text("Prêt pour le hors-ligne")
        page.get_by_label("Jour", exact=True).select_option(label="Aujourd’hui, en direct")
        expect(page.get_by_role("heading", level=1)).to_have_text("Plan du jour")
        assert not [e for e in errors if "pageerror" in e or "dialog" in e], errors

    prep()
    ctx.close()

    # The phone stands at Disney Adventure World's gates (position emulated, kept on the phone).
    ctx, page, errors = new_page(browser, live_mock=True, bypass_csp=True, geolocation={"latitude": 48.8682, "longitude": 2.7796}, permissions=["geolocation"])
    # Both parks open that day (the shared mock leaves Disney Adventure World's calendar empty).
    daw_hours = json.dumps({"schedule": [{"date": "2026-10-22", "type": "OPERATING", "openingTime": "2026-10-22T09:30:00+02:00", "closingTime": "2026-10-22T21:00:00+02:00"}]})
    ctx.route("**/entity/p-daw/schedule", lambda route: route.fulfill(status=200, body=daw_hours, content_type="application/json", headers={"access-control-allow-origin": "*"}))

    @scenario("Visite programmée sur deux parcs : parc conseillé, choix forcé, changement de parc, simulation, démarrage à l'entrée (RGAA)")
    def programmed():
        page.clock.set_fixed_time(datetime(2026, 10, 22, 7, 30, tzinfo=PARIS))
        onboard(page, child_cm=None, budget=0)
        for name in ("Peter Pan's Flight", "Big Thunder Mountain", "Crush's Coaster", "The Twilight Zone Tower of Terror"):
            set_priority(page, name, "Incontournable")
        tab(page, "Plan")
        day = page.locator("#plan-day option", has_text="jeu. 22 oct.").first.get_attribute("value")
        page.get_by_label("Jour", exact=True).select_option(value=day)
        advice = page.get_by_role("region", name="Par quel parc commencer ?")
        expect(advice).to_contain_text("Je vous conseille de commencer par")
        radios = advice.get_by_role("radiogroup", name="Commencer par").get_by_role("radio") if advice.get_by_role("radiogroup").count() else advice.get_by_role("radio")
        expect(radios).to_have_count(2)
        expect(page.locator("section.start-card")).to_contain_text("Changer de parc vers")
        balance = page.get_by_role("region", name="Bilan coupe-file")
        expect(balance).to_contain_text(re.compile(r"Avec le Premier Access sur .+ : environ \d"))
        expect(balance).to_contain_text("Prix et créneaux à vérifier le jour même")
        # The group forces the other park: the day is organised again.
        other = advice.locator("label.choice", has=page.locator("input:not(:checked)"))
        other_name = other.locator("strong").inner_text()
        other.locator("input").check()
        expect(advice).to_contain_text(f"Vous avez choisi de commencer par {other_name}")
        # Simulation from a place, at a time of day.
        sim = page.get_by_role("region", name="Simuler la visite")
        sim.get_by_label("Point de départ").select_option(label="Phantom Manor")
        sim.get_by_label("Heure").fill("14:00")
        sim.get_by_role("button", name="Simuler").click()
        expect(page.locator("#start-title")).to_have_text("Simulation depuis Phantom Manor, à 14:00")
        check_axe(page, "visite programmée : conseil, simulation")
        sim.get_by_role("button", name="Revenir à l’ouverture").click()
        expect(page.locator("#start-title")).to_have_text("Par où commencer")
        page.get_by_role("button", name="Programmer cette visite").click()
        expect(page.locator(".visit-programmed")).to_contain_text(f"Visite programmée : on commence par {other_name} (votre choix)")
        # On the day, Now waits for « On commence », and the position notices the gates.
        tab(page, "Maintenant")
        card = page.get_by_role("region", name="Visite programmée aujourd’hui")
        expect(card).to_contain_text(f"On commence par {other_name} (votre choix).")
        card.get_by_role("button", name="Activer la position").click()
        card = page.get_by_role("region", name="Vous êtes à l’entrée de Disney Adventure World")
        expect(card).to_be_visible()
        check_axe(page, "visite programmée : arrivée à l'entrée")
        if other_name != "Disney Adventure World":
            expect(card).to_contain_text("Vous êtes devant Disney Adventure World : vous pouvez aussi commencer par ce parc.")
        card.get_by_role("button", name=f"On commence par {other_name}").click()
        expect(page.get_by_role("region", name="Alertes")).to_contain_text(f"C’est parti : la visite commence par {other_name}")
        expect(page.locator("section.visit-start")).to_have_count(0)
        assert not [e for e in errors if "pageerror" in e or "dialog" in e], errors

    programmed()
    ctx.close()

    # Two days ahead. Today's feed publishes Célébration à Arendelle's sessions (usual ones later).
    ctx, page, errors = new_page(browser, live_mock=True, bypass_csp=True)
    iso = lambda h, m=0: f"2026-10-22T{h:02d}:{m:02d}:00+02:00"  # noqa: E731
    cors = {"access-control-allow-origin": "*"}
    daw_children = json.dumps({"children": [
        {"id": "crush", "name": "Crush's Coaster", "entityType": "ATTRACTION"},
        {"id": "arendelle", "name": "Célébration à Arendelle", "entityType": "SHOW"},
        {"id": "magician", "name": "Mickey and the Magician", "entityType": "SHOW"},
    ]})
    daw_live = json.dumps({"liveData": [
        {"id": "crush", "name": "Crush's Coaster", "entityType": "ATTRACTION", "status": "OPERATING", "queue": {"STANDBY": {"waitTime": 75}}},
        {"id": "arendelle", "name": "Célébration à Arendelle", "entityType": "SHOW", "status": "OPERATING", "showtimes": [{"type": "Performance", "startTime": iso(h)} for h in (11, 14, 17)]},
        {"id": "magician", "name": "Mickey and the Magician", "entityType": "SHOW", "status": "OPERATING"},
    ]})
    ctx.route("**/entity/p-daw/schedule", lambda route: route.fulfill(status=200, body=daw_hours, content_type="application/json", headers=cors))
    ctx.route("**/entity/p-daw/children", lambda route: route.fulfill(status=200, body=daw_children, content_type="application/json", headers=cors))
    ctx.route("**/entity/p-daw/live", lambda route: route.fulfill(status=200, body=daw_live, content_type="application/json", headers=cors))

    @scenario("Préparer plusieurs journées : parcs de chaque jour, spectacle à séance imposée ou au meilleur moment (RGAA)")
    def several_days():
        page.clock.set_fixed_time(datetime(2026, 10, 22, 10, 0, tzinfo=PARIS))
        onboard(page, child_cm=None, budget=0)
        set_priority(page, "Peter Pan's Flight", "Incontournable")
        set_priority(page, "Crush's Coaster", "Incontournable")
        tab(page, "Groupe")
        prep = page.get_by_role("region", name="Préparer la visite")
        expect(prep).to_contain_text("Le jour J")
        for day in ("2026-10-23", "2026-10-24"):
            prep.get_by_label("Ajouter une journée").select_option(value=day)
            prep.get_by_role("button", name="Ajouter", exact=True).click()
        days = prep.get_by_role("list", name="Journées préparées")
        expect(days.get_by_role("listitem")).to_have_count(2)
        days.get_by_role("group", name="Parcs du ven. 23 oct.").get_by_label("Disney Adventure World").uncheck()
        days.get_by_role("group", name="Parcs du sam. 24 oct.").get_by_label("Disneyland Park").uncheck()
        # The last park of a day stays ticked.
        last = days.get_by_role("group", name="Parcs du sam. 24 oct.").get_by_label("Disney Adventure World")
        last.click()
        expect(last).to_be_checked()
        check_axe(page, "préparer la visite")
        if SHOTS:
            prep.screenshot(path=str(SHOTS / "33-preparer-la-visite.png"))
        days.get_by_role("button", name="Ma liste du ven. 23 oct.").click()
        expect(page.get_by_role("heading", level=1)).to_have_text("Ma liste : ven. 23 oct.")
        expect(page.get_by_role("radiogroup", name="Priorité pour Peter Pan's Flight")).to_be_visible()
        expect(page.get_by_role("radiogroup", name="Priorité pour Crush's Coaster")).to_have_count(0)
        page.get_by_label("Journée", exact=True).select_option(value="2026-10-24")
        expect(page.get_by_role("heading", level=1)).to_have_text("Ma liste : sam. 24 oct.")
        arendelle = page.get_by_role("radiogroup", name="Séance de Célébration à Arendelle")
        arendelle.get_by_role("radio", name="14:00").check()
        expect(page.get_by_role("group", name="Célébration à Arendelle")).to_contain_text("Séance imposée")
        magician = page.get_by_role("group", name="Mickey and the Magician")
        magician.get_by_label("Séance lue sur le programme").fill("15:30")
        magician.get_by_role("button", name="Ajouter la séance").click()
        expect(magician.get_by_role("radio", name="15:30")).to_be_visible()
        magician.get_by_role("radio", name="Au meilleur moment").check()
        expect(magician).to_contain_text("Le plan choisit la séance")
        check_axe(page, "Ma liste d'une journée préparée")
        if SHOTS:
            page.get_by_role("group", name="Célébration à Arendelle").screenshot(path=str(SHOTS / "34-spectacle-seance-imposee.png"))
            magician.screenshot(path=str(SHOTS / "35-spectacle-meilleur-moment.png"))
        tab(page, "Plan")
        page.get_by_label("Jour", exact=True).select_option(value="2026-10-24")
        route = page.get_by_role("list", name="Étapes dans l'ordre")
        expect(route).to_contain_text("Célébration à Arendelle")
        expect(route).to_contain_text("Mickey and the Magician")
        expect(route).to_contain_text("Crush's Coaster")
        expect(route).not_to_contain_text("Peter Pan's Flight")
        expect(route.locator("li", has_text="Célébration à Arendelle")).to_contain_text("14:00")
        expect(route.locator("li", has_text="Mickey and the Magician")).to_contain_text("15:30")
        check_axe(page, "plan d'une journée préparée avec spectacles")
        assert not [e for e in errors if "pageerror" in e or "dialog" in e], errors

    several_days()
    ctx.close()

    ctx, page, errors = new_page(browser, bypass_csp=True)

    @scenario("Profils de visite : aperçu, liste de départ, réglages conseillés, profil d'une journée (RGAA)")
    def visit_styles():
        page.clock.set_fixed_time(datetime(2026, 10, 22, 10, 0, tzinfo=PARIS))
        onboard(page, child_cm=None, budget=0)
        tab(page, "Groupe")
        prep = page.get_by_role("region", name="Préparer la visite")
        prep.get_by_text("Choisir un profil de visite").click()
        styles = prep.get_by_role("group", name="Profil de visite")
        styles.get_by_role("radio", name=re.compile("^Sensations fortes")).check()
        preview = prep.get_by_role("region", name="Ce que change le profil Sensations fortes")
        expect(preview).to_contain_text("Incontournables")
        expect(preview).to_contain_text("Big Thunder Mountain")
        expect(preview).to_contain_text("rythme rapide")
        check_axe(page, "aperçu d'un profil de visite")
        if SHOTS:
            prep.screenshot(path=str(SHOTS / "36-profil-de-visite.png"))
        # Empty list: one button.
        prep.get_by_role("button", name="Utiliser ce profil").click()
        expect(prep.get_by_role("status")).to_contain_text("Profil « Sensations fortes » appliqué")
        # Advised settings are in the form, saved by the visitor.
        expect(page.get_by_role("group", name="Rythme de marche").get_by_role("radio", name="Rapide")).to_be_checked()
        page.get_by_role("button", name="Enregistrer").click()
        tab(page, "Ma liste")
        expect(page.get_by_role("radiogroup", name="Priorité pour Big Thunder Mountain").get_by_role("radio", name="Incontournable", exact=True)).to_be_checked()
        expect(page.get_by_role("radiogroup", name="Priorité pour Dumbo the Flying Elephant").get_by_role("radio", name="Non", exact=True)).to_be_checked()
        # A prepared day gets its own profile.
        tab(page, "Groupe")
        prep.get_by_label("Ajouter une journée").select_option(value="2026-10-24")
        prep.get_by_role("button", name="Ajouter", exact=True).click()
        day = prep.get_by_role("list", name="Journées préparées").get_by_role("listitem").first
        day.locator("summary").click()
        day.get_by_role("radio", name=re.compile("^En tribu")).check()
        expect(day.get_by_role("region", name="Ce que change le profil En tribu avec des tout-petits")).to_contain_text("Dumbo the Flying Elephant")
        day.get_by_role("button", name="Remplacer la liste du sam. 24 oct.").click()
        expect(day.locator("summary")).to_contain_text("En tribu avec des tout-petits")
        check_axe(page, "profil d'une journée préparée")
        assert not [e for e in errors if "pageerror" in e or "dialog" in e], errors

    visit_styles()
    ctx.close()

    ctx, page, errors = new_page(browser, bypass_csp=True)

    @scenario("Imprévus : toilettes les plus proches, pause, « Plus tard » (RGAA)")
    def needs():
        onboard(page, child_cm=None, budget=0)
        set_priority(page, "Peter Pan's Flight", "Incontournable")
        set_priority(page, "Big Thunder Mountain", "Incontournable")
        tab(page, "Maintenant")
        first = sign_title(page)
        need = page.locator("section.need")
        need.get_by_role("button", name="Toilettes", exact=True).click()
        expect(need.get_by_role("button", name="Toilettes", exact=True)).to_have_attribute("aria-pressed", "true")
        expect(need.locator("ul.nearby li").first).to_contain_text("min à pied")
        check_axe(page, "un besoin")
        shot(page, "24-besoin-toilettes")
        need.get_by_role("button", name=re.compile("^Itinéraire vers")).first.click()
        expect(page.locator("path.route-focus")).to_have_count(1)
        expect(page.locator("#sel-title")).to_have_text("Toilettes")
        tab(page, "Maintenant")
        need.get_by_role("button", name="Pause", exact=True).click()
        need.get_by_role("button", name="15 min").click()
        banner = page.locator(".pause-banner")
        expect(banner).to_contain_text(re.compile(r"Pause jusqu’à \d\d:\d\d"))
        page.get_by_role("button", name="Reprendre maintenant").click()
        expect(banner).to_have_count(0)
        page.get_by_role("button", name=re.compile("^Plus tard")).click()
        expect(page.locator("#next-title")).not_to_have_text(first)
        tab(page, "Plan")
        expect(page.get_by_role("heading", name="Pour plus tard")).to_be_visible()
        expect(page.locator("ul.reasons").filter(has_text="revient vers")).to_contain_text(first)
        assert not [e for e in errors if "pageerror" in e or "dialog" in e], errors

    @scenario("Enfants d'abord : filtre « Pour les enfants » dans Ma liste")
    def kids():
        page.goto(URL)
        tab(page, "Groupe")
        page.get_by_label("Il y a des enfants dans le groupe").check()
        page.get_by_label("Taille de l’enfant 1 (cm)").fill("95")
        page.get_by_role("button", name="Enregistrer", exact=True).click()
        tab(page, "Ma liste")
        expect(page.get_by_text("Big Thunder Mountain", exact=True).first).to_be_visible()
        page.get_by_label("Pour les enfants").check()
        expect(page.get_by_text("Big Thunder Mountain", exact=True)).to_have_count(0)
        expect(page.get_by_text("Dumbo the Flying Elephant", exact=True).first).to_be_visible()
        expect(page.locator("#kids-hint")).to_contain_text("accessibles à 95 cm")
        check_axe(page, "filtre enfants")

    @scenario("Aide et avis : mode d'emploi, avis du testeur, effacement des données (RGAA)")
    def about():
        ctx.grant_permissions(["clipboard-read", "clipboard-write"])
        page.get_by_role("button", name="Aide et avis").click()
        expect(page.get_by_role("heading", level=1)).to_have_text("Aide et avis")
        expect(page).to_have_title("Aide et avis – ParcPilote")
        expect(page.get_by_text(re.compile(r"version \d+\.\d+\.\d+"))).to_be_visible()
        page.get_by_label("Problème").check()
        page.get_by_label("Votre message").fill("La carte ne s'ouvre pas <script>alert(1)</script>")
        tech = page.get_by_role("list", name="Informations techniques jointes")
        expect(tech).to_contain_text("Parc : Disneyland Paris")
        expect(tech).not_to_contain_text("Position :")
        check_axe(page, "aide et avis")
        shot(page, "25-aide-avis")
        page.get_by_role("button", name="Copier le message").click()
        status = page.locator("#feedback-title ~ p[role=status]")
        expect(status).to_contain_text(re.compile("copié|Copie impossible"))
        copied = page.evaluate("navigator.clipboard.readText().catch(() => '')")
        if copied:
            assert copied.startswith("Avis ParcPilote : Problème"), copied
            assert "Version : ParcPilote" in copied
        page.get_by_role("button", name="Effacer toutes mes données").click()
        page.get_by_role("button", name="Confirmer : tout effacer").click()
        expect(page.get_by_role("heading", name="Votre groupe")).to_be_visible()
        # Everything was erased; the app starts afresh (it may download the park map again).
        state = page.evaluate("JSON.parse(localStorage.getItem('parcpilote:v1') || '{}')")
        assert not state.get("profile") and not state.get("wishes"), state
        assert not [e for e in errors if "pageerror" in e or "dialog" in e], errors

    needs()
    kids()
    about()
    ctx.close()


def run_share(browser: Browser) -> None:
    """0.12.0 : partager le plan et la liste, liste reçue par lien, rappels."""
    axe = Path(os.environ.get("AXE_PATH", ROOT / "node_modules/axe-core/axe.min.js")).read_text()
    # No share sheet in a test browser: the app falls back to copying, which the test reads back.
    no_sheet = "delete Navigator.prototype.share"
    shared: dict[str, str] = {}

    ctx, page, errors = new_page(browser, bypass_csp=True, permissions=["clipboard-read", "clipboard-write"])
    ctx.add_init_script(no_sheet)

    @scenario("Partager le plan, la liste et la journée : horaires, lien de la liste, carnet")
    def share_plan():
        onboard(page, child_cm=None, budget=0)
        set_priority(page, "Peter Pan's Flight", "Incontournable")
        set_priority(page, "Big Thunder Mountain", "Si possible")
        tab(page, "Plan")
        page.get_by_role("button", name="Partager le plan avec le groupe").click()
        expect(page.locator("#share-plan-status")).to_contain_text("Copié")
        text = page.evaluate("navigator.clipboard.readText()")
        assert "Notre visite à Disneyland Paris" in text, text
        assert re.search(r"^\d\d:\d\d Peter Pan's Flight", text, re.M), text
        link = text.strip().splitlines()[-1]
        assert link.startswith(URL + "#liste=1~dlp~"), link
        assert "dlp-peter-pan!m" in link and "!n" in link, link
        shared["link"] = link
        tab(page, "Ma liste")
        page.get_by_role("button", name="Partager ma liste").click()
        expect(page.locator("#share-list-status")).to_contain_text("Copié")
        assert "Incontournables :\n- Peter Pan's Flight" in page.evaluate("navigator.clipboard.readText()")
        tab(page, "Maintenant")
        page.get_by_role("button", name=re.compile("Attraction faite|Spectacle vu")).click()
        glance(page, "Carnet")
        page.get_by_role("button", name="Partager notre journée").click()
        expect(page.locator("#share-day-status")).to_contain_text("Copié")
        day = page.evaluate("navigator.clipboard.readText()")
        assert day.startswith("Notre journée à Disneyland Paris : 1 attraction"), day

    share_plan()
    ctx.close()

    # Another phone receives the link.
    ctx, page, errors = new_page(browser, bypass_csp=True)

    @scenario("Liste reçue par lien : rien ne change sans accord, puis la même liste (RGAA)")
    def receive():
        onboard(page, child_cm=None, budget=0)
        page.goto(URL + "#liste=1~dlp~%3Cscript%3E!m")
        expect(page.locator(".alerts")).to_contain_text("Lien de liste illisible")
        page.goto(shared["link"])
        offer = page.get_by_role("region", name="Liste reçue")
        expect(offer).to_be_visible()
        expect(offer).to_be_focused()
        expect(offer).to_contain_text("Disneyland Paris : 2 attractions, dont 1 incontournable")
        assert "#liste" not in page.url, page.url
        page.add_script_tag(content=axe)
        res = page.evaluate(AXE_RUN % "{ runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] }")
        problems = [f"{v['id']} {v['nodes'][0]['target']}" for v in res["violations"] if v["impact"] in ("serious", "critical", "moderate")]
        assert not problems, problems
        offer.get_by_role("button", name="Utiliser cette liste").click()
        expect(page.get_by_role("region", name="Liste reçue")).to_have_count(0)
        expect(page.locator(".alerts")).to_contain_text("Liste reçue appliquée : 2 attractions")
        expect(page.get_by_role("radiogroup", name="Priorité pour Peter Pan's Flight").get_by_role("radio", name="Incontournable", exact=True)).to_be_checked()
        expect(page.get_by_role("radiogroup", name="Priorité pour Big Thunder Mountain").get_by_role("radio", name="Si possible", exact=True)).to_be_checked()
        assert not [e for e in errors if "pageerror" in e], errors

    receive()
    ctx.close()

    ctx, page, errors = new_page(browser, permissions=["notifications"], reduced_motion="no-preference")

    @scenario("Rappels gardés après rechargement ; animation du parc rejouable")
    def reminders():
        onboard(page, child_cm=None, budget=0)
        # The park scene can be replayed at will (keyboard included), without any error.
        replay = page.get_by_role("button", name="Rejouer l’animation de Disneyland Paris")
        expect(replay).to_be_visible()
        replay.focus()
        page.keyboard.press("Enter")
        assert page.locator(".park-scene animateMotion, .park-scene animate").count() > 5
        assert not [e for e in errors if "pageerror" in e], errors
        tab(page, "Groupe")
        box = page.get_by_label("Vibrer et notifier quand il est temps de partir")
        expect(box).not_to_be_checked()
        box.check()
        # Notifications depend on the browser's answer; vibration and the in-app reminder always work.
        expect(page.locator("section:has(#sec-reminders) p[role=status]")).to_have_text(re.compile("Rappels activés|le téléphone vibrera"))
        page.reload()
        tab(page, "Groupe")
        expect(page.get_by_label("Vibrer et notifier quand il est temps de partir")).to_be_checked()

    reminders()
    ctx.close()


def run_free_time(browser: Browser) -> None:
    """0.19.0 : temps libre une fois la liste faite, et lien pour faire découvrir l'application."""
    axe = Path(os.environ.get("AXE_PATH", ROOT / "node_modules/axe-core/axe.min.js")).read_text()

    def check_axe(page: Page, where: str) -> None:
        page.add_script_tag(content=axe)
        res = page.evaluate(AXE_RUN % "{ runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] }")
        problems = [f"{v['id']} ({len(v['nodes'])}) {v['nodes'][0]['target']}" for v in res["violations"] if v["impact"] in ("serious", "critical", "moderate")]
        assert not problems, f"{where} : " + " | ".join(problems)

    ctx, page, errors = new_page(browser, bypass_csp=True)

    @scenario("Liste faite avant la fermeture : temps restant, type à refaire, « On y va » (RGAA)")
    def free_time():
        page.clock.set_fixed_time(datetime(2026, 10, 22, 16, 0, tzinfo=PARIS))
        onboard(page, child_cm=110, budget=0)
        set_priority(page, "Buzz Lightyear Laser Blast", "Incontournable")
        tab(page, "Maintenant")
        expect(page.locator("#next-title")).to_have_text("Buzz Lightyear Laser Blast")
        page.get_by_role("button", name="Attraction faite").click()
        panel = page.get_by_role("region", name=re.compile("^Votre liste est faite : il reste"))
        expect(panel).to_be_visible()
        expect(panel).to_contain_text("avant la fermeture")
        check_axe(page, "temps libre")
        panel.get_by_role("button", name="Laisser le dé choisir").click()
        expect(panel.get_by_role("status")).to_contain_text("Le dé a choisi")
        expect(panel.locator(".free-rolled")).to_have_count(1)
        panel.get_by_role("button", name="Relancer le dé").click()
        expect(panel.locator(".free-rolled")).to_have_count(1)
        panel.get_by_label("Refaire quel type d’attraction ?").select_option(label="Une déjà faite aujourd’hui")
        options = panel.get_by_role("list", name="Attractions qui tiennent dans le temps restant")
        expect(options).to_contain_text("Buzz Lightyear Laser Blast")
        options.get_by_role("button", name="On y va : Buzz Lightyear Laser Blast").click()
        expect(page.locator("#next-title")).to_have_text("Buzz Lightyear Laser Blast (2e fois)")
        expect(page.get_by_role("region", name=re.compile("^Votre liste est faite"))).to_have_count(0)
        assert not [e for e in errors if "pageerror" in e], errors

    @scenario("Faire découvrir ParcPilote : lien d'installation sans la liste")
    def invite():
        page.get_by_role("button", name="Aide et avis").click()
        page.context.grant_permissions(["clipboard-read", "clipboard-write"])
        page.get_by_role("button", name="Envoyer le lien de ParcPilote").click()
        expect(page.locator("#invite-status")).not_to_be_empty()
        text = page.evaluate("navigator.clipboard.readText()")
        assert URL.split("#")[0].split("?")[0] in text and "#" not in text and "liste=" not in text, text
        assert "Sur l’écran d’accueil" in text, text

    free_time()
    invite()
    ctx.close()

    ctx, page, errors = new_page(browser, bypass_csp=True)

    def swipe(dx: int) -> None:
        title = page.locator(".ticket .sign-title")
        title.scroll_into_view_if_needed()
        box = title.bounding_box()
        assert box
        x, y = box["x"] + 60, box["y"] + 12
        page.mouse.move(x, y)
        page.mouse.down()
        page.mouse.move(x + dx / 2, y, steps=4)
        page.mouse.move(x + dx, y, steps=4)
        page.mouse.up()

    @scenario("Jeu de plateau : jauge, glisser le billet, plateau du jour (RGAA)")
    def board():
        page.clock.set_fixed_time(datetime(2026, 10, 22, 10, 0, tzinfo=PARIS))
        onboard(page, child_cm=110, budget=0)
        set_priority(page, "Buzz Lightyear Laser Blast", "Incontournable")
        set_priority(page, "Peter Pan's Flight", "Incontournable")
        set_priority(page, "Big Thunder Mountain", "Si possible")
        tab(page, "Maintenant")
        gauge = page.get_by_role("region", name=re.compile("^Case 1 sur \\d+"))
        expect(gauge).to_be_visible()
        expect(gauge).to_contain_text("0/2")
        check_axe(page, "jauge du jour")
        first = page.locator("#next-title").inner_text()
        swipe(40)  # trop court : rien ne se passe
        expect(page.locator("#next-title")).to_have_text(first)
        swipe(160)  # vers la droite : c'est fait
        expect(page.locator("#next-title")).not_to_have_text(first)
        expect(page.get_by_role("region", name=re.compile("^Case 2 sur"))).to_be_visible()
        second = page.locator("#next-title").inner_text()
        swipe(-160)  # vers la gauche : plus tard
        expect(page.locator("#next-title")).not_to_have_text(second)
        expect(page.get_by_role("region", name=re.compile("^Case 2 sur"))).to_be_visible()
        page.get_by_role("button", name=re.compile("^Plateau")).click()
        plateau = page.get_by_role("region", name="Plateau du jour")
        expect(plateau).to_contain_text("1 étape faite sur")
        expect(plateau.locator(".sq-done")).to_have_count(1)
        expect(plateau.locator(".sq-here")).to_have_count(1)
        expect(plateau.locator(".sq-done")).to_contain_text("fait")
        check_axe(page, "plateau du jour")
        assert not [e for e in errors if "pageerror" in e], errors

    board()
    ctx.close()

    ctx, page, errors = new_page(browser, unfold=False, bypass_csp=True)

    @scenario("Groupe en un écran : sections repliées avec l'essentiel, erreur qui ouvre sa section (RGAA)")
    def folds():
        page.goto(URL)
        # First visit: only the park and « Qui vient » are open; the rest says what is set.
        expect(page.get_by_label("Nombre de personnes")).to_be_visible()
        access = page.get_by_role("region", name="Accès et files")
        expect(access).to_contain_text("Sans carte d’accès")
        expect(page.get_by_label("Budget Premier Access par personne (€)")).to_be_hidden()
        page.get_by_label("Nombre de personnes").fill("3")
        page.get_by_label("Il y a des enfants dans le groupe").check()
        page.get_by_label("Taille de l’enfant 1 (cm)").fill("110")
        page.get_by_role("button", name="Commencer la visite").click()
        expect(page.get_by_role("heading", name="Ma liste")).to_be_visible()
        tab(page, "Groupe")
        expect(page.get_by_role("region", name="Qui vient")).to_contain_text("3 personnes, dont 1 enfant (110 cm)")
        expect(page.get_by_role("region", name="Rythme de la journée")).to_contain_text("déjeuner sur le pouce vers 12:30")
        expect(page.get_by_role("region", name="Réglages de l’application")).to_contain_text("rappels")
        height = page.evaluate("document.documentElement.scrollHeight")
        assert height <= 1.6 * 844, f"Groupe trop long replié : {height} px"
        check_axe(page, "Groupe replié")
        # A field to correct inside a folded section: the section opens and the field takes the focus.
        page.get_by_text("Accès et files", exact=True).click()
        page.get_by_label("Budget Premier Access par personne (€)").fill("-5")
        page.get_by_text("Accès et files", exact=True).click()
        expect(page.get_by_label("Budget Premier Access par personne (€)")).to_be_hidden()
        page.get_by_role("button", name="Enregistrer").click()
        budget = page.get_by_label("Budget Premier Access par personne (€)")
        expect(budget).to_be_visible()
        expect(budget).to_be_focused()
        expect(budget).to_have_attribute("aria-invalid", "true")
        shot(page, "43-groupe-replie")
        assert not [e for e in errors if "pageerror" in e], errors

    folds()

    @scenario("Ma liste compacte : une attraction par ligne, jetons de priorité nommés, « Détails » à la demande, sous-listes par parc repliables (RGAA)")
    def compact_list():
        tab(page, "Ma liste")
        ride = page.get_by_role("group", name="Big Thunder Mountain")
        prio = ride.get_by_role("radiogroup", name="Priorité pour Big Thunder Mountain")
        for label in ("Non", "Si possible", "Incontournable"):
            expect(prio.get_by_role("radio", name=label, exact=True)).to_have_count(1)
        expect(ride.get_by_label("Nombre de fois dans la journée")).to_be_hidden()
        heights = page.evaluate("[...document.querySelectorAll('fieldset.item-row:not(.item-show)')].slice(0, 12).map((f) => f.getBoundingClientRect().height)")
        # About 280 px per ride before 0.34; now a row with the name, the tokens and short tags.
        assert heights and max(heights) <= 170 and sum(heights) / len(heights) <= 135, f"fiches trop hautes : {heights}"
        prio.locator("label").nth(2).click()  # the ★ token, where a finger lands
        expect(prio.get_by_role("radio", name="Incontournable", exact=True)).to_be_checked()
        expect(page.locator(".list-count")).to_contain_text("dont 1 incontournable")
        ride.get_by_text("Détails", exact=False).click()
        times = ride.get_by_label("Nombre de fois dans la journée")
        expect(times).to_be_visible()
        expect(ride.locator(".facts-edit > summary")).to_contain_text("Préciser")
        # A ride too tall for the smallest child: short reason in the row, full reason in « Détails ».
        tall = page.locator("fieldset.item-row", has=page.locator(".item-off")).first
        expect(tall.locator(".item-off")).to_contain_text("Dès ")
        expect(tall.get_by_role("radiogroup")).to_have_count(0)
        height = page.evaluate("document.documentElement.scrollHeight")
        assert height <= 9000, f"Ma liste trop longue : {height} px"
        check_axe(page, "Ma liste compacte")
        shot(page, "44-liste-compacte")

        # 0.35: park by park, attractions / character meets / shows, each folding on its own.
        park = page.get_by_role("region", name="Disneyland Park")
        meets = park.locator("details.list-cat-meet")
        shows = park.locator("details.list-cat-show")
        expect(park.locator("details.list-cat-ride > summary")).to_contain_text("Attractions")
        expect(meets).not_to_have_attribute("open", "")
        expect(shows).not_to_have_attribute("open", "")
        expect(page.get_by_role("group", name="Meet Mickey Mouse")).to_have_count(0)
        meets.locator("summary").click()
        expect(page.get_by_role("group", name="Meet Mickey Mouse")).to_be_visible()
        expect(page.get_by_role("group", name="Meet Mickey Mouse").locator(".item-meta")).to_contain_text("Rencontre")
        # Done with the attractions: fold them; the list keeps the choice when one comes back.
        park.locator("details.list-cat-ride > summary").click()
        expect(page.get_by_role("group", name="Big Thunder Mountain")).to_have_count(0)
        expect(park.locator("details.list-cat-ride > summary")).to_contain_text("1 dans ma liste")
        tab(page, "Plan")
        tab(page, "Ma liste")
        expect(page.get_by_role("group", name="Big Thunder Mountain")).to_have_count(0)
        expect(page.get_by_role("group", name="Meet Mickey Mouse")).to_be_visible()
        # A search looks everywhere, folded or not, and leaves the folds as they were.
        page.get_by_label("Rechercher une attraction").fill("thunder")
        expect(page.get_by_role("group", name="Big Thunder Mountain")).to_be_visible()
        page.get_by_label("Rechercher une attraction").fill("")
        expect(page.get_by_role("group", name="Big Thunder Mountain")).to_have_count(0)
        check_axe(page, "Ma liste par sous-listes")
        # Keyboard: an item reached under the sticky bar is not hidden by it (WCAG 2.4.11).
        page.get_by_role("group", name="Princess Pavilion").get_by_role("radio", name="Si possible", exact=True).focus()
        bar = park.locator("details.list-cat-meet > summary").bounding_box()
        token = page.get_by_role("group", name="Princess Pavilion").locator(".prio").bounding_box()
        assert bar and token and token["y"] >= bar["y"] + bar["height"] - 1, (bar, token)
        park.locator("details.list-cat-ride > summary").click()
        assert not [e for e in errors if "pageerror" in e], errors

    compact_list()
    ctx.close()


def run_groups(browser: Browser) -> None:
    """0.20.0 : groupes séparés (où on est, rendez-vous) et fin de visite ensemble."""
    axe = Path(os.environ.get("AXE_PATH", ROOT / "node_modules/axe-core/axe.min.js")).read_text()

    def check_axe(page: Page, where: str) -> None:
        page.add_script_tag(content=axe)
        res = page.evaluate(AXE_RUN % "{ runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] }")
        problems = [f"{v['id']} ({len(v['nodes'])}) {v['nodes'][0]['target']}" for v in res["violations"] if v["impact"] in ("serious", "critical", "moderate")]
        assert not problems, f"{where} : " + " | ".join(problems)

    minute = lambda h, m=0: int(datetime(2026, 10, 22, h, m, tzinfo=PARIS).timestamp() // 60)  # noqa: E731
    ctx, page, errors = new_page(browser, bypass_csp=True)
    page.context.grant_permissions(["clipboard-read", "clipboard-write"])

    @scenario("Groupes séparés : dire où on est, recevoir des nouvelles, les voir sur la carte (RGAA)")
    def status():
        onboard(page, child_cm=110, budget=0)
        set_priority(page, "Buzz Lightyear Laser Blast", "Incontournable")
        tab(page, "Maintenant")
        glance(page, "Groupes")
        panel = page.get_by_role("region", name="Groupes séparés")
        panel.get_by_role("button", name="Dire où on est").click()
        panel.get_by_role("button", name="Enregistrer le nom").click()
        expect(panel.get_by_label("Nom de notre groupe")).to_have_attribute("aria-invalid", "true")
        panel.get_by_label("Nom de notre groupe").fill("les parents")
        panel.get_by_role("button", name="Enregistrer le nom").click()
        expect(panel.get_by_label("Où êtes-vous ?")).to_be_visible()
        check_axe(page, "dire où on est")
        panel.get_by_role("button", name="Envoyer où on est").click()
        expect(page.locator("#send-status-status")).not_to_be_empty()
        text = page.evaluate("navigator.clipboard.readText()")
        assert "« les parents » : nous sommes à" in text and "#groupe=1~dlp~les%20parents~" in text, text
        # A message from the teenagers, opened from a text message.
        page.evaluate(f"location.hash = '#groupe=1~dlp~les%20ados~{minute(9, 50)}~Big%20Thunder%20Mountain~48.8738,2.7713~dlp-big-thunder~Phantom%20Manor~{minute(10, 30)}'")
        news = page.get_by_role("list", name="Nouvelles des autres groupes")
        expect(news).to_contain_text("« les ados » : Big Thunder Mountain, il y a 10 min")
        expect(news).to_contain_text("Ensuite : Phantom Manor vers 10:30")
        assert "#groupe" not in page.url, page.url
        check_axe(page, "nouvelles des groupes")
        news.get_by_role("button", name="Voir sur la carte : « les ados »").click()
        expect(page.get_by_role("heading", name="« les ados »")).to_be_visible()
        assert not [e for e in errors if "pageerror" in e], errors

    @scenario("Rendez-vous proposé par un autre groupe : accepté, dans le plan, renvoyé")
    def meeting():
        page.evaluate(f"location.hash = '#rdv=1~dlp~les%20ados~Big%20Thunder%20Mountain~48.8738,2.7713~dlp-big-thunder~{minute(11)}~15'")
        offer = page.get_by_role("region", name="Rendez-vous proposé")
        expect(offer).to_contain_text("« les ados » propose de se retrouver à 11:00 : Big Thunder Mountain (15 min ensemble)")
        offer.get_by_role("button", name="Ajouter à notre plan").click()
        tab(page, "Plan")
        expect(page.get_by_text("Rendez-vous avec « les ados » : Big Thunder Mountain").first).to_be_visible()
        tab(page, "Maintenant")
        glance(page, "Groupes")
        panel = page.get_by_role("region", name="Groupes séparés")
        expect(panel).to_contain_text("Rendez-vous avec « les ados » à 11:00")
        panel.get_by_role("button", name="Envoyer le rendez-vous").click()
        expect(page.locator("#send-meeting-status")).not_to_be_empty()
        text = page.evaluate("navigator.clipboard.readText()")
        assert f"#rdv=1~dlp~les%20parents~Big%20Thunder%20Mountain~48.8738,2.7713~dlp-big-thunder~{minute(11)}~15" in text, text
        panel.get_by_role("button", name="Annuler le rendez-vous").click()
        expect(panel).not_to_contain_text("Rendez-vous avec")

    @scenario("Finir la visite ensemble : ce qu'il faut arbitrer, puis une seule liste (RGAA)")
    def merge():
        page.evaluate("location.hash = '#liste=1~dlp~dlp-buzz!n,dlp-dumbo!n,dlp-indiana-jones!m'")
        offer = page.get_by_role("region", name="Liste reçue")
        offer.get_by_role("button", name="Finir la visite ensemble").click()
        expect(offer.get_by_role("group", name=re.compile("^Les deux groupes la veulent"))).to_contain_text("Buzz Lightyear Laser Blast (incontournable)")
        expect(offer.get_by_role("group", name=re.compile("^Seulement dans leur liste"))).to_contain_text("Dumbo the Flying Elephant")
        expect(offer).to_contain_text("Trop grandes pour le plus petit (1)")
        expect(offer).to_contain_text("Indiana Jones and the Temple of Peril")
        check_axe(page, "fusion des listes")
        offer.get_by_label("Nombre de personnes en tout").fill("6")
        offer.get_by_role("checkbox", name="Dumbo the Flying Elephant").uncheck()
        offer.get_by_role("button", name="Finir ensemble avec cette liste").click()
        expect(page.get_by_role("region", name="Liste reçue")).to_have_count(0)
        tab(page, "Ma liste")
        expect(page.get_by_role("radiogroup", name="Priorité pour Buzz Lightyear Laser Blast").get_by_role("radio", name="Incontournable", exact=True)).to_be_checked()
        expect(page.get_by_role("radiogroup", name="Priorité pour Dumbo the Flying Elephant").get_by_role("radio", name="Non", exact=True)).to_be_checked()
        tab(page, "Groupe")
        expect(page.get_by_label("Nombre de personnes")).to_have_value("6")

    status()
    meeting()
    merge()
    ctx.close()

    @scenario("Message reçu sur un téléphone neuf, depuis un autre parc : parc choisi, nouvelles visibles, nom du groupe (RGAA)")
    def newcomer():
        ctx2, fresh, errors2 = new_page(browser, live_mock=True, bypass_csp=True)
        fresh.goto(URL + f"#groupe=1~asterix~les%20ados~{minute(9, 50)}~Tonnerre%20de%20Zeus~49.1345,2.5722~~~")
        expect(fresh.get_by_role("heading", name="Votre groupe")).to_be_visible()
        news = fresh.get_by_role("region", name="Message de l’autre groupe")
        expect(news).to_contain_text("« les ados » : Tonnerre de Zeus, il y a 10 min")
        expect(fresh.get_by_label("Où allez-vous ?")).to_have_value("asterix")
        assert "#groupe" not in fresh.url, fresh.url
        news.get_by_label("Nom de notre groupe").fill("les parents")
        news.get_by_role("button", name="Enregistrer le nom").click()
        expect(news).to_contain_text("Vous êtes « les parents »")
        check_axe(fresh, "message reçu sur un téléphone neuf")
        fresh.get_by_label("Nombre de personnes").fill("2")
        fresh.get_by_role("button", name="Commencer la visite").click()
        expect(fresh.get_by_role("heading", name="Ma liste")).to_be_visible()
        tab(fresh, "Maintenant")
        glance(fresh, "Groupes")
        panel = fresh.get_by_role("region", name="Groupes séparés")
        expect(panel.get_by_role("list", name="Nouvelles des autres groupes")).to_contain_text("« les ados » : Tonnerre de Zeus")
        panel.get_by_role("button", name="Dire où on est").click()
        expect(panel).to_contain_text("Vous êtes « les parents »")
        assert not [e for e in errors2 if "pageerror" in e], errors2
        ctx2.close()

    newcomer()


def run_facts(browser: Browser) -> None:
    """0.18.0 : type, tailles et âge des attractions dans Ma liste, précisés par la famille."""
    axe = Path(os.environ.get("AXE_PATH", ROOT / "node_modules/axe-core/axe.min.js")).read_text()

    def check_axe(page: Page, where: str) -> None:
        page.add_script_tag(content=axe)
        res = page.evaluate(AXE_RUN % "{ runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] }")
        problems = [f"{v['id']} ({len(v['nodes'])}) {v['nodes'][0]['target']}" for v in res["violations"] if v["impact"] in ("serious", "critical", "moderate")]
        assert not problems, f"{where} : " + " | ".join(problems)

    ctx, page, errors = new_page(browser, bypass_csp=True)

    @scenario("Ma liste : type des attractions, filtre et « Préciser » une taille lue sur place (RGAA)")
    def facts():
        onboard(page, child_cm=110, budget=0)
        thunder = page.get_by_role("group", name="Big Thunder Mountain")
        expect(thunder.locator(".item-meta")).to_contain_text("Montagnes russes")
        page.get_by_label("Type", exact=True).select_option(label="Montagnes russes")
        expect(thunder).to_be_visible()
        expect(page.get_by_role("group", name="Peter Pan's Flight")).to_have_count(0)
        page.get_by_label("Type", exact=True).select_option(label="Tous les types")
        peter = page.get_by_role("group", name="Peter Pan's Flight")
        peter.locator(".facts-edit > summary").click()
        peter.get_by_label("Taille minimale (cm)").fill("30")
        peter.get_by_role("button", name="Enregistrer les précisions sur Peter Pan's Flight").click()
        field = peter.get_by_label("Taille minimale (cm)")
        expect(field).to_have_attribute("aria-invalid", "true")
        expect(field).to_be_focused()
        check_axe(page, "formulaire « Préciser » en erreur")
        field.fill("130")
        peter.get_by_label("Type", exact=True).select_option(label="Parcours scénique")
        peter.get_by_role("button", name="Enregistrer les précisions sur Peter Pan's Flight").click()
        expect(peter.get_by_role("status")).to_contain_text("Précisions enregistrées")
        expect(peter.locator(".item-meta")).to_contain_text("Précisé par vous")
        expect(peter).to_contain_text("Réservée aux personnes d'au moins 130 cm")
        page.reload()
        tab(page, "Ma liste")
        peter = page.get_by_role("group", name="Peter Pan's Flight")
        expect(peter.locator(".item-meta")).to_contain_text("130 cm min.")
        # The notes travel with a tester's message, shown before sending.
        page.get_by_role("button", name="Aide et avis").click()
        expect(page.get_by_role("list", name="Précisions jointes")).to_contain_text("Peter Pan's Flight : Parcours scénique, douce, 130 cm minimum")
        check_axe(page, "avis avec précisions")
        tab(page, "Ma liste")
        peter = page.get_by_role("group", name="Peter Pan's Flight")
        peter.locator(".facts-edit > summary").click()
        peter.get_by_role("button", name="Effacer mes précisions sur Peter Pan's Flight").click()
        expect(peter.get_by_role("radiogroup", name="Priorité pour Peter Pan's Flight")).to_be_visible()
        expect(peter.locator(".item-meta")).not_to_contain_text("Précisé par vous")
        assert not [e for e in errors if "pageerror" in e], errors

    facts()
    ctx.close()


def run_pause_escape(browser: Browser) -> None:
    """0.17.0 : pause sans durée (« On a fini ! ») et escapade des grands."""
    axe = Path(os.environ.get("AXE_PATH", ROOT / "node_modules/axe-core/axe.min.js")).read_text()

    def check_axe(page: Page, where: str) -> None:
        page.add_script_tag(content=axe)
        res = page.evaluate(AXE_RUN % "{ runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] }")
        problems = [f"{v['id']} ({len(v['nodes'])}) {v['nodes'][0]['target']}" for v in res["violations"] if v["impact"] in ("serious", "critical", "moderate")]
        assert not problems, f"{where} : " + " | ".join(problems)

    ctx, page, errors = new_page(browser, bypass_csp=True)

    @scenario("Pause sans durée : toilettes, puis « On a fini ! » recalcule le plan (RGAA)")
    def open_pause():
        onboard(page, child_cm=110, budget=0)
        set_priority(page, "Peter Pan's Flight", "Incontournable")
        tab(page, "Maintenant")
        page.get_by_role("button", name="Toilettes", exact=True).click()
        page.get_by_role("button", name="On y va : mettre la visite en pause").click()
        expect(page.get_by_role("heading", name=re.compile("^Pause toilettes depuis"))).to_be_visible()
        check_axe(page, "pause en cours")
        page.reload()
        expect(page.get_by_role("heading", name=re.compile("^Pause toilettes depuis"))).to_be_visible()
        page.get_by_role("button", name="On a fini !").hover()
        check_axe(page, "« On a fini ! » survolé")
        page.get_by_role("button", name="On a fini !").click()
        expect(page.get_by_role("heading", name=re.compile("^Pause toilettes"))).to_have_count(0)
        expect(page.locator(".alerts")).to_contain_text("terminée")
        assert not [e for e in errors if "pageerror" in e], errors

    open_pause()
    ctx.close()

    ctx, page, errors = new_page(browser, bypass_csp=True)

    @scenario("Plusieurs enfants et escapade : qui peut faire quoi, qui part, retour et rendez-vous (RGAA)")
    def escape():
        page.goto(URL)
        page.get_by_label("Nombre de personnes").fill("4")
        page.get_by_label("Il y a des enfants dans le groupe").check()
        page.get_by_label("Taille de l’enfant 1 (cm)").fill("100")
        page.get_by_label("Prénom de l’enfant 1 (facultatif)").fill("Zoé")
        page.get_by_role("button", name="Ajouter un enfant").click()
        expect(page.get_by_label("Prénom de l’enfant 2 (facultatif)")).to_be_focused()
        page.get_by_label("Prénom de l’enfant 2 (facultatif)").fill("Tom")
        page.get_by_label("Taille de l’enfant 2 (cm)").fill("40")
        page.get_by_role("button", name="Ajouter un enfant").click()
        page.get_by_role("button", name="Retirer l’enfant 3").click()
        page.get_by_label("Des plus grands (adultes ou enfants) peuvent faire certaines attractions sans les petits, puis nous rejoindre").check()
        page.get_by_label("Budget Premier Access par personne (€)").fill("0")
        check_axe(page, "groupe : plusieurs enfants")
        page.get_by_role("group", name="Tom").scroll_into_view_if_needed()
        shot(page, "29-enfants")
        page.get_by_role("button", name="Commencer la visite").click()
        expect(page.locator("#child-height-1-error")).to_contain_text("entre 60 et 220")
        expect(page.get_by_label("Taille de l’enfant 2 (cm)")).to_be_focused()
        page.get_by_label("Taille de l’enfant 2 (cm)").fill("145")
        page.get_by_role("button", name="Commencer la visite").click()
        expect(page.get_by_role("heading", name="Ma liste")).to_be_visible()
        item = page.locator("fieldset.item", has=page.locator("legend", has_text="Indiana Jones"))
        expect(item.locator(".who-rides")).to_have_text("Pour Tom, pas pour Zoé : en escapade.")
        expect(item).to_contain_text("en escapade pendant que le groupe continue")
        expect(page.locator("fieldset.item", has=page.locator("legend", has_text="Star Wars Hyperspace Mountain")).locator(".who-rides")).to_have_text("Pour Tom, pas pour Zoé : en escapade.")
        set_priority(page, "Indiana Jones and the Temple of Peril", "Incontournable")
        set_priority(page, "Dumbo the Flying Elephant", "Incontournable")
        tab(page, "Maintenant")
        panel = page.get_by_role("region", name="Escapade des grands")
        who = panel.get_by_role("group", name="Qui part, avec un adulte ?")
        expect(who.get_by_label("Tom (145 cm)")).to_be_checked()
        expect(who.get_by_label(re.compile("Zoé"))).to_have_count(0)
        panel.get_by_role("button", name="Voir les attractions pour les grands").click()
        options = page.get_by_role("list", name="Attractions possibles pour les grands")
        expect(options.locator("li").first).to_contain_text("Indiana Jones")
        check_axe(page, "escapade : choix")
        shot(page, "30-escapade-qui")
        options.get_by_role("button", name="Ils y vont : Indiana Jones and the Temple of Peril").click()
        on = page.get_by_role("region", name=re.compile("^Escapade des grands : Indiana Jones"))
        expect(on).to_contain_text("Retour prévu vers")
        expect(on).to_contain_text("Tom, avec un adulte.")
        page.reload()
        on = page.get_by_role("region", name=re.compile("^Escapade des grands : Indiana Jones"))
        expect(on).to_be_visible()
        on.get_by_role("button", name="Ils sont revenus !").click()
        expect(page.locator(".alerts")).to_contain_text("Tom est de retour")
        glance(page, "Carnet")
        expect(page.get_by_role("list", name="Tampons du jour")).to_contain_text("(Tom)")
        tab(page, "Groupe")
        expect(page.get_by_label("Prénom de l’enfant 2 (facultatif)")).to_have_value("Tom")
        expect(page.get_by_label("Taille de l’enfant 1 (cm)")).to_have_value("100")
        assert not [e for e in errors if "pageerror" in e], errors

    escape()
    ctx.close()


def run_games(browser: Browser) -> None:
    """0.16.0 : jeux pour patienter dans la file, accessibles dans tous les parcs."""
    axe = Path(os.environ.get("AXE_PATH", ROOT / "node_modules/axe-core/axe.min.js")).read_text()

    def check_axe(page: Page, where: str) -> None:
        page.add_script_tag(content=axe)
        res = page.evaluate(AXE_RUN % "{ runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] }")
        problems = [f"{v['id']} ({len(v['nodes'])}) {v['nodes'][0]['target']}" for v in res["violations"] if v["impact"] in ("serious", "critical", "moderate")]
        assert not problems, f"{where} : " + " | ".join(problems)

    ctx, page, errors = new_page(browser, bypass_csp=True)

    @scenario("Jeux : menu, tour de blocs au clavier, record gardé (RGAA)")
    def menu_and_tower():
        onboard(page, child_cm=None, budget=0)
        page.get_by_role("button", name="Jeux", exact=True).click()
        expect(page.get_by_role("heading", name="Jeux pour patienter")).to_be_visible()
        cards = page.locator(".game-card")
        expect(cards).to_have_count(8)
        expect(page.get_by_role("heading", name="À plusieurs, en famille")).to_be_visible()
        solo = page.locator(".games-list").nth(1).locator(".game-card")
        expect(solo.first).to_contain_text("La tour du château")
        check_axe(page, "menu des jeux")
        solo.first.click()
        start = page.get_by_role("button", name="Commencer")
        start.focus()
        page.keyboard.press("Enter")
        drop_btn = page.get_by_role("button", name="Lâcher")
        drop_btn.focus()
        for _ in range(40):
            if page.get_by_role("button", name="Rejouer").count():
                break
            page.keyboard.press("Space")
            page.wait_for_timeout(900)
        expect(page.locator(".game-say")).not_to_be_empty()
        check_axe(page, "tour de blocs")
        page.get_by_role("button", name="Tous les jeux").click()
        expect(page.locator(".game-card").first).to_contain_text("Record")
        assert not [e for e in errors if "pageerror" in e], errors

    @scenario("Jeux : défense du village, enquête et qui est-ce jouables sans souris (RGAA)")
    def others():
        page.get_by_role("button", name="Défends le village").click()
        page.get_by_role("button", name="Chemin 1, case 1 : vide").click()
        expect(page.get_by_role("button", name="Chemin 1, case 1 : Frondeur, 2 points de vie")).to_be_visible()
        page.get_by_role("button", name="Fin du tour").click()
        expect(page.locator(".game-say")).to_contain_text("Tour 1")
        check_axe(page, "défense du village")
        page.get_by_role("button", name="Tous les jeux").click()
        page.get_by_role("button", name="L’enquête du reporter").click()
        expect(page.locator(".clues li")).to_have_count(1)
        more = page.get_by_role("button", name=re.compile("Indice suivant"))
        if more.count():  # a single clue can be enough
            more.click()
            expect(page.locator(".clues li")).to_have_count(2)
        first = page.locator(".suspect").first
        first.get_by_role("button", name=re.compile("^Écarter")).click()
        expect(first.get_by_role("button", name=re.compile("^Écarter"))).to_have_attribute("aria-pressed", "true")
        check_axe(page, "enquête")
        page.get_by_role("button", name="Tous les jeux").click()
        page.get_by_role("button", name="Qui est-ce ? Histoire de France").click()
        page.get_by_label("Question").select_option(label="Est-ce une femme ?")
        expect(page.locator(".answers li")).to_have_count(1)
        expect(page.locator(".game-say")).to_contain_text("personnage")
        check_axe(page, "qui est-ce")
        assert not [e for e in errors if "pageerror" in e], errors

    @scenario("Jeux en famille : qui suis-je, petit bac, ni oui ni non, cherche et trouve (RGAA)")
    def family():
        page.get_by_role("button", name="Tous les jeux").click()
        page.get_by_role("button", name=re.compile("^Qui suis-je")).click()
        page.get_by_label("Thème").select_option(label="Métiers")
        page.get_by_role("radio", name="Sans minuteur").check()
        page.get_by_role("button", name="Commencer").click()
        word = page.locator(".whoami-word")
        expect(word).not_to_be_empty()
        page.get_by_role("button", name="Trouvé !").click()
        page.get_by_role("button", name="Passer").click()
        page.get_by_role("button", name="Trouvé !").click()
        check_axe(page, "qui suis-je")
        page.get_by_role("button", name="Arrêter le tour").click()
        expect(page.locator(".game-say")).to_contain_text("2 mots trouvés")
        page.get_by_role("button", name="Tous les jeux").click()
        page.get_by_role("button", name=re.compile("^Le petit bac")).click()
        expect(page.locator(".bac-list li")).to_have_count(5)
        page.get_by_role("button", name="Lancer une lettre").click()
        check_axe(page, "petit bac")
        page.get_by_role("button", name="Tous les jeux").click()
        page.get_by_role("button", name=re.compile("^Ni oui ni non")).click()
        page.get_by_role("button", name="Lancer le chrono").click()
        page.get_by_role("button", name="Il ou elle a dit oui ou non !").click()
        expect(page.locator(".game-say")).to_contain_text("Perdu après")
        page.get_by_role("button", name="Tous les jeux").click()
        page.get_by_role("button", name=re.compile("^Cherche et trouve")).click()
        page.get_by_role("button", name="Trouvé !").click()
        expect(page.locator(".game-score")).to_contain_text("1")
        check_axe(page, "cherche et trouve")
        assert not [e for e in errors if "pageerror" in e], errors

    menu_and_tower()
    others()
    family()
    ctx.close()

    # Each park puts its own game first; the others stay available.
    for dest, title in (("asterix", "Défends le village"), ("puydufou", "Qui est-ce ? Histoire de France"), ("spirou", "L’enquête du reporter")):
        ctx, page, errors = new_page(browser)
        ctx.add_init_script("localStorage.setItem('parcpilote:v1', JSON.stringify({version:1, settings:{destination:'%s'}}))" % dest)

        @scenario(f"Jeux : {title} en tête pour {dest}, tous les jeux disponibles")
        def featured():
            page.goto(URL)
            page.get_by_label("Nombre de personnes").fill("2")
            page.get_by_role("button", name="Commencer la visite").click()
            page.get_by_role("button", name="Jeux", exact=True).click()
            solo = page.locator(".games-list").nth(1).locator(".game-card")
            expect(solo).to_have_count(4)
            expect(solo.first).to_contain_text(title)
            expect(solo.first).to_contain_text("Le jeu de")

        featured()
        ctx.close()


def run_map(browser: Browser) -> None:
    ctx, page, errors = new_page(browser, permissions=["geolocation"], geolocation={"latitude": 48.8741, "longitude": 2.7757, "accuracy": 15})

    @scenario("Géolocalisation : position réelle, toilettes à proximité, itinéraire tracé")
    def geo():
        onboard(page, child_cm=None, budget=0)
        tab(page, "Carte")
        page.get_by_role("button", name="Me localiser").click()
        expect(page.get_by_text(re.compile("Position du téléphone, précision 15 m"))).to_be_visible()
        expect(page.locator(".map-canvas")).to_have_attribute("data-view", re.compile(r"^1[7-9](\.5)?\|48\.874"))
        expect(page.locator("path.me-dot:not(.me-estimated)")).to_have_count(1)
        # « Me localiser » opens the map full screen; « Réduire la carte » brings back the miniature and the lists.
        expect(page.locator(".map-big")).to_have_count(1)
        page.get_by_role("button", name="Réduire la carte").click()
        expect(page.locator(".map-big")).to_have_count(0)
        first = page.locator("ul.nearby li").first
        expect(first).to_contain_text("Toilettes")
        assert re.search(r"\d+ min à pied", first.inner_text()), first.inner_text()
        first.get_by_role("button", name=re.compile("^Itinéraire vers")).click()
        expect(page.locator("path.route-focus")).to_have_count(1)
        expect(page.locator("#sel-title")).to_have_text("Toilettes")
        expect(page.locator("section.panel")).to_contain_text("À pied depuis votre position")
        page.keyboard.press("Escape")
        expect(page.locator(".map-big")).to_have_count(0)
        expect(page.get_by_role("button", name="Toucher pour agrandir la carte")).to_be_focused()
        page.get_by_role("radiogroup", name="Type de lieu à proximité").get_by_role("radio", name="Restauration").check()
        expect(page.locator("ul.nearby")).to_contain_text("<img src=x onerror=alert(1)>")
        assert page.locator("img[src='x']").count() == 0
        shot(page, "09-proximite")
        assert not [e for e in errors if "dialog" in e or "pageerror" in e], errors

    @scenario("Urgence toilettes et carte miniature : un appui depuis n'importe quel écran, agrandir, réduire")
    def toilets_now():
        tab(page, "Plan")
        page.get_by_role("button", name=re.compile("^Toilettes : les plus proches")).click()
        expect(page.get_by_role("navigation", name="Navigation principale").get_by_role("button", name="Carte")).to_have_attribute("aria-current", "page")
        expect(page.locator(".map-big")).to_have_count(1)
        expect(page.locator("#sel-title")).to_have_text("Toilettes")
        expect(page.locator("path.route-focus")).to_have_count(1)
        expect(page.locator(".map-sheet")).to_contain_text(re.compile(r"À pied depuis votre position : \d+ min"))
        # A tap outside the map brings it back to a miniature, which does not move under the finger.
        page.locator(".map-backdrop").click(position={"x": 4, "y": 4}, force=True)
        expect(page.locator(".map-big")).to_have_count(0)
        expect(page.locator(".map-still")).to_have_count(1)
        expect(page.locator(".leaflet-control-zoom")).to_be_hidden()
        page.get_by_role("button", name="Toucher pour agrandir la carte").click()
        expect(page.locator(".map-big")).to_have_count(1)
        expect(page.get_by_role("button", name="Réduire la carte")).to_be_focused()
        expect(page.locator(".leaflet-control-zoom")).to_be_visible()
        # Again from the map itself: the route is drawn at once.
        page.get_by_role("button", name="Réduire la carte").click()
        page.get_by_role("button", name=re.compile("^Toilettes : les plus proches")).click()
        expect(page.locator(".map-big")).to_have_count(1)
        expect(page.locator("path.route-focus")).to_have_count(1)
        shot(page, "44-toilettes")
        assert not [e for e in errors if "pageerror" in e], errors

    geo()
    toilets_now()
    ctx.close()

    ctx, page, errors = new_page(browser, tiles=False)

    @scenario("Fond de carte indisponible : allées, positions et trajets restent affichés")
    def no_tiles():
        onboard(page, child_cm=None, budget=0)
        set_priority(page, "Peter Pan's Flight", "Incontournable")
        tab(page, "Carte")
        expect(page.locator(".map-note")).to_be_visible()
        # Footways are drawn once the walking network is loaded: wait for them, do not race.
        expect(page.locator("path.map-footway")).to_have_count(1)
        assert len(page.locator("path.map-footway").get_attribute("d") or "") > 2000
        expect(page.locator("path.route-next")).to_have_count(1)
        shot(page, "10-carte-sans-fond")

    @scenario("Hors ligne : le fond de carte laisse place au plan des allées, revient avec le réseau")
    def offline_map():
        page.context.set_offline(True)
        page.evaluate("window.dispatchEvent(new Event('offline'))")
        expect(page.locator(".map-note")).to_be_visible()
        expect(page.locator("path.map-footway")).to_have_count(1)
        page.context.set_offline(False)
        page.evaluate("window.dispatchEvent(new Event('online'))")
        expect(page.locator("path.map-footway")).to_have_count(1)

    no_tiles()
    offline_map()
    ctx.close()

    ctx, page, errors = new_page(browser, osm=False, tiles=False)

    @scenario("Sans données OSM : trajets estimés signalés, planification maintenue")
    def no_osm():
        onboard(page, child_cm=None, budget=0)
        set_priority(page, "Peter Pan's Flight", "Incontournable")
        set_priority(page, "Big Thunder Mountain", "Incontournable")
        tab(page, "Carte")
        expect(page.get_by_text("Allées non disponibles : trajets estimés à vol d’oiseau.")).to_be_visible()
        expect(page.locator("ol.legs")).to_contain_text("estimation à vol d'oiseau")
        page.get_by_role("radiogroup", name="Type de lieu à proximité").get_by_role("radio", name="Toilettes").check()
        expect(page.locator(".nearby-empty")).to_be_visible()

    no_osm()
    ctx.close()

    # The copy served by the site has the same compact form as the one kept on the phone.
    ctx, page, errors = new_page(browser, tiles=False)
    onboard(page, child_cm=None, budget=0)
    tab(page, "Carte")
    expect(page.locator("path.map-footway")).to_have_count(1)
    copy = json.loads(page.evaluate("localStorage.getItem('parcpilote:osm:v3:dlp')"))
    copy["attribution"] = "© OpenStreetMap contributors, ODbL 1.0 (https://www.openstreetmap.org/copyright)"
    ctx.close()
    ctx, page, errors = new_page(browser, osm=False, tiles=False, site_osm=json.dumps(copy))
    asked: list[str] = []
    page.on("request", lambda r: asked.append(r.url))

    @scenario("Overpass injoignable : allées et toilettes lues dans la copie servie par le site")
    def site_copy():
        onboard(page, child_cm=None, budget=0)
        set_priority(page, "Peter Pan's Flight", "Incontournable")
        tab(page, "Carte")
        expect(page.locator("path.map-footway")).to_have_count(1)
        expect(page.get_by_text("Allées non disponibles : trajets estimés à vol d’oiseau.")).to_have_count(0)
        page.get_by_role("radiogroup", name="Type de lieu à proximité").get_by_role("radio", name="Toilettes").check()
        expect(page.locator("ul.nearby li").first).to_contain_text("Toilettes")
        assert any(SITE_OSM.match(u) for u in asked), "copie du site non demandée"
        assert not any("overpass-api.de" in u for u in asked), "Overpass interrogé malgré la copie du site"
        assert not [e for e in errors if "pageerror" in e], errors

    site_copy()
    ctx.close()

    for eligible in (True, False):
        ctx, page, errors = new_page(browser)
        page.clock.set_fixed_time(datetime(2026, 10, 22, 8, 40, tzinfo=PARIS))

        @scenario(f"Heures de Magie en Plus : {'groupe éligible, attraction avant 9 h 30' if eligible else 'groupe non éligible, départ à l’ouverture'}")
        def emh():
            onboard(page, child_cm=None, budget=0)
            tab(page, "Groupe")
            page.locator("input[name='source']").nth(1).check()
            page.get_by_label("Aller à l'heure").fill("08:40")
            page.get_by_role("button", name="Aller à cette heure").click()
            if eligible:
                page.get_by_label("Accès aux Heures de Magie en Plus").check()
                page.get_by_role("button", name="Enregistrer").click()
            tab(page, "Ma liste")
            set_priority(page, "Peter Pan's Flight", "Incontournable")
            set_priority(page, "Big Thunder Mountain", "Incontournable")
            tab(page, "Plan")
            expect(page.locator(".emh")).to_contain_text("08:30")
            expect(page.locator(".emh")).to_contain_text("Votre plan en profite" if eligible else "activez-les dans Groupe")
            tab(page, "Maintenant")
            arrival = page.locator(".facts div").nth(2).locator("dd").inner_text()
            hh, mm = map(int, arrival.split(":"))
            if eligible:
                expect(page.locator("#next-title")).to_have_text("Peter Pan's Flight")
                assert hh * 60 + mm < 9 * 60 + 30, arrival
            else:
                assert hh * 60 + mm >= 9 * 60 + 30, arrival

        emh()
        ctx.close()


def run_a11y(browser: Browser) -> None:
    axe = Path(os.environ.get("AXE_PATH", ROOT / "node_modules/axe-core/axe.min.js")).read_text()
    for scheme in ("light", "dark"):
        ctx, page, _ = new_page(browser, bypass_csp=True, color_scheme=scheme)

        @scenario(f"Accessibilité axe-core (WCAG A/AA), thème {'clair' if scheme == 'light' else 'sombre'}")
        def a11y():
            onboard(page)
            set_priority(page, "Peter Pan's Flight", "Incontournable")
            set_priority(page, "Big Thunder Mountain", "Incontournable")
            problems = []
            for name in ("Ma liste", "Maintenant", "Plan", "Carte", "Groupe"):
                tab(page, name)
                page.wait_for_timeout(150)
                if scheme == "dark":
                    shot(page, f"dark-{name.replace(' ', '-').lower()}")
                page.add_script_tag(content=axe)
                res = page.evaluate(AXE_RUN % "{ runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] }")
                for v in res["violations"]:
                    if v["impact"] in ("serious", "critical", "moderate"):
                        problems.append(f"{name}: {v['id']} ({len(v['nodes'])}) {v['nodes'][0]['target']}")
            assert not problems, " | ".join(problems)

        a11y()
        ctx.close()


def run_easy(browser: Browser) -> None:
    """Carte Facilité, group beyond the card party, repeated rides (group of 7 with a child); Carte de Priorité."""
    axe = Path(os.environ.get("AXE_PATH", ROOT / "node_modules/axe-core/axe.min.js")).read_text()

    def check_axe(page: Page, where: str) -> None:
        page.add_script_tag(content=axe)
        res = page.evaluate(AXE_RUN % "{ runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] }")
        problems = [f"{v['id']} ({len(v['nodes'])}) {v['nodes'][0]['target']}" for v in res["violations"] if v["impact"] in ("serious", "critical", "moderate")]
        assert not problems, f"{where} : " + " | ".join(problems)
    ctx, page, errors = new_page(browser, bypass_csp=True)
    state: dict[str, str] = {}

    @scenario("Carte Facilité : groupe de 7, les 2 hors carte en Single Rider")
    def e1():
        page.goto(URL)
        expect(page.get_by_role("heading", name="Votre groupe")).to_be_visible()
        page.get_by_label("Nombre de personnes").fill("7")
        page.get_by_label("Il y a des enfants dans le groupe").check()
        page.get_by_label("Taille de l’enfant 1 (cm)").fill("110")
        sr = page.get_by_label(re.compile("Single Rider"))
        expect(sr).to_be_disabled()
        page.get_by_label("Une personne a la Carte Facilité (ALD)").check()
        expect(page.get_by_text("Les 2 autres personnes font chaque attraction de leur côté")).to_be_visible()
        sr = page.get_by_label("Les 2 personnes hors carte acceptent la file Single Rider")
        expect(sr).to_be_enabled()
        sr.check()
        page.get_by_role("group", name="Parc de départ").get_by_role("radio", name="Adventure World").check()
        page.get_by_role("button", name="Commencer la visite").click()
        expect(page.get_by_role("heading", name="Ma liste")).to_be_visible()

    @scenario("Ma liste : nombre de fois par attraction")
    def e2():
        for ride in ["Spider-Man W.E.B. Adventure", "Ratatouille : L’Aventure Totalement Toquée de Rémy"]:
            set_priority(page, ride, "Incontournable")
        for ride in ["Cars Road Trip", "Rapunzel Tangled Spin", "Cars Quatre Roues Rallye", "Slinky Dog Zigzag Spin"]:
            set_priority(page, ride, "Si possible")
        spidey = page.get_by_role("group", name="Spider-Man W.E.B. Adventure")
        spidey.get_by_label("Nombre de fois dans la journée").select_option("3")
        expect(spidey.get_by_label("Nombre de fois dans la journée")).to_have_value("3")
        # Not offered until the ride is in the list.
        expect(page.get_by_role("group", name="Crush's Coaster").get_by_label("Nombre de fois dans la journée")).to_have_count(0)

    @scenario("Maintenant : inscription Carte Facilité et heure de retour donnée")
    def e3():
        tab(page, "Maintenant")
        expect(page.locator(".sign-kind")).to_contain_text("inscription carte facilité")
        state["ride"] = sign_title(page)
        expect(page.locator(".sign")).to_contain_text("Présentez la Carte Facilité à l'entrée Premier Access")
        shot(page, "easy-01-inscription")
        # Prefilled with the forecast return time; the user types the one actually given.
        expect(page.get_by_label("Heure de retour donnée")).to_have_value(re.compile(r"^1\d:\d{2}$"))
        page.get_by_label("Heure de retour donnée").fill("10:50")
        page.get_by_role("button", name="Inscription faite").click()
        panel = page.get_by_role("region", name=f"Carte Facilité : {state['ride']}")
        expect(panel).to_contain_text("Retour à partir de 10:50")
        expect(page.locator(".sign-kind")).not_to_contain_text("inscription")
        shot(page, "easy-02-apres-inscription")

    @scenario("Plan : retour avec la carte, répétitions numérotées, consignes hors carte")
    def e4():
        tab(page, "Plan")
        card_stop = page.locator(".stop.ride", has_text=state["ride"]).filter(has_text="Carte Facilité").first
        expect(card_stop).to_be_visible()
        meta = card_stop.locator(".stop-meta").first.inner_text()
        m = re.search(r"embarquement (\d{2}):(\d{2})", meta)
        assert m and int(m[1]) * 60 + int(m[2]) >= 10 * 60 + 50, meta
        expect(page.locator(".stop-name", has_text="Spider-Man W.E.B. Adventure (2e fois)")).to_be_visible()
        expect(page.locator(".stop-name", has_text="Spider-Man W.E.B. Adventure (3e fois)")).to_be_visible()
        expect(page.locator(".stop-meta", has_text="Hors carte (2)").first).to_be_visible()
        shot(page, "easy-03-plan")

    @scenario("Carte Facilité et sous-groupes : accessibilité axe-core (clair et sombre)")
    def e5():
        problems = []
        for scheme in ("light", "dark"):
            page.emulate_media(color_scheme=scheme)
            for name in ("Maintenant", "Plan", "Ma liste", "Groupe"):
                tab(page, name)
                page.wait_for_timeout(150)
                page.add_script_tag(content=axe)
                res = page.evaluate(AXE_RUN % "{ runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] }")
                for v in res["violations"]:
                    if v["impact"] in ("serious", "critical"):
                        problems.append(f"{scheme}/{name}: {v['id']} ({len(v['nodes'])}) {v['nodes'][0]['target']}")
        assert not problems, " | ".join(problems)

    for s in (e1, e2, e3, e4, e5):
        s()
    console_errors = [e for e in errors if "Failed to load resource" not in e]
    results.append(("Aucune erreur JavaScript (Carte Facilité)", not console_errors, "; ".join(console_errors)[:300] or "ok"))
    ctx.close()

    ctx, page, errors = new_page(browser, bypass_csp=True)

    @scenario("Carte de Priorité : accès dédié dans le plan, Premier Access payant non conseillé (RGAA)")
    def p1():
        page.goto(URL)
        page.get_by_label("Nombre de personnes").fill("3")
        cards = page.get_by_role("group", name="Carte d’accès de Disneyland Paris")
        expect(cards.get_by_label("Aucune")).to_be_checked()
        page.get_by_label("Une personne a la Carte de Priorité (handicap)").check()
        expect(page.locator("#priority-hint")).to_contain_text("accès dédié")
        expect(page.get_by_label("Une personne a la Carte Facilité (ALD)")).not_to_be_checked()
        page.get_by_label("Budget Premier Access par personne (€)").fill("30")
        check_axe(page, "groupe : carte de priorité")
        page.get_by_role("button", name="Commencer la visite").click()
        expect(page.get_by_role("heading", name="Ma liste")).to_be_visible()
        for ride in ["Big Thunder Mountain", "Peter Pan's Flight", "Star Wars Hyperspace Mountain"]:
            set_priority(page, ride, "Incontournable")
        tab(page, "Plan")
        expect(page.locator(".stop-meta", has_text="entrée prioritaire (Carte de Priorité)").first).to_be_visible()
        shot(page, "31-priorite-plan")
        tab(page, "Maintenant")
        expect(page.get_by_role("heading", name=re.compile("Premier Access conseillé"))).to_have_count(0)
        expect(page.get_by_role("button", name=re.compile("^Coupe-file"))).to_have_count(0)
        tab(page, "Groupe")
        expect(page.get_by_label("Une personne a la Carte de Priorité (handicap)")).to_be_checked()
        assert not [e for e in errors if "pageerror" in e], errors

    p1()
    ctx.close()


RGAA_TABS = ("Maintenant", "Plan", "Ma liste", "Carte", "Groupe")

# Elements a visitor can act on, with their size and whether they sit inside running text (exempt).
TARGETS_JS = """() => [...document.querySelectorAll('button, a[href], input, select, summary, [role=radio]')]
  .filter((el) => el.offsetParent !== null && !el.closest('.leaflet-container') && !el.closest('.skip-links'))
  .map((el) => {
    const t = el.closest('label') || (el.type === 'radio' || el.type === 'checkbox' ? el.parentElement : el);
    const r = t.getBoundingClientRect();
    const inline = el.tagName === 'A' && getComputedStyle(el).display === 'inline' && el.closest('p');
    return { name: (el.textContent || el.getAttribute('aria-label') || el.name || el.id || el.tagName).trim().slice(0, 40), w: Math.round(r.width), h: Math.round(r.height), inline: !!inline };
  })"""

HEADINGS_JS = """() => [...document.querySelectorAll('main h1, main h2, main h3, main h4')].filter((h) => h.offsetParent !== null).map((h) => Number(h.tagName[1]))"""


def overflow_x(page: Page) -> int:
    return page.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")


def setup_group(page: Page) -> None:
    onboard(page)
    for ride in ["Peter Pan's Flight", "Big Thunder Mountain", "Buzz Lightyear Laser Blast"]:
        set_priority(page, ride, "Incontournable")


def run_rgaa(browser: Browser) -> None:
    """RGAA 4.1 checks beyond axe-core: reflow, text resize and spacing, skip link, titles, focus, targets, motion."""
    # bypass_csp: the checks inject user-style sheets (zoom, spacing), as a reader's own settings would.
    ctx, page, errors = new_page(browser, bypass_csp=True)

    @scenario("RGAA 12.7 : lien d'évitement vers le contenu, premier élément au clavier")
    def r1():
        setup_group(page)
        page.goto(URL)
        expect(page.get_by_role("navigation", name="Navigation principale")).to_be_visible()
        page.keyboard.press("Tab")
        skip = page.get_by_role("link", name="Aller au contenu")
        expect(skip).to_be_focused()
        box = skip.bounding_box()
        assert box and box["y"] >= 0, f"lien d'évitement invisible au focus : {box}"
        page.keyboard.press("Enter")
        assert page.evaluate("document.activeElement.id") == "contenu", page.evaluate("document.activeElement.outerHTML.slice(0, 80)")

    @scenario("RGAA 8.6 et 9.1 : titre de page par vue, un seul h1, aucun niveau de titre sauté")
    def r2():
        problems = []
        for name in RGAA_TABS:
            tab(page, name)
            page.wait_for_timeout(200)
            if not page.title().startswith(f"{name} – ParcPilote"):
                problems.append(f"titre « {page.title()} » pour {name}")
            levels = page.evaluate(HEADINGS_JS)
            if levels.count(1) != 1:
                problems.append(f"{name}: {levels.count(1)} h1")
            for a, b in zip(levels, levels[1:]):
                if b > a + 1:
                    problems.append(f"{name}: h{a} suivi de h{b}")
        assert not problems, " | ".join(problems)

    @scenario("RGAA 10.7 : prise de focus visible sur chaque élément au clavier")
    def r3():
        tab(page, "Maintenant")
        page.wait_for_timeout(300)  # the view change moves focus to <main> (tabindex=-1, not a Tab stop)
        page.evaluate("window.scrollTo(0, 0)")
        missing = []
        for _ in range(25):
            page.keyboard.press("Tab")
            info = page.evaluate("""() => { const el = document.activeElement; if (!el || el === document.body) return null;
              const cs = getComputedStyle(el); const sib = el.matches('input') && el.nextElementSibling ? getComputedStyle(el.nextElementSibling) : null;
              const visible = (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) >= 2) || (sib && sib.outlineStyle !== 'none' && parseFloat(sib.outlineWidth) >= 2);
              return { visible, what: (el.textContent || el.name || el.tagName).trim().slice(0, 30) }; }""")
            if info and not info["visible"]:
                missing.append(info["what"])
        assert not missing, f"focus non visible : {missing}"

    @scenario("RGAA 10.11 : aucun défilement horizontal à 320 px de large")
    def r4():
        page.set_viewport_size({"width": 320, "height": 640})
        bad = []
        for name in RGAA_TABS:
            tab(page, name)
            page.wait_for_timeout(250)
            if (o := overflow_x(page)) > 0:
                bad.append(f"{name} (+{o}px)")
        page.set_viewport_size(PHONE["viewport"])
        assert not bad, f"défilement horizontal : {bad}"

    @scenario("RGAA 10.4 : texte agrandi à 200 % sans perte d'information")
    def r5():
        page.add_style_tag(content="html { font-size: 200% !important; }")
        bad = []
        for name in RGAA_TABS:
            tab(page, name)
            page.wait_for_timeout(250)
            if (o := overflow_x(page)) > 0:
                bad.append(f"{name} (+{o}px)")
        clipped = page.evaluate("""() => [...document.querySelectorAll('main h1, main h2, main p, main button, main label')]
          .filter((el) => el.offsetParent !== null && !el.closest('.visually-hidden') && el.scrollWidth > el.clientWidth + 2 && getComputedStyle(el).overflow !== 'visible').map((el) => el.textContent.trim().slice(0, 30))""")
        page.reload()
        expect(page.get_by_role("navigation", name="Navigation principale")).to_be_visible()
        assert not bad and not clipped, f"débordement : {bad} ; texte coupé : {clipped}"

    @scenario("RGAA 10.12 : espacement du texte augmenté sans perte de contenu")
    def r6():
        page.add_style_tag(content="* { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; } p { margin-bottom: 2em !important; }")
        bad = []
        for name in RGAA_TABS:
            tab(page, name)
            page.wait_for_timeout(250)
            if (o := overflow_x(page)) > 0:
                bad.append(f"{name} (+{o}px)")
        page.reload()
        expect(page.get_by_role("navigation", name="Navigation principale")).to_be_visible()
        assert not bad, f"débordement : {bad}"

    @scenario("WCAG 2.5.8 : cibles tactiles d'au moins 24 px (44 px pour les commandes principales)")
    def r7():
        small = []
        for name in RGAA_TABS:
            tab(page, name)
            page.wait_for_timeout(250)
            for t in page.evaluate(TARGETS_JS):
                if not t["inline"] and (t["w"] < 24 or t["h"] < 24):
                    small.append(f"{name}: {t['name']} {t['w']}×{t['h']}")
            nav = page.get_by_role("navigation", name="Navigation principale").get_by_role("button")
            for i in range(nav.count()):
                b = nav.nth(i).bounding_box()
                if not b or b["height"] < 44:
                    small.append(f"onglet {i} {b}")
        assert not small, " | ".join(small[:8])

    @scenario("RGAA 13.8 : animations supprimées si l'appareil le demande")
    def r8():
        page.emulate_media(reduced_motion="reduce")
        tab(page, "Plan")
        tab(page, "Maintenant")
        dur = page.evaluate("getComputedStyle(document.querySelector('.ticket')).animationDuration")
        assert dur in ("1e-05s", "0s") or float(dur.rstrip("s")) < 0.001, dur
        page.emulate_media(reduced_motion="no-preference")

    @scenario("RGAA 11.10 : erreur de saisie signalée sur le champ, focus placé dessus")
    def r9():
        tab(page, "Groupe")
        page.get_by_label("Nombre de personnes").fill("0")
        page.get_by_role("button", name="Enregistrer").click()
        field = page.get_by_label("Nombre de personnes")
        expect(field).to_be_focused()
        expect(field).to_have_attribute("aria-invalid", "true")
        expect(field).to_have_accessible_description(re.compile("entier de 1 à 30"))
        expect(page.get_by_role("alert")).to_contain_text("un champ est à corriger")
        field.fill("3")
        page.get_by_role("button", name="Enregistrer").click()
        expect(page.get_by_role("alert")).to_have_count(0)

    @scenario("RGAA 13.2 : liens ouvrant une nouvelle fenêtre annoncés")
    def r10():
        tab(page, "Groupe")
        links = page.locator("a[target=_blank]")
        names = [links.nth(i).evaluate("(a) => a.textContent") for i in range(links.count())]
        assert names and all("nouvelle fenêtre" in n for n in names), names

    for fn in (r1, r2, r3, r4, r5, r6, r7, r8, r9, r10):
        fn()
    console_errors = [e for e in errors if "Failed to load resource" not in e]
    results.append(("Aucune erreur JavaScript (RGAA)", not console_errors, "; ".join(console_errors)[:300] or "ok"))
    ctx.close()

    # axe-core on a large screen too (side navigation, two-column layouts).
    axe = Path(os.environ.get("AXE_PATH", ROOT / "node_modules/axe-core/axe.min.js")).read_text()
    for scheme in ("light", "dark"):
        ctx, page, _ = new_page(browser, bypass_csp=True, color_scheme=scheme, viewport={"width": 1366, "height": 900}, is_mobile=False, has_touch=False, device_scale_factor=1)

        @scenario(f"Accessibilité axe-core grand écran, thème {'clair' if scheme == 'light' else 'sombre'}")
        def wide():
            setup_group(page)
            problems = []
            for name in RGAA_TABS:
                tab(page, name)
                page.wait_for_timeout(200)
                page.add_script_tag(content=axe)
                res = page.evaluate(AXE_RUN % "{ runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] }")
                for v in res["violations"]:
                    if v["impact"] in ("serious", "critical", "moderate"):
                        problems.append(f"{name}: {v['id']} ({len(v['nodes'])}) {v['nodes'][0]['target']}")
            assert not problems, " | ".join(problems)

        wide()
        ctx.close()


def run_meals(browser: Browser) -> None:
    """Meals: on the go, at a table with a reservation, or a picnic outside the gates."""
    ctx, page, errors = new_page(browser)

    @scenario("Repas : déjeuner à table et dîner pique-nique réglés dans Groupe")
    def m1():
        onboard(page)
        for ride in ["Peter Pan's Flight", "Dumbo the Flying Elephant", "Big Thunder Mountain"]:
            set_priority(page, ride, "Incontournable")
        tab(page, "Groupe")
        page.get_by_role("group", name="Déjeuner : comment ?").get_by_role("radio", name="À table").check()
        expect(page.locator("#lunch-duration")).to_have_value("75")
        page.get_by_label("Prévoir le dîner").check()
        page.get_by_role("group", name="Dîner : comment ?").get_by_role("radio", name="Pique-nique").check()
        page.get_by_role("button", name="Enregistrer").click()
        expect(page.get_by_role("status").filter(has_text="Enregistré")).to_be_visible()

    @scenario("Repas : restaurant et réservation choisis dans Ma liste, plan calé dessus")
    def m2():
        tab(page, "Ma liste")
        meals = page.get_by_role("region", name="Repas")
        expect(meals).to_be_visible()
        meals.get_by_label("Où déjeuner").select_option(label="Le Bistrot des Tests (Disneyland Park)")
        meals.get_by_label("Réservation du déjeuner").fill("13:00")
        meals.get_by_role("button", name="Enregistrer").click()
        expect(meals.get_by_role("status").first).to_contain_text("Réservation à 13:00 enregistrée")
        expect(meals.get_by_role("link", name=re.compile("Menu de Le Bistrot des Tests"))).to_have_attribute("href", "https://example.org/carte")
        tab(page, "Plan")
        stop = page.locator(".stop.meal", has_text="Déjeuner : Le Bistrot des Tests")
        expect(stop).to_contain_text("réservation 13:00")
        dinner = page.locator(".stop.meal", has_text="Dîner")
        expect(dinner).to_contain_text("sortie et retour au contrôle compris")
        shot(page, "repas-plan")

    @scenario("Repas : billet du déjeuner, menu et carte des pique-niques")
    def m3():
        tab(page, "Groupe")
        page.get_by_label("Aller à l'heure").fill("12:40")
        page.get_by_role("button", name="Aller à cette heure").click()
        tab(page, "Maintenant")
        expect(page.locator(".sign-kind")).to_contain_text("déjeuner, à table")
        expect(page.locator("#next-title")).to_have_text("Le Bistrot des Tests")
        expect(page.locator(".facts")).to_contain_text("13:00")
        expect(page.locator(".sign").get_by_role("link", name=re.compile("Voir le menu"))).to_have_attribute("href", "https://example.org/carte")
        shot(page, "repas-billet")
        tab(page, "Carte")
        page.get_by_role("button", name="Toucher pour agrandir la carte").click()
        expect(page.locator(".layers").get_by_label("Pique-nique")).to_be_checked()
        page.get_by_role("button", name="Réduire la carte").click()
        page.get_by_role("radiogroup", name="Type de lieu à proximité").get_by_role("radio", name="Pique-nique").check()
        expect(page.locator("ul.nearby")).to_contain_text("hors du parc")
        page.get_by_role("radiogroup", name="Type de lieu à proximité").get_by_role("radio", name="Restauration").check()
        expect(page.locator("ul.nearby")).to_contain_text("à table")

    for fn in (m1, m2, m3):
        fn()
    console_errors = [e for e in errors if "Failed to load resource" not in e]
    results.append(("Aucune erreur JavaScript (repas)", not console_errors, "; ".join(console_errors)[:300] or "ok"))
    ctx.close()


def run_single(browser: Browser) -> None:
    ctx = browser.new_context(**PHONE)
    page = ctx.new_page()
    errors: list[str] = []
    page.on("pageerror", lambda e: errors.append(str(e)))

    @scenario("Build fichier unique : démarre sans serveur ni réseau (mode démo)")
    def single():
        ctx.route("https://api.themeparks.wiki/**", lambda route: route.abort("internetdisconnected"))
        page.goto((ROOT / "dist-single/index.html").as_uri())
        expect(page.get_by_role("heading", name="Votre groupe")).to_be_visible()
        page.get_by_role("button", name="Commencer la visite").click()
        expect(page.locator(".status")).to_contain_text("Démo")
        assert not errors, errors

    single()
    ctx.close()


class StaticHandler(SimpleHTTPRequestHandler):
    """Serves the build with correct types for modules, manifest and service worker."""

    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        ".js": "text/javascript",
        ".mjs": "text/javascript",
        ".css": "text/css",
        ".webmanifest": "application/manifest+json",
        ".svg": "image/svg+xml",
        ".png": "image/png",
        ".html": "text/html; charset=utf-8",
    }

    def log_message(self, *_args) -> None:  # keep test output readable
        pass


def serve_dist() -> ThreadingHTTPServer:
    dist = ROOT / "dist"
    if not (dist / "index.html").is_file():
        sys.exit("dist/index.html introuvable : lancez d'abord `npm run build`.")
    server = ThreadingHTTPServer(("127.0.0.1", 4173), functools.partial(StaticHandler, directory=str(dist)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server


def annotate(level: str, title: str, message: str) -> None:
    """GitHub Actions annotation (readable in the run page and through the API)."""
    if os.environ.get("GITHUB_ACTIONS") != "true":
        return
    # Workflow-command escaping: the message can never start a new command line.
    esc = message.replace("%", "%25").replace("\r", "%0D").replace("\n", "%0A")
    print(f"::{level} title={title}::{esc}", flush=True)


def run_suite(suite, browser: Browser) -> list[tuple[str, str]]:
    """Runs one suite; on failure, reruns it once. Returns the scenarios that only passed on retry."""
    start = len(results)
    suite(browser)
    first = [(n, info) for n, ok, info in results[start:] if not ok]
    if not first:
        return []
    del results[start:]
    print(f"Nouvel essai de la suite {suite.__name__} ({len(first)} échec(s))", flush=True)
    suite(browser)
    still = {n for n, ok, _ in results[start:] if not ok}
    return [(n, info) for n, info in first if n not in still]


def main() -> int:
    server = serve_dist()
    flaky: list[tuple[str, str]] = []
    try:
        with sync_playwright() as p:
            # --disable-dev-shm-usage: CI containers often have a tiny /dev/shm.
            browser = p.chromium.launch(args=["--disable-dev-shm-usage"])
            suites = (run, run_security, run_live, run_parks, run_visit, run_share, run_facts, run_free_time, run_groups, run_pause_escape, run_games, run_map, run_a11y, run_easy, run_meals, run_rgaa, run_single)
            # E2E_ONLY=run_groups,run_map : a quicker local run of some suites (the CI runs them all).
            only = {x for x in os.environ.get("E2E_ONLY", "").split(",") if x}
            for suite in (x for x in suites if not only or x.__name__ in only):
                flaky += run_suite(suite, browser)
            browser.close()
    finally:
        server.shutdown()
    width = max(len(n) for n, _, _ in results)
    for name, ok, info in results:
        print(f"{'PASS' if ok else 'FAIL'}  {name.ljust(width)}  {info}")
        if not ok:
            annotate("error", "Recette en échec", f"{name} — {info}")
    for name, info in flaky:
        print(f"INSTABLE  {name}  (réussi au second essai ; 1er essai : {info})")
        annotate("warning", "Recette instable", f"{name} — réussi au second essai ; 1er essai : {info}")
    failed = sum(1 for _, ok, _ in results if not ok)
    print(f"\n{len(results) - failed}/{len(results)} scénarios réussis" + (f", {len(flaky)} instable(s)" if flaky else ""))
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
