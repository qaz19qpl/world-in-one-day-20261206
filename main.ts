// world-in-one-day-20261206
//
// Draws a newspaper front page summing up Sunday 6 December 2026 in a
// single 1024x1024 PNG. Deterministic, stdlib only, no network: the PNG
// encoder and the 5x7 bitmap font are implemented here from scratch.
//
// Run:  OUTPUT_DIR=/tmp/out1 node main.ts   (writes entry.png there)
// The program writes exactly one file, entry.png, into OUTPUT_DIR.

import * as fs from "node:fs";
import * as path from "node:path";
import * as zlib from "node:zlib";

// ---------------------------------------------------------------- PNG ----

const CRC_TABLE: Uint32Array = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "ascii");
  data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}

function encodePng(width: number, height: number, rgb: Uint8Array): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type: truecolour RGB
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  const stride = width * 3;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter: none
    Buffer.from(rgb.buffer, rgb.byteOffset + y * stride, stride).copy(
      raw,
      y * (stride + 1) + 1,
    );
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// ------------------------------------------------------------- font ------
//
// 5x7 bitmap font. Each glyph is 7 rows; each row is a 5-bit number, bit 4
// is the leftmost pixel. Only the characters the page needs are defined:
// A-Z, 0-9 and a small set of punctuation. Unknown characters draw blank.

const GLYPHS: Record<string, number[]> = {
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
  "0": [0x0e, 0x11, 0x13, 0x15, 0x19, 0x11, 0x0e],
  "1": [0x04, 0x0c, 0x04, 0x04, 0x04, 0x04, 0x0e],
  "2": [0x0e, 0x11, 0x01, 0x06, 0x08, 0x10, 0x1f],
  "3": [0x1f, 0x02, 0x04, 0x02, 0x01, 0x11, 0x0e],
  "4": [0x02, 0x06, 0x0a, 0x12, 0x1f, 0x02, 0x02],
  "5": [0x1f, 0x10, 0x1e, 0x01, 0x01, 0x11, 0x0e],
  "6": [0x06, 0x08, 0x10, 0x1e, 0x11, 0x11, 0x0e],
  "7": [0x1f, 0x01, 0x02, 0x04, 0x08, 0x08, 0x08],
  "8": [0x0e, 0x11, 0x11, 0x0e, 0x11, 0x11, 0x0e],
  "9": [0x0e, 0x11, 0x11, 0x0f, 0x01, 0x02, 0x0c],
  " ": [0, 0, 0, 0, 0, 0, 0],
  ".": [0, 0, 0, 0, 0, 0x0c, 0x0c],
  ",": [0, 0, 0, 0, 0x0c, 0x04, 0x08],
  "-": [0, 0, 0, 0x1f, 0, 0, 0],
  "'": [0x04, 0x04, 0x08, 0, 0, 0, 0],
  "/": [0x01, 0x01, 0x02, 0x04, 0x08, 0x10, 0x10],
  "(": [0x02, 0x04, 0x08, 0x08, 0x08, 0x04, 0x02],
  ")": [0x08, 0x04, 0x02, 0x02, 0x02, 0x04, 0x08],
  ":": [0, 0x0c, 0x0c, 0, 0x0c, 0x0c, 0],
  ";": [0, 0x0c, 0x0c, 0, 0x0c, 0x04, 0x08],
  $: [0x04, 0x0f, 0x14, 0x0e, 0x05, 0x1e, 0x04],
  "%": [0x19, 0x19, 0x02, 0x04, 0x08, 0x13, 0x13],
  "&": [0x0c, 0x12, 0x14, 0x08, 0x15, 0x12, 0x0d],
  "!": [0x04, 0x04, 0x04, 0x04, 0x04, 0, 0x04],
  "?": [0x0e, 0x11, 0x01, 0x02, 0x04, 0, 0x04],
  "+": [0, 0x04, 0x04, 0x1f, 0x04, 0x04, 0],
  "=": [0, 0, 0x1f, 0, 0x1f, 0, 0],
  '"': [0x0a, 0x0a, 0x0a, 0, 0, 0, 0],
  "\u2022": [0, 0x04, 0x0e, 0x0e, 0x0e, 0x04, 0],
};

