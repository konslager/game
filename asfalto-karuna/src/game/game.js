// ─── Žaidimo servisas: DB būsena + vietovių veiksmai ───────────────────────
// Kiekviena vietovė grąžina "options" – mygtukų sąrašą su kaina (AP/$/Heat/Scrap)
// ir sėkmės tikimybe. Tas pats sąrašas naudojamas ir UI, ir validacijai: ko nėra
// sąraše arba kas disabled – to įvykdyti negalima.
import { createBattle, resolveTurn, useConsumable, planIntent } from '../engine/combat.js';
import { createRng, randomSeed } from '../engine/rng.js';
import { readerPolicy } from '../engine/policies.js';
import { DISTRICTS, LOCATIONS, getDistrict, getLocation } from '../data/locations.js';
import { ENEMIES, AMBUSHERS, getEnemy, enemiesAt } from '../data/enemies.js';
import { activitiesAt } from '../data/activities.js';
import { HEISTS, getHeist, heistsAt } from '../data/heists.js';
import { RIVAL_GANGS, TERRITORIES, getRivalGang, getTerritory, territoriesIn } from '../data/gangs.js';
import { RECOVERY, WORKPLACES, CHARITY, SHADOW_LEVELS, getWorkplace } from '../data/life.js';
import { NPCS, getNpc, npcAt, PERK_TRUST, TALK_TRUST_CAP, MAX_TRUST, LINE_ORDER } from '../data/npcs.js';
import { GEAR, CONSUMABLES, UPGRADE, QUALITY, DROPS, getGear, getConsumable, itemBonus, sellPrice, scrapValue, qualityOf, invCapacity } from '../data/items.js';
import { MISSION_TEMPLATES } from '../data/missions.js';
import { STORY, EPILOGUE, DAILY_PRIZES, chapterOf } from '../data/story.js';
import { FEATURES, featuresOf, getFeature } from '../data/features.js';
import { hashPassword, verifyPassword, validateCredentials } from '../auth.js';
import { tx } from '../db.js';
import * as R from './economy.js';
import { migrate } from './migrate.js';

const winCache = new Map();

export class GameError extends Error {}
const fail = (msg) => { throw new GameError(msg); };
const fmtMin = (ms) => { const m = Math.ceil(ms / 60_000); return m >= 60 ? `${Math.floor(m / 60)} val. ${m % 60} min.` : `${m} min.`; };
const PLAYER_COLS = ['vardas', 'crime', 'crime_at', 'sleep_until', 'slept_at', 'exposed_until', 'hp', 'str', 'def', 'agi', 'vit', 'cash', 'bank', 'rep', 'heat', 'ap', 'scrap', 'trains', 'bosses', 'owns_bar',
  'arena_level', 'arena_collected_at', 'velvet_stage', 'crowned', 'jailed_until', 'arrests', 'level', 'xp', 'stat_points', 'wins', 'losses', 'debug', 'ap_at', 'heat_at', 'hp_at',
  'story_step', 'story_prog', 'login_day', 'login_streak'];
// Kas laikoma "perskaitytu" priešu: tavo veiksmas nugali jo veiksmą
const BEATS = { shield: 'attack', attack: 'heavy', heavy: 'shield' };

export class Game {
  constructor(db, { now = () => Date.now(), rng = null, allFeatures = false } = {}) {
    this.db = db;
    this.allFeatures = allFeatures; // testams / derinimui: visos sistemos atvertos iš karto
    this.now = now;
    this.rng = rng ?? createRng(randomSeed()); // ne-kovinis atsitiktinumas (sukimai, pasalos)
    migrate(db);
  }

  // ════════════════ Auth ════════════════
  register(username, password) {
    const err = validateCredentials(username, password);
    if (err) fail(err);
    if (this.db.prepare('SELECT 1 FROM users WHERE username = ?').get(username)) fail('Toks vardas jau užimtas');
    const { salt, hash } = hashPassword(password);
    const t = this.now();
    return tx(this.db, () => {
      const { lastInsertRowid: id } = this.db.prepare('INSERT INTO users (username, pass_hash, salt, created_at) VALUES (?, ?, ?, ?)').run(username, hash, salt, t);
      this.db.prepare(`INSERT INTO players (user_id, hp, str, def, agi, vit, cash, ap, ap_at, heat_at, hp_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)`)
        .run(id, R.maxHp(R.START.vit), R.START.str, R.START.def, R.START.agi, R.START.vit, R.START.cash, R.START.ap, t, t, t);
      this.event(Number(id), 'Atvykai į Skersgatvius. Asfaltas karštas, o tu – niekas. Kol kas.');
      this.db.prepare("UPDATE players SET features_seen = ',' WHERE user_id = ?").run(id);
      this.pushFx(Number(id), 'scene', this.sceneFx(0));
      return Number(id);
    });
  }

  login(username, password) {
    const u = this.db.prepare('SELECT * FROM users WHERE username = ?').get(username ?? '');
    if (!u || !verifyPassword(password ?? '', u.salt, u.pass_hash)) fail('Neteisingas vardas arba slaptažodis');
    return u.id;
  }

  // ════════════════ Žaidėjo būsena ════════════════
  getPlayer(userId) {
    const row = this.db.prepare('SELECT p.*, u.username FROM players p JOIN users u ON u.id = p.user_id WHERE p.user_id = ?').get(userId);
    if (!row) fail('Žaidėjas nerastas');
    const p = { ...row, bosses: JSON.parse(row.bosses) };
    this.applyTime(p);
    if (this.gangTick(p)) this.savePlayer(p);
    this.enrich(p);
    if (p.tier > (p.tier_seen ?? 1)) {
      for (let t = (p.tier_seen ?? 1) + 1; t <= p.tier; t++) {
        const d = DISTRICTS.find((x) => x.tier === t);
        this.pushFx(p.user_id, 'tier', { id: d.id, name: d.name, blurb: d.blurb, tier: t });
        this.event(p.user_id, `🗺 Atsivėrė naujas rajonas: ${d.name}!`);
      }
      this.db.prepare('UPDATE players SET tier_seen = ? WHERE user_id = ?').run(p.tier, p.user_id);
      p.tier_seen = p.tier;
    }
    const seen = new Set((p.features_seen ?? '').split(',').filter(Boolean));
    const fresh = FEATURES.filter((f) => p.features[f.id] && !seen.has(f.id));
    if (fresh.length && !this.allFeatures) {
      // seni žaidėjai (dar be šio lauko) – pažymim tyliai, kad nebūtų 9 langų iš karto
      if (p.features_seen) for (const f of fresh) this.pushFx(p.user_id, 'feature', { id: f.id, icon: f.icon, name: f.name, text: f.text, href: f.href });
      for (const f of fresh) seen.add(f.id);
      p.features_seen = `,${[...seen].join(',')},`;
      this.db.prepare('UPDATE players SET features_seen = ? WHERE user_id = ?').run(p.features_seen, p.user_id);
    } else if (!p.features_seen) {
      this.db.prepare("UPDATE players SET features_seen = ',' WHERE user_id = ?").run(p.user_id);
      p.features_seen = ',';
    }
    p.fx = this.pendingFx(p.user_id);
    if (p.fx.length) { const upTo = p.fx.at(-1).id; p.fxSeen = () => this.clearFx(p.user_id, upTo); }
    return p;
  }

  /** Tingus laiko apdorojimas: AP regen, Heat mažėjimas, HP regen. */
  applyTime(p) {
    const t = this.now();
    const inBattle = !!this.activeBattleRow(p.user_id);
    const tick = (field, atField, ms, apply) => {
      const n = Math.floor((t - p[atField]) / ms);
      if (n > 0) { apply(n); p[atField] += n * ms; }
    };
    tick('ap', 'ap_at', R.AP_REGEN_MS, (n) => { p.ap = Math.min(R.AP_MAX, p.ap + n); });
    if (p.ap >= R.AP_MAX) p.ap_at = t;
    tick('heat', 'heat_at', R.HEAT_DECAY_MS, (n) => { p.heat = Math.max(0, p.heat - n); });
    tick('crime', 'crime_at', R.SHADOW.decayMs, (n) => { p.crime = Math.max(0, p.crime - n); });
    tick('hp', 'hp_at', R.HP_REGEN_MS, (n) => {
      if (!inBattle) p.hp = Math.min(R.maxHp(p.vit), p.hp + Math.ceil(R.maxHp(p.vit) * 0.01) * n);
    });
    this.savePlayer(p);
  }

  enrich(p) {
    const gear = this.gearOf(p.user_id);
    const weapon = gear.find((g) => g.equipped && g.def.slot === 'weapon');
    const armor = gear.find((g) => g.equipped && g.def.slot === 'armor');
    p.maxHp = R.maxHp(p.vit);
    p.weaponBonus = weapon ? itemBonus(weapon.def, weapon.level, weapon.quality) : 0;
    p.armorBonus = armor ? itemBonus(armor.def, armor.level, armor.quality) : 0;
    p.totalDef = p.def + p.armorBonus;
    p.weapon = weapon ?? null;
    p.armor = armor ?? null;
    p.rank = R.rankOf(p.rep, !!p.crowned);
    p.heatLevel = R.heatLevel(p.heat);
    p.jailedMs = Math.max(0, p.jailed_until - this.now());
    p.sleepMs = Math.max(0, p.sleep_until - this.now());
    p.exposedMs = Math.max(0, p.exposed_until - this.now());
    p.cover = p.exposedMs > 0 ? 0 : R.SHADOW.cover(p.vardas);

    p.shadow = [...SHADOW_LEVELS].reverse().find((l) => p.crime >= l.min);
    p.lvlFrom = R.repForLevel(p.level);
    p.lvlNext = p.level >= R.MAX_LEVEL ? p.lvlFrom : R.repForLevel(p.level + 1);
    // HP regen ne kovoje: +1% MaxHP kas 2 min – kiek liko laukti
    p.hpRegen = Math.ceil(p.maxHp * 0.01);
    const sinceTick = Math.max(0, this.now() - p.hp_at);
    const minsTo = (target) => (p.hp >= target ? 0
      : Math.ceil((Math.ceil((target - p.hp) / p.hpRegen) * R.HP_REGEN_MS - sinceTick) / 60_000));
    p.hpFullMin = minsTo(p.maxHp);
    p.hpFightMin = minsTo(Math.ceil(p.maxHp * R.MIN_FIGHT_HP));
    p.tier = Math.max(...DISTRICTS.filter((d) => this.districtLock(p, d) === null).map((d) => d.tier));
    p.features = this.allFeatures ? Object.fromEntries(FEATURES.map((f) => [f.id, true])) : featuresOf(p.story_step ?? 0, p.tier);
    p.exposeRisk = p.exposedMs > 0 || !p.features.shadow ? 0 : R.SHADOW.exposeRisk(p.crime, p.vardas);
    return p;
  }

  /** Sistema dar neatsivėrusi → aiški klaida (apsauga nuo tiesioginių nuorodų). */
  requireFeature(p, id) {
    if (p.features?.[id]) return;
    const f = getFeature(id);
    fail(`${f.icon} ${f.name} dar neatsivėrė – sek siužetą („Kelias į Karūną“ žemėlapyje).`);
  }

  savePlayer(p) {
    this.syncLevel(p);
    const vals = PLAYER_COLS.map((c) => (c === 'bosses' ? JSON.stringify(p.bosses) : p[c]));
    this.db.prepare(`UPDATE players SET ${PLAYER_COLS.map((c) => `${c} = ?`).join(', ')} WHERE user_id = ?`).run(...vals, p.user_id);
  }

  event(userId, text) {
    this.db.prepare('INSERT INTO events (user_id, at, text) VALUES (?, ?, ?)').run(userId, this.now(), text);
  }
  events(userId, limit = 8) {
    return this.db.prepare('SELECT * FROM events WHERE user_id = ? ORDER BY id DESC LIMIT ?').all(userId, limit);
  }

  gearOf(userId) {
    return this.db.prepare('SELECT * FROM inventory WHERE user_id = ? ORDER BY equipped DESC, id').all(userId)
      .map((r) => ({ ...r, def: getGear(r.item_id), q: qualityOf(r.quality) }));
  }
  consumablesOf(userId) {
    return this.db.prepare('SELECT * FROM consumables WHERE user_id = ? AND qty > 0').all(userId)
      .map((r) => ({ ...r, def: getConsumable(r.item_id) }));
  }

  // ── Resursų pokyčiai ──
  pay(p, { ap = 0, cash = 0, scrap = 0 }) {
    if (p.ap < ap) fail(`Trūksta energijos: reikia ${ap} AP`);
    if (p.cash < cash) fail(`Trūksta pinigų: reikia $${cash}`);
    if (p.scrap < scrap) fail(`Trūksta Scrap: reikia ${scrap}`);
    if (ap && p.ap >= R.AP_MAX) p.ap_at = this.now();
    p.ap -= ap; p.cash -= cash; p.scrap -= scrap;
  }

  earn(p, cash) {
    p.cash += cash;
    if (cash > 0) this.bumpMission(p, 'earn', cash);
  }

  /** Lygis = f(Rep). Pakilus – 2 stato taškai už lygį ir pranešimas. Lygis niekada nemažėja. */
  syncLevel(p) {
    const target = Math.max(p.level, R.levelForRep(p.rep));
    if (target <= p.level) return 0;
    const ups = target - p.level;
    p.level = target;
    p.stat_points += ups * R.STAT_POINTS_PER_LEVEL;
    this.event(p.user_id, `⬆ LYGIS ${p.level}! +${ups * R.STAT_POINTS_PER_LEVEL} stato taškai (Veikėjas).`);
    this.pushFx(p.user_id, 'levelup', { level: p.level, points: p.stat_points, maxHp: R.maxHp(p.vit) });
    return ups;
  }
  /** Suderinamumui: anksčiau XP; dabar tik perskaičiuoja lygį iš Rep. */
  gainXp(p) { return this.syncLevel(p); }

  spendStatPoint(userId, stat) {
    if (!(stat in R.TRAIN_STATS)) fail('Tokio stato nėra');
    return tx(this.db, () => {
      const p = this.getPlayer(userId);
      if (p.stat_points <= 0) fail('Neturi laisvų stato taškų');
      if (this.activeBattleRow(userId)) fail('Kovos metu statų keisti negalima');
      p[stat] += 1;
      p.stat_points -= 1;
      if (stat === 'vit') p.hp += 10;
      this.savePlayer(p);
      return { msg: `${R.TRAIN_STATS[stat]} → ${p[stat]}` };
    });
  }

