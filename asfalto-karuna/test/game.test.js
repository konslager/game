import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/db.js';
import { Game } from '../src/game/game.js';
import { createRng } from '../src/engine/rng.js';
import { LOCATIONS, DISTRICTS, breadcrumb } from '../src/data/locations.js';
import { getActivity } from '../src/data/activities.js';
import * as R from '../src/game/economy.js';

function setup(seed = 1) {
  let t = Date.UTC(2026, 11, 20, 12);
  const game = new Game(openDb(), { now: () => t, rng: createRng(seed) });
  const id = game.register('Tadas', 'slaptas1');
  const set = (fields) => { const p = game.getPlayer(id); Object.assign(p, fields); game.savePlayer(p); return game.getPlayer(id); };
  return { game, id, set, advance: (ms) => { t += ms; }, p: () => game.getPlayer(id) };
}
const opt = (game, p, locId, key) => game.options(p, LOCATIONS.find((l) => l.id === locId)).find((o) => o.key === key);
const winActiveBattle = (game, id) => {
  const row = game.activeBattleRow(id);
  const st = JSON.parse(row.state);
  st.enemy.hp = 1; st.enemy.agi = 0; st.player.agi = 99;
  game.db.prepare('UPDATE battles SET state = ? WHERE id = ?').run(JSON.stringify(st), row.id);
  return game.battleAct(id, 'attack');
};

test('duomenų modelis: 4 rajonai × 4 vietovės, unikalūs id, breadcrumb', () => {
  assert.equal(DISTRICTS.length, 4);
  for (const d of DISTRICTS) assert.equal(LOCATIONS.filter((l) => l.district === d.id).length, 4, d.id);
  assert.equal(new Set(LOCATIONS.map((l) => l.id)).size, 16);
  assert.deepEqual(breadcrumb('kiemu-narvas').map((c) => c.label), ['Miestas', '1. Skersgatviai', 'Kiemų narvas']);
});

test('Tier 1 žaidėjas mato tik savo rajoną + kito rajono pavadinimą ir sąlygą; Tier 3–4 nerodomi', () => {
  const { game, p } = setup();
  const map = game.mapView(p());
  assert.deepEqual(map.map((d) => d.id), ['t1', 't2']);
  assert.equal(map[0].lock, null);
  assert.equal(map[0].locations.length, 4);
  assert.match(map[1].lock, /300 Rep.*Geležinis/);
  assert.deepEqual(map[1].locations, [], 'užrakinto rajono vietovės neatskleidžiamos');
  assert.equal(game.isVisible(p(), 't3'), false);
  const fights = game.sections(p(), ['arena', 'betArena', 'survivalArena', 'championArena']);
  assert.deepEqual(fights.map((x) => x.loc.id), ['kiemu-narvas']);
  assert.deepEqual(game.sections(p(), ['hustle', 'contracts', 'council']).map((x) => x.loc.id), ['kiosku-taskas']);
});

test('atrakinus Tier 2 – matomas Tier 3 pavadinimas su sąlyga, Tier 4 – ne', () => {
  const { game, set } = setup();
  const p = set({ level: 20, rep: 400, bosses: ['gelezinis'] });
  assert.deepEqual(game.mapView(p).map((d) => d.id), ['t1', 't2', 't3']);
});

test('areštas: nepavykęs nelegalus sukimas gali baigtis areštinėje; veiksmai blokuojami; užstatas išlaisvina', () => {
  let arrested = null;
  for (let s = 1; s <= 60 && !arrested; s++) {
    const t = setup(s);
    t.set({ heat: 60, ap: 20, cash: 2000 });
    const r = t.game.perform(t.id, 'kiosku-taskas', 'do:telefonai');
    if (r.redirect === '/jail') arrested = t;
  }
  assert.ok(arrested, 'per 60 bandymų turėjo įvykti areštas');
  const { game, id, advance } = arrested;
  let p = game.getPlayer(id);
  assert.equal(p.arrests, 1);
  assert.ok(p.jailedMs > 0);
  assert.ok(game.options(p, LOCATIONS.find((l) => l.id === 'kiosku-taskas')).every((o) => o.disabled && /areštinėje/.test(o.reason)));
  const { bail } = game.jailInfo(p);
  const cash = p.cash;
  game.bail(id);
  p = game.getPlayer(id);
  assert.equal(p.jailedMs, 0);
  assert.equal(p.cash, cash - bail);
  assert.ok(advance);
});

test('areštas baigiasi savaime praėjus laikui; tikimybė rodoma prie mygtuko', () => {
  const { game, id, set, advance } = setup();
  set({ jailed_until: Date.UTC(2026, 11, 20, 12) + 5 * 60_000, heat: 40 });
  assert.ok(game.getPlayer(id).jailedMs > 0);
  advance(5 * 60_000 + 1);
  const p = game.getPlayer(id);
  assert.equal(p.jailedMs, 0);
  const o = opt(game, p, 'kiosku-taskas', 'do:telefonai');
  assert.equal(Math.round(o.arrest * 100), Math.round(R.arrestChance(p.heat + 14) * 100));
});

