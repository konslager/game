// Planuoti apiplėšimai: pasiruošimas, etapai, signalizacija, grobis, žlugimas, areštas, atvėsimas.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/db.js';
import { Game } from '../src/game/game.js';
import { getHeist, HEISTS } from '../src/data/heists.js';
import { LOCATIONS } from '../src/data/locations.js';
import { getEnemy } from '../src/data/enemies.js';
import * as R from '../src/game/economy.js';

// Valdomas RNG: grąžina reikšmes iš eilės (paskutinė kartojasi); int → mažiausia.
const scripted = (...vals) => { let i = 0; const r = () => vals[Math.min(i++, vals.length - 1)]; r.int = (a) => a; return r; };

function setup(...rngVals) {
  let t = Date.UTC(2026, 11, 20, 12);
  const game = new Game(openDb(), { allFeatures: true, now: () => t, rng: scripted(...(rngVals.length ? rngVals : [0])) });
  const id = game.register('Tadas', 'slaptas1');
  const set = (fields) => { const p = game.getPlayer(id); Object.assign(p, fields); game.savePlayer(p); return game.getPlayer(id); };
  return { game, id, set, advance: (ms) => { t += ms; }, p: () => game.getPlayer(id) };
}
const hopt = (game, p, hid, key) => game.heistOptions(p, getHeist(hid), game.heistState(p.user_id, hid)).find((o) => o.key === key);
const endBattle = (game, id, win) => {
  const row = game.activeBattleRow(id);
  const st = JSON.parse(row.state);
  if (win) { st.enemy.hp = 1; st.enemy.agi = 0; st.player.agi = 99; } else { st.player.hp = 1; st.player.agi = 0; st.enemy.agi = 99; st.enemy.str = 999; }
  game.db.prepare('UPDATE battles SET state = ? WHERE id = ?').run(JSON.stringify(st), row.id);
  return game.battleAct(id, win ? 'attack' : 'heal');
};

test('duomenys: po vieną apiplėšimą kiekviename Tier, vietovės ir priešai egzistuoja', () => {
  assert.deepEqual(HEISTS.map((h) => h.tier), [1, 2, 3, 4]);
  for (const h of HEISTS) {
    assert.ok(LOCATIONS.some((l) => l.id === h.location), h.id);
    assert.ok(getEnemy(h.alarm), h.alarm);
    for (const s of h.stages) if (s.type === 'fight') assert.ok(getEnemy(s.enemy), s.enemy);
    for (const x of h.prep) if (x.skip !== undefined) assert.ok(h.stages[x.skip], `${h.id}:${x.id}`);
    assert.ok(h.prep.some((x) => x.required), `${h.id} turi būtiną pasiruošimą`);
  }
});

test('Tier 1 mato tik savo apiplėšimą; be būtino pasiruošimo pradėti negalima', () => {
  const { game, p } = setup();
  assert.deepEqual(game.heistList(p()).map((x) => x.heist.id), ['degaline']);
  const start = hopt(game, p(), 'degaline', 'start');
  assert.ok(start.disabled);
  assert.match(start.reason, /Kaukės/);
  assert.equal(start.cost.ap, 4);
  assert.ok(start.chance >= 0 && start.chance < 1);
});

test('pasiruošimas kainuoja ir didina patikrinimų tikimybę', () => {
  const { game, id, p } = setup();
  const before = game.heistView(p(), getHeist('degaline')).stages[0].chance;
  game.heistPerform(id, 'degaline', 'prep:zvalgyba');
  game.heistPerform(id, 'degaline', 'prep:kaukes');
  assert.equal(p().ap, 18);
  assert.equal(p().cash, 90);
  const after = game.heistView(p(), getHeist('degaline')).stages[0].chance;
  assert.ok(Math.abs(after - before - 0.15) < 1e-9, `${before} → ${after}`);
  assert.ok(hopt(game, p(), 'degaline', 'prep:kaukes').disabled, 'antrą kartą pirkti negalima');
  assert.equal(hopt(game, p(), 'degaline', 'start').disabled, false);
});

