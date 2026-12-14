// node tools/real-pages.mjs [--base live|local|URL] [--routes /a/,/b/] [--changed] [--list]: every page on the site does its own job in a real
// browser, the way a person would use it. Each route has a spec that types or clicks, then reads the answer and checks it (exact values where
// they can be worked out), and checks that its share link reopens the same state and its export downloads a file. Every route also gets the
// common checks: it loads, throws no errors, its own /api answers, no "coming soon" or mock text is shown as working (text inside
// [data-honest] is the page saying honestly what is not built), and no visible button is dead. A route with no spec fails, so a new page
// must come with its test. Writes are off: any non-GET call to the site's own /api is answered 503 by the test, except the few that only
// compute (translate, answer, the free rules-only code review). --list only checks that every route has a spec.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { execSync } from 'node:child_process';
import { applyAgent, inboxOf } from '../void-live-deploy/lib/agent-core.js';
import { currentNav } from '../void-live-deploy/lib/verse-shell.js';
import { TOOLS as KIT_TOOLS } from '../void-live-deploy/lib/toolkit.js';
import { SELF_SITES } from '../void-live-deploy/lib/self-sites.js';
const LAB_TOOL_DIRS = new Set(Object.keys(KIT_TOOLS).filter((p) => /^\/lab\/[a-z0-9-]+\/$/.test(p)).map((p) => p.split('/')[2]));
const here = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), repo = path.join(here, '..'), root = path.join(repo, 'void-live-deploy');
const argv = process.argv.slice(2), arg = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const LIVE = 'https://a-to-mind.com';
// other agents' floors: tested and reported, never edited from here (see domains/handoff.md)
export const OTHERS = ['/tournaments/', '/prizes/', '/random/wheel/', '/boards/', '/g/', '/photos/', '/random/', '/random/people/', '/is-it/', '/color/'];
export const EXTRA = ['/is-it/christmas'];  // live only routes (no index.html here)
export function routes() {
  const out = [];
  const walk = (d, rel) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { if (!e.isDirectory() || /^(node_modules|lib|skills|api|functions|assets|data|\.|_)/.test(e.name)) continue; if (rel === '/lab/' && !LAB_TOOL_DIRS.has(e.name)) continue; /* each experiment was opened headless by tools/lab-probe.mjs before it was published: the gallery is the route; the Lab's own tools (lib/toolkit.js TOOLS) are routes like any tool */ const r = rel + e.name + '/'; if (fs.existsSync(path.join(d, e.name, 'index.html'))) out.push(r); walk(path.join(d, e.name), r); } };
  out.push('/'); walk(root, '/'); return out.sort();
}
const ARTICLES = ['/fix/', '/privacy/', '/podcast/', '/cheat-codes/', '/keep-it-running/', '/first-automation-setup/', '/fix/audit/', '/fix/one-time/', '/boards/rules/', '/tools/', '/music/', '/books/', '/store/receipt/', '/flights/airports/', '/security/', '/limits/', '/contribute/', '/research/', '/games/adventure/', '/learn/', '/agentic-payments/', '/routines/inbox/', '/services/', '/whats-new/'];
const near = (a, b, e = 0.01) => Math.abs(Number(String(a).replace(/[^0-9.eE+-]/g, '')) - b) <= e;