  /** Heat pokytis. Pasiekus 100% – REIDAS. Grąžina reido info arba null. */
  changeHeat(p, delta) {
    p.heat = Math.max(0, Math.min(100, p.heat + delta));
    if (p.heat < 100) return null;
    const lost = Math.floor(p.cash * R.RAID.cashLoss);
    p.cash -= lost;
    p.ap = 0;
    p.ap_at = this.now();
    p.heat = R.RAID.heatAfter;
    this.event(p.user_id, `🚨 REIDAS! Policija konfiskavo $${lost}, AP = 0, Heat → ${R.RAID.heatAfter}%.`);
    return { lost };
  }

  // ════════════════ Navigacija / užraktai ════════════════
  /** null = atrakinta, kitaip – priežastis tekstu. */
  districtLock(p, d) {
    if (!d.unlock) return null;
    const needRep = p.rep < d.unlock.rep;
    const needBoss = !p.bosses.includes(d.unlock.boss);
    if (!needRep && !needBoss) return null;
    const boss = getEnemy(d.unlock.boss);
    const parts = [];
    if (needRep) parts.push(`${d.unlock.rep} Rep (turi ${p.rep})`);
    if (needBoss) parts.push(`įveikti bosą „${boss.name}“`);
    return `Reikia ${parts.join(' ir ')}`;
  }

  locationLock(p, loc) {
    const dLock = this.districtLock(p, getDistrict(loc.district));
    if (dLock) return dLock;
    if (loc.legal && R.legalBlocked(p.heat)) return `Per karšta: Heat ${p.heat}% ≥ 70% – legalios vietovės uždarytos`;
    if (loc.legal && p.exposedMs > 0) return `Po skandalo legalios vietos tavęs nepriima (dar ${Math.ceil(p.exposedMs / 60_000)} min.)`;
    return null;
  }

  /** Matomi rajonai: atrakinti + VIENAS kitas (tik pavadinimas ir sąlyga). Toliau – nerodoma. */
  visibleDistricts(p) {
    return DISTRICTS.filter((d) => d.tier <= p.tier + 1);
  }
  isVisible(p, districtId) {
    return this.visibleDistricts(p).some((d) => d.id === districtId);
  }

  /** Kovų / sukimų sąrašai meniu ekranams – tik atrakintos vietovės. */
  sections(p, types, { hideBetRows = false } = {}) {
    return LOCATIONS.filter((l) => types.includes(l.type) && this.districtLock(p, getDistrict(l.district)) === null)
      .map((loc) => {
        const lock = this.locationLock(p, loc);
        const opts = lock ? [] : this.options(p, loc).filter((o) => !(hideBetRows && o.betRow));
        return { loc, lock, opts, more: loc.type === 'betArena' };
      });
  }

  mapView(p) {
    return this.visibleDistricts(p).map((d) => ({
      ...d,
      lock: this.districtLock(p, d),
      locations: this.districtLock(p, d) ? [] : LOCATIONS.filter((l) => l.district === d.id).map((l) => ({ ...l, lock: this.locationLock(p, l) })),
    }));
  }

  // ════════════════ Vietovių mygtukai ════════════════
  /**
   * Option: { key, group, label, sub, cost: {ap, cash, scrap, heat}, gain, chance, disabled, reason, run }
   */
  options(p, loc) {
    const lock = this.locationLock(p, loc);
    const active = this.activeBattleRow(p.user_id);
    const opts = (this[`opts_${loc.type}`]?.(p, loc) ?? []).map((o) => ({ cost: {}, ...o }));
    return this.validate(p, opts, lock, active);
  }

  /** Bendra mygtukų patikra (kaina, areštinė, aktyvi kova, HP) – ta pati vietovėms ir apiplėšimams. */
  validate(p, opts, lock = null, active = this.activeBattleRow(p.user_id)) {
    for (const o of opts) {
      if (o.disabled) continue;
      const c = o.cost;
      if (lock) o.reason = lock;
      else if (active) o.reason = 'Pirma užbaik aktyvią kovą';
      else if (p.jailedMs > 0) o.reason = `Esi areštinėje dar ${Math.ceil(p.jailedMs / 60_000)} min. – sumokėk užstatą arba palauk`;
      else if (p.sleepMs > 0) o.reason = `Miegi dar ${Math.ceil(p.sleepMs / 60_000)} min.`;
      else if (c.ap && p.ap < c.ap) o.reason = `Trūksta AP (${p.ap}/${c.ap})`;
      else if (c.cash && p.cash < c.cash) o.reason = `Trūksta $ (${p.cash}/${c.cash})`;
      else if (c.scrap && p.scrap < c.scrap) o.reason = `Trūksta Scrap (${p.scrap}/${c.scrap})`;
      else if (o.fight && !o.noHpCheck && p.hp < p.maxHp * R.MIN_FIGHT_HP) o.reason = `Per mažai HP kovai (reikia ≥${Math.ceil(p.maxHp * R.MIN_FIGHT_HP)}) – palauk ~${p.hpFightMin} min. arba užsuk į kliniką`;
      o.disabled = !!o.reason;
    }
    return opts;
  }

  perform(userId, locId, key) {
    const loc = getLocation(locId) ?? fail('Tokios vietovės nėra');
    return tx(this.db, () => {
      const p = this.getPlayer(userId);
      const opt = this.options(p, loc).find((o) => o.key === key) ?? fail('Toks veiksmas negalimas');
      if (opt.disabled) fail(opt.reason ?? 'Negalima');
      if (opt.cost.ap || opt.cost.cash || opt.cost.scrap) this.pay(p, opt.cost);
      const result = opt.run(p) ?? {};
      this.savePlayer(p);
      return { ok: true, ...result };
    });
  }

  // ── Arenos ──
  fightOption(p, loc, enemy, extra = {}) {
    const beaten = p.bosses.includes(enemy.id);
    return {
      key: `fight:${enemy.id}${extra.keySuffix ?? ''}`,
      group: enemy.boss ? 'Bosas' : 'Kovos',
      label: `${enemy.boss ? '☠ ' : ''}${enemy.name}`,
      sub: `${enemy.blurb ?? ''} HP ${enemy.maxHp} · STR ${enemy.str} · DEF ${enemy.def}${enemy.traits.length ? ' · bruožai: ' + enemy.traits.length : ''}${beaten ? ' · jau įveiktas' : ''}`,
      cost: { ap: extra.ap ?? loc.apCost },
      gain: extra.gain ?? `+$${enemy.reward.cash} · +${enemy.reward.rep} Rep`,
      chance: this.estimateWin(p, enemy),
      fight: true,
      run: (pl) => this.startBattle(pl, enemy, extra.mode ?? (enemy.boss ? 'boss' : 'arena'), extra.meta ?? {}),
    };
  }

  /** Po kovos: „Dar kartą“ (tas pats priešas) ir „Kitas priešas“ (laimėjus) – tos pačios arenos mygtukai su ta pačia patikra. */
  nextFights(p, battle) {
    if (battle.status === 'active') return [];
    const loc = getLocation(battle.meta.arena ?? '');
    if (!loc || !['arena', 'betArena', 'survivalArena', 'championArena'].includes(loc.type)) return [];
    if (['heist', 'territory', 'ambush'].includes(battle.meta.mode)) return [];
    const opts = this.options(p, loc).filter((o) => o.fight);
    const enemyOf = (o) => getEnemy(o.key.split(':')[1]);
    const tag = (o, kind, title) => (o ? { ...o, kind, title, enemy: enemyOf(o) ?? null, loc: loc.id } : null);
    if (loc.type === 'survivalArena') {
      const cont = opts.find((o) => o.key.endsWith(':cont'));
      if (cont) return [tag(cont, 'next', `Kita serijos kova (${p.velvet_stage}/3)`)];
      const series = opts.find((o) => o.key === 'series');
      return series && battle.meta.mode === 'velvet' ? [{ ...series, kind: 'again', title: 'Nauja serija', enemy: null, loc: loc.id }] : [];
    }
    const sfx = loc.type === 'betArena' ? `:${battle.meta.bet ?? 0}` : '';
    const pick = (eid) => opts.find((o) => o.key === `fight:${eid}${sfx}`) ?? (sfx ? opts.find((o) => o.key === `fight:${eid}:0`) : null);
    const out = [tag(pick(battle.meta.enemyId), 'again', 'Dar kartą')];
    if (battle.status === 'won') {
      const list = enemiesAt(loc.id).filter((e) => !e.series);
      const nxt = list[list.findIndex((e) => e.id === battle.meta.enemyId) + 1];
      if (nxt && (!nxt.boss || !p.bosses.includes(nxt.id))) out.push(tag(pick(nxt.id), 'next', nxt.boss ? 'Iššūkis bosui' : 'Kitas priešas'));
    }
    return out.filter(Boolean);
  }

  opts_arena(p, loc) {
    return enemiesAt(loc.id).map((e) => this.fightOption(p, loc, e));
  }

  opts_betArena(p, loc) {
    const out = [];
    for (const e of enemiesAt(loc.id)) {
      for (const bet of R.BET_OPTIONS) {
        if (bet > 0 && bet > Math.max(p.cash, 50)) continue;
        const o = this.fightOption(p, loc, e, {
          keySuffix: `:${bet}`, mode: e.boss ? 'boss' : 'bet', meta: { bet, odds: e.odds },
          gain: bet ? `statymas $${bet} × ${e.odds} = $${Math.round(bet * e.odds)} (+$${e.reward.cash}, +${e.reward.rep} Rep)` : `+$${e.reward.cash} · +${e.reward.rep} Rep (be statymo)`,
        });
        o.cost = { ap: loc.apCost, cash: bet };
        o.label = bet ? `${o.label} · statau $${bet}` : o.label;
        o.betRow = bet > 0;
        out.push(o);
      }
    }
    return out;
  }

  opts_survivalArena(p, loc) {
    const series = ENEMIES.filter((e) => e.arena === loc.id && e.series).sort((a, b) => a.series - b.series);
    const out = [];
    if (p.velvet_stage > 0) {
      const next = series[p.velvet_stage - 1];
      out.push(this.fightOption(p, loc, next, {
        ap: 0, mode: 'velvet', meta: { stage: p.velvet_stage }, keySuffix: ':cont',
        gain: `kova ${p.velvet_stage}/${R.VELVET.series} · +$${next.reward.cash} · +${next.reward.rep} Rep`,
      }));
      out.at(-1).group = 'Išlikimo serija (aktyvi)';
      out.at(-1).noHpCheck = true; // serijoje gydytis negalima, todėl HP slenkstis netaikomas
      out.push({ key: 'forfeit', group: 'Išlikimo serija (aktyvi)', label: 'Pasiduoti (serija baigiasi)', sub: 'Uždirbti pinigai lieka.', run: (pl) => { pl.velvet_stage = 0; return { msg: 'Pasidavei. Serija baigta.' }; } });
    } else {
      const total = series.reduce((s, e) => s + e.reward.cash, 0) + R.VELVET.bonus.cash;
      out.push({
        key: 'series', group: 'Išlikimo serija', label: `Pradėti 3 kovų seriją`,
        sub: `${series.map((e) => e.name).join(' → ')}. Tarp kovų atsistato tik ${R.VELVET.healBetween * 100}% HP.`,
        cost: { ap: loc.apCost }, gain: `iki $${total} · bonusas +${R.VELVET.bonus.rep} Rep`,
        chance: series.reduce((acc, e) => acc * this.estimateWin(p, e), 1), fight: true,
        run: (pl) => { pl.velvet_stage = 1; return this.startBattle(pl, series[0], 'velvet', { stage: 1 }); },
      });
    }
    for (const b of ENEMIES.filter((e) => e.arena === loc.id && e.boss)) out.push(this.fightOption(p, loc, b, { ap: 4 }));
    return out;
  }

  opts_championArena(p, loc) {
    return enemiesAt(loc.id).map((e) => this.fightOption(p, loc, e, e.boss ? { gain: `+$${e.reward.cash} · +${e.reward.rep} Rep · 👑 KARŪNA` } : {}));
  }

  // ── Sukimai / kontraktai / įtaka ──
  activityOption(p, a) {
    const chance = Math.min(0.95, R.successChance(a, p) + this.npcPerk(p.user_id, 'hustle', a.location)
      + (this.districtControlled(p.user_id, getLocation(a.location).district) ? R.GANG.districtBonus.hustle : 0));
    const fmtHeat = (h) => (h > 0 ? `+${h}` : `${h}`);
    return {
      key: `do:${a.id}`,
      group: a.legal ? 'Kontraktai' : 'Sukimai',
      label: a.name,
      arrest: a.legal ? 0 : R.arrestChance(p.heat + a.heat.fail) * (1 - p.cover),
      expose: a.legal || !p.features?.shadow ? 0 : R.SHADOW.exposeRisk(p.crime + R.SHADOW.gain.hustle, p.vardas) * (p.exposedMs > 0 ? 0 : 1),
      jailMin: R.JAIL.minutes(getDistrict(getLocation(a.location).district).tier),
      sub: `Rizika: ${a.risk}. Nesėkmė: ${a.fail.fine[1] ? `bauda $${a.fail.fine[0]}–${a.fail.fine[1]}` : ''}${a.fail.fine[1] && a.fail.hp[1] ? ', ' : ''}${a.fail.hp[1] ? `-${a.fail.hp[0]}–${a.fail.hp[1]} HP` : ''}, Heat ${fmtHeat(a.heat.fail)}%.${!a.legal && R.ambushChance(p.heat + a.heat.success) ? ' ⚠ 20% pasala!' : ''}`,
      cost: { ap: a.ap, heat: a.legal ? a.heat.success : this.crimeHeat(p, a.heat.success) },
      gain: `$${a.reward.cash[0]}–${a.reward.cash[1]} · +${a.reward.rep} Rep${a.reward.scrap ? ` · ${a.reward.scrap[0]}–${a.reward.scrap[1]} Scrap` : ''}`,
      chance,
      run: (pl) => this.doActivity(pl, a, chance),
    };
  }

