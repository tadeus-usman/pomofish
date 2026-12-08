const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), path = require("path");

// load the scene script into a fake window (it only needs Aq.R, the shared character grid)
function load() {
  global.window = global; delete global.Aq;
  (0, eval)(fs.readFileSync(path.join(__dirname, "..", "src", "scene", "canopy.js"), "utf8"));
  return global.Aq.canopy;
}
function makeGrid(cols, rows, CW, CH) {
  const N = cols * rows;
  global.Aq.R = { cols, rows, CW, CH, chars: new Int16Array(N), ink: new Float32Array(N * 3), owner: new Uint8Array(N), zbuf: new Float32Array(N) };
  return global.Aq.R;
}
const filled = (R) => R.chars.reduce((n, g) => n + (g > 0 ? 1 : 0), 0);

test("canopy fills most of a landscape grid with valid glyphs and colours", () => {
  const canopy = load(), R = makeGrid(150, 56, 10.67, 16);
  canopy.grid(12.5);
  assert.ok(filled(R) > 0.8 * R.chars.length, "scene should be dense, got " + filled(R));
  for (const g of R.chars) assert.ok(g >= 0 && g <= 94, "glyph id out of printable range: " + g);
  for (const v of R.ink) assert.ok(Number.isFinite(v) && v >= 0 && v <= 1, "bad colour value " + v);
});

test("canopy works on a portrait phone grid", () => {
  const canopy = load(), R = makeGrid(56, 80, 20.9, 31.3);
  canopy.grid(3);
  assert.ok(filled(R) > 0.7 * R.chars.length);
  for (const v of R.ink) assert.ok(Number.isFinite(v));
});

test("canopy is a pure function of time: same time -> same picture, later time -> different picture", () => {
  const canopy = load(), R = makeGrid(120, 45, 10.67, 16);
  canopy.grid(40); const a = R.chars.slice(), ia = R.ink.slice();
  canopy.grid(500); canopy.grid(40);
  assert.deepEqual(Array.from(R.chars), Array.from(a)); assert.deepEqual(Array.from(R.ink), Array.from(ia));
  canopy.grid(80);
  let diff = 0; for (let i = 0; i < a.length; i++) if (a[i] !== R.chars[i]) diff++;
  assert.ok(diff > 20, "scene should move over time, changed cells: " + diff);
});

test("canopy stays stable after many hours of clock time", () => {
  const canopy = load(), R = makeGrid(100, 40, 10.67, 16);
  for (const t of [0, 3600 * 8, 3600 * 24 * 3.3]) { canopy.grid(t); for (const v of R.ink) assert.ok(Number.isFinite(v), "NaN at t=" + t); assert.ok(filled(R) > 0.6 * R.chars.length); }
});

test("canopy has no performance disaster (loose bound; real timing is checked in the browser HUD)", () => {
  const canopy = load(); makeGrid(150, 56, 10.67, 16);
  canopy.grid(1);
  const t0 = process.hrtime.bigint();
  for (let i = 0; i < 20; i++) canopy.grid(2 + i / 30);
  const ms = Number(process.hrtime.bigint() - t0) / 1e6 / 20;
  assert.ok(ms < 250, "far too slow: " + ms.toFixed(1) + " ms per frame");
});
