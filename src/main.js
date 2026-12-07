// Entry point: canvas, frame loop, input, and the setup -> session flow.
// Scene code (src/scene/) is a port of ASCII Lab's clownfish (MIT); timer logic is in src/timer/.
(function (Aq) {
  const canvas = document.getElementById("c");
  const ctx = canvas.getContext("2d");
  const HUD = "rgba(138,151,166,0.7)";
  const FPS = 30, FRAME = 1000 / FPS;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const DEFAULTS = { focusMin: 25, sessions: 4, breakMin: 5, font: "pixel" };
  const DIM = { setup: 0.7, running_focus: 1.0, paused: 0.8, running_break: 0.75, idle: 0.6, done: 0.6 };   // scene brightness per state

  let hudOn = true, bloomOn = true, last = 0, acc = 0, clock = 0, frames = 0, fpsT = 0, fpsShown = 0, ms = 0;
  let speed = 0.6;                      // scene speed: 1.0 is the original choreography; lower = calmer fish
  let aboutOpen = false;
  let mode = "setup", row = 0, engine = null, dim = DIM.setup;
  let lastInput = Date.now(), escAt = 0;
  const settings = Object.assign({}, DEFAULTS);

  try {
    const saved = JSON.parse(localStorage.getItem("pomodoro.settings") || "null");
    if (saved) {
      for (const m of Aq.overlay.MENU) if (m.opts.includes(saved[m.key])) settings[m.key] = saved[m.key];
      if (saved.speed >= 0.3 && saved.speed <= 1.0) speed = saved.speed;
    }
  } catch (e) { /* private mode etc.: just use defaults */ }
  const save = () => { try { localStorage.setItem("pomodoro.settings", JSON.stringify(Object.assign({ speed }, settings))); } catch (e) {} };

  function setup() {
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.floor(innerWidth * dpr); canvas.height = Math.floor(innerHeight * dpr);
    Aq.render.resize(canvas.width, canvas.height);
    Aq.render.setFont(ctx);
  }

  // the running session survives a page refresh (stored with a timestamp; anything older than a day is dropped)
  const SKEY = "pomodoro.session";
  function persist() {
    try {
      if (mode === "run" && engine) localStorage.setItem(SKEY, JSON.stringify({ at: Date.now(), engine: engine.toJSON() }));
      else localStorage.removeItem(SKEY);
    } catch (e) {}
  }
  function restore() {
    try {
      const o = JSON.parse(localStorage.getItem(SKEY) || "null");
      if (!o || Date.now() - o.at > 24 * 3600 * 1000) return;
      const p = Aq.timer.Pomodoro.fromJSON(o.engine);
      if (p) { engine = p; mode = "run"; }
    } catch (e) {}
  }
  function startSession() { engine = new Aq.timer.Pomodoro(settings); mode = "run"; save(); persist(); }
  function toSetup() { engine = null; mode = "setup"; row = 0; document.title = "ASCII Pomodoro"; persist(); }

  function dimTarget(snap) {
    if (mode === "setup") return DIM.setup;
    if (snap.phase === "done") return DIM.done;
    if (snap.status === "idle") return DIM.idle;
    if (snap.status === "paused") return DIM.paused;
    return snap.phase === "break" ? DIM.running_break : DIM.running_focus;
  }

  function frame(now) {
    requestAnimationFrame(frame);
    if (document.hidden) { last = now; return; }
    acc += now - last; last = now;
    if (acc < FRAME) return;
    const real = Math.min(acc, 100) / 1000;
    const dt = real * speed * (reduced ? 0.5 : 1);
    acc = 0; clock += dt;
    const t0 = performance.now(), wall = Date.now();

    Aq.render.grid(clock);
    const snap = mode === "run" ? engine.snapshot(wall) : null;
    dim += (dimTarget(snap) - dim) * Math.min(1, real * 1.5);                    // light changes over ~2 s
    Aq.render.dim(dim);
    const idle = (wall - lastInput) / 1000;
    if (mode === "setup") Aq.overlay.drawSetup(Aq.R, { row, settings });
    else Aq.overlay.drawRun(Aq.R, { font: settings.font, snap, now: wall, hint: snap.status !== "running" ? 1 : Math.max(0, Math.min(1, 6 - idle)), leaving: wall - escAt < 2000 });
    if (aboutOpen) Aq.overlay.drawAbout(Aq.R, { now: wall });
    document.body.style.cursor = idle > 3 && mode === "run" && !aboutOpen ? "none" : "";

    ctx.clearRect(0, 0, canvas.width, canvas.height);        // page background (CSS) shows through, so the glow only adds light
    Aq.render.paint(ctx);
    if (bloomOn) Aq.render.bloom(ctx, canvas.width, canvas.height);
    ms = ms * 0.9 + (performance.now() - t0) * 0.1;
    frames++; if (now - fpsT > 1000) { fpsShown = frames; frames = 0; fpsT = now; }
    if (hudOn) {
      const st = Aq.swimmer(clock);
      ctx.fillStyle = HUD;
      ctx.fillText(`tail ${(st.hz * speed).toFixed(1)} Hz   speed ${(st.speed * speed).toFixed(2)}   chars ${Aq.render.count()}   ${fpsShown} fps  ${ms.toFixed(0)} ms   scene x${speed.toFixed(1)}`, Aq.R.CW * 2, canvas.height - Aq.R.CH * 0.45);
    }
  }

  // keep the tab title fresh and phases ticking even when the tab is in the background
  setInterval(() => {
    if (mode !== "run") return;
    const s = engine.snapshot(Date.now());
    document.title = s.phase === "done" ? "Done - ASCII Pomodoro" : `${Aq.timer.formatClock(s.remainingMs)} ${s.phase === "break" ? "break" : "focus"}`;
  }, 500);
  setInterval(persist, 1000);
  addEventListener("beforeunload", persist);
  document.addEventListener("visibilitychange", persist);

  function changeOption(ri, dir) {
    const m = Aq.overlay.MENU[ri], i = m.opts.indexOf(settings[m.key]);
    settings[m.key] = m.opts[Math.max(0, Math.min(m.opts.length - 1, i + dir))]; save();
  }

  addEventListener("keydown", (e) => {
    lastInput = Date.now();
    const k = e.key;
    if (k === "f" || k === "F") { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(); return; }
    if (k === "h" || k === "H") { hudOn = !hudOn; return; }
    if (k === "g" || k === "G") { bloomOn = !bloomOn; return; }
    if (k === "[" || k === "]") { speed = Math.round(Math.max(0.3, Math.min(1.0, speed + (k === "]" ? 0.1 : -0.1))) * 10) / 10; save(); return; }
    if (aboutOpen) {                                              // about window: only closes
      if (k === "a" || k === "A" || k === "Escape" || k === "Enter" || k === " ") { aboutOpen = false; e.preventDefault(); }
      return;
    }
    if (k === "a" || k === "A") { aboutOpen = true; return; }
    if (k === "t" || k === "T") { const o = Aq.overlay.MENU.find((q) => q.key === "font").opts; settings.font = o[(o.indexOf(settings.font) + 1) % o.length]; save(); return; }
    const NROW = Aq.overlay.MENU.length;
    if (mode === "setup") {
      if (k === "ArrowUp") row = Math.max(0, row - 1);
      else if (k === "ArrowDown") row = Math.min(NROW, row + 1);
      else if (k === "ArrowLeft" && row < NROW) changeOption(row, -1);
      else if (k === "ArrowRight" && row < NROW) changeOption(row, 1);
      else if (k === "Enter" || k === " ") startSession();
      else return;
      e.preventDefault(); return;
    }
    const now = Date.now();
    if (k === " ") { e.preventDefault(); if (engine.snapshot(now).phase === "done") startSession(); else { engine.toggle(now); persist(); } }
    else if (k === "r" || k === "R") { engine.reset(now); persist(); }
    else if (k === "s" || k === "S") { engine.skip(now); persist(); }
    else if (k === "Escape") { if (now - escAt < 2000 || engine.snapshot(now).phase === "done") toSetup(); else escAt = now; }
  });

  canvas.addEventListener("click", (e) => {
    lastInput = Date.now();
    const dpr = window.devicePixelRatio || 1;
    const h = Aq.overlay.hit(Aq.R, e.clientX * dpr, e.clientY * dpr);
    if (aboutOpen) { if (h && h.kind === "link") window.open(h.url, "_blank", "noopener"); else aboutOpen = false; return; }
    if (mode !== "setup" || !h) return;
    if (h.kind === "start") startSession();
    else if (h.kind === "about") aboutOpen = true;
    else if (h.kind === "opt") { row = h.row; settings[h.key] = h.value; save(); }
  });
  addEventListener("mousemove", () => { lastInput = Date.now(); });
  addEventListener("resize", setup);

  // handy for testing
  Aq.app = { openAbout: () => { aboutOpen = true; }, get state() { return { aboutOpen, mode, row, settings: Object.assign({}, settings), speed, dim, clock, snap: engine && engine.snapshot(Date.now()) }; },
    setClock: (v) => { clock = v; }, startSession, toSetup, get engine() { return engine; } };

  restore();
  setup();
  requestAnimationFrame((t) => { last = t; requestAnimationFrame(frame); });
})(window.Aq = window.Aq || {});
