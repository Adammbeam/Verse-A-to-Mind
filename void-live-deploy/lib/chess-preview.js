// Arrange a wooden chess set GLB whose board and 12 piece templates sit stacked at (0, y, 0)
// into a full 32-piece starting chess formation centered on the 8x8 squares.
const BACK = ['rook', 'knight', 'bishop', 'queen', 'king', 'bishop', 'knight', 'rook'];

export const CHESS_START = Object.freeze([
  ...BACK.map((t, f) => Object.freeze([`piece_${t}_white`, f, 0, 0])),
  ...Array.from({ length: 8 }, (_, f) => Object.freeze(['piece_pawn_white', f, 1, 0])),
  ...Array.from({ length: 8 }, (_, f) => Object.freeze(['piece_pawn_black', f, 6, Math.PI])),
  ...BACK.map((t, f) => Object.freeze([`piece_${t}_black`, f, 7, Math.PI])),
]);

/** Find child node by exact name across scene graph. Pure lookup. */
function findNamed(root, name) {
  let hit = null;
  root.traverse((o) => { if (!hit && o.name === name) hit = o; });
  return hit;
}

/**
 * Detect Poly Haven / Verse chess GLB (`board` + `piece_*` templates stacked at origin)
 * and lay out all 32 starting pieces cleanly across the 8x8 squares.
 * Returns true when arranged, false for any non-chess GLB.
 */
export function arrangeChessBoard(root, THREE) {
  if (!root || !THREE) return false;
  const board = findNamed(root, 'board');
  const templates = {};
  for (const [key] of CHESS_START) {
    if (!templates[key]) {
      const n = findNamed(root, key);
      if (n) templates[key] = n;
    }
  }
  if (!board || Object.keys(templates).length < 12) return false;

  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(board);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  if (!(size.x > 0 && size.z > 0)) return false;

  // Board has an outer hardwood bevel trim (~13% total width/depth across both sides).
  const sqX = (size.x * 0.87) / 8;
  const sqZ = (size.z * 0.87) / 8;

  const group = new THREE.Group();
  group.name = 'chess_formation';
  for (const [key, file, rank, rotY] of CHESS_START) {
    const src = templates[key];
    const clone = src.clone(true);
    clone.position.set(
      center.x + (file - 3.5) * sqX,
      src.position.y,
      center.z + (rank - 3.5) * sqZ
    );
    if (rotY) clone.rotation.y += rotY;
    group.add(clone);
  }

  for (const tpl of Object.values(templates)) {
    if (tpl.parent) tpl.parent.remove(tpl);
    else tpl.visible = false;
  }
  root.add(group);
  return true;
}
