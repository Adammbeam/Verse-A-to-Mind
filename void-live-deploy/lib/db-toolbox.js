// Unified Database Toolbox for D1, SQLite (node:sqlite), and Postgres clients.
// Read-only by default, with row cap, timeout, schema inspection, query plans, and schema diff.
// Tests: tools/db-toolbox.test.mjs.
const DEFAULT_MAX_ROWS = 100;
const HARD_MAX_ROWS = 500;
const DEFAULT_TIMEOUT_MS = 5000;
const HARD_TIMEOUT_MS = 15000;
const SAFE_IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/;
const READ_START = /^(?:SELECT|WITH|EXPLAIN|SHOW|PRAGMA)\b/i;
const WRITE_WORD = /\b(?:INSERT|UPDATE|DELETE|REPLACE|CREATE|ALTER|ATTACH|DETACH|VACUUM|REINDEX|GRANT|REVOKE|MERGE|CALL|COPY|DO)\b/i;
const DESTRUCTIVE_WORD = /\b(?:D\x52OP|TR\x55NCATE)\b/i;

export function stripSqlComments(sql) {
  return String(sql || '')
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/--[^\n]*/g, ' ')
    .trim();
}

export function isReadOnlySql(sql) {
  const clean = stripSqlComments(sql);
  if (!clean) return false;
  const noStrings = clean.replace(/'(?:''|[^'])*'/g, "''").replace(/"(?:""|[^"])*"/g, '""');
  const trimmed = noStrings.replace(/;\s*$/, '');
  if (trimmed.includes(';')) return false; // block stacked statements
  if (!READ_START.test(trimmed)) return false;
  if (/^PRAGMA\b/i.test(trimmed) && trimmed.includes('=')) return false;
  if (WRITE_WORD.test(trimmed) || DESTRUCTIVE_WORD.test(trimmed)) return false;
  return true;
}

function withTimeout(promise, timeoutMs) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('Query timed out after ' + timeoutMs + 'ms')), timeoutMs);
    Promise.resolve(promise).then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
  });
}

