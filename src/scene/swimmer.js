// Port of ASCII Lab "01 · Clownfish & anemone" (https://github.com/sapozhkov/ascii-lab-public)
// Original: Copyright (c) 2026 Aleksandr Sapozhkov, MIT License (see LICENSE-ascii-lab.txt).
// Translated from Python/NumPy to plain JavaScript for real-time browser rendering.

// The swimmer: nobody moves the fish along a curve. It has a heading, a speed and an effort.
// It turns toward the next mark of its round; the harder it tries, the faster its tail beats;
// each tail sweep pushes it forward; the water slows it again. The simulation runs once at
// start-up for three rounds and keeps the last one, so the loop closes smoothly.
(function (Aq) {
  const { TAU, clamp, ease, mod, gradient, linspace, norm3 } = Aq.m;

  const G = Aq.G = { LOOP: 22.0, W1: 0, W2: 0, W3: 0, PECT_HZ: 1.3 };
  const FPS = 30, STEP = 1 / 60;
  const FX = Aq.FX = { touch: true, plankton: true, shafts: true, glint: true, orbit: true, prey: true };

  //            x      y      z    effort rest near
  const ROUND = [
    [-0.50,  0.42,  0.02, 0.55, 0.0, 0.30], [-1.30,  0.14, -0.38, 0.65, 0.0, 0.34],
    [-1.72, -0.28, -0.80, 0.60, 0.0, 0.30], [-1.30, -0.58, -1.08, 0.80, 0.0, 0.30],
    [-0.70, -0.50, -1.14, 2.10, 0.0, 0.30], [ 0.30, -0.42, -1.10, 1.15, 0.0, 0.34],
    [ 1.50, -0.10, -0.60, 0.95, 0.0, 0.34], [ 1.85,  0.35,  0.10, 0.60, 0.0, 0.30],
    [ 1.25,  0.66,  0.62, 0.75, 0.0, 0.34], [ 0.16,  0.05,  0.27, 0.65, 0.0, 0.16],
    [ 0.04,  0.01,  0.10, 0.55, 0.0, 0.15], [ 0.22,  0.00,  0.04, 0.55, 0.0, 0.15],
    [ 0.30,  0.04,  0.24, 0.55, 0.25, 0.15]];
  const THRUST = 2.1, DRAG2 = 2.2, DRAG1 = 0.6;
  const PREY_SEEN = 2, PREY_MARK = 4;
  const PREY_FROM = [-0.02, -0.17, -1.14], PREY_DRIFT = [-0.020, -0.055, 0.0];
  const PREY_PAUSE = 0.55, PREY_BITE = 0.12, MOUTH = 0.45;
  const PREY_LOOK = 0.5, PREY_TURN = 2.6, PREY_WIDE = 0.36;
  const BAR = 2.0, BARS = 11, START_X = 1.05;

  function morsel(age) {
    return [PREY_FROM[0] + PREY_DRIFT[0] * age + 0.035 * Math.sin(2.3 * age),
            PREY_FROM[1] + PREY_DRIFT[1] * age,
            PREY_FROM[2] + PREY_DRIFT[2] * age + 0.02 * Math.sin(1.7 * age + 1.0)];
  }

  const TRACK = Aq.TRACK = {};

  function swimRound() {
    let p = ROUND[0].slice(0, 3);
    let a = Math.PI + 0.5, th = 0, v = 0, e = 0, phi = 0, k = 1, rest = 0;
    const log = [], homes = [];
    let circling = 0, food = -1, stare = 0;
    while (homes.length < 3 && log.length < 60 * 240) {
      const mark = rest > 0 ? ROUND[(k + 1) % ROUND.length] : ROUND[k];
      const hunting = FX.prey && k === PREY_MARK && food >= 0 && rest <= 0;
      food = food >= 0 ? food + STEP : food;
      const tgt = hunting ? morsel(food) : mark;
      const to = [tgt[0] - p[0], tgt[1] - p[1], tgt[2] - p[2]];
      const dist = norm3(to[0], to[1], to[2]);
      const ca = Math.cos(a), sa = Math.sin(a), cth = Math.cos(th), sth = Math.sin(th);
      const mouth = [p[0] + MOUTH * ca * cth, p[1] + MOUTH * sth, p[2] + MOUTH * sa * cth];
      let want;
      if (rest > 0) {
        rest -= STEP; want = 0;
        if (rest <= 0) k = (k + 1) % ROUND.length;
      } else {
        want = mark[3] * (mark[4] > 0 ? clamp(dist / 0.35, 0.5, 1) : 1);
        if (hunting && stare > 0) { stare -= STEP; want = 0.05; }
        const ahead = to[0] * ca + to[2] * sa;
        circling = dist < 3 * mark[5] ? circling + STEP : 0;
        let caught;
        if (hunting) { const m = morsel(food); caught = norm3(m[0] - mouth[0], m[1] - mouth[1], m[2] - mouth[2]) < PREY_BITE; }
        else caught = dist < mark[5];
        if (caught || (mark[4] > 0 && dist < 2.5 * mark[5] && ahead < 0) || circling > 1.4) {
          circling = 0;
          food = hunting ? -1 : (FX.prey && k === PREY_SEEN - 1 ? 0 : food);
          if (k === 0) homes.push(log.length);
          rest = mark[4];
          if (rest <= 0) {
            k = (k + 1) % ROUND.length;
            stare = FX.prey && k === PREY_MARK && food >= 0 ? PREY_PAUSE : 0;
          }
        }
      }
      const swing = mod(Math.atan2(to[2], to[0]) - a + Math.PI, TAU) - Math.PI;
      let eager = rest > 0 ? 0.35 : 0.5 + 2.4 * e;
      if (stare > 0) eager = Math.max(eager, 2.2);
      want *= 0.40 + 0.60 * Math.pow(Math.max(Math.cos(swing), 0), 2);
      a += clamp(swing * eager, -1.9, 1.9) * STEP;
      th += (0.8 * Math.asin(clamp(to[1] / Math.max(dist, 1e-6), -0.6, 0.6)) * (rest > 0 ? 0.25 : 1) - th) * 0.7 * eager * STEP;
      e += (want - e) * (want < e ? 2.2 : 1.1 + 2.2 * Math.max(want - 1.2, 0)) * STEP;
      const hz = 0.70 + 1.05 * e;
      phi += TAU * hz * STEP;
      const push = THRUST * e * (0.30 + 0.70 * Math.pow(Math.sin(phi - 0.9), 2));
      v += (push - DRAG2 * v * Math.abs(v) - DRAG1 * v) * STEP;
      const c2 = Math.cos(a), s2 = Math.sin(a), ct2 = Math.cos(th), st2 = Math.sin(th);
      p = [p[0] + v * STEP * c2 * ct2, p[1] + v * STEP * st2, p[2] + v * STEP * s2 * ct2];
      const pr = food >= 0 ? morsel(food) : p;
      log.push([p[0], p[1], p[2], a, th, v, e, phi, pr[0], pr[1], pr[2], food, k, stare > 0 ? 1 : 0]);
    }

    // keep the last full round, starting where the fish is above the anemone on its way home
    let lap = log.slice(homes[1], homes[2] + 1);
    let start = 0;
    for (let i = 0; i < lap.length - 1; i++) {
      if (lap[i][0] > START_X && lap[i + 1][0] <= START_X && Math.cos(lap[i][3]) < 0 && lap[i][1] > 0.2) { start = i; break; }
    }
    const last = lap[lap.length - 1], first = lap[0];
    const addMask = [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0];
    const turned = lap.slice(0, start + 1).map((r) => r.map((x, c) => x + (last[c] - first[c]) * addMask[c]));
    lap = lap.slice(start, lap.length - 1).concat(turned);

    const nl = lap.length;
    const LOOP = Math.abs((nl - 1) * STEP / (BARS * BAR) - 1) < 0.08 ? BARS * BAR : Math.round((nl - 1) * STEP * FPS) / FPS;
    G.LOOP = LOOP; G.W1 = 3 * TAU / LOOP; G.W2 = 4 * TAU / LOOP; G.W3 = 8 * TAU / LOOP;
    G.PECT_HZ = Math.round(1.3 * LOOP) / LOOP;

    const n = Math.round(LOOP / STEP);
    const staringRaw = [];
    const R = new Array(n + 1);
    for (let i = 0; i <= n; i++) {
      const at = i * (nl - 1) / n;
      const lo = clamp(Math.floor(at), 0, nl - 2), w = at - lo;
      const A = lap[lo], B = lap[lo + 1];
      R[i] = A.map((x, c) => x * (1 - w) + B[c] * w);
      staringRaw.push(A[13] > 0);
    }
    // close the loop: spread the remaining gap over the whole round
    const gap = R[n].map((x, c) => x - R[0][c]);
    gap[3] = mod(gap[3] + Math.PI, TAU) - Math.PI;
    gap[7] = gap[7] - TAU * Math.round(gap[7] / TAU);
    for (let c = 8; c < 14; c++) gap[c] = 0;
    for (let i = 0; i <= n; i++) for (let c = 0; c < 14; c++) R[i][c] -= (i / n) * gap[c];

    const col = (c) => R.map((r) => r[c]);
    const rate = (arr) => gradient(arr, STEP);
    const x = col(0), y = col(1), z = col(2), a_ = col(3), th_ = col(4), v_ = col(5), e_ = col(6), phi_ = col(7);
    const foodc = R.map((r) => (r[11] >= 0 ? r[11] : -1));
    let bite = -99, biteAt = [0, 0, 0];
    for (let i = 1; i <= n; i++) if (foodc[i] < 0 && foodc[i - 1] >= 0) { bite = i * STEP; biteAt = [R[i - 1][8], R[i - 1][9], R[i - 1][10]]; break; }
    const si = staringRaw.indexOf(true);
    TRACK.spot = si >= 0 ? si * STEP : -99;
    TRACK.bite = bite; TRACK.biteAt = biteAt;
    TRACK.n = n;
    TRACK.place = R.map((r) => [r[0], r[1], r[2]]);
    TRACK.prey = R.map((r) => [r[8], r[9], r[10]]);
    TRACK.food = foodc;
    TRACK.a = a_; TRACK.th = th_; TRACK.v = v_; TRACK.e = e_; TRACK.phi = phi_;
    TRACK.hz = rate(phi_).map((q) => q / TAU);
    TRACK.spin = rate(a_);
    TRACK.slowing = rate(v_).map((q) => Math.max(-q, 0));
    const gx = rate(x), gy = rate(y), gz = rate(z);
    TRACK.speed = gx.map((_, i) => norm3(gx[i], gy[i], gz[i]));

    // a lazy camera: the value, a moment late
    const follow = (arr, tau) => {
      const out = new Array(2 * n); let val = arr[0];
      for (let i = 0; i < 2 * n; i++) { val += (arr[i % n] - val) * STEP / tau; out[i] = val; }
      return out.slice(n).concat([out[n]]);
    };
    const eyesOn = foodc.map((f) => { const q = clamp((f - PREY_LOOK) / PREY_TURN, 0, 1); return q * q * (3 - 2 * q); });
    const gp = R.map((r, i) => [(r[8] - r[0]) * eyesOn[i], (r[9] - r[1]) * eyesOn[i], (r[10] - r[2]) * eyesOn[i]]);
    const wide = gp.map((g) => 1 - PREY_WIDE * clamp(norm3(g[0], g[1], g[2]) / 1.2, 0, 1));
    TRACK.cam_x = follow(x.map((q, i) => q + 0.5 * gp[i][0]), 0.55);
    TRACK.cam_y = follow(y.map((q, i) => q + 0.5 * gp[i][1]), 0.8);
    TRACK.cam_z = follow(z.map((q, i) => q + 0.5 * gp[i][2]), 0.9);
    TRACK.lead = follow(a_.map(Math.cos), 0.9);
    const zoomBase = follow(v_.map((q) => 1.34 - 0.52 * clamp(q / 0.75, 0, 1) - 0.22 * clamp((q - 0.58) / 0.28, 0, 1)), 1.0);
    const zoomWide = follow(wide, 0.25);
    TRACK.zoom = zoomBase.map((q, i) => q * zoomWide[i]);
  }

  swimRound();

  // State of the swimmer at clock time t (wraps every LOOP seconds).
  function swimmer(t) {
    const i = mod(t, G.LOOP) / STEP;
    const lo = Math.floor(i) % TRACK.n, w = i - Math.floor(i);
    const get = (key) => TRACK[key][lo] * (1 - w) + TRACK[key][lo + 1] * w;
    const vec = (key) => { const A = TRACK[key][lo], B = TRACK[key][lo + 1]; return [A[0] * (1 - w) + B[0] * w, A[1] * (1 - w) + B[1] * w, A[2] * (1 - w) + B[2] * w]; };
    return {
      place: vec("place"), a: get("a"), th: get("th"), v: get("v"), speed: get("speed"), e: get("e"), phi: get("phi"),
      hz: get("hz"), spin: get("spin"), slowing: get("slowing"), cam_x: get("cam_x"), cam_y: get("cam_y"),
      cam_z: get("cam_z"), lead: get("lead"), zoom: get("zoom"), prey: vec("prey"), food: get("food"),
    };
  }

  function fishPose(t) {      // place, yaw and nose-down pitch of the fish at time t
    const st = swimmer(t);
    const wag = 0.05 * (0.4 + st.e) * Math.sin(st.phi + 0.8);
    return { place: st.place, yaw: Math.PI - st.a + wag, pitch: -st.th, st };
  }

  Aq.swimmer = swimmer; Aq.fishPose = fishPose; Aq.STEP = STEP; Aq.FPS = FPS;
})(window.Aq = window.Aq || {});
