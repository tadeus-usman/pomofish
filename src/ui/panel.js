// HTML side of the interface: setup form, About page and the control bar. Everything is a real <button>,
// so it works with a finger, a mouse or the keyboard. main.js passes in the actions and calls sync().
(function (Aq) {
  const $ = (id) => document.getElementById(id);
  const T = Aq.timer;
  let A = null, rows = [], lastBar = "";

  function init(actions) {
    A = actions;
    const host = $("rows");
    Aq.overlay.MENU.forEach((m, ri) => {
      const row = document.createElement("div"); row.className = "row"; row.dataset.row = ri;
      const label = document.createElement("label"); label.textContent = m.label; row.appendChild(label);
      const opts = document.createElement("div"); opts.className = "opts"; opts.setAttribute("role", "group"); opts.setAttribute("aria-label", m.label);
      const buttons = m.opts.map((v) => {
        const b = document.createElement("button"); b.type = "button"; b.textContent = String(v);
        b.addEventListener("click", () => { A.setOption(m.key, v, ri); b.blur(); });
        opts.appendChild(b); return { v, b };
      });
      row.appendChild(opts); host.appendChild(row); rows.push({ m, row, buttons });
    });
    $("startBtn").addEventListener("click", () => { A.start(); $("startBtn").blur(); });
    $("aboutBtn").addEventListener("click", () => A.about(true));
    $("closeAbout").addEventListener("click", () => A.about(false));
    const bind = (id, fn) => $(id).addEventListener("click", (e) => { fn(); e.currentTarget.blur(); });
    bind("bPrimary", () => A.toggle()); bind("bReset", () => A.reset()); bind("bSkip", () => A.skip());
    bind("bScene", () => A.scene()); bind("bFont", () => A.font()); bind("bAbout", () => A.about(true)); bind("bFull", () => A.fullscreen()); bind("bExit", () => A.exit());
    if (!document.fullscreenEnabled) $("bFull").hidden = true;
  }

  // setup form + About visibility and the pressed/active states
  function sync(st) {
    $("setup").hidden = !(st.mode === "setup" && !st.about);
    $("about").hidden = !st.about;
    for (const { m, row, buttons } of rows) {
      row.classList.toggle("active", st.row === +row.dataset.row && !st.touch);
      for (const { v, b } of buttons) b.setAttribute("aria-pressed", String(st.settings[m.key] === v));
    }
    $("startBtn").classList.toggle("active", st.row === rows.length && !st.touch);
    const s = st.settings;
    $("summary").textContent = `${s.sessions} x ${s.focusMin} min focus + ${s.sessions - 1} x ${s.breakMin} min break = ${T.formatTotal(T.totalMinutes(s))}`;
    $("setupHelp").hidden = !!st.touch;
    document.querySelectorAll("#about .keys").forEach((e) => { e.hidden = !!st.touch; });
  }

  // control bar: visible on touch (always when waiting) and whenever there was recent input.
  // On desktop every button also shows its key, so the bar doubles as the key legend.
  const KEYS = { bPrimary: "space", bReset: "r", bSkip: "s", bScene: "c", bFont: "t", bAbout: "a", bFull: "f", bExit: "esc esc" };
  function syncBar(b) {
    const key = JSON.stringify(b);
    if (key === lastBar) return;
    lastBar = key;
    $("bar").classList.toggle("show", b.show);
    const labels = { bPrimary: b.primary, bReset: "reset", bSkip: "skip", bScene: "scene", bFont: "font", bAbout: "about", bFull: "full", bExit: b.exit };
    for (const id in labels) {
      const el = $(id);
      el.textContent = labels[id];                                  // fixed strings only
      if (b.keys && !(id === "bExit" && b.exit === "sure?")) { const k = document.createElement("span"); k.className = "k"; k.textContent = KEYS[id]; el.appendChild(k); }
    }
    $("bReset").hidden = $("bSkip").hidden = b.done;
  }

  // "install app" button when the browser offers it (Chrome/Edge/Android)
  function setInstall(fn) { const el = $("installBtn"); el.hidden = !fn; el.onclick = fn || null; }

  Aq.panel = { init, sync, syncBar, setInstall };
})(window.Aq = window.Aq || {});
