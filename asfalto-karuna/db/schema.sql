-- Asfalto Karūna – SQLite schema (dinaminė žaidėjų būsena).
-- Statinis turinys (rajonai, vietovės, priešai, veiklos, daiktai) laikomas src/data/*.js
-- – versijuojamas kartu su kodu ir validuojamas testais.

CREATE TABLE IF NOT EXISTS users (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  username    TEXT NOT NULL UNIQUE COLLATE NOCASE,
  pass_hash   TEXT NOT NULL,
  salt        TEXT NOT NULL,
  created_at  INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token       TEXT PRIMARY KEY,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at  INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS players (
  user_id            INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  hp                 INTEGER NOT NULL,
  str                INTEGER NOT NULL DEFAULT 10,
  def                INTEGER NOT NULL DEFAULT 5,
  agi                INTEGER NOT NULL DEFAULT 5,
  vit                INTEGER NOT NULL DEFAULT 5,
  cash               INTEGER NOT NULL DEFAULT 150,
  bank               INTEGER NOT NULL DEFAULT 0,     -- saugu nuo reidų
  rep                INTEGER NOT NULL DEFAULT 0,
  heat               INTEGER NOT NULL DEFAULT 0,     -- 0..100 %
  ap                 INTEGER NOT NULL DEFAULT 20,    -- energija
  scrap              INTEGER NOT NULL DEFAULT 0,
  trains             INTEGER NOT NULL DEFAULT 0,     -- treniruočių skaičius (kainos kreivei)
  bosses             TEXT    NOT NULL DEFAULT '[]',  -- JSON: įveiktų bosų id
  owns_bar           INTEGER NOT NULL DEFAULT 0,
  arena_level        INTEGER NOT NULL DEFAULT 0,     -- Nuosava Arena (0 = nenupirkta)
  arena_collected_at INTEGER,
  velvet_stage       INTEGER NOT NULL DEFAULT 0,     -- 0 = serija neaktyvi, 1..3
  crowned            INTEGER NOT NULL DEFAULT 0,
  jailed_until       INTEGER NOT NULL DEFAULT 0,     -- areštinė iki (ms), 0 = laisvas
  arrests            INTEGER NOT NULL DEFAULT 0,
  level              INTEGER NOT NULL DEFAULT 1,
  xp                 INTEGER NOT NULL DEFAULT 0,     -- XP dabartiniame lygyje
  stat_points        INTEGER NOT NULL DEFAULT 0,     -- nepaskirstyti stato taškai
  wins               INTEGER NOT NULL DEFAULT 0,
  losses             INTEGER NOT NULL DEFAULT 0,
  debug              INTEGER NOT NULL DEFAULT 0,     -- AI debug kovos loge
  ap_at              INTEGER NOT NULL,               -- tingus regen laikas (ms)
  heat_at            INTEGER NOT NULL,
  hp_at              INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS inventory (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  item_id   TEXT    NOT NULL,             -- GEAR.id
  level     INTEGER NOT NULL DEFAULT 0,   -- modų lygis
  equipped  INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS ix_inventory_user ON inventory(user_id);

CREATE TABLE IF NOT EXISTS consumables (
  user_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  item_id  TEXT    NOT NULL,              -- CONSUMABLES.id
  qty      INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, item_id)
);

CREATE TABLE IF NOT EXISTS battles (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  enemy_id    TEXT    NOT NULL,
  mode        TEXT    NOT NULL,           -- arena | bet | velvet | boss | ambush | champion
  status      TEXT    NOT NULL,           -- active | won | lost | draw
  state       TEXT    NOT NULL,           -- pilna variklio būsena (JSON)
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_battles_one_active ON battles(user_id) WHERE status = 'active';

CREATE TABLE IF NOT EXISTS missions (
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day          TEXT    NOT NULL,          -- YYYY-MM-DD
  template_id  TEXT    NOT NULL,
  progress     INTEGER NOT NULL DEFAULT 0,
  claimed      INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, day, template_id)
);

-- Planuoti apiplėšimai: pasiruošimas, eiga (stage -1 = nevyksta), atvėsimas
CREATE TABLE IF NOT EXISTS player_heists (
  user_id         INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  heist_id        TEXT    NOT NULL,
  preps           TEXT    NOT NULL DEFAULT '[]',
  stage           INTEGER NOT NULL DEFAULT -1,
  cooldown_until  INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, heist_id)
);

-- NPC pažintys: pasitikėjimas, užduočių grandinės eiga, paskutinio pokalbio diena
CREATE TABLE IF NOT EXISTS npc_rel (
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  npc_id      TEXT    NOT NULL,
  trust       INTEGER NOT NULL DEFAULT 0,
  talk_trust  INTEGER NOT NULL DEFAULT 0,
  step        INTEGER NOT NULL DEFAULT 0,
  accepted    INTEGER NOT NULL DEFAULT 0,
  progress    INTEGER NOT NULL DEFAULT 0,
  talked_day  TEXT    NOT NULL DEFAULT '',
  PRIMARY KEY (user_id, npc_id)
);

-- Žaidėjo gauja (viena) ir užimtos teritorijos (eilutė = valdoma)
CREATE TABLE IF NOT EXISTS gangs (
  user_id       INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  name          TEXT    NOT NULL,
  members       INTEGER NOT NULL DEFAULT 0,
  created_at    INTEGER NOT NULL,
  upkeep_at     INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS player_territories (
  user_id         INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  territory_id    TEXT    NOT NULL,
  fort            INTEGER NOT NULL DEFAULT 0,
  collected_at    INTEGER NOT NULL,
  next_attack_at  INTEGER NOT NULL,
  PRIMARY KEY (user_id, territory_id)
);

-- Dienos limitai (maistas, gėrimai, labdara) ir darbo vietų karjera
CREATE TABLE IF NOT EXISTS player_daily (
  user_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day      TEXT    NOT NULL,
  key      TEXT    NOT NULL,
  count    INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, day, key)
);
CREATE TABLE IF NOT EXISTS player_jobs (
  user_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  workplace_id  TEXT    NOT NULL,
  shifts        INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, workplace_id)
);

CREATE TABLE IF NOT EXISTS events (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  at       INTEGER NOT NULL,
  text     TEXT    NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_events_user ON events(user_id, id);

-- Vienkartiniai pranešimai ekrane (lygis, grobis, siužeto scenos, nauji rajonai)
CREATE TABLE IF NOT EXISTS player_fx (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  at       INTEGER NOT NULL,
  kind     TEXT    NOT NULL,
  data     TEXT    NOT NULL
);
