// 1200x630 Open Graph card for a shared My 9 Games list. Titles only; covers stay in the app.
import { deflateSync } from 'node:zlib';
import { fail, methodOk, query, send } from './_util.mjs';

const W = 1200, H = 630;

function crc32(buf) {
  let c = ~0;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}

function chunk(type, data) {
  const t = Buffer.from(type);
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([t, data])));
  return Buffer.concat([len, t, data, crc]);
}

function png(rgba) {
  const raw = Buffer.alloc((W * 4 + 1) * H);
  for (let y = 0; y < H; y++) {
    raw[y * (W * 4 + 1)] = 0;
    rgba.copy(raw, y * (W * 4 + 1) + 1, y * W * 4, (y + 1) * W * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// 5x7 caps, digits and a few marks. Enough for titles on the share card.
const FONT = {
  ' ': [0, 0, 0, 0, 0, 0, 0],
  A: [0x0e, 0x11, 0x11, 0x1f, 0x11, 0x11, 0x11],
  B: [0x1e, 0x11, 0x11, 0x1e, 0x11, 0x11, 0x1e],
  C: [0x0e, 0x11, 0x10, 0x10, 0x10, 0x11, 0x0e],
  D: [0x1e, 0x11, 0x11, 0x11, 0x11, 0x11, 0x1e],
  E: [0x1f, 0x10, 0x10, 0x1e, 0x10, 0x10, 0x1f],
  F: [0x1f, 0x10, 0x10, 0x1e, 0x10, 0x10, 0x10],
  G: [0x0e, 0x11, 0x10, 0x17, 0x11, 0x11, 0x0e],
  H: [0x11, 0x11, 0x11, 0x1f, 0x11, 0x11, 0x11],
  I: [0x0e, 0x04, 0x04, 0x04, 0x04, 0x04, 0x0e],
  J: [0x01, 0x01, 0x01, 0x01, 0x11, 0x11, 0x0e],
  K: [0x11, 0x12, 0x14, 0x18, 0x14, 0x12, 0x11],
  L: [0x10, 0x10, 0x10, 0x10, 0x10, 0x10, 0x1f],
  M: [0x11, 0x1b, 0x15, 0x15, 0x11, 0x11, 0x11],
  N: [0x11, 0x19, 0x15, 0x13, 0x11, 0x11, 0x11],
  O: [0x0e, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0e],
  P: [0x1e, 0x11, 0x11, 0x1e, 0x10, 0x10, 0x10],
  Q: [0x0e, 0x11, 0x11, 0x11, 0x15, 0x12, 0x0d],
  R: [0x1e, 0x11, 0x11, 0x1e, 0x14, 0x12, 0x11],
  S: [0x0e, 0x11, 0x10, 0x0e, 0x01, 0x11, 0x0e],
  T: [0x1f, 0x04, 0x04, 0x04, 0x04, 0x04, 0x04],
  U: [0x11, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0e],
  V: [0x11, 0x11, 0x11, 0x11, 0x11, 0x0a, 0x04],
  W: [0x11, 0x11, 0x11, 0x15, 0x15, 0x1b, 0x11],
  X: [0x11, 0x11, 0x0a, 0x04, 0x0a, 0x11, 0x11],
  Y: [0x11, 0x11, 0x0a, 0x04, 0x04, 0x04, 0x04],
  Z: [0x1f, 0x01, 0x02, 0x04, 0x08, 0x10, 0x1f],
  0: [0x0e, 0x11, 0x13, 0x15, 0x19, 0x11, 0x0e],
  1: [0x04, 0x0c, 0x04, 0x04, 0x04, 0x04, 0x0e],
  2: [0x0e, 0x11, 0x01, 0x06, 0x08, 0x10, 0x1f],
  3: [0x1e, 0x01, 0x01, 0x0e, 0x01, 0x01, 0x1e],
  4: [0x02, 0x06, 0x0a, 0x12, 0x1f, 0x02, 0x02],
  5: [0x1f, 0x10, 0x1e, 0x01, 0x01, 0x11, 0x0e],
  6: [0x0e, 0x10, 0x10, 0x1e, 0x11, 0x11, 0x0e],
  7: [0x1f, 0x01, 0x02, 0x04, 0x08, 0x08, 0x08],
  8: [0x0e, 0x11, 0x11, 0x0e, 0x11, 0x11, 0x0e],
  9: [0x0e, 0x11, 0x11, 0x0f, 0x01, 0x01, 0x0e],
  ':': [0, 0x04, 0, 0, 0x04, 0, 0],
  '-': [0, 0, 0, 0x1f, 0, 0, 0],
  '.': [0, 0, 0, 0, 0, 0x04, 0],
  "'": [0x04, 0x04, 0, 0, 0, 0, 0],
  '/': [0x01, 0x02, 0x02, 0x04, 0x08, 0x08, 0x10],
};

function fill(px, x, y, w, h, r, g, b) {
  for (let yy = y; yy < y + h; yy++) {
    if (yy < 0 || yy >= H) continue;
    for (let xx = x; xx < x + w; xx++) {
      if (xx < 0 || xx >= W) continue;
      const i = (yy * W + xx) * 4;
      px[i] = r; px[i + 1] = g; px[i + 2] = b; px[i + 3] = 255;
    }
  }
}

function text(px, str, x, y, scale, r, g, b) {
  let cx = x;
  for (const ch of String(str).toUpperCase()) {
    const glyph = FONT[ch] || FONT['-'];
    for (let row = 0; row < 7; row++) {
      for (let col = 0; col < 5; col++) {
        if (glyph[row] & (1 << (4 - col))) fill(px, cx + col * scale, y + row * scale, scale, scale, r, g, b);
      }
    }
    cx += 6 * scale;
  }
}

function parseGames(raw) {
  return String(raw || '').split('|').slice(0, 9).map((part) => {
    const [title, year, platform] = part.split('~');
    return { title: (title || '').slice(0, 42), year: (year || '').slice(0, 4), platform: (platform || '').slice(0, 16) };
  });
}

export default async function handler(req, res) {
  if (!methodOk(req, res)) return;
  try {
    const title = String(query(req).get('n') || 'MY 9 GAMES').slice(0, 28);
    const games = parseGames(query(req).get('g'));
    while (games.length < 9) games.push({ title: '', year: '', platform: '' });
    const px = Buffer.alloc(W * H * 4, 0);
    fill(px, 0, 0, W, H, 8, 12, 11);
    fill(px, 24, 24, W - 48, H - 48, 14, 20, 18);
    fill(px, 24, 24, W - 48, 1, 92, 155, 127);
    fill(px, 24, H - 25, W - 48, 1, 92, 155, 127);
    fill(px, 24, 24, 1, H - 48, 92, 155, 127);
    fill(px, W - 25, 24, 1, H - 48, 92, 155, 127);
    text(px, 'KARPAGE ARCADE', 48, 44, 3, 92, 155, 127);
    text(px, title, 48, 78, 4, 232, 238, 235);
    const left = 48, top = 140, cw = 360, ch = 140, gap = 16;
    for (let i = 0; i < 9; i++) {
      const col = i % 3, row = Math.floor(i / 3);
      const x = left + col * (cw + gap);
      const y = top + row * (ch + gap);
      fill(px, x, y, cw, ch, 10, 16, 14);
      fill(px, x, y, cw, 1, 92, 155, 127);
      fill(px, x, y + ch - 1, cw, 1, 92, 155, 127);
      fill(px, x, y, 1, ch, 92, 155, 127);
      fill(px, x + cw - 1, y, 1, ch, 92, 155, 127);
      text(px, String(i + 1).padStart(2, '0'), x + 14, y + 14, 2, 92, 155, 127);
      const t = games[i].title || 'EMPTY';
      text(px, t.slice(0, 22), x + 14, y + 48, 2, 232, 238, 235);
      if (t.length > 22) text(px, t.slice(22, 44), x + 14, y + 68, 2, 232, 238, 235);
      const meta = [games[i].year, games[i].platform].filter(Boolean).join('  ');
      if (meta) text(px, meta, x + 14, y + 104, 2, 140, 160, 150);
    }
    send(res, 200, png(px), 'image/png', 'public, max-age=3600');
  } catch {
    fail(res, 500);
  }
}