test('sėkmingas apiplėšimas: patikrinimas → kova (HP lieka) → patikrinimas → grobis, XP, atvėsimas', () => {
  const { game, id, p } = setup(0);
  game.heistPerform(id, 'degaline', 'prep:kaukes');
  const heat0 = p().heat;
  const r0 = game.heistPerform(id, 'degaline', 'start');
  assert.match(r0.msg, /pradėta/);
  assert.equal(p().heat, heat0 + 25);
  assert.equal(p().ap, 16);
  assert.ok(game.activeHeist(id));
  assert.match(game.heistPerform(id, 'degaline', 'stage').msg, /✔/);
  const r2 = game.heistPerform(id, 'degaline', 'stage');
  assert.equal(r2.redirect, '/battle');
  assert.equal(game.activeBattleRow(id).mode, 'heist');
  endBattle(game, id, true);
  const cash0 = p().cash, rep0 = p().rep;
  assert.equal(game.heistState(id, 'degaline').stage, 2);
  assert.ok(game.options(p(), LOCATIONS.find((l) => l.id === 'nelegali-klinika')).every((o) => o.disabled), 'klinika uždaryta apiplėšimo metu');
  const r3 = game.heistPerform(id, 'degaline', 'stage');
  assert.match(r3.msg, /PAVYKO/);
  assert.equal(p().cash, cash0 + 250);
  assert.equal(p().rep, rep0 + 40);
  const st = game.heistState(id, 'degaline');
  assert.equal(st.stage, -1);
  assert.deepEqual(st.preps, [], 'pasiruošimas sunaudotas');
  assert.equal(game.activeHeist(id), null);
  game.heistPerform(id, 'degaline', 'prep:kaukes');
  assert.match(hopt(game, p(), 'degaline', 'start').reason, /Per karšta/);
});

test('nepavykęs patikrinimas → signalizacija; atsikovojus tęsiama (+10% Heat)', () => {
  const { game, id, p } = setup(0.99);
  game.heistPerform(id, 'degaline', 'prep:kaukes');
  game.heistPerform(id, 'degaline', 'start');
  const r = game.heistPerform(id, 'degaline', 'stage');
  assert.match(r.msg, /Signalizacija/);
  const b = JSON.parse(game.activeBattleRow(id).state);
  assert.equal(b.meta.alarm, true);
  assert.equal(b.enemy.name, getEnemy('police-1').name);
  const heat = p().heat;
  endBattle(game, id, true);
  assert.equal(p().heat, heat + R.HEIST.alarmHeat);
  assert.equal(game.heistState(id, 'degaline').stage, 1);
});

test('pralaimėjus apiplėšimas žlunga: Heat +fail, galimas areštas su ilgesne bausme', () => {
  const { game, id, p } = setup(0.99, 0);  // patikrinimas nepavyksta, areštas – pavyksta
  game.heistPerform(id, 'degaline', 'prep:kaukes');
  game.heistPerform(id, 'degaline', 'start');
  game.heistPerform(id, 'degaline', 'stage');
  const heat = p().heat;
  const b = endBattle(game, id, false);
  assert.equal(b.status, 'lost');
  assert.match(b.result, /žlugo.*AREŠTAS: 15 min/);
  assert.equal(p().arrests, 1);
  assert.ok(p().jailedMs > 0);
  assert.equal(p().heat, Math.max(0, heat + 35 - R.JAIL.heatDrop));
  assert.equal(game.activeHeist(id), null);
  assert.ok(game.heistState(id, 'degaline').cooldown_until > 0);
});

test('Tier 2: papirktas sargas praleidžia kovos etapą; atsitraukti galima', () => {
  const { game, id, set, p } = setup(0);
  set({ level: 20, rep: 2000, bosses: ['gelezinis'], cash: 5000, scrap: 50 });
  assert.ok(game.heistList(p()).some((x) => x.heist.id === 'sandelis'));
  for (const k of ['prep:grastas', 'prep:papirktas']) game.heistPerform(id, 'sandelis', k);
  const v = game.heistView(p(), getHeist('sandelis'));
  assert.equal(v.stages[1].skipped, true);
  game.heistPerform(id, 'sandelis', 'start');
  game.heistPerform(id, 'sandelis', 'stage');
  assert.equal(game.heistState(id, 'sandelis').stage, 2, 'kova praleista');
  assert.equal(game.activeBattleRow(id), null);
  game.heistPerform(id, 'sandelis', 'abort');
  assert.equal(game.activeHeist(id), null);
  assert.equal(game.heistState(id, 'sandelis').cooldown_until, 0, 'atsitraukus – be atvėsimo');
});

test('vienu metu tik vienas apiplėšimas; areštinėje pradėti negalima', () => {
  const { game, id, set, p } = setup(0);
  set({ level: 20, rep: 2000, bosses: ['gelezinis'], cash: 5000, scrap: 50 });
  game.heistPerform(id, 'degaline', 'prep:kaukes');
  game.heistPerform(id, 'sandelis', 'prep:grastas');
  game.heistPerform(id, 'degaline', 'start');
  assert.match(hopt(game, p(), 'sandelis', 'start').reason, /Jau vyksta/);
  game.heistPerform(id, 'degaline', 'abort');
  set({ jailed_until: Date.UTC(2026, 11, 20, 13) });
  assert.match(hopt(game, p(), 'sandelis', 'start').reason, /areštinėje/);
});