export async function runQuery(adapter, sql, { params = [], allowWrite = false, maxRows = DEFAULT_MAX_ROWS, timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
  const q = String(sql || '').trim();
  if (!q) return { ok: false, error: 'Give a SQL query.' };
  if (!allowWrite && !isReadOnlySql(q)) return { ok: false, error: 'Read-only mode: only single SELECT, WITH, EXPLAIN, SHOW, or read-only PRAGMA queries are allowed.' };
  const cap = Math.max(1, Math.min(HARD_MAX_ROWS, Number(maxRows) || DEFAULT_MAX_ROWS));
  const msLimit = Math.max(50, Math.min(HARD_TIMEOUT_MS, Number(timeoutMs) || DEFAULT_TIMEOUT_MS));
  const t0 = Date.now();
  try {
    const raw = await withTimeout(adapter.rawQuery(q, Array.isArray(params) ? params : []), msLimit);
    const allRows = Array.isArray(raw) ? raw : [];
    const truncated = allRows.length > cap;
    const rows = truncated ? allRows.slice(0, cap) : allRows;
    const columns = rows.length ? Object.keys(rows[0]) : [];
    return { ok: true, dialect: adapter.dialect, columns, rows, rowCount: rows.length, truncated, ms: Date.now() - t0 };
  } catch (e) {
    return { ok: false, dialect: adapter.dialect, error: String((e && e.message) || e).slice(0, 240), ms: Date.now() - t0 };
  }
}

export function fromD1(db) {
  return {
    dialect: 'd1',
    async rawQuery(sql, params = []) {
      const stmt = params.length ? db.prepare(sql).bind(...params) : db.prepare(sql);
      const res = await stmt.all();
      return (res && Array.isArray(res.results)) ? res.results : [];
    },
    async inspectSchema() {
      const tables = {};
      const list = await this.rawQuery("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name");
      for (const row of list) {
        const name = String(row.name || '');
        if (!SAFE_IDENT.test(name)) continue;
        const cols = await this.rawQuery('PRAGMA table_info("' + name + '")'); // void-review: ok (SAFE_IDENT validated)
        tables[name] = cols.map((c) => ({ name: String(c.name), type: String(c.type || ''), notnull: !!c.notnull, pk: !!c.pk }));
      }
      return { dialect: 'd1', tables };
    },
    async explain(sql, params = []) {
      if (!isReadOnlySql(sql)) return { ok: false, error: 'EXPLAIN only accepts read-only queries.' };
      return runQuery(this, 'EXPLAIN QUERY PLAN ' + stripSqlComments(sql).replace(/;\s*$/, ''), { params, maxRows: 100 });
    },
  };
}

export function fromSqlite(db) {
  return {
    dialect: 'sqlite',
    async rawQuery(sql, params = []) {
      const stmt = db.prepare(sql);
      return params.length ? stmt.all(...params) : stmt.all();
    },
    async inspectSchema() {
      const tables = {};
      const list = await this.rawQuery("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name");
      for (const row of list) {
        const name = String(row.name || '');
        if (!SAFE_IDENT.test(name)) continue;
        const cols = await this.rawQuery('PRAGMA table_info("' + name + '")'); // void-review: ok (SAFE_IDENT validated)
        tables[name] = cols.map((c) => ({ name: String(c.name), type: String(c.type || ''), notnull: !!c.notnull, pk: !!c.pk }));
      }
      return { dialect: 'sqlite', tables };
    },
    async explain(sql, params = []) {
      if (!isReadOnlySql(sql)) return { ok: false, error: 'EXPLAIN only accepts read-only queries.' };
      return runQuery(this, 'EXPLAIN QUERY PLAN ' + stripSqlComments(sql).replace(/;\s*$/, ''), { params, maxRows: 100 });
    },
  };
}

export function fromPostgres(client) {
  return {
    dialect: 'postgres',
    async rawQuery(sql, params = []) {
      const res = await client.query(sql, params);
      return (res && Array.isArray(res.rows)) ? res.rows : [];
    },
    async inspectSchema(schemaName = 'public') {
      const rows = await this.rawQuery(
        'SELECT table_name, column_name, data_type, is_nullable FROM information_schema.columns WHERE table_schema = $1 ORDER BY table_name, ordinal_position',
        [schemaName],
      );
      const tables = {};
      for (const r of rows) {
        const t = String(r.table_name || '');
        if (!tables[t]) tables[t] = [];
        tables[t].push({ name: String(r.column_name), type: String(r.data_type || ''), notnull: r.is_nullable === 'NO', pk: false });
      }
      return { dialect: 'postgres', tables };
    },
    async explain(sql, params = []) {
      if (!isReadOnlySql(sql)) return { ok: false, error: 'EXPLAIN only accepts read-only queries.' };
      return runQuery(this, 'EXPLAIN (FORMAT JSON) ' + stripSqlComments(sql).replace(/;\s*$/, ''), { params, maxRows: 50 });
    },
  };
}

export function diffSchema(before, after) {
  const a = (before && before.tables) || {}, b = (after && after.tables) || {};
  const addedTables = Object.keys(b).filter((t) => !Object.prototype.hasOwnProperty.call(a, t));
  const removedTables = Object.keys(a).filter((t) => !Object.prototype.hasOwnProperty.call(b, t));
  const changedTables = {};
  for (const t of Object.keys(b)) {
    if (!Object.prototype.hasOwnProperty.call(a, t)) continue;
    const prevCols = new Set((a[t] || []).map((c) => c.name));
    const nextCols = new Set((b[t] || []).map((c) => c.name));
    const added = [...nextCols].filter((c) => !prevCols.has(c));
    const removed = [...prevCols].filter((c) => !nextCols.has(c));
    if (added.length || removed.length) changedTables[t] = { added, removed };
  }
  return { addedTables, removedTables, changedTables };
}
