/* A square view of a plane: a flow field on a canvas, and arrows, curves and handles in SVG on top. */
"use strict";
const NS = "http://www.w3.org/2000/svg";
function svg(tag, attrs, parent) {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(e);
  return e;
}
/* Bold letter with a subscript, as in the paper. */
function label(parent, letter, sub, cls) {
  const t = svg("text", { class: "lab " + cls, "text-anchor": "middle" }, parent);
  svg("tspan", {}, t).textContent = letter;
  if (sub) { const s = svg("tspan", { dy: 5, class: "sub" }, t); s.textContent = sub; }
  return t;
}

class Plane {
  /* opts: name, half (half-width in units), system() for the flow, axes [x, y] letters */
  constructor(host, opts) {
    Object.assign(this, { host, handles: [], half: 2.2 }, opts);
    this.canvas = document.createElement("canvas");
    this.canvas.setAttribute("aria-hidden", "true");
    host.appendChild(this.canvas);
    this.svg = svg("svg", { role: "group", "aria-label": this.name }, host);
    this.g = {};
    for (const k of ["axes", "under", "path", "arrows", "over", "handles"]) this.g[k] = svg("g", {}, this.svg);
    this.axis = [0, 1].map(() => svg("line", { class: "axis" }, this.g.axes));
    this.axlab = (this.axes || []).map(a => {
      const t = svg("text", { class: "axlab" }, this.g.axes);
      svg("tspan", { class: "it" }, t).textContent = a[0];
      svg("tspan", { dy: 4, class: "sub" }, t).textContent = a[1];
      return t;
    });
    this.parts = []; this.count = 0; this.visible = true;
    this.resizer = new ResizeObserver(() => this.resize());
    this.resizer.observe(host);
    this.seer = new IntersectionObserver(es => { this.visible = es[es.length - 1].isIntersecting; }, { rootMargin: "80px" });
    this.seer.observe(host);
    this.resize();
  }
  resize() {
    const w = this.host.clientWidth;
    if (!w) return;
    this.w = w;
    const d = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = this.canvas.height = Math.round(w * d);
    this.ctx = this.canvas.getContext("2d");
    this.ctx.setTransform(d, 0, 0, d, 0, 0);
    this.svg.setAttribute("viewBox", `0 0 ${w} ${w}`);
    const n = Math.round(Math.min(420, Math.max(130, w * w / 900)));
    while (this.parts.length < n) this.parts.push(this.spawn({}, true));
    this.parts.length = n;
    const m = w / 2;
    [[0, m, w, m], [m, 0, m, w]].forEach((c, i) => ["x1", "y1", "x2", "y2"].forEach((k, j) => this.axis[i].setAttribute(k, c[j])));
    if (this.axlab[0]) { this.axlab[0].setAttribute("x", w - 18); this.axlab[0].setAttribute("y", m - 8); }
    if (this.axlab[1]) { this.axlab[1].setAttribute("x", m + 8); this.axlab[1].setAttribute("y", 15); }
    this.draw && this.draw();
    this.flow(0);
  }
  px(v) { const k = this.w / 2 / this.half; return [this.w / 2 + v[0] * k, this.w / 2 - v[1] * k]; }
  un(p) { const k = this.w / 2 / this.half; return [(p[0] - this.w / 2) / k, (this.w / 2 - p[1]) / k]; }

