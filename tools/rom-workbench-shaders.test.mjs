import test from 'node:test';
import assert from 'node:assert/strict';
import { PROGRAMS, ORDER, fragmentOf } from '../void-live-deploy/lib/rom-workbench/shaders.js';
import { GATED } from '../void-live-deploy/lib/rom-workbench/access.js';

test('every shader in the menu has a program, and only the MultiVerse ones are gated', () => {
  assert.equal(new Set(ORDER).size, ORDER.length);
  for (const id of ORDER) assert.ok(PROGRAMS[id], id);
  assert.deepEqual(ORDER.filter((id) => PROGRAMS[id].gated).sort(), [...GATED].sort());
  assert.equal(ORDER[0], 'original');
});

test('each shader is a whole GLSL ES 3.00 fragment shader with balanced braces', () => {
  for (const id of ORDER.filter((x) => !PROGRAMS[x].pipeline)) {
    const src = fragmentOf(id);
    assert.match(src, /^#version 300 es\n/, id);
    assert.match(src, /vec3 shade\(vec2 uv\)/, id);
    assert.match(src, /void main\(\)/, id);
    assert.equal(src.split('{').length, src.split('}').length, id + ' braces');
    assert.equal(src.split('(').length, src.split(')').length, id + ' parens');
  }
  assert.equal(fragmentOf('nope'), null);
});

test('Real-Life reads materials, lights them and grades the picture', () => {
  const body = PROGRAMS['real-life-lite'].body;
  for (const part of ['skyAt', 'dome', 'shadow', 'ao', 'bounce']) assert.ok(body.includes(part), part);
  assert.match(body, /2\.51/); // filmic tone mapping
  assert.match(body, /hash\(gl_FragCoord/); // sensor grain
});