  doActivity(p, a, chance) {
    const rng = this.rng;
    const ok = rng() < chance;
    let msg;
    if (ok) {
      const cash = rng.int(...a.reward.cash);
      const scrap = a.reward.scrap ? rng.int(...a.reward.scrap) : 0;
      this.earn(p, cash);
      p.rep += a.reward.rep;
      p.scrap += scrap;
      this.gainXp(p);
      msg = `✔ ${a.name}: +$${cash}, +${a.reward.rep} Rep${scrap ? `, +${scrap} Scrap` : ''}, Heat ${a.heat.success > 0 ? '+' : ''}${a.heat.success}%`;
      this.bumpMission(p, a.legal ? 'contract' : 'hustle_success', 1);
      if (scrap) this.bumpMission(p, 'scrap', scrap);
    } else {
      const fine = Math.min(p.cash, rng.int(...a.fail.fine));
      const hp = rng.int(...a.fail.hp);
      p.cash -= fine;
      p.hp = Math.max(1, p.hp - hp);
      msg = `✘ ${a.name} nepavyko${fine ? `: bauda $${fine}` : ''}${hp ? `, -${hp} HP` : ''}, Heat ${a.heat.fail > 0 ? '+' : ''}${a.heat.fail}%`;
    }
    this.event(p.user_id, msg);
    const raid = this.changeHeat(p, a.legal ? (ok ? a.heat.success : a.heat.fail) : this.crimeHeat(p, ok ? a.heat.success : a.heat.fail));
    if (a.legal) { if (ok) this.gainVardas(p, R.SHADOW.contractVardas); }
    else msg += this.crimeAct(p, ok ? R.SHADOW.gain.hustle : R.SHADOW.gain.hustleFail);
    if (!ok && !raid && !a.legal && rng() < R.arrestChance(p.heat) * (1 - p.cover)) {
      const tier = getDistrict(getLocation(a.location).district).tier;
      const min = R.JAIL.minutes(tier);
      p.jailed_until = this.now() + min * 60_000;
      p.arrests += 1;
      p.heat = Math.max(0, p.heat - R.JAIL.heatDrop);
      this.event(p.user_id, `🚔 AREŠTAS! ${min} min. areštinėje. Heat -${R.JAIL.heatDrop}%.`);
      return { msg: `${msg}. 🚔 AREŠTAS: ${min} min. areštinėje.`, ok, redirect: '/jail' };
    }
    if (raid) return { msg: `${msg}. 🚨 REIDAS! -$${raid.lost}, AP = 0.`, ok };
    if (!a.legal && rng() < R.ambushChance(p.heat)) {
      const amb = AMBUSHERS[p.tier];
      this.event(p.user_id, `⚠ Pasala! ${amb.name} užkirto kelią.`);
      this.startBattle(p, amb, 'ambush', {});
      return { msg: `${msg}. ⚠ PASALA!`, redirect: '/battle', ok };
    }
    return { msg, ok };
  }

  opts_hustle(p, loc) { return activitiesAt(loc.id).map((a) => this.activityOption(p, a)); }
  opts_contracts(p, loc) { return activitiesAt(loc.id).map((a) => this.activityOption(p, a)); }

  opts_council(p, loc) {
    const bribe = R.bribeCost(p.heat);
    return [
      {
        key: 'bribe', group: 'Kyšiai', label: 'Kyšis – Heat nulinimas', sub: `Heat ${p.heat}% → 0%. Kaina auga su Heat ($40 už 1%).`,
        cost: { ap: bribe.ap, cash: bribe.cash, heat: -p.heat }, chance: 1,
        disabled: p.heat === 0, reason: p.heat === 0 ? 'Heat jau 0%' : null,
        run: (pl) => { pl.heat = 0; pl.heat_at = this.now(); this.event(pl.user_id, `Taryba „pamiršo“ tavo bylą. Heat 0%.`); return { msg: 'Heat nulintas.' }; },
      },
      ...activitiesAt(loc.id).map((a) => ({ ...this.activityOption(p, a), group: 'Įtakos veiklos' })),
    ];
  }

  // ── Klinika ──
  opts_clinic(p) {
    const missing = p.maxHp - p.hp;
    const disc = 1 - this.npcPerk(p.user_id, 'clinic');
    const partial0 = R.clinicPartial(p.heat);
    const partial = { ...partial0, cash: Math.round(partial0.cash * disc) };
    const full = Math.round(R.clinicFull(missing, p.heat) * disc);
    const note = R.healPriceMult(p.heat) > 1 ? ' (Heat ≥40%: +25% kaina)' : '';
    const heist = this.activeHeist(p.user_id);
    const series = p.velvet_stage > 0 || !!heist;
    const full_ = missing === 0 || series;
    const why = heist ? 'Vyksta apiplėšimas – gydytis negalima' : series ? 'Vyksta Velvet serija – gydytis negalima' : 'HP pilnas';
    return [
      { key: 'partial', group: 'Gydymas', label: `Sutvarstyti (+${partial.hp} HP)`, sub: `Greitai ir pigiai${note}.`, cost: { cash: partial.cash }, chance: 1, gain: `+${Math.min(partial.hp, missing)} HP`,
        disabled: full_, reason: full_ ? why : null, run: (pl) => { pl.hp = Math.min(pl.maxHp, pl.hp + partial.hp); return { msg: `Sutvarstė. HP ${pl.hp}/${pl.maxHp}` }; } },
      { key: 'full', group: 'Gydymas', label: 'Pilnas atstatymas', sub: `Visas HP${note}.`, cost: { cash: full }, chance: 1, gain: `+${missing} HP`,
        disabled: full_, reason: full_ ? why : null, run: (pl) => { pl.hp = pl.maxHp; return { msg: 'Kaip naujas.' }; } },
    ];
  }

  // ── Parduotuvės ──
  buyGearOption(p, g, loc = null) {
    const price = Math.round(g.price * (1 - (loc ? this.npcPerk(p.user_id, 'shop', loc.id) : 0)));
    return {
      key: `buy:${g.id}`, group: g.slot === 'weapon' ? 'Ginklai' : 'Šarvai', label: g.name,
      sub: `${g.slot === 'weapon' ? `+${g.bonus} WeaponBonus` : `+${g.bonus} DEF`} · Tier ${g.tier}`,
      cost: { cash: price }, chance: 1,
      disabled: g.tier > p.tier || this.invFull(p), reason: g.tier > p.tier ? `Reikia Tier ${g.tier}` : this.invFull(p) ? 'Inventorius pilnas – išardyk ar parduok ką nors' : null,
      run: (pl) => {
        this.db.prepare('INSERT INTO inventory (user_id, item_id) VALUES (?, ?)').run(pl.user_id, g.id);
        return { msg: `Nusipirkai: ${g.name}. Užsidėk per „Veikėjas“.` };
      },
    };
  }

  opts_pawnshop(p, loc) {
    const buy = GEAR.filter((g) => g.shop === loc.id).map((g) => this.buyGearOption(p, g, loc));
    const sell = this.gearOf(p.user_id).filter((it) => !it.locked).map((it) => ({
      key: `sell:${it.id}`, group: 'Parduoti', label: `Parduoti ${this.itemName(it)}`,
      sub: it.equipped ? 'Šiuo metu užsidėtas' : '', gain: `+$${sellPrice(it.def, it.level, it.quality)}`, chance: 1,
      run: (pl) => {
        this.db.prepare('DELETE FROM inventory WHERE id = ?').run(it.id);
        this.earn(pl, sellPrice(it.def, it.level, it.quality));
        return { msg: `Pardavei ${it.def.name}.` };
      },
    }));
    return [...buy, ...sell];
  }

  opts_blackMarket(p, loc) {
    const cons = CONSUMABLES.map((c) => ({
      key: `buyc:${c.id}`, group: 'Kovos consumable', label: c.name, sub: `${c.desc} · turi: ${this.consumablesOf(p.user_id).find((x) => x.item_id === c.id)?.qty ?? 0}`,
      cost: { cash: c.price }, chance: 1,
      run: (pl) => {
        this.db.prepare('INSERT INTO consumables (user_id, item_id, qty) VALUES (?, ?, 1) ON CONFLICT(user_id, item_id) DO UPDATE SET qty = qty + 1').run(pl.user_id, c.id);
        return { msg: `Nusipirkai: ${c.name}.` };
      },
    }));
    const gear = GEAR.filter((g) => g.shop === loc.id).map((g) => this.buyGearOption(p, g, loc));
    const dismantle = this.gearOf(p.user_id).filter((it) => !it.equipped && !it.locked).map((it) => this.dismantleOption(it, 'Išardyti į Scrap'));
    return [...cons, ...gear, ...dismantle];
  }

  opts_gym(p) {
    const c0 = R.trainCost(p.trains);
    const c = { ...c0, cash: Math.round(c0.cash * (1 - this.npcPerk(p.user_id, 'train'))) };
    return Object.entries(R.TRAIN_STATS).map(([stat, label]) => ({
      key: `train:${stat}`, group: 'Treniruotės', label: `${label}: ${p[stat]} → ${p[stat] + 1}`,
      sub: stat === 'vit' ? `MaxHP ${p.maxHp} → ${R.maxHp(p.vit + 1)}` : stat === 'agi' ? 'Kritinis smūgis +1%, sukimų sėkmė +0.5%' : stat === 'str' ? 'Žala +1' : 'Gaunama žala -0.6',
      cost: { ap: c.ap, cash: c.cash }, chance: 1,
      run: (pl) => {
        pl[stat] += 1; pl.trains += 1;
        if (stat === 'vit') pl.hp += 10;
        this.bumpMission(pl, 'train', 1);
        return { msg: `${label} pakilo iki ${pl[stat]}.` };
      },
    }));
  }

  opts_bar(p) {
    if (!p.owns_bar) {
      return [{ key: 'buybar', group: 'Nuosavybė', label: 'Nupirkti barą', sub: 'Atrakina legalią priedangą (Heat mažinimą).', cost: { cash: R.BAR.price }, chance: 1,
        run: (pl) => { pl.owns_bar = 1; this.event(pl.user_id, '🥃 Nusipirkai Klubo barą. Dabar turi legalią priedangą.'); return { msg: 'Baras tavo!' }; } }];
    }
    return [{ key: 'cover', group: 'Legali priedanga', label: `„Švari“ apyvarta (-${R.BAR.coverHeat}% Heat)`, sub: 'Sąskaitos, kvitai, viskas tvarkinga.',
      cost: { ap: R.BAR.coverAp, cash: R.BAR.coverCash, heat: -Math.min(p.heat, R.BAR.coverHeat) }, chance: 1,
      disabled: p.heat === 0, reason: p.heat === 0 ? 'Heat jau 0%' : null,
      run: (pl) => { this.changeHeat(pl, -R.BAR.coverHeat); return { msg: `Heat sumažėjo iki ${pl.heat}%.` }; } }];
  }

  opts_modShop(p) {
    return this.gearOf(p.user_id).map((it) => this.upgradeOption(it, UPGRADE.maxLevel, 'Tobulinimas'));
  }

  ownArenaPending(p) {
    if (!p.arena_level) return 0;
    const hours = Math.min(R.OWN_ARENA.capHours, (this.now() - p.arena_collected_at) / 3600_000);
    return Math.floor(hours * R.OWN_ARENA.incomePerHour(p.arena_level));
  }

  opts_ownArena(p) {
    const out = [];
    if (p.arena_level > 0) {
      const pending = this.ownArenaPending(p);
      out.push({ key: 'collect', group: 'Pajamos', label: `Surinkti pajamas`, sub: `$${R.OWN_ARENA.incomePerHour(p.arena_level)}/val., kaupiasi iki ${R.OWN_ARENA.capHours} val.`,
        gain: `+$${pending}`, chance: 1, disabled: pending <= 0, reason: pending <= 0 ? 'Dar nesukaupta' : null,
        run: (pl) => { this.earn(pl, pending); pl.arena_collected_at = this.now(); return { msg: `Surinkai $${pending}.` }; } });
    }
    if (p.arena_level < R.OWN_ARENA.maxLevel) {
      const lvl = p.arena_level;
      out.push({ key: 'arena-up', group: 'Nuosavybė', label: lvl ? `Plėsti areną (lygis ${lvl + 1})` : 'Nupirkti areną',
        sub: `Pajamos → $${R.OWN_ARENA.incomePerHour(lvl + 1)}/val.`, cost: { cash: R.OWN_ARENA.price(lvl) }, chance: 1,
        run: (pl) => {
          if (pl.arena_level > 0) this.earn(pl, this.ownArenaPending(pl));
          pl.arena_level += 1; pl.arena_collected_at = this.now();
          return { msg: `Arenos lygis ${pl.arena_level}.` };
        } });
    }
    return out;
  }

  opts_bank(p) {
    const out = [];
    for (const amt of [100, 1000, 'all']) {
      const a = amt === 'all' ? p.cash : amt;
      const fee = Math.ceil(a * R.BANK.depositFee);
      out.push({ key: `dep:${amt}`, group: 'Įnešti', label: `Įnešti ${amt === 'all' ? `viską ($${a})` : `$${a}`}`, sub: `Mokestis 5% ($${fee}). Bankas saugo nuo reidų.`,
        cost: { cash: a }, gain: `+$${a - fee} banke`, chance: 1, disabled: a <= 0, reason: a <= 0 ? 'Nėra grynųjų' : null,
        run: (pl) => { pl.bank += a - fee; return { msg: `Įnešei $${a - fee}.` }; } });
    }
    for (const amt of [100, 1000, 'all']) {
      const a = amt === 'all' ? p.bank : amt;
      const short = a <= 0 || p.bank < a;
      out.push({ key: `wd:${amt}`, group: 'Išimti', label: `Išimti ${amt === 'all' ? `viską ($${a})` : `$${a}`}`, gain: `+$${a}`, chance: 1,
        disabled: short, reason: short ? 'Banke per mažai' : null, run: (pl) => { pl.bank -= a; pl.cash += a; return { msg: `Išėmei $${a}.` }; } });
    }
    return out;
  }

