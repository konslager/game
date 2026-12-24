// Startiniai efektai. Visi registruojami per bendrą registrą – variklis jų nežino.
import { registerEffect, applyEffect, removeEffect } from './effects.js';
import { COMBAT } from './rules.js';

// ── Branduolio veiksmų pasekmės ──
registerEffect({
  id: 'guard', name: 'Skydas', kind: 'buff', defaultTurns: 1,
  describe: (e) => `-${Math.round(e.data.reduction * 100)}% žalos`,
  hooks: {
    modifyIncomingDamage: ({ effect, action }, dmg) => dmg * (1 - effect.data.reduction * (action === 'heavy' ? 1 - COMBAT.heavyPierce : 1)),
    onDamageTaken: ({ battle, fighter, attacker, action }) => {
      if (!attacker || action === 'heavy') return;
      fighter.stamina = Math.min(fighter.maxStamina, fighter.stamina + COMBAT.guardStaminaRefund);
      applyEffect(battle, fighter, 'counterReady', { turns: 2 });
    },
  },
});

registerEffect({
  id: 'counterReady', name: 'Kontrataka', kind: 'buff', defaultTurns: 2,
  describe: () => `kitas smūgis +${Math.round(COMBAT.counterBonus * 100)}%`,
  hooks: {
    modifyOutgoingDamage: (_ctx, dmg) => dmg * (1 + COMBAT.counterBonus),
    onDealDamage: ({ battle, fighter }) => removeEffect(battle, fighter, 'counterReady'),
  },
});

registerEffect({
  id: 'interrupted', name: 'Pertrauktas', kind: 'debuff', defaultTurns: 1,
  describe: () => 'galingas smūgis nepavyks',
  hooks: {},
});

registerEffect({
  id: 'staggered', name: 'Išmuštas', kind: 'debuff', defaultTurns: 2,
  describe: () => `+${Math.round((COMBAT.staggerMult - 1) * 100)}% gaunamos žalos`,
  hooks: { modifyIncomingDamage: ({ action }, dmg) => dmg * COMBAT.staggerMult },
});

registerEffect({
  id: 'healFatigue', name: 'Gydymo nuovargis', kind: 'debuff', stacking: 'stack', maxStacks: 3, defaultTurns: 2,
  describe: (e) => `gydymas ${Math.round(COMBAT.healConsecutiveMult ** e.stacks * 100)}%`,
  hooks: { modifyHeal: ({ effect }, amount) => amount * COMBAT.healConsecutiveMult ** effect.stacks },
});

// Anti-stall: minia reikalauja kraujo – žala auga, gydymas silpsta
registerEffect({
  id: 'crowdFury', name: 'Minios įniršis', kind: 'debuff', stacking: 'stack', maxStacks: 20,
  describe: (e) => `+${e.stacks * 10}% žalos, -${Math.min(80, e.stacks * 6)}% gydymo`,
  hooks: {
    modifyOutgoingDamage: ({ effect }, dmg) => dmg * (1 + 0.1 * effect.stacks),
    modifyHeal: ({ effect }, amt) => amt * Math.max(0.2, 1 - 0.06 * effect.stacks),
  },
});

// ── Būsenos (debuff/buff) ──
registerEffect({
  id: 'bleed', name: 'Kraujavimas', kind: 'debuff', stacking: 'stack', maxStacks: 3, defaultTurns: 3,
  describe: (e) => `-${e.data.dmg * e.stacks} HP/ėj.`,
  hooks: {
    onTurnStart: ({ battle, fighter, effect }) => {
      const dmg = effect.data.dmg * effect.stacks;
      fighter.hp -= dmg;
      battle.pendingLog.push({ who: fighter.key, kind: 'dot', text: `${fighter.name} kraujuoja: -${dmg} HP` });
    },
  },
});

registerEffect({
  id: 'adrenaline', name: 'Adrenalinas', kind: 'buff', defaultTurns: 3,
  describe: () => '+30% žalos',
  hooks: { modifyOutgoingDamage: (_c, dmg) => dmg * 1.3 },
});

registerEffect({
  id: 'painkiller', name: 'Nuskausminamieji', kind: 'buff', defaultTurns: 3,
  describe: () => '-20% gaunamos žalos',
  hooks: { modifyIncomingDamage: (_c, dmg) => dmg * 0.8 },
});

// ── Priešų bruožai (traits, nuolatiniai) ──
registerEffect({
  id: 'brawler', name: 'Muštynių meistras', kind: 'trait',
  describe: () => '+15% žalos',
  hooks: { modifyOutgoingDamage: (_c, dmg) => dmg * 1.15 },
});
registerEffect({
  id: 'ironJaw', name: 'Geležinis žandikaulis', kind: 'trait',
  describe: () => '-12% gaunamos žalos',
  hooks: { modifyIncomingDamage: (_c, dmg) => dmg * 0.88 },
});
registerEffect({
  id: 'bleeder', name: 'Peilio ašmenys', kind: 'trait',
  describe: () => '30%: kraujavimas',
  hooks: {
    onDealDamage: ({ battle, target, rng, estimate }) => {
      if (estimate || !rng || rng() >= 0.3) return;
      applyEffect(battle, target, 'bleed', { turns: 3, data: { dmg: Math.max(2, Math.round(target.maxHp * 0.03)) } });
      battle.pendingLog.push({ who: target.key, kind: 'effect', text: `${target.name} pradeda kraujuoti` });
    },
  },
});
registerEffect({
  id: 'lastStand', name: 'Paskutinis atodūsis', kind: 'trait',
  describe: () => '<35% HP: +35% žalos',
  hooks: { modifyOutgoingDamage: ({ fighter }, dmg) => (fighter.hp / fighter.maxHp < 0.35 ? dmg * 1.35 : dmg) },
});
registerEffect({
  id: 'medic', name: 'Gatvės medikas', kind: 'trait',
  describe: () => '+30% gydymo',
  hooks: { modifyHeal: (_c, amount) => amount * 1.3 },
});
registerEffect({
  id: 'spiked', name: 'Spygliuota striukė', kind: 'trait',
  describe: () => 'atmuša 15% žalos',
  hooks: {
    onDamageTaken: ({ battle, fighter, attacker, amount, estimate }) => {
      if (!attacker || estimate) return;
      const back = Math.max(1, Math.round(amount * 0.15));
      attacker.hp -= back;
      battle.pendingLog.push({ who: fighter.key, kind: 'effect', text: `Spygliai atmuša ${back} žalos → ${attacker.name}` });
    },
  },
});
registerEffect({
  id: 'conditioned', name: 'Ištvermingas', kind: 'trait',
  describe: () => '+5 ištvermės/ėj.',
  hooks: { modifyStaminaRegen: (_c, r) => r + 5 },
});
