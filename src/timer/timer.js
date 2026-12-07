// Pomodoro engine: pure logic, no DOM. Time is always passed in (ms), so it is easy to test and stays
// accurate when a tab is throttled: a running phase stores its end timestamp, not a countdown.
//
// Flow: focus 1 -> break -> focus 2 -> break -> ... -> focus N -> done (no break after the last focus).
// A phase that finishes does NOT start the next one: it waits for the user (status "idle").
(function (root) {
  const FOCUS = "focus", BREAK = "break", DONE = "done";

  class Pomodoro {
    constructor({ focusMin, sessions, breakMin }) {
      if (!(focusMin > 0 && breakMin > 0 && sessions >= 1)) throw new Error("invalid pomodoro settings");
      this.focusMs = focusMin * 60000;
      this.breakMs = breakMin * 60000;
      this.sessions = sessions;
      this.phase = FOCUS;
      this.session = 1;            // 1-based index of the current/next focus session
      this.status = "idle";        // idle (waiting to start the phase) | running | paused | done
      this.remaining = this.focusMs;
      this.endAt = 0;
      this.completed = 0;          // focus sessions finished by the clock running out (skips do not count)
      this.justFinished = null;    // "focus" | "break" right after a phase ran out, until the next start
    }

    durationMs() { return this.phase === FOCUS ? this.focusMs : this.phase === BREAK ? this.breakMs : 0; }
    remainingMs(now) { return this.status === "running" ? Math.max(0, this.endAt - now) : this.remaining; }
    progress(now) { const d = this.durationMs(); return d ? 1 - this.remainingMs(now) / d : 1; }

    // Call often (every frame is fine). Moves on when the running phase has run out.
    tick(now) {
      if (this.status === "running" && now >= this.endAt) this._finish();
      return this;
    }

    _finish() {
      if (this.phase === FOCUS) {
        this.completed++;
        this.justFinished = FOCUS;
        if (this.session >= this.sessions) { this.phase = DONE; this.status = "done"; this.remaining = 0; return; }
        this.phase = BREAK; this.remaining = this.breakMs;
      } else {
        this.justFinished = BREAK;
        this.phase = FOCUS; this.session++; this.remaining = this.focusMs;
      }
      this.status = "idle";
    }

    // The single "main" key: start, pause or resume.
    toggle(now) {
      this.tick(now);
      if (this.status === "running") { this.remaining = this.remainingMs(now); this.status = "paused"; }
      else if (this.status === "idle" || this.status === "paused") { this.status = "running"; this.endAt = now + this.remaining; this.justFinished = null; }
      return this;
    }

    // Back to the start of the current phase, not running.
    reset(now) {
      this.tick(now);
      if (this.status === "done") return this;
      this.remaining = this.durationMs(); this.status = "idle"; this.justFinished = null;
      return this;
    }

    // Jump to the next phase (waits for the user). A skipped focus does not count as completed.
    skip(now) {
      this.tick(now);
      if (this.status === "done") return this;
      this.justFinished = null;
      if (this.phase === FOCUS) {
        if (this.session >= this.sessions) { this.phase = DONE; this.status = "done"; this.remaining = 0; return this; }
        this.phase = BREAK; this.remaining = this.breakMs;
      } else { this.phase = FOCUS; this.session++; this.remaining = this.focusMs; }
      this.status = "idle";
      return this;
    }

    // Save / restore (for surviving a page refresh). A running phase keeps its absolute end time, so it
    // carries on correctly after the reload; if the time ran out meanwhile, the next tick moves it on.
    toJSON() {
      return { v: 1, focusMs: this.focusMs, breakMs: this.breakMs, sessions: this.sessions, phase: this.phase, session: this.session,
        status: this.status, remaining: this.remaining, endAt: this.endAt, completed: this.completed, justFinished: this.justFinished };
    }
    static fromJSON(o) {
      const num = (x) => typeof x === "number" && Number.isFinite(x);
      if (!o || o.v !== 1 || !num(o.focusMs) || !num(o.breakMs) || !num(o.sessions) || !num(o.session) || !num(o.remaining) || !num(o.endAt) || !num(o.completed)) return null;
      if (![FOCUS, BREAK, DONE].includes(o.phase) || !["idle", "running", "paused", "done"].includes(o.status)) return null;
      if (o.focusMs <= 0 || o.breakMs <= 0 || o.sessions < 1 || o.session < 1 || o.session > o.sessions || o.remaining < 0) return null;
      if ((o.phase === DONE) !== (o.status === "done")) return null;
      const p = new Pomodoro({ focusMin: o.focusMs / 60000, breakMin: o.breakMs / 60000, sessions: o.sessions });
      Object.assign(p, { phase: o.phase, session: o.session, status: o.status, remaining: o.remaining, endAt: o.endAt, completed: o.completed, justFinished: o.justFinished || null });
      return p;
    }

    snapshot(now) {
      this.tick(now);
      return { phase: this.phase, status: this.status, session: this.session, sessions: this.sessions,
        remainingMs: this.remainingMs(now), durationMs: this.durationMs(), progress: this.progress(now),
        completed: this.completed, justFinished: this.justFinished, focusMs: this.focusMs };
    }
  }

  function formatClock(ms) {           // "24:31"; rounds up so it never shows 00:00 while time is left
    const s = Math.max(0, Math.ceil(ms / 1000)), m = Math.floor(s / 60);
    return String(m).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0");
  }
  function totalMinutes({ focusMin, sessions, breakMin }) { return sessions * focusMin + (sessions - 1) * breakMin; }
  function formatTotal(min) { const h = Math.floor(min / 60), m = min % 60; return h ? `${h}h ${m}m` : `${m}m`; }

  const api = { Pomodoro, formatClock, totalMinutes, formatTotal, FOCUS, BREAK, DONE };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else { root.Aq = root.Aq || {}; root.Aq.timer = api; }
})(typeof window !== "undefined" ? window : globalThis);
