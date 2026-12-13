// place-records: school-district and comparable-sales asks that /api/answer used to answer from stale model
// knowledge or not at all. Keyless official sources only:
//   - a US ZIP's point: Zippopotam (api.zippopotam.us)
//   - a named place: the same Open-Meteo geocoder world-answer already uses (passed in as findPlace)
//   - school districts: Census TIGERweb School layers (unified, then secondary and elementary)
//   - county and place names: the Census geocoder's geography lists (no key)
// Sale-by-sale comparable sales have no keyless national source (the Census ACS API now requires a key).
// Those asks get the official county and an honest note, never invented sale prices or a private person's situation.
// Never cached here. Tests: tools/place-records.test.mjs.
const UA = { headers: { accept: 'application/json', 'user-agent': 'Verse (https://a-to-mind.com)' } };
const clean = (ask) => String(ask || '').trim().replace(/\s+/g, ' ').replace(/[?!.]+$/, '')
  .replace(/^(?:hey |hi |ok |okay |please |verse,? )+/i, '').replace(/^(?:can|could) you (?:please )?/i, '')
  .replace(/^(?:tell me|show me|give me|what(?:'s|s| is)|which is|which) /i, '').replace(/,? please$/i, '').trim();

const ZIP = /^(\d{5})(?:-\d{4})?$/;
const okPlace = (p) => {
  const t = String(p || '').replace(/^the /i, '').trim();
  if (ZIP.test(t)) return t.slice(0, 5);
  if (t.length < 2 || t.length > 60 || /[<>{}=]/.test(t)) return '';
  if (/^(?:here|me|my area|my location|my city|the world|space|mars)$/i.test(t)) return '';
  return t;
};

/** { kind: 'school'|'comps', place } or null. Pure. */
export function recordOf(ask) {
  const t = clean(ask);
  if (!t || t.length > 120) return null;
  let m;
  if ((m = t.match(/^(?:(?:what|which) )?(?:the )?school districts? (?:for|in|of|at|is|covers|serves) (.+)$/i) || t.match(/^school district[: ]+(.+)$/i) || t.match(/^(.+?)(?:'s)? school district$/i))) {
    const place = okPlace(m[1].replace(/\s+in$/i, '')); if (place) return { kind: 'school', place };
  }
  if ((m = t.match(/^(?:comparable(?: home)? sales?|comps|recent (?:home|house) sales?) (?:in|for|near|around) (.+)$/i) || t.match(/^(.+?) comparable(?: home)? sales?$/i))) {
    const place = okPlace(m[1]); if (place) return { kind: 'comps', place };
  }
  return null;
}

const TIGER = 'https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/School/MapServer/';
const CENSUS_GEO = 'https://geocoding.geo.census.gov/geocoder/geographies/coordinates';
const ZIP_URL = (z) => 'https://api.zippopotam.us/us/' + z;
const SRC_SCHOOL = { title: 'US Census TIGERweb school districts', url: 'https://tigerweb.geo.census.gov/tigerweb/' };
const SRC_GEO = { title: 'US Census geocoder', url: 'https://geocoding.geo.census.gov/' };

const nameOf = (row) => String((row && (row.NAME || row.BASENAME)) || '').replace(/\s+/g, ' ').trim();
const gradesOf = (row) => {
  const lo = row && row.LOGRADE, hi = row && row.HIGRADE;
  return lo && hi ? ' (grades ' + lo + '–' + hi + ')' : '';
};

/** official school-district names at a point, unified first, then secondary and elementary. Pure-ish (network). */
export async function schoolDistricts(lat, lon, f = fetch) {
  const out = [];
  for (const layer of [10, 11, 12]) {
    const url = TIGER + layer + '/query?geometry=' + encodeURIComponent(lon + ',' + lat) + '&geometryType=esriGeometryPoint&inSR=4326&spatialRel=esriSpatialRelIntersects&outFields=NAME,BASENAME,GEOID,LOGRADE,HIGRADE&returnGeometry=false&f=json';
    const r = await f(url, UA);
    if (!r.ok) throw new Error('tigerweb ' + r.status);
    const j = await r.json();
    for (const feat of (j && j.features) || []) {
      const a = feat.attributes || feat, name = nameOf(a);
      if (name && !out.some((x) => x.geoid === a.GEOID || x.name === name)) out.push({ name, geoid: String(a.GEOID || ''), grades: gradesOf(a) });
    }
    if (out.length && layer === 10) break; // a unified district covers the point
  }
  return out;
}

/** county and place names the Census geocoder lists for a point. */
export async function areaOf(lat, lon, f = fetch) {
  const url = CENSUS_GEO + '?x=' + encodeURIComponent(lon) + '&y=' + encodeURIComponent(lat) + '&benchmark=Public_AR_Current&vintage=Current_Current&format=json';
  const r = await f(url, UA);
  if (!r.ok) throw new Error('census ' + r.status);
  const geos = (((await r.json()).result || {}).geographies) || {};
  const one = (k) => nameOf(((geos[k] || [])[0]) || {});
  return { county: one('Counties'), place: one('Incorporated Places'), state: one('States') };
}

/** a US ZIP's point, or null. */
export async function zipPoint(zip, f = fetch) {
  const r = await f(ZIP_URL(zip), UA);
  if (r.status === 404) return null;
  if (!r.ok) throw new Error('zip ' + r.status);
  const j = await r.json(), p = ((j && j.places) || [])[0];
  const lat = p && Number(p.latitude), lon = p && Number(p.longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  const name = [p['place name'], p['state abbreviation'] || p.state, zip].filter(Boolean).join(', ');
  return { name, lat, lon, us: true, zip };
}

export function schoolWords(place, districts) {
  if (!districts.length) return 'No school district is mapped at ' + place + ' in the Census TIGERweb layers. This lookup is for the United States.';
  const list = districts.map((d) => d.name + d.grades).join('; ');
  return 'The school district for ' + place + ' is ' + list + '. From the US Census TIGERweb school-district maps.';
}

export function compsWords(place, area) {
  const where = [area && area.place, area && area.county, area && area.state].filter(Boolean).join(', ');
  const loc = where ? ' That point is in ' + where + '.' : '';
  return 'I do not have sale-by-sale comparable home sales from a keyless national source for ' + place + '.' + loc
    + ' County open-data portals are the usual official source for recent sales. I will not invent a sale price.';
}

/** the whole reply, or null when the ask is not a school-district or comps ask. findPlace is world-answer's finder. */
export async function placeRecordAnswer(ask, { fetch: f = fetch, now = new Date(), findPlace } = {}) {
  const rec = recordOf(ask);
  if (!rec) return null;
  const at = now.toISOString();
  const out = (answer, sources = [], extra = {}) => ({ answer, sources, at, route: 'skill', skill: 'local', source: 'skill:local', ...extra });
  let loc = null;
  try {
    if (ZIP.test(rec.place)) loc = await zipPoint(rec.place, f);
    else if (findPlace) loc = await findPlace(rec.place, f);
  } catch (_) { return out(null, [], { note: "the place finder didn't answer just now" }); }
  if (!loc) return out('I could not find a place called ' + rec.place + '. Try a town and state, or a 5-digit US ZIP.', [], { noAnswer: true });
  if (loc.us === false) return out('School districts and US public-records lookups here cover the United States. Try a US town and state, or a ZIP.', [], { noAnswer: true });
  const label = loc.name || rec.place;
  if (rec.kind === 'school') {
    let districts;
    try { districts = await schoolDistricts(loc.lat, loc.lon, f); } catch (_) { return out(null, [], { note: "the Census school-district map didn't answer just now" }); }
    return out(schoolWords(label, districts), [SRC_SCHOOL]);
  }
  let area = {};
  try { area = await areaOf(loc.lat, loc.lon, f); } catch (_) { area = {}; }
  return out(compsWords(label, area), [SRC_GEO]);
}
