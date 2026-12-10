/* =========================================================
   GISpatial Stratic – 3D maps & live data (MapLibre GL)
   Data sources (all free & public):
   - Satellite imagery: EOX Sentinel-2 cloudless 2016 (CC-BY 4.0, no API key)
   - Terrain (DEM): AWS Terrain Tiles (SRTM, GMTED, …), terrarium encoding
   - 3D buildings & streets: OpenStreetMap via OpenFreeMap
   - Earthquakes: USGS real-time GeoJSON feeds
   - Remote sensing layers: NASA GIBS (VIIRS, MODIS, Black Marble)
   - Click info: Open-Meteo (weather, elevation), Nominatim / OSM (place names)
   ========================================================= */
const GIS_ML_SRC = (document.currentScript && document.currentScript.src || "").replace(/assets\/js\/maps3d\.js.*$/, "assets/vendor/maplibre/maplibre-gl.js");
(function boot() {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  if (typeof window.maplibregl === "undefined") {
    // speed: the 3D map library (~800 KB) is downloaded only when a map comes near the screen
    const els = $$("[data-map3d]");
    if (!els.length || !GIS_ML_SRC) return;
    let started = false;
    const io = new IntersectionObserver((en) => {
      if (started || !en.some((x) => x.isIntersecting)) return;
      started = true; io.disconnect();
      const sc = document.createElement("script"); sc.src = GIS_ML_SRC; sc.onload = boot; document.head.appendChild(sc);
    }, { rootMargin: "1200px" });
    els.forEach((el) => io.observe(el));
    return;
  }
  // speed: no tile fade-in, quicker zoom response
  if (!maplibregl.Map.__gisFast) {
    const MapBase = maplibregl.Map;
    maplibregl.Map = class extends MapBase {
      constructor(o) {
        super(Object.assign({ fadeDuration: 0, refreshExpiredTiles: false, cancelPendingTileRequestsWhileZooming: true }, o));
        try { this.scrollZoom.setWheelZoomRate(1 / 220); this.scrollZoom.setZoomRate(1 / 60); } catch (e) {}
      }
    };
    maplibregl.Map.__gisFast = true;
  }

  const webgl = (() => { try { const c = document.createElement("canvas"); return !!(c.getContext("webgl2") || c.getContext("webgl")); } catch (e) { return false; } })();
  if (!webgl) {
    $$("[data-map3d]").forEach((el) => (el.innerHTML = '<div class="map-fallback">Your browser does not support WebGL, which is needed for 3D maps.</div>'));
    return;
  }

  /* ---------- tile sources ---------- */
  const SRC = {
    // real Sentinel-2 satellite mosaic – free, no API key (CC-BY 4.0)
    imagery: { type: "raster", tiles: ["https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg"], tileSize: 256, maxzoom: 14, attribution: "Sentinel-2 cloudless – s2maps.eu by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2016 & 2017)" },
    topo: { type: "raster", tiles: ["https://a.tile.opentopomap.org/{z}/{x}/{y}.png", "https://b.tile.opentopomap.org/{z}/{x}/{y}.png"], tileSize: 256, maxzoom: 17, attribution: "© OpenStreetMap contributors, SRTM | © OpenTopoMap (CC-BY-SA)" },
    // light reference map (OpenStreetMap data, rendered by EOX) – free, no API key
    dark: { type: "raster", tiles: ["https://tiles.maps.eox.at/wmts/1.0.0/terrain-light_3857/default/g/{z}/{y}/{x}.jpg"], tileSize: 256, maxzoom: 16, attribution: "Terrain Light { Data © OpenStreetMap contributors and others, Rendering © EOX }" },
    labels: { type: "raster", tiles: ["https://tiles.maps.eox.at/wmts/1.0.0/overlay_bright_3857/default/g/{z}/{y}/{x}.png"], tileSize: 256, maxzoom: 16, attribution: "Overlay { Data © OpenStreetMap contributors, Rendering © EOX }" },
    dem: { type: "raster-dem", tiles: ["https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"], encoding: "terrarium", tileSize: 256, maxzoom: 14, attribution: "Terrain: AWS Terrain Tiles (SRTM, GMTED, ETOPO1)" }
  };
  const copy = (o) => JSON.parse(JSON.stringify(o));

  /* ---------- helpers ---------- */
  const fmtLat = (v) => Math.abs(v).toFixed(4) + "° " + (v >= 0 ? "N" : "S");
  const fmtLon = (v) => Math.abs(v).toFixed(4) + "° " + (v >= 0 ? "E" : "W");
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  function getJSON(url, ms = 8000) {
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), ms);
    return fetch(url, { signal: ctl.signal }).then((r) => { clearTimeout(t); if (!r.ok) throw new Error(r.status); return r.json(); });
  }
  const WMO = { 0: "Clear sky", 1: "Mainly clear", 2: "Partly cloudy", 3: "Overcast", 45: "Fog", 48: "Rime fog", 51: "Light drizzle", 53: "Drizzle", 55: "Dense drizzle", 61: "Light rain", 63: "Rain", 65: "Heavy rain", 66: "Freezing rain", 67: "Freezing rain", 71: "Light snow", 73: "Snow", 75: "Heavy snow", 77: "Snow grains", 80: "Rain showers", 81: "Rain showers", 82: "Violent showers", 85: "Snow showers", 86: "Snow showers", 95: "Thunderstorm", 96: "Thunderstorm, hail", 99: "Thunderstorm, hail" };

  // Real data for a clicked point: place name, elevation, current weather
  function pointInfo(lng, lat, extra) {
    const id = "pi" + Math.random().toString(36).slice(2);
    const html = `<div class="pi" id="${id}"><div class="pi-coord">${fmtLat(lat)} · ${fmtLon(lng)}</div>${extra || ""}<div class="pi-rows pi-live"><div class="pi-load">Loading live data…</div></div><div class="pi-src">Sources: OpenStreetMap Nominatim, Open-Meteo, Copernicus DEM</div></div>`;
    const place = getJSON(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=12&accept-language=en&lat=${lat}&lon=${lng}`).catch(() => null);
    const wx = getJSON(`https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lng.toFixed(4)}&current=temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m,weather_code&timezone=auto`).catch(() => null);
    const el = getJSON(`https://api.open-meteo.com/v1/elevation?latitude=${lat.toFixed(4)}&longitude=${lng.toFixed(4)}`).catch(() => null);
    Promise.all([place, wx, el]).then(([p, w, e]) => {
      const box = document.getElementById(id); if (!box) return;
      const rows = [];
      if (p && (p.display_name || p.name)) {
        const a = p.address || {};
        const name = a.city || a.town || a.village || a.county || a.state || p.name || "";
        rows.push(["Place", esc([name, a.country].filter(Boolean).join(", ") || p.display_name)]);
      } else rows.push(["Place", "Open water or remote area"]);
      if (e && e.elevation) rows.push(["Elevation", Math.round(e.elevation[0]).toLocaleString() + " m a.s.l."]);
      if (w && w.current) {
        const c = w.current;
        rows.push(["Weather now", esc(WMO[c.weather_code] || "—")]);
        rows.push(["Temperature", c.temperature_2m + " °C"]);
        rows.push(["Humidity", c.relative_humidity_2m + " %"]);
        rows.push(["Wind", c.wind_speed_10m + " km/h"]);
        if (w.timezone) rows.push(["Time zone", esc(w.timezone)]);
      }
      const r = box.querySelector(".pi-live");
      r.innerHTML = rows.length > 1 ? rows.map((x) => `<div><span>${x[0]}</span><b>${x[1]}</b></div>`).join("") : '<div class="pi-load">Live data could not be loaded. Please try again.</div>';
    });
    return html;
  }
  window.GIS_POINT_INFO = pointInfo;

  // create maps only when they scroll into view (saves data & battery)
  function lazy(el, init) {
    const io = new IntersectionObserver((en) => { if (en[0].isIntersecting) { io.disconnect(); init(el); } }, { rootMargin: "700px" });
    io.observe(el);
  }
  function controls(map, opt = {}) {
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "top-right");
    map.addControl(new maplibregl.FullscreenControl(), "top-right");
    if (opt.scale !== false) map.addControl(new maplibregl.ScaleControl({ maxWidth: 110 }), "bottom-right");
    map.scrollZoom.disable();
    // scroll-zoom only after the user clicks the map (so the page still scrolls)
    map.on("click", () => map.scrollZoom.enable());
    map.getCanvas().addEventListener("mouseleave", () => map.scrollZoom.disable());
  }
  function readout(map, el) {
    if (!el) return;
    const upd = (ll) => {
      el.innerHTML = `LAT <b>${fmtLat(ll.lat)}</b> &nbsp;LON <b>${fmtLon(ll.lng)}</b><br>ZOOM ${map.getZoom().toFixed(1)} · PITCH ${Math.round(map.getPitch())}° · BEARING ${Math.round(map.getBearing())}°`;
    };
    map.on("mousemove", (e) => upd(e.lngLat));
    map.on("moveend", () => upd(map.getCenter()));
    upd(map.getCenter());
  }
  // run fn once the map style is ready (does not wait for every tile)
  function ready(map, fn) { if (map.isStyleLoaded()) fn(); else map.once("style.load", fn); }
  function seg(panel, attr, fn) {
    $$(`[${attr}]`, panel).forEach((b) => b.addEventListener("click", () => {
      $$(`[${attr}]`, panel).forEach((x) => x.classList.toggle("on", x === b));
      fn(b.getAttribute(attr), b);
    }));
  }

  /* =========================================================
     1. 3D TERRAIN EXPLORER
     ========================================================= */
  const TERRAIN_PLACES = {
    salzburg: { center: [13.03, 47.75], zoom: 11.8, pitch: 60, bearing: 160, label: "Salzburg & Untersberg, Austria" },
    glockner: { center: [12.70, 47.06], zoom: 12.2, pitch: 62, bearing: -20, label: "Grossglockner, Austria – 3,798 m" },
    hunza: { center: [74.62, 36.33], zoom: 11, pitch: 62, bearing: 60, label: "Hunza Valley & Karakoram, Pakistan" },
    potohar: { center: [73.05, 33.6], zoom: 10.2, pitch: 55, bearing: 20, label: "Potohar Plateau & Margalla Hills, Pakistan" },
    everest: { center: [86.925, 27.98], zoom: 11.8, pitch: 64, bearing: 200, label: "Mount Everest, Nepal – 8,849 m" },
    grandcanyon: { center: [-112.11, 36.08], zoom: 11.6, pitch: 60, bearing: 30, label: "Grand Canyon, USA" }
  };
  const PR = Math.min(window.devicePixelRatio || 1, 1.5);   // keeps 3D maps smooth on high-DPI screens
  // small loading overlay, removed when the map has drawn its first full view
  function loading(map, panel, text) {
    const el = document.createElement("div");
    el.className = "map-loading"; el.innerHTML = `<span class="spin"></span>${text}`;
    panel.appendChild(el);
    const done = () => el.classList.add("hide");
    map.once("idle", done); setTimeout(done, 12000);
    return el;
  }
  /* ---------- place search (OpenStreetMap Nominatim – free, no API key) ---------- */
  // turns <div class="map-search"><input></div> into a search box with suggestions
  function placeSearch(box, onPick) {
    if (!box) return null;
    const input = box.querySelector("input");
    let list = box.querySelector(".ms-list");
    if (!list) { list = document.createElement("ul"); list.className = "ms-list"; list.setAttribute("role", "listbox"); box.appendChild(list); }
    let timer = 0, seq = 0, results = [], active = -1;
    const close = () => { list.innerHTML = ""; list.classList.remove("open"); active = -1; };
    const pick = (r) => { if (!r) return; input.value = r.short; close(); box.dataset.lon = r.lon; box.dataset.lat = r.lat; onPick && onPick(r); };
    const render = () => {
      list.innerHTML = results.length
        ? results.map((r, i) => `<li role="option" data-i="${i}" class="${i === active ? "on" : ""}"><b>${esc(r.short)}</b><span>${esc(r.rest)}</span></li>`).join("")
        : '<li class="ms-none">No place found – try another spelling</li>';
      list.classList.add("open");
    };
    const search = (q, thenPick) => {
      const my = ++seq;
      list.innerHTML = '<li class="ms-none">Searching…</li>'; list.classList.add("open");
      getJSON(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&accept-language=en&q=${encodeURIComponent(q)}`)
        .then((d) => {
          if (my !== seq) return;
          results = (d || []).map((x) => {
            const parts = String(x.display_name || "").split(", ");
            return { lon: +x.lon, lat: +x.lat, name: x.display_name, short: x.name || parts[0], rest: parts.slice(x.name ? 1 : 1).join(", "), bbox: x.boundingbox ? x.boundingbox.map(Number) : null, type: x.type, cls: x.category || x.class };
          });
          active = results.length ? 0 : -1;
          if (thenPick && results.length) pick(results[0]); else render();
        })
        .catch(() => { if (my === seq) list.innerHTML = '<li class="ms-none">Search is not available right now. Please try again.</li>'; });
    };
    input.addEventListener("input", () => {
      delete box.dataset.lon; delete box.dataset.lat;
      clearTimeout(timer);
      const q = input.value.trim();
      if (q.length < 3) { close(); return; }
      timer = setTimeout(() => search(q), 450); // Nominatim allows ~1 request per second
    });
    input.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        if (!results.length) return; e.preventDefault();
        active = (active + (e.key === "ArrowDown" ? 1 : -1) + results.length) % results.length; render();
      } else if (e.key === "Enter") {
        e.preventDefault(); clearTimeout(timer);
        if (list.classList.contains("open") && results[active]) pick(results[active]);
        else if (input.value.trim().length >= 2) search(input.value.trim(), true);
      } else if (e.key === "Escape") close();
    });
    list.addEventListener("mousedown", (e) => { const li = e.target.closest("li[data-i]"); if (li) { e.preventDefault(); pick(results[+li.dataset.i]); } });
    input.addEventListener("blur", () => setTimeout(close, 150));
    // resolve the typed text even if no suggestion was clicked
    return {
      get: () => new Promise((resolve) => {
        if (box.dataset.lon) return resolve({ lon: +box.dataset.lon, lat: +box.dataset.lat, short: input.value });
        const q = input.value.trim(); if (q.length < 2) return resolve(null);
        getJSON(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&accept-language=en&q=${encodeURIComponent(q)}`)
          .then((d) => { if (d && d[0]) { box.dataset.lon = d[0].lon; box.dataset.lat = d[0].lat; resolve({ lon: +d[0].lon, lat: +d[0].lat, short: q }); } else resolve(null); })
          .catch(() => resolve(null));
      })
    };
  }
  // camera for a search result: zoom from its bounding box
  function zoomFor(r, min, max) {
    if (!r.bbox) return max;
    const span = Math.max(Math.abs(r.bbox[1] - r.bbox[0]), Math.abs(r.bbox[3] - r.bbox[2]) * Math.cos(r.lat * Math.PI / 180));
    return Math.max(min, Math.min(max, Math.log2(360 / Math.max(span, 1e-4)) - 0.6));
  }
  function terrainMap(el) {
    const panel = el.closest(".map-panel");
    const start = TERRAIN_PLACES[el.dataset.start || "salzburg"];
    // Real relief: exaggeration 1 = true scale, so slopes look exactly as they are.
    const map = new maplibregl.Map({
      container: el, pixelRatio: PR,
      style: {
        version: 8,
        sources: { imagery: copy(SRC.imagery), topo: copy(SRC.topo), dem: Object.assign(copy(SRC.dem), { maxzoom: 13 }) },
        layers: [
          { id: "imagery", type: "raster", source: "imagery", paint: { "raster-fade-duration": 0 } },
          { id: "topo", type: "raster", source: "topo", layout: { visibility: "none" }, paint: { "raster-fade-duration": 0 } }
        ],
        terrain: { source: "dem", exaggeration: 1 },
        sky: { "sky-color": "#8cc4ef", "horizon-color": "#eef6fb", "fog-color": "#eef6fb", "sky-horizon-blend": 0.6, "horizon-fog-blend": 0.5, "fog-ground-blend": 0.3 }
      },
      center: start.center, zoom: start.zoom, pitch: start.pitch, bearing: start.bearing, maxPitch: 76,
      attributionControl: { compact: true }
    });
    controls(map);
    readout(map, $(".map-readout", panel));
    loading(map, panel, "Loading 3D terrain…");
    const title = $(".map-title", panel);
    if (title) title.textContent = start.label;

    const tPopup = new maplibregl.Popup({ maxWidth: "300px", className: "gis-popup" });
    placeSearch($("[data-search]", panel), (r) => {
      const z = zoomFor(r, 9.5, 14);
      map.flyTo({ center: [r.lon, r.lat], zoom: z, pitch: 60, bearing: map.getBearing(), duration: 4000, essential: true });
      if (title) title.textContent = r.short;
      map.once("moveend", () => tPopup.setLngLat([r.lon, r.lat]).setHTML(pointInfo(r.lon, r.lat, `<div class="pi-title">${esc(r.short)}</div><div class="pi-addr">${esc(r.rest)}</div>`)).addTo(map));
    });
    // basemap switch changes only the picture on the ground – relief and camera stay the same
    seg(panel, "data-base3d", (k) => ready(map, () => {
      map.setLayoutProperty("imagery", "visibility", k === "imagery" ? "visible" : "none");
      map.setLayoutProperty("topo", "visibility", k === "topo" ? "visible" : "none");
    }));

    // click: real elevation, slope & aspect from the DEM + live weather
    const popup = new maplibregl.Popup({ maxWidth: "300px", className: "gis-popup" });
    map.on("click", (e) => {
      const ll = e.lngLat;
      let extra = "";
      const z0 = map.queryTerrainElevation(ll);
      if (z0 != null) {
        const d = 0.0006; // ~ 50–65 m
        const zx = map.queryTerrainElevation([ll.lng + d, ll.lat]), zy = map.queryTerrainElevation([ll.lng, ll.lat + d]);
        if (zx != null && zy != null) {
          const mx = d * 111320 * Math.cos(ll.lat * Math.PI / 180), my = d * 110540;
          const gx = (zx - z0) / mx, gy = (zy - z0) / my;
          const slope = Math.atan(Math.hypot(gx, gy)) * 180 / Math.PI;
          const aspect = (Math.atan2(-gx, -gy) * 180 / Math.PI + 360) % 360;
          const dirs = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
          extra = `<div class="pi-rows dem"><div><span>Slope (from DEM)</span><b>${slope.toFixed(1)}°</b></div><div><span>Aspect</span><b>${Math.round(aspect)}° ${dirs[Math.round(aspect / 45) % 8]}</b></div></div>`;
        }
      }
      popup.setLngLat(ll).setHTML(pointInfo(ll.lng, ll.lat, extra)).addTo(map);
    });
  }

  /* =========================================================
     2. 3D CITY – OpenStreetMap buildings + landmark models
     ========================================================= */
  const CITY_PLACES = {
    salzburg: { center: [13.0455, 47.7968], zoom: 16, pitch: 62, bearing: -25, label: "Salzburg Old Town, Austria" },
    vienna: { center: [16.3725, 48.2086], zoom: 16.2, pitch: 62, bearing: 20, label: "Vienna – St. Stephen's Cathedral" },
    islamabad: { center: [73.0372, 33.7297], zoom: 16, pitch: 62, bearing: 35, label: "Islamabad – Faisal Mosque" },
    centaurus: { center: [73.0503, 33.7078], zoom: 16.4, pitch: 64, bearing: -20, label: "Islamabad – The Centaurus" },
    monument: { center: [73.0686, 33.6934], zoom: 17, pitch: 60, bearing: 10, label: "Islamabad – Pakistan Monument" },
    lahore: { center: [74.3098, 31.5900], zoom: 16, pitch: 62, bearing: 20, label: "Lahore – Badshahi Mosque & Minar-e-Pakistan" },
    dubai: { center: [55.2744, 25.1960], zoom: 14.8, pitch: 70, bearing: 30, label: "Dubai – Burj Khalifa" },
    newyork: { center: [-73.9857, 40.7470], zoom: 15.4, pitch: 68, bearing: 30, label: "New York – Empire State Building" }
  };
  const wikiCache = {};
  function wiki(title) {
    if (!wikiCache[title]) wikiCache[title] = getJSON(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`).catch(() => null);
    return wikiCache[title];
  }
  const bearingOf = (a, b) => { const r = Math.PI / 180, y = Math.sin((b[0] - a[0]) * r) * Math.cos(b[1] * r), x = Math.cos(a[1] * r) * Math.sin(b[1] * r) - Math.sin(a[1] * r) * Math.cos(b[1] * r) * Math.cos((b[0] - a[0]) * r); return (Math.atan2(y, x) / r + 360) % 360; };

  function cityMap(el) {
    const panel = el.closest(".map-panel");
    const LM = window.GIS_LANDMARKS;
    let here = "salzburg";
    const start = CITY_PLACES[here];
    const map = new maplibregl.Map({
      container: el, style: "https://tiles.openfreemap.org/styles/liberty", pixelRatio: PR,
      center: start.center, zoom: start.zoom, pitch: start.pitch, bearing: start.bearing, maxPitch: 80,
      attributionControl: { compact: true }
    });
    controls(map);
    readout(map, $(".map-readout", panel));
    loading(map, panel, "Loading 3D city…");
    const title = $(".map-title", panel); if (title) title.textContent = start.label;
    let bLayer = null;
    const photoMarkers = [];
    map.on("load", () => {
      try { map.setProjection({ type: "globe" }); } catch (e) {}
      try { map.setSky({ "sky-color": "#8cc4ef", "horizon-color": "#eef6fb", "fog-color": "#eef6fb", "sky-horizon-blend": 0.5, "horizon-fog-blend": 0.6, "fog-ground-blend": 0.2, "atmosphere-blend": ["interpolate", ["linear"], ["zoom"], 0, 1, 6, 0.6, 9, 0] }); } catch (e) {}
      map.setLight({ anchor: "viewport", color: "#ffffff", intensity: 0.42, position: [1.4, 210, 35] });
      const ext = map.getStyle().layers.find((l) => l.type === "fill-extrusion");
      const vsrc = Object.keys(map.getStyle().sources).find((k) => map.getStyle().sources[k].type === "vector");
      if (ext) bLayer = ext.id;
      else {
        map.addLayer({ id: "bld3d", type: "fill-extrusion", source: vsrc, "source-layer": "building", minzoom: 13,
          paint: { "fill-extrusion-height": ["coalesce", ["get", "render_height"], 8], "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0] } });
        bLayer = "bld3d";
      }
      // realistic buildings: real OSM roof/wall colour where mapped, otherwise soft tones by height
      map.setPaintProperty(bLayer, "fill-extrusion-color", ["case", ["has", "colour"], ["get", "colour"],
        ["interpolate", ["linear"], ["coalesce", ["get", "render_height"], 0], 0, "#efe9df", 20, "#e2ddd3", 60, "#c9d5df", 150, "#a9c1d6"]]);
      map.setPaintProperty(bLayer, "fill-extrusion-opacity", 0.95);
      try { map.setPaintProperty(bLayer, "fill-extrusion-vertical-gradient", true); } catch (e) {}
      // hide OSM buildings where a landmark model stands
      if (LM) {
        const f = map.getFilter(bLayer), hide = LM.hideFilter();
        try { map.setFilter(bLayer, f ? ["all", f, hide] : hide); } catch (e) {}
        map.addSource("landmarks", { type: "geojson", data: LM.geojson() });
        map.addLayer({ id: "landmarks-3d", type: "fill-extrusion", source: "landmarks", paint: {
          "fill-extrusion-color": ["get", "color"], "fill-extrusion-height": ["get", "height"], "fill-extrusion-base": ["get", "base"],
          "fill-extrusion-opacity": 1, "fill-extrusion-vertical-gradient": true } });
        map.on("mouseenter", "landmarks-3d", () => (map.getCanvas().style.cursor = "pointer"));
        map.on("mouseleave", "landmarks-3d", () => (map.getCanvas().style.cursor = ""));
        // photo pins with real pictures from Wikipedia
        LM.list.forEach((lm) => {
          const pin = document.createElement("button");
          pin.className = "photo-pin"; pin.type = "button"; pin.setAttribute("aria-label", lm.name);
          pin.innerHTML = `<span class="pp-img"></span><span class="pp-name">${esc(lm.name)}</span>`;
          pin.addEventListener("click", (ev) => { ev.stopPropagation(); showLandmark(lm); });
          const mk = new maplibregl.Marker({ element: pin, anchor: "bottom", offset: [0, -6] }).setLngLat([lm.lon, lm.lat]).addTo(map);
          photoMarkers.push({ lm, pin, mk });
        });
        const loadPhotos = () => photoMarkers.forEach((p) => {
          if (p.loaded || map.getZoom() < 12) return;
          const c = map.getCenter();
          if (Math.abs(c.lng - p.lm.lon) > 0.6 || Math.abs(c.lat - p.lm.lat) > 0.6) return;
          p.loaded = true;
          wiki(p.lm.wiki).then((w) => { if (w && w.thumbnail) p.pin.querySelector(".pp-img").style.backgroundImage = `url("${w.thumbnail.source}")`; });
        });
        const togglePins = () => { const z = map.getZoom(); photoMarkers.forEach((p) => p.pin.classList.toggle("hide", traveling || z < 13)); if (!traveling) loadPhotos(); };
        map.on("moveend", togglePins); togglePins();
      }
    });
    const popup = new maplibregl.Popup({ maxWidth: "320px", className: "gis-popup" });
    function showLandmark(lm) {
      const id = "lm" + Math.random().toString(36).slice(2);
      popup.setLngLat([lm.lon, lm.lat]).setHTML(`<div class="pi lm-pop" id="${id}"><div class="lm-photo"></div><div class="pi-title">${esc(lm.name)}</div><div class="pi-coord">${fmtLat(lm.lat)} · ${fmtLon(lm.lon)}</div><p class="lm-facts">${esc(lm.facts)}</p><p class="lm-extract">Loading description…</p><div class="pi-src">3D model: simplified, approximate proportions · Photo &amp; text: Wikipedia</div></div>`).addTo(map);
      wiki(lm.wiki).then((w) => {
        const box = document.getElementById(id); if (!box) return;
        if (w && w.thumbnail) box.querySelector(".lm-photo").innerHTML = `<img src="${esc((w.originalimage && w.originalimage.width < 1600 ? w.originalimage : w.thumbnail).source)}" alt="${esc(lm.name)}">`;
        else box.querySelector(".lm-photo").remove();
        box.querySelector(".lm-extract").innerHTML = w && w.extract ? esc(w.extract.length > 260 ? w.extract.slice(0, 257) + "…" : w.extract) + (w.content_urls ? ` <a href="${esc(w.content_urls.desktop.page)}" target="_blank" rel="noopener">Read more ↗</a>` : "") : "";
      });
    }
    map.on("click", (e) => {
      if (traveling) return;
      const hit = map.getLayer("landmarks-3d") ? map.queryRenderedFeatures(e.point, { layers: ["landmarks-3d"] })[0] : null;
      if (hit && LM) { showLandmark(LM.list.find((l) => l.id === hit.properties.lm)); return; }
      const f = bLayer ? map.queryRenderedFeatures(e.point, { layers: [bLayer] })[0] : null;
      let extra = "";
      if (f) {
        const p = f.properties || {};
        extra = `<div class="pi-rows dem"><div><span>Building height</span><b>${p.render_height != null ? Math.round(p.render_height) + " m" : "unknown"}</b></div>` +
          (p.render_min_height ? `<div><span>Base height</span><b>${Math.round(p.render_min_height)} m</b></div>` : "") +
          `<div><span>Source</span><b>OpenStreetMap</b></div></div>`;
      }
      popup.setLngLat(e.lngLat).setHTML(pointInfo(e.lngLat.lng, e.lngLat.lat, extra)).addTo(map);
    });
    // search: fly to any place, then show its address, weather and elevation
    placeSearch($("[data-search]", panel), (r) => {
      stopDrive();
      const z = zoomFor(r, 12, 17);
      map.flyTo({ center: [r.lon, r.lat], zoom: z, pitch: 62, bearing: map.getBearing(), duration: 3500, essential: true });
      if (title) title.textContent = r.short;
      map.once("moveend", () => popup.setLngLat([r.lon, r.lat]).setHTML(pointInfo(r.lon, r.lat, `<div class="pi-title">${esc(r.short)}</div><div class="pi-addr">${esc(r.rest)}</div>`)).addTo(map));
    });

    /* ---------- road trip: a car drives the real road route (OSRM, OpenStreetMap roads) ---------- */
    let traveling = false, car = null, driveId = 0;
    const fromS = placeSearch($("[data-from]", panel)), toS = placeSearch($("[data-to]", panel));
    const status = $(".drive-status", panel), driveBtn = $("[data-drive]", panel);
    const setStatus = (t) => { if (status) { status.innerHTML = t; status.classList.toggle("show", !!t); } };
    const hav = (a, b) => { const r = Math.PI / 180, dl = (b[1] - a[1]) * r, dn = (b[0] - a[0]) * r, h = Math.sin(dl / 2) ** 2 + Math.cos(a[1] * r) * Math.cos(b[1] * r) * Math.sin(dn / 2) ** 2; return 12742000 * Math.asin(Math.sqrt(h)); };
    const fmtDur = (s) => { const h = Math.floor(s / 3600), m = Math.round((s % 3600) / 60); return h ? `${h} h ${m} min` : `${m} min`; };
    function stopDrive() {
      driveId++; traveling = false;
      if (car) car.remove();
      if (driveBtn) { driveBtn.textContent = "Start drive"; driveBtn.classList.remove("on"); }
    }
    function setRoute(coords) {
      const data = { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: coords } };
      if (map.getSource("route")) map.getSource("route").setData(data);
      else {
        map.addSource("route", { type: "geojson", data, lineMetrics: true });
        map.addLayer({ id: "route-casing", type: "line", source: "route", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#ffffff", "line-width": ["interpolate", ["linear"], ["zoom"], 8, 5, 16, 14] } });
        map.addLayer({ id: "route", type: "line", source: "route", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-width": ["interpolate", ["linear"], ["zoom"], 8, 3, 16, 9], "line-gradient": "#2389cf" } });
      }
    }
    const progressPaint = (p) => p <= 0 ? "#2389cf" : p >= 1 ? "#f4a423" : ["step", ["line-progress"], "#f4a423", p, "#2389cf"];
    async function drive() {
      if (traveling) { stopDrive(); setStatus(""); return; }
      const my = ++driveId;
      setStatus("Finding places…");
      const [A, B] = await Promise.all([fromS.get(), toS.get()]);
      if (my !== driveId) return;
      if (!A || !B) { setStatus("Please type a start and a destination (city, address or landmark)."); return; }
      setStatus("Finding the road route…");
      let route = null;
      try {
        const d = await getJSON(`https://router.project-osrm.org/route/v1/driving/${A.lon},${A.lat};${B.lon},${B.lat}?overview=full&geometries=geojson`);
        if (d && d.code === "Ok" && d.routes && d.routes[0]) route = d.routes[0];
      } catch (e) {}
      if (my !== driveId) return;
      if (!route) { setStatus("No road route found between these places (for example across an ocean). Try two places on the same continent."); return; }
      const pts = route.geometry.coordinates, cum = [0];
      for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + hav(pts[i - 1], pts[i]));
      const total = cum[cum.length - 1] || 1, km = route.distance / 1000;
      const dur = Math.max(15000, Math.min(30000, 15000 + Math.log2(km + 1) * 1500)); // 15–30 seconds
      const zoom = Math.max(11.2, Math.min(16.6, 17.2 - Math.log2(km + 1) * 0.62));
      const at = (dist) => {
        let lo = 0, hi = cum.length - 1;
        while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (cum[mid] < dist) lo = mid; else hi = mid; }
        const seg = cum[hi] - cum[lo] || 1, t = (dist - cum[lo]) / seg;
        return [pts[lo][0] + (pts[hi][0] - pts[lo][0]) * t, pts[lo][1] + (pts[hi][1] - pts[lo][1]) * t];
      };
      ready(map, () => { setRoute(pts); map.setPaintProperty("route", "line-gradient", progressPaint(0)); });
      popup.remove();
      traveling = true; photoMarkers.forEach((p) => p.pin.classList.add("hide"));
      if (driveBtn) { driveBtn.textContent = "Stop"; driveBtn.classList.add("on"); }
      if (!car) {
        const ce = document.createElement("div"); ce.className = "car-marker";
        ce.innerHTML = '<svg viewBox="0 0 24 40" aria-hidden="true"><rect x="2" y="2" width="20" height="36" rx="7" fill="#e5392d" stroke="#fff" stroke-width="1.6"/><rect x="5" y="9" width="14" height="7" rx="2" fill="#1d3a6b"/><rect x="5.5" y="26" width="13" height="5" rx="2" fill="#1d3a6b"/><rect x="4" y="3.5" width="4" height="2.4" rx="1" fill="#fff6c2"/><rect x="16" y="3.5" width="4" height="2.4" rx="1" fill="#fff6c2"/></svg>';
        car = new maplibregl.Marker({ element: ce, rotationAlignment: "map", pitchAlignment: "map" });
      }
      car.setLngLat(pts[0]).addTo(map);
      if (title) title.textContent = `${A.short} → ${B.short}`;
      // fly to the start, then drive
      await new Promise((res) => { map.flyTo({ center: pts[0], zoom, pitch: 64, bearing: bearingOf(pts[0], at(Math.min(total, 300))), duration: 2500, essential: true }); map.once("moveend", res); });
      if (my !== driveId) return;
      const t0 = performance.now();
      let bearing = map.getBearing(), lastPaint = 0;
      (function step(now) {
        if (my !== driveId) return;
        const k = Math.min(1, (now - t0) / dur);
        const e = k < 0.08 ? (k / 0.08) ** 2 * 0.04 : k > 0.92 ? 1 - ((1 - k) / 0.08) ** 2 * 0.04 : 0.04 + (k - 0.08) / 0.84 * 0.92; // gentle start & stop
        const dist = e * total, pos = at(dist), look = at(Math.min(total, dist + Math.max(60, total * 0.01)));
        const hd = bearingOf(pos, look);
        let diff = ((hd - bearing + 540) % 360) - 180; bearing = (bearing + diff * 0.06 + 360) % 360; // smooth camera turn
        car.setLngLat(pos).setRotation(hd);
        map.jumpTo({ center: pos, bearing, zoom, pitch: 64 });
        if (now - lastPaint > 120) { lastPaint = now; try { map.setPaintProperty("route", "line-gradient", progressPaint(e)); } catch (er) {} }
        setStatus(`<b>${esc(A.short)} → ${esc(B.short)}</b> · ${(dist / 1000).toFixed(1)} of ${km.toFixed(1)} km · real driving time about ${fmtDur(route.duration)}`);
        if (k < 1) requestAnimationFrame(step);
        else {
          traveling = false;
          if (driveBtn) { driveBtn.textContent = "Start drive"; driveBtn.classList.remove("on"); }
          try { map.setPaintProperty("route", "line-gradient", progressPaint(1)); } catch (er) {}
          setStatus(`<b>Arrived in ${esc(B.short)}</b> · ${km.toFixed(1)} km by road · about ${fmtDur(route.duration)} driving`);
          popup.setLngLat(pts[pts.length - 1]).setHTML(pointInfo(B.lon, B.lat, `<div class="pi-title">${esc(B.short)}</div>`)).addTo(map);
          setTimeout(() => map.fire("moveend"), 300);
        }
      })(t0);
    }
    if (driveBtn) driveBtn.addEventListener("click", drive);
    [$("[data-from] input", panel), $("[data-to] input", panel)].forEach((i) => i && i.addEventListener("keydown", (e) => { if (e.key === "Enter" && i.closest("[data-to]")) setTimeout(() => { if (!traveling) drive(); }, 50); }));
  }

  /* =========================================================
     3. LIVE EARTHQUAKE GLOBE – USGS
     ========================================================= */
  const FEEDS = {
    day: { url: "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_day.geojson", label: "all earthquakes, past 24 hours" },
    week: { url: "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_week.geojson", label: "magnitude 2.5+, past 7 days" },
    month: { url: "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_month.geojson", label: "magnitude 4.5+, past 30 days" }
  };
  function quakeMap(el) {
    const panel = el.closest(".map-panel");
    const stats = $(".map-stats", panel);
    const map = new maplibregl.Map({
      container: el,
      style: {
        version: 8,
        projection: { type: "globe" },
        sources: { imagery: copy(SRC.imagery), labels: copy(SRC.labels) },
        layers: [
          { id: "bg", type: "background", paint: { "background-color": "#050c10" } },
          { id: "imagery", type: "raster", source: "imagery", paint: { "raster-saturation": -0.35, "raster-brightness-max": 0.75 } },
          { id: "labels", type: "raster", source: "labels", paint: { "raster-opacity": 0.8 } }
        ],
        sky: { "atmosphere-blend": ["interpolate", ["linear"], ["zoom"], 0, 1, 5, 1, 7, 0] }
      },
      center: [140, 20], zoom: 1.6, attributionControl: { compact: true }
    });
    controls(map, { scale: false });
    let spin = !window.GIS_REDUCED_MOTION;
    const rotate = () => { if (!spin || map.getZoom() > 3) return; const c = map.getCenter(); c.lng -= 18; map.easeTo({ center: c, duration: 4000, easing: (t) => t }); };
    map.on("moveend", rotate);
    ["mousedown", "touchstart", "wheel"].forEach((ev) => map.on(ev, () => (spin = false)));

    function load(key) {
      const f = FEEDS[key];
      if (stats) stats.innerHTML = "Loading live data from USGS…";
      getJSON(f.url, 12000).then((data) => {
        data.features.forEach((q) => { q.properties.depth = q.geometry.coordinates[2]; q.properties.mag = Math.max(0, q.properties.mag || 0); });
        data.features.sort((a, b) => a.properties.mag - b.properties.mag);
        if (map.getSource("eq")) map.getSource("eq").setData(data);
        else {
          map.addSource("eq", { type: "geojson", data, attribution: "Earthquakes: USGS" });
          map.addLayer({ id: "eq-glow", type: "circle", source: "eq", paint: { "circle-radius": ["interpolate", ["linear"], ["get", "mag"], 0, 3, 5, 16, 8, 40], "circle-color": "#f5b342", "circle-opacity": 0.12, "circle-blur": 1 } });
          map.addLayer({ id: "eq", type: "circle", source: "eq", paint: {
            "circle-radius": ["interpolate", ["linear"], ["get", "mag"], 0, 1.5, 3, 3, 5, 7, 7, 14, 9, 24],
            "circle-color": ["step", ["get", "depth"], "#ffd166", 35, "#f5b342", 70, "#ef6f3c", 300, "#c8324a"],
            "circle-stroke-color": "#fff", "circle-stroke-width": ["interpolate", ["linear"], ["zoom"], 1, 0.3, 6, 1], "circle-opacity": 0.9 } });
          map.on("mouseenter", "eq", () => (map.getCanvas().style.cursor = "pointer"));
          map.on("mouseleave", "eq", () => (map.getCanvas().style.cursor = ""));
          map.on("click", "eq", (e) => {
            const q = e.features[0], p = q.properties, c = q.geometry.coordinates;
            new maplibregl.Popup({ maxWidth: "300px", className: "gis-popup" }).setLngLat(c).setHTML(
              `<div class="pi"><div class="pi-title">M ${(+p.mag).toFixed(1)} earthquake</div><div class="pi-coord">${esc(p.place || "")}</div>
               <div class="pi-rows"><div><span>Time</span><b>${new Date(+p.time).toLocaleString()}</b></div><div><span>Depth</span><b>${(+p.depth).toFixed(1)} km</b></div>
               <div><span>Location</span><b>${fmtLat(c[1])}, ${fmtLon(c[0])}</b></div>${p.tsunami == 1 ? '<div><span>Tsunami</span><b>Alert issued</b></div>' : ""}${p.felt ? `<div><span>Felt reports</span><b>${p.felt}</b></div>` : ""}</div>
               <a class="pi-link" href="${esc(p.url)}" target="_blank" rel="noopener">Full USGS event page ↗</a></div>`).addTo(map);
          });
        }
        const n = data.features.length, big = data.features[n - 1];
        if (stats) stats.innerHTML = `<b>${n.toLocaleString()}</b> earthquakes (${f.label})` + (big ? ` · strongest <b>M ${big.properties.mag.toFixed(1)}</b> – ${esc(big.properties.place || "")}` : "") + ` · updated ${new Date(data.metadata.generated).toLocaleTimeString()}`;
      }).catch(() => { if (stats) stats.textContent = "Live earthquake data could not be loaded right now. Please try again later."; });
    }
    ready(map, () => { load("week"); rotate(); });
    seg(panel, "data-feed", (k) => ready(map, () => load(k)));
  }

  /* =========================================================
     4. SATELLITE REMOTE SENSING VIEWER – NASA GIBS
     ========================================================= */
  const ymd = (d) => d.toISOString().slice(0, 10);
  const daysAgo = (n) => { const d = new Date(); d.setUTCDate(d.getUTCDate() - n); return ymd(d); };
  const GIBS = {
    truecolor: { layer: "VIIRS_NOAA20_CorrectedReflectance_TrueColor", matrix: "GoogleMapsCompatible_Level9", ext: "jpg", max: 9, dated: true,
      name: "True colour – VIIRS (NOAA-20)", text: "Daily natural-colour image of the whole planet, captured by the VIIRS sensor. Pick a date to see clouds, smoke, dust storms or snow on that day.", legend: "" },
    ndvi: { layer: "MODIS_Terra_NDVI_8Day", matrix: "GoogleMapsCompatible_Level9", ext: "png", max: 9, date: "2024-07-03",
      name: "Vegetation index (NDVI) – MODIS", text: "Normalized Difference Vegetation Index, 8-day composite (July 2024). Green = dense, healthy vegetation; brown = sparse vegetation or bare land.", legend: '<div class="lg-bar" style="background:linear-gradient(90deg,#a0632d,#e8d38a,#9ccf5f,#2f8f3a,#0b4d1d)"></div><div class="lg-lbl"><span>Bare</span><span>Dense vegetation</span></div>' },
    lst: { layer: "MODIS_Terra_Land_Surface_Temp_Day", matrix: "GoogleMapsCompatible_Level7", ext: "png", max: 7, date: "2024-07-15",
      name: "Land surface temperature – MODIS", text: "Daytime land surface temperature on 15 July 2024. Used for urban heat island, drought and agriculture studies.", legend: '<div class="lg-bar" style="background:linear-gradient(90deg,#2c3cbf,#2fb5d6,#f2e35c,#f08a24,#b3122b)"></div><div class="lg-lbl"><span>Cool</span><span>Hot</span></div>' },
    night: { layer: "VIIRS_Black_Marble", matrix: "GoogleMapsCompatible_Level8", ext: "png", max: 8, date: "2016-01-01",
      name: "Night lights – Black Marble", text: "NASA Black Marble composite of lights at night: a proxy for population, urbanisation and electricity access.", legend: "" },
    hires: { esri: true, name: "Sentinel-2 cloudless mosaic – EOX", text: "A cloud-free 10 m mosaic of the whole planet made from thousands of Copernicus Sentinel-2 images. Zoom in to see fields, rivers, cities and mountains.", legend: "" }
  };
  const gibsTiles = (g, date) => [`https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/${g.layer}/default/${date}/${g.matrix}/{z}/{y}/{x}.${g.ext}`];

  function gibsMap(el) {
    const panel = el.closest(".rs-layout") || el.closest(".map-panel");
    const info = $(".rs-info", panel), dateIn = $("[data-date]", panel), op = $("[data-opacity]", panel);
    if (dateIn) { dateIn.max = daysAgo(1); dateIn.value = daysAgo(2); }
    const map = new maplibregl.Map({
      container: el,
      style: {
        version: 8, projection: { type: "globe" },
        sources: { dark: copy(SRC.dark), imagery: copy(SRC.imagery), labels: copy(SRC.labels) },
        layers: [
          { id: "bg", type: "background", paint: { "background-color": "#dfeaf2" } },
          { id: "dark", type: "raster", source: "dark" },
          { id: "imagery", type: "raster", source: "imagery", layout: { visibility: "none" } },
          { id: "labels", type: "raster", source: "labels" }
        ],
        sky: { "atmosphere-blend": ["interpolate", ["linear"], ["zoom"], 0, 1, 5, 1, 7, 0] }
      },
      center: [45, 28], zoom: 2, attributionControl: { compact: true }
    });
    controls(map, { scale: false });
    readout(map, $(".map-readout", panel));
    let current = "truecolor";
    function show(key) {
      current = key; const g = GIBS[key];
      if (dateIn) dateIn.closest(".rs-date").style.display = g.dated ? "" : "none";
      if (info) info.innerHTML = `<h4>${g.name}</h4><p>${g.text}</p>${g.legend}`;
      ready(map, () => apply(key));
    }
    function apply(key) {
      if (key !== current) return;
      const g = GIBS[key];
      if (map.getLayer("gibs")) map.removeLayer("gibs");
      if (map.getSource("gibs")) map.removeSource("gibs");
      map.setLayoutProperty("imagery", "visibility", g.esri ? "visible" : "none");
      if (!g.esri) {
        map.addSource("gibs", { type: "raster", tiles: gibsTiles(g, g.dated ? (dateIn ? dateIn.value : daysAgo(2)) : g.date), tileSize: 256, maxzoom: g.max, attribution: "Imagery: NASA GIBS / EOSDIS" });
        map.addLayer({ id: "gibs", type: "raster", source: "gibs", paint: { "raster-opacity": op ? +op.value : 1, "raster-fade-duration": 0 } }, "labels");
      }
    }
    show("truecolor");
    seg(panel, "data-rs", (k) => show(k));
    if (dateIn) dateIn.addEventListener("change", () => show(current));
    if (op) op.addEventListener("input", () => { if (map.getLayer("gibs")) map.setPaintProperty("gibs", "raster-opacity", +op.value); });
    const popup = new maplibregl.Popup({ maxWidth: "300px", className: "gis-popup" });
    map.on("click", (e) => popup.setLngLat(e.lngLat).setHTML(pointInfo(e.lngLat.lng, e.lngLat.lat, `<div class="pi-title">${GIBS[current].name}</div>`)).addTo(map));
    seg(panel, "data-region", (k, b) => map.flyTo({ center: b.dataset.c.split(",").map(Number), zoom: +b.dataset.z, duration: 4000, essential: true }));
  }

  $$("[data-map3d]").forEach((el) => {
    const kind = el.dataset.map3d;
    lazy(el, kind === "terrain" ? terrainMap : kind === "city" ? cityMap : kind === "quakes" ? quakeMap : gibsMap);
  });
})();
