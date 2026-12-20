// ─── EnemyAISystem ──────────────────────────────────────────────────────────
// VIENA sistema visiems priešams. Jokio boso specifinio kodo: elgesį lemia tik
// profilis (aggression, caution, healPriority, randomness, memory) ir kovos būsena.
//
// Kiekvienam veiksmui sumuojami pavadinti "termai" (svoriai). Laimi didžiausias
// balas (+ mažas atsitiktinumas). Termai grąžinami – iš jų UI rodo "kodėl".
import { computeDamage, computeHeal, staminaCost } from './formulas.js';
import { getAction, listActions } from './actions.js';
import { getEffect } from './effects.js';
import { COMBAT } from './rules.js';

export const DEFAULT_PROFILE = Object.freeze({
  aggression: 0.5,   // polinkis pulti / spausti
  caution: 0.5,      // polinkis gintis nuo numatomo smūgio
  healPriority: 0.5, // kaip anksti ir noriai gydosi
  randomness: 0.25,  // triukšmo amplitudė (balų vienetais)
  memory: 5,         // kiek paskutinių žaidėjo ėjimų analizuoja
});

const PRIOR = { attack: 0.6, shield: 0.25, heal: 0.15 };

/** Žaidėjo kito ėjimo prognozė iš istorijos (recency-weighted) + serijos. */
export function predictOpponent(history, memory = 5) {
  const recent = history.slice(-memory);
  const counts = { attack: 0, shield: 0, heal: 0 };
  let total = 0;
  recent.forEach((a, i) => {
    const w = 0.65 ** (recent.length - 1 - i);
    if (a in counts) { counts[a] += w; total += w; }
  });
  const p = {};
  for (const k of Object.keys(counts)) p[k] = (counts[k] + PRIOR[k] * 1.2) / (total + 1.2);
  // Serija: jei žaidėjas kartoja tą patį – tikimybė kad kartos vėl auga
  let streak = 0;
  const last = recent.at(-1);
  for (let i = recent.length - 1; i >= 0 && recent[i] === last; i--) streak++;
  if (last && streak >= 2) p[last] += 0.12 * (streak - 1);
  const sum = p.attack + p.shield + p.heal;
  for (const k of Object.keys(p)) p[k] /= sum;
  // confidence: kiek pasitikim istorija (0 – tik prioras)
  const confidence = Math.min(1, recent.length / 3);
  return { p, confidence, streak: last ? { action: last, count: streak } : null };
}

export class EnemyAISystem {
  constructor({ debug = false } = {}) {
    this.debug = debug;
  }

  /** Surenka sprendimui reikalingus požymius (features). */
  observe(battle, selfKey) {
    const self = battle[selfKey];
    const opp = battle[selfKey === 'enemy' ? 'player' : 'enemy'];
    const profile = { ...DEFAULT_PROFILE, ...(self.ai ?? {}) };
    const prediction = predictOpponent(opp.history, profile.memory);
    const myHit = computeDamage(battle, self, opp, null, { estimate: true }).amount;
    const oppHit = computeDamage(battle, opp, self, null, { estimate: true }).amount;
    const healAmt = computeHeal(battle, self);
    const fatigue = getEffect(self, 'healFatigue')?.stacks ?? 0;
    return {
      self, opp, profile, prediction,
      selfHp: self.hp / self.maxHp,
      oppHp: opp.hp / opp.maxHp,
      selfStamina: self.stamina / self.maxStamina,
      myHit, oppHit, healAmt, fatigue,
      canKill: myHit >= opp.hp,
      inDanger: oppHit * 1.15 >= self.hp,
      counterReady: !!getEffect(self, 'counterReady'),
      // iniciatyva atakos fazėje (žr. combat.js): didesnis AGI pirmas, lygu – žaidėjas
      oppFirst: opp.agi > self.agi || (opp.agi === self.agi && selfKey === 'enemy'),
      ownStreak: self.streak,
      heat: battle.context?.playerHeat ?? 0,
      turnsLeft: COMBAT.maxTurns - battle.turn,
    };
  }