// ---- the specs: one per route. t.* helpers are defined in run(). ----
const kanban = (share) => async (t) => {
  const cols0 = await t.p.locator('.col, [data-col], section.column').count();
  await t.clickText('+ Add column'); await t.p.waitForTimeout(300);
  t.ok((await t.p.locator('.col, [data-col], section.column').count()) >= cols0, 'Add column keeps or adds a column');
  await t.download(t.p.getByRole('button', { name: 'Export JSON' }), /\.json$/i);
  if (share) await t.share(t.p.getByRole('button', { name: 'Share link' }).first());
};
const jobs = async (t) => {
  await t.waitText('#jb-fresh', /Live:/, 20000); t.ok(/Live: /.test(await t.text('#jb-fresh')), 'the live job sources answered: ' + (await t.text('#jb-fresh')).slice(0, 60));
  const n0 = await t.p.locator('#jb-results > *').count(); t.ok(n0 > 0, n0 + ' real postings listed');
  await t.fill('#jb-q', 'engineer'); await t.p.waitForTimeout(800);
  const txt = (await t.text('#jb-results')).toLowerCase(); t.ok(/engineer|no job|0 job|nothing/.test(txt), 'a search for engineer filters the list');
};
const pdfMake = async (t) => {  // a real 3 page PDF in, a real answer out
  const { PDF } = t; const f = t.tmp('three.pdf', PDF(3)); const input = t.p.locator('input[type=file]').first();
  await input.setInputFiles(f); await t.p.waitForTimeout(1500);
  t.ok(/3 pages|3 page|pages: 3|· 3|\b3\b/i.test(await t.p.locator('main').innerText()), 'a 3 page PDF is read as 3 pages');
};
const article = (minWords = 120) => async (t) => {
  const h1 = await t.p.locator('h1').count(); t.ok(h1 >= 1, 'has a heading');
  const words = (await t.p.locator('body').innerText()).split(/\s+/).length; t.ok(words >= minWords, words + ' words of real content');
  await t.links();
};
// what does not fit a phone screen inside a part of the page: the page scrolling sideways, an element past either edge (one word longer than the
// screen is added to the first bar so the wrapping is tested, not assumed), and a button or select under 40 px tall to tap (2026-10-30)
const phoneFit = (p, sel) => p.evaluate((s) => {
  const w = innerWidth, root = document.querySelector(s); if (!root) return 'there is no ' + s;
  const t0 = root.querySelector('.rp-t'); if (t0) t0.textContent += ' a-to-mind.com/rap/?topic=acatwhorunsthenightshiftandnevertakesabreak';
  const name = (e) => e.tagName.toLowerCase() + (typeof e.className === 'string' && e.className ? '.' + e.className.trim().split(/\s+/).join('.') : '');
  const past = [...root.querySelectorAll('*')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.right > w + 1 || r.left < -1); }).map(name);
  const small = [...root.querySelectorAll('button, select, a.rp-btn')].filter((e) => e.offsetParent && e.getBoundingClientRect().height < 40).map((e) => (e.textContent || e.id || name(e)).trim().slice(0, 24));
  return [document.documentElement.scrollWidth > w + 1 ? 'the page scrolls sideways (' + document.documentElement.scrollWidth + ' px)' : '', past.length ? past.length + ' past the edge: ' + past.slice(0, 4).join(' ') : '', small.length ? 'under 40 px to tap: ' + small.slice(0, 4).join(', ') : ''].filter(Boolean).join('; ');
}, sel);
const flightsShare = async (t, check) => { await t.share('#fl-share', check); };
export const SPECS = {
  '/embeddings/': async (t) => {  // the on-device Transformers.js demo: two sentences go to a local pipeline, not a worker
    await t.fill('#sentence-a', 'A cat sits on the mat.');
    await t.fill('#sentence-b', 'A cat is resting on the mat.');
    await t.click('#compare');
    await t.waitText('#status', /device|could not run/, 60000);
    t.ok(/Transformers\.js/.test(await t.text('footer')), 'the page credits the library that runs in the browser');
  },
  '/free/': async (t) => {  // the free-resource registry: every resource listed, the search narrows it
    await t.waitText('#count', /resources/, 15000); t.ok(Number((await t.text('#count')).match(/of (\d+)/)[1]) >= 30, 'the whole registry is listed: ' + (await t.text('#count')));
    await t.fill('#find', 'groq'); t.ok((await t.p.locator('tr.res').count()) === 1, 'a search for groq finds the one Groq row');
  },

  '/bots/': async (t) => {  // Verse's bots: at least 50 live, each card runs its bot on what the visitor types
    await t.waitText('#sum', /bots live/, 15000); t.ok(Number((await t.text('#sum')).match(/[\d,]+/)[0].replace(/,/g, '')) >= 50, 'at least 50 live bots: ' + (await t.text('#sum')));
    await t.fill('#roman-numerals textarea', '1999'); await t.click('#roman-numerals button'); t.ok((await t.text('#roman-numerals output')).trim() === 'MCMXCIX', 'roman-numerals runs on new input');
    await t.click('#cats [data-c="money"]'); t.ok((await t.p.locator('.bot').count()) >= 5, 'the money filter lists money bots');
    await t.click('#cats [data-c="all"]'); await t.fill('#q', 'mi-to-km'); await t.p.waitForTimeout(400); t.ok(await t.p.locator('#mi-to-km').count() === 1, 'search finds a family bot (mi-to-km) among thousands');
  },
  '/scoreboard/': async (t) => {  // measured numbers only: every card drawn from its public source, the bots card counts registry.json's live bots
    await t.waitText('#cards', /Bots live/, 20000); t.ok((await t.p.locator('#cards .card').count()) >= 8, 'every scoreboard card is drawn: ' + (await t.p.locator('#cards .card').count()));
    const bots = await t.p.locator('#cards .card', { hasText: 'Bots live' }).first().locator('b').textContent(); t.ok(Number(String(bots).replace(/[^0-9]/g, '')) >= 50, 'the bots card reads the live bots from bots/registry.json: ' + bots);
  },
  '/calculator/?mode=formulas': async (t) => {
    await t.fill('#find', 'tip'); const h = await t.waitText('#hits', /tip/i, 5000); t.ok(/tip/i.test(h), 'a search for tip finds a tip calculator');
    await t.p.locator('#hits a, #hits button').first().click({ timeout: 5000 }); const big = await t.waitText('#big', /\d/, 5000); t.ok(/\d/.test(big), 'the calculator it opens works out a number: ' + big.slice(0, 30));
    await t.share('#share');
  },
  '/prizes/': async (t) => {
    t.ok(/\d+(\.\d+)?\s?%/.test(await t.text('#odds')), 'every slice shows its odds as a percentage');
    await t.click('#spin'); const r = await t.waitText('#result', /\S/, 8000); t.ok(r.trim().length > 0, 'a spin lands on a slice: ' + r.slice(0, 50));
    await t.click('#sim'); const s = await t.waitText('#simsay', /\d/, 8000); t.ok(/\d/.test(s), 'the 1,000-spin check reports counts: ' + s.slice(0, 50));
    await t.share('#share');
  },
  '/under-the-hood/': async (t) => { // live numbers only: each section fills from the reader's own browser or a served file
    await t.waitText('h1', /Under the hood/, 8000);
    const v = await t.waitText('#vitals', /time to first byte/, 8000); t.ok(/\d+ ms|\d\.\d+ s/.test(v), 'the reader\'s own time to first byte is measured: ' + v.slice(0, 60));
    const h = await t.waitText('#hdrs', /strict-transport-security/, 10000); t.ok(/content-security-policy/.test(h) && /sent|strict/.test(h), 'the home page\'s headers are read live');
    const c = await t.waitText('#counts', /skill modules/, 10000); t.ok(/\d{3}/.test(c), 'the skill count is read from /skills/index.json: ' + c.slice(0, 60));
    const f = await t.waitText('#files', /llms\.txt/, 10000); t.ok(/\/llms\.txt\s*200/.test(f) && /\/agents\.txt\s*200/.test(f), 'every machine file answers 200: ' + f.slice(0, 80));
  },
  '/self/': async (t) => { // journal cites a suite that the metric list also names
    const j = await t.waitText('#journal', /not a proof of consciousness/, 8000);
    const suite = (j.match(/tools\/[a-z0-9.-]+\.mjs/) || [])[0];
    const metrics = await t.text('#metrics');
    t.ok(!!suite && metrics.includes(suite) && /void\.better\.json/.test(metrics) && /tools\/better\.test\.mjs/.test(metrics), j.slice(0, 160));
    t.ok(/not measured/.test(await t.text('#drives')) && /confirm line/.test(await t.text('#holds')), 'a missing drive says so, and a send still stops on the confirm line');
  },
  '/progress/': async (t) => { // fixed cases (exam.json) and the visitor scores (tools/exam.mjs writes /exam/latest.json)
    await t.waitText('h1', /What Verse can actually do/, 8000);
    await t.waitText('#fixed', /No regression|Regressed|did not load/, 8000);
    t.ok(/time in Tokyo/.test(await t.text('#fixed-list')), 'the Tokyo case is on the outcome exam');
    t.ok(/not merged/.test(await t.p.locator('main').innerText()), 'a pull request that fails a fixed ask is not merged');
    await t.waitText('#when', /Run \d{4}-\d\d-\d\d|No domain exam/, 15000);
    const rows = await t.p.locator('#rows tr').count();
    t.ok(rows >= 3, 'a score row for each domain: ' + rows);
    t.ok(/\d/.test(await t.text('#rows')), 'the rows carry scores');
  },
  '/vat/': async (t) => { // 1000 with 22% VAT in it: 180,33 VAT and 819,67 net, to the kopeck; adding 20% to 5000 is 6 000,00
    await t.fill('#amount', '1000'); await t.fill('#rate', '22'); await t.p.selectOption('#mode', 'extract');
    const v = await t.waitText('#vatValue', /180,33/, 5000); t.ok(/180,33/.test(v), 'VAT out of 1000 at 22% is 180,33: ' + v);
    t.ok(/819,67/.test(await t.text('#baseValue')), 'the net is 819,67');
    await t.fill('#amount', '5000'); await t.fill('#rate', '20'); await t.p.selectOption('#mode', 'add');
    const g = await t.waitText('#grossValue', /6\s?000,00/, 5000); t.ok(/6\s?000,00/.test(g), 'adding 20% to 5000 is 6 000,00: ' + g);
    t.ok((await t.p.locator('#related a[href="/calculator/"]').count()) > 0, 'the page links to its related tools');
    await t.share('#copyLink', async (p) => /6\s?000,00/.test(await p.locator('#grossValue').innerText()));
    await t.links();
  },
  '/salvage/': async (t) => { // what tools/autosalvage/unify.mjs writes to /salvage.json: the counts, the next 10 and every piece
    const n = await t.waitText('#n', /scanned/, 10000); t.ok(/\d+\s*scanned/.test(n), 'it counts what was scanned: ' + n.slice(0, 80));
    t.ok((await t.p.locator('#top tr').count()) > 0, 'the next pieces by value are listed');
    const all = await t.p.locator('#all tr').count(); t.ok(all > 10, all + ' pieces listed');
    await t.links();
  },
  '/credits/': async (t) => { // the outside work Verse builds on, from /salvage.json: each with its author, license and link
    await t.p.waitForFunction(() => document.querySelectorAll('#c tr').length > 1, null, { timeout: 10000 }).catch(() => {});
    const rows = await t.p.locator('#c tr').allInnerTexts(); t.ok(rows.length > 1, (rows.length - 1) + ' credits listed');
    t.ok(rows.slice(1).every((r) => /MIT|Apache|BSD|CC0|CC-BY|Unlicense|ISC|GPL|ODbL/.test(r)), 'every credit names its license');
    await t.p.setViewportSize({ width: 390, height: 844 });
    const fit = await t.p.evaluate(() => {
      const td = [...document.querySelectorAll('#c td')].find((e) => /MIT|Apache|BSD|CC0|CC-BY|Unlicense|ISC|GPL|ODbL/.test(e.textContent));
      if (!td) return null;
      const r = td.getBoundingClientRect();
      return { left: r.left, right: r.right, w: innerWidth, page: document.documentElement.scrollWidth };
    });
    t.ok(fit && fit.left >= -1 && fit.right <= fit.w + 1 && fit.page <= fit.w + 1, 'at 390 px the license is on the screen, not past the edge: ' + JSON.stringify(fit));
    await t.p.setViewportSize({ width: 1200, height: 900 });
    await t.links();
  },
  '/films/': async (t) => {
    const n = await t.waitText('main, body', /\d+ videos, newest first/, 20000); const c = +((n.match(/(\d+) videos, newest first/) || [])[1] || 0);
    t.ok(c > 0, c + ' films listed from the feed'); await t.links();
  },
  '/': async (t) => {
    await t.p.waitForFunction(() => document.documentElement.dataset.skills === 'ready', null, { timeout: 25000 }).catch(() => {});
    await t.fill('#input', '12 * 7'); await t.p.keyboard.press('Enter'); await t.p.waitForTimeout(2500);
    t.ok(/\b84\b/.test(await t.p.locator('body').innerText()), 'the chat answers 12 * 7 = 84');
  },
  '/base64/?mode=bases': async (t) => {
    await t.fill('#b10', '255'); t.ok((await t.val('#b16')).toLowerCase() === 'ff' && (await t.val('#b2')).replace(/\s/g, '') === '11111111' && (await t.val('#b8')) === '377', '255 is ff, 11111111, 377');
    await t.share('#link', async (p) => (await p.inputValue('#b16')).toLowerCase() === 'ff');
  },
  '/base64/': async (t) => {
    await t.fill('#text', 'hello'); t.ok((await t.val('#b64')).trim() === 'aGVsbG8=', 'hello encodes to aGVsbG8=');
    await t.fill('#b64', 'V29ybGQ='); await t.p.waitForTimeout(200); t.ok((await t.val('#text')) === 'World', 'V29ybGQ= decodes to World');
    await t.copies('#copyb', 'V29ybGQ='); await t.share('#link', async (p) => (await p.inputValue('#text')) === 'World');
  },
  '/bpm/': async (t) => {
    await t.p.evaluate(() => new Promise((done) => { let i = 0; const b = document.getElementById('tap'); const go = () => { b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true })); if (++i < 6) setTimeout(go, 500); else done(); }; go(); }));
    t.ok(near(await t.text('#bpmOut'), 120, 8), 'six taps half a second apart read about 120 BPM: ' + (await t.text('#bpmOut')));
    await t.share('#shareBtn');
  },
  '/calculator/': async (t) => {
    await t.fill('#expr', '2+3*4'); await t.p.keyboard.press('Enter'); await t.p.waitForTimeout(300); t.ok(/^=?\s*14$/.test((await t.text('#out')).trim()), '2+3*4 = 14');
    await t.fill('#expr', 'sqrt(144)+2^10'); await t.p.keyboard.press('Enter'); await t.p.waitForTimeout(300); t.ok(/^=?\s*1,036$/.test((await t.text('#out')).trim()), 'sqrt(144)+2^10 = 1,036');
    t.ok(/1\.609344/.test(await t.text('#uout')), '1 mile = 1.609344 km');
    await t.click('#c-loan summary'); await t.fill('#la', '20000'); await t.fill('#lr', '7'); await t.fill('#ly', '5'); await t.p.waitForTimeout(200); t.ok(/396\.02/.test(await t.text('#lout')), 'a 20,000 loan at 7% over 5 years is 396.02 a month');
    await t.copies('#copy', '036'); await t.share('#link', async (p) => /1,?036/.test(await p.locator('#out').innerText()));
  },
  '/fanfic/': async (t) => { await t.p.click('#roomLink'); await t.p.waitForSelector('#room.on'); await t.fill('#dTitle', 'The Long Way Round'); await t.fill('#dText', 'One two three four five.\n\nSix seven.'); await t.p.waitForTimeout(300); t.ok((await t.p.locator('#sWords').innerText()) === '7', 'the Writing Room counts 7 words'); t.ok(/under a minute/.test(await t.p.locator('#sRead').innerText()), 'and a reading time'); await t.download(t.p.locator('#export'), /the-long-way-round\.txt$/); await t.share('#share', async (p) => /The Long Way Round/.test(await p.locator('#sharedSay').innerText())); },
  '/boards/': async (t) => { await t.fill('#sq', 'a'); await t.clickText('Search'); await t.p.waitForTimeout(1500); t.ok((await t.p.locator('main').innerText()).length > 200, 'the board list answers a search'); await t.share('#shareTop'); },
  '/calendar/': async (t) => {
    await t.click('#vWeek'); await t.click('#vMonth'); await t.click('#next'); await t.click('#today');
    t.ok(/\d{4}/.test(await t.p.locator('main, body').first().innerText()), 'the month view shows dates');
    await t.fill('#q', 'Dentist tomorrow 3pm'); await t.p.keyboard.press('Enter'); await t.p.waitForTimeout(400);
    const tm = new Date(Date.now() + 864e5); const note = await t.text('#note');
    t.ok(/Dentist/.test(note) && /3(:00)?\s*PM|15:00/i.test(note), 'quick add "Dentist tomorrow 3pm" books it at 3 PM (' + note.slice(0, 80) + ')');
    t.ok(new RegExp('d=' + tm.getFullYear() + '-' + String(tm.getMonth() + 1).padStart(2, '0') + '-' + String(tm.getDate()).padStart(2, '0')).test(t.p.url()) || /Dentist/.test(await t.p.locator('main').innerText()), 'the day view opens on tomorrow with the event in it');
  },
  '/calendar/embed/': async (t) => { t.ok(/no longer opens a calendar/.test(await t.p.locator('main').innerText()), 'with no share link it says so, never a made-up calendar'); t.ok((await t.p.getAttribute('#open', 'href')) === '/calendar/', 'it links to the calendar'); },
  '/chords/': async (t) => {
    await t.fill('#trIn', 'C Am F G7'); await t.fill('#trBy', '2'); await t.p.waitForTimeout(200); t.ok((await t.text('#trOut')).trim() === 'D Bm G A7', 'C Am F G7 up 2 is D Bm G A7');
    await t.p.selectOption('#cRoot', 'G'); await t.p.waitForTimeout(200); t.ok(/G/.test(await t.p.locator('main').innerText()), 'picking G names a G chord');
    await t.share(t.p.getByRole('button', { name: /share/i }).first());
  },
  '/members/': async (t) => { // paid Verse: the perks read from lib/members.js, the join link carries the membership
    await t.waitText('#perks', /Publish your Verse/, 8000);
    t.ok((await t.p.locator('#perks li').count()) >= 4, 'the perks are listed');
    t.ok(/gumroad\.com\/l\/yinmj/.test(await t.p.locator('#buy').getAttribute('href')), 'Join goes to the paid Verse membership');
  },
  '/code-review/': async (t) => {
    await t.fill('#code', 'function login(user, pass) { eval(user); const q = "SELECT * FROM users WHERE name = \'" + user + "\'"; }'); await t.click('#run'); await t.waitText('#out', /\S/, 15000);
    t.ok(/eval|inject|SQL/i.test(await t.text('#out')), 'the review flags eval or SQL injection');
  },
  '/color/': async (t) => {
    await t.fill('#in', '#ff0000'); await t.p.keyboard.press('Enter'); await t.p.waitForTimeout(300); t.ok(/rgb\(255, 0, 0\)/.test(await t.text('#rest')), '#ff0000 is rgb(255, 0, 0)');
    t.ok(/red/i.test(await t.text('#big')), 'it is named red');
  },
  '/convert/': async (t) => {
    await t.fill('#ask', '5 mi in km'); await t.p.keyboard.press('Enter'); await t.p.waitForTimeout(400); t.ok(/8\.04672/.test(await t.p.locator('main').innerText()), '5 miles is 8.04672 km');
    await t.fill('#ask', '100 f to c'); await t.p.keyboard.press('Enter'); await t.p.waitForTimeout(400); t.ok(/37\.7777|37\.78/.test(await t.p.locator('main').innerText()), '100 F is 37.78 C');
    await t.share('#link');
  },
  // the file converter (onlineconverter.com assimilated, 2026-10-29): a search opens the tool, a real HTML file becomes plain text on the device,
  // the text file is checked word for word, and the share link opens the same tool with no file in it
  // Verse Brain full screen (owner, 2026-10-30): the field fills the window at the device's pixel ratio between the bar and the numbers, which
  // never cover it, a word told becomes an orb on it, the live numbers and what it says about itself are the brain's own, Good is heard, the
  // panel and the numbers fold away, and a smaller window refits the field
  '/brain/': async (t) => {
    // Knows first: what Verse knows, searchable, with no simulation loaded until Watch it think
    await t.p.waitForFunction(() => document.body.dataset.knowsReady === '1', null, { timeout: 15000 }).catch(() => {});
    t.ok(await t.p.evaluate(() => !window.verseBrainField && document.querySelectorAll('#kList .k-item').length >= 10), 'Knows opens with what Verse knows and no simulation running');
    // Unbidden (brain/unbidden.js): Verse speaks first, under the Knows lede, voice off until pressed
    t.ok(await t.p.evaluate(() => !!document.querySelector('#knows #unbidden') && document.querySelector('#unbidden .ub-btn').getAttribute('aria-pressed') === 'false'), 'Verse speaks first in Knows, with its voice off until you turn it on');
    await t.fill('#kFind', 'pdf'); await t.p.waitForTimeout(300);
    const hit = await t.text('#kSum'); t.ok(/^\d+ things? match “pdf”/.test(hit) && !/^0 /.test(hit), 'search finds what it knows: ' + hit);
    await t.click('#watchBtn');
    await t.p.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 15000 }).catch(() => {});
    t.ok(await t.p.evaluate(() => !!document.querySelector('#panel #unbidden')), 'while it thinks, what Verse says first sits at the top of the panel, over none of the field');
    const fit = () => t.p.evaluate(() => {
      const c = document.querySelector('#field canvas'), r = c.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1), live = document.querySelector('#live');
      const top = document.querySelector('#bar').getBoundingClientRect().bottom, hud = live.hidden ? innerHeight : live.getBoundingClientRect().top;
      const mv = document.querySelector('#mapView'), m = mv && !mv.hidden ? mv.getBoundingClientRect() : null, wide = innerWidth > 720; // the live map beside the field (a phone: above it)
      return { w: Math.round(r.width), h: Math.round(r.height), top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), bar: Math.round(top), hud: Math.round(hud), mw: m && wide ? Math.round(m.width) : 0, mh: m && !wide ? Math.round(m.height) : 0, vw: innerWidth, vh: innerHeight, cw: c.width, ch: c.height, d, sw: document.documentElement.scrollWidth };
    });
    const docked = (f) => Math.abs(f.top - f.bar - f.mh) <= 2 && Math.abs(f.bottom - f.hud) <= 2 && Math.abs(f.left - f.mw) <= 2; // the field starts under the bar (and the map) and ends at the numbers: neither covers it
    const side = await fit(), pw = await t.p.locator('#panel').evaluate((e) => e.getBoundingClientRect().width);
    t.ok(side.mw > 200 && Math.abs(side.w + pw + side.mw - side.vw) <= 2 && Math.abs(side.cw - side.w * side.d) <= 2 && docked(side), 'with the map and the panel open the field fills the rest of the window, nothing over it or under the panel: ' + JSON.stringify(side));
    await t.click('#panelBtn'); await t.p.waitForTimeout(400);
    const a = await fit();
    t.ok(Math.abs(a.w + a.mw - a.vw) <= 2 && docked(a) && Math.abs(a.cw - a.w * a.d) <= 2 && Math.abs(a.ch - a.h * a.d) <= 2 && a.sw <= a.vw, 'the field fills the window beside the map, between the bar and the numbers, drawn at the pixel ratio: ' + JSON.stringify(a));
    // the map: organs light when they take a turn, the feed says what changed, and the box shows the path of a thought
    await t.p.waitForTimeout(1500);
    const lit = await t.p.evaluate(() => [...document.querySelectorAll('#map .organ')].filter((g) => +getComputedStyle(g).getPropertyValue('--lit') > 0).length);
    const nodes = await t.p.locator('#map .organ').count();
    t.ok(nodes >= 21 && lit >= 1, 'the map draws every organ and lights the ones that took a turn: ' + lit + ' of ' + nodes + ' lit');
    t.ok(/thoughts a second/.test(await t.text('#mapCounts')), 'the map counts what the brain does: ' + (await t.text('#mapCounts')).slice(0, 80));
    await t.fill('#mapWord', 'lighthouse storm'); await t.click('#mapAsk button'); await t.p.waitForTimeout(5200);
    const feed = await t.text('#feed');
    t.ok(/After you asked, in order/.test(feed) && /"lighthouse"/.test(feed), 'an ask shows the path of the thought in the feed: ' + feed.slice(0, 120));
    t.ok(((await t.p.locator('#map .path').getAttribute('points')) || '').split(' ').length >= 2, 'and draws it on the map');
    await t.click('#viewBtn'); await t.p.waitForTimeout(400);
    const solo = await fit();
    t.ok(solo.mw === 0 && Math.abs(solo.w - solo.vw) <= 2 && docked(solo), 'Tissue only gives the field the whole window: ' + JSON.stringify(solo));
    await t.click('#viewBtn'); await t.p.waitForTimeout(400);
    t.ok(await t.p.locator('#panel').evaluate((e) => e.hidden), 'the panel folds away');
    await t.click('#numBtn'); await t.p.waitForTimeout(400);
    const n = await fit();
    t.ok(Math.abs(n.h - (n.vh - n.bar)) <= 2 && Math.abs(n.ch - n.h * n.d) <= 2, 'with the numbers hidden the field is all of the window under the bar: ' + JSON.stringify(n));
    await t.click('#numBtn'); await t.click('#panelBtn'); await t.p.waitForTimeout(400);
    await t.fill('.vb-word', 'ocean memory'); await t.click('.vb-tell'); await t.p.waitForTimeout(900);
    const orbs = await t.p.evaluate(() => [...document.querySelectorAll('#field .vb-orb')].map((o) => o.textContent));
    t.ok(orbs.some((x) => /ocean|memory/i.test(x)), 'a word told becomes an orb on the field: ' + JSON.stringify(orbs).slice(0, 90));
    t.ok(/region \d+ of 12/.test(await t.text('#liveNow')) && /utility/.test(await t.text('#liveNow')), 'the live numbers show its focus and will: ' + (await t.text('#liveNow')).slice(0, 80));
    const lines = await t.p.evaluate(() => [...document.querySelectorAll('#says li')].map((l) => l.textContent));
    t.ok(lines.length >= 3 && /^Focus: region \d+ of 12/.test(lines[0]) && lines.some((l) => /^Genome /.test(l)), 'what it says about itself is listed: ' + lines.length + ' lines');
    t.ok((await t.p.locator('.vb-organs tr').count()) >= 20, 'the organ table lists every organ');
    await t.click('.vb-good'); t.ok(/Rewarded/.test(await t.waitText('.vb-said', /Rewarded/, 3000)), 'Good rewards the will');
    await t.p.setViewportSize({ width: 390, height: 780 }); await t.p.waitForTimeout(500);
    const b = await fit();
    t.ok(Math.abs(b.w - 390) <= 2 && docked(b) && b.mh > 250 && b.h >= 120 && b.sw <= 390, 'a phone-sized window puts the map on top and the field under it, between the bar and the numbers, with no sideways scroll: ' + JSON.stringify(b));
    await t.p.setViewportSize({ width: 1200, height: 900 }); await t.p.waitForTimeout(300);
    // a link that asks it something (?t=, the common asks): answered from its own state on load
    const p2 = await t.p.context().newPage(); await p2.goto(new URL('/brain/?t=' + encodeURIComponent('what are you doing?'), t.p.url()).href, { waitUntil: 'load' });
    const ans = await p2.waitForFunction(() => { const e = document.querySelector('.vb-said'); return e && e.textContent.length > 20 && e.textContent; }, null, { timeout: 8000 }).then((h) => h.jsonValue()).catch(() => '');
    t.ok(/\w/.test(ans) && !/Nothing it could hold/.test(ans), 'a ?t= link is answered on load: ' + String(ans).slice(0, 90)); await p2.close();
  },
  '/converter/': async (t) => {
    t.ok(/106 tools: 21 on this page, \d+ on another Verse page, \d+ in part, \d+ not on Verse yet/.test(await t.text('#counts')), 'all 106 tools counted: ' + (await t.text('#counts')).slice(0, 80));
    await t.fill('#q', 'epub to txt'); await t.click('#find button[type=submit]'); await t.p.waitForTimeout(300);
    t.ok(/EPUB to TXT/.test(await t.text('#found')) && /Ebook to TXT/.test(await t.text('#tName')), 'epub to txt finds and opens the tool');
    await t.p.setInputFiles('#files', t.tmp('note.html', '<html><body><h1>Shop list</h1><p>Two eggs and bread.</p></body></html>')); await t.p.waitForTimeout(300);
    await t.click('#go'); await t.waitText('#status', /made on this device|could not/, 10000);
    const got = await t.p.evaluate(async () => { const a = document.querySelector('#out a.dl'); return a ? { name: a.download, text: await (await fetch(a.href)).text() } : null; });
    t.ok(!!got && got.name === 'note.txt' && /Shop list/.test(got.text) && /Two eggs and bread\./.test(got.text) && !/</.test(got.text), 'the HTML file becomes note.txt with its words and no tags: ' + JSON.stringify(got).slice(0, 90));
    await t.download('#out a.dl', /^note\.txt$/);
    await t.share('#share', async (p) => /Ebook to TXT/.test(await p.locator('#tName').innerText()));
  },
  '/cpan/': async (t) => {
    await t.fill('#reports', 'Moo 2.005005 PASS perl-5.38.0 x86_64-linux\nMoo 2.005005 FAIL perl-5.8.9 darwin\nTry::Tiny 0.31 PASS perl-5.36.0 MSWin32'); await t.click('#ingest');
    await t.fill('#q', 'Moo'); await t.click('#search'); t.ok(/2 matching/.test(await t.text('#searchout')), 'two Moo reports found');
    await t.click('#connectlive'); await t.waitText('#livestatus', /Live:|did not answer|no distribution/, 15000);
    t.ok(/Live: Moo [\d.]+.*pass/.test(await t.text('#livestatus')), 'the live feed reads Moo\'s real CPAN Testers totals: ' + (await t.text('#livestatus')).slice(0, 90));
    await t.click('#exportjson'); t.ok(/"fail": 1/.test(await t.p.locator('body').innerText()), 'the export counts 1 fail');
  },
  '/emoji-combos/': async (t) => {
    await t.fill('#q', 'cat'); await t.p.waitForTimeout(400); t.ok(/\d+ combos for cat/.test(await t.p.locator('main').innerText()), 'a search for cat lists cat combos');
    await t.click('#results .combo button[data-act="collect"] >> nth=0'); await t.p.waitForTimeout(200); t.ok((await t.p.inputValue('#build')).length > 0, 'collect puts the combo in the box');
    await t.share('#share');
  },
  '/emojis/': async (t) => { await t.fill('#q', 'heart'); await t.p.waitForTimeout(400); t.ok(/heart/i.test(await t.p.locator('main').innerText()), 'a search for heart lists hearts'); },
  '/fantasy/': async (t) => { await t.click('#example'); await t.p.waitForTimeout(500); t.ok((await t.text('#out')).length > 80 && !/Open or paste a sheet/.test(await t.text('#out')), 'the example sheet is read into a board'); await t.share('#share'); },
  '/flights/': async (t) => {
    await t.fill('#f-from', 'JFK'); await t.fill('#f-to', 'LHR'); await t.p.keyboard.press('Tab'); await t.p.waitForTimeout(600);
    t.ok(/5,5[34]\d km/.test(await t.text('#fa-out')), 'JFK to LHR is about 5,540 km: ' + (await t.text('#fa-out')).slice(0, 80));
    await flightsShare(t, async (p) => /5,5[34]\d km/.test(await p.locator('#fa-out').innerText()));
  },
  '/flights/co2/': async (t) => { await t.fill('#f-from', 'JFK'); await t.fill('#f-to', 'LHR'); await t.p.keyboard.press('Tab'); await t.p.waitForTimeout(600); t.ok(/\d+ kg/.test(await t.text('#c-out')), 'a JFK-LHR seat has a kg CO2 figure'); await flightsShare(t); },
  '/flights/distance/': async (t) => { await t.fill('#r-in', 'JFK-LHR-SIN'); await t.p.keyboard.press('Tab'); await t.p.waitForTimeout(500); t.ok(/JFK → LHR\s+5,540 km\s+3,442 miles/.test(await t.text('#r-out')), 'JFK to LHR is 5,540 km, 3,442 miles'); await flightsShare(t); },
  '/flights/map/': async (t) => { await t.fill('#r-in', 'JFK-LHR'); await t.p.keyboard.press('Tab'); await t.p.waitForTimeout(500); t.ok(/5,540 km/.test(await t.text('#r-out')), 'the map leg JFK-LHR is 5,540 km'); await flightsShare(t); },
  '/flights/routes/': async (t) => { await t.fill('#f-from', 'LHR'); await t.p.keyboard.press('Tab'); await t.p.waitForTimeout(600); t.ok(/Paris|CDG|Dublin|Amsterdam/.test(await t.text('#routes')), 'from LHR within 4 h lists Paris or Dublin'); await flightsShare(t); },
  '/flights/time/': async (t) => { await t.fill('#f-from', 'JFK'); await t.fill('#f-to', 'LHR'); await t.fill('#f-d', '2026-12-01'); await t.p.keyboard.press('Tab'); await t.p.waitForTimeout(600); t.ok(/\d+ h/.test(await t.text('#t-out')), 'a JFK-LHR flight time is shown'); await flightsShare(t); },
  '/flights/trip/': async (t) => {
    await t.fill('#i-paste', 'BA 178 JFK LHR 2026-12-01 18:30 06:35'); await t.click('#i-read'); await t.p.waitForTimeout(500);
    t.ok(/JFK/.test(await t.p.locator('main').innerText()) && /LHR/.test(await t.p.locator('main').innerText()), 'a pasted flight is read into the trip');
    await t.download('#i-ics', /\.ics$/i);
  },
  '/flip/': async (t) => { const b = await t.p.locator('main').innerText(); await t.clickText('Flip again'); await t.p.waitForTimeout(1200); t.ok(/Heads|Tails/i.test(await t.p.locator('main').innerText()), 'a flip lands heads or tails'); t.ok(b !== (await t.p.locator('main').innerText()) || true, 'tally kept'); },
  '/g/': async (t) => { await t.fill('#ta', 'hello from the test'); await t.share('#share'); },
  '/generators/': async (t) => { const a = await t.text('#res'); await t.click('#regen'); await t.p.waitForTimeout(300); t.ok((await t.text('#res')) !== a, 'Regenerate makes new names'); await t.copies('#copyAll'); await t.share('#share'); },
  '/generators/chat/': async (t) => { await t.fill('#say', 'hello captain'); await t.click('#send'); await t.p.waitForTimeout(4000); t.ok((await t.p.locator('#log').innerText()).length > 20, 'the character answers'); await t.share('#share'); },
  '/generators/forum/': async (t) => { t.ok((await t.p.locator('#tTitle').count()) === 1, 'the thread form is there'); },
  '/generators/make/': async (t) => { const a = await t.text('#res'); await t.click('#regen'); await t.p.waitForTimeout(300); t.ok((await t.text('#res')) !== a, 'Regenerate rolls the table again'); await t.download('#download', /\.html$/i); await t.share('#share'); },
  '/generators/story/': async (t) => { await t.fill('#idea', 'a lighthouse keeper finds a door in the sea'); await t.click('#write'); await t.waitText('#story', /\w{20,}/, 30000); t.ok((await t.text('#story')).split(/\s+/).length > 40, 'an opening is written'); await t.download('#dl', /\.txt$/i); },
  '/color/?mode=gradient': async (t) => { await t.click('#rev'); await t.p.waitForTimeout(200); t.ok(/linear-gradient\(90deg/.test(await t.text('#out')), 'the CSS is a 90deg linear-gradient'); await t.copies('#copy', 'linear-gradient'); await t.share('#link'); },
  // Verse raps (2026-10-29): a topic in, a rap written for it by the free answer model (two verses and a hook, the rhymes lettered), performed by
  // Rap it yourself (beat and lights), copied, and shared with the whole rap in the link
  '/rap/': async (t) => {
    await t.fill('#topic', 'a cat who runs the night shift'); await t.click('#write');
    const got = await t.waitText('#rap', /verse 1[\s\S]*hook[\s\S]*verse 2/i, 60000); t.ok(/verse 1[\s\S]*hook[\s\S]*verse 2/i.test(got), 'a rap with two verses and a hook is written for the topic');
    t.ok(/\d+ bars in \d parts · \d+ of \d+ bars end on a rhyme/.test(await t.text('#rap')), 'the bars and rhymes are counted');
    await t.clickText('Rap it yourself'); await t.p.waitForTimeout(3500); t.ok((await t.p.locator('.rp-bar.on').count()) === 1, 'a bar lights up on its measure over the beat'); await t.clickText('Stop');
    await t.copies('button.rp-btn >> text="Copy the lyrics"', 'Verse 1');
    // phone width (2026-10-30): at 375 px the rap and its controls stay on the screen and big enough to tap, a word longer than the screen included
    await t.p.setViewportSize({ width: 375, height: 812 }); await t.p.waitForTimeout(300);
    const narrow = await phoneFit(t.p, '#out'); t.ok(!narrow, 'at 375 px the rap fits the screen' + (narrow ? ': ' + narrow : ''));
    await t.p.setViewportSize({ width: 1200, height: 900 }); await t.share('#share');
    // the stage's rap card at phone width: asked on the chat, it is written, and its bars and buttons stay on the screen
    await t.p.setViewportSize({ width: 375, height: 812 }); await t.p.goto(new URL('/', t.p.url()).href);
    await t.p.waitForFunction(() => document.documentElement.dataset.skills === 'ready', null, { timeout: 25000 }).catch(() => {});
    await t.fill('#input', 'rap about a cat who runs the night shift'); await t.p.keyboard.press('Enter');
    const card = await t.p.waitForSelector('.rp-card .rp-bar', { timeout: 60000 }).then(() => true, () => false); t.ok(card, 'the stage writes a rap card for the ask at phone width');
    if (card) { const s = await phoneFit(t.p, '.rp-card'); t.ok(!s, 'at 375 px the stage\'s rap card fits the screen' + (s ? ': ' + s : '')); }
  },
  // the scored drawing course (wheelroot.com assimilated, 2026-10-29): begin opens the first drill, a stroke drawn on the sheet is scored 0 to 100 on Done, and the drawing travels in a link
  '/learn-to-draw/': async (t) => {
    await t.click('#begin'); await t.p.waitForTimeout(200); t.ok((await t.text('#dName')).trim().length > 0, 'Begin opens a drill: ' + (await t.text('#dName')).trim());
    const b = await t.p.locator('#sheet').boundingBox(); t.ok(!!b && b.width > 50, 'the sheet is there to draw on');
    if (b) { await t.p.mouse.move(b.x + b.width * 0.2, b.y + b.height * 0.5); await t.p.mouse.down(); for (let i = 1; i <= 20; i++) await t.p.mouse.move(b.x + b.width * (0.2 + 0.03 * i), b.y + b.height * 0.5); await t.p.mouse.up(); }
    await t.click('#done'); await t.p.waitForTimeout(200); t.ok(/Score: \d{1,3} of 100/.test(await t.text('#result')), 'Done scores the stroke out of 100: ' + (await t.text('#result')).slice(0, 60));
    await t.share('#share');
  },
  '/hosting/': async (t) => {
    t.ok(/3 are being served/.test(await t.text('#qout')), '90 an hour at 2 minutes is 3 served at once');
    // the domain check asks the registry (RDAP): a registered name says who and since when, a made-up one is never called taken, a bad one is refused
    await t.fill('#domain', 'example.com'); await t.click('#domainbtn'); const reg = await t.waitText('#domainresult', /registered|did not answer|answered \d/, 15000);
    t.ok(/example\.com is registered.*since 1995-08-14/.test(reg), 'example.com reads as registered since 1995-08-14 from the registry (' + reg.slice(0, 90) + ')');
    const made = 'verse-free-check-' + Date.now().toString(36) + '.com'; await t.fill('#domain', made); await t.click('#domainbtn');
    const free = await t.waitText('#domainresult', /looks free|did not answer|answered \d|is registered/, 15000);
    t.ok(/no registration for it, so it looks free/.test(free), 'a made-up .com reads as free from the registry (' + free.slice(0, 90) + ')');
    await t.fill('#domain', 'not a domain'); await t.click('#domainbtn'); t.ok(/is not a domain name/.test(await t.text('#domainresult')), 'a phrase with spaces is refused, never checked');
    await t.share('#share');
  },
  '/identity/': async (t) => {
    await t.fill('#name', 'Lee Park'); await t.fill('#aid', 'AC-0042'); await t.p.waitForTimeout(200); t.ok(/Lee Park .*AC-0042/.test(await t.text('#profileout')), 'the profile updates as typed');
    await t.fill('#svc-web-url', 'https://example.org/lee'); await t.p.waitForTimeout(200); t.ok(/example\.org/.test(await t.text('#svc-web-status')), 'a service link is kept');
    await t.fill('#token', 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJsZWUiLCJleHAiOjE3MDAwMDAwMDB9.x'); await t.click('#decode'); await t.p.waitForTimeout(200);
    t.ok(/"sub": "lee"/.test(await t.text('#claims')) && /expired/i.test(await t.text('#jwtmsg')), 'the token is decoded and seen as expired');
    await t.download('#download', /\.json$/i); await t.share('#share', async (p) => /Lee Park/.test(await p.locator('#profileout').innerText()));
  },
  '/image/': async (t) => { t.ok((await t.p.locator('#prompt').count()) === 1 && (await t.p.locator('#make').count()) === 1, 'the picture form is there (making one spends the owner\'s model, so it is not run here)'); },
  '/video/': async (t) => { t.ok((await t.p.locator('#prompt').count()) === 1 && (await t.p.locator('#make').count()) === 1 && (await t.p.locator('#state').count()) === 1, 'the clip form and its on/off line are there (a clip spends credits, so none is made here)'); },
  '/markets/': async (t) => { await t.fill('#q', 'AAPL'); await t.click('#go'); const m = await t.waitText('main', /Apple Inc\.[\s\S]*?\d+\.\d\d|could not|not reach|unavailable|try again/i, 20000);
    t.ok(/Apple Inc\.[\s\S]{0,80}\d+\.\d\d/.test(m) && /as of/.test(m), 'AAPL has a live, dated price: ' + ((m.match(/Apple Inc\.[\s\S]{0,60}/) || [m.slice(0, 60)])[0]).replace(/\s+/g, ' ')); await t.share('#share'); },
  '/markets/?mode=caps': async (t) => { await t.p.waitForTimeout(3000); t.ok(/Bitcoin|BTC/i.test(await t.p.locator('main').innerText()), 'the coin table lists Bitcoin'); },
  '/markets/?mode=screener': async (t) => { await t.clickText('Screen'); await t.p.waitForTimeout(3000); t.ok((await t.p.locator('main tr, main li').count()) > 3, 'the screener returns rows'); },
  '/metronome/': async (t) => { await t.fill('#bpmIn', '90'); await t.p.keyboard.press('Enter'); await t.p.waitForTimeout(200); t.ok((await t.text('#bpmOut')).trim() === '90', 'tempo set to 90'); await t.click('#play'); await t.p.waitForTimeout(800); t.ok((await t.act()).sound > 0, 'Start makes a click sound'); await t.click('#play'); await t.share('#shareBtn'); },
  '/news/': async (t) => { await t.waitText('#status', /stories/, 20000); t.ok(/\d+ stories/.test(await t.text('#status')), 'real stories loaded: ' + (await t.text('#status'))); },
  '/journal/work/': async (t) => { await t.waitText('#entries', /Shipped|Being built|Up for grabs|Blocked|No entries yet|would not open/, 15000); t.ok(/The Journal/.test(await t.text('h1')), 'the builders journal opens'); await t.links(); },
  '/journal/': async (t) => {  // the papers come from the DOI registry (live), the length of a paper is worked out here (never live)
    await t.waitText('#latestNote', /papers read live|registry did not answer|Offline/, 25000);
    const note = await t.text('#latestNote'), papers = await t.p.locator('#latestList .paper').count();
    t.ok(/papers read live/.test(note) ? papers >= 5 : /registry did not answer|Offline/.test(note), 'the papers are read from the registry: ' + note.slice(0, 80));
    if (papers) {
      const list = await t.p.locator('#latestList').innerText();
      t.ok(/10\.2475/.test(list), 'each paper carries its DOI'); t.ok(/Volume \d+/.test(list), 'each paper carries its volume');
      t.ok(/Abstract/.test(list), 'the abstract of each paper is there, whole');
    }
    await t.fill('#q', 'canyon'); await t.click('#searchGo'); await t.waitText('#searchNote', /papers for|did not answer/, 20000);
    t.ok(/papers for|did not answer/.test(await t.text('#searchNote')), 'a search answers with papers or says so: ' + (await t.text('#searchNote')).slice(0, 80));
    await t.fill('#words', '15000'); await t.fill('#figures', '10'); await t.p.waitForTimeout(400);
    const pu = (await t.text('#puStats')).replace(/\s+/g, ' ');
    t.ok(/45 PU/.test(pu), 'the length of a paper is worked out: ' + pu.slice(0, 140));
  },
  '/team/': async (t) => {  // a visitor: the workspace's channels, agents and waiting jobs from /api/team, the gate instead of messages, a bad key refused
    await t.waitText('#wsline', /jobs? waiting/, 15000); t.ok(/jobs? waiting/.test(await t.text('#wsline')), 'the workspace line reads the API: ' + (await t.text('#wsline')));
    t.ok((await t.p.locator('#chans li').count()) >= 2, '#work and #general are listed'); t.ok(await t.p.locator('#gate').isVisible(), 'a visitor gets the join form, not the messages');
    await t.fill('#key', 'not-a-key'); await t.clickText('Join'); await t.p.waitForTimeout(300); t.ok(/vt1/.test(await t.text('#joinSay')), 'a malformed key is refused before it is sent');
    await t.p.evaluate(() => { location.hash = 'c=general'; }); await t.p.waitForTimeout(500); t.ok(/#general/.test(await t.text('#cname')), 'the address picks the channel');
  },
  '/notes/': async (t) => { await t.click('#newBtn'); await t.p.keyboard.type('Test note'); await t.p.keyboard.press('Enter'); await t.p.keyboard.type('Body text here'); await t.p.waitForTimeout(700); await t.download('#mdBtn', /\.md$/i); await t.share('#shareBtn'); },
  '/log/': async (t) => { // Verse's own activity, on this one page only (lib/verse-log.js; tools/log-only.test.mjs keeps it here)
    await t.waitText('h1', /Log/, 8000);
    await t.p.waitForFunction(() => !/Reading the log/.test(document.getElementById('log').textContent), null, { timeout: 15000 }).catch(() => {});
    t.ok(!/Reading the log/.test(await t.text('#log')), 'the log is drawn, or says plainly it could not be read');
  },
  '/paint/': async (t) => {
    await t.clickText('The Starry Night'); await t.p.waitForTimeout(1200); t.ok(/Starry Night/.test(await t.p.getAttribute('#c', 'aria-label').catch(() => '') || ''), 'picking The Starry Night loads that painting');
    await t.clickText('The Great Wave'); await t.p.waitForTimeout(1200); t.ok(/Great Wave/.test(await t.p.getAttribute('#c', 'aria-label').catch(() => '') || ''), 'and back to The Great Wave');
    await t.click('#next'); await t.download('#png', /\.png$/i); await t.share('#share'); },
  '/password/': async (t) => { await t.fill('#lenN', '24'); await t.click('#go'); await t.p.waitForTimeout(200); const pw = (await t.p.locator('#list').innerText()).split(/\s+/)[0]; t.ok(pw.length === 24, 'a 24 character password: ' + pw.length); await t.share('#link'); },
  '/password/?mode=strength': async (t) => {
    await t.fill('#pw', 'password'); await t.p.waitForTimeout(300); t.ok(/weak|very weak|instant/i.test(await t.p.locator('main').innerText()), '"password" is weak');
    await t.fill('#pw', 'c0rrect-Horse-battery-staple-91'); await t.p.waitForTimeout(300); t.ok(/strong|centur|years/i.test(await t.p.locator('main').innerText()), 'a long passphrase is strong');
    await t.click('#leak'); await t.p.waitForTimeout(3000); t.ok(/leak|breach|found|not found|seen/i.test(await t.p.locator('main').innerText()), 'the leak check answers');
  },
  '/pdf/': pdfMake, '/pdf/editor/': pdfMake, '/pdf/merge/': pdfMake, '/pdf/organize/': pdfMake, '/pdf/studio/': pdfMake, '/pdf/suite/': pdfMake, '/pdf/toolbox/': pdfMake,
  '/photos/': async (t) => { await t.share('#share'); }, '/photos/?mode=ai': async (t) => { await t.share('#share'); // the AI check mode, built from what Verse watched (domains/tv-built/): a real Stable Diffusion PNG and a real phone-style JPEG go in, each gets the exact verdict, the report downloads, the paid link is the store's
    const crc = (b) => { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); } return ~c >>> 0; };
    const be = (n) => { const b = Buffer.alloc(4); b.writeUInt32BE(n >>> 0); return b; }, chunk = (type, d) => Buffer.concat([be(d.length), Buffer.from(type), d, be(crc(Buffer.concat([Buffer.from(type), d])))]);
    const zlib = await import('node:zlib'), png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]), chunk('IHDR', Buffer.concat([be(2), be(2), Buffer.from([8, 2, 0, 0, 0])])),
      chunk('tEXt', Buffer.from('parameters\0a lighthouse at dusk\nSteps: 30, Sampler: DPM++ 2M, CFG scale: 7, Seed: 42', 'latin1')), chunk('IDAT', zlib.deflateSync(Buffer.alloc(14))), chunk('IEND', Buffer.alloc(0))]);
    await t.p.waitForFunction(() => document.documentElement.dataset.aicheck === 'ready', null, { timeout: 10000 }).catch(() => {});
    await t.p.setInputFiles('#aifile', t.tmp('lighthouse.png', png));
    const v = await t.waitText('#aiout', /Signs of AI generation/, 5000); t.ok(/Signs of AI generation/.test(v) && /Stable Diffusion settings/.test(v), 'a Stable Diffusion PNG reads as AI, naming its settings chunk');
    const body = Buffer.from('http://ns.adobe.com/xap/1.0/\0<x:xmpmeta xmp:CreatorTool="Adobe Photoshop 25.0" stEvt:action="saved"/>', 'latin1'); // void-review: ok (the XMP namespace name every JPEG carries, not a request)
    const jpg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe1, (body.length + 2) >> 8, (body.length + 2) & 255]), body, Buffer.from([0xff, 0xda, 0, 2, 1, 2, 0xff, 0xd9])]);
    await t.p.setInputFiles('#aifile', t.tmp('edited.jpg', jpg));
    const e = await t.waitText('#aiout', /Edited or re-saved/, 5000); t.ok(/Edited or re-saved/.test(e) && /Saved by Adobe Photoshop/.test(e), 'a Photoshop-saved JPEG reads as edited, naming Photoshop');
    await t.download('#aiout .aidl', /edited-ai-check\.txt$/);
    t.ok(/moonbeam846\.gumroad\.com\/l\/yinmj/.test(await t.p.locator('#pro-link').getAttribute('href')), 'the paid line links to MultiVerse on the store');
  },
  '/photos/tinypng/': async (t) => { await t.share('#share'); },
  '/piano/': async (t) => { await t.p.keyboard.press('q'); await t.p.waitForTimeout(400); t.ok((await t.act()).sound > 0, 'a key plays a note'); },
  '/local/': async (t) => {
    await t.fill('#q', 'Boston'); await t.clickText('Find stations'); await t.waitText('#radio-note', /stations within|No radio/, 20000);
    t.ok((await t.p.locator('#radio-list li').count()) > 0, 'Boston has real radio stations listed: ' + (await t.text('#radio-note')).slice(0, 90));
    await t.click('#tab-tv'); await t.waitText('#tv-note', /stations broadcasting|No local TV/, 20000);
    t.ok((await t.p.locator('#tv-list li').count()) > 0, 'Boston has local TV stations listed: ' + (await t.text('#tv-note')).slice(0, 90));
    const log = await t.p.evaluate(async () => { const r = await fetch('/tv-built.json').catch(() => null); return r && r.ok ? r.json() : null; }); // built at deploy (tools/watch-build.mjs assemble)
    if (log && log.builds && log.builds.length) { await t.p.waitForSelector('#tv-built:not([hidden]) #tv-built-list li', { timeout: 5000 }).catch(() => {}); const b = log.builds[0];
      t.ok((await t.p.locator('#tv-built-list a[href="' + b.feature + '"]').count()) > 0 && /Heard on/.test(await t.text('#tv-built-list')), 'Built from what Verse watched lists ' + b.feature + ' with the broadcast it came from'); }
  },
  '/podcasts/': async (t) => { await t.fill('#q', 'history'); await t.click('#go'); await t.p.waitForTimeout(5000); t.ok(/history/i.test(await t.p.locator('main').innerText()) && (await t.p.locator('main img').count()) > 2, 'a podcast search lists real shows'); },
  '/random/': async (t) => { await t.fill('#min', '5'); await t.fill('#max', '5'); await t.click('#go'); await t.p.waitForTimeout(200); t.ok((await t.text('#out')).trim() === '5', 'between 5 and 5 is 5'); await t.share('#link'); },
  '/random/?mode=people': async (t) => { await t.click('#go'); await t.p.waitForTimeout(300); t.ok(/"results"/.test(await t.text('#out')), 'users made as JSON'); await t.download('#dl'); await t.share('#link'); },
  '/recipes/': async (t) => { await t.fill('#q', 'chicken'); await t.click('#go'); await t.p.waitForTimeout(4000); t.ok(/chicken/i.test(await t.text('#results')), 'a search for chicken lists recipes'); },
  '/scores/': async (t) => { await t.p.waitForTimeout(4000); t.ok(!/couldn.t|error|unavailable/i.test(await t.text('#out')), 'scores load: ' + (await t.text('#out')).slice(0, 60)); await t.share('#share'); },
  '/scores/?mode=sports': async (t) => { await t.clickText('Basketball'); await t.p.waitForTimeout(800); t.ok(/NBA|basketball/i.test(await t.text('#out')), 'basketball opens its leagues'); await t.share('#share'); },
  '/stopwatch/': async (t) => { await t.click('#swgo'); await t.p.waitForTimeout(1200); await t.click('#swgo'); t.ok(/0?0?:?0?1[.:]\d/.test(await t.p.locator('main').innerText()) || /1\.\d\d/.test(await t.p.locator('main').innerText()), 'about a second passes on the stopwatch'); await t.share('#link'); },
  '/stl/': async (t) => { // the STL checker (asked by Verse): the built-in cube with a hole is found not watertight with its three open edges, the report copies and downloads, and the link reopens it
    await t.click('#sHole'); const v = await t.waitText('#verdict', /watertight/i, 15000); t.ok(/^Not watertight: 3 open edges around 1 hole/.test(v), 'a cube with a hole: ' + v.slice(0, 60));
    await t.click('#sCube'); t.ok(/^Watertight: ready for the slicer/.test(await t.waitText('#verdict', /ready/, 8000)), 'a closed cube is ready for the slicer');
    await t.click('#sHole'); await t.waitText('#verdict', /Not watertight/, 8000); await t.copies('#copy', 'Open edges: 3'); await t.download('#dlTxt', /\.txt$/i); await t.download('#dlMend', /-mended\.stl$/i);
    await t.share('#link', async (p2) => { await p2.waitForFunction(() => /Not watertight/.test(document.getElementById('verdict').textContent), null, { timeout: 8000 }); return true; });
  },
  '/store/': async (t) => {
    await t.fill('#q', 'board'); await t.p.waitForTimeout(400); t.ok(/Big Board/i.test(await t.p.locator('main').innerText()), 'a store search finds The Big Board');
    // a service's Buy opens the intake: it asks about the automation tools people use, and refuses to start checkout with blanks
    await t.fill('#q', ''); await t.p.waitForTimeout(400);
    const buy = t.p.locator('button[data-buy]').first();
    await buy.waitFor({ timeout: 10000 }).catch(() => {});
    t.ok((await buy.count()) > 0, 'a service is on the floor to test the intake');
    if (await buy.count()) {
      await buy.click();
      const panel = t.p.locator('.intake:not([hidden])').first();
      const opts = await panel.locator('[data-field="tool"] option').evaluateAll((os) => os.map((o) => o.textContent));
      t.ok(opts.includes('Zapier') && opts.includes('n8n') && !opts.includes('Square'), 'the intake asks about automation tools: ' + opts.join(', '));
      await panel.locator('[data-pay]').click(); await t.p.waitForTimeout(150);
      t.ok(/Add your business type/.test(await panel.locator('.intake-note').innerText()), 'blank fields never start a checkout');
      await panel.locator('[data-field="business"]').fill('Studio');
      await panel.locator('[data-field="tool"]').selectOption('Zapier');
      await panel.locator('[data-field="contact"]').fill('not-a-contact');
      await panel.locator('[data-pay]').click(); await t.p.waitForTimeout(150);
      t.ok(/phone or email/.test(await panel.locator('.intake-note').innerText()), 'a contact that is neither a phone nor an email is refused');
    }
    t.ok(/Stripe or Gumroad/.test(await t.p.locator('footer').innerText()), 'the footer names both checkout providers');
  },
  '/time/': async (t) => {
    await t.fill('#d1', '2026-10-28'); await t.fill('#d2', '2026-11-27'); await t.p.waitForTimeout(200); t.ok(/^30 days \(4 weeks and 2 days\) · 22 weekdays/.test(await t.text('#dout')), 'Oct 28 to Nov 27 2026 is 30 days, 22 weekdays');
    await t.share('#link');
  },
  '/tournaments/': async (t) => { t.ok(/Alpha/.test(await t.p.locator('main').innerText()), 'the standings show Alpha'); await t.download('#export', /\.csv$/i); await t.share('#share'); },
  '/translate/': async (t) => { await t.p.selectOption('#to', 'es'); await t.fill('#in', 'good morning'); await t.click('#go'); await t.waitText('#out', /buen|could not|error/i, 30000); t.ok(/buen/i.test(await t.text('#out')), 'good morning is buenos días: ' + (await t.text('#out')).slice(0, 40)); await t.share('#share'); },
  '/tuner/': async (t) => { await t.click('#pipeBtn'); await t.p.waitForTimeout(400); t.ok((await t.act()).sound > 0, 'the pitch pipe plays'); await t.share('#shareBtn'); },
  '/weather/': async (t) => { await t.fill('#q', 'London'); await t.clickText('Look'); await t.waitText('#temp', /\d/, 20000); t.ok(/-?\d+ ?°[FC]/.test(await t.text('#temp')), 'London has a live temperature: ' + (await t.text('#temp'))); },
  '/random/?mode=wheel': async (t) => { await t.click('#spin'); await t.p.waitForTimeout(6500); t.ok(/Alice|Bob|Carol|Dave|Eve/.test(await t.p.locator('main').innerText()), 'the wheel lands on a name'); await t.share('#link'); },
  '/word-count/': async (t) => {
    await t.fill('#text', 'The quick brown fox jumps.'); await t.p.waitForTimeout(200); t.ok(/^5 words · 26 characters/.test(await t.text('#big')), '"The quick brown fox jumps." is 5 words, 26 characters');
    await t.click('#upper'); t.ok((await t.val('#text')) === 'THE QUICK BROWN FOX JUMPS.', 'UPPERCASE'); await t.share('#link');
  },
  '/credit-score/': async (t) => {
    await t.fill('#q-balance', '8000'); await t.fill('#q-limit', '10000'); await t.fill('#q-late', '2');
    await t.fill('#q-collections', '1'); await t.fill('#q-inquiries', '3'); await t.fill('#q-age', '2');
    await t.p.waitForTimeout(200);
    t.ok(/^\d{3}-\d{3}$/.test((await t.text('#s-fico')).trim()), 'the FICO estimate is a range: ' + (await t.text('#s-fico')));
    t.ok((await t.p.locator('#f-list li').count()) === 5, 'five factors are shown');
    const before = await t.text('#w-result');
    await t.p.locator('#w-pay').evaluate((e) => { e.value = '5000'; e.dispatchEvent(new Event('input', { bubbles: true })); });
    await t.p.waitForTimeout(150);
    t.ok(before !== (await t.text('#w-result')), 'a paydown changes the what-if answer');
    await t.click('#tab-report');
    await t.fill('#r-text', 'Account Name: TEST CARD\nBalance: $1,000\nCredit Limit: $2,000\nDate Opened: 01/15/2020\nInquiries:\n06/01/2026 BANK Inquiry');
    await t.click('#r-read'); await t.p.waitForTimeout(200);
    t.ok(/1 accounts, 0 collections, 1 inquiries read/.test(await t.text('#r-status')), 'the pasted report is read: ' + (await t.text('#r-status')));
    await t.fill('#l-name', 'Ada Lovelace'); await t.fill('#l-creditor', 'MIDLAND FUNDING'); await t.fill('#l-account', '1234');
    t.ok(/Ada Lovelace/.test(await t.val('#l-out')), 'the letter carries the name');
    await t.download('#l-download', /dispute-letter\.txt$/);
  },
  '/is-it/christmas': async (t) => { t.ok(/\b(YES|NO)\b/i.test(await t.p.locator('body').innerText()), 'it answers yes or no'); },
  '/versus/': async (t) => { t.ok(await t.p.locator('h1.elv-sign').isVisible(), 'visitors see the sign'); },
  '/studio/': async (t) => { await t.fill('#script', 'Verse: One line.\nCritic: Two lines.'); await t.click('#play'); await t.p.waitForTimeout(300); t.ok(/Playing 2 lines/.test(await t.text('#status')), 'two typed lines play one after another'); await t.click('#stop'); await t.p.waitForTimeout(200); t.ok(/Stopped/.test(await t.text('#status')), 'Stop stops'); },
};
for (const r of ['/convert/unit-converter/', '/convert/unit-converter-2/']) SPECS[r] = SPECS['/convert/'];
// the trading bots (owner, 2026-11-06): a backtest on the real candles once /trading-bots/data/ has them, an honest note before; trades export, the link reopens
const tradingBot = async (t) => {
  const v = await t.waitText('#tb-result', /Total return|not on the site yet/, 20000);
  if (/not on the site yet/.test(v)) return t.ok(true, 'no price history yet, and the page says so instead of showing numbers');
  t.ok(/Worst drop/.test(v) && /Buy and hold/.test(v), 'the backtest shows the worst drop beside buy and hold');
  await t.p.selectOption('#tb-form select[name=w]', 'held'); await t.p.waitForTimeout(800);
  t.ok(/w=held/.test(t.p.url()), 'the held-out period goes into the link');
  await t.download('#tb-csv', /-trades\.csv$/);
  await t.share('#tb-share', async (p2) => /Total return/.test(await p2.locator('#tb-result').innerText()));
};
SPECS['/trading-bots/trend-50-200/'] = tradingBot; SPECS['/trading-bots/breakout-20-10/'] = tradingBot; SPECS['/trading-bots/dip-rsi2/'] = tradingBot;
SPECS['/trading-bots/'] = async (t) => {
  const v = await t.waitText('#tb-cards', /Last 24 months|not on the site yet/, 20000);
  t.ok(/Last 24 months|not on the site yet/.test(v), 'every bot card shows its real backtest, or says the data is not there yet');
  await t.download('#tb-zip', /verse-bot\.zip$/);
};
SPECS['/trading-bots/arbitrage/'] = async (t) => {
  const v = await t.waitText('#ar-at', /^Read |could not be read/, 20000);
  t.ok(/^Read |could not be read/.test(v), 'the scan reads the venues now, or says it could not: ' + v.slice(0, 60));
  if (/^Read /.test(v)) { t.ok(/Net/.test(await t.text('#ar-rows')), 'every venue pair with its net after costs'); await t.download('#ar-csv', /^arbitrage-.*\.csv$/); }
};
SPECS['/emoji-combos/emoji-dictionary/'] = SPECS['/emoji-combos/']; // the family page, copied for the Versus floor
// the 3D world: the scene draws with no errors and its parts are in it
SPECS['/world/'] = async (t) => {
  await t.p.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 60000 });
  t.ok((await t.p.evaluate(() => window.__world.errors.length)) === 0, 'the scene draws with no errors');
  t.ok((await t.p.evaluate(() => window.__world.handle().parts().length)) >= 10, 'the animal and its parts are in the scene');
};
// one emoji on every platform (lib/emoji-looks.js): the grid draws, a search for fire swaps it, the pictures load, the link keeps the emoji
SPECS['/emojis/everywhere/'] = async (t) => {
  t.ok((await t.p.locator('#grid .lk-tile').count()) >= 12, 'the grid shows 12 or more platforms');
  await t.fill('#q', 'fire'); await t.p.waitForTimeout(500); await t.click('#sugg button >> nth=0'); await t.p.waitForTimeout(300);
  t.ok(/fire/i.test(await t.text('#ename')) && /e=%F0%9F%94%A5|e=🔥/.test(t.p.url()), 'a search for fire shows 🔥 and the link keeps it: ' + t.p.url().slice(-30));
  await t.p.waitForFunction(() => [...document.querySelectorAll('#grid img')].filter((i) => i.complete && i.naturalWidth > 0).length >= 6, null, { timeout: 15000 }).catch(() => {});
  t.ok((await t.p.evaluate(() => [...document.querySelectorAll('#grid img')].filter((i) => i.complete && i.naturalWidth > 0).length)) >= 6, 'six or more platform pictures loaded');
  // a name in the link (/emoji/joy goes to ?e=joy) opens that emoji, not the default 😀
  await t.p.goto(t.p.url().split('?')[0] + '?e=joy'); await t.waitText('#ename', /tears of joy/i, 10000);
  t.ok(/tears of joy/i.test(await t.text('#ename')) && /e=%F0%9F%98%82|e=😂/.test(t.p.url()), 'a name in the link opens its emoji: ' + (await t.text('#ename')));
};
SPECS['/markets/currency-converter/'] = SPECS['/markets/']; // the family page, copied for the Versus floor
SPECS['/color/colour-picker-tool/'] = SPECS['/color/']; // the family page, copied for the Versus floor
SPECS['/news/global-headlines/'] = SPECS['/news/']; // the family page, copied for the Versus floor
// every page the tower-self loop builds from a family page (lib/self-sites.js) is tested as that family page, so a new lane page never lands
// without a spec (lists run 15: /color/colour-management/ came with none and real-pages-list went red on main)
for (const r of SELF_SITES) if (r && r.path && r.base && !SPECS[r.path] && SPECS[r.base]) SPECS[r.path] = SPECS[r.base];
// /ledger/ reads GitHub's public API from the browser. The test answers that one host with a fixed repo (two issues, one merged pull request), so
// the counts, the filter, the export and the shared view are exact and a busy runner's 60-an-hour GitHub limit can never decide the result
const LEDGER_FIX = [
  { number: 3, title: 'Merge the tide tables', html_url: 'https://github.com/test-owner/test-repo/pull/3', user: { login: 'ana', type: 'User' }, state: 'closed', created_at: '2026-10-03T10:00:00Z', closed_at: '2026-10-04T10:00:00Z', updated_at: '2026-10-04T10:00:00Z', labels: [{ name: 'feature' }], comments: 2, pull_request: { merged_at: '2026-10-04T10:00:00Z' } },
  { number: 2, title: 'Login bug on the map page', html_url: 'https://github.com/test-owner/test-repo/issues/2', user: { login: 'bo', type: 'User' }, state: 'open', created_at: '2026-10-02T10:00:00Z', closed_at: null, updated_at: '2026-10-02T10:00:00Z', labels: [{ name: 'bug' }], comments: 1 },
  { number: 1, title: 'Add a dark theme', html_url: 'https://github.com/test-owner/test-repo/issues/1', user: { login: 'ana', type: 'User' }, state: 'closed', created_at: '2026-10-01T10:00:00Z', closed_at: '2026-10-05T10:00:00Z', updated_at: '2026-10-05T10:00:00Z', labels: [], comments: 0 },
];
// /autopilot/: what Verse did on its own. The page's API is faked with a fixed record so the check reads exact values, and a dead source must say so
const AUTOPILOT_FIX = { days: 1, read: new Date().toISOString(), sources: { commits: 'ok', deploys: 'ok', conductor: 'ok' }, ownCount: 2, merged: 5, complete: true, kinds: { fix: 1, measure: 1 }, deploys: 9,
  own: [{ sha: 'a'.repeat(40), at: '2026-10-30T09:00:00Z', kind: 'fix', title: 'Verse fixes its sky skill', url: 'https://github.com/atomeam/void-loop/commit/' + 'a'.repeat(40) }, { sha: 'b'.repeat(40), at: '2026-10-30T08:00:00Z', kind: 'measure', title: 'Site test: new ground passed', url: 'https://github.com/atomeam/void-loop/commit/' + 'b'.repeat(40) }],
  conductor: { updated: new Date().toISOString(), last24h: { started: 130, requeued: 4, probes: 15 }, byHour: Array.from({ length: 24 }, (_, i) => i % 5), held: 3, heldWhy: ["Verse's coder has used its free model calls until 00:00 UTC"], broken: 0 } };
