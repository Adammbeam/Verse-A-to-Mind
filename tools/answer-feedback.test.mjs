// Helpful / not helpful buttons on answers: device vote storage, /api/miss + /api/misses feedback, and card-reply UI (ask-18972).
// Run: node --test tools/answer-feedback.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  VOTES,
  VOTE_MAX,
  VOTE_STORE_KEY,
  isVote,
  voteKey,
  readVote,
  readVotes,
  saveVote,
} from '../void-live-deploy/lib/answer-feedback.js';
import { mountReply, bindReply } from '../void-live-deploy/lib/card-reply.js';
import { onRequestPost as missPost } from '../void-live-deploy/functions/api/miss.js';
import { onRequestGet as missesGet } from '../void-live-deploy/functions/api/misses.js';

const mem = () => {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
  };
};

function makeDb() {
  const queries = [];
  const feedbackRows = [];
  const db = {
    queries,
    feedbackRows,
    prepare(sql) {
      return {
        bind(...args) {
          return {
            async run() {
              queries.push({ sql, args });
              if (/INSERT INTO void_answer_feedback/i.test(sql)) {
                const [id, ask, h, nh, updated] = args;
                const row = feedbackRows.find((r) => r.id === id);
                if (row) { row.helpful += h; row.not_helpful += nh; row.updated = updated; }
                else feedbackRows.push({ id, ask, helpful: h, not_helpful: nh, updated });
              }
              return {};
            },
            async first() {
              queries.push({ sql, args, op: 'first' });
              return null;
            },
            async all() {
              queries.push({ sql, args, op: 'all' });
              if (/FROM void_answer_feedback/i.test(sql)) return { results: feedbackRows.slice() };
              return { results: [] };
            },
          };
        },
        async run() {
          queries.push({ sql, args: [] });
          return {};
        },
      };
    },
  };
  return db;
}

test('device vote storage persists across reloads, tracks changes, caps size, and survives corrupt JSON', () => {
  assert.deepEqual(VOTES, ['helpful', 'not_helpful']);
  assert.equal(isVote('helpful'), true);
  assert.equal(isVote('not_helpful'), true);
  assert.equal(isVote('meh'), false);
  assert.equal(voteKey('  Who  Wrote\tHamlet '), 'who wrote hamlet');

  const st = mem();
  assert.equal(readVote('who wrote hamlet', st), '');
  const r1 = saveVote('Who wrote hamlet', 'helpful', st);
  assert.deepEqual(r1, { ok: true, vote: 'helpful', changed: true });
  assert.equal(readVote('who wrote hamlet', st), 'helpful');

  const r2 = saveVote('who wrote hamlet', 'helpful', st);
  assert.deepEqual(r2, { ok: true, vote: 'helpful', changed: false });

  const r3 = saveVote('who wrote hamlet', 'not_helpful', st);
  assert.deepEqual(r3, { ok: true, vote: 'not_helpful', changed: true });
  assert.equal(readVote('who wrote hamlet', st), 'not_helpful');

  for (let i = 0; i < VOTE_MAX + 15; i++) saveVote('ask-' + i, 'helpful', st);
  assert.equal(Object.keys(readVotes(st)).length, VOTE_MAX);

  st.setItem(VOTE_STORE_KEY, '{bad json');
  assert.deepEqual(readVotes(st), {});
});

