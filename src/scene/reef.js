// Port of ASCII Lab "01 · Clownfish & anemone" (https://github.com/sapozhkov/ascii-lab-public)
// Original: Copyright (c) 2026 Aleksandr Sapozhkov, MIT License (see LICENSE-ascii-lab.txt).
// Translated from Python/NumPy to plain JavaScript for real-time browser rendering.

// The static world around the fish: rocks, the anemone's mound, corals, sand, drifting specks, light shafts.
(function (Aq) {
  const { TAU, clamp, rng, rgb, mod } = Aq.m;
  const G = Aq.G;
  const LIGHT = Aq.LIGHT, KIND = Aq.KIND;
  const gid = (c) => c.charCodeAt(0) - 32;
  Aq.gid = gid;

  const STEM = rgb(112, 94, 160), TIP = rgb(186, 228, 236);
  const FLOOR = -1.42;
  const ROCKS = [[0.05, 0.42, 1.50, 0.44, 1.10, 0.5], [2.25, 0.80, 0.95, 0.80, 0.85, 1.0], [-3.3, 1.5, 0.8, 0.5, 0.7, 2.0],
                 [1.2, 2.9, 1.4, 0.9, 0.8, 3.0], [-1.2, 3.3, 1.1, 0.65, 0.7, 4.0], [4.6, 1.9, 0.9, 0.6, 0.7, 5.0], [-4.9, 0.4, 0.7, 0.45, 0.6, 6.0],
                 [-6.2, 1.8, 1.0, 0.6, 0.8, 7.0], [6.4, 0.6, 0.9, 0.5, 0.7, 8.0]];
  const CORALS = [[-2.25, FLOOR, 0.85, 0.34, rgb(236, 96, 132), 3], [-2.85, FLOOR, 0.45, 0.24, rgb(240, 150, 90), 8],
                  [2.60, FLOOR + 0.72, 1.25, 0.27, rgb(80, 200, 200), 5], [1.0, FLOOR, 2.3, 0.30, rgb(180, 110, 220), 12],
                  [-0.9, FLOOR + 0.5, 3.4, 0.30, rgb(236, 96, 132), 21], [4.3, FLOOR, 0.9, 0.25, rgb(240, 150, 90), 30],
                  [-4.6, FLOOR, 1.1, 0.30, rgb(80, 200, 200), 14], [5.8, FLOOR, 1.5, 0.28, rgb(236, 96, 132), 17]];
  const WEED = [0.05, -1.02, 0.40], MOUND = [1.10, 0.36, 0.80];
  const ROCK_G = Array.from(" . .:.:;:=+").map(gid);
  const unit = (x, y, z) => { const l = Math.max(Math.hypot(x, y, z), 1e-9); return [x / l, y / l, z / l]; };

  // static point cloud: rocks + the anemone's fleshy foot
  const ROCK = (() => {
    const pts = [], ranges = [];
    const push = (x, y, z, c, lum) => pts.push([x, y, z, c[0], c[1], c[2], lum]);
    for (const [cx, cz, rx, ry, rz, seed] of ROCKS) {
      const NT = 28, NP = 72; const startIdx = pts.length;
      for (let a = 0; a < NT; a++) {
        const th = 0.02 + (1.57 - 0.02) * a / (NT - 1);
        for (let b = 0; b < NP; b++) {
          const ph = TAU * b / NP;
          const lump = 1 + 0.10 * Math.sin(5 * ph + seed) * Math.sin(3 * th + seed) + 0.06 * Math.sin(11 * ph + 2 * seed);
          const n = [Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)];
          const un = unit(n[0] / rx, n[1] / ry, n[2] / rz);
          const lit = clamp(un[0] * LIGHT[0] + un[1] * LIGHT[1] + un[2] * LIGHT[2], 0, 1);
          const far = clamp(1.0 - (cz + 1.0) / 6.0, 0.35, 1.0);
          const k = (0.20 + 0.50 * lit) * far;
          push(cx + n[0] * lump * rx, FLOOR + n[1] * lump * ry, cz + n[2] * lump * rz, [0.408 * k, 0.455 * k, 0.588 * k], 0.05 + 0.75 * Math.pow(lit, 1.5));
        }
      }
      ranges.push({ start: startIdx, end: pts.length, c: [cx, FLOOR + ry * 0.5, cz], rad: Math.max(rx, ry, rz) * 1.15 });
    }
    const footStart = pts.length;
    for (let a = 0; a < 26; a++) {
      const th = 0.02 + (1.57 - 0.02) * a / 25;
      for (let b = 0; b < 80; b++) {
        const ph = TAU * b / 80;
        const n = [Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)];
        const un = unit(n[0] / MOUND[0], n[1] / MOUND[1], n[2] / MOUND[2]);
        const lit = clamp(un[0] * LIGHT[0] + un[1] * LIGHT[1] + un[2] * LIGHT[2], 0, 1);
        const k = 0.14 + 0.30 * lit;
        push(WEED[0] + n[0] * MOUND[0], WEED[1] + n[1] * MOUND[1] - 0.06, WEED[2] + n[2] * MOUND[2], [STEM[0] * k, STEM[1] * k, STEM[2] * k], 0.10 + 0.25 * lit);
      }
    }
    ranges.push({ start: footStart, end: pts.length, c: [WEED[0], WEED[1] + 0.3, WEED[2]], rad: 1.4 });
    const N = pts.length, o = { N, ranges, p: new Float32Array(N * 3), col: new Float32Array(N * 3), lum: new Float32Array(N) };
    pts.forEach((q, i) => { o.p.set(q.slice(0, 3), i * 3); o.col.set(q.slice(3, 6), i * 3); o.lum[i] = q[6]; });
    return o;
  })();

  // ---- water: specks that slide slower than the camera (parallax) ----
  function makeWater(cols, rows) {
    const R = rng(5), k = Math.max(1, cols * rows / 6480);
    const DOT = Array.from({ length: Math.round(150 * k) }, () => [R(), R(), R()]);
    const MOTE = Array.from({ length: Math.round(46 * k) }, () => [R(), R(), R(), R()]);
    return { DOT, MOTE };
  }
  function water(W, t, chars, ink, cols, rows, deep, slide) {
    for (const d of W.DOT) {
      const r = Math.floor(mod(d[1] * rows + 0.18 * t * (0.5 + d[2]) + slide[1] * 0.3, rows));
      const c = Math.floor(mod(d[0] * cols + 0.25 * Math.sin(0.4 * t + d[2] * 9) - slide[0] * 0.3, cols));
      const i = r * cols + c, k = (0.5 + 0.5 * d[2]) * deep;
      chars[i] = gid("."); ink[i * 3] = 64 / 255 * k; ink[i * 3 + 1] = 84 / 255 * k; ink[i * 3 + 2] = 112 / 255 * k;
    }
    for (const m of W.MOTE) {
      const r = Math.floor(mod(m[1] * rows - 0.3 * t * (0.4 + m[2]) + slide[1] * 0.55, rows));
      const c = Math.floor(mod(m[0] * cols + 0.8 * Math.sin(0.5 * t + m[3] * 20) - slide[0] * 0.55, cols));
      const tw = Math.sin(t * (1.0 + 2.0 * m[2]) + m[3] * 40), i = r * cols + c;
      const k = (0.5 + 0.5 * clamp(tw + 0.4, 0, 1)) * deep;
      chars[i] = gid(tw > 0.7 ? "*" : "+"); ink[i * 3] = 70 / 255 * k; ink[i * 3 + 1] = 118 / 255 * k; ink[i * 3 + 2] = 160 / 255 * k;
    }
  }

  // ---- sand ----
  const hash01 = (a, b) => { const v = Math.abs(Math.sin(a * 127.1 + b * 311.7) * 43758.5453); return v - Math.floor(v); };
  function sand(proj, chars, ink, cols, rows, CW, CH, camX, t) {
    const ox = Math.trunc(camX / 0.13);
    for (let a = -52; a < 53; a++) {
      const ix = a + ox;
      for (let iz = -12; iz < 42; iz++) {
        const h = hash01(ix, iz);
        let keep = h > 0.52;
        const x = ix * 0.13 + 0.09 * hash01(iz, ix), z = iz * 0.13 + 0.09 * h;
        const ripple = Math.sin(x * 4.2 + 1.6 * Math.sin(z * 2.1)) > 0.72;
        if (ripple && hash01(ix + 7, iz) > 0.35) keep = true;
        if (!keep) continue;
        const y = FLOOR + 0.03 * Math.sin(x * 1.7 + z);
        const p = proj(x, y, z);
        const c = Math.floor(p[0] / CW), r = Math.floor(p[1] / CH);
        if (c < 0 || c >= cols || r < 0 || r >= rows) continue;
        let fade = clamp(1.0 - (z + 1.5) / 6.5, 0.15, 1.0);
        if (Aq.FX.shafts) {
          const net = Math.sin(x * 5.0 + 1.3 * Math.sin(z * 3.0 + G.W3 * t)) * Math.sin(z * 4.0 - G.W2 * t + x);
          fade *= 1 + 1.1 * Math.pow(clamp(net, 0, 1), 2);
        }
        const i = r * cols + c, k = (ripple ? 0.56 : 0.36) * fade;
        chars[i] = gid(ripple ? "~" : "."); ink[i * 3] = 168 / 255 * k; ink[i * 3 + 1] = 140 / 255 * k; ink[i * 3 + 2] = 98 / 255 * k;
      }
    }
  }

  // ---- corals: grown once as branching trees, drawn as pixel polylines ----
  const _corals = {};
  function coralShape(seed) {
    if (_corals[seed]) return _corals[seed];
    const R = rng(seed), twigs = [], buds = [];
    const grow = (x, y, ang, len, level) => {
      if (level === 0) { buds.push([x, y, R() < 0.6]); return; }
      const x1 = x + len * Math.sin(ang), y1 = y + len * Math.cos(ang);
      twigs.push([x, y, x1, y1, level]);
      const spread = 0.35 + 0.3 * R();
      grow(x1, y1, ang - spread, len * (0.62 + 0.2 * R()), level - 1);
      grow(x1, y1, ang + spread * (0.7 + 0.5 * R()), len * (0.62 + 0.2 * R()), level - 1);
      if (R() < 0.3) grow(x1, y1, ang + 0.1 * R.normal(), len * 0.6, level - 1);
    };
    grow(0, 0, 0, 1, 5);
    return (_corals[seed] = { twigs, buds });
  }
  function lineGlyph(dx, dy, CW, CH) {
    dx /= CW; dy /= CH;
    if (Math.abs(dy) > 2 * Math.abs(dx)) return gid("|");
    if (Math.abs(dx) > 2 * Math.abs(dy)) return gid("-");
    return dx * dy < 0 ? gid("/") : gid("\\");
  }
  function stroke(buf, pts, col, lastGlyph) {
    const { chars, ink, owner, cols, rows, CW, CH } = buf;
    for (let q = 0; q < pts.length - 1; q++) {
      const [x0, y0] = pts[q], [x1, y1] = pts[q + 1];
      const n = Math.floor(Math.max(Math.abs(x1 - x0) / CW, Math.abs(y1 - y0) / CH) * 1.6) + 2;
      const gl = lineGlyph(x1 - x0, y1 - y0, CW, CH);
      for (let k = 0; k < n; k++) {
        const f = k / (n - 1), c = Math.floor((x0 + (x1 - x0) * f) / CW), r = Math.floor((y0 + (y1 - y0) * f) / CH);
        if (c < 0 || c >= cols || r < 0 || r >= rows) continue;
        const i = r * cols + c; chars[i] = gl; ink[i * 3] = col[0]; ink[i * 3 + 1] = col[1]; ink[i * 3 + 2] = col[2]; owner[i] = KIND.BACK;
      }
    }
  }
  function coral(buf, x, y, size, col, seed, t, bend) {
    const { chars, ink, owner, cols, rows, CW, CH } = buf;
    const { twigs, buds } = coralShape(seed);
    const lean = (h) => bend * 0.06 * Math.sin(G.W1 * t + 0.7 * seed) * Math.pow(Math.max(h, 0), 1.5);
    for (const [x0, y0, x1, y1, level] of twigs) {
      const m = 0.55 + 0.1 * (5 - level);
      stroke(buf, [[x + size * (x0 + lean(y0)), y - size * y0], [x + size * (x1 + lean(y1)), y - size * y1]], col.map((c) => c * m));
    }
    for (const [bx, by, round] of buds) {
      const c = Math.floor((x + size * (bx + lean(by))) / CW), r = Math.floor((y - size * by) / CH);
      if (c >= 0 && c < cols && r >= 0 && r < rows) {
        const i = r * cols + c; chars[i] = gid(round ? "o" : "*");
        ink[i * 3] = Math.min(col[0] * 1.5, 1); ink[i * 3 + 1] = Math.min(col[1] * 1.5, 1); ink[i * 3 + 2] = Math.min(col[2] * 1.5, 1); owner[i] = KIND.BACK;
      }
    }
  }

  // ---- shafts: slanted beams of sunlight sway in the water; whatever is inside one is brighter ----
  const BEAMS = [-6.0, -4.9, -3.75, -2.6, -1.35, -0.2, 0.95, 2.1, 3.2, 4.3, 5.4, 6.5];
  function shafts(buf, t, scale, camX, midY) {
    const { chars, ink, cols, rows, CW, CH, W } = buf;
    const lit = new Float32Array(cols * rows);
    for (let r = 0; r < rows; r++) {
      const cy = (r + 0.5) * CH, depth = clamp(1.15 - 0.55 * cy / (rows * CH), 0.3, 1);
      for (let k = 0; k < BEAMS.length; k++) {
        const foot = W / 2 + 0.85 * scale * (BEAMS[k] + 0.22 * Math.sin(G.W1 * t + 1.7 * k) - camX);
        const lean = foot - 0.30 * (cy - midY);
        const wide = 60 * (CW / 12) + 22 * (CW / 12) * Math.sin(G.W2 * t + 2.3 * k);
        const amp = (0.65 + 0.35 * Math.sin(G.W3 * t + 1.1 * k)) * depth;
        const c0 = Math.max(0, Math.floor((lean - 3 * wide) / CW)), c1 = Math.min(cols - 1, Math.ceil((lean + 3 * wide) / CW));
        for (let c = c0; c <= c1; c++) { const d = ((c + 0.5) * CW - lean) / wide; lit[r * cols + c] += amp * Math.exp(-d * d); }
      }
    }
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const i = r * cols + c, l = lit[i], m = 1 + 0.42 * l;
      ink[i * 3] = Math.min(ink[i * 3] * m, 1); ink[i * 3 + 1] = Math.min(ink[i * 3 + 1] * m, 1); ink[i * 3 + 2] = Math.min(ink[i * 3 + 2] * m, 1);
      if (chars[i] === 0 && l > 0.30 && (r * 2 + c) % 5 === 0) {
        chars[i] = gid("/"); ink[i * 3] = 46 / 255 * l; ink[i * 3 + 1] = 84 / 255 * l; ink[i * 3 + 2] = 108 / 255 * l;
      }
    }
  }

  Aq.reef = { ROCK, ROCK_G, makeWater, water, sand, coral, shafts, lineGlyph, STEM, TIP, WEED, CORALS, FLOOR };
})(window.Aq = window.Aq || {});
