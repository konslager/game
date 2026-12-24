// ─── Kovos variklis ─────────────────────────────────────────────────────────
// Grynos funkcijos: (battle, ...) → nauja battle būsena. Jokios DB, jokio UI.
import './builtinEffects.js';
import { createRng } from './rng.js';
import { applyEffect, emit, runHook, tickEffects } from './effects.js';
import { PHASES, getAction, listActions } from './actions.js';
import { staminaCost } from './formulas.js';
import { COMBAT } from './rules.js';
import { EnemyAISystem } from './ai.js';

const defaultAI = new EnemyAISystem({ debug: true }); // termai saugomi lastAi – UI debug režimui

/** base: { name, hp?, maxHp, str, def, agi, weaponBonus, maxStamina, traits[], ai{} } */
export function createFighter(key, base) {
  const maxHp = Math.round(base.maxHp);
  return {
    key,
    name: base.name,
    maxHp,
    hp: Math.round(Math.min(maxHp, base.hp ?? maxHp)),
    str: base.str,
    def: base.def,
    agi: base.agi ?? 0,
    weaponBonus: base.weaponBonus ?? 0,
    maxStamina: base.maxStamina ?? COMBAT.maxStamina,
    stamina: base.maxStamina ?? COMBAT.maxStamina,
    effects: [],
    history: [],
    streak: { action: null, count: 0 },
    ai: base.ai ?? null,
  };
}

export function createBattle({ player, enemy, seed, context = {}, meta = {} }) {
  const battle = {
    turn: 0,
    status: 'active', // active | won | lost | draw
    rngState: seed >>> 0,
    player: createFighter('player', player),
    enemy: createFighter('enemy', enemy),
    context, // pvz. { playerHeat }
    meta,    // žaidimo sluoksnio duomenys (režimas, statymas...) – variklis jų neliečia
    log: [],
    pendingLog: [],
    lastAi: null,
    intent: null, // iš anksto nuspręstas priešo kito ėjimo veiksmas + rodomas ketinimas (tell)
    itemUsedTurn: -1,
  };
  for (const t of player.traits ?? []) applyEffect(battle, battle.player, t, { turns: null });
  for (const t of enemy.traits ?? []) applyEffect(battle, battle.enemy, t, { turns: null });
  return battle;
}

export function getAvailableActions(battle, fighter) {
  return listActions()
    .map((a) => ({ ...a, staminaCost: staminaCost(battle, fighter, a) }))
    .map((a) => ({ ...a, available: fighter.stamina >= a.staminaCost }));
}

function pushLog(battle, entry) {
  battle.log.push({ t: battle.turn, ...entry });
}
function flushPending(battle) {
  for (const e of battle.pendingLog) pushLog(battle, e);
  battle.pendingLog = [];
}

function checkEnd(battle) {
  const p = battle.player.hp <= 0, e = battle.enemy.hp <= 0;
  if (p && e) battle.status = 'draw';
  else if (e) battle.status = 'won';
  else if (p) battle.status = 'lost';
  else if (battle.turn >= COMBAT.maxTurns) battle.status = 'draw';
  if (battle.status !== 'active') {
    battle.player.hp = Math.max(0, battle.player.hp);
    battle.enemy.hp = Math.max(0, battle.enemy.hp);
    const txt = { won: `${battle.enemy.name} parkrito. PERGALĖ!`, lost: 'Tu parkriti ant asfalto. Pralaimėjimas.', draw: 'Abu nebepakeliat rankų – lygiosios.' };
    pushLog(battle, { who: 'system', kind: 'end', text: txt[battle.status] });
    return true;
  }
  return false;
}

/**
 * Vienas ėjimas. Abu kovotojai renkasi vienu metu: AI sprendžia NEMATYDAMA
 * žaidėjo dabartinio pasirinkimo (tik istoriją), tada vykdomos fazės.
 * opts: { ai: EnemyAISystem, enemyAction?: string (testams) }
 */
