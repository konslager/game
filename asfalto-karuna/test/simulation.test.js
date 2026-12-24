// Simuliaciniai testai: balansas ir AI kokybė (deterministiniai seed'ai).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ENEMIES } from '../src/data/enemies.js';
import { simulate, smartPolicy, readerPolicy } from '../scripts/simulate.js';

const RUNS = 120;

test('EnemyAISystem žymiai stipresnis už atsitiktinį sprendėją (visi priešai)', () => {
  let aiTotal = 0, rndTotal = 0;
  for (const e of ENEMIES) {
    const vsAi = simulate(e, { runs: RUNS, policy: smartPolicy }).winRate;
    const vsRnd = simulate(e, { runs: RUNS, ai: 'random', policy: smartPolicy }).winRate;
    aiTotal += vsAi; rndTotal += vsRnd;
    assert.ok(vsAi <= vsRnd + 0.02, `${e.id}: prieš AI ${vsAi}, prieš random ${vsRnd}`);
  }
  assert.ok(rndTotal / ENEMIES.length - aiTotal / ENEMIES.length > 0.2, 'vidutiniškai AI bent 20 p.p. sunkesnis');
});

test('balansas: ketinimus skaitantis žaidėjas su Tier build laimi 55–100% paprastų kovų ir 25–70% bosų', () => {
  for (const e of ENEMIES) {
    const { winRate, avgTurns } = simulate(e, { runs: RUNS, policy: readerPolicy });
    if (e.boss) assert.ok(winRate >= 0.25 && winRate <= 0.7, `${e.id} bosas: ${winRate}`);
    else assert.ok(winRate >= 0.55, `${e.id}: ${winRate}`);
    assert.ok(avgTurns >= 4 && avgTurns <= 26, `${e.id} ėjimų vid. ${avgTurns}`);
  }
});

test('AI baudžia "spam" žaidėją: naivus "visada pulk" laimi rečiau nei protingas', () => {
  let smart = 0, naive = 0;
  for (const e of ENEMIES) {
    smart += simulate(e, { runs: 60, policy: smartPolicy }).winRate;
    naive += simulate(e, { runs: 60 }).winRate;
  }
  assert.ok(smart > naive + 0.3 * ENEMIES.length * 0.5, `smart ${smart} naive ${naive}`);
});

test('ketinimai turi vertę: skaitantis žaidėjas vidutiniškai laimi dažniau nei aklas', () => {
  let read = 0, blind = 0;
  for (const e of ENEMIES) {
    read += simulate(e, { runs: 80, policy: readerPolicy }).winRate;
    blind += simulate(e, { runs: 80, policy: smartPolicy }).winRate;
  }
  assert.ok(read / ENEMIES.length > blind / ENEMIES.length + 0.04, `read ${read} blind ${blind}`);
});
