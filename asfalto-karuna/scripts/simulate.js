// Balanso simuliacija: kiekvienas priešas prieš tipinį to Tier'o žaidėjo "build'ą".
// Lygina tą patį priešą su EnemyAISystem ir su atsitiktiniu sprendėju.
//   npm run sim            – lentelė
//   npm run sim -- 2000    – daugiau kovų
import { createBattle, resolveTurn, planIntent } from '../src/engine/combat.js';
import { createRng } from '../src/engine/rng.js';
import { ENEMIES } from '../src/data/enemies.js';
import { smartPolicy, naivePolicy, readerPolicy } from '../src/engine/policies.js';
export { smartPolicy, readerPolicy };

export const REFERENCE_BUILDS = {
  1: { name: 'T1 build', maxHp: 120, str: 11, def: 6, agi: 5, weaponBonus: 3 },          // kastetas
  1.5: { name: 'T1 boss build', maxHp: 130, str: 13, def: 10, agi: 6, weaponBonus: 6 },   // lazda + striukė
  2: { name: 'T2 build', maxHp: 160, str: 16, def: 16, agi: 8, weaponBonus: 10 },        // grandinė + kevlaras
  3: { name: 'T3 build', maxHp: 200, str: 20, def: 28, agi: 11, weaponBonus: 19 },       // teleskopinė+1, keramika
  4: { name: 'T4 build', maxHp: 250, str: 25, def: 40, agi: 14, weaponBonus: 27 },       // karūnos+1, šešėlio
};
export const buildFor = (enemy) => REFERENCE_BUILDS[enemy.tier === 1 && enemy.boss ? 1.5 : enemy.tier];

const randomDecider = (seed) => {
  const rng = createRng(seed ^ 0x9e3779b9);
  return { decide: (b) => {
    const opts = ['attack', 'heavy', 'shield', 'heal'].filter((a) => b.enemy.stamina >= { attack: 10, heavy: 25, shield: 5, heal: 25 }[a]);
    return { action: opts[Math.floor(rng() * opts.length)], reason: 'random' };
  } };
};

export function simulate(enemy, { runs = 500, ai = 'smart', player = buildFor(enemy), policy = naivePolicy } = {}) {
  let wins = 0, losses = 0, draws = 0, turns = 0, dko = 0, timeouts = 0;
  for (let i = 0; i < runs; i++) {
    let b = createBattle({ player, enemy, seed: 7919 * (i + 1) });
    const opts = ai === 'random' ? { ai: randomDecider(i) } : {};
    planIntent(b, opts.ai ? { ai: opts.ai } : {});
    const prng = createRng(104729 * (i + 1));
    while (b.status === 'active') b = resolveTurn(b, policy(b, prng), opts);
    if (b.status === 'draw') b.player.hp <= 0 ? dko++ : timeouts++;
    turns += b.turn;
    if (b.status === 'won') wins++; else if (b.status === 'lost') losses++; else draws++;
  }
  return { winRate: wins / runs, lossRate: losses / runs, drawRate: draws / runs, avgTurns: turns / runs, doubleKo: dko / runs, timeouts: timeouts / runs };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const runs = Number(process.argv[2] ?? 500);
  const pc = (v) => `${(v * 100).toFixed(0)}%`.padStart(5);
  console.log(`Žaidėjo laimėjimai (protingas žaidėjas). AI-win: prieš EnemyAISystem, Rnd-win: prieš atsitiktinį priešą, Naive: žaidėjas 'visada pulk'`);
  console.log(`Priešas                    Tier  Build          AI-win  Rnd-win  Draw  Ėjimai  Naive  Reader`);
  for (const e of ENEMIES) {
    const smart = simulate(e, { runs, policy: smartPolicy });
    const rnd = simulate(e, { runs, ai: 'random', policy: smartPolicy });
    const naive = simulate(e, { runs });
    const reader = simulate(e, { runs, policy: readerPolicy });
    console.log(`${(e.boss ? '☠ ' : '  ') + e.name.padEnd(25)}${String(e.tier).padStart(4)}  ${buildFor(e).name.padEnd(14)} ${pc(smart.winRate)}   ${pc(rnd.winRate)}  ${pc(smart.drawRate)}  ${smart.avgTurns.toFixed(1).padStart(5)}   ${pc(naive.winRate)}  ${pc(reader.winRate)}`);
  }
}
