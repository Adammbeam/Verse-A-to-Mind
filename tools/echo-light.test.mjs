import test from 'node:test';
import assert from 'node:assert/strict';
import { lightOf } from '../void-live-deploy/lib/echo-light.js';
test('3 am is darker than 1 pm; noon is the brightest key', () => { assert.ok(lightOf(3).lum < lightOf(13).lum); assert.ok(lightOf(12).lum > lightOf(6).lum && lightOf(12).lum > lightOf(18).lum); });
test('midnight is continuous (23.99 and 0.01 within 0.01 luminance)', () => { assert.ok(Math.abs(lightOf(23.99).lum - lightOf(0.01).lum) < 0.01); });
test('the keys are exactly the palette', () => { assert.equal(lightOf(0).sky, '#0a0e24'); assert.equal(lightOf(12).sky, '#7fb7ff'); assert.equal(lightOf(18).glow, '#ff7a59'); assert.equal(lightOf(36).sky, lightOf(12).sky); });
