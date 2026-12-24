// Kasdienybė: poilsis (AP/HP), darbo vietos ir karjera, labdara, Vardas vs Šešėlis, skandalas.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/db.js';
import { Game } from '../src/game/game.js';
import { WORKPLACES, RECOVERY } from '../src/data/life.js';
import { DISTRICTS, LOCATIONS } from '../src/data/locations.js';
import { getActivity } from '../src/data/activities.js';
import * as R from '../src/game/economy.js';

const scripted = (...vals) => { let i = 0; const r = () => vals[Math.min(i++, vals.length - 1)]; r.int = (a) => a; return r; };
const MIN = 60_000;

function setup(...rng) {
  let t = Date.UTC(2026, 11, 20, 12);
  const game = new Game(openDb(), { allFeatures: true, now: () => t, rng: scripted(...(rng.length ? rng : [0])) });
  const id = game.register('Tadas', 'slaptas1');
  const set = (fields) => { const p = game.getPlayer(id); Object.assign(p, fields); game.savePlayer(p); return game.getPlayer(id); };
  return { game, id, set, advance: (ms) => { t += ms; }, p: () => game.getPlayer(id) };
}
const lopt = (game, p, key) => game.lifeOptions(p).find((o) => o.key === key);
const kiosk = LOCATIONS.find((l) => l.id === 'kiosku-taskas');

test('duomenys: po 2 darbo vietas kiekviename rajone, 3 pareigos kiekvienoje', () => {
  for (const d of DISTRICTS) assert.equal(WORKPLACES.filter((w) => w.district === d.id).length, 2, d.id);
  for (const w of WORKPLACES) assert.equal(w.ranks.length, 3, w.id);
  assert.ok(RECOVERY.some((r) => r.sleepMin));
});

test('kebabas: +AP ir +HP, ribota per dieną; energetikas – tik AP', () => {
  const { game, id, set, p, advance } = setup();
  set({ ap: 5, hp: 30 });
  game.lifePerform(id, 'rest:kebabas');
  assert.equal(p().ap, 7);
  assert.equal(p().hp, 30 + 22);
  assert.equal(p().cash, 130);
  game.lifePerform(id, 'rest:kebabas');
  game.lifePerform(id, 'rest:kebabas');
  assert.match(lopt(game, p(), 'rest:kebabas').reason, /rytoj/);
  game.lifePerform(id, 'rest:energetikas');
  assert.equal(p().ap, 16);
  advance(24 * 60 * MIN);
  set({ ap: 5 });
  assert.equal(lopt(game, p(), 'rest:kebabas').disabled, false, 'nauja diena');
});

test('miegas: +AP, +50% HP, bet 20 min. negali nieko daryti; po to – 3 val. pertrauka', () => {
  const { game, id, set, p, advance } = setup();
  set({ ap: 2, hp: 20 });
  const r = game.lifePerform(id, 'rest:miegas');
  assert.match(r.msg, /Užmigai/);
  assert.equal(p().ap, 10);
  assert.equal(p().hp, 75);
  assert.match(game.options(p(), kiosk)[0].reason, /Miegi/);
  advance(21 * MIN);
  assert.equal(game.options(p(), kiosk)[0].disabled, false);
  assert.match(lopt(game, p(), 'rest:miegas').reason, /neužmigsi/);
  advance(3 * 60 * MIN);
  set({ ap: 5 });
  assert.equal(lopt(game, p(), 'rest:miegas').disabled, false);
});