  // ════════════════ Veikėjas ════════════════
  equip(userId, invId) {
    return tx(this.db, () => {
      if (this.activeBattleRow(userId)) fail('Kovos metu persirengti negalima');
      const it = this.db.prepare('SELECT * FROM inventory WHERE id = ? AND user_id = ?').get(invId, userId) ?? fail('Daiktas nerastas');
      const slot = getGear(it.item_id).slot;
      for (const other of this.gearOf(userId)) if (other.def.slot === slot) this.db.prepare('UPDATE inventory SET equipped = 0 WHERE id = ?').run(other.id);
      this.db.prepare('UPDATE inventory SET equipped = ? WHERE id = ?').run(it.equipped ? 0 : 1, it.id);
      return { msg: it.equipped ? 'Nusiėmei.' : 'Užsidėjai.' };
    });
  }

  jailInfo(p) {
    if (p.jailedMs <= 0) return null;
    return { minutes: Math.ceil(p.jailedMs / 60_000), bail: R.bailCost(p.tier, p.heat) };
  }

  bail(userId) {
    return tx(this.db, () => {
      const p = this.getPlayer(userId);
      const j = this.jailInfo(p) ?? fail('Tu ne areštinėje');
      this.pay(p, { cash: j.bail });
      p.jailed_until = 0;
      this.event(p.user_id, `Sumokėjai $${j.bail} užstatą ir išėjai į laisvę.`);
      this.savePlayer(p);
      return { msg: `Laisvas. Užstatas $${j.bail}.` };
    });
  }

  toggleDebug(userId) {
    const p = this.getPlayer(userId);
    p.debug = p.debug ? 0 : 1;
    this.savePlayer(p);
  }

  // ════════════════ Kovos ════════════════
  activeBattleRow(userId) {
    return this.db.prepare("SELECT * FROM battles WHERE user_id = ? AND status = 'active'").get(userId) ?? null;
  }
  lastBattleRow(userId) {
    return this.db.prepare('SELECT * FROM battles WHERE user_id = ? ORDER BY id DESC LIMIT 1').get(userId) ?? null;
  }

  playerFighter(p) {
    return { name: p.username, maxHp: p.maxHp, hp: p.hp, str: p.str, def: p.totalDef, agi: p.agi, weaponBonus: p.weaponBonus };
  }

  /** Laimėjimo tikimybės įvertis UI: Monte Carlo, žaidėjo pusę valdo "protingas" AI profilis. */
  estimateWin(p, enemy, runs = 40) {
    const f = this.playerFighter({ ...p, hp: p.maxHp });
    const key = `${enemy.id}|${enemy.maxHp}|${f.maxHp}|${f.str}|${f.def}|${f.agi}|${f.weaponBonus}`;
    if (winCache.has(key)) return winCache.get(key);
    let wins = 0;
    for (let i = 0; i < runs; i++) {
      let b = planIntent(createBattle({ player: f, enemy, seed: 1000 + i }));
      const prng = createRng(77 + i);
      while (b.status === 'active') b = resolveTurn(b, readerPolicy(b, prng));
      if (b.status === 'won') wins++;
    }
    if (winCache.size > 5000) winCache.clear();
    winCache.set(key, wins / runs);
    return wins / runs;
  }

  startBattle(p, enemy, mode, meta) {
    if (this.activeBattleRow(p.user_id)) fail('Jau vyksta kova');
    const battle = createBattle({
      player: this.playerFighter(p), enemy, seed: randomSeed(),
      context: { playerHeat: p.heat }, meta: { mode, enemyId: enemy.id, arena: enemy.arena ?? null, ...meta },
    });
    planIntent(battle);
    const t = this.now();
    this.db.prepare('INSERT INTO battles (user_id, enemy_id, mode, status, state, created_at, updated_at) VALUES (?,?,?,?,?,?,?)')
      .run(p.user_id, enemy.id, mode, 'active', JSON.stringify(battle), t, t);
    return { redirect: '/battle', msg: `Kova prieš ${enemy.name}!` };
  }

  battleAct(userId, action) {
    return tx(this.db, () => {
      const row = this.activeBattleRow(userId) ?? fail('Aktyvios kovos nėra');
      const battle = resolveTurn(JSON.parse(row.state), action);
      const p = this.getPlayer(userId);
      const mine = battle.player.history.at(-1), theirs = battle.enemy.history.at(-1);
      if (mine === 'shield' && theirs === 'attack') this.bumpMission(p, 'block', 1);
      if (BEATS[mine] === theirs) this.bumpMission(p, 'counter', 1);
      this.db.prepare('UPDATE battles SET state = ?, status = ?, updated_at = ? WHERE id = ?').run(JSON.stringify(battle), battle.status, this.now(), row.id);
      if (battle.status !== 'active') this.finishBattle(p, battle);
      this.savePlayer(p);
      return battle;
    });
  }

  battleItem(userId, itemId) {
    return tx(this.db, () => {
      const row = this.activeBattleRow(userId) ?? fail('Aktyvios kovos nėra');
      const c = this.db.prepare('SELECT qty FROM consumables WHERE user_id = ? AND item_id = ?').get(userId, itemId);
      if (!c?.qty) fail('Tokio daikto neturi');
      const battle = useConsumable(JSON.parse(row.state), 'player', getConsumable(itemId));
      this.db.prepare('UPDATE consumables SET qty = qty - 1 WHERE user_id = ? AND item_id = ?').run(userId, itemId);
      this.db.prepare('UPDATE battles SET state = ? WHERE id = ?').run(JSON.stringify(battle), row.id);
      return battle;
    });
  }

  finishBattle(p, battle) {
    const enemy = getEnemy(battle.meta.enemyId);
    const { mode } = battle.meta;
    p.hp = Math.max(1, battle.player.hp);
    p.hp_at = this.now();
    const lines = [];
    if (battle.status === 'won') {
      p.wins += 1;
      this.earn(p, enemy.reward.cash);
      p.rep += enemy.reward.rep;
      const ups = this.gainXp(p);
      lines.push(`+$${enemy.reward.cash}, +${enemy.reward.rep} Rep${ups ? ` · ⬆ LYGIS ${p.level}!` : ''}`);
      battle.rewards = [{ k: 'cash', t: `+$${enemy.reward.cash}` }, { k: 'rep', t: `+${enemy.reward.rep} Rep` }];
      if (ups) battle.rewards.push({ k: 'lvl', t: `⬆ Lygis ${p.level}` });
      if (mode === 'bet' && battle.meta.bet) {
        const payout = Math.round(battle.meta.bet * battle.meta.odds);
        this.earn(p, payout);
        lines.push(`lažybos: +$${payout}`);
      }
      if (enemy.boss && !p.bosses.includes(enemy.id)) {
        p.bosses.push(enemy.id);
        const unlocked = DISTRICTS.find((d) => d.unlock?.boss === enemy.id);
        if (unlocked) lines.push(`bosas įveiktas – ${unlocked.name} atsirakins su ${unlocked.unlock.rep} Rep ir ${unlocked.unlock.level} lygiu`);
      }
      if (enemy.id === 'karalius') { p.crowned = 1; lines.push('👑 ASFALTO KARŪNA TAVO!'); }
      if (mode === 'velvet') {
        if (p.velvet_stage >= 3) {
          p.velvet_stage = 0;
          this.earn(p, R.VELVET.bonus.cash);
          p.rep += R.VELVET.bonus.rep;
          lines.push(`serija įveikta! bonusas +$${R.VELVET.bonus.cash}, +${R.VELVET.bonus.rep} Rep`);
        } else {
          p.velvet_stage += 1;
          const heal = Math.round(p.maxHp * R.VELVET.healBetween);
          p.hp = Math.min(p.maxHp, p.hp + heal);
          lines.push(`+${heal} HP. Toliau: kova ${p.velvet_stage}/3`);
        }
      }
      this.bumpMission(p, 'win_fight', 1);
      this.bumpMission(p, `beat:${enemy.id}`, 1);
      const drop = this.rollDrop(p, enemy.tier ?? p.tier, enemy.boss ? 'boss' : mode === 'territory' ? 'territory' : 'fight');
      if (drop) { lines.push(drop); battle.rewards.push({ k: /pilnas/.test(drop) ? 'miss' : 'loot', t: drop.replace(/^🎁 Radai: /, '🎁 ') }); }
    } else if (battle.status === 'lost') {
      p.losses += 1;
      const loss = Math.floor(p.cash * R.LOSS_CASH_PENALTY);
      p.cash -= loss;
      if (mode === 'velvet') p.velvet_stage = 0;
      const lesson = Math.round(enemy.reward.rep * R.LOSS_REP_SHARE);
      p.rep += lesson;
      this.gainXp(p);
      lines.push(`+${lesson} Rep (pamoka) · -$${loss}${mode === 'bet' && battle.meta.bet ? ` (ir statymas $${battle.meta.bet})` : ''}`);
    } else {
      if (mode === 'velvet') p.velvet_stage = 0;
      lines.push('be atlygio');
    }
    if (mode === 'heist') lines.push(this.heistAfterFight(p, battle));
    if (mode === 'territory') lines.push(this.territoryAfterFight(p, battle));
    battle.result = lines.join(' · ');
    const verb = { won: 'Laimėjai', lost: 'Pralaimėjai', draw: 'Lygiosios' }[battle.status];
    this.event(p.user_id, `${verb} prieš ${enemy.name}: ${battle.result}`);
    this.db.prepare("UPDATE battles SET state = ? WHERE user_id = ? AND id = (SELECT MAX(id) FROM battles WHERE user_id = ?)").run(JSON.stringify(battle), p.user_id, p.user_id);
  }

  // ════════════════ Planuoti apiplėšimai ════════════════
  heistState(userId, heistId) {
    const r = this.db.prepare('SELECT * FROM player_heists WHERE user_id = ? AND heist_id = ?').get(userId, heistId);
    return r ? { ...r, preps: JSON.parse(r.preps) } : { user_id: userId, heist_id: heistId, preps: [], stage: -1, cooldown_until: 0 };
  }
  saveHeistState(st) {
    this.db.prepare(`INSERT INTO player_heists (user_id, heist_id, preps, stage, cooldown_until) VALUES (?,?,?,?,?)
      ON CONFLICT(user_id, heist_id) DO UPDATE SET preps = excluded.preps, stage = excluded.stage, cooldown_until = excluded.cooldown_until`)
      .run(st.user_id, st.heist_id, JSON.stringify(st.preps), st.stage, st.cooldown_until);
  }
  activeHeist(userId) {
    const r = this.db.prepare('SELECT heist_id FROM player_heists WHERE user_id = ? AND stage >= 0').get(userId);
    return r ? getHeist(r.heist_id) : null;
  }

  /** Apiplėšimai, kuriuos žaidėjas gali matyti (tik atrakintuose rajonuose). */
  heistsFor(p) {
    if (!p.features?.heists) return [];
    return HEISTS.filter((h) => { const l = getLocation(h.location); return !this.districtLock(p, getDistrict(l.district)) && !this.locationLock(p, l); });
  }
  /** Trumpas sąrašas nuorodoms (vietovės puslapis, Sukimai). */
  heistList(p, locationId = null) {
    return this.heistsFor(p).filter((h) => !locationId || h.location === locationId).map((h) => {
      const st = this.heistState(p.user_id, h.id);
      return { heist: h, stage: st.stage, preps: st.preps.length, cooldownMs: Math.max(0, st.cooldown_until - this.now()) };
    });
  }
  heistLock(p, h) {
    const loc = getLocation(h.location);
    return this.districtLock(p, getDistrict(loc.district)) ?? this.locationLock(p, loc);
  }

  heistSkipped(h, st) {
    return new Set(h.prep.filter((x) => x.skip !== undefined && st.preps.includes(x.id)).map((x) => x.skip));
  }
  heistPrepBonus(h, st) {
    return h.prep.filter((x) => x.bonus && st.preps.includes(x.id)).reduce((a, x) => a + x.bonus, 0) + this.npcPerk(st.user_id, 'heist', h.id);
  }

  /** Etapų sąrašas su tikimybėmis + bendras sėkmės įvertis. */
  heistStages(p, h, st) {
    const skipped = this.heistSkipped(h, st);
    const bonus = this.heistPrepBonus(h, st);
    const alarm = getEnemy(h.alarm);
    const alarmWin = this.estimateWin(p, alarm);
    let overall = 1;
    const stages = h.stages.map((s, i) => {
      const out = { ...s, index: i, skipped: skipped.has(i), done: st.stage > i, current: st.stage === i };
      if (out.skipped) return out;
      if (s.type === 'check') {
        out.chance = R.heistCheckChance(s.chance, bonus, p);
        out.withAlarm = out.chance + (1 - out.chance) * alarmWin;
      } else {
        out.enemyObj = getEnemy(s.enemy);
        out.chance = this.estimateWin(p, out.enemyObj);
        out.withAlarm = out.chance;
      }
      if (!out.done) overall *= out.withAlarm;
      return out;
    });
    // HP tarp etapų neatsistato – kiekviena papildoma kova realiai sunkesnė; grubiai atsižvelgiam
    const fights = stages.filter((s) => !s.skipped && !s.done && s.type === 'fight').length;
    overall *= 0.9 ** Math.max(0, fights - 1);
    return { stages, overall, alarm, alarmWin };
  }

  heistView(p, h) {
    const st = this.heistState(p.user_id, h.id);
    const { stages, overall, alarm, alarmWin } = this.heistStages(p, h, st);
    const cooldownMs = Math.max(0, st.cooldown_until - this.now());
    return { heist: h, st, stages, overall, alarm, alarmWin, cooldownMs, options: this.heistOptions(p, h, st), loc: getLocation(h.location) };
  }

