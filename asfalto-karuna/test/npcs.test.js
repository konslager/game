// NPC: replikos, pokalbis, pažintis, užduočių grandinės, perk'ai, matomumas.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/db.js';
import { Game } from '../src/game/game.js';
import { NPCS, getNpc, PERK_TRUST } from '../src/data/npcs.js';
import { LOCATIONS } from '../src/data/locations.js';
import { getEnemy } from '../src/data/enemies.js';
import { createRng } from '../src/engine/rng.js';

function setup() {
  let t = Date.UTC(2026, 11, 20, 12);
  const game = new Game(openDb(), { allFeatures: true, now: () => t, rng: createRng(3) });
  const id = game.register('Tadas', 'slaptas1');
  const set = (fields) => { const p = game.getPlayer(id); Object.assign(p, fields); game.savePlayer(p); return game.getPlayer(id); };
  return { game, id, set, advance: (ms) => { t += ms; }, p: () => game.getPlayer(id) };
}
const nopt = (game, p, nid, key) => game.npcOptions(p, getNpc(nid), game.npcRel(p.user_id, nid)).find((o) => o.key === key);
const winActiveBattle = (game, id) => {
  const row = game.activeBattleRow(id);
  const st = JSON.parse(row.state);
  st.enemy.hp = 1; st.enemy.agi = 0; st.player.agi = 99;
  game.db.prepare('UPDATE battles SET state = ? WHERE id = ?').run(JSON.stringify(st), row.id);
  return game.battleAct(id, 'attack');
};

test('duomenys: po vieną NPC kiekvienoje iš 16 vietovių, užduotys korektiškos', () => {
  assert.equal(NPCS.length, 16);
  assert.deepEqual(new Set(NPCS.map((n) => n.location)), new Set(LOCATIONS.map((l) => l.id)));
  const kinds = new Set(['win_fight', 'hustle_success', 'block', 'earn', 'train', 'scrap', 'contract', 'heist', 'deliver']);
  for (const n of NPCS) {
    assert.ok(n.lines.default?.length && n.tips.length && n.quests.length >= 2, n.id);
    for (const q of n.quests) {
      if (q.kind.startsWith('beat:')) assert.ok(getEnemy(q.kind.slice(5)), q.id);
      else assert.ok(kinds.has(q.kind), q.id);
      if (q.kind === 'deliver') assert.ok(q.deliver.cash || q.deliver.scrap, q.id);
    }
  }
});

test('Tier 1 mato tik Tier 1 žmones', () => {
  const { game, p } = setup();
  assert.deepEqual(game.npcsFor(p()).map((n) => n.location).sort(), ['kiemu-narvas', 'kiosku-taskas', 'lombardas', 'nelegali-klinika']);
});

test('replika priklauso nuo būsenos', () => {
  const { game, set } = setup();
  const ruta = getNpc('ruta');
  assert.ok(ruta.lines.hpLow.includes(game.npcLine(set({ hp: 10 }), ruta)));
  assert.ok(getNpc('ziogas').lines.heatHigh.includes(game.npcLine(set({ hp: 110, heat: 80 }), getNpc('ziogas'))));
  assert.ok(ruta.lines.default.includes(game.npcLine(set({ heat: 0, cash: 200, level: 5 }), ruta)));
});

test('pokalbis kartą per dieną, pažintis iš pokalbių – ne daugiau 2', () => {
  const { game, id, p, advance } = setup();
  const r = game.npcPerform(id, 'kazys', 'talk');
  assert.match(r.msg, /Senis Kazys: „/);
  assert.equal(game.npcRel(id, 'kazys').trust, 1);
  assert.match(nopt(game, p(), 'kazys', 'talk').reason, /jau kalbėjotės/);
  for (let d = 0; d < 4; d++) { advance(86_400_000); game.npcPerform(id, 'kazys', 'talk'); }
  assert.equal(game.npcRel(id, 'kazys').trust, 2);
});

test('užduotis: priimti → progresas skaičiuojamas tik priėmus → atsiimti → kita užduotis', () => {
  const { game, id, p } = setup();
  game.startBattle(p(), getEnemy('sunekas'), 'arena', {});
  winActiveBattle(game, id);
  assert.equal(game.npcRel(id, 'kazys').progress, 0, 'nepriimta – neskaičiuojama');
  game.npcPerform(id, 'kazys', 'accept');
  assert.ok(nopt(game, p(), 'kazys', 'claim').disabled);
  game.startBattle(p(), getEnemy('petras'), 'arena', {});
  winActiveBattle(game, id);
  assert.equal(game.npcRel(id, 'kazys').progress, 0, 'kitas priešas netinka');
  game.startBattle(p(), getEnemy('sunekas'), 'arena', {});
  winActiveBattle(game, id);
  const cash = p().cash, rep = p().rep;
  const r = game.npcPerform(id, 'kazys', 'claim');
  assert.match(r.msg, /Pirmas kraujas/);
  assert.equal(p().cash, cash + 40);
  assert.equal(p().rep, rep + 10);
  const rel = game.npcRel(id, 'kazys');
  assert.equal(rel.step, 1);
  assert.equal(rel.trust, 2);
  assert.equal(game.npcView(p(), getNpc('kazys')).quest.id, 'kazys-2');
});

test('„atnešk“ užduotis nuskaičiuoja daiktus atsiimant', () => {
  const { game, id, p, set } = setup();
  game.npcPerform(id, 'elijus', 'accept');
  assert.match(nopt(game, p(), 'elijus', 'claim').reason, /Scrap/);
  set({ scrap: 5 });
  game.npcPerform(id, 'elijus', 'claim');
  assert.equal(p().scrap, 2);
});

test('perk: pažintis ≥ 4 – Rūtos klinika pigesnė 20%', () => {
  const { game, id, p, set, advance } = setup();
  const clinic = LOCATIONS.find((l) => l.id === 'nelegali-klinika');
  set({ hp: 30 });
  const before = game.options(p(), clinic).find((o) => o.key === 'full').cost.cash;
  game.npcPerform(id, 'ruta', 'talk');
  game.npcPerform(id, 'ruta', 'accept');
  game.db.prepare("UPDATE npc_rel SET progress = 5 WHERE npc_id = 'ruta'").run();
  game.npcPerform(id, 'ruta', 'claim');
  assert.equal(game.npcRel(id, 'ruta').trust, 3);
  assert.equal(game.options(p(), clinic).find((o) => o.key === 'full').cost.cash, before, 'dar neveikia');
  game.npcPerform(id, 'ruta', 'accept');
  const r = game.npcPerform(id, 'ruta', 'claim');
  assert.match(r.msg, /atrakinta/);
  assert.ok(game.npcRel(id, 'ruta').trust >= PERK_TRUST);
  assert.equal(game.options(p(), clinic).find((o) => o.key === 'full').cost.cash, Math.round(before * 0.8));
});

test('perk: Žiogo pažintis didina sukimų sėkmę tik Kioskų taške', () => {
  const { game, id, p } = setup();
  const kiosk = LOCATIONS.find((l) => l.id === 'kiosku-taskas');
  const c0 = game.options(p(), kiosk)[0].chance;
  game.db.prepare("INSERT INTO npc_rel (user_id, npc_id, trust) VALUES (?, 'ziogas', 4)").run(id);
  assert.ok(Math.abs(game.options(p(), kiosk)[0].chance - c0 - 0.05) < 1e-9);
});