export function resolveTurn(prev, playerActionId, opts = {}) {
  if (prev.status !== 'active') throw new Error('Kova jau baigta');
  const battle = structuredClone(prev);
  const rng = createRng(battle.rngState);
  const ai = opts.ai ?? defaultAI;
  const { player, enemy } = battle;
  battle.turn += 1;

  // 0) Eskalacija (anti-stall) – efektas iš taisyklių, variklis jo nežino
  const esc = COMBAT.escalation;
  if (esc && battle.turn >= esc.fromTurn) {
    for (const f of [player, enemy]) applyEffect(battle, f, esc.effect, { turns: null });
    if (battle.turn === esc.fromTurn) pushLog(battle, { who: 'system', kind: 'effect', text: 'Minia staugia – žala auga kas ėjimą!' });
  }

  // 1) Ėjimo pradžia (DoT ir pan.)
  emit(battle, player, 'onTurnStart', { rng });
  emit(battle, enemy, 'onTurnStart', { rng });
  flushPending(battle);
  if (checkEnd(battle)) return finalize(battle, rng);

  // 2) Pasirinkimai. Priešo sprendimas priimtas ankstesnio ėjimo pabaigoje (planIntent) –
  //    jis vis tiek nemato žaidėjo dabartinio pasirinkimo, tik istoriją.
  const planned = battle.intent;
  battle.intent = null;
  const decision = opts.enemyAction ? { action: opts.enemyAction, reason: 'priverstinis', scores: null }
    : planned?.decision ?? ai.decide(battle, 'enemy', rng);
  const choices = { player: playerActionId, enemy: decision.action };
  for (const side of ['player', 'enemy']) {
    const f = battle[side];
    const action = getAction(choices[side]);
    if (!action) throw new Error(`Nežinomas veiksmas: ${choices[side]}`);
    const cost = staminaCost(battle, f, action);
    if (f.stamina < cost) {
      if (side === 'player') throw new Error('Per mažai ištvermės šiam veiksmui');
      choices[side] = 'shield'; // AI saugiklis
    }
  }
  for (const side of ['player', 'enemy']) {
    const f = battle[side];
    f.stamina -= staminaCost(battle, f, getAction(choices[side]));
  }
  battle.choices = choices;

  // 3) Fazės: guard → attack → recover. Iniciatyva: didesnis AGI veikia pirmas
  //    (lygu – žaidėjas); parkritęs kovotojas tame ėjime nebeveikia.
  const order = enemy.agi > player.agi ? ['enemy', 'player'] : ['player', 'enemy'];
  for (const phase of PHASES) {
    for (const side of order) {
      const actor = battle[side];
      const target = side === 'player' ? enemy : player;
      const action = getAction(choices[side]);
      if (action.phase !== phase) continue;
      if (actor.hp <= 0) continue;
      action.resolve({
        battle, actor, target, rng,
        log: (text, kind) => {
          flushPending(battle);
          pushLog(battle, { who: side, kind, text, ...(side === 'enemy' && decision.reason ? { reason: decision.reason } : {}) });
        },
      });
      flushPending(battle);
    }
  }

  // 4) Istorija, serijos, ėjimo pabaiga
  for (const side of ['player', 'enemy']) {
    const f = battle[side];
    const a = choices[side];
    emit(battle, f, 'onActionUsed', { action: a, rng });
    f.history.push(a);
    if (f.history.length > 12) f.history.shift();
    f.streak = f.streak.action === a ? { action: a, count: f.streak.count + 1 } : { action: a, count: 1 };
  }
  for (const f of [player, enemy]) {
    emit(battle, f, 'onTurnEnd', { rng });
    tickEffects(battle, f);
    const regen = runHook(battle, f, 'modifyStaminaRegen', COMBAT.staminaRegen);
    f.stamina = Math.min(f.maxStamina, f.stamina + regen);
  }
  flushPending(battle);
  battle.lastAi = { turn: battle.turn, ...decision, tell: planned?.shown ?? null };
  battle.choices = null;
  if (!checkEnd(battle) && opts.plan !== false) planIntent(battle, { ai, rng });
  return finalize(battle, rng);
}

const TELLS = {
  attack: { icon: '👊', text: 'kelia kumštį – greitas smūgis' },
  heavy: { icon: '💥', text: 'įsisuka – ruošia galingą smūgį' },
  shield: { icon: '🛡', text: 'susigūžia už rankų – dengsis' },
  heal: { icon: '✚', text: 'atsitraukia atsikvėpti – gydysis' },
};
export const tellInfo = (id) => TELLS[id] ?? { icon: '❔', text: 'neaišku' };

/** Ketinimo tikslumas: bazė + AGI skirtumas, ribose. */
export function tellAccuracy(battle) {
  const base = battle.enemy.ai?.tellHonesty ?? COMBAT.tellHonesty;
  const v = base + COMBAT.tellPerAgi * (battle.player.agi - battle.enemy.agi);
  return Math.round(Math.max(COMBAT.tellMin, Math.min(COMBAT.tellMax, v)) * 100) / 100;
}

/**
 * Iš anksto nusprendžia priešo kitą veiksmą ir parenka, ką jis „parodys“.
 * Su tikimybe accuracy rodomas tikras veiksmas, kitaip – apgaulė (kitas veiksmas).
 */
export function planIntent(battle, { ai = defaultAI, rng } = {}) {
  if (battle.status !== 'active') return battle;
  const own = !rng;
  const r = rng ?? createRng(battle.rngState);
  const decision = ai.decide(battle, 'enemy', r);
  const accuracy = tellAccuracy(battle);
  let shown = decision.action;
  if (r() >= accuracy) {
    const others = listActions().map((a) => a.id).filter((id) => id !== decision.action);
    shown = others[Math.floor(r() * others.length)];
  }
  battle.intent = { decision, shown, accuracy };
  if (own) battle.rngState = r.getState();
  return battle;
}

/** Ką žaidėjas mato: ketinimas be tikrojo sprendimo. */
export const visibleIntent = (battle) => (battle.intent ? { shown: battle.intent.shown, accuracy: battle.intent.accuracy, ...tellInfo(battle.intent.shown) } : null);

function finalize(battle, rng) {
  battle.rngState = rng.getState();
  return battle;
}

/**
 * Consumable panaudojimas (neužima ėjimo, 1 kartą per ėjimą).
 * item.use – bendros operacijos: { op:'effect', id, turns } | { op:'heal', amount } | { op:'stamina', amount }
 */
export function useConsumable(prev, side, item) {
  if (prev.status !== 'active') throw new Error('Kova jau baigta');
  if (prev.itemUsedTurn === prev.turn) throw new Error('Šį ėjimą daiktą jau panaudojai');
  const battle = structuredClone(prev);
  const f = battle[side];
  for (const op of item.use) {
    if (op.op === 'effect') applyEffect(battle, f, op.id, { turns: op.turns });
    else if (op.op === 'heal') f.hp = Math.min(f.maxHp, f.hp + op.amount);
    else if (op.op === 'stamina') f.stamina = Math.min(f.maxStamina, f.stamina + op.amount);
    else if (op.op === 'cleanse') f.effects = f.effects.filter((e) => e.id !== op.id);
  }
  battle.itemUsedTurn = battle.turn;
  pushLog(battle, { who: side, kind: 'item', text: `${f.name} panaudoja: ${item.name}` });
  return battle;
}
