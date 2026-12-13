// verse-rom-workbench: how far the picture has scrolled, found from the frames alone (no emulator internals), so a photo texture can stay put on
// the ground while the world moves. Block matching on a grid of sample points: the shift that makes the most non-flat points agree with the last
// frame wins, and a tie goes to no movement (a static HUD or a still scene does not drag the texture).
export const W = 256, H = 240;
const STEP = 8, RANGE = 8, PX = [];
for (let y = 12; y < H - 12; y += STEP) for (let x = 12; x < W - 12; x += STEP) PX.push(x, y);

// the brightness of every pixel, 0..255, from the emulator's RGBA words
export function lumaPlane(px, out = new Uint8Array(W * H)) {
  for (let i = 0; i < W * H; i++) { const v = px[i]; out[i] = ((v & 255) * 77 + ((v >> 8) & 255) * 150 + ((v >> 16) & 255) * 29) >> 8; }
  return out;
}

// the shift (dx, dy) such that the new plane b at (x, y) looks like the old plane a at (x + dx, y + dy); [0, 0] when nothing clearly moved
export function shiftBetween(a, b, range = RANGE) {
  const pts = [];
  for (let g = 0; g < PX.length; g += 2) {
    const i = PX[g + 1] * W + PX[g];
    if (Math.abs(b[i] - b[i + 3]) + Math.abs(b[i] - b[i + 3 * W]) >= 12) pts.push(PX[g], PX[g + 1], b[i]); // a flat point says nothing
  }
  let best = 0, bdx = 0, bdy = 0, zero = 0;
  for (let dy = -range; dy <= range; dy++) {
    for (let dx = -range; dx <= range; dx++) {
      let hit = 0;
      for (let g = 0; g < pts.length; g += 3) {
        const x = pts[g] + dx, y = pts[g + 1] + dy;
        if (x < 0 || y < 0 || x >= W || y >= H) continue;
        if (Math.abs(a[y * W + x] - pts[g + 2]) < 6) hit++;
      }
      if (dx === 0 && dy === 0) zero = hit;
      if (hit > best) { best = hit; bdx = dx; bdy = dy; }
    }
  }
  const n = pts.length / 3;
  if (!n || best <= zero + 2 || best < n * 0.3) return [0, 0];
  return [bdx, bdy];
}

export class ScrollTracker {
  constructor() { this.x = 0; this.y = 0; this.prev = null; }
  update(pixels) {
    const cur = lumaPlane(pixels);
    if (this.prev) { const [dx, dy] = shiftBetween(this.prev, cur); this.x += dx; this.y += dy; }
    this.prev = cur;
    return [this.x, this.y];
  }
  reset() { this.x = 0; this.y = 0; this.prev = null; }
}
