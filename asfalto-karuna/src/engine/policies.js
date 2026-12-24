// Žaidėjo pusės strategijos simuliacijoms ir UI tikimybėms.
import { EnemyAISystem } from './ai.js';
import { COMBAT } from './rules.js';

/** "Protingas žaidėjas" – tas pats EnemyAISystem, valdantis žaidėjo pusę (AI yra pusei agnostiškas). */
export const PLAYER_PROFILE = Object.freeze({ aggression: 0.55, caution: 0.55, healPriority: 0.55, randomness: 0.2, counterSense: 1 });
const mirror = new EnemyAISystem();
export const smartPolicy = (b, rng = Math.random) =>
  mirror.decide({ ...b, player: { ...b.player, ai: PLAYER_PROFILE } }, 'player', rng).action;

/** "Naivus žaidėjas": puola, gydosi <40% HP, dengiasi kai trūksta ištvermės. */
export function naivePolicy(b) {
  const me = b.player;
  if (me.hp / me.maxHp < 0.4 && me.stamina >= COMBAT.cost.heal && me.streak.action !== 'heal') return 'heal';
  if (me.stamina < COMBAT.cost.attack + 5) return 'shield';
  return 'attack';
}

/** "Skaitantis žaidėjas": tas pats AI, bet žino priešo ketinimą (tell) ir jo tikslumą – kaip žmogus ekrane. */
export const readerPolicy = (b, rng = Math.random) => mirror.decide({ ...b, player: { ...b.player, ai: PLAYER_PROFILE } }, 'player', rng,
  b.intent ? { read: { shown: b.intent.shown, accuracy: b.intent.accuracy } } : {}).action;
