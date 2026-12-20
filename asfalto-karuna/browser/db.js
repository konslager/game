// Naršyklės pakaitalas src/db.js: tas pats API (prepare/run/get/all, exec), bet ant sql.js (SQLite WASM).
// Importuojamas per import map vietoj node:sqlite versijos – žaidimo kodas nesikeičia.
let SQL = null;
export async function initSql(wasmUrl) {
  const wasmBinary = new Uint8Array(await (await fetch(wasmUrl)).arrayBuffer());
  SQL = await globalThis.initSqlJs({ wasmBinary });
}

class Statement {
  constructor(db, sql) { this.db = db; this.sql = sql; }
  run(...args) {
    this.db.raw.run(this.sql, args);
    const id = this.db.raw.exec('SELECT last_insert_rowid() AS id, changes() AS c')[0].values[0];
    this.db.dirty = true;
    return { lastInsertRowid: id[0], changes: id[1] };
  }
  get(...args) { return this.all(...args)[0]; }
  all(...args) {
    const st = this.db.raw.prepare(this.sql);
    try {
      st.bind(args);
      const rows = [];
      while (st.step()) rows.push(st.getAsObject());
      return rows;
    } finally { st.free(); }
  }
}

export class BrowserDb {
  constructor(bytes) { this.raw = new SQL.Database(bytes); this.dirty = false; }
  prepare(sql) { return new Statement(this, sql); }
  exec(sql) { this.raw.exec(sql); if (!/^\s*(BEGIN|COMMIT|ROLLBACK)/i.test(sql)) this.dirty = true; }
  export() { return this.raw.export(); }
}

export function openBrowserDb(schemaSql, bytes = null) {
  const db = new BrowserDb(bytes);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec(schemaSql);
  return db;
}

export function tx(db, fn) {
  db.exec('BEGIN');
  try { const out = fn(); db.exec('COMMIT'); return out; } catch (e) { db.exec('ROLLBACK'); throw e; }
}
export const openDb = () => { throw new Error('Naršyklėje naudok openBrowserDb'); };
