import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerEffect, applyEffect, runHook, tickEffects, hasEffect, getEffect, HOOKS } from '../src/engine/effects.js';
import { resolveTurn } from '../src/engine/combat.js';
import { computeDamage } from '../src/engine/formulas.js';
import { battle } from './helpers.js';

test('hook pipeline: efektai modifikuoja reikšmę iš eilės', () => {
  const b = battle();
  applyEffect(b, b.player, 'adrenaline', { turns: 3 }); // ×1.3
  applyEffect(b, b.player, 'brawler', { turns: null });  // ×1.15
  assert.equal(Math.round(runHook(b, b.player, HOOKS.modifyOutgoingDamage, 100) * 100) / 100, 149.5);
});

test('naujas efektas registruojamas be variklio keitimo ir veikia kovoje', () => {
  registerEffect({ id: 'test_glass', name: 'Stiklinis', kind: 'debuff', hooks: { modifyIncomingDamage: (_c, d) => d * 2 } });
  const b = battle();
  const before = computeDamage(b, b.player, b.enemy, null, { estimate: true }).amount;
  applyEffect(b, b.enemy, 'test_glass', { turns: 2 });
  const after = computeDamage(b, b.player, b.enemy, null, { estimate: true }).amount;
  assert.ok(Math.abs(after - before * 2) <= 1, `${after} vs ${before * 2}`);
});

test('stacking: stack didina stacks iki maxStacks, refresh atnaujina trukmę', () => {
  const b = battle();
  for (let i = 0; i < 5; i++) applyEffect(b, b.enemy, 'bleed', { turns: 3, data: { dmg: 2 } });
  assert.equal(getEffect(b.enemy, 'bleed').stacks, 3);
  applyEffect(b, b.player, 'adrenaline', { turns: 1 });
  applyEffect(b, b.player, 'adrenaline', { turns: 3 });
  assert.equal(getEffect(b.player, 'adrenaline').turns, 3);
  assert.equal(getEffect(b.player, 'adrenaline').stacks, 1);
});

test('trukmė: tickEffects nuima pasibaigusius, nuolatiniai lieka', () => {
  const b = battle();
  applyEffect(b, b.player, 'adrenaline', { turns: 1 });
  applyEffect(b, b.player, 'ironJaw', { turns: null });
  tickEffects(b, b.player);
  assert.equal(hasEffect(b.player, 'adrenaline'), false);
  assert.equal(hasEffect(b.player, 'ironJaw'), true);
});

test('DoT (bleed) suveikia ėjimo pradžioje ir rašo į logą', () => {
  let b = battle({}, { maxHp: 200 });
  applyEffect(b, b.enemy, 'bleed', { turns: 3, data: { dmg: 5 } });
  b = resolveTurn(b, 'shield', { enemyAction: 'shield' });
  assert.equal(b.enemy.hp, 195);
  assert.ok(b.log.some((l) => /kraujuoja/.test(l.text)));
});

test('priešo traits uždedami kaip nuolatiniai efektai', () => {
  const b = battle({}, { traits: ['medic', 'spiked'] });
  assert.deepEqual(b.enemy.effects.map((e) => [e.id, e.turns]), [['medic', null], ['spiked', null]]);
});
