/* =========================================================
   GISpatial Stratic – main script
   Change your contact details here (used on every page):
   ========================================================= */
const CONTACT = {
  whatsapp: "491623360433",                 // international format, digits only
  waText: "+49 162 33 604 33",
  waMessage: "Hello GISpatial Stratic, I have a GIS project and would like a quote.",
  email: "gispatialstratic@gmail.com",
  emailSubject: "GIS project enquiry",
  instagram: "gispatialstratic"
};

(function () {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  window.GIS_REDUCED_MOTION = reduceMotion;

  /* ---------- contact boosters: floating buttons, phone bar, invitation card ---------- */
  const IG_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 7.3a4.7 4.7 0 1 0 0 9.4 4.7 4.7 0 0 0 0-9.4zm0 7.7a3 3 0 1 1 0-6 3 3 0 0 1 0 6zm6-7.9a1.1 1.1 0 1 1-2.2 0 1.1 1.1 0 0 1 2.2 0zM12 3.6c2.7 0 3 0 4.1.1 2.7.1 4 1.4 4.1 4.1.1 1.1.1 1.4.1 4.1s0 3-.1 4.1c-.1 2.7-1.4 4-4.1 4.1-1.1.1-1.4.1-4.1.1s-3 0-4.1-.1c-2.7-.1-4-1.4-4.1-4.1C3.7 15 3.6 14.7 3.6 12s0-3 .1-4.1C3.8 5.2 5.1 3.9 7.9 3.8 9 3.6 9.3 3.6 12 3.6zM12 2C9.3 2 8.9 2 7.9 2.1 4.2 2.2 2.2 4.2 2.1 7.9 2 8.9 2 9.3 2 12s0 3.1.1 4.1c.1 3.7 2.1 5.7 5.8 5.8 1 .1 1.4.1 4.1.1s3.1 0 4.1-.1c3.7-.1 5.7-2.1 5.8-5.8.1-1 .1-1.4.1-4.1s0-3.1-.1-4.1c-.1-3.7-2.1-5.7-5.8-5.8C15.1 2 14.7 2 12 2z"/></svg>';
  const waFloat = $(".wa-float");
  const WA_SVG = waFloat ? waFloat.querySelector("svg").outerHTML : "";
  if (waFloat) {
    const stack = document.createElement("div");
    stack.className = "float-stack";
    stack.innerHTML = `<a class="ig-float" data-ig href="#" aria-label="Follow and message on Instagram">${IG_SVG}<span>Message on Instagram</span></a>`;
    waFloat.replaceWith(stack); stack.appendChild(waFloat);
    const bar = document.createElement("div");
    bar.className = "mobile-cta";
    bar.innerHTML = `<a class="m-wa" data-wa href="#">${WA_SVG} WhatsApp</a><a class="m-ig" data-ig href="#">${IG_SVG} Instagram</a>`;
    document.body.appendChild(bar);
  }
  if (!/contact\.html$/.test(location.pathname) && !sessionStorage.getItem("gisInviteSeen")) {
    const card = document.createElement("aside");
    card.className = "invite"; card.setAttribute("aria-label", "Contact invitation");
    card.innerHTML = `<button class="inv-x" aria-label="Close">×</button><div class="inv-globe" aria-hidden="true"></div>
      <div><strong>Have a GIS or mapping project?</strong><p>Send your idea on WhatsApp or Instagram and get a clear quote and timeline.</p>
      <div class="inv-btns"><a class="btn btn-wa" data-wa href="#">${WA_SVG} WhatsApp</a><a class="btn btn-ig" data-ig href="#">${IG_SVG} Instagram</a></div></div>`;
    document.body.appendChild(card);
    const show = () => { if (card.classList.contains("show") || sessionStorage.getItem("gisInviteSeen")) return; card.classList.add("show"); sessionStorage.setItem("gisInviteSeen", "1"); };
    const t = setTimeout(show, 25000);
    window.addEventListener("scroll", function sc() { const h = document.documentElement; if (h.scrollTop / Math.max(1, h.scrollHeight - h.clientHeight) > 0.6) { show(); window.removeEventListener("scroll", sc); } }, { passive: true });
    card.querySelector(".inv-x").addEventListener("click", () => { card.classList.remove("show"); clearTimeout(t); sessionStorage.setItem("gisInviteSeen", "1"); });
  }

  /* ---------- headings: every "O" becomes a little globe, every word-initial "C" gets an orbit ---------- */
  $$("h1, h2").forEach((h) => {
    if (h.closest("[data-noglyph], .maplibregl-popup, .leaflet-popup")) return;
    const walker = document.createTreeWalker(h, NodeFilter.SHOW_TEXT);
    const nodes = []; while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach((node) => {
      const txt = node.nodeValue;
      if (!/[oO]|(^|[^A-Za-z])[cC]/.test(txt)) return;
      const frag = document.createDocumentFragment(); let buf = "";
      const flush = () => { if (buf) { frag.appendChild(document.createTextNode(buf)); buf = ""; } };
      for (let i = 0; i < txt.length; i++) {
        const ch = txt[i], prev = i ? txt[i - 1] : (node.previousSibling && node.previousSibling.textContent ? node.previousSibling.textContent.slice(-1) : " ");
        if (ch === "o" || ch === "O") { flush(); const sp = document.createElement("span"); sp.className = ch === "O" ? "g-o up" : "g-o"; sp.textContent = ch; frag.appendChild(sp); }
        else if ((ch === "C" || ch === "c") && !/[A-Za-z]/.test(prev)) { flush(); const sp = document.createElement("span"); sp.className = ch === "C" ? "g-c up" : "g-c"; sp.textContent = ch; frag.appendChild(sp); }
        else buf += ch;
      }
      flush(); node.parentNode.replaceChild(frag, node);
    });
  });

  /* ---------- contact links ---------- */
  const waLink = (msg) => "https://wa.me/" + CONTACT.whatsapp + "?text=" + encodeURIComponent(msg || CONTACT.waMessage);
  $$("[data-wa]").forEach((a) => {
    a.href = waLink(a.getAttribute("data-wa"));
    a.target = "_blank"; a.rel = "noopener";
  });
  $$("[data-email]").forEach((a) => { a.href = "mailto:" + CONTACT.email + "?subject=" + encodeURIComponent(CONTACT.emailSubject); });
  $$("[data-ig]").forEach((a) => { a.href = "https://www.instagram.com/" + CONTACT.instagram + "/"; a.target = "_blank"; a.rel = "noopener"; });
  $$("[data-text]").forEach((el) => {
    const k = el.getAttribute("data-text");
    el.textContent = k === "wa" ? CONTACT.waText : k === "email" ? CONTACT.email : "@" + CONTACT.instagram;
  });
  $$("[data-year]").forEach((el) => (el.textContent = new Date().getFullYear()));

  /* ---------- logos & images that are missing: graceful fallbacks ---------- */
  const brandMark = '<svg class="brand-mark" viewBox="0 0 40 40" aria-hidden="true"><defs><linearGradient id="bmg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2dd4bf"/><stop offset="1" stop-color="#1f9e8f"/></linearGradient></defs><circle cx="20" cy="20" r="17" fill="none" stroke="url(#bmg)" stroke-width="2.4"/><ellipse cx="20" cy="20" rx="7.5" ry="17" fill="none" stroke="#2dd4bf" stroke-width="1.4" opacity=".8"/><path d="M3.5 14h33M3.5 26h33" stroke="#2dd4bf" stroke-width="1.4" opacity=".8"/><circle cx="27" cy="12" r="3.4" fill="#f5b342"/></svg>';
  const brand = $(".brand");
  if (brand && !$(".brand-mark", brand)) brand.insertAdjacentHTML("afterbegin", brandMark);

  function onImgFail(img, fn) {
    if (img.complete && img.naturalWidth === 0 && img.getAttribute("src")) fn();
    else img.addEventListener("error", fn, { once: true });
  }
  $$(".brand img, .foot-logo img").forEach((img) => {
    // if a logo file is missing, show the drawn globe mark + name instead
    onImgFail(img, () => img.closest(".brand, .foot-logo").classList.add("no-logo"));
  });
  $$(".about-logo").forEach((img) => onImgFail(img, () => img.classList.add("img-missing")));

  const phSVG = '<svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><g fill="none" stroke="#2dd4bf" stroke-width="1">' +
    Array.from({ length: 9 }, (_, i) => `<ellipse cx="${250 - i * 6}" cy="${150 + i * 3}" rx="${30 + i * 26}" ry="${18 + i * 17}" opacity="${0.9 - i * 0.08}"/>`).join("") +
    '</g></svg>';
  $$(".thumb img").forEach((img) => {
    onImgFail(img, () => {
      const t = img.closest(".thumb");
      if (t.classList.contains("img-missing")) return;
      t.classList.add("img-missing");
      const title = (img.alt || "").split(" – GIS map")[0];
      t.insertAdjacentHTML("beforeend", `<div class="ph">${phSVG}<span>${title}<br><small style="opacity:.6">map image coming soon</small></span></div>`);
    });
  });

  /* ---------- header & nav ---------- */
  const header = $(".site-header");
  const toggle = $(".nav-toggle");
  const menu = $(".menu");
  if (toggle && menu) {
    toggle.addEventListener("click", () => {
      const open = menu.classList.toggle("open");
      toggle.setAttribute("aria-expanded", open);
      toggle.innerHTML = open ? "&times;" : "&#9776;";
    });
  }
  const progress = document.createElement("div");
  progress.className = "progress";
  document.body.appendChild(progress);
  function onScroll() {
    const h = document.documentElement;
    const p = h.scrollTop / Math.max(1, h.scrollHeight - h.clientHeight);
    progress.style.transform = `scaleX(${p})`;
    if (header) header.classList.toggle("scrolled", h.scrollTop > 20);
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  /* ---------- card spotlight that follows the mouse ---------- */
  document.addEventListener("pointermove", (e) => {
    const c = e.target.closest && e.target.closest(".card");
    if (!c) return;
    const r = c.getBoundingClientRect();
    c.style.setProperty("--mx", e.clientX - r.left + "px");
    c.style.setProperty("--my", e.clientY - r.top + "px");
  });

  /* ---------- reveal on scroll ---------- */
  const revealEls = $$(".section-head, main .card, .map-card, .step, .cta, details, .stat, .map-panel, .proj-lab > *, .layers-demo > *, .contact-list li");
  if ("IntersectionObserver" in window && !reduceMotion) {
    revealEls.forEach((el) => {
      if (el.closest(".hero, .page-hero")) return;
      el.classList.add("reveal");
      const sibs = Array.from(el.parentElement.children);
      el.style.transitionDelay = Math.min(sibs.indexOf(el), 6) * 70 + "ms";
    });
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => { if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); } });
    }, { threshold: 0.12, rootMargin: "0px 0px -40px 0px" });
    $$(".reveal").forEach((el) => io.observe(el));
  }

  /* ---------- animated counters: <strong data-count="1091" data-suffix=" km²"> ---------- */
  const counters = $$("[data-count]");
  const fmt = (n, dec) => n.toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec });
  function runCounter(el) {
    const end = parseFloat(el.dataset.count), dec = +(el.dataset.dec || 0);
    const pre = el.dataset.prefix || "", suf = el.dataset.suffix || "";
    if (reduceMotion) { el.textContent = pre + fmt(end, dec) + suf; return; }
    const t0 = performance.now(), dur = 1800;
    (function step(t) {
      const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 4);
      el.textContent = pre + fmt(end * e, dec) + suf;
      if (k < 1) requestAnimationFrame(step);
    })(t0);
  }
  if (counters.length) {
    const cio = new IntersectionObserver((en) => en.forEach((x) => { if (x.isIntersecting) { runCounter(x.target); cio.unobserve(x.target); } }), { threshold: 0.5 });
    counters.forEach((c) => cio.observe(c));
  }

  /* ---------- portfolio filters ---------- */
  $$(".filters button").forEach((b) => {
    b.addEventListener("click", () => {
      $$(".filters button").forEach((x) => x.classList.toggle("active", x === b));
      const f = b.dataset.filter;
      $$(".map-card").forEach((card) => {
        const cats = (card.dataset.cat || "").split(/\s+/);
        const show = f === "all" || cats.includes(f);
        card.classList.toggle("hide", !show);
        if (show) { card.classList.add("in"); card.animate([{ opacity: 0, transform: "scale(.96)" }, { opacity: 1, transform: "none" }], { duration: 400, easing: "ease-out" }); }
      });
    });
  });

  /* ---------- lightbox ---------- */
  const lb = $(".lightbox");
  if (lb) {
    const lbImg = $("img", lb), lbOpen = $(".lb-open", lb);
    let list = [], idx = 0;
    const show = () => { lbImg.src = list[idx]; lbOpen.href = list[idx]; lb.classList.toggle("single", list.length < 2); };
    const close = () => { lb.classList.remove("open"); document.body.style.overflow = ""; };
    $$(".thumb img[data-gallery]").forEach((img) => {
      img.closest(".thumb").addEventListener("click", (e) => {
        if (e.currentTarget.classList.contains("img-missing")) return;
        list = img.dataset.gallery.split("|"); idx = 0; lbImg.alt = img.alt; show();
        lb.classList.add("open"); document.body.style.overflow = "hidden";
      });
    });
    $(".lb-close", lb).addEventListener("click", close);
    $(".lb-prev", lb).addEventListener("click", () => { idx = (idx - 1 + list.length) % list.length; show(); });
    $(".lb-next", lb).addEventListener("click", () => { idx = (idx + 1) % list.length; show(); });
    lb.addEventListener("click", (e) => { if (e.target === lb) close(); });
    document.addEventListener("keydown", (e) => {
      if (!lb.classList.contains("open")) return;
      if (e.key === "Escape") close();
      if (e.key === "ArrowRight") $(".lb-next", lb).click();
      if (e.key === "ArrowLeft") $(".lb-prev", lb).click();
    });
  }

  /* ---------- contact form → WhatsApp or email ---------- */
  const form = $("#project-form");
  if (form) {
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const d = new FormData(form);
      const text = `Hello GISpatial Stratic,\n\nName: ${d.get("name")}\nEmail: ${d.get("email")}\nCountry: ${d.get("country") || "-"}\nService: ${d.get("service")}\nDeadline: ${d.get("deadline") || "-"}\n\n${d.get("message")}`;
      const via = e.submitter && e.submitter.value;
      if (via === "email") location.href = "mailto:" + CONTACT.email + "?subject=" + encodeURIComponent("Quote request: " + d.get("service")) + "&body=" + encodeURIComponent(text);
      else window.open(waLink(text), "_blank", "noopener");
    });
  }

  /* ---------- services: map layer stack ---------- */
  const stack = $(".stack");
  if (stack) {
    const items = $$(".layer-list li");
    stack.addEventListener("click", () => stack.classList.toggle("open"));
    items.forEach((li) => {
      const i = li.dataset.layer;
      const on = () => { stack.classList.add("open"); $$(".plane", stack).forEach((p) => p.classList.toggle("dim", p.dataset.layer !== i)); items.forEach((x) => x.classList.toggle("on", x === li)); };
      const off = () => { $$(".plane", stack).forEach((p) => p.classList.remove("dim")); items.forEach((x) => x.classList.remove("on")); };
      li.addEventListener("mouseenter", on); li.addEventListener("mouseleave", off);
      li.addEventListener("click", on);
    });
  }

  /* =========================================================
     Animated topographic contour lines (hero backgrounds)
     ========================================================= */
  const perm = new Uint8Array(512);
  (function () { const p = Array.from({ length: 256 }, (_, i) => i); for (let i = 255; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [p[i], p[j]] = [p[j], p[i]]; } for (let i = 0; i < 512; i++) perm[i] = p[i & 255]; })();
  const fade = (t) => t * t * (3 - 2 * t);
  const lerp = (a, b, t) => a + (b - a) * t;
  const h3 = (x, y, z) => perm[(perm[(perm[x & 255] + y) & 511] + z) & 511] / 255;
  function noise(x, y, z) {
    const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
    const u = fade(x - X), v = fade(y - Y), w = fade(z - Z);
    const a = lerp(lerp(h3(X, Y, Z), h3(X + 1, Y, Z), u), lerp(h3(X, Y + 1, Z), h3(X + 1, Y + 1, Z), u), v);
    const b = lerp(lerp(h3(X, Y, Z + 1), h3(X + 1, Y, Z + 1), u), lerp(h3(X, Y + 1, Z + 1), h3(X + 1, Y + 1, Z + 1), u), v);
    return lerp(a, b, w);
  }
  window.GIS_NOISE = noise;

  function contours(host) {
    const cv = document.createElement("canvas");
    cv.className = "contour-bg";
    cv.setAttribute("aria-hidden", "true");
    host.prepend(cv);
    const ctx = cv.getContext("2d");
    const CELL = 16, LEVELS = 11;
    let W, H, cols, rows, field, visible = true, last = 0, t = Math.random() * 100;
    const mouse = { x: -9999, y: -9999 };
    function size() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = host.clientWidth; H = host.clientHeight;
      cv.width = W * dpr; cv.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cols = Math.ceil(W / CELL) + 1; rows = Math.ceil(H / CELL) + 1;
      field = new Float32Array(cols * rows);
    }
    host.addEventListener("pointermove", (e) => { const r = host.getBoundingClientRect(); mouse.x = e.clientX - r.left; mouse.y = e.clientY - r.top; });
    host.addEventListener("pointerleave", () => { mouse.x = mouse.y = -9999; });
    function draw() {
      const s = 0.0042;
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
        const x = i * CELL, y = j * CELL;
        let v = noise(x * s, y * s, t) * 0.7 + noise(x * s * 2.3 + 40, y * s * 2.3, t * 1.3) * 0.3;
        const dx = x - mouse.x, dy = y - mouse.y;               // a "hill" follows the cursor
        v += 0.22 * Math.exp(-(dx * dx + dy * dy) / 18000);
        field[j * cols + i] = v;
      }
      ctx.clearRect(0, 0, W, H);
      for (let L = 1; L <= LEVELS; L++) {
        const lv = 0.18 + (L / (LEVELS + 1)) * 0.75;
        const index = L % 4 === 0;
        ctx.beginPath();
        for (let j = 0; j < rows - 1; j++) for (let i = 0; i < cols - 1; i++) {
          const a = field[j * cols + i], b = field[j * cols + i + 1], c = field[(j + 1) * cols + i + 1], d = field[(j + 1) * cols + i];
          const code = (a > lv ? 8 : 0) | (b > lv ? 4 : 0) | (c > lv ? 2 : 0) | (d > lv ? 1 : 0);
          if (code === 0 || code === 15) continue;
          const x = i * CELL, y = j * CELL;
          const top = [x + CELL * ((lv - a) / (b - a)), y], right = [x + CELL, y + CELL * ((lv - b) / (c - b))];
          const bottom = [x + CELL * ((lv - d) / (c - d)), y + CELL], left = [x, y + CELL * ((lv - a) / (d - a))];
          const seg = (p, q) => { ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); };
          switch (code) {
            case 1: case 14: seg(left, bottom); break;
            case 2: case 13: seg(bottom, right); break;
            case 3: case 12: seg(left, right); break;
            case 4: case 11: seg(top, right); break;
            case 5: seg(left, top); seg(bottom, right); break;
            case 6: case 9: seg(top, bottom); break;
            case 7: case 8: seg(left, top); break;
            case 10: seg(top, right); seg(left, bottom); break;
          }
        }
        ctx.strokeStyle = index ? "rgba(122,179,66,.45)" : "rgba(76,179,234,.28)";
        ctx.lineWidth = index ? 1.3 : 0.8;
        ctx.stroke();
      }
    }
    function loop(now) {
      if (visible && !document.hidden && now - last > 50) { t += 0.006; draw(); last = now; }
      requestAnimationFrame(loop);
    }
    size(); draw();
    window.addEventListener("resize", () => { size(); draw(); });
    if (!reduceMotion) {
      new IntersectionObserver((e) => (visible = e[0].isIntersecting)).observe(host);
      requestAnimationFrame(loop);
    }
  }
  $$(".hero, .page-hero").forEach(contours);
})();