  /* ---- flow: each streak is an exact piece of a solution, ending at the particle ---- */
  spawn(p, anyAge) {                                  // positions in units of half; an even, non-repeating spread
    const i = ++this.count;
    p.x = ((i * 0.7548776662) % 1) * 2.2 - 1.1;
    p.y = ((i * 0.5698402910) % 1) * 2.2 - 1.1;
    p.life = 1.6 + 2.4 * ((i * 0.6180339887) % 1);
    p.age = anyAge ? p.life * (0.25 + 0.5 * ((i * 0.4142135) % 1)) : 0;
    return p;
  }
  flow(dt) {
    if (!this.ctx || !this.system) return;
    const s = this.system(), c = this.ctx, w = this.w, m = w / 2, B = s.B, I = s.Bi, M = s.M, h = this.half;
    const SEG = 7, xs = [], real = s.kind === "real";
    c.clearRect(0, 0, w, w);
    for (const p of this.parts) {
      let v = Math.hypot(M[0][0] * p.x + M[0][1] * p.y, M[1][0] * p.x + M[1][1] * p.y);
      if (dt) {
        p.age += dt * (1 + 1.5 * v);                  // fast parts are renewed sooner, which keeps the field evenly filled
        const P = Lin.app(Lin.prop(s, 0.55 * dt * Math.min(1, 1.6 / (v + 1e-9))), [p.x, p.y]);   // very fast parts are slowed to stay readable
        p.x = P[0]; p.y = P[1];
        if (p.age > p.life || Math.abs(p.x) > 1.2 || Math.abs(p.y) > 1.2 || Math.hypot(p.x, p.y) < 0.03) this.spawn(p);
        v = Math.hypot(M[0][0] * p.x + M[0][1] * p.y, M[1][0] * p.x + M[1][1] * p.y);
      }
      const T = Math.min(0.32, 0.2 / (v + 1e-9)) * Math.min(1, p.age / 0.4, (p.life - p.age) / 0.4);
      const x1 = I[0][0] * p.x + I[0][1] * p.y, x2 = I[1][0] * p.x + I[1][1] * p.y, q = [];
      for (let k = 0; k <= SEG; k++) {
        const t = -T * (1 - k / SEG);
        let y1, y2;
        if (real) { y1 = x1 * Math.exp(s.l1 * t); y2 = x2 * Math.exp(s.l2 * t); }
        else { const e = Math.exp(s.a * t), C = e * Math.cos(s.b * t), N = e * Math.sin(s.b * t); y1 = C * x1 - N * x2; y2 = N * x1 + C * x2; }
        q.push(m + (B[0][0] * y1 + B[0][1] * y2) * m, m - (B[1][0] * y1 + B[1][1] * y2) * m);
      }
      xs.push(q);
    }
    c.lineCap = "round"; c.lineWidth = 1.25;
    for (let k = 0; k < SEG; k++) {
      const g = Math.round(236 - 82 * (k + 1) / SEG);
      c.strokeStyle = `rgb(${g},${g},${g})`; c.beginPath();
      for (const q of xs) { c.moveTo(q[2 * k], q[2 * k + 1]); c.lineTo(q[2 * k + 2], q[2 * k + 3]); }
      c.stroke();
    }
    c.fillStyle = "#8d8d8d"; c.beginPath();
    for (const q of xs) {                             // arrowheads
      const x = q[2 * SEG], y = q[2 * SEG + 1], dx = x - q[2 * SEG - 2], dy = y - q[2 * SEG - 1], l = Math.hypot(dx, dy);
      const L = Math.hypot(x - q[0], y - q[1]);
      if (l < 1e-6 || L < 3) continue;
      const r = Math.min(4.5, L * 0.5), ux = dx / l * r, uy = dy / l * r;
      c.moveTo(x + ux * .5, y + uy * .5); c.lineTo(x - ux * .6 - uy * .45, y - uy * .6 + ux * .45);
      c.lineTo(x - ux * .6 + uy * .45, y - uy * .6 - ux * .45); c.closePath();
    }
    c.fill();
  }

