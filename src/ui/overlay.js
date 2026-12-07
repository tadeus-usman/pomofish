// Draws the timer block into the same character grid as the scene, so it glows and blends with it.
// Menus, buttons and the About page are real HTML (src/ui/panel.js) so they are easy to tap on a phone.
(function (Aq) {
  const T = Aq.timer;
  const ORANGE = [1.0, 0.54, 0.24], TEAL = [0.37, 0.72, 0.69], GREY = [0.54, 0.59, 0.65], WHITE = [0.95, 0.96, 0.94];

  // 5x7 pixel font ("tall"), also used for DONE
  const FONT = {
    "0": ["01110", "10001", "10011", "10101", "11001", "10001", "01110"], "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
    "2": ["01110", "10001", "00001", "00010", "00100", "01000", "11111"], "3": ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
    "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"], "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
    "6": ["00110", "01000", "10000", "11110", "10001", "10001", "01110"], "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
    "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"], "9": ["01110", "10001", "10001", "01111", "00001", "00010", "01100"],
    ":": ["0", "0", "1", "0", "1", "0", "0"],
    "D": ["11110", "10001", "10001", "10001", "10001", "10001", "11110"], "O": ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
    "N": ["10001", "11001", "10101", "10011", "10001", "10001", "10001"], "E": ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  };
  // compact 3x5 pixel font ("pixel")
  const FONT3 = {
    "0": ["111", "101", "101", "101", "111"], "1": ["010", "110", "010", "010", "111"], "2": ["111", "001", "111", "100", "111"],
    "3": ["111", "001", "111", "001", "111"], "4": ["101", "101", "111", "001", "001"], "5": ["111", "100", "111", "001", "111"],
    "6": ["111", "100", "111", "101", "111"], "7": ["111", "001", "010", "010", "010"], "8": ["111", "101", "111", "101", "111"],
    "9": ["111", "101", "111", "001", "111"], ":": ["0", "1", "0", "1", "0"],
    "D": ["110", "101", "101", "101", "110"], "O": ["111", "101", "101", "101", "111"], "N": ["111", "101", "101", "101", "101"], "E": ["111", "100", "110", "100", "111"],
  };

  const MENU = [
    { key: "focusMin", label: "Focus length (min)", opts: [15, 25, 45, 60] },
    { key: "sessions", label: "Sessions", opts: [1, 2, 3, 4, 6, 8] },
    { key: "breakMin", label: "Break length (min)", opts: [3, 5, 10] },
    { key: "font", label: "Clock font", opts: ["pixel", "tall"] },
  ];

  const put = (S, r, c, ch, col, k) => {
    if (r < 0 || r >= S.rows || c < 0 || c >= S.cols) return;
    const i = r * S.cols + c;
    S.chars[i] = ch; S.ink[i * 3] = col[0] * k; S.ink[i * 3 + 1] = col[1] * k; S.ink[i * 3 + 2] = col[2] * k; S.owner[i] = 0;
  };
  function text(S, r, c, str, col, k = 1) { for (let i = 0; i < str.length; i++) put(S, r, c + i, str[i] === " " ? 0 : str.charCodeAt(i) - 32, col, k); }
  function textCentered(S, r, str, col, k = 1) { const c = Math.floor((S.cols - str.length) / 2); text(S, r, c, str, col, k); return c; }

  // Soften the scene behind a block so fish and tentacles do not fight with the text. Soft edges.
  function veil(S, r0, c0, r1, c1, keep, feather) {
    for (let r = Math.max(0, r0 - feather); r < Math.min(S.rows, r1 + feather); r++) for (let c = Math.max(0, c0 - feather); c < Math.min(S.cols, c1 + feather); c++) {
      const dr = r < r0 ? r0 - r : r >= r1 ? r - r1 + 1 : 0, dc = c < c0 ? c0 - c : c >= c1 ? c - c1 + 1 : 0;
      const w = 1 - Math.min(1, Math.max(dr / feather, dc / feather));
      const m = 1 - (1 - keep) * w, i = r * S.cols + c;
      S.ink[i * 3] *= m; S.ink[i * 3 + 1] *= m; S.ink[i * 3 + 2] *= m;
    }
  }

  // Left-aligned pixel text: each font pixel becomes a pw x ph block of '#'.
  function pix(S, font, r0, c0, str, col, k, pw, ph, gap) {
    let c = c0;
    for (const ch of str) {
      const g = font[ch];
      for (let y = 0; y < g.length; y++) for (let x = 0; x < g[y].length; x++) if (g[y][x] === "1")
        for (let dy = 0; dy < ph; dy++) for (let dx = 0; dx < pw; dx++) put(S, r0 + y * ph + dy, c + x * pw + dx, 3, col, k);   // glyph id 3 = '#'
      c += g[0].length * pw + gap;
    }
    return c - gap;
  }

  // The clock in the chosen font (pixel or tall). Returns its size in cells.
  function drawClock(S, font, r0, c0, str, col, k) {
    if (font === "tall") { const e = pix(S, FONT, r0, c0, str, col, k, 1, 1, 1); return { w: e - c0, h: 7 }; }
    const e = pix(S, FONT3, r0, c0, str, col, k, 2, 1, 1);          // "pixel" (default)
    return { w: e - c0, h: 5 };
  }

  // Session screen: a compact block in the top-left corner; the scene stays the star.
  function drawRun(S, ui) {
    const s = ui.snap, now = ui.now, touch = !!ui.touch;
    const accent = s.phase === "break" ? TEAL : ORANGE;
    const pulse = 0.65 + 0.35 * Math.sin(now / 1000 * 2.2);
    const narrow = S.cols < 70;
    const dr = ui.drift || { c: 0, r: 0 };
    const left = (narrow ? 3 : 8) + Math.round(dr.c * (narrow ? 0.4 : 1)), top = (narrow ? 3 : 4) + dr.r;   // drifts slowly (burn-in)
    const str = s.phase === "done" ? "DONE" : T.formatClock(s.remainingMs);
    const k = s.phase === "done" ? 0.8 : s.status === "running" ? 0.8 : s.status === "paused" ? 0.45 : 0.5 + 0.3 * pulse;
    const size = { tall: [30, 7], pixel: [30, 5] }[ui.font] || [30, 5];
    veil(S, top - 1, left - 2, top + size[1] + 8, left + Math.min(Math.max(size[0], 36), S.cols - left - 1) + 2, 0.3, 4);
    const clk = drawClock(S, ui.font, top, left, str, s.phase === "done" ? ORANGE : accent, k);

    let r = top + clk.h + 2;
    const lines = [];
    if (s.phase === "done") {
      lines.push([`${s.completed} focus session${s.completed === 1 ? "" : "s"}  -  ${Math.round(s.completed * s.focusMs / 60000)} min`, WHITE, 0.85]);
      lines.push([touch ? "tap [ again ] or [ exit ]" : "space: again    esc: setup", GREY, 0.55 + 0.35 * pulse]);
    } else {
      const label = s.phase === "break" ? `BREAK   after session ${s.session}` : `FOCUS   session ${s.session} of ${s.sessions}`;
      text(S, r, left, s.status === "paused" ? `PAUSED  -  ${label}` : label, accent, 0.9); r += 1;
      const bw = Math.max(10, Math.min(30, S.cols - left - 4)), filled = Math.round(bw * s.progress);
      text(S, r, left, "[" + "#".repeat(filled) + "-".repeat(bw - filled) + "]", accent, 0.65); r += 2;
      if (s.status === "idle") {
        if (s.justFinished) lines.push([s.justFinished === "focus" ? "focus complete - time for a break" : "break is over", WHITE, 0.9]);
        lines.push([touch ? `tap [ start ] to begin ${s.phase}` : `press SPACE to start ${s.phase}`, accent, 0.5 + 0.5 * pulse]);
      } else if (s.status === "paused") lines.push([touch ? "tap [ resume ]" : "press SPACE to resume", accent, 0.5 + 0.5 * pulse]);
    }
    for (const [t, col, kk] of lines) { text(S, r, left, t, col, kk); r += 1; }
    if (ui.hint && !touch) textCentered(S, S.rows - 3, "space: start/pause   r: reset   s: skip   t: font   e: eco fps   a: about   esc esc: setup   f: fullscreen", GREY, 0.6 * ui.hint);
    if (ui.leaving) textCentered(S, S.rows - 5, touch ? "tap [ sure? ] to leave the session" : "press ESC again to leave the session", WHITE, 0.9);
  }

  Aq.overlay = { MENU, drawRun };
})(window.Aq = window.Aq || {});