test('rajono atrakinimas: reikia ir Rep, ir įveikto boso', () => {
  const { game, id, set } = setup();
  set({ level: 20, rep: 500 });
  assert.match(game.mapView(game.getPlayer(id))[1].lock, /Geležinis/);
  set({ hp: 999, vit: 50 });
  game.perform(id, 'kiemu-narvas', 'fight:gelezinis');
  const b = winActiveBattle(game, id);
  assert.equal(b.status, 'won');
  assert.equal(game.mapView(game.getPlayer(id))[1].lock, null);
  assert.equal(game.getPlayer(id).tier, 2);
});

test('kiekvienas mygtukas turi kainą ir (kur prasminga) tikimybę; užrakintoje vietovėje – disabled su priežastimi', () => {
  const { game, set } = setup();
  const p = set({ level: 20, rep: 5000, bosses: ['gelezinis', 'kapitonas', 'seselis'], cash: 99999, scrap: 99 });
  for (const loc of LOCATIONS) {
    for (const o of game.options(p, loc)) {
      assert.ok(o.key && o.label && o.cost, `${loc.id} ${o.key}`);
      if (o.fight || /^do:/.test(o.key)) assert.ok(o.chance >= 0 && o.chance <= 1, `${loc.id} ${o.key} chance`);
    }
  }
  const fresh = setup().p();
  const locked = setup().game.options(fresh, LOCATIONS.find((l) => l.id === 'chop-shop'));
  assert.ok(locked.every((o) => o.disabled && /Reikia/.test(o.reason)));
});

test('sukimas: sėkmės tikimybė rodoma iš anksto ir Heat 40–69% ją mažina 10 p.p.', () => {
  const { game, set } = setup();
  const a = getActivity('cigaretes');
  const cool = opt(game, set({ heat: 10 }), 'kiosku-taskas', 'do:cigaretes').chance;
  const warm = opt(game, set({ heat: 50 }), 'kiosku-taskas', 'do:cigaretes').chance;
  assert.equal(Math.round(cool * 1000), Math.round((a.baseSuccess + 5 * 0.005) * 1000));
  assert.equal(Math.round((cool - warm) * 100), 10);
});

test('sukimas keičia $, Rep, Heat ir nuskaičiuoja AP', () => {
  const { game, id, set } = setup(7);
  set({ heat: 0, ap: 20, cash: 100 });
  const r = game.perform(id, 'kiosku-taskas', 'do:cigaretes');
  const p = game.getPlayer(id);
  assert.equal(p.ap, 18);
  assert.ok(p.heat === 4 || p.heat === 8, String(p.heat));
  assert.ok(r.ok ? p.cash > 100 && p.rep === 6 : p.cash < 100);
});

test('klinika: +25% kaina, kai Heat ≥ 40%', () => {
  const { game, set } = setup();
  const cheap = opt(game, set({ heat: 0, hp: 50 }), 'nelegali-klinika', 'partial').cost.cash;
  const pricey = opt(game, set({ heat: 45, hp: 50 }), 'nelegali-klinika', 'partial').cost.cash;
  assert.equal(pricey, Math.round(cheap * 1.25));
});

test('Heat ≥ 70%: legalios vietovės (Lombardas, Apsaugos biuras) užsidaro', () => {
  const { game, set } = setup();
  const p = set({ level: 20, heat: 75, rep: 5000, bosses: ['gelezinis', 'kapitonas'] });
  assert.match(game.locationLock(p, LOCATIONS.find((l) => l.id === 'lombardas')), /Per karšta/);
  assert.match(game.locationLock(p, LOCATIONS.find((l) => l.id === 'apsaugos-biuras')), /Per karšta/);
  assert.equal(game.locationLock(p, LOCATIONS.find((l) => l.id === 'kiosku-taskas')), null);
});

test('Heat ≥ 70%: po sukimo gali įvykti pasala (priverstinė kova)', () => {
  let ambushes = 0;
  for (let s = 1; s <= 40; s++) {
    const { game, id, set } = setup(s);
    set({ heat: 75, ap: 20, cash: 1000 });
    const r = game.perform(id, 'kiosku-taskas', 'do:cigaretes');
    if (r.redirect === '/battle') { ambushes++; assert.equal(game.activeBattleRow(id).mode, 'ambush'); }
  }
  assert.ok(ambushes >= 3 && ambushes <= 16, `pasalų: ${ambushes}/40`);
});

