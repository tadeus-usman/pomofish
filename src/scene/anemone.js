// Port of ASCII Lab "01 · Clownfish & anemone" (https://github.com/sapozhkov/ascii-lab-public)
// Original: Copyright (c) 2026 Aleksandr Sapozhkov, MIT License (see LICENSE-ascii-lab.txt).
// Translated from Python/NumPy to plain JavaScript for real-time browser rendering.

// The anemone: every arm is a chain of nodes rooted on a mound. Each physics step:
//   1. water drags a node toward the local current (surge + the fish's wake); the arm also bends itself;
//   2. springiness pulls each node back to its rest place relative to its parent (strong near the root);
//   3. no node may be inside the fish: it is pushed out to the fish's skin;
//   4. links keep their length.
// The same object also holds the plankton motes and the wake sparks, because they react to the fish too.
(function (Aq) {
  const { TAU, clamp, ease, rng, rgb } = Aq.m;
  const G = Aq.G, STEP = Aq.STEP;

  const ARMS = 50, NODES = 14, WARM = 240;
  const R1 = rng(11);
  const ARM_LON = [], ARM_LAT = [], ARM_LEN = [], ARM_CURL = [];
  for (let i = 0; i < ARMS; i++) ARM_LON.push(R1() * TAU);
  for (let i = 0; i < ARMS; i++) ARM_LAT.push(0.06 + 1.12 * Math.pow(R1(), 1.15));
  for (let i = 0; i < ARMS; i++) ARM_LEN.push(0.60 + 0.42 * R1());
  for (let i = 0; i < ARMS; i++) ARM_CURL.push([R1.normal(0, 0.42), R1.normal(0, 0.42)]);
  const R2 = rng(31);
  const ARM_BEAT = [], ARM_PHASE = [];
  for (let i = 0; i < ARMS; i++) ARM_BEAT.push([4 + R2.int(5), 4 + R2.int(5)]);
  for (let i = 0; i < ARMS; i++) ARM_PHASE.push([R2() * TAU, R2() * TAU]);
  const ARM_BEND = 2.2, ARM_STIFF = [0.20, 2.2, 0.012], ARM_LIFE = 0.34;
  const MOUND = [1.10, 0.36, 0.80];
  const ARM_R = 0.043;
  const FISH_C = [0.08, 0.0, 0.0], FISH_R = [0.60, 0.30, 0.17];
  const MOTE_FADE = 1.6;
  const WAKE = 460, WAKE_RATE = 130.0, WAKE_LIFE = 2.6;
  const GLOW_FADE = 0.7, GLOW_RUN = 13.0;
  const FINE = 34;

  // plankton motes hang in the water everywhere the fish goes
  const R3 = rng(23);
  const MOTES = [];
  for (let i = 0; i < 300; i++) MOTES.push([R3.uniform(-3.0, 3.1), R3.uniform(-1.25, 1.0), R3.uniform(-1.7, 1.2)]);
  for (let i = 0; i < 170; i++) MOTES.push([R3.uniform(-1.9, 1.9), R3.uniform(-0.85, -0.10), R3.uniform(-1.55, -0.70)]);

  const unit3 = (v) => { const l = Math.max(Math.hypot(v[0], v[1], v[2]), 1e-9); return [v[0] / l, v[1] / l, v[2] / l]; };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

  class Anemone {
    constructor(centre) {
      this.centre = centre;
      const NN = ARMS * NODES * 3;
      this.rest = new Float64Array(NN);
      this.side = []; this.fore = []; this.back = [];
      this.u = Array.from({ length: NODES }, (_, i) => i / (NODES - 1));
      this.offset = new Float64Array(ARMS * (NODES - 1) * 3);
      this.link = new Float64Array(ARMS * (NODES - 1));
      for (let i = 0; i < ARMS; i++) {
        const lat = ARM_LAT[i], lon = ARM_LON[i];
        const nrm = [Math.sin(lat) * Math.cos(lon), Math.cos(lat), Math.sin(lat) * Math.sin(lon)];
        const root = [centre[0] + nrm[0] * MOUND[0], centre[1] + nrm[1] * MOUND[1], centre[2] + nrm[2] * MOUND[2]];
        let aim = [nrm[0] * 1.05, nrm[1] * 0.7 + 0.42, nrm[2] * 1.0];
        aim[1] = Math.max(aim[1], 0.30); aim = unit3(aim);
        const side = unit3(cross(aim, [0, 0, 1])), fore = cross(aim, side);
        this.side.push(side); this.fore.push(fore);
        this.back.push((root[2] - centre[2] + MOUND[2]) / (2 * MOUND[2]));
        const L = ARM_LEN[i], bend = [0, 1, 2].map((k) => side[k] * ARM_CURL[i][0] + fore[k] * ARM_CURL[i][1]);
        for (let n = 0; n < NODES; n++) {
          const u = this.u[n], c = ARM_BEND * (u * u - 0.55 * u * u * u);
          for (let k = 0; k < 3; k++) this.rest[(i * NODES + n) * 3 + k] = root[k] + L * (aim[k] * u + c * bend[k]);
          this.rest[(i * NODES + n) * 3 + 1] += 0.20 * L * u * u;
        }
        for (let n = 0; n < NODES - 1; n++) {
          let s2 = 0;
          for (let k = 0; k < 3; k++) {
            const d = this.rest[(i * NODES + n + 1) * 3 + k] - this.rest[(i * NODES + n) * 3 + k];
            this.offset[(i * (NODES - 1) + n) * 3 + k] = d; s2 += d * d;
          }
          this.link[i * (NODES - 1) + n] = Math.sqrt(s2);
        }
      }
      this.stiff = []; this.drag = [];
      for (let n = 1; n < NODES; n++) this.stiff.push(ARM_STIFF[0] * Math.pow(1 - this.u[n], ARM_STIFF[1]) + ARM_STIFF[2]);
      for (let n = 0; n < NODES; n++) this.drag.push(1.2 + 4.2 * Math.pow(this.u[n], 1.2));
      this.x = Float64Array.from(this.rest); this.v = new Float64Array(NN);
      this.glow = new Float64Array(ARMS * NODES);
      this.lit = new Float64Array(MOTES.length); this.off = new Float64Array(MOTES.length * 3);
      this.wake = new Float64Array(WAKE * 3); this.born = new Float64Array(WAKE).fill(-99);
      this.owed = 0; this.dice = rng(7); this.n = 0; this.now = 0;
      this.line = new Float64Array(ARMS * FINE * 3); this.lglow = new Float64Array(ARMS * FINE);
      this.depth = this.back.map((b) => clamp(1.1 - 0.7 * b, 0.30, 1.0));
      const uu = Array.from({ length: FINE }, (_, i) => i / (FINE - 1));
      this.thick = uu.map((u) => {
        if (u > 0.90) return (ARM_R + 0.006) * Math.sqrt(clamp(1 - Math.pow((u - 0.90) / 0.10, 2), 0, 1)) + 0.004;
        return ARM_R + 0.008 - 0.014 * u + 0.012 * Math.exp(-Math.pow((u - 0.86) / 0.08, 2));
      });
    }

    step() {
      const t = (this.n - WARM) * STEP;
      const fp = Aq.fishPose(t), place = fp.place, yaw = fp.yaw, roll = fp.pitch;
      const ep = Aq.fishPose(t - STEP).place;
      const dpl = [(place[0] - ep[0]) / STEP, (place[1] - ep[1]) / STEP, (place[2] - ep[2]) / STEP];
      const W1 = G.W1, W2 = G.W2, W3 = G.W3, LOOP = G.LOOP;
      const x = this.x, v = this.v;
      const touched = this._touched || (this._touched = new Uint8Array(ARMS * NODES)); touched.fill(0);
      // 1. water
      for (let i = 0; i < ARMS; i++) {
        for (let n = 1; n < NODES; n++) {
          const j = (i * NODES + n) * 3, xx = x[j], yy = x[j + 1], zz = x[j + 2];
          let fx = 0.62 * Math.sin(W1 * t - 1.3 * xx) + 0.16 * Math.sin(W3 * t + 2.0 * zz);
          let fy = 0.10 * Math.cos(W1 * t - 1.3 * xx);
          let fz = 0.08 * Math.cos(W2 * t + 3.0 * xx);
          const dx = xx - place[0], dy = yy - place[1], dz = zz - place[2];
          const near = Math.exp(-(dx * dx + dy * dy + dz * dz) / 0.10);
          fx += 0.9 * near * dpl[0]; fy += 0.9 * near * dpl[1]; fz += 0.9 * near * dpl[2];
          const u = this.u[n];
          const b0 = ARM_BEAT[i][0] * TAU / LOOP * t - 5.0 * u + ARM_PHASE[i][0];
          const b1 = ARM_BEAT[i][1] * TAU / LOOP * t - 5.0 * u + ARM_PHASE[i][1];
          const s0 = Math.sin(b0), s1 = 0.7 * Math.sin(b1), amp = ARM_LIFE * Math.pow(u, 0.7);
          const sd = this.side[i], fo = this.fore[i];
          fx += amp * (s0 * sd[0] + s1 * fo[0]); fy += amp * (s0 * sd[1] + s1 * fo[1]); fz += amp * (s0 * sd[2] + s1 * fo[2]);
          const d = this.drag[n] * STEP;
          v[j] += d * (fx - v[j]); v[j + 1] += d * (fy - v[j + 1]); v[j + 2] += d * (fz - v[j + 2]);
          x[j] += v[j] * STEP; x[j + 1] += v[j + 1] * STEP; x[j + 2] += v[j + 2] * STEP;
        }
        const j0 = i * NODES * 3; v[j0] = v[j0 + 1] = v[j0 + 2] = 0;
      }
      // 2-4. springiness, fish collision, fixed link lengths (two passes)
      const cyw = Math.cos(-yaw), syw = Math.sin(-yaw), crl = Math.cos(-roll), srl = Math.sin(-roll);
      const cy2 = Math.cos(yaw), sy2 = Math.sin(yaw), cr2 = Math.cos(roll), sr2 = Math.sin(roll);
      const RR = [FISH_R[0] + ARM_R, FISH_R[1] + ARM_R, FISH_R[2] + ARM_R];
      for (let pass = 0; pass < 2; pass++) {
        for (let i = 0; i < ARMS; i++) {
          for (let n = 1; n < NODES; n++) {
            const j = (i * NODES + n) * 3, jp = j - 3, o = (i * (NODES - 1) + n - 1) * 3, st = this.stiff[n - 1];
            for (let k = 0; k < 3; k++) x[j + k] += st * ((x[jp + k] + this.offset[o + k]) - x[j + k]);
            // into the fish's own frame (rot_y(-yaw) then rot_z(-roll)); there it is an egg
            const px = x[j] - place[0], py = x[j + 1] - place[1], pz = x[j + 2] - place[2];
            const ax = cyw * px + syw * pz, ay = py, az = -syw * px + cyw * pz;
            const lx = crl * ax - srl * ay, ly = srl * ax + crl * ay, lz = az;
            const ex = (lx - FISH_C[0]) / RR[0], ey = (ly - FISH_C[1]) / RR[1], ez = (lz - FISH_C[2]) / RR[2];
            const d = Math.hypot(ex, ey, ez);
            if (d < 1) {
              touched[i * NODES + n] = 1;
              const dd = Math.max(d, 1e-6);
              const ox = ex / dd * RR[0] + FISH_C[0], oy = ey / dd * RR[1] + FISH_C[1], oz = ez / dd * RR[2] + FISH_C[2];
              const bx = cr2 * ox - sr2 * oy, by = sr2 * ox + cr2 * oy, bz = oz;       // rot_z(out, roll)
              const wx = cy2 * bx + sy2 * bz + place[0], wy = by + place[1], wz = -sy2 * bx + cy2 * bz + place[2];   // rot_y(.., yaw)
              x[j] += 0.5 * (wx - x[j]); x[j + 1] += 0.5 * (wy - x[j + 1]); x[j + 2] += 0.5 * (wz - x[j + 2]);
            }
          }
          const j0 = i * NODES * 3;
          x[j0] = this.rest[j0]; x[j0 + 1] = this.rest[j0 + 1]; x[j0 + 2] = this.rest[j0 + 2];
          for (let n = 1; n < NODES; n++) {
            const j = (i * NODES + n) * 3, jp = j - 3, L = this.link[i * (NODES - 1) + n - 1];
            let dx = x[j] - x[jp], dy = x[j + 1] - x[jp + 1], dz = x[j + 2] - x[jp + 2];
            const l = Math.max(Math.hypot(dx, dy, dz), 1e-9);
            x[j] = x[jp] + dx / l * L; x[j + 1] = x[jp + 1] + dy / l * L; x[j + 2] = x[jp + 2] + dz / l * L;
          }
        }
      }
      // velocity from displacement, with a speed limit: water does not let an arm whip
      if (!this.xPrev) this.xPrev = new Float64Array(x.length);
      for (let q = 0; q < ARMS * NODES; q++) {
        const j = q * 3;
        let vx = (x[j] - this.xPrev[j]) / STEP * 0.985, vy = (x[j + 1] - this.xPrev[j + 1]) / STEP * 0.985, vz = (x[j + 2] - this.xPrev[j + 2]) / STEP * 0.985;
        const f = Math.min(1.0, 1.1 / Math.max(Math.hypot(vx, vy, vz), 1e-6));
        v[j] = vx * f; v[j + 1] = vy * f; v[j + 2] = vz * f;
      }
      for (let i = 0; i < ARMS; i++) { const j0 = i * NODES * 3; v[j0] = v[j0 + 1] = v[j0 + 2] = 0; }
      this.xPrev.set(x);
      // touch: an arm the fish has touched lights up; the light runs to the tip and fades
      const spd = Math.hypot(dpl[0], dpl[1], dpl[2]);
      const old = this._old || (this._old = new Float64Array(ARMS * NODES)); old.set(this.glow);
      const fade = Math.exp(-STEP / GLOW_FADE);
      for (let i = 0; i < ARMS; i++) {
        for (let n = 0; n < NODES; n++) {
          const q = i * NODES + n, j = q * 3;
          let g = old[q] * fade;
          if (n > 0) g += GLOW_RUN * STEP * (old[q - 1] * fade - g);
          const dx = x[j] - place[0], dy = x[j + 1] - place[1], dz = x[j + 2] - place[2];
          const rush = clamp((spd - 0.55) * 3.0, 0, 1) * Math.exp(-(dx * dx + dy * dy + dz * dz) / 0.16);
          this.glow[q] = Math.max(g, Math.max(touched[q] ? 1.0 : 0, 0.8 * rush));
        }
      }
      // plankton flash when the fish rushes by; its wake drags them along for a moment
      for (let m = 0; m < MOTES.length; m++) {
        const dx = MOTES[m][0] + this.off[m * 3] - place[0], dy = MOTES[m][1] + this.off[m * 3 + 1] - place[1], dz = MOTES[m][2] + this.off[m * 3 + 2] - place[2];
        const gap = dx * dx + dy * dy + dz * dz;
        const flash = clamp((spd - 0.42) * 2.4, 0, 1) * Math.exp(-gap / 0.22) + 0.35 * Math.exp(-gap / 0.03);
        this.lit[m] = Math.max(this.lit[m] * Math.exp(-STEP / MOTE_FADE), clamp(flash, 0, 1));
        const k = 0.55 * Math.exp(-gap / 0.10), dec = Math.exp(-STEP / 2.2);
        this.off[m * 3] = this.off[m * 3] * dec + k * (place[0] - ep[0]);
        this.off[m * 3 + 1] = this.off[m * 3 + 1] * dec + k * (place[1] - ep[1]);
        this.off[m * 3 + 2] = this.off[m * 3 + 2] * dec + k * (place[2] - ep[2]);
      }
      // sparks shed behind a fast tail; they stay where they were born
      this.owed += WAKE_RATE * clamp((spd - 0.50) / 0.30, 0, 1) * STEP;
      const hl = Math.max(Math.hypot(place[0] - ep[0], place[1] - ep[1], place[2] - ep[2]), 1e-9);
      const hd = [(place[0] - ep[0]) / hl, (place[1] - ep[1]) / hl, (place[2] - ep[2]) / hl];
      while (this.owed >= 1) {
        this.owed -= 1;
        const k = this.dice.int(WAKE), back = this.dice.uniform(0.30, 0.85);
        this.wake[k * 3] = place[0] - hd[0] * back + this.dice.normal(0, 0.07);
        this.wake[k * 3 + 1] = place[1] - hd[1] * back + this.dice.normal(0, 0.20);
        this.wake[k * 3 + 2] = place[2] - hd[2] * back + this.dice.normal(0, 0.16);
        this.born[k] = t;
      }
      for (let k = 0; k < WAKE; k++) this.wake[k * 3 + 1] += 0.04 * STEP;
      this.now = t; this.n++;
    }

    // advance the physics clock to time T (seconds), then build the smooth arm curves
    at(T) {
      if (this.n === 0) { this.xPrev = Float64Array.from(this.x); }
      const target = Math.round(T / STEP) + WARM;
      if (target - this.n > 900) this.n = target - WARM;            // away for a while (e.g. canopy scene): resume, do not catch up
      while (this.n < target) this.step();
      const x = this.x;
      const line = this.line, lglow = this.lglow;
      for (let i = 0; i < ARMS; i++) {
        for (let f = 0; f < FINE; f++) {
          const ft = f / (FINE - 1) * (NODES - 1), i0 = Math.min(Math.floor(ft), NODES - 2), fr = ft - i0;
          const c = (n) => clamp(n, 0, NODES - 1);
          const h00 = 2 * fr ** 3 - 3 * fr ** 2 + 1, h10 = fr ** 3 - 2 * fr ** 2 + fr, h01 = -2 * fr ** 3 + 3 * fr ** 2, h11 = fr ** 3 - fr ** 2;
          for (let k = 0; k < 3; k++) {
            const p0 = x[(i * NODES + i0) * 3 + k], p1 = x[(i * NODES + i0 + 1) * 3 + k];
            const m0 = (x[(i * NODES + c(i0 + 1)) * 3 + k] - x[(i * NODES + c(i0 - 1)) * 3 + k]) / 2;
            const m1 = (x[(i * NODES + c(i0 + 2)) * 3 + k] - p0) / 2;
            line[(i * FINE + f) * 3 + k] = h00 * p0 + h10 * m0 + h01 * p1 + h11 * m1;
          }
          lglow[i * FINE + f] = this.glow[i * NODES + i0] * (1 - fr) + this.glow[i * NODES + i0 + 1] * fr;
        }
      }
      return this;
    }
  }

  Aq.Anemone = Anemone;
  Aq.ARMS = ARMS; Aq.FINE = FINE; Aq.MOTES = MOTES; Aq.WAKE = WAKE; Aq.WAKE_LIFE = WAKE_LIFE;
})(window.Aq = window.Aq || {});
