// Deterministinis RNG (mulberry32). Būseną galima serializuoti į kovos JSON.
export function createRng(seed = Date.now()) {
  let s = seed >>> 0;
  const rng = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  rng.getState = () => s;
  rng.int = (min, max) => min + Math.floor(rng() * (max - min + 1));
  rng.chance = (p) => rng() < p;
  return rng;
}

export const randomSeed = () => (Math.random() * 2 ** 32) >>> 0;