test('/api/miss kind=feedback records helpful/not_helpful, feeds void_misses on not_helpful, and drops robot/noise', async () => {
  const db = makeDb();
  const post = (body) => missPost({
    request: new Request('https://example.test/api/miss', { method: 'POST', body: JSON.stringify(body) }),
    env: { DB: db, SALT: 's1' },
  });

  assert.equal((await post({ kind: 'feedback', ask: 'who wrote hamlet', vote: 'maybe' })).status, 400);
  assert.equal((await post({ kind: 'feedback', ask: 'x', vote: 'helpful' })).status, 400);

  const robotRes = await post({ kind: 'feedback', ask: 'who wrote hamlet', vote: 'not_helpful', origin: 'robot' });
  assert.equal(robotRes.status, 204);
  assert.equal(db.queries.length, 0);

  const okHelpful = await post({ kind: 'feedback', ask: 'who wrote hamlet', vote: 'helpful' });
  assert.equal(okHelpful.status, 204);
  assert.equal(db.feedbackRows.length, 1);
  assert.deepEqual([db.feedbackRows[0].helpful, db.feedbackRows[0].not_helpful], [1, 0]);
  assert.ok(!db.queries.some((q) => /INSERT INTO void_misses/i.test(q.sql)), 'helpful does not write to void_misses');

  const okNotHelpful = await post({ kind: 'feedback', ask: 'who wrote hamlet', vote: 'not_helpful' });
  assert.equal(okNotHelpful.status, 204);
  assert.deepEqual([db.feedbackRows[0].helpful, db.feedbackRows[0].not_helpful], [1, 1]);
  const missWrite = db.queries.find((q) => /INSERT INTO void_misses/i.test(q.sql));
  assert.ok(missWrite, 'not_helpful feeds void_misses');
  assert.match(missWrite.sql, /not-helpful/);
  assert.equal(missWrite.args[1], 'who wrote hamlet');

  // Personal data in ask is redacted before storage
  await post({ kind: 'feedback', ask: 'email me at person@example.com about hamlet', vote: 'not_helpful' });
  const lastRow = db.feedbackRows[db.feedbackRows.length - 1];
  assert.ok(!lastRow.ask.includes('person@example.com'));
});

test('/api/misses?feedback=1 is owner-only and returns recorded feedback counts', async () => {
  const db = makeDb();
  await missPost({
    request: new Request('https://example.test/api/miss', {
      method: 'POST',
      body: JSON.stringify({ kind: 'feedback', ask: 'who wrote hamlet', vote: 'not_helpful' }),
    }),
    env: { DB: db, SALT: 's1' },
  });

  const unauth = await missesGet({
    request: new Request('https://example.test/api/misses?feedback=1'),
    env: { DB: db, READ_TOKEN: 'owner-test-token' },
  });
  assert.equal(unauth.status, 401);

  const auth = await missesGet({
    request: new Request('https://example.test/api/misses?feedback=1', {
      headers: { authorization: 'Bearer owner-test-token' },
    }),
    env: { DB: db, READ_TOKEN: 'owner-test-token' },
  });
  assert.equal(auth.status, 200);
  const data = await auth.json();
  assert.equal(data.feedback.length, 1);
  assert.equal(data.feedback[0].ask, 'who wrote hamlet');
  assert.equal(data.feedback[0].not_helpful, 1);
});

function makeDomCard() {
  const matchOne = (node, sel) => {
    if (sel === ':scope > .vreply') return node.children.filter((c) => c.classList && c.classList.includes('vreply'))[0] || null;
    if (sel === ':scope > .vtail') return node.children.filter((c) => c.classList && c.classList.includes('vtail'))[0] || null;
    if (sel === '[data-vote]') return node.findAll((c) => c.attrs['data-vote'] != null);
    if (sel === '[data-vote-status]') return node.findAll((c) => c.attrs['data-vote-status'] != null)[0] || null;
    if (sel === '[data-reply-box]') return node.findAll((c) => c.attrs['data-reply-box'] != null)[0] || null;
    if (sel === '[data-reply-talk]') return node.findAll((c) => c.attrs['data-reply-talk'] != null)[0] || null;
    if (sel === '.vreply [data-vote]') return node.attrs['data-vote'] != null ? node : null;
    if (sel === '.vreply [data-reply-send]') return node.attrs['data-reply-send'] != null ? node : null;
    if (sel === '.vreply [data-reply-box]') return node.attrs['data-reply-box'] != null ? node : null;
    return null;
  };
  const mkEl = (tag) => {
    const node = {
      tagName: tag.toUpperCase(),
      children: [],
      parentNode: null,
      listeners: {},
      attrs: {},
      style: {},
      _className: '',
      _text: '',
      focused: false,
      get className() { return this._className; },
      set className(v) { this._className = String(v || ''); },
      get classList() {
        const parts = this._className.split(/\s+/).filter(Boolean);
        return {
          includes: (c) => parts.includes(c),
          contains: (c) => parts.includes(c),
        };
      },
      get textContent() { return this._text || this.children.map((c) => c.textContent).join(''); },
      set textContent(v) { this._text = String(v == null ? '' : v); },
      get nextElementSibling() {
        if (!this.parentNode) return null;
        const idx = this.parentNode.children.indexOf(this);
        return idx >= 0 ? this.parentNode.children[idx + 1] || null : null;
      },
      append(...items) {
        for (const it of items) {
          if (typeof it === 'object' && it) { it.parentNode = this; this.children.push(it); }
          else this.children.push({ textContent: String(it), attrs: {}, children: [] });
        }
      },
      appendChild(c) { c.parentNode = this; this.children.push(c); return c; },
      insertBefore(n, ref) {
        n.parentNode = this;
        const i = this.children.indexOf(ref);
        if (i >= 0) this.children.splice(i, 0, n); else this.children.push(n);
      },
      setAttribute(k, v) { this.attrs[k] = String(v); },
      getAttribute(k) { return this.attrs[k] ?? null; },
      addEventListener(ev, fn) { (this.listeners[ev] ||= []).push(fn); },
      focus() { this.focused = true; },
      closest(sel) {
        let cur = this;
        while (cur) {
          if (sel === '.vreply' && cur.classList && cur.classList.includes('vreply')) return cur;
          if (matchOne(cur, sel)) return cur;
          cur = cur.parentNode;
        }
        return null;
      },
      querySelector(sel) { const r = matchOne(this, sel); return Array.isArray(r) ? r[0] || null : r; },
      querySelectorAll(sel) { const r = matchOne(this, sel); return Array.isArray(r) ? r : r ? [r] : []; },
      findAll(pred) {
        const out = [];
        if (pred(this)) out.push(this);
        for (const c of this.children) if (c && typeof c.findAll === 'function') out.push(...c.findAll(pred));
        return out;
      },
    };
    return node;
  };
  const doc = { createElement: (tag) => mkEl(tag) };
  const cardEl = mkEl('article');
  return { doc, cardEl };
}

