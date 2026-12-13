// Today's challenge: one game from the New York date, a name check, a score cap, and the board.
import test from 'node:test';
import assert from 'node:assert/strict';
import { nyDay, prevDay, pick, cleanName, scoreOk, nextRow, GAMES } from '../void-live-deploy/lib/daily-challenge.js';
import { onRequest } from '../void-live-deploy/functions/api/daily.js';

test('the same New York day picks the same scored game, and yesterday is the day before', () => {
  const day = nyDay(Date.parse('2026-07-04T16:00:00Z'));
  assert.match(day, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(pick(day).id, pick(day).id);
  assert.ok(GAMES.some((g) => g.id === pick(day).id));
  assert.equal(prevDay('2026-03-01'), '2026-02-28');
  assert.notEqual(pick('2026-01-01').id + pick('2026-06-01').id + pick('2026-12-01').id, pick('2026-01-01').id.repeat(3));
});

test('a name is short and plain, and a score cannot pass the game cap', () => {
  assert.equal(cleanName('  Ada '), 'Ada');
  assert.equal(cleanName('a'), '');
  assert.equal(cleanName('this name is far too long'), '');
  assert.equal(cleanName('oh fuck'), '');
  assert.equal(cleanName('Ada<script>'), '');
  const game = GAMES.find((g) => g.id === 'pong');
  assert.equal(scoreOk(game, 7), true);
  assert.equal(scoreOk(game, game.max + 1), false);
  assert.equal(scoreOk(game, 1.5), false);
});

test('a better score replaces yours, a worse one does not, and the twelfth try is the last', () => {
  let row = nextRow(null, 'Ada', 10, 1);
  assert.equal(row.score, 10);
  row = nextRow(row, 'Ada', 4, 2);
  assert.equal(row.score, 10);
  row = nextRow({ ...row, tries: 12 }, 'Ada', 99, 3);
  assert.equal(row.error, 'that is enough scores for today');
});

function mem() {
  const rows = [];
  return { prepare(sql) { return { args: [], bind(...a) { this.args = a; return this; },
    async run() {
      if (!sql.startsWith('INSERT')) return {};
      const [day, game, ip, name, score, tries, at] = this.args;
      const i = rows.findIndex((r) => r.day === day && r.game === game && r.ip === ip);
      const row = { day, game, ip, name, score, tries, at };
      if (i >= 0) rows[i] = row; else rows.push(row);
      return {};
    },
    async all() {
      const [day, game] = this.args;
      return { results: rows.filter((r) => r.day === day && r.game === game).sort((a, b) => b.score - a.score || a.at - b.at).slice(0, 10).map((r) => ({ name: r.name, score: r.score })) };
    },
    async first() {
      if (sql.includes('tries')) { const [day, game, ip] = this.args; return rows.find((r) => r.day === day && r.game === game && r.ip === ip) || null; }
      const [day, game] = this.args;
      const list = rows.filter((r) => r.day === day && r.game === game).sort((a, b) => b.score - a.score || a.at - b.at);
      return list[0] ? { name: list[0].name, score: list[0].score } : null;
    } }; } };
}

test('the board is off without a database, and a plausible score is kept', async () => {
  const off = await onRequest({ request: new Request('https://a-to-mind.com/api/daily'), env: {} });
  assert.equal(off.status, 503);
  const env = { DB: mem() };
  const day = nyDay();
  const game = pick(day);
  const post = (score, name = 'Ada') => onRequest({ request: new Request('https://a-to-mind.com/api/daily', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ game: game.id, name, score }) }), env });
  assert.equal((await post(game.max + 5)).status, 400);
  assert.equal((await post(3, 'x')).status, 400);
  assert.equal((await post(3)).status, 200);
  const board = await (await onRequest({ request: new Request('https://a-to-mind.com/api/daily'), env })).json();
  assert.equal(board.game.id, game.id);
  assert.equal(board.top[0].name, 'Ada');
  assert.equal(board.top[0].score, 3);
  assert.equal(board.top.length <= 10, true);
});
