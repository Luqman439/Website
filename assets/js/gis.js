/* =========================================================
   GISpatial Stratic – interactive GIS features
   Needs d3 + topojson (globe, projection lab) and Leaflet (maps),
   loaded from a CDN in the page <head>. Every feature checks that its
   library loaded, so the rest of the site still works if one is blocked.
   ========================================================= */

/* Project locations shown on the globe and maps. Add your own here. */
const GIS_PLACES = [
  { id: "salzburg", name: "Salzburg, Austria", sub: "Home base · Z_GIS, University of Salzburg", lon: 13.045, lat: 47.81,
    text: "Applied Geoinformatics studies at the Department of Geoinformatics (Z_GIS) – and the base for online work with clients worldwide.", link: "index.html#about" },
  { id: "maxglan", name: "FTTH Network – Maxglan", sub: "47.80°N 13.01°E · Telecom planning", lon: 13.012, lat: 47.796,
    text: "FTTH fibre-to-the-home concept plan: splitter placement, feeder and drop cable routing along the street network.", link: "portfolio.html" },
  { id: "potohar", name: "Rainwater Harvesting – Potohar", sub: "33.2°N 72.9°E · AHP suitability", lon: 72.9, lat: 33.2,
    text: "Multi-criteria (AHP) site suitability analysis combining runoff, slope, soil texture and land cover to find the best rainwater harvesting zones.", link: "portfolio.html" },
  { id: "sdg2", name: "Zero Hunger – SDG 2", sub: "Global map · Sub-Saharan Africa focus", lon: 20, lat: 2,
    text: "Thematic world map of undernourishment (SDG indicator 2.1.1) with charts showing progress over time.", link: "portfolio.html" }
];

