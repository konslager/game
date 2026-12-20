// ─── Bendra Effect / Buff / Debuff sistema ──────────────────────────────────
// Variklis nežino jokio konkretaus efekto: jis tik kviečia hook'us.
// Naujas efektas = registerEffect({...}) – variklio keisti nereikia.
//
// Efekto apibrėžimas:
//   id, name, kind: 'buff' | 'debuff' | 'trait',
//   stacking: 'refresh' | 'stack' | 'ignore', maxStacks,
//   describe(effect) → trumpas tekstas UI,
//   hooks: { [hookName](ctx, value) → naujaReikšmė | undefined }
//
// Hook'ai (value = pipeline reikšmė, kurią efektas gali modifikuoti):
export const HOOKS = Object.freeze({
  onApply: 'onApply',                         // (ctx)            uždėjus
  onTurnStart: 'onTurnStart',                 // (ctx)            ėjimo pradžioje (DoT)
  modifyOutgoingDamage: 'modifyOutgoingDamage', // (ctx, dmg)     puolėjo žala prieš gynybą
  modifyIncomingDamage: 'modifyIncomingDamage', // (ctx, dmg)     gynėjo gaunama žala
  modifyCritChance: 'modifyCritChance',       // (ctx, p)
  modifyHeal: 'modifyHeal',                   // (ctx, amount)
  modifyStaminaCost: 'modifyStaminaCost',     // (ctx, cost)      ctx.action
  modifyStaminaRegen: 'modifyStaminaRegen',   // (ctx, regen)
  onDealDamage: 'onDealDamage',               // (ctx)            ctx.target, ctx.amount
  onDamageTaken: 'onDamageTaken',             // (ctx)            ctx.attacker, ctx.amount
  onActionUsed: 'onActionUsed',               // (ctx)            ctx.action
  onTurnEnd: 'onTurnEnd',                     // (ctx)
  onExpire: 'onExpire',                       // (ctx)
});

const registry = new Map();

export function registerEffect(def) {
  if (!def?.id) throw new Error('Efektas privalo turėti id');
  registry.set(def.id, { kind: 'buff', stacking: 'refresh', maxStacks: 1, hooks: {}, ...def });
  return registry.get(def.id);
}
export const getEffectDef = (id) => registry.get(id);
export const listEffects = () => [...registry.values()];

/** Uždeda efektą. opts: { turns (null = nuolatinis), stacks, data, source } */
export function applyEffect(battle, target, id, opts = {}) {
  const def = registry.get(id);
  if (!def) throw new Error(`Nežinomas efektas: ${id}`);
  const turns = opts.turns === undefined ? (def.defaultTurns ?? null) : opts.turns;
  const existing = target.effects.find((e) => e.id === id);
  if (existing) {
    if (def.stacking === 'ignore') return existing;
    if (def.stacking === 'stack') existing.stacks = Math.min(def.maxStacks, existing.stacks + (opts.stacks ?? 1));
    existing.turns = turns;
    if (opts.data) existing.data = { ...existing.data, ...opts.data };
    return existing;
  }
  const effect = { id, turns, stacks: opts.stacks ?? 1, data: opts.data ?? {}, source: opts.source ?? null };
  target.effects.push(effect);
  def.hooks.onApply?.({ battle, fighter: target, effect, def });
  return effect;
}

export function removeEffect(battle, target, id) {
  const idx = target.effects.findIndex((e) => e.id === id);
  if (idx < 0) return;
  const [effect] = target.effects.splice(idx, 1);
  const def = registry.get(id);
  def?.hooks.onExpire?.({ battle, fighter: target, effect, def });
}

export const hasEffect = (fighter, id) => fighter.effects.some((e) => e.id === id);
export const getEffect = (fighter, id) => fighter.effects.find((e) => e.id === id);

/** Perleidžia reikšmę per visų kovotojo efektų hook'ą (pipeline). */
export function runHook(battle, fighter, hook, value, extra = {}) {
  for (const effect of [...fighter.effects]) {
    const def = registry.get(effect.id);
    const fn = def?.hooks?.[hook];
    if (!fn) continue;
    const out = fn({ battle, fighter, effect, def, ...extra }, value);
    if (out !== undefined) value = out;
  }
  return value;
}

/** Įvykio hook'as be grąžinamos reikšmės. */
export function emit(battle, fighter, hook, extra = {}) {
  runHook(battle, fighter, hook, undefined, extra);
}

/** Ėjimo pabaigoje: sumažina trukmę ir nuima pasibaigusius. */
export function tickEffects(battle, fighter) {
  for (const effect of [...fighter.effects]) {
    if (effect.turns == null) continue;
    effect.turns -= 1;
    if (effect.turns <= 0) removeEffect(battle, fighter, effect.id);
  }
}

export function describeEffects(fighter) {
  return fighter.effects.map((e) => {
    const def = registry.get(e.id);
    return {
      id: e.id,
      name: def?.name ?? e.id,
      kind: def?.kind ?? 'buff',
      turns: e.turns,
      stacks: e.stacks,
      text: def?.describe ? def.describe(e) : '',
    };
  });
}