// ----------------------------------------------------------- canvas ------

type RGB = [number, number, number];

const PAPER: RGB = [248, 244, 232];
const INK: RGB = [24, 24, 24];
const GREY: RGB = [90, 86, 76];
const RULE: RGB = [24, 24, 24];

class Page {
  readonly w = 1024;
  readonly h = 1024;
  private buf = new Uint8Array(1024 * 1024 * 3);

  constructor() {
    this.fillRect(0, 0, this.w, this.h, PAPER);
  }

  pixel(x: number, y: number, c: RGB): void {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 3;
    this.buf[i] = c[0];
    this.buf[i + 1] = c[1];
    this.buf[i + 2] = c[2];
  }

  fillRect(x: number, y: number, w: number, h: number, c: RGB): void {
    for (let yy = y; yy < y + h; yy++) {
      for (let xx = x; xx < x + w; xx++) this.pixel(xx, yy, c);
    }
  }

  hline(x: number, y: number, w: number, c: RGB, t = 1): void {
    this.fillRect(x, y, w, t, c);
  }

  vline(x: number, y: number, h: number, c: RGB, t = 1): void {
    this.fillRect(x, y, t, h, c);
  }

  frame(x: number, y: number, w: number, h: number, c: RGB, t = 1): void {
    this.hline(x, y, w, c, t);
    this.hline(x, y + h - t, w, c, t);
    this.vline(x, y, h, c, t);
    this.vline(x + w - t, y, h, c, t);
  }

  disc(cx: number, cy: number, r: number, c: RGB): void {
    for (let yy = cy - r; yy <= cy + r; yy++) {
      const dy = yy - cy;
      const half = Math.floor(Math.sqrt(r * r - dy * dy));
      for (let xx = cx - half; xx <= cx + half; xx++) this.pixel(xx, yy, c);
    }
  }

  // Text: each glyph is 5 wide, 1 column gap; scale multiplies everything.
  textWidth(s: string, scale: number): number {
    if (s.length === 0) return 0;
    return s.length * 6 * scale - scale;
  }

  drawText(x: number, y: number, s: string, scale: number, c: RGB): void {
    let cx = x;
    for (const ch of s) {
      const glyph = GLYPHS[ch] ?? GLYPHS[" "];
      for (let row = 0; row < 7; row++) {
        const bits = glyph[row];
        for (let col = 0; col < 5; col++) {
          if ((bits >> (4 - col)) & 1) {
            this.fillRect(cx + col * scale, y + row * scale, scale, scale, c);
          }
        }
      }
      cx += 6 * scale;
    }
  }

  drawCentred(y: number, s: string, scale: number, c: RGB): void {
    this.drawText(Math.floor((this.w - this.textWidth(s, scale)) / 2), y, s, scale, c);
  }

  // Greedy word wrap into lines no wider than maxWidth pixels.
  wrap(s: string, scale: number, maxWidth: number): string[] {
    const words = s.split(" ");
    const lines: string[] = [];
    let cur = "";
    for (const word of words) {
      const trial = cur === "" ? word : cur + " " + word;
      if (this.textWidth(trial, scale) <= maxWidth || cur === "") {
        cur = trial;
      } else {
        lines.push(cur);
        cur = word;
      }
    }
    if (cur !== "") lines.push(cur);
    return lines;
  }

  paragraph(x: number, y: number, s: string, scale: number, maxWidth: number, c: RGB): number {
    const lines = this.wrap(s, scale, maxWidth);
    const step = 9 * scale;
    lines.forEach((line, i) => this.drawText(x, y + i * step, line, scale, c));
    return y + lines.length * step;
  }

  toPng(): Buffer {
    return encodePng(this.w, this.h, this.buf);
  }
}

// ------------------------------------------------------------ art --------

function lerp(a: number, b: number, t: number): number {
  return Math.round(a + (b - a) * t);
}

function blend(c1: RGB, c2: RGB, t: number): RGB {
  return [lerp(c1[0], c2[0], t), lerp(c1[1], c2[1], t), lerp(c1[2], c2[2], t)];
}

