// Generates the app icons (PNG) and icon.svg without any dependency:  node tools/make-icons.js
const fs = require("fs"), path = require("path"), zlib = require("zlib");
const OUT = path.join(__dirname, "..", "icons");
const BG = [8, 13, 20], ORANGE = [255, 122, 22], WHITE = [250, 248, 240], DARK = [20, 26, 36];

// A clownfish facing left, in a [-1,1] box. Returns an RGB colour or null.
function fish(x, y) {
  const body = ((x + 0.05) / 0.62) ** 2 + (y / 0.40) ** 2 <= 1;
  // tail fan on the right
  const tail = x > 0.46 && x < 0.95 && Math.abs(y) < (x - 0.40) * 0.78 + 0.02 && ((x - 0.46) / 0.49) ** 2 + 0 <= 1.2;
  const dorsal = x > -0.25 && x < 0.32 && y < 0 && y > -0.40 - 0.17 * Math.sin(Math.PI * (x + 0.25) / 0.57) && ((x - 0.03) / 0.30) ** 2 + ((y + 0.30) / 0.22) ** 2 <= 1;
  const belly = x > -0.05 && x < 0.22 && y > 0 && ((x - 0.08) / 0.15) ** 2 + ((y - 0.38) / 0.16) ** 2 <= 1;
  if (!(body || tail || dorsal || belly)) return null;
  const eye = (x + 0.40) ** 2 + (y + 0.08) ** 2 <= 0.055 ** 2;
  if (eye) return DARK;
  const band = (c, w) => Math.abs(x - (c + 0.05 * (y / 0.4) ** 2)) < w;
  if (body && (band(-0.27, 0.060) || band(0.10, 0.070))) return WHITE;
  if (tail && Math.abs(x - 0.50) < 0.035) return WHITE;
  return ORANGE;
}

function render(size, scale) {
  const px = Buffer.alloc(size * size * 4), SS = 3;
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    let r = 0, g = 0, b = 0;
    for (let sj = 0; sj < SS; sj++) for (let si = 0; si < SS; si++) {
      const x = ((i + (si + 0.5) / SS) / size * 2 - 1) / scale, y = ((j + (sj + 0.5) / SS) / size * 2 - 1) / scale;
      const c = fish(x, y) || BG; r += c[0]; g += c[1]; b += c[2];
    }
    const o = (j * size + i) * 4, n = SS * SS;
    px[o] = r / n; px[o + 1] = g / n; px[o + 2] = b / n; px[o + 3] = 255;
  }
  return px;
}

const crcTable = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = (buf) => { let c = 0xffffffff; for (const b of buf) c = crcTable[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]), crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(size, rgba) {
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6;
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) { raw[y * (size * 4 + 1)] = 0; rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4); }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
}

// "any" icons use most of the canvas; the maskable one keeps the fish inside the safe zone (centre 80%).
const jobs = [["icon-192.png", 192, 0.80], ["icon-512.png", 512, 0.80], ["icon-maskable-512.png", 512, 0.58], ["apple-touch-icon.png", 180, 0.74]];
for (const [name, size, scale] of jobs) { fs.writeFileSync(path.join(OUT, name), png(size, render(size, scale))); console.log("wrote", name); }

// SVG favicon (same drawing, vector)
fs.writeFileSync(path.join(OUT, "icon.svg"), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="#080d14"/>
  <g transform="translate(256 256) scale(205)">
    <clipPath id="b"><ellipse cx="-0.05" cy="0" rx="0.62" ry="0.40"/></clipPath>
    <path d="M0.40 0 L0.95 -0.40 Q1.02 0 0.95 0.40 Z" fill="#ff7a16"/>
    <path d="M-0.25 -0.36 Q0.03 -0.62 0.32 -0.36 Z" fill="#ff7a16"/>
    <ellipse cx="-0.05" cy="0" rx="0.62" ry="0.40" fill="#ff7a16"/>
    <g clip-path="url(#b)" fill="#faf8f0"><rect x="-0.33" y="-0.45" width="0.12" height="0.9"/><rect x="0.03" y="-0.45" width="0.14" height="0.9"/></g>
    <circle cx="-0.40" cy="-0.08" r="0.055" fill="#141a24"/>
  </g>
</svg>
`);
console.log("wrote icon.svg");
