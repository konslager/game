// Bendros kovos formulės – naudoja ir variklis, ir AI (įvertinimams).
import { COMBAT, critChance } from './rules.js';
import { runHook, emit } from './effects.js';

/**
 * Žala = max(1, (STR * ActionMultiplier + WeaponBonus) - DEF * 0.6) * CritMultiplier,
 * po to gynėjo efektai (Skydas -65%, bruožai...).
 * estimate=true: be ritinio ir krito, be šalutinių efektų (AI vertinimui).
 */
export function computeDamage(battle, attacker, defender, rng, { estimate = false, action = 'attack', power = 1 } = {}) {
  const roll = estimate ? 1 : 1 - COMBAT.variance + rng() * 2 * COMBAT.variance;
  const actionMultiplier = COMBAT.attackMultiplier * roll;
  let raw = (attacker.str * actionMultiplier + attacker.weaponBonus) * power;
  raw = runHook(battle, attacker, 'modifyOutgoingDamage', raw, { target: defender, estimate });
  let dmg = Math.max(1, raw - defender.def * COMBAT.defFactor);
  let crit = false;
  if (!estimate) {
    const p = runHook(battle, attacker, 'modifyCritChance', critChance(attacker.agi), { target: defender });
    crit = rng() < p;
    if (crit) dmg *= COMBAT.critMultiplier;
  }
  dmg = runHook(battle, defender, 'modifyIncomingDamage', dmg, { attacker, estimate, action });
  return { amount: Math.max(1, Math.round(dmg)), crit };
}

export function dealDamage(battle, attacker, target, amount, rng, action = 'attack') {
  target.hp -= amount;
  emit(battle, attacker, 'onDealDamage', { target, amount, rng, action });
  emit(battle, target, 'onDamageTaken', { attacker, amount, rng, action });
}

export function computeHeal(battle, fighter) {
  const base = fighter.maxHp * COMBAT.healRatio;
  const amount = runHook(battle, fighter, 'modifyHeal', base);
  return Math.max(0, Math.min(fighter.maxHp - Math.max(0, fighter.hp), Math.round(amount)));
}

export const staminaCost = (battle, fighter, action) =>
  Math.round(runHook(battle, fighter, 'modifyStaminaCost', action.cost, { action: action.id }));
