// Paprastos schemos migracijos esamoms DB (veikia ir su node:sqlite, ir su sql.js).
const PLAYER_COLUMNS = {
  jailed_until: 'INTEGER NOT NULL DEFAULT 0', // areštinė: iki kada (ms), 0 = laisvas
  arrests: 'INTEGER NOT NULL DEFAULT 0',
  level: 'INTEGER NOT NULL DEFAULT 1',
  xp: 'INTEGER NOT NULL DEFAULT 0',
  stat_points: 'INTEGER NOT NULL DEFAULT 0',
};

export function migrate(db) {
  const have = new Set(db.prepare('PRAGMA table_info(players)').all().map((c) => c.name));
  for (const [col, def] of Object.entries(PLAYER_COLUMNS)) {
    if (!have.has(col)) db.exec(`ALTER TABLE players ADD COLUMN ${col} ${def}`);
  }
}
