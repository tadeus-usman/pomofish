// Draws the interface into the same character grid as the scene, so it glows and blends with it.
// Everything here is plain text/blocks written into the grid after the scene is built.
(function (Aq) {
  const T = Aq.timer;
  const ORANGE = [1.0, 0.54, 0.24], TEAL = [0.37, 0.72, 0.69], GREY = [0.54, 0.59, 0.65], WHITE = [0.95, 0.96, 0.94];

  // 5x7 pixel font for the big clock (and DONE)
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


  // compact 3x5 pixel font for the corner clock
  const FONT3 = {
    "0": ["111", "101", "101", "101", "111"], "1": ["010", "110", "010", "010", "111"], "2": ["111", "001", "111", "100", "111"],
    "3": ["111", "001", "111", "001", "111"], "4": ["101", "101", "111", "001", "001"], "5": ["111", "100", "111", "001", "111"],
    "6": ["111", "100", "111", "101", "111"], "7": ["111", "001", "010", "010", "010"], "8": ["111", "101", "111", "101", "111"],
    "9": ["111", "101", "111", "001", "111"], ":": ["0", "1", "0", "1", "0"],
    "D": ["110", "101", "101", "101", "110"], "O": ["111", "101", "101", "101", "111"], "N": ["111", "101", "101", "101", "101"], "E": ["111", "100", "110", "100", "111"],
  };

  // 3-row ASCII-art digits in the style of a seven-segment display (real characters, not blocks)
  const FONTSEG = {
    "0": [" _ ", "| |", "|_|"], "1": ["   ", "  |", "  |"], "2": [" _ ", " _|", "|_ "], "3": [" _ ", " _|", " _|"],
    "4": ["   ", "|_|", "  |"], "5": [" _ ", "|_ ", " _|"], "6": [" _ ", "|_ ", "|_|"], "7": [" _ ", "  |", "  |"],
    "8": [" _ ", "|_|", "|_|"], "9": [" _ ", "|_|", " _|"], ":": [" ", ".", "."],
    "D": [" _ ", "| \\", "|_/"], "O": [" _ ", "| |", "|_|"], "N": ["   ", "|\\ |", "| \\|"], "E": [" _ ", "|_ ", "|_ "],
  };

  const MENU = [
    { key: "focusMin", label: "Focus length (min)", opts: [15, 25, 45, 60] },
    { key: "sessions", label: "Sessions", opts: [1, 2, 3, 4, 6, 8] },
    { key: "breakMin", label: "Break length (min)", opts: [3, 5, 10] },
    { key: "font", label: "Clock font", opts: ["pixel", "tall", "segment", "plain"] },
  ];

  const put = (S, r, c, ch, col, k) => {
    if (r < 0 || r >= S.rows || c < 0 || c >= S.cols) return;
    const i = r * S.cols + c;
    S.chars[i] = ch; S.ink[i * 3] = col[0] * k; S.ink[i * 3 + 1] = col[1] * k; S.ink[i * 3 + 2] = col[2] * k; S.owner[i] = 0;
  };
  function text(S, r, c, str, col, k = 1) { for (let i = 0; i < str.length; i++) put(S, r, c + i, str[i] === " " ? 0 : str.charCodeAt(i) - 32, col, k); }
  function textCentered(S, r, str, col, k = 1) { const c = Math.floor((S.cols - str.length) / 2); text(S, r, c, str, col, k); return c; }
  function clearRect(S, r0, c0, r1, c1) {
    for (let r = Math.max(0, r0); r < Math.min(S.rows, r1); r++) for (let c = Math.max(0, c0); c < Math.min(S.cols, c1); c++) {
      const i = r * S.cols + c; S.chars[i] = 0; S.ink[i * 3] = S.ink[i * 3 + 1] = S.ink[i * 3 + 2] = 0; S.owner[i] = 0;
    }
  }

  // Soften the scene behind a block (so fish and tentacles do not fight with the digits). Soft edges.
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
        for (let dy = 0; dy < ph; dy++) for (let dx = 0; dx < pw; dx++) put(S, r0 + y * ph + dy, c + x * pw + dx, 3, col, k);
      c += g[0].length * pw + gap;
    }
    return c - gap;
  }

  // The clock in the chosen font. Returns its size in cells.
  function drawClock(S, font, r0, c0, str, col, k) {
    if (font === "tall") { const e = pix(S, FONT, r0, c0, str, col, k, 1, 1, 1); return { w: e - c0, h: 7 }; }
    if (font === "segment") {
      let c = c0;
      for (const ch of str) { const g = FONTSEG[ch]; for (let y = 0; y < 3; y++) text(S, r0 + y, c, g[y], col, k); c += Math.max(...g.map((x) => x.length)) + 1; }
      return { w: c - 1 - c0, h: 3 };
    }
    if (font === "plain") { text(S, r0, c0, str, col, k); return { w: str.length, h: 1 }; }
    const e = pix(S, FONT3, r0, c0, str, col, k, 2, 1, 1);          // "pixel" (default)
    return { w: e - c0, h: 5 };
  }

  const hits = [];     // click targets of the setup screen, rebuilt every draw

  function drawSetup(S, ui) {
    hits.length = 0;
    const W = 74, H = 22, c0 = Math.floor((S.cols - W) / 2), r0 = Math.max(1, Math.floor((S.rows - H) / 2));
    clearRect(S, r0 - 1, c0 - 2, r0 + H + 1, c0 + W + 2);
    textCentered(S, r0, "A S C I I   P O M O D O R O", ORANGE, 1);
    textCentered(S, r0 + 2, "set up your session", GREY, 0.8);
    MENU.forEach((row, ri) => {
      const r = r0 + 4 + ri * 2, active = ui.row === ri;
      text(S, r, c0 + 2, (active ? "> " : "  ") + row.label, active ? WHITE : GREY, active ? 1 : 0.8);
      let c = c0 + 27;
      for (const v of row.opts) {
        const sel = ui.settings[row.key] === v, s2 = String(v), cell = sel ? `[${s2}]` : ` ${s2} `;
        text(S, r, c, cell, sel ? ORANGE : GREY, sel ? (active ? 1 : 0.8) : 0.7);
        hits.push({ r, c0: c, c1: c + cell.length, kind: "opt", row: ri, key: row.key, value: v });
        c += cell.length + 2;
      }
    });
    const rs = r0 + 4 + MENU.length * 2;
    const total = T.totalMinutes(ui.settings);
    textCentered(S, rs, `${ui.settings.sessions} x ${ui.settings.focusMin} min focus  +  ${ui.settings.sessions - 1} x ${ui.settings.breakMin} min break  =  ${T.formatTotal(total)}`, GREY, 0.85);
    const startActive = ui.row === MENU.length, label = startActive ? ">  START  <" : "[ START ]";
    const sc = textCentered(S, rs + 2, label, ORANGE, startActive ? 1 : 0.75);
    hits.push({ r: rs + 2, c0: sc, c1: sc + label.length, kind: "start" });
    textCentered(S, rs + 4, "up/down: choose row    left/right: change    enter: start", GREY, 0.65);
    const ab = "[ about & credits ]  (a)";
    const ac = textCentered(S, rs + 5, ab, GREY, 0.65);
    hits.push({ r: rs + 5, c0: ac, c1: ac + ab.length, kind: "about" });
  }

  // Session screen: a compact block in the top-left corner; the scene stays the star.
  function drawRun(S, ui) {
    hits.length = 0;
    const s = ui.snap, now = ui.now;
    const accent = s.phase === "break" ? TEAL : ORANGE;
    const pulse = 0.65 + 0.35 * Math.sin(now / 1000 * 2.2);
    const dr = ui.drift || { c: 0, r: 0 };
    const left = 8 + dr.c, top = 4 + dr.r;               // starts inset from the corner; drifts slowly (burn-in)
    const str = s.phase === "done" ? "DONE" : T.formatClock(s.remainingMs);
    const k = s.phase === "done" ? 0.8 : s.status === "running" ? 0.8 : s.status === "paused" ? 0.45 : 0.5 + 0.3 * pulse;
    const size = { tall: [30, 7], segment: [24, 3], plain: [8, 1], pixel: [30, 5] }[ui.font] || [30, 5];
    veil(S, top - 1, left - 2, top + size[1] + 8, left + Math.max(size[0], 36) + 2, 0.3, 4);
    const clk = drawClock(S, ui.font, top, left, str, s.phase === "done" ? ORANGE : accent, k);

    let r = top + clk.h + 2;
    const lines = [];
    if (s.phase === "done") {
      lines.push([`${s.completed} focus session${s.completed === 1 ? "" : "s"}  -  ${Math.round(s.completed * s.focusMs / 60000)} min`, WHITE, 0.85]);
      lines.push([`space: again    esc: setup`, GREY, 0.55 + 0.35 * pulse]);
    } else {
      const label = s.phase === "break" ? `BREAK   after session ${s.session}` : `FOCUS   session ${s.session} of ${s.sessions}`;
      text(S, r, left, s.status === "paused" ? `PAUSED  -  ${label}` : label, accent, 0.9); r += 1;
      const bw = 30, filled = Math.round(bw * s.progress);
      text(S, r, left, "[" + "#".repeat(filled) + "-".repeat(bw - filled) + "]", accent, 0.65); r += 2;
      if (s.status === "idle") {
        if (s.justFinished) lines.push([s.justFinished === "focus" ? "focus complete - time for a break" : "break is over", WHITE, 0.9]);
        lines.push([`press SPACE to start ${s.phase}`, accent, 0.5 + 0.5 * pulse]);
      } else if (s.status === "paused") lines.push(["press SPACE to resume", accent, 0.5 + 0.5 * pulse]);
    }
    for (const [t, col, kk] of lines) { text(S, r, left, t, col, kk); r += 1; }
    if (ui.hint) textCentered(S, S.rows - 3, "space: start/pause   r: reset   s: skip   t: font   e: eco fps   a: about   esc esc: setup   f: fullscreen", GREY, 0.6 * ui.hint);
    if (ui.leaving) textCentered(S, S.rows - 5, "press ESC again to leave the session", WHITE, 0.9);
  }

  const REPO = "https://github.com/sapozhkov/ascii-lab-public";
  const PAGE = "https://sapozhkov.github.io/ascii-lab-public/01-clownfish/";

  // About & credits: where the animation comes from, and the keys.
  function drawAbout(S, ui) {
    hits.length = 0;
    const W = 80, H = 24, c0 = Math.max(0, Math.floor((S.cols - W) / 2)), r0 = Math.max(1, Math.floor((S.rows - H) / 2)), x = c0 + 3;
    clearRect(S, r0 - 1, c0 - 2, r0 + H + 1, c0 + W + 2);
    textCentered(S, r0, "A S C I I   P O M O D O R O", ORANGE, 1);
    textCentered(S, r0 + 1, "a calm pomodoro timer for a second monitor", GREY, 0.8);
    text(S, r0 + 4, x, "ANIMATION", ORANGE, 0.9);
    text(S, r0 + 5, x, "\"Clownfish & anemone\" from ASCII Lab, by Aleksandr Sapozhkov (@ascii.lab)", WHITE, 0.9);
    text(S, r0 + 6, x, "The scene here is a JavaScript port of the original Python renderer,", GREY, 0.85);
    text(S, r0 + 7, x, "used under the MIT License (copyright 2026 Aleksandr Sapozhkov).", GREY, 0.85);
    text(S, r0 + 8, x, "The original composition was inspired by a photo by Nhobgood (Wikimedia Commons).", GREY, 0.85);
    text(S, r0 + 10, x, "ORIGINAL SOURCE  (click to open)", ORANGE, 0.9);
    text(S, r0 + 11, x, REPO, TEAL, 1);
    hits.push({ r: r0 + 11, c0: x, c1: x + REPO.length, kind: "link", url: REPO });
    text(S, r0 + 12, x, PAGE, TEAL, 1);
    hits.push({ r: r0 + 12, c0: x, c1: x + PAGE.length, kind: "link", url: PAGE });
    text(S, r0 + 14, x, "KEYS", ORANGE, 0.9);
    text(S, r0 + 15, x, "space  start / pause / resume        r  reset phase        s  skip phase", GREY, 0.85);
    text(S, r0 + 16, x, "esc esc  back to setup               f  fullscreen         h  hud", GREY, 0.85);
    text(S, r0 + 17, x, "t  clock font     [ ]  scene speed     g  glow     e  eco mode (15 fps)", GREY, 0.85);
    text(S, r0 + 20, x, "The timer keeps running while this window is open.", GREY, 0.7);
    textCentered(S, r0 + 22, "press A or ESC to close", WHITE, 0.6 + 0.4 * (0.65 + 0.35 * Math.sin(ui.now / 1000 * 2.2)));
  }

  function hit(S, px, py) {
    const c = Math.floor(px / S.CW), r = Math.floor(py / S.CH);
    return hits.find((h) => h.r === r && c >= h.c0 && c < h.c1) || null;
  }

  Aq.overlay = { MENU, drawSetup, drawRun, drawAbout, hit };
})(window.Aq = window.Aq || {});