(function () {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const RM = !!window.GIS_REDUCED_MOTION;
  const hasD3 = typeof window.d3 !== "undefined";
  const hasTopo = typeof window.topojson !== "undefined";
  const hasL = typeof window.L !== "undefined";
  const fmtLat = (v) => Math.abs(v).toFixed(3) + "° " + (v >= 0 ? "N" : "S");
  const fmtLon = (v) => Math.abs(v).toFixed(3) + "° " + (v >= 0 ? "E" : "W");

  /* ---------- world data (loaded once) ---------- */
  let worldPromise = null;
  function loadWorld() {
    if (!hasD3 || !hasTopo) return Promise.resolve(null);
    if (!worldPromise) {
      worldPromise = fetch("assets/vendor/data/countries-110m.json")
        .then((r) => r.json())
        .then((w) => ({ land: topojson.feature(w, w.objects.land), borders: topojson.mesh(w, w.objects.countries, (a, b) => a !== b) }))
        .catch(() => null);
    }
    return worldPromise;
  }

  /* ---------- real Earth imagery: NASA Blue Marble (public domain) ---------- */
  let texPromise = null;
  function loadTexture() {
    if (!texPromise) {
      texPromise = new Promise((res) => {
        const img = new Image();
        img.onload = () => {
          const c = document.createElement("canvas"); c.width = img.naturalWidth; c.height = img.naturalHeight;
          const x = c.getContext("2d"); x.drawImage(img, 0, 0);
          try { res({ w: c.width, h: c.height, px: new Uint32Array(x.getImageData(0, 0, c.width, c.height).data.buffer) }); } catch (e) { res(null); }
        };
        img.onerror = () => res(null);
        img.src = "assets/img/earth/blue-marble-2048.jpg";
      });
    }
    return texPromise;
  }
  window.GIS_TEXTURE = loadTexture;

  /* =========================================================
     3D GLOBE (canvas + d3 orthographic projection)
     ========================================================= */
  class Globe {
    constructor(canvas, opt = {}) {
      this.cv = canvas; this.ctx = canvas.getContext("2d");
      this.opt = Object.assign({ zoomable: false, autoRotate: true, satellite: true, dots: false, arcs: [], onMove: null, onPick: null }, opt);
      this.rot = [-25, -25, 0];
      this.zoom = 1; this.vel = 0; this.dragging = false;
      this.world = null; this.visible = true; this.t = 0;
      this.proj = d3.geoOrthographic().clipAngle(90).precision(0.4);
      this.path = d3.geoPath(this.proj, this.ctx);
      this.grat = d3.geoGraticule10();
      this.trail = [];
      this.selected = null;
      this.resize();
      new ResizeObserver(() => this.resize()).observe(canvas);
      new IntersectionObserver((e) => (this.visible = e[0].isIntersecting)).observe(canvas);
      this.bind();
      loadWorld().then((w) => { this.world = w; if (w && this.opt.dots) this.dots = this.buildDots(w.land); });
      if (this.opt.texture) loadTexture().then((t) => (this.tex = t));
      this.texCv = document.createElement("canvas"); this.texKey = "";
      this.last = performance.now();
      requestAnimationFrame((t) => this.frame(t));
    }
    resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = this.cv.clientWidth || 400, h = this.cv.clientHeight || w;
      this.w = w; this.h = h; this.size = Math.min(w, h);
      this.cv.width = w * dpr; this.cv.height = h * dpr;
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    radius() { return this.size * 0.42 * this.zoom; }
    // Build a lookup (screen pixel → texture pixel) for the current tilt & zoom.
    // Spinning east-west then only shifts the texture column, so every frame is cheap.
    buildLookup(R) {
      const T = this.tex, cap = 760, k = Math.min(1, cap / Math.max(this.w, this.h));
      const iw = Math.max(2, Math.round(this.w * k)), ih = Math.max(2, Math.round(this.h * k)), r = R * k;
      const key = [iw, ih, Math.round(r * 10), this.rot[1].toFixed(2)].join("|");
      if (key === this.texKey) return;
      this.texKey = key; this.texCv.width = iw; this.texCv.height = ih;
      this.texImg = this.texCv.getContext("2d").createImageData(iw, ih);
      this.out = new Uint32Array(this.texImg.data.buffer);
      const N = iw * ih, bu = new Int32Array(N), row = new Int32Array(N).fill(-1);
      const p0 = -this.rot[1] * Math.PI / 180, sp = Math.sin(p0), cp = Math.cos(p0), cx = iw / 2, cy = ih / 2;
      for (let j = 0; j < ih; j++) {
        const y = (cy - j - 0.5) / r; if (Math.abs(y) > 1) continue;
        for (let i = 0; i < iw; i++) {
          const x = (i + 0.5 - cx) / r, q = x * x + y * y; if (q > 1) continue;
          const z = Math.sqrt(1 - q);
          const lat = Math.asin(Math.max(-1, Math.min(1, y * cp + z * sp)));
          const dl = Math.atan2(x, z * cp - y * sp);
          const n = j * iw + i;
          bu[n] = Math.floor(((dl / (2 * Math.PI)) + 1) * T.w) % T.w;
          row[n] = Math.min(T.h - 1, Math.floor((0.5 - lat / Math.PI) * T.h)) * T.w;
        }
      }
      this.bu = bu; this.row = row; this.texK = k;
    }
    drawTexture(c, R) {
      const T = this.tex; this.buildLookup(R);
      const off = Math.floor(((((-this.rot[0] + 180) % 360) + 360) % 360) / 360 * T.w);
      const bu = this.bu, row = this.row, out = this.out, px = T.px, W = T.w;
      for (let n = 0, N = out.length; n < N; n++) {
        const r = row[n];
        if (r < 0) { out[n] = 0; continue; }
        let u = bu[n] + off; if (u >= W) u -= W;
        out[n] = px[r + u];
      }
      this.texCv.getContext("2d").putImageData(this.texImg, 0, 0);
      c.imageSmoothingQuality = "high";
      c.drawImage(this.texCv, 0, 0, this.w, this.h);
    }
    bind() {
      const cv = this.cv;
      let start = null;
      cv.addEventListener("pointerdown", (e) => {
        if (e.pointerType === "touch" && !this.opt.zoomable) return; // let phones scroll the page
        this.dragging = true; this.moved = 0; start = { x: e.clientX, y: e.clientY, r: this.rot.slice() };
        cv.setPointerCapture(e.pointerId); this.flight = null;
      });
      cv.addEventListener("pointermove", (e) => {
        const r = cv.getBoundingClientRect();
        const p = this.proj.invert([e.clientX - r.left, e.clientY - r.top]);
        const inside = Math.hypot(e.clientX - r.left - this.w / 2, e.clientY - r.top - this.h / 2) < this.radius();
        if (this.opt.onMove) this.opt.onMove(inside && p ? p : null);
        if (!this.dragging) return;
        const k = 75 / this.radius();
        const dx = e.clientX - start.x, dy = e.clientY - start.y;
        this.moved = Math.max(this.moved, Math.abs(dx) + Math.abs(dy));
        this.vel = (e.movementX || 0) * k;
        this.rot = [start.r[0] + dx * k, Math.max(-85, Math.min(85, start.r[1] - dy * k)), 0];
      });
      const up = (e) => {
        if (!this.dragging) return;
        this.dragging = false;
        if (this.moved < 5 && this.opt.onPick) {
          const r = cv.getBoundingClientRect();
          const hit = this.hitMarker(e.clientX - r.left, e.clientY - r.top);
          if (hit) this.opt.onPick(hit);
        }
      };
      cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up);
      cv.addEventListener("pointerleave", () => this.opt.onMove && this.opt.onMove(null));
      if (this.opt.zoomable) {
        cv.addEventListener("wheel", (e) => { e.preventDefault(); this.zoom = Math.max(0.7, Math.min(2.6, this.zoom * (e.deltaY < 0 ? 1.1 : 0.9))); }, { passive: false });
      }
    }
    hitMarker(x, y) {
      for (const m of GIS_PLACES) {
        if (!this.isFront(m.lon, m.lat)) continue;
        const p = this.proj([m.lon, m.lat]);
        if (p && Math.hypot(p[0] - x, p[1] - y) < 16) return m;
      }
      return null;
    }
    isFront(lon, lat) { return d3.geoDistance([lon, lat], [-this.rot[0], -this.rot[1]]) < Math.PI / 2 - 0.02; }
    flyTo(lon, lat, zoom) {
      const from = this.rot.slice(), to = [-lon, Math.max(-60, Math.min(60, -lat)), 0];
      while (to[0] - from[0] > 180) to[0] -= 360;
      while (to[0] - from[0] < -180) to[0] += 360;
      this.flight = { from, to, z0: this.zoom, z1: zoom || this.zoom, t0: performance.now(), dur: RM ? 1 : 1600 };
      this.vel = 0;
    }
    buildDots(land) {
      // sample the land mask on an equal-spacing grid → dotted world
      const W = 720, H = 360, oc = document.createElement("canvas"); oc.width = W; oc.height = H;
      const x = oc.getContext("2d"), pr = d3.geoEquirectangular().scale(W / (2 * Math.PI)).translate([W / 2, H / 2]);
      x.beginPath(); d3.geoPath(pr, x)(land); x.fill();
      const data = x.getImageData(0, 0, W, H).data, out = [], step = 1.35;
      for (let lat = -78; lat <= 83; lat += step) {
        const n = Math.max(1, Math.round(360 * Math.cos(lat * Math.PI / 180) / step));
        for (let i = 0; i < n; i++) {
          const lon = -180 + i * 360 / n, px = Math.floor((lon + 180) / 360 * (W - 1)), py = Math.floor((90 - lat) / 180 * (H - 1));
          if (data[(py * W + px) * 4 + 3] > 120) { const f = lat * Math.PI / 180; out.push([lon * Math.PI / 180, Math.cos(f), Math.sin(f)]); }
        }
      }
      return out;
    }
    drawDots(c, R, cx, cy) {
      const l0 = this.rot[0] * Math.PI / 180, p0 = -this.rot[1] * Math.PI / 180, sp = Math.sin(p0), cp = Math.cos(p0);
      const paths = [new Path2D(), new Path2D(), new Path2D(), new Path2D()], sz = Math.max(1.3, R * 0.0105);
      for (const d of this.dots) {
        const lam = d[0] + l0, cl = Math.cos(lam), z = sp * d[2] + cp * d[1] * cl;
        if (z <= 0.02) continue;
        const X = cx + R * d[1] * Math.sin(lam), Y = cy - R * (cp * d[2] - sp * d[1] * cl), s = sz * (0.55 + 0.45 * z);
        paths[Math.min(3, (z * 4) | 0)].rect(X - s / 2, Y - s / 2, s, s);
      }
      ["rgba(45,212,191,.28)", "rgba(45,212,191,.5)", "rgba(80,225,205,.75)", "rgba(150,240,225,.95)"].forEach((col, i) => { c.fillStyle = col; c.fill(paths[i]); });
    }
    satPos(t) {
      // sun-synchronous style orbit (inclination 98°) – like Sentinel-2
      const inc = 98 * Math.PI / 180, u = t * 0.55, raan = -t * 0.035;
      const lat = Math.asin(Math.sin(inc) * Math.sin(u));
      const lon = Math.atan2(Math.cos(inc) * Math.sin(u), Math.cos(u)) + raan;
      return [((lon * 180 / Math.PI + 540) % 360) - 180, lat * 180 / Math.PI];
    }
    frame(now) {
      requestAnimationFrame((t) => this.frame(t));
      const dt = Math.min(0.05, (now - this.last) / 1000); this.last = now;
      if (!this.visible || document.hidden) return;
      this.t += dt;
      if (this.flight) {
        const f = this.flight, k = Math.min(1, (now - f.t0) / f.dur), e = k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
        this.rot = [f.from[0] + (f.to[0] - f.from[0]) * e, f.from[1] + (f.to[1] - f.from[1]) * e, 0];
        this.zoom = f.z0 + (f.z1 - f.z0) * e;
        if (k >= 1) this.flight = null;
      } else if (!this.dragging) {
        if (Math.abs(this.vel) > 0.01) { this.rot[0] += this.vel; this.vel *= 0.94; }
        else if (this.opt.autoRotate && !RM && !this.selected) this.rot[0] += dt * 6;
      }
      this.draw();
    }
    draw() {
      const c = this.ctx, R = this.radius(), cx = this.w / 2, cy = this.h / 2;
      this.proj.scale(R).translate([cx, cy]).rotate(this.rot);
      c.clearRect(0, 0, this.w, this.h);

      // atmosphere glow
      const atm = c.createRadialGradient(cx, cy, R * 0.94, cx, cy, R * 1.2);
      atm.addColorStop(0, this.tex ? "rgba(76,179,234,.55)" : "rgba(45,212,191,.35)"); atm.addColorStop(1, "rgba(76,179,234,0)");
      c.fillStyle = atm; c.beginPath(); c.arc(cx, cy, R * 1.22, 0, 2 * Math.PI); c.fill();

      // ocean
      const oc = c.createRadialGradient(cx - R * .35, cy - R * .4, R * .1, cx, cy, R);
      oc.addColorStop(0, "#1b5566"); oc.addColorStop(.6, "#0f3240"); oc.addColorStop(1, "#081c25");
      c.fillStyle = oc; c.beginPath(); this.path({ type: "Sphere" }); c.fill();
      if (this.dots) { c.strokeStyle = "rgba(45,212,191,.35)"; c.lineWidth = 1; c.stroke(); }

      // real satellite imagery
      if (this.tex) {
        this.drawTexture(c, R);
        if (this.world) { c.beginPath(); this.path(this.world.borders); c.strokeStyle = "rgba(255,255,255,.32)"; c.lineWidth = .6; c.stroke(); }
      }
      // graticule
      c.beginPath(); this.path(this.grat); c.strokeStyle = this.tex ? "rgba(255,255,255,.10)" : "rgba(160,220,215,.12)"; c.lineWidth = .7; c.stroke();

      // land + borders (or dotted land for the hero globe)
      if (this.tex) { /* imagery already drawn */ }
      else if (this.dots) this.drawDots(c, R, cx, cy);
      else if (this.world && !this.opt.dots) {
        const lg = c.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
        lg.addColorStop(0, "#3fe0c6"); lg.addColorStop(1, "#16806f");
        c.beginPath(); this.path(this.world.land); c.fillStyle = lg; c.globalAlpha = .9; c.fill(); c.globalAlpha = 1;
        c.strokeStyle = "rgba(220,255,250,.55)"; c.lineWidth = .6; c.stroke();
        c.beginPath(); this.path(this.world.borders); c.strokeStyle = "rgba(8,28,37,.45)"; c.lineWidth = .5; c.stroke();
      }

      // terminator-style shading on the rim (3D feel)
      const sh = c.createRadialGradient(cx - R * .3, cy - R * .35, R * .2, cx, cy, R * 1.02);
      sh.addColorStop(0, "rgba(255,255,255,.16)"); sh.addColorStop(.62, "rgba(0,0,0,0)"); sh.addColorStop(1, this.tex ? "rgba(0,8,30,.62)" : "rgba(0,10,15,.55)");
      c.fillStyle = sh; c.beginPath(); c.arc(cx, cy, R, 0, 2 * Math.PI); c.fill();

      // arcs with travelling light
      this.opt.arcs.forEach((a, i) => {
        const A = GIS_PLACES.find((p) => p.id === a[0]), B = GIS_PLACES.find((p) => p.id === a[1]);
        if (!A || !B) return;
        const line = { type: "LineString", coordinates: [[A.lon, A.lat], [B.lon, B.lat]] };
        c.beginPath(); this.path(line); c.strokeStyle = "rgba(245,179,66,.55)"; c.lineWidth = 1.6; c.setLineDash([4, 5]); c.lineDashOffset = -this.t * 18; c.stroke(); c.setLineDash([]);
        const interp = d3.geoInterpolate([A.lon, A.lat], [B.lon, B.lat]);
        const k = (this.t * 0.25 + i * .3) % 1, pt = interp(k);
        if (this.isFront(pt[0], pt[1])) { const p = this.proj(pt); c.fillStyle = "#ffe2a8"; c.shadowColor = "#f5b342"; c.shadowBlur = 12; c.beginPath(); c.arc(p[0], p[1], 3, 0, 7); c.fill(); c.shadowBlur = 0; }
      });

      // markers
      GIS_PLACES.forEach((m, i) => {
        if (!this.isFront(m.lon, m.lat)) return;
        const p = this.proj([m.lon, m.lat]);
        const ph = ((this.t * 0.8 + i * 0.37) % 1);
        c.beginPath(); c.arc(p[0], p[1], 4 + ph * 16, 0, 7); c.strokeStyle = `rgba(245,179,66,${1 - ph})`; c.lineWidth = 1.5; c.stroke();
        const sel = this.selected === m.id;
        c.beginPath(); c.arc(p[0], p[1], sel ? 6.5 : 4.5, 0, 7); c.fillStyle = sel ? "#fff" : "#f5b342"; c.fill();
        c.lineWidth = 2; c.strokeStyle = "#0b1820"; c.stroke();
        if (sel || this.opt.labels) {
          c.font = "600 12px Inter,sans-serif"; const w = c.measureText(m.name).width + 14;
          c.fillStyle = "rgba(11,24,32,.85)"; c.fillRect(p[0] + 10, p[1] - 22, w, 20);
          c.fillStyle = "#fff"; c.fillText(m.name, p[0] + 17, p[1] - 8);
        }
      });

      // satellite + ground track + scan beam
      if (this.opt.satellite) {
        const now = this.t;
        this.trail = [];
        for (let k = 60; k >= 0; k--) this.trail.push(this.satPos(now - k * 0.06));
        c.beginPath(); this.path({ type: "LineString", coordinates: this.trail });
        c.strokeStyle = "rgba(255,255,255,.35)"; c.lineWidth = 1.2; c.setLineDash([2, 4]); c.stroke(); c.setLineDash([]);
        const g = this.trail[this.trail.length - 1];
        const gp = this.proj(g), front = this.isFront(g[0], g[1]);
        // position in space (orthographic: push outward from centre)
        const lam = (g[0] + this.rot[0]) * Math.PI / 180, phi = g[1] * Math.PI / 180, phi0 = -this.rot[1] * Math.PI / 180;
        const x = Math.cos(phi) * Math.sin(lam), y = Math.cos(phi0) * Math.sin(phi) - Math.sin(phi0) * Math.cos(phi) * Math.cos(lam);
        const H = 1.16, sx = cx + x * R * H, sy = cy - y * R * H;
        const behind = !front && Math.hypot(sx - cx, sy - cy) < R;
        if (!behind) {
          if (front) {
            const beam = c.createLinearGradient(sx, sy, gp[0], gp[1]);
            beam.addColorStop(0, "rgba(255,255,255,.6)"); beam.addColorStop(1, "rgba(45,212,191,0)");
            c.beginPath(); c.moveTo(sx, sy); c.lineTo(gp[0] - 9, gp[1] - 2); c.lineTo(gp[0] + 9, gp[1] + 2); c.closePath(); c.fillStyle = beam; c.globalAlpha = .55; c.fill(); c.globalAlpha = 1;
          }
          c.save(); c.translate(sx, sy); c.rotate(Math.atan2(gp[1] - sy, gp[0] - sx) + Math.PI / 2);
          c.fillStyle = "#cfe3ff"; c.fillRect(-11, -2, 7, 4); c.fillRect(4, -2, 7, 4);        // solar panels
          c.fillStyle = "#fff"; c.fillRect(-3, -3.5, 6, 7);
          c.restore();
        }
      }
    }
  }
  window.GISGlobe = Globe;

  /* ---------- home hero globe ---------- */
  const heroCanvas = $("#hero-globe");
  let heroGlobe = null;
  if (heroCanvas && hasD3) {
    const hud = $("#globe-hud");
    heroGlobe = new Globe(heroCanvas, {
      arcs: [["salzburg", "potohar"]], texture: true,
      onMove: (p) => { if (hud) hud.innerHTML = p ? `LAT <b>${fmtLat(p[1])}</b><br>LON <b>${fmtLon(p[0])}</b>` : "DRAG TO ROTATE<br>CLICK A ◉ PROJECT"; },
      onPick: (m) => openGlobe(m.id)
    });
    const sat = $("#sat-hud");
    if (sat) setInterval(() => { if (!heroGlobe.visible) return; const g = heroGlobe.satPos(heroGlobe.t); sat.innerHTML = `SENTINEL-2 TRACK<br><b>${fmtLat(g[1])}</b> · <b>${fmtLon(g[0])}</b>`; }, 250);
  } else if (heroCanvas) {
    heroCanvas.closest(".globe-wrap").style.display = "none";
  }

  /* =========================================================
     Full-screen "Explore the globe"
     ========================================================= */
  let modal = null, bigGlobe = null;
  function buildModal() {
    modal = document.createElement("div");
    modal.className = "globe-modal";
    modal.setAttribute("role", "dialog"); modal.setAttribute("aria-modal", "true"); modal.setAttribute("aria-label", "Interactive globe of projects");
    modal.innerHTML = `
      <canvas class="stars" aria-hidden="true"></canvas>
      <button class="gm-close" aria-label="Close globe">×</button>
      <div class="gm-stage">
        <div class="globe-wrap"><canvas aria-label="3D globe – drag to rotate, scroll to zoom"></canvas>
          <div class="hud tl" id="gm-hud">DRAG · SCROLL TO ZOOM</div></div>
        <div class="gm-tools"><button data-t="rotate" class="on">Auto-rotate</button><button data-t="sat" class="on">Satellite orbit</button><button data-t="labels">Labels</button><button data-t="home">Reset view</button></div>
      </div>
      <aside class="gm-side">
        <span class="eyebrow">Project explorer</span>
        <h3>GIS work around the world</h3>
        <p>Pick a project to fly there. Drag the globe to rotate it and scroll to zoom.</p>
        <ul class="gm-list">${GIS_PLACES.map((p) => `<li><button data-id="${p.id}"><span class="dot"></span><span>${p.name}<small>${p.sub}</small></span></button></li>`).join("")}</ul>
        <div class="gm-detail"></div>
      </aside>`;
    document.body.appendChild(modal);
    const hud = $("#gm-hud", modal);
    bigGlobe = new Globe($(".gm-stage canvas", modal), {
      zoomable: true, texture: true, arcs: [["salzburg", "potohar"], ["salzburg", "sdg2"]],
      onMove: (p) => { hud.innerHTML = p ? `LAT <b>${fmtLat(p[1])}</b> · LON <b>${fmtLon(p[0])}</b>` : "DRAG · SCROLL TO ZOOM"; },
      onPick: (m) => select(m.id)
    });
    $$(".gm-list button", modal).forEach((b) => b.addEventListener("click", () => select(b.dataset.id)));
    $(".gm-close", modal).addEventListener("click", closeGlobe);
    modal.addEventListener("keydown", (e) => { if (e.key === "Escape") closeGlobe(); });
    $$(".gm-tools button", modal).forEach((b) => b.addEventListener("click", () => {
      const t = b.dataset.t;
      if (t === "home") { bigGlobe.selected = null; bigGlobe.flyTo(25, 25, 1); $(".gm-detail", modal).innerHTML = ""; $$(".gm-list button", modal).forEach((x) => x.classList.remove("on")); return; }
      b.classList.toggle("on");
      if (t === "rotate") bigGlobe.opt.autoRotate = b.classList.contains("on");
      if (t === "sat") bigGlobe.opt.satellite = b.classList.contains("on");
      if (t === "labels") bigGlobe.opt.labels = b.classList.contains("on");
    }));
    // star field
    const st = $(".stars", modal), sc = st.getContext("2d");
    const drawStars = () => {
      st.width = innerWidth; st.height = innerHeight; sc.clearRect(0, 0, st.width, st.height);
      for (let i = 0; i < 260; i++) { sc.fillStyle = `rgba(255,255,255,${Math.random() * .7})`; sc.fillRect(Math.random() * st.width, Math.random() * st.height, Math.random() * 1.6, Math.random() * 1.6); }
    };
    drawStars(); addEventListener("resize", drawStars);
  }
  function select(id) {
    const m = GIS_PLACES.find((p) => p.id === id); if (!m) return;
    bigGlobe.selected = id;
    bigGlobe.flyTo(m.lon, m.lat, id === "sdg2" ? 1 : 1.9);
    $$(".gm-list button", modal).forEach((b) => b.classList.toggle("on", b.dataset.id === id));
    $(".gm-detail", modal).innerHTML = `<div class="gm-card"><h4>${m.name}</h4><p style="font-family:var(--mono);font-size:.75rem;color:#2dd4bf">${fmtLat(m.lat)} · ${fmtLon(m.lon)}</p><p>${m.text}</p><a class="btn btn-globe" style="padding:.55rem 1rem;font-size:.85rem" href="${m.link}">See the project →</a></div>`;
  }
  let lastFocus = null;
  function openGlobe(id) {
    if (!hasD3) return;
    if (!modal) buildModal();
    lastFocus = document.activeElement;
    modal.classList.add("open"); document.body.style.overflow = "hidden";
    bigGlobe.resize();
    $(".gm-close", modal).focus();
    if (id) setTimeout(() => select(id), 350);
  }
  function closeGlobe() { modal.classList.remove("open"); document.body.style.overflow = ""; if (lastFocus) lastFocus.focus(); }
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && modal && modal.classList.contains("open")) closeGlobe(); });
  $$("[data-open-globe]").forEach((b) => {
    if (!hasD3) { b.style.display = "none"; return; }
    b.addEventListener("click", (e) => { e.preventDefault(); openGlobe(b.dataset.openGlobe); });
  });

  /* =========================================================
     Leaflet maps
     ========================================================= */
  function basemaps() {
    return {
      dark: L.tileLayer("https://tiles.maps.eox.at/wmts/1.0.0/terrain-light_3857/default/g/{z}/{y}/{x}.jpg", { maxNativeZoom: 16, maxZoom: 19, attribution: "Terrain Light { Data © OpenStreetMap contributors and others, Rendering © EOX }" }),
      streets: L.tileLayer("https://tiles.maps.eox.at/wmts/1.0.0/osm_3857/default/g/{z}/{y}/{x}.jpg", { maxNativeZoom: 16, maxZoom: 19, attribution: "OpenStreetMap { Data © OpenStreetMap contributors, Rendering © EOX }" }),
      satellite: L.tileLayer("https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg", { maxNativeZoom: 14, maxZoom: 18, attribution: "Sentinel-2 cloudless – s2maps.eu by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2016 &amp; 2017)" }),
      topo: L.tileLayer("https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png", { maxZoom: 17, attribution: "© OpenStreetMap, SRTM | © OpenTopoMap (CC-BY-SA)" })
    };
  }
  const pin = () => L.divIcon({ className: "pulse-pin", html: "<i></i>", iconSize: [14, 14] });

  // lat/lon → UTM (WGS84), for the coordinate readout
  function toUTM(lat, lon) {
    const a = 6378137, f = 1 / 298.257223563, k0 = 0.9996, e2 = f * (2 - f), ep2 = e2 / (1 - e2);
    const zone = Math.floor((lon + 180) / 6) + 1, lon0 = ((zone - 1) * 6 - 180 + 3) * Math.PI / 180;
    const phi = lat * Math.PI / 180, lam = lon * Math.PI / 180;
    const N = a / Math.sqrt(1 - e2 * Math.sin(phi) ** 2), T = Math.tan(phi) ** 2, C = ep2 * Math.cos(phi) ** 2, A = Math.cos(phi) * (lam - lon0);
    const M = a * ((1 - e2 / 4 - 3 * e2 ** 2 / 64 - 5 * e2 ** 3 / 256) * phi - (3 * e2 / 8 + 3 * e2 ** 2 / 32 + 45 * e2 ** 3 / 1024) * Math.sin(2 * phi) + (15 * e2 ** 2 / 256 + 45 * e2 ** 3 / 1024) * Math.sin(4 * phi) - (35 * e2 ** 3 / 3072) * Math.sin(6 * phi));
    const E = k0 * N * (A + (1 - T + C) * A ** 3 / 6 + (5 - 18 * T + T * T + 72 * C - 58 * ep2) * A ** 5 / 120) + 500000;
    let Nn = k0 * (M + N * Math.tan(phi) * (A * A / 2 + (5 - T + 9 * C + 4 * C * C) * A ** 4 / 24 + (61 - 58 * T + T * T + 600 * C - 330 * ep2) * A ** 6 / 720));
    if (lat < 0) Nn += 10000000;
    return { zone: zone + (lat >= 0 ? "N" : "S"), E: Math.round(E), N: Math.round(Nn) };
  }
  const fmtDist = (m) => (m >= 1000 ? (m / 1000).toFixed(2) + " km" : Math.round(m) + " m");

  function makeMap(el, opt) {
    const map = L.map(el, { zoomControl: true, scrollWheelZoom: false, worldCopyJump: true }).setView(opt.center, opt.zoom);
    const bm = basemaps();
    let current = bm[opt.base || "dark"].addTo(map);
    map.on("focus click", () => map.scrollWheelZoom.enable());
    map.on("mouseout", () => map.scrollWheelZoom.disable());
    return { map, bm, setBase(name) { map.removeLayer(current); current = bm[name].addTo(map); current.bringToBack(); } };
  }

  /* ---------- GIS playground (home) ---------- */
  const pg = $("#playground");
  if (pg && hasL) {
    const { map, setBase } = makeMap($(".lmap", pg), { center: [47.80, 13.03], zoom: 13, base: "satellite" });
    const readout = $(".map-readout", pg), toolInfo = $("#tool-info", pg);
    const drawn = L.layerGroup().addTo(map);
    let tool = "inspect", measurePts = [], measureLine = null, bufferR = 500;

    GIS_PLACES.forEach((p) => L.marker([p.lat, p.lon], { icon: pin() }).addTo(map).bindPopup(`<b>${p.name}</b><br>${p.text}`));

    const scaleDen = () => {
      const c = map.getCenter();
      const mpp = 40075016.686 * Math.cos(c.lat * Math.PI / 180) / Math.pow(2, map.getZoom() + 8);
      return Math.round(mpp / 0.00028 / 100) * 100;
    };
    const showPos = (ll) => {
      const u = toUTM(ll.lat, ll.lng);
      readout.innerHTML = `LAT <b>${fmtLat(ll.lat)}</b> &nbsp;LON <b>${fmtLon(ll.lng)}</b><br>UTM ${u.zone} &nbsp;E <b>${u.E.toLocaleString()}</b> N <b>${u.N.toLocaleString()}</b><br>ZOOM ${map.getZoom()} · SCALE ≈ 1:${scaleDen().toLocaleString()}` + (toolInfo.textContent ? `<br>${toolInfo.innerHTML}` : "");
    };
    map.on("mousemove", (e) => showPos(e.latlng));
    map.on("zoomend moveend", () => showPos(map.getCenter()));
    showPos(map.getCenter());

    const setTool = (t) => {
      tool = t; measurePts = []; measureLine = null;
      $$("[data-tool]", pg).forEach((b) => b.classList.toggle("on", b.dataset.tool === t));
      map.getContainer().style.cursor = t === "inspect" ? "" : "crosshair";
      toolInfo.innerHTML = t === "buffer" ? `BUFFER <b>${fmtDist(bufferR)}</b> – click the map` : t === "measure" ? "MEASURE – click points, double-click to finish" : "";
      showPos(map.getCenter());
    };
    $$("[data-tool]", pg).forEach((b) => b.addEventListener("click", () => {
      if (b.dataset.tool === "buffer" && tool === "buffer") { bufferR = bufferR === 250 ? 500 : bufferR === 500 ? 1000 : 250; }
      setTool(b.dataset.tool);
    }));
    $$("[data-base]", pg).forEach((b) => b.addEventListener("click", () => { setBase(b.dataset.base); $$("[data-base]", pg).forEach((x) => x.classList.toggle("on", x === b)); }));
    $$("[data-fly]", pg).forEach((b) => b.addEventListener("click", () => { const p = GIS_PLACES.find((x) => x.id === b.dataset.fly); map.flyTo([p.lat, p.lon], b.dataset.z ? +b.dataset.z : 13, { duration: 2 }); }));
    $("[data-clear]", pg).addEventListener("click", () => { drawn.clearLayers(); setTool(tool); });

    map.on("click", (e) => {
      const ll = e.latlng;
      if (tool === "inspect") {
        const u = toUTM(ll.lat, ll.lng);
        L.popup().setLatLng(ll).setContent(`<b>Point</b><br>${fmtLat(ll.lat)}, ${fmtLon(ll.lng)}<br>UTM ${u.zone}: ${u.E} E, ${u.N} N`).openOn(map);
      } else if (tool === "buffer") {
        L.circleMarker(ll, { radius: 4, color: "#fff", fillColor: "#f5b342", fillOpacity: 1, weight: 2 }).addTo(drawn);
        const circle = L.circle(ll, { radius: 0, color: "#2dd4bf", weight: 2, fillColor: "#2dd4bf", fillOpacity: .18 }).addTo(drawn);
        const t0 = performance.now();
        (function grow(t) { const k = Math.min(1, (t - t0) / 700); circle.setRadius(bufferR * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(grow); })(t0);
        const area = Math.PI * bufferR * bufferR / 1e6;
        circle.bindTooltip(`${fmtDist(bufferR)} buffer · ${area.toFixed(2)} km²`, { permanent: false, direction: "top" });
      } else if (tool === "measure") {
        measurePts.push(ll);
        L.circleMarker(ll, { radius: 4, color: "#fff", fillColor: "#f5b342", fillOpacity: 1, weight: 2 }).addTo(drawn);
        if (!measureLine) measureLine = L.polyline(measurePts, { color: "#f5b342", weight: 3, dashArray: "8 6" }).addTo(drawn);
        else measureLine.setLatLngs(measurePts);
        let d = 0; for (let i = 1; i < measurePts.length; i++) d += measurePts[i - 1].distanceTo(measurePts[i]);
        toolInfo.innerHTML = `DISTANCE <b>${fmtDist(d)}</b> · ${measurePts.length} points`;
        showPos(ll);
      }
    });
    map.on("dblclick", (e) => {
      if (tool !== "measure") return;
      e.originalEvent.preventDefault();
      if (measureLine && measurePts.length > 1) measureLine.bindTooltip(toolInfo.textContent.replace("DISTANCE ", ""), { permanent: true, className: "", direction: "center" }).openTooltip();
      measurePts = []; measureLine = null;
    });
    map.doubleClickZoom.disable();
  } else if (pg) pg.style.display = "none";

  /* ---------- project map (portfolio) & location map (contact) ---------- */
  $$("[data-project-map]").forEach((el) => {
    if (!hasL) { el.closest(".map-panel").style.display = "none"; return; }
    const mode = el.dataset.projectMap;
    const { map, setBase } = makeMap(el, mode === "contact" ? { center: [47.80, 13.04], zoom: 12, base: "dark" } : { center: [40, 40], zoom: 3, base: "dark" });
    const places = mode === "contact" ? GIS_PLACES.filter((p) => p.id === "salzburg") : GIS_PLACES;
    const markers = places.map((p) => L.marker([p.lat, p.lon], { icon: pin() }).addTo(map).bindPopup(`<b>${p.name}</b><br><small>${p.sub}</small><br>${p.text}`));
    if (mode === "contact") markers[0].openPopup();
    else map.fitBounds(L.latLngBounds(places.filter((p) => p.id !== "sdg2").map((p) => [p.lat, p.lon])).pad(0.6));
    const panel = el.closest(".map-panel");
    $$("[data-base]", panel).forEach((b) => b.addEventListener("click", () => { setBase(b.dataset.base); $$("[data-base]", panel).forEach((x) => x.classList.toggle("on", x === b)); }));
    $$("[data-fly]", panel).forEach((b) => b.addEventListener("click", () => {
      const p = GIS_PLACES.find((x) => x.id === b.dataset.fly);
      map.flyTo([p.lat, p.lon], +(b.dataset.z || 12), { duration: 2 });
      setTimeout(() => markers[places.indexOf(p)] && markers[places.indexOf(p)].openPopup(), 2100);
    }));
  });

  /* =========================================================
     Projection lab (Learn GIS)
     ========================================================= */
  const lab = $("#proj-lab");
  if (lab && hasD3) {
    const cv = $("canvas", lab), c = cv.getContext("2d"), info = $(".proj-info", lab);
    const P = {
      mercator: { make: () => d3.geoMercator(), name: "Mercator", text: "<strong>Conformal</strong> – keeps angles and local shapes, so it is used for navigation and web maps. But areas grow towards the poles: Greenland looks as big as Africa, which is really <strong>14× larger</strong>. Watch the yellow circles swell." },
      equalearth: { make: () => d3.geoEqualEarth(), name: "Equal Earth", text: "<strong>Equal-area</strong> – every country keeps its true size. Ideal for thematic world maps such as the SDG 2 map in the portfolio. The circles keep the same area but get squashed near the poles." },
      natural: { make: () => d3.geoNaturalEarth1(), name: "Natural Earth", text: "<strong>Compromise</strong> – neither equal-area nor conformal, but a balanced look that many atlases use for general world maps." },
      ortho: { make: () => d3.geoOrthographic(), name: "Orthographic", text: "<strong>Perspective</strong> – the Earth as seen from space. Only one hemisphere is visible and the edges are compressed. Drag to spin the globe." },
      azeq: { make: () => d3.geoAzimuthalEquidistant(), name: "Azimuthal Equidistant", text: "<strong>Equidistant from the centre</strong> – distances and directions from the centre point are true. Used for radio and flight-range maps (and the UN emblem)." },
      conic: { make: () => d3.geoConicConformal().parallels([35, 65]), name: "Lambert Conformal Conic", text: "<strong>Conformal conic</strong> – great for mid-latitude regions such as Europe (e.g. ETRS89-LCC, EPSG:3034). Distortion grows away from the two standard parallels." }
    };
    let key = "mercator", rot = [-10, 0], world = null, tex = null, W = 0, H = 0;
    const tissot = [];
    for (let lat = -60; lat <= 60; lat += 30) for (let lon = -180; lon < 180; lon += 30) tissot.push(d3.geoCircle().center([lon, lat]).radius(4.5)());
    const grat = d3.geoGraticule10();
    const ras = document.createElement("canvas"), rctx = ras.getContext("2d");
    let L = null; // lookup for the current projection: screen pixel -> Blue Marble pixel
    function fit(proj) {
      if (key === "mercator") proj.scale(W / (2 * Math.PI) * 0.98).translate([W / 2, H / 2 + H * 0.02]);
      else if (key === "conic") proj.center([0, 50]).scale(W / 5.2).translate([W / 2, H * 0.62]);
      else proj.fitExtent([[10, 10], [W - 10, H - 10]], { type: "Sphere" });
      return proj;
    }
    function startLookup() {
      if (!tex || !W) return;
      const k = Math.min(1.5, (devicePixelRatio || 1)), iw = Math.round(Math.min(1100, W * k)), ih = Math.round(iw * H / W);
      ras.width = iw; ras.height = ih;
      const img = rctx.createImageData(iw, ih);
      L = { key, iw, ih, y: 0, proj: fit(P[key].make().rotate([0, 0]).precision(0.3)), bu: new Int32Array(iw * ih), row: new Int32Array(iw * ih).fill(-1), img, out: new Uint32Array(img.data.buffer) };
    }
    // reproject the imagery a few rows at a time so the page never freezes
    function stepLookup(budget) {
      if (!L || L.y >= L.ih) return false;
      const t0 = performance.now(), sx = W / L.iw, sy = H / L.ih;
      while (L.y < L.ih && performance.now() - t0 < budget) {
        const j = L.y++;
        for (let i = 0; i < L.iw; i++) {
          const g = L.proj.invert([(i + 0.5) * sx, (j + 0.5) * sy]);
          if (!g || !isFinite(g[0]) || !isFinite(g[1]) || Math.abs(g[1]) > 90 || Math.abs(g[0]) > 180.001) continue;
          const n = j * L.iw + i;
          L.bu[n] = Math.min(tex.w - 1, Math.floor((g[0] + 180) / 360 * tex.w));
          L.row[n] = Math.min(tex.h - 1, Math.floor((90 - g[1]) / 180 * tex.h)) * tex.w;
        }
      }
      return true;
    }
    const resize = () => { const dpr = Math.min(devicePixelRatio || 1, 2); W = cv.clientWidth; H = cv.clientHeight; cv.width = W * dpr; cv.height = H * dpr; c.setTransform(dpr, 0, 0, dpr, 0, 0); startLookup(); draw(); };
    function draw() {
      if (!W) return;
      const proj = fit(P[key].make().rotate([rot[0], 0]).precision(0.3));
      const path = d3.geoPath(proj, c);
      c.clearRect(0, 0, W, H);
      c.save(); c.beginPath(); c.rect(0, 0, W, H); c.clip();
      c.beginPath(); path({ type: "Sphere" }); c.fillStyle = "#0d2a55"; c.fill();
      if (L && L.key === key) {
        // rotate east-west by shifting the texture column (lon = lon0 - rotation)
        const off = Math.floor((((-rot[0] % 360) + 360) % 360) / 360 * tex.w), Wt = tex.w, px = tex.px, out = L.out, bu = L.bu, row = L.row;
        for (let n = 0, N = out.length; n < N; n++) { const r = row[n]; if (r < 0) { out[n] = 0; continue; } let u = bu[n] + off; if (u >= Wt) u -= Wt; out[n] = px[r + u]; }
        rctx.putImageData(L.img, 0, 0);
        c.save(); c.beginPath(); path({ type: "Sphere" }); c.clip(); c.imageSmoothingQuality = "high"; c.drawImage(ras, 0, 0, W, H); c.restore();
      } else if (world) { c.beginPath(); path(world.land); c.fillStyle = "#6f9a52"; c.fill(); }
      c.beginPath(); path(grat); c.strokeStyle = "rgba(255,255,255,.22)"; c.lineWidth = .6; c.stroke();
      if (world) { c.beginPath(); path(world.borders); c.strokeStyle = "rgba(255,255,255,.45)"; c.lineWidth = .5; c.stroke(); }
      c.beginPath(); tissot.forEach((t) => path(t)); c.fillStyle = "rgba(244,164,35,.42)"; c.fill(); c.strokeStyle = "#f4a423"; c.lineWidth = 1.2; c.stroke();
      c.beginPath(); path({ type: "Sphere" }); c.strokeStyle = "rgba(29,58,107,.55)"; c.lineWidth = 1.2; c.stroke();
      c.restore();
    }
    function setProj(k) {
      key = k; info.innerHTML = `<p><strong style="font-size:1.1rem">${P[k].name}</strong></p><p>${P[k].text}</p>`;
      $$("[data-proj]", lab).forEach((b) => b.classList.toggle("on", b.dataset.proj === k));
      cv.animate([{ opacity: .3 }, { opacity: 1 }], { duration: 450, easing: "ease-out" });
      startLookup(); stepLookup(40); draw();
    }
    $$("[data-proj]", lab).forEach((b) => b.addEventListener("click", () => setProj(b.dataset.proj)));
    let drag = null;
    cv.addEventListener("pointerdown", (e) => { if (e.pointerType === "touch") return; drag = { x: e.clientX, r: rot.slice() }; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener("pointermove", (e) => { if (!drag) return; rot = [drag.r[0] + (e.clientX - drag.x) * 0.4, 0]; draw(); });
    cv.addEventListener("pointerup", () => (drag = null));
    new ResizeObserver(resize).observe(cv);
    loadWorld().then((w) => { world = w; draw(); });
    loadTexture().then((t) => { tex = t; startLookup(); draw(); });
    setProj("mercator");
    let vis = false; new IntersectionObserver((e) => (vis = e[0].isIntersecting)).observe(cv);
    (function loop() {
      if (vis && !document.hidden) {
        const busy = stepLookup(12);
        if (!RM && !drag) rot[0] += 0.12;
        if (busy || (!RM && !drag)) draw();
      }
      requestAnimationFrame(loop);
    })();
  } else if (lab) lab.style.display = "none";
})();