  /* ---- drawing helpers, all in the units of the plane ---- */
  arrow(key, cls) {
    const g = svg("g", { class: "arrow " + cls }, this.g[key]);
    const l = svg("line", {}, g), t = svg("path", {}, g);
    return v => {
      const [x0, y0] = this.px([0, 0]), [x, y] = this.px(v), d = Math.hypot(x - x0, y - y0) || 1;
      const ux = (x - x0) / d, uy = (y - y0) / d, h = Math.min(13, d * .6);
      l.setAttribute("x1", x0); l.setAttribute("y1", y0);
      l.setAttribute("x2", x - ux * h * .8); l.setAttribute("y2", y - uy * h * .8);
      t.setAttribute("d", `M${x},${y}L${x - ux * h - uy * h * .42},${y - uy * h + ux * h * .42}L${x - ux * h + uy * h * .42},${y - uy * h - ux * h * .42}Z`);
    };
  }
  tag(letter, sub, cls, gap = 24) {
    const t = label(this.g.over, letter, sub, cls);
    return (v, side = 0) => {                         // side: pixels to shift the label across its arrow
      const p = this.px(v), o = this.px([0, 0]), d = Math.hypot(p[0] - o[0], p[1] - o[1]) || 1;
      const clamp = x => Math.max(14, Math.min(this.w - 14, x));
      t.setAttribute("x", clamp(p[0] + ((p[0] - o[0]) * gap + (p[1] - o[1]) * side) / d));
      t.setAttribute("y", clamp(p[1] + ((p[1] - o[1]) * gap - (p[0] - o[0]) * side) / d) + 5);
    };
  }
  poly(key, cls) {
    const e = svg("path", { class: cls }, this.g[key]);
    return pts => e.setAttribute("d", pts.length ? "M" + pts.map(p => { const q = this.px(p); return Math.max(-1e4, Math.min(1e4, q[0])).toFixed(1) + "," + Math.max(-1e4, Math.min(1e4, q[1])).toFixed(1); }).join("L") : "");
  }
  dot(key, cls, r) {
    const e = svg("circle", { r, class: cls }, this.g[key]);
    return v => { const p = this.px(v); e.setAttribute("cx", p[0]); e.setAttribute("cy", p[1]); };
  }
  /* A draggable point. get() and set(v) are in the units of the plane. */
  handle(name, cls, get, set, step = 0.05) {
    const e = svg("circle", { r: 13, class: "handle " + cls, tabindex: 0, role: "slider", "aria-label": name }, this.g.handles);
    const h = { e, get, set };
    this.handles.push(h);
    const at = ev => { const r = this.svg.getBoundingClientRect(); return [ev.clientX - r.left, ev.clientY - r.top]; };
    let live = null, off = [0, 0];
    e.addEventListener("pointerdown", ev => {
      if (ev.button) return;
      const p = at(ev), far = k => { const q = this.px(k.get()); return Math.hypot(q[0] - p[0], q[1] - p[1]); };
      live = this.handles.filter(k => k.e.style.display !== "none").reduce((m, k) => far(k) < far(m) ? k : m, h);
      const q = this.px(live.get());
      off = [q[0] - p[0], q[1] - p[1]];
      e.setPointerCapture(ev.pointerId); live.e.focus({ preventScroll: true }); this.host.classList.add("drag"); ev.preventDefault();
    });
    e.addEventListener("pointermove", ev => {
      if (!live) return;
      const p = at(ev), c = x => Math.max(8, Math.min(this.w - 8, x));
      live.set(this.un([c(p[0] + off[0]), c(p[1] + off[1])]));
    });
    const end = () => { live = null; this.host.classList.remove("drag"); };
    e.addEventListener("pointerup", end); e.addEventListener("pointercancel", end); e.addEventListener("lostpointercapture", end);
    e.addEventListener("keydown", ev => {
      const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[ev.key];
      if (!d) return;
      ev.preventDefault();
      const v = get(), k = step * this.half / 2.2 * (ev.shiftKey ? 4 : 1);
      set([v[0] + d[0] * k, v[1] + d[1] * k]);
    });
    return () => {
      const v = get(), p = this.px(v);
      e.setAttribute("cx", p[0]); e.setAttribute("cy", p[1]);
      const deg = Math.round(Math.atan2(v[1], v[0]) * 180 / Math.PI);
      e.setAttribute("aria-valuemin", -180); e.setAttribute("aria-valuemax", 180); e.setAttribute("aria-valuenow", deg);
      e.setAttribute("aria-valuetext", `(${v[0].toFixed(2)}, ${v[1].toFixed(2)}), length ${Lin.len(v).toFixed(2)}, direction ${deg} degrees`);
    };
  }
}

