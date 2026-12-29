/* One flow field for real and complex eigenvalues, and a trajectory on top of it. */
"use strict";
{
  const $ = id => document.getElementById(id), rad = Math.PI / 180, TMAX = 10, N = 400;
  const { len, dot, polar, app } = Lin;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- state ----------
   * c1, c2 are the two vectors on the page: the eigenvectors v1, v2 when the eigenvalues are real,
   * and the imaginary and real parts w1, w2 of one eigenvector when they are complex. */
  const S = {
    which: "real", c1: polar(1.75, 8 * rad), c2: polar(1.35, 62 * rad),
    l1: -0.4, l2: -1.4, mod: 1.12, ang: 116.6,
    tie: null,                                        // null (free), "axes" or "equal": what dragging a complex pair preserves
    basis: "own",                                     // which coordinates are plotted when the eigenvalues are complex
    traj: true, z0: [1.5, -1.1], t: 0, playing: !still, flow: !still
  };
  let cache = null, dirty = true, timeDirty = true;
  /* The phase of the eigenvector, in degrees. At phase 0 the pair is [m, M], the minor and major semi-axes.
   * `home` holds that pair. It is found again whenever the vectors are moved by hand. */
  let home = null, phase = 0, glide = null, spin = false;
  function findHome() {
    if (home) return;
    const f = Lin.aspect(Lin.cols(S.c1, S.c2)) < 1.001 ? 0 : Lin.perpPhase(S.c1, S.c2);     // a circle has no special phase
    home = Lin.slide(S.c1, S.c2, f);
    let p = -f / rad;
    if (Math.cos((p - phase) * rad) < 0) { p += 180; home = home.map(v => [-v[0], -v[1]]); }   // phases p and p + 180 look alike: keep the nearer one
    phase = (p + 360) % 360;
  }
  function setPhase(p) {
    findHome();
    phase = ((p % 360) + 360) % 360;
    [S.c1, S.c2] = Lin.slide(home[0], home[1], phase * rad);
    touch();
  }
  const moved = () => { home = null; glide = null; stopSpin(); };
  const stopSpin = () => { if (spin) { spin = false; words(); } };
  const touch = () => { cache = null; dirty = true; };
  const sys = () => cache ||= S.which === "real"
    ? Lin.system("real", S.c1, S.c2, S.l1, S.l2)
    : Lin.system("complex", S.c1, S.c2, S.mod * Math.cos(S.ang * rad), S.mod * Math.sin(S.ang * rad));

  const angle = v => Math.atan2(v[1], v[0]), wrap = x => Math.atan2(Math.sin(x), Math.cos(x));
  const clampLen = (v, lo, hi) => { const l = len(v) || 1e-9, k = Math.max(lo, Math.min(hi, l)) / l; return [v[0] * k, v[1] * k]; };
  /* Free vectors only have to stay 2 degrees away from a common line. Tied vectors move together. */
  const middle = () => [(S.c1[0] + S.c2[0]) * Math.SQRT1_2, (S.c1[1] + S.c2[1]) * Math.SQRT1_2];
  const setC = i => v => {
    settle(); moved();
    const me = "c" + i, other = "c" + (3 - i), g = 2 * rad, h = Math.PI / 2;
    v = clampLen(v, .1, 3);
    if (S.tie === "axes") {                           // the other vector turns along and keeps its length
      const side = Lin.det(Lin.cols(S.c1, S.c2)) < 0 ? -1 : 1;
      S[other] = polar(len(S[other]), angle(v) + side * (i === 1 ? h : -h)); S[me] = v;
    } else if (S.tie === "equal") {                   // the other vector mirrors this one, so the ellipse keeps its direction
      const mid = angle(middle()), d = wrap(angle(v) - mid), side = d < 0 ? -1 : 1;
      let m = Math.max(g, Math.min(Math.PI - g, Math.abs(d)));
      if (Math.abs(m - h) < g) m = m < h ? h - g : h + g;
      const l = Math.max(.3, Math.min(len(v), 2.15 / Math.sqrt(1 + Math.abs(Math.cos(2 * m)))));  // keeps the ellipse in view; its size does not matter
      S[me] = polar(l, mid + side * m); S[other] = polar(l, mid - side * m);
    } else {
      const u = angle(S[other]), d = wrap(angle(v) - u);
      S[me] = polar(len(v), u + (d < 0 ? -1 : 1) * Math.max(g, Math.min(Math.PI - g, Math.abs(d))));
    }
    touch();
  };
  const setTurn = v => {                              // turn an equal-length pair as a whole
    if (len(v) < .05) return;
    settle(); moved();
    const d = wrap(angle(v) - angle(middle()));
    for (const k of ["c1", "c2"]) S[k] = polar(len(S[k]), angle(S[k]) + d);
    touch();
  };
  /* Tie the pair to the axes or to equal lengths, or set it free. The pair slides there along its ellipse,
   * so only the phase of the eigenvector changes, not the matrix. */
  function setTie(k) {
    settle(); stopSpin();
    S.tie = S.tie === k ? null : k;
    if (S.tie) $("g-" + k).checked = true;            // show the lines that the pair is tied to
    if (S.tie) {
      findHome();
      const first = k === "axes" ? 0 : 45;
      glide = { from: phase, by: first + 90 * Math.round((phase - first) / 90) - phase, s: still ? 1 : 0 };
    }
    words();
  }
  const settle = () => { if (glide) { const g = glide; glide = null; setPhase(g.from + g.by); } };
  const untie = () => { glide = null; if (S.tie) { S.tie = null; words(); } };     // turning the phase by hand sets the pair free

  /* ---------- text and formulas ---------- */
  const num = (x, d = 2) => (Math.abs(x) < .5 * 10 ** -d ? 0 : x).toFixed(d).replace("-", "−");
  const tnum = x => { const s = (Math.abs(x) < .005 ? 0 : x).toFixed(2); return s[0] === "-" ? s : "\\phantom{-}" + s; };
  const tmat = (A, c = ["", ""]) => `\\begin{pmatrix}${A.map(r => r.map((x, j) => c[j] ? `\\textcolor{${c[j]}}{${tnum(x)}}` : tnum(x)).join("&")).join("\\\\")}\\end{pmatrix}`;
  const tex = (el, ...parts) => parts.forEach((s, i) => katex.render(s, el.children[i] || el.appendChild(document.createElement("div")), { throwOnError: false, displayMode: true }));
  document.querySelectorAll("[data-tex]").forEach(e => katex.render(e.dataset.tex, e, { throwOnError: false }));
  const BLUE = "#2166AC", ORANGE = "#C55A11", PURPLE = "#7B3294";

  const pair = (v, c) => `\\begin{pmatrix}\\textcolor{${c[0]}}{\\bm ${v}_1}&\\textcolor{${c[1]}}{\\bm ${v}_2}\\end{pmatrix}`;
  function write() {
    const s = sys(), re = S.which === "real";
    document.body.dataset.which = S.which;
    $("k-real").setAttribute("aria-pressed", re); $("k-complex").setAttribute("aria-pressed", !re);
    $("angle").textContent = num(Math.acos(Math.min(1, Math.abs(dot(S.c1, S.c2)) / len(S.c1) / len(S.c2))) / rad, 0) + "°";
    if (!re) {
      $("a-name").textContent = s.a > 1e-9 ? "Growth" : "Decay"; $("a-val").textContent = num(s.a); $("b-val").textContent = num(s.b);
      $("kappa").textContent = num(Lin.aspect(s.B));
    }
    const c = re ? [PURPLE, PURPLE] : [BLUE, ORANGE], core = re ? [[s.l1, 0], [0, s.l2]] : [[s.a, -s.b], [s.b, s.a]];
    tex($("sym"), re ? `M=${pair("v", c)}\\begin{pmatrix}\\lambda_1&0\\\\0&\\lambda_2\\end{pmatrix}${pair("v", c)}^{-1}` : `M=${pair("w", c)}\\begin{pmatrix}a&-b\\\\b&a\\end{pmatrix}${pair("w", c)}^{-1}`);
    tex($("eq"), `${tmat(s.M)}=${tmat(s.B, c)}${tmat(core)}${tmat(s.B, c)}^{-1}`);
  }

  /* ---------- the plane ---------- */
  const P = new Plane($("plane"), { name: "Flow field, with two draggable vectors", axes: [["z", "1"], ["z", "2"]], system: sys });
  const look = {
    real: { cl: ["hot", "hot"], letter: "v", say: ["First eigenvector", "Second eigenvector"] },
    complex: { cl: ["min", "maj"], letter: "w", say: ["Imaginary part of the eigenvector", "Real part of the eigenvector"] }
  };
  const area = P.poly("under", "area"), lines = [0, 1].map(() => P.poly("under", "eigline")), ellipse = P.poly("under", "ellipse");
  const axes = [0, 1].map(() => P.poly("under", "axes2")), equal = [0, 1].map(() => P.poly("under", "equal2"));
  const arrows = [0, 1].map(() => P.arrow("arrows", "hot")), arrowEls = [...P.g.arrows.childNodes];
  const tags = [0, 1].map(i => P.tag("v", String(i + 1), "hot")), tagEls = [...P.g.over.childNodes];
  const grips = [0, 1].map(i => P.handle("", "hot", () => S["c" + (i + 1)], setC(i + 1))), gripEls = P.handles.map(h => h.e);
  const path = P.poly("path", "traj"), start = P.dot("path", "start", 6);
  const setZ = v => { S.z0 = clampLen(v, .05, 3.2); dirty = true; };
  const zGrip = P.handle("Starting state", "ink", () => S.z0, setZ), zEl = P.handles[2].e;
  const now = P.dot("handles", "now", 6.5), nowEl = P.g.handles.lastChild;
  const pivot = P.dot("over", "pivot", 5), pivotEl = P.g.over.lastChild;
  const turnGrip = P.handle("Direction of the equal-length pair", "hot", middle, setTurn), turnEl = P.handles[3].e;
  const both = v => [[-v[0], -v[1]], v];

  P.draw = () => {
    const s = sys(), re = S.which === "real", u = [S.c1, S.c2], L = look[S.which];
    u.forEach((v, i) => lines[i](re ? both(polar(9, angle(v))) : []));
    const [m, M] = Lin.slide(S.c1, S.c2, Lin.perpPhase(S.c1, S.c2)), e = Lin.slide(m, M, Math.PI / 4), round = len(M) / len(m) < 1.01;
    area(re || S.traj ? [] : [[0, 0], S.c1, [S.c1[0] + S.c2[0], S.c1[1] + S.c2[1]], S.c2, [0, 0]]);
    ellipse(re ? [] : Array.from({ length: 145 }, (_, i) => { const f = i * 2.5 * rad; return [0, 1].map(j => Math.cos(f) * m[j] + Math.sin(f) * M[j]); }));
    [m, M].forEach((v, i) => axes[i](!re && !round && $("g-axes").checked ? both(v) : []));         // a circle has no special axes
    e.forEach((v, i) => equal[i](!re && !round && $("g-equal").checked ? both(v) : []));
    const p = u.map(v => P.px(v)), near = Math.max(0, 40 - Math.hypot(p[0][0] - p[1][0], p[0][1] - p[1][1])) / 2;
    const side = Lin.det(s.B) < 0 ? -1 : 1;                                                        // labels of neighboring tips move apart
    u.forEach((v, i) => {
      arrowEls[i].setAttribute("class", "arrow " + L.cl[i]); arrows[i](v);
      tagEls[i].setAttribute("class", "lab " + L.cl[i]); tagEls[i].firstChild.textContent = L.letter; tags[i](v, near * side * (i ? 1 : -1));
      gripEls[i].setAttribute("class", "handle " + L.cl[i]); gripEls[i].setAttribute("aria-label", L.say[i]); grips[i]();
    });
    pivotEl.style.display = turnEl.style.display = !re && S.tie === "equal" && !glide ? "" : "none"; pivot(middle()); turnGrip();
    for (const n of [...P.g.path.childNodes, zEl, nowEl]) n.style.display = S.traj ? "" : "none";
    P.host.classList.toggle("pick", S.traj);
    if (S.traj) {
      const pts = [];
      for (let i = 0; i <= N; i++) { const q = app(Lin.prop(s, i * TMAX / N), S.z0); pts.push(q); if (len(q) > 12) break; }
      path(pts); start(S.z0); zGrip(); now(app(Lin.prop(s, S.t), S.z0));
    }
  };
  P.svg.addEventListener("click", ev => {             // click the field to start there
    if (!S.traj || ev.target.closest(".handle")) return;
    const r = P.svg.getBoundingClientRect();
    setZ(P.un([ev.clientX - r.left, ev.clientY - r.top])); S.t = 0;
  });

  /* ---------- eigenvalues ---------- */
  const ctl = [];
  function slider(host, id, html, name, min, max, step, key, ends) {
    const d = document.createElement("div");
    d.className = "slider hot";
    d.innerHTML = `<label for="${id}">${html}</label><output for="${id}"></output><input type="range" id="${id}" min="${min}" max="${max}" step="${step}" aria-label="${name}">` + (ends ? "<div class=\"ends\"><span>decays</span><span>0</span><span>grows</span></div>" : "");
    host.appendChild(d);
    const i = d.querySelector("input"), o = d.querySelector("output");
    i.addEventListener("input", () => { S[key] = +i.value; touch(); });
    ctl.push(() => { if (+i.value !== S[key]) i.value = S[key]; o.textContent = num(S[key]); });
  }
  for (const j of [1, 2]) slider($("e-real"), "l" + j, `<i>λ</i><sub>${j}</sub>`, "Eigenvalue " + j, -2, 2, .05, "l" + j, true);
  const dial = new Dial($("e-complex"), () => S.ang, (d, snap) => {
    if (snap && Math.abs(d - 90) < 2.5) d = 90;
    if (d < -90) d = 178;                             // b > 0, as in the note: λ stays in the upper half
    S.ang = Math.max(2, Math.min(178, d)); touch();
  });
  ctl.push(dial.update);
  slider($("e-complex"), "mod", "Modulus |<i>λ</i>|", "Modulus of the eigenvalue", .1, 2, .01, "mod");

  /* ---------- the trajectory in time ---------- */
  const setT = t => { S.t = t; S.playing = false; timeDirty = true; words(); };
  const T1 = new TimePlot($("t-std"), "Coordinates in the standard basis against time", ["ink", "gray"], setT);
  const T2 = new TimePlot($("t-own"), "Coordinates in the basis of the matrix against time", ["c1", "c2"], setT);
  const T3 = new TimePlot($("t-len"), "Gain against time: the length of the state divided by its starting length", ["band", "ink"], setT);
  const TR = new TimePlot($("t-race"), "Stretch rate and decay rate against time, both divided by b", ["gray", "ink"], setT, { cap: 40 });
  /* The race of Section 3.3. In the rotatized basis the state only turns, so with x = R(bt) x(0) and J the quarter turn,
   * the stretch rate divided by b is the logarithmic growth of |Wx|, which is (Wx).(WJx) / |Wx|^2. */
  const stretch = (s, x0, t) => {
    const c = Math.cos(s.b * t), n = Math.sin(s.b * t), x = [c * x0[0] - n * x0[1], n * x0[0] + c * x0[1]], z = app(s.B, x);
    return dot(z, app(s.B, [-x[1], x[0]])) / dot(z, z);
  };
  const NR = 1600;
  let race = null;
  function drawRace(s, x0) {
    const d = -s.a / s.b, st = Array.from({ length: NR + 1 }, (_, i) => stretch(s, x0, i * TMAX / NR)), turns = [];
    for (let i = 1; i <= NR && i * TMAX / NR <= Math.PI / s.b; i++) {                              // where the length turns around, in the first half turn
      const p = st[i - 1] - d, q = st[i] - d;
      if (p * q < 0) turns.push((i - 1 + p / (p - q)) * TMAX / NR);
    }
    race = { st, d, turns };
    TR.draw([st.map(() => d), st], false, 0);
    $("decay-key").innerHTML = s.a > 1e-9 ? "−<i>a</i>/<i>b</i>" : "decay";
  }
  const dotted = P => x => race && S.which === "complex" ? race.turns.map(t => `<path class="turnline" d="M${x(t)},${P.t}V${P.b}"/>`).join("") : "";
  T3.decor = dotted(T3);
  TR.decor = (x, y) => `<path class="ahead" d="M${x(0)},${y(race.d)}L${race.st.map((v, i) => x(i * TMAX / NR).toFixed(1) + "," + y(Math.max(v, race.d)).toFixed(1)).join("L")}L${x(TMAX)},${y(race.d)}Z"/>` + dotted(TR)(x);
  function plots() {
    const s = sys(), z1 = [], z2 = [], x1 = [], x2 = [], L = [], G = [], x0 = app(s.Bi, S.z0), l0 = len(S.z0), re = S.which === "real";
    for (let i = 0; i <= N; i++) {
      const t = i * TMAX / N, x = app(Lin.coreProp(s, t), x0), z = app(s.B, x);
      z1.push(z[0]); z2.push(z[1]); x1.push(x[0]); x2.push(x[1]); L.push(len(z) / l0); G.push(Lin.singular(Lin.prop(s, t))[0]);
    }
    for (const T of [T1, T2, T3]) T.cap = Lin.growthRate(s) > 1e-9 ? 6 : 40;                      // cut off only what grows forever
    if (!re) drawRace(s, x0);
    T1.draw([z1, z2]); T2.draw([x1, x2]); T3.draw([G, L], true, 1);
    const p = Lin.peak(s), r = Lin.growthRate(s);
    let say = r > 1e-9 ? "Unstable: states grow without limit."
      : p.gain < 1.0005 ? "No state grows, so there is no amplification."
      : `Largest gain ${num(p.gain)}` + (p.t < Infinity ? ` at time ${num(p.t)}${re ? "" : ` (<i>bt</i> = ${num(p.t * s.b / rad, 0)}°)`}.` : ", reached only at late times.");
    if (!re && r <= 1e-9) {
      const k = Lin.aspect(s.B);
      const K = (k - 1 / k) / 2, d = Math.abs(s.a) / s.b;
      say += ` The fastest stretch, <span class="nb"><i>K</i> = ½(<i>κ</i> − 1/<i>κ</i>) = ${num(K)}</span>, ${K > d ? "beats" : "does not beat"} the decay, <span class="nb">|<i>a</i>|/<i>b</i> = ${num(d)}</span>.`;
    }
    $("say").innerHTML = "Click the field to choose the start. " + say;
    $("best").disabled = !(p.gain > 1.0005 && p.gain < Infinity);
  }
  function mark() {
    const s = sys(), x = app(Lin.coreProp(s, S.t), app(s.Bi, S.z0)), z = app(s.B, x);
    T1.at(S.t, z); T2.at(S.t, x); T3.at(S.t, [Lin.singular(Lin.prop(s, S.t))[0], len(z) / len(S.z0)]);
    if (S.which === "complex") TR.at(S.t, [race.d, stretch(s, app(s.Bi, S.z0), S.t)]);
    now(z); $("time").value = S.t; $("time-out").textContent = num(S.t, 1);
  }

  /* ---------- the phase, shown when the trajectory is hidden ---------- */
  const PD = (() => {
    const C = 105, R = 72, s = svg("svg", { viewBox: "0 0 210 210", class: "dial" }, $("phase-dial"));
    const at = (r, d) => [C + r * Math.cos(d * rad), C - r * Math.sin(d * rad)], set = (e, p, x = "cx", y = "cy") => { e.setAttribute(x, p[0]); e.setAttribute(y, p[1]); };
    const marks = svg("g", {}, s);
    for (let d = 0; d < 180; d += 45) svg("path", { class: d % 90 ? "equal2" : "axes2", d: `M${at(R, d)}L${at(R, d + 180)}` }, marks);
    svg("circle", { cx: C, cy: C, r: R, class: "pring" }, s);
    const hit = svg("circle", { cx: C, cy: C, r: R, class: "ringhit" }, s);
    for (const d of [0, 90, 180, 270]) { const p = at(R + 19, d), t = svg("text", { x: p[0], y: p[1] + 5, class: "dt", "text-anchor": "middle" }, s); t.textContent = d + "°"; }
    const arc = svg("path", { class: "parc" }, s), spoke = svg("line", { x1: C, y1: C, class: "pspoke" }, s), dot = svg("circle", { r: 7, class: "ink" }, s);
    const h = svg("circle", { r: 20, class: "handle ink", tabindex: 0, role: "slider", "aria-label": "Phase of the eigenvector, in degrees", "aria-valuemin": 0, "aria-valuemax": 360 }, s);
    let on = false;
    const move = ev => {
      const b = s.getBoundingClientRect(), k = 210 / b.width;
      let d = Math.atan2(C - (ev.clientY - b.top) * k, (ev.clientX - b.left) * k - C) / rad;
      const near = 45 * Math.round(d / 45); if (Math.abs(d - near) < 2.5) d = near;               // settle on the marked phases
      setPhase(d);
    };
    for (const e of [h, hit]) {
      e.addEventListener("pointerdown", ev => { if (ev.button) return; stopSpin(); untie(); on = true; e.setPointerCapture(ev.pointerId); h.focus({ preventScroll: true }); move(ev); ev.preventDefault(); });
      e.addEventListener("pointermove", ev => { if (on) move(ev); });
      for (const k of ["pointerup", "pointercancel", "lostpointercapture"]) e.addEventListener(k, () => { on = false; });
    }
    h.addEventListener("keydown", ev => {
      const d = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[ev.key];
      if (d) { ev.preventDefault(); stopSpin(); untie(); setPhase(phase + d * (ev.shiftKey ? 15 : 3)); }
    });
    return round => {
      const p = at(R, phase), e = at(24, phase);
      for (const x of [dot, h]) set(x, p);
      set(spoke, p, "x2", "y2");
      arc.setAttribute("d", phase < .5 ? "" : `M${C},${C}L${C + 24},${C}A24,24 0 ${phase > 180 ? 1 : 0} 0 ${e}Z`);
      marks.style.display = round ? "none" : "";
      h.setAttribute("aria-valuenow", Math.round(phase));
    };
  })();
  const T4 = new TimePlot($("p-len"), "Squared lengths of the imaginary and real parts against the phase", ["sum", "min", "maj"], d => { stopSpin(); untie(); setPhase(d); },
    { T: 360, xticks: [0, 90, 180, 270, 360], unit: "°", xname: "", top: 1 });
  function phasePanel() {
    findHome();
    const [m, M] = home, a = len(m) ** 2, b = len(M) ** 2, im = [], re = [];                      // normalized, so that the two add to 1
    for (let i = 0; i <= 180; i++) { const c = Math.cos(2 * i * rad) ** 2, l = (a * c + b * (1 - c)) / (a + b); im.push(l); re.push(1 - l); }
    T4.draw([im.map(() => 1), im, re], true);
    const x = len(S.c1) ** 2, y = len(S.c2) ** 2;
    T4.at(phase, [1, x / (x + y), y / (x + y)]);
    PD(b / a < 1.02);
  }

  /* ---------- buttons ---------- */
  const on = (id, f) => $(id).addEventListener("click", f);
  function words() {
    $("play").textContent = S.playing ? "Pause" : "Play";
    $("flow").textContent = S.flow ? "Freeze the flow" : "Animate the flow";
    const re = S.which === "real";
    $("add").textContent = !S.traj ? "Show a trajectory" : re ? "Hide the trajectory" : "Show the phase";
    for (const [id, k] of [["to-axes", "axes"], ["to-equal", "equal"]]) { $(id).setAttribute("aria-pressed", S.tie === k); $(id).textContent = S.tie !== k ? "Tie vectors" : S.traj ? "Untie the vectors" : "Tied"; }
    $("tied").hidden = !S.tie; $("untied").hidden = !!S.tie; dirty = true;
    $("tied").textContent = S.tie === "axes" ? "The vectors are tied to the axes of the ellipse. Drag a tip to change its length or to turn them both."
      : "The vectors are tied to equal lengths. Drag a tip to open or close the pair, or the purple point to turn it.";
    $("f-std").hidden = !re && S.basis !== "std"; $("f-own").hidden = !re && S.basis !== "own";
    for (const b of document.querySelectorAll("[data-basis]")) b.setAttribute("aria-pressed", b.dataset.basis === S.basis);
    $("spin").textContent = spin ? "Stop" : "Rotate";
    $("add").setAttribute("aria-expanded", S.traj); $("trajectory").hidden = !S.traj;
    $("phase").hidden = S.traj;
    document.body.classList.toggle("phased", !S.traj && !re);
  }
  const kind = k => () => { settle(); spin = false; if (k === "real") S.tie = null; S.which = k; words(); touch(); };
  on("k-real", kind("real")); on("k-complex", kind("complex"));
  on("add", () => { spin = false; settle(); S.traj = !S.traj; S.t = 0; words(); dirty = true; });
  for (const b of document.querySelectorAll("[data-basis]")) b.addEventListener("click", () => {
    S.basis = b.dataset.basis; words();
    $("f-" + S.basis).querySelector(`[data-basis=${S.basis}]`).focus({ preventScroll: true });     // the button that was pressed is hidden now
  });
  on("flow", () => { S.flow = !S.flow; words(); });
  on("play", () => { S.playing = !S.playing; if (S.playing && S.t >= TMAX) S.t = 0; words(); });
  on("best", () => { const s = sys(), p = Lin.peak(s); setZ(Lin.bestInput(Lin.prop(s, Math.min(p.t, 200)))); S.t = 0; });
  $("time").addEventListener("input", e => setT(+e.target.value));
  on("to-axes", () => setTie("axes")); on("to-equal", () => setTie("equal"));
  on("spin", () => { untie(); spin = !spin; words(); });
  for (const id of ["g-axes", "g-equal"]) $(id).addEventListener("change", () => { dirty = true; });
  const real = (r1, a1, r2, a2, l1, l2) => () => { moved(); S.c1 = polar(r1, a1 * rad); S.c2 = polar(r2, a2 * rad); S.l1 = l1; S.l2 = l2; touch(); };
  on("r-perp", real(1.6, 8, 1.6, 98, -.4, -1.4)); on("r-close", real(1.7, 14, 1.7, 42, -.4, -1.4)); on("r-saddle", real(1.6, 8, 1.6, 62, .6, -1));
  /* Aspect ratio k, major axis at 45 degrees, pair at the phase f from the axes. */
  const spiral = (k, f, mod, ang) => () => {
    moved(); const M = polar(1.75, 45 * rad);
    [S.c1, S.c2] = Lin.slide([M[1] / k, -M[0] / k], M, (S.tie === "axes" ? 0 : S.tie === "equal" ? 45 : f) * rad); S.mod = mod; S.ang = ang; touch();
  };
  on("c-circle", spiral(1, 0, 1.12, 116.6)); on("c-three", spiral(3, 20, Math.hypot(.5, 1), 180 - Math.atan(2) / rad)); on("c-grow", spiral(2, 20, 1, 80));
  words();

  addEventListener("resize", () => { dirty = true; });

  /* ---------- clock ---------- */
  let last = 0;
  function frame(ms) {
    const dt = Math.min(.05, (ms - last) / 1000 || 0); last = ms;
    if (glide) {
      const g = glide; g.s = Math.min(1, g.s + dt / .9);
      setPhase(g.from + g.by * g.s * g.s * (3 - 2 * g.s));
      if (g.s >= 1) glide = null;
    }
    if (spin) setPhase(phase + dt * 45);              // a full turn takes 8 seconds
    const changed = dirty;
    if (dirty) { dirty = false; write(); ctl.forEach(f => f()); if (S.traj) plots(); else if (S.which === "complex") phasePanel(); P.draw(); timeDirty = true; }
    if (S.traj) {
      if (S.playing) { S.t += dt * 1.1; if (S.t > TMAX) S.t = 0; timeDirty = true; }
      if (timeDirty) { timeDirty = false; mark(); }
    }
    if (P.visible && (S.flow || changed)) P.flow(S.flow ? dt : 0);
    requestAnimationFrame(frame);
  }
  window.explorer = { S, sys, touch };               // handy in the console
  requestAnimationFrame(frame);
}