test('Heat 100%: reidas – -30% nebankinių grynųjų, AP = 0, Heat → 25%; bankas saugo', () => {
  const { game, id, set } = setup();
  const p = set({ cash: 1000, bank: 5000, heat: 95, ap: 10 });
  game.changeHeat(p, 10);
  game.savePlayer(p);
  const after = game.getPlayer(id);
  assert.equal(after.cash, 700);
  assert.equal(after.bank, 5000);
  assert.equal(after.ap, 0);
  assert.equal(after.heat, R.RAID.heatAfter);
});

test('laikas: AP atsistato, Heat mažėja', () => {
  const { id, set, advance, game } = setup();
  set({ ap: 0, heat: 30 });
  advance(R.AP_REGEN_MS * 5);
  const p = game.getPlayer(id);
  assert.equal(p.ap, 5);
  assert.equal(p.heat, 30 - Math.floor((R.AP_REGEN_MS * 5) / R.HEAT_DECAY_MS));
});

test('Bokso salė: statas +1 už AP ir $, kaina auga', () => {
  const { game, id, set } = setup();
  set({ level: 20, rep: 400, bosses: ['gelezinis'], cash: 5000 });
  const c1 = opt(game, game.getPlayer(id), 'bokso-sale', 'train:vit').cost.cash;
  game.perform(id, 'bokso-sale', 'train:vit');
  const p = game.getPlayer(id);
  assert.equal(p.vit, 6);
  assert.equal(p.maxHp, 120);
  assert.ok(opt(game, p, 'bokso-sale', 'train:str').cost.cash > c1);
});

test('Lombardas → užsidėti → Modų dirbtuvės (Scrap) didina WeaponBonus; Juodoji rinka išardo į Scrap', () => {
  const { game, id, set } = setup();
  set({ level: 20, cash: 5000, rep: 2000, bosses: ['gelezinis', 'kapitonas'], scrap: 50 });
  game.perform(id, 'lombardas', 'buy:kastetas');
  const inv = game.gearOf(id)[0];
  game.equip(id, inv.id);
  assert.equal(game.getPlayer(id).weaponBonus, 3);
  game.perform(id, 'modu-dirbtuves', `up:${inv.id}`);
  assert.equal(game.getPlayer(id).weaponBonus, 4); // 3 × 1.25
  game.perform(id, 'lombardas', 'buy:odine-striuke');
  const jacket = game.gearOf(id).find((g) => !g.equipped);
  const scrap = game.getPlayer(id).scrap;
  game.perform(id, 'juodoji-rinka', `scrap:${jacket.id}`);
  assert.ok(game.getPlayer(id).scrap > scrap);
});

test('Klubas „Rūdys“: statymas nuskaičiuojamas, laimėjus išmokama × koeficientas', () => {
  const { game, id, set } = setup();
  set({ level: 20, cash: 1000, rep: 400, bosses: ['gelezinis'], hp: 999, vit: 50 });
  game.perform(id, 'klubas-rudys', 'fight:krovikas:200');
  assert.equal(game.getPlayer(id).cash, 800);
  winActiveBattle(game, id);
  assert.equal(game.getPlayer(id).cash, 800 + 90 + Math.round(200 * 1.6));
});

test('Velvet: 3 kovų serija, tarp kovų tik +30% HP, gydytis klinikoje negalima', () => {
  const { game, id, set } = setup();
  set({ level: 20, rep: 1000, bosses: ['gelezinis', 'kapitonas'], ap: 20, vit: 50, hp: 500 });
  game.perform(id, 'velvet', 'series');
  winActiveBattle(game, id);
  let p = game.getPlayer(id);
  assert.equal(p.velvet_stage, 2);
  assert.ok(opt(game, p, 'nelegali-klinika', 'full').disabled);
  game.perform(id, 'velvet', 'fight:kobra:cont');
  winActiveBattle(game, id);
  game.perform(id, 'velvet', 'fight:daktaras:cont');
  const cashBefore = game.getPlayer(id).cash;
  winActiveBattle(game, id);
  p = game.getPlayer(id);
  assert.equal(p.velvet_stage, 0);
  assert.equal(p.cash, cashBefore + 300 + R.VELVET.bonus.cash);
});

test('Klubo baras: be nuosavybės – tik pirkimas; nupirkus – Heat -25', () => {
  const { game, id, set } = setup();
  set({ level: 20, rep: 1000, bosses: ['gelezinis', 'kapitonas'], cash: 5000, heat: 60 });
  assert.deepEqual(game.options(game.getPlayer(id), LOCATIONS.find((l) => l.id === 'klubo-baras')).map((o) => o.key), ['buybar']);
  game.perform(id, 'klubo-baras', 'buybar');
  game.perform(id, 'klubo-baras', 'cover');
  assert.equal(game.getPlayer(id).heat, 35);
});

