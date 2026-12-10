/* =========================================================
   GISpatial Stratic – 3D landmark models
   Simplified 3D models of famous buildings, built from basic shapes
   (boxes, cylinders, cones, domes) in metres around the real location.
   Proportions and heights are approximate. Real photos are loaded
   from Wikipedia when a landmark is clicked.

   Shape keys:  x,y = offset from centre in metres (x east, y north)
   box: w (east-west) × d (north-south) · cyl: r · cone: r → r2 · dome: r
   pyr: w × d tapering to the top · b = base height, h = height (metres)
   rot = rotation in degrees (counter-clockwise)
   ========================================================= */
window.GIS_LANDMARKS = (function () {
  "use strict";
  const WHITE = "#f4f2ec", MARBLE = "#e7e3da", SAND = "#e9e1cc", RED = "#b4533b", COPPER = "#5e8f7c", GLASS = "#7fa9c9";

  const L = [
    { id: "faisal", city: "islamabad", name: "Faisal Mosque", wiki: "Faisal_Mosque", lon: 73.0372, lat: 33.7297, rot: 0,
      facts: "Built 1976–1986 · minarets about 90 m · one of the largest mosques in the world",
      parts: [
        { t: "box", x: 0, y: 0, w: 76, d: 76, b: 0, h: 4, c: MARBLE },
        { t: "box", x: 92, y: 0, w: 108, d: 96, b: 0, h: 2.5, c: "#efe9dc" },
        { t: "pyr", x: 0, y: 0, w: 62, d: 62, b: 4, h: 40, c: "#dedbd3", steps: 16, rot: 45 },
        ...[[-46, -46], [46, -46], [-46, 46], [46, 46]].flatMap(([x, y]) => [
          { t: "cyl", x, y, r: 3.2, b: 0, h: 80, c: WHITE, n: 12 },
          { t: "cyl", x, y, r: 4.4, b: 56, h: 2, c: "#d9d6cf", n: 12 },
          { t: "cone", x, y, r: 3.2, r2: 0.3, b: 80, h: 10, c: "#cfcac0", steps: 6, n: 12 }
        ])
      ] },
    { id: "centaurus", city: "islamabad", name: "The Centaurus", wiki: "The_Centaurus", lon: 73.0503, lat: 33.7078, rot: 0,
      facts: "Mixed-use complex · shopping mall podium with three towers",
      parts: [
        { t: "box", x: 0, y: 0, w: 170, d: 120, b: 0, h: 26, c: "#cdd6de" },
        { t: "box", x: 0, y: -62, w: 120, d: 6, b: 0, h: 20, c: GLASS },
        ...[[-48, 18, 112], [48, 18, 112], [0, -28, 96]].flatMap(([x, y, h]) => [
          { t: "cyl", x, y, r: 19, b: 26, h: h - 26, c: GLASS, n: 3, rotOff: 30 },
          { t: "cyl", x, y, r: 16, b: 26, h: h - 20, c: "#9cc0da", n: 24 },
          { t: "cyl", x, y, r: 12, b: h, h: 8, c: "#e3e8ec", n: 24 }
        ])
      ] },
    { id: "monument", city: "islamabad", name: "Pakistan Monument", wiki: "Pakistan_Monument", lon: 73.0686, lat: 33.6934, rot: 0,
      facts: "National monument opened in 2007 · granite petals shaped like a blossoming flower",
      parts: [
        { t: "cyl", x: 0, y: 0, r: 48, b: 0, h: 1.5, c: "#ddd3c4", n: 32 },
        ...[0, 90, 180, 270].map((a) => ({ t: "pyr", x: 14 * Math.cos(a * Math.PI / 180), y: 14 * Math.sin(a * Math.PI / 180), w: 30, d: 14, b: 1.5, h: 26, c: "#a9654a", steps: 7, rot: a })),
        ...[45, 135, 225, 315].map((a) => ({ t: "pyr", x: 8 * Math.cos(a * Math.PI / 180), y: 8 * Math.sin(a * Math.PI / 180), w: 16, d: 9, b: 1.5, h: 15, c: "#c27d5e", steps: 5, rot: a }))
      ] },
    { id: "badshahi", city: "lahore", name: "Badshahi Mosque", wiki: "Badshahi_Mosque", lon: 74.3100, lat: 31.5882, rot: 0,
      facts: "Mughal-era mosque built in 1673 · red sandstone with white marble domes",
      parts: [
        { t: "box", x: 0, y: 0, w: 168, d: 168, b: 0, h: 1.5, c: "#d9b7a3" },
        { t: "box", x: 0, y: 80, w: 168, d: 8, b: 0, h: 10, c: RED },
        { t: "box", x: 0, y: -80, w: 168, d: 8, b: 0, h: 10, c: RED },
        { t: "box", x: 80, y: 0, w: 8, d: 168, b: 0, h: 10, c: RED },
        { t: "box", x: 88, y: 0, w: 16, d: 34, b: 0, h: 22, c: RED },
        { t: "box", x: -66, y: 0, w: 32, d: 84, b: 0, h: 20, c: RED },
        { t: "box", x: -51, y: 0, w: 4, d: 30, b: 0, h: 28, c: "#c4664c" },
        { t: "cyl", x: -66, y: 0, r: 9, b: 20, h: 6, c: WHITE, n: 20 },
        { t: "dome", x: -66, y: 0, r: 11, b: 26, h: 14, c: WHITE },
        { t: "dome", x: -66, y: 26, r: 8, b: 22, h: 10, c: WHITE },
        { t: "dome", x: -66, y: -26, r: 8, b: 22, h: 10, c: WHITE },
        ...[[-84, -84], [84, -84], [-84, 84], [84, 84]].flatMap(([x, y]) => [
          { t: "cyl", x, y, r: 5, b: 0, h: 54, c: "#c46a52", n: 8 },
          { t: "cyl", x, y, r: 6, b: 46, h: 3, c: "#a85a45", n: 8 },
          { t: "dome", x, y, r: 4.5, b: 54, h: 6, c: WHITE }
        ])
      ] },
    { id: "minar", city: "lahore", name: "Minar-e-Pakistan", wiki: "Minar-e-Pakistan", lon: 74.3095, lat: 31.5925, rot: 0,
      facts: "National tower completed in 1968 · about 62 m tall",
      parts: [
        { t: "cyl", x: 0, y: 0, r: 30, b: 0, h: 3, c: "#e6e1d6", n: 10 },
        { t: "cyl", x: 0, y: 0, r: 22, b: 3, h: 3, c: "#ece7dc", n: 10 },
        { t: "cyl", x: 0, y: 0, r: 15, b: 6, h: 3, c: "#f0ece2", n: 10 },
        { t: "cone", x: 0, y: 0, r: 7.5, r2: 3.6, b: 9, h: 50, c: WHITE, steps: 10, n: 16 },
        { t: "cyl", x: 0, y: 0, r: 5, b: 50, h: 2, c: "#ddd8cc", n: 16 },
        { t: "dome", x: 0, y: 0, r: 3.6, b: 59, h: 4, c: "#f7f5ef" }
      ] },
    { id: "cathedral", city: "salzburg", name: "Salzburg Cathedral", wiki: "Salzburg_Cathedral", lon: 13.0468, lat: 47.7979, rot: 0,
      facts: "Baroque cathedral consecrated in 1628 · dome about 71 m, towers about 81 m",
      parts: [
        { t: "box", x: 0, y: 0, w: 100, d: 32, b: 0, h: 32, c: SAND },
        { t: "pyr", x: 0, y: 0, w: 100, d: 32, b: 32, h: 10, c: "#7d6b5d", steps: 4 },
        { t: "box", x: 18, y: 0, w: 30, d: 68, b: 0, h: 32, c: SAND },
        { t: "cyl", x: 18, y: 0, r: 11, b: 32, h: 18, c: SAND, n: 16 },
        { t: "dome", x: 18, y: 0, r: 11.5, b: 50, h: 14, c: COPPER },
        { t: "cyl", x: 18, y: 0, r: 2.2, b: 64, h: 7, c: COPPER, n: 8 },
        ...[[-46, 12], [-46, -12]].flatMap(([x, y]) => [
          { t: "box", x, y, w: 12, d: 12, b: 0, h: 62, c: "#efe9db" },
          { t: "cone", x, y, r: 6.5, r2: 0.4, b: 62, h: 19, c: COPPER, steps: 7, n: 8 }
        ])
      ] },
    { id: "fortress", city: "salzburg", name: "Hohensalzburg Fortress", wiki: "Hohensalzburg_Fortress", lon: 13.0473, lat: 47.7950, rot: -12,
      facts: "One of the largest medieval castles in Europe · started in 1077",
      parts: [
        { t: "box", x: 0, y: 0, w: 250, d: 100, b: 0, h: 14, c: "#e4dcc8" },
        { t: "box", x: -10, y: 0, w: 90, d: 55, b: 14, h: 22, c: "#efe8d6" },
        { t: "pyr", x: -10, y: 0, w: 90, d: 55, b: 36, h: 12, c: "#a3513f", steps: 5 },
        { t: "box", x: 70, y: 10, w: 50, d: 30, b: 14, h: 14, c: "#ebe3cf" },
        { t: "pyr", x: 70, y: 10, w: 50, d: 30, b: 28, h: 8, c: "#a3513f", steps: 4 },
        ...[[-120, 40], [-120, -40], [120, 40], [120, -40], [20, -46]].map(([x, y]) => ({ t: "cyl", x, y, r: 8, b: 0, h: 30, c: "#e9e1cd", n: 14 })),
        { t: "box", x: -40, y: 18, w: 12, d: 12, b: 36, h: 18, c: "#efe8d6" },
        { t: "cone", x: -40, y: 18, r: 6, r2: 0.5, b: 54, h: 9, c: "#a3513f", steps: 5, n: 8 }
      ] },
    { id: "stephansdom", city: "vienna", name: "St. Stephen's Cathedral", wiki: "St._Stephen's_Cathedral,_Vienna", lon: 16.3731, lat: 48.2085, rot: 0,
      facts: "Gothic cathedral · south tower 136 m · famous patterned tile roof",
      parts: [
        { t: "box", x: 0, y: 0, w: 107, d: 34, b: 0, h: 38, c: "#cbbfa8" },
        { t: "pyr", x: 0, y: 0, w: 107, d: 34, b: 38, h: 26, c: "#4f7a64", steps: 8 },
        { t: "box", x: 12, y: -22, w: 17, d: 17, b: 0, h: 66, c: "#c3b69c" },
        { t: "cone", x: 12, y: -22, r: 9.5, r2: 0.4, b: 66, h: 70, c: "#b9ab90", steps: 16, n: 8 },
        { t: "box", x: 12, y: 22, w: 15, d: 15, b: 0, h: 50, c: "#c3b69c" },
        { t: "dome", x: 12, y: 22, r: 7, b: 50, h: 14, c: "#4f7a64" },
        { t: "box", x: -56, y: 0, w: 12, d: 30, b: 0, h: 50, c: "#c8bba2" }
      ] },
    { id: "burj", city: "dubai", name: "Burj Khalifa", wiki: "Burj_Khalifa", lon: 55.2744, lat: 25.1972, rot: 0,
      facts: "World's tallest building · 828 m · opened in 2010",
      parts: (function () {
        const tiers = [[0, 160, 36], [160, 300, 30], [300, 430, 24], [430, 540, 18], [540, 630, 13], [630, 700, 9], [700, 760, 6]];
        const out = [];
        tiers.forEach(([b, top, r], i) => {
          out.push({ t: "cyl", x: 0, y: 0, r: r * 0.55, b, h: top - b, c: "#c9dae7", n: 16 });
          [90, 210, 330].forEach((a, k) => {
            const len = r * (1 - k * 0.08 - i * 0.02);
            out.push({ t: "box", x: Math.cos(a * Math.PI / 180) * len / 2, y: Math.sin(a * Math.PI / 180) * len / 2, w: len, d: r * 0.6, b, h: (top - b) * (1 - k * 0.12), c: k ? "#b3c9da" : "#d4e2ec", rot: a });
          });
        });
        out.push({ t: "cone", x: 0, y: 0, r: 4, r2: 0.6, b: 760, h: 68, c: "#e6edf2", steps: 8, n: 8 });
        return out;
      })() },
    { id: "empire", city: "newyork", name: "Empire State Building", wiki: "Empire_State_Building", lon: -73.9857, lat: 40.7484, rot: 29,
      facts: "Art Deco skyscraper completed in 1931 · 381 m roof, 443 m with antenna",
      parts: [
        { t: "box", x: 0, y: 0, w: 128, d: 57, b: 0, h: 25, c: "#c9bea9" },
        { t: "box", x: 0, y: 0, w: 70, d: 46, b: 25, h: 60, c: "#cfc4b0" },
        { t: "box", x: 0, y: 0, w: 56, d: 40, b: 85, h: 235, c: "#d3c9b5" },
        { t: "box", x: 0, y: 0, w: 34, d: 26, b: 320, h: 30, c: "#d8cfbc" },
        { t: "cyl", x: 0, y: 0, r: 9, b: 350, h: 22, c: "#e3dac7", n: 8 },
        { t: "cyl", x: 0, y: 0, r: 5, b: 372, h: 9, c: "#e8dfa8", n: 8 },
        { t: "cone", x: 0, y: 0, r: 2.4, r2: 0.3, b: 381, h: 62, c: "#d0d0d0", steps: 6, n: 8 }
      ] }
  ];

  /* ---------- geometry ---------- */
  function toLL(lm, dx, dy) {
    const a = (lm.rot || 0) * Math.PI / 180, x = dx * Math.cos(a) - dy * Math.sin(a), y = dx * Math.sin(a) + dy * Math.cos(a);
    return [lm.lon + x / (111320 * Math.cos(lm.lat * Math.PI / 180)), lm.lat + y / 110540];
  }
  function ringBox(lm, cx, cy, w, d, rot) {
    const a = (rot || 0) * Math.PI / 180, pts = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2], [-w / 2, -d / 2]];
    return pts.map(([x, y]) => toLL(lm, cx + x * Math.cos(a) - y * Math.sin(a), cy + x * Math.sin(a) + y * Math.cos(a)));
  }
  function ringCircle(lm, cx, cy, r, n, off) {
    const out = [], o = (off || 0) * Math.PI / 180;
    for (let i = 0; i <= n; i++) { const a = o + (i % n) / n * 2 * Math.PI; out.push(toLL(lm, cx + r * Math.cos(a), cy + r * Math.sin(a))); }
    return out;
  }
  function feature(lm, ring, b, h, c) {
    return { type: "Feature", properties: { lm: lm.id, base: b, height: b + h, color: c }, geometry: { type: "Polygon", coordinates: [ring] } };
  }
  function build(lm) {
    const fs = [];
    lm.parts.forEach((p) => {
      const n = p.n || 24;
      if (p.t === "box") fs.push(feature(lm, ringBox(lm, p.x, p.y, p.w, p.d, p.rot), p.b, p.h, p.c));
      else if (p.t === "cyl") fs.push(feature(lm, ringCircle(lm, p.x, p.y, p.r, n, p.rotOff), p.b, p.h, p.c));
      else if (p.t === "cone" || p.t === "pyr" || p.t === "dome") {
        const steps = p.steps || 8;
        for (let i = 0; i < steps; i++) {
          const k = i / steps, hb = p.b + p.h * k, hh = p.h / steps;
          let s;
          if (p.t === "dome") s = Math.sqrt(Math.max(0, 1 - k * k));           // hemisphere profile
          else s = 1 - k * (1 - (p.r2 != null && p.r ? p.r2 / p.r : 0.04));   // straight taper
          if (p.t === "pyr") fs.push(feature(lm, ringBox(lm, p.x, p.y, p.w * s, p.d * s, p.rot), hb, hh, p.c));
          else fs.push(feature(lm, ringCircle(lm, p.x, p.y, Math.max(0.3, p.r * s), p.t === "dome" ? 24 : n), hb, hh, p.c));
        }
      }
    });
    return fs;
  }
  // area around each landmark where OpenStreetMap buildings are hidden (so models don't overlap)
  function radius(lm) {
    let R = 0;
    lm.parts.forEach((p) => { R = Math.max(R, Math.hypot(p.x, p.y) + Math.max(p.r || 0, (p.w || 0) / 2, (p.d || 0) / 2)); });
    return R;
  }
  function footprint(lm) { return ringCircle(lm, 0, 0, radius(lm) + 6, 24); }
  return {
    list: L,
    geojson: () => ({ type: "FeatureCollection", features: L.flatMap(build) }),
    // map filter: keep only OSM buildings that do not come inside a landmark's footprint
    hideFilter: () => ["all", ...L.map((lm) => [">", ["distance", { type: "Point", coordinates: [lm.lon, lm.lat] }], radius(lm) * 0.85])],
    mask: () => ({ type: "MultiPolygon", coordinates: L.map((lm) => [footprint(lm)]) }),
    labels: () => ({ type: "FeatureCollection", features: L.map((lm) => ({ type: "Feature", properties: { id: lm.id, name: lm.name }, geometry: { type: "Point", coordinates: [lm.lon, lm.lat] } })) })
  };
})();