// Dawn over the base: indigo sky warming to amber at the horizon, a low
// sun in the clear right-hand gap, dark barracks silhouettes along the
// bottom, and a flag flying at half-staff on the left.
function drawDawn(p: Page, x: number, y: number, w: number, h: number): void {
  const top: RGB = [28, 34, 74];
  const mid: RGB = [168, 74, 62];
  const low: RGB = [246, 186, 104];
  for (let row = 0; row < h; row++) {
    const t = row / h;
    const c = t < 0.55 ? blend(top, mid, t / 0.55) : blend(mid, low, (t - 0.55) / 0.45);
    p.hline(x, y + row, w, c);
  }

  // Low sun, kept clear of the buildings on the right side.
  const sunX = x + Math.floor(w * 0.8);
  const sunY = y + Math.floor(h * 0.52);
  p.disc(sunX, sunY, 46, [252, 214, 120]);
  p.disc(sunX, sunY, 34, [254, 232, 160]);

  // Barracks silhouettes: a row of dark blocks of varying heights.
  const ground = y + h - 26;
  const blocks: Array<[number, number, number]> = [
    // [offset from panel left, width, height]
    [0, 120, 64],
    [128, 92, 96],
    [228, 150, 58],
    [386, 84, 110],
    [478, 128, 72],
    [614, 96, 50],
  ];
  for (const [off, bw, bh] of blocks) {
    p.fillRect(x + off, ground - bh, bw, bh + 26, [22, 22, 34]);
    // A few lit windows in each block.
    for (let wy = ground - bh + 12; wy < ground - 12; wy += 22) {
      for (let wx = x + off + 12; wx < x + off + bw - 12; wx += 26) {
        p.fillRect(wx, wy, 8, 10, [246, 186, 104]);
      }
    }
  }
  p.fillRect(x, ground, w, 26, [18, 18, 28]);

  // Flagpole with the flag at half-staff.
  const poleX = x + 52;
  p.vline(poleX, y + 18, ground - y - 18, [220, 220, 210], 4);
  p.disc(poleX + 2, y + 16, 5, [220, 220, 210]);
  const flagTop = y + Math.floor((ground - y) * 0.42);
  p.fillRect(poleX + 4, flagTop, 66, 30, [178, 52, 44]);
  for (let stripe = 0; stripe < 3; stripe++) {
    p.fillRect(poleX + 4, flagTop + stripe * 10, 66, 4, [240, 240, 235]);
  }
  p.fillRect(poleX + 4, flagTop, 28, 16, [40, 48, 96]);
}

// ---------------------------------------------------------- content ------

const LEAD_BODY =
  "THE U.S. ARMY CARRIED OUT ITS FIRST EXECUTION IN MORE THAN SIXTY YEARS " +
  "AT FORT HOOD, TEXAS, PUTTING TO DEATH THE GUNMAN BEHIND THE 2009 ATTACK " +
  "THAT KILLED THIRTEEN PEOPLE AND WOUNDED DOZENS MORE.";

const SECOND_LEFT_BODY =
  "A FIRE SWEPT THROUGH A HIGHWAY TUNNEL IN FUJIAN PROVINCE, KILLING 26 " +
  "PEOPLE AND INJURING MORE THAN 30 AS RESCUERS BATTLED SMOKE AND HEAT.";

const SECOND_RIGHT_BODY =
  "GUNMEN STORMED THE REKO DIQ COPPER MINE IN BALOCHISTAN, KILLING EIGHT " +
  "HOSTAGES IN AN ATTACK CLAIMED BY SEPARATIST MILITANTS.";

type Brief = { head: string; sub: string };

