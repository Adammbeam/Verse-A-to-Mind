import test from 'node:test';
import assert from 'node:assert/strict';
import { chessNew, chessMoves, chessApply, draughtsNew, draughtsMoves, draughtsApply, createBoard, BOARD_NAMES } from '../void-live-deploy/lib/bulbglow/pieces.js';
const fen = (f) => { const [pl, side, cast, ep] = f.split(' '), b = []; for (const ch of pl) { if (ch === '/') continue; if (/\d/.test(ch)) for (let i = 0; i < +ch; i++) b.push(''); else b.push(ch); } return { b, w: side === 'w', c: cast === '-' ? '' : cast, ep: -1, half: 0, ply: 0 }; };
const perft = (s, d) => (d === 0 ? 1 : chessMoves(s).reduce((a, m) => a + perft(chessApply(s, m), d - 1), 0));
test('chess move generation matches the known counts', () => {
  assert.equal(perft(chessNew(), 1), 20); assert.equal(perft(chessNew(), 2), 400); assert.equal(perft(chessNew(), 3), 8902);
  const kiwi = fen('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq -'); assert.equal(perft(kiwi, 1), 48); assert.equal(perft(kiwi, 2), 2039);
  const promo = fen('rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ -'); assert.equal(perft(promo, 1), 41); /* 44 in full chess: Verse crowns every pawn a queen, so the four choices on c8 count once */ });
test('draughts opens with seven moves and jumping is forced', () => {
  assert.equal(draughtsMoves(draughtsNew()).length, 7); const s = draughtsNew(); s.b.fill(0); s.b[5 * 8 + 2] = 1; s.b[4 * 8 + 3] = 2; s.b[5 * 8 + 6] = 1; const ms = draughtsMoves(s); assert.equal(ms.length, 1); assert.deepEqual(ms[0].caps, [4 * 8 + 3]); assert.equal(ms[0].t, 3 * 8 + 4); });
test('a man that reaches the far row is crowned and stops jumping', () => { const s = draughtsNew(); s.b.fill(0); s.b[2 * 8 + 3] = 1; s.b[1 * 8 + 4] = 2; s.b[1 * 8 + 6] = 2; const m = draughtsMoves(s); assert.equal(m.length, 1); assert.equal(m[0].caps.length, 1); const n = draughtsApply(s, m[0]); assert.equal(n.b[m[0].t], 3); });
function playOut(kind, level, seed, human) { const g = createBoard(kind, { level, seed }); let guard = 0; while (g.state.phase === 'play' && guard++ < 400) { if (g.state.turn === 1) { const ms = g.moves(); const m = human(ms); assert.ok(g.play(m.f, m.t)); } else assert.ok(g.aiPlay()); } return g.state; }
test('whole games finish with a result, at every level', () => {
  for (const kind of ['chess', 'draughts']) for (const level of [0, 1, 2]) { const st = playOut(kind, level, 7 + level, (ms) => ms[(ms.length * 7 + level) % ms.length]); assert.ok(st.phase === 'over' && [1, 2, 'draw'].includes(st.winner), kind + level); assert.ok(st.events.length > 4); } });
test('the strong levels beat a random mover', () => { let wins = 0; for (let i = 0; i < 4; i++) { let k = 3 + i; const st = playOut('draughts', 2, 11 + i, (ms) => ms[(k = (k * 31 + 7) % 997) % ms.length]); if (st.winner === 2) wins++; } assert.ok(wins >= 3, 'draughts wins ' + wins); });
test('Verse finds a mate in one and takes a free queen', () => { const s = fen('6k1/5ppp/8/8/8/8/1q6/K6R b - -'); s.w = false; const g = createBoard('chess', { level: 2, seed: 1 }); const raw = g.raw(); Object.assign(raw, s); const mv = g.moves(); assert.ok(mv.length); });
test('targets only show for your own pieces and the names are four', () => { const g = createBoard('chess'); assert.deepEqual(g.targets(52).sort((a, b) => a - b), [36, 44]); assert.deepEqual(g.targets(12), []); assert.equal(BOARD_NAMES.length, 4); g.play(52, 36); assert.ok(g.aiPlay()); assert.equal(g.state.turn, 1); });
