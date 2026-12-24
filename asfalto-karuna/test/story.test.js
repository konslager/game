// Siužetas „Kelias į Karūną“, dienos prizas, ekrano pranešimai (FX) ir „perskaitymo“ skaitiklis.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/db.js';
import { Game } from '../src/game/game.js';
import { STORY, DAILY_PRIZES } from '../src/data/story.js';
import { getConsumable } from '../src/data/items.js';
import { getLocation } from '../src/data/locations.js';
import { getEnemy } from '../src/data/enemies.js';
import * as V from '../src/web/views.js';

const DAY = 86_400_000;
function setup() {
  let t = Date.UTC(2026, 11, 20, 12);
  const game = new Game(openDb(), { allFeatures: true, now: () => t, rng: Object.assign(() => 0.5, { int: (a) => a }) });
  const id = game.register('Tadas', 'slaptas1');
  const set = (fields) => { const p = game.getPlayer(id); Object.assign(p, fields); game.savePlayer(p); return game.getPlayer(id); };
  return { game, id, set, advance: (ms) => { t += ms; }, p: () => game.getPlayer(id) };
}

test('duomenys: siužeto žingsniai turi tikslą, nuorodą ir atlygį; daiktai egzistuoja', () => {
  assert.ok(STORY.length >= 15);
  for (const st of STORY) {
    assert.ok(st.scene.length && st.goalText && st.href && st.reward, st.id);
    for (const id of Object.keys(st.reward.items ?? {})) assert.ok(getConsumable(id), `${st.id}: ${id}`);
    const loc = /^\/l\/(.+)$/.exec(st.href)?.[1];
    if (loc) assert.ok(getLocation(loc), `${st.id}: ${loc}`);
  }
  assert.equal(DAILY_PRIZES.length, 7);
});

test('registracija: įžangos scena laukia ekrane ir rodoma vieną kartą', () => {
  const { game, id } = setup();
  const p = game.getPlayer(id);
  assert.equal(p.fx[0].kind, 'scene');
  assert.equal(p.fx[0].title, STORY[0].title);
  const html = V.mapPage({ p, map: game.mapView(p), events: [], battle: null, story: game.storyView(p), daily: game.dailyPrize(p), missions: game.missions(p) });
  assert.match(html, /class="fxwrap"/);
  assert.match(html, /Pirmas kraujas/);
  assert.equal(game.getPlayer(id).fx.length, 0, 'parodžius – išvaloma');
});

test('siužetas: įvykiai skaičiuojami, atsiimama tik įvykdžius, atlygis ir kita scena', () => {
  const { game, id, p } = setup();
  game.getPlayer(id); // išvalom įžangą (fxSeen nekviestas – lieka)
  assert.throws(() => game.claimStory(id), /Dar neįvykdyta/);
  const pl = p();
  game.bumpMission(pl, 'hustle_success', 1); // ne tas įvykis
  assert.equal(game.storyView(p()).cur, 0);
  game.bumpMission(pl, 'win_fight', 1);
  const v = game.storyView(p());
  assert.equal(v.done, true);
  const cash0 = p().cash;
  game.claimStory(id);
  const after = p();
  assert.equal(after.story_step, 1);
  assert.equal(after.story_prog, 0);
  assert.equal(after.cash, cash0 + STORY[0].reward.cash);
  assert.equal(game.consumablesOf(id).find((c) => c.item_id === 'tvarstis')?.qty, 1);
  const kinds = after.fx.map((f) => f.kind);
  assert.ok(kinds.includes('story') && kinds.at(-1) === 'scene');
  assert.equal(after.fx.at(-1).title, STORY[1].title);
});

test('siužetas: būsenos tikslas (ginklas) tikrinamas iš inventoriaus', () => {
  const { game, id, set } = setup();
  set({ story_step: STORY.findIndex((s) => s.id === 'gelezis'), cash: 500 });
  assert.equal(game.storyView(game.getPlayer(id)).done, false);
  game.db.prepare("INSERT INTO inventory (user_id, item_id, equipped) VALUES (?, 'kastetas', 1)").run(id);
  assert.equal(game.storyView(game.getPlayer(id)).done, true);
});

test('dienos prizas: kartą per dieną, serija auga, praleidus – iš naujo; 7 diena – daiktas', () => {
  const { game, id, advance, p } = setup();
  assert.equal(game.dailyPrize(p()).day, 1);
  game.claimDaily(id);
  assert.throws(() => game.claimDaily(id), /jau atsiėmei/);
  for (let d = 2; d <= 7; d++) { advance(DAY); assert.equal(game.dailyPrize(p()).day, d); game.claimDaily(id); }
  assert.ok(game.db.prepare('SELECT COUNT(*) AS n FROM inventory WHERE user_id = ? AND quality >= 1').get(id).n >= 1, '7-os dienos daiktas');
  advance(DAY * 2);
  const d = game.dailyPrize(p());
  assert.equal(d.day, 1);
  assert.equal(d.broken, true);
});

test('naujas rajonas ir lygis → pranešimai ekrane', () => {
  const { game, id, set } = setup();
  game.clearFx(id, 1e9);
  set({ rep: 500, bosses: ['gelezinis'] });
  const p = game.getPlayer(id);
  assert.ok(p.fx.some((f) => f.kind === 'tier' && f.id === 't2'));
  game.clearFx(id, 1e9);
  assert.ok(!game.getPlayer(id).fx.some((f) => f.kind === 'tier'), 'tik vieną kartą');
  const q = game.getPlayer(id);
  q.rep += 2000;
  game.savePlayer(q);
  assert.ok(game.getPlayer(id).fx.some((f) => f.kind === 'levelup'));
});