test('card-reply mounts Helpful / Not helpful buttons, restores votes on reload, posts /api/miss, and focuses correction box', async () => {
  const st = mem();
  const calls = [];
  const fetchFn = async (u, o) => { calls.push({ u, o }); return { ok: true, status: 204 }; };
  const card = () => ({ ask: 'who wrote hamlet', title: 'Hamlet', said: 'William Shakespeare.' });

  const { doc, cardEl } = makeDomCard();
  bindReply(cardEl, doc, { storage: st, fetchFn, card });
  const sec = mountReply(cardEl, doc, { storage: st, fetchFn, card });
  assert.ok(sec);

  const buttons = sec.querySelectorAll('[data-vote]');
  assert.equal(buttons.length, 2);
  assert.deepEqual(buttons.map((b) => b.getAttribute('aria-pressed')), ['false', 'false']);

  // Click Helpful -> persists, sends /api/miss, skips duplicate POST on repeat click
  const click = (target) => {
    for (const fn of cardEl.listeners.click || []) fn({ target, preventDefault() {}, stopPropagation() {} });
  };
  click(buttons[0]);
  assert.equal(readVote('who wrote hamlet', st), 'helpful');
  assert.deepEqual(buttons.map((b) => b.getAttribute('aria-pressed')), ['true', 'false']);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].u, '/api/miss');
  assert.deepEqual(JSON.parse(calls[0].o.body), { kind: 'feedback', ask: 'who wrote hamlet', vote: 'helpful' });

  click(buttons[0]);
  assert.equal(calls.length, 1, 'repeating the same vote does not double-send');

  // Click Not helpful -> switches vote, sends /api/miss, focuses correction textarea
  click(buttons[1]);
  assert.equal(readVote('who wrote hamlet', st), 'not_helpful');
  assert.deepEqual(buttons.map((b) => b.getAttribute('aria-pressed')), ['false', 'true']);
  const box = sec.querySelector('[data-reply-box]');
  assert.equal(box.focused, true);
  assert.equal(box.placeholder, 'Tell Verse what was wrong');
  assert.equal(calls.length, 2);
  assert.deepEqual(JSON.parse(calls[1].o.body), { kind: 'feedback', ask: 'who wrote hamlet', vote: 'not_helpful' });

  // Simulate reload: fresh mount restores aria-pressed from storage
  const { doc: doc2, cardEl: cardEl2 } = makeDomCard();
  const sec2 = mountReply(cardEl2, doc2, { storage: st, fetchFn, card });
  const buttons2 = sec2.querySelectorAll('[data-vote]');
  assert.deepEqual(buttons2.map((b) => b.getAttribute('aria-pressed')), ['false', 'true']);
  assert.equal(sec2.querySelector('[data-vote-status]').textContent, 'Marked not helpful');
});