  heistOptions(p, h, st) {
    const lock = this.heistLock(p, h);
    const opts = [];
    const cooldownMs = Math.max(0, st.cooldown_until - this.now());
    const other = this.activeHeist(p.user_id);
    if (st.stage < 0) {
      for (const x of h.prep) {
        const have = st.preps.includes(x.id);
        const eff = [x.bonus ? `+${Math.round(x.bonus * 100)}% patikrinimams` : '', x.skip !== undefined ? `praleidžia: ${h.stages[x.skip].name}` : ''].filter(Boolean).join(' · ');
        opts.push({
          key: `prep:${x.id}`, group: 'Pasiruošimas', label: `${have ? '✔ ' : ''}${x.name}${x.required ? ' (būtina)' : ''}`,
          sub: x.sub, cost: have ? {} : { ...x.cost }, gain: eff || 'leidžia pradėti',
          disabled: have, reason: have ? 'Jau paruošta' : null,
          run: (pl) => { const s = this.heistState(pl.user_id, h.id); s.preps.push(x.id); this.saveHeistState(s); return { msg: `Paruošta: ${x.name}` }; },
        });
      }
      const missing = h.prep.filter((x) => x.required && !st.preps.includes(x.id)).map((x) => x.name);
      const { overall } = this.heistStages(p, h, st);
      const start = {
        key: 'start', group: 'Vykdymas', label: `${h.icon} Pradėti apiplėšimą`,
        sub: `Etapai vykdomi iš eilės, HP tarp jų neatsistato. Nepavykus – Heat +${h.heat.fail}%, areštas iki ${Math.round(R.HEIST.arrestChance(p.heat + h.heat.fail) * 100)}% (${R.JAIL.minutes(h.tier) * h.jailMult} min.). Pasiruošimas sunaudojamas.`,
        cost: { ap: h.entryAp, heat: h.heat.success },
        gain: `$${h.reward.cash[0]}–${h.reward.cash[1]} · +${h.reward.rep} Rep`,
        chance: overall, chanceLabel: 'bendra sėkmė ~', fight: true,
        run: (pl) => this.heistStart(pl, h),
      };
      if (cooldownMs > 0) { start.disabled = true; start.reason = `Per karšta – kitas bandymas po ${fmtMin(cooldownMs)}`; }
      else if (other) { start.disabled = true; start.reason = `Jau vyksta: ${other.name}`; }
      else if (missing.length) { start.disabled = true; start.reason = `Trūksta pasiruošimo: ${missing.join(', ')}`; }
      opts.push(start);
    } else {
      const { stages } = this.heistStages(p, h, st);
      const s = stages[st.stage];
      opts.push({
        key: 'stage', group: 'Vykdymas', label: `▶ ${st.stage + 1}/${h.stages.length}: ${s.name}`,
        sub: s.type === 'check' ? `Nepavykus – signalizacija ir kova su „${getEnemy(h.alarm).name}“.` : `Kova su „${s.enemyObj.name}“ (HP ${s.enemyObj.maxHp}).`,
        cost: {}, chance: s.chance, fight: s.type === 'fight', noHpCheck: true,
        run: (pl) => this.heistStage(pl, h),
      });
      opts.push({
        key: 'abort', group: 'Vykdymas', label: '✖ Atsitraukti', sub: 'Dingsti be grobio. Pasiruošimas prarandamas, Heat +5%.',
        cost: {}, chance: 1,
        run: (pl) => {
          const s2 = this.heistState(pl.user_id, h.id);
          s2.stage = -1; s2.preps = [];
          this.saveHeistState(s2);
          this.changeHeat(pl, 5);
          this.event(pl.user_id, `Atsitraukei nuo apiplėšimo „${h.name}“.`);
          return { msg: 'Atsitraukei. Grobio nėra.' };
        },
      });
    }
    return this.validate(p, opts.map((o) => ({ cost: {}, ...o })), lock);
  }

  heistPerform(userId, heistId, key) {
    const h = getHeist(heistId) ?? fail('Tokio apiplėšimo nėra');
    return tx(this.db, () => {
      const p = this.getPlayer(userId);
      const st = this.heistState(userId, h.id);
      const opt = this.heistOptions(p, h, st).find((o) => o.key === key) ?? fail('Toks veiksmas negalimas');
      if (opt.disabled) fail(opt.reason ?? 'Negalima');
      if (opt.cost.ap || opt.cost.cash || opt.cost.scrap) this.pay(p, opt.cost);
      const result = opt.run(p) ?? {};
      this.savePlayer(p);
      return { ok: true, ...result };
    });
  }

  heistStart(p, h) {
    const st = this.heistState(p.user_id, h.id);
    st.stage = 0;
    const skipped = this.heistSkipped(h, st);
    while (skipped.has(st.stage)) st.stage++;
    this.saveHeistState(st);
    this.changeHeat(p, this.crimeHeat(p, h.heat.success));
    const sc = this.crimeAct(p, R.SHADOW.gain.heistStart);
    if (sc) this.event(p.user_id, sc.replace(/^ · /, ''));
    this.event(p.user_id, `🎯 Pradėtas apiplėšimas „${h.name}“.`);
    return { msg: `🎯 ${h.name}: pradėta. Pirmas etapas – ${h.stages[st.stage].name}.` };
  }

  heistStage(p, h) {
    const st = this.heistState(p.user_id, h.id);
    const s = h.stages[st.stage];
    if (s.type === 'fight') {
      this.startBattle(p, getEnemy(s.enemy), 'heist', { heistId: h.id, heistStage: st.stage, heistName: h.name });
      return { redirect: '/battle', msg: `${s.name}!` };
    }
    const chance = R.heistCheckChance(s.chance, this.heistPrepBonus(h, st), p);
    if (this.rng() < chance) {
      const msg = this.heistAdvance(p, h, st);
      return { msg: `✔ ${s.name}. ${msg}` };
    }
    const alarm = getEnemy(h.alarm);
    this.event(p.user_id, `🚨 ${h.name}: „${s.name}“ nepavyko – signalizacija!`);
    this.startBattle(p, alarm, 'heist', { heistId: h.id, heistStage: st.stage, heistName: h.name, alarm: true });
    return { redirect: '/battle', msg: `🚨 Signalizacija! ${alarm.name}!` };
  }

  /** Pereina į kitą (nepraleistą) etapą; jei etapų nebeliko – grobis. */
  heistAdvance(p, h, st) {
    const skipped = this.heistSkipped(h, st);
    st.stage++;
    while (skipped.has(st.stage)) st.stage++;
    if (st.stage >= h.stages.length) return this.heistComplete(p, h, st);
    this.saveHeistState(st);
    return `Toliau: ${h.stages[st.stage].name}.`;
  }

  heistComplete(p, h, st) {
    const cash = this.rng.int(...h.reward.cash);
    this.earn(p, cash);
    p.rep += h.reward.rep;
    const ups = this.gainXp(p);
    st.stage = -1; st.preps = [];
    st.cooldown_until = this.now() + h.cooldownH * 3_600_000;
    this.saveHeistState(st);
    this.bumpMission(p, 'heist', 1);
    const loot = this.rollDrop(p, h.tier, 'heist');
    if (loot) this.event(p.user_id, `${h.name}: ${loot}`);
    const scandal = this.crimeAct(p, R.SHADOW.gain.heistDone);
    if (scandal) this.event(p.user_id, scandal.replace(/^ · /, ''));
    const msg = `💰 APIPLĖŠIMAS PAVYKO! +$${cash}, +${h.reward.rep} Rep${ups ? ` · ⬆ LYGIS ${p.level}!` : ''}`;
    this.event(p.user_id, `${h.name}: ${msg}`);
    return msg;
  }

  heistFail(p, h, st) {
    st.stage = -1; st.preps = [];
    st.cooldown_until = this.now() + h.cooldownH * 3_600_000;
    this.saveHeistState(st);
    const raid = this.changeHeat(p, this.crimeHeat(p, h.heat.fail));
    this.crimeAct(p, R.SHADOW.gain.heistFail);
    let msg = `✘ Apiplėšimas „${h.name}“ žlugo. Heat +${h.heat.fail}%`;
    if (raid) msg += ` · 🚨 REIDAS! -$${raid.lost}`;
    else if (this.rng() < R.HEIST.arrestChance(p.heat) * (1 - p.cover)) {
      const min = R.JAIL.minutes(h.tier) * h.jailMult;
      p.jailed_until = this.now() + min * 60_000;
      p.arrests += 1;
      p.heat = Math.max(0, p.heat - R.JAIL.heatDrop);
      msg += ` · 🚔 AREŠTAS: ${min} min.`;
    }
    this.event(p.user_id, msg);
    return msg;
  }

  heistAfterFight(p, battle) {
    const h = getHeist(battle.meta.heistId);
    const st = this.heistState(p.user_id, h.id);
    if (st.stage !== battle.meta.heistStage) return '';
    if (battle.status !== 'won') return this.heistFail(p, h, st);
    let pre = '';
    if (battle.meta.alarm) { this.changeHeat(p, R.HEIST.alarmHeat); pre = `atsikovojai (Heat +${R.HEIST.alarmHeat}%) · `; }
    return pre + this.heistAdvance(p, h, st);
  }

  // ════════════════ Inventorius ════════════════
  itemName(it) {
    return `${it.def.name}${it.level ? ` +${it.level}` : ''}${it.quality ? ` ${qualityOf(it.quality).mark}` : ''}`;
  }
  invCount(userId) { return this.db.prepare('SELECT COUNT(*) AS n FROM inventory WHERE user_id = ?').get(userId).n; }
  invFull(p) { return this.invCount(p.user_id) >= invCapacity(p.tier); }

  /** Pridėti daiktą (iš kovos/apiplėšimo). Grąžina pranešimą arba null, jei nebuvo vietos. */
  addItem(p, gearId, quality = 0) {
    const g = getGear(gearId);
    if (this.invFull(p)) return `🎒 iškrito ${g.name}, bet inventorius pilnas – palikai`;
    this.db.prepare('INSERT INTO inventory (user_id, item_id, quality) VALUES (?,?,?)').run(p.user_id, gearId, quality);
    return `🎁 Radai: ${g.name}${quality ? ` (${qualityOf(quality).name} ${qualityOf(quality).mark})` : ''}`;
  }

  rollDrop(p, tier, source) {
    const chance = DROPS.chance[source] ?? 0;
    if (!chance || this.rng() >= chance) return null;
    const pool = GEAR.filter((g) => g.tier === tier);
    const g = pool[Math.floor(this.rng() * pool.length)] ?? pool[0];
    let r = this.rng(), q = 0;
    for (let i = 0; i < DROPS.quality.length; i++) { if (r < DROPS.quality[i]) { q = i; break; } r -= DROPS.quality[i]; q = i; }
    if (source === 'boss') q = Math.max(q, DROPS.bossMinQuality);
    const msg = this.addItem(p, g.id, q);
    if (!/pilnas/.test(msg)) this.pushFx(p.user_id, 'loot', { name: g.name, slot: g.slot, bonus: g.bonus, quality: q });
    return msg;
  }

  upgradeOption(it, cap, group) {
    const lvl = it.level;
    const chance = UPGRADE.chance(lvl);
    const stat = it.def.slot === 'weapon' ? 'WeaponBonus' : 'DEF';
    const risk = chance >= 1 ? '' : lvl >= UPGRADE.downgradeFrom ? ` · nepavykus: medžiagos prarandamos ir lygis -1` : ' · nepavykus: medžiagos prarandamos';
    const o = {
      key: `up:${it.id}`, group, label: `🔧 ${this.itemName(it)} → +${lvl + 1}`,
      sub: `${stat} ${itemBonus(it.def, lvl, it.quality)} → ${itemBonus(it.def, lvl + 1, it.quality)}${it.equipped ? ' · užsidėtas' : ''}${risk}`,
      cost: { scrap: UPGRADE.scrapCost(it.def.tier, lvl), cash: UPGRADE.cashCost(it.def.tier, lvl) }, chance,
      gain: `${stat} +${itemBonus(it.def, lvl + 1, it.quality) - itemBonus(it.def, lvl, it.quality)}`,
      run: () => {
        if (chance >= 1 || this.rng() < chance) {
          this.db.prepare('UPDATE inventory SET level = level + 1 WHERE id = ?').run(it.id);
          return { msg: `✔ ${it.def.name} patobulintas iki +${lvl + 1}.` };
        }
        if (lvl >= UPGRADE.downgradeFrom) {
          this.db.prepare('UPDATE inventory SET level = level - 1 WHERE id = ?').run(it.id);
          return { msg: `✘ Nepavyko! ${it.def.name} sugadintas: +${lvl} → +${lvl - 1}.` };
        }
        return { msg: `✘ Nepavyko – medžiagos sugadintos, ${it.def.name} liko +${lvl}.` };
      },
    };
    if (lvl >= UPGRADE.maxLevel) { o.disabled = true; o.reason = 'Maksimalus lygis'; }
    else if (lvl >= cap) { o.disabled = true; o.reason = 'Toliau gerinti moka tik profesionalios dirbtuvės'; }
    return o;
  }

  dismantleOption(it, group) {
    const scrap = scrapValue(it.def, it.level, it.quality);
    return {
      key: `scrap:${it.id}`, group, label: `♻ Išardyti ${this.itemName(it)}`, gain: `+${scrap} Scrap`,
      run: (pl) => {
        this.db.prepare('DELETE FROM inventory WHERE id = ?').run(it.id);
        pl.scrap += scrap;
        this.bumpMission(pl, 'scrap', scrap);
        return { msg: `Išardei ${it.def.name}: +${scrap} Scrap.` };
      },
    };
  }

  /** Inventoriaus veiksmai: užsidėti, gerinti (darbastalis iki +5), išardyti, užrakinti, išardyti visą šlamštą. */
  inventoryOptions(p) {
    const items = this.gearOf(p.user_id);
    const opts = [];
    for (const it of items) {
      opts.push({ key: `equip:${it.id}`, group: 'Daiktai', label: it.equipped ? 'Nusiimti' : 'Užsidėti', item: it.id,
        run: (pl) => {
          const slot = it.def.slot;
          for (const other of this.gearOf(pl.user_id)) if (other.def.slot === slot) this.db.prepare('UPDATE inventory SET equipped = 0 WHERE id = ?').run(other.id);
          this.db.prepare('UPDATE inventory SET equipped = ? WHERE id = ?').run(it.equipped ? 0 : 1, it.id);
          return { msg: `${it.equipped ? 'Nusiėmei' : 'Užsidėjai'}: ${it.def.name}.` };
        } });
      opts.push({ ...this.upgradeOption(it, UPGRADE.benchMax, 'Daiktai'), item: it.id });
      const d = { ...this.dismantleOption(it, 'Daiktai'), item: it.id };
      if (it.equipped) { d.disabled = true; d.reason = 'Pirma nusiimk'; } else if (it.locked) { d.disabled = true; d.reason = 'Užrakintas'; }
      opts.push(d);
      opts.push({ key: `lock:${it.id}`, group: 'Daiktai', label: it.locked ? '🔓' : '🔒', item: it.id,
        run: () => { this.db.prepare('UPDATE inventory SET locked = ? WHERE id = ?').run(it.locked ? 0 : 1, it.id); return { msg: `${it.def.name}: ${it.locked ? 'atrakintas' : 'užrakintas'}.` }; } });
    }
    if (!p.features?.inv) return opts.filter((o) => /^(equip|lock):/.test(o.key));
    const junk = items.filter((it) => !it.equipped && !it.locked && !it.quality);
    const junkScrap = junk.reduce((a, it) => a + scrapValue(it.def, it.level, it.quality), 0);
    opts.push({ key: 'junk', group: 'Visi', label: `♻ Išardyti visą šlamštą (${junk.length})`, sub: 'Neužsidėti, neužrakinti, įprastos kokybės daiktai.',
      gain: `+${junkScrap} Scrap`, disabled: !junk.length, reason: junk.length ? null : 'Šlamšto nėra',
      run: (pl) => {
        for (const it of junk) this.db.prepare('DELETE FROM inventory WHERE id = ?').run(it.id);
        pl.scrap += junkScrap;
        this.bumpMission(pl, 'scrap', junkScrap);
        return { msg: `Išardei ${junk.length} daiktų: +${junkScrap} Scrap.` };
      } });
    return this.validate(p, opts.map((o) => ({ cost: {}, ...o })));
  }