test('kova: teisingas atsakas į priešo veiksmą skaičiuojamas kaip „perskaitymas“', () => {
  const { game, id, set } = setup();
  set({ story_step: STORY.findIndex((s) => s.id === 'skaitymas') });
  const p = game.getPlayer(id);
  game.startBattle(p, { id: 'sunekas', name: 'Treniruočių maišas', maxHp: 999, str: 5, def: 0, agi: 1, weaponBonus: 0, traits: [], reward: { cash: 0, rep: 0 }, ai: { aggression: 1, caution: 0, healPriority: 0, randomness: 0 } }, 'arena', {});
  let counters = 0;
  for (let i = 0; i < 6; i++) {
    const row = game.activeBattleRow(id);
    const b = JSON.parse(row.state);
    const answer = { attack: 'shield', heavy: 'attack', shield: 'heavy', heal: 'heavy' }[b.intent.decision.action];
    const after = game.battleAct(id, b.player.stamina >= 25 ? answer : 'shield');
    if ({ shield: 'attack', attack: 'heavy', heavy: 'shield' }[after.player.history.at(-1)] === after.enemy.history.at(-1)) counters++;
  }
  assert.ok(counters >= 3);
  assert.equal(game.storyView(game.getPlayer(id)).cur, Math.min(4, counters));
});

test('po kovos: „Dar kartą“ ir laimėjus „Kitas priešas“ – ta pati patikra (AP, HP)', () => {
  const { game, id, set } = setup();
  const p = set({ hp: 110, ap: 20 });
  game.startBattle(p, getEnemy('sunekas'), 'arena', {});
  const row = game.activeBattleRow(id);
  const b = JSON.parse(row.state);
  b.status = 'won';
  game.db.prepare("UPDATE battles SET status = 'won', state = ? WHERE id = ?").run(JSON.stringify(b), row.id);
  const next = game.nextFights(game.getPlayer(id), b);
  assert.deepEqual(next.map((o) => o.key), ['fight:sunekas', 'fight:petras']);
  assert.ok(next.every((o) => !o.disabled));
  const r = game.perform(id, 'kiemu-narvas', next[1].key);
  assert.equal(r.redirect, '/battle');
  assert.equal(JSON.parse(game.activeBattleRow(id).state).meta.enemyId, 'petras');
  // mažai HP – mygtukai išjungti su priežastimi
  const low = { ...b, meta: { ...b.meta, enemyId: 'petras' }, status: 'lost' };
  game.db.prepare("UPDATE battles SET status = 'lost' WHERE user_id = ?").run(id);
  set({ hp: 5 });
  const n2 = game.nextFights(game.getPlayer(id), low);
  assert.deepEqual(n2.map((o) => o.key), ['fight:petras'], 'pralaimėjus – tik „Dar kartą“');
  assert.match(n2[0].reason, /HP/);
});

test('sistemos atsiveria pamažu: pradžioje tik pagrindas, vėliau – pagal siužetą, su pranešimu', () => {
  let t = Date.UTC(2026, 11, 20, 12);
  const game = new Game(openDb(), { now: () => t, rng: Object.assign(() => 0.5, { int: (a) => a }) });
  const id = game.register('Naujas', 'slaptas1');
  let p = game.getPlayer(id);
  for (const f of ['life', 'work', 'inv', 'gang', 'heists', 'shadow', 'missions', 'daily', 'npcs']) assert.equal(p.features[f], false, f);
  // ne per daug pranešimų pradžioje
  assert.ok(!p.fx.some((f) => f.kind === 'feature'));
  const map = V.mapPage({ p, map: game.mapView(p), events: [], story: game.storyView(p), daily: game.dailyPrize(p), missions: game.missions(p) });
  assert.ok(!map.includes('href="/life"') && !map.includes('href="/g"') && !map.includes('href="/work"'));
  assert.ok(map.includes('Kaip žaisti') && !map.includes('Misijos/Top'));
  assert.ok(!map.includes('Šešėlis'));
  assert.throws(() => game.lifePerform(id, 'kebabas'), /dar neatsivėrė/);
  assert.throws(() => game.claimDaily(id), /dar neatsivėrė/);
  assert.equal(game.heistsFor(p).length, 0);
  // inventorius: užsidėti galima, gerinti – ne
  assert.ok(game.inventoryOptions(p).every((o) => /^(equip|lock):/.test(o.key)));
  // šešėlis nekaupiamas, kol neatsivėrė
  p.crime = 0; game.crimeAct(p, 10); assert.equal(p.crime, 0);
  // įvykdžius „Gatvės pinigai“ – atsiveria Kasdienybė su vienu pranešimu
  game.clearFx(id, 1e9);
  const q = game.getPlayer(id); q.story_step = STORY.findIndex((s) => s.id === 'pinigai') + 1; game.savePlayer(q);
  p = game.getPlayer(id);
  assert.equal(p.features.life, true);
  assert.deepEqual(p.fx.filter((f) => f.kind === 'feature').map((f) => f.id).sort(), ['daily', 'life', 'missions']);
  game.clearFx(id, 1e9);
  assert.equal(game.getPlayer(id).fx.filter((f) => f.kind === 'feature').length, 0, 'tik vieną kartą');
  // Tier 3 – viskas atvira
  const r = game.getPlayer(id); r.rep = 9999; r.bosses = ['gelezinis', 'kapitonas']; game.savePlayer(r);
  assert.ok(Object.values(game.getPlayer(id).features).every(Boolean));
  assert.ok(V.helpPage({ p: game.getPlayer(id) }).includes('Atsivėrė'));
});
