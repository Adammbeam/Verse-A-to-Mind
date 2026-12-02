// Keyless school-district and comparable-sales answers (lib/place-records.js): Census TIGERweb and the Census geocoder,
// a ZIP's point from Zippopotam; sale prices are never invented.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { recordOf, schoolWords, compsWords, schoolDistricts, placeRecordAnswer } from '../void-live-deploy/lib/place-records.js';

const NOW = new Date('2026-12-02T19:00:00Z');
const json = (obj, status = 200) => Promise.resolve({ ok: status === 200, status, json: async () => obj });

test('the school-district and comps asks it takes, including a ZIP, and the ones it leaves alone', () => {
  assert.deepEqual(recordOf('school district for 10001'), { kind: 'school', place: '10001' });
  assert.deepEqual(recordOf('what school district is Austin, TX in'), { kind: 'school', place: 'Austin, TX' });
  assert.deepEqual(recordOf('school district in Lakeland FL'), { kind: 'school', place: 'Lakeland FL' });
  assert.deepEqual(recordOf('comparable home sales in Austin TX'), { kind: 'comps', place: 'Austin TX' });
  assert.deepEqual(recordOf('comps near 78701'), { kind: 'comps', place: '78701' });
  assert.deepEqual(recordOf('recent home sales in Travis County'), { kind: 'comps', place: 'Travis County' });
  for (const a of ['weather in Austin TX', 'news today', 'AAPL stock price', 'school', 'comparables', 'divorce records for a person', '']) {
    assert.equal(recordOf(a), null, a);
  }
});

test('the words name the official district, and comps never invent a sale price', () => {
  assert.equal(schoolWords('New York, NY 10001', [{ name: 'New York City Department Of Education', geoid: '3620580', grades: ' (grades PK–12)' }]),
    'The school district for New York, NY 10001 is New York City Department Of Education (grades PK–12). From the US Census TIGERweb school-district maps.');
  assert.equal(schoolWords('Mars', []), 'No school district is mapped at Mars in the Census TIGERweb layers. This lookup is for the United States.');
  const c = compsWords('Austin, TX', { place: 'Austin city', county: 'Travis County', state: 'Texas' });
  assert.match(c, /do not have sale-by-sale comparable home sales/);
  assert.match(c, /Travis County/);
  assert.match(c, /will not invent a sale price/);
  assert.doesNotMatch(c, /\$\d/);
});

test('schoolDistricts reads unified TIGERweb first and stops there', async () => {
  const urls = [];
  const f = async (u) => { urls.push(u); return json({ features: [{ attributes: { NAME: 'Austin Independent School District', GEOID: '4808940', LOGRADE: 'PK', HIGRADE: '12' } }] }); };
  const rows = await schoolDistricts(30.2672, -97.7431, f);
  assert.equal(rows[0].name, 'Austin Independent School District');
  assert.equal(rows[0].grades, ' (grades PK–12)');
  assert.equal(urls.length, 1);
  assert.match(urls[0], /MapServer\/10\/query/);
  assert.match(urls[0], /-97\.7431%2C30\.2672/);
});

test('the reply uses a ZIP point or findPlace, and says when a source is down', async () => {
  const f = async (u) => {
    if (/zippopotam/.test(u)) return json({ places: [{ 'place name': 'New York City', 'state abbreviation': 'NY', latitude: '40.7484', longitude: '-73.9967' }] });
    if (/MapServer\/10\//.test(u)) return json({ features: [{ attributes: { NAME: 'New York City Department Of Education', GEOID: '3620580', LOGRADE: 'PK', HIGRADE: '12' } }] });
    throw new Error('unexpected ' + u);
  };
  const a = await placeRecordAnswer('school district for 10001', { fetch: f, now: NOW });
  assert.equal(a.skill, 'local');
  assert.equal(a.at, NOW.toISOString());
  assert.match(a.answer, /New York City Department Of Education/);
  assert.equal(a.sources[0].url, 'https://tigerweb.geo.census.gov/tigerweb/');
  const down = await placeRecordAnswer('school district for 10001', { fetch: async () => { throw new Error('boom'); }, now: NOW });
  assert.equal(down.answer, null); assert.match(down.note, /didn't answer/);
  assert.equal(await placeRecordAnswer('weather in Austin', { fetch: async () => { throw new Error('not asked'); } }), null);
});

test('comps name the county and do not invent a price, even when the geocoder is down', async () => {
  const findPlace = async () => ({ name: 'Austin, Texas', lat: 30.2672, lon: -97.7431, us: true });
  const f = async (u) => {
    if (/geocoder\/geographies/.test(u)) return json({ result: { geographies: { Counties: [{ NAME: 'Travis County' }], 'Incorporated Places': [{ NAME: 'Austin city' }], States: [{ NAME: 'Texas' }] } } });
    throw new Error('unexpected ' + u);
  };
  const a = await placeRecordAnswer('comparable home sales in Austin TX', { fetch: f, findPlace, now: NOW });
  assert.match(a.answer, /Travis County/);
  assert.doesNotMatch(a.answer, /\$\d|sold for/);
  const silent = await placeRecordAnswer('comps in Austin TX', { fetch: async () => { throw new Error('down'); }, findPlace, now: NOW });
  assert.match(silent.answer, /do not have sale-by-sale/);
});
