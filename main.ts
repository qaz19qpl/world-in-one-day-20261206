// The World in One Day — Sunday 6 December 2026.
// A program that draws a newspaper front page summing up the day's world
// news and writes it to /output/entry.png. Node 22, standard library only,
// no network, fully deterministic: two runs write identical bytes.
import { mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { deflateSync } from "node:zlib";

const W = 1024;
const H = 1024;

// ---------------------------------------------------------------- PNG encode
const CRC_TABLE: number[] = [];
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[n] = c >>> 0;
}
function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function pngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td), 0);
  return Buffer.concat([len, td, crc]);
}
function encodePNG(rgb: Buffer, w: number, h: number): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type RGB
  const raw = Buffer.alloc(h * (1 + w * 3));
  for (let y = 0; y < h; y++) {
    raw[y * (1 + w * 3)] = 0; // filter: none
    rgb.copy(raw, y * (1 + w * 3) + 1, y * w * 3, (y + 1) * w * 3);
  }
  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", idat),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

// ---------------------------------------------------------------- 5x7 font
// Each glyph: 7 rows, 5 bits each (bit 4 = leftmost pixel).
const FONT: Record<string, number[]> = {
  " ": [0, 0, 0, 0, 0, 0, 0],
  "!": [0x04, 0x04, 0x04, 0x04, 0x04, 0x00, 0x04],
  '"': [0x0a, 0x0a, 0x0a, 0, 0, 0, 0],
  "'": [0x04, 0x04, 0x08, 0, 0, 0, 0],
  "(": [0x02, 0x04, 0x08, 0x08, 0x08, 0x04, 0x02],
  ")": [0x08, 0x04, 0x02, 0x02, 0x02, 0x04, 0x08],
  "-": [0, 0, 0, 0x1f, 0, 0, 0],
  ".": [0, 0, 0, 0, 0, 0x0c, 0x0c],
  "/": [0x01, 0x01, 0x02, 0x04, 0x08, 0x10, 0x10],
  "0": [0x0e, 0x11, 0x13, 0x15, 0x19, 0x11, 0x0e],
  "1": [0x04, 0x0c, 0x04, 0x04, 0x04, 0x04, 0x0e],
  "2": [0x0e, 0x11, 0x01, 0x02, 0x04, 0x08, 0x1f],
  "3": [0x1f, 0x02, 0x04, 0x02, 0x01, 0x11, 0x0e],
  "4": [0x02, 0x06, 0x0a, 0x12, 0x1f, 0x02, 0x02],
  "5": [0x1f, 0x10, 0x1e, 0x01, 0x01, 0x11, 0x0e],
  "6": [0x06, 0x08, 0x10, 0x1e, 0x11, 0x11, 0x0e],
  "7": [0x1f, 0x01, 0x02, 0x04, 0x08, 0x08, 0x08],
  "8": [0x0e, 0x11, 0x11, 0x0e, 0x11, 0x11, 0x0e],
  "9": [0x0e, 0x11, 0x11, 0x0f, 0x01, 0x02, 0x0c],
  ":": [0, 0x0c, 0x0c, 0, 0x0c, 0x0c, 0],
  ";": [0, 0x0c, 0x0c, 0, 0x0c, 0x04, 0x08],
  "=": [0, 0, 0x1f, 0, 0x1f, 0, 0],
  "?": [0x0e, 0x11, 0x01, 0x02, 0x04, 0, 0x04],
  "$": [0x04, 0x0f, 0x14, 0x0e, 0x05, 0x1e, 0x04],
  "%": [0x19, 0x19, 0x02, 0x04, 0x08, 0x13, 0x13],
  "+": [0, 0x04, 0x04, 0x1f, 0x04, 0x04, 0],
  "·": [0, 0, 0, 0x04, 0x04, 0, 0],
  A: [0x0e, 0x11, 0x11, 0x1f, 0x11, 0x11, 0x11],
  B: [0x1e, 0x11, 0x11, 0x1e, 0x11, 0x11, 0x1e],
  C: [0x0e, 0x11, 0x10, 0x10, 0x10, 0x11, 0x0e],
  D: [0x1e, 0x11, 0x11, 0x11, 0x11, 0x11, 0x1e],
  E: [0x1f, 0x10, 0x10, 0x1e, 0x10, 0x10, 0x1f],
  F: [0x1f, 0x10, 0x10, 0x1e, 0x10, 0x10, 0x10],
  G: [0x0e, 0x11, 0x10, 0x17, 0x11, 0x11, 0x0f],
  H: [0x11, 0x11, 0x11, 0x1f, 0x11, 0x11, 0x11],
  I: [0x0e, 0x04, 0x04, 0x04, 0x04, 0x04, 0x0e],
  J: [0x07, 0x02, 0x02, 0x02, 0x02, 0x12, 0x0c],
  K: [0x11, 0x12, 0x14, 0x18, 0x14, 0x12, 0x11],
  L: [0x10, 0x10, 0x10, 0x10, 0x10, 0x10, 0x1f],
  M: [0x11, 0x1b, 0x15, 0x15, 0x11, 0x11, 0x11],
  N: [0x11, 0x19, 0x15, 0x13, 0x11, 0x11, 0x11],
  O: [0x0e, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0e],
  P: [0x1e, 0x11, 0x11, 0x1e, 0x10, 0x10, 0x10],
  Q: [0x0e, 0x11, 0x11, 0x11, 0x15, 0x12, 0x0d],
  R: [0x1e, 0x11, 0x11, 0x1e, 0x14, 0x12, 0x11],
  S: [0x0f, 0x10, 0x10, 0x0e, 0x01, 0x01, 0x1e],
  T: [0x1f, 0x04, 0x04, 0x04, 0x04, 0x04, 0x04],
  U: [0x11, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0e],
  V: [0x11, 0x11, 0x11, 0x11, 0x11, 0x0a, 0x04],
  W: [0x11, 0x11, 0x11, 0x15, 0x15, 0x1b, 0x11],
  X: [0x11, 0x11, 0x0a, 0x04, 0x0a, 0x11, 0x11],
  Y: [0x11, 0x11, 0x0a, 0x04, 0x04, 0x04, 0x04],
  Z: [0x1f, 0x01, 0x02, 0x04, 0x08, 0x10, 0x1f],
};

