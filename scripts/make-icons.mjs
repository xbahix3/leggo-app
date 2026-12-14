// Draws the Leggo app icons as PNGs with no dependencies: a burgundy tile with an open book.
// Run: node scripts/make-icons.mjs
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const BG = [122, 31, 43];
const FG = [247, 243, 234];

function crc32(buf) {
  let c, crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(size, pixel) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const [r, g, b, a] = pixel(x + 0.5, y + 0.5);
      const o = y * (size * 4 + 1) + 1 + x * 4;
      raw[o] = r; raw[o + 1] = g; raw[o + 2] = b; raw[o + 3] = a;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

// Open book in unit coordinates (0..1), centred; `scale` shrinks it for the maskable safe zone.
function inBook(u, v, scale) {
  const x = (u - 0.5) / scale, y = (v - 0.5) / scale;
  // two pages: each a slightly curved quad from the spine at x=0
  const ax = Math.abs(x);
  if (ax > 0.3 || ax < 0.018) return false;
  const top = -0.17 + 0.05 * (ax / 0.3) ** 1.4 - 0.03 * Math.sin((ax / 0.3) * Math.PI);
  const bottom = 0.2 + 0.0 * ax - 0.025 * Math.sin((ax / 0.3) * Math.PI);
  return y > top && y < bottom;
}
function inLines(u, v, scale) {
  const x = (u - 0.5) / scale, y = (v - 0.5) / scale;
  const ax = Math.abs(x);
  if (ax < 0.07 || ax > 0.24) return false;
  for (const ly of [-0.07, 0.0, 0.07]) if (Math.abs(y - ly + 0.02 * Math.sin((ax / 0.3) * Math.PI)) < 0.011) return true;
  return false;
}
function render(size, { rounded, scale }) {
  const S = 4; // supersampling
  return png(size, (px, py) => {
    let fg = 0, cover = 0;
    for (let i = 0; i < S; i++) for (let j = 0; j < S; j++) {
      const u = (px - 0.5 + (i + 0.5) / S) / size, v = (py - 0.5 + (j + 0.5) / S) / size;
      let inside = true;
      if (rounded) {
        const r = 0.22, cx = Math.min(Math.max(u, r), 1 - r), cy = Math.min(Math.max(v, r), 1 - r);
        inside = (u - cx) ** 2 + (v - cy) ** 2 <= r * r;
      }
      if (!inside) continue;
      cover++;
      if (inBook(u, v, scale) && !inLines(u, v, scale)) fg++;
    }
    const n = S * S;
    if (!cover) return [0, 0, 0, 0];
    const t = fg / cover;
    const mix = (a, b) => Math.round(a + (b - a) * t);
    return [mix(BG[0], FG[0]), mix(BG[1], FG[1]), mix(BG[2], FG[2]), Math.round((cover / n) * 255)];
  });
}

writeFileSync('public/icons/icon-192.png', render(192, { rounded: true, scale: 1 }));
writeFileSync('public/icons/icon-512.png', render(512, { rounded: true, scale: 1 }));
writeFileSync('public/icons/icon-maskable-512.png', render(512, { rounded: false, scale: 0.78 }));
writeFileSync('public/icons/apple-touch-icon.png', render(180, { rounded: false, scale: 0.92 }));
writeFileSync(
  'public/icons/icon.svg',
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" rx="22" fill="#7a1f2b"/><path d="M48 33c-8-4-17-5-27-3v40c10-2 19-1 27 3zM52 33c8-4 17-5 27-3v40c-10-2-19-1-27 3z" fill="#f7f3ea"/></svg>\n`
);
console.log('icons written');
