// Gaujos ir teritorijos: įkūrimas, verbavimas, puolimas, užėmimas, pajamos, kontratakos, įtvirtinimai, rajono kontrolė.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/db.js';
import { Game } from '../src/game/game.js';
import { TERRITORIES, RIVAL_GANGS, getTerritory } from '../src/data/gangs.js';
import { DISTRICTS, LOCATIONS } from '../src/data/locations.js';
import { getEnemy } from '../src/data/enemies.js';
import * as R from '../src/game/economy.js';

const scripted = (...vals) => { let i = 0; const r = () => vals[Math.min(i++, vals.length - 1)]; r.int = (a) => a; return r; };
const H = 3_600_000;

function setup(...rng) {
  let t = Date.UTC(2026, 11, 20, 12);
  const game = new Game(openDb(), { allFeatures: true, now: () => t, rng: scripted(...(rng.length ? rng : [0.5])) });
  const id = game.register('Tadas', 'slaptas1');
  const set = (fields) => { const p = game.getPlayer(id); Object.assign(p, fields); game.savePlayer(p); return game.getPlayer(id); };
  return { game, id, set, advance: (ms) => { t += ms; }, p: () => game.getPlayer(id), now: () => t };
}
const endBattle = (game, id, win) => {
  const row = game.activeBattleRow(id);
  const st = JSON.parse(row.state);
  if (win) { st.enemy.hp = 1; st.enemy.agi = 0; st.player.agi = 99; } else { st.player.hp = 1; st.player.agi = 0; st.enemy.agi = 99; st.enemy.str = 999; }
  game.db.prepare('UPDATE battles SET state = ? WHERE id = ?').run(JSON.stringify(st), row.id);
  return game.battleAct(id, win ? 'attack' : 'heal');
};
const attackOpt = (game, p, tid) => game.territoryOptions(p, getTerritory(tid)).find((o) => o.key === 'attack');

test('duomenys: 3 teritorijos kiekviename rajone, gaujos ir smogikai egzistuoja', () => {
  for (const d of DISTRICTS) assert.equal(TERRITORIES.filter((t) => t.district === d.id).length, 3, d.id);
  for (const g of RIVAL_GANGS) assert.ok(getEnemy(g.enforcer), g.enforcer);
  assert.equal(new Set(TERRITORIES.map((t) => t.id)).size, 12);
});

test('gaujos įkūrimas: reikia lygio ir pinigų; Tier 1 mato tik savo teritorijas', () => {
  const { game, id, set, p } = setup();
  assert.throws(() => game.foundGang(id, 'Vilkiukai'), /3 lygio/);
  set({ level: 3, cash: 500 });
  assert.throws(() => game.foundGang(id, 'x'), /Pavadinimas/);
  game.foundGang(id, 'Kiemo Broliai');
  assert.equal(p().cash, 200);
  const v = game.gangView(p());
  assert.equal(v.gang.members, 1);
  assert.deepEqual(v.territories.map((x) => x.t.district), ['t1', 't1', 't1']);
  assert.throws(() => game.foundGang(id, 'Antra'), /jau turi/);
});

test('verbavimas: kainuoja, galia = kovotojai × (5 + lygis), maks. pagal lygį', () => {
  const { game, id, set, p } = setup();
  set({ level: 3, cash: 5000 });
  game.foundGang(id, 'Broliai');
  game.gangPerform(id, 'recruit');
  game.gangPerform(id, 'recruit');
  assert.equal(game.gangPower(p()), 3 * 8);
  game.gangPerform(id, 'recruit');
  assert.match(game.gangOptions(p()).find((o) => o.key === 'recruit').reason, /maks. 4/);
});

test('pulti galima tik su pakankama galia; gauja nuslopina smogiko HP', () => {
  const { game, id, set, p } = setup();
  set({ level: 3, cash: 5000 });
  assert.match(attackOpt(game, p(), 'garazai').reason, /įkurk gaują/);
  game.foundGang(id, 'Broliai');
  assert.match(attackOpt(game, p(), 'turgus').reason, /Per silpna gauja: galia 8\/20/);
  assert.equal(attackOpt(game, p(), 'garazai').disabled, false);
  const weak = game.territoryEnemy(p(), getTerritory('garazai')).enemy.maxHp;
  for (let i = 0; i < 3; i++) game.gangPerform(id, 'recruit');
  const strong = game.territoryEnemy(p(), getTerritory('garazai')).enemy.maxHp;
  assert.ok(strong < weak, `${strong} < ${weak}`);
});

