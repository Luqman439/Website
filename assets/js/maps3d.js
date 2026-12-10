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
(function () {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  if (typeof window.maplibregl === "undefined") return;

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
    dark: { type: "raster", tiles: ["https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png", "https://b.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png"], tileSize: 256, maxzoom: 19, attribution: "© OpenStreetMap contributors © CARTO" },
    labels: { type: "raster", tiles: ["https://a.basemaps.cartocdn.com/rastertiles/dark_only_labels/{z}/{x}/{y}.png"], tileSize: 256, maxzoom: 19 },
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
    const io = new IntersectionObserver((en) => { if (en[0].isIntersecting) { io.disconnect(); init(el); } }, { rootMargin: "200px" });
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
    salzburg: { center: [13.02, 47.74], zoom: 11.6, pitch: 72, bearing: 160, label: "Salzburg & Untersberg, Austria" },
    glockner: { center: [12.70, 47.06], zoom: 12.2, pitch: 70, bearing: -20, label: "Grossglockner, Austria – 3,798 m" },
    hunza: { center: [74.62, 36.33], zoom: 10.8, pitch: 72, bearing: 60, label: "Hunza Valley & Karakoram, Pakistan" },
    potohar: { center: [73.05, 33.55], zoom: 9.6, pitch: 62, bearing: 20, label: "Potohar Plateau & Margalla Hills, Pakistan" },
    everest: { center: [86.925, 27.98], zoom: 11.6, pitch: 74, bearing: 200, label: "Mount Everest, Nepal – 8,849 m" },
    grandcanyon: { center: [-112.11, 36.08], zoom: 11.4, pitch: 70, bearing: 30, label: "Grand Canyon, USA" }
  };
  function terrainMap(el) {
    const panel = el.closest(".map-panel");
    const start = TERRAIN_PLACES[el.dataset.start || "salzburg"];
    const map = new maplibregl.Map({
      container: el,
      style: {
        version: 8,
        sources: { imagery: copy(SRC.imagery), topo: copy(SRC.topo), dem: copy(SRC.dem), hs: copy(SRC.dem) },
        layers: [
          { id: "imagery", type: "raster", source: "imagery" },
          { id: "topo", type: "raster", source: "topo", layout: { visibility: "none" } },
          { id: "hillshade", type: "hillshade", source: "hs", paint: { "hillshade-exaggeration": 0.35, "hillshade-shadow-color": "#0b1820" } }
        ],
        terrain: { source: "dem", exaggeration: 1.5 },
        sky: { "sky-color": "#7fb6e6", "horizon-color": "#e4f0f6", "fog-color": "#e4f0f6", "sky-horizon-blend": 0.6, "horizon-fog-blend": 0.5, "fog-ground-blend": 0.25 }
      },
      center: start.center, zoom: start.zoom, pitch: start.pitch, bearing: start.bearing, maxPitch: 85,
      attributionControl: { compact: true }
    });
    controls(map);
    readout(map, $(".map-readout", panel));
    const title = $(".map-title", panel);
    if (title) title.textContent = start.label;

    let spin = !window.GIS_REDUCED_MOTION;
    const rotate = () => { if (spin && !map.isMoving()) map.easeTo({ bearing: map.getBearing() + 12, duration: 6000, easing: (t) => t }); };
    map.on("load", () => { rotate(); });
    map.on("moveend", () => { if (spin) rotate(); });
    ["mousedown", "touchstart", "wheel"].forEach((ev) => map.on(ev, () => (spin = false)));

    seg(panel, "data-place", (k) => {
      const p = TERRAIN_PLACES[k]; spin = false;
      map.flyTo({ center: p.center, zoom: p.zoom, pitch: p.pitch, bearing: p.bearing, duration: 4500, essential: true });
      if (title) title.textContent = p.label;
    });
    seg(panel, "data-base3d", (k) => {
      map.setLayoutProperty("imagery", "visibility", k === "imagery" ? "visible" : "none");
      map.setLayoutProperty("topo", "visibility", k === "topo" ? "visible" : "none");
    });
    const ex = $("[data-exag]", panel);
    if (ex) ex.addEventListener("input", () => { map.setTerrain({ source: "dem", exaggeration: +ex.value }); $(".exag-val", panel).textContent = (+ex.value).toFixed(1) + "×"; });

    // click: real elevation, slope & aspect from the DEM + live weather
    const popup = new maplibregl.Popup({ maxWidth: "300px", className: "gis-popup" });
    map.on("click", (e) => {
      const ll = e.lngLat, exg = map.getTerrain() ? map.getTerrain().exaggeration : 1;
      let extra = "";
      const z0 = map.queryTerrainElevation(ll);
      if (z0 != null) {
        const d = 0.0006; // ~ 50–65 m
        const zx = map.queryTerrainElevation([ll.lng + d, ll.lat]), zy = map.queryTerrainElevation([ll.lng, ll.lat + d]);
        if (zx != null && zy != null) {
          const mx = d * 111320 * Math.cos(ll.lat * Math.PI / 180), my = d * 110540;
          const gx = (zx - z0) / exg / mx, gy = (zy - z0) / exg / my;
          const slope = Math.atan(Math.hypot(gx, gy)) * 180 / Math.PI;
          let aspect = (Math.atan2(-gx, -gy) * 180 / Math.PI + 360) % 360;
          const dirs = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
          extra = `<div class="pi-rows dem"><div><span>Slope (from DEM)</span><b>${slope.toFixed(1)}°</b></div><div><span>Aspect</span><b>${Math.round(aspect)}° ${dirs[Math.round(aspect / 45) % 8]}</b></div></div>`;
        }
      }
      popup.setLngLat(ll).setHTML(pointInfo(ll.lng, ll.lat, extra)).addTo(map);
    });
  }

  /* =========================================================
     2. 3D CITY – OpenStreetMap buildings
     ========================================================= */
  const CITY_PLACES = {
    salzburg: { center: [13.0437, 47.7985], zoom: 16.2, pitch: 62, bearing: -25, label: "Salzburg Old Town, Austria" },
    vienna: { center: [16.3725, 48.2086], zoom: 16, pitch: 62, bearing: 20, label: "Vienna city centre, Austria" },
    islamabad: { center: [73.0551, 33.7077], zoom: 15.6, pitch: 60, bearing: -15, label: "Islamabad, Pakistan" },
    dubai: { center: [55.2744, 25.1972], zoom: 15.4, pitch: 66, bearing: 30, label: "Downtown Dubai, UAE" },
    newyork: { center: [-73.9855, 40.758], zoom: 15.6, pitch: 66, bearing: 30, label: "Midtown Manhattan, New York" }
  };
  function cityMap(el) {
    const panel = el.closest(".map-panel");
    const start = CITY_PLACES.salzburg;
    const map = new maplibregl.Map({
      container: el, style: "https://tiles.openfreemap.org/styles/liberty",
      center: start.center, zoom: start.zoom, pitch: start.pitch, bearing: start.bearing, maxPitch: 80,
      attributionControl: { compact: true }
    });
    controls(map);
    readout(map, $(".map-readout", panel));
    const title = $(".map-title", panel); if (title) title.textContent = start.label;
    let bLayer = null;
    map.on("load", () => {
      const ext = map.getStyle().layers.find((l) => l.type === "fill-extrusion");
      if (ext) bLayer = ext.id;
      else {
        const src = Object.keys(map.getStyle().sources).find((k) => map.getStyle().sources[k].type === "vector");
        map.addLayer({ id: "bld3d", type: "fill-extrusion", source: src, "source-layer": "building", minzoom: 13,
          paint: { "fill-extrusion-color": "#d9d2c5", "fill-extrusion-height": ["coalesce", ["get", "render_height"], 8], "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0], "fill-extrusion-opacity": 0.9 } });
        bLayer = "bld3d";
      }
      // colour buildings by height – a classic GIS thematic style
      map.setPaintProperty(bLayer, "fill-extrusion-color", ["interpolate", ["linear"], ["coalesce", ["get", "render_height"], 0], 0, "#d7e6e4", 15, "#7cc8bd", 40, "#2aa597", 100, "#f5b342", 250, "#e4572e"]);
      map.setPaintProperty(bLayer, "fill-extrusion-opacity", 0.92);
      map.on("mouseenter", bLayer, () => (map.getCanvas().style.cursor = "pointer"));
      map.on("mouseleave", bLayer, () => (map.getCanvas().style.cursor = ""));
    });
    const popup = new maplibregl.Popup({ maxWidth: "300px", className: "gis-popup" });
    map.on("click", (e) => {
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
    seg(panel, "data-city", (k) => {
      const p = CITY_PLACES[k];
      map.flyTo({ center: p.center, zoom: p.zoom, pitch: p.pitch, bearing: p.bearing, duration: 4500, essential: true });
      if (title) title.textContent = p.label;
    });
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
          { id: "bg", type: "background", paint: { "background-color": "#050c10" } },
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
        map.addLayer({ id: "gibs", type: "raster", source: "gibs", paint: { "raster-opacity": op ? +op.value : 1, "raster-fade-duration": 400 } }, "labels");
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
