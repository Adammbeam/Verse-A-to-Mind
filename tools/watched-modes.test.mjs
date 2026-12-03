import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { modeOf, heatAdvice, celsiusOf, savedSetpoint, linkKey, modeSlot, LINKS } from '../void-live-deploy/lib/watched-modes.js';

const src = readFileSync(new URL('../void-live-deploy/lib/watched-modes.js', import.meta.url), 'utf8');

test('each watched idea is a mode of the page that already covers it', () => {
  assert.equal(modeOf('/notes/', '?mode=relationship'), 'relationship');
  assert.equal(modeOf('/notes/', '?mode=devotion'), 'devotion');
  assert.equal(modeOf('/photos/exif/', '?mode=provenance'), 'provenance');
  assert.equal(modeOf('/photos/', '?tab=info&mode=provenance'), 'provenance');
  assert.equal(modeOf('/weather/', '?mode=hvac'), 'hvac');
  assert.equal(modeOf('/weather/', ''), '');
  assert.equal(modeOf('/store/', '?mode=hvac'), '');
});

test('the heat line follows the temperature on the page', () => {
  assert.equal(celsiusOf('68 °F / 20 °C'), 20);
  assert.equal(heatAdvice(16, 20), 'It is 16°C. Set the heat to 20°C.');
  assert.equal(heatAdvice(24, 20), 'It is 24°C. Leave the heat off. It is already above 20°C.');
  assert.match(heatAdvice(null, 20), /Look up a place/);
});

test('a missing target is not shown as 0°C', () => {
  assert.equal(savedSetpoint(null), 20);
  assert.equal(savedSetpoint(0), 20);
  assert.equal(savedSetpoint(21.5), 21.5);
  assert.doesNotMatch(heatAdvice(null, 0), /0°C/);
  assert.doesNotMatch(heatAdvice(null, null), /°C/);
  assert.match(heatAdvice(null, 20), /does not change a heater/);
});

test('the weather helper does not claim to manage a heater', () => {
  assert.doesNotMatch(src, /HVAC Remote Management/);
  assert.doesNotMatch(src, /Inventory and manage smart home HVAC/);
  assert.doesNotMatch(src, /The heat stays at/);
  assert.match(src, /What to set the heat to/);
  assert.match(src, /does not control a heater/);
});

test('mode links use plain names and sit with the page, not above its heading', () => {
  const labels = Object.values(LINKS).flat().map((pair) => pair[1]);
  assert.deepEqual(labels, ['Relationship history', 'Daily note for someone', 'Who held this work', 'Set the heat']);
  assert.equal(labels.includes('Devotion'), false);
  assert.equal(labels.includes('Art provenance'), false);
  assert.equal(linkKey('/weather/', ''), '/weather');
  assert.equal(linkKey('/weather/', '?mode=hvac'), '');
  assert.equal(linkKey('/notes/', ''), '/notes');
  assert.equal(linkKey('/photos/', '?tab=info'), '/photos');
  assert.equal(linkKey('/photos/', ''), '');
  assert.equal(linkKey('/photos/exif/', ''), '/photos');
  assert.equal(modeSlot(['related', 'footer']), 'before-related');
  assert.equal(modeSlot(['footer']), 'before-footer');
  assert.equal(modeSlot([]), 'end-of-main');
  assert.doesNotMatch(src, /firstChild/);
});