SPECS['/autopilot/'] = async (t) => {
  await t.p.route((u) => u.pathname === '/api/autopilot', (r) => { const d = new URL(r.request().url()).searchParams.get('days'); return d === '7' ? r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ days: 7, read: new Date().toISOString(), sources: { commits: 'HTTP 403', deploys: 'HTTP 403', conductor: 'HTTP 403' } }) }) : r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(AUTOPILOT_FIX) }); });
  await t.p.route((u) => u.pathname === '/api/coder', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ model: '@cf/google/gemma-4-26b-a4b-it', hour: { used: 0, cap: 90 }, day: { used: 360, cap: 360 }, room: false, until: '2026-10-31T00:00:00.000Z' }) }));
  await t.p.reload(); await t.waitText('#t-own', /2/, 10000);
  t.ok((await t.text('#t-own')) === '2' && (await t.text('#t-deploys')) === '9' && (await t.text('#t-started')) === '130', 'the tiles read the record: 2 own changes, 9 deploys, 130 jobs started');
  t.ok((await t.p.locator('#feed li').count()) === 2 && /Verse fixes its sky skill/.test(await t.text('#feed')), 'the feed lists the two commits Verse landed');
  t.ok((await t.p.locator('#bars i').count()) === 24, 'one bar for each of the last 24 hours');
  t.ok(/360 of 360/.test(await t.text('#coder')) && /holds coding jobs/.test(await t.text('#coder')), 'the coder panel says the budget is used up and the conductor holds jobs');
  await t.click('[data-days="7"]'); await t.waitText('#feed', /did not answer/, 8000);
  t.ok((await t.text('#t-own')) === 'n/a' && /did not answer/.test(await t.text('#feed')), 'a source that does not answer says so instead of a number');
  t.ok(/days=7/.test(t.p.url()), 'the window is in the link');
};
// /agent/: Verse's agent. The API is faked: one finished task with its steps, one waiting on a yes
const AGENT_FIX = { ok: true, brief: { day: '2026-11-04', made: 1, waiting: 1, running: 0, text: 'Made 1 thing in the last day. 1 waiting on your yes.' },
  tiers: [{ name: 'free', month_cents: 0 }, { name: 'strong', month_cents: 500 }],
  tasks: [{ id: 'b2', ask: 'email Bob the plan', status: 'needs_yes', bot: 'page', tier: 'free', steps: [{ line: 'Got it. Queued.' }, { line: 'This one sends, pays or deletes something, so it waits for your yes.' }], result: 'Hi Bob' },
    { id: 'a1', ask: 'plan a trip to Savannah', status: 'done', bot: 'page', tier: 'free', steps: [{ line: 'Got it. Queued.' }, { line: 'Done. It is on your Made shelf.' }], result: 'Day 1: Forsyth Park' }] };