  inventoryView(p) {
    return { items: this.gearOf(p.user_id), options: this.inventoryOptions(p), cap: invCapacity(p.tier), consumables: this.consumablesOf(p.user_id) };
  }
  inventoryPerform(userId, key) { return this.performBuilt(userId, (p) => this.inventoryOptions(p), key); }

  // ════════════════ Vardas, Šešėlis, kasdienybė ════════════════
  /** Heat už nusikaltimą, sumažintas viešo įvaizdžio priedangos. */
  crimeHeat(p, h) { return h > 0 ? Math.round(h * (1 - (p.cover ?? 0))) : h; }

  gainVardas(p, v) {
    const g = p.exposedMs > 0 ? Math.floor(v / 2) : v;
    p.vardas = Math.min(R.VARDAS_MAX, p.vardas + g);
    return g;
  }

  /** Nusikaltimas kaupiasi šešėlyje. Labai aukštas šešėlis su silpnu Vardu gali atsiskleisti (skandalas). */
  crimeAct(p, amount) {
    if (!p.features?.shadow) return '';
    p.crime += amount;
    if (p.exposedMs > 0) return '';
    const risk = R.SHADOW.exposeRisk(p.crime, p.vardas);
    if (!risk || this.rng() >= risk) return '';
    const S = R.SHADOW.scandal;
    const lost = p.vardas - Math.floor(p.vardas / 2);
    p.vardas -= lost;
    p.crime = Math.max(0, p.crime - S.crimeDrop);
    p.exposed_until = this.now() + S.hours * 3_600_000;
    p.exposedMs = S.hours * 3_600_000;
    p.cover = 0;
    this.changeHeat(p, S.heat);
    const msg = `📰 SKANDALAS! Laikraščiai sužinojo, kuo užsiimi: Vardas -${lost}, Heat +${S.heat}%, ${S.hours} val. legalios vietos tavęs nepriima.`;
    this.event(p.user_id, msg);
    return ` · ${msg}`;
  }

  dailyCount(userId, key) {
    return this.db.prepare('SELECT count FROM player_daily WHERE user_id = ? AND day = ? AND key = ?').get(userId, this.day(), key)?.count ?? 0;
  }
  dailyBump(userId, key) {
    this.db.prepare(`INSERT INTO player_daily (user_id, day, key, count) VALUES (?,?,?,1)
      ON CONFLICT(user_id, day, key) DO UPDATE SET count = count + 1`).run(userId, this.day(), key);
  }

  lifeOptions(p) {
    const opts = [];
    const hpLocked = this.activeHeist(p.user_id) ? 'Vyksta apiplėšimas – ne laikas ilsėtis' : p.velvet_stage > 0 ? 'Vyksta Velvet serija – ne laikas ilsėtis' : null;
    for (const r of RECOVERY.filter((x) => !x.minTier || p.tier >= x.minTier)) {
      const cost = Object.fromEntries(Object.entries(r.cost).map(([k, v]) => [k, r.tierMult ? v * p.tier : v]));
      const hp = Math.round(p.maxHp * r.hpPct);
      const used = r.limit ? this.dailyCount(p.user_id, `rest:${r.id}`) : 0;
      const o = {
        key: `rest:${r.id}`, group: 'Poilsis', label: `${r.icon} ${r.name}`, sub: r.sub, cost,
        gain: [r.ap && `+${r.ap} AP`, hp && `+${hp} HP`, r.vardas && `+${r.vardas} Vardas`].filter(Boolean).join(' · ') + (r.limit ? ` · šiandien ${used}/${r.limit}` : ''),
        run: (pl) => {
          pl.ap = Math.min(R.AP_MAX, pl.ap + r.ap);
          pl.hp = Math.min(pl.maxHp, pl.hp + hp);
          if (r.vardas) this.gainVardas(pl, r.vardas);
          if (r.limit) this.dailyBump(pl.user_id, `rest:${r.id}`);
          if (r.sleepMin) { pl.sleep_until = this.now() + r.sleepMin * 60_000; pl.slept_at = this.now(); }
          return { msg: r.sleepMin ? `😴 Užmigai ${r.sleepMin} min. AP ${pl.ap}, HP ${pl.hp}/${pl.maxHp}.` : `${r.name}: AP ${pl.ap}, HP ${pl.hp}/${pl.maxHp}.` };
        },
      };
      const cdMs = r.cooldownH ? p.slept_at + r.cooldownH * 3_600_000 - this.now() : 0;
      if (r.limit && used >= r.limit) o.reason = 'Šiandien jau užteks – grįžk rytoj';
      else if (cdMs > 0) o.reason = `Dar neužmigsi – po ${Math.ceil(cdMs / 60_000)} min.`;
      else if (hp && hpLocked) o.reason = hpLocked;
      else if (p.ap >= R.AP_MAX && p.hp >= p.maxHp) o.reason = 'Esi pilnai pailsėjęs';
      o.disabled = !!o.reason;
      opts.push(o);
    }
    const ch = { cash: CHARITY.cash(p.tier) };
    const usedCh = this.dailyCount(p.user_id, 'charity');
    opts.push({
      key: 'charity', group: 'Labdara', label: '🎗 Paaukoti viešai', sub: 'Nuotrauka su čekiu laikraštyje. Priedanga šešėliui.',
      cost: ch, gain: `+${CHARITY.vardas} Vardas`,
      disabled: usedCh >= CHARITY.limit, reason: usedCh >= CHARITY.limit ? 'Šiandien jau aukojai' : null,
      run: (pl) => { const g = this.gainVardas(pl, CHARITY.vardas); this.dailyBump(pl.user_id, 'charity'); return { msg: `Paaukojai $${ch.cash}. Vardas +${g}.` }; },
    });
    return this.validate(p, opts.map((o) => ({ cost: {}, ...o })));
  }

  jobRank(w, shifts) {
    let r = w.ranks[0];
    for (const x of w.ranks) if (shifts >= x[1]) r = x;
    const next = w.ranks.find((x) => x[1] > shifts) ?? null;
    return { name: r[0], mult: r[2], next };
  }
  jobShifts(userId, wid) {
    return this.db.prepare('SELECT shifts FROM player_jobs WHERE user_id = ? AND workplace_id = ?').get(userId, wid)?.shifts ?? 0;
  }
  workplacesFor(p) { return WORKPLACES.filter((w) => !this.districtLock(p, getDistrict(w.district))); }

  workOptions(p) {
    const opts = this.workplacesFor(p).map((w) => {
      const shifts = this.jobShifts(p.user_id, w.id);
      const rank = this.jobRank(w, shifts);
      const half = p.exposedMs > 0 ? 0.5 : 1;
      const pay = Math.round(w.pay * rank.mult * half);
      const vard = p.exposedMs > 0 ? Math.floor(w.vardas / 2) : w.vardas;
      const o = {
        key: `shift:${w.id}`, group: `${getDistrict(w.district).tier}. ${getDistrict(w.district).name}`,
        label: `${w.icon} ${w.name} – ${rank.name}`,
        sub: `${w.blurb} Pamainų: ${shifts}${rank.next ? ` · „${rank.next[0]}“ po ${rank.next[1] - shifts}` : ' · aukščiausios pareigos'}${half < 1 ? ' · po skandalo moka perpus' : ''}`,
        cost: { ap: w.ap, heat: w.heat }, gain: `+$${pay} · +${vard} Vardas`,
        run: (pl) => {
          this.earn(pl, pay);
          const g = this.gainVardas(pl, w.vardas);
          this.changeHeat(pl, w.heat);
          this.db.prepare(`INSERT INTO player_jobs (user_id, workplace_id, shifts) VALUES (?,?,1)
            ON CONFLICT(user_id, workplace_id) DO UPDATE SET shifts = shifts + 1`).run(pl.user_id, w.id);
          const nr = this.jobRank(w, shifts + 1);
          const promo = nr.name !== rank.name ? ` · ⬆ PAAUKŠTINIMAS: ${nr.name}!` : '';
          if (promo) this.event(pl.user_id, `${w.name}: paaukštintas iki „${nr.name}“.`);
          return { msg: `${w.name}: pamaina atidirbta. +$${pay}, Vardas +${g}${promo}` };
        },
      };
      if (w.req?.vardas && p.vardas < w.req.vardas) { o.disabled = true; o.reason = `Nesamdo: reikia Vardo ${w.req.vardas} (turi ${p.vardas})`; }
      return o;
    });
    return this.validate(p, opts.map((o) => ({ cost: {}, ...o })));
  }

  lifePerform(userId, key) { return this.performBuilt(userId, (p) => { this.requireFeature(p, 'life'); return this.lifeOptions(p); }, key); }
  workPerform(userId, key) { return this.performBuilt(userId, (p) => { this.requireFeature(p, 'work'); return this.workOptions(p); }, key); }

  // ════════════════ Gaujos ir teritorijos ════════════════
  gangOf(userId) {
    return this.db.prepare('SELECT * FROM gangs WHERE user_id = ?').get(userId) ?? null;
  }
  ownedRows(userId) {
    return this.db.prepare('SELECT * FROM player_territories WHERE user_id = ?').all(userId);
  }
  ownedRow(userId, tid) {
    return this.db.prepare('SELECT * FROM player_territories WHERE user_id = ? AND territory_id = ?').get(userId, tid) ?? null;
  }
  gangPower(p, gang = this.gangOf(p.user_id)) {
    return gang ? gang.members * R.GANG.memberPower(p.level) : 0;
  }
  districtControlled(userId, districtId) {
    const ids = territoriesIn(districtId).map((t) => t.id);
    if (!ids.length) return false;
    const own = new Set(this.ownedRows(userId).map((r) => r.territory_id));
    return ids.every((id) => own.has(id));
  }
  territoriesFor(p) {
    return TERRITORIES.filter((t) => !this.districtLock(p, getDistrict(t.district)));
  }
  territoryVisible(p, t) {
    return !this.districtLock(p, getDistrict(t.district));
  }
  nextAttackAt(from) {
    const [a, b] = R.GANG.attackEveryH;
    return from + Math.round((a + this.rng() * (b - a)) * 3_600_000);
  }
  holdChanceOf(p, t, row, gang = this.gangOf(p.user_id)) {
    const defPower = this.gangPower(p, gang) + (row?.fort ?? 0) * R.GANG.fortDefense * t.defense;
    return R.GANG.holdChance(defPower, t.defense);
  }

  /** Tingus varžovų kontratakų apdorojimas. Grąžina true, jei kažkas pasikeitė. */
  gangTick(p) {
    const gang = this.gangOf(p.user_id);
    if (!gang) return false;
    const now = this.now();
    let changed = false;
    for (const row of this.db.prepare('SELECT * FROM player_territories WHERE user_id = ? AND next_attack_at <= ?').all(p.user_id, now)) {
      const t = getTerritory(row.territory_id);
      const rival = getRivalGang(t.gang);
      let at = row.next_attack_at;
      for (let i = 0; i < 5 && at <= now; i++) {
        const g = this.gangOf(p.user_id);
        if (this.rng() < this.holdChanceOf(p, t, row, g)) {
          p.rep += R.GANG.holdRep(rival.tier);
          this.event(p.user_id, `🛡 ${rival.name} puolė „${t.name}“ – atmušei! +${R.GANG.holdRep(rival.tier)} Rep`);
          at = this.nextAttackAt(at);
          changed = true;
        } else {
          this.db.prepare('DELETE FROM player_territories WHERE user_id = ? AND territory_id = ?').run(p.user_id, t.id);
          this.db.prepare('UPDATE gangs SET members = MAX(0, members - 1) WHERE user_id = ?').run(p.user_id);
          this.event(p.user_id, `🏴 ${rival.name} atsiėmė „${t.name}“. Netekai kovotojo.`);
          at = null;
          changed = true;
          break;
        }
      }
      if (at) this.db.prepare('UPDATE player_territories SET next_attack_at = ? WHERE user_id = ? AND territory_id = ?').run(at, p.user_id, t.id);
    }
    return changed;
  }

  /** Susikaupusios pajamos ir išlaikymas (maks. 12 val.). */
  gangPending(p, gang = this.gangOf(p.user_id)) {
    if (!gang) return { income: 0, upkeep: 0, net: 0 };
    const now = this.now();
    const hours = (from) => Math.min(R.GANG.maxAccrualH, Math.max(0, (now - from) / 3_600_000));
    let income = 0;
    for (const row of this.ownedRows(p.user_id)) {
      const t = getTerritory(row.territory_id);
      const mult = 1 + (this.districtControlled(p.user_id, t.district) ? R.GANG.districtBonus.income : 0);
      income += t.income * mult * hours(row.collected_at);
    }
    const upkeep = gang.members * R.GANG.upkeep * hours(gang.upkeep_at);
    return { income: Math.floor(income), upkeep: Math.floor(upkeep), net: Math.max(0, Math.floor(income - upkeep)) };
  }

  /** Smogikas šiam kvartalui: HP pagal kvartalą, sumažintas tavo gaujos galios. */
  territoryEnemy(p, t, power = this.gangPower(p)) {
    const base = getEnemy(getRivalGang(t.gang).enforcer);
    const soft = R.GANG.soften(power, t.defense);
    return { enemy: { ...base, maxHp: Math.round(base.maxHp * t.hpMult * (1 - soft)) }, soft };
  }