const BRIEFS: Brief[] = [
  { head: "U.S. JET DOWN IN STRAIT OF HORMUZ", sub: "NAVY FIGHTER CRASHES; PILOT SAFE." },
  { head: "WALTZ NAMED PRESS SECRETARY", sub: "TRUMP TAPS EX-ADVISER FOR THE PODIUM." },
  { head: "MI6: 600,000 RUSSIAN CASUALTIES", sub: "SPY CHIEF GIVES A STARK WAR TALLY." },
  { head: "RUSSIAN STRIKES KILL 25 IN UKRAINE", sub: "OVERNIGHT BARRAGE HITS CITIES." },
  { head: "BOLTON JAILED FOR SIX MONTHS", sub: "EX-ADVISER SENTENCED IN RECORDS CASE." },
  { head: "NVIDIA DELAYS QUARTERLY 10-Q FILING", sub: "CHIPMAKER CITES ACCOUNTING REVIEW." },
  { head: "BITCOIN SLIPS BELOW $41,000", sub: "CRYPTO SELLOFF DEEPENS." },
  { head: "LAGARDE ELECTED WEF CHAIR", sub: "ECB CHIEF TO LEAD DAVOS BODY." },
];

// ------------------------------------------------------------ page -------

function buildPage(): Page {
  const p = new Page();

  // Double outer border.
  p.frame(14, 14, 996, 996, RULE, 3);
  p.frame(24, 24, 976, 976, RULE, 1);

  // Masthead.
  p.drawCentred(44, "THE WORLD IN ONE DAY", 6, INK);
  p.hline(48, 108, 928, RULE, 3);
  p.hline(48, 114, 928, RULE, 1);
  p.drawCentred(124, "SUNDAY 6 DECEMBER 2026", 2, GREY);
  p.hline(48, 152, 928, RULE, 1);

  // Lead headline, two lines.
  p.drawCentred(168, "FIRING SQUAD AT FORT HOOD", 4, INK);
  p.drawCentred(212, "ARMY EXECUTES 2009 ATTACKER", 4, INK);

  // Dawn art panel.
  p.frame(48, 262, 928, 240, RULE, 2);
  drawDawn(p, 50, 264, 924, 236);

  // Lead body copy.
  const bodyEnd = p.paragraph(48, 522, LEAD_BODY, 2, 928, INK);
  void bodyEnd;

  // Divider before the second stories.
  p.hline(48, 590, 928, RULE, 2);

  // Two second stories, side by side.
  const colW = 448;
  p.paragraph(48, 606, "TUNNEL FIRE KILLS 26 IN CHINA", 3, colW, INK);
  p.paragraph(48, 664, SECOND_LEFT_BODY, 2, colW, INK);
  p.vline(511, 602, 148, GREY, 1);
  p.paragraph(528, 606, "EIGHT HOSTAGES KILLED AT PAKISTAN MINE", 3, colW, INK);
  p.paragraph(528, 664, SECOND_RIGHT_BODY, 2, colW, INK);

  // Divider before the briefs.
  p.hline(48, 752, 928, RULE, 2);
  p.drawCentred(766, "THE DAY IN BRIEF", 3, INK);
  p.hline(48, 796, 928, RULE, 1);

  // Eight briefs in two columns of four.
  const briefCols: Brief[][] = [BRIEFS.slice(0, 4), BRIEFS.slice(4, 8)];
  const colX = [48, 528];
  briefCols.forEach((col, ci) => {
    let y = 812;
    for (const b of col) {
      p.drawText(colX[ci], y, "\u2022", 2, INK);
      const lines = p.wrap(b.head, 2, colW - 24);
      lines.forEach((line, i) => p.drawText(colX[ci] + 20, y + i * 18, line, 2, INK));
      p.drawText(colX[ci] + 20, y + lines.length * 18, b.sub, 2, GREY);
      y += lines.length * 18 + 25;
    }
  });

  // Footer.
  p.hline(48, 984, 928, RULE, 1);
  p.drawCentred(992, "ONE DAY. ONE PAGE. THE WHOLE WORLD.", 1, GREY);

  return p;
}

// ------------------------------------------------------------- main ------

function main(): void {
  const outDir = process.env.OUTPUT_DIR ?? "output";
  fs.mkdirSync(outDir, { recursive: true });
  const png = buildPage().toPng();
  fs.writeFileSync(path.join(outDir, "entry.png"), png);
  console.log(`wrote ${path.join(outDir, "entry.png")} (${png.length} bytes)`);
}

main();