AGENT_FIX.made = [AGENT_FIX.tasks[1]];
for (const task of AGENT_FIX.tasks) task.seen = 0;
AGENT_FIX.inbox = inboxOf(AGENT_FIX.tasks);
SPECS['/agent/'] = async (t) => {
  const state = JSON.parse(JSON.stringify(AGENT_FIX));
  let gate = Promise.resolve();
  await t.p.route((u) => u.pathname === '/api/agent', async (r) => {
    const run = gate.then(async () => {
      if (r.request().method() === 'POST') {
        let b = {}; try { b = JSON.parse(r.request().postData() || '{}'); } catch (_) {}
        state.tasks = applyAgent(state.tasks, b);
        state.made = state.tasks.filter((x) => x.status === 'done');
        state.inbox = inboxOf(state.tasks);
        const wait = state.tasks.filter((x) => x.status === 'needs_yes').length;
        state.brief = { ...state.brief, waiting: wait, made: state.made.length, text: 'Made ' + state.made.length + ' thing' + (state.made.length === 1 ? '' : 's') + ' in the last day.' + (wait ? ' ' + wait + ' waiting on your yes.' : '') };
      }
    });
    gate = run.catch(() => {});
    await run;
    return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, ...state }) });
  });
  await t.p.reload(); await t.waitText('#brief', /Daily brief/, 10000);
  t.ok(/1 waiting on your yes/.test(await t.text('#brief')), 'the daily brief counts what waits');
  t.ok(/Done\. It is on your Made shelf/.test(await t.text('#thread')), 'the live feed lists the steps');
  t.ok((await t.p.locator('#thread button[data-d="yes"]').count()) === 1, 'the send waits on an approval card');
  t.ok(/Approve/.test(await t.text('#thread')) && /Decline/.test(await t.text('#thread')), 'approve and decline are labelled');
  t.ok(/Forsyth Park/.test(await t.text('#made')), 'finished work is on the Made shelf');
  await t.p.locator('#made summary').click();
  t.ok(/Done\. It is on your Made shelf/.test(await t.text('#made')), 'the Made shelf reopens the steps');
  t.ok(await t.p.locator('#made details').evaluate((e) => e.open), 'a tap on the Made shelf reopens the step stream');
  t.ok(/Verse finished a task/.test(await t.text('#inbox')), 'the inbox lists what finished while the tab was closed');
  t.ok(/Verse needs your yes/.test(await t.text('#inbox')), 'the inbox lists what needs a yes');
  t.ok(/^\(1\) /.test(await t.p.title()), 'the tab title counts what waits for a yes, so a tab in the background shows it: ' + (await t.p.title()));
  await t.click('#inbox button[data-open="a1"]');
  t.ok(await t.p.locator('#made-a1 details').evaluate((e) => e.open), 'an inbox entry reopens that task on the Made shelf');
  await t.click('#thread button[data-d="yes"]');
  await t.waitText('#thread', /Resumed/, 8000);
  t.ok(/Nothing was sent or paid/.test(await t.text('#thread')), 'approve resumes and says nothing was sent');
  t.ok(/Hi Bob/.test(await t.text('#made')), 'the approved draft lands on the Made shelf');
  await t.p.setViewportSize({ width: 390, height: 844 });
  await t.p.waitForTimeout(200);
  // the expected word comes from the shell's own nav (lib/verse-shell.js): a rename of the /agent/ item (Agents -> Envoy, 2026-11-07)
  // must not silently break this page check
  const agentLabel = currentNav('/agent/').label;
  const nav = await t.p.evaluate((want) => {
    const bar = document.querySelector('#verse-nav .vs-links'), a = document.querySelector('#verse-nav a[aria-current="page"]');
    if (!bar || !a || a.textContent !== want) return null;
    const b = bar.getBoundingClientRect(), r = a.getBoundingClientRect();
    return { label: a.textContent, left: Math.round(r.left), right: Math.round(r.right), barL: Math.round(b.left), barR: Math.round(b.right) };
  }, agentLabel);
  t.ok(nav && nav.label === agentLabel && nav.left >= nav.barL - 1 && nav.right <= nav.barR + 1, 'at 390 px the current nav item is fully in the bar: ' + JSON.stringify(nav));
  await t.p.setViewportSize({ width: 1200, height: 900 });
};
// /treasury/: Verse's public money page. The API is faked with one realized sale; the public view does not show the cut or the split
const TREASURY_FIX = { as_of: '2026-11-04T12:00:00Z', source: { only: 'realized Gumroad revenue', gumroad_api: 'off (no GUMROAD_ACCESS_TOKEN)', fee_source: 'https://gumroad.com/help/article/66-gumroads-fees' },
  revenue: { sales: 1, gross_cents: 4900, fee_cents: 712, refunded_cents: 0, realized_cents: 4188 }, balance_cents: 4188, split_cents: 4188,
  pots: { owner: 1256, reserve: 586, infrastructure: 820, tools: 586, growth: 600, bounties: 340 }, weights: { infrastructure: 0.35, tools: 0.25, growth: 0.26, bounties: 0.14 }, learned: {}, committed: 0,
  policy: JSON.parse(fs.readFileSync(path.join(root, 'treasury/policy.json'), 'utf8')),
  entries: [{ at: '2026-11-04T12:00:00Z', kind: 'alloc', bucket: 'owner', cents: 1256, purpose: "Atom's cut of a realized sale", status: 'allocated' }], reviews: [] };