  territoryView(p, t) {
    const gang = this.gangOf(p.user_id);
    const row = this.ownedRow(p.user_id, t.id);
    const power = this.gangPower(p, gang);
    const { enemy, soft } = this.territoryEnemy(p, t, power);
    return { t, rival: getRivalGang(t.gang), gang, row, power, enemy, soft, win: this.estimateWin(p, enemy),
      hold: row ? this.holdChanceOf(p, t, row, gang) : null, nextAttackMs: row ? Math.max(0, row.next_attack_at - this.now()) : 0,
      controlled: this.districtControlled(p.user_id, t.district), options: this.territoryOptions(p, t, gang, row) };
  }

  territoryOptions(p, t, gang = this.gangOf(p.user_id), row = this.ownedRow(p.user_id, t.id)) {
    const opts = [];
    const rival = getRivalGang(t.gang);
    if (!row) {
      const power = this.gangPower(p, gang);
      const { enemy, soft } = this.territoryEnemy(p, t, power);
      const o = {
        key: 'attack', group: 'Užėmimas', label: `⚔ Pulti: ${rival.name}`,
        sub: `Kova su „${enemy.name}“ (HP ${enemy.maxHp}${soft ? `, gauja nuslopino -${Math.round(soft * 100)}%` : ''}). Pralaimėjus – netenki kovotojo.`,
        cost: { ap: R.GANG.attackAp, heat: R.GANG.attackHeat },
        gain: `teritorija · +$${t.income}/val. · +${R.GANG.captureRep(rival.tier)} Rep`,
        chance: this.estimateWin(p, enemy), fight: true,
        run: (pl) => {
          this.changeHeat(pl, this.crimeHeat(pl, R.GANG.attackHeat));
          this.crimeAct(pl, R.SHADOW.gain.turfAttack);
          return this.startBattle(pl, this.territoryEnemy(pl, t).enemy, 'territory', { territoryId: t.id, territoryName: t.name });
        },
      };
      const need = Math.ceil(t.defense * R.GANG.minPowerShare);
      if (!gang) { o.disabled = true; o.reason = 'Pirma įkurk gaują'; }
      else if (power < need) { o.disabled = true; o.reason = `Per silpna gauja: galia ${power}/${need} – verbuok kovotojų`; }
      opts.push(o);
    } else if (row.fort < R.GANG.fortMax) {
      opts.push({
        key: 'fort', group: 'Gynyba', label: `🧱 Įtvirtinti (${row.fort} → ${row.fort + 1})`,
        sub: `+${Math.round(R.GANG.fortDefense * 100)}% kvartalo gynybos prieš kontratakas.`,
        cost: { cash: R.GANG.fortCost(t, row.fort) }, chance: 1,
        gain: `atmušimo šansas ${Math.round(this.holdChanceOf(p, t, { ...row, fort: row.fort + 1 }, gang) * 100)}%`,
        run: (pl) => {
          this.db.prepare('UPDATE player_territories SET fort = fort + 1 WHERE user_id = ? AND territory_id = ?').run(pl.user_id, t.id);
          return { msg: `„${t.name}“ įtvirtinta.` };
        },
      });
    }
    return this.validate(p, opts.map((o) => ({ cost: {}, ...o })), this.districtLock(p, getDistrict(t.district)));
  }

  territoryAfterFight(p, battle) {
    const t = getTerritory(battle.meta.territoryId);
    const rival = getRivalGang(t.gang);
    if (battle.status !== 'won') {
      this.db.prepare('UPDATE gangs SET members = MAX(0, members - 1) WHERE user_id = ?').run(p.user_id);
      this.event(p.user_id, `🏴 Puolimas prieš ${rival.name} („${t.name}“) nepavyko. Netekai kovotojo.`);
      return 'puolimas nepavyko – netekai kovotojo';
    }
    if (this.ownedRow(p.user_id, t.id)) return '';
    const now = this.now();
    this.db.prepare('INSERT INTO player_territories (user_id, territory_id, fort, collected_at, next_attack_at) VALUES (?,?,0,?,?)')
      .run(p.user_id, t.id, now, this.nextAttackAt(now));
    const rep = R.GANG.captureRep(rival.tier);
    p.rep += rep;
    this.gainXp(p);
    this.bumpMission(p, 'territory', 1);
    this.crimeAct(p, R.SHADOW.gain.turfCapture);
    let msg = `🏴 „${t.name}“ dabar tavo! +${rep} Rep`;
    if (this.districtControlled(p.user_id, t.district)) msg += ` · 👑 visas rajonas tavo: +10% pajamų, +5% sukimams`;
    if (territoriesIn(t.district).filter((x) => x.gang === t.gang).every((x) => this.ownedRow(p.user_id, x.id))) msg += ` · ${rival.name} sutriuškinti`;
    this.event(p.user_id, msg);
    return msg;
  }

  turfOf(p, districtId) {
    const own = new Map(this.ownedRows(p.user_id).map((r) => [r.territory_id, r]));
    return territoriesIn(districtId).map((t) => ({ t, row: own.get(t.id) ?? null, rival: getRivalGang(t.gang) }));
  }
  gangBanner(p) {
    const gang = this.gangOf(p.user_id);
    if (!gang) return null;
    return { gang, owned: this.ownedRows(p.user_id).length, power: this.gangPower(p, gang), pending: this.gangPending(p, gang).net };
  }

  gangOptions(p, gang = this.gangOf(p.user_id)) {
    if (!gang) return [];
    const max = R.GANG.maxMembers(p.level);
    const c = R.GANG.recruitCost(gang.members);
    const pend = this.gangPending(p, gang);
    const opts = [
      { key: 'recruit', group: 'Gauja', label: `➕ Užverbuoti kovotoją (${gang.members}/${max})`,
        sub: `Galia +${R.GANG.memberPower(p.level)} (kyla su tavo lygiu). Išlaikymas $${R.GANG.upkeep}/val.`,
        cost: c, chance: 1, gain: `galia ${this.gangPower(p, gang) + R.GANG.memberPower(p.level)}`,
        disabled: gang.members >= max, reason: gang.members >= max ? `Daugiau nepasitiki – maks. ${max} (kyla su lygiu)` : null,
        run: (pl) => {
          this.db.prepare('UPDATE gangs SET members = members + 1 WHERE user_id = ?').run(pl.user_id);
          return { msg: 'Naujas kovotojas gaujoje.' };
        } },
      { key: 'collect', group: 'Gauja', label: '💰 Surinkti duoklę', sub: `Pajamos $${pend.income} − išlaikymas $${pend.upkeep} (kaupiasi iki ${R.GANG.maxAccrualH} val.)`,
        chance: 1, gain: `+$${pend.net}`, disabled: pend.income <= 0, reason: pend.income <= 0 ? 'Nėra ką rinkti' : null,
        run: (pl) => {
          const now = this.now();
          this.db.prepare('UPDATE player_territories SET collected_at = ? WHERE user_id = ?').run(now, pl.user_id);
          this.db.prepare('UPDATE gangs SET upkeep_at = ? WHERE user_id = ?').run(now, pl.user_id);
          this.earn(pl, pend.net);
          return { msg: `Duoklė: +$${pend.net} (išlaikymas $${pend.upkeep}).` };
        } },
    ];
    return this.validate(p, opts.map((o) => ({ cost: {}, ...o })));
  }

  gangView(p) {
    const gang = this.gangOf(p.user_id);
    const own = new Map(this.ownedRows(p.user_id).map((r) => [r.territory_id, r]));
    const territories = this.territoriesFor(p).map((t) => ({ t, row: own.get(t.id) ?? null, rival: getRivalGang(t.gang) }));
    return { gang, power: this.gangPower(p, gang), maxMembers: R.GANG.maxMembers(p.level), pending: this.gangPending(p, gang),
      territories, options: this.gangOptions(p, gang), found: { level: R.GANG.foundLevel, cost: R.GANG.foundCost } };
  }

  foundGang(userId, name) {
    this.requireFeature(this.getPlayer(userId), 'gang');
    name = String(name ?? '').trim();
    return tx(this.db, () => {
      const p = this.getPlayer(userId);
      if (this.gangOf(userId)) fail('Gaują jau turi');
      if (p.level < R.GANG.foundLevel) fail(`Gaują įkurti galima nuo ${R.GANG.foundLevel} lygio`);
      if (!/^[\p{L}\d ._-]{3,20}$/u.test(name)) fail('Pavadinimas: 3–20 raidžių/skaičių');
      if (p.jailedMs > 0) fail('Iš areštinės gaujos nekursi');
      this.pay(p, { cash: R.GANG.foundCost });
      const now = this.now();
      this.db.prepare('INSERT INTO gangs (user_id, name, members, created_at, upkeep_at) VALUES (?,?,1,?,?)').run(userId, name, now, now);
      this.event(userId, `🏴 Įkūrei gaują „${name}“.`);
      this.crimeAct(p, R.SHADOW.gain.gangFound);
      this.savePlayer(p);
      return { msg: `Gauja „${name}“ įkurta. Pirmas kovotojas – tavo pusbrolis.` };
    });
  }

  /** Bendras vykdymas pagal mygtukų sąrašą (gauja / teritorija). */
  performBuilt(userId, build, key) {
    return tx(this.db, () => {
      const p = this.getPlayer(userId);
      const opt = build(p).find((o) => o.key === key) ?? fail('Toks veiksmas negalimas');
      if (opt.disabled) fail(opt.reason ?? 'Negalima');
      if (opt.cost.ap || opt.cost.cash || opt.cost.scrap) this.pay(p, opt.cost);
      const result = opt.run(p) ?? {};
      this.savePlayer(p);
      return { ok: true, ...result };
    });
  }
  gangPerform(userId, key) { return this.performBuilt(userId, (p) => { this.requireFeature(p, 'gang'); return this.gangOptions(p); }, key); }
  territoryPerform(userId, tid, key) {
    const t = getTerritory(tid) ?? fail('Tokios teritorijos nėra');
    return this.performBuilt(userId, (p) => {
      this.requireFeature(p, 'gang');
      if (!this.territoryVisible(p, t)) fail('Tokios teritorijos nėra');
      return this.territoryOptions(p, t);
    }, key);
  }

  // ════════════════ NPC ════════════════
  npcRel(userId, npcId) {
    return this.db.prepare('SELECT * FROM npc_rel WHERE user_id = ? AND npc_id = ?').get(userId, npcId)
      ?? { user_id: userId, npc_id: npcId, trust: 0, talk_trust: 0, step: 0, accepted: 0, progress: 0, talked_day: '' };
  }
  saveNpcRel(r) {
    this.db.prepare(`INSERT INTO npc_rel (user_id, npc_id, trust, talk_trust, step, accepted, progress, talked_day) VALUES (?,?,?,?,?,?,?,?)
      ON CONFLICT(user_id, npc_id) DO UPDATE SET trust = excluded.trust, talk_trust = excluded.talk_trust, step = excluded.step,
        accepted = excluded.accepted, progress = excluded.progress, talked_day = excluded.talked_day`)
      .run(r.user_id, r.npc_id, r.trust, r.talk_trust, r.step, r.accepted, r.progress, r.talked_day);
  }

  /** Suminė NPC nauda (perk) šiam žaidėjui: tipas + (nebūtinai) taikinys. */
  npcPerk(userId, type, target = null) {
    let v = 0;
    for (const n of NPCS) {
      if (n.perk?.type !== type || (n.perk.target && n.perk.target !== target)) continue;
      if (this.npcRel(userId, n.id).trust >= PERK_TRUST) v += n.perk.value;
    }
    return v;
  }

  npcVisible(p, n) {
    return !!p.features?.npcs && !this.districtLock(p, getDistrict(getLocation(n.location).district));
  }
  npcsFor(p) { return NPCS.filter((n) => this.npcVisible(p, n)); }

  /** Replika pagal žaidėjo būseną; kitaip – rotuojama kas dieną. */
  npcLine(p, n, rel = this.npcRel(p.user_id, n.id)) {
    const cond = {
      jailFresh: p.arrests > 0 && p.jailedMs <= 0 && this.now() - p.jailed_until < 30 * 60_000,
      heatHigh: p.heat >= 70,
      hpLow: p.hp < p.maxHp * 0.35,
      broke: p.cash < 50,
      rich: p.cash >= 1000 * p.tier,
      friend: rel.trust >= PERK_TRUST,
      newbie: p.level <= 2,
    };
    for (const k of LINE_ORDER) if (cond[k] && n.lines[k]?.length) return n.lines[k][hash(`${p.user_id}:${n.id}:${this.day()}:${k}`) % n.lines[k].length];
    const d = n.lines.default ?? ['…'];
    return d[hash(`${p.user_id}:${n.id}:${this.day()}`) % d.length];
  }

  npcQuest(n, rel) { return n.quests[rel.step] ?? null; }

  /** Trumpa santrauka nuorodai (vietovės puslapis, Misijos). */
  npcSummary(p, n) {
    const rel = this.npcRel(p.user_id, n.id);
    const q = this.npcQuest(n, rel);
    const ready = q && rel.accepted && (q.kind === 'deliver' || rel.progress >= q.target);
    const badge = !q ? '' : ready ? '✔ galima atsiimti' : rel.accepted ? `užduotis ${Math.min(rel.progress, q.target)}/${q.target}` : '❗ turi užduotį';
    return { npc: n, rel, quest: q, ready, badge, line: this.npcLine(p, n, rel) };
  }

  /** Užduotys, kurias verta matyti Misijų ekrane: priimtos arba laukiančios. */
  npcQuestList(p) {
    return this.npcsFor(p).map((n) => this.npcSummary(p, n)).filter((s) => s.quest && (s.rel.accepted || s.rel.trust > 0 || s.rel.talked_day));
  }

  npcView(p, n) {
    const rel = this.npcRel(p.user_id, n.id);
    return { npc: n, rel, quest: this.npcQuest(n, rel), line: this.npcLine(p, n, rel), loc: getLocation(n.location),
      perkActive: !!n.perk && rel.trust >= PERK_TRUST, options: this.npcOptions(p, n, rel), done: rel.step >= n.quests.length };
  }

