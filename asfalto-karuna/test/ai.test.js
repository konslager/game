import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EnemyAISystem, predictOpponent, DEFAULT_PROFILE } from '../src/engine/ai.js';
import { createBattle, resolveTurn } from '../src/engine/combat.js';
import { createRng } from '../src/engine/rng.js';
import { ENEMIES, AMBUSHERS } from '../src/data/enemies.js';
import { battle } from './helpers.js';

const ai = new EnemyAISystem({ debug: true });
const noNoise = () => 0.5; // triukšmas = 0

test('prognozė: istorija ir serijos keičia tikimybes', () => {
  const empty = predictOpponent([]);
  assert.ok(empty.p.attack > empty.p.shield && empty.confidence === 0);
  const shy = predictOpponent(['shield', 'shield', 'shield']);
  assert.ok(shy.p.shield > 0.6, JSON.stringify(shy.p));
  assert.deepEqual(shy.streak, { action: 'shield', count: 3 });
  const mixed = predictOpponent(['shield', 'shield', 'attack']);
  assert.ok(mixed.p.attack > predictOpponent(['attack', 'shield', 'shield']).p.attack, 'naujausi ėjimai sveria daugiau');
});

test('mažai HP + aukštas healPriority + žaidėjas nepavojingas → gydosi', () => {
  const b = battle({ str: 3, weaponBonus: 0 }, { hp: 35, ai: { aggression: 0.3, caution: 0.5, healPriority: 0.9, randomness: 0 } });
  const d = ai.decide(b, 'enemy', noNoise);
  assert.equal(d.action, 'heal', JSON.stringify(d.scores));
  assert.match(d.reason, /HP/);
});

test('gali pribaigti → puola (net atsargus profilis)', () => {
  const b = battle({ hp: 5 }, { agi: 20, ai: { aggression: 0.2, caution: 0.9, healPriority: 0.5, randomness: 0 } });
  const d = ai.decide(b, 'enemy', noNoise);
  assert.equal(d.action, 'attack');
  assert.match(d.reason, /pribaigti/);
});

test('žaidėjas puola serija + atsargus profilis → dengiasi', () => {
  const b = battle({ str: 25 }, { hp: 60, ai: { aggression: 0.3, caution: 0.9, healPriority: 0.2, randomness: 0 } });
  b.player.history = ['attack', 'attack', 'attack', 'attack'];
  const d = ai.decide(b, 'enemy', noNoise);
  assert.equal(d.action, 'shield', JSON.stringify(d.terms));
});

test('žaidėjas užsidaręs skydu → AI nepuola į sieną (gydosi arba laukia)', () => {
  const b = battle({}, { hp: 70, ai: { aggression: 0.5, caution: 0.5, healPriority: 0.6, randomness: 0 } });
  b.player.history = ['shield', 'shield', 'shield', 'shield'];
  const d = ai.decide(b, 'enemy', noNoise);
  assert.notEqual(d.action, 'attack', JSON.stringify(d.scores));
});

test('pilnas HP → negydo; neįperkamas veiksmas → -Infinity', () => {
  const b = battle();
  b.enemy.stamina = 12;
  const d = ai.decide(b, 'enemy', noNoise);
  assert.notEqual(d.action, 'heal');
  assert.equal(d.scores.heal, -Infinity);
});

test('profilis keičia elgesį: agresyvus puola dažniau nei atsargus', () => {
  const rate = (profile) => {
    let attacks = 0, total = 0;
    for (let s = 1; s <= 60; s++) {
      let b = createBattle({ player: { name: 'P', maxHp: 150, str: 14, def: 6, agi: 5 }, enemy: { name: 'E', maxHp: 150, str: 14, def: 6, agi: 5, ai: profile }, seed: s });
      const prng = createRng(s);
      while (b.status === 'active') {
        b = resolveTurn(b, ['attack', 'attack', 'shield', 'heal'][Math.floor(prng() * 4)] === 'heal' && b.player.stamina < 25 ? 'shield' : (b.player.stamina < 10 ? 'shield' : ['attack', 'attack', 'shield', 'attack'][Math.floor(prng() * 4)]));
        total++; if (b.lastAi.action === 'attack') attacks++;
      }
    }
    return attacks / total;
  };
  const aggro = rate({ aggression: 0.95, caution: 0.1, healPriority: 0.2, randomness: 0.2 });
  const careful = rate({ aggression: 0.1, caution: 0.95, healPriority: 0.8, randomness: 0.2 });
  assert.ok(aggro > careful + 0.15, `aggro ${aggro} vs careful ${careful}`);
});

test('mažas atsitiktinumas: tas pats būvis, skirtingas triukšmas → kartais kitas sprendimas, bet ne chaosas', () => {
  const b = battle({}, { hp: 80, ai: { ...DEFAULT_PROFILE, randomness: 0.6 } });
  b.player.history = ['attack', 'shield', 'attack'];
  const rng = createRng(1);
  const counts = {};
  for (let i = 0; i < 300; i++) { const a = ai.decide(b, 'enemy', rng).action; counts[a] = (counts[a] ?? 0) + 1; }
  const top = Math.max(...Object.values(counts));
  assert.ok(top / 300 > 0.5, JSON.stringify(counts));
});

test('VIENA sistema visiems priešams: kiekvienas seed priešas gauna validų sprendimą su priežastimi', () => {
  for (const e of [...ENEMIES, ...Object.values(AMBUSHERS)]) {
    const b = createBattle({ player: { name: 'P', maxHp: 150, str: 14, def: 8, agi: 6, weaponBonus: 5 }, enemy: e, seed: 3 });
    const d = new EnemyAISystem().decide(b, 'enemy', createRng(1));
    assert.ok(['attack', 'shield', 'heal'].includes(d.action), e.id);
    assert.ok(d.reason.length > 0);
    for (const v of Object.values(d.scores)) assert.ok(!Number.isNaN(v), `${e.id} NaN`);
  }
});

test('AI pusei agnostiškas: gali valdyti ir žaidėjo pusę', () => {
  const b = battle({ hp: 4, ai: { aggression: 0.5, caution: 0.5, healPriority: 0.5, randomness: 0 } }, { hp: 3 });
  assert.equal(ai.decide(b, 'player', noNoise).action, 'attack');
});
