// Port of ASCII Lab "01 · Clownfish & anemone" (https://github.com/sapozhkov/ascii-lab-public)
// Original: Copyright (c) 2026 Aleksandr Sapozhkov, MIT License (see LICENSE-ascii-lab.txt).
// Translated from Python/NumPy to plain JavaScript for real-time browser rendering.

// Turns the 3D scene into a grid of characters (glyph id + colour per cell), then paints it to a canvas.
(function (Aq) {
  const { TAU, clamp, ease, rgb } = Aq.m;
  const G = Aq.G, FX = Aq.FX, KIND = Aq.KIND, gid = Aq.gid, reef = Aq.reef;
  const RAMP = "$QB%8&0#@oauenjzt[]{}<>rcvx+=1il!;:,";           // heaviest letters first
  const RAMP_G = Array.from(RAMP).map(gid);
  const CAM_D = 7.0;
  const PIVOT = [0.05, -0.55, 0.40], ORBIT = 0.24, TILT = 0.22;
  const MOTE_INK = [0.50, 0.92, 1.0], PREY_INK = [1.0, 0.84, 0.42], GLOW_INK = [0.80, 1.0, 0.97];
  const FILL_G = Array.from(".::;;ioo08").map(gid);
  const ARM_R_EXPORT = 0.043;

  const S = Aq.R = {};     // render state: sizes and buffers
  let anemone = null, waterSet = null;

  // Cell size: on landscape screens about 60 rows; on portrait (phones) about 56..90 columns so text stays readable.
  // `dpr` keeps cells at least ~6.5 CSS px wide so UI text never turns into dust on a small screen.
  function resize(W, H, dpr = 1, opts = {}) {
    S.W = W; S.H = H;
    if (opts.cols) {                                                // fixed column count (used by the icon page)
      S.CW = W / opts.cols; S.CH = S.CW * 1.5;
    } else if (H > W * 1.1) {                                              // portrait
      const cols = clamp(Math.round(W / dpr / 7), 56, 90);
      S.CW = W / cols; S.CH = S.CW * 1.5;
    } else {
      S.CH = Math.max(12, Math.round(H / 60 / 2) * 2, Math.round(9.75 * dpr)); S.CW = S.CH * 2 / 3;
    }
    S.cols = Math.floor(W / S.CW); S.rows = Math.floor(H / S.CH);
    const N = S.cols * S.rows;
    S.chars = new Int16Array(N); S.ink = new Float32Array(N * 3); S.owner = new Uint8Array(N); S.zbuf = new Float32Array(N);
    S.scale = Math.min(0.54 * H, 0.66 * W); S.mid = 0.5 * H;
    waterSet = reef.makeWater(S.cols, S.rows);
    if (!anemone) anemone = new Aq.Anemone(reef.WEED);
    S.anemone = anemone;
  }

  const setInk = (i, c, k = 1) => { S.ink[i * 3] = c[0] * k; S.ink[i * 3 + 1] = c[1] * k; S.ink[i * 3 + 2] = c[2] * k; };

  // ---- camera ----
  const cam = { swing: 0, tilt: 0, cs: 1, ss: 0, ct: 1, st: 0, cx: 0, cy: 0, cz: 0, scale: 1, on: false };
  const _v = [0, 0, 0], _p = [0, 0, 0];
  function view(x, y, z) {
    if (!cam.on) { _v[0] = x; _v[1] = y; _v[2] = z; return _v; }
    x -= PIVOT[0]; y -= PIVOT[1]; z -= PIVOT[2];
    const x1 = cam.cs * x + cam.ss * z, z1 = -cam.ss * x + cam.cs * z;            // rot_y(swing)
    const y2 = cam.ct * y - cam.st * z1, z2 = cam.st * y + cam.ct * z1;           // rot_x(tilt)
    _v[0] = x1 + PIVOT[0]; _v[1] = y2 + PIVOT[1]; _v[2] = z2 + PIVOT[2];
    return _v;
  }
  function proj(x, y, z) {                                                         // already in view space
    const shrink = cam.scale * CAM_D / (CAM_D + z);
    _p[0] = S.W / 2 + shrink * (x - cam.cx); _p[1] = S.mid - shrink * (y - cam.cy); _p[2] = shrink;
    return _p;
  }
  const viewProj = (x, y, z) => { const v = view(x, y, z); return proj(v[0], v[1], v[2]); };

  // ---- the frame ----
  const PROF = Aq.prof = {};
  const mark = (name, t0) => { if (Aq.profOn) PROF[name] = (PROF[name] || 0) * 0.9 + (performance.now() - t0) * 0.1; };
  function grid(t) {
    let t0 = performance.now();
    const { cols, rows, CW, CH, chars, ink, owner, zbuf, W, H } = S;
    chars.fill(0); ink.fill(0); owner.fill(0); zbuf.fill(99);
    const st = Aq.swimmer(t);
    const ov = S.override;                                        // optional fixed camera {x,y,z,zoom,swing,tilt} (icon page)
    const camX = ov ? ov.x : st.cam_x, camY = ov ? ov.y : 0.62 * st.cam_y - 0.10, lead = ov ? 0 : 0.11 * st.lead;
    let scale = S.scale * (ov ? ov.zoom : st.zoom), swing = 0, tilt = 0, aim = [camX + lead, camY, ov ? ov.z : st.cam_z];
    cam.on = FX.orbit || !!ov;
    if (ov) { swing = ov.swing || 0; tilt = ov.tilt || 0; }
    else if (FX.orbit) { swing = ORBIT * (camX - PIVOT[0]); tilt = -TILT * (camY - 0.15); }
    cam.cs = Math.cos(swing); cam.ss = Math.sin(swing); cam.ct = Math.cos(tilt); cam.st = Math.sin(tilt);
    const c0 = view(aim[0], aim[1], aim[2]).slice();
    cam.cx = c0[0]; cam.cy = c0[1]; cam.cz = c0[2];
    const near = view(camX, camY, ov ? ov.z : st.cam_z)[2];
    cam.scale = scale * Math.pow((CAM_D + near) / CAM_D, 0.85); scale = cam.scale;

    const decor = FX.decor !== false;
    if (decor) reef.water(waterSet, t, chars, ink, cols, rows, 1.0, [camX * scale / CW, camY * scale / CH]);
    mark('setup+water', t0); t0 = performance.now();
    const pts = Aq.fish(t);
    mark('fishGeom', t0); t0 = performance.now();
    if (decor) reef.sand(viewProj, chars, ink, cols, rows, CW, CH, camX, t);
    mark('sand', t0); t0 = performance.now();
    for (const [x, y, z, size, tone, seed] of (decor ? reef.CORALS : [])) {
      const p = viewProj(x, y, z), bx = p[0], by = p[1], shrink = p[2];
      if (bx > -300 && bx < W + 300) {
        const m = clamp(0.75 - 0.12 * z, 0.3, 0.7);
        reef.coral(S, bx, by, size * shrink, tone.map((q) => q * m), seed, t, 1.0);
      }
    }

    // fish points + rocks: z-buffered, the nearest point in a cell wins
    const put = (i, g, r, gc, b, kind, z) => {
      chars[i] = g; ink[i * 3] = r; ink[i * 3 + 1] = gc; ink[i * 3 + 2] = b; owner[i] = kind; zbuf[i] = z;
    };
    mark('corals', t0); t0 = performance.now();
    const N = pts.n;
    for (let i = 0; i < N; i++) {
      const v = view(pts.px[i], pts.py[i], pts.pz[i]);
      const z = v[2], p = proj(v[0], v[1], z);
      const c = Math.floor(p[0] / CW), r = Math.floor(p[1] / CH);
      if (c < 0 || c >= cols || r < 0 || r >= rows) continue;
      const idx = r * cols + c;
      if (z >= zbuf[idx]) continue;
      let g;
      if (pts.ray[i]) {
        const sx = p[0], sy = p[1];
        const q = view(pts.qx[i], pts.qy[i], pts.qz[i]), qp = proj(q[0], q[1], q[2]);
        g = reef.lineGlyph(qp[0] - sx, qp[1] - sy, CW, CH);
      } else {
        g = RAMP_G[clamp(Math.floor(Math.pow(1 - pts.lum[i], 1.3) * (RAMP.length - 1)), 0, RAMP.length - 1)];
      }
      put(idx, g, pts.col[i * 3], pts.col[i * 3 + 1], pts.col[i * 3 + 2], pts.kind[i], z);
    }
    mark('fishRaster', t0); t0 = performance.now();
    const RK = reef.ROCK;
    for (let ri = 0; ri < RK.ranges.length; ri++) {          // skip rocks that are wholly off-screen
      const rg = RK.ranges[ri];
      if (!decor && ri !== RK.ranges.length - 1) continue;   // icon: keep only the anemone's mound
      const cv = view(rg.c[0], rg.c[1], rg.c[2]), cp = proj(cv[0], cv[1], cv[2]);
      const rr = rg.rad * cp[2] * 1.2;
      if (cp[0] + rr < 0 || cp[0] - rr > W || cp[1] + rr < 0 || cp[1] - rr > H) continue;
      for (let i = rg.start; i < rg.end; i++) {
        const v = view(RK.p[i * 3], RK.p[i * 3 + 1], RK.p[i * 3 + 2]);
        const z = v[2], p = proj(v[0], v[1], z);
        const c = Math.floor(p[0] / CW), r = Math.floor(p[1] / CH);
        if (c < 0 || c >= cols || r < 0 || r >= rows) continue;
        const idx = r * cols + c;
        if (z >= zbuf[idx]) continue;
        const g = reef.ROCK_G[clamp(Math.floor(RK.lum[i] * reef.ROCK_G.length), 0, reef.ROCK_G.length - 1)];
        put(idx, g, RK.col[i * 3], RK.col[i * 3 + 1], RK.col[i * 3 + 2], KIND.BACK, z);
      }
    }

    mark('rocks', t0); t0 = performance.now();
    outline(t);
    mark('outline', t0); t0 = performance.now();
    anemone.at(t);
    mark('anemPhys', t0); t0 = performance.now();
    drawArms();
    mark('arms', t0); t0 = performance.now();
    if (FX.plankton) drawMotes(t);
    mark('motes', t0); t0 = performance.now();
    if (FX.shafts) reef.shafts(S, t, scale, camX + lead + 1.6 * swing, S.mid);
    mark('shafts', t0); t0 = performance.now();
    if (FX.prey) drawPrey(st, t);
    mark('prey', t0);
  }

  // where the fish's flank meets water, draw the edge in its own tone
  function outline(t) {
    const { cols, rows, chars, ink, owner } = S;
    const seed = Math.floor(t * 3);
    const own = (c, r) => (c < 0 || r < 0 || c >= cols || r >= rows ? 0 : owner[r * cols + c]);
    const edges = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      if (owner[i] !== KIND.FISH) continue;
      const up = own(c, r - 1) !== KIND.FISH, down = own(c, r + 1) !== KIND.FISH;
      const left = own(c - 1, r) !== KIND.FISH, right = own(c + 1, r) !== KIND.FISH;
      let e = gid("-");                                    // here & up & not fin: always true for fish cells
      if (down) e = gid("_");
      if (left) e = gid("(");
      if (left && up) e = gid("/");
      if (left && down) e = gid("\\");
      if (right && up) e = gid("\\");
      if (right && down) e = gid("/");
      // the original sets "-" only where the cell has open sky above it; otherwise no edge
      if (!(up || down || left || right)) continue;
      if (!up && e === gid("-")) continue;
      if (own(c, r - 1) === KIND.FIN || own(c, r + 1) === KIND.FIN || own(c - 1, r) === KIND.FIN || own(c + 1, r) === KIND.FIN) continue;
      const h = Math.sin(r * 12.9898 + c * 78.233 + seed * 37.719) * 43758.5453; if (h - Math.floor(h) <= 0.12) continue;   // soft, broken line
      edges.push(i, e);
    }
    for (let k = 0; k < edges.length; k += 2) {
      const i = edges[k]; chars[i] = edges[k + 1];
      for (let q = 0; q < 3; q++) ink[i * 3 + q] = ink[i * 3 + q] * 0.78 + 0.1;
    }
  }

  // every arm is a soft tube: a bright broken rim, a quiet fill lighter on the lit side, a pale tip.
  // Each sample point along the arm "stamps" its small disc into the grid and the nearest one wins per cell.
  let bestD = null, bestJ = null;
  function drawArms() {
    const { cols, rows, CW, CH, chars, ink, zbuf } = S;
    if (!bestD || bestD.length !== cols * rows) { bestD = new Float32Array(cols * rows).fill(9); bestJ = new Int16Array(cols * rows); }
    const A = anemone, ARMS = Aq.ARMS, FINE = Aq.FINE, NF = 56;
    const sx = new Float64Array(NF), sy = new Float64Array(NF), z = new Float64Array(NF), rad = new Float64Array(NF), gl = new Float64Array(NF), uu = new Float64Array(NF);
    const order = Array.from({ length: ARMS }, (_, i) => i);
    const meanZ = order.map((i) => { let s = 0; for (let f = 0; f < FINE; f += 4) s += view(A.line[(i * FINE + f) * 3], A.line[(i * FINE + f) * 3 + 1], A.line[(i * FINE + f) * 3 + 2])[2]; return s; });
    order.sort((a, b) => meanZ[b] - meanZ[a]);                                      // far first
    const touched = [];
    for (const i of order) {
      for (let f = 0; f < NF; f++) {
        const ft = f / (NF - 1) * (FINE - 1), lo = Math.min(Math.floor(ft), FINE - 2), w = ft - lo;
        const j0 = (i * FINE + lo) * 3, j1 = j0 + 3, L = A.line;
        const v = view(L[j0] * (1 - w) + L[j1] * w, L[j0 + 1] * (1 - w) + L[j1 + 1] * w, L[j0 + 2] * (1 - w) + L[j1 + 2] * w);
        z[f] = v[2]; const p = proj(v[0], v[1], v[2]);
        sx[f] = p[0]; sy[f] = p[1];
        rad[f] = (A.thick[lo] * (1 - w) + A.thick[lo + 1] * w) * p[2];
        gl[f] = A.lglow[i * FINE + lo] * (1 - w) + A.lglow[i * FINE + lo + 1] * w;
        uu[f] = f / (NF - 1);
      }
      touched.length = 0;
      for (let f = 0; f < NF; f++) {                                                 // stamp each sample's disc
        const rd = rad[f], inv = 1 / (rd * rd);
        const c0 = Math.max(Math.floor((sx[f] - rd) / CW), 0), c1 = Math.min(Math.floor((sx[f] + rd) / CW), cols - 1);
        const r0 = Math.max(Math.floor((sy[f] - rd) / CH), 0), r1 = Math.min(Math.floor((sy[f] + rd) / CH), rows - 1);
        for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
          const ox = (c + 0.5) * CW - sx[f], oy = (r + 0.5) * CH - sy[f], d2 = (ox * ox + oy * oy) * inv;
          if (d2 >= 1) continue;
          const idx = r * cols + c;
          if (bestD[idx] > 8) touched.push(idx);
          if (d2 < bestD[idx]) { bestD[idx] = d2; bestJ[idx] = f; }
        }
      }
      const depth = A.depth[i];
      for (const idx of touched) {
        const best = Math.sqrt(bestD[idx]), j = bestJ[idx];
        bestD[idx] = 9;
        if (!(z[j] < zbuf[idx])) continue;
        const c = idx % cols, r = (idx - c) / cols;
        const ox = (c + 0.5) * CW - sx[j], oy = (r + 0.5) * CH - sy[j];
        const tipness = ease((uu[j] - 0.30) / 0.62);
        const lit = clamp(0.5 - 0.5 * (ox * 0.8 + oy * 0.6) / Math.max(rad[j], 1), 0, 1);
        const rim = best > 0.70, broken = Math.sin(j * 0.9 + i * 2.1) > -0.86;
        const shine = gl[j] * (0.55 + 0.45 * depth) * (0.25 + 0.75 * tipness);
        const value = 0.14 + 0.24 * lit + 0.42 * tipness * tipness + 0.25 * shine;
        const g = rim ? reef.lineGlyph(-oy, ox, CW, CH) : FILL_G[clamp(Math.floor(value * 1.25 * FILL_G.length), 0, FILL_G.length - 1)];
        for (let q = 0; q < 3; q++) {
          const tone = (reef.STEM[q] * (1 - tipness) + reef.TIP[q] * tipness) * depth;
          let col = rim ? tone * (0.50 + 0.38 * lit + 0.22 * tipness) * (broken ? 1.0 : 0.45) : tone * (0.16 + 0.26 * lit + 0.5 * tipness * tipness);
          col = clamp(col + GLOW_INK[q] * shine * (rim ? 0.62 : 0.34), 0, 1);
          ink[idx * 3 + q] = col;
        }
        chars[idx] = g; zbuf[idx] = z[j];
      }
    }
  }

  // plankton: a dim speck that becomes a + and then a * as it lights up
  function drawMotes(t) {
    const { cols, rows, CW, CH, chars, ink, zbuf } = S;
    const A = anemone, MOTES = Aq.MOTES, W2 = G.W2;
    const items = [];
    const add = (x, y, z, glow) => {
      const v = view(x, y, z), p = proj(v[0], v[1], v[2]);
      const c = Math.floor(p[0] / CW), r = Math.floor(p[1] / CH);
      if (c < 0 || c >= cols || r < 0 || r >= rows) return;
      if (zbuf[r * cols + c] < 99) return;                 // only in open water
      items.push([glow, r * cols + c, c, r]);
    };
    for (let m = 0; m < MOTES.length; m++) {
      const q = MOTES[m];
      add(q[0] + A.off[m * 3] + 0.03 * Math.sin(W2 * t + q[2] * 9), q[1] + A.off[m * 3 + 1] + 0.03 * Math.sin(W2 * t + q[1] * 9), q[2] + A.off[m * 3 + 2] + 0.03 * Math.sin(W2 * t + q[0] * 9), A.lit[m]);
    }
    for (let k = 0; k < Aq.WAKE; k++) {
      const age = (A.now - A.born[k]) / Aq.WAKE_LIFE;
      if (age >= 0 && age < 1) add(A.wake[k * 3], A.wake[k * 3 + 1], A.wake[k * 3 + 2], Math.pow(1 - age, 1.4) * (0.75 + 0.25 * Math.sin(40 * age + k)));
    }
    items.sort((a, b) => a[0] - b[0]);                      // brightest drawn last
    for (const [lit, idx] of items) {
      chars[idx] = gid(lit > 0.55 ? "*" : lit > 0.18 ? "+" : ".");
      for (let q = 0; q < 3; q++) ink[idx * 3 + q] = clamp(MOTE_INK[q] * (0.16 + 0.84 * lit) + 0.5 * clamp(lit - 0.5, 0, 1), 0, 1);
    }
    for (const dc of [-1, 1]) for (const [lit, idx, c] of items) {                    // the brightest throw a short ray to each side
      if (lit > 0.6 && c + dc >= 0 && c + dc < cols && chars[idx + dc] === 0) {
        chars[idx + dc] = gid("-");
        for (let q = 0; q < 3; q++) ink[(idx + dc) * 3 + q] = MOTE_INK[q] * 0.5 * lit;
      }
    }
  }

  // the morsel: one bright warm letter with a whisker that flicks; when eaten, a few crumbs scatter
  function drawPrey(st, t) {
    const { cols, rows, CW, CH, chars, ink, zbuf } = S, T = Aq.TRACK;
    const loopT = ((t % G.LOOP) + G.LOOP) % G.LOOP;
    const putAt = (v3, glyph, tone) => {
      const v = view(v3[0], v3[1], v3[2]), p = proj(v[0], v[1], v[2]);
      const c = Math.floor(p[0] / CW), r = Math.floor(p[1] / CH);
      if (c >= 0 && c < cols && r >= 0 && r < rows && zbuf[r * cols + c] > v[2] - 0.05) {
        const i = r * cols + c; chars[i] = gid(glyph); for (let q = 0; q < 3; q++) ink[i * 3 + q] = clamp(PREY_INK[q] * tone, 0, 1);
      }
      return [c, r, v[2]];
    };
    if (st.food >= 0) {
      const tone = clamp(st.food / 0.8, 0, 1) * (0.85 + 0.15 * Math.sin(9.0 * t));
      const [c, r, vz] = putAt(st.prey, "@", 1.3 * tone);
      const flick = Math.floor(t * 5) % 2, seen = loopT - T.spot;
      const glint = seen >= 0 ? clamp(1 - seen / 0.6, 0, 1) : 0;
      const body = [[-1, 0, "8", 1.0], [1, 0, "8", 1.0], [-2, 0, "~-"[flick], 0.7], [2, 0, "-~"[flick], 0.7], [0, -1, "o", 0.8], [0, 1, "o", 0.6]];
      const rays = [[-1, -1, "\\", 1.0], [1, -1, "/", 1.0], [-1, 1, "/", 1.0], [1, 1, "\\", 1.0], [0, -2, "|", 0.9], [0, 2, "|", 0.9], [-3, 0, "-", 0.9], [3, 0, "-", 0.9]];
      const list = body.map((b) => [b, true]).concat(glint > 0 ? rays.map((b) => [b, false]) : []);
      for (const [[dc, dr, glyph, dim], isBody] of list) {
        const cc = c + dc, rr = r + dr;
        if (cc < 0 || cc >= cols || rr < 0 || rr >= rows || !(zbuf[rr * cols + cc] > vz - 0.05)) continue;
        const shine = isBody ? dim * tone * (1 + glint) : dim * glint, i = rr * cols + cc;
        chars[i] = gid(glyph); for (let q = 0; q < 3; q++) ink[i * 3 + q] = clamp(PREY_INK[q] * shine + 0.5 * glint, 0, 1);
      }
    }
    const since = loopT - T.bite;
    if (since >= 0 && since < 0.7) {
      for (let k = 0; k < 6; k++) {
        const way = [Math.cos(2.4 * k), Math.sin(2.4 * k) - 0.3, 0.4 * Math.sin(1.3 * k)], f = 0.16 * Math.pow(since, 0.6);
        putAt([T.biteAt[0] + way[0] * f, T.biteAt[1] + way[1] * f, T.biteAt[2] + way[2] * f], ".", 0.9 * (1 - since / 0.7));
      }
    }
  }

  // ---- painting ----
  let fontPx = 20, fontStr = "", baseY = 0;
  function setFont(ctx) {
    const fam = '"DejaVu Sans Mono", Menlo, Consolas, "SF Mono", "Liberation Mono", monospace';
    fontPx = S.CW / 0.602;
    ctx.font = `${fontPx}px ${fam}`;
    const w = ctx.measureText("M").width;
    if (w > 0) fontPx *= S.CW / w;
    fontStr = `${fontPx}px ${fam}`; ctx.font = fontStr;
    ctx.textBaseline = "alphabetic"; baseY = S.CH * 0.78;
  }

  function paint(ctx) {
    const { cols, rows, CW, CH, chars, ink } = S;
    ctx.font = fontStr;
    const cache = paint.cache || (paint.cache = new Map());
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const i = r * cols + c, g = chars[i];
      if (g <= 0) continue;
      const R = Math.round(clamp(ink[i * 3], 0, 1) * 31), Gc = Math.round(clamp(ink[i * 3 + 1], 0, 1) * 31), B = Math.round(clamp(ink[i * 3 + 2], 0, 1) * 31);
      const key = (R << 10) | (Gc << 5) | B;
      let s = cache.get(key);
      if (!s) { s = `rgb(${Math.round(R * 255 / 31)},${Math.round(Gc * 255 / 31)},${Math.round(B * 255 / 31)})`; cache.set(key, s); }
      ctx.fillStyle = s;
      ctx.fillText(String.fromCharCode(32 + g), c * CW, r * CH + baseY);
    }
  }

  // soft glow: the painted text is shrunk into a small canvas; CSS stretches it back (cheap bloom, GPU-scaled)
  function bloom(ctx, W, H) {
    const g = document.getElementById("g");
    if (!g) return;
    const w = Math.max(8, Math.ceil(W / 6)), h = Math.max(8, Math.ceil(H / 6));
    if (g.width !== w || g.height !== h) { g.width = w; g.height = h; }
    const gc = g.getContext("2d");
    gc.globalCompositeOperation = "copy"; gc.imageSmoothingEnabled = true; gc.imageSmoothingQuality = "high";
    gc.drawImage(ctx.canvas, 0, 0, w, h);
  }

  // scale the whole scene's light (used to calm the scene during breaks / menus)
  function dim(f) { if (f >= 0.999) return; const ink = S.ink; for (let i = 0; i < ink.length; i++) ink[i] *= f; }

  function count() { let n = 0; for (let i = 0; i < S.chars.length; i++) if (S.chars[i] > 0) n++; return n; }

  Aq.render = { resize, grid, paint, bloom, setFont, count, dim };
})(window.Aq = window.Aq || {});