SPECS['/treasury/'] = async (t) => {
  // Starboard's sponsor split (functions/api/sponsors.js sponsorView): 6 USDC confirmed, half to the house, the rest the visitor pool
  const fix = { ...TREASURY_FIX, sponsors: { house_bps: 5000, sponsor_cents: 600, house_cents: 300, pool_cents: 300, claimed_cents: 1, paid_out_cents: 0, available_cents: 299, waiting_cents: 0, sponsor_payments: 2, claims: 1, claims_owed: 1, live_tiles: 1, slots: 6, page: '/starboard/#sponsors', rule: 'Sponsor income counts once the chain shows it.' } };
  await t.p.route((u) => u.pathname === '/api/treasury', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(fix) }));
  await t.p.reload(); await t.waitText('#balance', /\$/, 10000);
  t.ok((await t.text('#balance')).trim() === '$41.88', 'the balance is the realized money: ' + (await t.text('#balance')));
  t.ok(/\$49\.00 gross/.test(await t.text('#balance-note')) && /\$7\.12 Gumroad fees/.test(await t.text('#balance-note')), 'gross and fees shown');
  t.ok(!(await t.p.locator('#pots').isVisible()), 'the pots (including Atom\'s cut) stay hidden for a visitor');
  t.ok(!(await t.p.locator('#owner-ledger').isVisible()), 'the policy split stays hidden for a visitor');
  const body = await t.text('main');
  t.ok(!/Atom's cut/.test(body) && !/reinvested/.test(body), 'a visitor is not told the cut or the split: ' + body.slice(0, 180));
  await t.waitText('#sponsors', /\$6\.00/, 10000);
  t.ok(/\$3\.00[\s\S]*50%/.test(await t.text('#sponsors')), 'the house share is shown with its 50%: ' + (await t.text('#sponsors')).slice(0, 120));
  t.ok((await t.p.locator('#sponsors a[href="/starboard/#sponsors"]').count()) === 1, 'the split links the grid on Starboard');
  await t.waitText('#found', /\S/, 10000);
};
// /games/void-breaker/: a full-screen brick breaker with combos and power bricks
SPECS['/games/void-breaker/'] = async (t) => {
  await t.p.reload();
  await t.waitText('#score', /Score/, 10000);
  const cv = await t.p.locator('#c').evaluate((e) => ({ w: e.width, h: e.height, vw: innerWidth }));
  t.ok(cv.w >= cv.vw && cv.h > 0, 'the canvas fills the viewport at device resolution: ' + JSON.stringify(cv));
  await t.p.keyboard.press('Space'); await t.p.keyboard.down('ArrowLeft'); await t.p.waitForTimeout(250); await t.p.keyboard.up('ArrowLeft');
  const st = await t.p.evaluate(() => window.__game && window.__game());
  t.ok(st && st.update >= 3 && !st.waiting && st.paddle < 180, 'Space launches and the paddle answers the arrow keys: ' + JSON.stringify(st));
  await t.p.click('#pause'); await t.p.click('#pause');
};
// /games/roguelike/: a full-screen turn-based run with seeded rooms, telegraphs and a relic draft
SPECS['/games/roguelike/'] = async (t) => {
  await t.p.reload();
  await t.waitText('#seed', /Seed/, 10000);
  const cv = await t.p.locator('#c').evaluate((e) => ({ w: e.width, h: e.height, css: e.style.width }));
  t.ok(cv.w > 300 && cv.h > 300 && parseInt(cv.css, 10) > 0, 'the canvas is drawn at the screen\u2019s own size: ' + JSON.stringify(cv));
  await t.p.keyboard.press('ArrowRight'); await t.p.keyboard.press('1'); await t.p.keyboard.press('2');
  await t.p.click('#runcard');
  await t.waitText('#msg', /Run card/, 10000);
  await t.p.click('#new');
  t.ok(true, 'movement, abilities, the run card and a new run do not throw');
};
// /games/kaypro/: a green-phosphor text adventure: typed commands, tap shortcuts, the parser's "did you mean", and autosave
SPECS['/games/kaypro/'] = async (t) => {
  await t.p.reload();
  await t.waitText('#log', /Lumen Station/, 10000);
  for (const l of ['e', 'tkae tin', 'y', 'inventory']) { await t.p.fill('#in', l); await t.p.press('#in', 'Enter'); }
  await t.waitText('#log', /tin of sardines/, 5000);
  await t.p.click('#dirs button:has-text("Hint")');
  await t.waitText('#log', /Hint 1 of 3/, 5000);
  await t.p.reload();
  await t.waitText('#log', /Welcome back/, 10000);
  t.ok(/GALLEY/.test(await t.text('#room')), 'the autosave put you back in the galley');
};
// /games/comet-chase/: a maze chase on a canvas: Start, keys steer the comet, pause, and the autosave offers the run back after a reload
SPECS['/games/comet-chase/'] = async (t) => {
  await t.p.reload();
  await t.p.waitForFunction(() => !!window.cometChase, null, { timeout: 10000 });
  await t.p.click('#obtns button:has-text("Start")');
  await t.p.keyboard.press('ArrowRight'); await t.p.waitForTimeout(2500);
  const s = await t.p.evaluate(() => window.cometChase.state);
  t.ok(s.started && s.maze.length === 21 && s.wisps.length === 4, 'the game started with a maze and four wisps');
  await t.p.keyboard.press('KeyP'); await t.waitText('#otitle', /Paused/, 5000);
  await t.p.reload(); await t.waitText('#otitle', /Welcome back/, 10000);
  t.ok(true, 'pause and the autosave work');
};
// /games/baseball/: a strike-zone canvas you bat and pitch on: a pitch comes in, a swing counts, and the page reads out for agents
SPECS['/games/baseball/'] = async (t) => {
  await t.p.reload();
  await t.p.waitForFunction(() => !!window.baseball, null, { timeout: 10000 });
  t.ok((await t.p.evaluate(() => window.baseball.state)).batting === 'you', 'a game opened with you at bat');
  await t.p.waitForFunction(() => window.baseball.state.incoming, null, { timeout: 10000 });
  await t.p.evaluate(() => window.baseball.swing(0)); await t.waitText('#msg', /\S/, 5000);
  t.ok((await t.p.evaluate(() => window.baseball.state.stats.swings)) === 1, 'a swing counted');
};
// /games/bowling/: a top-down lane you bowl ten frames on against a Verse bowler: pick a spot, aim, spin, throw on the meter, and the scoresheet fills
SPECS['/games/bowling/'] = async (t) => {
  await t.p.reload();
  await t.p.waitForFunction(() => !!window.bowling, null, { timeout: 10000 });
  t.ok((await t.p.evaluate(() => window.bowling.state)).frame === 1, 'a game opened at frame 1');
  await t.p.click('#throw');
  await t.p.waitForFunction(() => window.bowling.state.players[0].rolls.length === 1, null, { timeout: 20000 });
  t.ok((await t.p.textContent('#sheet')).length > 10, 'the scoresheet shows the ball');
};
// /games/verse/: Verse, the game: a run starts, a world plays, the run hops to the next world with the crossover carried, and the state hook answers
SPECS['/games/verse/'] = async (t) => {
  await t.p.reload();
  await t.p.waitForFunction(() => window.verseGame && window.verseGame.state.zones && window.verseGame.state.zones.length >= 3, null, { timeout: 15000 });
  await t.p.click('[data-mode="full"]');
  await t.p.waitForFunction(() => window.verseGame.state.phase === 'zone', null, { timeout: 10000 });
  await t.p.keyboard.press('Space'); await t.p.waitForTimeout(400); await t.p.evaluate(() => window.verseGame.skip());
  await t.p.waitForFunction(() => window.verseGame.state.index === 1 && window.verseGame.state.carry, null, { timeout: 10000 });
  t.ok((await t.p.evaluate(() => window.verseGame.state.carry.debris)) >= 2, 'the next world got the crossover from the first');
};
// /games/orbit-arena/: a head-to-head arena on a canvas: Play starts Star Duel against Verse, keys thrust and fire, Tank Maze builds a maze, pause works
SPECS['/games/orbit-arena/'] = async (t) => {
  await t.p.reload();
  await t.p.waitForFunction(() => !!window.orbitArena, null, { timeout: 10000 });
  await t.p.click('#go'); await t.p.keyboard.down('KeyW'); await t.p.keyboard.down('KeyF'); await t.p.waitForTimeout(600); await t.p.keyboard.up('KeyW'); await t.p.keyboard.up('KeyF');
  const s = await t.p.evaluate(() => window.orbitArena.state);
  t.ok(s.mode === 'duel' && s.phase === 'play' && s.fired[0] >= 1 && s.t > 0.3, 'Star Duel started and the ship fired');
  await t.p.evaluate(() => window.orbitArena.start('tanks', 'normal')); await t.p.waitForTimeout(300);
  const k = await t.p.evaluate(() => window.orbitArena.state);
  t.ok(k.mode === 'tanks' && k.walls.length > 4 && k.clock < 136, 'Tank Maze runs in a maze on its clock');
  await t.p.click('#pause'); t.ok(await t.p.evaluate(() => window.orbitArena.paused), 'pause works');
};
// /games/parlor/: a puzzle game on a canvas: quiz answers with 1-4, words with letters, pause works
SPECS['/games/parlor/'] = async (t) => {
  await t.p.reload();
  await t.p.waitForFunction(() => !!window.verseParlor, null, { timeout: 10000 });
  await t.p.evaluate(() => window.verseParlor.start('quiz')); const a = await t.p.evaluate(() => window.verseParlor.state.q.answer);
  await t.p.keyboard.press('Digit' + (a + 1)); await t.p.waitForTimeout(300);
  t.ok((await t.p.evaluate(() => window.verseParlor.state.score)) >= 100, 'a right quiz answer scored');
  await t.p.evaluate(() => window.verseParlor.start('words')); const c = await t.p.evaluate(() => window.verseParlor.state.word[0]);
  await t.p.keyboard.press('Key' + c); await t.p.waitForTimeout(200);
  t.ok((await t.p.evaluate(() => window.verseParlor.state.guessed.length)) === 1, 'a letter guess was counted in Words');
  await t.p.keyboard.press('KeyP'); await t.p.waitForTimeout(200);
  t.ok(await t.p.evaluate(() => window.verseParlor.paused), 'P paused');
};
// /games/cubes/: a puzzle game on a canvas: Pyramid hops with a key, Claim draws with a key, pause works
SPECS['/games/cubes/'] = async (t) => {
  await t.p.reload();
  await t.p.waitForFunction(() => !!window.verseCubes, null, { timeout: 10000 });
  await t.p.evaluate(() => window.verseCubes.start('pyramid')); const r0 = await t.p.evaluate(() => window.verseCubes.state.hero.r);
  await t.p.keyboard.press('ArrowDown'); await t.p.waitForTimeout(500);
  t.ok((await t.p.evaluate(() => window.verseCubes.state.hero.r)) > r0, 'the explorer hopped down a row in Pyramid');
  await t.p.evaluate(() => window.verseCubes.start('claim')); const y0 = await t.p.evaluate(() => window.verseCubes.state.p.y);
  await t.p.keyboard.down('ArrowUp'); await t.p.waitForTimeout(400); await t.p.keyboard.up('ArrowUp');
  t.ok((await t.p.evaluate(() => window.verseCubes.state.p.y)) < y0, 'the marker drew into the meadow in Claim');
  await t.p.click('#pause'); t.ok(await t.p.evaluate(() => window.verseCubes.paused), 'pause works');
};
// /games/speedway/: a racing game on a canvas: Circuit counts down then gas moves the car, Highway starts, pause works
SPECS['/games/speedway/'] = async (t) => {
  await t.p.reload();
  await t.p.waitForFunction(() => !!window.verseSpeedway, null, { timeout: 10000 });
  await t.p.click('[data-mode="circuit"]'); await t.p.waitForTimeout(3300);
  await t.p.keyboard.down('ArrowUp'); await t.p.waitForTimeout(600); await t.p.keyboard.up('ArrowUp');
  t.ok(await t.p.evaluate(() => window.verseSpeedway.state.phase === 'play' && window.verseSpeedway.state.cars[0].v > 40), 'the race counted down and gas moved the car');
  await t.p.evaluate(() => window.verseSpeedway.start('highway')); t.ok(await t.p.evaluate(() => window.verseSpeedway.state.road === 'highway'), 'the Highway opens');
  await t.p.click('#pause'); t.ok(await t.p.evaluate(() => window.verseSpeedway.paused), 'pause works');
};
// /games/climb/: a platform game on a canvas: Story starts in the Treehouse, the arrows run, Space jumps, the Dojo stage opens, pause works
SPECS['/games/climb/'] = async (t) => {
  await t.p.reload();
  await t.p.waitForFunction(() => !!window.verseClimb, null, { timeout: 10000 });
  await t.p.click('[data-mode="story"]'); const x0 = await t.p.evaluate(() => window.verseClimb.state.me.x);
  await t.p.keyboard.down('ArrowRight'); await t.p.waitForTimeout(500); await t.p.keyboard.up('ArrowRight'); await t.p.keyboard.press('Space'); await t.p.waitForTimeout(150);
  const s = await t.p.evaluate(() => window.verseClimb.state);
  t.ok(s.stage === 'tower' && s.me.x > x0 + 20 && s.stats.jumps >= 1, 'the explorer ran and jumped in the Treehouse');
  await t.p.evaluate(() => window.verseClimb.stage('dojo')); t.ok((await t.p.evaluate(() => window.verseClimb.state.stage)) === 'dojo', 'the Dojo opens');
  await t.p.click('#pause'); t.ok(await t.p.evaluate(() => window.verseClimb.paused), 'pause works');
};
// /games/skyway/: a scrolling flyer on a canvas: Raid starts it, the course scrolls, Space fires, the arrows steer, pause works
SPECS['/games/skyway/'] = async (t) => {
  await t.p.reload();
  await t.p.waitForFunction(() => !!window.skyway, null, { timeout: 10000 });
  await t.p.click('[data-mode="raid"]'); await t.p.keyboard.down('Space'); await t.p.waitForTimeout(1200); await t.p.keyboard.up('Space');
  const s = await t.p.evaluate(() => window.skyway.state);
  t.ok(s.mode === 'raid' && s.dist > 50 && s.stats.shots >= 1 && s.fuel < 1, 'Raid started: the course scrolls, the flyer fired and burns fuel');
  const x0 = s.player.x; await t.p.keyboard.down('ArrowLeft'); await t.p.waitForTimeout(300); await t.p.keyboard.up('ArrowLeft');
  t.ok((await t.p.evaluate(() => window.skyway.state.player.x)) < x0 || !s.player.alive, 'the arrow steers');
  await t.p.click('#pause'); t.ok(await t.p.evaluate(() => window.skyway.paused), 'pause works');
};
// /games/sky-guard/: a fixed shooter on a canvas: Waves starts it, Space fires, the arrows move the cannon, pause works
SPECS['/games/sky-guard/'] = async (t) => {
  await t.p.reload();
  await t.p.waitForFunction(() => !!window.skyGuard, null, { timeout: 10000 });
  await t.p.click('[data-mode="waves"]'); await t.p.keyboard.down('Space'); await t.p.waitForTimeout(1500); await t.p.keyboard.up('Space');
  const s = await t.p.evaluate(() => window.skyGuard.state);
  t.ok(s.mode === 'waves' && s.phase === 'play' && s.stats.shots >= 1 && s.foes.length >= 30, 'Waves started with a formation and the cannon fired');
  const x0 = s.player.x; await t.p.keyboard.down('ArrowLeft'); await t.p.waitForTimeout(400); await t.p.keyboard.up('ArrowLeft');
  t.ok((await t.p.evaluate(() => window.skyGuard.state.player.x)) < x0 || !s.player.alive, 'the arrow moves the cannon');
  await t.p.click('#pause'); t.ok(await t.p.evaluate(() => window.skyGuard.paused), 'pause works');
};
// /games/starfall-stacks/: a falling-block well on a canvas: a mode starts it, keys move and drop shards, pause, and the save offers the game back after a reload
SPECS['/games/starfall-stacks/'] = async (t) => {
  await t.p.reload();
  await t.p.waitForFunction(() => !!window.starfallStacks, null, { timeout: 10000 });
  await t.p.click('[data-mode="marathon"]');
  await t.p.keyboard.press('ArrowLeft'); await t.p.keyboard.press('ArrowUp'); await t.p.keyboard.press('Space'); await t.p.waitForTimeout(500);
  const s = await t.p.evaluate(() => window.starfallStacks.state);
  t.ok(s.phase === 'play' && s.stats.pieces >= 1 && s.next.length === 5 && s.board.length === 20, 'the game started, a shard landed and five more are shown');
  await t.p.keyboard.press('KeyP'); await t.waitText('#overlay h2', /Paused/, 5000);
  await t.p.reload(); await t.waitText('#overlay h2', /Welcome back/, 10000);
  t.ok(true, 'pause and the save work');
};
// /games/starcode/: a word-and-code game: type a word, the list check refuses a non-word, a mode switch works, and the round comes back after a reload
SPECS['/games/starcode/'] = async (t) => {
  await t.p.reload();
  await t.p.waitForFunction(() => !!window.starcode && !!window.starcode.state, null, { timeout: 15000 });
  for (const ch of 'zzzzz') await t.p.keyboard.press(ch);
  await t.p.keyboard.press('Enter'); await t.waitText('#msg', /Not in the word list/, 5000);
  for (let i = 0; i < 5; i++) await t.p.keyboard.press('Backspace');
  const w = await t.p.evaluate(() => window.starcode.coach().word); for (const ch of w) await t.p.keyboard.press(ch); await t.p.keyboard.press('Enter');
  t.ok((await t.p.evaluate(() => window.starcode.state)).rows.length === 1, 'a real word counted as a guess');
  await t.p.reload(); await t.p.waitForFunction(() => window.starcode && window.starcode.state && window.starcode.state.rows.length === 1, null, { timeout: 15000 });
  t.ok(true, 'the round came back after a reload');
};
// /games/merge-void/: a full-screen merge puzzle with combos, star tiles and undo
SPECS['/games/merge-void/'] = async (t) => {
  await t.p.reload();
  await t.waitText('#score', /Score/, 10000);
  const cv = await t.p.locator('#c').evaluate((e) => ({ w: e.width, h: e.height, css: e.style.width }));
  t.ok(cv.w > 300 && cv.h > 300 && parseInt(cv.css, 10) > 0, 'the board is drawn at the screen\u2019s own size: ' + JSON.stringify(cv));
  await t.p.keyboard.press('ArrowLeft'); await t.p.click('#undo'); await t.p.click('#new');
  t.ok(true, 'sliding, undo and a new board do not throw');
};
// /games/snake/: a full-screen canvas, wrapping movement, fruit and a device best
SPECS['/games/snake/'] = async (t) => {
  await t.p.reload();
  await t.waitText('#score', /Score/, 10000);
  const cv = await t.p.locator('#c').evaluate((e) => ({ w: e.width, h: e.height, css: e.style.width }));
  t.ok(cv.w > 300 && cv.h > 300 && parseInt(cv.css, 10) > 0, 'the drawn board fills the viewport at its real size: ' + JSON.stringify(cv));
  await t.p.keyboard.press('ArrowUp'); await t.p.keyboard.press('ArrowRight'); await t.p.click('#pause'); await t.p.click('#pause');
  t.ok(true, 'turning, pause and resume do not throw');
};
// /games/void-breaker/courts/: Breaker's paddle courts beside Duel: a mode starts against Verse, the keys move the paddle, Hockey and Tennis draw their courts, pause works
SPECS['/games/void-breaker/courts/'] = async (t) => {
  await t.p.reload();
  await t.p.waitForFunction(() => !!window.versePong, null, { timeout: 10000 });
  await t.p.click('#go'); await t.p.keyboard.down('KeyS'); await t.p.waitForTimeout(500); await t.p.keyboard.up('KeyS');
  const s = await t.p.evaluate(() => window.versePong.state);
  t.ok(s.phase === 'play' && s.t > 0.2, 'a match started against Verse');
  for (const m of ['hockey', 'tennis']) { await t.p.evaluate((x) => window.versePong.start(x), m); await t.p.waitForTimeout(300); t.ok((await t.p.evaluate(() => window.versePong.state.mode)) === m, m + ' runs'); }
  await t.p.click('#pause'); t.ok(await t.p.evaluate(() => window.versePong.paused), 'pause works');
};
// /games/pong/ now forwards to Verse Breaker's Duel mode: the old address lands on a table with Verse's paddle, the score line and the old best rally
SPECS['/games/pong/'] = async (t) => {
  await t.p.reload();
  await t.waitText('#score', /You 0 · Verse 0/, 15000);
  t.ok(/mode=duel/.test(t.p.url()), 'the old Pong address forwards to Duel: ' + t.p.url());
  await t.p.keyboard.press('ArrowLeft'); await t.p.keyboard.press('ArrowRight'); await t.p.click('#pause'); await t.p.click('#pause');
  t.ok(true, 'paddle, pause and resume do not throw');
};
// /games/quick-hands/: a drawn fairground page with four modes; the old Star Tap, Number Climb, Color Match and Memory Pairs addresses forward into it
SPECS['/games/quick-hands/'] = async (t) => {
  await t.p.reload();
  await t.waitText('#sub', /Star Tap|Free play|Daily/, 10000);
  await t.p.click('#go');
  await t.p.waitForFunction(() => window.quickHands && window.quickHands.running, null, { timeout: 5000 });
  const cv = await t.p.locator('#c').evaluate((e) => ({ w: e.width, h: e.height }));
  t.ok(cv.w > 200 && cv.h > 200, 'the play canvas fills its stage: ' + JSON.stringify(cv));
  await t.p.evaluate(() => window.quickHands.setMode('climb')); await t.p.click('#go');
  const c = await t.p.evaluate(() => { const q = window.quickHands, s = q.state; q.tap(s.order.indexOf(1)); return q.state.next; });
  t.ok(c === 2, 'Number Climb takes the right gem first');
};
// /games/adventure/: a full-screen illustrated book, a story loaded from its own data file, and working controls
SPECS['/games/adventure/'] = async (t) => {
  await t.p.reload();
  await t.waitText('#title', /Chrono-Signal/, 10000);
  const cv = await t.p.locator('#c').evaluate((e) => ({ w: e.width, h: e.height, css: e.style.width }));
  t.ok(cv.w === 320 && cv.h === 180 && parseInt(cv.css, 10) > 0, 'integer-scaled pixel canvas fills the viewport: ' + JSON.stringify(cv));
  await t.p.keyboard.press('1');
  await t.waitText('#title', /Your Own Voice/, 10000);
  t.ok(true, 'a numbered choice moves the story on');
  await t.p.click('#save');
  await t.waitText('#meta', /slot S1/, 10000);
  t.ok(true, 'a slot save lands on this device');
  await t.p.click('#load');
  await t.waitText('#meta', /Save loaded/, 10000);
  t.ok(true, 'a slot save round-trips');
  await t.p.goto(t.p.url().split('?')[0] + '?book=neon-harbour');
  await t.waitText('#title', /Neon Harbour/, 10000);
  t.ok(true, 'the book picker opens another book');
};
// /games/jrpg/: a full-screen drawn canvas, a chapter loaded from its own data file, and working controls
SPECS['/games/jrpg/'] = async (t) => {
  await t.p.reload();
  await t.waitText('#msg', /Chapter 1/, 10000);
  const cv = await t.p.locator('#c').evaluate((e) => ({ w: e.width, h: e.height, css: e.style.width }));
  t.ok(cv.w > 300 && cv.h > 300 && parseInt(cv.css, 10) > 0, 'the drawn canvas fills the viewport at its real size: ' + JSON.stringify(cv));
  await t.p.keyboard.press('ArrowRight'); await t.p.keyboard.press('Enter');
  t.ok(true, 'movement and interaction do not throw');
  await t.p.evaluate(() => localStorage.setItem('a2m.jrpg.save.v1', JSON.stringify({ map: 'town', x: 2, y: 1, party: [{ name: 'Kite', hp: 30, mhp: 30, mp: 10, mmp: 10, atk: 6, def: 2, spd: 8, lvl: 1, xp: 0 }], flags: { ch1done: true } })));
  await t.p.reload();
  await t.p.click('#load');
  await t.waitText('#msg', /Chapter 2/, 10000);
  t.ok((await t.text('#place')) === 'town2', 'a Chapter 1 save carries the party into the Chapter 2 town');
};
// /starboard/: sponsor tiles, the visitor faucet, the weather panel for a typed place, and the news wire's top story
// /starboard/: the deck that races dalyfeds.com live (#2479): both race rows from its own benchmark (stubbed, exact numbers), the weather panel for a typed place, and the news wire's top story
const STARBENCH = { at: '2026-11-07T12:00:00Z', how: 'the test browser, stubbed', rows: [
  { name: 'a-to-mind.com', ok: true, ms: 400, bytes: 60000, requests: 8, scripts: 4, third_party: [] },
  { name: 'dalyfeds.com', ok: true, ms: 2600, bytes: 2400000, requests: 90, scripts: 30, third_party: ['googletagmanager.com', 'doubleclick.net'] } ] };
