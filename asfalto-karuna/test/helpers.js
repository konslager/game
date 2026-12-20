import { createBattle } from '../src/engine/combat.js';

export const P = (o = {}) => ({ name: 'Tu', maxHp: 120, str: 12, def: 6, agi: 5, weaponBonus: 3, ...o });
export const E = (o = {}) => ({ name: 'Priešas', maxHp: 120, str: 12, def: 6, agi: 4, weaponBonus: 3, ai: { aggression: 0.5, caution: 0.5, healPriority: 0.5, randomness: 0 }, ...o });
export const battle = (p = {}, e = {}, seed = 42) => createBattle({ player: P(p), enemy: E(e), seed });