test('darbo vieta: visada pavyksta, moka, kelia Vardą, mažina Heat; paaukštinimas po 10 pamainų', () => {
  const { game, id, set, p } = setup();
  set({ heat: 20 });
  const r = game.workPerform(id, 'shift:picerija');
  assert.match(r.msg, /\+\$25/);
  assert.equal(p().vardas, 3);
  assert.equal(p().heat, 18);
  for (let i = 0; i < 9; i++) { set({ ap: 20 }); game.workPerform(id, 'shift:picerija'); }
  assert.match(game.events(id).map((e) => e.text).join('\n'), /Vyr. kurjeris/);
  const o = game.workOptions(p()).find((x) => x.key === 'shift:picerija');
  assert.match(o.gain, /\$31/);
  assert.match(game.workOptions(p()).find((x) => x.key === 'shift:prieglauda').label, /Savanoris/);
  assert.deepEqual(game.workOptions(p()).map((x) => x.key), ['shift:picerija', 'shift:prieglauda'], 'Tier 1 – tik savo rajono darbai');
});

test('aukštesnės darbo vietos reikalauja Vardo', () => {
  const { game, set, p } = setup();
  set({ level: 20, rep: 2000, bosses: ['gelezinis'] });
  assert.match(game.workOptions(p()).find((o) => o.key === 'shift:jaunimo-sale').reason, /Vardo 30/);
  set({ vardas: 30 });
  assert.equal(game.workOptions(p()).find((o) => o.key === 'shift:jaunimo-sale').disabled, false);
});

test('šešėlis kaupiasi nuo nusikaltimų ir blėsta laikui bėgant', () => {
  const { game, id, p, advance } = setup();
  game.perform(id, 'kiosku-taskas', 'do:cigaretes');
  assert.equal(p().crime, R.SHADOW.gain.hustle);
  advance(40 * MIN);
  assert.equal(p().crime, 0);
});

test('Vardas – priedanga: mažesnis Heat ir arešto tikimybė už nusikaltimus', () => {
  const { game, set, p } = setup();
  const a = getActivity('telefonai');
  const o0 = game.options(p(), kiosk).find((o) => o.key === 'do:telefonai');
  set({ vardas: 300 });
  const o1 = game.options(p(), kiosk).find((o) => o.key === 'do:telefonai');
  assert.equal(o0.cost.heat, a.heat.success);
  assert.equal(o1.cost.heat, Math.round(a.heat.success * 0.7));
  assert.ok(Math.abs(o1.arrest - o0.arrest * 0.7) < 1e-9);
});

test('labai aukštas šešėlis su silpnu Vardu → skandalas; stiprus Vardas apsaugo', () => {
  const { game, id, set, p } = setup(0);   // rng 0 – sukimas pavyksta, skandalas įvyksta (jei rizika > 0)
  set({ crime: 100, vardas: 40 });
  game.perform(id, 'kiosku-taskas', 'do:cigaretes');
  assert.equal(p().exposedMs, 0, 'šešėlis < 150 – nieko');
  set({ crime: 300, vardas: 400, ap: 20 });
  assert.equal(p().exposeRisk, 0, 'Vardas didesnis už šešėlį – rizikos nėra');
  set({ crime: 300, vardas: 40 });
  assert.ok(p().exposeRisk > 0);
  const o = game.options(p(), kiosk).find((x) => x.key === 'do:cigaretes');
  assert.ok(o.expose > 0, 'rizika rodoma prie mygtuko');
  const heat = p().heat;
  const r = game.perform(id, 'kiosku-taskas', 'do:cigaretes');
  assert.match(r.msg, /SKANDALAS/);
  assert.equal(p().vardas, 20);
  assert.ok(p().exposedMs > 0);
  assert.ok(p().heat >= heat + R.SHADOW.scandal.heat);
  assert.match(game.locationLock(p(), LOCATIONS.find((l) => l.id === 'lombardas')), /skandalo/);
  assert.match(game.workOptions(p()).find((x) => x.key === 'shift:picerija').gain, /\$13/, 'alga perpus');
});

test('labdara: kartą per dieną, +Vardas', () => {
  const { game, id, p } = setup();
  game.lifePerform(id, 'charity');
  assert.equal(p().vardas, 12);
  assert.equal(p().cash, 50);
  assert.ok(lopt(game, p(), 'charity').disabled);
});