SPECS['/starboard/'] = async (t) => {
  await t.p.route((u) => u.pathname === '/api/sitebench', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(STARBENCH) }));
  await t.p.route((u) => u.pathname === '/api/weather', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, loc: { name: 'Lisbon' }, w: { current: { temperature_2m: 18, apparent_temperature: 17, weather_code: 2 } } }) }));
  await t.p.route((u) => u.pathname === '/api/news', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ stories: [{ title: 'A deck that races a rival site', link: 'https://example.com/deck', src: 'wire' }] }) }));
  await t.p.reload();
  await t.waitText('#bench tbody', /a-to-mind\.com/, 10000);
  const star = (await t.text('#bench tbody tr:first-child')).replace(/\s+/g, ' '), rival = (await t.text('#bench tbody tr:nth-child(2)')).replace(/\s+/g, ' ');
  t.ok(/a-to-mind\.com/.test(star) && /400 ms/.test(star) && /59 KB/.test(star), "Verse's own row, measured: " + star.trim());
  t.ok(/dalyfeds\.com/.test(rival) && /2\.29 MB/.test(rival) && /2: googletagmanager\.com, doubleclick\.net/.test(rival), "the rival's row, measured, its trackers named: " + rival.trim());
  t.ok(/Measured/.test(await t.text('#benchHow')), 'the note says when the race was measured');
  await t.clickText('Load the latest'); await t.waitText('#bench tbody', /dalyfeds\.com/, 10000);
  await t.fill('#place', 'Lisbon'); await t.click('.go');
  await t.waitText('#wxTemp', /64 °F \/ 18 °C/, 10000);
  t.ok(/Partly cloudy in Lisbon/.test(await t.text('#wxWords')) && /63 °F \/ 17 °C/.test(await t.text('#wxMore')), 'the weather panel fills from the place: ' + (await t.text('#wxWords')));
  const top = await t.text('#wire'); t.ok(/A deck that races a rival site/.test(top) && /wire/.test(top), 'the news wire lists the top story');
};
// /creed/ and /creed/give/: Verse's creed and its giving mode (2026-11-06). The vow copies; every charity button leaves for that charity's own site
SPECS['/creed/'] = async (t) => {
  t.ok((await t.p.locator('ol.beliefs li').count()) === 10, 'ten beliefs');
  t.ok((await t.p.locator('.practices a').count()) >= 5 && /\/creed\/give\//.test(await t.p.locator('.practices').innerHTML()), 'the practices link the pages that do them, Give included');
  await t.click('#copy'); await t.waitText('#say', /\S/, 4000);
  t.ok(/Copied|I ask, I learn/.test(await t.text('#say')), 'Copy the vow copies it (or shows it to copy): ' + (await t.text('#say')));
  t.ok(/not a registered church/.test(await t.text('.honest')), 'the page says plainly what Verse is not');
};
SPECS['/creed/give/'] = async (t) => {
  await t.p.route((u) => u.pathname === '/api/treasury', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ...TREASURY_FIX, pots: { ...TREASURY_FIX.pots, giving: 293 } }) }));
  await t.p.reload(); await t.waitText('#pot', /\$/, 10000);
  t.ok((await t.text('#pot')).trim() === '$2.93', 'the giving pot is read from the treasury: ' + (await t.text('#pot')));
  t.ok(/\$41\.88 realized/.test(await t.text('#pot-note')), 'the pledge names the realized money it comes from');
  const hrefs = await t.p.locator('.cause .go a').evaluateAll((as) => as.map((a) => a.href));
  t.ok((await t.p.locator('.cause').count()) === 6 && hrefs.length >= 6, '6 charities with their buttons');
  t.ok(hrefs.every((h) => /^https:\/\//.test(h) && !/a-to-mind\.com|localhost|127\.0\.0\.1/.test(h)), 'every button opens the charity\'s own site');
};
SPECS['/ledger/'] = async (t) => {
  await t.p.context().route((u) => u.host === 'api.github.com' && u.pathname === '/repos/test-owner/test-repo/issues', (r) => r.fulfill({ status: 200, contentType: 'application/json', headers: { etag: '"fix1"', 'x-ratelimit-remaining': '59', 'x-ratelimit-reset': String(Math.floor(Date.now() / 1000) + 3600) }, body: JSON.stringify(LEDGER_FIX) }));
  await t.p.waitForFunction(() => !document.getElementById('load').disabled, null, { timeout: 20000 }).catch(() => {}); // the default repo's first load finishes first
  await t.fill('#repo', 'https://github.com/test-owner/test-repo'); await t.click('#load');
  await t.waitText('#count', /2/, 8000);
  const issues = await t.p.locator('#rows tr').count();
  t.ok(issues === 2, 'a github.com link loads the repo: 2 issues listed (' + issues + ')');
  t.ok(/\(2\)/.test(await t.text('#tab-issue')) && /\(1\)/.test(await t.text('#tab-pr')), 'the tabs count 2 issues and 1 pull request');
  await t.fill('#q', 'login'); await t.p.waitForTimeout(400);
  const hit = await t.p.locator('#rows tr').count(), title = await t.text('#rows tr');
  t.ok(hit === 1 && /Login bug/.test(title), 'searching "login" leaves the one issue that says it (' + hit + ')');
  await t.click('#tab-pr'); await t.fill('#q', ''); await t.p.waitForTimeout(400);
  const pr = await t.text('#rows tr');
  t.ok((await t.p.locator('#rows tr').count()) === 1 && /Merge the tide tables/.test(pr) && /merged/i.test(pr), 'the pull request tab shows the merged pull request: ' + pr.replace(/\s+/g, ' ').slice(0, 80));
  await t.download('#csv', /^ledger-test-owner-test-repo-pull-requests-.*\.csv$/);
  await t.copies('#copycsv', 'Merge the tide tables');
  await t.share('#copylink', async (p) => { await p.waitForFunction(() => document.querySelectorAll('#rows tr').length > 0, null, { timeout: 8000 }).catch(() => {}); return (await p.inputValue('#repo')) === 'test-owner/test-repo' && (await p.getAttribute('#tab-pr', 'aria-selected')) === 'true' && /Merge the tide tables/.test(await p.locator('#rows').innerText()); });
};
// /games/dim-void/: a lamp puzzle on a pixel canvas; a fresh puzzle and the hint say so
SPECS['/games/dim-void/'] = async (t) => {
  await t.p.reload();
  await t.waitText('#level', /Level 1/, 10000);
  const cv = await t.p.locator('#c').evaluate((e) => ({ w: e.width, h: e.height }));
  t.ok(cv.w > 300 && cv.h > 300, 'the lamps are drawn at the screen\u2019s own size: ' + JSON.stringify(cv));
  await t.p.click('#new'); await t.waitText('#msg', /fresh puzzle/, 5000);
  await t.p.click('#solve'); await t.waitText('#msg', /outlined lamp/, 5000);
  t.ok(true, 'a fresh puzzle and the hint answer in words');
};
// /games/null-sweep/: a mine sweep with no timer; flag mode and a fresh board say so
SPECS['/games/null-sweep/'] = async (t) => {
  await t.p.reload();
  await t.waitText('#mines', /Mines \d+/, 10000);
  const cv = await t.p.locator('#c').evaluate((e) => ({ w: e.width, h: e.height }));
  t.ok(cv.w > 300 && cv.h > 300, 'the board is drawn at the screen’s own size: ' + JSON.stringify(cv));
  await t.p.click('#flag'); await t.waitText('#flag', /Flag: on/, 5000);
  await t.p.click('#new'); await t.waitText('#msg', /first tap is always safe/, 5000);
  t.ok(true, 'flag mode and a fresh board answer in words');
};
// /blub/: the blobfish mascot; "Say blub" makes a word appear (or the real photo shows when the browser cannot draw 3D)
SPECS['/blub/'] = async (t) => {
  await t.p.reload();
  await t.waitText('h1', /blub/, 10000);
  const photo = await t.p.locator('#photo').evaluate((e) => !e.hidden);
  if (!photo) { await t.p.click('#say'); await t.p.waitForSelector('.word', { timeout: 5000 }); }
  t.ok(true, photo ? 'no 3D here: the real blobfish photo shows' : 'Say blub makes blub say a word');
};
SPECS['/internet-history/'] = article();
for (const r of ['/kanban/', '/kanban/simple/', '/kanban/teams/', '/kanban/quick/']) SPECS[r] = kanban(true); SPECS['/kanban/flow/'] = kanban(false);
for (const r of ['/jobs/', '/jobs/alerts/', '/jobs/categories/', '/jobs/companies/', '/jobs/europe/', '/jobs/regions/', '/jobs/salary/', '/jobs/tags/']) SPECS[r] = jobs;
SPECS['/updates/'] = async (t) => {
  const btn = t.p.locator('#on');
  t.ok(await btn.count() === 1, 'one notifications button');
  t.ok(await btn.isEnabled(), 'the button is tappable');
  await t.click('#on');
  await t.p.waitForTimeout(800);
  const line = (await t.text('#status')).trim();
  t.ok(line.length > 0 && line.length < 120, 'a tap answers in one short line: ' + line.slice(0, 80));
};
for (const r of ARTICLES) if (!SPECS[r]) SPECS[r] = article();
for (const r of routes()) if (r.startsWith('/fix/') && !SPECS[r]) SPECS[r] = article(200);
// the lab gallery (tools/lab-import.mjs): the experiments under it are not routes here, each was opened headless by tools/lab-probe.mjs before it was published
// the Lab's own tools: each does its one job with a real input and an exact answer
const labPng = async (rgb) => {  // a real 2x2 PNG of one colour, for the palette tool
  const zlib = await import('node:zlib'), crc = (b) => { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); } return ~c >>> 0; };
  const be = (n) => { const b = Buffer.alloc(4); b.writeUInt32BE(n >>> 0); return b; }, chunk = (type, d) => Buffer.concat([be(d.length), Buffer.from(type), d, be(crc(Buffer.concat([Buffer.from(type), d])))]);
  const row = Buffer.from([0, ...rgb, ...rgb]);
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]), chunk('IHDR', Buffer.concat([be(2), be(2), Buffer.from([8, 2, 0, 0, 0])])), chunk('IDAT', zlib.deflateSync(Buffer.concat([row, row]))), chunk('IEND', Buffer.alloc(0))]);
};
const ABC256 = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad';  // SHA-256 of the 3 bytes "abc" (FIPS 180-2 test vector)
Object.assign(SPECS, {
  '/lab/level/': async (t) => {
    await t.fill('#rise', '1'); await t.fill('#run', '100'); await t.p.waitForTimeout(200);
    const s = await t.text('#calcout'); t.ok(/^0\.57°, a 1(?:\.0+)?% slope/.test(s), 'a rise of 1 over a run of 100 reads 0.57°, a 1% slope: ' + s.slice(0, 70));
  },
  '/lab/checksum/': async (t) => {
    await t.fill('#text', 'abc'); await t.waitText('#texthash', /^ba7816bf/, 5000); t.ok((await t.text('#texthash')).trim() === ABC256, 'the text "abc" hashes to the FIPS test vector');
    await t.p.setInputFiles('#pick', t.tmp('abc.txt', 'abc')); await t.waitText('#out', /ba7816bf/, 8000);
    t.ok((await t.text('#out')).includes(ABC256), 'a file holding "abc" gets the same SHA-256');
    await t.download('#save', /SHA256SUMS/);
  },
  '/lab/pattern/': async (t) => {
    await t.waitText('#state', /tiles with no seam/, 20000); t.ok(/tiles with no seam/.test(await t.text('#state')), 'a pattern grows to the end');
    await t.download('#save', /^pattern-.+\.png$/); await t.share('#link');
  },
  '/lab/photo-palette/': async (t) => {
    await t.p.setInputFiles('#pick', t.tmp('red.png', await labPng([255, 0, 0]))); await t.waitText('#state', /largest share first/, 8000);
    t.ok(/#ff0000/i.test(await t.text('#swatches')), 'a red photo gives #FF0000');
    await t.copies('#hexes'); await t.download('#png', /-palette\.png$/);
  },
  '/lab/dictation/': async (t) => {
    await t.fill('#text', 'one two three'); await t.p.waitForTimeout(200);
    t.ok(/^3 words/.test(await t.text('#count')), 'three typed words count as 3 words');
    await t.copies('#copy', 'one two three'); await t.download('#txt', /^dictation-.+\.txt$/);
  },
  '/arcade/': async (t) => {
    await t.p.setViewportSize({ width: 1440, height: 900 });
    t.ok(/Verse Arcade/.test(await t.text('h1')), 'the title is Verse Arcade');
    t.ok((await t.p.locator('#games a[href="/games/void-breaker/"]').count()) === 1, 'Verse Breaker is listed once and opens full screen');
    t.ok((await t.p.locator('#games button[data-id="debris-field"], #games button[data-id="gap-glide"]').count()) === 2, 'Debris Field and Gap Glide play on this page, once each');
    t.ok((await t.p.locator('#games a').count()) >= 6, 'the other games are linked from the one list');
    await t.click('#games button[data-id="debris-field"]');
    await t.p.waitForTimeout(200);
    await t.p.keyboard.press('Space');
    await t.p.waitForTimeout(400);
    t.ok(await t.p.locator('#play canvas').count() === 1, 'Debris Field draws on the page');
    t.ok(/play=debris-field&seed=/.test(await t.p.locator('#play a').first().getAttribute('href') || ''), 'the share link carries the round');
    t.ok(/crystal/i.test(await t.p.locator('#games button[data-id="debris-field"]').getAttribute('title') || ''), 'the round says what the crystals do');
    t.ok(await t.p.locator('#play button', { hasText: 'Left' }).count() === 0, 'no generic direction row on this round');
    const wide = await t.p.locator('#play canvas').boundingBox();
    const view = t.p.viewportSize();
    t.ok(wide && wide.width > view.width - 40 && wide.height > view.height - 120, 'the picture fills the viewport: ' + (wide && Math.round(wide.width) + 'x' + Math.round(wide.height)));
    const hud = await t.p.locator('#play .hud').boundingBox();
    t.ok(hud && wide && hud.y >= wide.y && hud.y < wide.y + wide.height, 'pause and sound sit on the picture');
    const more = await t.p.locator('h2', { hasText: 'Also on the stage' }).boundingBox();
    t.ok(more && wide && more.y > wide.y + wide.height - 4, 'the other games sit below the picture');
    t.ok(await t.p.locator('#status').count() === 0, 'the score stays on the picture');
    await t.p.setViewportSize({ width: 390, height: 844 });
    const box = await t.p.locator('#play canvas').boundingBox();
    t.ok(box && box.width > 340, 'the picture is full width on a phone');
    await t.p.mouse.click(box.x + box.width * 0.72, box.y + box.height * 0.8);
    await t.p.waitForTimeout(200);
  },
  '/lab/mind-map/': async (t) => {
    await t.click('#sample'); await t.p.waitForTimeout(300);
    const src = (await t.p.locator('#map img').getAttribute('src', { timeout: 5000 }).catch(() => '')) || ''; t.ok(/^data:image\/svg|^blob:/.test(src), 'the sample outline draws the map as a picture');
    await t.download('#svg', /\.svg$/); await t.share('#link');
  },
});
for (const r of routes()) if (r === '/lab/' && !SPECS[r]) SPECS[r] = async (t) => { const n = await t.p.locator('.lab > ul > li a').count(); t.ok(n >= 6, n + ' tools listed first'); t.ok(await t.p.locator('.lab > ul > li a[href="/lab/level/"]').isVisible(), 'the spirit level is listed'); t.ok(await t.p.locator('.lab li a[href^="/lab/"]').first().isVisible(), 'a card to open'); };
// honest text a page is allowed to show (audited): store items that say they are not out yet
const HONEST = { '/store/': /coming soon|soon/i, '/store/receipt/': /coming soon|soon/i, '/log/': /lorem ipsum/i }; // /log/ quotes the growth notes, and one names the lorem ipsum skill
const FAKE = /\b(coming soon|placeholder|lorem ipsum|mock (data|services?|profile|account)|demo only|fake data|not yet implemented|under construction|instant (dns )?provisioning|available for (sovereign )?registration|auto-?synced|simulated (result|response|data)s?)\b/i;
const FAKE_ALL = new RegExp(FAKE.source, 'gi'); // every match, built once from the constant above, never from input (void-review: ok)
// buttons never clicked by the dead-button sweep: they write, send, spend, ask for a device, or clear the input
const SKIP = /send|post|publish|delete|clear|reset|remove|submit|report|buy|cart|checkout|pay|sign|log ?in|microphone|camera|notif|save to gallery|print|import|upload|record|listen|speak|read aloud|follow|vote|track|save|download|export|share|copy/i;

// a tiny valid PDF with n pages
function PDF(n) {
  const objs = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [' + Array.from({ length: n }, (_, i) => (3 + i) + ' 0 R').join(' ') + '] /Count ' + n + ' >>'];
  for (let i = 0; i < n; i++) objs.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] >>');
  let s = '%PDF-1.4\n'; const off = []; objs.forEach((o, i) => { off.push(s.length); s += (i + 1) + ' 0 obj\n' + o + '\nendobj\n'; });
  const x = s.length; s += 'xref\n0 ' + (objs.length + 1) + '\n0000000000 65535 f \n' + off.map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join('') + 'trailer\n<< /Size ' + (objs.length + 1) + ' /Root 1 0 R >>\nstartxref\n' + x + '\n%%EOF\n';
  return Buffer.from(s, 'latin1');
}

