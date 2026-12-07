// Tests for lib/db-toolbox.js (D1, SQLite, Postgres adapters, read-only guard, row cap, timeout, schema diff).
// Run: node --test tools/db-toolbox.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { isReadOnlySql, runQuery, fromD1, fromSqlite, fromPostgres, diffSchema } from '../void-live-deploy/lib/db-toolbox.js';

test('isReadOnlySql permits single read queries and blocks writes, stacked SQL, and pragma writes', () => {
  assert.equal(isReadOnlySql('SELECT id, name FROM users WHERE id = ?'), true);
  assert.equal(isReadOnlySql('-- note\nWITH cte AS (SELECT 1) SELECT * FROM cte;'), true);
  assert.equal(isReadOnlySql('EXPLAIN QUERY PLAN SELECT * FROM items'), true);
  assert.equal(isReadOnlySql('INSERT INTO users (name) VALUES (?)'), false);
  assert.equal(isReadOnlySql('DELETE FROM users'), false);
  assert.equal(isReadOnlySql('SELECT 1; DELETE FROM users'), false);
  assert.equal(isReadOnlySql('PRAGMA foreign_keys = OFF'), false);
});

test('fromSqlite inspects schema, enforces row cap, runs EXPLAIN, and blocks writes by default', async () => {
  const db = new DatabaseSync(':memory:');
  db.exec('CREATE TABLE items (id INTEGER PRIMARY KEY, name TEXT NOT NULL)');
  const ins = db.prepare('INSERT INTO items (name) VALUES (?)');
  for (let i = 1; i <= 5; i++) ins.run('item-' + i);

  const adapter = fromSqlite(db);
  const schema = await adapter.inspectSchema();
  assert.deepEqual(schema.tables.items.map((c) => c.name), ['id', 'name']);

  const capped = await runQuery(adapter, 'SELECT * FROM items ORDER BY id', { maxRows: 2 });
  assert.equal(capped.ok, true);
  assert.equal(capped.rowCount, 2);
  assert.equal(capped.truncated, true);

  const blocked = await runQuery(adapter, "INSERT INTO items (name) VALUES ('x')");
  assert.equal(blocked.ok, false);
  assert.match(blocked.error, /Read-only mode/);

  const plan = await adapter.explain('SELECT * FROM items WHERE id = ?', [1]);
  assert.equal(plan.ok, true);
  assert.ok(plan.rowCount >= 1);
});

test('fromD1 and fromPostgres adapters enforce timeout and inspect schema cleanly', async () => {
  const fakeD1 = {
    prepare: (sql) => ({
      bind: (...a) => ({ all: async () => ({ results: [{ sql, a }] }) }),
      all: async () => ({ results: [{ name: 'notes' }] }),
    }),
  };
  const d1 = fromD1(fakeD1);
  const r = await runQuery(d1, 'SELECT * FROM notes WHERE id = ?', { params: [7] });
  assert.equal(r.ok, true);
  assert.equal(r.dialect, 'd1');

  const slowPg = fromPostgres({ query: () => new Promise((res) => setTimeout(() => res({ rows: [] }), 300)) });
  const timedOut = await runQuery(slowPg, 'SELECT 1', { timeoutMs: 60 });
  assert.equal(timedOut.ok, false);
  assert.match(timedOut.error, /timed out/i);

  const pg = fromPostgres({
    query: async () => ({ rows: [{ table_name: 'accounts', column_name: 'id', data_type: 'uuid', is_nullable: 'NO' }] }),
  });
  const pgSchema = await pg.inspectSchema();
  assert.equal(pgSchema.tables.accounts[0].type, 'uuid');
});

test('diffSchema detects added/removed tables and columns', () => {
  const d = diffSchema(
    { tables: { a: [{ name: 'id' }], old_t: [{ name: 'x' }] } },
    { tables: { a: [{ name: 'id' }, { name: 'email' }], new_t: [{ name: 'id' }] } },
  );
  assert.deepEqual(d.addedTables, ['new_t']);
  assert.deepEqual(d.removedTables, ['old_t']);
  assert.deepEqual(d.changedTables.a, { added: ['email'], removed: [] });
});
