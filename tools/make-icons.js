// Draws the home-screen icons (icons/icon-192.png, icons/icon-512.png) with no dependencies: node tools/make-icons.js
// A white speech bubble with a blue V on the app's blue, kept inside the central 80% so Android's mask never cuts it.
"use strict";
const fs = require("fs"), path = require("path"), zlib = require("zlib");

const BLUE = [0x24, 0x49, 0xc8], WHITE = [255, 255, 255];
function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}
function inTri(px, py, [a, b, c]) {
  const s = (p, q, r) => (p[0] - r[0]) * (q[1] - r[1]) - (q[0] - r[0]) * (p[1] - r[1]), P = [px, py];
  const d1 = s(P, a, b), d2 = s(P, b, c), d3 = s(P, c, a);
  return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0));
}
// Colour at a point in unit coordinates (0..1).
function colour(x, y) {
  const V = segDist(x, y, 0.38, 0.38, 0.5, 0.6) < 0.045 || segDist(x, y, 0.5, 0.6, 0.62, 0.38) < 0.045;
  const bubble = Math.hypot(x - 0.5, y - 0.48) < 0.25 || inTri(x, y, [[0.36, 0.62], [0.47, 0.71], [0.3, 0.8]]);
  return bubble && !V ? WHITE : BLUE;
}
function png(size) {
  const S = 4, raw = Buffer.alloc((size * 3 + 1) * size);   // 4x4 supersampling for smooth edges
  for (let y = 0; y < size; y++) {
    raw[y * (size * 3 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const acc = [0, 0, 0];
      for (let i = 0; i < S; i++) for (let j = 0; j < S; j++) { const c = colour((x + (i + 0.5) / S) / size, (y + (j + 0.5) / S) / size); acc[0] += c[0]; acc[1] += c[1]; acc[2] += c[2]; }
      acc.forEach((v, k) => { raw[y * (size * 3 + 1) + 1 + x * 3 + k] = Math.round(v / (S * S)); });
    }
  }
  const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = b => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const t = Buffer.from(type), len = Buffer.alloc(4), c = Buffer.alloc(4); len.writeUInt32BE(data.length); c.writeUInt32BE(crc(Buffer.concat([t, data]))); return Buffer.concat([len, t, data, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 2;   // 8-bit RGB
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
}
const dir = path.join(__dirname, "..", "icons");
fs.mkdirSync(dir, { recursive: true });
for (const n of [192, 512]) fs.writeFileSync(path.join(dir, `icon-${n}.png`), png(n));
console.log("Wrote icons/icon-192.png and icons/icon-512.png");
