// Balanso derintuvas: pagal simuliaciją parenka priešo weaponBonus / maxHp, kad
// "protingas žaidėjas" su tipiniu Tier build'u laimėtų tikslinį % kovų.
//   npm run tune  → atspausdina siūlomas reikšmes (data failo automatiškai nekeičia)
import { ENEMIES } from '../src/data/enemies.js';
import { simulate, smartPolicy } from './simulate.js';

export const TARGET_WIN = { normal: [0.9, 0.78, 0.68], boss: 0.5 };
const targetFor = (e) => (e.boss ? TARGET_WIN.boss : TARGET_WIN.normal[ENEMIES.filter((x) => x.arena === e.arena && !x.boss).indexOf(e)] ?? 0.7);

const runs = Number(process.argv[2] ?? 300);
for (const e of ENEMIES) {
  const target = targetFor(e);
  // k skaluoja puolimą (STR + weaponBonus) ir HP (√k)
  let lo = 0.3, hi = 2.0, best = null;
  for (let i = 0; i < 12; i++) {
    const k = (lo + hi) / 2;
    const cand = { ...e, str: Math.max(1, Math.round(e.str * Math.sqrt(k))), weaponBonus: Math.max(0, Math.round(e.weaponBonus * k)), maxHp: Math.round((e.maxHp * Math.sqrt(k)) / 10) * 10 };
    const r = simulate(cand, { runs, policy: smartPolicy });
    if (!best || Math.abs(r.winRate - target) < Math.abs(best.r.winRate - target)) best = { k, cand, r };
    if (r.winRate > target) lo = k; else hi = k;
  }
  const c = best.cand;
  console.log(`${e.id.padEnd(16)} target ${Math.round(target * 100)}% → win ${Math.round(best.r.winRate * 100)}%  maxHp: ${c.maxHp}, str: ${c.str}, weaponBonus: ${c.weaponBonus}  (k=${best.k.toFixed(2)})`);
  if (process.env.JSON) console.error(JSON.stringify({ id: e.id, maxHp: c.maxHp, str: c.str, weaponBonus: c.weaponBonus }));
}
