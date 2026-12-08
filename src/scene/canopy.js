// Forest canopy scene: you stand under the trees and look up through the crowns at the sun.
// Mood and subject are inspired by "Bird in the Canopy" from ASCII Lab (https://github.com/sapozhkov/ascii-lab-public),
// but this is a new, light implementation written from scratch (noise fields, no ray tracer, no code copied).
// It fills the same character grid as the aquarium (Aq.R), so the timer block, glow and dimming work unchanged.
(function (Aq) {
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const gid = (ch) => ch.charCodeAt(0) - 32;
  const RAMP = Array.from(".,:;-+ivtcrxjJXo0O8@").map(gid);       // light -> heavy
  const BARK = Array.from("|!I:l;1|").map(gid);

  // ---- value noise (seeded by integers, no tables) ----
  function hash2(ix, iy, seed) {
    let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 2246822519)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }
  function vnoise(x, y, seed) {
    const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
    const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
    const a = hash2(ix, iy, seed), b = hash2(ix + 1, iy, seed), c = hash2(ix, iy + 1, seed), d = hash2(ix + 1, iy + 1, seed);
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
  }
  function fbm(x, y, seed, oct) {
    let s = 0, a = 0.5, f = 1, n = 0;
    for (let i = 0; i < oct; i++) { s += a * vnoise(x * f, y * f, seed + i * 7); n += a; a *= 0.5; f *= 2.03; x += 17.3; }
    return s / n;
  }

  // ---- fixed layout ----
  const TRUNKS = [                                                  // fx: across the width; hw: half width; depth: 0 near .. 1 far
    { fx: 0.36, hw: 0.011, depth: 0.88 }, { fx: 0.66, hw: 0.012, depth: 0.84 }, { fx: 0.26, hw: 0.018, depth: 0.68 }, { fx: 0.76, hw: 0.019, depth: 0.64 },
    { fx: 0.14, hw: 0.028, depth: 0.40 }, { fx: 0.87, hw: 0.030, depth: 0.36 }, { fx: 0.03, hw: 0.045, depth: 0.05 }, { fx: 0.97, hw: 0.048, depth: 0.05 },
  ];
  const MOTES = Array.from({ length: 80 }, (_, i) => ({ bx: hash2(i, 1, 5), by: hash2(i, 2, 5), vy: 0.006 + 0.014 * hash2(i, 3, 5), ph: 6.28 * hash2(i, 4, 5), sw: 0.01 + 0.03 * hash2(i, 5, 5) }));
  const LEAVES = Array.from({ length: 7 }, (_, i) => ({ bx: hash2(i, 11, 9), vy: 0.012 + 0.012 * hash2(i, 12, 9), ph: 6.28 * hash2(i, 13, 9), sw: 0.06 + 0.07 * hash2(i, 14, 9), off: hash2(i, 15, 9) }));

  let fol = null, rim = null, tmp = null, size = 0;
  const mod1 = (v, m) => ((v % m) + m) % m;

  // sun and light shafts: shaft strength at a world position (x, y) at time t
  function sunAt(aw, t) { return [aw * (0.5 + 0.05 * Math.sin(t * 0.05)), 0.40 + 0.035 * Math.sin(t * 0.037 + 1.0)]; }
  function shaft(x, y, sx, sy, t) {
    const dx = x - sx, dy = y - sy, d = Math.hypot(dx, dy) + 1e-6;
    const ray = vnoise(dx / d * 2.4 + 11, dy / d * 2.4 + t * 0.05, 41);              // continuous around the sun: ~15 beams
    return sstep(0.46, 0.74, ray) * Math.exp(-d * 0.7);
  }

  function grid(t) {
    const S = Aq.R, { cols, rows, CW, CH } = S;
    const N = cols * rows;
    if (size !== N) { fol = new Float32Array(N); rim = new Float32Array(N); tmp = new Float32Array(N); size = N; }
    S.chars.fill(0); S.ink.fill(0); S.owner.fill(0); S.zbuf.fill(99);
    const unit = rows * CH, aw = cols * CW / unit;                                   // world: height = 1, width = aw
    const X = new Float32Array(cols), Y = new Float32Array(rows);
    for (let c = 0; c < cols; c++) X[c] = (c + 0.5) * CW / unit;
    for (let r = 0; r < rows; r++) Y[r] = (r + 0.5) / rows;
    const [sx, sy] = sunAt(aw, t);
    const wind = t * 0.018, sway = 0.02 * Math.sin(t * 0.21);
    const kw = clamp(aw / 1.5, 0.4, 1);                                              // narrow (portrait) screens: smaller sun and clearing

    // pass 1: foliage thickness (0 = open sky, 1 = dense crown)
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const x = X[c], y = Y[r], d = Math.hypot(x - sx, y - sy);
      let f = sstep(0.48, 0.62, fbm(x * 2.2 + wind, y * 2.2 + sway, 11, 4));
      const rn = vnoise((x - sx) / (d + 1e-6) * 1.9 + 5, (y - sy) / (d + 1e-6) * 1.9 + t * 0.03, 71);   // ragged edge: angle-dependent radius
      f *= sstep(0.06, 0.40, d / kw * (0.55 + 0.9 * rn));                                 // a clearing around the sun
      const ex = Math.hypot((x - aw / 2) / (aw / 2), (y - 0.5) / 0.5);
      f = Math.max(f, sstep(0.95, 1.4, ex) * 0.8);                                  // heavy crowns toward the corners
      f = clamp(f + 0.16 * (0.4 - y), 0, 1);                                        // denser overhead
      const crack = 1 - sstep(0, 0.03, Math.abs(fbm(x * 1.5 + 9.3 + wind * 0.5, y * 1.5 + 4.1, 23, 3) - 0.5));
      f *= 1 - 0.88 * crack * sstep(0.12, 0.3, d);                                   // slender gaps that let light through
      fol[r * cols + c] = f;
    }
    // pass 2: how close is open sky (soft box blur of 1 - fol) -> rim light on leaves next to gaps
    const R = 2;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      let s = 0, n = 0; for (let k = -R; k <= R; k++) { const cc = c + k; if (cc >= 0 && cc < cols) { s += 1 - fol[r * cols + cc]; n++; } }
      tmp[r * cols + c] = s / n;
    }
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      let s = 0, n = 0; for (let k = -R; k <= R; k++) { const rr = r + k; if (rr >= 0 && rr < rows) { s += tmp[rr * cols + c]; n++; } }
      rim[r * cols + c] = s / n;
    }

    // trunks sorted far -> near, with widths scaled for narrow screens
    const wk = clamp(aw / 1.8, 0.5, 1.25);
    const trunks = TRUNKS.map((k) => ({ xb: k.fx * aw, hw: k.hw * wk, depth: k.depth }));

    // pass 3: colour and glyph per cell
    const ink = S.ink, chars = S.chars;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const i = r * cols + c, x = X[c], y = Y[r];
      const dx = x - sx, dy = y - sy, d = Math.hypot(dx, dy), f = fol[i];
      const dk = d / kw, glow = Math.exp(-dk * 1.25) * 0.78 + Math.exp(-dk * dk / 0.016) * 1.3;
      const g1 = clamp(glow, 0, 1);
      // open sky: cool blue-grey that turns warm white toward the sun
      let sr = 58 + (255 - 58) * g1, sg = 100 + (248 - 100) * g1, sb = 112 + (220 - 112) * g1;
      // leaves: dark teal-green, lit yellow-green where they border the light
      const tex = vnoise(x * 16 + t * 0.12, y * 16, 31);
      const m1 = clamp(0.15 + 0.55 * tex, 0, 1) * (0.6 + 0.4 * f);
      let lr = 12 + 30 * m1, lg = 34 + 62 * m1, lb = 34 + 44 * m1;
      const lit = clamp(rim[i] * 1.7, 0, 1) * (0.5 + 0.5 * clamp(glow * 1.6, 0, 1)) * 0.9;
      lr += (190 - lr) * lit; lg += (218 - lg) * lit; lb += (108 - lb) * lit;
      let R_ = lr * f + sr * (1 - f), G_ = lg * f + sg * (1 - f), B_ = lb * f + sb * (1 - f);

      // mist (heavier low down) and light shafts through it
      const mist = clamp((fbm(x * 1.3 + t * 0.045, y * 1.8 - t * 0.02, 53, 3) - 0.35) * 1.8, 0, 1) * (0.3 + 0.6 * y);
      const sh = shaft(x, y, sx, sy, t) * (0.45 + 0.8 * mist + 0.3 * (1 - f)) * (1 - 0.45 * f);
      R_ += (118 - R_) * mist * 0.38 + 255 * sh * 0.65; G_ += (150 - G_) * mist * 0.38 + 240 * sh * 0.65; B_ += (155 - B_) * mist * 0.38 + 196 * sh * 0.65;

      let bark = -1;
      // trunks: converge upward (we look up), fade into the crowns, lit on the side facing the sun
      for (let k = 0; k < trunks.length; k++) {
        const T = trunks[k], a = sstep(0.3, 0.72, y) * (1 - 0.35 * T.depth);
        if (a <= 0) continue;
        const xc = aw * 0.5 + (T.xb - aw * 0.5) * (0.55 + 0.45 * y), hw = T.hw * (0.5 + 0.5 * y), u = (x - xc) / hw;
        if (u < -1 || u > 1) continue;
        const streak = vnoise(x * 46, y * 3.5, 61), face = clamp(u * (sx > xc ? 1 : -1), -1, 1);
        const edge = sstep(0.1, 1.0, face) * (0.35 + 0.65 * clamp(glow * 1.8, 0, 1));
        let tr = 16 + 14 * streak + 90 * edge, tg = 24 + 16 * streak + 105 * edge, tb = 24 + 12 * streak + 60 * edge;
        const fog = T.depth * 0.7;                                                   // distant trunks dissolve into the mist
        tr += (118 - tr) * fog; tg += (150 - tg) * fog; tb += (155 - tb) * fog;
        R_ += (tr - R_) * a; G_ += (tg - G_) * a; B_ += (tb - B_) * a;
        if (a > 0.5) bark = hash2(c, r, 67);
      }

      // vignette: dark edges
      const vg = 1 - 0.5 * sstep(0.6, 1.25, Math.hypot((x - aw / 2) / (aw / 2) * 0.9, (y - 0.5) * 1.15));
      R_ *= vg; G_ *= vg; B_ *= vg;

      const L = clamp((0.299 * R_ + 0.587 * G_ + 0.114 * B_) / 255, 0, 1);
      if (L < 0.025) continue;
      let g;
      if (bark >= 0) g = BARK[Math.floor(bark * BARK.length) % BARK.length];
      else g = RAMP[clamp(Math.floor(Math.pow(L * 1.12, 0.82) * (RAMP.length - 1) + (tex - 0.5) * 2.2 * (0.4 + f)), 0, RAMP.length - 1)];
      chars[i] = g; ink[i * 3] = clamp(R_ / 255, 0, 1); ink[i * 3 + 1] = clamp(G_ / 255, 0, 1); ink[i * 3 + 2] = clamp(B_ / 255, 0, 1);
    }

    // Dust in the beams and a few leaves drifting down (positions are plain functions of time: nothing to catch up).
    // Both only change the COLOUR of the cell and keep its glyph; a small glyph such as "." drawn over a dense "8" looks like a black hole.
    const lighten = (x, y, r, g, b, k) => {
      const c = Math.floor(x * unit / CW), rr = Math.floor(y * rows);
      if (c < 0 || c >= cols || rr < 0 || rr >= rows) return;
      const i = rr * cols + c;
      if (chars[i] <= 0) chars[i] = gid("+");
      ink[i * 3] = clamp(ink[i * 3] * (1 - k) + r * k, 0, 1); ink[i * 3 + 1] = clamp(ink[i * 3 + 1] * (1 - k) + g * k, 0, 1); ink[i * 3 + 2] = clamp(ink[i * 3 + 2] * (1 - k) + b * k, 0, 1);
    };
    for (const m of MOTES) {
      const y = mod1(m.by - m.vy * t, 1), x = m.bx * aw + m.sw * Math.sin(t * 0.4 + m.ph) * 3;
      const b = clamp(0.12 + 1.6 * shaft(x, y, sx, sy, t), 0, 1) * (0.6 + 0.4 * Math.sin(t * 1.3 + m.ph));
      if (b > 0.14) lighten(x, y, 1.0, 0.95, 0.78, 0.65 * b);
    }
    for (const lf of LEAVES) {
      const y = mod1(lf.off + lf.vy * t, 1.2) - 0.1, x = (lf.bx * aw + lf.sw * Math.sin(t * 0.5 + lf.ph) * 2.2 + aw) % aw;
      const fade = sstep(-0.05, 0.1, y) * (1 - sstep(0.85, 1.05, y));
      if (fade > 0.05) lighten(x, y, 0.62, 0.74, 0.28, 0.75 * fade);                  // a soft olive speck, not a dark one
    }
  }

  Aq.canopy = { grid, name: "canopy" };
})(window.Aq = window.Aq || {});
