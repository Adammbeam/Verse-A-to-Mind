// Unit tests for site-polish-store (items #6-#10): 32-piece chess preview, custom SVG product art, labelled tip jar, non-clipping cart drawer.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CHESS_START, arrangeChessBoard } from '../void-live-deploy/lib/chess-preview.js';
import { PRODUCT_ART, cardArt } from '../void-live-deploy/lib/store-art.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(resolve(root, p), 'utf8');
const EMOJI = /\p{Extended_Pictographic}/u;

test('store polish: CHESS_START defines all 32 starting pieces on unique 0..7 squares', () => {
  assert.equal(CHESS_START.length, 32);
  const squares = new Set(CHESS_START.map(([, f, r]) => `${f},${r}`));
  assert.equal(squares.size, 32);
  for (const [, f, r] of CHESS_START) {
    assert.ok(f >= 0 && f <= 7 && r >= 0 && r <= 7);
  }
  const counts = {};
  for (const [k] of CHESS_START) counts[k] = (counts[k] || 0) + 1;
  assert.equal(counts.piece_pawn_white, 8);
  assert.equal(counts.piece_pawn_black, 8);
  assert.equal(counts.piece_rook_white, 2);
  assert.equal(counts.piece_knight_black, 2);
  assert.equal(counts.piece_king_white, 1);
  assert.equal(counts.piece_queen_black, 1);
});

test('store polish: arrangeChessBoard lays out 32 clones across the board and removes stacked templates', () => {
  function mkNode(name) {
    return {
      name,
      visible: true,
      parent: null,
      children: [],
      position: { x: 0, y: 0.03, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } },
      rotation: { y: 0 },
      add(c) { c.parent = this; this.children.push(c); },
      remove(c) { this.children = this.children.filter((x) => x !== c); c.parent = null; },
      clone() { return mkNode(this.name); },
      traverse(fn) { fn(this); for (const c of [...this.children]) c.traverse(fn); },
    };
  }
  const scene = mkNode('scene');
  scene.updateMatrixWorld = () => {};
  scene.add(mkNode('board'));
  for (const name of new Set(CHESS_START.map(([k]) => k))) scene.add(mkNode(name));

  class Vector3 {
    constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
  }
  class Group extends Array {
    constructor() { super(); this.children = []; this.position = { set() {} }; }
    add(c) { this.children.push(c); }
    traverse(fn) { fn(this); }
  }
  const THREE = {
    Vector3,
    Group,
    Box3: class {
      setFromObject() { return this; }
      getSize(v) { v.x = 0.8; v.y = 0.02; v.z = 0.8; return v; }
      getCenter(v) { v.x = 0; v.y = 0; v.z = 0; return v; }
    },
  };

  assert.equal(arrangeChessBoard(scene, THREE), true);
  const group = scene.children.find((c) => c.name === 'chess_formation');
  assert.ok(group && group.children.length === 32);
  assert.equal(scene.children.some((c) => c.name === 'piece_pawn_white'), false);
  const xs = new Set(group.children.map((p) => p.position.x.toFixed(4)));
  const zs = new Set(group.children.map((p) => p.position.z.toFixed(4)));
  assert.equal(xs.size, 8);
  assert.equal(zs.size, 4);
});

test('store polish: custom product art has zero emojis and labels Join the Team', () => {
  const artSrc = read('void-live-deploy/lib/store-art.js');
  assert.equal(EMOJI.test(artSrc), false, 'store-art.js must not contain emojis');
  for (const id of ['v01d-forge-printables', 'site-tester', 'remix-kit', 'join-the-team']) {
    const svg = cardArt({ id, kind: 'download' }, { download: '<svg>fallback</svg>' });
    assert.ok(svg.startsWith('<svg') && svg !== '<svg>fallback</svg>', id);
  }
  assert.match(PRODUCT_ART['join-the-team'], /SUPPORT THE CREW/);
});

test('store polish: store and receipt pages stay synced with 2-row non-slicing cart layout', () => {
  const a = read('void-live-deploy/store/index.html');
  const b = read('void-live-deploy/store/receipt/index.html');
  assert.equal(b, a);
  assert.match(a, /#cart li\{[^}]*flex-direction:column/);
  assert.match(a, /grid-template-columns:repeat\(4,minmax\(0,1fr\)\)/);
});
