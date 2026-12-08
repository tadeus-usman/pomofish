// Entry point: canvas, frame loop, input, and the setup -> session flow.
// Scene code (src/scene/) is a port of ASCII Lab's clownfish (MIT); timer logic is in src/timer/;
// HTML panels and buttons are in src/ui/panel.js.
(function (Aq) {
  const canvas = document.getElementById("c");
  const ctx = canvas.getContext("2d");
  const HUD = "rgba(138,151,166,0.7)";
  const TAU2 = Math.PI * 2;
  const touch = matchMedia("(pointer: coarse)").matches;          // phones / tablets: show buttons, no key hints
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const MENU = Aq.overlay.MENU;
  const DEFAULTS = { scene: "aquarium", focusMin: 25, sessions: 4, breakMin: 5, font: "pixel" };
  const DIM = { setup: 0.7, running_focus: 1.0, paused: 0.8, running_break: 0.75, idle: 0.6, done: 0.6 };   // scene brightness per state

  let hudOn = !touch, bloomOn = true, eco = false;               // eco: 15 fps instead of 30 (cooler PC for an always-on screen)
  let last = 0, acc = 0, clock = 0, frames = 0, fpsT = 0, fpsShown = 0, ms = 0;
  let speed = 0.6;                                               // scene speed: 1.0 is the original choreography; lower = calmer fish
  let mode = "setup", row = 0, aboutOpen = false, engine = null, dim = DIM.setup;
  let lastInput = Date.now(), escAt = 0;
  const settings = Object.assign({}, DEFAULTS);
  const frameMs = () => (eco ? 1000 / 15 : 1000 / 30);

  // ---- saved settings ----
  try {
    const saved = JSON.parse(localStorage.getItem("pomodoro.settings") || "null");
    if (saved) {
      for (const m of MENU) if (m.opts.includes(saved[m.key])) settings[m.key] = saved[m.key];
      if (saved.speed >= 0.3 && saved.speed <= 1.0) speed = saved.speed;
      if (typeof saved.eco === "boolean") eco = saved.eco;
    }
  } catch (e) { /* private mode etc.: just use defaults */ }
  const save = () => { try { localStorage.setItem("pomodoro.settings", JSON.stringify(Object.assign({ speed, eco }, settings))); } catch (e) {} };

  // ---- the running session survives a page refresh (stored with a timestamp; older than a day is dropped) ----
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

  // ---- canvas size ----
  let resizeTimer = 0;
  function setup() {
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.floor(innerWidth * dpr); canvas.height = Math.floor(innerHeight * dpr);
    Aq.render.resize(canvas.width, canvas.height, dpr);
    Aq.render.setFont(ctx);
  }

  // ---- actions (used by keys, buttons and taps) ----
  function refresh() { Aq.panel.sync({ mode, settings, row, about: aboutOpen, touch }); }
  function startSession() { engine = new Aq.timer.Pomodoro(settings); mode = "run"; aboutOpen = false; save(); persist(); refresh(); }
  function toSetup() { engine = null; mode = "setup"; row = 0; document.title = "Pomofish"; persist(); refresh(); }
  function setOption(key, value, ri) { settings[key] = value; if (ri !== undefined) row = ri; save(); refresh(); }
  function changeOption(ri, dir) {
    const m = MENU[ri], i = m.opts.indexOf(settings[m.key]);
    setOption(m.key, m.opts[Math.max(0, Math.min(m.opts.length - 1, i + dir))], ri);
  }
  function cycleScene() { const o = MENU.find((q) => q.key === "scene").opts; setOption("scene", o[(o.indexOf(settings.scene) + 1) % o.length]); }
  function cycleFont() { const o = MENU.find((q) => q.key === "font").opts; setOption("font", o[(o.indexOf(settings.font) + 1) % o.length]); }
  function toggle() {
    if (mode !== "run") return;
    const now = Date.now();
    if (engine.snapshot(now).phase === "done") startSession(); else { engine.toggle(now); persist(); }
  }
  function exitSession() {
    const now = Date.now();
    if (now - escAt < 2000 || (engine && engine.snapshot(now).phase === "done")) toSetup(); else escAt = now;     // two taps/presses to leave
  }
  const actions = {
    setOption, start: startSession, about: (open) => { aboutOpen = open; refresh(); },
    toggle, reset: () => { if (engine) { engine.reset(Date.now()); persist(); } }, skip: () => { if (engine) { engine.skip(Date.now()); persist(); } },
    font: cycleFont, scene: cycleScene, exit: exitSession,
    fullscreen: () => { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => {}); },
  };

  // ---- screen wake lock: the monitor must not sleep while the timer is on screen (needs https or localhost) ----
  let wakeLock = null;
  async function syncWake() {
    const want = mode === "run" && document.visibilityState === "visible";
    try {
      if (want && !wakeLock && "wakeLock" in navigator) {
        wakeLock = await navigator.wakeLock.request("screen");
        wakeLock.addEventListener("release", () => { wakeLock = null; });
      } else if (!want && wakeLock) { await wakeLock.release(); wakeLock = null; }
    } catch (e) { wakeLock = null; }
  }

  // ---- brightness target per state ----
  function dimTarget(snap) {
    if (mode === "setup") return DIM.setup;
    if (snap.phase === "done") return DIM.done;
    if (snap.status === "idle") return DIM.idle;
    if (snap.status === "paused") return DIM.paused;
    return snap.phase === "break" ? DIM.running_break : DIM.running_focus;
  }

  // The corner block wanders a few cells over ~10-17 minutes, so no pixel stays lit in the same shape for hours.
  const drift = (t) => ({ c: Math.round(5 * Math.sin(t / 1000 / 600 * TAU2)), r: Math.round(2 * Math.sin(t / 1000 / 1020 * TAU2 + 1)) });

  // ---- frame loop ----
  function frame(now) {
    requestAnimationFrame(frame);
    if (document.hidden) { last = now; return; }
    acc += now - last; last = now;
    if (acc < frameMs()) return;
    const real = Math.min(acc, 100) / 1000;
    const dt = real * speed * (reduced ? 0.5 : 1);
    acc = 0; clock += dt;
    const t0 = performance.now(), wall = Date.now();

    (settings.scene === "canopy" ? Aq.canopy : Aq.render).grid(clock);
    const snap = mode === "run" ? engine.snapshot(wall) : null;
    dim += (dimTarget(snap) - dim) * Math.min(1, real * 1.5);                    // light changes over ~2 s
    Aq.render.dim(dim);
    const idle = (wall - lastInput) / 1000;
    if (mode === "run") Aq.overlay.drawRun(Aq.R, { touch, drift: drift(wall), font: settings.font, snap, now: wall,
      leaving: wall - escAt < 2000 });
    document.body.style.cursor = idle > 3 && mode === "run" && !aboutOpen ? "none" : "";

    // control bar: always while waiting on touch, otherwise only after recent input
    if (mode === "run" && !aboutOpen) {
      const waiting = snap.status !== "running";
      Aq.panel.syncBar({ keys: !touch, show: idle < 4 || (touch && waiting), done: snap.phase === "done", exit: wall - escAt < 2000 ? "sure?" : "exit",
        primary: snap.phase === "done" ? "again" : snap.status === "running" ? "pause" : snap.status === "paused" ? "resume" : "start" });
    } else Aq.panel.syncBar({ keys: !touch, show: false, done: false, exit: "exit", primary: "start" });

    ctx.clearRect(0, 0, canvas.width, canvas.height);        // page background (CSS) shows through, so the glow only adds light
    Aq.render.paint(ctx);
    if (bloomOn) Aq.render.bloom(ctx, canvas.width, canvas.height);
    ms = ms * 0.9 + (performance.now() - t0) * 0.1;
    frames++; if (now - fpsT > 1000) { fpsShown = frames; frames = 0; fpsT = now; }
    if (hudOn) {                                              // tiny technical readout, top-right (the bottom belongs to the control bar)
      const st = Aq.swimmer(clock);
      const full = settings.scene === "canopy" ? `canopy   chars ${Aq.render.count()}   ${fpsShown} fps  ${ms.toFixed(0)} ms   scene x${speed.toFixed(1)}   ${eco ? "eco" : "full"}   awake ${wakeLock ? "on" : "off"}` : `tail ${(st.hz * speed).toFixed(1)} Hz   speed ${(st.speed * speed).toFixed(2)}   chars ${Aq.render.count()}   ${fpsShown} fps  ${ms.toFixed(0)} ms   scene x${speed.toFixed(1)}   ${eco ? "eco" : "full"}   awake ${wakeLock ? "on" : "off"}`;
      const short = `${fpsShown} fps   ${eco ? "eco" : "full"}   awake ${wakeLock ? "on" : "off"}`;
      const room = canvas.width - Aq.R.CW * 4;
      ctx.fillStyle = HUD; ctx.textAlign = "right";
      ctx.fillText(ctx.measureText(full).width <= room ? full : short, canvas.width - Aq.R.CW * 2, Aq.R.CH * 1.1);
      ctx.textAlign = "left";
    }
  }

  // keep the tab title fresh and phases ticking even when the tab is in the background
  setInterval(() => {
    if (mode !== "run") return;
    const s = engine.snapshot(Date.now());
    document.title = s.phase === "done" ? "Done - Pomofish" : `${Aq.timer.formatClock(s.remainingMs)} ${s.phase === "break" ? "break" : "focus"}`;
  }, 500);
  setInterval(persist, 1000);
  setInterval(syncWake, 2000);
  addEventListener("beforeunload", persist);
  document.addEventListener("visibilitychange", () => { persist(); syncWake(); });

  // ---- input ----
  addEventListener("keydown", (e) => {
    lastInput = Date.now();
    const k = e.key;
    if (k === "f" || k === "F") { actions.fullscreen(); return; }
    if (k === "h" || k === "H") { hudOn = !hudOn; return; }
    if (k === "g" || k === "G") { bloomOn = !bloomOn; return; }
    if (k === "[" || k === "]") { speed = Math.round(Math.max(0.3, Math.min(1.0, speed + (k === "]" ? 0.1 : -0.1))) * 10) / 10; save(); return; }
    if (aboutOpen) {                                              // About page: only closes
      if (k === "a" || k === "A" || k === "Escape" || k === "Enter" || k === " ") { aboutOpen = false; refresh(); e.preventDefault(); }
      return;
    }
    if (k === "a" || k === "A") { aboutOpen = true; refresh(); return; }
    if (k === "t" || k === "T") { cycleFont(); return; }
    if (k === "c" || k === "C") { cycleScene(); return; }
    if (k === "e" || k === "E") { eco = !eco; save(); return; }
    if (mode === "setup") {
      if (k === "ArrowUp") { row = Math.max(0, row - 1); refresh(); }
      else if (k === "ArrowDown") { row = Math.min(MENU.length, row + 1); refresh(); }
      else if (k === "ArrowLeft" && row < MENU.length) changeOption(row, -1);
      else if (k === "ArrowRight" && row < MENU.length) changeOption(row, 1);
      else if (k === "Enter" || k === " ") startSession();
      else return;
      e.preventDefault(); return;
    }
    if (k === " ") { e.preventDefault(); toggle(); }
    else if (k === "r" || k === "R") actions.reset();
    else if (k === "s" || k === "S") actions.skip();
    else if (k === "Escape") exitSession();
  });
  addEventListener("pointerdown", () => { lastInput = Date.now(); });
  addEventListener("mousemove", () => { lastInput = Date.now(); });
  addEventListener("resize", () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(setup, 120); });

  // ---- PWA: service worker (offline) + install button ----
  let installEvent = null;
  addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault(); installEvent = e;
    Aq.panel.setInstall(() => { installEvent.prompt(); installEvent = null; Aq.panel.setInstall(null); });
  });
  addEventListener("appinstalled", () => Aq.panel.setInstall(null));
  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) {
    addEventListener("load", () => navigator.serviceWorker.register("service-worker.js").catch(() => {}));
  }

  // handy for testing
  Aq.app = { get wake() { return !!wakeLock; }, get eco() { return eco; }, get touch() { return touch; }, openAbout: () => { aboutOpen = true; refresh(); },
    get state() { return { aboutOpen, mode, row, settings: Object.assign({}, settings), speed, dim, clock, snap: engine && engine.snapshot(Date.now()) }; },
    setClock: (v) => { clock = v; }, startSession, toSetup, get engine() { return engine; } };

  Aq.panel.init(actions);
  restore();
  refresh();
  setup();
  requestAnimationFrame((t) => { last = t; requestAnimationFrame(frame); });
})(window.Aq = window.Aq || {});