  /**
   * Kiekvienam veiksmui – termų sąrašas [{key, label, value}].
   * Pagrindas: 1 ėjimo "tikėtinos HP apykaitos" vertinimas prieš prognozuojamą
   * žaidėjo veiksmą (iš istorijos ir serijų). Profilis sveria komponentus:
   *   aggression → padarytos žalos vertė, caution → gaunamos žalos kaina,
   *   healPriority → atgauto HP vertė. Plius taktiniai termai ir triukšmas.
   */
  score(obs) {
    const { profile: pr, prediction: { p, streak } } = obs;
    const { self, opp } = obs;
    const terms = { attack: [], shield: [], heal: [] };
    const add = (a, key, label, value) => { if (value && Number.isFinite(value)) terms[a].push({ key, label, value }); };

    const myGuard = Math.max(COMBAT.guardMinReduction, COMBAT.guardReduction - COMBAT.guardFatiguePerStreak * (obs.ownStreak.action === 'shield' ? obs.ownStreak.count : 0));
    const oppGuard = COMBAT.guardReduction;
    const wDeal = 0.6 + 1.6 * pr.aggression * (1 + 1.2 * (1 - obs.oppHp));
    const wTake = 0.6 + 1.6 * pr.caution * (1 + 1.5 * (1 - obs.selfHp));
    const wHeal = 0.4 + 1.6 * pr.healPriority * (1 + 1.5 * (1 - obs.selfHp));
    const S = 10; // mastelis: HP dalys → balų vienetai

    for (const a of ['attack', 'shield', 'heal']) {
      let deal = 0, take = 0, heal = 0, kill = 0, death = 0;
      for (const b of ['attack', 'shield', 'heal']) {
        const pb = p[b];
        let dealt = a === 'attack' ? obs.myHit * (b === 'shield' ? 1 - oppGuard : 1) : 0;
        let taken = b === 'attack' ? obs.oppHit * (a === 'shield' ? 1 - myGuard : 1) : 0;
        if (a === 'attack' && b === 'attack') {
          if (obs.oppFirst && taken >= self.hp) dealt = 0;        // parkris nespėjęs smogti
          else if (!obs.oppFirst && dealt >= opp.hp) taken = 0;   // pribaigs pirmas
        }
        const oppHeal = b === 'heal' ? Math.min(opp.maxHp - opp.hp, opp.maxHp * COMBAT.healRatio) : 0;
        const dies = taken >= self.hp;
        deal += pb * dealt / opp.maxHp;
        take += pb * taken / self.maxHp;
        if (a === 'heal' && !dies) heal += pb * obs.healAmt / self.maxHp;
        if (dealt >= opp.hp) kill += pb;
        if (dies) death += pb;
        if (a === 'attack' && b === 'heal') deal += pb * Math.min(dealt, oppHeal) / opp.maxHp * 0.3; // smūgis į gydymąsi
      }
      add(a, 'deal', `numatoma žala (~${Math.round(obs.myHit)})`, S * wDeal * deal);
      add(a, 'take', 'numatoma gaunama žala', -S * wTake * take);
      add(a, 'heal', `atgaus ~${obs.healAmt} HP`, S * wHeal * heal);
      add(a, 'kill', 'gali pribaigti', 6 * kill);
      add(a, 'death', 'rizika parkristi', -6 * (0.5 + pr.caution) * death);
    }

    // Taktiniai termai (skaitomi iš istorijos / serijų / būsenos)
    if (streak?.action === 'attack' && streak.count >= 2) add('shield', 'attackStreak', `žaidėjas puola ${streak.count}x iš eilės`, 0.35 * pr.caution * Math.min(4, streak.count - 1));
    if (streak?.action === 'shield' && streak.count >= 2) add('heal', 'turtleWindow', 'žaidėjas užsidaręs – laikas gydytis', 0.5 * pr.healPriority * (1 - obs.selfHp) * 2);
    if (p.shield > 0.45) add('attack', 'readShield', 'žaidėjas dažnai dengiasi', -0.6);
    if (obs.counterReady) add('attack', 'counter', 'kontratakos bonusas', 0.4);
    if (obs.selfHp > 0.85) add('heal', 'fullHp', 'HP beveik pilnas', -2.0);
    const reserve = self.stamina - COMBAT.cost.attack < COMBAT.cost.heal;
    if (reserve && obs.selfHp < 0.5) add('attack', 'stamina', 'taupo ištvermę gydymui', -0.5 * pr.healPriority);
    if (obs.selfStamina < 0.3) add('shield', 'stamina', 'trūksta ištvermės', 0.6);
    if (obs.heat >= 70) add('attack', 'heat', 'karšta – reikia baigti greitai', 0.3 * pr.aggression);
    if (obs.turnsLeft <= 4) {
      if (obs.selfHp > obs.oppHp) add('shield', 'clock', 'pirmauja – tempia laiką', 0.8 * pr.caution);
      else add('attack', 'clock', 'atsilieka – rizikuoja', 1.2);
    }
    return terms;
  }

  decide(battle, selfKey = 'enemy', rng = Math.random) {
    const obs = this.observe(battle, selfKey);
    const terms = this.score(obs);
    const scores = {};
    for (const a of listActions()) {
      const list = terms[a.id] ?? [];
      const affordable = obs.self.stamina >= staminaCost(battle, obs.self, getAction(a.id));
      if (!affordable) { scores[a.id] = -Infinity; list.push({ key: 'stamina', label: 'neužtenka ištvermės', value: -Infinity }); continue; }
      const noise = obs.profile.randomness * (rng() * 2 - 1);
      list.push({ key: 'noise', label: 'atsitiktinumas', value: noise });
      scores[a.id] = list.reduce((s, t) => s + t.value, 0);
    }
    const action = Object.keys(scores).reduce((best, a) => (scores[a] > scores[best] ? a : best));
    const reasonTerms = (terms[action] ?? [])
      .filter((t) => t.key !== 'noise' && t.value >= 0.3)
      .sort((a, b) => b.value - a.value)
      .slice(0, 2);
    const reason = reasonTerms.length ? reasonTerms.map((t) => t.label).join(', ') : 'instinktas';
    const round = (v) => (Number.isFinite(v) ? Math.round(v * 100) / 100 : v);
    return {
      action,
      reason,
      scores: Object.fromEntries(Object.entries(scores).map(([k, v]) => [k, round(v)])),
      prediction: Object.fromEntries(Object.entries(obs.prediction.p).map(([k, v]) => [k, round(v)])),
      terms: this.debug ? Object.fromEntries(Object.entries(terms).map(([k, l]) => [k, l.map((t) => ({ ...t, value: round(t.value) }))])) : undefined,
    };
  }
}
