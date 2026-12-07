const test = require("node:test");
const assert = require("node:assert/strict");
const { Pomodoro, formatClock, totalMinutes, formatTotal } = require("../src/timer/timer.js");

const MIN = 60000;
const mk = (o = {}) => new Pomodoro({ focusMin: 25, sessions: 4, breakMin: 5, ...o });

test("starts idle on focus 1 with full time", () => {
  const p = mk(), s = p.snapshot(0);
  assert.deepEqual([s.phase, s.status, s.session, s.remainingMs], ["focus", "idle", 1, 25 * MIN]);
});

test("time only counts down after start; pause freezes it; resume continues", () => {
  const p = mk();
  p.tick(5 * MIN); assert.equal(p.remainingMs(5 * MIN), 25 * MIN);       // idle: no countdown
  p.toggle(10 * MIN);                                                     // start at t=10
  assert.equal(p.remainingMs(15 * MIN), 20 * MIN);
  p.toggle(15 * MIN);                                                     // pause at 20 left
  assert.equal(p.status, "paused");
  assert.equal(p.remainingMs(99 * MIN), 20 * MIN);                        // frozen
  p.toggle(100 * MIN);                                                    // resume
  assert.equal(p.remainingMs(110 * MIN), 10 * MIN);
});

test("a finished phase waits for the user instead of starting the next", () => {
  const p = mk(); p.toggle(0);
  const s = p.snapshot(25 * MIN);
  assert.deepEqual([s.phase, s.status, s.justFinished, s.completed], ["break", "idle", "focus", 1]);
  assert.equal(s.remainingMs, 5 * MIN);
  assert.equal(p.remainingMs(1000 * MIN), 5 * MIN);                       // does not run by itself
});

test("accuracy: a long sleep (tab throttled) is handled on the next tick", () => {
  const p = mk(); p.toggle(0);
  const s = p.snapshot(10 * 60 * MIN);                                    // woke up 10 hours later
  assert.equal(s.phase, "break"); assert.equal(s.status, "idle");         // no catch-up through later phases
});

test("full cycle: focus/break alternate, no break after the last focus, then done", () => {
  const p = mk({ sessions: 3 }); let t = 0; const seen = [];
  for (let i = 0; i < 10 && p.status !== "done"; i++) { p.toggle(t); t += 100 * MIN; const s = p.snapshot(t); seen.push(`${s.phase}${s.session}`); }
  assert.deepEqual(seen, ["break1", "focus2", "break2", "focus3", "done3"]);
  assert.equal(p.completed, 3);
  const s = p.snapshot(t);
  assert.equal(s.status, "done"); assert.equal(s.remainingMs, 0); assert.equal(s.progress, 1);
});

test("a single session goes straight to done", () => {
  const p = mk({ sessions: 1 }); p.toggle(0);
  assert.equal(p.snapshot(25 * MIN).phase, "done");
});

test("reset returns to the start of the current phase, not running", () => {
  const p = mk(); p.toggle(0);
  p.reset(7 * MIN);
  assert.deepEqual([p.status, p.remainingMs(7 * MIN), p.phase, p.session], ["idle", 25 * MIN, "focus", 1]);
  p.skip(8 * MIN); p.toggle(8 * MIN); p.reset(9 * MIN);                    // reset inside a break
  assert.deepEqual([p.phase, p.remainingMs(9 * MIN)], ["break", 5 * MIN]);
});

test("skip moves to the next phase and does not count a focus as completed", () => {
  const p = mk(); p.toggle(0);
  p.skip(3 * MIN);
  assert.deepEqual([p.phase, p.status, p.completed], ["break", "idle", 0]);
  p.skip(3 * MIN);
  assert.deepEqual([p.phase, p.session, p.status], ["focus", 2, "idle"]);
  const last = mk({ sessions: 2 }); last.skip(0); last.skip(0);            // focus1 -> break -> focus2
  last.skip(0); assert.equal(last.status, "done");                         // skipping the last focus ends the run
});

test("done ignores toggle, reset and skip", () => {
  const p = mk({ sessions: 1 }); p.toggle(0); p.snapshot(25 * MIN);
  p.toggle(26 * MIN); p.reset(26 * MIN); p.skip(26 * MIN);
  assert.equal(p.status, "done");
});

test("justFinished clears once the next phase starts", () => {
  const p = mk(); p.toggle(0); p.snapshot(25 * MIN);
  assert.equal(p.justFinished, "focus"); p.toggle(26 * MIN); assert.equal(p.justFinished, null);
});

test("progress runs 0 -> 1 over a phase", () => {
  const p = mk({ focusMin: 15 }); p.toggle(0);
  assert.equal(p.progress(0), 0); assert.equal(p.progress(7.5 * MIN), 0.5);
});

test("rejects bad settings", () => {
  assert.throws(() => new Pomodoro({ focusMin: 0, sessions: 4, breakMin: 5 }));
  assert.throws(() => new Pomodoro({ focusMin: 25, sessions: 0, breakMin: 5 }));
});

test("formatting helpers", () => {
  assert.equal(formatClock(25 * MIN), "25:00"); assert.equal(formatClock(61000), "01:01");
  assert.equal(formatClock(500), "00:01"); assert.equal(formatClock(0), "00:00"); assert.equal(formatClock(60 * MIN), "60:00");
  assert.equal(totalMinutes({ focusMin: 25, sessions: 4, breakMin: 5 }), 115);
  assert.equal(formatTotal(115), "1h 55m"); assert.equal(formatTotal(45), "45m");
});

test("save/restore: a running timer carries on after a reload", () => {
  const p = mk(); p.toggle(1000);
  const q = Pomodoro.fromJSON(JSON.parse(JSON.stringify(p)));            // as if stored in localStorage
  assert.equal(q.status, "running");
  assert.equal(q.remainingMs(1000 + 10 * MIN), 15 * MIN);
});

test("save/restore: paused, idle and mid-cycle states survive", () => {
  const p = mk(); p.toggle(0); p.toggle(5 * MIN);                        // paused with 20 min left
  const q = Pomodoro.fromJSON(JSON.parse(JSON.stringify(p)));
  assert.deepEqual([q.status, q.remainingMs(999 * MIN)], ["paused", 20 * MIN]);
  const r = mk(); r.toggle(0); r.snapshot(25 * MIN);                      // idle break, 1 focus done
  const r2 = Pomodoro.fromJSON(JSON.parse(JSON.stringify(r)));
  assert.deepEqual([r2.phase, r2.status, r2.completed, r2.justFinished, r2.session], ["break", "idle", 1, "focus", 1]);
});

test("save/restore: time that ran out while the page was closed moves on to the waiting break", () => {
  const p = mk(); p.toggle(0);
  const q = Pomodoro.fromJSON(JSON.parse(JSON.stringify(p)));
  const s = q.snapshot(3 * 60 * MIN);
  assert.deepEqual([s.phase, s.status, s.completed], ["break", "idle", 1]);
});

test("save/restore: done state and bad data", () => {
  const p = mk({ sessions: 1 }); p.toggle(0); p.snapshot(25 * MIN);
  assert.equal(Pomodoro.fromJSON(JSON.parse(JSON.stringify(p))).status, "done");
  for (const bad of [null, {}, { v: 1 }, { ...p.toJSON(), phase: "nope" }, { ...p.toJSON(), session: 99 }, { ...p.toJSON(), remaining: -5 }, { ...p.toJSON(), status: "running", phase: "done" }])
    assert.equal(Pomodoro.fromJSON(bad), null);
});
