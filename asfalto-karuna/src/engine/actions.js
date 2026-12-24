// Veiksmai – duomenys + resolve funkcija. Naujas veiksmas = registerAction().
// Fazės vykdomos tokia tvarka kiekviename ėjime (abu kovotojai renkasi vienu metu).
//
// Trikampis (žr. COMBAT): Smūgis pertraukia Galingą · Galingas pramuša Skydą · Skydas atremia Smūgį.
import { applyEffect, hasEffect } from './effects.js';
import { COMBAT } from './rules.js';
import { computeDamage, dealDamage, computeHeal } from './formulas.js';

export const PHASES = ['guard', 'attack', 'heavy', 'recover'];
const actions = new Map();

export function registerAction(def) {
  actions.set(def.id, def);
  return def;
}
export const getAction = (id) => actions.get(id);
export const listActions = () => [...actions.values()];
export const ACTION_IDS = () => [...actions.keys()];

registerAction({
  id: 'attack', label: 'Attack', labelLt: 'Smūgis', icon: '👊', phase: 'attack', cost: COMBAT.cost.attack,
  hint: 'Greitas. Sužlugdo galingą smūgį.',
  resolve({ battle, actor, target, rng, log }) {
    const { amount, crit } = computeDamage(battle, actor, target, rng, { action: 'attack' });
    const guarded = hasEffect(target, 'guard');
    dealDamage(battle, actor, target, amount, rng, 'attack');
    const interrupt = battle.choices?.[target.key] === 'heavy' && target.hp > 0;
    if (interrupt) applyEffect(battle, target, 'interrupted', { turns: 1 });
    log(`${actor.name} smogia: ${amount} žalos${crit ? ' (KRITAS!)' : ''}${guarded ? ' į skydą' : ''}${interrupt ? ' – PERTRAUKIA galingą smūgį!' : ''}`, 'attack');
  },
});

registerAction({
  id: 'heavy', label: 'Heavy', labelLt: 'Galingas', icon: '💥', phase: 'heavy', cost: COMBAT.cost.heavy,
  hint: `Lėtas, ×${COMBAT.heavyMultiplier} žalos. Pramuša skydą.`,
  resolve({ battle, actor, target, rng, log }) {
    if (hasEffect(actor, 'interrupted')) {
      log(`${actor.name} įsisuka galingam smūgiui, bet yra PERTRAUKTAS – smūgis nepavyksta`, 'heavy');
      return;
    }
    const { amount, crit } = computeDamage(battle, actor, target, rng, { action: 'heavy', power: COMBAT.heavyMultiplier });
    const guarded = hasEffect(target, 'guard');
    dealDamage(battle, actor, target, amount, rng, 'heavy');
    if (guarded && target.hp > 0) applyEffect(battle, target, 'staggered', { turns: 2 });
    log(`${actor.name} trenkia galingai: ${amount} žalos${crit ? ' (KRITAS!)' : ''}${guarded ? ' – PRAMUŠA SKYDĄ!' : ''}`, 'heavy');
  },
});

registerAction({
  id: 'shield', label: 'Shield', labelLt: 'Skydas', icon: '🛡', phase: 'guard', cost: COMBAT.cost.shield,
  hint: 'Atremia smūgį, kontrataka +25%.',
  resolve({ battle, actor, log }) {
    const prior = actor.streak.action === 'shield' ? actor.streak.count : 0;
    const reduction = Math.max(COMBAT.guardMinReduction, COMBAT.guardReduction - COMBAT.guardFatiguePerStreak * prior);
    applyEffect(battle, actor, 'guard', { turns: 1, data: { reduction } });
    log(`${actor.name} dengiasi (-${Math.round(reduction * 100)}% žalos)`, 'shield');
  },
});

registerAction({
  id: 'heal', label: 'Heal', labelLt: 'Gydymas', icon: '✚', phase: 'recover', cost: COMBAT.cost.heal,
  hint: '+25% MaxHP. Iš eilės silpnesnis.',
  resolve({ battle, actor, log }) {
    const amount = computeHeal(battle, actor);
    actor.hp = Math.min(actor.maxHp, actor.hp + amount);
    applyEffect(battle, actor, 'healFatigue', { turns: 2 });
    log(`${actor.name} gydosi: +${amount} HP`, 'heal');
  },
});
