// Veiksmai – duomenys + resolve funkcija. Naujas veiksmas = registerAction().
// Fazės vykdomos tokia tvarka kiekviename ėjime (abu kovotojai renkasi vienu metu).
import { applyEffect } from './effects.js';
import { COMBAT } from './rules.js';
import { computeDamage, dealDamage, computeHeal } from './formulas.js';

export const PHASES = ['guard', 'attack', 'recover'];
const actions = new Map();

export function registerAction(def) {
  actions.set(def.id, def);
  return def;
}
export const getAction = (id) => actions.get(id);
export const listActions = () => [...actions.values()];

registerAction({
  id: 'attack', label: 'Attack', labelLt: 'Smūgis', icon: '👊', phase: 'attack', cost: COMBAT.cost.attack,
  resolve({ battle, actor, target, rng, log }) {
    const { amount, crit } = computeDamage(battle, actor, target, rng);
    const guarded = target.effects.some((e) => e.id === 'guard');
    dealDamage(battle, actor, target, amount, rng);
    log(`${actor.name} smogia: ${amount} žalos${crit ? ' (KRITAS!)' : ''}${guarded ? ' į skydą' : ''}`, 'attack');
  },
});

registerAction({
  id: 'shield', label: 'Shield', labelLt: 'Skydas', icon: '🛡', phase: 'guard', cost: COMBAT.cost.shield,
  resolve({ battle, actor, log }) {
    const prior = actor.streak.action === 'shield' ? actor.streak.count : 0;
    const reduction = Math.max(COMBAT.guardMinReduction, COMBAT.guardReduction - COMBAT.guardFatiguePerStreak * prior);
    applyEffect(battle, actor, 'guard', { turns: 1, data: { reduction } });
    log(`${actor.name} dengiasi (-${Math.round(reduction * 100)}% žalos)`, 'shield');
  },
});

registerAction({
  id: 'heal', label: 'Heal', labelLt: 'Gydymas', icon: '✚', phase: 'recover', cost: COMBAT.cost.heal,
  resolve({ battle, actor, log }) {
    const amount = computeHeal(battle, actor);
    actor.hp = Math.min(actor.maxHp, actor.hp + amount);
    applyEffect(battle, actor, 'healFatigue', { turns: 2 });
    log(`${actor.name} gydosi: +${amount} HP`, 'heal');
  },
});