test('užėmimas: kova → teritorija tavo, Rep; pralaimėjus – netenki kovotojo', () => {
  const { game, id, set, p } = setup();
  set({ level: 3, cash: 5000 });
  game.foundGang(id, 'Broliai');
  game.gangPerform(id, 'recruit');
  const heat = p().heat;
  game.territoryPerform(id, 'garazai', 'attack');
  assert.equal(p().heat, heat + R.GANG.attackHeat);
  assert.equal(game.activeBattleRow(id).mode, 'territory');
  const b = endBattle(game, id, false);
  assert.match(b.result, /netekai kovotojo/);
  assert.equal(game.gangOf(id).members, 1);
  assert.equal(game.ownedRow(id, 'garazai'), null);
  set({ hp: 200 });
  game.territoryPerform(id, 'garazai', 'attack');
  const rep = p().rep;
  const b2 = endBattle(game, id, true);
  assert.match(b2.result, /Garažų eilės.*tavo/);
  assert.ok(game.ownedRow(id, 'garazai'));
  assert.ok(p().rep >= rep + 30);
  assert.equal(game.territoryOptions(p(), getTerritory('garazai'))[0].key, 'fort');
});

test('pajamos kaupiasi (maks. 12 val.) minus išlaikymas; duoklė surenkama', () => {
  const { game, id, set, p, advance } = setup();
  set({ level: 3, cash: 5000 });
  game.foundGang(id, 'Broliai');
  game.territoryPerform(id, 'garazai', 'attack');
  endBattle(game, id, true);
  game.db.prepare('UPDATE player_territories SET next_attack_at = ?').run(Date.UTC(2030, 0, 1));
  advance(2 * H);
  assert.deepEqual(game.gangPending(p()), { income: 60, upkeep: 8, net: 52 });
  const cash = p().cash;
  game.gangPerform(id, 'collect');
  assert.equal(p().cash, cash + 52);
  advance(48 * H);
  assert.equal(game.gangPending(p()).income, 30 * 12, 'kaupiasi tik 12 val.');
});

test('kontratakos: atmušus +Rep, neatmušus – teritorija ir kovotojas prarandami', () => {
  const s1 = setup(0.5, 0.01);   // pirmas – užėmimo laikas, toliau rng 0.01 → atmušama
  s1.set({ level: 3, cash: 5000 });
  s1.game.foundGang(s1.id, 'Broliai');
  s1.game.territoryPerform(s1.id, 'garazai', 'attack');
  endBattle(s1.game, s1.id, true);
  const rep = s1.p().rep;
  s1.advance(9 * H);
  assert.ok(s1.p().rep > rep, 'atmušta');
  assert.ok(s1.game.ownedRow(s1.id, 'garazai'));
  assert.match(s1.game.events(s1.id).map((e) => e.text).join('\n'), /atmušei/);

  const s2 = setup(0.5, 0.99);   // 0.99 → neatmušama
  s2.set({ level: 3, cash: 5000 });
  s2.game.foundGang(s2.id, 'Broliai');
  s2.game.gangPerform(s2.id, 'recruit');
  s2.game.territoryPerform(s2.id, 'garazai', 'attack');
  endBattle(s2.game, s2.id, true);
  s2.advance(9 * H);
  s2.p();
  assert.equal(s2.game.ownedRow(s2.id, 'garazai'), null);
  assert.equal(s2.game.gangOf(s2.id).members, 1);
});

test('įtvirtinimas didina atmušimo šansą; visas rajonas – sukimų bonusas', () => {
  const { game, id, set, p } = setup();
  set({ level: 10, cash: 50000, hp: 500 });
  game.foundGang(id, 'Broliai');
  for (let i = 0; i < 7; i++) game.gangPerform(id, 'recruit');
  const kiosk = LOCATIONS.find((l) => l.id === 'kiosku-taskas');
  const c0 = game.options(p(), kiosk)[0].chance;
  for (const tid of ['garazai', 'laiptines', 'turgus']) {
    set({ hp: 500, ap: 20, heat: 0 });
    game.territoryPerform(id, tid, 'attack');
    const b = endBattle(game, id, true);
    if (tid === 'turgus') assert.match(b.result, /visas rajonas tavo/);
  }
  game.db.prepare('UPDATE player_territories SET next_attack_at = ?').run(Date.UTC(2030, 0, 1));
  assert.ok(Math.abs(game.options(p(), kiosk)[0].chance - c0 - 0.05) < 1e-9);
  const before = game.territoryView(p(), getTerritory('garazai')).hold;
  game.territoryPerform(id, 'garazai', 'fort');
  assert.equal(game.ownedRow(id, 'garazai').fort, 1);
  assert.ok(game.territoryView(p(), getTerritory('garazai')).hold > before);
});