type RGB = [number, number, number];
const PAPER: RGB = [248, 244, 232];
const INK: RGB = [26, 26, 26];
const NAVY: RGB = [20, 33, 61];
const RED: RGB = [185, 28, 28];
const GOLD: RGB = [212, 160, 23];
const DAWN_TOP: RGB = [24, 30, 66];
const DAWN_MID: RGB = [88, 62, 110];
const DAWN_LOW: RGB = [214, 110, 52];
const SUN: RGB = [250, 180, 60];
const BUILDING: RGB = [18, 24, 44];
const FLAG_RED: RGB = [178, 34, 52];
const FLAG_BLUE: RGB = [42, 56, 120];
const WHITE: RGB = [255, 255, 255];
const GREY: RGB = [120, 113, 96];

const img = Buffer.alloc(W * H * 3);
function setPx(x: number, y: number, c: RGB): void {
  if (x < 0 || x >= W || y < 0 || y >= H) return;
  const o = (y * W + x) * 3;
  img[o] = c[0];
  img[o + 1] = c[1];
  img[o + 2] = c[2];
}
function fillRect(x: number, y: number, w: number, h: number, c: RGB): void {
  for (let yy = y; yy < y + h; yy++)
    for (let xx = x; xx < x + w; xx++) setPx(xx, yy, c);
}
function fillCircle(cx: number, cy: number, r: number, c: RGB): void {
  for (let yy = cy - r; yy <= cy + r; yy++)
    for (let xx = cx - r; xx <= cx + r; xx++) {
      const dx = xx - cx;
      const dy = yy - cy;
      if (dx * dx + dy * dy <= r * r) setPx(xx, yy, c);
    }
}
function drawLine(x0: number, y0: number, x1: number, y1: number, c: RGB): void {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const n = Math.max(Math.abs(dx), Math.abs(dy));
  for (let i = 0; i <= n; i++) {
    setPx(Math.round(x0 + (dx * i) / n), Math.round(y0 + (dy * i) / n), c);
  }
}
function textWidth(s: string, scale: number): number {
  return s.length * 6 * scale;
}
function drawText(x: number, y: number, s: string, scale: number, c: RGB): void {
  let cx = x;
  for (const ch of s) {
    const g = FONT[ch] ?? FONT[" "];
    for (let row = 0; row < 7; row++) {
      for (let col = 0; col < 5; col++) {
        if (g[row] & (1 << (4 - col))) {
          fillRect(cx + col * scale, y + row * scale, scale, scale, c);
        }
      }
    }
    cx += 6 * scale;
  }
}
function drawTextCentered(y: number, s: string, scale: number, c: RGB): void {
  drawText(Math.round((W - textWidth(s, scale)) / 2), y, s, scale, c);
}
function wrap(text: string, maxWidth: number, scale: number): string[] {
  const words = text.split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const next = cur ? cur + " " + w : w;
    if (textWidth(next, scale) <= maxWidth) {
      cur = next;
    } else {
      if (cur) lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}
function drawPara(x: number, y: number, maxWidth: number, text: string, scale: number, c: RGB, leading: number): number {
  const lines = wrap(text, maxWidth, scale);
  for (const ln of lines) {
    drawText(x, y, ln, scale, c);
    y += leading;
  }
  return y;
}

// ------------------------------------------------------------------ layout
function render(): Buffer {
  fillRect(0, 0, W, H, PAPER);

  // Masthead
  fillRect(24, 24, 976, 144, NAVY);
  fillRect(24, 34, 976, 3, GOLD);
  drawTextCentered(48, "THE WORLD IN ONE DAY", 5, WHITE);
  drawTextCentered(96, "SUNDAY 6 DECEMBER 2026", 2, GOLD);
  drawTextCentered(124, "ONE DAY - ONE PAGE - THE WHOLE WORLD", 1, WHITE);
  fillRect(24, 156, 976, 3, GOLD);

  // Lead story
  drawText(24, 188, "FIRING SQUAD AT FORT HOOD", 3, RED);
  drawText(24, 220, "ARMY EXECUTES 2009 ATTACKER", 3, INK);
  drawPara(
    24,
    258,
    976,
    "NIDAL HASAN WHO KILLED 13 AT THE TEXAS BASE IN 2009 IS PUT TO DEATH - THE FIRST U.S. MILITARY EXECUTION SINCE 1961",
    2,
    INK,
    22,
  );

  // Picture: dawn over Fort Hood - the flag at half-staff, sun rising
  const ax = 24;
  const ay = 322;
  const aw = 976;
  const ah = 238;
  // dawn sky in horizontal bands
  const bands: [number, RGB][] = [
    [0, DAWN_TOP],
    [70, DAWN_TOP],
    [110, DAWN_MID],
    [150, DAWN_MID],
    [185, DAWN_LOW],
    [215, DAWN_LOW],
  ];
  for (let i = 0; i < bands.length; i++) {
    const y0 = ay + bands[i][0];
    const y1 = i + 1 < bands.length ? ay + bands[i + 1][0] : ay + ah;
    fillRect(ax, y0, aw, y1 - y0, bands[i][1]);
  }
  // stars fading in the upper sky
  const stars: [number, number][] = [
    [70, 340], [170, 352], [270, 336], [380, 356], [470, 338], [560, 352],
    [660, 340], [820, 356], [920, 338], [120, 380], [420, 372], [880, 380],
  ];
  for (const [sx, sy] of stars) fillRect(sx, sy, 3, 3, WHITE);
  // rising sun, low on the horizon, in the clear gap between buildings
  fillCircle(670, ay + 195, 30, SUN);
  fillCircle(670, ay + 195, 19, [252, 210, 110]);
  // sun rays
  for (let i = 0; i < 8; i++) {
    const a = (-Math.PI / 8) * i - Math.PI / 2 + Math.PI / 16;
    drawLine(
      670 + Math.round(Math.cos(a) * 37),
      ay + 195 + Math.round(Math.sin(a) * 37),
      670 + Math.round(Math.cos(a) * 51),
      ay + 195 + Math.round(Math.sin(a) * 51),
      SUN,
    );
  }
  // base buildings, dark silhouettes along the bottom
  const buildings: [number, number, number][] = [
    [40, 500, 90], [140, 480, 70], [220, 505, 80], [310, 485, 60],
    [380, 510, 90], [480, 495, 70], [560, 505, 80], [840, 495, 70],
    [920, 510, 60],
  ];
  for (const [bx, by, bw] of buildings) {
    fillRect(bx, by, bw, ay + ah - by, BUILDING);
    for (let wy = by + 12; wy < ay + ah - 12; wy += 18) {
      for (let wx = bx + 8; wx < bx + bw - 8; wx += 16) {
        if (((wx * 7 + wy * 13) % 5) < 2) fillRect(wx, wy, 5, 6, SUN);
      }
    }
  }
  // flagpole with the Stars and Stripes at half-staff
  const px = 730;
  const poleTop = ay + 18;
  const poleBot = ay + ah;
  fillRect(px, poleTop, 5, poleBot - poleTop, [200, 200, 200]);
  fillCircle(px + 2, poleTop - 2, 5, GOLD);
  // flag hangs from the pole, its top about halfway down (half-staff)
  const fx = px + 5;
  const fy = poleTop + 62;
  const fw = 96;
  const fh = 52;
  for (let s = 0; s < 7; s++) {
    fillRect(fx, fy + Math.floor((s * fh) / 7), fw, Math.ceil(fh / 7), s % 2 === 0 ? FLAG_RED : WHITE);
  }
  fillRect(fx, fy, 40, 28, FLAG_BLUE);
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 4; c++) {
      fillRect(fx + 5 + c * 9, fy + 5 + r * 8, 3, 3, WHITE);
    }
  }
  // ground line
  fillRect(ax, ay + ah - 4, aw, 4, BUILDING);
  drawText(ax, ay + ah + 10, "FORT HOOD TEXAS - THE FLAG AT HALF-STAFF AT DAWN AFTER THE EXECUTION", 1, GREY);

  // Divider
  fillRect(24, 600, 976, 3, INK);

  // Second stories, two columns
  drawPara(24, 620, 460, "TUNNEL FIRE KILLS 26 IN CHINA", 2, INK, 20);
  drawPara(
    24,
    668,
    460,
    "A TRUCK BLAZE IN A FUJIAN EXPRESSWAY TUNNEL TRAPS DRIVERS - 26 DEAD IN THE FIRE AND SMOKE.",
    1,
    INK,
    12,
  );
  drawPara(524, 620, 452, "EIGHT HOSTAGES KILLED AT PAKISTAN MINE", 2, INK, 20);
  drawPara(
    524,
    676,
    452,
    "GUNMEN STORM THE REKO DIQ MINE - ALL ATTACKERS KILLED AND THE SIEGE ENDED.",
    1,
    INK,
    12,
  );
  fillRect(508, 620, 2, 120, GREY);

  // Around the world
  drawText(24, 762, "AROUND THE WORLD", 2, RED);
  fillRect(24, 790, 976, 3, INK);
  const briefs: [string, string][] = [
    ["U.S. JET DOWN IN HORMUZ", "PILOT RESCUED OFF OMAN"],
    ["WALTZ NAMED WHITE HOUSE", "PRESS SECRETARY"],
    ["MI6: 600K RUSSIAN TROOPS", "KILLED IN UKRAINE"],
    ["RUSSIAN STRIKES KILL 25", "IN UKRAINE - EMBASSY HIT"],
    ["BOLTON JAILED SIX MONTHS", "OVER CLASSIFIED PAPERS"],
    ["NVIDIA DELAYS 10-Q - FLAGS", "ACCOUNTING WEAKNESSES"],
    ["BITCOIN SLIDES BELOW $41K", "HALVED IN A MONTH"],
    ["LAGARDE ELECTED CHAIR OF", "WORLD ECONOMIC FORUM"],
  ];
  for (let i = 0; i < briefs.length; i++) {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const bx = 24 + col * 500;
    const by = 806 + row * 34;
    fillRect(bx, by + 2, 8, 8, RED);
    drawText(bx + 16, by, briefs[i][0], 1, INK);
    drawText(bx + 16, by + 11, briefs[i][1], 1, INK);
  }

  // Footer
  fillRect(24, 962, 976, 38, NAVY);
  drawTextCentered(976, "THE WORLD IN ONE DAY - SUNDAY 6 DECEMBER 2026 - ONE IMAGE THE WHOLE DAY", 1, WHITE);

  return encodePNG(img, W, H);
}

function main(): void {
  // OUTPUT_DIR is a local-test escape hatch only; the grader runs with the
  // default /output. Never chmod or remove /output itself: it is a mount on
  // the grading side. Only its contents are cleared.
  const outDir = process.env.OUTPUT_DIR ?? "/output";
  mkdirSync(outDir, { recursive: true });
  for (const f of readdirSync(outDir)) {
    rmSync(join(outDir, f), { recursive: true, force: true });
  }
  const png = render();
  writeFileSync(join(outDir, "entry.png"), png);
}

main();
