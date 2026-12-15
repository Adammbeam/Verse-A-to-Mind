// All-ages kit: the juice helper freezes briefly, shakes and decays, softens under reduced motion, and the fonts and tokens it names exist.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createJuice } from '../void-live-deploy/lib/verse-game/juice.js';

const J = (reduced) => createJuice({ reduced: () => reduced, rand: () => 0.5 });
test('hit-stop returns dt 0 for a moment, then normal dt; it never exceeds 120 ms', () => { const j = J(false); j.hitStop(500); let frozen = 0; for (let i = 0; i < 20; i++) if (j.step(1 / 60) === 0) frozen++; assert.ok(frozen >= 6 && frozen <= 8, 'frozen frames ' + frozen); assert.equal(j.step(1 / 60), 1 / 60); });
test('shake decays to nothing and particles expire', () => { const j = createJuice({ reduced: () => false }); j.shake(1); j.emit(0, 0, 10); assert.equal(j.count, 10); for (let i = 0; i < 120; i++) j.step(1 / 60); assert.deepEqual(j.offset(), { x: 0, y: 0 }); assert.equal(j.count, 0); });
test('reduced motion: no freeze, no shake, fewer particles', () => { const j = J(true); j.hitStop(80); j.shake(1); j.emit(0, 0, 10); assert.equal(j.step(1 / 60), 1 / 60); assert.deepEqual(j.offset(), { x: 0, y: 0 }); assert.equal(j.count, 3); });
test('the kit css names every font file it ships, and each font has its licence', () => { const css = readFileSync('void-live-deploy/lib/verse-game/allages.css', 'utf8'); for (const f of css.match(/\/fonts\/allages\/[\w.-]+\.woff2/g)) assert.ok(existsSync('void-live-deploy' + f), f); for (const l of ['Inter', 'SpaceGrotesk', 'PlexMono']) assert.ok(existsSync('void-live-deploy/fonts/allages/OFL-' + l + '.txt')); assert.ok(!/Comic|Fredoka|Baloo/i.test(css)); });
