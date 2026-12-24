// Inventorius: talpa, užsidėjimas, gerinimas (darbastalis / dirbtuvės, rizika), išardymas, užraktas, kokybė, iškritimas.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/db.js';
import { Game } from '../src/game/game.js';
import { getGear, itemBonus, scrapValue, invCapacity, UPGRADE } from '../src/data/items.js';
import { getEnemy } from '../src/data/enemies.js';

const scripted = (...vals) => { let i = 0; const r = () => vals[Math.min(i++, vals.length - 1)]; r.int = (a) => a; return r; };

function setup(...rng) {
  let t = Date.UTC(2026, 11, 20, 12);
  const game = new Game(openDb(), { allFeatures: true, now: () => t, rng: scripted(...(rng.length ? rng : [0.99])) });
  const id = game.register('Tadas', 'slaptas1');
  const set = (fields) => { const p = game.getPlayer(id); Object.assign(p, fields); game.savePlayer(p); return game.getPlayer(id); };
  const give = (gid, level = 0, quality = 0) => game.db.prepare('INSERT INTO inventory (user_id, item_id, level, quality) VALUES (?,?,?,?)').run(id, gid, level, quality).lastInsertRowid;
  return { game, id, set, give, p: () => game.getPlayer(id) };
}
const iopt = (game, p, key) => game.inventoryOptions(p).find((o) => o.key === key);
const winActiveBattle = (game, id) => {
  const row = game.activeBattleRow(id);
  const st = JSON.parse(row.state);
  st.enemy.hp = 1; st.enemy.agi = 0; st.player.agi = 99;
  game.db.prepare('UPDATE battles SET state = ? WHERE id = ?').run(JSON.stringify(st), row.id);
  return game.battleAct(id, 'attack');
};

test('kokybė ir lygis didina bonusą; aukšti lygiai – mažesnis prieaugis', () => {
  const g = getGear('beisbolo-lazda');
  assert.equal(itemBonus(g, 0), 6);
  assert.equal(itemBonus(g, 5), Math.round(6 * 2.25));
  assert.equal(itemBonus(g, 10), Math.round(6 * 2.75));
  assert.ok(itemBonus(g, 0, 3) > itemBonus(g, 0, 0));
});

test('užsidėti / nusiimti per inventorių keičia status', () => {
  const { game, id, give, p } = setup();
  const k = Number(give('kastetas', 0, 2));
  game.inventoryPerform(id, `equip:${k}`);
  assert.equal(p().weaponBonus, itemBonus(getGear('kastetas'), 0, 2));
  game.inventoryPerform(id, `equip:${k}`);
  assert.equal(p().weaponBonus, 0);
});

test('darbastalis: +1…+3 visada pavyksta, kainuoja Scrap ir $; virš +5 – tik dirbtuvėse', () => {
  const { game, id, give, set, p } = setup();
  set({ scrap: 500, cash: 5000 });
  const k = Number(give('kastetas'));
  for (let i = 0; i < 3; i++) game.inventoryPerform(id, `up:${k}`);
  assert.equal(game.gearOf(id)[0].level, 3);
  assert.equal(p().scrap, 500 - (5 + 10 + 15));
  assert.equal(p().cash, 5000 - (20 + 40 + 60));
  game.db.prepare('UPDATE inventory SET level = 5 WHERE id = ?').run(k);
  assert.match(iopt(game, p(), `up:${k}`).reason, /profesionalios dirbtuvės/);
});

test('nuo +4 gali nepavykti: prarandamos medžiagos; nuo +5 – lygis krenta', () => {
  const { game, id, give, set, p } = setup(0.99);
  set({ scrap: 500, cash: 5000 });
  const k = Number(give('kastetas', 3));
  assert.equal(iopt(game, p(), `up:${k}`).chance, UPGRADE.chance(3));
  const r = game.inventoryPerform(id, `up:${k}`);
  assert.match(r.msg, /Nepavyko/);
  assert.equal(game.gearOf(id)[0].level, 3);
  assert.ok(p().scrap < 500);
  set({ level: 20, rep: 3300, bosses: ['gelezinis', 'kapitonas'] });
  game.db.prepare('UPDATE inventory SET level = 6 WHERE id = ?').run(k);
  const r2 = game.perform(id, 'modu-dirbtuves', `up:${k}`);
  assert.match(r2.msg, /sugadintas: \+6 → \+5/);
});

test('išardymas: grąžina Scrap (daugiau už gerintus ir retus); užsidėto ir užrakinto – negalima', () => {
  const { game, id, give, p } = setup();
  const a = Number(give('kastetas', 0, 0));
  const b = Number(give('kastetas', 3, 2));
  assert.ok(scrapValue(getGear('kastetas'), 3, 2) > scrapValue(getGear('kastetas'), 0, 0));
  game.inventoryPerform(id, `lock:${b}`);
  assert.match(iopt(game, p(), `scrap:${b}`).reason, /Užrakintas/);
  game.inventoryPerform(id, `equip:${a}`);
  assert.match(iopt(game, p(), `scrap:${a}`).reason, /nusiimk/);
  game.inventoryPerform(id, `equip:${a}`);
  game.inventoryPerform(id, `scrap:${a}`);
  assert.equal(p().scrap, scrapValue(getGear('kastetas')));
  assert.equal(game.gearOf(id).length, 1);
});

test('„išardyti šlamštą“ – tik neužsidėti, neužrakinti, įprastos kokybės', () => {
  const { game, id, give, p } = setup();
  give('kastetas'); give('odine-striuke'); give('kastetas', 0, 1);
  const eq = Number(give('beisbolo-lazda'));
  game.inventoryPerform(id, `equip:${eq}`);
  game.inventoryPerform(id, 'junk');
  assert.deepEqual(game.gearOf(id).map((g) => g.item_id).sort(), ['beisbolo-lazda', 'kastetas']);
  assert.ok(p().scrap > 0);
});

test('talpa: pilnas inventorius blokuoja pirkimą, iškritęs daiktas paliekamas', () => {
  const { game, id, give, p } = setup(0);
  for (let i = 0; i < invCapacity(1); i++) give('kastetas');
  const lomb = { id: 'lombardas', type: 'pawnshop', district: 't1', legal: true };
  assert.match(game.options(p(), lomb).find((o) => o.key === 'buy:kastetas').reason, /pilnas/);
  game.startBattle(p(), getEnemy('sunekas'), 'arena', {});
  const b = winActiveBattle(game, id);
  assert.match(b.result, /pilnas – palikai/);
});

test('iškritimas: bosas visada numeta bent gerą daiktą', () => {
  const { game, id, set, p } = setup(0);
  set({ hp: 500 });
  game.startBattle(p(), getEnemy('gelezinis'), 'boss', {});
  const b = winActiveBattle(game, id);
  assert.match(b.result, /Radai/);
  const it = game.gearOf(id)[0];
  assert.equal(getGear(it.item_id).tier, 1);
  assert.ok(it.quality >= 1);
});
