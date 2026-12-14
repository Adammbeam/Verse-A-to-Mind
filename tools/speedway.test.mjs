// Verse Speedway rules: cars drive, laps count, the race finishes with a place, boost pads and oil work, the highway passes cars and turns days.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRace, spline, nearest, TRACKS, weather } from '../void-live-deploy/lib/speedway/engine.js';

function pilot(g) { const s = g.state, p = s.cars[0]; s.keys.gas = true; s.keys.brake = false;
  if (s.road === 'circuit') { const N = s.line.length, look = s.line[(p.idx + 8) % N], d0 = Math.atan2(look[1] - p.y, look[0] - p.x) - p.a, d = Math.atan2(Math.sin(d0), Math.cos(d0)); g.steerTo(d * 3); s.keys.brake = Math.abs(d) > 0.6 && p.v > 160; }
  else { const block = s.traffic.find((c) => c.y < p.y && c.y > p.y - 160 && Math.abs(c.x - p.x) < 30); let tx = p.x;
    if (block) { const free = s.lanes.filter((l) => !s.traffic.some((c) => c.y < p.y + 40 && c.y > p.y - 180 && Math.abs(c.x - l) < 30)); if (free.length) tx = free.sort((a, b) => Math.abs(a - p.x) - Math.abs(b - p.x))[0]; else s.keys.brake = true; }
    g.steerTo(Math.abs(tx - p.x) < 4 ? 0 : Math.sign(tx - p.x)); } }
const run = (g, sec) => { for (let T = 0; T < sec && g.state.phase !== 'over'; T += 1 / 60) { pilot(g); g.tick(1 / 60); } };

test('every track is a closed loop that stays on the field', () => { for (const t of TRACKS) { const l = spline(t); assert.ok(l.length > 100); for (const [x, y] of l) assert.ok(x > 20 && x < 460 && y > 20 && y < 620); } });
test('a countdown starts the race, then gas moves the car', () => { const g = createRace({ mode: 'circuit', seed: 5 }); g.press('gas'); for (let i = 0; i < 60; i++) g.tick(1 / 60);
  assert.equal(g.state.phase, 'count'); assert.equal(g.state.cars[0].v, 0); for (let i = 0; i < 180; i++) g.tick(1 / 60); assert.equal(g.state.phase, 'play'); for (let i = 0; i < 60; i++) g.tick(1 / 60); assert.ok(g.state.cars[0].v > 100); });
test('a driven race of three laps finishes with a place, boosts and a score', () => { for (const seed of [1, 2, 3]) { const g = createRace({ mode: 'circuit', seed, track: seed - 1 }); run(g, 200); const s = g.state;
  assert.equal(s.phase, 'over'); assert.equal(s.cars[0].lap, 3); assert.ok(s.final >= 1 && s.final <= 4); assert.ok(s.stats.boosts >= 3); assert.ok(s.score > 1000); } });
test('the Verse drivers finish laps too', () => { const g = createRace({ mode: 'circuit', seed: 9, track: 0 }); g.state.keys.gas = false; for (let T = 0; T < 60; T += 1 / 60) g.tick(1 / 60); assert.ok(g.state.cars.slice(1).every((c) => c.lap >= 2)); });
test('grass slows the car and oil spins it', () => { const g = createRace({ mode: 'circuit', seed: 2, track: 0 }), s = g.state; for (let i = 0; i < 200; i++) g.tick(1 / 60); const p = s.cars[0]; let spot = null; for (let x = 60; x < 420 && !spot; x += 10) for (let y = 60; y < 580 && !spot; y += 10) if (nearest(s.line, x, y).d > s.half + 60) spot = [x, y];
  p.x = spot[0]; p.y = spot[1]; p.idx = nearest(s.line, p.x, p.y).i; p.v = 300; g.press('gas'); g.tick(1 / 60); assert.ok(p.off); for (let i = 0; i < 20; i++) g.tick(1 / 60); assert.ok(p.v < 230); p.x = s.oil[0].x; p.y = s.oil[0].y; p.v = 200; g.tick(1 / 60); assert.ok(p.spin > 0); });
test('the highway passes cars, makes the day and moves into sunset and night', () => { const g = createRace({ mode: 'highway', seed: 3 }); run(g, 46); const s = g.state; assert.ok(s.day >= 2); assert.ok(s.stats.passed >= 30);
  s.dayT = 25; assert.equal(weather(s), 'night'); s.dayT = 15; assert.equal(weather(s), 'sunset'); });
