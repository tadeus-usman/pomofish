// Port of ASCII Lab "01 · Clownfish & anemone" (https://github.com/sapozhkov/ascii-lab-public)
// Original: Copyright (c) 2026 Aleksandr Sapozhkov, MIT License (see LICENSE-ascii-lab.txt).
// Translated from Python/NumPy to plain JavaScript for real-time browser rendering.

// The fish: a procedural 3D body, fins and eyes as point clouds. Every frame the body is bent by a
// travelling wave, posed in the world, and handed to the renderer as points with colour + brightness.
(function (Aq) {
  const { TAU, clamp, ease, interp, gradient, linspace, rgb } = Aq.m;
  const G = Aq.G;

  const ORANGE = rgb(255, 122, 22), DEEP = rgb(238, 66, 18), FACE = rgb(255, 168, 52);
  const WHITE = rgb(250, 248, 240), DARK = rgb(84, 62, 112), RIM = rgb(205, 222, 255);
  const LIGHT = (() => { const l = [-0.45, 0.75, -0.48], n = Math.hypot(...l); return l.map((x) => x / n); })();
  const FISH = 1, FIN = 2;
  Aq.KIND = { FISH: 1, FIN: 2, WEED: 3, BACK: 4 };

  const PROFILE_S = [0.0, 0.03, 0.08, 0.16, 0.30, 0.45, 0.60, 0.75, 0.88, 0.96, 1.0];
  const PROFILE_H = [0.0, 0.075, 0.125, 0.175, 0.222, 0.238, 0.218, 0.165, 0.10, 0.078, 0.075];
  const PROFILE_SLOPE = gradient(PROFILE_H, PROFILE_S);
  const TAIL_ROOT = 0.53, SWIM_HZ = 0.95;
  const SWIM = Aq.SWIM = { effort: 1.0, turn: 0.0, phase: 0.0, hz: 0.95, t: 0.0, brake: 0.0 };

  const halfHeight = (s) => interp(s, PROFILE_S, PROFILE_H);
  const halfWidth = (s) => halfHeight(s) * (0.58 - 0.22 * s);

  // The body bends sideways as a wave from head to tail. `t` earlier than SWIM.t = lagging edge of a fin.
  function sway(s, t) {
    const beat = SWIM.phase - TAU * Math.min(SWIM.hz, 1.0) * (SWIM.t - t);
    const wave = (0.014 + 0.105 * s * s) * Math.sin(beat - 3.4 * s);
    return SWIM.effort * wave + SWIM.turn * (s - 0.25) * (s - 0.25) * Math.sign(s - 0.25);
  }

  function stripeKind(s, v) {          // 0 orange, 1 white, 2 dark border; v = height on flank
    const bulge = Math.exp(-Math.pow(v / 0.55, 2));
    const bands = [[0.215 + 0.035 * v * v, 0.335 + 0.02 * v * v],
                   [0.515 - 0.055 * bulge, 0.655 - 0.02 * bulge],
                   [0.905, 0.985]];
    let kind = 0;
    for (const [a, b] of bands) {
      if (s > a - 0.016 && s < b + 0.016) kind = 2;
      if (s > a && s < b) kind = 1;
    }
    return kind;
  }

  // ---- static body mesh (computed once) ----
  const NS = 200, NT = 80;
  const B = (() => {
    const N = NS * NT;
    const o = { N, si: new Uint16Array(N), y0: new Float32Array(N), w: new Float32Array(N), ct: new Float32Array(N),
      nx: new Float32Array(N), ny: new Float32Array(N), nz: new Float32Array(N), kind: new Uint8Array(N), col: new Float32Array(N * 3),
      s: linspace(0, 1, NS) };
    let i = 0;
    for (let a = 0; a < NS; a++) {
      const s = o.s[a], h = halfHeight(s), w = halfWidth(s), slope = interp(s, PROFILE_S, PROFILE_SLOPE);
      for (let b = 0; b < NT; b++, i++) {
        const th = TAU * b / NT, v = Math.sin(th), ct = Math.cos(th);
        o.si[i] = a; o.y0[i] = h * v; o.w[i] = w; o.ct[i] = ct;
        let nx = -slope * w, ny = w * v, nz = h * ct;
        const nl = Math.max(Math.hypot(nx, ny, nz), 1e-9);
        o.nx[i] = nx / nl; o.ny[i] = ny / nl; o.nz[i] = nz / nl;
        const kind = stripeKind(s, v); o.kind[i] = kind;
        const e = ease(v * 0.9);
        let c = [0, 1, 2].map((k) => ORANGE[k] * (1 - 0.5 * e) + DEEP[k] * 0.5 * e);
        if (s < 0.2) c = c.map((x, k) => x * 0.45 + FACE[k] * 0.55);
        if (kind === 1) c = WHITE; else if (kind === 2) c = DARK;
        o.col[i * 3] = c[0]; o.col[i * 3 + 1] = c[1]; o.col[i * 3 + 2] = c[2];
      }
    }
    return o;
  })();

  // ---- output point set ----
  const CAP = 70000;
  const out = {
    n: 0, px: new Float32Array(CAP), py: new Float32Array(CAP), pz: new Float32Array(CAP),
    qx: new Float32Array(CAP), qy: new Float32Array(CAP), qz: new Float32Array(CAP),
    col: new Float32Array(CAP * 3), lum: new Float32Array(CAP), kind: new Uint8Array(CAP), ray: new Uint8Array(CAP),
  };

  function fish(t) {
    const { place, yaw, pitch, st } = Aq.fishPose(t);
    Object.assign(SWIM, {
      effort: Math.min(0.5 + 1.25 * st.e, 2.0), turn: clamp(0.11 * st.spin, -0.2, 0.2), phase: st.phi, hz: st.hz, t,
      brake: clamp(1.6 * st.slowing, 0, 0.7) });

    // A bent spine is no longer than a straight one: walk along the wave and give each point the distance
    // it really covered along the body's axis (keeps the tail fin from looking stretched in a sprint).
    const along = linspace(0, 1.5, 76);
    const slope = gradient(along.map((s) => sway(s, t)), along);
    const reach = new Array(76); reach[0] = 0;
    for (let i = 1; i < 76; i++) reach[i] = reach[i - 1] + (along[1] - along[0]) / Math.sqrt(1 + slope[i] * slope[i]);
    const reachAt = (u) => { const f = clamp(u / 1.5, 0, 1) * 75, i = Math.min(Math.floor(f), 74); return reach[i] + (reach[i + 1] - reach[i]) * (f - i); };
    const bodyEnd = reachAt(0.98) - 0.45;
    const remap = (x) => (x > TAIL_ROOT ? bodyEnd + x - TAIL_ROOT : reachAt(x + 0.45) - 0.45);

    const cp = Math.cos(pitch), sp = Math.sin(pitch), cy = Math.cos(yaw), sy = Math.sin(yaw);
    let n = 0;
    // write a posed point into slot i of px/py/pz or qx/qy/qz
    const put = (X, Y, Z, x, y, z, i) => {
      x = remap(x);
      const x1 = cp * x - sp * y, y1 = sp * x + cp * y;
      X[i] = cy * x1 + sy * z + place[0]; Y[i] = y1 + place[1]; Z[i] = -sy * x1 + cy * z + place[2];
    };
    const vecPose = (x, y, z) => {      // rotation only (for normals)
      const x1 = cp * x - sp * y, y1 = sp * x + cp * y;
      return [cy * x1 + sy * z, y1, -sy * x1 + cy * z];
    };

    // body
    const sw = B.s.map((s) => sway(s, t));
    const xr = B.s.map((s) => s - 0.45);
    const facing = ease((-vecPose(-1, 0, 0)[2] - 0.35) / 0.45);
    const shineMul = (0.25 + 0.75 * facing) * (Aq.FX.glint ? 1 : 0);
    const sl = [LIGHT[0], LIGHT[1], LIGHT[2] - 1]; const sln = Math.hypot(...sl); sl[0] /= sln; sl[1] /= sln; sl[2] /= sln;
    const xrm = xr.map(remap);                      // the x remap depends only on the ring, so do it once per ring
    for (let i = 0; i < B.N; i++, n++) {
      const a = B.si[i];
      const x = xrm[a], y = B.y0[i], z = B.w[i] * B.ct[i] + sw[a];
      const x1 = cp * x - sp * y, y1 = sp * x + cp * y;
      const X = cy * x1 + sy * z + place[0], Y = y1 + place[1], Z = -sy * x1 + cy * z + place[2];
      out.px[n] = out.qx[n] = X; out.py[n] = out.qy[n] = Y; out.pz[n] = out.qz[n] = Z;
      // normal, rotated (no translation)
      const nx = B.nx[i], ny = B.ny[i], nz = B.nz[i];
      const n1 = cp * nx - sp * ny, n2 = sp * nx + cp * ny;
      const vx = cy * n1 + sy * nz, vy = n2, vz = -sy * n1 + cy * nz;
      const lit = clamp(vx * LIGHT[0] + vy * LIGHT[1] + vz * LIGHT[2], 0, 1);
      const sh = clamp(vx * sl[0] + vy * sl[1] + vz * sl[2], 0, 1);
      const shine = shineMul > 0 ? sh * sh * sh * sh * sh * sh * sh * sh * sh * sh * sh * sh * sh * sh * shineMul : 0;   // ^14
      const kind = B.kind[i];
      const lum = kind === 2 ? 0.42 : kind === 1 ? 0.86 + 0.14 * lit : 0.66 + 0.3 * lit;
      const mul = kind === 2 ? 1.0 : kind === 1 ? 0.82 + 0.18 * lit : 0.42 + 0.58 * lit;
      const add = kind !== 2 ? 0.75 * shine : 0;
      const c3 = n * 3;
      out.col[c3] = Math.min(1, B.col[i * 3] * mul + add); out.col[c3 + 1] = Math.min(1, B.col[i * 3 + 1] * mul + add); out.col[c3 + 2] = Math.min(1, B.col[i * 3 + 2] * mul + add);
      out.lum[n] = Math.min(1, lum + 0.3 * shine);
      out.kind[n] = FISH; out.ray[n] = 0;
    }

    // fins: each point is a position p and a nearby point q (to give the ray direction)
    const emit = (px, py, pz, qx, qy, qz, b, margin, rim) => {
      put(out.px, out.py, out.pz, px, py, pz, n);
      put(out.qx, out.qy, out.qz, qx, qy, qz, n);
      let c, lum;
      if (b > rim) { c = RIM; lum = 0.9; } else if (b > margin) { c = DARK; lum = 0.5; }
      else { c = [ORANGE[0] * 0.94 + FACE[0] * 0.06, ORANGE[1] * 0.94 + FACE[1] * 0.06, ORANGE[2] * 0.94 + FACE[2] * 0.06]; lum = 0.72 + 0.2 * b; }
      out.col[n * 3] = c[0] * 0.92; out.col[n * 3 + 1] = c[1] * 0.92; out.col[n * 3 + 2] = c[2] * 0.92;
      out.lum[n] = lum; out.kind[n] = FIN; out.ray[n] = 1; n++;
    };
    const R_ = 0.6;    // fin sampling scale (1 = reference density)
    const cnt = (k) => Math.max(8, Math.round(k * R_));

    // dorsal: spiny front lobe and soft rear lobe
    for (const [s0, s1, tall, lean] of [[0.25, 0.57, 0.15, 0.45], [0.53, 0.88, 0.125, 0.85]]) {
      const NA = cnt(110), NB = cnt(30);
      for (let ia = 0; ia < NA; ia++) {
        const a = ia / (NA - 1), s = s0 + (s1 - s0) * a;
        const reachv = tall * Math.pow(Math.sin(Math.PI * Math.pow(a, 0.8)), 0.8);
        const rx = s - 0.45, ry = halfHeight(s) * 0.93;
        const ox = lean * reachv, oy = reachv, on = Math.hypot(ox, oy);
        for (let ib = 0; ib < NB; ib++) {
          const b = ib / (NB - 1);
          const x = rx + ox * b, y = ry + oy * b;
          const z = sway(x + 0.45, t - 0.16 * b) + 0.05 * Math.pow(b, 1.5) * Math.sin(TAU * 1.1 * t - 8 * a - 3 * (s0 > 0.4 ? 1 : 0));
          emit(x, y, z, x + ox / on * 0.03, y + oy / on * 0.03, z, b, 0.84, 0.96);
        }
      }
    }
    // anal fin
    {
      const NA = cnt(80), NB = cnt(26);
      for (let ia = 0; ia < NA; ia++) {
        const a = ia / (NA - 1), s = 0.62 + 0.25 * a;
        const reachv = 0.135 * Math.pow(Math.sin(Math.PI * clamp(a * 0.9 + 0.1, 0, 1)), 0.6);
        const ox = 0.7 * reachv, oy = -reachv, on = Math.hypot(ox, oy);
        for (let ib = 0; ib < NB; ib++) {
          const b = ib / (NB - 1);
          const x = s - 0.45 + ox * b, y = -halfHeight(s) * 0.93 + oy * b;
          const z = sway(x + 0.45, t - 0.18 * b) + 0.045 * Math.pow(b, 1.5) * Math.sin(TAU * 1.1 * t - 7 * a + 1.0);
          emit(x, y, z, x + ox / on * 0.03, y + oy / on * 0.03, z, b, 0.72, 0.93);
        }
      }
    }
    // pelvic fins: a pair under the chest
    for (const side of [-1, 1]) {
      const NA = cnt(46), NB = cnt(26);
      for (let ia = 0; ia < NA; ia++) {
        const a = ia / (NA - 1), s = 0.37 + 0.09 * a;
        const reachv = 0.17 * (0.55 + 0.45 * Math.pow(Math.sin(Math.PI * a), 0.7));
        const ox = 0.55 * reachv, oy = -reachv, oz = side * 0.25 * reachv, on = Math.hypot(ox, oy, oz);
        for (let ib = 0; ib < NB; ib++) {
          const b = ib / (NB - 1);
          let x = s - 0.45 + ox * b, y = -halfHeight(s) * 0.9 + oy * b, z = side * 0.04 + oz * b;
          z += sway(s, t - 0.2 * b) + 0.04 * b * b * Math.sin(TAU * 0.8 * t + side + 2 * a);
          x += 0.05 * b * b * Math.sin(TAU * 0.8 * t + 1.5 + side);
          emit(x, y, z, x + ox / on * 0.03, y + oy / on * 0.03, z + oz / on * 0.03, b, 0.78, 2.0);
        }
      }
    }
    // tail: a rounded fan that carries the body wave further; a blade of fixed length that bends
    {
      const NA = cnt(110), NB = 46;
      const outs = linspace(0, 1, NB), here = outs.map((o) => 0.98 + 0.31 * o);
      const sv = here.map((h, j) => sway(h, t - 0.12 * outs[j]));
      const gr = gradient(sv, here);
      const turn = gr.map((g, j) => clamp(Math.atan(g * (1 + 0.3 * outs[j])), -0.95, 0.95));
      const step = outs[1] - outs[0];
      const far = [0], side = [0];
      for (let j = 1; j < NB; j++) { far.push(far[j - 1] + Math.cos(turn[j]) * step); side.push(side[j - 1] + Math.sin(turn[j]) * step); }
      const zRoot = sway(0.98, t);
      for (let ia = 0; ia < NA; ia++) {
        const a = -1 + 2 * ia / (NA - 1), phi = 0.95 * a, span = 0.31 * (1 - 0.13 * a * a);
        const cph = Math.cos(phi), sph = Math.sin(phi);
        for (let j = 0; j < NB; j++) {
          const b = j / (NB - 1), r = b * span;
          const x = TAIL_ROOT + span * cph * far[j], y = 0.075 * a * (1 - b) + r * sph;
          const z = zRoot + span * side[j] + 0.03 * b * b * Math.sin(TAU * SWIM_HZ * t - 4.2 + 2.5 * Math.abs(a));
          emit(x, y, z, x + cph * 0.03, y + sph * 0.03, z, b, 0.76, 0.94);
        }
      }
    }
    // pectorals beat like oars; only the tail pushes
    for (const side of [-1, 1]) {
      const NA = cnt(70), NB = cnt(36);
      const tucked = Math.min(SWIM.effort - 0.55, 1.0);
      const hinge = [0.375 - 0.45, -0.07, side * halfWidth(0.375) * 0.9];
      for (let ia = 0; ia < NA; ia++) {
        const a = -1 + 2 * ia / (NA - 1), phi = 0.8 * a, cph = Math.cos(phi), sph = Math.sin(phi);
        for (let ib = 0; ib < NB; ib++) {
          const b = ib / (NB - 1);
          const beat = TAU * G.PECT_HZ * t + (side > 0 ? 0 : 2.2) - 2.1 * b - 0.5 * Math.abs(a);
          const stroke = Math.sin(beat) + 0.25 * Math.sin(2 * beat + 0.6);
          const open = 0.72 - 0.20 * tucked + 0.55 * SWIM.brake + (0.48 - 0.14 * tucked) * stroke;
          const co = Math.cos(open), so = Math.sin(open);
          const ax = 0.72 * co, ay = -0.69 * co, az = side * so;          // axis = back*cos + outw*sin
          const rx = ax * cph + 0.69 * sph, ry = ay * cph + 0.72 * sph, rz = az * cph;
          const r = b * 0.21 * (1 - 0.12 * a * a);
          const x = hinge[0] + rx * r, y = hinge[1] + ry * r, z = hinge[2] + rz * r - side * 0.07 * b * b * Math.cos(beat);
          emit(x, y, z, x + rx * 0.03, y + ry * 0.03, z + rz * 0.03, b, 0.74, 0.93);
        }
      }
    }
    // eyes
    for (const side of [-1, 1]) {
      for (let iu = 0; iu < 9; iu++) {
        const u = iu / 8;
        for (let ik = 0; ik < 28; ik++) {
          const k = TAU * ik / 28, r = 0.041 * u;
          const s = 0.115 + r * Math.cos(k), y = 0.05 + r * Math.sin(k);
          const hs = halfHeight(s);
          const z = side * (halfWidth(s) * Math.sqrt(clamp(1 - Math.pow(y / hs, 2), 0.05, 1)) + 0.03) + sway(s, t);
          put(out.px, out.py, out.pz, s - 0.45, y, z, n);
          out.pz[n] -= 0.004;
          out.qx[n] = out.px[n]; out.qy[n] = out.py[n]; out.qz[n] = out.pz[n];
          let c = u < 0.6 ? rgb(58, 34, 30) : rgb(255, 190, 96);
          if (u > 0.15 && u < 0.42 && Math.abs(k - 2.2) < 0.45) c = rgb(235, 225, 215);
          out.col[n * 3] = c[0]; out.col[n * 3 + 1] = c[1]; out.col[n * 3 + 2] = c[2];
          out.lum[n] = u < 0.6 ? 0.62 : 0.72; out.kind[n] = FISH; out.ray[n] = 0; n++;
        }
      }
    }
    out.n = n;
    return out;
  }

  Aq.fish = fish; Aq.fishHalfWidth = halfWidth; Aq.LIGHT = LIGHT;
})(window.Aq = window.Aq || {});
