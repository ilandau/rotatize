/* The mathematics of the site. Matrices are [[p, q], [r, s]], vectors are [x, y].
 *
 * A "system" is the matrix M of dz/dt = Mz, written in the basis that suits it:
 *   real:     M = B diag(l1, l2) B^-1            B = (v1, v2)
 *   complex:  M = B [[a, -b], [b, a]] B^-1       B = (w1, w2) = (Im u, Re u)
 */
"use strict";
const Lin = (() => {
  const mul = (A, B) => [0, 1].map(i => [0, 1].map(j => A[i][0] * B[0][j] + A[i][1] * B[1][j]));
  const app = (A, v) => [A[0][0] * v[0] + A[0][1] * v[1], A[1][0] * v[0] + A[1][1] * v[1]];
  const det = A => A[0][0] * A[1][1] - A[0][1] * A[1][0];
  const inv = A => { const d = det(A); return [[A[1][1] / d, -A[0][1] / d], [-A[1][0] / d, A[0][0] / d]]; };
  const cols = (u, v) => [[u[0], v[0]], [u[1], v[1]]];
  const col = (A, j) => [A[0][j], A[1][j]];
  const len = v => Math.hypot(v[0], v[1]);
  const dot = (u, v) => u[0] * v[0] + u[1] * v[1];
  const polar = (r, th) => [r * Math.cos(th), r * Math.sin(th)];

  /* Singular values of a 2x2 matrix, largest first. */
  function singular(A) {
    const f = A[0][0] ** 2 + A[0][1] ** 2 + A[1][0] ** 2 + A[1][1] ** 2, d = Math.abs(det(A));
    const p = Math.sqrt(f + 2 * d), q = Math.sqrt(Math.max(0, f - 2 * d));
    return [(p + q) / 2, (p - q) / 2];
  }
  /* The unit vector that A lengthens the most. */
  function bestInput(A) {
    const p = A[0][0] ** 2 + A[1][0] ** 2, s = A[0][1] ** 2 + A[1][1] ** 2;
    const q = A[0][0] * A[0][1] + A[1][0] * A[1][1];
    return polar(1, 0.5 * Math.atan2(2 * q, p - s));
  }

  /* The matrix in its own basis, and its propagator there. */
  const core = s => s.kind === "real" ? [[s.l1, 0], [0, s.l2]] : [[s.a, -s.b], [s.b, s.a]];
  function coreProp(s, t) {
    if (s.kind === "real") return [[Math.exp(s.l1 * t), 0], [0, Math.exp(s.l2 * t)]];
    const e = Math.exp(s.a * t), c = e * Math.cos(s.b * t), n = e * Math.sin(s.b * t);
    return [[c, -n], [n, c]];
  }
  function system(kind, c1, c2, p, q) {
    const s = { kind, B: cols(c1, c2) };
    if (kind === "real") { s.l1 = p; s.l2 = q; } else { s.a = p; s.b = q; }
    s.Bi = inv(s.B);
    s.M = mul(mul(s.B, core(s)), s.Bi);
    return s;
  }
  const prop = (s, t) => mul(mul(s.B, coreProp(s, t)), s.Bi);          // e^{Mt}
  const own = s => system(s.kind, [1, 0], [0, 1], s.kind === "real" ? s.l1 : s.a, s.kind === "real" ? s.l2 : s.b);
  const growthRate = s => s.kind === "real" ? Math.max(s.l1, s.l2) : s.a;

  /* Aspect ratio of the ellipse traced by cos(s) w1 + sin(s) w2. For two real unit
   * eigenvectors the same formula gives cot(angle / 2), their condition number. */
  const aspect = W => { const [p, q] = singular(W); return p / q; };

  /* Largest gain ||e^{Mt}|| over all starts and all times t >= 0, with its time. */
  function peak(s) {
    const g = growthRate(s);
    if (g > 1e-9) return { gain: Infinity, t: Infinity };
    const N = t => singular(prop(s, t))[0];
    let hi;
    if (s.kind === "complex") hi = Math.PI / 2 / Math.abs(s.b);          // never later than a quarter turn
    else {
      const slow = Math.min(-s.l1, -s.l2), fast = Math.max(-s.l1, -s.l2);
      if (fast < 1e-9) return { gain: 1, t: 0 };
      if (slow < 1e-9) return { gain: N(60 / fast), t: Infinity };       // approached, never reached
      hi = 40 / fast;
    }
    let bt = 0, bg = 1;
    const n = 400, grid = i => hi * 10 ** (-6 * (1 - i / n));             // evenly spaced in log t, to catch early peaks
    for (let i = 1; i <= n; i++) { const t = grid(i), v = N(t); if (v > bg + 1e-12) { bg = v; bt = t; } }
    if (!bt) return { gain: 1, t: 0 };
    let lo = bt / 1.05, up = Math.min(hi, bt * 1.05);
    for (let i = 0; i < 50; i++) {
      const p = lo + (up - lo) / 3, q = up - (up - lo) / 3;
      if (N(p) < N(q)) lo = p; else up = q;
    }
    bt = (lo + up) / 2;
    return { gain: N(bt), t: bt };
  }
  /* Largest instantaneous growth rate: top eigenvalue of (M + M^T)/2. */
  function reactivity(M) {
    return (M[0][0] + M[1][1]) / 2 + Math.hypot(M[0][0] - M[1][1], M[0][1] + M[1][0]) / 2;
  }

  /* Slide the pair (w1, w2) along its ellipse by the phase f (radians). */
  const slide = (w1, w2, f) => {
    const c = Math.cos(f), s = Math.sin(f);
    return [[c * w1[0] + s * w2[0], c * w1[1] + s * w2[1]], [c * w2[0] - s * w1[0], c * w2[1] - s * w1[1]]];
  };
  /* The slide that makes the pair perpendicular, with w2 the longer one. */
  const perpPhase = (w1, w2) => -0.5 * Math.atan2(2 * dot(w1, w2), dot(w2, w2) - dot(w1, w1));

  return { mul, app, det, inv, cols, col, len, dot, polar, singular, bestInput, coreProp, system,
    prop, own, growthRate, aspect, peak, reactivity, slide, perpPhase };
})();
if (typeof module !== "undefined") module.exports = Lin;
