// Generates the PWA icons (no dependencies: tiny rasterizer + PNG encoder on node:zlib).
//
//   node scripts/build-icons.mjs
//
// Writes public/icons/: icon.svg, maskable.svg, icon-192.png, icon-512.png,
// maskable-192.png, maskable-512.png, apple-touch-icon.png (180, opaque),
// and public/favicon.svg. Brand: violet -> pink -> orange gradient + white paper plane.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'public/icons');

export const STOPS = [[0, [124, 58, 237]], [0.55, [219, 39, 119]], [1, [249, 115, 22]]];
// Paper plane in unit coordinates (0..1), drawn inside the safe zone.
export const PLANE = [
  { pts: [[0.80, 0.21], [0.17, 0.47], [0.41, 0.56]], alpha: 1 },
  { pts: [[0.80, 0.21], [0.41, 0.56], [0.53, 0.81]], alpha: 0.82 },
  { pts: [[0.41, 0.56], [0.45, 0.70], [0.53, 0.81]], alpha: 0.6 },
];

const hex = c => '#' + c.map(v => v.toString(16).padStart(2, '0')).join('');

function gradient(t) {
  t = Math.min(1, Math.max(0, t));
  for (let i = 1; i < STOPS.length; i++) {
    const [p1, c1] = STOPS[i], [p0, c0] = STOPS[i - 1];
    if (t <= p1) { const k = (t - p0) / (p1 - p0); return c0.map((v, j) => Math.round(v + (c1[j] - v) * k)); }
  }
  return STOPS.at(-1)[1];
}

function inTri([a, b, c], x, y) {
  const s = (p, q) => (x - q[0]) * (p[1] - q[1]) - (p[0] - q[0]) * (y - q[1]);
  const d1 = s(a, b), d2 = s(b, c), d3 = s(c, a);
  return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0));
}

function inRoundRect(x, y, r) {
  const cx = Math.min(Math.max(x, r), 1 - r), cy = Math.min(Math.max(y, r), 1 - r);
  return (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
}

/** RGBA pixels. maskable: full bleed + plane scaled to the 80% safe zone; else rounded square. */
export function render(size, { maskable = false, opaque = false } = {}) {
  const px = Buffer.alloc(size * size * 4);
  const SS = 4; // 4x4 supersampling
  const scale = maskable ? 0.72 : 0.86, off = (1 - scale) / 2;
  const radius = maskable || opaque ? 0 : 0.22;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let r = 0, g = 0, b = 0, a = 0;
    for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
      const u = (x + (sx + 0.5) / SS) / size, v = (y + (sy + 0.5) / SS) / size;
      if (radius && !inRoundRect(u, v, radius)) continue;
      let c = gradient((u + v) / 2);
      const pu = (u - off) / scale, pv = (v - off) / scale;
      for (const tri of PLANE) if (inTri(tri.pts, pu, pv)) c = c.map(ch => Math.round(ch + (255 - ch) * tri.alpha));
      r += c[0]; g += c[1]; b += c[2]; a += 255;
    }
    const n = SS * SS, i = (y * size + x) * 4, cov = a / n;
    if (cov) { px[i] = Math.round(r / (a / 255)); px[i + 1] = Math.round(g / (a / 255)); px[i + 2] = Math.round(b / (a / 255)); }
    px[i + 3] = Math.round(cov);
  }
  return px;
}

const CRC = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
const crc32 = buf => { let c = -1; for (const byte of buf) c = CRC[(c ^ byte) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}

export function png(size, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; // 8-bit RGBA
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0)),
  ]);
}

export function svg({ maskable = false } = {}) {
  const scale = maskable ? 0.72 : 0.86, off = (1 - scale) / 2, S = 512;
  const pt = ([u, v]) => `${((off + u * scale) * S).toFixed(1)},${((off + v * scale) * S).toFixed(1)}`;
  const stops = STOPS.map(([o, c]) => `<stop offset="${o}" stop-color="${hex(c)}"/>`).join('');
  const tris = PLANE.map(t => `<polygon points="${t.pts.map(pt).join(' ')}" fill="#fff" fill-opacity="${t.alpha}"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${S} ${S}"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">${stops}</linearGradient></defs><rect width="${S}" height="${S}"${maskable ? '' : ` rx="${0.22 * S}"`} fill="url(#g)"/>${tris}</svg>\n`;
}

export function build() {
  fs.mkdirSync(OUT, { recursive: true });
  const files = {
    'icon-192.png': png(192, render(192)),
    'icon-512.png': png(512, render(512)),
    'maskable-192.png': png(192, render(192, { maskable: true })),
    'maskable-512.png': png(512, render(512, { maskable: true })),
    'apple-touch-icon.png': png(180, render(180, { opaque: true })),
    'icon.svg': svg(),
    'maskable.svg': svg({ maskable: true }),
  };
  for (const [name, data] of Object.entries(files)) fs.writeFileSync(path.join(OUT, name), data);
  fs.writeFileSync(path.join(ROOT, 'public/favicon.svg'), svg());
  return Object.keys(files);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  console.log('wrote', build().join(', '));
}
