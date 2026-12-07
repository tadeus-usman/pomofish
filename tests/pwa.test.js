const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), path = require("path");

const root = path.join(__dirname, "..");
const read = (f) => fs.readFileSync(path.join(root, f), "utf8");
const manifest = JSON.parse(read("manifest.webmanifest"));
const html = read("index.html");
const sw = read("service-worker.js");

function pngSize(file) {
  const b = fs.readFileSync(path.join(root, file));
  assert.equal(b.subarray(1, 4).toString(), "PNG", file + " is not a PNG");
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
}

test("manifest has what Chrome needs to offer installation", () => {
  assert.ok(manifest.name && manifest.short_name);
  assert.equal(manifest.display === "standalone" || manifest.display === "fullscreen", true);
  assert.ok(manifest.start_url);
  const sizes = manifest.icons.filter((i) => i.type === "image/png").map((i) => i.sizes);
  assert.ok(sizes.includes("192x192") && sizes.includes("512x512"));
  assert.ok(manifest.icons.some((i) => i.purpose === "maskable"));
});

test("every manifest icon exists and PNG sizes are what the manifest says", () => {
  for (const icon of manifest.icons) {
    assert.ok(fs.existsSync(path.join(root, icon.src)), icon.src + " missing");
    if (icon.type === "image/png") { const [w, h] = pngSize(icon.src); assert.equal(`${w}x${h}`, icon.sizes, icon.src); }
  }
  assert.deepEqual(pngSize("icons/apple-touch-icon.png"), [180, 180]);
});

test("index.html links the manifest, theme colour and a viewport for phones", () => {
  assert.match(html, /rel="manifest" href="manifest\.webmanifest"/);
  assert.match(html, /name="theme-color"/);
  assert.match(html, /name="viewport"[^>]*width=device-width/);
  assert.match(html, /rel="apple-touch-icon"/);
});

test("service worker precaches files that exist, and every script of index.html is in the list", () => {
  const list = [...sw.match(/const CORE = \[([\s\S]*?)\];/)[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]);
  for (const f of list) if (f !== "./") assert.ok(fs.existsSync(path.join(root, f)), f + " is in CORE but missing on disk");
  const scripts = [...html.matchAll(/<script src="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(scripts.length >= 8);
  for (const s of scripts) assert.ok(list.includes(s), s + " is loaded by index.html but not precached (offline would break)");
  for (const i of manifest.icons) assert.ok(list.includes(i.src), i.src + " not precached");
});

test("service worker revalidates with the server so updates are not held back by the HTTP cache", () => {
  assert.match(sw, /fetch\(req, \{ cache: "no-cache" \}\)/);
});