/* The angle of a complex eigenvalue, chosen on a circle. */
class Dial {
  constructor(host, get, set) {
    const C = 105, R = 66, s = svg("svg", { viewBox: "0 0 210 210", class: "dial" }, host);
    svg("path", { d: `M${C},${C - R}A${R},${R} 0 0 0 ${C},${C + R}Z`, class: "half" }, s);
    svg("line", { x1: 16, y1: C, x2: 194, y2: C, class: "axis" }, s);
    svg("line", { x1: C, y1: 16, x2: C, y2: 194, class: "axis" }, s);
    const ring = svg("circle", { cx: C, cy: C, r: R, class: "ring" }, s), hitRing = svg("circle", { cx: C, cy: C, r: R, class: "ringhit" }, s);
    const text = (x, y, t, c = "", a = "middle") => { const e = svg("text", { x, y, class: "dt " + c, "text-anchor": a }, s); e.textContent = t; return e; };
    text(194, C - 7, "a", "it"); text(C + 9, 21, "b", "it");
    text(C - 27, C + 40, "decays"); text(C + 27, C + 40, "grows");
    const spoke = svg("line", { x1: C, y1: C, class: "spoke" }, s), arc = svg("path", { class: "arc" }, s), al = text(0, 0, "α", "it hot");
    const conj = svg("circle", { r: 5, class: "conj" }, s), cl = text(0, 0, "λ", "it hot"), cb = svg("line", { class: "over" }, s), ll = text(0, 0, "λ", "it hot");
    const dot = svg("circle", { r: 7, class: "lam" }, s);
    const h = svg("circle", { r: 22, class: "handle hot", tabindex: 0, role: "slider", "aria-label": "Angle α of the eigenvalue, in degrees", "aria-valuemin": 2, "aria-valuemax": 178 }, s);
    let on = false;
    const move = ev => {
      const r = s.getBoundingClientRect(), k = 210 / r.width;
      set(Math.atan2(C - (ev.clientY - r.top) * k, (ev.clientX - r.left) * k - C) * 180 / Math.PI, true);
    };
    for (const e of [h, hitRing]) {
      e.addEventListener("pointerdown", ev => { if (ev.button) return; on = true; e.setPointerCapture(ev.pointerId); h.focus({ preventScroll: true }); move(ev); ev.preventDefault(); });
      e.addEventListener("pointermove", ev => { if (on) move(ev); });
      for (const k of ["pointerup", "pointercancel", "lostpointercapture"]) e.addEventListener(k, () => { on = false; });
    }
    h.addEventListener("keydown", ev => {
      const d = { ArrowLeft: 1, ArrowUp: 1, ArrowRight: -1, ArrowDown: -1 }[ev.key];
      if (d) { ev.preventDefault(); set(get() + d * (ev.shiftKey ? 10 : 1), false); }
    });
    this.update = () => {
      const d = get(), t = d * Math.PI / 180, P = (r, u) => [C + r * Math.cos(u), C - r * Math.sin(u)], put = (e, p, x = "cx", y = "cy") => { e.setAttribute(x, p[0]); e.setAttribute(y, p[1]); };
      const p = P(R, t), q = P(R, -t);
      put(dot, p); put(h, p); put(conj, q); put(spoke, p, "x2", "y2");
      put(ll, P(R + 20, t).map((v, i) => v + 5 * i), "x", "y"); put(cl, P(R + 20, -t).map((v, i) => v + 5 * i), "x", "y");
      const o = P(R + 20, -t); [[o[0] - 4, "x1"], [o[0] + 5, "x2"], [o[1] - 10, "y1"], [o[1] - 10, "y2"]].forEach(([v, k]) => cb.setAttribute(k, v));
      const e = P(20, t); arc.setAttribute("d", `M${C + 20},${C}A20,20 0 0 ${d > 0 ? 0 : 1} ${e[0]},${e[1]}`);
      put(al, P(32, t / 2).map((v, i) => v + 5 * i), "x", "y");
      h.setAttribute("aria-valuenow", Math.round(d));
    };
  }
}