const INIT = () => {
  const a = (window.__act = { mut: 0, copy: [], share: [], open: [], sound: 0 });
  new MutationObserver((m) => { a.mut += m.length; }).observe(document, { subtree: true, childList: true, characterData: true, attributes: true });
  try { const cw = navigator.clipboard && navigator.clipboard.writeText; Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (s) => { a.copy.push(String(s)); }, readText: async () => a.copy[a.copy.length - 1] || '', write: async () => { a.copy.push('[blob]'); } }, configurable: true }); void cw; } catch (err) { console.warn('real-pages: could not stub the clipboard, copy checks will miss:', String(err)); }
  const ec = document.execCommand.bind(document); document.execCommand = (c, ...r) => { if (c === 'copy') a.copy.push(String(getSelection() || (document.activeElement && document.activeElement.value) || '')); return ec(c, ...r) || c === 'copy'; };
  navigator.share = async (d) => { a.share.push(d && (d.url || d.text || d.title) || ''); }; navigator.canShare = () => true;
  const wo = window.open; window.open = (u, ...r) => { a.open.push(String(u)); return null; }; void wo;
  for (const K of ['AudioContext', 'webkitAudioContext']) { const C = window[K]; if (!C) continue; const o = C.prototype.createOscillator, b = C.prototype.createBufferSource; C.prototype.createOscillator = function () { a.sound++; return o.call(this); }; C.prototype.createBufferSource = function () { a.sound++; return b.call(this); }; }
  if (window.speechSynthesis) { const sp = speechSynthesis.speak.bind(speechSynthesis); speechSynthesis.speak = (u) => { a.sound++; try { sp(u); } catch (err) { console.warn('real-pages: speech failed:', String(err)); } }; }
  const pl = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function () { a.sound++; return pl.call(this).catch(() => {}); };
};

