import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBattle, resolveTurn, getAvailableActions, useConsumable } from '../src/engine/combat.js';
import { computeDamage } from '../src/engine/formulas.js';
import { COMBAT } from '../src/engine/rules.js';
import { getConsumable } from '../src/data/items.js';
import { battle } from './helpers.js';

test('žalos formulė: max(1, STR·AM + WeaponBonus − DEF·0.6)', () => {
  const b = battle({ str: 20, weaponBonus: 5 }, { def: 10 });
  assert.equal(computeDamage(b, b.player, b.enemy, null, { estimate: true }).amount, 19); // 25 − 6
  const weak = battle({ str: 1, weaponBonus: 0 }, { def: 50 });
  assert.equal(computeDamage(weak, weak.player, weak.enemy, null, { estimate: true }).amount, 1);
});

test('kritas: dauginamas iš CritMultiplier, tikimybė = 5% + 1%·AGI (max 40%)', () => {
  let crits = 0, n = 0;
  for (let s = 1; s <= 400; s++) {
    const b = resolveTurn(battle({ agi: 35 }, { maxHp: 999 }, s), 'attack', { enemyAction: 'shield' });
    const line = b.log.find((l) => l.who === 'player' && l.kind === 'attack');
    n++; if (/KRITAS/.test(line.text)) crits++;
  }
  assert.ok(crits / n > 0.3 && crits / n < 0.5, `krito dažnis ${crits / n}`);
});

test('Shield: -65% žalos, puolėjui į skydą – gynėjas gauna +8 ištvermės ir kontrataką', () => {
  const taken = (b) => Number(b.log.find((l) => l.who === 'enemy' && l.kind === 'attack').text.match(/(\d+) žalos/)[1]);
  const open = resolveTurn(battle({}, { maxHp: 999 }, 1), 'heal', { enemyAction: 'attack' });
  const b0 = battle({}, { maxHp: 999 }, 1);
  b0.player.stamina = 50;
  const guarded = resolveTurn(b0, 'shield', { enemyAction: 'attack' });
  assert.ok(Math.abs(taken(guarded) - taken(open) * (1 - COMBAT.guardReduction)) <= 1, `${taken(guarded)} vs ${taken(open)}`);
  assert.equal(guarded.player.stamina, 50 - COMBAT.cost.shield + COMBAT.guardStaminaRefund + COMBAT.staminaRegen);
  assert.ok(guarded.player.effects.some((e) => e.id === 'counterReady'));
});

test('Kontrataka: kitas smūgis +25%, po smūgio nuimama', () => {
  let b = resolveTurn(battle({}, { maxHp: 999 }, 3), 'shield', { enemyAction: 'attack' });
  const withCounter = computeDamage(b, b.player, b.enemy, null, { estimate: true }).amount;
  const plain = structuredClone(b);
  plain.player.effects = plain.player.effects.filter((e) => e.id !== 'counterReady');
  const raw = b.player.str + b.player.weaponBonus;
  assert.equal(withCounter, Math.round(raw * (1 + COMBAT.counterBonus) - b.enemy.def * COMBAT.defFactor));
  assert.ok(withCounter > computeDamage(plain, plain.player, plain.enemy, null, { estimate: true }).amount);
  b = resolveTurn(b, 'attack', { enemyAction: 'shield' });
  assert.equal(b.player.effects.some((e) => e.id === 'counterReady'), false);
});

test('Skydas iš eilės silpsta (anti-stall)', () => {
  let b = battle({}, {}, 5);
  b = resolveTurn(b, 'shield', { enemyAction: 'shield' });
  b = resolveTurn(b, 'shield', { enemyAction: 'shield' });
  assert.match(b.log.filter((l) => l.who === 'player').at(-1).text, /-45%/);
});

test('Heal: 25% MaxHP, antras iš eilės – 50%', () => {
  let b = battle({ maxHp: 200, hp: 50 }, {}, 9);
  b = resolveTurn(b, 'heal', { enemyAction: 'shield' });
  assert.equal(b.player.hp, 100);
  b = resolveTurn(b, 'heal', { enemyAction: 'shield' });
  assert.equal(b.player.hp, 125);
  b = resolveTurn(b, 'attack', { enemyAction: 'shield' });
  b = resolveTurn(b, 'attack', { enemyAction: 'shield' });
  b = resolveTurn(b, 'heal', { enemyAction: 'shield' });
  assert.equal(b.player.hp, 175); // nuovargis praėjo
});

test('ištvermė: neįperkamas veiksmas žaidėjui – klaida, mygtukas disabled', () => {
  const b = battle();
  b.player.stamina = 4;
  assert.equal(getAvailableActions(b, b.player).find((a) => a.id === 'heal').available, false);
  assert.throws(() => resolveTurn(b, 'heal'), /ištvermės/);
});