  npcOptions(p, n, rel) {
    const opts = [];
    const day = this.day();
    const talkGain = rel.talk_trust < TALK_TRUST_CAP && rel.trust < MAX_TRUST;
    opts.push({
      key: 'talk', group: 'Pokalbis', label: '💬 Pasikalbėti', sub: 'Kartą per dieną – patarimas.' + (talkGain ? ' Pažintis +1.' : ''),
      gain: talkGain ? '+1 pažintis' : 'patarimas',
      disabled: rel.talked_day === day, reason: rel.talked_day === day ? 'Šiandien jau kalbėjotės – grįžk rytoj' : null,
      run: () => {
        const r = this.npcRel(p.user_id, n.id);
        r.talked_day = day;
        if (r.talk_trust < TALK_TRUST_CAP && r.trust < MAX_TRUST) { r.talk_trust++; r.trust++; }
        this.saveNpcRel(r);
        const tip = n.tips.length ? n.tips[hash(`${p.user_id}:${n.id}:${day}:tip`) % n.tips.length] : this.npcLine(p, n, r);
        return { msg: `${n.name}: „${tip}“` };
      },
    });
    const q = this.npcQuest(n, rel);
    if (q) {
      const rw = q.reward;
      const gain = [rw.cash && `+$${rw.cash}`, rw.rep && `+${rw.rep} Rep`, rw.scrap && `+${rw.scrap} Scrap`,
        rw.heat && `Heat ${rw.heat}%`, rw.trust && `+${rw.trust} pažintis`].filter(Boolean).join(' · ');
      if (!rel.accepted) {
        opts.push({ key: 'accept', group: 'Užduotis', label: `📜 Priimti: ${q.name}`, sub: q.text, gain,
          run: () => {
            const r = this.npcRel(p.user_id, n.id);
            r.accepted = 1; r.progress = 0;
            this.saveNpcRel(r);
            return { msg: `Užduotis priimta: ${q.name}` };
          } });
      } else {
        const deliver = q.kind === 'deliver';
        const ready = deliver || rel.progress >= q.target;
        opts.push({ key: 'claim', group: 'Užduotis', label: `${deliver ? '📦 Atiduoti' : '🏁 Atsiskaityti'}: ${q.name}`,
          sub: `${q.text}${deliver ? '' : ` Progresas ${Math.min(rel.progress, q.target)}/${q.target}.`}`,
          cost: deliver ? { ...q.deliver } : {}, gain,
          disabled: !ready, reason: ready ? null : `Dar nepadaryta (${Math.min(rel.progress, q.target)}/${q.target})`,
          run: (pl) => this.npcComplete(pl, n, q) });
      }
    }
    const loc = getLocation(n.location);
    return this.validate(p, opts.map((o) => ({ cost: {}, ...o })), this.locationLock(p, loc));
  }

  npcComplete(p, n, q) {
    const rw = q.reward;
    if (rw.cash) this.earn(p, rw.cash);
    if (rw.rep) { p.rep += rw.rep; this.gainXp(p); }
    if (rw.scrap) p.scrap += rw.scrap;
    if (rw.heat) this.changeHeat(p, rw.heat);
    const r = this.npcRel(p.user_id, n.id);
    const before = r.trust;
    r.trust = Math.min(MAX_TRUST, r.trust + (rw.trust ?? 0));
    r.step += 1; r.accepted = 0; r.progress = 0;
    this.saveNpcRel(r);
    const perkNow = n.perk && before < PERK_TRUST && r.trust >= PERK_TRUST ? ` · 🤝 atrakinta: ${n.perk.text}` : '';
    const msg = `✔ ${n.name}: „${q.name}“ įvykdyta${rw.cash ? `, +$${rw.cash}` : ''}${rw.rep ? `, +${rw.rep} Rep` : ''}${perkNow}`;
    this.event(p.user_id, msg);
    return { msg };
  }

  npcPerform(userId, npcId, key) {
    const n = getNpc(npcId) ?? fail('Tokio žmogaus nėra');
    return tx(this.db, () => {
      const p = this.getPlayer(userId);
      if (!this.npcVisible(p, n)) fail('Tokio žmogaus nėra');
      const opt = this.npcOptions(p, n, this.npcRel(userId, n.id)).find((o) => o.key === key) ?? fail('Toks veiksmas negalimas');
      if (opt.disabled) fail(opt.reason ?? 'Negalima');
      if (opt.cost.ap || opt.cost.cash || opt.cost.scrap) this.pay(p, opt.cost);
      const result = opt.run(p) ?? {};
      this.savePlayer(p);
      return { ok: true, ...result };
    });
  }

  /** Priimtų NPC užduočių progresas – tas pats įvykių kanalas kaip dienos misijų. */
  bumpNpc(p, kind, amount) {
    for (const n of NPCS) {
      const idx = n.quests.findIndex((q) => q.kind === kind);
      if (idx < 0) continue;
      for (let i = idx; i < n.quests.length; i++) {
        if (n.quests[i].kind !== kind) continue;
        this.db.prepare('UPDATE npc_rel SET progress = MIN(?, progress + ?) WHERE user_id = ? AND npc_id = ? AND step = ? AND accepted = 1')
          .run(n.quests[i].target, amount, p.user_id, n.id, i);
      }
    }
  }

  // ════════════════ Misijos ir reitingas ════════════════

  // ════════════════ Efektai ekrane (FX): lygis, grobis, siužetas, rajonai ════════════════
  pushFx(userId, kind, data) {
    this.db.prepare('INSERT INTO player_fx (user_id, at, kind, data) VALUES (?, ?, ?, ?)').run(userId, this.now(), kind, JSON.stringify(data));
  }
  pendingFx(userId) {
    return this.db.prepare('SELECT * FROM player_fx WHERE user_id = ? ORDER BY id LIMIT 6').all(userId).map((r) => ({ id: r.id, kind: r.kind, ...JSON.parse(r.data) }));
  }
  clearFx(userId, upTo) {
    this.db.prepare('DELETE FROM player_fx WHERE user_id = ? AND id <= ?').run(userId, upTo);
  }

  /** Atlygis: { cash, rep, xp, scrap, ap, items:{id:qty}, drop:tier } → p pakeičiamas, grąžinami „čipai“ UI. */
  grantReward(p, r) {
    const chips = [];
    if (r.cash) { this.earn(p, r.cash); chips.push({ k: 'cash', t: `+$${r.cash}` }); }
    if (r.rep) { p.rep += r.rep; chips.push({ k: 'rep', t: `+${r.rep} Rep` }); }
    if (r.rep) this.gainXp(p);
    if (r.scrap) { p.scrap += r.scrap; chips.push({ k: 'scrap', t: `+${r.scrap} Scrap` }); }
    if (r.ap) { p.ap = Math.min(R.AP_MAX, p.ap + r.ap); chips.push({ k: 'ap', t: `+${r.ap} AP` }); }
    for (const [id, qty] of Object.entries(r.items ?? {})) {
      this.db.prepare('INSERT INTO consumables (user_id, item_id, qty) VALUES (?, ?, ?) ON CONFLICT(user_id, item_id) DO UPDATE SET qty = qty + ?').run(p.user_id, id, qty, qty);
      chips.push({ k: 'item', t: `${getConsumable(id).name} ×${qty}` });
    }
    if (r.drop) {
      const pool = GEAR.filter((g) => g.tier === p.tier);
      const g = pool[Math.floor(this.rng() * pool.length)] ?? pool[0];
      const q = 1 + (this.rng() < 0.25 ? 1 : 0);
      const msg = this.addItem(p, g.id, q);
      chips.push({ k: /pilnas/.test(msg) ? 'miss' : 'loot', t: msg.replace(/^🎁 Radai: /, '🎁 ') });
    }
    return chips;
  }

  // ════════════════ Siužetas „Kelias į Karūną“ ════════════════
  sceneFx(i) {
    const st = STORY[i];
    if (!st) return { title: 'Epilogas', chapter: 'Karūna', lines: EPILOGUE, goal: null };
    return { title: st.title, chapter: chapterOf(st.chapter).name, lines: st.scene, goal: st.goalText, href: st.href };
  }
  storyProgress(p, st) {
    const g = st.goal;
    if (g.type === 'count') return Math.min(g.target, p.story_prog);
    if (g.stat === 'weapon') return p.weapon ? 1 : 0;
    if (g.stat === 'level') return Math.min(g.target, p.level);
    if (g.stat === 'tier') return Math.min(g.target, p.tier);
    return 0;
  }
  storyView(p) {
    const i = p.story_step ?? 0;
    const st = STORY[i];
    const past = STORY.slice(0, i).map((x) => ({ ...x, chapterName: chapterOf(x.chapter).name }));
    if (!st) return { finished: true, past, epilogue: EPILOGUE, total: STORY.length, index: i };
    const cur = this.storyProgress(p, st);
    return { finished: false, step: st, index: i, total: STORY.length, chapter: chapterOf(st.chapter), cur, target: st.goal.target, done: cur >= st.goal.target, past };
  }
  bumpStory(p, kind, amount) {
    const st = STORY[p.story_step ?? 0];
    if (!st || st.goal.type !== 'count' || st.goal.event !== kind) return;
    p.story_prog = Math.min(st.goal.target, (p.story_prog ?? 0) + amount);
    this.db.prepare('UPDATE players SET story_prog = ? WHERE user_id = ?').run(p.story_prog, p.user_id);
  }
  claimStory(userId) {
    return tx(this.db, () => {
      const p = this.getPlayer(userId);
      const v = this.storyView(p);
      if (v.finished) fail('Siužetas jau baigtas');
      if (!v.done) fail(`Dar neįvykdyta: ${v.step.goalText} (${v.cur}/${v.target})`);
      const chips = this.grantReward(p, v.step.reward);
      p.story_step = v.index + 1;
      p.story_prog = 0;
      this.savePlayer(p);
      this.event(userId, `📖 „${v.step.title}“ įvykdyta.`);
      this.pushFx(userId, 'story', { title: v.step.title, chapter: v.chapter.name, chips });
      this.pushFx(userId, 'scene', this.sceneFx(p.story_step));
      return { msg: `„${v.step.title}“ įvykdyta!` };
    });
  }

  // ════════════════ Dienos prizas (prisijungimo serija) ════════════════
  dayNo() { return Math.floor(this.now() / 86_400_000); }
  dailyPrize(p) {
    const today = this.dayNo();
    const claimed = p.login_day === today;
    const keeps = p.login_day === today - 1;
    const streak = claimed ? p.login_streak : keeps ? p.login_streak + 1 : 1;
    const day = ((streak - 1) % DAILY_PRIZES.length) + 1;
    const scale = (r) => ({ ...r, cash: r.cash ? r.cash * p.tier : 0, scrap: r.scrap ? r.scrap * p.tier : 0 });
    return { claimed, streak, day, prizes: DAILY_PRIZES.map(scale), broken: !claimed && !keeps && p.login_day > 0 && p.login_streak > 1 };
  }
  claimDaily(userId) {
    return tx(this.db, () => {
      const p = this.getPlayer(userId);
      this.requireFeature(p, 'daily');
      const d = this.dailyPrize(p);
      if (d.claimed) fail('Šiandienos prizą jau atsiėmei – grįžk rytoj');
      const chips = this.grantReward(p, d.prizes[d.day - 1]);
      p.login_day = this.dayNo();
      p.login_streak = d.streak;
      this.savePlayer(p);
      this.pushFx(userId, 'daily', { day: d.day, streak: d.streak, chips });
      return { msg: `Dienos prizas (${d.day} d.) atsiimtas` };
    });
  }

  day() { return new Date(this.now()).toISOString().slice(0, 10); }

  missions(p) {
    const day = this.day();
    let rows = this.db.prepare('SELECT * FROM missions WHERE user_id = ? AND day = ?').all(p.user_id, day);
    if (!rows.length) {
      const pool = MISSION_TEMPLATES.filter((m) => m.minTier <= p.tier);
      const rng = createRng(hash(`${p.user_id}:${day}`));
      const picked = pool.map((m) => [rng(), m]).sort((a, b) => a[0] - b[0]).slice(0, 3).map(([, m]) => m);
      for (const m of picked) this.db.prepare('INSERT INTO missions (user_id, day, template_id) VALUES (?, ?, ?)').run(p.user_id, day, m.id);
      rows = this.db.prepare('SELECT * FROM missions WHERE user_id = ? AND day = ?').all(p.user_id, day);
    }
    return rows.map((r) => ({ ...r, tpl: MISSION_TEMPLATES.find((m) => m.id === r.template_id) }));
  }

  bumpMission(p, kind, amount) {
    this.bumpNpc(p, kind, amount);
    this.bumpStory(p, kind, amount);
    const day = this.day();
    for (const tpl of MISSION_TEMPLATES.filter((m) => m.kind === kind)) {
      this.db.prepare('UPDATE missions SET progress = MIN(?, progress + ?) WHERE user_id = ? AND day = ? AND template_id = ? AND claimed = 0')
        .run(tpl.target, amount, p.user_id, day, tpl.id);
    }
  }

  claimMission(userId, templateId) {
    return tx(this.db, () => {
      const p = this.getPlayer(userId);
      this.requireFeature(p, 'missions');
      const m = this.missions(p).find((x) => x.template_id === templateId) ?? fail('Misija nerasta');
      if (m.claimed) fail('Jau atsiimta');
      if (m.progress < m.tpl.target) fail('Misija dar neįvykdyta');
      this.db.prepare('UPDATE missions SET claimed = 1 WHERE user_id = ? AND day = ? AND template_id = ?').run(userId, m.day, templateId);
      p.cash += m.tpl.reward.cash;
      p.rep += m.tpl.reward.rep;
      this.gainXp(p);
      this.savePlayer(p);
      return { msg: `Misija „${m.tpl.name}“: +$${m.tpl.reward.cash}, +${m.tpl.reward.rep} Rep` };
    });
  }

  ranking(limit = 20) {
    return this.db.prepare(`SELECT u.username, p.rep, p.wins, p.crowned, p.user_id FROM players p JOIN users u ON u.id = p.user_id
      ORDER BY p.crowned DESC, p.rep DESC, p.wins DESC LIMIT ?`).all(limit)
      .map((r, i) => ({ ...r, pos: i + 1, rank: R.rankOf(r.rep, !!r.crowned) }));
  }
}

function hash(s) {
  let h = 2166136261;
  for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}
