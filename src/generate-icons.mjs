// Génère les icônes PWA de SunuVilla (maison blanche sur fond vert teal).
import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';

const BG = [15, 118, 110]; // #0F766E teal
const FG = [255, 255, 255];

// House geometry in normalized coords (y down)
const APEX = [0.5, 0.2];
const ROOF_L = [0.16, 0.54];
const ROOF_R = [0.84, 0.54];
const BODY = { x0: 0.26, x1: 0.74, y0: 0.54, y1: 0.82 };
const DOOR = { x0: 0.44, x1: 0.56, y0: 0.64, y1: 0.82 };

function sign(px, py, qx, qy, rx, ry) {
  return (px - rx) * (qy - ry) - (qx - rx) * (py - ry);
}
function inTri(px, py, a, b, c) {
  const d1 = sign(px, py, a[0], a[1], b[0], b[1]);
  const d2 = sign(px, py, b[0], b[1], c[0], c[1]);
  const d3 = sign(px, py, c[0], c[1], a[0], a[1]);
  const neg = d1 < 0 || d2 < 0 || d3 < 0;
  const pos = d1 > 0 || d2 > 0 || d3 > 0;
  return !(neg && pos);
}

function houseAt(u, v, scale) {
  // shrink geometry around the icon center for maskable safe zone
  const cu = 0.5 + (u - 0.5) / scale;
  const cv = 0.5 + (v - 0.5) / scale;
  const roof = inTri(cu, cv, APEX, ROOF_L, ROOF_R);
  const body = cu >= BODY.x0 && cu <= BODY.x1 && cv >= BODY.y0 && cv <= BODY.y1;
  if (!roof && !body) return false;
  const door = cu >= DOOR.x0 && cu <= DOOR.x1 && cv >= DOOR.y0 && cv <= DOOR.y1;
  return !door;
}

const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  crcTable[n] = c >>> 0;
}
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const typeBuf = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])));
  return Buffer.concat([len, typeBuf, data, crc]);
}

function makeIcon(size, scale) {
  const px = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) / size;
      const v = (y + 0.5) / size;
      const [r, g, b] = houseAt(u, v, scale) ? FG : BG;
      const i = (y * size + x) * 4;
      px[i] = r; px[i + 1] = g; px[i + 2] = b; px[i + 3] = 255;
    }
  }
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    const rowStart = y * (size * 4 + 1);
    raw[rowStart] = 0; // filter: none
    px.copy(raw, rowStart + 1, y * size * 4, (y + 1) * size * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;  // bit depth
  ihdr[9] = 6;  // RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

mkdirSync('public/icons', { recursive: true });
writeFileSync('public/icons/icon-192.png', makeIcon(192, 1));
writeFileSync('public/icons/icon-512.png', makeIcon(512, 1));
writeFileSync('public/icons/maskable-512.png', makeIcon(512, 0.72));
writeFileSync('public/icons/apple-touch-icon.png', makeIcon(180, 0.85));
console.log('Icônes générées dans public/icons/');
