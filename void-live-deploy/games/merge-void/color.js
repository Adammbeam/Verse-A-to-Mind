// One colour per tile value. 2 and 4 used to share the same blue.
const TILE = ['#3d5a80', '#2f6f4e', '#d08a2a', '#d24b45', '#7a45c4', '#2a8fa0', '#e2b325', '#d45c8c', '#67b34a', '#f0e2a8', '#f7f4ee'];

export function tileFill(v) {
  const n = Math.round(Math.log2(Math.abs(v) || 2));
  return TILE[Math.max(0, Math.min(TILE.length - 1, n - 1))];
}
