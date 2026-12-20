// Paprastos schemos migracijos esamoms DB (veikia ir su node:sqlite, ir su sql.js).
const PLAYER_COLUMNS = {
  jailed_until: 'INTEGER NOT NULL DEFAULT 0', // areštinė: iki kada (ms), 0 = laisvas
  arrests: 'INTEGER NOT NULL DEFAULT 0',
  level: 'INTEGER NOT NULL DEFAULT 1',
  xp: 'INTEGER NOT NULL DEFAULT 0',
  stat_points: 'INTEGER NOT NULL DEFAULT 0',
  vardas: 'INTEGER NOT NULL DEFAULT 0',        // viešas įvaizdis
  crime: 'INTEGER NOT NULL DEFAULT 0',         // šešėlis (nusikalstamumas)
  crime_at: 'INTEGER NOT NULL DEFAULT 0',
  sleep_until: 'INTEGER NOT NULL DEFAULT 0',
  slept_at: 'INTEGER NOT NULL DEFAULT 0',
  exposed_until: 'INTEGER NOT NULL DEFAULT 0', // skandalas: iki kada
};

const INVENTORY_COLUMNS = {
  quality: 'INTEGER NOT NULL DEFAULT 0',       // 0 įprasta … 3 legendinė
  locked: 'INTEGER NOT NULL DEFAULT 0',        // apsauga nuo atsitiktinio išardymo/pardavimo
};

export function migrate(db) {
  const inv = new Set(db.prepare('PRAGMA table_info(inventory)').all().map((c) => c.name));
  for (const [col, def] of Object.entries(INVENTORY_COLUMNS)) {
    if (!inv.has(col)) db.exec(`ALTER TABLE inventory ADD COLUMN ${col} ${def}`);
  }
  const have = new Set(db.prepare('PRAGMA table_info(players)').all().map((c) => c.name));
  for (const [col, def] of Object.entries(PLAYER_COLUMNS)) {
    if (!have.has(col)) db.exec(`ALTER TABLE players ADD COLUMN ${col} ${def}`);
  }
}
