// Builds void-live-deploy/nes/verse-sample.nes: a tiny NROM homebrew made for Verse (CC0). A scrolling landscape (sky, clouds, trees, grass,
// brick, stone, water) and a sprite, so /nes/ and the ROM Workbench have a picture that moves and shows every kind of surface.
//   node tools/nes-sample-rom.mjs            write the ROM
//   node tools/nes-sample-rom.mjs --check    exit 1 when the file on disk is not what this builds
import { writeFileSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const OUT = resolve(dirname(fileURLToPath(import.meta.url)), '../void-live-deploy/nes/verse-sample.nes');

// --- tiles: 8 rows of 8 pixels, a digit 0-3 per pixel
const T = {
  sky: ['00000000', '00000000', '00000000', '00000000', '00000000', '00000000', '00000000', '00000000'],
  cloud: ['11111111', '11111111', '11111111', '11111111', '11111111', '11111111', '11111111', '11111111'],
  cloudLow: ['11111111', '11111111', '11111111', '10111101', '01011010', '00100100', '00000000', '00000000'],
  canopy: ['11211111', '12111211', '11113111', '21111121', '11211112', '11131111', '12111211', '11112111'],
  grass: ['02020202', '22222222', '11111111', '11211111', '11111121', '11111111', '12111111', '11111211'],
  green: ['11111111', '11112111', '11111111', '12111111', '11111111', '11111211', '11111111', '11211111'],
  brick: ['33333333', '11112111', '11112111', '11112111', '33333333', '21111211', '21111211', '21111211'],
  dirt: ['22212222', '22222122', '21222222', '22222212', '22122222', '22222221', '22221222', '12222222'],
  stone: ['33333333', '31112213', '31121213', '31211113', '33333333', '31222113', '31112213', '31121113'],
  water: ['22222222', '22322222', '23332222', '22222222', '22222232', '22222333', '22222222', '22232222'],
  deep: ['22222222', '22222222', '22222222', '22222222', '22222222', '22222222', '22222222', '22222222'],
  trunk: ['22322322', '22322322', '23322322', '22322232', '22322322', '22322322', '22232322', '22322322'],
  petal: ['00000000', '00030000', '00333000', '03323300', '00333000', '00030000', '00020000', '00020000']
};
const ID = Object.fromEntries(Object.keys(T).map((k, i) => [k, i]));
const SPRITE = ['00011000', '00111100', '01111110', '01211210', '01111110', '00133100', '01100110', '01100110'];
const tile = (rows) => { const lo = [], hi = []; for (const r of rows) { let a = 0, b = 0; for (const ch of r) { const v = +ch; a = (a << 1) | (v & 1); b = (b << 1) | (v >> 1); } lo.push(a); hi.push(b); } return [...lo, ...hi]; };
const chr = new Uint8Array(8192);
Object.values(T).forEach((rows, i) => chr.set(tile(rows), i * 16));
chr.set(tile(SPRITE), 4096 + 16);

// --- the scene: 32x30 tiles, a palette (0 sky, 1 green, 2 brown, 3 gray) for each 2x2 block of tiles
const map = Array.from({ length: 30 }, () => Array(32).fill(ID.sky));
const pal = Array.from({ length: 15 }, () => Array(16).fill(0));
const put = (x, y, t, p) => { map[y][x] = ID[t]; pal[y >> 1][x >> 1] = p; };
for (const [cx, cy, w] of [[3, 3, 5], [14, 5, 6], [24, 2, 4]]) for (let i = 0; i < w; i++) { put(cx + i, cy, 'cloud', 0); put(cx + i, cy + 1, 'cloudLow', 0); }
for (const tx of [2, 8, 13, 19, 26, 30]) { for (let y = 12; y < 16; y++) for (let x = tx - 1; x <= tx + 1; x++) put(x, y, 'canopy', 1); put(tx, 16, 'trunk', 2); put(tx, 17, 'trunk', 2); }
for (let x = 0; x < 32; x++) { put(x, 18, 'grass', 1); put(x, 19, 'green', 1); }
for (let x = 0; x < 32; x++) for (let y = 20; y < 23; y++) put(x, y, y === 20 ? 'brick' : 'dirt', 2);
for (let x = 4; x < 12; x++) for (let y = 20; y < 22; y++) put(x, y, 'stone', 3);
for (let x = 0; x < 32; x++) for (let y = 23; y < 30; y++) put(x, y, (y + x) % 5 === 0 ? 'water' : y === 29 ? 'deep' : 'water', 0);
for (const x of [6, 15, 22]) put(x, 17, 'petal', 1);
const attr = new Uint8Array(64);
for (let by = 0; by < 8; by++) for (let bx = 0; bx < 8; bx++) {
  let v = 0;
  for (let q = 0; q < 4; q++) { const px = bx * 2 + (q & 1), py = by * 2 + (q >> 1); v |= ((py < 15 ? pal[py][px] : 0) & 3) << (q * 2); }
  attr[by * 8 + bx] = v;
}
const nametable = [...map.flat(), ...attr];
const palette = [0x21, 0x30, 0x11, 0x31, 0x21, 0x19, 0x29, 0x0a, 0x21, 0x17, 0x27, 0x37, 0x21, 0x0f, 0x00, 0x10, 0x21, 0x16, 0x27, 0x30, 0x21, 0x16, 0x27, 0x30, 0x21, 0x16, 0x27, 0x30, 0x21, 0x16, 0x27, 0x30];
palette[12] = 0x21; palette[13] = 0x10; palette[14] = 0x00; palette[15] = 0x30; // gray stone: light, mid, white
palette[9] = 0x07; palette[10] = 0x17; palette[11] = 0x27; // brown: dark mortar, brown, orange

// --- the program (a tiny assembler: bytes and labels)
const BASE = 0xc000, code = [], labels = {}, fix = [];
const b = (...x) => code.push(...x);
const lab = (n) => { labels[n] = BASE + code.length; };
const abs = (op, a) => b(op, a & 255, a >> 8);
const branch = (op, n) => { b(op, 0); fix.push([code.length - 1, n]); };
const SCROLL = 0x10;
b(0x78, 0xd8); // SEI CLD
b(0xa2, 0x40); abs(0x8e, 0x4017);
b(0xa2, 0xff, 0x9a, 0xe8); // LDX #$FF TXS INX
abs(0x8e, 0x2000); abs(0x8e, 0x2001); abs(0x8e, 0x4010);
lab('v1'); abs(0x2c, 0x2002); branch(0x10, 'v1');
lab('v2'); abs(0x2c, 0x2002); branch(0x10, 'v2');
abs(0xad, 0x2002); b(0xa9, 0x3f); abs(0x8d, 0x2006); b(0xa9, 0x00); abs(0x8d, 0x2006);
b(0xa2, 0x00); lab('pl'); b(0xbd, 0, 0); fix.push([code.length - 2, 'palette', 'abs']); abs(0x8d, 0x2007); b(0xe8, 0xe0, 32); branch(0xd0, 'pl');
b(0xa9, 0x20); abs(0x8d, 0x2006); b(0xa9, 0x00); abs(0x8d, 0x2006);
b(0xa9, 0, 0x85, 0x00); fix.push([code.length - 3, 'nt', 'lo']); b(0xa9, 0, 0x85, 0x01); fix.push([code.length - 3, 'nt', 'hi']);
b(0xa0, 0x00, 0xa2, 0x04); lab('nl'); b(0xb1, 0x00); abs(0x8d, 0x2007); b(0xc8); branch(0xd0, 'nl'); b(0xe6, 0x01, 0xca); branch(0xd0, 'nl');
b(0xa9, 0x88); abs(0x8d, 0x2000); b(0xa9, 0x1e); abs(0x8d, 0x2001);
lab('forever'); abs(0x4c, 0); fix.push([code.length - 2, 'forever', 'abs']);
lab('nmi');
b(0xa9, 0x00); abs(0x8d, 0x2003);
b(0xa9, 0x78); abs(0x8d, 0x2004); b(0xa9, 0x01); abs(0x8d, 0x2004); b(0xa9, 0x00); abs(0x8d, 0x2004);
b(0xa5, SCROLL); abs(0x8d, 0x2004);
b(0xa5, SCROLL, 0x18, 0x69, 0x01, 0x85, SCROLL); // LDA SCROLL CLC ADC #1 STA SCROLL
abs(0xad, 0x2002); b(0xa5, SCROLL); abs(0x8d, 0x2005); b(0xa9, 0x00); abs(0x8d, 0x2005);
b(0x40); // RTI
const dataAt = {};
lab('palette'); b(...palette);
lab('nt'); b(...nametable);
for (const [at, n, kind] of fix) {
  if (!kind) { const rel = labels[n] - (BASE + at + 1); if (rel < -128 || rel > 127) throw new Error('branch too far: ' + n); code[at] = rel & 255; }
  else if (kind === 'abs') { code[at] = labels[n] & 255; code[at + 1] = labels[n] >> 8; }
  else if (kind === 'lo') code[at] = labels[n] & 255;
  else if (kind === 'hi') code[at] = labels[n] >> 8;
}
if (code.length > 16384 - 6) throw new Error('program too long');
const prg = new Uint8Array(16384); prg.set(code);
const vec = (off, a) => { prg[16384 - off] = a & 255; prg[16384 - off + 1] = a >> 8; };
vec(6, labels.nmi); vec(4, BASE); vec(2, BASE);
const header = Uint8Array.from([0x4e, 0x45, 0x53, 0x1a, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]); // 16 KB PRG, 8 KB CHR, horizontal mirroring (one screen repeated)
const rom = Buffer.concat([header, prg, chr]);
if (process.argv.includes('--check')) { let cur = null; try { cur = readFileSync(OUT); } catch (e) { cur = null; } process.exit(cur && cur.equals(rom) ? 0 : 1); }
writeFileSync(OUT, rom);
console.log('wrote ' + OUT + ' (' + rom.length + ' bytes)');
