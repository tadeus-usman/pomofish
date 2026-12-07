// Port of ASCII Lab "01 · Clownfish & anemone" (https://github.com/sapozhkov/ascii-lab-public)
// Original: Copyright (c) 2026 Aleksandr Sapozhkov, MIT License (see LICENSE-ascii-lab.txt).
// Translated from Python/NumPy to plain JavaScript for real-time browser rendering.

(function (Aq) {
  const TAU = Math.PI * 2;
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  const ease = (x) => { x = clamp(x, 0, 1); return (3 - 2 * x) * x * x; };
  const mod = (a, n) => ((a % n) + n) % n;           // always non-negative, like numpy's %

  function interp(x, xs, ys) {                        // piecewise linear, clamped (np.interp)
    const n = xs.length;
    if (x <= xs[0]) return ys[0];
    if (x >= xs[n - 1]) return ys[n - 1];
    let i = 1; while (xs[i] < x) i++;
    return ys[i - 1] + (ys[i] - ys[i - 1]) * (x - xs[i - 1]) / (xs[i] - xs[i - 1]);
  }

  // np.gradient: x is either an array of positions or a constant spacing.
  function gradient(f, x) {
    const n = f.length, out = new Array(n);
    const X = typeof x === "number" ? (i) => i * x : (i) => x[i];
    out[0] = (f[1] - f[0]) / (X(1) - X(0));
    out[n - 1] = (f[n - 1] - f[n - 2]) / (X(n - 1) - X(n - 2));
    for (let i = 1; i < n - 1; i++) {
      const hs = X(i) - X(i - 1), hd = X(i + 1) - X(i);
      out[i] = (hs * hs * f[i + 1] + (hd * hd - hs * hs) * f[i] - hd * hd * f[i - 1]) / (hs * hd * (hd + hs));
    }
    return out;
  }

  function linspace(a, b, n) {
    const out = new Array(n);
    for (let i = 0; i < n; i++) out[i] = n === 1 ? a : a + (b - a) * i / (n - 1);
    return out;
  }

  // Small seeded random generator (mulberry32) so the scene is the same every run.
  function rng(seed) {
    let a = seed >>> 0;
    const f = () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    f.uniform = (lo, hi) => lo + (hi - lo) * f();
    f.int = (n) => Math.floor(f() * n);
    f.normal = (mu = 0, sd = 1) => mu + sd * Math.sqrt(-2 * Math.log(1 - f())) * Math.cos(TAU * f());
    return f;
  }

  const rgb = (r, g, b) => [r / 255, g / 255, b / 255];
  const norm3 = (x, y, z) => Math.sqrt(x * x + y * y + z * z);

  Aq.m = { TAU, clamp, ease, mod, interp, gradient, linspace, rng, rgb, norm3 };
})(window.Aq = window.Aq || {});