/* A small plot, against time unless opts say otherwise. Dragging along it moves the marker. */
class TimePlot {
  constructor(host, name, classes, onTime, opts) {
    Object.assign(this, { host, T: 10, xticks: [0, 5, 10], unit: "", xname: "time t", xat: 7.5, top: 0, cap: 6 }, opts);
    this.svg = svg("svg", { role: "img", "aria-label": name }, host);
    this.grid = svg("g", {}, this.svg);
    this.clip = "c" + Math.random().toString(36).slice(2);
    this.rect = svg("rect", {}, svg("clipPath", { id: this.clip }, this.svg));
    const g = svg("g", { "clip-path": `url(#${this.clip})` }, this.svg);
    this.under = svg("g", {}, g);                     // decor() may return shading and guide lines, drawn below the curves
    this.lines = classes.map(c => svg("path", { class: "curve " + c }, g));
    this.mark = svg("line", { class: "mark" }, this.svg);
    this.dots = classes.map(c => svg("circle", { r: 4, class: "pt " + c }, g));
    this.hit = svg("rect", { fill: "transparent", class: "scrub" }, this.svg);
    let on = false;
    const go = ev => { const r = this.svg.getBoundingClientRect(); onTime(Math.max(0, Math.min(this.T, (ev.clientX - r.left - this.l) / (this.r - this.l) * this.T))); };
    this.hit.addEventListener("pointerdown", ev => { on = true; this.hit.setPointerCapture(ev.pointerId); go(ev); });
    this.hit.addEventListener("pointermove", ev => { if (on) go(ev); });
    for (const k of ["pointerup", "pointercancel"]) this.hit.addEventListener(k, () => { on = false; });
    this.resizer = new ResizeObserver(() => { if (this.args) this.draw(...this.args); });
    this.resizer.observe(host);
  }
  /* series: arrays over evenly spaced times. zero: true when the axis starts at 0. */
  draw(series, zero, ref) {
    this.args = [series, zero, ref];
    const w = this.host.clientWidth, h = this.host.clientHeight;
    if (!w) return;
    this.svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
    let top = 0;
    for (const s of series) for (const v of s) if (Math.abs(v) > top) top = Math.abs(v);
    const Y = this.Y = this.top || [.5, 1, 1.5, 2, 3, 4, 6, 8, 12, 16, 24, 40].find(y => y >= top * 1.04 && y <= this.cap) || this.cap;
    this.l = 34; this.r = w - 10; this.t = 10; this.b = h - 26; this.lo = zero ? 0 : -Y;
    const x = t => this.l + t / this.T * (this.r - this.l), y = v => this.b - (Math.max(-99, Math.min(99, v)) - this.lo) / (Y - this.lo) * (this.b - this.t);
    this.x = x; this.y = y;
    for (const r of [this.rect, this.hit]) { r.setAttribute("x", this.l); r.setAttribute("y", this.t - 4); r.setAttribute("width", this.r - this.l); r.setAttribute("height", this.b - this.t + 8); }
    const f = v => String(+v.toFixed(2)).replace("-", "−"), yt = zero ? [0, Y / 2, Y] : [-Y, 0, Y];
    this.grid.innerHTML = `<path class="frame" d="M${this.l},${this.t}V${this.b}H${this.r}"/>`
      + yt.map(v => `<path class="frame" d="M${this.l - 4},${y(v)}h4"/><text class="tick" x="${this.l - 8}" y="${y(v) + 4}" text-anchor="end">${f(v)}</text>`).join("")
      + this.xticks.map(t => `<path class="frame" d="M${x(t)},${this.b}v4"/><text class="tick" x="${x(t)}" y="${this.b + 18}" text-anchor="middle">${t}${this.unit}</text>`).join("")
      + `<text class="tick it" x="${x(this.xat)}" y="${this.b + 18}" text-anchor="middle">${this.xname}</text>`
      + (ref == null ? "" : `<path class="refline" d="M${this.l},${y(ref)}H${this.r}"/>`);
    this.under.innerHTML = this.decor ? this.decor(x, y) : "";
    series.forEach((s, i) => this.lines[i].setAttribute("d", "M" + s.map((v, k) => x(k / (s.length - 1) * this.T).toFixed(1) + "," + y(v).toFixed(1)).join("L")));
  }
  at(t, vals) {
    if (!this.x) return;
    const x = this.x(t);
    for (const k of ["x1", "x2"]) this.mark.setAttribute(k, x);
    this.mark.setAttribute("y1", this.t); this.mark.setAttribute("y2", this.b);
    vals.forEach((v, i) => { this.dots[i].setAttribute("cx", x); this.dots[i].setAttribute("cy", this.y(v)); });
  }
}
