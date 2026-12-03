// "who wrote pride and prejudice" (skills/book.js). Open Library is searched by the words of the ask (q=),
// an exact title in the results wins, and otherwise the top hit names the author (a series, or a close spelling).
// No hit, or a library that does not answer, draws no card: the page hands the ask to the answer engine.
//   node --test tools/book-author.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import book, { bookOf, authorHit } from '../void-live-deploy/skills/book.js';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
async function ask(text, answer) {
  const el = { innerHTML: '' }, real = globalThis.fetch, seen = [];
  globalThis.fetch = async (u) => { seen.push(String(u)); const b = answer(String(u)); if (b instanceof Error) throw b; return { ok: true, json: async () => b }; };
  try { const r = await book.run(text, { showPage: (f) => { f(el); return el; }, esc, _pageStill: () => true }); return { r, html: el.innerHTML, seen }; }
  finally { globalThis.fetch = real; }
}

test('author asks are read; songs, documents and "this" are not', () => {
  assert.deepEqual(bookOf('who wrote pride and prejudice'), { q: 'pride and prejudice', isbn: false, author: true });
  assert.deepEqual(bookOf('Who wrote the novel Dracula?'), { q: 'Dracula', isbn: false, author: true });
  assert.deepEqual(bookOf('who is the author of dune'), { q: 'dune', isbn: false, author: true });
  assert.deepEqual(bookOf('author of lord of the rings'), { q: 'lord of the rings', isbn: false, author: true });
  for (const a of ['who wrote this song', 'who wrote it', 'who wrote the lyrics to hello', 'who wrote the declaration of independence', 'who wrote this code']) assert.equal(bookOf(a), null, a);
  for (const a of book.examples) assert.ok(book.match(a.toLowerCase(), a), a);
  for (const a of book.nearMisses) assert.ok(!book.match(a.toLowerCase(), a), a);
});

test('an exact title in the results wins; otherwise the top hit', () => {
  const zombies = { key: '/works/OL1W', title: 'Pride and Prejudice and Zombies', author_name: ['Seth Grahame-Smith'] };
  const austen = { key: '/works/OL66554W', title: 'Pride and Prejudice', author_name: ['Jane Austen'], first_publish_year: 1813 };
  assert.equal(authorHit([zombies, austen], 'pride and prejudice').key, '/works/OL66554W');
  const stone = { key: '/works/OL82563W', title: "Harry Potter and the Philosopher's Stone", author_name: ['J. K. Rowling'], first_publish_year: 1997 };
  assert.equal(authorHit([stone, { title: 'A study', author_name: ['Someone Else'] }], 'harry potter').title, stone.title);
  assert.equal(authorHit([{ title: 'No Author' }, stone], 'harry poter').key, stone.key);
  assert.equal(authorHit([], 'nothing'), null);
  assert.equal(authorHit(null, 'nothing'), null);
});

test('the author of the book whose title matches, linked, with Open Library as the source', async () => {
  const o = await ask('who wrote pride and prejudice', () => ({ docs: [{ key: '/works/OL1W', title: 'Pride and Prejudice and Zombies', author_name: ['Seth Grahame-Smith'] }, { key: '/works/OL66554W', title: 'Pride and Prejudice', author_name: ['Jane Austen'], first_publish_year: 1813 }] }));
  assert.equal(o.r, 'book');
  assert.match(o.seen[0], /search\.json\?limit=5&fields=key,title,author_name,first_publish_year&q=pride%20and%20prejudice$/);
  assert.ok(!o.seen[0].includes('title='), o.seen[0]);
  assert.match(o.html, /<h2>Jane Austen wrote Pride and Prejudice<\/h2>/);
  assert.ok(o.html.includes('was written by Jane Austen, first published in 1813.') && !o.html.includes('Grahame'), o.html);
  assert.ok(o.html.includes('href="https://openlibrary.org/works/OL66554W"'));
  assert.match(o.html, /<div class="src">Source: <a href="https:\/\/openlibrary\.org\/search\?q=pride%20and%20prejudice"/);
});

test('a series and a misspelling take the top hit, and the first line names the author, the work and the source', async () => {
  const cases = [
    ['who wrote harry potter', 'harry%20potter', "Harry Potter and the Philosopher's Stone", 'J. K. Rowling', 1997],
    ['who wrote harry poter', 'harry%20poter', "Harry Potter and the Philosopher's Stone", 'J. K. Rowling', 1997],
    ['who wrote the hunger games', 'the%20hunger%20games', 'The Hunger Games', 'Suzanne Collins', 2008],
    ['who wrote to kill a mockingbird', 'to%20kill%20a%20mockingbird', 'To Kill a Mockingbird', 'Harper Lee', 1960],
    ['author of lord of the rings', 'lord%20of%20the%20rings', 'The Lord of the Rings', 'J.R.R. Tolkien', 1954],
  ];
  for (const [askText, q, title, author, year] of cases) {
    const o = await ask(askText, () => ({ docs: [{ key: '/works/OL1W', title, author_name: [author], first_publish_year: year }, { key: '/works/OL2W', title: 'Something Else', author_name: ['Not Them'] }] }));
    assert.equal(o.r, 'book', askText);
    assert.ok(o.seen[0].includes('q=' + q), o.seen[0]);
    assert.match(o.html, new RegExp('<h2>' + author.replace(/\./g, '\\.') + ' wrote ' + title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '</h2>'), askText);
    assert.ok(o.html.includes('was written by ' + author) && o.html.includes('Source:') && o.html.includes('Open Library') && !o.html.includes('Not Them'), o.html);
  }
});

test('no hit, or a library that does not answer: no card, so the ask can fall through', async () => {
  let o = await ask('who wrote zzyzx road', () => ({ docs: [] }));
  assert.equal(o.r, 'none'); assert.equal(o.html, '');
  o = await ask('who wrote zzyzx road', () => ({ docs: [{ key: '/works/X', title: 'No Author Listed' }] }));
  assert.equal(o.r, 'none'); assert.equal(o.html, '');
  o = await ask('who wrote dune', () => new Error('offline'));
  assert.equal(o.r, 'none'); assert.equal(o.html, '');
  assert.doesNotMatch(o.html, /didn't answer|does not guess|Missing:/);
});

test('the page lets that miss fall through, and does not draw the skill machine line', () => {
  for (const f of ['void.html', 'void-live-deploy/void.html', 'void-live-deploy/index.html']) {
    const html = readFileSync(new URL('../' + f, import.meta.url), 'utf8');
    assert.match(html, /const bookPass = src === 'none' && who === 'book' && vpageEl === cardBefore/, f);
    assert.match(html, /if \(bookPass\) return false/, f);
    assert.match(html, /m\.lineOnCard\(r\.kind\)/, f);
    assert.doesNotMatch(html, /knowledge\|lookup\|skill\|calc/, f);
  }
});