test('iniciatyva: greitesnis smogia pirmas, parkritęs nebesmogia', () => {
  const b = battle({ agi: 1, hp: 5 }, { agi: 20, str: 50 }, 1);
  const out = resolveTurn(b, 'attack', { enemyAction: 'attack' });
  assert.equal(out.status, 'lost');
  assert.equal(out.enemy.hp, out.enemy.maxHp);
});

test('determinizmas: tas pats seed → tas pats rezultatas', () => {
  const run = () => {
    let b = battle({}, {}, 1234);
    const seq = ['attack', 'shield', 'attack', 'heal'];
    for (let i = 0; b.status === 'active'; i++) b = resolveTurn(b, b.player.stamina < 30 ? 'shield' : seq[i % 4]);
    return JSON.stringify([b.status, b.turn, b.player.hp, b.enemy.hp]);
  };
  assert.equal(run(), run());
});

test('kova visada baigiasi per maxTurns, logas turi pabaigos įrašą', () => {
  for (let s = 1; s <= 50; s++) {
    let b = battle({}, {}, s);
    while (b.status === 'active') b = resolveTurn(b, 'shield');
    assert.ok(b.turn <= COMBAT.maxTurns);
    assert.equal(b.log.at(-1).kind, 'end');
  }
});

test('eskalacija (Minios įniršis) įsijungia nuo nustatyto ėjimo', () => {
  let b = createBattle({ player: { name: 'A', maxHp: 9999, str: 1, def: 0 }, enemy: { name: 'B', maxHp: 9999, str: 1, def: 0, ai: { randomness: 0 } }, seed: 1 });
  for (let i = 0; i < COMBAT.escalation.fromTurn; i++) b = resolveTurn(b, 'shield', { enemyAction: 'shield' });
  assert.ok(b.player.effects.some((e) => e.id === 'crowdFury'));
});

test('consumable: neužima ėjimo, 1 per ėjimą', () => {
  let b = battle({ hp: 50 });
  b = useConsumable(b, 'player', getConsumable('tvarstis'));
  assert.equal(b.player.hp, 85);
  assert.throws(() => useConsumable(b, 'player', getConsumable('energetinis')), /jau panaudojai/);
  b = useConsumable(resolveTurn(b, 'shield'), 'player', getConsumable('adrenalinas'));
  assert.ok(b.player.effects.some((e) => e.id === 'adrenaline'));
});

// ── Trikampis: Smūgis > Galingas > Skydas > Smūgis ──
test('Galingas smūgis: ×1.5 žalos ir pramuša skydą (gynėjas išmuštas, be kontratakos)', () => {
  const dmg = (b, who, kind) => Number(b.log.find((l) => l.who === who && l.kind === kind).text.match(/(\d+) žalos/)[1]);
  const quick = resolveTurn(battle({ str: 20 }, { maxHp: 999 }, 4), 'attack', { enemyAction: 'heal' });
  const heavy = resolveTurn(battle({ str: 20 }, { maxHp: 999 }, 4), 'heavy', { enemyAction: 'heal' });
  assert.ok(dmg(heavy, 'player', 'heavy') > dmg(quick, 'player', 'attack') * 1.3);
  const pierced = resolveTurn(battle({ str: 20 }, { maxHp: 999 }, 4), 'heavy', { enemyAction: 'shield' });
  assert.match(pierced.log.find((l) => l.kind === 'heavy').text, /PRAMUŠA SKYDĄ/);
  assert.ok(pierced.enemy.effects.some((e) => e.id === 'staggered'));
  assert.ok(!pierced.enemy.effects.some((e) => e.id === 'counterReady'));
});

test('Greitas smūgis sužlugdo galingą: galingas nepadaro žalos', () => {
  const b = resolveTurn(battle({}, { maxHp: 999 }, 5), 'attack', { enemyAction: 'heavy' });
  const line = b.log.find((l) => l.who === 'enemy' && l.kind === 'heavy');
  assert.match(line.text, /PERTRAUKTAS/);
  assert.equal(b.player.hp, b.player.maxHp);
});

test('Ketinimas: priešo veiksmas nuspręstas iš anksto ir įvykdomas; rodomas su nurodytu tikslumu', async () => {
  const { planIntent, tellAccuracy } = await import('../src/engine/combat.js');
  let honest = 0, n = 0;
  for (let s = 1; s <= 200; s++) {
    const b = planIntent(battle({}, { maxHp: 999 }, s));
    const planned = b.intent.decision.action;
    if (b.intent.shown === planned) honest++;
    n++;
    const after = resolveTurn(b, 'shield');
    assert.equal(after.enemy.history.at(-1), b.enemy.stamina >= getAvailableActions(b, b.enemy).find((a) => a.id === planned).staminaCost ? planned : 'shield');
    assert.ok(after.intent, 'po ėjimo suplanuotas kitas ketinimas');
  }
  const acc = tellAccuracy(battle({}, { maxHp: 999 }, 1));
  assert.ok(Math.abs(honest / n - acc) < 0.1, `tikslumas ${honest / n} vs ${acc}`);
});
