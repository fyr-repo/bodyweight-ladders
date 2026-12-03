// Draws the app icon and writes it as SVG and PNG files to public/icons/.
// No dependencies: shapes are rasterised here and encoded with node:zlib.
// Run with `npm run icons` after changing the design, then commit the output.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { crc32, deflateSync } from 'node:zlib';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'icons');
const BG = '#15181e';
const BAR_COLORS = ['#3fb56f', '#4d86e8', '#ec9445', '#e35d5d']; // Beginner, Intermediate, Advanced, Elite

// Everything is laid out on a 512×512 canvas and scaled on output.
function background(rounded) {
  return { x: 0, y: 0, w: 512, h: 512, r: rounded ? 112 : 0, color: BG };
}

// Four ascending bars (a "ladder"), centred on the canvas.
function bars(scale) {
  const w = 66 * scale;
  const gap = 18 * scale;
  const heights = [96, 160, 224, 288].map((h) => h * scale);
  const x0 = 256 - (4 * w + 3 * gap) / 2;
  const bottom = 256 + heights[3] / 2;
  return heights.map((h, k) => ({
    x: x0 + k * (w + gap),
    y: bottom - h,
    w,
    h,
    r: 12 * scale,
    color: BAR_COLORS[k],
  }));
}

function inside(px, py, s) {
  if (px < s.x || px > s.x + s.w || py < s.y || py > s.y + s.h) return false;
  if (!s.r) return true;
  const cx = Math.min(Math.max(px, s.x + s.r), s.x + s.w - s.r);
  const cy = Math.min(Math.max(py, s.y + s.r), s.y + s.h - s.r);
  return (px - cx) ** 2 + (py - cy) ** 2 <= s.r ** 2;
}

const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));

// Rasterise with 4×4 supersampling for smooth edges. Returns straight-alpha RGBA.
function rasterise(size, shapes) {
  const SS = 4;
  const k = 512 / size;
  const rgba = Buffer.alloc(size * size * 4);
  const colors = shapes.map((s) => hex(s.color));
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let r = 0, g = 0, b = 0, covered = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const px = (x + (sx + 0.5) / SS) * k;
          const py = (y + (sy + 0.5) / SS) * k;
          for (let i = shapes.length - 1; i >= 0; i--) {
            if (inside(px, py, shapes[i])) {
              r += colors[i][0]; g += colors[i][1]; b += colors[i][2]; covered++;
              break;
            }
          }
        }
      }
      const o = (y * size + x) * 4;
      if (covered) {
        rgba[o] = Math.round(r / covered);
        rgba[o + 1] = Math.round(g / covered);
        rgba[o + 2] = Math.round(b / covered);
        rgba[o + 3] = Math.round((covered / (SS * SS)) * 255);
      }
    }
  }
  return rgba;
}

function png(size, rgba) {
  const stride = size * 4 + 1;
  const raw = Buffer.alloc(stride * size);
  for (let y = 0; y < size; y++) rgba.copy(raw, y * stride + 1, y * size * 4, (y + 1) * size * 4);
  const chunk = (type, data) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body) >>> 0);
    return Buffer.concat([len, body, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // colour type RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function svg(shapes) {
  const rects = shapes
    .map((s) => `<rect x="${+s.x.toFixed(2)}" y="${+s.y.toFixed(2)}" width="${+s.w.toFixed(2)}" height="${+s.h.toFixed(2)}"${s.r ? ` rx="${+s.r.toFixed(2)}"` : ''} fill="${s.color}"/>`)
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">${rects}</svg>\n`;
}

const standard = [background(true), ...bars(1)]; // rounded tile, transparent corners
const fullBleed = (scale) => [background(false), ...bars(scale)]; // OS applies its own mask

mkdirSync(OUT, { recursive: true });
const files = {
  'icon.svg': svg(standard),
  'favicon-32.png': png(32, rasterise(32, standard)),
  'icon-192.png': png(192, rasterise(192, standard)),
  'icon-512.png': png(512, rasterise(512, standard)),
  // Maskable: artwork kept inside the central safe circle (radius 40%).
  'icon-maskable-512.png': png(512, rasterise(512, fullBleed(0.8))),
  // iOS rounds the corners itself and ignores transparency.
  'apple-touch-icon.png': png(180, rasterise(180, fullBleed(0.9))),
};
for (const [name, data] of Object.entries(files)) {
  writeFileSync(join(OUT, name), data);
  console.log(`wrote public/icons/${name} (${data.length} bytes)`);
}