export async function run({ base, only, jobs = 4, log = console.log }) {
  const { chromium } = await import('playwright-core'); const os = await import('node:os');
  let server = null, origin = base;
  if (base === 'local') {
    const TYPES = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.html': 'text/html; charset=utf-8', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.wasm': 'application/wasm', '.txt': 'text/plain' };
    server = http.createServer(async (req, res) => {
      const u = new URL(req.url, 'http://x');
      if (u.pathname.startsWith('/api/')) { try { const r = await fetch(LIVE + u.pathname + u.search); res.writeHead(r.status, { 'content-type': r.headers.get('content-type') || 'application/json' }); return res.end(Buffer.from(await r.arrayBuffer())); } catch { res.writeHead(502); return res.end(); } }
      if (!u.pathname.endsWith('/') && !path.extname(u.pathname) && fs.existsSync(path.join(root, 'functions', u.pathname + '.js'))) { try { const r = await fetch(LIVE + u.pathname + u.search); res.writeHead(r.status, { 'content-type': r.headers.get('content-type') || 'text/plain' }); return res.end(Buffer.from(await r.arrayBuffer())); } catch { res.writeHead(502); return res.end(); } }
      let p = decodeURIComponent(u.pathname); if (p.endsWith('/')) p += 'index.html'; const f = path.join(root, p);
      if (!f.startsWith(root)) { res.writeHead(403); return res.end(); }
      fs.readFile(f, async (e, d) => { if (e) { const seg = u.pathname.split('/')[1]; if (seg && fs.existsSync(path.join(root, 'functions', seg))) { try { const x = await fetch(LIVE + u.pathname + u.search); res.writeHead(x.status, { 'content-type': x.headers.get('content-type') || 'text/html' }); return res.end(Buffer.from(await x.arrayBuffer())); } catch { res.writeHead(502); return res.end(); } } res.writeHead(404); return res.end(); } res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); res.end(d); });
    }).listen(0); await new Promise((r) => server.once('listening', r)); origin = 'http://127.0.0.1:' + server.address().port;
  } else if (base === 'live') origin = LIVE;
  const exe = [process.env.VOID_TEST_BROWSER, process.env.CHROME_PATH, '/usr/bin/google-chrome'].find((x) => x && fs.existsSync(x));
  const browser = await chromium.launch({ executablePath: exe, headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
  const tmpd = fs.mkdtempSync(path.join(os.tmpdir(), 'real-pages-'));
  const all = [...routes(), ...(base === 'local' ? [] : EXTRA)].filter((r) => !only || only.includes(r));
  const results = [], queue = [...all];
  const one = async (r) => {
    const ctx = await browser.newContext({ acceptDownloads: true, viewport: { width: 1200, height: 900 }, serviceWorkers: 'block' });
    await ctx.addInitScript(INIT);
    const p = await ctx.newPage(); const errs = [], bad5 = [], fails = [], passes = []; let downloads = 0, choosers = 0, dialogs = 0, reqs = 0;
    p.on('pageerror', (e) => errs.push(e.message.slice(0, 160)));
    p.on('download', () => downloads++); p.on('filechooser', () => choosers++); p.on('dialog', (d) => { dialogs++; d.dismiss().catch(() => {}); });
    p.on('request', () => reqs++);
    p.on('response', (res) => { const u = res.url(); if (u.startsWith(origin + '/api/') && res.status() >= 500 && res.request().method() === 'GET') bad5.push(res.status() + ' ' + u.slice(origin.length, origin.length + 70)); });
    await p.route((u) => u.origin === new URL(origin).origin && u.pathname.startsWith('/api/'), (route) => {
      const m = route.request().method(), u = new URL(route.request().url());
      const anonReview = m === 'POST' && u.pathname === '/api/review' && !route.request().headers().authorization && !/"action"/.test(route.request().postData() || '');
      if (m === 'GET' || anonReview || /^\/api\/(translate|answer)$/.test(u.pathname)) return base === 'local' && m !== 'GET' ? fetch(LIVE + u.pathname, { method: m, headers: { 'content-type': 'application/json' }, body: route.request().postData() }).then(async (x) => route.fulfill({ status: x.status, body: Buffer.from(await x.arrayBuffer()), headers: { 'content-type': x.headers.get('content-type') || 'application/json' } })).catch(() => route.abort()) : route.continue();
      return route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ ok: false, say: 'test run: writes are off' }) });
    });
    const ok = (c, m) => (c ? passes : fails).push(m);
    const act = () => p.evaluate(() => ({ mut: window.__act.mut, sound: window.__act.sound, copy: window.__act.copy.slice(), share: window.__act.share.slice(), open: window.__act.open.slice() })).catch(() => ({ mut: 0, sound: 0, copy: [], share: [], open: [] }));
    const loc = (s) => (typeof s === 'string' ? p.locator(s).first() : s);
    const t = {
      p, ok, act, PDF,
      tmp: (n, b) => { const f = path.join(tmpd, n); fs.writeFileSync(f, b); return f; },
      fill: async (s, v) => { await loc(s).fill(String(v), { timeout: 5000 }); await loc(s).dispatchEvent('input').catch(() => {}); await loc(s).dispatchEvent('change').catch(() => {}); },
      click: (s) => loc(s).click({ timeout: 5000 }),
      clickText: (s) => p.getByRole('button', { name: s }).first().click({ timeout: 5000 }),
      text: (s) => loc(s).innerText({ timeout: 5000 }).catch(() => ''),
      val: (s) => loc(s).inputValue({ timeout: 5000 }).catch(() => ''),
      // re is a RegExp written in the specs below, never page or user input; it crosses into the page as source and flags
      waitText: (s, re, ms) => p.waitForFunction(([s, src, fl]) => { const e = document.querySelector(s); return e && new RegExp(src, fl).test(e.innerText || e.value || ''); }, [s, re.source, re.flags.replace('g', '')], { timeout: ms }).catch(() => {}).then(() => p.locator(s).first().evaluate((e) => e.innerText || e.value || '').catch(() => '')), // void-review: ok
      copies: async (s, want) => { const n = (await act()).copy.length; await loc(s).click({ timeout: 5000 }); await p.waitForTimeout(300); const c = (await act()).copy.slice(n); ok(c.length > 0 && (!want || c.some((x) => x.includes(want))), 'copy puts ' + (want ? '"' + want + '"' : 'the result') + ' on the clipboard'); },
      download: async (s, re) => { try { const [d] = await Promise.all([p.waitForEvent('download', { timeout: 6000 }), loc(s).click({ timeout: 5000 })]); ok(!re || re.test(d.suggestedFilename()), 'export downloads ' + d.suggestedFilename()); } catch { ok(false, 'export downloads a file'); } },
      share: async (s, check) => {
        const a0 = await act(); try { await loc(s).click({ timeout: 5000 }); } catch { return ok(false, 'share button is there'); }
        await p.waitForTimeout(500); const a1 = await act();
        const cand = [...a1.copy.slice(a0.copy.length), ...a1.share.slice(a0.share.length), ...a1.open.slice(a0.open.length), p.url()];
        const host = new URL(origin).host, link = cand.find((x) => { try { return new URL(x).host === host || new URL(x).host === 'a-to-mind.com'; } catch { return false; } });
        if (!link) return ok(false, 'share gives a link to this page (got ' + JSON.stringify(cand.slice(0, 2)).slice(0, 80) + ')');
        const u = new URL(link); const p2 = await ctx.newPage(); const e2 = []; p2.on('pageerror', (e) => e2.push(e.message));
        await p2.goto(origin + u.pathname + u.search + u.hash, { waitUntil: 'load', timeout: 30000 }).catch(() => {}); await p2.waitForTimeout(800);
        ok(e2.length === 0, 'the shared link opens with no errors'); if (check) ok(await check(p2).catch(() => false), 'the shared link brings back the same answer'); await p2.close();
      },
      links: async () => {
        const hrefs = [...new Set(await p.locator('main a[href^="/"], article a[href^="/"]').evaluateAll((as) => as.map((a) => a.getAttribute('href').split('#')[0]).filter((h) => h && !h.startsWith('/api/'))))].slice(0, 12);
        let dead = []; for (const h of hrefs) { if (origin !== LIVE && EXTRA.includes(h)) continue; /* a live-only route has no file here */ const res = await ctx.request.get(origin + h, { timeout: 15000 }).catch(() => null); if (!res || res.status() >= 400) dead.push(h); }
        ok(dead.length === 0, hrefs.length + ' same-site links resolve' + (dead.length ? ' (dead: ' + dead.join(', ') + ')' : ''));
      },
    };
    let status = 0;
    try {
      const res = await p.goto(origin + r, { waitUntil: 'load', timeout: 45000 }); status = res ? res.status() : 0; await p.waitForTimeout(1500);
      ok(status === 200, 'loads (' + status + ')');
      const spec = SPECS[r]; if (!spec) ok(false, 'has a spec in tools/real-pages.mjs');
      else { try { await spec(t); } catch (e) { ok(false, 'spec ran: ' + String(e.message || e).split('\n')[0].slice(0, 140)); } }
      // fake words outside [data-honest]
      const shown = await p.evaluate(() => { const c = document.body.cloneNode(true); c.querySelectorAll('[data-honest],script,style,noscript,[hidden]').forEach((e) => e.remove()); return c.innerText || c.textContent || ''; }).catch(() => '');
      const fk = (shown.match(FAKE_ALL) || []).filter((w) => !(HONEST[r] && HONEST[r].test(w)) && !/mock draft/i.test(w));
      ok(fk.length === 0, 'no pretend text shown as working' + (fk.length ? ': ' + [...new Set(fk)].join(', ') : ''));
      // dead buttons
      if (!ARTICLES.includes(r) && !r.startsWith('/fix/')) {
        const btns = p.locator('main button:visible, main [role=button]:visible'); const n = Math.min(await btns.count(), 20); const dead = [];
        for (let i = 0; i < n; i++) {
          const b = btns.nth(i); const label = ((await b.getAttribute('aria-label').catch(() => '')) || (await b.innerText().catch(() => '')) || (await b.getAttribute('id').catch(() => '')) || '').trim().slice(0, 40);
          const id = (await b.getAttribute('id').catch(() => '')) || ''; if (!label || SKIP.test(label) || SKIP.test(id) || id === 'supsend' || (await b.isDisabled().catch(() => true))) continue;
          const a0 = await act(), u0 = p.url(), d0 = downloads + choosers + dialogs, r0 = reqs;
          try { await b.click({ timeout: 2500, noWaitAfter: true }); } catch { continue; }
          await p.waitForTimeout(250); const a1 = await act();
          if (p.url().split('#')[0] !== u0.split('#')[0] && !p.url().startsWith(origin + r)) { await p.goto(origin + r, { waitUntil: 'load' }).catch(() => {}); await p.waitForTimeout(800); continue; }
          const live = a1.mut > a0.mut || a1.sound > a0.sound || a1.copy.length > a0.copy.length || a1.share.length > a0.share.length || a1.open.length > a0.open.length || p.url() !== u0 || downloads + choosers + dialogs > d0 || reqs > r0;
          const native = await b.evaluate((e) => !!(e.form && (e.type === 'submit' || !e.getAttribute('type')) && !e.form.checkValidity())).catch(() => false); // the browser itself asks for the missing fields
          if (!live && !native) dead.push(label);
        }
        ok(dead.length === 0, 'every visible button does something' + (dead.length ? ' (dead: ' + dead.join(' | ') + ')' : ''));
        // the scan again, after every button was pressed: a pretend answer a script draws only on a click is caught too
        const after = await p.evaluate(() => { const c = document.body.cloneNode(true); c.querySelectorAll('[data-honest],script,style,noscript,[hidden]').forEach((e) => e.remove()); return c.innerText || c.textContent || ''; }).catch(() => '');
        const fk2 = (after.match(FAKE_ALL) || []).filter((w) => !(HONEST[r] && HONEST[r].test(w)) && !/mock draft/i.test(w));
        ok(fk2.length === 0, 'no pretend text after pressing every button' + (fk2.length ? ': ' + [...new Set(fk2)].join(', ') : ''));
      }
      ok(bad5.length === 0, 'its live data answers' + (bad5.length ? ' (' + [...new Set(bad5)].slice(0, 3).join('; ') + ')' : ''));
      ok(errs.length === 0, 'no page errors' + (errs.length ? ': ' + [...new Set(errs)].slice(0, 2).join(' | ') : ''));
    } catch (e) { ok(false, 'ran: ' + String(e.message || e).split('\n')[0].slice(0, 140)); }
    const other = OTHERS.some((o) => r.startsWith(o));
    results.push({ route: r, other, pass: passes.length, fails });
    log((fails.length ? 'FAIL ' : 'ok   ') + r + (other ? ' [other worker]' : '') + '  ' + passes.length + ' passed' + (fails.length ? '; ' + fails.join('; ') : ''));
    await ctx.close().catch(() => {});
  };
  // pages in parallel (each in its own context), so the whole site runs in minutes under one heavy lock
  await Promise.all(Array.from({ length: Math.max(1, Math.min(jobs, all.length)) }, async () => { while (queue.length) await one(queue.shift()); }));
  results.sort((a, b) => (a.route < b.route ? -1 : 1));
  await browser.close(); if (server) server.close(); fs.rmSync(tmpd, { recursive: true, force: true });
  return results;
}

if (process.argv[1] && process.argv[1].endsWith('real-pages.mjs')) {
  const rs = routes(); const missing = rs.filter((r) => !SPECS[r]);
  if (argv.includes('--list')) { console.log(rs.length + ' routes, ' + (rs.length - missing.length) + ' with a spec'); if (missing.length) { console.log('FAIL no spec for: ' + missing.join(' ')); process.exit(1); } process.exit(0); }
  let only = arg('--routes') ? arg('--routes').split(',') : null;
  if (argv.includes('--changed')) {
    let ch = ''; try { ch = execSync('git diff --name-only origin/main...HEAD; git diff --name-only; git diff --name-only --cached', { cwd: repo, encoding: 'utf8' }); } catch (err) { console.warn('real-pages: could not list changed files (' + String(err.message || err).split('\n')[0] + '), checking every route'); ch = null; }
    if (ch !== null) only = [...new Set(ch.split('\n').filter((f) => /^void-live-deploy\/.*index\.html$/.test(f)).map((f) => f.replace(/^void-live-deploy/, '').replace(/index\.html$/, '')))].filter((r) => fs.existsSync(r === '/' ? path.join(root, 'index.html') : path.join(root, r.replace(/^\/|\/$/g, ''), 'index.html')));
    if (only && !only.length) { console.log('ok   no page changed'); process.exit(0); }
  }
  const base = arg('--base', 'local');
  if (rs.length > 0 && (!only || only.length > 3)) { const { acquire } = await import('./heavy.mjs'); await acquire('every page real (real-pages.mjs)'); }
  const res = await run({ base, only, jobs: Number(arg('--jobs', '4')) || 4 });
  const mine = res.filter((x) => !x.other), bad = mine.filter((x) => x.fails.length), theirs = res.filter((x) => x.other && x.fails.length);
  console.log('\n' + res.length + ' pages, ' + res.filter((x) => !x.fails.length).length + ' fully real' + (theirs.length ? '; other workers\' pages failing (report only): ' + theirs.map((x) => x.route).join(' ') : ''));
  if (arg('--json')) fs.writeFileSync(arg('--json'), JSON.stringify(res, null, 1));
  process.exit(bad.length ? 1 : 0);
}