test('Tarybos kambarys nulina Heat; Nuosava Arena kaupia pasyvias pajamas', () => {
  const { game, id, set, advance } = setup();
  set({ level: 20, rep: 3000, bosses: ['gelezinis', 'kapitonas', 'seselis'], cash: 20000, heat: 50 });
  game.perform(id, 'tarybos-kambarys', 'bribe');
  assert.equal(game.getPlayer(id).heat, 0);
  game.perform(id, 'nuosava-arena', 'arena-up');
  advance(2 * 3600_000);
  const cash = game.getPlayer(id).cash;
  game.perform(id, 'nuosava-arena', 'collect');
  assert.equal(game.getPlayer(id).cash, cash + 500);
});

test('dienos misijos: 3 per dieną, progresas ir atsiėmimas', () => {
  const { game, id, set } = setup();
  const p = set({ hp: 999, vit: 50 });
  const ms = game.missions(p);
  assert.equal(ms.length, 3);
  game.db.prepare("UPDATE missions SET progress = 999 WHERE user_id = ?").run(id);
  const r = game.claimMission(id, ms[0].template_id);
  assert.match(r.msg, /\+\$/);
  assert.throws(() => game.claimMission(id, ms[0].template_id), /Jau atsiimta/);
});

test('kovos metu kitų vietovių veiksmai blokuojami', () => {
  const { game, id } = setup();
  game.perform(id, 'kiemu-narvas', 'fight:sunekas');
  assert.throws(() => game.perform(id, 'kiosku-taskas', 'do:cigaretes'), /užbaik aktyvią kovą/);
});

test('XP ir lygiai: pergalė duoda Rep×2 XP, lygis – 2 stato taškai, kuriuos paskirstai', () => {
  const { game, id, set } = setup();
  set({ hp: 999, vit: 50 });
  game.perform(id, 'kiemu-narvas', 'fight:petras');
  winActiveBattle(game, id);
  let p = game.getPlayer(id);
  assert.equal(p.xp, 18 * R.XP_PER_REP);
  assert.equal(p.level, 1);
  game.gainXp(p, R.xpToNext(1) - p.xp);
  game.savePlayer(p);
  p = game.getPlayer(id);
  assert.equal(p.level, 2);
  assert.equal(p.stat_points, 2);
  game.spendStatPoint(id, 'str');
  game.spendStatPoint(id, 'agi');
  p = game.getPlayer(id);
  assert.equal(p.str, 11);
  assert.equal(p.agi, 6);
  assert.throws(() => game.spendStatPoint(id, 'def'), /Neturi laisvų/);
});

test('lygių kreivė nėra lengva: iki 5 lygio reikia ~1000 XP (~30 T1 pergalių)', () => {
  let total = 0;
  for (let l = 1; l < 5; l++) total += R.xpToNext(l);
  assert.ok(total >= 900 && total <= 1200, String(total));
  // statų sumos lygiai atitinka balanso build'us: 5 lvl → +8 taškų
  assert.equal(4 * R.STAT_POINTS_PER_LEVEL, 8);
});

test('rajonui reikia ir lygio: 300 Rep + bosas, bet 4 lygis – Tier 2 dar užrakintas', () => {
  const { game, set } = setup();
  const p = set({ level: 4, rep: 400, bosses: ['gelezinis'] });
  assert.match(game.mapView(p)[1].lock, /5 lygio \(turi 4\)/);
  assert.equal(game.mapView(set({ level: 5 }))[1].lock, null);
});

test('pralaimėjus gaunama tik 20% XP', () => {
  const { game, id, set } = setup();
  set({ hp: 999, vit: 50 });
  game.perform(id, 'kiemu-narvas', 'fight:petras');
  const row = game.activeBattleRow(id);
  const st = JSON.parse(row.state);
  st.player.hp = 1; st.enemy.agi = 99;
  game.db.prepare('UPDATE battles SET state = ? WHERE id = ?').run(JSON.stringify(st), row.id);
  game.battleAct(id, 'heal');
  assert.equal(game.getPlayer(id).xp, Math.round(18 * R.XP_PER_REP * R.LOSS_XP_SHARE));
});

test('HP atsistato savaime ne kovoje (+1% MaxHP / 2 min) ir rodomas laukimo laikas', () => {
  const { game, id, set, advance } = setup();
  set({ hp: 50 });
  let p = game.getPlayer(id);
  assert.equal(p.hpRegen, 2);
  assert.equal(p.hpFullMin, 60); // 60 HP / 2 = 30 tick'ų × 2 min
  advance(20 * 60_000);
  p = game.getPlayer(id);
  assert.equal(p.hp, 70);
  assert.equal(p.hpFullMin, 40);
  set({ hp: 10 });
  const o = opt(game, game.getPlayer(id), 'kiemu-narvas', 'fight:sunekas');
  assert.match(o.reason, /palauk ~\d+ min/);
});
